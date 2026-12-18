// « Mon exposition » : ce que tout site voit de vous (IP, opérateur, localisation) + ports ouverts, listes noires, fuite WebRTC côté client
import { doh } from './dns';
import { isPrivateIp } from './guard';

const UA = 'Cyberalis/1.0 (+https://cyberalis.amn-conseil.fr/bot)';
const VPN_ORG = /vpn|nord|proton|mullvad|express|surfshark|private internet|cyberghost|windscribe|ipvanish|hide\.me|cloudflare|m247|datacamp|cdn77|choopa|vultr|digitalocean|linode|akamai|leaseweb|hetzner|ovh|amazon|google|microsoft|oracle|scaleway|contabo|zscaler|tor/i;
const DNSBL = ['bl.spamcop.net', 'dnsbl.dronebl.org', 'b.barracudacentral.org'];
const RISKY: Record<number, string> = { 21: 'FTP', 22: 'SSH', 23: 'Telnet', 80: 'Web', 443: 'Web', 445: 'SMB', 1900: 'UPnP', 3389: 'Bureau à distance', 5000: 'NAS', 5900: 'VNC', 7547: 'Gestion box (TR-069)', 8080: 'Web alternatif', 8443: 'Web alternatif', 32400: 'Plex' };

export async function exposure(req: Request) {
  const ip = req.headers.get('cf-connecting-ip') ?? '';
  const cf: any = (req as any).cf ?? {};
  const out: any = { ip, country: cf.country, city: cf.city, region: cf.region, org: cf.asOrganization, asn: cf.asn, tls: cf.tlsVersion, http: cf.httpProtocol, lat: cf.latitude, lon: cf.longitude };
  out.masked = VPN_ORG.test(String(cf.asOrganization ?? ''));
  if (!ip || isPrivateIp(ip)) return { ...out, ports: [], blacklists: [], vulns: 0 };
  const rev = ip.includes(':') ? null : ip.split('.').reverse().join('.');
  const [db, bl] = await Promise.all([
    fetch(`https://internetdb.shodan.io/${ip}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})) as Promise<any>,
    rev ? Promise.all(DNSBL.map(async (z) => ((await doh(`${rev}.${z}`, 'A').catch(() => null))?.answers ?? []).some((a) => a.type === 1 && a.data.startsWith('127.')) ? z : null)) : Promise.resolve([]),
  ]);
  out.ports = (db.ports ?? []).map((p: number) => ({ port: p, label: RISKY[p] ?? 'service' }));
  out.vulns = (db.vulns ?? []).length;
  out.blacklists = (bl as (string | null)[]).filter(Boolean);
  return out;
}
