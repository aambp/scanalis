// Surveillance Certificate Transparency : certificats émis récemment pour le domaine et ses sous-domaines.
import { doh } from '../core/dns';
import { isPrivateIp } from '../core/guard';

export type NewCert = { names: string[]; issuer: string; at: number };

export async function newCertificates(zone: string, since: number): Promise<NewCert[]> {
  const r = await fetch(`https://crt.sh/?q=%25.${encodeURIComponent(zone)}&output=json&exclude=expired`, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Cyberalis/1.0 (+https://cyberalis.amn-conseil.fr/bot)' } });
  if (!r.ok) throw new Error(`crt.sh ${r.status}`);
  const list = (await r.json()) as { entry_timestamp: string; issuer_name: string; name_value: string }[];
  const seen = new Set<string>();
  return list
    .map((c) => ({ names: [...new Set(c.name_value.toLowerCase().split('\n'))].sort(), issuer: /O=([^,]+)/.exec(c.issuer_name)?.[1]?.replace(/"/g, '') ?? c.issuer_name, at: Date.parse(c.entry_timestamp + 'Z') }))
    .filter((c) => c.at > since)
    .filter((c) => { const k = c.names.join(','); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => b.at - a.at).slice(0, 20);
}

/** Ports ouverts connus (Shodan InternetDB) des IP du site : sert à détecter un port nouvellement ouvert. */
export async function portsSnapshot(host: string): Promise<Record<string, number[]>> {
  const a = await doh(host, 'A').catch(() => null);
  const ips = (a?.answers ?? []).filter((x) => x.type === 1 && !isPrivateIp(x.data)).map((x) => x.data).slice(0, 3);
  const out: Record<string, number[]> = {};
  await Promise.all(ips.map(async (ip) => {
    const r = await fetch(`https://internetdb.shodan.io/${ip}`, { signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (r?.ok) out[ip] = (((await r.json()) as any).ports ?? []) as number[];
    else if (r?.status === 404) out[ip] = [];
  }));
  return out;
}
