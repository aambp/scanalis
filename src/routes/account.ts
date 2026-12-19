import { Hono } from 'hono';
// Compte, achats, surveillance, domaines vérifiés.
import { html } from 'hono/html';
import { normalizeHost } from '../core/guard';
import { COSTS, isAdmin, now, randomToken, uuid } from '../core/lib';
import { account, proAccountCard } from '../routes/pro';
import { checkOwnership } from '../scan/ownership';
import { REFERRAL_BONUS, referralCode, validWebhook } from '../routes/growth';
import { createCheckout } from '../core/stripe';
import { gradeBadge, scanForm } from '../ui';
import { type AppEnv, flash, msg, needUser, page } from './_shared';

export function accountRoutes() {
  const r = new Hono<AppEnv>();

r.get('/compte', async (c) => {
  const r = needUser(c); if (r) return r;
  const u = c.get('user')!;
  const [code, keys, refs] = await Promise.all([
    referralCode(c.env, u.id),
    c.env.DB.prepare('SELECT id, prefix, created_at, last_used_at FROM api_keys WHERE user_id=? AND revoked_at IS NULL ORDER BY created_at DESC').bind(u.id).all<any>(),
    c.env.DB.prepare('SELECT COUNT(*) n FROM users WHERE referred_by=?').bind(u.id).first<{ n: number }>(),
  ]);
  const [scans, mons] = await Promise.all([
    c.env.DB.prepare('SELECT id, hostname, kind, status, grade, score, created_at FROM scans WHERE user_id=? ORDER BY created_at DESC LIMIT 50').bind(u.id).all<any>(),
    c.env.DB.prepare('SELECT m.id, m.hostname, m.frequency, m.next_run_at, m.webhook_url, s.grade FROM monitors m LEFT JOIN scans s ON s.id=m.last_scan_id WHERE m.user_id=? AND m.active=1').bind(u.id).all<any>(),
  ]);
  const fmt = (t: number) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });
  return page(c, 'Mon compte', html`
${c.req.query('achat') === 'ok' ? msg('Paiement reçu, vos crédits sont ajoutés dès confirmation de Stripe (quelques secondes).') : ''}
<div class="card"><h2>Nouvelle analyse</h2>${scanForm(c.env.TURNSTILE_SITEKEY, isAdmin(c.env, u.email) ? 0 : COSTS.passive)}</div>
<div class="card"><h2>Historique</h2>${scans.results.length ? html`<table><tr><th></th><th>Site</th><th>Type</th><th>Date</th><th></th></tr>
${scans.results.map((s) => html`<tr><td>${gradeBadge(s.grade)}</td><td>${s.hostname}</td><td>${s.kind === 'passive' ? 'Passive' : 'Approfondie'}</td><td>${fmt(s.created_at)}</td>
<td>${s.status === 'done' ? html`<a href="/scan/${s.id}">Rapport</a>` : s.status === 'failed' ? html`<span class="mut">Échec (remboursé)</span>` : 'En cours…'}</td></tr>`)}</table>` : html`<p class="mut">Aucune analyse pour l'instant.</p>`}</div>
<div class="card" id="surveillance"><h2>Surveillance</h2>${mons.results.length ? html`<div class="tbl"><table>${mons.results.map((m) => html`<tr><td>${gradeBadge(m.grade)}</td><td>${m.hostname}</td><td>${m.frequency === 'daily' ? 'Quotidienne' : 'Hebdomadaire'}</td><td class="mut">prochain : ${fmt(m.next_run_at)}</td>
<td><div class="row" style="justify-content:flex-end">${m.webhook_url ? html`<form method="post" action="/surveillance/${m.id}/test" style="margin:0"><button class="btn ghost sm">Tester l'alerte</button></form>` : ''}<form method="post" action="/surveillance/${m.id}/stop" style="margin:0"><button class="btn sec sm">Arrêter</button></form></div></td></tr>`)}</table></div>` : ''}
<form method="post" action="/surveillance" class="row" style="margin-top:12px"><input type="text" name="host" placeholder="site à surveiller" required>
<select name="frequency" style="width:170px"><option value="weekly">Hebdomadaire</option><option value="daily">Quotidienne</option></select>
<input type="text" name="webhook" placeholder="Webhook Slack / Teams / Discord (facultatif)" style="flex-basis:100%"><button class="btn">Surveiller</button></form>
<p class="mut small">${COSTS.monitor} crédit par contrôle (inclus en Pro). Alerte par e-mail et sur votre canal Slack, Teams ou Discord si la note baisse, si un point se dégrade, si un nouveau port s'ouvre, si un certificat est émis pour votre domaine ou s'il expire bientôt.</p></div>
${proAccountCard(await account(c.env, u), isAdmin(c.env, u.email))}
<div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
<div class="card" style="margin:0"><h2>Parrainage</h2><p class="mut">Invitez vos contacts : ${REFERRAL_BONUS} crédits pour vous et ${REFERRAL_BONUS} pour eux à l'inscription. ${refs?.n ?? 0} filleul(s) à ce jour.</p>
<pre>${c.env.APP_URL}/?ref=${code}</pre></div>
<div class="card" style="margin:0" id="api"><h2>API</h2><p class="mut">Lancez vos analyses depuis vos outils. <a href="/api">Documentation</a></p>
${keys.results.map((k: any) => html`<div class="row small" style="justify-content:space-between;border-top:1px solid var(--line);padding:8px 0"><code>${k.prefix}…</code><span class="mut">${k.last_used_at ? 'utilisée ' + fmt(k.last_used_at) : 'jamais utilisée'}</span>
<form method="post" action="/compte/api-keys/${k.id}/revoke" style="margin:0"><button class="btn ghost sm">Révoquer</button></form></div>`)}
<form method="post" action="/compte/api-keys" style="margin-top:10px"><button class="btn sec sm">Créer une clé API</button></form></div></div>
<div class="cta-band" id="credits"><div><h2>Crédits et offre Pro</h2><p class="mut">Rechargez des crédits sans expiration ou passez Pro pour inclure surveillance, cartographie et sosies.</p></div><a class="btn" href="/tarifs">Voir les tarifs</a></div>`, 200, 'compte');
});

r.post('/achat/:pack', async (c) => {
  const r = needUser(c); if (r) return r;
  const url = await createCheckout(c.env, c.get('user')!, c.req.param('pack'));
  return url ? c.redirect(url, 303) : page(c, 'Paiement', msg('Paiement indisponible pour le moment.', true), 503);
});

r.post('/surveillance', async (c) => {
  const r = needUser(c); if (r) return r;
  const f = await c.req.parseBody();
  const host = normalizeHost(String(f.host ?? ''));
  if (!host) return page(c, 'Surveillance', msg('Nom de domaine invalide.', true), 400);
  const freq = f.frequency === 'daily' ? 'daily' : 'weekly';
  const webhook = String(f.webhook ?? '').trim() || null;
  if (webhook && !(await validWebhook(webhook))) return flash(c, '/compte', 'Webhook invalide (URL https publique attendue).', false);
  await c.env.DB.prepare(`INSERT INTO monitors (id, user_id, hostname, frequency, next_run_at, created_at, webhook_url) VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(user_id, hostname) DO UPDATE SET active=1, frequency=excluded.frequency, next_run_at=excluded.next_run_at, webhook_url=excluded.webhook_url`)
    .bind(uuid(), c.get('user')!.id, host, freq, now(), now(), webhook).run();
  return flash(c, '/compte', `Surveillance de ${host} activée.`);
});

r.post('/surveillance/:id/stop', async (c) => {
  const r = needUser(c); if (r) return r;
  await c.env.DB.prepare('UPDATE monitors SET active=0 WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user')!.id).run();
  return flash(c, '/compte', 'Surveillance arrêtée.');
});

r.get('/domaines', async (c) => {
  const r = needUser(c); if (r) return r;
  const ds = await c.env.DB.prepare('SELECT * FROM domains WHERE user_id=? ORDER BY created_at DESC').bind(c.get('user')!.id).all<any>();
  return page(c, 'Domaines', html`<div class="card"><h2>Domaines vérifiés</h2>
<p class="mut">L'analyse approfondie (TLS complet, ports, fichiers sensibles) n'est possible que sur un domaine dont vous prouvez la propriété.</p>
<form method="post" action="/domaines" class="row"><input type="text" name="host" placeholder="mon-site.fr" required><button class="btn">Ajouter</button></form></div>
${ds.results.map((d) => html`<div class="card"><h2>${d.hostname} ${d.verified_at ? html`<span class="st pass">Vérifié</span>` : html`<span class="st warn">À vérifier</span>`}</h2>
${d.verified_at ? html`<form method="post" action="/scan" data-scan><input type="hidden" name="host" value="${d.hostname}"><input type="hidden" name="kind" value="active">
<button class="btn">Lancer l'analyse approfondie${isAdmin(c.env, c.get('user')!.email) ? '' : ` (${COSTS.active} crédits)`}</button></form>
<p class="mut small" style="margin-top:8px">TLS complet, 100 ports courants, ${'25'} emplacements sensibles (.git, .env, sauvegardes…), modèles nuclei non intrusifs. 3 à 6 minutes.</p>` : html`
<p>Ajoutez <b>l'une</b> de ces deux preuves, puis cliquez sur Vérifier :</p>
<p class="mut small">1. Enregistrement DNS TXT</p><pre>_cyberalis.${d.hostname}  TXT  "cyberalis-verify=${d.verify_token}"</pre>
<p class="mut small">2. Fichier https://${d.hostname}/.well-known/cyberalis-verify.txt contenant :</p><pre>cyberalis-verify=${d.verify_token}</pre>
<form method="post" action="/domaines/${d.id}/verifier" style="margin-top:12px"><button class="btn">Vérifier</button></form>`}</div>`)}`, 200, 'domaines');
});

r.post('/domaines', async (c) => {
  const r = needUser(c); if (r) return r;
  const host = normalizeHost(String((await c.req.parseBody()).host ?? ''));
  if (!host) return page(c, 'Domaines', msg('Nom de domaine invalide.', true), 400);
  await c.env.DB.prepare('INSERT OR IGNORE INTO domains (id, user_id, hostname, verify_token, created_at) VALUES (?,?,?,?,?)')
    .bind(uuid(), c.get('user')!.id, host, randomToken(18), now()).run();
  return c.redirect('/domaines', 303);
});

r.post('/domaines/:id/verifier', async (c) => {
  const r = needUser(c); if (r) return r;
  const d = await c.env.DB.prepare('SELECT * FROM domains WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user')!.id).first<any>();
  if (!d) return c.redirect('/domaines', 303);
  if (await checkOwnership(d.hostname, d.verify_token)) {
    await c.env.DB.prepare('UPDATE domains SET verified_at=? WHERE id=?').bind(now(), d.id).run();
    return flash(c, '/domaines', `${d.hostname} vérifié.`);
  }
  return flash(c, '/domaines', 'Preuve introuvable. La propagation DNS peut prendre quelques minutes.', false);
});

  return r;
}
