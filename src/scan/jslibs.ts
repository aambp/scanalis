// Bibliothèques JavaScript chargées par la page et failles connues (sous-ensemble retire.js, maintenu à la main).
import type { Check } from './types';

export type JsLib = { name: string; version: string; issues: string[]; eol?: boolean };

type Rule = { name: string; re: RegExp[]; below?: { v: string; cve: string }[]; eol?: (v: string) => boolean };

const V = '([0-9]+\\.[0-9]+(?:\\.[0-9]+)?)';
const cdn = (pkg: string) => new RegExp(`(?:cdnjs\\.cloudflare\\.com/ajax/libs|cdn\\.jsdelivr\\.net/npm|unpkg\\.com|ajax\\.googleapis\\.com/ajax/libs|code\\.jquery\\.com)/${pkg}[@/-]${V}`, 'i');

const RULES: Rule[] = [
  { name: 'jQuery', re: [cdn('jquery'), new RegExp(`jquery[.-]${V}(?:\\.min|\\.slim)*\\.js`, 'i'), new RegExp(`/jquery(?:\\.min)?\\.js\\?ver=${V}`, 'i')],
    below: [{ v: '1.9.0', cve: 'CVE-2012-6708' }, { v: '3.0.0', cve: 'CVE-2015-9251' }, { v: '3.4.0', cve: 'CVE-2019-11358' }, { v: '3.5.0', cve: 'CVE-2020-11022 / CVE-2020-11023' }] },
  { name: 'jQuery UI', re: [cdn('jqueryui'), cdn('jquery-ui'), new RegExp(`jquery-ui[.-]${V}`, 'i'), new RegExp(`jquery/ui/[a-z.]*\\.js\\?ver=${V}`, 'i')],
    below: [{ v: '1.13.0', cve: 'CVE-2021-41182 / 41183 / 41184' }, { v: '1.13.2', cve: 'CVE-2022-31160' }] },
  { name: 'Bootstrap', re: [cdn('bootstrap'), cdn('twitter-bootstrap'), new RegExp(`bootstrap[.-]${V}(?:\\.min)?\\.js`, 'i')],
    below: [{ v: '3.4.1', cve: 'CVE-2019-8331' }], eol: (v) => +v.split('.')[0] < 5 },
  { name: 'AngularJS', re: [cdn('angular\\.js'), new RegExp(`angular[.-]${V}(?:\\.min)?\\.js`, 'i')], eol: () => true,
    below: [{ v: '1.8.3', cve: 'CVE-2022-25844' }] },
  { name: 'Lodash', re: [cdn('lodash(?:\\.js)?'), new RegExp(`lodash[.-]${V}(?:\\.min)?\\.js`, 'i')], below: [{ v: '4.17.21', cve: 'CVE-2021-23337' }] },
  { name: 'Moment.js', re: [cdn('moment(?:\\.js)?'), new RegExp(`moment[.-]${V}(?:\\.min)?\\.js`, 'i')], below: [{ v: '2.29.4', cve: 'CVE-2022-31129' }], eol: () => true },
  { name: 'Handlebars', re: [cdn('handlebars(?:\\.js)?')], below: [{ v: '4.7.7', cve: 'CVE-2021-23369' }] },
  { name: 'Vue', re: [cdn('vue')], eol: (v) => v.startsWith('2.') || v.startsWith('1.') },
  { name: 'DOMPurify', re: [cdn('dompurify')], below: [{ v: '3.1.3', cve: 'CVE-2024-45801' }] },
];

export function cmpVersion(a: string, b: string) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d; }
  return 0;
}

export function detectJsLibs(html: string): JsLib[] {
  const srcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);
  const out = new Map<string, JsLib>();
  for (const r of RULES) for (const s of srcs) for (const re of r.re) {
    const v = re.exec(s)?.[1];
    if (!v || out.has(r.name)) continue;
    const issues = (r.below ?? []).filter((b) => cmpVersion(v, b.v) < 0).map((b) => b.cve);
    out.set(r.name, { name: r.name, version: v, issues, eol: r.eol?.(v) });
  }
  return [...out.values()];
}

export function jsLibsCheck(libs: JsLib[]): Check | null {
  if (!libs.length) return null;
  const vuln = libs.filter((l) => l.issues.length), old = libs.filter((l) => !l.issues.length && l.eol);
  const fmt = (l: JsLib) => `${l.name} ${l.version}${l.issues.length ? ` (${l.issues.slice(-2).join(', ')})` : l.eol ? ' (plus maintenu)' : ''}`;
  return {
    id: 'js-libs', category: 'cms', title: 'Bibliothèques JavaScript', weight: 8,
    status: vuln.length ? 'fail' : old.length ? 'warn' : 'pass',
    detail: vuln.length || old.length ? `À mettre à jour : ${[...vuln, ...old].map(fmt).join(' · ')}.` : `Versions sans faille connue : ${libs.map((l) => `${l.name} ${l.version}`).join(', ')}.`,
    fix: vuln.length || old.length ? 'Mettre à jour vers la dernière version (jQuery 3.7+, jQuery UI 1.13.2+, Bootstrap 5, Lodash 4.17.21+), ou mettre à jour le thème / les extensions qui les embarquent. Vérifier ensuite que le site fonctionne (jQuery Migrate peut aider).' : undefined,
  };
}
