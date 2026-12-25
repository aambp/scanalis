// Izem : mascotte robot 3D (images dans public/izem, modèle original) + fenêtre de discussion IA.
// Le code navigateur est une vraie fonction TS sérialisée : aucune contrainte d'échappement.
import { raw } from 'hono/html';
import { IZ, IZ_EYES } from './izem-3d';

/** Mascotte Izem en 3D : couches pré-calculées sous Blender (corps, bras, tête en 27 orientations) + yeux vectoriels animés.
 *  Classes : xmas (bonnet), m-happy / m-worry / m-think (humeur), wave (coucou). La tête s'oriente via --c (0-8) et --r (0-2). */
const eye = (i: number) => {
  const e = IZ_EYES[13].slice(i * 4, i * 4 + 4);
  return `<g class="iz-p" transform="translate(${e[0]} ${e[1]}) scale(${e[2]} ${e[3]})"><g class="iz-eye"><rect x="-.098" y="-.165" width=".196" height=".33" rx=".094"/></g><path class="iz-happy" d="M-.125 .06Q0 -.17 .125 .06"/></g>`;
};
export const izemSvg = (cls = '') => `<span class="izem ${cls}" aria-hidden="true"><i class="iz-b"></i><i class="iz-h"></i><i class="iz-a"></i><svg class="iz-e" viewBox="0 0 ${IZ.w} ${IZ.h}">${eye(0)}${eye(1)}</svg></span>`;

const CSS = `
.izem{--c:4;--r:1;display:block;position:relative;aspect-ratio:${IZ.w}/${IZ.h};flex:none}
.izem i{position:absolute;display:block;background-repeat:no-repeat}.izem svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.iz-b{${IZ.body};background-image:url(/izem/corps-2.webp);background-size:100% 100%}
.iz-a{${IZ.arm};background-image:url(/izem/bras-2.webp);background-size:600% 100%;background-position:0 0}
.iz-h{${IZ.head};background-image:url(/izem/tete-1.webp);background-size:900% 300%;background-position:calc(var(--c)*12.5%) calc(var(--r)*50%)}
.izem.xmas .iz-h{background-image:url(/izem/tete-noel-1.webp)}
.iz-e{filter:drop-shadow(0 0 2px rgba(39,226,245,.9))}.iz-eye{fill:#5cf0ff;transform-origin:0 0;animation:izBlink 5.2s infinite}
.iz-happy{fill:none;stroke:#5cf0ff;stroke-width:.075;stroke-linecap:round;opacity:0}
@keyframes izBlink{0%,94%,100%{transform:scaleY(1)}96.5%{transform:scaleY(.08)}}
.izem.wave .iz-a{animation:izWave 2.6s step-end 1}
@keyframes izWave{0.0%{background-position:0% 0}4.82%{background-position:20% 0}8.43%{background-position:40% 0}12.05%{background-position:60% 0}15.66%{background-position:80% 0}20.48%{background-position:100% 0}28.92%{background-position:80% 0}33.73%{background-position:60% 0}40.96%{background-position:80% 0}45.78%{background-position:100% 0}54.22%{background-position:80% 0}59.04%{background-position:60% 0}66.27%{background-position:80% 0}71.08%{background-position:100% 0}79.52%{background-position:80% 0}84.34%{background-position:60% 0}87.95%{background-position:40% 0}91.57%{background-position:20% 0}95.18%{background-position:0% 0}100%{background-position:0 0}}
.izem.m-happy .iz-eye{opacity:0}.izem.m-happy .iz-happy{opacity:1}
.izem.m-worry .iz-eye{fill:#ffc061}.izem.m-worry .iz-eye rect{transform:scaleY(.72)}.izem.m-worry .iz-e{filter:drop-shadow(0 0 2px rgba(255,170,60,.9))}
.izem.m-think .iz-eye{animation:izThink .9s ease-in-out infinite alternate}@keyframes izThink{to{transform:scaleY(.45)}}
#izb{position:fixed;right:22px;bottom:22px;z-index:80;width:80px;height:107px;border:0;padding:0;background:none;cursor:pointer;filter:drop-shadow(0 10px 22px rgba(4,14,30,.45));transition:transform .25s}
#izb:hover{transform:translateY(-3px) scale(1.04)}#izb .izem{width:80px;position:absolute;right:0;bottom:0;animation:izFloat 4s ease-in-out infinite}@keyframes izFloat{50%{transform:translateY(-4px)}}#izb:before{content:"";position:absolute;left:8px;right:26px;bottom:-9px;height:12px;border-radius:50%;background:radial-gradient(closest-side,rgba(42,212,192,.55),transparent)}
#izb .iz-dot{position:absolute;top:2px;left:4px;width:12px;height:12px;border-radius:50%;background:#ff4d6d;box-shadow:0 0 0 3px var(--bg);display:none}#izb.has .iz-dot{display:block}
#izt{position:fixed;right:118px;bottom:44px;z-index:80;max-width:260px;padding:12px 34px 12px 14px;border-radius:16px 16px 4px 16px;background:linear-gradient(var(--card),var(--card)),var(--bg);border:1px solid var(--line2);color:var(--txt);font-size:14px;line-height:1.4;box-shadow:0 18px 40px var(--shd);cursor:pointer;opacity:0;transform:translateY(8px);transition:.35s;pointer-events:none}
#izt.on{opacity:1;transform:none;pointer-events:auto}#izt b{color:var(--a)}#izt i{position:absolute;top:6px;right:10px;font-style:normal;color:var(--mut);font-size:16px}
#izp{position:fixed;right:22px;bottom:22px;z-index:90;width:min(400px,calc(100vw - 24px));height:min(620px,calc(100vh - 40px));display:flex;flex-direction:column;border-radius:24px;overflow:hidden;
background:linear-gradient(var(--card),var(--card)),var(--bg);border:1px solid var(--line2);box-shadow:0 30px 80px rgba(0,0,0,.45),0 0 0 1px rgba(42,212,192,.08);transform-origin:bottom right;transform:scale(.6) translateY(30px);opacity:0;pointer-events:none;transition:.28s cubic-bezier(.2,.9,.3,1.2)}
#izp.on{transform:none;opacity:1;pointer-events:auto}
.izh{display:flex;gap:12px;align-items:center;padding:14px 16px;background:linear-gradient(135deg,#15254a,#0d2b3e 60%,#0b3b44);color:#fff;position:relative}
.izh .izem{width:50px;margin:-8px 0 -6px}.izh b{display:block;font-size:16px}.izh small{display:flex;align-items:center;gap:6px;color:#a9d8de;font-size:12px}
.izh small:before{content:"";width:7px;height:7px;border-radius:50%;background:#2ad4c0;box-shadow:0 0 8px #2ad4c0}
.izh .sp{flex:1}.izh button{background:rgba(255,255,255,.08);border:0;color:#fff;width:34px;height:34px;border-radius:11px;cursor:pointer;font-size:16px}.izh button:hover{background:rgba(255,255,255,.16)}
.izm{flex:1;overflow-y:auto;padding:16px 14px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}
.izr{display:flex;gap:8px;align-items:flex-end;max-width:92%}.izr.me{align-self:flex-end;flex-direction:row-reverse}
.izr .av{width:28px;height:28px;flex:none;border-radius:9px;background:#15254a;display:grid;place-items:center;overflow:hidden}.izr .av .izem{width:33px;margin:-3px 0 0 1px;align-self:start}
.izbub{padding:10px 13px;border-radius:16px 16px 16px 5px;background:var(--card2);border:1px solid var(--line);font-size:14.2px;line-height:1.5;color:var(--txt);word-break:break-word}
.izbub p{margin:0 0 6px}.izbub p:last-child{margin:0}.izbub ul{margin:4px 0;padding-left:18px}.izbub pre{white-space:pre-wrap;font-size:12px;margin:6px 0;max-height:220px;overflow:auto}.izbub .aibox{background:none;border:0;padding:0;margin:0}
.izr.me .izbub{border-radius:16px 16px 5px 16px;background:linear-gradient(135deg,#2ad4c0,#2a9fd6);color:#04121c;border:0;font-weight:500}
.izact{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 0 36px}.izact a,.izact button{font:600 12.5px Inter,system-ui;padding:7px 11px;border-radius:99px;border:1px solid var(--line2);background:rgba(42,212,192,.08);color:var(--a);cursor:pointer;text-decoration:none}
.izact a:hover,.izact button:hover{background:rgba(42,212,192,.18)}
.izdots{display:inline-flex;gap:4px;padding:4px 2px}.izdots i{width:7px;height:7px;border-radius:50%;background:var(--a);animation:izDot 1s infinite}.izdots i:nth-child(2){animation-delay:.15s}.izdots i:nth-child(3){animation-delay:.3s}
@keyframes izDot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-4px)}}
.izchips{display:flex;gap:6px;overflow-x:auto;padding:0 14px 10px;scrollbar-width:none}.izchips button{flex:none;font:600 12.5px Inter,system-ui;padding:8px 12px;border-radius:99px;border:1px solid var(--line);background:var(--tabs);color:var(--txt);cursor:pointer}
.izchips button:hover{border-color:var(--line2);color:var(--a)}
.izf{display:flex;gap:8px;padding:10px 12px 8px;border-top:1px solid var(--line)}
.izf textarea{flex:1;resize:none;height:44px;max-height:120px;padding:11px 13px;border-radius:14px;border:1px solid var(--line);background:var(--card2);color:var(--txt);font:14px Inter,system-ui}
.izf textarea:focus{outline:0;border-color:var(--a);box-shadow:0 0 0 3px rgba(42,212,192,.15)}
.izf button{width:44px;height:44px;flex:none;border:0;border-radius:14px;background:linear-gradient(135deg,#2ad4c0,#2a9fd6);color:#04121c;cursor:pointer;font-size:18px;font-weight:800}
.izf button:disabled{opacity:.5;cursor:default}.izxp{margin-top:8px;padding-top:6px;border-top:1px dashed var(--line);font-size:11.5px;color:var(--a);font-weight:600}
.izn{padding:0 14px 10px;font-size:11px;color:var(--mut);text-align:center}
.izform{display:flex;flex-direction:column;gap:8px;margin-top:8px}.izform input,.izform textarea{padding:9px 11px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--txt);font:13.5px Inter,system-ui}
.izform button{align-self:flex-start;padding:8px 14px;border-radius:10px;border:0;background:var(--a);color:#04121c;font-weight:700;cursor:pointer}
@media(max-width:600px){#izp{right:0;bottom:0;width:100vw;height:100dvh;border-radius:0}#izb{right:14px;bottom:14px}#izt{right:106px;bottom:34px}}
@media print{#izb,#izp,#izt{display:none!important}}
@media(prefers-reduced-motion:reduce){.izem,.izem *{animation:none!important}}`;

/* Code navigateur. Utilise les fonctions globales du script principal : md(), streamScan(), toast(). */
function izemClient() {
  const G: any = globalThis;
  const document = G.document, location = G.location, sessionStorage = G.sessionStorage, requestAnimationFrame = G.requestAnimationFrame;
  const addEventListener = (t: string, f: (e: any) => void, o?: any) => G.addEventListener(t, f, o);
  const $ = (s: string) => document.querySelector(s) as any;
  const W = G;
  const btn = $('#izb'), panel = $('#izp'), list = $('#izm'), ta = $('#izi') as any, send = $('#izs') as any, chips = $('#izc'), teaser = $('#izt');
  const head = $('#izp .izh .izem'), fab = $('#izb .izem');
  const ctxEl = document.getElementById('izem-ctx');
  const grade = ctxEl?.dataset.grade || '', host = ctxEl?.dataset.host || '';
  const scanId = (location.pathname.match(/^\/scan\/([0-9a-z-]{3,})(?:\/|$)/i) || [])[1];
  const authed = document.body.dataset.auth === '1';
  const KEY = 'izem-v1';
  let msgs: { role: string; content: string }[] = [];
  let busy = false;
  // Relance la dernière question en demandant une réponse rédigée par l'IA
  function retryAI() {
    const lastQ = [...msgs].reverse().find((m) => m.role === 'user');
    if (!lastQ) return;
    while (msgs.length && msgs[msgs.length - 1].role === 'assistant') msgs.pop();
    msgs.pop();
    ask(lastQ.content, true, true);
  }
  try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.m)) msgs = s.m.slice(-20); } catch { /* stockage indisponible */ }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ m: msgs.slice(-20) })); } catch { /* ignoré */ } };

  const mood = (m: string) => [head, fab].forEach((el) => { if (!el) return; el.classList.remove('m-happy', 'm-worry', 'm-think'); if (m) el.classList.add('m-' + m); });
  const baseMood = () => mood(grade === 'A' || grade === 'B' ? 'happy' : grade === 'E' || grade === 'F' ? 'worry' : '');
  baseMood();

  // La tête 3D tourne vers la souris (27 orientations) ; au repos elle regarde autour, et balaie quand Izem réfléchit
  const EYES = JSON.parse(btn.dataset.eyes);
  const still = G.matchMedia('(prefers-reduced-motion:reduce)').matches;
  const heads = [fab, head].filter(Boolean).map((el: any) => ({ el, c: 4, r: 1, tc: 4, tr: 1, k: '' }));
  let run = 0, lastMove = 0;
  const step = () => {
    run = 0;
    let more = false;
    for (const h of heads) {
      h.c += (h.tc - h.c) * 0.16; h.r += (h.tr - h.r) * 0.16;
      if (Math.abs(h.tc - h.c) + Math.abs(h.tr - h.r) > 0.05) more = true;
      const c = Math.round(h.c), r = Math.round(h.r), k = c + ',' + r;
      if (k === h.k) continue;
      h.k = k;
      h.el.style.setProperty('--c', c); h.el.style.setProperty('--r', r);
      const e = EYES[r * 9 + c];
      h.el.querySelectorAll('.iz-p').forEach((p: any, i: number) => p.setAttribute('transform', 'translate(' + e[i * 4] + ' ' + e[i * 4 + 1] + ') scale(' + e[i * 4 + 2] + ' ' + e[i * 4 + 3] + ')'));
    }
    if (more) run = requestAnimationFrame(step);
  };
  const aim = (h: any, c: number, r: number) => { h.tc = Math.max(0, Math.min(8, c)); h.tr = Math.max(0, Math.min(2, r)); if (!run) run = requestAnimationFrame(step); };
  addEventListener('pointermove', (e) => {
    lastMove = Date.now();
    for (const h of heads) {
      if (h.el.classList.contains('m-think')) continue;
      const b = h.el.getBoundingClientRect();
      if (b.width) aim(h, 4 + (e.clientX - (b.left + b.width * 0.46)) / 70, 1 + (e.clientY - (b.top + b.height * 0.42)) / 170);
    }
  }, { passive: true });
  if (!still) G.setInterval(() => {
    const t = Date.now();
    for (const h of heads) {
      if (h.el.classList.contains('m-think')) aim(h, 4 + 3 * Math.sin(t / 420), 0.6);
      else if (t - lastMove > 5000 && Math.random() < 0.08) aim(h, Math.random() < 0.4 ? 4 : Math.random() * 8, Math.random() < 0.6 ? 1 : Math.random() * 2);
    }
  }, 260);
  btn.addEventListener('pointerenter', () => { fab.classList.add('wave'); setTimeout(() => fab.classList.remove('wave'), 2600); });

  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
  const avatar = () => '<span class="av">' + (btn.dataset.svg || '') + '</span>';
  const scrollEnd = () => { list.scrollTop = list.scrollHeight; };

  function row(role: 'me' | 'bot') {
    const r = document.createElement('div');
    r.className = 'izr ' + role;
    r.innerHTML = (role === 'bot' ? avatar() : '') + '<div class="izbub"></div>';
    list.appendChild(r);
    scrollEnd();
    return r.querySelector('.izbub') as any;
  }

  const ACT = /\[\[(scan|go|contact|consent|ai)(?::([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
  function render(bub: any, text: string, final: boolean) {
    const clean = text.replace(ACT, '').replace(/\[\[[^\]]*$/, '').trim();
    bub.innerHTML = '';
    if (final && W.md) bub.appendChild(W.md(clean));
    else bub.innerHTML = esc(clean).split('\n').join('<br>');
    if (!final) return;
    const acts = [...text.matchAll(ACT)].slice(0, 3);
    if (!acts.length) return;
    const box = document.createElement('div');
    box.className = 'izact';
    for (const a of acts) {
      if (a[1] === 'scan' && a[2] && (a[2].trim() === host || msgs.some((m) => m.role === 'user' && m.content.toLowerCase().includes(a[2].trim().toLowerCase())))) box.appendChild(button('🔍 Analyser ' + a[2].trim(), () => runScan(a[2].trim())));
      else if (a[1] === 'go' && a[2] && a[2].trim().startsWith('/')) { const l = document.createElement('a'); l.href = a[2].trim(); l.textContent = (a[3] || 'Ouvrir').trim() + ' →'; box.appendChild(l); }
      else if (a[1] === 'contact') box.appendChild(button('✉️ Écrire à l\'équipe', contactForm));
      else if (a[1] === 'ai') box.appendChild(button('✦ Réponse détaillée par l\'IA', retryAI));
    }
    bub.closest('.izr')!.after(box);
    scrollEnd();
  }
  function button(label: string, fn: () => void) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; return b; }

  function say(text: string) { const b = row('bot'); render(b, text, true); }

  function runScan(domain: string) {
    const d = domain.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d)) { say('Cette adresse ne semble pas valide. Essayez par exemple **monsite.fr**.'); return; }
    const f = document.createElement('form');
    f.method = 'post'; f.action = authed ? '/scan' : '/essai'; f.hidden = true;
    f.innerHTML = '<input name="host"><input name="kind" value="passive">';
    (f.querySelector('[name=host]') as any).value = d;
    if (!authed) f.dataset.stream = '';
    document.body.appendChild(f);
    close();
    if (W.streamScan) W.streamScan(f); else f.submit();
  }

  function contactForm() {
    const b = row('bot');
    b.innerHTML = '<p>Laissez votre message, l\'équipe vous répond par e-mail sous 48 h ouvrées.</p><div class="izform">' + (authed ? '' : '<input type="email" placeholder="Votre e-mail" autocomplete="email">') + '<textarea rows="3" placeholder="Votre message"></textarea><button type="button">Envoyer</button></div>';
    const f = b.querySelector('.izform') as any;
    (f.querySelector('button') as any).onclick = async () => {
      const email = (f.querySelector('input') as any | null)?.value || '';
      const message = (f.querySelector('textarea') as any).value;
      const last = msgs.filter((m) => m.role === 'user').slice(-2).map((m) => m.content).join(' / ');
      const r = await fetch('/api/izem/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, message: message + (last ? '\n\n(Questions posées à Izem : ' + last + ')' : ''), page: location.pathname }) });
      const j: any = await r.json().catch(() => ({}));
      if (r.ok) { f.outerHTML = '<p>✅ Message envoyé, merci ! Vous recevrez une réponse par e-mail.</p>'; mood('happy'); setTimeout(baseMood, 2500); }
      else if (W.toast) W.toast(j.error || 'Envoi impossible', false);
    };
    scrollEnd();
  }

  function context() {
    const c: any = { path: location.pathname };
    if (scanId) c.scanId = scanId;
    const xs = document.getElementById('xState'), xt = document.getElementById('xTxt');
    if (xs && !scanId) c.expo = [document.querySelector('#expo code')?.textContent, xs.textContent, xt?.textContent, ...[...document.querySelectorAll('.xrow')].map((r) => (r as any).innerText.split('\n').join(' : '))].filter(Boolean).join(' | ');
    return c;
  }

  async function ask(text: string, silent = false, forceAI = false) {
    text = text.trim();
    if (!text || busy) return;
    chips.hidden = true;
    if (!silent) row('me').textContent = text;
    msgs.push({ role: 'user', content: text });
    save();
    // Raccourci : un nom de domaine seul, ou « analyse … », lance directement l'analyse
    const m = text.match(/^(?:analyse[rz]?|scanne[rz]?|teste[rz]?|v[ée]rifie[rz]?)?\s*(?:le site\s+)?((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,})\/?\s*$/i);
    if (m) { say('Je lance l\'analyse de **' + m[1] + '** 🔍'); msgs.push({ role: 'assistant', content: 'Analyse lancée : ' + m[1] }); save(); setTimeout(() => runScan(m[1]), 600); return; }
    busy = true; send.disabled = true; mood('think');
    const bub = row('bot');
    bub.innerHTML = '<span class="izdots"><i></i><i></i><i></i></span>';
    let out = '';
    let left: string | null = null;
    try {
      const r = await fetch('/api/izem', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: msgs.slice(-8), ctx: context(), ai: forceAI }) });
      left = r.headers.get('x-izem-left');
      if (!r.body) throw new Error('flux');
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        out += dec.decode(value, { stream: true });
        render(bub, out, false);
        scrollEnd();
      }
      if (!out.trim()) out = 'Je n\'ai pas de réponse pour le moment. Voulez-vous écrire à l\'équipe ? [[contact]]';
    } catch {
      out = 'Oups, la connexion a été interrompue. Réessayez dans un instant. [[contact]]';
    }
    render(bub, out, true);
    if (left) { const n = document.createElement('div'); n.className = 'izxp'; n.textContent = '✦ Réponse IA · encore ' + left + ' aujourd\'hui'; bub.appendChild(n); }
    msgs.push({ role: 'assistant', content: out });
    save();
    busy = false; send.disabled = false;
    baseMood();
    ta.focus();
  }

  const SUGG = scanId
    ? ['Par quoi commencer ?', 'Explique mes points critiques', 'Donne-moi la configuration à coller', 'Comment améliorer ma note ?']
    : location.pathname === '/tarifs' ? ['Quelle offre choisir ?', 'Les crédits expirent-ils ?', 'Que contient l\'offre Pro ?']
    : ['Analyser mon site', 'Mon IP est-elle exposée ?', 'C\'est quoi une CSP ?', 'Combien ça coûte ?'];
  function welcome() {
    list.innerHTML = '';
    if (msgs.length) {
      for (const m of msgs) { if (m.role === 'user') row('me').textContent = m.content; else render(row('bot'), m.content, true); }
      chips.hidden = true;
      return;
    }
    say(scanId && host
      ? 'Bonjour 👋 Je suis **Izem**. J\'ai lu le rapport de **' + host + '** (note ' + grade + '). Je peux vous expliquer chaque point et vous donner les correctifs.'
      : 'Bonjour 👋 Je suis **Izem**, l\'assistant de Cyberalis. Donnez-moi l\'adresse d\'un site à analyser, ou posez-moi une question sur la sécurité web.');
    chips.innerHTML = '';
    chips.hidden = false;
    for (const s of SUGG) chips.appendChild(button(s, () => { if (s === 'Analyser mon site') { ta.value = ''; ta.placeholder = 'votre-site.fr'; ta.focus(); say('Avec plaisir ! Écrivez simplement l\'adresse de votre site, par exemple **monsite.fr**.'); chips.hidden = true; } else ask(s); }));
  }

  let opened = false;
  function open() {
    teaser.classList.remove('on'); btn.classList.remove('has');
    if (!opened) { welcome(); opened = true; }
    panel.classList.add('on'); btn.style.visibility = 'hidden';
    setTimeout(() => ta.focus(), 250);
    try { sessionStorage.setItem('izem-seen', '1'); } catch { /* ignoré */ }
  }
  function close() { panel.classList.remove('on'); btn.style.visibility = ''; }
  W.izemOpen = (q?: string) => { open(); if (q) ask(q); };

  btn.onclick = open;
  teaser.onclick = (e: any) => { if ((e.target as any).tagName === 'I') { teaser.classList.remove('on'); return; } open(); };
  $('#izx').onclick = close;
  $('#izr').onclick = () => { msgs = []; save(); opened = false; welcome(); opened = true; };
  send.onclick = () => { const v = ta.value; ta.value = ''; ask(v); };
  ta.addEventListener('keydown', (e: any) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send.click(); } });
  ta.addEventListener('input', () => { ta.style.height = '44px'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('on')) close(); });

  // Bulle d'accroche contextuelle, une fois par session
  let seen = false;
  try { seen = !!sessionStorage.getItem('izem-seen'); } catch { /* ignoré */ }
  if (!seen && !msgs.length) setTimeout(() => {
    if (panel.classList.contains('on')) return;
    teaser.innerHTML = (scanId && grade
      ? (grade <= 'B' ? 'Belle note <b>' + grade + '</b> ! Je vous montre comment viser le A ?' : 'Note <b>' + grade + '</b> : je vous explique par quoi commencer ?')
      : (fab?.classList.contains('xmas') ? 'Joyeuses fêtes 🎄 Je suis <b>Izem</b>, je peux analyser votre site en direct.' : 'Bonjour, je suis <b>Izem</b> 👋 Je peux analyser votre site en direct.')) + '<i>×</i>';
    teaser.classList.add('on'); btn.classList.add('has');
    fab?.classList.add('wave'); setTimeout(() => fab?.classList.remove('wave'), 2600);
  }, 3500);
}

export function izemWidget() {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  const fest = d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6) ? 'xmas' : '';
  return raw(`<style>${CSS}</style>
<button id="izb" type="button" aria-label="Discuter avec Izem, l'assistant Cyberalis" data-eyes='${JSON.stringify(IZ_EYES)}' data-svg='${izemSvg(fest).replace(/'/g, '&#39;')}'>${izemSvg(fest)}<span class="iz-dot"></span></button>
<div id="izt" role="status"></div>
<section id="izp" role="dialog" aria-label="Izem, assistant Cyberalis"><div class="izh">${izemSvg(fest)}<div><b>Izem</b><small>Assistant IA · en ligne</small></div><span class="sp"></span>
<button id="izr" type="button" title="Nouvelle conversation" aria-label="Nouvelle conversation">↺</button><button id="izx" type="button" title="Fermer" aria-label="Fermer">✕</button></div>
<div class="izm" id="izm" aria-live="polite"></div><div class="izchips" id="izc"></div>
<div class="izf"><textarea id="izi" rows="1" placeholder="Posez votre question ou un nom de domaine…" aria-label="Votre message"></textarea><button id="izs" type="button" aria-label="Envoyer">➤</button></div>
<div class="izn">Gratuit · réponses IA à vérifier · ne partagez pas de mot de passe</div></section>
<script>var __name=function(f){return f};(${izemClient.toString()})()</script>`);
}
