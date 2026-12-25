// Pages publiques : accueil, fonctionnalités, tarifs.
import { html } from 'hono/html';
import { COSTS, PACKS } from '../core/lib';
import { PRO_PLAN } from '../core/stripe';
import { ICON } from './icons';

export function scanForm(sitekey?: string, cost: number | string = COSTS.passive) {
  return html`<form method="post" action="/scan" class="row" data-scan>
<input type="text" name="host" placeholder="votre-site.fr" required autocomplete="off" inputmode="url">
<input type="hidden" name="kind" value="passive">
${sitekey ? html`<div class="cf-turnstile" data-sitekey="${sitekey}" data-size="flexible"></div>` : ''}
<button class="btn">${ICON.radar} Analyser${cost === 0 ? '' : html` · ${cost} cr.`}</button></form>`;
}

const eur = (cents: number) => `${(cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',')} €`;

/** Packs de crédits + offre Pro (page Tarifs et page « crédits insuffisants »). */
export function pricing(loggedIn: boolean) {
  const cta = (label: string, action: string, primary = false) => loggedIn
    ? html`<form method="post" action="${action}"><button class="btn ${primary ? '' : 'sec'}" style="width:100%">${label}</button></form>`
    : html`<a class="btn ${primary ? '' : 'sec'}" style="width:100%" href="/connexion">Commencer</a>`;
  const li = (t: string) => html`<li>${t}</li>`;
  return html`<div class="plans">${PACKS.map((p, i) => html`<div class="card plan ${i === 1 ? 'pop' : ''}">${i === 1 ? html`<span class="badge">Le plus choisi</span>` : ''}
<div class="k">Crédits</div><h3>${p.label}</h3><div class="price">${eur(p.priceCents)}</div><div class="mut small">${(p.priceCents / 100 / p.credits).toFixed(2).replace('.', ',')} € l'analyse · sans expiration</div>
<ul class="ticks-l">${li('Analyses passives complètes')}${li('Rapport PDF et lien de partage')}${li('Surveillance : 1 crédit par contrôle')}</ul>${cta('Acheter', `/achat/${p.id}`, i === 1)}</div>`)}
<div class="card plan pro" id="pro"><span class="badge">Pro</span><div class="k">Abonnement</div><h3>${PRO_PLAN.label}</h3><div class="price">${eur(PRO_PLAN.priceCents)}<small>/mois</small></div><div class="mut small">${PRO_PLAN.credits} crédits chaque mois · sans engagement</div>
<ul class="ticks-l">${li('Disponibilité chaque minute (50 sites)')}${li('Surveillance, cartographie IP et sosies inclus')}${li('Parc multi-sites et comparaison concurrents')}${li('Rapports à votre marque, checklist NIS2')}${li('Izem illimité, 60 explications IA par jour')}</ul>${cta('Passer Pro', '/compte/pro', true)}</div></div>`;
}

const COST_ROWS: [string, string][] = [
  ['Analyse passive (60+ contrôles)', `${COSTS.passive} crédit`], ['Contrôle de surveillance', `${COSTS.monitor} crédit (inclus Pro)`],
  ['Cartographie IP et sous-domaines', '2 crédits (inclus Pro)'], ['Recherche de domaines sosies', '2 crédits (inclus Pro)'], ['Analyse d\'une adresse IP', '2 crédits (inclus Pro)'],
  ['Analyse approfondie (domaine vérifié)', `${COSTS.active} crédits`], ['Disponibilité (5 sites, toutes les 5 min)', 'Gratuit'], ['Disponibilité Pro (50 sites, chaque minute)', 'Offre Pro'], ['Configuration prête à coller', 'Gratuit'], ['Assistant Izem', 'Gratuit (IA : 20 réponses/jour, illimité Pro)'], ['Checklist NIS2', 'Offre Pro'],
];
const FAQ: [string, string][] = [
  ['Les crédits expirent-ils ?', 'Non. Les crédits achetés restent sur votre compte sans limite de durée.'],
  ['L\'analyse est-elle risquée pour mon site ?', 'Non. L\'analyse passive charge votre page comme un visiteur et consulte des sources publiques. L\'analyse approfondie (ports, fichiers sensibles) n\'est possible que sur un domaine dont vous prouvez la propriété.'],
  ['Puis-je arrêter l\'offre Pro ?', 'Oui, à tout moment depuis votre compte. Elle reste active jusqu\'à la fin de la période payée.'],
  ['Une analyse échouée est-elle facturée ?', 'Non : les crédits sont remboursés automatiquement si l\'analyse ne peut pas aboutir.'],
];

export function pricingPage(loggedIn: boolean, freeCredits = '3') {
  return html`<div class="pg-head"><div class="k">Tarifs</div><h1>Payez à l'analyse, ou passez Pro</h1><p class="mut">${freeCredits} analyses offertes à l'inscription. Paiement sécurisé par Stripe, facture automatique.</p></div>
${pricing(loggedIn)}
<div class="grid2" style="margin-top:22px"><div class="card"><h2>Coût de chaque action</h2><table>${COST_ROWS.map(([a, b]) => html`<tr><td>${a}</td><td style="text-align:right;white-space:nowrap"><b>${b}</b></td></tr>`)}</table></div>
<div class="card"><h2>Questions fréquentes</h2>${FAQ.map(([q, a]) => html`<details class="faq"><summary>${q}</summary><p class="mut">${a}</p></details>`)}</div></div>`;
}

const feat = (ic: any, t: string, d: string) => html`<div class="card feat"><div class="fi">${ic}</div><h3>${t}</h3><p class="mut">${d}</p></div>`;

const GROUPS: { k: string; t: string; items: [any, string, string][] }[] = [
  { k: 'Analyse', t: 'Ce qu\'un attaquant voit de votre site', items: [
    [ICON.lock, 'HTTPS et certificat', 'Redirection, HSTS, expiration du certificat, contenu mixte.'],
    [ICON.shield, 'En-têtes de sécurité', 'CSP, clickjacking, nosniff, Referrer et Permissions-Policy, CORS.'],
    [ICON.bolt, 'DNS et e-mail', 'SPF, DMARC, DNSSEC, CAA : empêchez l\'usurpation de votre domaine.'],
    [ICON.radar, 'CMS et bibliothèques', 'WordPress, extensions, PHP, jQuery, Bootstrap : versions obsolètes et failles connues.'],
    [ICON.user, 'RGPD', 'Traceurs sans consentement, cookies posés d\'office, mentions légales.'],
    [ICON.globe, 'Réputation', 'Listes de blocage Cloudflare, Quad9 et fuites de données connues.'] ] },
  { k: 'Surveillance', t: 'Soyez prévenu avant vos clients', items: [
    [ICON.bolt, 'Disponibilité 24 h/24', 'Votre site contrôlé toutes les 1 à 5 minutes : notification push sur votre téléphone dès qu\'il tombe. Gratuit jusqu\'à 5 sites.'],
    [ICON.globe, 'Page de statut publique', 'Disponibilité sur 30 jours et incidents, à partager avec vos clients.'],
    [ICON.bell, 'Alertes de changement', 'Note en baisse, nouveau port ouvert, nouvelle technologie : alerte immédiate.'],
    [ICON.key, 'Certificats émis', 'Un certificat créé pour votre domaine sans vous ? Vous le savez dans l\'heure.'],
    [ICON.share, 'Slack, Teams, Discord', 'Alertes dans vos canaux, en plus des e-mails et du rapport mensuel.'] ] },
  { k: 'Infrastructure et marque', t: 'Toute votre surface exposée', items: [
    [ICON.code, 'Cartographie IP', 'IP, hébergeurs, ports, CVE, sous-domaines et voisins d\'hébergement.'],
    [ICON.key, 'Mes données ont-elles fuité ?', 'Votre e-mail dans les fuites connues, et test de mot de passe sans qu\'il quitte votre appareil. Gratuit.'],
    [ICON.globe, 'Qui héberge ce site ?', 'Hébergeur, plateforme, CDN, e-mail, DNS et bureau d\'enregistrement de n\'importe quel site. Gratuit.'],
    [ICON.shield, 'Sous-domaines abandonnés', 'CNAME vers un service supprimé qu\'un tiers pourrait réclamer.'],
    [ICON.radar, 'Domaines sosies', 'Variantes de votre nom enregistrées par des tiers, prêtes pour l\'hameçonnage.'] ] },
  { k: 'Corriger et prouver', t: 'Du constat à l\'action', items: [
    [ICON.code, 'Configuration prête à coller', 'En-têtes et CSP générés pour Nginx, Apache, Caddy, Cloudflare ou Express.'],
    [ICON.bolt, 'Explications IA', 'Chaque point expliqué simplement, avec les étapes adaptées à votre site.'],
    [ICON.crown, 'Checklist NIS2', 'Les 10 mesures de l\'article 21 croisées avec vos résultats, en PDF.'],
    [ICON.share, 'Rapports à votre marque', 'Lien de partage, PDF et marque blanche pour vos clients.'],
    [ICON.grid, 'Parc et comparaison', 'Tous vos sites d\'un coup d\'œil, face à vos concurrents.'],
    [ICON.key, 'API et badge', 'Automatisez vos analyses et affichez votre note sur votre site.'] ] },
];

export function featuresPage() {
  return html`<div class="pg-head"><div class="k">Fonctionnalités</div><h1>Tout pour sécuriser votre présence en ligne</h1><p class="mut">De l'analyse en 10 secondes à la surveillance continue, avec des correctifs que vous pouvez appliquer vous-même.</p>
<a class="btn" href="/connexion">Essayer gratuitement</a></div>
${GROUPS.map((g) => html`<section class="fgrp"><div class="k">${g.k}</div><h2>${g.t}</h2><div class="grid3">${g.items.map(([i, t, d]) => feat(i, t, d))}</div></section>`)}`;
}

export type Visitor = { ip?: string; country?: string; city?: string; org?: string; asn?: number };

const flagOf = (cc?: string) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🌐');

function exposurePanel(v: Visitor) {
  return html`<section class="expo card" id="expo" data-ip="${v.ip ?? ''}">
<button class="xbar" id="xToggle" type="button" aria-expanded="false" aria-controls="xBody">
<span class="xdot" id="xDot"></span><span class="mut small">Votre IP</span><code>${v.ip ?? '—'}</code>
<span class="xloc">${flagOf(v.country)} ${[v.city, v.country].filter(Boolean).join(', ')}${v.org ? html` · ${v.org}` : ''}</span>
<span class="xstate" id="xState">Analyse…</span><span class="xmore">Voir mon exposition <i>▾</i></span></button>
<div class="xbody" id="xBody" hidden>
<div class="expo-l"><div class="k">Votre exposition en ce moment</div>
<div class="expo-st" id="xSt"><span class="xdot"></span><b>Analyse de votre connexion…</b></div>
<p class="mut small" id="xTxt" style="margin:12px 0 0">Ces informations sont visibles par chaque site que vous visitez.</p>
<div class="xscore" id="xScore" hidden><div class="xs-bar"><i id="xBar"></i></div><span id="xLbl"></span></div>
<div class="row" style="margin-top:14px"><button class="btn sm" id="xAi" type="button" hidden>✦ Conseils personnalisés par l'IA</button></div><div id="xAiOut"></div>
${v.ip ? html`<a class="btn sec sm" style="margin-top:14px" href="/ip?ip=${encodeURIComponent(v.ip)}">Analyse détaillée de mon IP →</a>` : ''}</div>
<div class="expo-r">${[['xVpn', 'IP masquée (VPN)'], ['xPorts', 'Ports ouverts sur votre box'], ['xBl', 'Listes noires (spam, botnet)'], ['xRtc', 'Fuite WebRTC'], ['xTls', 'Chiffrement de la connexion']].map(([id, t]) => html`<div class="xrow" id="${id}"><span class="xi">◎</span><div class="xb"><b>${t}</b><small>vérification…</small></div></div>`)}</div>
</div></section>`;
}

/** Aperçu visuel d'un rapport (décoratif) à droite du titre. */
const preview = html`<div class="hv" aria-hidden="true"><div class="hv-top"><div class="hv-g">B</div><div><b>votre-site.fr</b><small>82/100 · 61 contrôles</small></div></div>
${[['pass', 'HTTPS et HSTS'], ['pass', 'Certificat valide 74 j'], ['warn', 'CSP absente'], ['fail', 'jQuery 1.12 (CVE-2020-11022)'], ['pass', 'DMARC p=reject'], ['warn', '2 sosies enregistrés']].map(([s, t]) => html`<div class="hv-r ${s}"><i></i>${t}</div>`)}
<div class="hv-alert">${ICON.bell} Nouveau port 3306 ouvert sur 51.15.x.x</div></div>`;

export function landing(loggedIn: boolean, freeCredits: string, sitekey?: string, v: Visitor = {}) {
  const step = (n: string, t: string, d: string) => html`<div class="step"><span>${n}</span><h3>${t}</h3><p class="mut">${d}</p></div>`;
  return html`${exposurePanel(v)}
<section class="hero"><div class="hero-g"><div><span class="eyebrow">${ICON.shield} AUDIT DE SÉCURITÉ WEB · EN DIRECT</span>
<h1>Votre site est-il vraiment protégé&nbsp;?</h1>
<p>Une note de A à F en 10 secondes, des correctifs prêts à copier, et une surveillance qui vous prévient avant vos clients.</p>
${loggedIn ? scanForm(sitekey) : html`<form method="post" action="/essai" class="row" data-scan data-stream><input type="text" name="host" placeholder="votre-site.fr" required autocomplete="off" inputmode="url"><button class="btn">${ICON.radar} Analyser gratuitement</button></form>`}
<div class="ticks"><span>Sans compte</span><span>${freeCredits} rapports complets offerts</span><span>Sans intrusion</span></div></div>${preview}</div></section>
<div class="stats">${[['60+', 'contrôles par analyse'], ['10 s', 'pour une note complète'], ['1 min', 'entre une panne et votre alerte'], ['0', 'installation requise']].map(([b, s]) => html`<div><b>${b}</b><span>${s}</span></div>`)}</div>
<section class="fgrp"><div class="k">Comment ça marche</div><h2>Trois étapes, aucune compétence technique</h2><div class="steps">
${step('1', 'Analysez', 'Saisissez votre adresse : 60 contrôles passifs en quelques secondes, sans toucher à votre site.')}
${step('2', 'Corrigez', 'Chaque point vient avec la ligne de configuration à coller et une explication par l\'IA.')}
${step('3', 'Surveillez', 'Cyberalis contrôle votre site en continu et vous alerte par e-mail, Slack ou Teams.')}</div></section>
<section class="cta-band"><div><h2>Toutes les fonctionnalités</h2><p class="mut">Cartographie IP, domaines sosies, sous-domaines abandonnés, checklist NIS2, API…</p></div>
<div class="row"><a class="btn sec" href="/hebergeur">Qui héberge ce site ?</a><a class="btn sec" href="/fonctionnalites">Voir les fonctionnalités</a><a class="btn" href="/tarifs">Voir les tarifs</a></div></section>`;
}
