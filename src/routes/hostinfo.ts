// Outil public « Qui héberge ce site ? » (gratuit, sans compte, limité par IP).
import { Hono } from 'hono';
import { html } from 'hono/html';
import { now, sha256 } from '../core/lib';
import { normalizeHost } from '../core/guard';
import { type HostInfo, whoHosts } from '../addons/hostinfo';
import { ICON } from '../ui';
import { type AppEnv, msg, page } from './_shared';

const DAILY = 40;
const flag = (cc?: string) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');
const d = (s?: string) => (s ? new Date(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

function result(i: HostInfo) {
  const tile = (ic: any, k: string, v: any, sub?: any) => html`<div class="hi-t"><div class="fi">${ic}</div><div><span>${k}</span><b>${v ?? '—'}</b>${sub ? html`<small>${sub}</small>` : ''}</div></div>`;
  const first = i.ips[0];
  return html`<div class="card"><div class="k">Résultat</div><h2 style="font-size:26px;margin:4px 0 2px">${i.host}</h2>
<p class="mut" style="margin:0 0 16px">${i.hosting ? html`Hébergé chez <b style="color:var(--a)">${i.hosting}</b>` : i.cdn ? html`Derrière <b style="color:var(--a)">${i.cdn}</b> : le vrai hébergeur est masqué.` : 'Hébergeur non identifié.'}</p>
<div class="hi-g">
${tile(ICON.globe, 'Hébergeur', i.hosting ?? (i.cdn ? 'Masqué par le CDN' : first?.org), first ? html`${flag(first.country)} ${first.ip}${first.org && first.org !== i.hosting ? html` · ${first.org}` : ''}` : 'Aucune adresse IP')}
${tile(ICON.grid, 'Plateforme', i.platform ?? 'Hébergement classique', i.server ? `Serveur : ${i.server}` : undefined)}
${tile(ICON.shield, 'CDN / protection', i.cdn ?? 'Aucun détecté', i.cdn ? 'Filtre le trafic et masque l\'origine' : undefined)}
${tile(ICON.bell, 'E-mail', i.mail ?? 'Fournisseur non reconnu', i.mailRaw || undefined)}
${tile(ICON.code, 'DNS', i.dns ?? 'Non reconnu', i.dnsRaw || undefined)}
${tile(ICON.key, 'Bureau d\'enregistrement', i.registrar ?? 'Non communiqué', i.created || i.expires ? `Créé le ${d(i.created)} · expire le ${d(i.expires)}` : undefined)}
</div>
${i.ips.length > 1 ? html`<p class="mut small" style="margin-top:12px">Autres IP : ${i.ips.slice(1).map((x) => `${flag(x.country)} ${x.ip}${x.provider ? ` (${x.provider})` : ''}`).join(' · ')}</p>` : ''}
<div class="cta-band" style="margin-top:20px"><div><h2 style="font-size:20px">Ce site est-il bien protégé ?</h2><p class="mut">Note de sécurité de A à F en 10 secondes : HTTPS, en-têtes, e-mail, failles connues.</p></div>
<form method="post" action="/essai" data-scan data-stream><input type="hidden" name="host" value="${i.host}"><button class="btn">${ICON.radar} Analyser la sécurité de ${i.zone}</button></form></div></div>`;
}

export function hostinfoRoutes() {
  const r = new Hono<AppEnv>();
  r.get('/hebergeur', async (c) => {
    const q = c.req.query('site') ?? '';
    const host = q ? normalizeHost(q) : null;
    let res: any = '';
    if (q && !host) res = msg('Adresse invalide : saisissez un nom de domaine, par exemple monsite.fr', true);
    else if (host) {
      const u = c.get('user');
      const key = await sha256((u ? `u:${u.id}` : `ip:${c.req.header('cf-connecting-ip') ?? 'x'}`) + ':host');
      const n = (await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND created_at > ?').bind(key, now() - 86400_000).first<{ n: number }>())?.n ?? 0;
      if (n >= DAILY && !u) res = msg('Limite de recherches atteinte pour aujourd\'hui. Créez un compte gratuit pour continuer.', true);
      else {
        await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(key, '@host', now()).run();
        res = result(await whoHosts(host));
      }
    }
    return page(c, host ? `Qui héberge ${host} ?` : 'Qui héberge ce site ?', html`<style>
.hi-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}
.hi-t{display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:14px;background:var(--card2);border:1px solid var(--line)}
.hi-t .fi{flex:none;width:38px;height:38px;margin:0}.hi-t span{display:block;color:var(--mut);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.06em}
.hi-t b{display:block;font-size:16px;margin-top:2px}.hi-t small{display:block;color:var(--mut);font-size:12.5px;margin-top:3px;word-break:break-word}</style>
<div class="pg-head"><div class="k">Outil gratuit</div><h1>Qui héberge ce site&nbsp;?</h1><p class="mut">Hébergeur, plateforme, CDN, fournisseur d'e-mail, DNS et bureau d'enregistrement de n'importe quel site, en quelques secondes.</p>
<form method="get" action="/hebergeur" class="row" style="max-width:620px;margin:0 auto"><input type="text" name="site" value="${q}" placeholder="monsite.fr" required autocomplete="off" inputmode="url"><button class="btn">${ICON.globe} Trouver l'hébergeur</button></form></div>
${res}`, 200, 'hebergeur');
  });
  return r;
}
