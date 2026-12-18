import type { Env } from './lib';

/** Envoi via Cloudflare Email Sending (binding EMAIL), sinon Resend, sinon console (dev). */
export async function sendMail(env: Env, to: string, subject: string, html: string) {
  const text = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();
  if (env.EMAIL) {
    await env.EMAIL.send({ from: { email: env.MAIL_FROM_ADDR ?? 'no-reply@amn-conseil.fr', name: 'Scanalis' }, to, subject, html, text });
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
