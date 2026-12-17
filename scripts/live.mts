// Analyse passive réelle depuis Node : npx tsx scripts/live.mts mon-site.fr
import { passiveScan } from '../src/scan/passive.ts';
const host = process.argv[2] ?? 'amn-conseil.fr';
const r = await passiveScan(host);
console.log(`${host} → ${r.grade} (${r.score}/100) en ${(r.durationMs / 1000).toFixed(1)} s`);
for (const c of r.checks) console.log(`  ${c.status.padEnd(4)} ${c.title} — ${c.detail}`);
