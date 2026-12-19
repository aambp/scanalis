import { type Env, now } from './lib';

export async function balance(env: Env, userId: string): Promise<number> {
  const r = await env.DB.prepare('SELECT COALESCE(SUM(delta),0) AS b FROM credit_ledger WHERE user_id=?').bind(userId).first<{ b: number }>();
  return r?.b ?? 0;
}

/** Débite et crée le scan de façon atomique. Retourne false si solde insuffisant. */
export async function debitAndCreateScan(env: Env, p: { scanId: string; userId: string; hostname: string; kind: 'passive' | 'active'; cost: number; monitorId?: string }) {
  const t = now();
  const [debit] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO credit_ledger (user_id, delta, reason, scan_id, created_at)
       SELECT ?1, -?2, 'scan', ?3, ?4 WHERE (SELECT COALESCE(SUM(delta),0) FROM credit_ledger WHERE user_id=?1) >= ?2`,
    ).bind(p.userId, p.cost, p.scanId, t),
    env.DB.prepare(
      `INSERT INTO scans (id, user_id, hostname, kind, status, cost, monitor_id, created_at)
       SELECT ?1, ?2, ?3, ?4, 'running', ?5, ?6, ?7
       WHERE EXISTS (SELECT 1 FROM credit_ledger WHERE scan_id=?1 AND reason='scan')`,
    ).bind(p.scanId, p.userId, p.hostname, p.kind, p.cost, p.monitorId ?? null, t),
  ]);
  return (debit.meta.changes ?? 0) === 1;
}

/** Rembourse un scan échoué (une seule fois grâce à l'index unique). */
export async function refundScan(env: Env, scanId: string, error: string) {
  await env.DB.batch([
    env.DB.prepare(`UPDATE scans SET status='failed', error=?, finished_at=? WHERE id=?`).bind(error.slice(0, 500), now(), scanId),
    env.DB.prepare(
      `INSERT OR IGNORE INTO credit_ledger (user_id, delta, reason, scan_id, created_at)
       SELECT user_id, cost, 'refund', id, ? FROM scans WHERE id=?`,
    ).bind(now(), scanId),
  ]);
}

export async function grantWelcome(env: Env, userId: string) {
  const n = Number(env.FREE_CREDITS || '0');
  if (n > 0) await env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, created_at) VALUES (?, ?, 'welcome', ?)`).bind(userId, n, now()).run();
}
