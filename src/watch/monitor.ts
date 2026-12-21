// Surveillance planifiée (cron horaire) : analyse passive, comparaison avec la précédente, certificats émis, alertes.
import { balance, debitAndCreateScan, refundScan } from '../core/credits';
import { COSTS, type Env, isAdmin, now, uuid } from '../core/lib';
import { sendBranded } from '../core/mail';
import { sitesTable } from '../core/email';
import { passiveScan } from '../scan/passive';
import type { ScanResult } from '../scan/types';
import { notify } from '../core/notify';
import { pushUser } from '../core/push';
import { diffResults } from './diff';
import { newCertificates, portsSnapshot } from './ct';

const DAY = 86400_000;
const zoneOf = (h: string) => h.split('.').slice(-2).join('.');
const clean = (s: string) => s.replace(/[<>&]/g, '');

export async function runMonitors(env: Env) {
  const due = await env.DB.prepare(
    `SELECT m.*, u.email, u.plan, u.plan_until, s.grade AS last_grade, s.result_json AS last_json FROM monitors m JOIN users u ON u.id=m.user_id LEFT JOIN scans s ON s.id=m.last_scan_id
     WHERE m.active=1 AND m.next_run_at <= ? ORDER BY m.next_run_at LIMIT 20`,
  ).bind(now()).all<any>();
  for (const m of due.results) await runOne(env, m).catch((e) => console.error('monitor', m.hostname, e));
}

async function runOne(env: Env, m: any) {
  const next = now() + (m.frequency === 'daily' ? DAY : 7 * DAY);
  const scanId = uuid();
  const free = isAdmin(env, m.email) || (m.plan === 'pro' && (!m.plan_until || m.plan_until > now()));
  if (!(await debitAndCreateScan(env, { scanId, userId: m.user_id, hostname: m.hostname, kind: 'passive', cost: free ? 0 : COSTS.monitor, monitorId: m.id }))) {
    await env.DB.prepare('UPDATE monitors SET active=0 WHERE id=?').bind(m.id).run();
    await sendBranded(env, m.email, `Surveillance de ${m.hostname} suspendue`, {
      preheader: 'Solde de crédits épuisé : la surveillance est en pause.', tone: 'alert', title: 'Surveillance en pause',
      intro: `Votre solde (${await balance(env, m.user_id)} crédit) ne permet plus de surveiller <b>${m.hostname}</b>. Rechargez pour la réactiver.`,
      button: { label: 'Recharger mes crédits', url: `${env.APP_URL}/tarifs` },
    }).catch(console.error);
    return;
  }
  let res: ScanResult;
  try {
    const [r, ports] = await Promise.all([passiveScan(m.hostname, undefined, { gsbKey: env.GSB_KEY }), portsSnapshot(m.hostname).catch(() => ({}))]);
    res = { ...r, watch: { ports } };
  } catch (e: any) {
    await refundScan(env, scanId, e?.message ?? 'erreur');
    await env.DB.prepare('UPDATE monitors SET next_run_at=? WHERE id=?').bind(now() + 3600_000, m.id).run();
    return;
  }

  // Certificats émis depuis le dernier passage (premier passage : point de départ, sans alerte)
  let certs: Awaited<ReturnType<typeof newCertificates>> = [];
  let ctSeen = m.ct_seen_at as number | null;
  try {
    if (ctSeen) certs = await newCertificates(zoneOf(m.hostname), ctSeen);
    ctSeen = ctSeen ? Math.max(ctSeen, ...certs.map((c) => c.at)) : now();
  } catch { /* crt.sh indisponible : on réessaiera au prochain passage */ }

  await env.DB.batch([
    env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, finished_at=? WHERE id=?`).bind(res.score, res.grade, JSON.stringify(res), now(), scanId),
    env.DB.prepare('UPDATE monitors SET last_scan_id=?, next_run_at=?, ct_seen_at=? WHERE id=?').bind(scanId, next, ctSeen, m.id),
  ]);

  const alerts: string[] = [];
  if (m.last_grade && res.grade > m.last_grade) alerts.push(`La note est passée de ${m.last_grade} à ${res.grade}.`);
  if (m.last_json) alerts.push(...diffResults(JSON.parse(m.last_json), res).worse);
  const cert = res.checks.find((c) => c.id === 'certificate');
  if (cert && (cert.status === 'warn' || cert.status === 'fail')) alerts.push(cert.detail);
  if (res.checks.find((c) => c.id === 'https')?.status === 'fail') alerts.push('Le site n\'est plus accessible en HTTPS.');
  for (const c of certs.slice(0, 5)) alerts.push(`Nouveau certificat émis par ${c.issuer} pour ${c.names.slice(0, 3).join(', ')}${c.names.length > 3 ? '…' : ''} : vérifiez qu'il vient bien de vous.`);
  if (!alerts.length) return;

  const link = `${env.APP_URL}/scan/${scanId}`;
  await sendBranded(env, m.email, `⚠ ${m.hostname} : ${alerts.length} changement(s) — alerte Cyberalis`, {
    preheader: alerts[0], tone: 'alert', title: `Alerte sécurité : ${m.hostname}`,
    intro: `La surveillance automatique a détecté ${alerts.length > 1 ? 'des changements' : 'un changement'} sur votre site :`,
    body: `${sitesTable([{ host: m.hostname, grade: res.grade, score: res.score, delta: m.last_grade ? `avant : ${m.last_grade}` : undefined }])}<ul style="padding-left:18px;margin:16px 0 0">${alerts.map((a) => `<li style="margin-bottom:6px">${clean(a)}</li>`).join('')}</ul>`,
    button: { label: 'Voir le rapport', url: link },
  }).catch(console.error);
  await pushUser(env, m.user_id, { title: `⚠️ ${m.hostname} : note ${res.grade}`, body: alerts[0], url: `/scan/${scanId}` }).catch(console.error);
  if (m.webhook_url) await notify(m.webhook_url, { title: `⚠️ Cyberalis — ${m.hostname} : note ${res.grade} (${res.score}/100)`, lines: alerts, link }).catch(console.error);
}
