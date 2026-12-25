import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectJsLibs, jsLibsCheck, cmpVersion } from '../src/scan/jslibs';
import { permutations, lookalikeCheck } from '../src/addons/lookalike';
import { payloadFor, platformOf } from '../src/core/notify';
import { diffResults } from '../src/watch/diff';
import { buildConfig } from '../src/addons/hardening';
import { evaluateNis2 } from '../src/addons/nis2';
import { dohWire, reputationCheck } from '../src/scan/reputation';
import { findTakeovers } from '../src/scan/takeover';
import type { ScanResult } from '../src/scan/types';

const res = (checks: any[], extra: Partial<ScanResult> = {}): ScanResult => ({ hostname: 'exemple.fr', checks, score: 80, grade: 'B', durationMs: 1, ...extra });

describe('bibliothèques JavaScript', () => {
  it('repère jQuery vulnérable (WordPress ?ver=, CDN) et Bootstrap obsolète', () => {
    const libs = detectJsLibs(`<script src="/wp-includes/js/jquery/jquery.min.js?ver=1.12.4"></script>
      <script src="https://cdn.jsdelivr.net/npm/bootstrap@4.6.2/dist/js/bootstrap.min.js"></script><script src="/js/app.js"></script>`);
    expect(libs.map((l) => `${l.name} ${l.version}`)).toEqual(['jQuery 1.12.4', 'Bootstrap 4.6.2']);
    expect(libs[0].issues).toContain('CVE-2020-11022 / CVE-2020-11023');
    expect(libs[1]).toMatchObject({ issues: [], eol: true });
    expect(jsLibsCheck(libs)?.status).toBe('fail');
  });
  it('ignore jQuery Migrate et valide une version à jour', () => {
    const libs = detectJsLibs('<script src="/wp-includes/js/jquery/jquery-migrate.min.js?ver=3.4.1"></script><script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>');
    expect(libs).toHaveLength(1);
    expect(jsLibsCheck(libs)?.status).toBe('pass');
    expect(cmpVersion('3.10.0', '3.9.9')).toBeGreaterThan(0);
  });
});

describe('domaines sosies', () => {
  it('génère des variantes plausibles sans le domaine d\'origine', () => {
    const p = permutations('amn-conseil.fr').map((x) => x.domain);
    expect(p).not.toContain('amn-conseil.fr');
    for (const d of ['amn-conseil.com', 'amnconseil.fr', 'amn-conseii.fr', 'amn-c0nseil.fr', 'amn-conseil-login.fr']) expect(p).toContain(d);
    expect(p.every((d) => /^[a-z0-9-]+\.[a-z]+$/.test(d))).toBe(true);
  });
  it('alerte si un sosie tiers reçoit des e-mails', () => {
    const c = lookalikeCheck({ tested: 100, generatedAt: 0, items: [
      { domain: 'amnconseil.fr', kind: 'Tiret retiré', ips: ['1.2.3.4'], mx: true, web: true, sameIp: false },
      { domain: 'amn-conseil.com', kind: 'Autre extension', ips: ['9.9.9.9'], mx: true, web: true, sameIp: true },
    ] });
    expect(c.status).toBe('fail');
    expect(c.detail).toContain('amnconseil.fr');
    expect(c.detail).not.toContain('amn-conseil.com');
  });
});

describe('notifications', () => {
  it('adapte le message à chaque plateforme', () => {
    const a = { title: 'Alerte', lines: ['Note B → D'], link: 'https://x.fr/r' };
    expect(platformOf('https://hooks.slack.com/services/T/B/X')).toBe('slack');
    expect(platformOf('https://discord.com/api/webhooks/1/abc')).toBe('discord');
    expect(platformOf('https://prod-01.westeurope.logic.azure.com/workflows/x')).toBe('teams');
    expect((payloadFor('slack', a) as any).blocks[0].text.text).toBe('Alerte');
    expect((payloadFor('discord', a) as any).embeds[0].url).toBe('https://x.fr/r');
    expect((payloadFor('teams', a) as any).attachments[0].content.type).toBe('AdaptiveCard');
    expect((payloadFor('generic', a) as any).text).toContain('Note B → D');
  });
});

describe('comparaison entre deux analyses', () => {
  it('liste dégradations, améliorations, ports et technologies', () => {
    const prev = res([{ id: 'hsts', title: 'HSTS', status: 'pass' }, { id: 'csp', title: 'CSP', status: 'fail' }], { tech: [{ name: 'WordPress', version: '6.4' }], watch: { ports: { '1.2.3.4': [80, 443] } } });
    const cur = res([{ id: 'hsts', title: 'HSTS', status: 'fail' }, { id: 'csp', title: 'CSP', status: 'pass' }, { id: 'reputation', title: 'Réputation', status: 'fail' }],
      { score: 60, tech: [{ name: 'WordPress', version: '6.5' }, { name: 'PHP', version: '7.4' }], watch: { ports: { '1.2.3.4': [80, 443, 3306] } } });
    const d = diffResults(prev, cur);
    expect(d.worse).toEqual(expect.arrayContaining(['HSTS : conforme → critique', 'Nouveau point critique : Réputation', 'Nouvelle technologie détectée : PHP 7.4', 'Nouveau(x) port(s) ouvert(s) sur 1.2.3.4 : 3306']));
    expect(d.better).toEqual(expect.arrayContaining(['CSP : critique → conforme', 'WordPress mis à jour : 6.4 → 6.5']));
    expect(d.scoreDelta).toBe(-20);
  });
});

describe('configuration prête à coller', () => {
  it('construit la CSP à partir des ressources de la page', () => {
    const cfg = buildConfig('exemple.fr', `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?x"><script src="https://www.googletagmanager.com/gtag/js"></script>
      <script>gtag('js')</script><script type="application/ld+json">{}</script><img src="//cdn.exemple.com/a.png"><iframe src="https://www.youtube.com/embed/x"></iframe><script src="/app.js"></script>`);
    expect(cfg.csp).toContain("script-src 'self' 'unsafe-inline' https://www.googletagmanager.com");
    expect(cfg.csp).toContain('font-src \'self\' data: https://fonts.gstatic.com');
    expect(cfg.csp).toContain('img-src \'self\' data: https://cdn.exemple.com');
    expect(cfg.csp).toContain('frame-src https://www.youtube.com');
    expect(cfg.csp).toContain('connect-src \'self\' https://*.google-analytics.com');
    expect(cfg.inline.scripts).toBe(1);
    expect(cfg.blocks.find((b) => b.id === 'nginx')!.code).toContain('add_header Content-Security-Policy-Report-Only');
    expect(cfg.securityTxt).toMatch(/^Contact: mailto:security@exemple\.fr/);
  });
});

describe('checklist NIS2', () => {
  it('prend le pire statut des contrôles liés et marque le reste à compléter', () => {
    const rows = evaluateNis2(res([{ id: 'https', status: 'pass' }, { id: 'hsts', status: 'fail' }, { id: 'ports-open', status: 'warn' }]), false);
    expect(rows.find((r) => r.ref === 'h')!.status).toBe('fail');
    expect(rows.find((r) => r.ref === 'i')!.status).toBe('warn');
    expect(rows.find((r) => r.ref === 'c')!.status).toBe('todo');
    expect(rows.find((r) => r.ref === 'f')!.status).toBe('warn');
  });
});

// Réponse DNS binaire minimale : en-tête + question + réponses A
function dnsMsg(rcode: number, ips: string[]) {
  const q = [3, 120, 121, 122, 2, 102, 114, 0, 0, 1, 0, 1];
  const ans = ips.flatMap((ip) => [0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, ...ip.split('.').map(Number)]);
  return new Uint8Array([0, 0, 0x81, 0x80 | rcode, 0, 1, 0, ips.length, 0, 0, 0, 0, ...q, ...ans]);
}

describe('réputation', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('lit les réponses DNS binaires', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(dnsMsg(0, ['0.0.0.0', '1.2.3.4']))));
    expect(await dohWire('https://x/dns-query', 'xyz.fr')).toEqual({ rcode: 0, ips: ['0.0.0.0', '1.2.3.4'] });
  });
  it('signale un domaine bloqué', () => {
    expect(reputationCheck({ listed: ['Quad9 : domaine bloqué'], checked: ['Quad9'] })?.status).toBe('fail');
    expect(reputationCheck({ listed: [], checked: [] })).toBeNull();
  });
});

describe('sous-domaines abandonnés', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('détecte un CNAME GitHub Pages orphelin et une cible inexistante', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      const url = new URL(u);
      if (url.hostname === 'cloudflare-dns.com') {
        const n = url.searchParams.get('name')!, t = url.searchParams.get('type');
        if (t === 'CNAME' && n === 'docs.exemple.fr') return Response.json({ Status: 0, Answer: [{ type: 5, data: 'exemple.github.io.' }] });
        if (t === 'CNAME' && n === 'old.exemple.fr') return Response.json({ Status: 0, Answer: [{ type: 5, data: 'ancien-prestataire.net.' }] });
        if (t === 'A' && n === 'ancien-prestataire.net') return Response.json({ Status: 3 });
        return Response.json({ Status: 0, Answer: [{ type: 1, data: '185.199.108.153' }] });
      }
      if (url.hostname === 'docs.exemple.fr') return new Response('<h1>404</h1> There isn\'t a GitHub Pages site here.');
      return new Response('ok');
    }));
    const t = await findTakeovers(['docs.exemple.fr', 'old.exemple.fr', 'www.exemple.fr']);
    expect(t).toEqual(expect.arrayContaining([
      { sub: 'docs.exemple.fr', cname: 'exemple.github.io', service: 'GitHub Pages', kind: 'claimable' },
      { sub: 'old.exemple.fr', cname: 'ancien-prestataire.net', service: undefined, kind: 'dangling' },
    ]));
    expect(t).toHaveLength(2);
  });
});

import { freeAnswer } from '../src/addons/izem-faq';
describe('Izem : réponses gratuites sans IA', () => {
  const env: any = { FREE_CREDITS: '3' };
  it('répond depuis la FAQ et les guides', () => {
    expect(freeAnswer(env, 'Combien coûte une analyse ?')).toContain('crédits offerts');
    expect(freeAnswer(env, 'Les crédits expirent-ils ?')).toContain('n\'expirent jamais');
    expect(freeAnswer(env, 'C\'est quoi une CSP ?')).toContain('[[go:/aide/content-security-policy');
    expect(freeAnswer(env, 'Comment activer HSTS sur nginx ?')).toContain('add_header Strict-Transport-Security');
  });
  it('répond depuis le rapport affiché', () => {
    const r: any = { hostname: 'x.fr', grade: 'D', score: 60, checks: [{ id: 'csp', title: 'CSP', status: 'fail', weight: 10, detail: 'Aucune CSP.' }, { id: 'hsts', title: 'HSTS', status: 'pass', weight: 8, detail: '' }] };
    const a = freeAnswer(env, 'Par quoi commencer ?', { r, scanId: 'abc' })!;
    expect(a).toContain('1. **CSP**');
    expect(a).toContain('[[go:/scan/abc/durcir');
  });
  it('laisse à l\'IA les questions hors base', () => {
    expect(freeAnswer(env, 'Mon hébergeur refuse de modifier la configuration, quelles alternatives pour un site Wix ?')).toBeNull();
  });
});

import { isDue, probe } from '../src/watch/uptime';
import { normalizeMonitorUrl } from '../src/routes/uptime';
describe('disponibilité', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('valide les URL surveillées', () => {
    expect(normalizeMonitorUrl('monsite.fr/sante?x=1')).toBe('https://monsite.fr/sante?x=1');
    expect(normalizeMonitorUrl('http://api.monsite.fr')).toBe('http://api.monsite.fr/');
    for (const bad of ['http://localhost', 'https://192.168.1.10', 'https://user:pw@monsite.fr', 'https://monsite.fr:8080']) expect(normalizeMonitorUrl(bad)).toBeNull();
  });
  it('répartit les contrôles toutes les 5 minutes', () => {
    const hits = Array.from({ length: 10 }, (_, m) => isDue('abc', 5, m)).filter(Boolean).length;
    expect(hits).toBe(2);
    expect(isDue('abc', 1, 7)).toBe(true);
  });
  it('détecte erreur HTTP, mot-clé absent et succès', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => u.includes('ko') ? new Response('err', { status: 503 }) : new Response('<h1>Boutique</h1>')));
    expect(await probe('https://ko.fr/')).toMatchObject({ ok: false, code: 503, reason: 'Erreur HTTP 503' });
    expect((await probe('https://ok.fr/', 'Panier')).ok).toBe(false);
    expect(await probe('https://ok.fr/', 'Boutique')).toMatchObject({ ok: true, code: 200 });
  });
});

import { whoHosts } from '../src/addons/hostinfo';
describe('qui héberge ce site', () => {
  afterEach(() => vi.unstubAllGlobals());
  const setup = (o: { a: string; cname?: string; org: string; mx: string; ns: string; headers?: Record<string, string> }) => vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const url = new URL(u);
    if (url.hostname === 'cloudflare-dns.com') {
      const t = url.searchParams.get('type');
      const A: Record<string, any[]> = { A: [...(o.cname ? [{ type: 5, data: o.cname + '.' }] : []), { type: 1, data: o.a }], CNAME: o.cname ? [{ type: 5, data: o.cname + '.' }] : [], MX: [{ type: 15, data: '10 ' + o.mx + '.' }], NS: [{ type: 2, data: o.ns + '.' }] };
      return Response.json({ Status: 0, Answer: A[t!] ?? [] });
    }
    if (url.pathname.startsWith('/ip/')) return Response.json({ country: 'FR', name: o.org, entities: [] });
    if (url.pathname.startsWith('/domain/')) return Response.json({ events: [{ eventAction: 'registration', eventDate: '2019-03-01T00:00:00Z' }, { eventAction: 'expiration', eventDate: '2027-03-01T00:00:00Z' }], entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'OVH SAS']]] }] });
    return new Response('ok', { headers: o.headers ?? {} });
  }));
  it('site OVH avec Google Workspace', async () => {
    setup({ a: '51.91.1.1', org: 'OVH SAS', mx: 'aspmx.l.google.com', ns: 'dns200.anycast.me' });
    const i = await whoHosts('www.boutique.fr');
    expect(i).toMatchObject({ zone: 'boutique.fr', hosting: 'OVHcloud', mail: 'Google Workspace', dns: 'OVHcloud', registrar: 'OVH SAS', cdn: undefined });
  });
  it('site derrière Cloudflare : hébergeur masqué', async () => {
    setup({ a: '104.21.1.1', org: 'CLOUDFLARENET', mx: 'mx1.mail.ovh.net', ns: 'ada.ns.cloudflare.com', headers: { 'cf-ray': 'x', server: 'cloudflare' } });
    const i = await whoHosts('exemple.fr');
    expect(i.cdn).toBe('Cloudflare');
    expect(i.hosting).toBeUndefined();
    expect(i.mail).toBe('OVHcloud');
  });
  it('site Wix', async () => {
    setup({ a: '185.230.63.1', cname: 'cdn1.wixdns.net', org: 'Wix.com Ltd.', mx: 'mx.zoho.eu', ns: 'ns1.wixdns.net' });
    const i = await whoHosts('www.atelier.fr');
    expect(i).toMatchObject({ platform: 'Wix', hosting: 'Wix', mail: 'Zoho Mail', dns: 'Wix' });
  });
});

import { breachesForEmail, pwnedRange } from '../src/addons/leaks';
describe('fuites de données', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('sans clé HIBP : XposedOrNot (gratuit)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      expect(u).toContain('api.xposedornot.com/v1/breach-analytics');
      return Response.json({ ExposedBreaches: { breaches_details: [{ breach: 'Canva', domain: 'canva.com', xposed_date: '2019', xposed_records: 137272116, xposed_data: 'Email addresses;Names;Passwords' }] } });
    }));
    const r = await breachesForEmail({} as any, 'a@b.fr');
    expect(r).toMatchObject({ ok: true, source: 'XposedOrNot', breaches: [{ name: 'Canva', date: '2019', count: 137272116, classes: ['Email addresses', 'Names', 'Passwords'] }] });
  });
  it('XposedOrNot sans fuite : liste vide', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ExposedBreaches: null, BreachesSummary: null })));
    expect(await breachesForEmail({} as any, 'a@b.fr')).toEqual({ ok: true, breaches: [], source: 'XposedOrNot' });
  });
  it('lit et trie les fuites, 404 = aucune fuite', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => u.includes('vide') ? new Response('', { status: 404 }) : Response.json([
      { Name: 'Old', Title: 'Old', Domain: 'old.com', BreachDate: '2012-01-01', PwnCount: 10, DataClasses: ['Email addresses'] },
      { Name: 'Canva', Title: 'Canva', Domain: 'canva.com', BreachDate: '2019-05-24', PwnCount: 137e6, DataClasses: ['Email addresses', 'Passwords'], IsVerified: true }])));
    const r = await breachesForEmail({ HIBP_API_KEY: 'k' } as any, 'moi@x.fr');
    expect(r.ok && r.breaches.map((b) => b.name)).toEqual(['Canva', 'Old']);
    expect(await breachesForEmail({ HIBP_API_KEY: 'k' } as any, 'vide@x.fr')).toEqual({ ok: true, breaches: [], source: 'Have I Been Pwned' });
  });
  it('refuse un préfixe de mot de passe invalide', async () => {
    expect(await pwnedRange('ZZZ')).toBeNull();
    expect(await pwnedRange('5BAA61E4')).toBeNull();
  });
});
