import { Hono } from 'hono';
import { html } from 'hono/html';
import { type Env, type User, PACKS, isAdmin, now, uuid } from './lib';
import { sendBranded } from './mail';

type Page = (c: any, title: string, body: any, status?: number, active?: string) => Promise<Response>;
type Flash = (c: any, path: string, m: string, ok?: boolean) => Response;

const fmt = (t: number | null) => (t ? new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }) : '—');
const priceFor = (credits: number) => PACKS.find((p) => p.credits === credits)?.priceCents ?? 0;

export function adminRoutes(page: Page, flash: Flash) {
  const a = new Hono<{ Bindings: Env; Variables: { user: User | null } }>();

  a.use('*', async (c, next) => {
    const u = c.get('user');
    if (!u || !isAdmin(c.env, u.email)) return c.notFound();
    await next();
  });

  a.get('/', async (c) => {
    const q = (c.req.query('q') ?? '').trim().toLowerCase();
    const DB = c.env.DB;
    const [kpi, buys, users, grants] = await Promise.all([
      DB.prepare(`SELECT (SELECT COUNT(*) FROM users) users,
        (SELECT COUNT(*) FROM scans WHERE status='done') scans,
        (SELECT COUNT(*) FROM scans WHERE status='done' AND created_at > ?) scans7,
        (SELECT COUNT(*) FROM monitors WHERE active=1) monitors`).bind(now() - 7 * 86400_000).first<any>(),
      DB.prepare(`SELECT delta, COUNT(*) n FROM credit_ledger WHERE reason='purchase' GROUP BY delta`).all<any>(),
      DB.prepare(`SELECT u.id, u.email, u.created_at,
        COALESCE((SELECT SUM(delta) FROM credit_ledger l WHERE l.user_id=u.id),0) balance,
        (SELECT COUNT(*) FROM scans s WHERE s.user_id=u.id AND s.status='done') scans,
        (SELECT MAX(created_at) FROM scans s WHERE s.user_id=u.id) last_scan, u.plan, u.plan_until
        FROM users u WHERE (?1 = '' OR u.email LIKE '%' || ?1 || '%') ORDER BY u.created_at DESC LIMIT 200`).bind(q).all<any>(),
      DB.prepare(`SELECT l.delta, l.note, l.created_at, u.email FROM credit_ledger l JOIN users u ON u.id=l.user_id WHERE l.reason='admin' ORDER BY l.id DESC LIMIT 15`).all<any>(),
    ]);
    const revenue = buys.results.reduce((s: number, b: any) => s + priceFor(b.delta) * b.n, 0) / 100;
    const k = (v: any, l: string) => html`<div class="card kpi" style="margin:0"><b>${v}</b><span>${l}</span></div>`;

    return page(c, 'Super admin', html`
<div class="row" style="justify-content:space-between;margin-bottom:16px"><div><div class="mut small">Super admin</div><h1 style="font-size:30px;margin:0">Pilotage Cyberalis</h1></div>
<span class="pill adm">∞ Crédits illimités</span></div>
<div class="grid4" style="margin-bottom:18px">${k(kpi?.users ?? 0, 'utilisateurs')}${k(kpi?.scans ?? 0, 'analyses réalisées')}${k(kpi?.scans7 ?? 0, 'analyses sur 7 jours')}${k(kpi?.monitors ?? 0, 'surveillances actives')}${k(revenue.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }), 'chiffre d\'affaires TTC')}</div>

<div class="card"><h2>Donner des crédits</h2>
<p class="mut small" style="margin-top:-6px">Si l'adresse n'a pas encore de compte, il est créé : les crédits l'attendront à sa première connexion. Un montant négatif retire des crédits.</p>
<form method="post" action="/admin/credits" class="row">
<input type="email" name="email" placeholder="ami@exemple.fr" required style="flex:2;min-width:220px">
<input type="number" name="amount" value="10" min="-10000" max="10000" step="1" required style="width:110px;flex:none">
<input type="text" name="note" placeholder="Motif (facultatif)" maxlength="120" style="flex:2">
<label class="small mut" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="notify" checked> Prévenir par e-mail</label>
<button class="btn">Créditer</button></form></div>

<div class="card"><h2>Accès Pro</h2>
<p class="mut small" style="margin-top:-6px">Offrir ou retirer l'offre Pro (parc, comparaison, marque blanche, surveillance incluse, IA étendue). Le compte est créé s'il n'existe pas.</p>
<form method="post" action="/admin/pro" class="row"><input type="email" name="email" placeholder="client@exemple.fr" required style="flex:2;min-width:220px">
<select name="months" style="width:190px;flex:none"><option value="1">1 mois</option><option value="3">3 mois</option><option value="12" selected>12 mois</option><option value="0">Sans limite</option><option value="-1">Retirer le Pro</option></select>
<button class="btn">Appliquer</button></form></div>

<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Utilisateurs</h2>
<form class="row" method="get" action="/admin"><input type="text" name="q" value="${q}" placeholder="Rechercher un e-mail" style="width:240px"><button class="btn sec sm">Filtrer</button></form></div>
<div class="tbl"><table><tr><th>E-mail</th><th>Inscrit</th><th>Solde</th><th>Analyses</th><th>Dernière</th><th></th></tr>
${users.results.length ? users.results.map((u: any) => html`<tr><td><b>${u.email}</b>${isAdmin(c.env, u.email) ? html` <span class="pill adm" style="padding:2px 8px;font-size:11px">admin</span>` : ''}</td>
<td class="mut">${fmt(u.created_at)}</td><td><b>${isAdmin(c.env, u.email) ? '∞' : u.balance}</b>${u.plan === 'pro' && (!u.plan_until || u.plan_until > Date.now()) ? html` <span class="st pass" style="min-width:0">PRO${u.plan_until ? ' → ' + new Date(u.plan_until).toLocaleDateString('fr-FR') : ''}</span>` : ''}</td><td>${u.scans}</td><td class="mut">${fmt(u.last_scan)}</td>
<td style="text-align:right;white-space:nowrap">${[5, 20].map((n) => html`<form method="post" action="/admin/credits" style="display:inline"><input type="hidden" name="email" value="${u.email}"><input type="hidden" name="amount" value="${n}"><input type="hidden" name="notify" value="on"><button class="btn sec sm">+${n}</button></form> `)}</td></tr>`)
      : html`<tr><td colspan="6" class="empty">Aucun utilisateur${q ? ' pour ce filtre' : ''}.</td></tr>`}</table></div></div>

<div class="card"><h2>Dernières attributions</h2>${grants.results.length ? html`<div class="tbl"><table><tr><th>Date</th><th>Utilisateur</th><th>Crédits</th><th>Motif</th></tr>
${grants.results.map((g: any) => html`<tr><td class="mut">${fmt(g.created_at)}</td><td>${g.email}</td><td><b style="color:${g.delta > 0 ? 'var(--ok)' : 'var(--bad)'}">${g.delta > 0 ? '+' : ''}${g.delta}</b></td><td class="mut">${g.note ?? ''}</td></tr>`)}</table></div>`
      : html`<p class="empty">Aucune attribution pour l'instant.</p>`}</div>`, 200, 'admin');
  });

  a.post('/pro', async (c) => {
    const f = await c.req.parseBody();
    const email = String(f.email ?? '').trim().toLowerCase();
    const months = Math.trunc(Number(f.months));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || ![-1, 0, 1, 3, 12].includes(months)) return flash(c, '/admin', 'Saisie invalide.', false);
    const DB = c.env.DB;
    let u = await DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first<{ id: string }>();
    if (!u && months !== -1) {
      await DB.prepare('INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?,?,?)').bind(uuid(), email, now()).run();
      u = await DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first<{ id: string }>();
    }
    if (!u) return flash(c, '/admin', 'Utilisateur introuvable.', false);
    if (months === -1) {
      await DB.prepare(`UPDATE users SET plan=NULL, plan_until=NULL, plan_source=NULL WHERE id=?`).bind(u.id).run();
      return flash(c, '/admin', `Offre Pro retirée à ${email}.`);
    }
    const until = months === 0 ? null : now() + months * 30 * 86400_000;
    await DB.prepare(`UPDATE users SET plan='pro', plan_until=?, plan_source='admin' WHERE id=?`).bind(until, u.id).run();
    c.executionCtx.waitUntil(sendBranded(c.env, email, 'Votre accès Cyberalis Pro est activé', {
      preheader: 'Parc multi-sites, comparaison, marque blanche et IA : tout est débloqué.', tone: 'success',
      title: 'Bienvenue dans Cyberalis Pro ✦',
      intro: `Bonjour,<br>L'offre <b>Pro</b> vient d'être activée sur votre compte${until ? ` jusqu'au <b>${new Date(until).toLocaleDateString('fr-FR')}</b>` : ''}.`,
      button: { label: 'Accéder à mon espace', url: `${c.env.APP_URL}/connexion` },
      body: '<ul style="padding-left:18px;margin:0"><li>Parc multi-sites avec évolution des notes</li><li>Comparaison avec vos concurrents</li><li>Rapports et PDF à votre marque</li><li>Surveillance incluse et explications IA</li></ul>',
    }).catch(console.error));
    return flash(c, '/admin', `Pro activé pour ${email}${until ? ` jusqu'au ${new Date(until).toLocaleDateString('fr-FR')}` : ' sans limite'}.`);
  });

  a.post('/credits', async (c) => {
    const f = await c.req.parseBody();
    const email = String(f.email ?? '').trim().toLowerCase();
    const amount = Math.trunc(Number(f.amount));
    const note = String(f.note ?? '').trim().slice(0, 120) || null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return flash(c, '/admin', 'Adresse e-mail invalide.', false);
    if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 10000) return flash(c, '/admin', 'Montant invalide (entre -10 000 et 10 000, non nul).', false);

    const DB = c.env.DB;
    let user = await DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first<{ id: string }>();
    let created = false;
    if (!user) {
      const id = uuid();
      await DB.prepare('INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?,?,?)').bind(id, email, now()).run();
      user = await DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first<{ id: string }>();
      created = true;
    }
    await DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, ?, 'admin', ?, ?, ?)`)
      .bind(user!.id, amount, note, c.get('user')!.email, now()).run();

    if (f.notify && amount > 0)
      c.executionCtx.waitUntil(sendBranded(c.env, email, `Vous avez reçu ${amount} crédit${amount > 1 ? 's' : ''} Cyberalis`, {
        preheader: `${amount} crédit${amount > 1 ? 's' : ''} offert${amount > 1 ? 's' : ''} pour analyser la sécurité de vos sites.`, tone: 'success',
        title: `${amount} crédit${amount > 1 ? 's' : ''} vous attend${amount > 1 ? 'ent' : ''} 🎁`,
        intro: `Bonjour,<br>${amount} crédit${amount > 1 ? 's' : ''} vous ${amount > 1 ? 'ont' : 'a'} été offert${amount > 1 ? 's' : ''} sur <b>Cyberalis</b>, le service qui vérifie la sécurité de votre site web en quelques secondes${note ? ` <span style="color:#6b7a94">(${note.replace(/[<>&"]/g, '')})</span>` : ''}.`,
        button: { label: 'Analyser mon site', url: `${c.env.APP_URL}/connexion` },
        note: 'HTTPS, certificat, en-têtes, cookies, DNS, RGPD : une note de A à F et les correctifs prêts à copier.',
      }).catch(console.error));

    return flash(c, '/admin', `${amount > 0 ? '+' : ''}${amount} crédit${Math.abs(amount) > 1 ? 's' : ''} pour ${email}${created ? ' (compte créé)' : ''}.`);
  });

  return a;
}
