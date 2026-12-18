import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { html, raw } from 'hono/html';
import { balance } from './credits';
import { normalizeHost, isPrivateIp } from './guard';
import { type Env, type User, isAdmin, now, randomToken, sha256, uuid } from './lib';
import { runUserScan } from './runscan';
import { passiveScan, ScanError } from './scan/passive';
import type { ScanResult } from './scan/types';
import { doh } from './dns';
import { ndjson } from './stream';

type Page = (c: any, title: string, body: any, status?: number, active?: string) => Promise<Response>;
type Flash = (c: any, path: string, m: string, ok?: boolean) => Response;
type AppEnv = { Bindings: Env; Variables: { user: User | null } };

export const REFERRAL_BONUS = 5;
const REFERRAL_CAP = 20;
const ANON_PER_DAY = 3;

// ---------- Parrainage ----------
export async function referralCode(env: Env, userId: string): Promise<string> {
  const r = await env.DB.prepare('SELECT referral_code FROM users WHERE id=?').bind(userId).first<{ referral_code: string | null }>();
  if (r?.referral_code) return r.referral_code;
  const code = randomToken(6).replace(/[-_]/g, 'x').slice(0, 8);
  await env.DB.prepare('UPDATE users SET referral_code=COALESCE(referral_code, ?) WHERE id=?').bind(code, userId).run();
  return (await env.DB.prepare('SELECT referral_code FROM users WHERE id=?').bind(userId).first<{ referral_code: string }>())!.referral_code;
}

/** Appelé à la création d'un compte : crédite parrain et filleul. */
export async function applyReferral(env: Env, newUserId: string, code: string | undefined) {
  if (!code || !/^[A-Za-z0-9]{4,12}$/.test(code)) return;
  const ref = await env.DB.prepare('SELECT id FROM users WHERE referral_code=?').bind(code).first<{ id: string }>();
  if (!ref || ref.id === newUserId) return;
  const count = await env.DB.prepare('SELECT COUNT(*) n FROM users WHERE referred_by=?').bind(ref.id).first<{ n: number }>();
  const t = now();
  const stmts = [
    env.DB.prepare('UPDATE users SET referred_by=? WHERE id=? AND referred_by IS NULL').bind(ref.id, newUserId),
    env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, ?, 'admin', 'Parrainage (filleul)', 'referral', ?)`).bind(newUserId, REFERRAL_BONUS, t),
  ];
  if ((count?.n ?? 0) < REFERRAL_CAP)
    stmts.push(env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, ?, 'admin', 'Parrainage (parrain)', 'referral', ?)`).bind(ref.id, REFERRAL_BONUS, t));
  await env.DB.batch(stmts);
}

// ---------- Historique ----------
export async function historyChart(env: Env, userId: string, host: string, currentId: string) {
  const rows = (await env.DB.prepare(`SELECT id, score, grade, created_at FROM scans WHERE user_id=? AND hostname=? AND status='done' ORDER BY created_at DESC LIMIT 12`).bind(userId, host).all<any>()).results.reverse();
  if (rows.length < 2) return '';
  const W = 640, H = 120, P = 18;
  const x = (i: number) => P + (i * (W - 2 * P)) / (rows.length - 1);
  const y = (s: number) => H - P - (s / 100) * (H - 2 * P);
  const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r.score).toFixed(1)}`).join(' ');
  const first = rows[0].score, last = rows[rows.length - 1].score, diff = last - first;
  const dots = rows.map((r, i) => `<a href="/scan/${r.id}"><circle cx="${x(i)}" cy="${y(r.score)}" r="${r.id === currentId ? 6 : 4}" fill="${r.id === currentId ? 'var(--a)' : 'var(--card)'}" stroke="var(--a)" stroke-width="2"><title>${new Date(r.created_at).toLocaleDateString('fr-FR')} : ${r.grade} (${r.score})</title></circle></a>`).join('');
  return html`<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Évolution</h2>
<span class="st ${diff > 0 ? 'pass' : diff < 0 ? 'fail' : 'info'}">${diff > 0 ? '+' : ''}${diff} pts sur ${rows.length} analyses</span></div>
${raw(`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;margin-top:10px"><line x1="${P}" x2="${W - P}" y1="${y(90)}" y2="${y(90)}" stroke="var(--line)" stroke-dasharray="4 4"/><text x="${W - P}" y="${y(90) - 4}" font-size="10" fill="var(--mut)" text-anchor="end">A</text><polyline points="${pts}" fill="none" stroke="var(--a)" stroke-width="2.5" stroke-linejoin="round"/>${dots}</svg>`)}</div>`;
}

// ---------- Webhooks ----------
export async function validWebhook(url: string): Promise<boolean> {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || !normalizeHost(u.hostname)) return false;
  try {
    const a = await doh(u.hostname, 'A');
    return !a.answers.filter((x) => x.type === 1).some((x) => isPrivateIp(x.data));
  } catch { return false; }
}

export async function sendWebhook(url: string, text: string) {
  await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(8000) });
}

// ---------- Badge ----------
const GCOL: Record<string, string> = { A: '#1f9d6b', B: '#5f9e2f', C: '#c9a21a', D: '#e07a1f', E: '#d6453d', F: '#8e1f28' };
function badgeSvg(grade: string | null) {
  const g = grade ?? '?', col = GCOL[g] ?? '#62708c';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="28" role="img" aria-label="Sécurité Cyberalis : ${g}"><title>Sécurité Cyberalis : ${g}</title>
<rect width="180" height="28" rx="6" fill="#15254a"/><rect x="146" width="34" height="28" rx="6" fill="${col}"/><rect x="146" width="8" height="28" fill="${col}"/>
<g transform="translate(5 3) scale(.34)"><path d="M32 4 9 13v16c0 15 10 26 23 31 13-5 23-16 23-31V13z" fill="#0b1630" stroke="#2ad4c0" stroke-width="4"/><path d="M19 31h8l4-9 5 17 4-8h5" fill="none" stroke="#2ad4c0" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></g>
<text x="31" y="18.5" fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" font-weight="700" textLength="106" lengthAdjust="spacingAndGlyphs">Sécurité Cyberalis</text>
<text x="163" y="19" fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="14" font-weight="800" text-anchor="middle">${g}</text></svg>`;
}

// ---------- API ----------
async function apiUser(c: any): Promise<User | null> {
  const h = c.req.header('authorization') ?? '';
  const key = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!key.startsWith('sk_cyberalis_') && !key.startsWith('sk_scanalis_')) return null;
  const row = await c.env.DB.prepare(`SELECT k.id kid, u.id, u.email FROM api_keys k JOIN users u ON u.id=k.user_id WHERE k.key_hash=? AND k.revoked_at IS NULL`).bind(await sha256(key)).first() as any;
  if (!row) return null;
  c.executionCtx.waitUntil(c.env.DB.prepare('UPDATE api_keys SET last_used_at=? WHERE id=?').bind(now(), row.kid).run());
  return { id: row.id, email: row.email };
}

const publicScan = (id: string, r: ScanResult) => ({
  id, hostname: r.hostname, grade: r.grade, score: r.score, tech: r.tech ?? [],
  checks: r.checks.map(({ id, category, title, status, detail, fix }) => ({ id, category, title, status, detail, fix })),
});

export function teaser(host: string, r: ScanResult, freeCredits: string) {
    const issues = r.checks.filter((x) => x.status === 'fail' || x.status === 'warn').sort((a, b) => (a.status === b.status ? b.weight - a.weight : a.status === 'fail' ? -1 : 1));
    const shown = issues.slice(0, 3), hidden = issues.length - shown.length;
    const col = GCOL[r.grade];
  return html`<div class="card" style="text-align:center;padding:36px">
<div class="mut small">Aperçu gratuit</div><h1 style="font-size:30px;margin:4px 0 16px">${host}</h1>
<div style="display:inline-grid;place-items:center;width:110px;height:110px;border-radius:28px;background:${col};color:#fff;font-size:60px;font-weight:800;box-shadow:0 12px 40px ${col}55">${r.grade}</div>
<p class="mut">Score ${r.score}/100 · ${issues.filter((x) => x.status === 'fail').length} point(s) critique(s) · ${issues.filter((x) => x.status === 'warn').length} à améliorer</p></div>
<div class="card"><h2>Les problèmes les plus importants</h2>${shown.length ? shown.map((x) => html`<div class="row" style="padding:10px 0;border-top:1px solid var(--line)"><span class="st ${x.status}">${x.status === 'fail' ? 'Critique' : 'À améliorer'}</span><b>${x.title}</b></div>`) : html`<p class="mut">Aucun problème majeur. Bravo !</p>`}
${hidden > 0 ? html`<div style="position:relative;margin-top:8px"><div style="filter:blur(5px);opacity:.6;pointer-events:none">${issues.slice(3, 6).map((x) => html`<div class="row" style="padding:10px 0;border-top:1px solid var(--line)"><span class="st ${x.status}">•••</span><b>${x.title}</b></div>`)}</div>
<div style="position:absolute;inset:0;display:grid;place-items:center"><b>+ ${hidden} autre(s) point(s) et tous les correctifs</b></div></div>` : ''}
<div style="text-align:center;margin-top:20px"><a class="btn" href="/connexion">Voir le rapport complet — ${freeCredits} analyses offertes</a></div></div>`;
}

export function growthRoutes(page: Page, flash: Flash) {
  const g = new Hono<AppEnv>();

  // Essai gratuit sans compte, en direct (NDJSON)
  g.post('/essai/stream', async (c) => {
    const f = await c.req.parseBody();
    const host = normalizeHost(String(f.host ?? ''));
    if (!host) return c.json({ t: 'error', message: 'Nom de domaine invalide (ex. : mon-site.fr).' }, 400);
    const ipHash = await sha256((c.req.header('cf-connecting-ip') ?? 'x') + ':scanalis');
    const n = await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND created_at > ?').bind(ipHash, now() - 86400_000).first<{ n: number }>();
    if ((n?.n ?? 0) >= ANON_PER_DAY) return c.json({ t: 'error', message: `Limite de ${ANON_PER_DAY} essais gratuits par jour atteinte : créez un compte pour continuer.` }, 429);
    const t0 = now();
    await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?,?,?)').bind(ipHash, host, t0).run();
    return ndjson(c.executionCtx, async (log) => {
      try {
        const r = await passiveScan(host, log);
        const res = await page(c, `Aperçu ${host}`, teaser(host, r, c.env.FREE_CREDITS));
        return { html: await res.text() };
      } catch (e: any) {
        await c.env.DB.prepare('DELETE FROM anon_scans WHERE ip_hash=? AND created_at=?').bind(ipHash, t0).run();
        throw new Error(e instanceof ScanError ? e.message : 'Analyse impossible pour le moment.');
      }
    });
  });

  // Essai gratuit sans compte (repli sans JavaScript)
  g.post('/essai', async (c) => {
    const f = await c.req.parseBody();
    const host = normalizeHost(String(f.host ?? ''));
    if (!host) return flash(c, '/', 'Nom de domaine invalide (ex. : mon-site.fr).', false);
    const ipHash = await sha256((c.req.header('cf-connecting-ip') ?? 'x') + ':scanalis');
    const n = await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND created_at > ?').bind(ipHash, now() - 86400_000).first<{ n: number }>();
    if ((n?.n ?? 0) >= ANON_PER_DAY) return flash(c, '/connexion', `Limite de ${ANON_PER_DAY} essais gratuits par jour atteinte : créez un compte pour continuer.`, false);
    const t0 = now();
    await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?,?,?)').bind(ipHash, host, t0).run();
    let r: ScanResult;
    try { r = await passiveScan(host); } catch (e: any) {
      await c.env.DB.prepare('DELETE FROM anon_scans WHERE ip_hash=? AND created_at=?').bind(ipHash, t0).run(); // un échec ne consomme pas d'essai
      return flash(c, '/', e instanceof ScanError ? e.message : 'Analyse impossible pour le moment.', false);
    }
    return page(c, `Aperçu ${host}`, teaser(host, r, c.env.FREE_CREDITS));
  });

  // Badge public
  g.post('/badge', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const host = normalizeHost(String((await c.req.parseBody()).host ?? ''));
    if (!host) return flash(c, '/compte', 'Domaine invalide.', false);
    await c.env.DB.prepare('INSERT OR IGNORE INTO badges (token, user_id, hostname, created_at) VALUES (?,?,?,?)').bind(randomToken(12), u.id, host, now()).run();
    return c.redirect(`/badge/config/${host}`, 303);
  });

  g.get('/badge/config/:host', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const b = await c.env.DB.prepare('SELECT token, hostname FROM badges WHERE user_id=? AND hostname=?').bind(u.id, c.req.param('host')).first<any>();
    if (!b) return c.notFound();
    const code = await referralCode(c.env, u.id);
    const snippet = `<a href="${c.env.APP_URL}/?ref=${code}" target="_blank" rel="noopener"><img src="${c.env.APP_URL}/badge/${b.token}.svg" alt="Sécurité vérifiée par Cyberalis" width="180" height="28"></a>`;
    return page(c, 'Badge', html`<div class="card"><h2>Badge de sécurité pour ${b.hostname}</h2>
<p class="mut">Affichez votre note sur votre site. Elle se met à jour à chaque nouvelle analyse (activez la surveillance pour la garder fraîche). Chaque visiteur qui clique et s'inscrit vous rapporte ${REFERRAL_BONUS} crédits.</p>
<p><img src="/badge/${b.token}.svg" alt="aperçu" width="180" height="28"></p><pre>${snippet}</pre></div>`);
  });

  g.get('/badge/:file', async (c) => {
    const token = c.req.param('file').replace(/\.svg$/, '');
    const s = await c.env.DB.prepare(`SELECT s.grade FROM badges b JOIN scans s ON s.user_id=b.user_id AND s.hostname=b.hostname AND s.status='done' WHERE b.token=? ORDER BY s.created_at DESC LIMIT 1`).bind(token).first<{ grade: string }>();
    return c.body(badgeSvg(s?.grade ?? null), 200, { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' });
  });

  // Clés API
  g.post('/compte/api-keys', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const n = await c.env.DB.prepare('SELECT COUNT(*) n FROM api_keys WHERE user_id=? AND revoked_at IS NULL').bind(u.id).first<{ n: number }>();
    if ((n?.n ?? 0) >= 5) return flash(c, '/compte#api', '5 clés actives maximum : révoquez-en une.', false);
    const key = `sk_cyberalis_${randomToken(24)}`;
    await c.env.DB.prepare('INSERT INTO api_keys (id, user_id, key_hash, prefix, created_at) VALUES (?,?,?,?,?)').bind(uuid(), u.id, await sha256(key), key.slice(0, 18), now()).run();
    c.header('Cache-Control', 'no-store');
    return page(c, 'Nouvelle clé API', html`<div class="card"><h2>Votre nouvelle clé API</h2>
<p class="alert err">Copiez-la maintenant : elle ne sera plus jamais affichée.</p><pre>${key}</pre>
<p style="margin-top:16px"><a class="btn sec" href="/compte#api">Retour au compte</a> <a class="btn sec" href="/api">Documentation</a></p></div>`);
  });

  g.post('/compte/api-keys/:id/revoke', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    await c.env.DB.prepare('UPDATE api_keys SET revoked_at=? WHERE id=? AND user_id=?').bind(now(), c.req.param('id'), u.id).run();
    return flash(c, '/compte#api', 'Clé révoquée.');
  });

  g.get('/api', (c) => page(c, 'API', html`<div class="card"><h1 style="font-size:30px">API Cyberalis</h1>
<p class="mut">Automatisez vos analyses depuis vos outils (CI/CD, back-office d'agence…). Chaque analyse consomme les mêmes crédits que sur le site. Créez une clé dans <a href="/compte#api">votre compte</a>.</p>
<h3>Lancer une analyse</h3><pre>curl -X POST ${c.env.APP_URL}/api/v1/scans \\
  -H "Authorization: Bearer sk_cyberalis_…" \\
  -H "Content-Type: application/json" \\
  -d '{"host":"mon-site.fr"}'</pre>
<p class="mut small">Réponse : <code>{ id, hostname, grade, score, tech, checks[] }</code> — chaque check a <code>status</code> (pass, warn, fail, info), <code>detail</code> et <code>fix</code>.</p>
<h3 style="margin-top:20px">Relire une analyse</h3><pre>curl ${c.env.APP_URL}/api/v1/scans/&lt;id&gt; -H "Authorization: Bearer sk_cyberalis_…"</pre>
<h3 style="margin-top:20px">Solde de crédits</h3><pre>curl ${c.env.APP_URL}/api/v1/me -H "Authorization: Bearer sk_cyberalis_…"</pre>
<h3 style="margin-top:20px">Codes d'erreur</h3><p class="mut">401 clé invalide · 400 domaine invalide · 402 crédits insuffisants · 422 site injoignable (crédit remboursé) · 429 trop d'analyses simultanées.</p></div>`));

  const api = new Hono<AppEnv & { Variables: { apiUser: User } }>();
  api.use('*', async (c, next) => {
    const u = await apiUser(c);
    if (!u) return c.json({ error: 'unauthorized', message: 'Clé API absente ou invalide.' }, 401);
    c.set('apiUser', u);
    await next();
  });
  api.get('/me', async (c) => {
    const u = c.get('apiUser');
    return c.json({ email: u.email, credits: isAdmin(c.env, u.email) ? null : await balance(c.env, u.id), unlimited: isAdmin(c.env, u.email) });
  });
  api.post('/scans', async (c) => {
    const body: any = await c.req.json().catch(() => ({}));
    const host = normalizeHost(String(body.host ?? ''));
    if (!host) return c.json({ error: 'invalid_host', message: 'Domaine invalide.' }, 400);
    const r = await runUserScan(c.env, c.get('apiUser'), host);
    if (r.ok) return c.json(publicScan(r.scanId, r.result), 201);
    const status = r.code === 'credits' ? 402 : r.code === 'busy' ? 429 : 422;
    return c.json({ error: r.code, message: r.message }, status);
  });
  api.get('/scans/:id', async (c) => {
    const s = await c.env.DB.prepare(`SELECT id, result_json FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(c.req.param('id'), c.get('apiUser').id).first<any>();
    if (!s) return c.json({ error: 'not_found' }, 404);
    return c.json(publicScan(s.id, JSON.parse(s.result_json)));
  });
  g.route('/api/v1', api);

  return g;
}

/** Mémorise ?ref=CODE dans un cookie 30 jours. */
export function captureRef(c: any) {
  const ref = c.req.query('ref');
  if (ref && /^[A-Za-z0-9]{4,12}$/.test(ref)) setCookie(c, 'sc_ref', ref, { path: '/', maxAge: 30 * 86400, sameSite: 'Lax', httpOnly: true, secure: c.req.url.startsWith('https') });
}
export const readRef = (c: any) => getCookie(c, 'sc_ref');
