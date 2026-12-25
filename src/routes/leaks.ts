// Page « Mes données ont-elles fuité ? » : e-mail du compte (HIBP) et test de mot de passe côté navigateur.
import { Hono } from 'hono';
import { html, raw } from 'hono/html';
import { now, sha256 } from '../core/lib';
import { breachesForEmail, CRITICAL, frClass, type LeakResult, pwnedRange } from '../addons/leaks';
import { ICON } from '../ui';
import { type AppEnv, msg, page } from './_shared';

const DAILY = 10;
const fmtN = (n: number) => n.toLocaleString('fr-FR');
const fmtD = (s: string) => (/^[0-9]{4}$/.test(s) ? s : s ? new Date(s).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : 'date inconnue');

/** Test de mot de passe : calcul SHA-1 dans le navigateur, seul le préfixe de 5 caractères est envoyé. */
function pwClient() {
  const G: any = globalThis;
  const f = G.document.getElementById('pwf'), out = G.document.getElementById('pwo'), inp = G.document.getElementById('pwi');
  if (!f) return;
  f.onsubmit = async (e: any) => {
    e.preventDefault();
    const pw = inp.value;
    if (!pw) return;
    out.className = 'alert'; out.textContent = 'Vérification…';
    const buf = await G.crypto.subtle.digest('SHA-1', new G.TextEncoder().encode(pw));
    const hex = [...new Uint8Array(buf)].map((b: number) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const r = await G.fetch('/api/pwned/' + hex.slice(0, 5));
    if (!r.ok) { out.textContent = 'Service indisponible, réessayez dans un instant.'; return; }
    const line = (await r.text()).split('\n').find((l: string) => l.startsWith(hex.slice(5) + ':'));
    const n = line ? parseInt(line.split(':')[1], 10) : 0;
    inp.value = '';
    if (n > 0) { out.className = 'alert err'; out.innerHTML = '<b>Ce mot de passe est compromis</b> : il apparaît <b>' + n.toLocaleString('fr-FR') + ' fois</b> dans des fuites de données. Ne l\'utilisez plus nulle part et changez-le partout où il sert.'; }
    else { out.className = 'alert'; out.innerHTML = '<b>Bonne nouvelle</b> : ce mot de passe n\'apparaît dans aucune fuite connue. Gardez-le unique à un seul site.'; }
  };
}

function results(email: string, r: LeakResult) {
  if (!r.ok) return msg(r.error === 'rate' ? 'Trop de vérifications en ce moment, réessayez dans quelques minutes.' : 'Service de vérification indisponible, réessayez plus tard.', true);
  if (!r.breaches.length) return html`<div class="card" style="text-align:center"><div style="font-size:44px">🎉</div><h2>Aucune fuite connue pour ${email}</h2><p class="mut">Votre adresse n'apparaît dans aucune des fuites recensées par ${r.source}. Restez prudent : utilisez un mot de passe différent par site et activez la double authentification.</p></div>`;
  const crit = r.breaches.filter((b) => b.classes.some((c) => CRITICAL.test(c)));
  return html`<div class="card"><div class="k">Résultat pour ${email}</div><h2 style="font-size:26px;margin:4px 0">Votre adresse apparaît dans ${r.breaches.length} fuite(s)</h2>
${crit.length ? html`<div class="alert err" style="margin-top:10px"><b>${crit.length} fuite(s) contiennent des mots de passe ou des données sensibles.</b> Changez dès maintenant le mot de passe de ces services, et partout où vous utilisiez le même.</div>` : ''}
<div class="lk-list">${r.breaches.map((b) => html`<div class="lk"><div class="lk-h"><b>${b.title}</b><span class="mut small">${b.domain || 'domaine inconnu'} · ${fmtD(b.date)} · ${fmtN(b.count)} comptes</span></div>
<div class="lk-c">${b.classes.map((c) => html`<span class="${CRITICAL.test(c) ? 'bad' : ''}">${frClass(c)}</span>`)}</div></div>`)}</div>
<h3 style="margin-top:20px">Que faire ?</h3><ol class="small" style="line-height:1.7;margin:0;padding-left:20px"><li>Changez le mot de passe des services listés, puis de tous ceux où vous utilisiez le même.</li><li>Activez la double authentification (code par appli) sur votre messagerie, votre banque et vos réseaux sociaux.</li><li>Utilisez un gestionnaire de mots de passe pour avoir un mot de passe unique par site.</li><li>Méfiez-vous des e-mails et SMS qui reprennent ces informations : c'est la base de l'hameçonnage ciblé.</li></ol><p class="mut small" style="margin-top:12px">Source : ${r.source}.</p></div>`;
}

export function leakRoutes() {
  const r = new Hono<AppEnv>();
  const view = async (c: any, res: any = '') => {
    const u = c.get('user');
    return page(c, 'Mes données ont-elles fuité ?', html`<style>.lk-list{display:flex;flex-direction:column;gap:10px;margin-top:16px}.lk{padding:14px;border-radius:14px;background:var(--card2);border:1px solid var(--line)}
.lk-h{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}.lk-c{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.lk-c span{font-size:12px;padding:3px 9px;border-radius:99px;background:var(--tabs);border:1px solid var(--line)}
.lk-c span.bad{color:var(--bad);border-color:rgba(255,77,109,.35);background:rgba(255,77,109,.08)}</style>
<div class="pg-head"><div class="k">Outil gratuit</div><h1>Mes données ont-elles fuité&nbsp;?</h1><p class="mut">Vérifiez si votre adresse e-mail ou vos mots de passe font partie des milliards de comptes exposés dans des fuites de données. Sources : XposedOrNot et Have I Been Pwned.</p></div>
${res}
<div class="grid2"><div class="card"><h2>${ICON.bell} Mon adresse e-mail</h2>
${u ? html`<p class="mut small">Par sécurité, on ne vérifie que l'adresse de votre compte, déjà confirmée : <b>${u.email}</b>.</p><form method="post" action="/fuites"><button class="btn" style="width:100%">Vérifier mon adresse</button></form>`
    : html`<p class="mut small">Pour éviter que l'outil serve à fouiller les données des autres, la vérification porte sur votre propre adresse, confirmée par un lien de connexion. Gratuit.</p><a class="btn" style="width:100%" href="/connexion">Vérifier mon adresse</a>`}</div>
<div class="card"><h2>${ICON.key} Un mot de passe</h2><p class="mut small">Votre mot de passe ne quitte jamais votre appareil : seuls les 5 premiers caractères de son empreinte sont envoyés pour la comparaison.</p>
<form id="pwf" class="row"><input id="pwi" type="password" autocomplete="off" placeholder="Mot de passe à tester" style="flex:1;min-width:180px;font:inherit;color:var(--txt);background:var(--inp);padding:12px 14px;border:1px solid var(--line);border-radius:12px"><button class="btn">Tester</button></form><div id="pwo"></div></div></div>
${raw(`<script>var __name=function(f){return f};(${pwClient.toString()})()</script>`)}`, 200, 'fuites');
  };

  r.get('/fuites', (c) => view(c));
  r.post('/fuites', async (c) => {
    const u = c.get('user'); if (!u) return c.redirect('/connexion');
    const key = await sha256(`u:${u.id}:hibp`);
    const n = (await c.env.DB.prepare('SELECT COUNT(*) n FROM anon_scans WHERE ip_hash=? AND created_at > ?').bind(key, now() - 86400_000).first<{ n: number }>())?.n ?? 0;
    if (n >= DAILY) return view(c, msg('Limite de vérifications atteinte pour aujourd\'hui.', true));
    await c.env.DB.prepare('INSERT INTO anon_scans (ip_hash, hostname, created_at) VALUES (?, ?, ?)').bind(key, '@hibp', now()).run();
    return view(c, results(u.email, await breachesForEmail(c.env, u.email)));
  });
  r.get('/api/pwned/:prefix', async (c) => {
    const t = await pwnedRange(c.req.param('prefix').toUpperCase());
    return t === null ? c.text('indisponible', 502) : c.text(t, 200, { 'cache-control': 'public, max-age=86400' });
  });
  return r;
}
