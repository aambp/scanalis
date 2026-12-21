// Disponibilité : gestion des moniteurs, détail, page de statut publique, notifications push, PWA.
import { Hono } from 'hono';
import { html } from 'hono/html';
import { isAdmin, now, randomToken, uuid } from '../core/lib';
import { normalizeHost } from '../core/guard';
import { pushUser, vapidKeys } from '../core/push';
import { ICON } from '../ui';
import { bars30, chart, pct, pushCard, spark, statusPill, SW_JS, UPTIME_CSS } from '../ui/uptime';
import { dailyBars, probe, UPTIME_LIMITS, uptimeStats } from '../watch/uptime';
import { isProUser } from './pro';
import { type AppEnv, flash, msg, needUser, page } from './_shared';

/** URL surveillée : http(s), hôte public, chemin conservé. */
export function normalizeMonitorUrl(input: string): string | null {
  let s = input.trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    const host = normalizeHost(u.origin);
    if (!host || u.username || u.password) return null;
    return `${u.protocol}//${host}${u.pathname}${u.search}`.slice(0, 500);
  } catch { return null; }
}

const fmtDur = (ms: number) => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${Math.floor(m / 1440)} j ${Math.floor((m % 1440) / 60)} h`; };
const when = (t: number) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function uptimeRoutes() {
  const r = new Hono<AppEnv>();
  const limits = async (c: any) => {
    const u = c.get('user');
    return isAdmin(c.env, u.email) || (await isProUser(c.env, u)) ? UPTIME_LIMITS.pro : UPTIME_LIMITS.free;
  };
  const own = (c: any) => c.env.DB.prepare('SELECT * FROM uptime_monitors WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user').id).first();

  r.get('/disponibilite', async (c) => {
    const g = needUser(c); if (g) return g;
    const u = c.get('user')!;
    const lim = await limits(c);
    const mons = (await c.env.DB.prepare('SELECT * FROM uptime_monitors WHERE user_id=? ORDER BY created_at').bind(u.id).all<any>()).results;
    const st = await uptimeStats(c.env, mons.map((m) => m.id));
    const down = mons.filter((m) => m.status === 'down').length;
    return page(c, 'Disponibilité', html`${UPTIME_CSS}
${c.req.query('ok') ? msg(c.req.query('ok')!) : ''}${c.req.query('err') ? msg(c.req.query('err')!, true) : ''}
<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><div class="k">Disponibilité</div><h1 style="font-size:30px;margin:4px 0">Vos sites, contrôlés ${lim.interval === 1 ? 'chaque minute' : 'toutes les 5 minutes'}</h1>
<p class="mut" style="margin:0">Alerte par notification push, e-mail ou Slack/Teams/Discord dès qu'un site tombe, et quand il revient.</p></div>
${mons.length ? html`<div style="text-align:right">${down ? statusPill('down') : statusPill('up')}<div class="mut small" style="margin-top:6px">${mons.length}/${lim.monitors} sites${down ? html` · <b style="color:var(--bad)">${down} en panne</b>` : ''}</div></div>` : ''}</div>
${mons.length ? html`<div class="up-list" style="margin-top:18px">${mons.map((m) => html`<a class="up-row" href="/disponibilite/${m.id}">${statusPill(m.active ? m.status : 'unknown')}
<div><b>${m.name}</b><small>${m.url}${m.active ? '' : ' · en pause'}</small></div>${spark(st[m.id])}
<div class="num ms">${st[m.id]?.avg24 ?? '—'}${st[m.id]?.avg24 ? ' ms' : ''}<small>moy. 24 h</small></div><div class="num">${pct(st[m.id]?.up30 ?? null)}<small>sur 30 jours</small></div></a>`)}</div>` : ''}
${mons.length < lim.monitors ? html`<form method="post" action="/disponibilite" class="row" style="margin-top:18px">
<input name="url" placeholder="https://monsite.fr ou https://api.monsite.fr/sante" required style="flex:2;min-width:220px">
<input name="name" placeholder="Nom (facultatif)" style="flex:1;min-width:140px"><button class="btn">${ICON.bolt} Surveiller</button></form>
<p class="mut small" style="margin:8px 0 0">Gratuit jusqu'à ${UPTIME_LIMITS.free.monitors} sites contrôlés toutes les ${UPTIME_LIMITS.free.interval} minutes. Offre Pro : ${UPTIME_LIMITS.pro.monitors} sites, contrôle chaque minute.</p>`
  : html`<p class="mut small" style="margin-top:14px">Limite de ${lim.monitors} sites atteinte.${lim === UPTIME_LIMITS.free ? html` <a href="/tarifs#pro">Passez Pro</a> pour ${UPTIME_LIMITS.pro.monitors} sites contrôlés chaque minute.` : ''}</p>`}</div>
${pushCard}`, 200, 'dispo');
  });

  r.post('/disponibilite', async (c) => {
    const g = needUser(c); if (g) return g;
    const u = c.get('user')!;
    const f = await c.req.parseBody();
    const url = normalizeMonitorUrl(String(f.url ?? ''));
    if (!url) return flash(c, '/disponibilite', 'Adresse invalide : indiquez une URL publique, par exemple https://monsite.fr', false);
    const lim = await limits(c);
    const n = (await c.env.DB.prepare('SELECT COUNT(*) n FROM uptime_monitors WHERE user_id=?').bind(u.id).first<{ n: number }>())?.n ?? 0;
    if (n >= lim.monitors) return flash(c, '/disponibilite', `Limite de ${lim.monitors} sites atteinte.`, false);
    const id = uuid();
    const p = await probe(url);
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO uptime_monitors (id, user_id, name, url, interval_min, status, last_change_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, u.id, String(f.name || new URL(url).hostname).slice(0, 80), url, lim.interval, p.ok ? 'up' : 'down', now(), now()),
      c.env.DB.prepare('INSERT INTO uptime_checks (monitor_id, at, ok, ms, code) VALUES (?, ?, ?, ?, ?)').bind(id, now(), p.ok ? 1 : 0, p.ms, p.code),
      ...(p.ok ? [] : [c.env.DB.prepare('INSERT INTO uptime_incidents (id, monitor_id, started_at, reason) VALUES (?, ?, ?, ?)').bind(uuid(), id, now(), p.reason ?? 'Erreur')]),
    ]);
    return flash(c, `/disponibilite/${id}`, p.ok ? `Surveillance activée : le site répond en ${p.ms} ms.` : `Surveillance activée, mais le site ne répond pas : ${p.reason}.`, p.ok);
  });

  r.get('/disponibilite/:id', async (c) => {
    const g = needUser(c); if (g) return g;
    const m: any = await own(c); if (!m) return c.notFound();
    const lim = await limits(c);
    const [st, days, inc] = await Promise.all([uptimeStats(c.env, [m.id]), dailyBars(c.env, m.id),
      c.env.DB.prepare('SELECT * FROM uptime_incidents WHERE monitor_id=? ORDER BY started_at DESC LIMIT 20').bind(m.id).all<any>()]);
    const s = st[m.id];
    const pub = m.public_slug ? `${c.env.APP_URL}/statut/${m.public_slug}` : '';
    return page(c, m.name, html`${UPTIME_CSS}
${c.req.query('ok') ? msg(c.req.query('ok')!) : ''}${c.req.query('err') ? msg(c.req.query('err')!, true) : ''}
<div class="card"><a class="btn ghost sm" href="/disponibilite">← Tous les sites</a>
<div class="row" style="justify-content:space-between;margin-top:12px"><div><h1 style="font-size:30px;margin:0">${m.name}</h1><a class="mut small" href="${m.url}" target="_blank" rel="noopener">${m.url}</a></div>
<div style="text-align:right">${statusPill(m.active ? m.status : 'unknown')}<div class="mut small" style="margin-top:6px">${m.last_change_at ? `depuis ${fmtDur(now() - m.last_change_at)}` : ''}</div></div></div>
<div class="kpis"><div><b>${pct(s.up24)}</b><span>Disponibilité 24 h</span></div><div><b>${pct(s.up30)}</b><span>Disponibilité 30 jours</span></div>
<div><b>${s.avg24 ?? '—'}${s.avg24 ? ' ms' : ''}</b><span>Temps de réponse moyen</span></div><div><b>${inc.results.length}</b><span>Incident(s) récents</span></div></div></div>
<div class="card"><h2>Temps de réponse sur 24 h</h2>${chart(s)}<h2 style="margin-top:18px">30 derniers jours</h2>${bars30(days)}</div>
<div class="card"><h2>Incidents</h2>${inc.results.length ? html`<div class="tbl"><table><tr><th>Début</th><th>Durée</th><th>Cause</th></tr>${inc.results.map((i: any) => html`<tr><td>${when(i.started_at)}</td><td>${i.ended_at ? fmtDur(i.ended_at - i.started_at) : html`<b style="color:var(--bad)">en cours</b>`}</td><td class="small">${i.reason}</td></tr>`)}</table></div>` : html`<p class="mut">Aucun incident enregistré. 👌</p>`}</div>
<div class="card"><h2>Réglages</h2><form method="post" action="/disponibilite/${m.id}" class="grid2 upf" style="gap:12px">
<label>Nom<input name="name" value="${m.name}" maxlength="80"></label>
<label>Fréquence<select name="interval_min"><option value="5" ${m.interval_min === 5 ? 'selected' : ''}>Toutes les 5 minutes</option><option value="1" ${m.interval_min === 1 ? 'selected' : ''} ${lim.interval === 1 ? '' : 'disabled'}>Chaque minute${lim.interval === 1 ? '' : ' (Pro)'}</option></select></label>
<label>Mot-clé attendu dans la page (facultatif)<input name="keyword" value="${m.keyword ?? ''}" maxlength="100" placeholder="ex. : Ajouter au panier"></label>
<label>Webhook Slack, Teams ou Discord (facultatif)<input name="webhook_url" value="${m.webhook_url ?? ''}" placeholder="https://hooks.slack.com/…"></label>
<div class="row"><button class="btn">Enregistrer</button></div></form>
<div class="row" style="margin-top:16px;gap:8px">
<form method="post" action="/disponibilite/${m.id}/tester"><button class="btn sec sm">Tester maintenant</button></form>
<form method="post" action="/disponibilite/${m.id}/public"><button class="btn sec sm">${pub ? 'Retirer la page publique' : 'Créer une page de statut publique'}</button></form>
<form method="post" action="/disponibilite/${m.id}/pause"><button class="btn sec sm">${m.active ? 'Mettre en pause' : 'Reprendre'}</button></form>
<form method="post" action="/disponibilite/${m.id}/supprimer" onsubmit="return confirm('Supprimer ce site et son historique ?')"><button class="btn ghost sm" style="color:var(--bad)">Supprimer</button></form></div>
${pub ? html`<p class="small" style="margin-top:12px">Page de statut publique : <a href="${pub}" target="_blank" rel="noopener">${pub}</a> <button class="btn ghost sm" type="button" onclick="navigator.clipboard.writeText('${pub}');toast('Lien copié')">Copier</button></p>` : ''}</div>`, 200, 'dispo');
  });

  r.post('/disponibilite/:id', async (c) => {
    const g = needUser(c); if (g) return g;
    const m: any = await own(c); if (!m) return c.notFound();
    const f = await c.req.parseBody();
    const lim = await limits(c);
    const interval = Math.max(lim.interval, Number(f.interval_min) === 1 ? 1 : 5);
    const hook = String(f.webhook_url ?? '').trim();
    if (hook && !/^https:\/\/[^\s]+$/.test(hook)) return flash(c, `/disponibilite/${m.id}`, 'Webhook invalide : il doit commencer par https://', false);
    await c.env.DB.prepare('UPDATE uptime_monitors SET name=?, interval_min=?, keyword=?, webhook_url=? WHERE id=?')
      .bind(String(f.name || m.name).slice(0, 80), interval, String(f.keyword ?? '').trim().slice(0, 100) || null, hook || null, m.id).run();
    return flash(c, `/disponibilite/${m.id}`, 'Réglages enregistrés.');
  });

  r.post('/disponibilite/:id/tester', async (c) => {
    const g = needUser(c); if (g) return g;
    const m: any = await own(c); if (!m) return c.notFound();
    const p = await probe(m.url, m.keyword);
    return flash(c, `/disponibilite/${m.id}`, p.ok ? `Le site répond : HTTP ${p.code} en ${p.ms} ms.` : `Échec : ${p.reason}.`, p.ok);
  });
  r.post('/disponibilite/:id/public', async (c) => {
    const g = needUser(c); if (g) return g;
    const m: any = await own(c); if (!m) return c.notFound();
    await c.env.DB.prepare('UPDATE uptime_monitors SET public_slug=? WHERE id=?').bind(m.public_slug ? null : randomToken(9), m.id).run();
    return flash(c, `/disponibilite/${m.id}`, m.public_slug ? 'Page publique retirée.' : 'Page de statut publique créée.');
  });
  r.post('/disponibilite/:id/pause', async (c) => {
    const g = needUser(c); if (g) return g;
    const m: any = await own(c); if (!m) return c.notFound();
    await c.env.DB.prepare(`UPDATE uptime_monitors SET active=?, status=CASE WHEN ?=1 THEN status ELSE 'unknown' END WHERE id=?`).bind(m.active ? 0 : 1, m.active ? 0 : 1, m.id).run();
    return flash(c, `/disponibilite/${m.id}`, m.active ? 'Surveillance en pause.' : 'Surveillance reprise.');
  });
  r.post('/disponibilite/:id/supprimer', async (c) => {
    const g = needUser(c); if (g) return g;
    const m: any = await own(c); if (!m) return c.notFound();
    await c.env.DB.batch(['uptime_checks', 'uptime_incidents'].map((t) => c.env.DB.prepare(`DELETE FROM ${t} WHERE monitor_id=?`).bind(m.id))
      .concat(c.env.DB.prepare('DELETE FROM uptime_monitors WHERE id=?').bind(m.id)));
    return flash(c, '/disponibilite', 'Site supprimé.');
  });

  // Page de statut publique (sans compte)
  r.get('/statut/:slug', async (c) => {
    const m: any = await c.env.DB.prepare('SELECT * FROM uptime_monitors WHERE public_slug=?').bind(c.req.param('slug')).first();
    if (!m) return c.notFound();
    const [st, days, inc] = await Promise.all([uptimeStats(c.env, [m.id]), dailyBars(c.env, m.id),
      c.env.DB.prepare('SELECT * FROM uptime_incidents WHERE monitor_id=? ORDER BY started_at DESC LIMIT 10').bind(m.id).all<any>()]);
    const s = st[m.id];
    return page(c, `Statut · ${m.name}`, html`${UPTIME_CSS}<div class="card" style="max-width:820px;margin:20px auto 0">
<div class="row" style="justify-content:space-between"><div><div class="k">Page de statut</div><h1 style="font-size:32px;margin:4px 0 0">${m.name}</h1></div>${statusPill(m.active ? m.status : 'unknown')}</div>
<p class="mut" style="margin:14px 0 0">${m.status === 'down' ? 'Le service rencontre actuellement une interruption. Nos équipes sont prévenues.' : 'Tous les systèmes fonctionnent normalement.'}</p>
<div class="kpis"><div><b>${pct(s.up30)}</b><span>Disponibilité 30 jours</span></div><div><b>${s.avg24 ?? '—'}${s.avg24 ? ' ms' : ''}</b><span>Temps de réponse moyen</span></div></div>
<h2 style="margin-top:20px">30 derniers jours</h2>${bars30(days)}
<h2 style="margin-top:20px">Incidents récents</h2>${inc.results.length ? html`<table>${inc.results.map((i: any) => html`<tr><td>${when(i.started_at)}</td><td>${i.ended_at ? `Résolu en ${fmtDur(i.ended_at - i.started_at)}` : html`<b style="color:var(--bad)">En cours</b>`}</td></tr>`)}</table>` : html`<p class="mut">Aucun incident.</p>`}
<p class="mut small" style="margin-top:18px">Surveillance assurée par <a href="/">Cyberalis</a>.</p></div>`);
  });

  // Notifications push
  r.get('/api/push/key', async (c) => c.json({ key: (await vapidKeys(c.env)).publicKey }));
  r.post('/api/push/subscribe', async (c) => {
    const u = c.get('user'); if (!u) return c.json({ error: 'auth' }, 401);
    const b: any = await c.req.json().catch(() => ({}));
    if (typeof b.endpoint !== 'string' || !/^https:\/\//.test(b.endpoint) || b.endpoint.length > 1000) return c.json({ error: 'abonnement invalide' }, 400);
    await c.env.DB.prepare('INSERT OR REPLACE INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)').bind(b.endpoint, u.id, b.keys?.p256dh ?? null, b.keys?.auth ?? null, now()).run();
    return c.json({ ok: true });
  });
  r.post('/api/push/test', async (c) => {
    const u = c.get('user'); if (!u) return c.json({ error: 'auth' }, 401);
    await pushUser(c.env, u.id, { title: '🔔 Cyberalis', body: 'Les notifications fonctionnent sur cet appareil.', url: '/disponibilite' });
    return c.json({ ok: true });
  });
  r.get('/api/push/pending', async (c) => {
    const u = c.get('user'); if (!u) return c.json([]);
    const rows = (await c.env.DB.prepare('SELECT id, title, body, url FROM notifications WHERE user_id=? AND seen=0 AND created_at > ? ORDER BY id DESC LIMIT 3').bind(u.id, now() - 3600_000).all<any>()).results;
    if (rows.length) await c.env.DB.prepare(`UPDATE notifications SET seen=1 WHERE id IN (${rows.map(() => '?').join(',')})`).bind(...rows.map((x: any) => x.id)).run();
    return c.json(rows.map(({ title, body, url }: any) => ({ title, body, url })), 200, { 'cache-control': 'no-store' });
  });

  // Application installable (PWA) : nécessaire aux notifications push sur iPhone
  r.get('/sw.js', (c) => c.body(SW_JS, 200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'service-worker-allowed': '/' }));
  r.get('/manifest.webmanifest', (c) => c.json({
    name: 'Cyberalis — Radar de sécurité', short_name: 'Cyberalis', start_url: '/disponibilite', scope: '/', display: 'standalone',
    background_color: '#0b1220', theme_color: '#15254a', lang: 'fr',
    icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }, { src: '/email-logo.png', sizes: '96x96', type: 'image/png' }],
  }, 200, { 'content-type': 'application/manifest+json' }));

  return r;
}
