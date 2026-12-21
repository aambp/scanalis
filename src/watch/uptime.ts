// Surveillance de disponibilité : contrôle HTTP toutes les 1 ou 5 minutes (cron minute), pannes, alertes, statistiques.
import { type Env, now, uuid } from '../core/lib';
import { sendBranded } from '../core/mail';
import { notify } from '../core/notify';
import { pushUser } from '../core/push';

export const UPTIME_LIMITS = { free: { monitors: 5, interval: 5 }, pro: { monitors: 50, interval: 1 } };
const DAY = 86400_000;

export type Probe = { ok: boolean; ms: number; code: number; reason?: string };

/** Un contrôle HTTP (exporté pour les tests). */
export async function probe(url: string, keyword?: string | null): Promise<Probe> {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Cyberalis-Uptime/1.0 (+https://cyberalis.amn-conseil.fr/bot)', 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(10_000) });
    const body = keyword ? (await r.text()).slice(0, 1_000_000) : (r.body?.cancel(), '');
    const ms = Date.now() - t0;
    if (r.status >= 400) return { ok: false, ms, code: r.status, reason: `Erreur HTTP ${r.status}` };
    if (keyword && !body.includes(keyword)) return { ok: false, ms, code: r.status, reason: `Mot-clé « ${keyword} » absent de la page` };
    return { ok: true, ms, code: r.status };
  } catch (e: any) {
    const ms = Date.now() - t0;
    return { ok: false, ms, code: 0, reason: e?.name === 'TimeoutError' || ms >= 9_900 ? 'Aucune réponse en 10 secondes' : 'Connexion impossible (DNS, TLS ou serveur arrêté)' };
  }
}

/** Le moniteur est-il à contrôler cette minute-ci ? Répartit les contrôles dans le temps. */
export function isDue(id: string, interval: number, minute: number) {
  if (interval <= 1) return true;
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return minute % interval === h % interval;
}

const fmtDur = (ms: number) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };

export async function runUptime(env: Env, scheduledTime: number) {
  const minute = Math.floor(scheduledTime / 60000);
  const all = await env.DB.prepare(`SELECT m.*, u.email FROM uptime_monitors m JOIN users u ON u.id=m.user_id WHERE m.active=1`).all<any>();
  const due = all.results.filter((m) => isDue(m.id, m.interval_min, minute));
  for (let i = 0; i < due.length; i += 25) {
    await Promise.all(due.slice(i, i + 25).map((m) => checkOne(env, m).catch((e) => console.error('uptime', m.url, e))));
  }
}

async function checkOne(env: Env, m: any) {
  let p = await probe(m.url, m.keyword);
  if (!p.ok) { await new Promise((r) => setTimeout(r, 2500)); p = await probe(m.url, m.keyword); } // confirmation avant d'alerter
  const t = now();
  await env.DB.prepare('INSERT INTO uptime_checks (monitor_id, at, ok, ms, code) VALUES (?, ?, ?, ?, ?)').bind(m.id, t, p.ok ? 1 : 0, p.ms, p.code).run();
  const link = `${env.APP_URL}/disponibilite/${m.id}`;
  if (p.ok && m.status !== 'up') {
    const inc = await env.DB.prepare('SELECT id, started_at FROM uptime_incidents WHERE monitor_id=? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1').bind(m.id).first<{ id: string; started_at: number }>();
    await env.DB.batch([
      env.DB.prepare(`UPDATE uptime_monitors SET status='up', last_change_at=? WHERE id=?`).bind(t, m.id),
      ...(inc ? [env.DB.prepare('UPDATE uptime_incidents SET ended_at=? WHERE id=?').bind(t, inc.id)] : []),
    ]);
    if (m.status === 'down') await alert(env, m, { up: true, text: `${m.name} répond de nouveau${inc ? ` après ${fmtDur(t - inc.started_at)} de panne` : ''} (${p.ms} ms).`, link });
  } else if (!p.ok && m.status !== 'down') {
    await env.DB.batch([
      env.DB.prepare(`UPDATE uptime_monitors SET status='down', last_change_at=? WHERE id=?`).bind(t, m.id),
      env.DB.prepare('INSERT INTO uptime_incidents (id, monitor_id, started_at, reason) VALUES (?, ?, ?, ?)').bind(uuid(), m.id, t, p.reason ?? 'Erreur'),
    ]);
    await alert(env, m, { up: false, text: `${m.name} ne répond plus : ${p.reason}.`, link });
  }
}

async function alert(env: Env, m: any, a: { up: boolean; text: string; link: string }) {
  const title = a.up ? `✅ ${m.name} est rétabli` : `🔴 ${m.name} est en panne`;
  await Promise.all([
    pushUser(env, m.user_id, { title, body: a.text, url: `/disponibilite/${m.id}` }).catch(console.error),
    sendBranded(env, m.email, title, {
      preheader: a.text, tone: a.up ? 'success' : 'alert', title, intro: a.text,
      body: `<p style="margin:0;color:#64748b">${m.url} · ${new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}</p>`,
      button: { label: 'Voir l\'historique', url: a.link },
    }).catch(console.error),
    m.webhook_url ? notify(m.webhook_url, { title, lines: [a.text, m.url], link: a.link, level: a.up ? 'info' : 'alert' }).catch(console.error) : null,
  ]);
}

/** Purge horaire : contrôles de plus de 31 jours, notifications de plus de 30 jours. */
export async function purgeUptime(env: Env) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM uptime_checks WHERE at < ?').bind(now() - 31 * DAY),
    env.DB.prepare('DELETE FROM notifications WHERE created_at < ?').bind(now() - 30 * DAY),
  ]);
}

export type UptimeStats = { up24: number | null; up30: number | null; avg24: number | null; hours: { h: number; ms: number; ok: boolean }[] };

export async function uptimeStats(env: Env, ids: string[]): Promise<Record<string, UptimeStats>> {
  const out: Record<string, UptimeStats> = {};
  if (!ids.length) return out;
  const q = ids.map(() => '?').join(',');
  const t = now();
  const [d30, d1, hrs] = await Promise.all([
    env.DB.prepare(`SELECT monitor_id id, SUM(ok) ok, COUNT(*) n FROM uptime_checks WHERE monitor_id IN (${q}) AND at > ? GROUP BY monitor_id`).bind(...ids, t - 30 * DAY).all<any>(),
    env.DB.prepare(`SELECT monitor_id id, SUM(ok) ok, COUNT(*) n, AVG(CASE WHEN ok=1 THEN ms END) ms FROM uptime_checks WHERE monitor_id IN (${q}) AND at > ? GROUP BY monitor_id`).bind(...ids, t - DAY).all<any>(),
    env.DB.prepare(`SELECT monitor_id id, at/3600000 h, AVG(CASE WHEN ok=1 THEN ms END) ms, MIN(ok) ok FROM uptime_checks WHERE monitor_id IN (${q}) AND at > ? GROUP BY monitor_id, h ORDER BY h`).bind(...ids, t - DAY).all<any>(),
  ]);
  for (const id of ids) out[id] = { up24: null, up30: null, avg24: null, hours: [] };
  const pct = (ok: number, n: number) => (n ? Math.round((ok / n) * 10000) / 100 : null);
  for (const r of d30.results) out[r.id].up30 = pct(r.ok, r.n);
  for (const r of d1.results) { out[r.id].up24 = pct(r.ok, r.n); out[r.id].avg24 = r.ms ? Math.round(r.ms) : null; }
  for (const r of hrs.results) out[r.id].hours.push({ h: r.h, ms: Math.round(r.ms ?? 0), ok: !!r.ok });
  return out;
}

/** Disponibilité par jour sur 30 jours (barres de la page de statut). */
export async function dailyBars(env: Env, id: string) {
  const r = await env.DB.prepare(`SELECT at/86400000 d, SUM(ok) ok, COUNT(*) n FROM uptime_checks WHERE monitor_id=? AND at > ? GROUP BY d`).bind(id, now() - 30 * DAY).all<any>();
  const by = new Map(r.results.map((x: any) => [x.d, x.ok / x.n]));
  const today = Math.floor(now() / DAY);
  return Array.from({ length: 30 }, (_, i) => { const d = today - 29 + i; return { d, ratio: by.has(d) ? (by.get(d) as number) : null }; });
}
