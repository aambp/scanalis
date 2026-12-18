// Contrôles RGPD passifs : traceurs, bandeau de consentement, cookies posés d'office, politique de confidentialité
import type { Check } from './types';

const TRACKERS: [string, RegExp][] = [
  ['Google Analytics / Tag Manager', /googletagmanager\.com\/(gtag|gtm)|google-analytics\.com\/(analytics|ga)\.js/i],
  ['Meta Pixel', /connect\.facebook\.net\/[^"']*fbevents/i],
  ['Hotjar', /static\.hotjar\.com/i],
  ['Microsoft Clarity', /clarity\.ms\/tag/i],
  ['LinkedIn Insight', /snap\.licdn\.com/i],
  ['TikTok Pixel', /analytics\.tiktok\.com/i],
  ['Matomo (cloud)', /cdn\.matomo\.cloud/i],
];
const CMP = /tarteaucitron|axeptio|didomi|cookiebot|onetrust|cookieyes|complianz|quantcast|iubenda|cookie-law-info|usercentrics|klaro|sirdata|consentmanager|cookiefirst|borlabs/i;
const TRACKING_COOKIES = /^(_ga|_gid|_gat|_fbp|_fbc|_hj\w*|_clck|_clsk|_uetsid|_uetvid|li_sugr|_ttp|IDE|NID)$/i;

export function privacyChecks(html: string, setCookies: string[]): Check[] {
  const found = TRACKERS.filter(([, re]) => re.test(html)).map(([n]) => n);
  const hasCmp = CMP.test(html);
  const preCookies = setCookies.map((c) => c.split('=')[0].trim()).filter((n) => TRACKING_COOKIES.test(n));
  const policy = /politique[^<]{0,30}confidentialit|donn[ée]es personnelles|privacy policy|mentions l[ée]gales|gestion des cookies/i.test(html);
  return [
    {
      id: 'trackers', category: 'privacy', title: 'Traceurs et consentement', weight: 6,
      status: !found.length ? 'pass' : hasCmp ? 'pass' : 'fail',
      detail: !found.length ? 'Aucun traceur publicitaire ou de mesure d\'audience connu détecté.'
        : hasCmp ? `Traceurs (${found.join(', ')}) avec une solution de consentement détectée — vérifiez qu'ils ne se chargent qu'après accord.`
        : `Traceurs (${found.join(', ')}) sans solution de consentement détectée : non conforme aux recommandations CNIL.`,
      fix: found.length && !hasCmp ? 'Installer un gestionnaire de consentement (ex. tarteaucitron.js, gratuit et français) et ne charger les traceurs qu\'après accord.' : undefined,
    },
    {
      id: 'precookies', category: 'privacy', title: 'Cookies déposés sans consentement', weight: 6,
      status: preCookies.length ? 'fail' : 'pass',
      detail: preCookies.length ? `Le serveur dépose des cookies de suivi dès la première visite : ${preCookies.join(', ')}.` : 'Aucun cookie de suivi déposé par le serveur avant consentement.',
      fix: preCookies.length ? 'Ne poser ces cookies qu\'après le consentement explicite de l\'utilisateur.' : undefined,
    },
    {
      id: 'policy', category: 'privacy', title: 'Politique de confidentialité', weight: 3,
      status: policy ? 'pass' : 'warn',
      detail: policy ? 'Lien vers les mentions légales ou la politique de confidentialité trouvé.' : 'Aucun lien vers une politique de confidentialité ou des mentions légales sur la page d\'accueil.',
      fix: policy ? undefined : 'Ajouter en pied de page un lien « Mentions légales » et « Politique de confidentialité » (obligatoires en France).',
    },
  ];
}
