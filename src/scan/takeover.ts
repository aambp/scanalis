// Sous-domaines abandonnés : CNAME vers un service supprimé (prise de contrôle possible) ou vers un nom inexistant.
import { doh } from '../core/dns';
import type { Log } from './passive';

export type Takeover = { sub: string; cname: string; service?: string; kind: 'claimable' | 'dangling' };

// Services où un CNAME orphelin peut être réclamé par un tiers (empreintes publiques can-i-take-over-xyz)
const SERVICES: { name: string; host: RegExp; nx?: boolean; body?: RegExp }[] = [
  { name: 'GitHub Pages', host: /\.github\.io$/, body: /There isn't a GitHub Pages site here/i },
  { name: 'Heroku', host: /\.herokuapp\.com$|\.herokudns\.com$/, body: /No such app|herokucdn\.com\/error-pages\/no-such-app/i },
  { name: 'Amazon S3', host: /\.s3[.-][a-z0-9.-]*amazonaws\.com$|\.s3\.amazonaws\.com$/, body: /NoSuchBucket/ },
  { name: 'Azure', host: /\.(azurewebsites\.net|cloudapp\.net|cloudapp\.azure\.com|trafficmanager\.net|blob\.core\.windows\.net|azureedge\.net|azure-api\.net)$/, nx: true },
  { name: 'AWS Elastic Beanstalk', host: /\.elasticbeanstalk\.com$/, nx: true },
  { name: 'Shopify', host: /\.myshopify\.com$/, body: /Sorry, this shop is currently unavailable/i },
  { name: 'Fastly', host: /\.fastly\.net$/, body: /Fastly error: unknown domain/i },
  { name: 'Pantheon', host: /\.pantheonsite\.io$/, body: /404 error unknown site/i },
  { name: 'Tumblr', host: /domains\.tumblr\.com$/, body: /Whatever you were looking for doesn't currently exist at this address/i },
  { name: 'WordPress.com', host: /\.wordpress\.com$/, body: /Do you want to register .*\.wordpress\.com/i },
  { name: 'Surge.sh', host: /\.surge\.sh$/, body: /project not found/i },
  { name: 'Bitbucket', host: /\.bitbucket\.io$/, body: /Repository not found/i },
  { name: 'Ghost', host: /\.ghost\.io$/, body: /Domain error|Failed to resolve DNS path for this host/i },
  { name: 'Help Scout', host: /\.helpscoutdocs\.com$/, body: /No settings were found for this company/i },
  { name: 'Zendesk', host: /\.zendesk\.com$/, body: /Help Center Closed/i },
  { name: 'ReadMe', host: /\.readme\.io$/, body: /Project doesnt exist\.\.\. yet!/i },
  { name: 'Netlify', host: /\.netlify\.(app|com)$/, body: /Not Found - Request ID/i },
];

export async function findTakeovers(subs: string[], log: Log = () => {}): Promise<Takeover[]> {
  const out: Takeover[] = [];
  await Promise.all(subs.slice(0, 40).map(async (sub) => {
    const r = await doh(sub, 'CNAME').catch(() => null);
    const cname = r?.answers.find((a) => a.type === 5)?.data.replace(/\.$/, '').toLowerCase();
    if (!cname) return;
    const svc = SERVICES.find((s) => s.host.test(cname));
    const target = await doh(cname, 'A').catch(() => null);
    const nx = target?.status === 3;
    if (svc && (svc.nx ? nx : false)) { out.push({ sub, cname, service: svc.name, kind: 'claimable' }); return; }
    if (svc?.body && !nx) {
      const body = await fetch(`https://${sub}/`, { signal: AbortSignal.timeout(7000), redirect: 'follow' }).then((x) => x.text()).catch(() =>
        fetch(`http://${sub}/`, { signal: AbortSignal.timeout(7000) }).then((x) => x.text()).catch(() => ''));
      if (svc.body.test(body.slice(0, 20000))) { out.push({ sub, cname, service: svc.name, kind: 'claimable' }); return; }
    }
    if (nx) out.push({ sub, cname, service: svc?.name, kind: svc ? 'claimable' : 'dangling' });
  }));
  for (const t of out) log('TAKEOVER', `${t.sub} → ${t.cname}${t.service ? ` (${t.service})` : ''} : ${t.kind === 'claimable' ? 'service supprimé, réclamable' : 'cible inexistante'}`, t.kind === 'claimable' ? 'bad' : 'warn');
  return out;
}
