// Détection passive du CMS, de sa version et des extensions WordPress obsolètes
import type { Check } from './types';

export type Tech = { name: string; version?: string };

const CMS_RULES: { name: string; test: (h: string, hd: Headers) => string | true | null }[] = [
  { name: 'WordPress', test: (h) => /<meta[^>]+generator[^>]+WordPress\s*([\d.]+)/i.exec(h)?.[1] ?? (/\/wp-(content|includes)\//.test(h) ? true : null) },
  { name: 'Joomla', test: (h) => /<meta[^>]+generator[^>]+Joomla!?\s*([\d.]+)?/i.exec(h)?.[1] ?? (/\/media\/jui\/|\/components\/com_/.test(h) ? true : null) },
  { name: 'Drupal', test: (h, hd) => /<meta[^>]+generator[^>]+Drupal\s*(\d+)/i.exec(h)?.[1] ?? (hd.get('x-drupal-cache') || /\/sites\/default\/files\//.test(h) ? true : null) },
  { name: 'PrestaShop', test: (h) => (/prestashop/i.test(h) ? true : null) },
  { name: 'Shopify', test: (h) => (/cdn\.shopify\.com/.test(h) ? true : null) },
  { name: 'Wix', test: (h, hd) => (hd.get('x-wix-request-id') || /static\.wixstatic\.com/.test(h) ? true : null) },
  { name: 'Webflow', test: (h) => (/data-wf-site=/.test(h) ? true : null) },
];

export function detectTech(html: string, headers: Headers): Tech[] {
  const out: Tech[] = [];
  for (const r of CMS_RULES) {
    const m = r.test(html, headers);
    if (m) out.push({ name: r.name, version: m === true ? undefined : m });
  }
  const pw = headers.get('x-powered-by');
  const php = pw && /PHP\/([\d.]+)/i.exec(pw)?.[1];
  if (php) out.push({ name: 'PHP', version: php });
  const srv = headers.get('server');
  const m = srv && /(nginx|apache|litespeed|iis)\/?([\d.]+)?/i.exec(srv);
  if (m) out.push({ name: m[1].toLowerCase() === 'iis' ? 'IIS' : m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), version: m[2] });
  return out;
}

/** Extensions WP chargées : /wp-content/plugins/<slug>/...?ver=x.y */
export function wpPlugins(html: string): { slug: string; version?: string }[] {
  const map = new Map<string, string | undefined>();
  for (const m of html.matchAll(/\/wp-content\/plugins\/([a-z0-9-]+)\/[^"'\s?]*(?:\?ver=([\d.]+))?/gi)) {
    const slug = m[1].toLowerCase();
    if (!map.has(slug) || (!map.get(slug) && m[2])) map.set(slug, m[2]);
  }
  return [...map].slice(0, 10).map(([slug, version]) => ({ slug, version }));
}

export const cmpVersion = (a: string, b: string) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return Math.sign(d); }
  return 0;
};

const T = () => AbortSignal.timeout(6000);

export async function cmsChecks(tech: Tech[], html: string): Promise<Check[]> {
  const checks: Check[] = [];
  const cms = tech.find((t) => ['WordPress', 'Joomla', 'Drupal', 'PrestaShop', 'Shopify', 'Wix', 'Webflow'].includes(t.name));
  checks.push({
    id: 'cms', category: 'cms', title: 'CMS détecté', weight: 0, status: 'info',
    detail: cms ? `${cms.name}${cms.version ? ' ' + cms.version : ''}${cms.version ? ' (version visible publiquement)' : ''}.` : 'Aucun CMS connu détecté sur la page d\'accueil.',
  });

  if (cms?.name === 'WordPress') {
    if (cms.version) {
      try {
        const j: any = await (await fetch('https://api.wordpress.org/core/version-check/1.7/', { signal: T() })).json();
        const latest: string = j.offers?.[0]?.current;
        const old = latest && cmpVersion(cms.version, latest) < 0;
        checks.push({
          id: 'wp-core', category: 'cms', title: 'Version de WordPress', weight: 10, status: old ? 'fail' : 'pass',
          detail: old ? `WordPress ${cms.version} installé, ${latest} disponible : les correctifs de sécurité manquent.` : `WordPress ${cms.version} à jour.`,
          fix: old ? 'Tableau de bord → Mises à jour → Mettre à jour WordPress (sauvegarde préalable recommandée).\nActiver les mises à jour automatiques mineures : define(\'WP_AUTO_UPDATE_CORE\', \'minor\');' : undefined,
        });
      } catch {}
      checks.push({
        id: 'wp-generator', category: 'cms', title: 'Version WordPress affichée', weight: 2, status: 'warn',
        detail: 'La balise meta generator révèle la version exacte aux attaquants.',
        fix: "// functions.php du thème\nremove_action('wp_head', 'wp_generator');",
      });
    }
    const plugins = wpPlugins(html);
    if (plugins.length) {
      const results = await Promise.all(plugins.map(async (p) => {
        try {
          const j: any = await (await fetch(`https://api.wordpress.org/plugins/info/1.0/${p.slug}.json`, { signal: T() })).json();
          return { ...p, latest: j?.version as string | undefined };
        } catch { return { ...p, latest: undefined }; }
      }));
      const outdated = results.filter((r) => r.version && r.latest && cmpVersion(r.version, r.latest) < 0);
      checks.push({
        id: 'wp-plugins', category: 'cms', title: 'Extensions WordPress', weight: 10,
        status: outdated.length ? 'fail' : 'pass',
        detail: outdated.length
          ? `${outdated.length}/${results.length} extension(s) obsolète(s) : ${outdated.map((o) => `${o.slug} ${o.version} → ${o.latest}`).join(' · ')}`
          : `${results.length} extension(s) détectée(s)${results.some((r) => r.version && r.latest) ? ', à jour' : ''} : ${results.map((r) => r.slug).join(', ')}.`,
        fix: outdated.length ? 'Tableau de bord → Extensions → Mettre à jour. Supprimer les extensions inutilisées.\nActiver les mises à jour auto par extension (lien « Activer les mises à jour auto »).' : undefined,
      });
    }
  }

  const php = tech.find((t) => t.name === 'PHP' && t.version);
  if (php) {
    const major = php.version!.split('.').slice(0, 2).join('.');
    const eol = cmpVersion(major, '8.1') < 0;
    checks.push({
      id: 'php', category: 'cms', title: 'Version de PHP', weight: 8, status: eol ? 'fail' : 'pass',
      detail: eol ? `PHP ${php.version} n'est plus maintenu : plus aucun correctif de sécurité.` : `PHP ${php.version} encore maintenu.`,
      fix: eol ? 'Passer à PHP 8.3 ou plus (souvent un menu chez l\'hébergeur), après test du site.' : undefined,
    });
  }
  return checks;
}
