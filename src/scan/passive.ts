import { doh, txtValues } from '../core/dns';
import { isPrivateIp } from '../core/guard';
import { analyzeCookies, analyzeDmarc, analyzeHeaders, analyzeMixedContent, analyzeSecurityTxt, analyzeSpf, certCheck } from './analyze';
import { grade } from './grade';
import { cmsChecks, detectTech, type Tech } from './cms';
import { privacyChecks } from './privacy';
import { detectJsLibs, jsLibsCheck } from './jslibs';
import { reputation, reputationCheck } from './reputation';
import type { Check, ScanResult } from './types';

const UA = 'Cyberalis/1.0 (+https://cyberalis.amn-conseil.fr/bot)';
const T = (ms: number) => AbortSignal.timeout(ms);

export type Log = (tag: string, msg: string, level?: 'ok' | 'warn' | 'bad' | 'dim') => void;
const noop: Log = () => {};

async function assertPublic(host: string, log: Log = noop) {
  const [a, aaaa] = await Promise.all([doh(host, 'A'), doh(host, 'AAAA')]);
  const ips = [...a.answers, ...aaaa.answers].filter((x) => x.type === 1 || x.type === 28).map((x) => x.data);
  if (!ips.length) throw new ScanError('Le domaine ne résout vers aucune adresse IP.');
  if (ips.some(isPrivateIp)) throw new ScanError('Le domaine pointe vers une adresse privée ou réservée.');
  log('DNS', `${host} → ${ips.slice(0, 4).join(', ')}${ips.length > 4 ? ` (+${ips.length - 4})` : ''}`, 'ok');
}

export class ScanError extends Error {}

async function fetchFollow(url: string, maxHops = 5, log: Log = noop) {
  let cur = url;
  for (let i = 0; i <= maxHops; i++) {
    const host = new URL(cur).hostname;
    if (i) await assertPublic(host, log);
    const t = Date.now();
    const r = await fetch(cur, { redirect: 'manual', headers: { 'user-agent': UA }, signal: T(10000) });
    log('HTTP', `GET ${cur} → ${r.status} ${r.statusText || ''} (${Date.now() - t} ms)`, r.status < 400 ? 'ok' : 'warn');
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) {
      cur = new URL(loc, cur).toString();
      if (!cur.startsWith('http')) throw new ScanError('Redirection invalide.');
      continue;
    }
    return { res: r, url: cur };
  }
  throw new ScanError('Trop de redirections.');
}

/** Page d'accueil (après redirections) pour les outils qui ont besoin du HTML : générateur de configuration. */
export async function fetchHome(host: string) {
  await assertPublic(host);
  const { res, url } = await fetchFollow(`https://${host}/`);
  const html = (res.headers.get('content-type') ?? '').includes('html') ? (await res.text()).slice(0, 500_000) : '';
  return { url, headers: res.headers, html };
}

const parentZone = (h: string) => h.split('.').slice(-2).join('.');

async function certDays(host: string): Promise<{ days: number | null; source: string }> {
  try {
    const r = await fetch(`https://crt.sh/?q=${encodeURIComponent(host)}&output=json&exclude=expired`, { signal: T(9000), headers: { 'user-agent': UA } });
    if (!r.ok) return { days: null, source: '' };
    const list = (await r.json()) as { name_value: string; not_before: string; not_after: string }[];
    const parent = host.split('.').slice(1).join('.');
    const match = list.filter((c) => c.name_value.split('\n').some((n) => n === host || n === `*.${parent}`));
    if (!match.length) return { days: null, source: '' };
    match.sort((a, b) => b.not_before.localeCompare(a.not_before));
    const days = Math.floor((Date.parse(match[0].not_after + 'Z') - Date.now()) / 86400000);
    return { days, source: 'dernier certificat publié dans les journaux CT' };
  } catch {
    return { days: null, source: '' };
  }
}

export async function passiveScan(hostname: string, log: Log = noop, opts: { gsbKey?: string } = {}): Promise<ScanResult> {
  const t0 = Date.now();
  log('INIT', `cible ${hostname} · analyse passive · user-agent ${UA}`, 'dim');
  await assertPublic(hostname, log);
  const checks: Check[] = [];

  // HTTPS + page finale
  let finalUrl: string | undefined;
  let headers: Headers | null = null;
  let html = '';
  try {
    log('TLS', `poignée de main TLS sur ${hostname}:443…`, 'dim');
    const { res, url } = await fetchFollow(`https://${hostname}/`, 5, log);
    finalUrl = url;
    headers = res.headers;
    if ((res.headers.get('content-type') ?? '').includes('html')) html = (await res.text()).slice(0, 500_000);
    log('HTTP', `page finale ${url} · ${(html.length / 1024).toFixed(1)} Ko · ${[...res.headers.keys()].length} en-têtes`, 'dim');
    if (res.status >= 500) throw new ScanError(`Le serveur répond en erreur (${res.status}) : analyse impossible pour l'instant.`);
    const finalHttps = url.startsWith('https://');
    checks.push({
      id: 'https', category: 'https', title: 'HTTPS disponible', weight: 30,
      status: finalHttps ? 'pass' : 'fail',
      detail: finalHttps ? `Site servi en HTTPS (${res.status}).` : 'La version HTTPS redirige vers HTTP.',
    });
  } catch (e) {
    if (e instanceof ScanError) throw e;
    checks.push({
      id: 'https', category: 'https', title: 'HTTPS disponible', weight: 30, status: 'fail',
      detail: 'Connexion HTTPS impossible (certificat invalide, absent ou serveur injoignable en 443).',
      fix: 'Installer un certificat valide (Let\'s Encrypt : certbot --nginx -d ' + hostname + ').',
    });
  }

  // Redirection HTTP -> HTTPS
  log('HTTP', `test du port 80 : http://${hostname}/`, 'dim');
  try {
    const r = await fetch(`http://${hostname}/`, { redirect: 'manual', headers: { 'user-agent': UA }, signal: T(8000) });
    const loc = r.headers.get('location') ?? '';
    const ok = r.status >= 300 && r.status < 400 && loc.startsWith('https://');
    const behindCf = /cloudflare/i.test(r.headers.get('server') ?? '') || r.headers.has('cf-ray')
      || /cloudflare/i.test(headers?.get('server') ?? '');
    // 520-527 / 530 : erreur entre Cloudflare et l'origine (ou requête Worker -> même zone), pas une absence de redirection
    const cfEdgeError = (r.status >= 520 && r.status <= 527) || r.status === 530;
    if (!ok && cfEdgeError) {
      checks.push({
        id: 'redirect', category: 'https', title: 'Redirection HTTP → HTTPS', weight: 10, status: 'info',
        detail: `Test non concluant : erreur Cloudflare ${r.status} sur le port 80. Vérifier « Always Use HTTPS » (SSL/TLS → Edge Certificates).`,
      });
    } else {
      // HSTS long déjà en place : seuls les tout premiers visiteurs restent exposés
      const hstsAge = Number(/max-age=(\d+)/i.exec(headers?.get('strict-transport-security') ?? '')?.[1] ?? 0);
      checks.push({
        id: 'redirect', category: 'https', title: 'Redirection HTTP → HTTPS', weight: 10,
        status: ok ? 'pass' : hstsAge >= 15552000 ? 'warn' : 'fail',
        detail: ok ? `HTTP redirige vers ${loc.slice(0, 80)}` : `HTTP ne redirige pas vers HTTPS (statut ${r.status})${hstsAge >= 15552000 ? ' ; HSTS limite le risque à la toute première visite' : ''}.`,
        fix: ok ? undefined : behindCf
          ? '# Cloudflare\nSSL/TLS → Edge Certificates → Always Use HTTPS : On'
          : '# nginx\nserver { listen 80; server_name ' + hostname + '; return 301 https://$host$request_uri; }',
      });
    }
  } catch {
    checks.push({ id: 'redirect', category: 'https', title: 'Redirection HTTP → HTTPS', weight: 10, status: 'info', detail: 'Port 80 fermé ou injoignable (acceptable si HSTS est en place).' });
  }

  let tech: Tech[] = [];
  if (headers) {
    const cookies = headers.getSetCookie?.() ?? [];
    checks.push(...analyzeHeaders(headers));
    checks.push(analyzeCookies(cookies));
    if (html) checks.push(analyzeMixedContent(html));
    tech = detectTech(html, headers);
    checks.push(...(await cmsChecks(tech, html)));
    if (html) checks.push(...privacyChecks(html, cookies));
    const libs = html ? detectJsLibs(html) : [];
    if (libs.length) log('JS', libs.map((l) => `${l.name} ${l.version}`).join(' · '), libs.some((l) => l.issues.length) ? 'bad' : 'ok');
    const jc = jsLibsCheck(libs); if (jc) checks.push(jc);
  }

  // En parallèle : certificat, DNS, security.txt
  const zone = parentZone(hostname);
  log('CT', `journaux Certificate Transparency (crt.sh) pour ${hostname}`, 'dim');
  log('DNS', `TXT ${zone} (SPF) · TXT _dmarc.${zone} · CAA · validation DNSSEC`, 'dim');
  const breachesP = fetch(`https://haveibeenpwned.com/api/v3/breaches?domain=${encodeURIComponent(zone)}`, { headers: { 'user-agent': UA }, signal: T(8000) })
    .then(async (r) => (r.ok ? ((await r.json()) as { Title: string; BreachDate: string; PwnCount: number; DataClasses: string[] }[]) : null)).catch(() => null);
  log('LEAK', `base Have I Been Pwned : fuites connues pour ${zone}`, 'dim');
  const repP = reputation(hostname, opts.gsbKey).catch(() => null);
  log('REPUT', 'listes de blocage : Cloudflare 1.1.1.2, Quad9' + (opts.gsbKey ? ', Google Safe Browsing' : ''), 'dim');
  const [cert, spfTxt, dmarcTxt, dnssec, caa, sec] = await Promise.all([
    certDays(hostname),
    doh(hostname, 'TXT').then(async (r) => {
      const v = txtValues(r);
      return v.some((t) => t.toLowerCase().startsWith('v=spf1')) || hostname === zone ? v : txtValues(await doh(zone, 'TXT'));
    }).catch(() => null),
    doh(`_dmarc.${hostname}`, 'TXT').then(async (r) => {
      const v = txtValues(r);
      return v.length || hostname === zone ? v : txtValues(await doh(`_dmarc.${zone}`, 'TXT'));
    }).catch(() => null),
    doh(hostname, 'A').then((r) => r.ad).catch(() => null),
    doh(hostname, 'CAA').then(async (r) => (r.answers.some((a) => a.type === 257) ? true : (await doh(zone, 'CAA')).answers.some((a) => a.type === 257))).catch(() => null),
    fetch(`https://${hostname}/.well-known/security.txt`, { headers: { 'user-agent': UA }, signal: T(8000) })
      .then(async (r) => ({ status: r.status, body: r.status === 200 ? (await r.text()).slice(0, 5000) : '' })).catch(() => ({ status: 0, body: '' })),
  ]);

  checks.push(certCheck(cert.days, cert.source));
  if (spfTxt) checks.push(analyzeSpf(spfTxt));
  if (dmarcTxt) checks.push(analyzeDmarc(dmarcTxt, zone));
  if (dnssec !== null)
    checks.push({
      id: 'dnssec', category: 'dns', title: 'DNSSEC', weight: 3, status: dnssec ? 'pass' : 'warn',
      detail: dnssec ? 'Zone signée et validée.' : 'Zone non signée : réponses DNS falsifiables.',
      fix: dnssec ? undefined : 'Activer DNSSEC chez votre registrar / hébergeur DNS (souvent un simple bouton).',
    });
  if (caa !== null)
    checks.push({
      id: 'caa', category: 'dns', title: 'CAA', weight: 2, status: caa ? 'pass' : 'warn',
      detail: caa ? 'Autorités de certification restreintes.' : 'Toute autorité peut émettre un certificat pour ce domaine.',
      fix: caa ? undefined : `${zone}. CAA 0 issue "letsencrypt.org"`,
    });
  checks.push(analyzeSecurityTxt(sec.status, sec.body));
  const breaches = await breachesP;
  if (breaches) {
    const recent = breaches.filter((b) => Date.parse(b.BreachDate) > Date.now() - 3 * 365 * 86400_000);
    checks.push({
      id: 'breaches', category: 'exposure', title: 'Fuites de données connues', weight: 6,
      status: !breaches.length ? 'pass' : recent.length ? 'fail' : 'warn',
      detail: !breaches.length ? 'Aucune fuite de données connue pour ce domaine dans la base Have I Been Pwned.'
        : `${breaches.length} fuite(s) référencée(s) : ${breaches.slice(0, 3).map((b) => `${b.Title} (${b.BreachDate.slice(0, 7)}, ${b.PwnCount.toLocaleString('fr-FR')} comptes : ${b.DataClasses.slice(0, 3).join(', ')})`).join(' · ')}`,
      fix: breaches.length ? 'Forcer la réinitialisation des mots de passe concernés, activer la double authentification et vérifier que la faille d\'origine est corrigée. Obligation de notification CNIL sous 72 h si la fuite est récente et non déclarée.' : undefined,
    });
  }

  const rep = await repP;
  const rc = rep && reputationCheck(rep); if (rc) checks.push(rc);

  const TAG: Record<string, string> = { https: 'TLS', headers: 'HEAD', cookies: 'COOKIE', dns: 'DNS', exposure: 'EXPOSE', cms: 'CMS', privacy: 'RGPD' };
  if (tech.length) log('FINGERPRINT', tech.map((t) => t.name + (t.version ? ' ' + t.version : '')).join(' · '), 'warn');
  for (const c of checks) log(TAG[c.category] ?? c.category.toUpperCase(), `${c.title} → ${c.detail}`, c.status === 'pass' ? 'ok' : c.status === 'fail' ? 'bad' : c.status === 'warn' ? 'warn' : 'dim');
  const g = grade(checks);
  log('SCORE', `${checks.length} contrôles · score ${g.score}/100 · note ${g.grade}`, g.score >= 80 ? 'ok' : g.score >= 50 ? 'warn' : 'bad');
  return { hostname, finalUrl, checks, ...g, tech, durationMs: Date.now() - t0 };
}
