// Notifications push Web (VAPID, sans chiffrement de contenu) : le message est stocké en base,
// le service worker le récupère à la réception du push. Clés VAPID générées une fois et gardées dans `settings`.
import { contactEmail, type Env, now } from './lib';

const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = new TextEncoder();

type Vapid = { publicKey: string; privateJwk: JsonWebKey };

export async function vapidKeys(env: Env): Promise<Vapid> {
  const row = await env.DB.prepare(`SELECT v FROM settings WHERE k='vapid'`).first<{ v: string }>();
  if (row) return JSON.parse(row.v);
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const v: Vapid = { publicKey: b64u((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer), privateJwk: (await crypto.subtle.exportKey('jwk', kp.privateKey)) as JsonWebKey };
  await env.DB.prepare(`INSERT OR IGNORE INTO settings (k, v) VALUES ('vapid', ?)`).bind(JSON.stringify(v)).run();
  return JSON.parse((await env.DB.prepare(`SELECT v FROM settings WHERE k='vapid'`).first<{ v: string }>())!.v);
}

async function vapidAuth(env: Env, endpoint: string, v: Vapid) {
  const key = await crypto.subtle.importKey('jwk', v.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: `mailto:${contactEmail(env)}` })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.publicKey}`;
}

export type Notice = { title: string; body: string; url?: string };

/** Enregistre la notification (cloche + service worker) et réveille les appareils abonnés. */
export async function pushUser(env: Env, userId: string, n: Notice) {
  await env.DB.prepare('INSERT INTO notifications (user_id, title, body, url, created_at) VALUES (?, ?, ?, ?, ?)').bind(userId, n.title.slice(0, 120), n.body.slice(0, 300), n.url ?? null, now()).run();
  const subs = await env.DB.prepare('SELECT endpoint FROM push_subscriptions WHERE user_id=?').bind(userId).all<{ endpoint: string }>();
  if (!subs.results.length) return;
  const v = await vapidKeys(env);
  await Promise.all(subs.results.map(async ({ endpoint }) => {
    const r = await fetch(endpoint, { method: 'POST', headers: { authorization: await vapidAuth(env, endpoint, v), ttl: '86400', urgency: 'high', 'content-length': '0' } }).catch(() => null);
    if (r && (r.status === 404 || r.status === 410)) await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').bind(endpoint).run();
  }));
}
