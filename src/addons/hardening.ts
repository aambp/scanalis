// Configuration prête à coller : en-têtes de sécurité et CSP déduite des ressources réellement chargées par la page.
export type HardeningConfig = { csp: string; inline: { scripts: number; styles: boolean }; headers: [string, string][]; blocks: { id: string; label: string; file: string; code: string }[]; securityTxt: string };

const ANALYTICS: Record<string, string[]> = {
  'www.googletagmanager.com': ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com'],
  'www.google-analytics.com': ['https://*.google-analytics.com'],
  'plausible.io': ['https://plausible.io'],
  'static.hotjar.com': ['https://*.hotjar.com', 'wss://*.hotjar.com'],
  'connect.facebook.net': ['https://www.facebook.com'],
};

function origins(html: string, re: RegExp, host: string): string[] {
  const set = new Set<string>();
  for (const m of html.matchAll(re)) {
    const raw = m[1].trim();
    if (!/^(https?:)?\/\//i.test(raw)) continue;
    try {
      const u = new URL(raw.startsWith('//') ? 'https:' + raw : raw);
      if (u.hostname !== host && !u.hostname.endsWith('.' + host)) set.add(`https://${u.hostname}`);
    } catch { /* URL invalide ignorée */ }
  }
  return [...set].sort();
}

export function buildConfig(host: string, html: string, contact = `security@${host.replace(/^www\./, '')}`): HardeningConfig {
  const o = (re: RegExp) => origins(html, re, host);
  const scripts = o(/<script[^>]+src=["']([^"']+)/gi);
  const styles = o(/<link[^>]+rel=["']?stylesheet["']?[^>]*href=["']([^"']+)/gi).concat(o(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']?stylesheet/gi));
  const imgs = o(/<img[^>]+src=["']([^"']+)/gi);
  const frames = o(/<iframe[^>]+src=["']([^"']+)/gi);
  const forms = o(/<form[^>]+action=["']([^"']+)/gi);
  const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)].filter((m) => !/json/i.test(m[1]) && m[2].trim()).length;
  const inlineStyles = /<style[\s>]|\sstyle=["']/i.test(html);
  const fonts = styles.includes('https://fonts.googleapis.com') ? ['https://fonts.gstatic.com'] : [];
  const connect = [...new Set(scripts.flatMap((s) => ANALYTICS[s.slice(8)] ?? []))];
  const uniq = (a: string[]) => [...new Set(a)].join(' ');
  const csp = [
    `default-src 'self'`,
    `script-src ${uniq(["'self'", ...(inlineScripts ? ["'unsafe-inline'"] : []), ...scripts])}`,
    `style-src ${uniq(["'self'", ...(inlineStyles ? ["'unsafe-inline'"] : []), ...styles])}`,
    `img-src ${uniq(["'self'", 'data:', ...imgs])}`,
    `font-src ${uniq(["'self'", 'data:', ...fonts])}`,
    `connect-src ${uniq(["'self'", ...connect])}`,
    ...(frames.length ? [`frame-src ${frames.join(' ')}`] : []),
    `form-action ${uniq(["'self'", ...forms])}`,
    `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, `upgrade-insecure-requests`,
  ].join('; ');
  const headers: [string, string][] = [
    ['Strict-Transport-Security', 'max-age=31536000; includeSubDomains'],
    ['Content-Security-Policy-Report-Only', csp],
    ['X-Content-Type-Options', 'nosniff'],
    ['X-Frame-Options', 'SAMEORIGIN'],
    ['Referrer-Policy', 'strict-origin-when-cross-origin'],
    ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), browsing-topics=()'],
    ['Cross-Origin-Opener-Policy', 'same-origin-allow-popups'],
  ];
  const q = (v: string) => v.replace(/"/g, '\\"');
  const blocks = [
    { id: 'nginx', label: 'Nginx', file: 'server { … } (puis nginx -t && systemctl reload nginx)', code: `server_tokens off;\n${headers.map(([k, v]) => `add_header ${k} "${q(v)}" always;`).join('\n')}` },
    { id: 'apache', label: 'Apache / .htaccess', file: '.htaccess à la racine (WordPress compris) ou VirtualHost', code: `<IfModule mod_headers.c>\n${headers.map(([k, v]) => `  Header always set ${k} "${q(v)}"`).join('\n')}\n  Header unset X-Powered-By\n</IfModule>\nServerSignature Off` },
    { id: 'cloudflare', label: 'Cloudflare Pages / Netlify', file: 'fichier _headers à la racine du site publié', code: `/*\n${headers.map(([k, v]) => `  ${k}: ${v}`).join('\n')}` },
    { id: 'caddy', label: 'Caddy', file: 'Caddyfile, dans le bloc du site', code: `header {\n${headers.map(([k, v]) => `  ${k} "${q(v)}"`).join('\n')}\n  -Server\n}` },
    { id: 'express', label: 'Node.js (Express)', file: 'middleware, avant vos routes', code: `app.disable('x-powered-by');\napp.use((req, res, next) => {\n${headers.map(([k, v]) => `  res.setHeader('${k}', ${JSON.stringify(v)});`).join('\n')}\n  next();\n});` },
  ];
  const exp = new Date(Date.now() + 365 * 86400_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const securityTxt = `Contact: mailto:${contact}\nExpires: ${exp}\nPreferred-Languages: fr, en\nCanonical: https://${host}/.well-known/security.txt`;
  return { csp, inline: { scripts: inlineScripts, styles: inlineStyles }, headers, blocks, securityTxt };
}
