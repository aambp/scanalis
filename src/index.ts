// Point d'entrée du Worker : middlewares, montage des routes, tâches planifiées. Carte du code : docs/ARCHITECTURE.md
import { Hono } from 'hono';
import { currentUser } from './core/auth';
import type { Env } from './core/lib';
import { captureRef, growthRoutes } from './routes/growth';
import { adminRoutes } from './routes/admin';
import { monthlyReports, proRoutes } from './routes/pro';
import { addonRoutes } from './routes/addons';
import { publicRoutes } from './routes/public';
import { authRoutes } from './routes/auth';
import { accountRoutes } from './routes/account';
import { scanRoutes } from './routes/scans';
import { hookRoutes } from './routes/hooks';
import { izemRoutes } from './routes/izem';
import { uptimeRoutes } from './routes/uptime';
import { hostinfoRoutes } from './routes/hostinfo';
import { leakRoutes } from './routes/leaks';
import { purgeUptime, runUptime } from './watch/uptime';
import { type AppEnv, flash, msg, page } from './routes/_shared';
import { runMonitors } from './watch/monitor';
import { reapStaleEngineScans } from './scan/engine';
export { Engine } from './scan/engine';

const app = new Hono<AppEnv>();

// Ancien nom : scanalis.amn-conseil.fr redirige vers cyberalis (sauf webhooks, rappels moteur, API et badges déjà intégrés)
app.use('*', async (c, next) => {
  const u = new URL(c.req.url);
  if (u.hostname === 'scanalis.amn-conseil.fr' && !c.env.APP_URL.includes(u.hostname) && !/^\/(stripe\/|internal\/|api\/v1|badge\/)/.test(u.pathname))
    return c.redirect(`${c.env.APP_URL}${u.pathname}${u.search}`, 301);
  await next();
});

app.use('*', async (c, next) => {
  captureRef(c);
  c.set('user', await currentUser(c));
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

app.route('/', publicRoutes());
app.route('/', authRoutes());
app.route('/', accountRoutes());
app.route('/', scanRoutes());
app.route('/', hookRoutes());
app.route('/', izemRoutes());
app.route('/', uptimeRoutes());
app.route('/', hostinfoRoutes());
app.route('/', leakRoutes());
app.route('/admin', adminRoutes(page, flash));
app.route('/', growthRoutes(page, flash));
app.route('/', proRoutes(page, flash));
app.route('/', addonRoutes(page, flash));

app.notFound((c) => page(c, 'Introuvable', msg('Page introuvable.', true), 404));
app.onError((err, c) => { console.error(err); return page(c, 'Erreur', msg('Une erreur est survenue.', true), 500); });

export default {
  fetch: app.fetch,
  // « * * * * * » : disponibilité chaque minute ; « 17 * * * * » : analyses planifiées, purge, rapports mensuels
  scheduled: (e: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(e.cron === '* * * * *'
    ? runUptime(env, e.scheduledTime)
    : Promise.all([runMonitors(env), reapStaleEngineScans(env), monthlyReports(env, new Date(e.scheduledTime)), purgeUptime(env)])),
};
