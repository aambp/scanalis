import { debitAndCreateScan, refundScan } from '../core/credits';
import { COSTS, type Env, type User, isAdmin, now, uuid } from '../core/lib';
import { passiveScan, ScanError, type Log } from './passive';
import type { ScanResult } from './types';

export type RunResult =
  | { ok: true; scanId: string; result: ScanResult; cost: number }
  | { ok: false; code: 'busy' | 'credits' | 'failed'; message: string; cost: number };

/** Lance une analyse passive pour un utilisateur (web et API). */
export async function runUserScan(env: Env, u: User, host: string, log?: Log, opts: { free?: boolean } = {}): Promise<RunResult> {
  const running = await env.DB.prepare(`SELECT COUNT(*) n FROM scans WHERE user_id=? AND status IN ('queued','running') AND created_at > ?`).bind(u.id, now() - 600_000).first<{ n: number }>();
  if ((running?.n ?? 0) >= 5) return { ok: false, code: 'busy', message: '5 analyses déjà en cours, patientez un instant.', cost: 0 };
  const scanId = uuid();
  const cost = opts.free || isAdmin(env, u.email) ? 0 : COSTS.passive;
  if (!(await debitAndCreateScan(env, { scanId, userId: u.id, hostname: host, kind: 'passive', cost })))
    return { ok: false, code: 'credits', message: 'Crédits insuffisants.', cost };
  try {
    const result = await passiveScan(host, log, { gsbKey: env.GSB_KEY });
    await env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, finished_at=? WHERE id=?`)
      .bind(result.score, result.grade, JSON.stringify(result), now(), scanId).run();
    return { ok: true, scanId, result, cost };
  } catch (e: any) {
    await refundScan(env, scanId, e?.message ?? 'erreur');
    return { ok: false, code: 'failed', message: `${e instanceof ScanError ? e.message : 'Analyse impossible pour le moment.'}${cost ? ' Crédit remboursé.' : ''}`, cost };
  }
}

/** Analyse approfondie : passive immédiate + moteur conteneur en arrière-plan (domaine vérifié requis). */
export async function runActiveScan(env: Env, u: User, host: string): Promise<{ ok: true; scanId: string } | { ok: false; message: string; code: string }> {
  const { checkOwnership } = await import('./ownership');
  const { startEngine } = await import('./engine');
  const dom = await env.DB.prepare('SELECT verify_token FROM domains WHERE user_id=? AND hostname=? AND verified_at IS NOT NULL').bind(u.id, host).first<{ verify_token: string }>();
  if (!dom) return { ok: false, code: 'unverified', message: 'Domaine non vérifié : prouvez d\'abord que vous en êtes propriétaire.' };
  if (!(await checkOwnership(host, dom.verify_token))) {
    await env.DB.prepare('UPDATE domains SET verified_at=NULL WHERE user_id=? AND hostname=?').bind(u.id, host).run();
    return { ok: false, code: 'unverified', message: 'La preuve de propriété a disparu : remettez l\'enregistrement TXT ou le fichier puis revérifiez.' };
  }
  const busy = await env.DB.prepare(`SELECT COUNT(*) n FROM scans WHERE user_id=? AND kind='active' AND status='running'`).bind(u.id).first<{ n: number }>();
  if ((busy?.n ?? 0) >= 2) return { ok: false, code: 'busy', message: '2 analyses approfondies déjà en cours.' };
  const scanId = uuid();
  const cost = isAdmin(env, u.email) ? 0 : COSTS.active;
  if (!(await debitAndCreateScan(env, { scanId, userId: u.id, hostname: host, kind: 'active', cost })))
    return { ok: false, code: 'credits', message: `Crédits insuffisants (${COSTS.active} nécessaires).` };
  try {
    const base = await passiveScan(host, undefined, { gsbKey: env.GSB_KEY });
    await env.DB.prepare('UPDATE scans SET result_json=? WHERE id=?').bind(JSON.stringify(base), scanId).run();
    await startEngine(env, scanId, host);
    return { ok: true, scanId };
  } catch (e: any) {
    await refundScan(env, scanId, e?.message ?? 'erreur');
    return { ok: false, code: 'failed', message: `${e instanceof ScanError ? e.message : 'Analyse approfondie impossible pour le moment.'}${cost ? ' Crédits remboursés.' : ''}` };
  }
}
