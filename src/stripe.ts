import { type Env, PACKS, now } from './lib';

export async function createCheckout(env: Env, user: { id: string; email: string }, packId: string) {
  const pack = PACKS.find((p) => p.id === packId);
  if (!pack || !env.STRIPE_SECRET_KEY) return null;
  const body = new URLSearchParams({
    mode: 'payment',
    customer_email: user.email,
    client_reference_id: user.id,
    success_url: `${env.APP_URL}/compte?achat=ok`,
    cancel_url: `${env.APP_URL}/compte`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(pack.priceCents),
    'line_items[0][price_data][product_data][name]': `Cyberalis — ${pack.label}`,
    'metadata[user_id]': user.id,
    'metadata[credits]': String(pack.credits),
    'metadata[pack]': pack.id,
    locale: 'fr',
  });
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded' }, body,
  });
  if (!r.ok) throw new Error(`Stripe ${r.status}: ${await r.text()}`);
  return ((await r.json()) as { url: string }).url;
}

async function hmacHex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

export async function verifyStripeSignature(secret: string, payload: string, header: string | null, toleranceSec = 300) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=') as [string, string]).filter((p) => p[0] === 't'));
  const sigs = header.split(',').filter((kv) => kv.startsWith('v1=')).map((kv) => kv.slice(3));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = await hmacHex(secret, `${t}.${payload}`);
  return sigs.some((s) => safeEqual(s, expected));
}

export async function handleStripeEvent(env: Env, ev: any) {
  const first = await env.DB.prepare('INSERT OR IGNORE INTO stripe_events (id, type, received_at) VALUES (?,?,?)').bind(ev.id, ev.type, now()).run();
  if (!first.meta.changes) return 'duplicate';
  if (ev.type === 'invoice.paid') return proInvoicePaid(env, ev.data.object);
  if (ev.type !== 'checkout.session.completed') return 'ignored';
  const s = ev.data.object;
  if (s.mode === 'subscription') return proActivated(env, s);
  if (s.payment_status !== 'paid') return 'unpaid';
  const userId = s.metadata?.user_id ?? s.client_reference_id;
  const pack = PACKS.find((p) => p.id === s.metadata?.pack);
  if (!userId || !pack || s.amount_total !== pack.priceCents) return 'mismatch';
  await env.DB.prepare(`INSERT OR IGNORE INTO credit_ledger (user_id, delta, reason, stripe_session_id, created_at) VALUES (?,?, 'purchase', ?, ?)`)
    .bind(userId, pack.credits, s.id, now()).run();
  return 'credited';
}

// ---------- Abonnement Pro ----------
export const PRO_PLAN = { priceCents: 1900, credits: 60, label: 'Cyberalis Pro' };
const DAY = 86400_000;

async function stripeApi(env: Env, path: string, body: URLSearchParams) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST', headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded' }, body,
  });
  if (!r.ok) throw new Error(`Stripe ${r.status}: ${await r.text()}`);
  return r.json() as Promise<any>;
}

export async function createProCheckout(env: Env, user: { id: string; email: string }) {
  if (!env.STRIPE_SECRET_KEY) return null;
  const j = await stripeApi(env, 'checkout/sessions', new URLSearchParams({
    mode: 'subscription', customer_email: user.email, client_reference_id: user.id, locale: 'fr',
    success_url: `${env.APP_URL}/compte?pro=ok#pro`, cancel_url: `${env.APP_URL}/compte#pro`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(PRO_PLAN.priceCents),
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': `${PRO_PLAN.label} — ${PRO_PLAN.credits} crédits / mois`,
    'metadata[user_id]': user.id, 'subscription_data[metadata][user_id]': user.id,
  }));
  return j.url as string;
}

export async function createPortal(env: Env, customer: string) {
  if (!env.STRIPE_SECRET_KEY) return null;
  const j = await stripeApi(env, 'billing_portal/sessions', new URLSearchParams({ customer, return_url: `${env.APP_URL}/compte#pro` }));
  return j.url as string;
}

async function proActivated(env: Env, s: any) {
  const userId = s.metadata?.user_id ?? s.client_reference_id;
  if (!userId) return 'mismatch';
  await env.DB.prepare(`UPDATE users SET plan='pro', plan_source='stripe', stripe_customer=?, plan_until=? WHERE id=?`)
    .bind(s.customer ?? null, now() + 33 * DAY, userId).run();
  return 'pro-activated';
}

/** Chaque facture payée prolonge l'abonnement d'un mois et crédite les crédits inclus (idempotent par facture). */
async function proInvoicePaid(env: Env, inv: any) {
  const userId = inv.subscription_details?.metadata?.user_id ?? inv.parent?.subscription_details?.metadata?.user_id
    ?? (await env.DB.prepare('SELECT id FROM users WHERE stripe_customer=?').bind(inv.customer).first<{ id: string }>())?.id;
  if (!userId || !inv.amount_paid) return 'ignored';
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET plan='pro', plan_source='stripe', stripe_customer=COALESCE(stripe_customer, ?), plan_until=? WHERE id=?`).bind(inv.customer, now() + 33 * DAY, userId),
    env.DB.prepare(`INSERT OR IGNORE INTO credit_ledger (user_id, delta, reason, stripe_session_id, note, created_at) VALUES (?, ?, 'purchase', ?, 'Crédits mensuels Pro', ?)`).bind(userId, PRO_PLAN.credits, inv.id, now()),
  ]);
  return 'pro-renewed';
}
