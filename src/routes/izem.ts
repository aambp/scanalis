// Izem : discussion IA en flux et message transmis à l'équipe.
import { Hono } from 'hono';
import { contactEmail, isAdmin, IZEM_EXPERT_PACK, now, sha256 } from '../core/lib';
import { sendBranded } from '../core/mail';
import { izemStream, type Msg, needsExpert, pageContext } from '../addons/izem';
import { isProUser } from './pro';
import type { AppEnv } from './_shared';

const DAY = 86400_000;

async function quota(c: any, key: string, max: number) {
  const n = await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND created_at > ?').bind(key, now() - DAY).first();
  return (n?.n ?? 0) < max;
}

export function izemRoutes() {
  const r = new Hono<AppEnv>();

  r.post('/api/izem', async (c) => {
    if (!c.env.AI) return c.text('Je suis momentanément indisponible, réessayez dans un instant.', 503);
    const u = c.get('user');
    const body: any = await c.req.json().catch(() => ({}));
    const msgs: Msg[] = Array.isArray(body.messages) ? body.messages.filter((m: any) => m && typeof m.content === 'string') : [];
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return c.text('Message vide.', 400);
    const unlimited = !!u && (isAdmin(c.env, u.email) || (await isProUser(c.env, u)));
    const key = await sha256((u ? `u:${u.id}` : `ip:${c.req.header('cf-connecting-ip') ?? 'x'}`) + ':izem');
    if (!(await quota(c, key, unlimited ? 300 : u ? 60 : 15)))
      return c.text(u ? 'Vous avez atteint la limite de questions pour aujourd\'hui. Je serai de nouveau disponible demain.' : 'Vous avez atteint la limite de questions sans compte pour aujourd\'hui. Créez un compte gratuit pour continuer. [[go:/connexion|Créer un compte]]', 429);
    const ctx = body.ctx ?? {};
    const expert = needsExpert(msgs[msgs.length - 1].content, ctx);
    const head: Record<string, string> = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-izem-mode': expert ? 'expert' : 'simple' };
    let debited = false;
    if (expert && !unlimited) {
      if (!u) return new Response(`C'est une question approfondie : le **mode expert** lit votre rapport et vous donne des correctifs pas à pas. Il est réservé aux comptes (1 crédit pour ${IZEM_EXPERT_PACK} questions, ${c.env.FREE_CREDITS ?? '3'} crédits offerts à l'inscription).\n[[go:/connexion|Créer un compte gratuit]]`, { headers: { ...head, 'x-izem-mode': 'need-account' } });
      if (!body.expert) return new Response(`C'est une question approfondie : je passerais en **mode expert** (lecture complète de votre rapport, correctifs et configuration adaptés). Il coûte **1 crédit pour ${IZEM_EXPERT_PACK} questions**, inclus dans l'offre Pro.\n[[expert]]`, { headers: { ...head, 'x-izem-mode': 'need-consent' } });
      // 1 crédit débité au début de chaque série de questions expertes
      const xKey = await sha256(`u:${u.id}:izem-expert`);
      const done = (await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=?').bind(xKey).first<{ n: number }>())?.n ?? 0;
      if (done % IZEM_EXPERT_PACK === 0) {
        const d = await c.env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, created_at)
          SELECT ?1, -1, 'scan', 'Izem mode expert (${IZEM_EXPERT_PACK} questions)', ?2 WHERE (SELECT COALESCE(SUM(delta),0) FROM credit_ledger WHERE user_id=?1) >= 1`).bind(u.id, now()).run();
        debited = !!d.meta.changes;
        if (!d.meta.changes) return new Response('Votre solde de crédits est épuisé : rechargez pour continuer en mode expert. Les questions simples restent gratuites.\n[[go:/tarifs|Recharger mes crédits]]', { headers: { ...head, 'x-izem-mode': 'no-credit' } });
      }
      await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(xKey, '@izem-expert', now()).run();
      head['x-izem-left'] = String(IZEM_EXPERT_PACK - 1 - (done % IZEM_EXPERT_PACK));
    }
    await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(key, '@izem', now()).run();
    try {
      const stream = await izemStream(c.env, msgs, await pageContext(c.env, u, ctx, expert), expert);
      return new Response(stream, { headers: head });
    } catch (e) {
      console.error('izem', e);
      if (debited && u) await c.env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, 1, 'admin', 'Remboursement Izem', 'system', ?)`).bind(u.id, now()).run();
      return c.text('Je n\'ai pas pu répondre cette fois-ci. Réessayez, ou écrivez à l\'équipe. [[contact]]', 502);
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
