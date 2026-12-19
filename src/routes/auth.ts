import { Hono } from 'hono';
// Connexion par lien magique.
import { html } from 'hono/html';
import { consumeMagicLink, logout, requestMagicLink, verifyTurnstile } from '../core/auth';
import { LOGO } from '../ui';
import { type AppEnv, flash, msg, page } from './_shared';

export function authRoutes() {
  const r = new Hono<AppEnv>();

r.get('/connexion', (c) => c.get('user') ? c.redirect('/compte') : page(c, 'Connexion', html`<div class="card" style="max-width:460px;margin:40px auto;padding:32px"><div style="text-align:center;margin-bottom:18px">${LOGO}<h2 style="margin:10px 0 4px">${c.req.query('envoye') ? 'Consultez vos e-mails' : 'Connexion ou inscription'}</h2>
<p class="mut" style="margin:0">${c.req.query('envoye') ? 'Cliquez sur le lien reçu (valable 15 minutes).' : `Recevez un lien de connexion par e-mail, sans mot de passe. ${c.env.FREE_CREDITS} analyses offertes à l'inscription.`}</p></div>
<form method="post" action="/auth/request"><input type="email" name="email" placeholder="vous@exemple.fr" required>
${c.env.TURNSTILE_SITEKEY ? html`<div class="cf-turnstile" data-sitekey="${c.env.TURNSTILE_SITEKEY}" style="margin-top:10px"></div>` : ''}
<button class="btn" style="margin-top:12px;width:100%">Recevoir le lien</button></form></div>`, 200, 'connexion'));

r.post('/auth/request', async (c) => {
  const f = await c.req.parseBody();
  if (!(await verifyTurnstile(c.env, f['cf-turnstile-response'] as string, c.req.header('cf-connecting-ip'))))
    return page(c, 'Connexion', msg('Vérification anti-robot échouée, réessayez.', true), 400);
  const ok = await requestMagicLink(c.env, String(f.email ?? ''));
  return ok ? flash(c, '/connexion?envoye=1', 'Lien envoyé ! Vérifiez votre boîte (et les indésirables).') : flash(c, '/connexion', 'Adresse e-mail invalide.', false);
});

r.get('/auth/verify', async (c) => {
  const ok = await consumeMagicLink(c, c.req.query('t') ?? '');
  return ok ? c.redirect('/compte') : page(c, 'Lien expiré', msg('Lien invalide ou expiré. Demandez-en un nouveau.', true), 400);
});

r.post('/deconnexion', async (c) => { await logout(c); return c.redirect('/'); });

  return r;
}
