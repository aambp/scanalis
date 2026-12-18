// Analyseurs purs (testables sans réseau)
import type { Check } from './types';

const H = (headers: Headers, n: string) => headers.get(n)?.trim() ?? null;

export function analyzeHeaders(headers: Headers): Check[] {
  const out: Check[] = [];

  // HSTS
  const hsts = H(headers, 'strict-transport-security');
  const maxAge = hsts ? Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0) : 0;
  out.push({
    id: 'hsts', category: 'headers', title: 'HSTS (Strict-Transport-Security)', weight: 10,
    status: !hsts ? 'fail' : maxAge < 15552000 ? 'warn' : 'pass',
    detail: !hsts ? 'En-tête absent : un attaquant peut forcer une première connexion en HTTP.'
      : maxAge < 15552000 ? `max-age=${maxAge} trop court (recommandé ≥ 6 mois).` : `Présent : ${hsts}`,
    fix: hsts && maxAge >= 15552000 ? undefined :
      '# nginx\nadd_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;\n# Apache\nHeader always set Strict-Transport-Security "max-age=31536000; includeSubDomains"',
  });

  // CSP
  const csp = H(headers, 'content-security-policy');
  const scriptSrc = csp ? (/(?:^|;)\s*script-src\s+([^;]+)/i.exec(csp)?.[1] ?? /(?:^|;)\s*default-src\s+([^;]+)/i.exec(csp)?.[1] ?? '') : '';
  const unsafe = /'unsafe-inline'|'unsafe-eval'/.test(scriptSrc) && !/'nonce-|'sha(256|384|512)-|'strict-dynamic'/.test(scriptSrc);
  out.push({
    id: 'csp', category: 'headers', title: 'Content-Security-Policy', weight: 10,
    status: !csp ? 'fail' : unsafe ? 'warn' : 'pass',
    detail: !csp ? 'Aucune CSP : aucune protection contre l\'injection de scripts (XSS).'
      : unsafe ? 'CSP présente mais autorise \'unsafe-inline\' ou \'unsafe-eval\' pour les scripts.' : 'CSP présente et sans directive dangereuse pour les scripts.',
    fix: !csp ? '# Point de départ, à ajuster à vos ressources\n# nginx\nadd_header Content-Security-Policy "default-src \'self\'; img-src \'self\' data:; object-src \'none\'; base-uri \'self\'; frame-ancestors \'self\'" always;' :
      unsafe ? 'Remplacer \'unsafe-inline\' par des nonces (\'nonce-…\') ou des empreintes (\'sha256-…\') sur script-src.' : undefined,
  });

  // Clickjacking
  const xfo = H(headers, 'x-frame-options');
  const fa = csp && /frame-ancestors/i.test(csp);
  out.push({
    id: 'clickjacking', category: 'headers', title: 'Protection clickjacking', weight: 6,
    status: xfo || fa ? 'pass' : 'fail',
    detail: xfo || fa ? `Protégé par ${fa ? 'CSP frame-ancestors' : 'X-Frame-Options: ' + xfo}.` : 'Le site peut être intégré dans une iframe tierce.',
    fix: xfo || fa ? undefined : '# nginx\nadd_header X-Frame-Options "SAMEORIGIN" always;\n# Apache\nHeader always set X-Frame-Options "SAMEORIGIN"',
  });

  const xcto = H(headers, 'x-content-type-options');
  out.push({
    id: 'nosniff', category: 'headers', title: 'X-Content-Type-Options', weight: 4,
    status: xcto?.toLowerCase() === 'nosniff' ? 'pass' : 'fail',
    detail: xcto?.toLowerCase() === 'nosniff' ? 'nosniff présent.' : 'Absent : le navigateur peut deviner (sniffer) le type des fichiers.',
    fix: xcto?.toLowerCase() === 'nosniff' ? undefined : '# nginx\nadd_header X-Content-Type-Options "nosniff" always;',
  });

  const rp = H(headers, 'referrer-policy');
  const rpWeak = rp && /unsafe-url|no-referrer-when-downgrade/i.test(rp);
  out.push({
    id: 'referrer', category: 'headers', title: 'Referrer-Policy', weight: 3,
    status: !rp ? 'warn' : rpWeak ? 'warn' : 'pass',
    detail: !rp ? 'Absent (le navigateur applique sa valeur par défaut).' : rpWeak ? `Valeur permissive : ${rp}` : `Présent : ${rp}`,
    fix: !rp || rpWeak ? '# nginx\nadd_header Referrer-Policy "strict-origin-when-cross-origin" always;' : undefined,
  });

  const pp = H(headers, 'permissions-policy');
  out.push({
    id: 'permissions', category: 'headers', title: 'Permissions-Policy', weight: 2,
    status: pp ? 'pass' : 'warn',
    detail: pp ? 'Présent.' : 'Absent : caméra, micro, géolocalisation… non restreints explicitement.',
    fix: pp ? undefined : '# nginx\nadd_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;',
  });

  // Divulgation de versions
  const leaks: string[] = [];
  const server = H(headers, 'server');
  if (server && /\d/.test(server)) leaks.push(`Server: ${server}`);
  for (const n of ['x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version', 'x-generator']) {
    const v = H(headers, n);
    if (v) leaks.push(`${n}: ${v}`);
  }
  out.push({
    id: 'disclosure', category: 'exposure', title: 'Versions logicielles exposées', weight: 4,
    status: leaks.length ? 'warn' : 'pass',
    detail: leaks.length ? `Révèle : ${leaks.join(' · ')}` : 'Aucune version exposée dans les en-têtes.',
    fix: leaks.length ? '# nginx\nserver_tokens off;\n# PHP (php.ini)\nexpose_php = Off\n# Apache\nServerTokens Prod\nServerSignature Off' : undefined,
  });

  // CORS
  const acao = H(headers, 'access-control-allow-origin');
  const acac = H(headers, 'access-control-allow-credentials');
  out.push({
    id: 'cors', category: 'headers', title: 'CORS', weight: 6,
    // ACAO: * sans credentials sur une page publique = sans risque (défaut de nombreux hébergeurs statiques / CDN)
    status: acao === '*' && acac === 'true' ? 'fail' : acao && acao !== '*' && acac === 'true' && /null/i.test(acao) ? 'warn' : acao === '*' ? 'info' : 'pass',
    detail: acao === '*' && acac === 'true' ? 'Origine * avec credentials : n\'importe quel site peut lire les réponses au nom de vos visiteurs connectés.'
      : acao && /null/i.test(acao) && acac === 'true' ? 'Origine « null » autorisée avec credentials : exploitable depuis une iframe sandbox.'
      : acao === '*' ? 'Access-Control-Allow-Origin: * sans credentials : sans risque pour une page publique (réglage par défaut de nombreux hébergeurs). À éviter seulement sur une API privée.'
      : 'Pas de CORS permissif sur la page d\'accueil.',
    fix: acac === 'true' && (acao === '*' || /null/i.test(acao ?? '')) ? 'Limiter Access-Control-Allow-Origin à une liste d\'origines de confiance, jamais * ni null avec credentials.' : undefined,
  });

  return out;
}

export function analyzeCookies(setCookies: string[]): Check {
  if (!setCookies.length)
    return { id: 'cookies', category: 'cookies', title: 'Attributs des cookies', weight: 8, status: 'pass', detail: 'Aucun cookie déposé sur la page d\'accueil.' };
  const bad: string[] = [];
  for (const c of setCookies) {
    const name = c.split('=')[0].trim();
    const low = c.toLowerCase();
    const miss = [!/;\s*secure/.test(low) && 'Secure', !/;\s*httponly/.test(low) && 'HttpOnly', !/;\s*samesite=/.test(low) && 'SameSite'].filter(Boolean);
    if (miss.length) bad.push(`${name} (sans ${miss.join(', ')})`);
  }
  return {
    id: 'cookies', category: 'cookies', title: 'Attributs des cookies', weight: 8,
    status: !bad.length ? 'pass' : bad.some((b) => b.includes('Secure')) ? 'fail' : 'warn',
    detail: bad.length ? `${bad.length}/${setCookies.length} cookie(s) mal protégé(s) : ${bad.slice(0, 5).join(' · ')}` : `${setCookies.length} cookie(s), tous Secure/HttpOnly/SameSite.`,
    fix: bad.length ? 'Set-Cookie: nom=valeur; Path=/; Secure; HttpOnly; SameSite=Lax\n(HttpOnly peut être omis seulement pour les cookies lus en JavaScript)' : undefined,
  };
}

export function analyzeMixedContent(html: string): Check {
  const m = html.match(/<(?:script|img|iframe|link|audio|video|source)\b[^>]*\b(?:src|href)\s*=\s*["']http:\/\/[^"']+/gi) ?? [];
  const urls = m.map((x) => /http:\/\/[^"']+/i.exec(x)![0]).filter((u) => !/^http:\/\/(www\.)?w3\.org/.test(u));
  return {
    id: 'mixed', category: 'https', title: 'Contenu mixte', weight: 6,
    status: urls.length ? 'fail' : 'pass',
    detail: urls.length ? `${urls.length} ressource(s) chargée(s) en HTTP : ${urls.slice(0, 3).join(' · ')}` : 'Aucune ressource HTTP détectée sur la page d\'accueil.',
    fix: urls.length ? 'Passer ces ressources en https:// ou ajouter à la CSP : upgrade-insecure-requests' : undefined,
  };
}

export function analyzeSpf(txts: string[]): Check {
  const spf = txts.find((t) => t.toLowerCase().startsWith('v=spf1'));
  const weak = spf && /[+?]all\b/.test(spf);
  return {
    id: 'spf', category: 'dns', title: 'SPF', weight: 4,
    status: !spf ? 'warn' : weak ? 'fail' : 'pass',
    detail: !spf ? 'Pas d\'enregistrement SPF : n\'importe qui peut envoyer des e-mails à votre nom.' : weak ? `SPF trop permissif : ${spf}` : `Présent : ${spf}`,
    fix: !spf ? 'TXT @ "v=spf1 include:<votre fournisseur> -all"\n(domaine sans e-mail : "v=spf1 -all")' : weak ? 'Terminer le SPF par -all (ou ~all le temps de valider).' : undefined,
  };
}

export function analyzeDmarc(txts: string[], zone: string): Check {
  const d = txts.find((t) => t.toLowerCase().startsWith('v=dmarc1'));
  const p = d ? /;\s*p=(\w+)/i.exec(d)?.[1]?.toLowerCase() : undefined;
  return {
    id: 'dmarc', category: 'dns', title: 'DMARC', weight: 5,
    status: !d ? 'fail' : p === 'none' ? 'warn' : 'pass',
    detail: !d ? 'Pas de DMARC : usurpation d\'e-mail facilitée.' : p === 'none' ? 'DMARC en mode surveillance (p=none) : aucune protection effective.' : `Présent : ${d}`,
    fix: !d || p === 'none' ? `TXT _dmarc.${zone} "v=DMARC1; p=quarantine; rua=mailto:dmarc@${zone}"` : undefined,
  };
}

export function analyzeSecurityTxt(status: number, body: string): Check {
  const ok = status === 200 && /^contact:/im.test(body);
  return {
    id: 'securitytxt', category: 'exposure', title: 'security.txt', weight: 2,
    status: ok ? 'pass' : 'warn',
    detail: ok ? 'Présent avec un contact.' : 'Absent : les chercheurs ne savent pas où signaler une faille.',
    fix: ok ? undefined : '# /.well-known/security.txt\nContact: mailto:securite@votre-domaine.fr\nExpires: 2027-12-31T23:00:00.000Z\nPreferred-Languages: fr, en',
  };
}

export function certCheck(daysLeft: number | null, source: string): Check {
  if (daysLeft === null)
    return { id: 'certificate', category: 'https', title: 'Certificat TLS', weight: 15, status: 'info', detail: 'Impossible de lire les journaux de transparence pour l\'instant.' };
  return {
    id: 'certificate', category: 'https', title: 'Certificat TLS', weight: 15,
    status: daysLeft < 0 ? 'fail' : daysLeft < 14 ? 'warn' : 'pass',
    detail: daysLeft < 0 ? `Certificat expiré (${source}).` : `Expire dans ${daysLeft} jour(s) (${source}).`,
    fix: daysLeft < 14 ? 'Renouveler le certificat et activer le renouvellement automatique (certbot renew / ACME).' : undefined,
  };
}
