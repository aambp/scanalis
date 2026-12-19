// Aides communes aux routes : rendu de page, messages flash, garde de connexion.
import { html } from 'hono/html';
import { balance } from '../core/credits';
import { type Env, type User, isAdmin } from '../core/lib';
import { layout } from '../ui';

export type AppEnv = { Bindings: Env; Variables: { user: User | null } };
export type Page = (c: any, title: string, body: any, status?: number, active?: string) => Promise<Response>;
export type Flash = (c: any, path: string, m: string, ok?: boolean) => Response;

export const page = async (c: any, title: string, body: any, status = 200, active?: string) => {
  const user = c.get('user') as User | null;
  const admin = isAdmin(c.env, user?.email);
  return c.html(layout(title, body, { user, admin, active, balance: user && !admin ? await balance(c.env, user.id) : 0, sitekey: c.env.TURNSTILE_SITEKEY }), status);
};
export const flash = (c: any, path: string, m: string, ok = true) => {
  const [p, hash] = path.split('#');
  return c.redirect(`${p}${p.includes('?') ? '&' : '?'}${ok ? 'ok' : 'err'}=${encodeURIComponent(m)}${hash ? '#' + hash : ''}`, 303);
};
export const needUser = (c: any) => (c.get('user') ? null : c.redirect('/connexion'));
export const msg = (t: string, err = false) => html`<div class="alert ${err ? 'err' : ''}">${t}</div>`;
