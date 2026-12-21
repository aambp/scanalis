// Rendu du module Disponibilité : pastilles d'état, mini-graphiques, barres 30 jours, page de statut, activation des notifications push.
import { html, raw } from 'hono/html';
import type { UptimeStats } from '../watch/uptime';

export const UPTIME_CSS = raw(`<style>
.up-st{display:inline-flex;align-items:center;gap:7px;font:700 12.5px Inter,system-ui;padding:5px 11px;border-radius:99px;white-space:nowrap}
.up-st i{width:9px;height:9px;border-radius:50%}
.up-st.up{background:rgba(34,197,94,.12);color:var(--ok)}.up-st.up i{background:var(--ok);box-shadow:0 0 0 0 rgba(34,197,94,.6);animation:upPulse 2s infinite}
.up-st.down{background:rgba(255,77,109,.14);color:var(--bad)}.up-st.down i{background:var(--bad);animation:upPulse 1s infinite}
.up-st.unknown{background:var(--tabs);color:var(--mut)}.up-st.unknown i{background:var(--mut)}
@keyframes upPulse{0%{box-shadow:0 0 0 0 currentColor}70%{box-shadow:0 0 0 7px transparent}100%{box-shadow:0 0 0 0 transparent}}
.up-list{display:flex;flex-direction:column;gap:10px}
.up-row{display:grid;grid-template-columns:auto 1fr 150px 90px 90px;gap:16px;align-items:center;padding:14px 16px;border-radius:16px;background:var(--card2);border:1px solid var(--line);color:var(--txt);text-decoration:none;transition:.2s}
.up-row:hover{border-color:var(--line2);transform:translateY(-1px)}.up-row b{display:block}.up-row small{color:var(--mut);font-size:12.5px;word-break:break-all}
.up-row .num{text-align:right;font:700 15px var(--mono)}.up-row .num small{display:block;font:500 11px Inter,system-ui}
@media(max-width:760px){.up-row{grid-template-columns:auto 1fr 80px}.up-row .spark,.up-row .num.ms{display:none}}
.spark{width:150px;height:34px}.spark rect{rx:1.5}
.bars{display:flex;gap:3px;align-items:flex-end;height:38px}.bars i{flex:1;border-radius:3px;height:100%;background:var(--tabs)}
.bars i.g{background:var(--ok)}.bars i.w{background:var(--warn)}.bars i.r{background:var(--bad)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:16px}.kpis div{padding:14px;border-radius:14px;background:var(--card2);border:1px solid var(--line)}
.kpis b{display:block;font:800 24px var(--mono)}.kpis span{color:var(--mut);font-size:12.5px}
.chart{width:100%;height:160px;margin-top:10px}
.upf label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--mut);font-weight:600}
.push-card{display:flex;gap:16px;align-items:center;flex-wrap:wrap;justify-content:space-between}
</style>`);

export const statusPill = (s: string) => html`<span class="up-st ${s}"><i></i>${s === 'up' ? 'En ligne' : s === 'down' ? 'En panne' : 'En attente'}</span>`;
export const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(v === 100 ? 0 : 2).replace('.', ',')} %`);

/** Mini-graphique du temps de réponse sur 24 h (une barre par heure, rouge si panne). */
export function spark(st: UptimeStats | undefined, w = 150, h = 34) {
  const hrs = st?.hours ?? [];
  if (!hrs.length) return raw(`<svg class="spark" viewBox="0 0 ${w} ${h}"><line x1="0" y1="${h - 1}" x2="${w}" y2="${h - 1}" stroke="currentColor" opacity=".2"/></svg>`);
  const max = Math.max(...hrs.map((x) => x.ms), 100);
  const bw = w / 24;
  const now = Math.floor(Date.now() / 3600000);
  return raw(`<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${hrs.map((x) => {
    const i = 23 - (now - x.h); if (i < 0) return '';
    const bh = x.ok ? Math.max(2, (x.ms / max) * (h - 2)) : h - 2;
    return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" fill="${x.ok ? 'var(--a)' : 'var(--bad)'}" opacity="${x.ok ? 0.75 : 1}"/>`;
  }).join('')}</svg>`);
}

/** Graphique détaillé 24 h avec échelle. */
export function chart(st: UptimeStats | undefined) {
  const hrs = st?.hours ?? [];
  const w = 720, h = 160, pad = 28;
  const max = Math.max(...hrs.map((x) => x.ms), 200);
  const now = Math.floor(Date.now() / 3600000);
  const bw = (w - pad) / 24;
  const bars = hrs.map((x) => {
    const i = 23 - (now - x.h); if (i < 0) return '';
    const bh = x.ok ? Math.max(2, (x.ms / max) * (h - 24)) : h - 24;
    return `<rect x="${(pad + i * bw + 2).toFixed(1)}" y="${(h - 18 - bh).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${x.ok ? 'url(#cg)' : 'var(--bad)'}"><title>${x.ok ? x.ms + ' ms' : 'panne'}</title></rect>`;
  }).join('');
  const lbl = [0, 6, 12, 18].map((k) => { const d = new Date((now - 23 + k) * 3600000); return `<text x="${pad + k * bw}" y="${h - 3}" font-size="10" fill="var(--mut)">${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })}</text>`; }).join('');
  return raw(`<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2ad4c0"/><stop offset="1" stop-color="#2a9fd6"/></linearGradient></defs>
<text x="0" y="12" font-size="10" fill="var(--mut)">${max} ms</text><line x1="${pad}" y1="${h - 18}" x2="${w}" y2="${h - 18}" stroke="var(--line)"/>${bars}${lbl}</svg>`);
}

/** Barres de disponibilité sur 30 jours. */
export const bars30 = (days: { d: number; ratio: number | null }[]) => html`<div class="bars">${days.map((x) => html`<i class="${x.ratio === null ? '' : x.ratio >= 0.999 ? 'g' : x.ratio >= 0.97 ? 'w' : 'r'}" title="${new Date(x.d * 86400000).toLocaleDateString('fr-FR')} : ${x.ratio === null ? 'pas de données' : (x.ratio * 100).toFixed(2) + ' %'}"></i>`)}</div>`;

/** Activation des notifications push (iPhone : depuis le site ajouté à l'écran d'accueil). */
function pushClient() {
  const G: any = globalThis;
  const btn = G.document.getElementById('pushOn'), out = G.document.getElementById('pushMsg'), test = G.document.getElementById('pushTest');
  if (!btn) return;
  const say = (t: string) => { out.textContent = t; };
  const ios = /iphone|ipad/i.test(G.navigator.userAgent), standalone = G.matchMedia('(display-mode: standalone)').matches || G.navigator.standalone;
  if (!('serviceWorker' in G.navigator) || !('PushManager' in G)) {
    say(ios && !standalone ? 'Sur iPhone : touchez Partager puis « Sur l\'écran d\'accueil », ouvrez Cyberalis depuis l\'icône, puis revenez ici.' : 'Ce navigateur ne gère pas les notifications push.');
    btn.disabled = true; return;
  }
  const b64 = (s: string) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = G.atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c: string) => c.charCodeAt(0)); };
  G.navigator.serviceWorker.register('/sw.js').then(async (reg: any) => {
    const sub = await reg.pushManager.getSubscription();
    if (sub && G.Notification.permission === 'granted') { btn.textContent = '✓ Notifications activées sur cet appareil'; test.hidden = false; }
  });
  btn.onclick = async () => {
    try {
      if ((await G.Notification.requestPermission()) !== 'granted') return say('Autorisation refusée : réactivez-la dans les réglages du navigateur.');
      const reg = await G.navigator.serviceWorker.ready;
      const { key } = await (await G.fetch('/api/push/key')).json();
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }));
      const r = await G.fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub) });
      if (!r.ok) throw new Error();
      btn.textContent = '✓ Notifications activées sur cet appareil'; test.hidden = false; say('');
    } catch { say('Activation impossible pour le moment, réessayez.'); }
  };
  test.onclick = async () => { await G.fetch('/api/push/test', { method: 'POST' }); say('Notification de test envoyée.'); };
}

export const pushCard = html`<div class="card push-card"><div><h2 style="margin:0 0 4px">Notifications sur le téléphone</h2>
<p class="mut small" style="margin:0">Recevez une alerte push dès qu'un site tombe ou revient. Sur iPhone, ajoutez d'abord Cyberalis à l'écran d'accueil (Partager → Sur l'écran d'accueil).</p><p class="small" id="pushMsg" style="margin:6px 0 0;color:var(--warn)"></p></div>
<div class="row"><button class="btn" id="pushOn" type="button">🔔 Activer les notifications</button><button class="btn sec sm" id="pushTest" type="button" hidden>Tester</button></div></div>
${raw(`<script>var __name=function(f){return f};(${pushClient.toString()})()</script>`)}`;

/** Service worker : affiche les notifications en attente et ouvre la page liée. */
export const SW_JS = `self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>e.waitUntil((async()=>{
  let list=[];
  try{const r=await fetch('/api/push/pending',{credentials:'include'});if(r.ok)list=await r.json();}catch(_){}
  if(!list.length)list=[{title:'Cyberalis',body:'Nouvelle alerte de surveillance.',url:'/disponibilite'}];
  for(const n of list.slice(0,3))await self.registration.showNotification(n.title,{body:n.body,icon:'/email-logo.png',badge:'/email-logo.png',data:{url:n.url||'/disponibilite'},tag:n.url||'cyberalis',renotify:true});
})()));
self.addEventListener('notificationclick',e=>{e.notification.close();const u=(e.notification.data&&e.notification.data.url)||'/disponibilite';
e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{for(const w of ws){if('focus' in w){w.navigate(u);return w.focus();}}return self.clients.openWindow(u);}));});`;
