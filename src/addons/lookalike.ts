// Domaines sosies : variantes typographiques du domaine enregistrées et actives (hameçonnage, usurpation).
import { doh } from '../core/dns';
import type { Log } from '../scan/passive';
import type { Check } from '../scan/types';

export const LOOKALIKE_COST = 2;
export type Lookalike = { domain: string; kind: string; ips: string[]; mx: boolean; web: boolean; sameIp: boolean };
export type Lookalikes = { tested: number; items: Lookalike[]; generatedAt: number };

const GLYPHS: Record<string, string[]> = { o: ['0'], l: ['1', 'i'], i: ['1', 'l'], e: ['3'], a: ['4'], s: ['5'], b: ['8'], g: ['9', 'q'], m: ['rn', 'nn'], w: ['vv'], d: ['cl'], c: ['e'], n: ['m'], u: ['v'] };
const TLDS = ['com', 'fr', 'net', 'org', 'eu', 'info', 'co', 'io', 'online', 'shop', 'site', 'biz', 'pro', 'app'];
const WORDS = ['secure', 'login', 'connexion', 'compte', 'app', 'mail', 'support', 'espace'];

/** Variantes du domaine (exportée pour les tests). Le domaine d'origine est exclu. */
export function permutations(zone: string, max = 140): { domain: string; kind: string }[] {
  const dot = zone.indexOf('.');
  const name = zone.slice(0, dot), tld = zone.slice(dot + 1);
  const out = new Map<string, string>();
  const add = (n: string, t: string, kind: string) => {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(n) || n.length < 2) return;
    const d = `${n}.${t}`;
    if (d !== zone && !out.has(d)) out.set(d, kind);
  };
  for (const t of TLDS) if (t !== tld) add(name, t, 'Autre extension');
  for (let i = 0; i < name.length; i++) {
    const ch = name[i];
    for (const g of GLYPHS[ch] ?? []) add(name.slice(0, i) + g + name.slice(i + 1), tld, 'Caractère ressemblant');
    add(name.slice(0, i) + name.slice(i + 1), tld, 'Lettre oubliée');
    add(name.slice(0, i) + ch + name.slice(i), tld, 'Lettre doublée');
    if (i < name.length - 1) add(name.slice(0, i) + name[i + 1] + ch + name.slice(i + 2), tld, 'Lettres inversées');
    if (i > 0 && ch !== '-' && name[i - 1] !== '-') add(name.slice(0, i) + '-' + name.slice(i), tld, 'Tiret ajouté');
  }
  if (name.includes('-')) { add(name.replace(/-/g, ''), tld, 'Tiret retiré'); add(name.replace(/-/g, ''), 'com', 'Tiret retiré'); }
  for (const w of WORDS) { add(`${name}-${w}`, tld, 'Mot ajouté'); add(`${w}-${name}`, tld, 'Mot ajouté'); }
  add(`www${name}`, tld, 'www collé');
  return [...out].slice(0, max).map(([domain, kind]) => ({ domain, kind }));
}

export async function findLookalikes(zone: string, ownIps: string[], log: Log = () => {}): Promise<Lookalikes> {
  const cands = permutations(zone);
  log('INIT', `${cands.length} variantes de ${zone} générées (caractères ressemblants, fautes de frappe, extensions)`, 'dim');
  const items: Lookalike[] = [];
  for (let i = 0; i < cands.length; i += 20) {
    await Promise.all(cands.slice(i, i + 20).map(async (c) => {
      const [a, ns] = await Promise.all([doh(c.domain, 'A').catch(() => null), doh(c.domain, 'NS').catch(() => null)]);
      if (!a || a.status === 3) return;
      const ips = a.answers.filter((x) => x.type === 1).map((x) => x.data);
      const hasNs = !!ns?.answers.some((x) => x.type === 2);
      if (!ips.length && !hasNs) return;
      const mx = await doh(c.domain, 'MX').then((r) => r.answers.some((x) => x.type === 15 && !/ 0 \.?$|^0 \.$/.test(x.data))).catch(() => false);
      const it = { domain: c.domain, kind: c.kind, ips, mx, web: ips.length > 0, sameIp: ips.some((ip) => ownIps.includes(ip)) };
      items.push(it);
      log('FOUND', `${c.domain} (${c.kind}) enregistré${ips.length ? ' → ' + ips[0] : ''}${mx ? ' · reçoit des e-mails' : ''}${it.sameIp ? ' · même IP que vous' : ''}`, it.sameIp ? 'ok' : mx ? 'bad' : 'warn');
    }));
    log('DNS', `${Math.min(i + 20, cands.length)}/${cands.length} variantes testées`, 'dim');
  }
  items.sort((a, b) => Number(a.sameIp) - Number(b.sameIp) || Number(b.mx) - Number(a.mx) || Number(b.web) - Number(a.web));
  log('SCORE', `${items.length} sosie(s) enregistré(s), dont ${items.filter((x) => x.mx && !x.sameIp).length} capable(s) d'envoyer ou recevoir des e-mails`, items.some((x) => x.mx && !x.sameIp) ? 'bad' : 'ok');
  return { tested: cands.length, items, generatedAt: Date.now() };
}

export function lookalikeCheck(l: Lookalikes): Check {
  const foreign = l.items.filter((x) => !x.sameIp), mail = foreign.filter((x) => x.mx);
  return {
    id: 'brand-lookalike', category: 'brand', title: 'Domaines sosies enregistrés', weight: 8,
    status: mail.length ? 'fail' : foreign.some((x) => x.web) ? 'warn' : 'pass',
    detail: foreign.length ? `${foreign.length} variante(s) de votre domaine appartiennent à des tiers sur ${l.tested} testées${mail.length ? `, dont ${mail.length} configurée(s) pour les e-mails (risque d'hameçonnage de vos clients)` : ''} : ${foreign.slice(0, 6).map((x) => x.domain).join(', ')}.`
      : `Aucune des ${l.tested} variantes testées n'est enregistrée par un tiers.`,
    fix: foreign.length ? 'Vérifier le contenu de ces domaines. En cas d\'usurpation : signalement au registrar (adresse abuse du WHOIS), à Signal Spam / phishing-initiative.fr, et procédure Syreli (AFNIC) ou UDRP pour récupérer le domaine. Enregistrer vous-même les variantes les plus proches (.com, .fr, sans tiret) et publier une politique DMARC p=reject.' : undefined,
  };
}
