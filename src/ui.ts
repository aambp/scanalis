import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import { CATEGORY_LABEL, type Category, type Check, type ScanResult } from './scan/types';
import { PACKS, COSTS } from './lib';

type H = HtmlEscapedString | Promise<HtmlEscapedString>;

export const LOGO = raw(`<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 4 7v8c0 7.5 5.1 13.4 12 15 6.9-1.6 12-7.5 12-15V7L16 2Z" fill="#0B2545"/><circle cx="15" cy="14" r="5" fill="none" stroke="#13A89E" stroke-width="2.6"/><path d="m18.6 17.6 4 4" stroke="#13A89E" stroke-width="2.6" stroke-linecap="round"/></svg>`);

const CSS = raw(`<style>
:root{--navy:#0B2545;--teal:#13A89E;--bg:#F5F7FA;--line:#E2E8F0;--txt:#1A202C;--mut:#64748B;--ok:#15803D;--warn:#B45309;--bad:#B91C1C}
*{box-sizing:border-box}body{margin:0;font:15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--txt);background:var(--bg)}
a{color:var(--teal)}header{background:#fff;border-bottom:1px solid var(--line)}
.wrap{max-width:960px;margin:0 auto;padding:0 20px}.nav{display:flex;align-items:center;gap:16px;height:60px}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:19px;color:var(--navy);text-decoration:none}.sp{flex:1}
.nav a.l{color:var(--navy);text-decoration:none;font-weight:500}main{padding:32px 0 60px}
.card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:22px;margin-bottom:18px}
h1{color:var(--navy);font-size:30px;margin:0 0 8px}h2{color:var(--navy);font-size:20px;margin:0 0 14px}
.btn{display:inline-block;background:var(--teal);color:#fff;border:0;border-radius:8px;padding:10px 18px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none}
.btn.sec{background:#fff;color:var(--navy);border:1px solid var(--line)}.btn[disabled]{opacity:.5;cursor:not-allowed}
input[type=text],input[type=email],select{font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:8px;width:100%}
.row{display:flex;gap:10px;align-items:center}.row>input{flex:1}.mut{color:var(--mut)}.small{font-size:13px}
table{width:100%;border-collapse:collapse}td,th{padding:9px 6px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}
.grade{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:8px;color:#fff;font-weight:800}
.grade.big{width:84px;height:84px;font-size:46px;border-radius:16px}
.gA{background:#15803D}.gB{background:#4D7C0F}.gC{background:#CA8A04}.gD{background:#EA580C}.gE{background:#DC2626}.gF{background:#7F1D1D}
.chk{border-top:1px solid var(--line);padding:12px 0}.chk:first-child{border-top:0}.chk b{color:var(--navy)}
.st{display:inline-block;min-width:74px;font-size:12px;font-weight:700;padding:2px 8px;border-radius:99px;text-align:center;margin-right:8px}
.st.pass{background:#DCFCE7;color:var(--ok)}.st.warn{background:#FEF3C7;color:var(--warn)}.st.fail{background:#FEE2E2;color:var(--bad)}.st.info{background:#E2E8F0;color:var(--mut)}
pre{background:#0F172A;color:#E2E8F0;padding:12px;border-radius:8px;overflow:auto;font-size:13px;position:relative;margin:8px 0 0}
.copy{position:absolute;top:6px;right:6px;font-size:12px;padding:3px 8px;border-radius:6px;border:0;background:#334155;color:#fff;cursor:pointer}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px}.price{font-size:28px;font-weight:800;color:var(--navy)}
.alert{padding:12px 14px;border-radius:8px;background:#ECFEFF;border:1px solid #A5F3FC;margin-bottom:16px}.alert.err{background:#FEF2F2;border-color:#FECACA}
footer{color:var(--mut);font-size:13px;padding:24px 0;border-top:1px solid var(--line)}
@media print{header,footer,.noprint{display:none}body{background:#fff}.card{border:0}}
</style>`);

export function layout(title: string, body: H, opts: { user?: { email: string } | null; balance?: number; sitekey?: string } = {}) {
  return html`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Scanalis</title><link rel="icon" href="/favicon.svg">${CSS}
${opts.sitekey ? raw('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>') : ''}</head><body>
<header><div class="wrap nav"><a class="brand" href="/">${LOGO}Scanalis</a><span class="sp"></span>
${opts.user ? html`<a class="l" href="/compte">Mon compte</a><a class="l" href="/domaines">Domaines</a><span class="mut small">${opts.balance ?? 0} crédit(s)</span>
<form method="post" action="/deconnexion" style="margin:0"><button class="btn sec">Déconnexion</button></form>` : html`<a class="l" href="/#tarifs">Tarifs</a><a class="btn" href="/connexion">Se connecter</a>`}
</div></header><main><div class="wrap">${body}</div></main>
<footer><div class="wrap">Scanalis — un service AMN CONSEIL · <a href="/bot">Notre robot</a> · <a href="/cgu">CGU</a></div></footer>
<script>document.querySelectorAll('pre').forEach(p=>{const b=document.createElement('button');b.className='copy';b.textContent='Copier';b.onclick=()=>{navigator.clipboard.writeText(p.innerText.replace(/Copier$/,'').trim());b.textContent='Copié ✓'};p.appendChild(b)})</script>
</body></html>`;
}

export function scanForm(sitekey?: string) {
  return html`<form method="post" action="/scan" class="row">
<input type="text" name="host" placeholder="votre-site.fr" required autocomplete="off">
<input type="hidden" name="kind" value="passive">
${sitekey ? html`<div class="cf-turnstile" data-sitekey="${sitekey}" data-size="flexible"></div>` : ''}
<button class="btn">Analyser (${COSTS.passive} crédit)</button></form>`;
}

export function pricing(loggedIn: boolean) {
  return html`<div class="grid3">${PACKS.map((p) => html`<div class="card" style="margin:0"><div class="mut">${p.label}</div>
<div class="price">${(p.priceCents / 100).toFixed(0)} €</div><div class="mut small">${(p.priceCents / 100 / p.credits).toFixed(2).replace('.', ',')} € / crédit</div>
<div style="margin-top:12px">${loggedIn ? html`<form method="post" action="/achat/${p.id}"><button class="btn">Acheter</button></form>` : html`<a class="btn" href="/connexion">Commencer</a>`}</div></div>`)}</div>
<p class="mut small">Analyse passive : ${COSTS.passive} crédit · Analyse approfondie (domaine vérifié) : ${COSTS.active} crédits · Surveillance : ${COSTS.monitor} crédit par contrôle.</p>`;
}

const ORDER: Category[] = ['https', 'headers', 'cookies', 'dns', 'exposure'];
const ST = { pass: 'Conforme', warn: 'À améliorer', fail: 'Critique', info: 'Info' } as const;

export function report(r: ScanResult, meta: { date: number; shareUrl?: string; owner: boolean; scanId: string }) {
  const counts = { fail: 0, warn: 0, pass: 0 };
  r.checks.forEach((c) => c.status in counts && counts[c.status as keyof typeof counts]++);
  const byCat = (cat: Category) => r.checks.filter((c) => c.category === cat).sort((a, b) => rank(a) - rank(b));
  return html`<div class="card"><div class="row" style="gap:20px;align-items:center">
<span class="grade big g${r.grade}">${r.grade}</span><div style="flex:1"><h1 style="margin:0">${r.hostname}</h1>
<div class="mut">Score ${r.score}/100 · ${counts.fail} critique(s) · ${counts.warn} à améliorer · ${counts.pass} conforme(s)</div>
<div class="mut small">Analyse passive du ${new Date(meta.date).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })} · ${(r.durationMs / 1000).toFixed(1)} s</div></div>
${meta.owner ? html`<div class="noprint" style="display:flex;flex-direction:column;gap:8px">
<button class="btn sec" onclick="print()">PDF</button>
${meta.shareUrl ? html`<input type="text" readonly value="${meta.shareUrl}" onclick="this.select()" style="width:230px">` : html`<form method="post" action="/scan/${meta.scanId}/partage"><button class="btn sec">Lien de partage</button></form>`}
</div>` : ''}</div></div>
${ORDER.filter((cat) => byCat(cat).length).map((cat) => html`<div class="card"><h2>${CATEGORY_LABEL[cat]}</h2>${byCat(cat).map(checkHtml)}</div>`)}`;
}

const rank = (c: Check) => ({ fail: 0, warn: 1, info: 2, pass: 3 })[c.status];

function checkHtml(c: Check) {
  return html`<div class="chk"><span class="st ${c.status}">${ST[c.status]}</span><b>${c.title}</b><div class="mut" style="margin-top:4px">${c.detail}</div>
${c.fix ? html`<pre>${c.fix}</pre>` : ''}</div>`;
}

export const gradeBadge = (g: string | null) => (g ? html`<span class="grade g${g}">${g}</span>` : html`<span class="mut">—</span>`);
