import type { Env } from './lib';
import { emailHtml, type MailContent } from './email';

/** Envoi d'un e-mail au gabarit Cyberalis. */
export const sendBranded = (env: Env, to: string, subject: string, m: MailContent) => sendMail(env, to, subject, emailHtml(env, m));

/** Envoi via Cloudflare Email Sending (binding EMAIL), sinon Resend, sinon console (dev). */
export async function sendMail(env: Env, to: string, subject: string, html: string) {
  const text = html.replace(/<style[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>/gi, '').replace(/<div style="display:none[\s\S]*?<\/div>/, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|tr|h1|div)>/gi, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi, '$2 ($1)').replace(/<[^>]+>/g, '').replace(/&rarr;/g, '→').replace(/&nbsp;|&#\d+;/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').replace(/&amp;/g, '&').trim();
  if (env.EMAIL) {
    await env.EMAIL.send({ from: { email: env.MAIL_FROM_ADDR ?? 'no-reply@amn-conseil.fr', name: 'Cyberalis' }, to, subject, html, text });
    return;
  }
  if (env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM, to, subject, html, text }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
    return;
  }
  console.log(`[mail:dev] à ${to} — ${subject}\n${text}`);
}
