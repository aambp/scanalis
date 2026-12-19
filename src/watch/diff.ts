// Comparaison de deux analyses du même site : ce qui s'est dégradé, ce qui s'est amélioré.
import type { ScanResult, Status } from '../scan/types';

const RANK: Record<Status, number> = { pass: 0, info: 0, warn: 1, fail: 2 };
const LBL: Record<Status, string> = { pass: 'conforme', info: 'info', warn: 'à améliorer', fail: 'critique' };

export type Diff = { worse: string[]; better: string[]; scoreDelta: number };

export function diffResults(prev: ScanResult, cur: ScanResult): Diff {
  const before = new Map(prev.checks.map((c) => [c.id, c]));
  const worse: string[] = [], better: string[] = [];
  for (const c of cur.checks) {
    const p = before.get(c.id);
    if (!p) { if (c.status === 'fail') worse.push(`Nouveau point critique : ${c.title}`); continue; }
    if (RANK[c.status] > RANK[p.status]) worse.push(`${c.title} : ${LBL[p.status]} → ${LBL[c.status]}`);
    else if (RANK[c.status] < RANK[p.status]) better.push(`${c.title} : ${LBL[p.status]} → ${LBL[c.status]}`);
  }
  const tech = (r: ScanResult) => new Map((r.tech ?? []).map((t) => [t.name, t.version ?? '']));
  const tb = tech(prev), ta = tech(cur);
  for (const [n, v] of ta) if (!tb.has(n)) worse.push(`Nouvelle technologie détectée : ${n}${v ? ' ' + v : ''}`); else if (tb.get(n) !== v && v) better.push(`${n} mis à jour : ${tb.get(n) || '?'} → ${v}`);
  const pp = prev.watch?.ports ?? {}, cp = cur.watch?.ports ?? {};
  for (const [ip, ports] of Object.entries(cp)) {
    const added = ports.filter((p) => pp[ip] && !pp[ip].includes(p));
    if (added.length) worse.push(`Nouveau(x) port(s) ouvert(s) sur ${ip} : ${added.join(', ')}`);
    const closed = (pp[ip] ?? []).filter((p) => !ports.includes(p));
    if (closed.length) better.push(`Port(s) fermé(s) sur ${ip} : ${closed.join(', ')}`);
  }
  return { worse, better, scoreDelta: cur.score - prev.score };
}
