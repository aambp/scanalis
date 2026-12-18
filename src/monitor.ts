import { balance, debitAndCreateScan, refundScan } from './credits';
import { COSTS, type Env, isAdmin, now, uuid } from './lib';
import { sendMail } from './mail';
import { passiveScan } from './scan/passive';
import { sendWebhook } from './growth';

const DAY = 86400_000;

export async function runMonitors(env: Env) {
  const due = await env.DB.prepare(
    `SELECT m.*, u.email, u.plan, u.plan_until, s.grade AS last_grade FROM monitors m JOIN users u ON u.id=m.user_id LEFT JOIN scans s ON s.id=m.last_scan_id
     WHERE m.active=1 AND m.next_run_at <= ? ORDER BY m.next_run_at LIMIT 20`,
  ).bind(now()).all<any>();

  for (const m of due.results) {
    const next = now() + (m.frequency === 'daily' ? DAY : 7 * DAY);
    const scanId = uuid();
    if (!(await debitAndCreateScan(env, { scanId, userId: m.user_id, hostname: m.hostname, kind: 'passive', cost: isAdmin(env, m.email) || (m.plan === 'pro' && (!m.plan_until || m.plan_until > now())) ? 0 : COSTS.monitor, monitorId: m.id }))) {
      await env.DB.prepare('UPDATE monitors SET active=0 WHERE id=?').bind(m.id).run();
      await sendMail(env, m.email, `Surveillance de ${m.hostname} suspendue`,
        `<p>Votre solde (${await balance(env, m.user_id)} crédit) ne permet plus de surveiller <b>${m.hostname}</b>. <a href="${env.APP_URL}/compte">Recharger et réactiver</a>.</p>`).catch(console.error);
      continue;
    }
    try {
      const res = await passiveScan(m.hostname);
      await env.DB.batch([
        env.DB.prepare(`UPDATE scans SET status='done', score=?, grade=?, result_json=?, finished_at=? WHERE id=?`).bind(res.score, res.grade, JSON.stringify(res), now(), scanId),
        env.DB.prepare('UPDATE monitors SET last_scan_id=?, next_run_at=? WHERE id=?').bind(scanId, next, m.id),
      ]);
      const alerts: string[] = [];
      if (m.last_grade && res.grade > m.last_grade) alerts.push(`La note est passée de ${m.last_grade} à ${res.grade}.`);
      const cert = res.checks.find((c) => c.id === 'certificate');
      if (cert && (cert.status === 'warn' || cert.status === 'fail')) alerts.push(cert.detail);
      if (res.checks.find((c) => c.id === 'https')?.status === 'fail') alerts.push('Le site n\'est plus accessible en HTTPS.');
      if (alerts.length)
        await sendMail(env, m.email, `⚠ Scanalis : ${m.hostname} (${res.grade})`,
          `<p>${alerts.join('<br>')}</p><p><a href="${env.APP_URL}/scan/${scanId}">Voir le rapport</a></p>`).catch(console.error);
      if (alerts.length && m.webhook_url)
        await sendWebhook(m.webhook_url, `⚠️ Scanalis — ${m.hostname} : note ${res.grade} (${res.score}/100)\n${alerts.join('\n')}\n${env.APP_URL}/scan/${scanId}`).catch(console.error);
    } catch (e: any) {
      await refundScan(env, scanId, e?.message ?? 'erreur');
      await env.DB.prepare('UPDATE monitors SET next_run_at=? WHERE id=?').bind(now() + 3600_000, m.id).run();
    }
  }
}
