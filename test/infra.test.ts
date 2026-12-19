import { afterEach, describe, expect, it, vi } from 'vitest';
import { infraChecks, mapInfra } from '../src/addons/infra';

const dns = (answers: any[]) => new Response(JSON.stringify({ Status: 0, AD: false, Answer: answers }));
const A = (ip: string) => ({ name: 'x', type: 1, data: ip });

describe('cartographie IP', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('sépare vos IP de celles des fournisseurs et agrège RDAP / InternetDB / CVSS', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      const url = new URL(u);
      if (url.hostname === 'cloudflare-dns.com') {
        const n = url.searchParams.get('name')!, t = url.searchParams.get('type');
        if (t === 'NS') return dns([{ name: n, type: 2, data: 'ns1045.ui-dns.de.' }]);
        if (t === 'MX') return dns([{ name: n, type: 15, data: '0 exemple-fr.mail.protection.outlook.com.' }]);
        if (t === 'PTR') return dns([{ name: n, type: 12, data: 'kundenserver.de.' }]);
        if (t === 'AAAA') return dns([]);
        if (n === 'exemple.fr' || n === 'www.exemple.fr') return dns([A('217.160.0.92')]);
        if (n === 'dev.exemple.fr') return dns([A('217.160.0.93')]);
        if (n === 'ns1045.ui-dns.de') return dns([A('185.132.32.45')]);
        if (n.endsWith('outlook.com')) return dns([A('52.101.164.0')]);
        return dns([]);
      }
      if (url.hostname === 'crt.sh') return new Response(JSON.stringify([{ name_value: 'dev.exemple.fr\n*.exemple.fr' }]));
      if (url.hostname === 'rdap.org') return new Response(JSON.stringify({ country: 'DE', name: 'IONOS-NET', startAddress: '217.160.0.0', endAddress: '217.160.0.255' }));
      if (url.hostname === 'internetdb.shodan.io' && url.pathname.endsWith('217.160.0.92')) return new Response(JSON.stringify({ ports: [80, 443], vulns: [], tags: [], hostnames: ['exemple.fr', 'boulangerie-dupont.fr', 'www.garage-martin.com'] }));
      if (url.hostname === 'internetdb.shodan.io') return url.pathname.endsWith('217.160.0.93') ? new Response(JSON.stringify({ ports: [22, 443, 3306], vulns: ['CVE-2023-1'], tags: [] })) : new Response('{}', { status: 404 });
      if (url.hostname === 'cvedb.shodan.io') return new Response(JSON.stringify({ cvss_v3: 7.5 }));
      return new Response('', { status: 404 });
    }));
    const inf = await mapInfra('exemple.fr');
    const own = inf.ips.filter((e) => e.owner === 'client').map((e) => e.ip).sort();
    const prov = inf.ips.filter((e) => e.owner === 'fournisseur').map((e) => e.ip).sort();
    expect(own).toEqual(['217.160.0.92', '217.160.0.93']);
    expect(prov).toEqual(['185.132.32.45', '52.101.164.0']);
    expect(inf.ips.find((e) => e.ip === '217.160.0.92')!.country).toBe('DE');
    const cs = infraChecks(inf);
    expect(cs.find((c) => c.id === 'infra-ports')!.status).toBe('fail');
    expect(cs.find((c) => c.id === 'infra-cves')!.status).toBe('fail');
    expect(cs.find((c) => c.id === 'infra-subs')!.status).toBe('warn');
    expect(inf.ips.find((e) => e.ip === '217.160.0.92')!.shared).toEqual(['boulangerie-dupont.fr', 'garage-martin.com']);
    expect(cs.find((c) => c.id === 'infra-shared')!.status).toBe('warn');
  });
});
