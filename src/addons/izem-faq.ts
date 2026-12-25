// Réponses gratuites d'Izem, sans IA : FAQ du service, guides d'aide, lecture directe du rapport.
// Toute question sans réponse ici passe par l'IA Cloudflare (payante). Voir docs/ARCHITECTURE.md.
import { COSTS, type Env, IZEM_AI_DAILY, PACKS } from '../core/lib';
import { PRO_PLAN } from '../core/stripe';
import { DOCS } from '../content/help';
import type { ScanResult } from '../scan/types';

const eur = (c: number) => `${(c / 100).toFixed(c % 100 ? 2 : 0).replace('.', ',')} €`;
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');

// Mots-clés des guides (texte normalisé, sans accents)
const DOC_KEYS: Record<string, RegExp> = {
  'redirection-http-https': /redirect|http vers https|forcer https|\bhttps\b/,
  hsts: /\bhsts\b|strict-transport/,
  'content-security-policy': /\bcsp\b|content.security/,
  'clickjacking-x-frame-options': /clickjacking|x-frame|iframe|frame-ancestors/,
  'x-content-type-options': /nosniff|x-content-type/,
  'cookies-securises': /\bcookies? (securis|httponly|secure|samesite)|httponly|samesite/,
  spf: /\bspf\b/,
  dmarc: /dmarc/,
  dnssec: /dnssec/,
  caa: /\bcaa\b/,
  'security-txt': /security\.txt|securitytxt/,
  'masquer-versions-serveur': /version (du )?serveur|server header|x-powered-by|masquer (la )?version/,
  'mettre-a-jour-wordpress': /wordpress|extension|plugin|\bphp\b/,
  'rgpd-cookies-consentement': /rgpd|consentement|traceur|bandeau cookie|cnil/,
  'fichiers-sensibles-exposes': /fichiers? sensible|\.env|\.git|sauvegarde expos|backup/,
  'bibliotheques-javascript-vulnerables': /jquery|bootstrap|lodash|bibliotheque|librairie/,
  'site-liste-noire-malware': /liste noire|blacklist|malware|bloque par|safe browsing|pirat/,
  'sous-domaine-abandonne-takeover': /sous-domaine abandonne|takeover|cname orphelin/,
  'domaines-sosies-hameconnage': /sosie|typosquat|usurpation|hameconnage|phishing/,
};
const SERVERS = ['nginx', 'apache', 'cloudflare', 'wordpress', 'ionos', 'ovh', 'iis', 'caddy', 'dns'];

type Faq = { re: RegExp; a: (env: Env) => string };
const FAQ: Faq[] = [
  { re: /^(bonjour|salut|hello|bonsoir|coucou|hey)\b.{0,20}$/, a: () => 'Bonjour 👋 Donnez-moi l\'adresse d\'un site à analyser, ou posez-moi une question sur la sécurité web.' },
  { re: /^(merci|super|parfait|top|ok|d accord)\b.{0,20}$/, a: () => 'Avec plaisir ! N\'hésitez pas si vous avez une autre question 🙂' },
  { re: /qui (es|etes)[- ]?(tu|vous)|tu es qui|c est quoi izem|ton nom/, a: () => 'Je suis **Izem**, le petit robot de Cyberalis. Je réponds aux questions sur le service et la sécurité web, et je peux lancer une analyse : écrivez simplement l\'adresse d\'un site.' },
  { re: /expir/, a: () => 'Non, les crédits achetés **n\'expirent jamais**. Ceux de l\'offre Pro sont renouvelés chaque mois.\n[[go:/tarifs|Voir les tarifs]]' },
  { re: /rembours|echou/, a: () => 'Si une analyse ne peut pas aboutir, ses crédits sont **remboursés automatiquement**.' },
  { re: /\bpro\b|abonnement/, a: (env) => `L'offre **Pro** coûte **${eur(PRO_PLAN.priceCents)}/mois**, sans engagement : ${PRO_PLAN.credits} crédits par mois, surveillance, cartographie IP et domaines sosies inclus, parc multi-sites, comparaison avec vos concurrents, rapports à votre marque, checklist NIS2 et assistant Izem illimité.\n[[go:/tarifs#pro|Découvrir l'offre Pro]]` },
  { re: /tarif|prix|combien|co[u]te|payant|gratuit|credit|pack|acheter/, a: (env) => `**${env.FREE_CREDITS ?? '3'} crédits offerts** à l'inscription, et un essai sans compte.\n- Analyse complète : ${COSTS.passive} crédit\n- Cartographie IP, domaines sosies : 2 crédits\n- Surveillance : ${COSTS.monitor} crédit par contrôle\n- Moi, Izem : gratuit (${IZEM_AI_DAILY.user} réponses IA par jour avec un compte, illimitées en Pro)\n\nPacks : ${PACKS.map((p) => `${p.label} ${eur(p.priceCents)}`).join(', ')}. Offre Pro ${eur(PRO_PLAN.priceCents)}/mois.\n[[go:/tarifs|Voir les tarifs]]` },
  { re: /panne|disponib|en ligne|uptime|tombe|hors ligne|down\b|push/, a: () => 'Le module **Disponibilité** contrôle votre site toutes les 5 minutes (chaque minute en Pro) et vous envoie une **notification push**, un e-mail ou un message Slack/Teams/Discord dès qu\'il tombe, puis quand il revient. Gratuit jusqu\'à 5 sites, avec page de statut publique.\n[[go:/disponibilite|Surveiller mon site]]' },
  { re: /qui h[e]?r?berge|quel (est (l |son )?)?hebergeur|trouver (l )?hebergeur|registrar|bureau d enregistrement/, a: () => 'L\'outil gratuit **Qui héberge ce site ?** donne l\'hébergeur, la plateforme (Wix, Shopify…), le CDN, le fournisseur d\'e-mail, le DNS et le bureau d\'enregistrement de n\'importe quel site.\n[[go:/hebergeur|Trouver un hébergeur]]' },
  { re: /fuite|pwned|pirate|vole|compromis|mot de passe (a|est)/, a: () => 'L\'outil gratuit **Mes données ont-elles fuité ?** vérifie si l\'adresse e-mail de votre compte apparaît dans des fuites connues (Have I Been Pwned), et teste un mot de passe sans qu\'il quitte votre appareil.\n[[go:/fuites|Vérifier mes fuites]]' },
  { re: /surveill|alerte|slack|teams|discord|notif/, a: () => `La **surveillance** relance l'analyse chaque jour ou chaque semaine et vous alerte (e-mail, Slack, Teams ou Discord) si la note baisse, si un point se dégrade, si un nouveau port s'ouvre, si un certificat est émis pour votre domaine ou s'il expire bientôt. ${COSTS.monitor} crédit par contrôle, inclus en Pro.\n[[go:/compte#surveillance|Configurer la surveillance]]` },
  { re: /\bapi\b|automatis|cle api/, a: () => 'L\'**API** permet de lancer des analyses et de récupérer les rapports depuis vos outils (clés `sk_cyberalis_…`).\n[[go:/api|Documentation de l\'API]]' },
  { re: /badge/, a: () => 'Le **badge** affiche votre note sur votre site et se met à jour à chaque analyse. Bouton « Badge de sécurité » dans votre rapport.' },
  { re: /cartograph|ip de mon (site|serveur)|voisins? d hebergement/, a: () => 'La **cartographie IP** liste les IP de votre site, de votre e-mail et de vos sous-domaines, avec hébergeurs, ports ouverts, failles connues (CVE), sous-domaines abandonnés et autres sites hébergés sur la même IP. 2 crédits, inclus en Pro.' },
  { re: /nis ?2/, a: () => 'La **checklist NIS2** reprend les 10 mesures de l\'article 21 de la directive, croisées avec les résultats de votre rapport, et ajoute les points organisationnels à cocher. Export PDF, offre Pro.' },
  { re: /mon ip|exposition|vpn|expose/, a: () => 'Le bandeau en haut de l\'accueil affiche votre IP, votre opérateur, les ports ouverts sur votre box, les listes noires et la fuite WebRTC. Cliquez sur « Voir mon exposition » pour le détail et les correctifs.\n[[go:/#expo|Voir mon exposition]]' },
  { re: /contact|humain|conseiller|equipe|joindre/, a: () => 'Je transmets volontiers votre message à l\'équipe, qui répond par e-mail sous 48 h ouvrées.\n[[contact]]' },
  { re: /approfondi|nuclei|intrusi|port.*scan|verifier (mon )?domaine/, a: () => `L'**analyse approfondie** (ports, TLS détaillé, fichiers sensibles, failles connues) n'est possible que sur un domaine dont vous prouvez la propriété (enregistrement DNS ou fichier). ${COSTS.active} crédits.\n[[go:/domaines|Vérifier un domaine]]` },
];

/** Réponse à partir des points du rapport affiché (aucun appel IA). */
function fromReport(q: string, r: ScanResult, scanId: string): string | null {
  if (!/commenc|priorit|critique|mes points|ameliorer|ma note|resume|synthese|explique (mon|le) rapport|quoi corriger|que (dois|faut)/.test(q)) return null;
  const bad = r.checks.filter((c) => c.status === 'fail' || c.status === 'warn').sort((a, b) => (a.status === 'fail' ? 0 : 1) - (b.status === 'fail' ? 0 : 1) || b.weight - a.weight).slice(0, 3);
  if (!bad.length) return `Votre site **${r.hostname}** obtient **${r.grade}** (${r.score}/100) sans point critique 👏 Pensez à activer la surveillance pour être alerté au moindre changement.\n[[go:/compte#surveillance|Activer la surveillance]]`;
  const guide = bad.map((c) => DOCS.find((d) => d.ids.includes(c.id))).find(Boolean);
  return `Note **${r.grade}** (${r.score}/100). Par ordre de priorité :\n${bad.map((c, i) => `${i + 1}. **${c.title}** : ${c.detail.slice(0, 170)}`).join('\n')}\n\nChaque point a sa ligne de correctif dans le rapport.\n[[go:/scan/${scanId}/durcir|Configuration à coller]]${guide ? `\n[[go:/aide/${guide.slug}|Guide : ${guide.title.slice(0, 40)}]]` : ''}`;
}

/** Réponse gratuite si la question est couverte ; sinon null (l'IA, payante, prendra le relais). */
export function freeAnswer(env: Env, question: string, report?: { r: ScanResult; scanId: string } | null): string | null {
  const q = norm(question).trim();
  if (report) { const a = fromReport(q, report.r, report.scanId); if (a) return a; }
  // Guide d'aide : définition, ou correctif pour un serveur précis
  for (const d of DOCS) {
    if (!DOC_KEYS[d.slug]?.test(q)) continue;
    const srv = SERVERS.find((s) => q.includes(s));
    const fix = srv && d.fixes.find(([label]) => norm(label).includes(srv));
    if (fix) return `**${d.title}** sur ${fix[0]} :\n\`\`\`\n${fix[1]}\n\`\`\`\nVérification : ${d.check}\n[[go:/aide/${d.slug}|Guide complet]]`;
    if (/comment|configur|corrig|activer|mettre|install|etape/.test(q) && d.fixes.length)
      return `**${d.title}** : ${d.intro}\n\nExemple (${d.fixes[0][0]}) :\n\`\`\`\n${d.fixes[0][1]}\n\`\`\`\nLe guide donne la configuration pour ${d.fixes.map((f) => f[0]).join(', ')}.\n[[go:/aide/${d.slug}|Guide complet]]`;
    return `**${d.title}** : ${d.intro}\n\n**Pourquoi c'est important :** ${d.why}\n[[go:/aide/${d.slug}|Guide complet avec la configuration]]`;
  }
  if (q.length <= 140) for (const f of FAQ) if (f.re.test(q)) return f.a(env);
  return null;
}
