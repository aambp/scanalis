// Outils complémentaires d'un rapport : sosies, configuration prête à coller, checklist NIS2, test de webhook.
import { Hono } from 'hono';
import { html } from 'hono/html';
import type { Env, User } from '../core/lib';
import { isAdmin } from '../core/lib';
import { ndjson } from '../core/stream';
import { runAddon } from '../addons/run';
import { findLookalikes, lookalikeCheck, LOOKALIKE_COST } from '../addons/lookalike';
import { buildConfig } from '../addons/hardening';
import { evaluateNis2 } from '../addons/nis2';
import { fetchHome } from '../scan/passive';
import type { ScanResult } from '../scan/types';
import { isProUser } from './pro';
import { notify } from '../core/notify';
import type { Log } from '../scan/passive';
import type { Page, Flash, AppEnv } from './_shared';


const zoneOf = (h: string) => h.split('.').slice(-2).join('.');

export function runLookalikes(env: Env, u: User, scanId: string, log?: Log) {
  return runAddon(env, u, scanId, { cost: LOOKALIKE_COST, label: 'Recherche de sosies', work: async (r, host) => {
    const own = (r.infra?.ips ?? []).filter((e) => e.owner === 'client').map((e) => e.ip);
    const l = await findLookalikes(zoneOf(host), own, log);
    r.lookalikes = l;
    r.checks = r.checks.filter((c) => c.category !== 'brand').concat(lookalikeCheck(l));
    return `${l.items.length} sosie(s) trouvé(s) sur ${l.tested} variantes.`;
  } });
}

async function ownScan(c: any) {
  const u = c.get('user') as User | null;
  if (!u) return null;
  const s = await c.env.DB.prepare(`SELECT id, hostname, result_json, user_id FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(c.req.param('id'), u.id).first();
  return s ? { u, s, r: JSON.parse(s.result_json) as ScanResult } : null;
}

const back = (id: string) => html`<a class="btn ghost sm noprint" href="/scan/${id}">← Retour au rapport</a>`;

export function addonRoutes(page: Page, flash: Flash) {
  const g = new Hono<AppEnv>();

  g.post('/scan/:id/sosies', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const res = await runLookalikes(c.env, u, c.req.param('id'));
    return flash(c, `/scan/${c.req.param('id')}${res.ok ? '#c-brand' : ''}`, res.message, res.ok);
  });
  g.post('/scan/:id/sosies/stream', async (c) => {
    const u = c.get('user'); if (!u) return c.json({ t: 'error', message: 'Session expirée.' }, 401);
    const id = c.req.param('id');
    return ndjson(c.executionCtx, async (log) => {
      const res = await runLookalikes(c.env, u, id, log);
      if (!res.ok) throw new Error(res.message);
      return { url: `/scan/${id}?ok=${encodeURIComponent(res.message)}#c-brand` };
    });
  });

  g.get('/scan/:id/durcir', async (c) => {
    const o = await ownScan(c); if (!o) return c.redirect('/connexion');
    const host = o.s.hostname as string;
    let cfg;
    try { cfg = buildConfig(host, (await fetchHome(host)).html, o.u.email.endsWith('@' + zoneOf(host)) ? o.u.email : undefined); }
    catch { return flash(c, `/scan/${o.s.id}`, 'Impossible de charger la page d\'accueil du site pour générer la configuration.', false); }
    return page(c, `Configuration ${host}`, html`<div class="card">${back(o.s.id)}<div class="k" style="margin-top:10px">Configuration prête à coller</div><h1 style="font-size:32px">${host}</h1>
<p class="mut">En-têtes de sécurité recommandés, avec une politique CSP construite à partir des ressources réellement chargées par votre page d'accueil. Choisissez votre serveur, copiez, collez.</p>
<div class="alert"><b>Méthode sûre :</b> la CSP est fournie en mode <code>Report-Only</code> : elle n'empêche rien, elle signale seulement dans la console du navigateur. Vérifiez quelques pages pendant une semaine, puis renommez l'en-tête en <code>Content-Security-Policy</code>.</div>
${cfg.inline.scripts ? html`<p class="small mut">${cfg.inline.scripts} script(s) intégré(s) dans la page : la CSP autorise <code>'unsafe-inline'</code>. Pour une protection maximale, remplacez-le par un nonce ou déplacez ces scripts dans des fichiers.</p>` : ''}</div>
<div class="card"><div class="seg" role="tablist">${cfg.blocks.map((b, i) => html`<button type="button" role="tab" class="${i ? '' : 'on'}" data-seg="${b.id}">${b.label}</button>`)}</div>
${cfg.blocks.map((b, i) => html`<div class="segp" data-segp="${b.id}" ${i ? 'hidden' : ''}><p class="mut small" style="margin:14px 0 0">Où : ${b.file}</p><pre>${b.code}</pre></div>`)}</div>
<div class="card"><h2>CSP seule</h2><pre>${cfg.csp}</pre></div>
<div class="card"><h2>security.txt</h2><p class="mut small">À publier dans <code>/.well-known/security.txt</code>. Remplacez l'adresse de contact si besoin.</p><pre>${cfg.securityTxt}</pre></div>`);
  });

  g.get('/scan/:id/nis2', async (c) => {
    const o = await ownScan(c); if (!o) return c.redirect('/connexion');
    if (!(isAdmin(c.env, o.u.email) || (await isProUser(c.env, o.u))))
      return page(c, 'Checklist NIS2', html`<div class="card" style="text-align:center;padding:40px">${back(o.s.id)}<div class="k" style="margin-top:12px">Offre Pro</div><h1 style="font-size:30px">Checklist NIS2</h1>
<p class="mut">Les 10 mesures de l'article 21 de la directive NIS2, croisées avec les résultats techniques de votre rapport, plus les points organisationnels à compléter. Export PDF pour votre direction ou votre auditeur.</p><a class="btn" href="/tarifs#pro">Découvrir l'offre Pro</a></div>`);
    const mon = await c.env.DB.prepare('SELECT 1 FROM monitors WHERE user_id=? AND hostname=? AND active=1').bind(o.u.id, o.s.hostname).first();
    const rows = evaluateNis2(o.r, !!mon);
    const ok = rows.filter((x) => x.status === 'pass').length, ko = rows.filter((x) => x.status === 'fail').length;
    const LBL: Record<string, string> = { pass: 'Conforme', warn: 'À améliorer', fail: 'Non conforme', info: 'Info', todo: 'À compléter' };
    return page(c, `NIS2 ${o.s.hostname}`, html`<div class="card">${back(o.s.id)}<div class="k" style="margin-top:10px">Directive (UE) 2022/2555 · article 21.2</div><h1 style="font-size:32px">Checklist NIS2 · ${o.s.hostname}</h1>
<div class="row small" style="gap:8px"><span class="st pass">${ok} mesure(s) conforme(s)</span><span class="st fail">${ko} non conforme(s)</span><span class="st info">${rows.length - ok - ko} à améliorer ou compléter</span><button class="btn sec sm noprint" onclick="print()">Exporter en PDF</button></div>
<p class="mut small" style="margin-top:12px">Les résultats techniques viennent de l'analyse du ${new Date().toLocaleDateString('fr-FR')}. Les points organisationnels sont à cocher par vos soins. Ce document aide à préparer la conformité ; il ne constitue pas une certification.</p></div>
${rows.map((x) => html`<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${x.ref.toUpperCase()}. ${x.title}</h2><span class="st ${x.status === 'todo' ? 'info' : x.status}">${LBL[x.status]}</span></div>
<p class="mut small" style="margin:6px 0 12px">${x.why}</p>
${x.evidence.length ? html`<table>${x.evidence.map((e) => html`<tr><td style="width:130px"><span class="st ${e.status}" style="min-width:0">${LBL[e.status]}</span></td><td><b>${e.title}</b><div class="mut small">${e.detail}</div></td></tr>`)}</table>` : html`<p class="mut small">Pas de contrôle technique automatique pour cette mesure.</p>`}
<div class="nis-org">${x.org.map((t) => html`<label><input type="checkbox"> ${t}</label>`)}</div></div>`)}`);
  });

  g.post('/surveillance/:id/test', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const m = await c.env.DB.prepare('SELECT hostname, webhook_url FROM monitors WHERE id=? AND user_id=?').bind(c.req.param('id'), u.id).first<{ hostname: string; webhook_url: string | null }>();
    if (!m?.webhook_url) return flash(c, '/compte#surveillance', 'Aucun webhook configuré pour ce site.', false);
    try {
      await notify(m.webhook_url, { title: `✅ Cyberalis — test de notification pour ${m.hostname}`, lines: ['Ce canal recevra les alertes de surveillance (note en baisse, nouveau port, certificat émis…).'], link: `${c.env.APP_URL}/compte`, level: 'info' });
      return flash(c, '/compte#surveillance', 'Message de test envoyé.');
    } catch { return flash(c, '/compte#surveillance', 'Le webhook a refusé le message : vérifiez l\'URL.', false); }
  });

  return g;
}
