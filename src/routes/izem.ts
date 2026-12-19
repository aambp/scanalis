// Izem : réponses gratuites sans IA (FAQ, guides, rapport) ; réponses par l'IA Cloudflare payantes (1 crédit / IZEM_AI_PACK, gratuit Pro/admin).
import { Hono } from 'hono';
import { contactEmail, isAdmin, IZEM_AI_PACK, now, sha256 } from '../core/lib';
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
      if (free) return reply(free + (u ? '\n[[ai]]' : ''), 'free');
    }

    // 2. Réponse par l'IA : payante
    if (!c.env.AI) return reply('Je suis momentanément indisponible, réessayez dans un instant. [[contact]]', 'error');
    const unlimited = !!u && (isAdmin(c.env, u.email) || (await isProUser(c.env, u)));
    if (!u) return reply(`Je n'ai pas cette réponse dans ma base. Pour une réponse rédigée par l'IA, créez un compte gratuit (${c.env.FREE_CREDITS ?? '3'} crédits offerts) : 1 crédit pour ${IZEM_AI_PACK} questions. Vous pouvez aussi écrire à l'équipe.\n[[go:/connexion|Créer un compte]]\n[[contact]]`, 'need-account');
    const key = await sha256(`u:${u.id}:izem`);
    if (!(await quota(c, key, unlimited ? 300 : 60))) return reply('Limite de questions IA atteinte pour aujourd\'hui. Mes réponses sans IA restent disponibles.', 'limit');
    let debited = false;
    const head: Record<string, string> = {};
    if (!unlimited) {
      if (!body.consent) return reply(`Je n'ai pas cette réponse dans ma base gratuite. Je peux demander à l'**IA**, qui lit votre rapport et rédige une réponse adaptée : **1 crédit pour ${IZEM_AI_PACK} questions** (illimité en Pro).\n[[consent]]\n[[contact]]`, 'need-consent');
      const xKey = await sha256(`u:${u.id}:izem-ai`);
      const done = (await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=?').bind(xKey).first<{ n: number }>())?.n ?? 0;
      if (done % IZEM_AI_PACK === 0) {
        const d = await c.env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, created_at)
          SELECT ?1, -1, 'scan', 'Assistant Izem IA (${IZEM_AI_PACK} questions)', ?2 WHERE (SELECT COALESCE(SUM(delta),0) FROM credit_ledger WHERE user_id=?1) >= 1`).bind(u.id, now()).run();
        if (!d.meta.changes) return reply('Votre solde de crédits est épuisé : rechargez pour utiliser l\'IA. Mes réponses sans IA restent gratuites.\n[[go:/tarifs|Recharger mes crédits]]', 'no-credit');
        debited = true;
      }
      await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(xKey, '@izem-ai', now()).run();
      head['x-izem-left'] = String(IZEM_AI_PACK - 1 - (done % IZEM_AI_PACK));
    }
    await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(key, '@izem', now()).run();
    try {
      return new Response(await izemStream(c.env, msgs, await pageContext(c.env, u, ctx)), { headers: { ...TXT, 'x-izem-mode': 'ai', ...head } });
    } catch (e) {
      console.error('izem', e);
      if (debited) await c.env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, 1, 'admin', 'Remboursement Izem', 'system', ?)`).bind(u.id, now()).run();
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
