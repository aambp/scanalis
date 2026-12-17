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
    'line_items[0][price_data][product_data][name]': `Scanalis — ${pack.label}`,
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
  if (ev.type !== 'checkout.session.completed') return 'ignored';
  const s = ev.data.object;
  if (s.payment_status !== 'paid') return 'unpaid';
  const userId = s.metadata?.user_id ?? s.client_reference_id;
  const pack = PACKS.find((p) => p.id === s.metadata?.pack);
  if (!userId || !pack || s.amount_total !== pack.priceCents) return 'mismatch';
  await env.DB.prepare(`INSERT OR IGNORE INTO credit_ledger (user_id, delta, reason, stripe_session_id, created_at) VALUES (?,?, 'purchase', ?, ?)`)
    .bind(userId, pack.credits, s.id, now()).run();
  return 'credited';
}
