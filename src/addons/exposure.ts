// « Mon exposition » : ce que tout site voit de vous (IP, opérateur, localisation) + ports ouverts, listes noires, fuite WebRTC côté client
import { doh } from '../core/dns';
import { isPrivateIp } from '../core/guard';
import { AI_MODEL, AI_OPTS, aiText } from '../core/lib';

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
  out.boxHelp = boxHelp(out.org);
  return out;
}

const BOX: [RegExp, string][] = [
  [/free|proxad/i, 'Freebox : mafreebox.freebox.fr → Paramètres de la Freebox → Mode avancé → Gestion des ports (et désactiver « Accès à distance » si inutile)'],
  [/orange|france telecom/i, 'Livebox : 192.168.1.1 → Paramètres avancés → Réseau → NAT/PAT (et UPnP)'],
  [/sfr|numericable/i, 'Box SFR : 192.168.1.1 → Réseau v4 → NAT / Translation de ports'],
  [/bouygues/i, 'Bbox : mabbox.bytel.fr → Services de la box → Redirection de ports (et UPnP)'],
];
export const boxHelp = (org?: string) => BOX.find(([re]) => re.test(org ?? ''))?.[1] ?? 'Interface de votre box (souvent 192.168.1.1) → rubrique NAT / Redirection de ports / UPnP';

export async function exposureAdvice(env: any, req: Request, rtcLeak: boolean): Promise<string> {
  const x = await exposure(req);
  const prompt = `Diagnostic de la connexion Internet d'un particulier ou d'une TPE française :
- Opérateur : ${x.org ?? 'inconnu'} (${x.country ?? '?'})
- IP masquée par un VPN : ${x.masked ? 'oui' : 'non'}
- Ports ouverts vus depuis Internet : ${x.ports.length ? x.ports.map((p: any) => p.port + ' (' + p.label + ')').join(', ') : 'aucun'}
- CVE connues sur l'IP : ${x.vulns}
- Listes noires : ${x.blacklists.length ? x.blacklists.join(', ') : 'aucune'}
- Fuite WebRTC : ${rtcLeak ? 'oui' : 'non'}
- Aide box : ${boxHelp(x.org)}

Donne en français des conseils concrets et priorisés, pour un non-spécialiste :
1) **En bref** : le niveau de risque réel en 2 phrases (ne pas dramatiser : une IP visible est normale sans VPN).
2) **À faire maintenant** : étapes numérotées et précises (chemins dans l'interface de la box de cet opérateur, quoi désactiver). Si des ports 80/443 sont ouverts, distinguer le cas « vous hébergez volontairement un site ou un NAS » (le protéger : HTTPS, mots de passe forts, mises à jour, accès restreint, ou tunnel type Cloudflare Tunnel) du cas « vous ne savez pas pourquoi » (fermer la redirection et l'UPnP).
3) **Pour aller plus loin** : VPN si besoin de confidentialité, mises à jour, 2FA.
Format : titres courts en **gras**, listes numérotées. 230 mots maximum. N'invente rien.`;
  const out: any = await env.AI.run(AI_MODEL, {
    messages: [{ role: 'system', content: 'Tu es un expert en cybersécurité qui conseille des particuliers et des TPE françaises. Concret, exact, rassurant mais honnête.' }, { role: 'user', content: prompt }],
    max_tokens: 700, ...AI_OPTS,
  });
  return aiText(out);
}
