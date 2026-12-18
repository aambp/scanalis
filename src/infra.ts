// Cartographie IP & hôtes : DNS (A/AAAA, NS, MX), sous-domaines (journaux CT), registres RIR (RDAP), ports et CVE connus (Shodan InternetDB)
import { doh } from './dns';
import { isPrivateIp } from './guard';
import { type Env, type User, isAdmin, now } from './lib';
import { isProUser } from './pro';
import type { Check, ScanResult } from './scan/types';
import type { Log } from './scan/passive';
const noop: Log = () => {};

export const INFRA_COST = 2;
const UA = 'Cyberalis/1.0 (+https://cyberalis.amn-conseil.fr/bot)';
const T = (ms: number) => AbortSignal.timeout(ms);

export type HostRef = { name: string; type: 'A' | 'AAAA' | 'NS' | 'MX' | 'SUB' };
export type Vuln = { id: string; cvss: number | null };
export type IpInfo = {
  ip: string; hosts: HostRef[]; owner: 'client' | 'fournisseur'; ptr?: string;
  country?: string; org?: string; network?: string; ports: number[]; vulns: Vuln[]; tags: string[]; shared?: string[];
};
export type Infra = { ips: IpInfo[]; subdomains: string[]; generatedAt: number };

const zoneOf = (h: string) => h.split('.').slice(-2).join('.');
const RISKY: Record<number, string> = { 21: 'FTP', 23: 'Telnet', 445: 'SMB', 1433: 'SQL Server', 1521: 'Oracle', 2375: 'Docker API', 3306: 'MySQL', 3389: 'RDP', 5432: 'PostgreSQL', 5900: 'VNC', 6379: 'Redis', 9200: 'Elasticsearch', 11211: 'Memcached', 27017: 'MongoDB' };
const SENSITIVE_SUB = /^(dev|test|staging|preprod|recette|old|beta|admin|backup|vpn|jenkins|gitlab|git|phpmyadmin|db|sql|intranet|internal)[.-]/i;

async function resolveIps(name: string): Promise<{ ip: string; v6: boolean }[]> {
  const [a, aaaa] = await Promise.all([doh(name, 'A').catch(() => null), doh(name, 'AAAA').catch(() => null)]);
  return [...(a?.answers ?? []).filter((x) => x.type === 1).map((x) => ({ ip: x.data, v6: false })), ...(aaaa?.answers ?? []).filter((x) => x.type === 28).map((x) => ({ ip: x.data, v6: true }))];
}

async function subdomainsFromCT(domain: string): Promise<string[]> {
  try {
    const r = await fetch(`https://crt.sh/?q=%25.${encodeURIComponent(domain)}&output=json`, { signal: T(12000), headers: { 'user-agent': UA } });
    if (!r.ok) return [];
    const list = (await r.json()) as { name_value: string }[];
    const set = new Set<string>();
    for (const c of list) for (const n of c.name_value.split('\n')) { const h = n.trim().toLowerCase(); if (!h.startsWith('*') && h.endsWith('.' + domain) && h.length < 120) set.add(h); }
    return [...set].sort().slice(0, 40);
  } catch { return []; }
}

function reverseName(ip: string) {
  if (!ip.includes(':')) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  const full = ip.split('::').map((p) => p.split(':').filter(Boolean)); const miss = 8 - full.flat().length;
  const groups = full.length === 2 ? [...full[0], ...Array(miss).fill('0'), ...full[1]] : full[0];
  return groups.map((g) => g.padStart(4, '0')).join('').split('').reverse().join('.') + '.ip6.arpa';
}

async function rdap(ip: string): Promise<Partial<IpInfo>> {
  try {
    const r = await fetch(`https://rdap.org/ip/${ip}`, { signal: T(9000), headers: { accept: 'application/rdap+json', 'user-agent': UA } });
    if (!r.ok) return {};
    const j: any = await r.json();
    const fn = (e: any) => e?.vcardArray?.[1]?.find((v: any) => v[0] === 'fn')?.[3];
    const ent = (j.entities ?? []).find((e: any) => (e.roles ?? []).some((x: string) => ['registrant', 'administrative'].includes(x)));
    return { country: j.country ?? undefined, org: fn(ent) ?? j.name ?? undefined, network: j.startAddress && j.endAddress ? `${j.startAddress} – ${j.endAddress}` : j.handle };
  } catch { return {}; }
}

async function internetdb(ip: string): Promise<{ ports: number[]; vulns: string[]; tags: string[]; hostnames: string[] }> {
  try {
    const r = await fetch(`https://internetdb.shodan.io/${ip}`, { signal: T(8000), headers: { 'user-agent': UA } });
    if (!r.ok) return { ports: [], vulns: [], tags: [], hostnames: [] };
    const j: any = await r.json();
    return { ports: j.ports ?? [], vulns: j.vulns ?? [], tags: j.tags ?? [], hostnames: j.hostnames ?? [] };
  } catch { return { ports: [], vulns: [], tags: [], hostnames: [] }; }
}

async function cvss(id: string): Promise<number | null> {
  try {
    const r = await fetch(`https://cvedb.shodan.io/cve/${id}`, { signal: T(6000), headers: { 'user-agent': UA } });
    if (!r.ok) return null;
    const j: any = await r.json();
    return typeof j.cvss_v3 === 'number' ? j.cvss_v3 : typeof j.cvss === 'number' ? j.cvss : null;
  } catch { return null; }
}

/** Autres domaines vus sur la même IP (hébergement mutualisé), hors domaine du client. */
function sharedDomains(hostnames: string[], zone: string) {
  return [...new Set(hostnames.map((h) => zoneOf(h.toLowerCase())))].filter((d) => d && d !== zone && !/\.(arpa|local)$/.test(d)).slice(0, 50);
}

export const sev = (s: number | null) => (s == null ? 'info' : s >= 9 ? 'critique' : s >= 7 ? 'haute' : s >= 4 ? 'moyenne' : 'basse');

export async function mapInfra(hostname: string, log: Log = noop): Promise<Infra> {
  const zone = zoneOf(hostname);
  log('INIT', `cartographie de ${zone} : DNS, certificats, registres RIR, ports et CVE`, 'dim');
  const refs: { name: string; type: HostRef['type'] }[] = [];
  const [ns, mx, subs] = await Promise.all([doh(zone, 'NS').catch(() => null), doh(zone, 'MX').catch(() => null), subdomainsFromCT(zone)]);
  log('DNS', `NS : ${(ns?.answers ?? []).filter((a) => a.type === 2).map((a) => a.data.replace(/\.$/, '')).join(', ') || 'aucun'}`, 'ok');
  log('DNS', `MX : ${(mx?.answers ?? []).filter((a) => a.type === 15).map((a) => a.data.split(' ').pop()!.replace(/\.$/, '')).join(', ') || 'aucun'}`, 'ok');
  log('CT', `${subs.length} sous-domaine(s) dans les journaux de certificats${subs.length ? ' : ' + subs.slice(0, 6).join(', ') + (subs.length > 6 ? '…' : '') : ''}`, subs.length ? 'warn' : 'dim');
  for (const n of [zone, 'www.' + zone, hostname]) refs.push({ name: n, type: 'A' });
  for (const a of ns?.answers ?? []) if (a.type === 2) refs.push({ name: a.data.replace(/\.$/, ''), type: 'NS' });
  for (const a of mx?.answers ?? []) if (a.type === 15) refs.push({ name: a.data.split(' ').pop()!.replace(/\.$/, ''), type: 'MX' });
  for (const s of subs) if (s !== 'www.' + zone && s !== hostname) refs.push({ name: s, type: 'SUB' });

  const uniqRefs = [...new Map(refs.map((r) => [r.type + r.name, r])).values()].slice(0, 60);
  const byIp = new Map<string, IpInfo>();
  await Promise.all(uniqRefs.map(async (r) => {
    for (const { ip, v6 } of await resolveIps(r.name)) {
      if (isPrivateIp(ip)) continue;
      const own = r.type === 'A' || r.type === 'SUB' || r.name.endsWith('.' + zone);
      const e = byIp.get(ip) ?? { ip, hosts: [], owner: own ? 'client' : 'fournisseur', ports: [], vulns: [], tags: [] };
      if (own) e.owner = 'client';
      e.hosts.push({ name: r.name, type: r.type === 'A' && v6 ? 'AAAA' : r.type });
      if (!byIp.has(ip)) log('RESOLVE', `${r.name} (${r.type === 'SUB' ? 'sous-domaine' : r.type}) → ${ip}`, 'ok');
      byIp.set(ip, e);
    }
  }));
  const ips = [...byIp.values()].slice(0, 25);
  await Promise.all(ips.map(async (e) => {
    const [info, db, ptr] = await Promise.all([rdap(e.ip), internetdb(e.ip), doh(reverseName(e.ip), 'PTR').then((r) => r.answers.find((a) => a.type === 12)?.data.replace(/\.$/, '')).catch(() => undefined)]);
    Object.assign(e, info, { ptr, ports: db.ports, tags: db.tags, vulns: db.vulns.slice(0, 40).map((id) => ({ id, cvss: null })), shared: sharedDomains(db.hostnames, zone) });
    log('RDAP', `${e.ip} · ${e.country ?? '??'} · ${e.org ?? 'organisation inconnue'}${ptr ? ' · ↩ ' + ptr : ''}`, 'dim');
    log('PORTS', `${e.ip} : ${db.ports.length ? db.ports.join(', ') : 'aucun port référencé'}`, db.ports.some((p) => RISKY[p]) && e.owner === 'client' ? 'bad' : db.ports.length ? 'warn' : 'ok');
    if (db.vulns.length) log('CVE', `${e.ip} : ${db.vulns.length} CVE référencée(s)${e.owner === 'fournisseur' ? ' (fournisseur)' : ''}`, e.owner === 'client' ? 'bad' : 'warn');
    if ((e.shared ?? []).length) log('SHARED', `${e.ip} partagée avec ${e.shared!.length} autre(s) site(s) : ${e.shared!.slice(0, 4).join(', ')}${e.shared!.length > 4 ? '…' : ''}`, 'warn');
  }));
  const allCves = [...new Set(ips.flatMap((e) => e.vulns.map((v) => v.id)))].slice(0, 40);
  const scores = new Map(await Promise.all(allCves.map(async (id) => [id, await cvss(id)] as const)));
  for (const e of ips) for (const v of e.vulns) v.cvss = scores.get(v.id) ?? null;
  for (const [id, sc] of scores) if (sc != null) log('CVSS', `${id} → ${sc} (${sev(sc)})`, sc >= 7 ? 'bad' : sc >= 4 ? 'warn' : 'dim');
  log('SCORE', `${ips.length} IP · ${ips.filter((e) => e.owner === 'client').length} à vous · ${allCves.length} CVE`, 'ok');
  ips.sort((a, b) => (a.owner === b.owner ? 0 : a.owner === 'client' ? -1 : 1));
  return { ips, subdomains: subs, generatedAt: now() };
}

export function infraChecks(inf: Infra): Check[] {
  const own = inf.ips.filter((e) => e.owner === 'client');
  const prov = inf.ips.filter((e) => e.owner === 'fournisseur');
  const risky = own.flatMap((e) => e.ports.filter((p) => RISKY[p]).map((p) => `${e.ip}:${p} (${RISKY[p]})`));
  const cves = own.flatMap((e) => e.vulns.map((v) => ({ ...v, ip: e.ip })));
  const hi = cves.filter((v) => (v.cvss ?? 0) >= 7), mid = cves.filter((v) => (v.cvss ?? 0) >= 4 && (v.cvss ?? 0) < 7);
  const sens = inf.subdomains.filter((s) => SENSITIVE_SUB.test(s));
  const out: Check[] = [
    { id: 'infra-map', category: 'infra', title: 'Surface exposée', weight: 0, status: 'info',
      detail: `${inf.ips.length} adresse(s) IP : ${own.length} vous appartenant (site, sous-domaines), ${prov.length} chez vos fournisseurs (DNS, messagerie). ${inf.subdomains.length} sous-domaine(s) public(s) trouvé(s) dans les journaux de certificats.` },
    { id: 'infra-ports', category: 'infra', title: 'Services sensibles exposés sur vos IP', weight: 12, status: risky.length ? 'fail' : 'pass',
      detail: risky.length ? `Visibles depuis Internet : ${risky.slice(0, 6).join(' · ')}` : 'Aucune base de données, accès distant ou service d\'administration connu exposé sur vos adresses.',
      fix: risky.length ? 'Fermer ces ports au pare-feu de l\'hébergeur ou les limiter à vos adresses / VPN.' : undefined },
    { id: 'infra-cves', category: 'infra', title: 'Vulnérabilités connues sur vos IP', weight: 15, status: hi.length ? 'fail' : mid.length ? 'warn' : 'pass',
      detail: cves.length ? `${cves.length} CVE associée(s) aux logiciels visibles sur vos adresses (${hi.length} haute(s) ou critique(s), ${mid.length} moyenne(s)) : ${cves.sort((a, b) => (b.cvss ?? 0) - (a.cvss ?? 0)).slice(0, 5).map((v) => `${v.id}${v.cvss != null ? ' (' + v.cvss + ')' : ''}`).join(', ')}. Données indicatives, basées sur les versions annoncées par les services.`
        : 'Aucune vulnérabilité connue associée à vos adresses IP.',
      fix: cves.length ? 'Mettre à jour les logiciels serveur concernés (ou demander à l\'hébergeur), puis relancer la cartographie.' : undefined },
    { id: 'infra-subs', category: 'infra', title: 'Sous-domaines sensibles publics', weight: 4, status: sens.length ? 'warn' : 'pass',
      detail: sens.length ? `Visibles publiquement : ${sens.slice(0, 8).join(', ')}. Les environnements de test ou d'administration attirent les attaquants.` : 'Aucun sous-domaine de test ou d\'administration visible dans les journaux de certificats.',
      fix: sens.length ? 'Protéger ces environnements (authentification, filtrage IP, Cloudflare Access) ou les retirer d\'Internet.' : undefined },
  ];
  const sharedOwn = own.filter((e) => (e.shared ?? []).length);
  if (own.length) out.push({ id: 'infra-shared', category: 'infra', title: 'IP partagée (hébergement mutualisé)', weight: 3,
    status: sharedOwn.length ? 'warn' : 'pass',
    detail: sharedOwn.length ? sharedOwn.map((e) => `${e.ip} héberge aussi ${e.shared!.length} autre(s) domaine(s) : ${e.shared!.slice(0, 6).join(', ')}${e.shared!.length > 6 ? '…' : ''}`).join(' · ') + '. Un voisin piraté ou listé comme spammeur peut affecter votre réputation et votre disponibilité.'
      : 'Aucun autre domaine connu sur vos adresses IP : IP dédiée ou voisinage non référencé.',
    fix: sharedOwn.length ? 'Pour un site sensible (e-commerce, données clients), envisager une IP dédiée ou un VPS ; sinon, surveiller la réputation de l\'IP (listes noires).' : undefined });
  if (prov.some((e) => e.vulns.length)) out.push({ id: 'infra-providers', category: 'infra', title: 'Infrastructure de vos fournisseurs', weight: 0, status: 'info',
    detail: `${prov.filter((e) => e.vulns.length).length} serveur(s) de vos fournisseurs (DNS, e-mail) ont des CVE référencées : leur correction relève du fournisseur, pas de vous.` });
  return out;
}

/** Analyse d'une adresse IP seule (saisie par l'utilisateur). */
export async function mapIp(ip: string, log: Log = noop): Promise<Infra> {
  log('INIT', `analyse de l'adresse ${ip} : RDAP, nom inverse, ports, CVE, voisinage`, 'dim');
  const e: IpInfo = { ip, hosts: [], owner: 'client', ports: [], vulns: [], tags: [] };
  const [info, db, ptr] = await Promise.all([rdap(ip), internetdb(ip), doh(reverseName(ip), 'PTR').then((r) => r.answers.find((a) => a.type === 12)?.data.replace(/\.$/, '')).catch(() => undefined)]);
  const ptrZone = ptr ? zoneOf(ptr) : '';
  Object.assign(e, info, { ptr, ports: db.ports, tags: db.tags, vulns: db.vulns.slice(0, 40).map((id) => ({ id, cvss: null })), shared: sharedDomains(db.hostnames, ptrZone) });
  if (ptr) e.hosts.push({ name: ptr, type: 'A' });
  log('RDAP', `${e.country ?? '??'} · ${e.org ?? 'organisation inconnue'} · ${e.network ?? ''}`, 'ok');
  log('PTR', ptr ? `nom inverse : ${ptr}` : 'aucun nom inverse', 'dim');
  log('PORTS', db.ports.length ? `ports ouverts : ${db.ports.join(', ')}` : 'aucun port référencé', db.ports.some((p) => RISKY[p]) ? 'bad' : 'ok');
  log('SHARED', (e.shared ?? []).length ? `${e.shared!.length} site(s) sur la même IP : ${e.shared!.slice(0, 5).join(', ')}${e.shared!.length > 5 ? '…' : ''}` : 'aucun autre site référencé : IP dédiée', (e.shared ?? []).length ? 'warn' : 'ok');
  if (db.vulns.length) log('CVE', `${db.vulns.length} CVE référencée(s)`, 'bad');
  const scores = new Map(await Promise.all(e.vulns.map(async (v) => [v.id, await cvss(v.id)] as const)));
  for (const v of e.vulns) { v.cvss = scores.get(v.id) ?? null; if (v.cvss != null) log('CVSS', `${v.id} → ${v.cvss} (${sev(v.cvss)})`, v.cvss >= 7 ? 'bad' : 'warn'); }
  return { ips: [e], subdomains: [], generatedAt: now() };
}

export const normalizeIp = (s: string) => {
  const v = s.trim();
  if (/^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(v)) return v;
  if (/^[0-9a-f:]+$/i.test(v) && v.includes(':') && v.length <= 39) return v.toLowerCase();
  return null;
};

/** Ajoute la cartographie au rapport (2 crédits, gratuit Pro/admin). */
export async function runInfra(env: Env, u: User, scanId: string, log: Log = noop): Promise<{ ok: boolean; message: string }> {
  const s = await env.DB.prepare(`SELECT hostname, result_json FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(scanId, u.id).first<any>();
  if (!s) return { ok: false, message: 'Rapport introuvable.' };
  const r = JSON.parse(s.result_json) as ScanResult & { infra?: Infra };
  const free = isAdmin(env, u.email) || (await isProUser(env, u));
  if (!free) {
    const d = await env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, scan_id, note, created_at)
      SELECT ?1, -?2, 'scan', ?3, 'Cartographie IP', ?4 WHERE (SELECT COALESCE(SUM(delta),0) FROM credit_ledger WHERE user_id=?1) >= ?2`).bind(u.id, INFRA_COST, scanId, now()).run();
    if (!d.meta.changes) return { ok: false, message: `Crédits insuffisants (${INFRA_COST} nécessaires).` };
  }
  try {
    const inf = await mapInfra(s.hostname, log);
    r.infra = inf;
    r.checks = r.checks.filter((c) => c.category !== 'infra').concat(infraChecks(inf));
    const { grade } = await import('./scan/grade');
    const g = grade(r.checks);
    r.score = g.score; r.grade = g.grade;
    await env.DB.prepare('UPDATE scans SET result_json=?, score=?, grade=? WHERE id=?').bind(JSON.stringify(r), g.score, g.grade, scanId).run();
    return { ok: true, message: `Cartographie terminée : ${inf.ips.length} IP, ${inf.subdomains.length} sous-domaine(s).` };
  } catch (e) {
    console.error('infra', e);
    if (!free) await env.DB.prepare(`INSERT INTO credit_ledger (user_id, delta, reason, note, granted_by, created_at) VALUES (?, ?, 'admin', 'Remboursement cartographie IP', 'system', ?)`).bind(u.id, INFRA_COST, now()).run();
    return { ok: false, message: 'Cartographie impossible pour le moment. Crédits remboursés.' };
  }
}
