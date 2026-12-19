// Rapport d'analyse : synthèse, actions, cartographie, sosies, changements, contrôles détaillés.
import { html, raw } from 'hono/html';
import { CATEGORY_LABEL, type Category, type Check, type ScanResult } from '../scan/types';
import { aiButton } from '../routes/pro';
import { docFor } from '../content/help';
import { type Infra, sev } from '../addons/infra';
import type { Diff } from '../watch/diff';
import type { Lookalikes } from '../addons/lookalike';
import { ICON, LOGO } from './icons';

const ORDER: Category[] = ['infra', 'brand', 'vulns', 'files', 'ports', 'tls', 'https', 'headers', 'cookies', 'cms', 'privacy', 'dns', 'exposure', 'a11y'];
const ST = { pass: 'Conforme', warn: 'À améliorer', fail: 'Critique', info: 'Info' } as const;
const GCOL: Record<string, string> = { A: '#1f9d6b', B: '#5f9e2f', C: '#c9a21a', D: '#e07a1f', E: '#d6453d', F: '#8e1f28' };

function ring(grade: string, score: number) {
  const c = 2 * Math.PI * 64, off = c * (1 - score / 100);
  return raw(`<div class="ring"><svg width="150" height="150"><circle cx="75" cy="75" r="64" fill="none" style="stroke:var(--trk)" stroke-width="9"/><circle cx="75" cy="75" r="64" fill="none" stroke="${GCOL[grade] ?? '#888'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="filter:drop-shadow(0 0 8px ${GCOL[grade] ?? '#888'})"/></svg><b style="color:${GCOL[grade]}">${grade}</b><small>${score}/100</small></div>`);
}

export type Brand = { name?: string | null; color?: string | null; logo?: string | null };
export function report(r: ScanResult, meta: { date: number; shareUrl?: string; owner: boolean; scanId: string; brand?: Brand; diff?: Diff | null; prevDate?: number }) {
  const b = meta.brand ?? {};
  const counts = { fail: 0, warn: 0, pass: 0 };
  r.checks.forEach((c) => c.category !== 'a11y' && c.status in counts && counts[c.status as keyof typeof counts]++);
  const byCat = (cat: Category) => r.checks.filter((c) => c.category === cat).sort((a, b) => rank(a) - rank(b));
  const catPct = (cat: Category) => { const cs = byCat(cat).filter((c) => c.status !== 'info'); return cs.length ? Math.round((cs.filter((c) => c.status === 'pass').length / cs.length) * 100) : 100; };
  return html`${b.name || b.logo ? html`<div class="card brandbar" style="--bc:${b.color ?? '#2ad4c0'}"><div class="row">${b.logo ? html`<img src="${b.logo}" alt="" style="height:36px;max-width:160px;object-fit:contain">` : ''}<b>${b.name ?? ''}</b><span class="sp"></span><span class="mut small">Audit réalisé avec Cyberalis</span></div></div>` : ''}
<div class="cover" style="${b.color ? `border-left-color:${b.color}` : ''}"><div class="row" style="justify-content:space-between">${b.logo ? html`<img src="${b.logo}" alt="" style="height:48px;max-width:220px;object-fit:contain">` : LOGO}<b>${b.name ?? 'Cyberalis · AMN CONSEIL'}</b></div>
<h1>Rapport de sécurité</h1><h2>${r.hostname}</h2><p>Note ${r.grade} — ${r.score}/100</p><p class="mut">${new Date(meta.date).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })}</p>
<p class="mut small">Analyse passive des éléments publiquement accessibles. Document confidentiel.</p></div>
<div class="card"><div class="row" style="gap:28px;align-items:center">${ring(r.grade, r.score)}
<div style="flex:1;min-width:240px"><div class="k">Rapport de sécurité</div><h1 style="font-size:36px;margin:4px 0 12px">${r.hostname}</h1>
<div class="row small" style="gap:8px"><span class="st fail">${counts.fail} critique${counts.fail > 1 ? 's' : ''}</span><span class="st warn">${counts.warn} à améliorer</span><span class="st pass">${counts.pass} conforme${counts.pass > 1 ? 's' : ''}</span></div>
<div class="mut small" style="margin-top:10px">Analyse ${r.deep ? 'approfondie' : r.ipOnly ? 'IP' : 'passive'} du ${new Date(meta.date).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })} · ${(r.durationMs / 1000).toFixed(1)} s</div></div>
${meta.owner ? html`<div class="noprint qa">
<form method="post" action="/scan" data-scan><input type="hidden" name="host" value="${r.hostname}"><input type="hidden" name="kind" value="passive"><button class="btn" style="width:100%">${ICON.radar} Relancer</button></form>
<button class="btn sec" onclick="print()">Exporter en PDF</button>
${meta.shareUrl ? html`<button class="btn sec" onclick="navigator.clipboard.writeText('${meta.shareUrl}');toast('Lien de partage copié')">${ICON.share} Copier le lien</button>` : html`<form method="post" action="/scan/${meta.scanId}/partage"><button class="btn sec" style="width:100%">${ICON.share} Lien de partage</button></form>`}
</div>` : ''}</div>
<div class="cats">${ORDER.filter((cat) => byCat(cat).length).map((cat) => { const p = catPct(cat); return html`<a class="cat ${p >= 80 ? 'good' : p >= 50 ? 'mid' : 'low'}" href="#c-${cat}"><div class="ct"><span>${CATEGORY_LABEL[cat]}</span><b>${p}%</b></div><div class="bar"><i style="width:${p}%"></i></div></a>`; })}</div></div>
${meta.owner ? html`<div id="izem-ctx" hidden data-grade="${r.grade}" data-host="${r.hostname}"></div>` : ''}
${meta.owner && !r.ipOnly ? tools(r, meta.scanId) : ''}
${meta.diff && (meta.diff.worse.length || meta.diff.better.length) ? diffCard(meta.diff, meta.prevDate) : ''}
${r.infra ? infraTable(r.infra) : ''}
${r.lookalikes ? lookalikeTable(r.lookalikes) : ''}
${ORDER.filter((cat) => byCat(cat).length).map((cat) => html`<div class="card" id="c-${cat}"><div class="k">${byCat(cat).filter((c) => c.status === 'fail').length} critique(s) · ${byCat(cat).length} contrôle(s)</div><h2 style="margin-top:4px">${CATEGORY_LABEL[cat]}</h2>${byCat(cat).map((c) => checkHtml(c, meta.owner ? meta.scanId : null))}</div>`)}`;
}

const flag = (cc?: string) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🌐');
const SEVC: Record<string, string> = { critique: 'fail', haute: 'fail', moyenne: 'warn', basse: 'info', info: 'info' };
function infraTable(inf: Infra) {
  const all = inf.ips.flatMap((e) => e.vulns);
  const cnt = (k: string) => all.filter((v) => sev(v.cvss) === k).length;
  const acc = Math.round(all.reduce((a, v) => a + (v.cvss ?? 0), 0) * 10) / 10;
  const k = (v: any, l: string, cls = '') => html`<div class="card kpi ${cls}" style="margin:0;padding:16px"><b>${v}</b><span>${l}</span></div>`;
  return html`<div class="card" id="infra"><div class="k">Cartographie</div><h2 style="margin-top:4px">IP et hôtes associés au domaine</h2>
<div class="grid4" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:18px">${k(inf.ips.length, 'adresses IP')}${k(inf.ips.reduce((a, e) => a + e.hosts.length, 0), 'hôtes')}${k(inf.subdomains.length, 'sous-domaines')}
${k(cnt('critique'), 'CVE critiques', 'kc')}${k(cnt('haute'), 'CVE hautes', 'kh')}${k(cnt('moyenne'), 'CVE moyennes', 'km')}${k(cnt('basse'), 'CVE basses', 'kl')}${k(acc, 'CVSS cumulé')}</div>
<div class="tbl"><table class="infra"><tr><th>IP / réseau</th><th>Hôtes (type)</th><th>Pays</th><th>Organisation</th><th>Ports</th><th>CVE</th><th>IP partagée</th><th>Responsable</th></tr>
${inf.ips.map((e) => { const c = (x: string) => e.vulns.filter((v) => sev(v.cvss) === x).length; return html`<tr><td><code class="ipc">${e.ip}</code>${e.network ? html`<div class="mut small">${e.network}</div>` : ''}${e.ptr ? html`<div class="mut small">↩ ${e.ptr}</div>` : ''}</td>
<td>${e.hosts.slice(0, 3).map((h) => html`<span class="hchip">${h.name} <b>${h.type === 'SUB' ? 'sous-dom.' : h.type}</b></span>`)}${e.hosts.length > 3 ? html`<span class="mut small">+${e.hosts.length - 3}</span>` : ''}</td>
<td style="font-size:20px" title="${e.country ?? ''}">${flag(e.country)}</td><td class="small">${e.org ?? '—'}</td>
<td class="small">${e.ports.length ? e.ports.slice(0, 8).join(', ') : html`<span class="mut">—</span>`}</td>
<td style="white-space:nowrap">${e.vulns.length ? ['critique', 'haute', 'moyenne', 'basse'].filter((x) => c(x)).map((x) => html`<span class="st ${SEVC[x]}" style="min-width:0;margin-right:4px" title="${x}">${c(x)} ${x.slice(0, 4)}.</span>`) : html`<span class="st pass" style="min-width:0">0</span>`}</td>
<td>${(e.shared ?? []).length ? html`<details class="shr"><summary><span class="st warn" style="min-width:0">${e.shared!.length} site(s)</span></summary><div class="small mut">${e.shared!.join(', ')}</div></details>` : html`<span class="mut small">Dédiée</span>`}</td>
<td>${e.owner === 'client' ? html`<span class="st warn" style="min-width:0">Vous</span>` : html`<span class="st info" style="min-width:0">Fournisseur</span>`}</td></tr>`; })}</table></div>
<p class="mut small" style="margin-top:12px">Sources : DNS publics, journaux Certificate Transparency, registres RIR (RDAP), Shodan InternetDB. Les CVE sont déduites des versions annoncées par les services et peuvent inclure des faux positifs.</p></div>`;
}

const rank = (c: Check) => ({ fail: 0, warn: 1, info: 2, pass: 3 })[c.status];

function checkHtml(c: Check, scanId: string | null = null) {
  return html`<details class="chk ${c.status}" ${c.status === 'fail' ? 'open' : ''}><summary><span class="st ${c.status}">${ST[c.status]}</span><b>${c.title}</b></summary>
<div class="body"><p>${c.detail}</p>${c.fix ? html`<pre>${c.fix}</pre>` : ''}${(c.status === 'fail' || c.status === 'warn') && (scanId || docFor(c.id)) ? html`<div class="noprint row" style="margin-top:12px">${scanId ? aiButton(scanId, c.id) : ''}${docFor(c.id) ? html`<a class="btn ghost sm" href="/aide/${docFor(c.id)!.slug}" target="_blank">Guide complet →</a>` : ''}</div>` : ''}</div></details>`;
}

export const gradeBadge = (g: string | null) => (g ? html`<span class="grade g${g}">${g}</span>` : html`<span class="mut">—</span>`);


const toolBtn = (scanId: string, path: string, ic: any, t: string, d: string, stream?: { title: string; mode: string; host: string }) => stream
  ? html`<form method="post" action="/scan/${scanId}/${path}" data-scan data-stream data-title="${stream.title}" data-mode="${stream.mode}" data-host="${stream.host}"><button class="tool">${ic}<b>${t}</b><small>${d}</small></button></form>`
  : html`<a class="tool" href="/scan/${scanId}/${path}">${ic}<b>${t}</b><small>${d}</small></a>`;

/** Outils complémentaires du rapport (propriétaire uniquement). */
function tools(r: ScanResult, id: string) {
  const h = r.hostname;
  return html`<div class="card noprint"><div class="k">Aller plus loin</div><div class="tools">
${toolBtn(id, 'durcir', ICON.code, 'Configuration à coller', 'En-têtes et CSP pour votre serveur')}
${r.infra ? '' : toolBtn(id, 'infra', ICON.globe, 'Cartographie IP', 'IP, ports, CVE, sous-domaines abandonnés', { title: 'CARTOGRAPHIE IP', mode: 'infra', host: h })}
${r.lookalikes ? '' : toolBtn(id, 'sosies', ICON.radar, 'Domaines sosies', 'Variantes de votre nom enregistrées', { title: 'RECHERCHE DE SOSIES', mode: 'sosies', host: h })}
${r.checks.some((c) => c.category === 'a11y') ? '' : toolBtn(id, 'a11y', ICON.user, 'Accessibilité RGAA', 'Audit axe-core dans un vrai navigateur', { title: 'AUDIT RGAA', mode: 'a11y', host: h })}
${toolBtn(id, 'nis2', ICON.crown, 'Checklist NIS2', 'Article 21 croisé avec vos résultats')}
<form method="post" action="/badge"><input type="hidden" name="host" value="${h}"><button class="tool">${ICON.shield}<b>Badge de sécurité</b><small>Affichez votre note sur votre site</small></button></form>
</div></div>`;
}

function diffCard(d: Diff, prev?: number) {
  return html`<div class="card" id="diff"><div class="k">Depuis l'analyse du ${prev ? new Date(prev).toLocaleDateString('fr-FR') : 'précédente'}</div><h2 style="margin-top:4px">Ce qui a changé ${d.scoreDelta ? html`<span class="st ${d.scoreDelta > 0 ? 'pass' : 'fail'}" style="min-width:0">${d.scoreDelta > 0 ? '+' : ''}${d.scoreDelta} pts</span>` : ''}</h2>
<div class="grid2">${d.worse.length ? html`<div><h3 style="color:var(--bad)">Dégradations</h3><ul class="dl">${d.worse.map((x) => html`<li>${x}</li>`)}</ul></div>` : ''}
${d.better.length ? html`<div><h3 style="color:var(--ok)">Améliorations</h3><ul class="dl">${d.better.map((x) => html`<li>${x}</li>`)}</ul></div>` : ''}</div></div>`;
}

function lookalikeTable(l: Lookalikes) {
  const foreign = l.items.filter((x) => !x.sameIp);
  return html`<div class="card" id="sosies"><div class="k">Usurpation de marque</div><h2 style="margin-top:4px">${foreign.length} domaine(s) sosie(s) sur ${l.tested} variantes testées</h2>
${l.items.length ? html`<div class="tbl"><table><tr><th>Domaine</th><th>Type de variante</th><th>Site web</th><th>E-mail</th><th>Statut</th></tr>
${l.items.map((x) => html`<tr><td><code>${x.domain}</code></td><td class="small">${x.kind}</td><td class="small">${x.ips[0] ?? html`<span class="mut">—</span>`}</td>
<td>${x.mx ? html`<span class="st fail" style="min-width:0">Actif</span>` : html`<span class="mut small">Non</span>`}</td>
<td>${x.sameIp ? html`<span class="st pass" style="min-width:0">À vous</span>` : html`<span class="st warn" style="min-width:0">Tiers</span>`}</td></tr>`)}</table></div>` : html`<p class="mut">Aucune variante enregistrée.</p>`}
<p class="mut small" style="margin-top:12px">Un sosie capable de recevoir des e-mails peut servir à envoyer de fausses factures ou demandes de virement à vos clients.</p></div>`;
}
