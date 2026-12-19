// Exécution d'un module complémentaire sur un rapport existant : débit, travail, recalcul de la note, remboursement en cas d'échec.
import { type Env, type User, isAdmin, now } from '../core/lib';
import { isProUser } from '../routes/pro';
import { grade } from '../scan/grade';
import type { ScanResult } from '../scan/types';

export type AddonResult = { ok: boolean; message: string };

export async function runAddon(env: Env, u: User, scanId: string, o: {
  cost: number; label: string; work: (r: ScanResult, hostname: string) => Promise<string>;
}): Promise<AddonResult> {
  const s = await env.DB.prepare(`SELECT hostname, result_json FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(scanId, u.id).first<{ hostname: string; result_json: string }>();
  if (!s) return { ok: false, message: 'Rapport introuvable.' };
  const r = JSON.parse(s.result_json) as ScanResult;
  const free = !o.cost || isAdmin(env, u.email) || (await isProUser(env, u));
  if (!free) {
    const d = await env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, scan_id, note, created_at)
      SELECT ?1, -?2, 'scan', ?3, ?5, ?4 WHERE (SELECT COALESCE(SUM(delta),0) FROM credit_ledger WHERE user_id=?1) >= ?2`).bind(u.id, o.cost, scanId, now(), o.label).run();
    if (!d.meta.changes) return { ok: false, message: `Crédits insuffisants (${o.cost} nécessaires).` };
  }
  try {
    const message = await o.work(r, s.hostname);
    const g = grade(r.checks);
    r.score = g.score; r.grade = g.grade;
    await env.DB.prepare('UPDATE scans SET result_json=?, score=?, grade=? WHERE id=?').bind(JSON.stringify(r), g.score, g.grade, scanId).run();
    return { ok: true, message };
  } catch (e) {
    console.error(o.label, e);
    if (!free) await env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, ?, 'admin', ?, 'system', ?)`).bind(u.id, o.cost, `Remboursement ${o.label}`, now()).run();
    return { ok: false, message: `${o.label} impossible pour le moment.${free ? '' : ' Crédits remboursés.'}` };
  }
}

/** Remplace les contrôles d'une famille (préfixe d'identifiant) par une nouvelle série. */
export const replaceChecks = (r: ScanResult, prefix: string, checks: ScanResult['checks']) => {
  r.checks = r.checks.filter((c) => !c.id.startsWith(prefix)).concat(checks);
};
