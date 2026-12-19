import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { grantWelcome } from './credits';
import { type Env, type User, now, randomToken, sha256, uuid } from './lib';
import { sendBranded } from './mail';
import { applyReferral, readRef } from '../routes/growth';

const SESSION_COOKIE = 'sc_session';
const SESSION_DAYS = 30;

export async function requestMagicLink(env: Env, emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return false;
  // anti-spam : 3 liens max / 15 min / adresse
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM magic_links WHERE email=? AND expires_at > ?').bind(email, now()).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 3) return true;
  const token = randomToken();
  await env.DB.prepare('INSERT INTO magic_links (token_hash, email, expires_at) VALUES (?,?,?)').bind(await sha256(token), email, now() + 15 * 60_000).run();
  const link = `${env.APP_URL}/auth/verify?t=${token}`;
  await sendBranded(env, email, 'Votre lien de connexion Cyberalis', {
    preheader: 'Votre lien de connexion sécurisé, valable 15 minutes.',
    title: 'Connexion à votre espace',
    intro: 'Bonjour,<br>Cliquez sur le bouton ci-dessous pour vous connecter à Cyberalis. Aucun mot de passe nécessaire.',
    button: { label: 'Me connecter', url: link },
    note: `Ce lien est valable <b>15 minutes</b> et ne fonctionne qu'une fois.<br>Si le bouton ne marche pas, copiez cette adresse dans votre navigateur :<br><span style="word-break:break-all;color:#0f9f92">${link}</span>`,
    body: '<div style="padding:12px 14px;background:#f4f7fb;border-radius:10px;font-size:13px;color:#6b7a94">🔒 Vous n\'êtes pas à l\'origine de cette demande ? Ignorez simplement cet e-mail : personne ne pourra se connecter sans ce lien.</div>',
  });
  return true;
}

export async function consumeMagicLink(c: Context<{ Bindings: Env; Variables: any }>, token: string): Promise<boolean> {
  const env = c.env;
  const h = await sha256(token);
  const row = await env.DB.prepare('UPDATE magic_links SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at > ? RETURNING email')
    .bind(now(), h, now()).first<{ email: string }>();
  if (!row) return false;
  let user = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(row.email).first<{ id: string }>();
  if (!user) {
    const id = uuid();
    const ins = await env.DB.prepare('INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?,?,?)').bind(id, row.email, now()).run();
    if (ins.meta.changes) { await grantWelcome(env, id); await applyReferral(env, id, readRef(c)); }
    user = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(row.email).first<{ id: string }>();
  }
  const sess = randomToken();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').bind(await sha256(sess), user!.id, now() + SESSION_DAYS * 86400_000).run();
  setCookie(c, SESSION_COOKIE, sess, { httpOnly: true, secure: c.req.url.startsWith('https'), sameSite: 'Lax', path: '/', maxAge: SESSION_DAYS * 86400 });
  return true;
}

export async function currentUser(c: Context<{ Bindings: Env; Variables: any }>): Promise<User | null> {
  const t = getCookie(c, SESSION_COOKIE);
  if (!t) return null;
  return await c.env.DB.prepare('SELECT u.id, u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at > ?')
    .bind(await sha256(t), now()).first<User>();
}

export async function logout(c: Context<{ Bindings: Env; Variables: any }>) {
  const t = getCookie(c, SESSION_COOKIE);
  if (t) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(t)).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function verifyTurnstile(env: Env, token: string | undefined, ip: string | undefined) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip ?? '' }),
  });
  return ((await r.json()) as any).success === true;
}
