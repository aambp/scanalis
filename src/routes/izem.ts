// Izem : réponses sans IA (FAQ, guides, rapport) d'abord ; sinon IA Cloudflare gratuite dans la limite IZEM_AI_DAILY.
import { Hono } from 'hono';
import { contactEmail, isAdmin, IZEM_AI_DAILY, now, sha256 } from '../core/lib';
import { sendBranded } from '../core/mail';
import { izemStream, type Msg, pageContext } from '../addons/izem';
import { freeAnswer } from '../addons/izem-faq';
import type { ScanResult } from '../scan/types';
import { isProUser } from './pro';
import type { AppEnv } from './_shared';

const DAY = 86400_000;
const TXT = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const reply = (text: string, mode: string, extra: Record<string, string> = {}) => new Response(text, { headers: { ...TXT, 'x-izem-mode': mode, ...extra } });

async function quota(c: any, key: string, max: number) {
  const n = await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND created_at > ?').bind(key, now() - DAY).first();
  return (n?.n ?? 0) < max;
}

export function izemRoutes() {
  const r = new Hono<AppEnv>();

  r.post('/api/izem', async (c) => {
    const u = c.get('user');
    const body: any = await c.req.json().catch(() => ({}));
    const msgs: Msg[] = Array.isArray(body.messages) ? body.messages.filter((m: any) => m && typeof m.content === 'string') : [];
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return c.text('Message vide.', 400);
    const ctx = body.ctx ?? {};
    const q = msgs[msgs.length - 1].content.slice(0, 1500);

    // 1. Réponse gratuite (aucune consommation Cloudflare AI), sauf si l'utilisateur a demandé l'IA
    let report: { r: ScanResult; scanId: string } | null = null;
    if (ctx.scanId && u) {
      const s = await c.env.DB.prepare(`SELECT result_json FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(ctx.scanId, u.id).first<{ result_json: string }>();
      if (s) report = { r: JSON.parse(s.result_json), scanId: ctx.scanId };
    }
    if (!body.ai) {
      const free = freeAnswer(c.env, q, report);
      if (free) return reply(free + '\n[[ai]]', 'free');
    }

    // 2. Réponse par l'IA (Gemma 4, coût quasi nul) : gratuite dans une limite par jour
    if (!c.env.AI) return reply('Je suis momentanément indisponible, réessayez dans un instant. [[contact]]', 'error');
    const unlimited = !!u && (isAdmin(c.env, u.email) || (await isProUser(c.env, u)));
    const max = unlimited ? IZEM_AI_DAILY.pro : u ? IZEM_AI_DAILY.user : IZEM_AI_DAILY.anon;
    const key = await sha256((u ? `u:${u.id}` : `ip:${c.req.header('cf-connecting-ip') ?? 'x'}`) + ':izem');
    const used = (await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND created_at > ?').bind(key, now() - DAY).first<{ n: number }>())?.n ?? 0;
    if (used >= max) return reply(u
      ? `Vous avez utilisé vos ${max} réponses IA du jour. Mes réponses sans IA restent disponibles, et l'offre Pro rend l'IA illimitée.\n[[go:/tarifs#pro|Découvrir l'offre Pro]]`
      : `Vous avez utilisé vos ${max} réponses IA du jour sans compte. Créez un compte gratuit pour en avoir ${IZEM_AI_DAILY.user} par jour.\n[[go:/connexion|Créer un compte]]`, 'limit');
    await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(key, '@izem', now()).run();
    try {
      return new Response(await izemStream(c.env, msgs, await pageContext(c.env, u, ctx)), { headers: { ...TXT, 'x-izem-mode': 'ai', 'x-izem-left': unlimited ? '' : String(max - used - 1) } });
    } catch (e) {
      console.error('izem', e);
      await c.env.DB.prepare('DELETE FROM anon_scans WHERE ip_hash=? AND hostname=? AND created_at > ?').bind(key, '@izem', now() - 60_000).run();
      return reply('Je n\'ai pas pu répondre cette fois-ci. Réessayez, ou écrivez à l\'équipe. [[contact]]', 'error');
    }
  });

  r.post('/api/izem/contact', async (c) => {
    const u = c.get('user');
    const b: any = await c.req.json().catch(() => ({}));
    const email = String(u?.email ?? b.email ?? '').trim().slice(0, 200);
    const message = String(b.message ?? '').trim().slice(0, 2000);
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) || message.length < 5) return c.json({ error: 'Indiquez une adresse e-mail valide et votre message.' }, 400);
    const key = await sha256(`ip:${c.req.header('cf-connecting-ip') ?? 'x'}:izem-contact`);
    if (!(await quota(c, key, 3))) return c.json({ error: 'Trop de messages aujourd\'hui, réessayez demain.' }, 429);
    await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(key, '@izem-contact', now()).run();
    const esc = (s: string) => s.replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[ch]!);
    await sendBranded(c.env, contactEmail(c.env), `Message via Izem — ${email}`, {
      preheader: message.slice(0, 90), title: 'Nouveau message via Izem',
      intro: `<b>${esc(email)}</b>${u ? ' (compte client)' : ''} depuis <code>${esc(String(b.page ?? '/').slice(0, 120))}</code> :`,
      body: `<p style="white-space:pre-wrap;margin:0">${esc(message)}</p>`,
      button: { label: 'Répondre', url: `mailto:${encodeURIComponent(email)}` },
    });
    return c.json({ ok: true });
  });

  return r;
}
