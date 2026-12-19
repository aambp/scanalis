import { describe, expect, it } from 'vitest';
import { analyzeCookies, analyzeDmarc, analyzeHeaders, analyzeMixedContent, analyzeSpf } from '../src/scan/analyze';
import { grade } from '../src/scan/grade';
import { isPrivateIp, normalizeHost } from '../src/core/guard';
import { verifyStripeSignature } from '../src/core/stripe';

const byId = (cs: any[], id: string) => cs.find((c) => c.id === id);

describe('en-têtes', () => {
  it('site nu : échecs attendus', () => {
    const cs = analyzeHeaders(new Headers({ server: 'Apache/2.4.41', 'x-powered-by': 'PHP/7.4' }));
    expect(byId(cs, 'hsts').status).toBe('fail');
    expect(byId(cs, 'csp').status).toBe('fail');
    expect(byId(cs, 'clickjacking').status).toBe('fail');
    expect(byId(cs, 'disclosure').status).toBe('warn');
  });
  it('site durci : conforme', () => {
    const cs = analyzeHeaders(new Headers({
      'strict-transport-security': 'max-age=63072000; includeSubDomains',
      'content-security-policy': "default-src 'self'; script-src 'self' 'nonce-abc' 'unsafe-inline'; frame-ancestors 'none'",
      'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=()', server: 'cloudflare',
    }));
    expect(cs.every((c) => c.status === 'pass')).toBe(true);
  });
  it('CSP unsafe-inline sans nonce = warn', () => {
    expect(byId(analyzeHeaders(new Headers({ 'content-security-policy': "script-src 'self' 'unsafe-inline'" })), 'csp').status).toBe('warn');
  });
  it('CORS * + credentials = fail', () => {
    expect(byId(analyzeHeaders(new Headers({ 'access-control-allow-origin': '*', 'access-control-allow-credentials': 'true' })), 'cors').status).toBe('fail');
  });
});

describe('cookies / contenu / DNS', () => {
  it('cookie sans Secure = fail', () => expect(analyzeCookies(['sid=1; HttpOnly; SameSite=Lax']).status).toBe('fail'));
  it('cookie sans HttpOnly = warn', () => expect(analyzeCookies(['sid=1; Secure; SameSite=Lax']).status).toBe('warn'));
  it('contenu mixte', () => expect(analyzeMixedContent('<script src="http://x.com/a.js"></script>').status).toBe('fail'));
  it('SPF +all = fail', () => expect(analyzeSpf(['v=spf1 +all']).status).toBe('fail'));
  it('DMARC p=none = warn', () => expect(analyzeDmarc(['v=DMARC1; p=none'], 'x.fr').status).toBe('warn'));
});

describe('note', () => {
  it('sans HTTPS = F', () => expect(grade([{ id: 'https', category: 'https', title: '', status: 'fail', weight: 30, detail: '' }]).grade).toBe('F'));
  it('tout conforme = A/100', () => expect(grade([{ id: 'x', category: 'dns', title: '', status: 'pass', weight: 5, detail: '' }])).toEqual({ score: 100, grade: 'A' }));
});

describe('garde SSRF', () => {
  it.each([['https://Mon-Site.fr/page', 'mon-site.fr'], ['exemple.com', 'exemple.com'], ['http://localhost', null], ['127.0.0.1', null], ['srv.local', null], ['a.fr:8080', null]])(
    '%s', (i, o) => expect(normalizeHost(i)).toBe(o));
  it('IP privées', () => {
    expect(isPrivateIp('10.1.2.3')).toBe(true); expect(isPrivateIp('192.168.1.1')).toBe(true); expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });
});

describe('Stripe', () => {
  it('signature valide / invalide', async () => {
    const secret = 'whsec_test', payload = '{"id":"evt_1"}', t = Math.floor(Date.now() / 1000);
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    expect(await verifyStripeSignature(secret, payload, `t=${t},v1=${sig}`)).toBe(true);
    expect(await verifyStripeSignature(secret, payload + 'x', `t=${t},v1=${sig}`)).toBe(false);
    expect(await verifyStripeSignature(secret, payload, `t=${t - 1000},v1=${sig}`)).toBe(false);
  });
});
