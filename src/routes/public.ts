import { Hono } from 'hono';
// Pages publiques : accueil, tarifs, fonctionnalités, exposition du visiteur, pages statiques, SEO.
import { html } from 'hono/html';
import { contactEmail, now, sha256 } from '../core/lib';
import { cgu, confidentialite, mentions } from '../content/legal';
import { DOCS, helpIndex, helpPage } from '../content/help';
import { exposure, exposureAdvice } from '../addons/exposure';
import { EMAIL_LOGO_PNG } from '../core/email-logo';
import { featuresPage, landing, LOGO, pricingPage } from '../ui';
import { type AppEnv, page } from './_shared';

export function publicRoutes() {
  const r = new Hono<AppEnv>();

r.get('/email-logo.png', (c) => c.body(Uint8Array.from(atob(EMAIL_LOGO_PNG), (ch) => ch.charCodeAt(0)), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' }));
r.get('/favicon.svg', (c) => c.body(String(LOGO).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 200, { 'content-type': 'image/svg+xml' }));

r.get('/api/exposure', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  return c.json(await exposure(c.req.raw));
});

r.post('/api/exposure/ai', async (c) => {
  if (!c.env.AI) return c.json({ error: 'IA indisponible.' }, 503);
  const ipHash = await sha256((c.req.header('cf-connecting-ip') ?? 'x') + ':expo-ai');
  const n = await c.env.DB.prepare(`SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND hostname='expo-ai' AND created_at > ?`).bind(ipHash, now() - 86400_000).first<{ n: number }>();
  if ((n?.n ?? 0) >= 5) return c.json({ error: 'Limite de 5 conseils IA par jour atteinte.' }, 429);
  const body: any = await c.req.json().catch(() => ({}));
  try {
    const text = await exposureAdvice(c.env, c.req.raw, !!body.rtcLeak);
    if (!text) throw new Error('vide');
    await c.env.DB.prepare(`INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, 'expo-ai', ?)`).bind(ipHash, now()).run();
    return c.json({ text });
  } catch (e) { console.error('expo-ai', e); return c.json({ error: 'L\'IA n\'a pas pu répondre, réessayez.' }, 502); }
});

r.get('/', (c) => {
  const cf: any = (c.req.raw as any).cf ?? {};
  const v = { ip: c.req.header('cf-connecting-ip'), country: cf.country, city: cf.city, org: cf.asOrganization, asn: cf.asn };
  c.header('Cache-Control', 'private, no-store');
  return page(c, 'Vérifiez la sécurité de votre site', landing(!!c.get('user'), c.env.FREE_CREDITS, c.env.TURNSTILE_SITEKEY, v));
});

r.get('/tarifs', (c) => page(c, 'Tarifs', pricingPage(!!c.get('user'), c.env.FREE_CREDITS), 200, 'tarifs'));
r.get('/fonctionnalites', (c) => page(c, 'Fonctionnalités', featuresPage(), 200, 'fonctions'));

r.get('/bot', (c) => page(c, 'Notre robot', html`<div class="card"><h2>Cyberalis/1.0</h2>
<p>Ce robot effectue, à la demande d'un utilisateur, une analyse <b>passive</b> : il charge la page d'accueil, /.well-known/security.txt et consulte les DNS publics, comme un navigateur. Aucune tentative d'intrusion.</p>
<p>Les analyses approfondies ne visent que des domaines dont le propriétaire a prouvé le contrôle.</p>
<p>Contact abus : <a href="mailto:${contactEmail(c.env)}">${contactEmail(c.env)}</a></p></div>`));

r.get('/cgu', (c) => page(c, 'CGU / CGV', cgu));
r.get('/aide', (c) => page(c, 'Centre d\'aide sécurité web', helpIndex));
r.get('/aide/:slug', (c) => { const d = DOCS.find((x) => x.slug === c.req.param('slug')); return d ? page(c, d.title, helpPage(d)) : c.notFound(); });
r.get('/robots.txt', (c) => c.text(`User-agent: *\nAllow: /\nDisallow: /compte\nDisallow: /admin\nDisallow: /scan/\nDisallow: /r/\nSitemap: ${c.env.APP_URL}/sitemap.xml\n`));
r.get('/sitemap.xml', (c) => c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', '/fonctionnalites', '/tarifs', '/hebergeur', '/fuites', '/aide', '/api', '/cgu', '/mentions-legales', '/confidentialite', ...DOCS.map((d) => '/aide/' + d.slug)].map((p) => `<url><loc>${c.env.APP_URL}${p}</loc></url>`).join('')}</urlset>`, 200, { 'content-type': 'application/xml' }));
r.get('/mentions-legales', (c) => page(c, 'Mentions légales', mentions));
r.get('/confidentialite', (c) => page(c, 'Confidentialité', confidentialite));

  return r;
}
