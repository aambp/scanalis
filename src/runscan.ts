import { debitAndCreateScan, refundScan } from './credits';
import { COSTS, type Env, type User, isAdmin, now, uuid } from './lib';
import { passiveScan, ScanError } from './scan/passive';
import type { ScanResult } from './scan/types';

export type RunResult =
  | { ok: true; scanId: string; result: ScanResult; cost: number }
  | { ok: false; code: 'busy' | 'credits' | 'failed'; message: string; cost: number };

/** Lance une analyse passive pour un utilisateur (web et API). */
export async function runUserScan(env: Env, u: User, host: string): Promise<RunResult> {
  const running = await env.DB.prepare(`SELECT COUNT(*) n FROM scans WHERE user_id=? AND status IN ('queued','running') AND created_at > ?`).bind(u.id, now() - 600_000).first<{ n: number }>();
  if ((running?.n ?? 0) >= 5) return { ok: false, code: 'busy', message: '5 analyses déjà en cours, patientez un instant.', cost: 0 };
  const scanId = uuid();
  const cost = isAdmin(env, u.email) ? 0 : COSTS.passive;
  if (!(await debitAndCreateScan(env, { scanId, userId: u.id, hostname: host, kind: 'passive', cost })))
    return { ok: false, code: 'credits', message: 'Crédits insuffisants.', cost };
  try {
    const result = await passiveScan(host);
    await env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, finished_at=? WHERE id=?`)
      .bind(result.score, result.grade, JSON.stringify(result), now(), scanId).run();
    return { ok: true, scanId, result, cost };
  } catch (e: any) {
    await refundScan(env, scanId, e?.message ?? 'erreur');
    return { ok: false, code: 'failed', message: `${e instanceof ScanError ? e.message : 'Analyse impossible pour le moment.'}${cost ? ' Crédit remboursé.' : ''}`, cost };
  }
}
