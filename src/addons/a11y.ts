import puppeteer from '@cloudflare/puppeteer';
import { type Env, type User, isAdmin, now } from '../core/lib';
import type { Check, ScanResult } from '../scan/types';
import { isProUser } from '../routes/pro';
import type { Log } from '../scan/passive';

export const A11Y_COST = 2;
const AXE = 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js';
const IMPACT: Record<string, { status: Check['status']; label: string }> = {
  critical: { status: 'fail', label: 'Bloquant' }, serious: { status: 'fail', label: 'Majeur' }, moderate: { status: 'warn', label: 'Modéré' }, minor: { status: 'warn', label: 'Mineur' },
};

/** Audit d'accessibilité (axe-core, critères WCAG 2.1 A/AA, base du RGAA) ajouté au rapport, sans effet sur la note de sécurité. */
export async function runA11y(env: Env, u: User, scanId: string, log: Log = () => {}): Promise<{ ok: boolean; message: string }> {
  const s = await env.DB.prepare(`SELECT hostname, result_json FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(scanId, u.id).first<any>();
  if (!s) return { ok: false, message: 'Rapport introuvable.' };
  const r = JSON.parse(s.result_json) as ScanResult;
  if (r.checks.some((c) => c.category === 'a11y')) return { ok: true, message: 'Audit déjà réalisé.' };
  if (!env.BROWSER) return { ok: false, message: 'Navigateur d\'audit indisponible.' };
  const free = isAdmin(env, u.email) || (await isProUser(env, u));
  if (!free) {
    const d = await env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, scan_id, note, created_at)
      SELECT ?1, -?2, 'scan', ?3, 'Audit accessibilité', ?4 WHERE (SELECT COALESCE(SUM(delta),0) FROM credit_ledger WHERE user_id=?1) >= ?2`).bind(u.id, A11Y_COST, scanId, now()).run();
    if (!d.meta.changes) return { ok: false, message: `Crédits insuffisants (${A11Y_COST} nécessaires).` };
  }
  const refund = async () => { if (!free) await env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, ?, 'admin', 'Remboursement audit accessibilité', 'system', ?)`).bind(u.id, A11Y_COST, now()).run(); };
  let browser: any;
  try {
    log('BROWSER', 'démarrage d\'un navigateur Chrome isolé', 'dim');
    browser = await puppeteer.launch(env.BROWSER as any);
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (compatible; Cyberalis/1.0; +https://cyberalis.amn-conseil.fr/bot)');
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(r.finalUrl ?? `https://${s.hostname}/`, { waitUntil: 'networkidle2', timeout: 25000 });
    log('LOAD', `page chargée : ${r.finalUrl ?? s.hostname}`, 'ok');
    await page.addScriptTag({ url: AXE });
    log('AXE', 'moteur axe-core 4.10 injecté · règles WCAG 2.1 A/AA', 'dim');
    const res: any = await page.evaluate(async () => {
      const out = await (globalThis as any).axe.run((globalThis as any).document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });
      return { v: out.violations.map((x: any) => ({ id: x.id, impact: x.impact, help: x.help, url: x.helpUrl, n: x.nodes.length, sample: x.nodes[0]?.target?.join(' ') ?? '' })), passes: out.passes.length };
    });
    for (const x of res.v.slice(0, 15)) log('WCAG', `${x.help} · ${x.n} élément(s)`, x.impact === 'critical' || x.impact === 'serious' ? 'bad' : 'warn');
    log('SCORE', `${res.v.length} non-conformité(s) · ${res.passes} règle(s) respectée(s)`, res.v.length ? 'warn' : 'ok');
    const checks: Check[] = [];
    const order = ['critical', 'serious', 'moderate', 'minor'];
    res.v.sort((a: any, b: any) => order.indexOf(a.impact) - order.indexOf(b.impact));
    checks.push({
      id: 'a11y-summary', category: 'a11y', title: 'Synthèse accessibilité', weight: 0,
      status: res.v.length ? (res.v.some((x: any) => x.impact === 'critical' || x.impact === 'serious') ? 'fail' : 'warn') : 'pass',
      detail: res.v.length ? `${res.v.length} règle(s) WCAG 2.1 A/AA non respectée(s) sur la page d'accueil, ${res.passes} respectée(s). Le RGAA s'appuie sur ces critères ; un audit complet nécessite aussi des tests manuels.`
        : `Aucune non-conformité détectée automatiquement (${res.passes} règles respectées). Un audit RGAA complet nécessite des tests manuels.`,
    });
    for (const x of res.v.slice(0, 25)) {
      const im = IMPACT[x.impact] ?? IMPACT.minor;
      checks.push({ id: `a11y-${x.id}`, category: 'a11y', title: `${x.help}`, weight: 0, status: im.status,
        detail: `${im.label} · ${x.n} élément(s) concerné(s), par exemple : ${String(x.sample).slice(0, 140)}`, fix: `Règle axe « ${x.id} » — explications et correctifs : ${x.url}` });
    }
    r.checks.push(...checks);
    await env.DB.prepare('UPDATE scans SET result_json=? WHERE id=?').bind(JSON.stringify(r), scanId).run();
    return { ok: true, message: `Audit d'accessibilité ajouté : ${res.v.length} problème(s) détecté(s).` };
  } catch (e: any) {
    console.error('a11y', e);
    await refund();
    return { ok: false, message: 'Audit d\'accessibilité impossible (page trop lente ou bloquée). Crédits remboursés.' };
  } finally {
    await browser?.close().catch(() => {});
  }
}
