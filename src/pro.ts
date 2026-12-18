import { Hono } from 'hono';
import { html, raw } from 'hono/html';
import { normalizeHost } from './guard';
import { type Env, type User, COSTS, isAdmin, now } from './lib';
import { sendBranded } from './mail';
import { sitesTable } from './email';
import { runUserScan } from './runscan';
import { CATEGORY_LABEL, type Category, type ScanResult } from './scan/types';
import { gradeBadge } from './ui';
import { createPortal, createProCheckout, PRO_PLAN } from './stripe';

type Page = (c: any, title: string, body: any, status?: number, active?: string) => Promise<Response>;
type Flash = (c: any, path: string, m: string, ok?: boolean) => Response;
type AppEnv = { Bindings: Env; Variables: { user: User | null } };

export type Account = { pro: boolean; source: string | null; plan_until: number | null; brand_name: string | null; brand_color: string | null; brand_logo: string | null };

export async function account(env: Env, u: User | null): Promise<Account> {
  if (!u) return { pro: false, source: null, plan_until: null, brand_name: null, brand_color: null, brand_logo: null };
  const r = await env.DB.prepare('SELECT plan, plan_until, plan_source, brand_name, brand_color, brand_logo FROM users WHERE id=?').bind(u.id).first<any>();
  const pro = isAdmin(env, u.email) || (r?.plan === 'pro' && (!r.plan_until || r.plan_until > now()));
  return { pro, source: r?.plan_source ?? null, plan_until: r?.plan_until ?? null, brand_name: r?.brand_name ?? null, brand_color: r?.brand_color ?? null, brand_logo: r?.brand_logo ?? null };
}
export const isProUser = async (env: Env, u: User) => (await account(env, u)).pro;

const AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const AI_QUOTA = { free: 3, pro: 60 };

const proGate = (title: string) => html`<div class="card" style="text-align:center;padding:40px"><div class="k">Offre Pro</div><h1 style="font-size:30px">${title}</h1>
<p class="mut">Cette fonctionnalité fait partie de l'offre Pro : parc multi-sites, comparaison avec vos concurrents, rapports à votre marque, surveillance incluse et explications IA étendues.</p>
<a class="btn" href="/compte#pro">Découvrir l'offre Pro</a></div>`;

export function proRoutes(page: Page, flash: Flash) {
  const g = new Hono<AppEnv>();

  // ---------- Explication IA d'un contrôle ----------
  g.post('/scan/:id/ai/:check', async (c) => {
    const u = c.get('user'); if (!u) return c.json({ error: 'Session expirée.' }, 401);
    const { id, check } = c.req.param();
    const cached = await c.env.DB.prepare('SELECT text FROM ai_explanations WHERE scan_id=? AND check_id=? AND user_id=?').bind(id, check, u.id).first<{ text: string }>();
    if (cached) return c.json({ text: cached.text });
    const s = await c.env.DB.prepare(`SELECT result_json FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(id, u.id).first<any>();
    if (!s) return c.json({ error: 'Rapport introuvable.' }, 404);
    const r = JSON.parse(s.result_json) as ScanResult;
    const chk = r.checks.find((x) => x.id === check);
    if (!chk) return c.json({ error: 'Contrôle introuvable.' }, 404);
    const acc = await account(c.env, u);
    if (!isAdmin(c.env, u.email)) {
      const used = await c.env.DB.prepare('SELECT COUNT(*) n FROM ai_explanations WHERE user_id=? AND created_at > ?').bind(u.id, now() - 86400_000).first<{ n: number }>();
      const q = acc.pro ? AI_QUOTA.pro : AI_QUOTA.free;
      if ((used?.n ?? 0) >= q) return c.json({ error: `Limite de ${q} explications IA par jour atteinte${acc.pro ? '' : ' (60 avec l\'offre Pro)'}.` }, 429);
    }
    if (!c.env.AI) return c.json({ error: 'IA indisponible pour le moment.' }, 503);
    const stack = (r.tech ?? []).map((t) => t.name + (t.version ? ' ' + t.version : '')).join(', ') || 'inconnue';
    const prompt = `Site : ${r.hostname}\nTechnologies détectées : ${stack}\nContrôle : ${chk.title}\nRésultat : ${chk.status} — ${chk.detail}\nCorrectif générique proposé : ${chk.fix ?? 'aucun'}\n\nExplique en français, pour un gérant de PME non technicien puis pour son développeur :\n1) Le risque concret en 2 phrases (sans dramatiser).\n2) Les étapes précises pour corriger, adaptées aux technologies détectées (si Cloudflare, WordPress, nginx ou Apache sont présents, donne le chemin exact dans l'interface ou la configuration).\n3) Comment vérifier que c'est corrigé.\nFormat : titres courts en **gras**, listes numérotées, code dans des blocs \`\`\`. 220 mots maximum. N'invente aucune information sur le site.`;
    try {
      const out: any = await (c.env.AI as any).run(AI_MODEL, {
        messages: [{ role: 'system', content: 'Tu es un expert en sécurité web qui conseille des PME françaises. Réponses exactes, concrètes, sans jargon inutile.' }, { role: 'user', content: prompt }],
        max_tokens: 700,
      });
      const text = String(out?.response ?? '').trim();
      if (!text) throw new Error('vide');
      await c.env.DB.prepare('INSERT OR REPLACE INTO ai_explanations (scan_id, check_id, user_id, text, created_at) VALUES (?,?,?,?,?)').bind(id, check, u.id, text, now()).run();
      return c.json({ text });
    } catch (e) {
      console.error('AI', e);
      return c.json({ error: 'L\'IA n\'a pas pu répondre, réessayez dans un instant.' }, 502);
    }
  });

  // ---------- Parc multi-sites ----------
  g.get('/parc', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    if (!(await isProUser(c.env, u))) return page(c, 'Parc', proGate('Votre parc de sites en un coup d\'œil'), 200, 'parc');
    const rows = (await c.env.DB.prepare(`SELECT s.hostname, s.id, s.grade, s.score, s.created_at,
      (SELECT score FROM scans p WHERE p.user_id=s.user_id AND p.hostname=s.hostname AND p.status='done' AND p.created_at < s.created_at ORDER BY p.created_at DESC LIMIT 1) prev,
      (SELECT COUNT(*) FROM monitors m WHERE m.user_id=s.user_id AND m.hostname=s.hostname AND m.active=1) mon
      FROM scans s WHERE s.user_id=? AND s.status='done' AND s.created_at = (SELECT MAX(created_at) FROM scans x WHERE x.user_id=s.user_id AND x.hostname=s.hostname AND x.status='done')
      ORDER BY s.score ASC`).bind(u.id).all<any>()).results;
    const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length) : 0;
    const crit = rows.filter((r) => r.score < 50).length;
    const k = (v: any, l: string) => html`<div class="card kpi" style="margin:0"><b>${v}</b><span>${l}</span></div>`;
    return page(c, 'Parc', html`<div class="k">Offre Pro</div><h1 style="font-size:34px">Votre parc de sites</h1>
<div class="grid4" style="margin:18px 0">${k(rows.length, 'sites suivis')}${k(avg + '/100', 'score moyen')}${k(crit, 'sites sous 50')}${k(rows.filter((r) => r.mon).length, 'sous surveillance')}</div>
<div class="card"><div class="tbl"><table><tr><th></th><th>Site</th><th>Score</th><th>Évolution</th><th>Dernière analyse</th><th>Surveillance</th><th></th></tr>
${rows.length ? rows.map((r) => { const d = r.prev == null ? null : r.score - r.prev; return html`<tr><td>${gradeBadge(r.grade)}</td><td><b>${r.hostname}</b></td><td>${r.score}/100</td>
<td>${d == null ? html`<span class="mut">—</span>` : html`<span class="st ${d > 0 ? 'pass' : d < 0 ? 'fail' : 'info'}">${d > 0 ? '+' : ''}${d}</span>`}</td>
<td class="mut">${new Date(r.created_at).toLocaleDateString('fr-FR')}</td><td>${r.mon ? html`<span class="st pass">Active</span>` : html`<span class="mut">—</span>`}</td>
<td style="text-align:right;white-space:nowrap"><a class="btn sec sm" href="/scan/${r.id}">Rapport</a> <form method="post" action="/scan" data-scan style="display:inline"><input type="hidden" name="host" value="${r.hostname}"><input type="hidden" name="kind" value="passive"><button class="btn sm">Relancer</button></form></td></tr>`; })
      : html`<tr><td colspan="7" class="empty">Aucun site analysé pour l'instant.</td></tr>`}</table></div></div>`, 200, 'parc');
  });

  // ---------- Comparaison concurrentielle ----------
  g.get('/comparer', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    if (!(await isProUser(c.env, u))) return page(c, 'Comparer', proGate('Comparez-vous à vos concurrents'), 200, 'comparer');
    return page(c, 'Comparer', html`<div class="card"><div class="k">Offre Pro</div><h1 style="font-size:32px">Votre site face à vos concurrents</h1>
<p class="mut">Analyse passive de votre site et de 3 concurrents maximum, comparée catégorie par catégorie. Comptez une quinzaine de secondes.</p>
<form method="post" action="/comparer" class="row" data-wait><input type="text" name="host" placeholder="votre-site.fr" required style="flex-basis:100%">
<input type="text" name="c1" placeholder="concurrent-1.fr" required><input type="text" name="c2" placeholder="concurrent-2.fr"><input type="text" name="c3" placeholder="concurrent-3.fr">
<button class="btn">Comparer</button></form></div>`, 200, 'comparer');
  });

  g.post('/comparer', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    if (!(await isProUser(c.env, u))) return c.redirect('/comparer');
    const f = await c.req.parseBody();
    const hosts = [f.host, f.c1, f.c2, f.c3].map((h) => normalizeHost(String(h ?? ''))).filter((h): h is string => !!h);
    const uniq = [...new Set(hosts)].slice(0, 4);
    if (uniq.length < 2) return flash(c, '/comparer', 'Indiquez votre site et au moins un concurrent valides.', false);
    const res = await Promise.all(uniq.map((h) => runUserScan(c.env, u, h, undefined, { free: true })));
    const ok = res.map((r, i) => ({ host: uniq[i], r })).filter((x) => x.r.ok) as { host: string; r: { ok: true; scanId: string; result: ScanResult } }[];
    if (!ok.length) return flash(c, '/comparer', 'Aucun site n\'a pu être analysé.', false);
    const cats: Category[] = ['https', 'headers', 'cookies', 'cms', 'privacy', 'dns', 'exposure'];
    const pct = (r: ScanResult, cat: Category) => { const cs = r.checks.filter((x) => x.category === cat && x.status !== 'info'); return cs.length ? Math.round((cs.filter((x) => x.status === 'pass').length / cs.length) * 100) : null; };
    const best = (cat: Category) => Math.max(...ok.map((x) => pct(x.r.result, cat) ?? -1));
    const cell = (v: number | null, b: number) => v == null ? html`<td class="mut">—</td>` : html`<td><b style="color:${v === b ? 'var(--ok)' : v < 50 ? 'var(--bad)' : 'inherit'}">${v}%</b></td>`;
    const failed = uniq.filter((h) => !ok.some((x) => x.host === h));
    const mine = ok[0]?.host === uniq[0] ? ok[0].r.result : null;
    const rank = [...ok].sort((a, b) => b.r.result.score - a.r.result.score).findIndex((x) => x.host === uniq[0]) + 1;
    return page(c, 'Comparaison', html`<div class="card"><div class="k">Comparaison concurrentielle</div><h1 style="font-size:32px">${mine ? html`${uniq[0]} est ${rank === 1 ? 'le mieux protégé' : `${rank}e sur ${ok.length}`}` : 'Résultats'}</h1>
${failed.length ? html`<p class="mut small">Non analysés : ${failed.join(', ')}.</p>` : ''}
<div class="tbl"><table><tr><th>Catégorie</th>${ok.map((x, i) => html`<th>${i === 0 && mine ? 'Vous · ' : ''}${x.host}</th>`)}</tr>
<tr><td><b>Note</b></td>${ok.map((x) => html`<td>${gradeBadge(x.r.result.grade)} <span class="mut small">${x.r.result.score}/100</span></td>`)}</tr>
${cats.map((cat) => html`<tr><td>${CATEGORY_LABEL[cat]}</td>${ok.map((x) => cell(pct(x.r.result, cat), best(cat)))}</tr>`)}
<tr><td></td>${ok.map((x) => html`<td><a class="btn sec sm" href="/scan/${x.r.scanId}">Rapport</a></td>`)}</tr></table></div></div>`, 200, 'comparer');
  });

  // ---------- Abonnement ----------
  g.post('/compte/pro', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const url = await createProCheckout(c.env, u).catch((e) => { console.error(e); return null; });
    return url ? c.redirect(url, 303) : flash(c, '/compte#pro', 'Paiement indisponible pour le moment : contactez-nous pour activer le Pro.', false);
  });
  g.post('/compte/portail', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const r = await c.env.DB.prepare('SELECT stripe_customer FROM users WHERE id=?').bind(u.id).first<{ stripe_customer: string | null }>();
    const url = r?.stripe_customer ? await createPortal(c.env, r.stripe_customer).catch(() => null) : null;
    return url ? c.redirect(url, 303) : flash(c, '/compte#pro', 'Aucun abonnement Stripe à gérer.', false);
  });

  // ---------- Marque blanche ----------
  g.post('/compte/marque', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    if (!(await isProUser(c.env, u))) return flash(c, '/compte', 'Réservé à l\'offre Pro.', false);
    const f = await c.req.parseBody();
    const name = String(f.brand_name ?? '').trim().slice(0, 60) || null;
    const color = /^#[0-9a-fA-F]{6}$/.test(String(f.brand_color ?? '')) ? String(f.brand_color) : null;
    let logo = String(f.brand_logo ?? '').trim() || null;
    if (logo && !/^https:\/\/[^\s"'<>]{5,300}$/.test(logo)) return flash(c, '/compte#marque', 'Logo : URL https d\'une image attendue.', false);
    await c.env.DB.prepare('UPDATE users SET brand_name=?, brand_color=?, brand_logo=? WHERE id=?').bind(name, color, logo, u.id).run();
    return flash(c, '/compte#marque', 'Marque enregistrée : elle apparaît sur vos rapports partagés et vos PDF.');
  });

  return g;
}

/** Bloc « Offre Pro » + marque blanche dans la page compte. */
export function proAccountCard(acc: Account, admin: boolean) {
  const until = acc.plan_until ? new Date(acc.plan_until).toLocaleDateString('fr-FR') : null;
  return html`<div class="card" id="pro"><div class="row" style="justify-content:space-between"><div><div class="k">Offre</div><h2 style="margin:4px 0 0">${acc.pro ? `Pro${admin ? ' (super admin)' : until ? ` · jusqu'au ${until}` : ''}` : 'Gratuite'}</h2></div>
${acc.pro ? html`<div class="row"><span class="pill adm"><span class="dot"></span>PRO</span>${acc.source === 'stripe' ? html`<form method="post" action="/compte/portail" style="margin:0"><button class="btn sec sm">Gérer l'abonnement</button></form>` : ''}</div>`
  : html`<form method="post" action="/compte/pro" style="margin:0"><button class="btn">Passer Pro · ${PRO_PLAN.priceCents / 100} €/mois</button></form>`}</div>
<p class="mut">${acc.pro ? 'Parc multi-sites, comparaison concurrentielle, rapports à votre marque, surveillance incluse, 60 explications IA par jour.' : `Pro : ${PRO_PLAN.credits} crédits chaque mois, parc multi-sites, comparaison avec vos concurrents, rapports à votre marque, surveillance incluse et 60 explications IA par jour. Sans engagement.`}</p>
${acc.pro ? html`<form method="post" action="/compte/marque" class="row" id="marque" style="margin-top:8px">
<input type="text" name="brand_name" value="${acc.brand_name ?? ''}" placeholder="Nom de votre agence" maxlength="60">
<input type="text" name="brand_logo" value="${acc.brand_logo ?? ''}" placeholder="URL https de votre logo">
<label class="small mut" style="display:flex;gap:6px;align-items:center">Couleur <input type="color" name="brand_color" value="${acc.brand_color ?? '#2ad4c0'}" style="width:44px;height:38px;border:0;background:none;padding:0"></label>
<button class="btn sec">Enregistrer la marque</button></form>` : ''}</div>`;
}

/** Rapport mensuel (1er du mois, 7 h UTC) pour les utilisateurs ayant une surveillance active. */
export async function monthlyReports(env: Env, at: Date) {
  if (at.getUTCDate() !== 1 || at.getUTCHours() !== 7) return;
  const users = (await env.DB.prepare(`SELECT DISTINCT u.id, u.email FROM users u JOIN monitors m ON m.user_id=u.id AND m.active=1`).all<any>()).results;
  for (const u of users) {
    const rows = (await env.DB.prepare(`SELECT m.hostname, s.grade, s.score, s.id,
      (SELECT score FROM scans p WHERE p.user_id=m.user_id AND p.hostname=m.hostname AND p.status='done' AND p.created_at < ? ORDER BY p.created_at DESC LIMIT 1) prev
      FROM monitors m LEFT JOIN scans s ON s.id=m.last_scan_id WHERE m.user_id=? AND m.active=1`).bind(at.getTime() - 30 * 86400_000, u.id).all<any>()).results;
    if (!rows.length) continue;
    const month = at.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    const table = sitesTable(rows.map((r: any) => ({ host: r.hostname, grade: r.grade, score: r.score, url: r.id ? `${env.APP_URL}/scan/${r.id}` : undefined,
      delta: r.prev == null || r.score == null ? undefined : `${r.score - r.prev > 0 ? '+' : ''}${r.score - r.prev} pts sur 30 jours` })));
    await sendBranded(env, u.email, `Votre bilan sécurité — ${month}`, {
      preheader: `État de vos ${rows.length} site(s) surveillé(s) ce mois-ci.`,
      title: `Votre bilan sécurité de ${month}`,
      intro: `Bonjour,<br>Voici l'état de vos ${rows.length} site(s) surveillé(s) :`,
      body: table,
      button: { label: 'Ouvrir mon tableau de bord', url: `${env.APP_URL}/compte` },
    }).catch(console.error);
  }
}

export const aiButton = (scanId: string, checkId: string) => raw(`<button class="btn sec sm ai-btn" data-sid="${scanId}" data-check="${checkId.replace(/[^a-zA-Z0-9_.:-]/g, '')}" type="button">✦ Expliquer avec l'IA</button><div class="ai-out"></div>`);
