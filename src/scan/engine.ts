import { Container, getContainer } from '@cloudflare/containers';
import { type Env, now, randomToken } from '../core/lib';
import { grade } from './grade';
import type { Check, ScanResult } from './types';
import { refundScan } from '../core/credits';

/** Conteneur moteur : une instance par analyse, arrêtée après 10 min d'inactivité. */
export class Engine extends Container {
  defaultPort = 8080;
  sleepAfter = '10m';
  enableInternet = true;
}

export async function startEngine(env: Env, scanId: string, host: string) {
  const token = randomToken(24);
  await env.DB.prepare('UPDATE scans SET engine_token=? WHERE id=?').bind(token, scanId).run();
  const c = getContainer(env.ENGINE as any, scanId);
  const r = await c.fetch(new Request('http://engine/scan', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ host, scan_id: scanId, token, callback: `${env.APP_URL}/internal/engine/${scanId}` }),
  }));
  if (r.status !== 202) throw new Error(`Moteur indisponible (${r.status})`);
}

/** Rappel du moteur : fusionne les contrôles approfondis avec l'analyse passive. */
export async function engineCallback(env: Env, scanId: string, body: any): Promise<boolean> {
  const s = await env.DB.prepare(`SELECT result_json, engine_token FROM scans WHERE id=? AND kind='active' AND status='running'`).bind(scanId).first<any>();
  if (!s?.engine_token || typeof body?.token !== 'string' || body.token !== s.engine_token) return false;
  const base = JSON.parse(s.result_json) as ScanResult;
  const deep: Check[] = (Array.isArray(body.checks) ? body.checks : []).slice(0, 200).map((c: any) => ({
    id: String(c.id).slice(0, 80), category: ['tls', 'ports', 'files', 'vulns'].includes(c.category) ? c.category : 'vulns',
    title: String(c.title).slice(0, 160), status: ['pass', 'warn', 'fail', 'info'].includes(c.status) ? c.status : 'info',
    weight: Math.max(0, Math.min(30, Number(c.weight) || 0)), detail: String(c.detail ?? '').slice(0, 600), fix: c.fix ? String(c.fix).slice(0, 1200) : undefined,
  }));
  const checks = [...base.checks, ...deep];
  const g = grade(checks);
  const result: ScanResult = { ...base, checks, ...g, durationMs: base.durationMs + (Number(body.duration_ms) || 0), deep: true } as any;
  await env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, engine_token=NULL, finished_at=? WHERE id=? AND status='running'`)
    .bind(g.score, g.grade, JSON.stringify(result), now(), scanId).run();
  return true;
}

/** Cron : rembourse les analyses approfondies bloquées (> 20 min). */
export async function reapStaleEngineScans(env: Env) {
  const stale = await env.DB.prepare(`SELECT id FROM scans WHERE kind='active' AND status='running' AND created_at < ?`).bind(now() - 20 * 60_000).all<{ id: string }>();
  for (const s of stale.results) await refundScan(env, s.id, 'Délai dépassé pour l\'analyse approfondie');
}
