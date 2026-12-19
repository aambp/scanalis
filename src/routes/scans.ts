import { Hono } from 'hono';
// Analyses : lancement, flux en direct, rapport, cartographie, accessibilité, IP, partage.
import { html } from 'hono/html';
import { verifyTurnstile } from '../core/auth';
import { debitAndCreateScan, refundScan } from '../core/credits';
import { normalizeHost } from '../core/guard';
import { type User, isAdmin, now, randomToken, uuid } from '../core/lib';
import { runActiveScan, runUserScan } from '../scan/run';
import { ndjson } from '../core/stream';
import { runA11y } from '../addons/a11y';
import { INFRA_COST, infraChecks, mapIp, normalizeIp, runInfra } from '../addons/infra';
import { isPrivateIp } from '../core/guard';
import { isProUser } from '../routes/pro';
import { grade as gradeChecks } from '../scan/grade';
import { account } from '../routes/pro';
import { historyChart } from '../routes/growth';
import type { ScanResult } from '../scan/types';
import { pricing, report } from '../ui';
import { diffResults } from '../watch/diff';
import { type AppEnv, flash, msg, needUser, page } from './_shared';

export function scanRoutes() {
  const r = new Hono<AppEnv>();

r.post('/scan', async (c) => {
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

r.post('/scan/stream', async (c) => {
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
    if (r.code === 'credits') return { url: '/tarifs?err=' + encodeURIComponent('Crédits insuffisants : rechargez pour continuer.') };
    throw new Error(r.message);
  });
});

r.get('/scan/:id', async (c) => {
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
  const prev = await c.env.DB.prepare(`SELECT result_json, created_at FROM scans WHERE user_id=? AND hostname=? AND status='done' AND created_at < ? ORDER BY created_at DESC LIMIT 1`).bind(s.user_id, s.hostname, s.created_at).first<{ result_json: string; created_at: number }>();
  const diff = prev && !res.ipOnly ? diffResults(JSON.parse(prev.result_json), res) : null;
  const acc = await account(c.env, c.get('user'));
  const brand = acc.pro ? { name: acc.brand_name, color: acc.brand_color, logo: acc.brand_logo } : undefined;
  return page(c, `Rapport ${s.hostname}`, html`${report(res, { date: s.created_at, owner: true, scanId: s.id, brand, diff, prevDate: prev?.created_at, shareUrl: s.share_token ? `${c.env.APP_URL}/r/${s.share_token}` : undefined })}${hist}`);
});

r.post('/scan/:id/a11y', async (c) => {
  const r = needUser(c); if (r) return r;
  const res = await runA11y(c.env, c.get('user')!, c.req.param('id'));
  return flash(c, `/scan/${c.req.param('id')}${res.ok ? '#c-a11y' : ''}`, res.message, res.ok);
});

r.post('/scan/:id/infra/stream', async (c) => {
  const u = c.get('user'); if (!u) return c.json({ t: 'error', message: 'Session expirée.' }, 401);
  const id = c.req.param('id');
  return ndjson(c.executionCtx, async (log) => {
    const res = await runInfra(c.env, u, id, log);
    if (!res.ok) throw new Error(res.message);
    return { url: `/scan/${id}?ok=${encodeURIComponent(res.message)}#infra` };
  });
});

r.post('/scan/:id/a11y/stream', async (c) => {
  const u = c.get('user'); if (!u) return c.json({ t: 'error', message: 'Session expirée.' }, 401);
  const id = c.req.param('id');
  return ndjson(c.executionCtx, async (log) => {
    const res = await runA11y(c.env, u, id, log);
    if (!res.ok) throw new Error(res.message);
    return { url: `/scan/${id}?ok=${encodeURIComponent(res.message)}#c-a11y` };
  });
});

r.post('/ip/stream', async (c) => {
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

r.post('/scan/:id/infra', async (c) => {
  const r = needUser(c); if (r) return r;
  const res = await runInfra(c.env, c.get('user')!, c.req.param('id'));
  return flash(c, `/scan/${c.req.param('id')}${res.ok ? '#infra' : ''}`, res.message, res.ok);
});

// ---------- Analyse d'une adresse IP ----------
r.get('/ip', async (c) => {
  if (!c.get('user')) return flash(c, '/connexion', 'Connectez-vous pour analyser une adresse IP (3 analyses offertes à l\'inscription).', false);
  const u = c.get('user')!;
  const free = isAdmin(c.env, u.email) || (await isProUser(c.env, u));
  return page(c, 'Analyse IP', html`<div class="card"><div class="k">Analyse IP</div><h1 style="font-size:32px">Que révèle votre adresse IP ?</h1>
<p class="mut">Propriétaire du réseau, pays, nom inverse, ports ouverts, vulnérabilités connues et <b>autres sites hébergés sur la même IP</b> (hébergement mutualisé). ${free ? 'Inclus dans votre offre.' : `${INFRA_COST} crédits par analyse.`}</p>
<form method="post" action="/ip" class="row" data-scan data-stream data-title="ANALYSE IP" data-mode="ip"><input type="text" name="ip" value="${(c.req.query('ip') ?? '').slice(0, 45)}" placeholder="217.160.0.92" required inputmode="decimal"><button class="btn">Analyser l'IP</button></form></div>`, 200, 'ip');
});

r.post('/ip', async (c) => {
  const r = needUser(c); if (r) return r;
  const u = c.get('user')!;
  const ip = normalizeIp(String((await c.req.parseBody()).ip ?? ''));
  if (!ip || isPrivateIp(ip)) return flash(c, '/ip', 'Adresse IP publique invalide.', false);
  const free = isAdmin(c.env, u.email) || (await isProUser(c.env, u));
  const scanId = uuid();
  if (!(await debitAndCreateScan(c.env, { scanId, userId: u.id, hostname: ip, kind: 'passive', cost: free ? 0 : INFRA_COST })))
    return flash(c, '/tarifs', `Crédits insuffisants (${INFRA_COST} nécessaires).`, false);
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

r.post('/scan/:id/partage', async (c) => {
  const r = needUser(c); if (r) return r;
  await c.env.DB.prepare('UPDATE scans SET share_token=COALESCE(share_token, ?) WHERE id=? AND user_id=?').bind(randomToken(16), c.req.param('id'), c.get('user')!.id).run();
  return flash(c, `/scan/${c.req.param('id')}`, 'Lien de partage créé.');
});

r.get('/r/:token', async (c) => {
  const s = await c.env.DB.prepare(`SELECT * FROM scans WHERE share_token=? AND status='done'`).bind(c.req.param('token')).first<any>();
  if (!s) return page(c, 'Introuvable', msg('Rapport introuvable ou lien révoqué.', true), 404);
  c.header('X-Robots-Tag', 'noindex');
  const ow = await c.env.DB.prepare('SELECT id, email FROM users WHERE id=?').bind(s.user_id).first<User>();
  const acc = await account(c.env, ow);
  const brand = acc.pro ? { name: acc.brand_name, color: acc.brand_color, logo: acc.brand_logo } : undefined;
  return page(c, `Rapport ${s.hostname}`, report(JSON.parse(s.result_json), { date: s.created_at, owner: false, scanId: s.id, brand }));
});

  return r;
}
