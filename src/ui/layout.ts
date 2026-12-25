// Gabarit de page : en-tête flottant, navigation, pied de page, écran d'analyse en direct.
import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import { CSS } from './css';
import { SCRIPT } from './client';
import { ICON, LOGO } from './icons';
import { izemWidget } from './izem';

export type H = HtmlEscapedString | Promise<HtmlEscapedString> | string;
export type LayoutOpts = { user?: { email: string } | null; balance?: number; admin?: boolean; sitekey?: string; active?: string };

const footer = () => html`<footer class="ft"><div class="wrap">
<div class="ft-grid"><div class="ft-brand"><a class="brand" href="/">${LOGO}<span>Cyber<b class="acc">alis</b><i>Radar de sécurité</i></span></a>
<p>Audit de sécurité web en continu pour les TPE, PME, agences et collectivités. Analyses passives, sans intrusion.</p>
<span class="ft-status"><span class="dotlive"></span>Tous les services fonctionnent</span></div>
<div><h4>Produit</h4><a href="/fonctionnalites">Fonctionnalités</a><a href="/tarifs">Tarifs</a><a href="/tarifs#pro">Offre Pro</a><a href="/hebergeur">Qui héberge ce site ?</a><a href="/fuites">Mes données ont-elles fuité ?</a><a href="/api">API</a></div>
<div><h4>Ressources</h4><a href="/aide">Centre d'aide</a><a href="/aide/content-security-policy">Guide CSP</a><a href="/aide/dmarc">Guide DMARC</a><a href="/bot">Notre robot</a></div>
<div><h4>Légal</h4><a href="/cgu">CGU / CGV</a><a href="/mentions-legales">Mentions légales</a><a href="/confidentialite">Confidentialité</a><a href="/mentions-legales">Contact</a></div></div>
<div class="ft-bot"><span>© ${new Date().getFullYear()} AMN CONSEIL · Cyberalis</span><span class="sp"></span><span>Hébergé en Europe sur Cloudflare · Fait en France</span></div></div></footer>`;

const overlay = raw(`<div id="ov"><canvas id="mx"></canvas><div class="cy"><div class="side">
<div class="radar"><i class="sweep"></i><i class="blip b1"></i><i class="blip b2"></i><i class="blip b3"></i></div>
<div class="glitch" data-t="SCAN EN COURS">SCAN EN COURS</div><div class="tgt">cible <b id="tg">—</b></div>
<div class="ctr"><div class="o"><b id="cO">0</b><span>OK</span></div><div class="w"><b id="cW">0</b><span>ALERTES</span></div><div class="x"><b id="cX">0</b><span>CRITIQUES</span></div></div>
<div class="tgt" id="el">T+00:00</div></div>
<div><div class="term" id="term"></div><div class="prog"><i id="pg"></i></div><div class="pct"><span class="st-txt">Initialisation…</span><span><span id="pt">0</span>%</span></div></div></div></div>`);

export function layout(title: string, body: H, o: LayoutOpts = {}) {
  const nl = (href: string, label: string, key: string, cls = '', ic: any = '') => html`<a class="nl ${cls} ${key && o.active === key ? 'on' : ''}" href="${href}">${ic}<span>${label}</span></a>`;
  const ini = o.user ? o.user.email.slice(0, 2).toUpperCase() : '';
  return html`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Cyberalis</title><meta name="description" content="Vérifiez la sécurité de votre site web : note de A à F, surveillance continue et correctifs prêts à copier.">
<script>try{document.documentElement.dataset.theme=localStorage.getItem("sc-theme")||"dark"}catch(e){document.documentElement.dataset.theme="dark"}</script><link rel="icon" href="/favicon.svg"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/email-logo.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Cyberalis"><meta name="theme-color" content="#15254a">${CSS}
${o.sitekey ? raw('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>') : ''}</head><body data-auth="${o.user ? '1' : '0'}">
<header><div class="wrap nav"><a class="brand" href="/">${LOGO}<span>Cyber<b class="acc">alis</b><i>Radar de sécurité</i></span></a>
<nav class="tabs">${o.user ? html`${nl('/compte', 'Analyses', 'compte', '', ICON.grid)}${nl('/disponibilite', 'Dispo', 'dispo', '', ICON.bolt)}${nl('/parc', 'Parc', 'parc', 'hide-m', ICON.shield)}${nl('/comparer', 'Comparer', 'comparer', 'hide-m', ICON.radar)}${nl('/ip', 'IP', 'ip', 'hide-m', ICON.code)}${nl('/domaines', 'Domaines', 'domaines', 'hide-m', ICON.globe)}${o.admin ? nl('/admin', 'Admin', 'admin', '', ICON.crown) : ''}`
  : html`${nl('/fonctionnalites', 'Fonctionnalités', 'fonctions', 'hide-m', ICON.grid)}${nl('/tarifs', 'Tarifs', 'tarifs', '', ICON.coin)}${nl('/hebergeur', 'Hébergeur', 'hebergeur', 'hide-m', ICON.globe)}${nl('/fuites', 'Fuites', 'fuites', 'hide-m', ICON.key)}${nl('/aide', 'Aide', 'aide', 'hide-m', ICON.shield)}${nl('/api', 'API', 'api', 'hide-m', ICON.code)}`}</nav>
<span class="sp"></span>
<button class="iconbtn" id="theme" type="button" title="Thème clair / sombre" aria-label="Changer de thème"><span class="i-sun">${ICON.sun}</span><span class="i-moon">${ICON.moon}</span></button>
${o.user ? html`<a class="pill ${o.admin ? 'adm' : ''}" href="/tarifs"><span class="dot"></span>${o.admin ? html`∞<span class="pl-w"> Illimité</span>` : html`${o.balance ?? 0}<span class="pl-w"> crédit${(o.balance ?? 0) > 1 ? 's' : ''}</span>`}</a>
<details class="me"><summary title="${o.user.email}"><span class="av">${ini}</span></summary>
<div class="menu"><div class="who"><span class="av">${ini}</span><div><b>${o.user.email.split('@')[0]}</b><small>${o.user.email}</small></div></div>
<a href="/compte">${ICON.grid} Mes analyses</a><a href="/disponibilite">${ICON.bolt} Disponibilité</a><a href="/fuites">${ICON.key} Mes fuites de données</a><a href="/compte#surveillance">${ICON.bell} Surveillance sécurité</a><a href="/tarifs">${ICON.coin} Crédits et offre Pro</a><a href="/compte#api">${ICON.key} Clés API</a>${o.admin ? html`<a href="/admin">${ICON.crown} Super admin</a>` : ''}
<form method="post" action="/deconnexion"><button>${ICON.logout} Déconnexion</button></form></div></details>`
    : html`<a class="btn ghost sm hide-m" href="/connexion">Connexion</a><a class="btn sm" href="/connexion">Essai gratuit</a>`}
</div></header><main><div class="wrap">${body}</div></main>
${footer()}${overlay}${SCRIPT}${izemWidget()}</body></html>`;
}
