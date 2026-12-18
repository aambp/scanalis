import { Hono } from 'hono';
import { html } from 'hono/html';
import { consumeMagicLink, currentUser, logout, requestMagicLink, verifyTurnstile } from './auth';
import { balance, debitAndCreateScan, refundScan } from './credits';
import { doh, txtValues } from './dns';
import { normalizeHost } from './guard';
import { COSTS, type Env, type User, isAdmin, now, randomToken, sha256, uuid } from './lib';
import { adminRoutes } from './admin';
import { runActiveScan, runUserScan } from './runscan';
import { ndjson } from './stream';
import { cgu, confidentialite, mentions } from './legal';
import { DOCS, helpIndex, helpPage } from './help';
import { runA11y } from './a11y';
import { exposure, exposureAdvice } from './exposure';
import { INFRA_COST, infraChecks, mapIp, normalizeIp, runInfra } from './infra';
import { isPrivateIp } from './guard';
import { isProUser } from './pro';
import { grade as gradeChecks } from './scan/grade';
import { EMAIL_LOGO_PNG } from './email-logo';
import { account, monthlyReports, proAccountCard, proRoutes } from './pro';
import { checkOwnership } from './ownership';
import { engineCallback, reapStaleEngineScans } from './engine';
export { Engine } from './engine';
import { captureRef, growthRoutes, historyChart, REFERRAL_BONUS, referralCode, validWebhook } from './growth';
import { runMonitors } from './monitor';
import { passiveScan, ScanError } from './scan/passive';
import type { ScanResult } from './scan/types';
import { createCheckout, handleStripeEvent, verifyStripeSignature } from './stripe';
import { gradeBadge, landing, layout, LOGO, pricing, report, scanForm } from './ui';

type App = { Bindings: Env; Variables: { user: User | null } };
const app = new Hono<App>();

// Ancien nom : scanalis.amn-conseil.fr redirige vers cyberalis (sauf webhooks, rappels moteur, API et badges déjà intégrés)
app.use('*', async (c, next) => {
  const u = new URL(c.req.url);
  if (u.hostname === 'scanalis.amn-conseil.fr' && !c.env.APP_URL.includes(u.hostname) && !/^\/(stripe\/|internal\/|api\/v1|badge\/)/.test(u.pathname))
    return c.redirect(`${c.env.APP_URL}${u.pathname}${u.search}`, 301);
  await next();
});

app.use('*', async (c, next) => {
  captureRef(c);
  c.set('user', await currentUser(c));
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

const page = async (c: any, title: string, body: any, status = 200, active?: string) => {
  const user = c.get('user') as User | null;
  const admin = isAdmin(c.env, user?.email);
  return c.html(layout(title, body, { user, admin, active, balance: user && !admin ? await balance(c.env, user.id) : 0, sitekey: c.env.TURNSTILE_SITEKEY }), status);
};
const flash = (c: any, path: string, m: string, ok = true) => {
  const [p, hash] = path.split('#');
  return c.redirect(`${p}${p.includes('?') ? '&' : '?'}${ok ? 'ok' : 'err'}=${encodeURIComponent(m)}${hash ? '#' + hash : ''}`, 303);
};
const needUser = (c: any) => (c.get('user') ? null : c.redirect('/connexion'));
const msg = (t: string, err = false) => html`<div class="alert ${err ? 'err' : ''}">${t}</div>`;

app.get('/email-logo.png', (c) => c.body(Uint8Array.from(atob(EMAIL_LOGO_PNG), (ch) => ch.charCodeAt(0)), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' }));
app.get('/favicon.svg', (c) => c.body(String(LOGO).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 200, { 'content-type': 'image/svg+xml' }));

app.get('/api/exposure', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  return c.json(await exposure(c.req.raw));
});

app.post('/api/exposure/ai', async (c) => {
  if (!c.env.AI) return c.json({ error: 'IA indisponible.' }, 503);
  const ipHash = await sha256((c.req.header('cf-connecting-ip') ?? 'x') + ':expo-ai');
  const n = await c.env.DB.prepare(`SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND hostname='expo-ai' AND created_at > ?`).bind(ipHash, now() - 86400_000).first<{ n: number }>();
  if ((n?.n ?? 0) >= 5) return c.json({ error: 'Limite de 5 conseils IA par jour atteinte.' }, 429);
  const body: any = await c.req.json().catch(() => ({}));
  try {
    const text = await exposureAdvice(c.env, c.req.raw, !!body.rtcLeak);
    if (!text) throw new Error('vide');
    await c.env.DB.prepare(`INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, 'expo-ai', ?)`).bind(ipHash, now()).run();
    return c.json({ text });
  } catch (e) { console.error('expo-ai', e); return c.json({ error: 'L\'IA n\'a pas pu répondre, réessayez.' }, 502); }
});

app.get('/', (c) => {
  const cf: any = (c.req.raw as any).cf ?? {};
  const v = { ip: c.req.header('cf-connecting-ip'), country: cf.country, city: cf.city, org: cf.asOrganization, asn: cf.asn };
  c.header('Cache-Control', 'private, no-store');
  return page(c, 'Vérifiez la sécurité de votre site', landing(!!c.get('user'), c.env.FREE_CREDITS, c.env.TURNSTILE_SITEKEY, v));
});

// ---------- Auth ----------
app.get('/connexion', (c) => c.get('user') ? c.redirect('/compte') : page(c, 'Connexion', html`<div class="card" style="max-width:460px;margin:40px auto;padding:32px"><div style="text-align:center;margin-bottom:18px">${LOGO}<h2 style="margin:10px 0 4px">${c.req.query('envoye') ? 'Consultez vos e-mails' : 'Connexion ou inscription'}</h2>
<p class="mut" style="margin:0">${c.req.query('envoye') ? 'Cliquez sur le lien reçu (valable 15 minutes).' : `Recevez un lien de connexion par e-mail, sans mot de passe. ${c.env.FREE_CREDITS} analyses offertes à l'inscription.`}</p></div>
<form method="post" action="/auth/request"><input type="email" name="email" placeholder="vous@exemple.fr" required>
${c.env.TURNSTILE_SITEKEY ? html`<div class="cf-turnstile" data-sitekey="${c.env.TURNSTILE_SITEKEY}" style="margin-top:10px"></div>` : ''}
<button class="btn" style="margin-top:12px;width:100%">Recevoir le lien</button></form></div>`, 200, 'connexion'));

app.post('/auth/request', async (c) => {
  const f = await c.req.parseBody();
  if (!(await verifyTurnstile(c.env, f['cf-turnstile-response'] as string, c.req.header('cf-connecting-ip'))))
    return page(c, 'Connexion', msg('Vérification anti-robot échouée, réessayez.', true), 400);
  const ok = await requestMagicLink(c.env, String(f.email ?? ''));
  return ok ? flash(c, '/connexion?envoye=1', 'Lien envoyé ! Vérifiez votre boîte (et les indésirables).') : flash(c, '/connexion', 'Adresse e-mail invalide.', false);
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
  const [code, keys, refs] = await Promise.all([
    referralCode(c.env, u.id),
    c.env.DB.prepare('SELECT id, prefix, created_at, last_used_at FROM api_keys WHERE user_id=? AND revoked_at IS NULL ORDER BY created_at DESC').bind(u.id).all<any>(),
    c.env.DB.prepare('SELECT COUNT(*) n FROM users WHERE referred_by=?').bind(u.id).first<{ n: number }>(),
  ]);
  const [scans, mons] = await Promise.all([
    c.env.DB.prepare('SELECT id, hostname, kind, status, grade, score, created_at FROM scans WHERE user_id=? ORDER BY created_at DESC LIMIT 50').bind(u.id).all<any>(),
    c.env.DB.prepare('SELECT m.id, m.hostname, m.frequency, m.next_run_at, s.grade FROM monitors m LEFT JOIN scans s ON s.id=m.last_scan_id WHERE m.user_id=? AND m.active=1').bind(u.id).all<any>(),
  ]);
  const fmt = (t: number) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });
  return page(c, 'Mon compte', html`
${c.req.query('achat') === 'ok' ? msg('Paiement reçu, vos crédits sont ajoutés dès confirmation de Stripe (quelques secondes).') : ''}
<div class="card"><h2>Nouvelle analyse</h2>${scanForm(c.env.TURNSTILE_SITEKEY, isAdmin(c.env, u.email) ? 0 : COSTS.passive)}</div>
<div class="card"><h2>Historique</h2>${scans.results.length ? html`<table><tr><th></th><th>Site</th><th>Type</th><th>Date</th><th></th></tr>
${scans.results.map((s) => html`<tr><td>${gradeBadge(s.grade)}</td><td>${s.hostname}</td><td>${s.kind === 'passive' ? 'Passive' : 'Approfondie'}</td><td>${fmt(s.created_at)}</td>
<td>${s.status === 'done' ? html`<a href="/scan/${s.id}">Rapport</a>` : s.status === 'failed' ? html`<span class="mut">Échec (remboursé)</span>` : 'En cours…'}</td></tr>`)}</table>` : html`<p class="mut">Aucune analyse pour l'instant.</p>`}</div>
<div class="card"><h2>Surveillance</h2>${mons.results.length ? html`<table>${mons.results.map((m) => html`<tr><td>${gradeBadge(m.grade)}</td><td>${m.hostname}</td><td>${m.frequency === 'daily' ? 'Quotidienne' : 'Hebdomadaire'}</td><td class="mut">prochain : ${fmt(m.next_run_at)}</td>
<td><form method="post" action="/surveillance/${m.id}/stop" style="margin:0"><button class="btn sec">Arrêter</button></form></td></tr>`)}</table>` : ''}
<form method="post" action="/surveillance" class="row" style="margin-top:12px"><input type="text" name="host" placeholder="site à surveiller" required>
<select name="frequency" style="width:170px"><option value="weekly">Hebdomadaire</option><option value="daily">Quotidienne</option></select>
<input type="text" name="webhook" placeholder="Webhook Slack / Teams / Discord (facultatif)" style="flex-basis:100%"><button class="btn">Surveiller</button></form>
<p class="mut small">${COSTS.monitor} crédit par contrôle. Alerte e-mail si la note baisse ou si le certificat expire sous 14 jours.</p></div>
${proAccountCard(await account(c.env, u), isAdmin(c.env, u.email))}
<div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
<div class="card" style="margin:0"><h2>Parrainage</h2><p class="mut">Invitez vos contacts : ${REFERRAL_BONUS} crédits pour vous et ${REFERRAL_BONUS} pour eux à l'inscription. ${refs?.n ?? 0} filleul(s) à ce jour.</p>
<pre>${c.env.APP_URL}/?ref=${code}</pre></div>
<div class="card" style="margin:0" id="api"><h2>API</h2><p class="mut">Lancez vos analyses depuis vos outils. <a href="/api">Documentation</a></p>
${keys.results.map((k: any) => html`<div class="row small" style="justify-content:space-between;border-top:1px solid var(--line);padding:8px 0"><code>${k.prefix}…</code><span class="mut">${k.last_used_at ? 'utilisée ' + fmt(k.last_used_at) : 'jamais utilisée'}</span>
<form method="post" action="/compte/api-keys/${k.id}/revoke" style="margin:0"><button class="btn ghost sm">Révoquer</button></form></div>`)}
<form method="post" action="/compte/api-keys" style="margin-top:10px"><button class="btn sec sm">Créer une clé API</button></form></div></div>
<h2 id="credits" style="margin-top:24px">Acheter des crédits</h2>${pricing(true)}`, 200, 'compte');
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
  if (!host) return flash(c, '/compte', 'Nom de domaine invalide (ex. : mon-site.fr).', false);
  if (f.kind === 'active') {
    const a = await runActiveScan(c.env, u, host);
    if (a.ok) return c.redirect(`/scan/${a.scanId}`, 303);
    return flash(c, a.code === 'unverified' ? '/domaines' : '/compte', a.message, false);
  }
  const r2 = await runUserScan(c.env, u, host);
  if (r2.ok) return c.redirect(`/scan/${r2.scanId}`, 303);
  if (r2.code === 'credits') return page(c, 'Crédits insuffisants', html`${msg('Crédits insuffisants : rechargez pour continuer.', true)}${pricing(true)}`, 402);
  return flash(c, '/compte', r2.message, false);
});

app.post('/scan/stream', async (c) => {
  const u = c.get('user');
  if (!u) return c.json({ t: 'error', message: 'Session expirée, reconnectez-vous.' }, 401);
  const f = await c.req.parseBody();
  if (!(await verifyTurnstile(c.env, f['cf-turnstile-response'] as string, c.req.header('cf-connecting-ip'))))
    return c.json({ t: 'error', message: 'Vérification anti-robot échouée.' }, 400);
  const host = normalizeHost(String(f.host ?? ''));
  if (!host) return c.json({ t: 'error', message: 'Nom de domaine invalide (ex. : mon-site.fr).' }, 400);
  return ndjson(c.executionCtx, async (log) => {
    const r = await runUserScan(c.env, u, host, log);
    if (r.ok) return { url: `/scan/${r.scanId}` };
    if (r.code === 'credits') return { url: '/compte?err=' + encodeURIComponent('Crédits insuffisants : rechargez pour continuer.') + '#credits' };
    throw new Error(r.message);
  });
});

app.get('/scan/:id', async (c) => {
  const r = needUser(c); if (r) return r;
  const s = await c.env.DB.prepare(`SELECT * FROM scans WHERE id=? AND user_id=?`).bind(c.req.param('id'), c.get('user')!.id).first<any>();
  if (!s || s.status === 'failed') return page(c, 'Introuvable', msg(s ? `Analyse échouée : ${s.error ?? ''} (crédits remboursés).` : 'Rapport introuvable.', true), 404);
  if (s.status !== 'done') {
    c.header('Refresh', '6');
    const mins = Math.max(0, Math.round((Date.now() - s.created_at) / 60000));
    return page(c, 'Analyse approfondie en cours', html`<div class="card" style="text-align:center;padding:40px">
<div class="radar" style="border-color:color-mix(in srgb,var(--a) 50%,transparent)"><i class="sweep"></i><i class="blip b1"></i><i class="blip b2"></i><i class="blip b3"></i></div>
<h1 style="font-size:28px">Analyse approfondie de ${s.hostname}</h1>
<p class="mut">TLS complet, ports exposés, fichiers sensibles et vulnérabilités connues. Comptez 3 à 6 minutes${mins ? ` (démarrée il y a ${mins} min)` : ''}.<br>Vous pouvez fermer cette page : le rapport apparaîtra dans votre historique.</p>
<div class="bar" style="max-width:420px;margin:18px auto 0"><i style="width:${Math.min(95, 8 + mins * 18)}%"></i></div></div>`);
  }
  const res = JSON.parse(s.result_json) as ScanResult;
  const hist = await historyChart(c.env, s.user_id, s.hostname, s.id);
  const acc = await account(c.env, c.get('user'));
  const brand = acc.pro ? { name: acc.brand_name, color: acc.brand_color, logo: acc.brand_logo } : undefined;
  return page(c, `Rapport ${s.hostname}`, html`${report(res, { date: s.created_at, owner: true, scanId: s.id, brand, shareUrl: s.share_token ? `${c.env.APP_URL}/r/${s.share_token}` : undefined })}${hist}`);
});

app.post('/scan/:id/a11y', async (c) => {
  const r = needUser(c); if (r) return r;
  const res = await runA11y(c.env, c.get('user')!, c.req.param('id'));
  return flash(c, `/scan/${c.req.param('id')}${res.ok ? '#c-a11y' : ''}`, res.message, res.ok);
});

app.post('/scan/:id/infra/stream', async (c) => {
  const u = c.get('user'); if (!u) return c.json({ t: 'error', message: 'Session expirée.' }, 401);
  const id = c.req.param('id');
  return ndjson(c.executionCtx, async (log) => {
    const res = await runInfra(c.env, u, id, log);
    if (!res.ok) throw new Error(res.message);
    return { url: `/scan/${id}?ok=${encodeURIComponent(res.message)}#infra` };
  });
});

app.post('/scan/:id/a11y/stream', async (c) => {
  const u = c.get('user'); if (!u) return c.json({ t: 'error', message: 'Session expirée.' }, 401);
  const id = c.req.param('id');
  return ndjson(c.executionCtx, async (log) => {
    const res = await runA11y(c.env, u, id, log);
    if (!res.ok) throw new Error(res.message);
    return { url: `/scan/${id}?ok=${encodeURIComponent(res.message)}#c-a11y` };
  });
});

app.post('/ip/stream', async (c) => {
  const u = c.get('user'); if (!u) return c.json({ t: 'error', message: 'Session expirée.' }, 401);
  const ip = normalizeIp(String((await c.req.parseBody()).ip ?? ''));
  if (!ip || isPrivateIp(ip)) return c.json({ t: 'error', message: 'Adresse IP publique invalide.' }, 400);
  const free = isAdmin(c.env, u.email) || (await isProUser(c.env, u));
  const scanId = uuid();
  if (!(await debitAndCreateScan(c.env, { scanId, userId: u.id, hostname: ip, kind: 'passive', cost: free ? 0 : INFRA_COST })))
    return c.json({ t: 'error', message: `Crédits insuffisants (${INFRA_COST} nécessaires).` }, 402);
  return ndjson(c.executionCtx, async (log) => {
    try {
      const inf = await mapIp(ip, log);
      const checks = infraChecks(inf);
      const g = gradeChecks(checks);
      await c.env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, finished_at=? WHERE id=?`)
        .bind(g.score, g.grade, JSON.stringify({ hostname: ip, checks, ...g, durationMs: 0, infra: inf, ipOnly: true }), now(), scanId).run();
      return { url: `/scan/${scanId}#infra` };
    } catch (e: any) {
      await refundScan(c.env, scanId, e?.message ?? 'erreur');
      throw new Error('Analyse IP impossible pour le moment. Crédits remboursés.');
    }
  });
});

app.post('/scan/:id/infra', async (c) => {
  const r = needUser(c); if (r) return r;
  const res = await runInfra(c.env, c.get('user')!, c.req.param('id'));
  return flash(c, `/scan/${c.req.param('id')}${res.ok ? '#infra' : ''}`, res.message, res.ok);
});

// ---------- Analyse d'une adresse IP ----------
app.get('/ip', async (c) => {
  if (!c.get('user')) return flash(c, '/connexion', 'Connectez-vous pour analyser une adresse IP (3 analyses offertes à l\'inscription).', false);
  const u = c.get('user')!;
  const free = isAdmin(c.env, u.email) || (await isProUser(c.env, u));
  return page(c, 'Analyse IP', html`<div class="card"><div class="k">Analyse IP</div><h1 style="font-size:32px">Que révèle votre adresse IP ?</h1>
<p class="mut">Propriétaire du réseau, pays, nom inverse, ports ouverts, vulnérabilités connues et <b>autres sites hébergés sur la même IP</b> (hébergement mutualisé). ${free ? 'Inclus dans votre offre.' : `${INFRA_COST} crédits par analyse.`}</p>
<form method="post" action="/ip" class="row" data-scan data-stream data-title="ANALYSE IP" data-mode="ip"><input type="text" name="ip" value="${(c.req.query('ip') ?? '').slice(0, 45)}" placeholder="217.160.0.92" required inputmode="decimal"><button class="btn">Analyser l'IP</button></form></div>`, 200, 'ip');
});

app.post('/ip', async (c) => {
  const r = needUser(c); if (r) return r;
  const u = c.get('user')!;
  const ip = normalizeIp(String((await c.req.parseBody()).ip ?? ''));
  if (!ip || isPrivateIp(ip)) return flash(c, '/ip', 'Adresse IP publique invalide.', false);
  const free = isAdmin(c.env, u.email) || (await isProUser(c.env, u));
  const scanId = uuid();
  if (!(await debitAndCreateScan(c.env, { scanId, userId: u.id, hostname: ip, kind: 'passive', cost: free ? 0 : INFRA_COST })))
    return flash(c, '/compte#credits', `Crédits insuffisants (${INFRA_COST} nécessaires).`, false);
  try {
    const inf = await mapIp(ip);
    const checks = infraChecks(inf);
    const g = gradeChecks(checks);
    const res = { hostname: ip, checks, ...g, durationMs: 0, infra: inf, ipOnly: true };
    await c.env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, finished_at=? WHERE id=?`).bind(g.score, g.grade, JSON.stringify(res), now(), scanId).run();
    return c.redirect(`/scan/${scanId}#infra`, 303);
  } catch (e: any) {
    await refundScan(c.env, scanId, e?.message ?? 'erreur');
    return flash(c, '/ip', 'Analyse IP impossible pour le moment. Crédits remboursés.', false);
  }
});

app.post('/scan/:id/partage', async (c) => {
  const r = needUser(c); if (r) return r;
  await c.env.DB.prepare('UPDATE scans SET share_token=COALESCE(share_token, ?) WHERE id=? AND user_id=?').bind(randomToken(16), c.req.param('id'), c.get('user')!.id).run();
  return flash(c, `/scan/${c.req.param('id')}`, 'Lien de partage créé.');
});

app.get('/r/:token', async (c) => {
  const s = await c.env.DB.prepare(`SELECT * FROM scans WHERE share_token=? AND status='done'`).bind(c.req.param('token')).first<any>();
  if (!s) return page(c, 'Introuvable', msg('Rapport introuvable ou lien révoqué.', true), 404);
  c.header('X-Robots-Tag', 'noindex');
  const ow = await c.env.DB.prepare('SELECT id, email FROM users WHERE id=?').bind(s.user_id).first<User>();
  const acc = await account(c.env, ow);
  const brand = acc.pro ? { name: acc.brand_name, color: acc.brand_color, logo: acc.brand_logo } : undefined;
  return page(c, `Rapport ${s.hostname}`, report(JSON.parse(s.result_json), { date: s.created_at, owner: false, scanId: s.id, brand }));
});

// ---------- Surveillance ----------
app.post('/surveillance', async (c) => {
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

app.post('/surveillance/:id/stop', async (c) => {
  const r = needUser(c); if (r) return r;
  await c.env.DB.prepare('UPDATE monitors SET active=0 WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user')!.id).run();
  return flash(c, '/compte', 'Surveillance arrêtée.');
});

// ---------- Domaines (vérification de propriété) ----------
app.get('/domaines', async (c) => {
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

app.post('/domaines', async (c) => {
  const r = needUser(c); if (r) return r;
  const host = normalizeHost(String((await c.req.parseBody()).host ?? ''));
  if (!host) return page(c, 'Domaines', msg('Nom de domaine invalide.', true), 400);
  await c.env.DB.prepare('INSERT OR IGNORE INTO domains (id, user_id, hostname, verify_token, created_at) VALUES (?,?,?,?,?)')
    .bind(uuid(), c.get('user')!.id, host, randomToken(18), now()).run();
  return c.redirect('/domaines', 303);
});

app.post('/domaines/:id/verifier', async (c) => {
  const r = needUser(c); if (r) return r;
  const d = await c.env.DB.prepare('SELECT * FROM domains WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user')!.id).first<any>();
  if (!d) return c.redirect('/domaines', 303);
  if (await checkOwnership(d.hostname, d.verify_token)) {
    await c.env.DB.prepare('UPDATE domains SET verified_at=? WHERE id=?').bind(now(), d.id).run();
    return flash(c, '/domaines', `${d.hostname} vérifié.`);
  }
  return flash(c, '/domaines', 'Preuve introuvable. La propagation DNS peut prendre quelques minutes.', false);
});

// ---------- Stripe ----------
app.route('/admin', adminRoutes(page, flash));
app.route('/', growthRoutes(page, flash));
app.route('/', proRoutes(page, flash));

app.post('/internal/engine/:id', async (c) => {
  const ok = await engineCallback(c.env, c.req.param('id'), await c.req.json().catch(() => null));
  return c.json({ ok }, ok ? 200 : 403);
});

app.post('/stripe/webhook', async (c) => {
  if (!c.env.STRIPE_WEBHOOK_SECRET) return c.text('not configured', 503);
  const payload = await c.req.text();
  if (!(await verifyStripeSignature(c.env.STRIPE_WEBHOOK_SECRET, payload, c.req.header('stripe-signature') ?? null))) return c.text('bad signature', 400);
  const result = await handleStripeEvent(c.env, JSON.parse(payload));
  return c.json({ received: true, result });
});

// ---------- Pages statiques ----------
app.get('/bot', (c) => page(c, 'Notre robot', html`<div class="card"><h2>Cyberalis/1.0</h2>
<p>Ce robot effectue, à la demande d'un utilisateur, une analyse <b>passive</b> : il charge la page d'accueil, /.well-known/security.txt et consulte les DNS publics, comme un navigateur. Aucune tentative d'intrusion.</p>
<p>Les analyses approfondies ne visent que des domaines dont le propriétaire a prouvé le contrôle.</p>
<p>Contact abus : <a href="mailto:aam@amn-conseil.fr">aam@amn-conseil.fr</a></p></div>`));

app.get('/cgu', (c) => page(c, 'CGU / CGV', cgu));
app.get('/aide', (c) => page(c, 'Centre d\'aide sécurité web', helpIndex));
app.get('/aide/:slug', (c) => { const d = DOCS.find((x) => x.slug === c.req.param('slug')); return d ? page(c, d.title, helpPage(d)) : c.notFound(); });
app.get('/robots.txt', (c) => c.text(`User-agent: *\nAllow: /\nDisallow: /compte\nDisallow: /admin\nDisallow: /scan/\nDisallow: /r/\nSitemap: ${c.env.APP_URL}/sitemap.xml\n`));
app.get('/sitemap.xml', (c) => c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', '/aide', '/api', '/cgu', '/mentions-legales', '/confidentialite', ...DOCS.map((d) => '/aide/' + d.slug)].map((p) => `<url><loc>${c.env.APP_URL}${p}</loc></url>`).join('')}</urlset>`, 200, { 'content-type': 'application/xml' }));
app.get('/mentions-legales', (c) => page(c, 'Mentions légales', mentions));
app.get('/confidentialite', (c) => page(c, 'Confidentialité', confidentialite));

app.notFound((c) => page(c, 'Introuvable', msg('Page introuvable.', true), 404));
app.onError((err, c) => { console.error(err); return page(c, 'Erreur', msg('Une erreur est survenue.', true), 500); });

export default {
  fetch: app.fetch,
  scheduled: (_e: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(Promise.all([runMonitors(env), reapStaleEngineScans(env), monthlyReports(env, new Date(_e.scheduledTime))])),
};
