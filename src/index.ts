import { Hono } from 'hono';
import { html } from 'hono/html';
import { consumeMagicLink, currentUser, logout, requestMagicLink, verifyTurnstile } from './auth';
import { balance, debitAndCreateScan, refundScan } from './credits';
import { doh, txtValues } from './dns';
import { normalizeHost } from './guard';
import { COSTS, type Env, type User, now, randomToken, uuid } from './lib';
import { runMonitors } from './monitor';
import { passiveScan, ScanError } from './scan/passive';
import type { ScanResult } from './scan/types';
import { createCheckout, handleStripeEvent, verifyStripeSignature } from './stripe';
import { gradeBadge, layout, LOGO, pricing, report, scanForm } from './ui';

type App = { Bindings: Env; Variables: { user: User | null } };
const app = new Hono<App>();

app.use('*', async (c, next) => {
  c.set('user', await currentUser(c));
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

const page = async (c: any, title: string, body: any, status = 200) => {
  const user = c.get('user') as User | null;
  return c.html(layout(title, body, { user, balance: user ? await balance(c.env, user.id) : 0, sitekey: c.env.TURNSTILE_SITEKEY }), status);
};
const needUser = (c: any) => (c.get('user') ? null : c.redirect('/connexion'));
const msg = (t: string, err = false) => html`<div class="alert ${err ? 'err' : ''}">${t}</div>`;

app.get('/favicon.svg', (c) => c.body(String(LOGO).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 200, { 'content-type': 'image/svg+xml' }));

app.get('/', (c) => {
  const u = c.get('user');
  return page(c, 'Vérifiez la sécurité de votre site', html`
<div class="card" style="padding:36px"><h1>Votre site est-il bien protégé ?</h1>
<p class="mut" style="font-size:17px;margin-top:0">HTTPS, certificat, en-têtes de sécurité, cookies, DNS, e-mail : une note de A à F en quelques secondes, avec les correctifs prêts à copier.</p>
${u ? scanForm(c.env.TURNSTILE_SITEKEY) : html`<a class="btn" href="/connexion">Créer un compte — ${c.env.FREE_CREDITS} analyses offertes</a>`}</div>
<div class="grid3"><div class="card"><h2>Passive</h2><p class="mut">Ce que voit n'importe quel visiteur : sans risque, sur tout site.</p></div>
<div class="card"><h2>Approfondie</h2><p class="mut">TLS complet, ports, fichiers sensibles exposés. Réservée aux domaines dont vous prouvez la propriété.</p></div>
<div class="card"><h2>Surveillance</h2><p class="mut">Contrôle quotidien ou hebdo, alerte e-mail si la note baisse ou si le certificat expire.</p></div></div>
<h2 id="tarifs" style="margin-top:12px">Tarifs</h2>${pricing(!!u)}`);
});

// ---------- Auth ----------
app.get('/connexion', (c) => page(c, 'Connexion', html`<div class="card" style="max-width:460px;margin:auto"><h2>Connexion / inscription</h2>
<p class="mut">Recevez un lien de connexion par e-mail, sans mot de passe.</p>
<form method="post" action="/auth/request"><input type="email" name="email" placeholder="vous@exemple.fr" required>
${c.env.TURNSTILE_SITEKEY ? html`<div class="cf-turnstile" data-sitekey="${c.env.TURNSTILE_SITEKEY}" style="margin-top:10px"></div>` : ''}
<button class="btn" style="margin-top:12px;width:100%">Recevoir le lien</button></form></div>`));

app.post('/auth/request', async (c) => {
  const f = await c.req.parseBody();
  if (!(await verifyTurnstile(c.env, f['cf-turnstile-response'] as string, c.req.header('cf-connecting-ip'))))
    return page(c, 'Connexion', msg('Vérification anti-robot échouée, réessayez.', true), 400);
  const ok = await requestMagicLink(c.env, String(f.email ?? ''));
  return page(c, 'Connexion', ok ? msg('Si l\'adresse est valide, un lien vient de vous être envoyé. Pensez aux indésirables.') : msg('Adresse e-mail invalide.', true));
});

app.get('/auth/verify', async (c) => {
  const ok = await consumeMagicLink(c, c.req.query('t') ?? '');
  return ok ? c.redirect('/compte') : page(c, 'Lien expiré', msg('Lien invalide ou expiré. Demandez-en un nouveau.', true), 400);
});

app.post('/deconnexion', async (c) => { await logout(c); return c.redirect('/'); });

// ---------- Compte ----------
app.get('/compte', async (c) => {
  const r = needUser(c); if (r) return r;
  const u = c.get('user')!;
  const [scans, mons] = await Promise.all([
    c.env.DB.prepare('SELECT id, hostname, kind, status, grade, score, created_at FROM scans WHERE user_id=? ORDER BY created_at DESC LIMIT 50').bind(u.id).all<any>(),
    c.env.DB.prepare('SELECT m.id, m.hostname, m.frequency, m.next_run_at, s.grade FROM monitors m LEFT JOIN scans s ON s.id=m.last_scan_id WHERE m.user_id=? AND m.active=1').bind(u.id).all<any>(),
  ]);
  const fmt = (t: number) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });
  return page(c, 'Mon compte', html`
${c.req.query('achat') === 'ok' ? msg('Paiement reçu, vos crédits sont ajoutés dès confirmation de Stripe (quelques secondes).') : ''}
<div class="card"><h2>Nouvelle analyse</h2>${scanForm(c.env.TURNSTILE_SITEKEY)}</div>
<div class="card"><h2>Historique</h2>${scans.results.length ? html`<table><tr><th></th><th>Site</th><th>Type</th><th>Date</th><th></th></tr>
${scans.results.map((s) => html`<tr><td>${gradeBadge(s.grade)}</td><td>${s.hostname}</td><td>${s.kind === 'passive' ? 'Passive' : 'Approfondie'}</td><td>${fmt(s.created_at)}</td>
<td>${s.status === 'done' ? html`<a href="/scan/${s.id}">Rapport</a>` : s.status === 'failed' ? html`<span class="mut">Échec (remboursé)</span>` : 'En cours…'}</td></tr>`)}</table>` : html`<p class="mut">Aucune analyse pour l'instant.</p>`}</div>
<div class="card"><h2>Surveillance</h2>${mons.results.length ? html`<table>${mons.results.map((m) => html`<tr><td>${gradeBadge(m.grade)}</td><td>${m.hostname}</td><td>${m.frequency === 'daily' ? 'Quotidienne' : 'Hebdomadaire'}</td><td class="mut">prochain : ${fmt(m.next_run_at)}</td>
<td><form method="post" action="/surveillance/${m.id}/stop" style="margin:0"><button class="btn sec">Arrêter</button></form></td></tr>`)}</table>` : ''}
<form method="post" action="/surveillance" class="row" style="margin-top:12px"><input type="text" name="host" placeholder="site à surveiller" required>
<select name="frequency" style="width:170px"><option value="weekly">Hebdomadaire</option><option value="daily">Quotidienne</option></select><button class="btn">Surveiller</button></form>
<p class="mut small">${COSTS.monitor} crédit par contrôle. Alerte e-mail si la note baisse ou si le certificat expire sous 14 jours.</p></div>
<h2>Acheter des crédits</h2>${pricing(true)}`);
});

app.post('/achat/:pack', async (c) => {
  const r = needUser(c); if (r) return r;
  const url = await createCheckout(c.env, c.get('user')!, c.req.param('pack'));
  return url ? c.redirect(url, 303) : page(c, 'Paiement', msg('Paiement indisponible pour le moment.', true), 503);
});

// ---------- Scans ----------
app.post('/scan', async (c) => {
  const r = needUser(c); if (r) return r;
  const u = c.get('user')!;
  const f = await c.req.parseBody();
  if (!(await verifyTurnstile(c.env, f['cf-turnstile-response'] as string, c.req.header('cf-connecting-ip'))))
    return page(c, 'Analyse', msg('Vérification anti-robot échouée.', true), 400);
  const host = normalizeHost(String(f.host ?? ''));
  if (!host) return page(c, 'Analyse', msg('Nom de domaine invalide (ex. : mon-site.fr).', true), 400);
  if (f.kind === 'active') return page(c, 'Analyse', msg('L\'analyse approfondie arrive très bientôt.', true), 400);
  const running = await c.env.DB.prepare(`SELECT COUNT(*) n FROM scans WHERE user_id=? AND status IN ('queued','running') AND created_at > ?`).bind(u.id, now() - 600_000).first<{ n: number }>();
  if ((running?.n ?? 0) >= 5) return page(c, 'Analyse', msg('5 analyses déjà en cours, patientez un instant.', true), 429);

  const scanId = uuid();
  if (!(await debitAndCreateScan(c.env, { scanId, userId: u.id, hostname: host, kind: 'passive', cost: COSTS.passive })))
    return page(c, 'Crédits insuffisants', html`${msg('Crédits insuffisants.', true)}${pricing(true)}`, 402);
  try {
    const res = await passiveScan(host);
    await c.env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, finished_at=? WHERE id=?`)
      .bind(res.score, res.grade, JSON.stringify(res), now(), scanId).run();
    return c.redirect(`/scan/${scanId}`, 303);
  } catch (e: any) {
    await refundScan(c.env, scanId, e?.message ?? 'erreur');
    return page(c, 'Analyse impossible', msg(`${e instanceof ScanError ? e.message : 'Analyse impossible pour le moment.'} Votre crédit a été remboursé.`, true), 422);
  }
});

app.get('/scan/:id', async (c) => {
  const r = needUser(c); if (r) return r;
  const s = await c.env.DB.prepare(`SELECT * FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(c.req.param('id'), c.get('user')!.id).first<any>();
  if (!s) return page(c, 'Introuvable', msg('Rapport introuvable.', true), 404);
  const res = JSON.parse(s.result_json) as ScanResult;
  return page(c, `Rapport ${s.hostname}`, report(res, { date: s.created_at, owner: true, scanId: s.id, shareUrl: s.share_token ? `${c.env.APP_URL}/r/${s.share_token}` : undefined }));
});

app.post('/scan/:id/partage', async (c) => {
  const r = needUser(c); if (r) return r;
  await c.env.DB.prepare('UPDATE scans SET share_token=COALESCE(share_token, ?) WHERE id=? AND user_id=?').bind(randomToken(16), c.req.param('id'), c.get('user')!.id).run();
  return c.redirect(`/scan/${c.req.param('id')}`, 303);
});

app.get('/r/:token', async (c) => {
  const s = await c.env.DB.prepare(`SELECT * FROM scans WHERE share_token=? AND status='done'`).bind(c.req.param('token')).first<any>();
  if (!s) return page(c, 'Introuvable', msg('Rapport introuvable ou lien révoqué.', true), 404);
  c.header('X-Robots-Tag', 'noindex');
  return page(c, `Rapport ${s.hostname}`, report(JSON.parse(s.result_json), { date: s.created_at, owner: false, scanId: s.id }));
});

// ---------- Surveillance ----------
app.post('/surveillance', async (c) => {
  const r = needUser(c); if (r) return r;
  const f = await c.req.parseBody();
  const host = normalizeHost(String(f.host ?? ''));
  if (!host) return page(c, 'Surveillance', msg('Nom de domaine invalide.', true), 400);
  const freq = f.frequency === 'daily' ? 'daily' : 'weekly';
  await c.env.DB.prepare(`INSERT INTO monitors (id, user_id, hostname, frequency, next_run_at, created_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(user_id, hostname) DO UPDATE SET active=1, frequency=excluded.frequency, next_run_at=excluded.next_run_at`)
    .bind(uuid(), c.get('user')!.id, host, freq, now(), now()).run();
  return c.redirect('/compte', 303);
});

app.post('/surveillance/:id/stop', async (c) => {
  const r = needUser(c); if (r) return r;
  await c.env.DB.prepare('UPDATE monitors SET active=0 WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user')!.id).run();
  return c.redirect('/compte', 303);
});

// ---------- Domaines (vérification de propriété) ----------
app.get('/domaines', async (c) => {
  const r = needUser(c); if (r) return r;
  const ds = await c.env.DB.prepare('SELECT * FROM domains WHERE user_id=? ORDER BY created_at DESC').bind(c.get('user')!.id).all<any>();
  return page(c, 'Domaines', html`<div class="card"><h2>Domaines vérifiés</h2>
<p class="mut">L'analyse approfondie (TLS complet, ports, fichiers sensibles) n'est possible que sur un domaine dont vous prouvez la propriété.</p>
<form method="post" action="/domaines" class="row"><input type="text" name="host" placeholder="mon-site.fr" required><button class="btn">Ajouter</button></form></div>
${ds.results.map((d) => html`<div class="card"><h2>${d.hostname} ${d.verified_at ? html`<span class="st pass">Vérifié</span>` : html`<span class="st warn">À vérifier</span>`}</h2>
${d.verified_at ? html`<button class="btn" disabled>Analyse approfondie (${COSTS.active} crédits) — bientôt</button>` : html`
<p>Ajoutez <b>l'une</b> de ces deux preuves, puis cliquez sur Vérifier :</p>
<p class="mut small">1. Enregistrement DNS TXT</p><pre>_scanalis.${d.hostname}  TXT  "scanalis-verify=${d.verify_token}"</pre>
<p class="mut small">2. Fichier https://${d.hostname}/.well-known/scanalis-verify.txt contenant :</p><pre>scanalis-verify=${d.verify_token}</pre>
<form method="post" action="/domaines/${d.id}/verifier" style="margin-top:12px"><button class="btn">Vérifier</button></form>`}</div>`)}`);
});

app.post('/domaines', async (c) => {
  const r = needUser(c); if (r) return r;
  const host = normalizeHost(String((await c.req.parseBody()).host ?? ''));
  if (!host) return page(c, 'Domaines', msg('Nom de domaine invalide.', true), 400);
  await c.env.DB.prepare('INSERT OR IGNORE INTO domains (id, user_id, hostname, verify_token, created_at) VALUES (?,?,?,?,?)')
    .bind(uuid(), c.get('user')!.id, host, randomToken(18), now()).run();
  return c.redirect('/domaines', 303);
});

export async function checkOwnership(host: string, token: string): Promise<boolean> {
  const expected = `scanalis-verify=${token}`;
  try { if (txtValues(await doh(`_scanalis.${host}`, 'TXT')).includes(expected)) return true; } catch {}
  try {
    const r = await fetch(`https://${host}/.well-known/scanalis-verify.txt`, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    if (r.ok && (await r.text()).trim() === expected) return true;
  } catch {}
  return false;
}

app.post('/domaines/:id/verifier', async (c) => {
  const r = needUser(c); if (r) return r;
  const d = await c.env.DB.prepare('SELECT * FROM domains WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user')!.id).first<any>();
  if (!d) return c.redirect('/domaines', 303);
  if (await checkOwnership(d.hostname, d.verify_token)) {
    await c.env.DB.prepare('UPDATE domains SET verified_at=? WHERE id=?').bind(now(), d.id).run();
    return c.redirect('/domaines', 303);
  }
  return page(c, 'Domaines', html`${msg('Preuve introuvable. La propagation DNS peut prendre quelques minutes.', true)}<a href="/domaines">Retour</a>`, 400);
});

// ---------- Stripe ----------
app.post('/stripe/webhook', async (c) => {
  if (!c.env.STRIPE_WEBHOOK_SECRET) return c.text('not configured', 503);
  const payload = await c.req.text();
  if (!(await verifyStripeSignature(c.env.STRIPE_WEBHOOK_SECRET, payload, c.req.header('stripe-signature') ?? null))) return c.text('bad signature', 400);
  const result = await handleStripeEvent(c.env, JSON.parse(payload));
  return c.json({ received: true, result });
});

// ---------- Pages statiques ----------
app.get('/bot', (c) => page(c, 'Notre robot', html`<div class="card"><h2>Scanalis/1.0</h2>
<p>Ce robot effectue, à la demande d'un utilisateur, une analyse <b>passive</b> : il charge la page d'accueil, /.well-known/security.txt et consulte les DNS publics, comme un navigateur. Aucune tentative d'intrusion.</p>
<p>Les analyses approfondies ne visent que des domaines dont le propriétaire a prouvé le contrôle.</p>
<p>Contact abus : <a href="mailto:aam@amn-conseil.fr">aam@amn-conseil.fr</a></p></div>`));

app.get('/cgu', (c) => page(c, 'CGU', html`<div class="card"><h2>Conditions générales</h2><p class="mut">Version définitive à venir avant ouverture commerciale.</p>
<p>Service édité par AMN CONSEIL, SAS au capital de 1 000 €, RCS Evry 988 243 515, Les Ulis. L'utilisateur s'engage à n'analyser que des sites qu'il est autorisé à tester pour les analyses approfondies. Les crédits achetés ne sont pas remboursables, sauf analyse échouée (remboursement automatique).</p></div>`));

app.notFound((c) => page(c, 'Introuvable', msg('Page introuvable.', true), 404));
app.onError((err, c) => { console.error(err); return page(c, 'Erreur', msg('Une erreur est survenue.', true), 500); });

export default {
  fetch: app.fetch,
  scheduled: (_e: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(runMonitors(env)),
};
