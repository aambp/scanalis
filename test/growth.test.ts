import { describe, expect, it } from 'vitest';
import { cmpVersion, detectTech, wpPlugins } from '../src/scan/cms';
import { privacyChecks } from '../src/scan/privacy';

describe('CMS', () => {
  const wp = '<meta name="generator" content="WordPress 6.2.1"><link href="/wp-content/plugins/contact-form-7/style.css?ver=5.7.4"><script src="/wp-content/plugins/elementor/a.js?ver=3.1"></script>';
  it('détecte WordPress, PHP, nginx', () => {
    const t = detectTech(wp, new Headers({ 'x-powered-by': 'PHP/7.4.33', server: 'nginx/1.18.0' }));
    expect(t).toEqual([{ name: 'WordPress', version: '6.2.1' }, { name: 'PHP', version: '7.4.33' }, { name: 'Nginx', version: '1.18.0' }]);
  });
  it('extrait les extensions', () => expect(wpPlugins(wp)).toEqual([{ slug: 'contact-form-7', version: '5.7.4' }, { slug: 'elementor', version: '3.1' }]));
  it('compare les versions', () => { expect(cmpVersion('6.2.1', '6.7')).toBe(-1); expect(cmpVersion('8.3', '8.1')).toBe(1); expect(cmpVersion('1.0', '1')).toBe(0); });
});

describe('RGPD', () => {
  const byId = (cs: any[], id: string) => cs.find((c) => c.id === id).status;
  it('GA sans bandeau = fail', () => expect(byId(privacyChecks('<script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>', []), 'trackers')).toBe('fail'));
  it('GA + tarteaucitron = pass', () => expect(byId(privacyChecks('<script src="/tarteaucitron.js"></script><script src="https://www.googletagmanager.com/gtag/js"></script>', []), 'trackers')).toBe('pass'));
  it('cookie _ga posé d\'office = fail', () => expect(byId(privacyChecks('', ['_ga=GA1.1; Path=/']), 'precookies')).toBe('fail'));
  it('mentions légales trouvées', () => expect(byId(privacyChecks('<a href="/ml">Mentions légales</a>', []), 'policy')).toBe('pass'));
});
