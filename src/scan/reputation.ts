// Réputation du domaine : résolveurs filtrants (Cloudflare 1.1.1.2, Quad9) et, si une clé est fournie, Google Safe Browsing.
import type { Check } from './types';

/** Requête DNS au format binaire (RFC 8484) : renvoie le code réponse et les IPv4 obtenues. */
export async function dohWire(endpoint: string, name: string): Promise<{ rcode: number; ips: string[] }> {
  const q = [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]; // id 0, RD, 1 question
  for (const l of name.split('.')) { q.push(l.length, ...[...l].map((c) => c.charCodeAt(0))); }
  q.push(0, 0, 1, 0, 1); // A, IN
  const b64 = btoa(String.fromCharCode(...q)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const r = await fetch(`${endpoint}?dns=${b64}`, { headers: { accept: 'application/dns-message' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`doh ${r.status}`);
  const m = new Uint8Array(await r.arrayBuffer());
  const rcode = m[3] & 15, an = (m[6] << 8) | m[7];
  let i = 12;
  const skipName = () => { while (i < m.length) { const l = m[i]; if (l === 0) { i++; return; } if ((l & 0xc0) === 0xc0) { i += 2; return; } i += l + 1; } };
  skipName(); i += 4;
  const ips: string[] = [];
  for (let k = 0; k < an && i < m.length; k++) {
    skipName();
    const type = (m[i] << 8) | m[i + 1], len = (m[i + 8] << 8) | m[i + 9];
    i += 10;
    if (type === 1 && len === 4) ips.push([...m.slice(i, i + 4)].join('.'));
    i += len;
  }
  return { rcode, ips };
}

export type Reputation = { listed: string[]; checked: string[] };

export async function reputation(host: string, gsbKey?: string): Promise<Reputation> {
  const checked: string[] = [], listed: string[] = [];
  const base = await dohWire('https://cloudflare-dns.com/dns-query', host).catch(() => null);
  if (!base || base.rcode !== 0 || !base.ips.length) return { listed, checked };
  const [cf, q9, gsb] = await Promise.all([
    dohWire('https://security.cloudflare-dns.com/dns-query', host).catch(() => null),
    dohWire('https://dns.quad9.net/dns-query', host).catch(() => null),
    gsbKey ? fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(gsbKey)}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ client: { clientId: 'cyberalis', clientVersion: '1.0' }, threatInfo: {
        threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE'], platformTypes: ['ANY_PLATFORM'], threatEntryTypes: ['URL'],
        threatEntries: [{ url: `https://${host}/` }, { url: `http://${host}/` }] } }),
    }).then(async (r) => (r.ok ? ((await r.json()) as any).matches?.length > 0 : null)).catch(() => null) : Promise.resolve(null),
  ]);
  if (cf) { checked.push('Cloudflare (1.1.1.2)'); if (cf.ips.includes('0.0.0.0')) listed.push('Cloudflare : logiciel malveillant'); }
  if (q9) { checked.push('Quad9'); if (q9.rcode === 3) listed.push('Quad9 : domaine bloqué'); }
  if (gsb !== null) { checked.push('Google Safe Browsing'); if (gsb) listed.push('Google Safe Browsing : site dangereux'); }
  return { listed, checked };
}

export function reputationCheck(r: Reputation): Check | null {
  if (!r.checked.length) return null;
  return {
    id: 'reputation', category: 'exposure', title: 'Réputation (listes de blocage)', weight: 25,
    status: r.listed.length ? 'fail' : 'pass',
    detail: r.listed.length ? `Le site est bloqué par : ${r.listed.join(' · ')}. Les visiteurs et les e-mails liés au domaine peuvent être bloqués : signe fréquent de piratage.`
      : `Aucune liste de blocage ne signale ce domaine (${r.checked.join(', ')}).`,
    fix: r.listed.length ? 'Rechercher du code injecté (fichiers modifiés récemment, comptes admin inconnus), nettoyer, changer tous les mots de passe, puis demander le réexamen : Google Search Console (Problèmes de sécurité), https://radar.cloudflare.com/domains/feedback, https://quad9.net/support/contact' : undefined,
  };
}
