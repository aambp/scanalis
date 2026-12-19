import { Hono } from 'hono';
// Rappels entrants : moteur conteneur et webhooks Stripe.
import { engineCallback } from '../scan/engine';
import { handleStripeEvent, verifyStripeSignature } from '../core/stripe';
import type { AppEnv } from './_shared';

export function hookRoutes() {
  const r = new Hono<AppEnv>();


r.post('/internal/engine/:id', async (c) => {
  const ok = await engineCallback(c.env, c.req.param('id'), await c.req.json().catch(() => null));
  return c.json({ ok }, ok ? 200 : 403);
});

r.post('/stripe/webhook', async (c) => {
  if (!c.env.STRIPE_WEBHOOK_SECRET) return c.text('not configured', 503);
  const payload = await c.req.text();
  if (!(await verifyStripeSignature(c.env.STRIPE_WEBHOOK_SECRET, payload, c.req.header('stripe-signature') ?? null))) return c.text('bad signature', 400);
  const result = await handleStripeEvent(c.env, JSON.parse(payload));
  return c.json({ received: true, result });
});

  return r;
}
