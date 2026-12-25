// « Qui héberge ce site ? » : hébergeur, plateforme, CDN, e-mail, DNS et bureau d'enregistrement, depuis des sources publiques (sans IA).
import { doh } from '../core/dns';
import { isPrivateIp } from '../core/guard';
import { rdap } from './infra';

export type HostInfo = {
  host: string; zone: string; ips: { ip: string; org?: string; country?: string; provider?: string }[];
  hosting?: string; platform?: string; cdn?: string; mail?: string; mailRaw?: string; dns?: string; dnsRaw?: string;
  registrar?: string; created?: string; expires?: string; server?: string;
};

type Rule = [RegExp, string];
/** Nom lisible d'un fournisseur à partir d'un texte (organisation RDAP, nom d'hôte, en-tête). */
const pick = (rules: Rule[], s?: string | null) => (s ? rules.find(([re]) => re.test(s))?.[1] : undefined);

const HOSTERS: Rule[] = [
  [/\bovh/i, 'OVHcloud'], [/ionos|1&1|1and1|schlund|kundenserver/i, 'IONOS'], [/o2switch/i, 'o2switch'], [/hostinger/i, 'Hostinger'],
  [/gandi/i, 'Gandi'], [/scaleway|online s\.?a\.?s|iliad datacenter/i, 'Scaleway'], [/amazon|aws\b|a100 row/i, 'Amazon Web Services'],
  [/google/i, 'Google Cloud'], [/microsoft|azure/i, 'Microsoft Azure'], [/cloudflare/i, 'Cloudflare'], [/hetzner/i, 'Hetzner'],
  [/digitalocean/i, 'DigitalOcean'], [/infomaniak/i, 'Infomaniak'], [/planethoster/i, 'PlanetHoster'], [/ligne web services|\blws\b/i, 'LWS'],
  [/proxad|free sas/i, 'Free'], [/orange|france telecom/i, 'Orange'], [/akamai|linode/i, 'Akamai / Linode'], [/fastly/i, 'Fastly'],
  [/automattic/i, 'WordPress.com (Automattic)'], [/wix/i, 'Wix'], [/shopify/i, 'Shopify'], [/squarespace/i, 'Squarespace'],
  [/vercel/i, 'Vercel'], [/netlify/i, 'Netlify'], [/github/i, 'GitHub'], [/contabo/i, 'Contabo'], [/godaddy|go daddy/i, 'GoDaddy'],
  [/oracle/i, 'Oracle Cloud'], [/alibaba/i, 'Alibaba Cloud'], [/sfr|altice/i, 'SFR'], [/bouygues/i, 'Bouygues Telecom'], [/ikoula/i, 'Ikoula'],
  [/claranet/i, 'Claranet'], [/jaguar network/i, 'Jaguar Network'], [/outscale/i, 'Outscale'], [/hostpapa/i, 'HostPapa'], [/bluehost|newfold/i, 'Bluehost'],
  [/siteground/i, 'SiteGround'], [/kinsta/i, 'Kinsta'], [/webflow/i, 'Webflow'], [/hubspot/i, 'HubSpot'], [/strato/i, 'STRATO'],
];
const CDNS: Rule[] = [[/cloudflare/i, 'Cloudflare'], [/cloudfront/i, 'Amazon CloudFront'], [/fastly/i, 'Fastly'], [/akamai|edgekey|edgesuite/i, 'Akamai'], [/azureedge|azurefd/i, 'Azure Front Door'], [/bunny|b-cdn/i, 'Bunny CDN'], [/sucuri/i, 'Sucuri'], [/imperva|incapdns/i, 'Imperva']];
const PLATFORMS: Rule[] = [
  [/wixdns|wix\.com|parastorage|x-wix/i, 'Wix'], [/myshopify|shopify/i, 'Shopify'], [/squarespace/i, 'Squarespace'], [/wordpress\.com|wpcomstaging|automattic/i, 'WordPress.com'],
  [/vercel/i, 'Vercel'], [/netlify/i, 'Netlify'], [/github\.io|github/i, 'GitHub Pages'], [/webflow/i, 'Webflow'], [/hubspot/i, 'HubSpot CMS'],
  [/pages\.dev|workers\.dev/i, 'Cloudflare Pages'], [/herokuapp|heroku/i, 'Heroku'], [/firebaseapp|web\.app/i, 'Firebase Hosting'], [/jimdo/i, 'Jimdo'], [/weebly/i, 'Weebly'], [/ghost\.io/i, 'Ghost'],
];
const MAILS: Rule[] = [
  [/google\.com|googlemail/i, 'Google Workspace'], [/outlook\.com|protection\.outlook/i, 'Microsoft 365'], [/ovh/i, 'OVHcloud'], [/ionos|kundenserver|1and1/i, 'IONOS'],
  [/zoho/i, 'Zoho Mail'], [/protonmail|proton\.ch/i, 'Proton Mail'], [/gandi/i, 'Gandi'], [/infomaniak/i, 'Infomaniak'], [/o2switch/i, 'o2switch'], [/hostinger/i, 'Hostinger'],
  [/mx\.cloudflare\.net/i, 'Cloudflare Email Routing'], [/secureserver/i, 'GoDaddy'], [/orange|wanadoo/i, 'Orange'], [/free\.fr/i, 'Free'], [/mimecast/i, 'Mimecast'],
  [/pphosted|proofpoint/i, 'Proofpoint'], [/icloud/i, 'iCloud Mail'], [/yandex/i, 'Yandex Mail'], [/mailgun/i, 'Mailgun'], [/amazonaws|amazonses/i, 'Amazon SES'], [/lws/i, 'LWS'],
];
const DNSS: Rule[] = [
  [/cloudflare/i, 'Cloudflare'], [/ovh|anycast\.me/i, 'OVHcloud'], [/ui-dns|ionos/i, 'IONOS'], [/domaincontrol/i, 'GoDaddy'], [/awsdns/i, 'Amazon Route 53'],
  [/googledomains|ns-cloud|google/i, 'Google Cloud DNS'], [/azure-dns/i, 'Azure DNS'], [/gandi/i, 'Gandi'], [/o2switch/i, 'o2switch'], [/dns-parking|hostinger/i, 'Hostinger'],
  [/infomaniak/i, 'Infomaniak'], [/wixdns/i, 'Wix'], [/squarespacedns/i, 'Squarespace'], [/vercel-dns/i, 'Vercel'], [/nsone/i, 'NS1'], [/dnsimple/i, 'DNSimple'], [/lws/i, 'LWS'], [/hetzner/i, 'Hetzner'],
];

const zoneOf = (h: string) => { const p = h.split('.'); return p.slice(/\.(co|com|org|gouv|asso)\.[a-z]{2}$/.test(h) ? -3 : -2).join('.'); };

// Serveurs RDAP directs des registres français (rdap.org redirige parfois mal vers eux)
const RDAP_DIRECT: Record<string, string> = { fr: 'https://rdap.nic.fr', re: 'https://rdap.nic.fr', pm: 'https://rdap.nic.fr', yt: 'https://rdap.nic.fr', tf: 'https://rdap.nic.fr', wf: 'https://rdap.nic.fr' };

async function domainRdap(zone: string): Promise<{ registrar?: string; created?: string; expires?: string }> {
  const tld = zone.split('.').pop()!;
  for (const base of [RDAP_DIRECT[tld], 'https://rdap.org'].filter(Boolean)) {
    const res = await rdapDomain(`${base}/domain/${zone}`);
    if (res.registrar || res.created) return res;
  }
  return {};
}

async function rdapDomain(url: string) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/rdap+json, application/json', 'user-agent': 'Cyberalis/1.0 (+https://cyberalis.amn-conseil.fr/bot)' } });
    if (!r.ok) return {};
    const j: any = await r.json();
    const ev = (a: string) => j.events?.find((e: any) => e.eventAction === a)?.eventDate as string | undefined;
    const reg = (j.entities ?? []).find((e: any) => e.roles?.includes('registrar'));
    const name = reg?.vcardArray?.[1]?.find((v: any) => v[0] === 'fn')?.[3] ?? reg?.publicIds?.[0]?.identifier;
    return { registrar: name as string | undefined, created: ev('registration'), expires: ev('expiration') ?? ev('registrar expiration') };
  } catch { return {}; }
}

/** Détecte plateforme, CDN et serveur à partir des en-têtes HTTP de la page d'accueil. */
export function fromHeaders(h: Headers) {
  const all = [...h.entries()].map(([k, v]) => `${k}: ${v}`).join('\n');
  const cdn = h.get('cf-ray') ? 'Cloudflare' : h.get('x-amz-cf-id') ? 'Amazon CloudFront' : /fastly/i.test(h.get('x-served-by') ?? '') || h.get('x-fastly-request-id') ? 'Fastly'
    : h.get('x-akamai-transformed') || /akamai/i.test(h.get('server') ?? '') ? 'Akamai' : h.get('x-sucuri-id') ? 'Sucuri' : undefined;
  const platform = h.get('x-wix-request-id') ? 'Wix' : h.get('x-shopify-stage') || h.get('x-shopid') ? 'Shopify' : h.get('x-vercel-id') ? 'Vercel'
    : h.get('x-nf-request-id') ? 'Netlify' : h.get('x-github-request-id') ? 'GitHub Pages' : /squarespace/i.test(all) ? 'Squarespace' : /wp\.com|automattic/i.test(all) ? 'WordPress.com' : undefined;
  return { cdn, platform, server: h.get('server') ?? undefined };
}

export async function whoHosts(host: string): Promise<HostInfo> {
  const zone = zoneOf(host);
  const [a, cname, mx, ns, reg, page] = await Promise.all([
    doh(host, 'A').catch(() => null), doh(host, 'CNAME').catch(() => null), doh(zone, 'MX').catch(() => null), doh(zone, 'NS').catch(() => null),
    domainRdap(zone), fetch(`https://${host}/`, { redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'Cyberalis/1.0 (+https://cyberalis.amn-conseil.fr/bot)' } }).catch(() => null),
  ]);
  page?.body?.cancel();
  const ipList = [...new Set((a?.answers ?? []).filter((x) => x.type === 1 && !isPrivateIp(x.data)).map((x) => x.data))].slice(0, 4);
  const ips = await Promise.all(ipList.map(async (ip) => { const r = await rdap(ip); return { ip, org: r.org, country: r.country, provider: pick(HOSTERS, r.org) }; }));
  const cn = (a?.answers ?? []).concat(cname?.answers ?? []).filter((x) => x.type === 5).map((x) => x.data).join(' ');
  const hdr = page ? fromHeaders(page.headers) : { cdn: undefined, platform: undefined, server: undefined };
  const mxHosts = (mx?.answers ?? []).filter((x) => x.type === 15).map((x) => x.data.split(' ').pop()!.replace(/\.$/, '').toLowerCase());
  const nsHosts = (ns?.answers ?? []).filter((x) => x.type === 2).map((x) => x.data.replace(/\.$/, '').toLowerCase());
  const ipProvider = ips.find((x) => x.provider)?.provider ?? ips[0]?.org;
  const cdn = hdr.cdn ?? pick(CDNS, cn) ?? (ipProvider === 'Cloudflare' ? 'Cloudflare' : undefined);
  const platform = hdr.platform ?? pick(PLATFORMS, cn);
  return {
    host, zone, ips, cdn, platform, server: hdr.server,
    // Derrière un CDN, l'IP visible est celle du CDN : le vrai hébergeur reste masqué (sauf plateforme connue)
    hosting: platform ?? (cdn && ipProvider === cdn ? undefined : ipProvider),
    mail: pick(MAILS, mxHosts.join(' ')) ?? (mxHosts.length ? undefined : 'Aucun (pas d\'enregistrement MX)'), mailRaw: mxHosts.slice(0, 3).join(', '),
    dns: pick(DNSS, nsHosts.join(' ')), dnsRaw: nsHosts.slice(0, 3).join(', '),
    registrar: reg.registrar, created: reg.created, expires: reg.expires,
  };
}
