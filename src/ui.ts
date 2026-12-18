import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import { CATEGORY_LABEL, type Category, type Check, type ScanResult } from './scan/types';
import { PACKS, COSTS } from './lib';

type H = HtmlEscapedString | Promise<HtmlEscapedString> | string;

export const LOGO = raw(`<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22407f"/><stop offset="1" stop-color="#15254a"/></linearGradient></defs><path d="M16 2 4 7v8c0 7.5 5.1 13.4 12 15 6.9-1.6 12-7.5 12-15V7L16 2Z" fill="url(#lg)"/><circle cx="15" cy="14" r="5" fill="none" stroke="#2aa39c" stroke-width="2.6"/><path d="m18.6 17.6 4 4" stroke="#2aa39c" stroke-width="2.6" stroke-linecap="round"/></svg>`);

const I = (d: string) => raw(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
export const ICON = {
  lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  radar: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 19 5"/>'),
  bell: I('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
  bolt: I('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  code: I('<path d="m8 8-5 4 5 4M16 8l5 4-5 4"/>'),
  share: I('<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 11 7.6-3.8M8.2 13l7.6 3.8"/>'),
  shield: I('<path d="M12 3 5 6v5c0 4.5 3 8.2 7 9.5 4-1.3 7-5 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>'),
  user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
};

const CSS = raw(`<style>
:root{--p:#22407f;--p2:#15254a;--a:#2aa39c;--a2:#2a7f97;--bad:#c42f3a;--warn:#c9851a;--ok:#1f9d6b;
--bg:#f4f6fb;--card:#fff;--line:#e3e8f2;--txt:#14203b;--mut:#62708c;--sh:0 1px 2px rgba(21,37,74,.04),0 8px 24px rgba(21,37,74,.06);--r:16px}
@media(prefers-color-scheme:dark){:root{--bg:#0e1526;--card:#151f35;--line:rgba(255,255,255,.08);--txt:#e7ecf6;--mut:#94a2bd;--sh:0 8px 24px rgba(0,0,0,.3)}}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:15px/1.6 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--txt);background:var(--bg);-webkit-font-smoothing:antialiased}
a{color:var(--a2)}.ico{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.wrap{max-width:1080px;margin:0 auto;padding:0 20px}
header{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--card) 82%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.nav{display:flex;align-items:center;gap:6px;height:64px}.brand{display:flex;align-items:center;gap:9px;font-weight:800;font-size:19px;letter-spacing:-.02em;color:var(--txt);text-decoration:none;margin-right:14px}
.nl{color:var(--mut);text-decoration:none;font-weight:600;font-size:14px;padding:8px 12px;border-radius:10px}.nl:hover,.nl.on{color:var(--txt);background:color-mix(in srgb,var(--p) 8%,transparent)}
.sp{flex:1}.pill{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:13px;padding:6px 12px;border-radius:99px;background:color-mix(in srgb,var(--a) 14%,transparent);color:var(--a2);text-decoration:none}
.pill.adm{background:linear-gradient(135deg,#22407f,#2aa39c);color:#fff}
main{padding:34px 0 70px}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:24px;margin-bottom:18px;box-shadow:var(--sh)}
h1{font-size:clamp(28px,4.4vw,46px);line-height:1.1;letter-spacing:-.03em;margin:0 0 14px}h2{font-size:20px;letter-spacing:-.01em;margin:0 0 14px}h3{margin:0 0 6px;font-size:16px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:linear-gradient(135deg,var(--a),var(--a2));color:#fff;border:0;border-radius:12px;padding:11px 20px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;white-space:nowrap;transition:transform .15s,box-shadow .15s;box-shadow:0 6px 18px color-mix(in srgb,var(--a) 35%,transparent)}
.btn:hover{transform:translateY(-1px)}.btn.sec{background:var(--card);color:var(--txt);border:1px solid var(--line);box-shadow:none}.btn.sm{padding:7px 12px;font-size:13px;border-radius:10px}
.btn.ghost{background:transparent;color:var(--mut);box-shadow:none;padding:8px 10px}.btn[disabled]{opacity:.5;cursor:not-allowed;transform:none}
input[type=text],input[type=email],input[type=number],select{font:inherit;color:var(--txt);background:var(--card);padding:11px 14px;border:1px solid var(--line);border-radius:12px;width:100%;outline:none;transition:border .15s,box-shadow .15s}
input:focus,select:focus{border-color:var(--a);box-shadow:0 0 0 4px color-mix(in srgb,var(--a) 18%,transparent)}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.row>input{flex:1;min-width:180px}.mut{color:var(--mut)}.small{font-size:13px}
.hero{position:relative;overflow:hidden;border-radius:24px;padding:clamp(32px,6vw,64px);color:#fff;background:radial-gradient(1200px 400px at 90% -10%,rgba(42,163,156,.45),transparent 60%),linear-gradient(135deg,#15254a,#22407f);box-shadow:0 20px 60px rgba(21,37,74,.25);margin-bottom:28px}
.hero p{color:#c9d4ee;font-size:18px;max-width:620px;margin:0 0 26px}.hero .eyebrow{display:inline-flex;gap:8px;align-items:center;font-size:13px;font-weight:700;color:#9de3dd;background:rgba(255,255,255,.08);padding:6px 12px;border-radius:99px;margin-bottom:18px}
.hero form{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);padding:8px;border-radius:16px;max-width:620px}.hero input[type=text]{background:#fff;color:#14203b;border:0}
.hero .ticks{display:flex;gap:18px;flex-wrap:wrap;margin-top:18px;color:#c9d4ee;font-size:14px}.hero .ticks span:before{content:"✓ ";color:#2aa39c;font-weight:800}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}.grid4{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}
.feat .fi{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--a) 14%,transparent);color:var(--a2);margin-bottom:12px}
.sec-t{text-align:center;margin:46px 0 20px}.sec-t p{color:var(--mut);margin:0}
.price{font-size:36px;font-weight:800;letter-spacing:-.03em}.plan{position:relative;text-align:center}.plan.pop{border:2px solid var(--a)}
.badge{position:absolute;top:-12px;left:50%;transform:translateX(-50%);background:var(--a);color:#fff;font-size:12px;font-weight:800;padding:3px 12px;border-radius:99px}
table{width:100%;border-collapse:collapse}td,th{padding:11px 8px;border-bottom:1px solid var(--line);text-align:left;font-size:14px;vertical-align:middle}th{color:var(--mut);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}tr:last-child td{border-bottom:0}
.tbl{overflow-x:auto}
.grade{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;color:#fff;font-weight:800}
.gA{background:#1f9d6b}.gB{background:#5f9e2f}.gC{background:#c9a21a}.gD{background:#e07a1f}.gE{background:#d6453d}.gF{background:#8e1f28}
.ring{position:relative;width:132px;height:132px;flex:none}.ring svg{transform:rotate(-90deg)}.ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:52px;font-weight:800;letter-spacing:-.04em}
.ring small{position:absolute;bottom:22px;left:0;right:0;text-align:center;font-size:12px;color:var(--mut);font-weight:600}
.kpi{display:flex;flex-direction:column;gap:2px}.kpi b{font-size:28px;letter-spacing:-.02em}.kpi span{color:var(--mut);font-size:13px}
.bar{height:8px;border-radius:99px;background:var(--line);overflow:hidden}.bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--a),var(--a2))}
.cat{display:grid;grid-template-columns:150px 1fr 48px;gap:12px;align-items:center;font-size:14px;margin:8px 0}
details.chk{border-top:1px solid var(--line)}details.chk:first-of-type{border-top:0}details.chk summary{list-style:none;cursor:pointer;display:flex;gap:12px;align-items:center;padding:14px 2px}
details.chk summary::-webkit-details-marker{display:none}details.chk summary:after{content:"›";margin-left:auto;color:var(--mut);font-size:20px;transition:transform .2s}details[open].chk summary:after{transform:rotate(90deg)}
.chk .body{padding:0 2px 16px 102px}.chk .body p{margin:0;color:var(--mut)}
.st{display:inline-block;min-width:90px;font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px;text-align:center}
.st.pass{background:color-mix(in srgb,var(--ok) 15%,transparent);color:var(--ok)}.st.warn{background:color-mix(in srgb,var(--warn) 16%,transparent);color:var(--warn)}.st.fail{background:color-mix(in srgb,var(--bad) 14%,transparent);color:var(--bad)}.st.info{background:var(--line);color:var(--mut)}
pre{background:#0b1222;color:#dbe4f5;padding:14px;border-radius:12px;overflow:auto;font-size:13px;position:relative;margin:10px 0 0}
.copy{position:absolute;top:8px;right:8px;font:600 12px Inter,system-ui;padding:4px 10px;border-radius:8px;border:0;background:#24324f;color:#fff;cursor:pointer}
.alert{padding:14px 16px;border-radius:12px;background:color-mix(in srgb,var(--a) 10%,transparent);border:1px solid color-mix(in srgb,var(--a) 30%,transparent);margin-bottom:16px}
.alert.err{background:color-mix(in srgb,var(--bad) 8%,transparent);border-color:color-mix(in srgb,var(--bad) 30%,transparent)}
.empty{text-align:center;padding:30px;color:var(--mut)}
footer{color:var(--mut);font-size:13px;padding:28px 0;border-top:1px solid var(--line)}footer .wrap{display:flex;gap:14px;flex-wrap:wrap;align-items:center}
#ov{position:fixed;inset:0;z-index:50;display:none;place-items:center;background:#050b16;color:#b9fbe9;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;opacity:0;transition:opacity .35s}#ov.on{display:grid}#ov.in{opacity:1}
#mx{position:absolute;inset:0;width:100%;height:100%;opacity:.35}
#ov:after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.03) 0 1px,transparent 1px 3px);animation:scan 6s linear infinite}
@keyframes scan{to{background-position:0 300px}}
.cy{position:relative;width:min(640px,92vw);padding:28px;border:1px solid rgba(42,163,156,.35);border-radius:18px;background:rgba(5,14,30,.78);box-shadow:0 0 0 1px rgba(42,163,156,.1),0 0 60px rgba(42,163,156,.18),inset 0 0 40px rgba(42,163,156,.06);backdrop-filter:blur(4px)}
.radar{position:relative;width:120px;height:120px;margin:0 auto 16px;border-radius:50%;border:1px solid rgba(42,163,156,.5);background:radial-gradient(circle,transparent 30%,rgba(42,163,156,.08) 31%,transparent 32%,transparent 60%,rgba(42,163,156,.08) 61%,transparent 62%),linear-gradient(0deg,transparent 49.5%,rgba(42,163,156,.25) 50%,transparent 50.5%),linear-gradient(90deg,transparent 49.5%,rgba(42,163,156,.25) 50%,transparent 50.5%)}
.sweep{position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(42,163,156,.55),transparent 70deg);animation:sp 2.2s linear infinite}
.blip{position:absolute;width:7px;height:7px;border-radius:50%;background:#5ff2d8;box-shadow:0 0 10px #5ff2d8;animation:bl 2.2s infinite}.b1{top:28%;left:62%}.b2{top:64%;left:30%;animation-delay:.8s}.b3{top:44%;left:76%;animation-delay:1.5s;background:#ff6b7a;box-shadow:0 0 10px #ff6b7a}
@keyframes bl{0%,100%{opacity:0}10%,40%{opacity:1}}
.glitch{position:relative;text-align:center;font-weight:800;font-size:22px;letter-spacing:.25em;color:#e9fffa;text-shadow:0 0 12px rgba(95,242,216,.6)}
.glitch:before,.glitch:after{content:attr(data-t);position:absolute;inset:0;overflow:hidden}
.glitch:before{color:#ff3d6e;transform:translate(2px,0);clip-path:inset(0 0 60% 0);animation:g1 2.4s infinite steps(2)}.glitch:after{color:#2ad6ff;transform:translate(-2px,0);clip-path:inset(55% 0 0 0);animation:g2 1.9s infinite steps(2)}
@keyframes g1{0%,86%{transform:none;opacity:0}88%{transform:translate(3px,-1px);opacity:1}92%{transform:translate(-3px,1px)}96%{opacity:0}}
@keyframes g2{0%,80%{transform:none;opacity:0}83%{transform:translate(-3px,1px);opacity:1}90%{transform:translate(2px,0)}94%{opacity:0}}
.tgt{text-align:center;font-size:13px;color:#7fb8b1;margin:6px 0 16px}.tgt b{color:#5ff2d8}
.term{height:168px;overflow:hidden;font-size:12.5px;line-height:1.65;padding:12px 14px;border-radius:10px;background:rgba(0,0,0,.45);border:1px solid rgba(42,163,156,.2);display:flex;flex-direction:column;justify-content:flex-end}
.term div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:ln .25s ease-out}.term .k{color:#5ff2d8}.term .w{color:#ffcc66}.term .d{color:#4b6b77}
.term div:last-child:after{content:"▋";margin-left:4px;color:#5ff2d8;animation:bk 1s steps(1) infinite}@keyframes bk{50%{opacity:0}}@keyframes ln{from{opacity:0;transform:translateX(-6px)}}
.prog{height:6px;margin-top:16px;border-radius:99px;background:rgba(42,163,156,.15);overflow:hidden}.prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#2aa39c,#5ff2d8);box-shadow:0 0 12px #5ff2d8;transition:width .4s}
.pct{margin-top:8px;font-size:12px;color:#7fb8b1;text-align:center}
main{animation:pg .45s ease-out}@keyframes pg{from{opacity:0;transform:translateY(8px)}}
.ring circle:last-child{animation:rg 1.4s cubic-bezier(.2,.8,.2,1) both}@keyframes rg{from{stroke-dashoffset:351.86}}
.card{animation:cin .5s ease-out both}.card:nth-child(2){animation-delay:.06s}.card:nth-child(3){animation-delay:.12s}.card:nth-child(4){animation-delay:.18s}.card:nth-child(5){animation-delay:.24s}.card:nth-child(6){animation-delay:.3s}
@keyframes cin{from{opacity:0;transform:translateY(10px)}}
.bar i{animation:bw 1.2s ease-out both}@keyframes bw{from{width:0!important}}
.hero:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:36px 36px;mask-image:radial-gradient(ellipse at 80% 20%,#000 10%,transparent 65%);pointer-events:none}
.hero:after{content:"";position:absolute;left:0;right:0;height:120px;top:-120px;background:linear-gradient(180deg,transparent,rgba(42,163,156,.18),transparent);animation:hs 5s linear infinite;pointer-events:none}@keyframes hs{to{top:110%}}
.hero>*{position:relative;z-index:1}
#ov .box{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:30px 36px;text-align:center;box-shadow:var(--sh);min-width:300px}
.spin{width:46px;height:46px;border-radius:50%;border:4px solid var(--line);border-top-color:var(--a);animation:sp 0.9s linear infinite;margin:0 auto 16px}@keyframes sp{to{transform:rotate(360deg)}}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:12px;max-width:min(520px,calc(100vw - 32px));padding:12px 12px 12px 14px;border-radius:16px;background:color-mix(in srgb,var(--card) 92%,transparent);backdrop-filter:blur(10px);border:1px solid var(--line);box-shadow:0 12px 40px rgba(21,37,74,.18);overflow:hidden;animation:tin .22s ease-out}
.toast.out{animation:tout .18s ease-in forwards}@keyframes tin{from{opacity:0;transform:translate(-50%,12px) scale(.97)}}@keyframes tout{to{opacity:0;transform:translate(-50%,8px) scale(.98)}}
.t-ic{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--a) 16%,transparent);color:var(--a2)}.t-ic svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.toast.bad .t-ic{background:color-mix(in srgb,var(--bad) 14%,transparent);color:var(--bad)}.t-spin{width:16px;height:16px;border-radius:50%;border:2.4px solid currentColor;border-right-color:transparent;animation:sp .8s linear infinite}
.t-msg{flex:1;font-size:14px;font-weight:500}.t-act{display:flex;gap:6px}.t-btn{font:700 13px Inter,system-ui;padding:6px 12px;border-radius:99px;border:0;cursor:pointer;background:color-mix(in srgb,var(--a) 16%,transparent);color:var(--a2)}
.toast.bad .t-btn{background:color-mix(in srgb,var(--bad) 12%,transparent);color:var(--bad)}.t-x{border:0;background:none;color:var(--mut);font-size:20px;cursor:pointer;padding:0 4px}
.t-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;background:var(--a);transform-origin:left}.toast.bad .t-bar{background:var(--bad)}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media(max-width:720px){.nl.hide-m{display:none}.chk .body{padding-left:2px}.cat{grid-template-columns:110px 1fr 40px}}
.cover{display:none}@media print{header,footer,.noprint,#ov{display:none!important}body{background:#fff;color:#14203b}.card{box-shadow:none;animation:none;break-inside:avoid}main{animation:none}details.chk .body{display:block}details.chk summary:after{display:none}
.cover{display:flex;flex-direction:column;justify-content:center;min-height:92vh;break-after:page;padding:40px;border-left:10px solid #2aa39c}.cover h1{font-size:44px;margin-top:40vh}.cover h2{font-size:28px;color:#22407f;margin:0}@page{margin:14mm}}
</style>`);

const SCRIPT = raw(`<script>
function toast(msg,ok=true,opts={}){document.querySelectorAll('.toast').forEach(x=>x.remove());const wait=ok&&/…$/.test(msg);const ms=opts.duration??(wait?0:ok?4000:7000);const t=document.createElement('div');t.className='toast'+(ok?'':' bad')+(wait?' wait':'');t.setAttribute('role',ok?'status':'alert');const ic=wait?'<span class="t-spin"></span>':ok?'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':'<svg viewBox="0 0 24 24"><path d="M12 7v6M12 16.5v.5"/></svg>';t.innerHTML='<span class="t-ic">'+ic+'</span><span class="t-msg"></span><span class="t-act"></span><button class="t-x" aria-label="Fermer">×</button>'+(ms?'<i class="t-bar"></i>':'');t.querySelector('.t-msg').textContent=msg;let timer,left=ms,start;const close=()=>{clearTimeout(timer);t.classList.add('out');setTimeout(()=>t.remove(),180)};for(const a of opts.actions||[]){const b=document.createElement('button');b.className='t-btn';b.textContent=a.label;b.onclick=async()=>{close();try{await a.onClick?.()}catch(e){toast(e.message,false)}};t.querySelector('.t-act').appendChild(b)}t.querySelector('.t-x').onclick=close;const bar=t.querySelector('.t-bar');const run=()=>{if(!ms)return;start=Date.now();timer=setTimeout(close,left);if(bar){bar.style.transition='transform '+left+'ms linear';bar.style.transform='scaleX(0)'}};const pause=()=>{if(!ms||!start)return;clearTimeout(timer);left-=Date.now()-start;start=0;if(bar){bar.style.transition='none';bar.style.transform='scaleX('+left/ms+')'}};t.onmouseenter=pause;t.onmouseleave=run;t.addEventListener('focusin',pause);t.addEventListener('focusout',run);document.body.appendChild(t);requestAnimationFrame(()=>requestAnimationFrame(run));return{close}}
(()=>{const u=new URL(location.href),ok=u.searchParams.get('ok'),err=u.searchParams.get('err');if(ok||err){toast(ok||err,!!ok);u.searchParams.delete('ok');u.searchParams.delete('err');history.replaceState(null,'',u.pathname+(u.search||''))}})();
document.querySelectorAll('pre').forEach(p=>{const b=document.createElement('button');b.className='copy';b.textContent='Copier';b.onclick=()=>{navigator.clipboard.writeText(p.firstChild.textContent.trim());b.textContent='Copié ✓';toast('Correctif copié')};p.appendChild(b)});
const ov=document.getElementById('ov');
function matrix(){const c=document.getElementById('mx'),x=c.getContext('2d');const f=()=>{c.width=innerWidth;c.height=innerHeight};f();addEventListener('resize',f);const ch='01アイウエオカキクケコサシスセソ<>/{}#$%&*ABCDEF0123456789'.split(''),fs=15;let d=Array(Math.ceil(innerWidth/fs)).fill(0).map(()=>Math.random()*-50);setInterval(()=>{x.fillStyle='rgba(5,11,22,.12)';x.fillRect(0,0,c.width,c.height);x.font=fs+'px monospace';d.forEach((y,i)=>{x.fillStyle=Math.random()>.975?'#e9fffa':'#1fbf9f';x.fillText(ch[Math.random()*ch.length|0],i*fs,y*fs);d[i]=y*fs>c.height&&Math.random()>.975?0:y+1})},45)}
function runScanFx(host){ov.classList.add('on');requestAnimationFrame(()=>ov.classList.add('in'));document.getElementById('tg').textContent=host||'—';
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)matrix();
const h=host||'cible',z=h.split('.').slice(-2).join('.');const L=[['d','$ scanalis --passive --target '+h],['k','[DNS] résolution A/AAAA '+h],['','[SSRF] vérification des plages IP privées… ok'],['k','[TLS] poignée de main TLS sur '+h+':443'],['','[TLS] lecture du certificat dans les journaux CT'],['k','[HTTP] GET http://'+h+'/ → suivi des redirections'],['','[HSTS] Strict-Transport-Security ?'],['','[CSP] analyse de script-src / default-src'],['w','[XSS] recherche de unsafe-inline / unsafe-eval'],['','[CLICKJACK] X-Frame-Options / frame-ancestors'],['','[COOKIES] Secure · HttpOnly · SameSite'],['w','[CORS] Access-Control-Allow-Origin: * ?'],['','[MIXED] ressources chargées en http://'],['k','[DNS] TXT '+z+' → SPF'],['k','[DNS] TXT _dmarc.'+z+' → DMARC'],['','[DNSSEC] validation de la chaîne de confiance'],['','[CAA] autorités de certification autorisées'],['','[EXPOSE] /.well-known/security.txt'],['w','[FINGERPRINT] versions serveur exposées'],['k','[SCORE] pondération des contrôles…']];
const term=document.getElementById('term'),pg=document.getElementById('pg'),pt=document.getElementById('pt'),st=ov.querySelector('.st-txt');let i=0;
const tick=()=>{if(i>=L.length){st.textContent='Calcul de la note…';return}const [c,t]=L[i++];const e=document.createElement('div');if(c)e.className=c;e.textContent=t;term.appendChild(e);while(term.children.length>9)term.firstChild.remove();const p=Math.min(96,Math.round(i/L.length*96));pg.style.width=p+'%';pt.textContent=p;st.textContent=t.indexOf('] ')>0?t.slice(t.indexOf('] ')+2):t.slice(2);setTimeout(tick,260+Math.random()*380)};tick()}
document.querySelectorAll('form[data-scan]').forEach(f=>f.addEventListener('submit',()=>runScanFx((f.querySelector('[name=host]')||{}).value)));
addEventListener('pageshow',e=>{if(e.persisted)ov.classList.remove('on','in')});
</script>`);

export type LayoutOpts = { user?: { email: string } | null; balance?: number; admin?: boolean; sitekey?: string; active?: string };

export function layout(title: string, body: H, o: LayoutOpts = {}) {
  const nl = (href: string, label: string, key: string, cls = '') => html`<a class="nl ${cls} ${o.active === key ? 'on' : ''}" href="${href}">${label}</a>`;
  return html`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Scanalis</title><meta name="description" content="Vérifiez la sécurité de votre site web : note de A à F et correctifs prêts à copier.">
<link rel="icon" href="/favicon.svg"><meta name="theme-color" content="#15254a">${CSS}
${o.sitekey ? raw('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>') : ''}</head><body>
<header><div class="wrap nav"><a class="brand" href="/">${LOGO}Scanalis</a>
${o.user ? html`${nl('/compte', 'Analyses', 'compte')}${nl('/domaines', 'Domaines', 'domaines', 'hide-m')}${o.admin ? nl('/admin', 'Super admin', 'admin') : ''}` : html`${nl('/#fonctions', 'Fonctions', '', 'hide-m')}${nl('/#tarifs', 'Tarifs', '')}`}
<span class="sp"></span>
${o.user ? html`<a class="pill ${o.admin ? 'adm' : ''}" href="/compte#credits" title="${o.user.email}">${o.admin ? '∞ Illimité' : `${o.balance ?? 0} crédit${(o.balance ?? 0) > 1 ? 's' : ''}`}</a>
<form method="post" action="/deconnexion" style="margin:0"><button class="btn ghost sm" title="Déconnexion">${ICON.user} Quitter</button></form>`
    : html`<a class="btn sm" href="/connexion">Se connecter</a>`}
</div></header><main><div class="wrap">${body}</div></main>
<footer><div class="wrap">${LOGO}<span>Scanalis — un service AMN CONSEIL</span><span class="sp"></span><a href="/bot">Notre robot</a><a href="/cgu">CGU</a></div></footer>
<div id="ov"><canvas id="mx"></canvas><div class="cy">
<div class="radar"><i class="sweep"></i><i class="blip b1"></i><i class="blip b2"></i><i class="blip b3"></i></div>
<div class="glitch" data-t="ANALYSE EN COURS">ANALYSE EN COURS</div><div class="tgt">cible : <b id="tg">—</b></div>
<div class="term" id="term"></div><div class="prog"><i id="pg"></i></div><div class="pct"><span id="pt">0</span>% · <span class="st-txt">Initialisation…</span></div></div></div>
${SCRIPT}</body></html>`;
}

export function scanForm(sitekey?: string, cost: number | string = COSTS.passive) {
  return html`<form method="post" action="/scan" class="row" data-scan>
<input type="text" name="host" placeholder="votre-site.fr" required autocomplete="off" inputmode="url">
<input type="hidden" name="kind" value="passive">
${sitekey ? html`<div class="cf-turnstile" data-sitekey="${sitekey}" data-size="flexible"></div>` : ''}
<button class="btn">${ICON.radar} Analyser${cost === 0 ? '' : html` · ${cost} cr.`}</button></form>`;
}

export function pricing(loggedIn: boolean) {
  return html`<div class="grid3">${PACKS.map((p, i) => html`<div class="card plan ${i === 1 ? 'pop' : ''}" style="margin:0">${i === 1 ? html`<span class="badge">Le plus choisi</span>` : ''}
<h3>${p.label}</h3><div class="price">${(p.priceCents / 100).toFixed(0)} €</div><div class="mut small">${(p.priceCents / 100 / p.credits).toFixed(2).replace('.', ',')} € / analyse passive</div>
<div style="margin-top:16px">${loggedIn ? html`<form method="post" action="/achat/${p.id}"><button class="btn ${i === 1 ? '' : 'sec'}" style="width:100%">Acheter</button></form>` : html`<a class="btn ${i === 1 ? '' : 'sec'}" style="width:100%" href="/connexion">Commencer</a>`}</div></div>`)}</div>
<p class="mut small" style="text-align:center;margin-top:14px">Passive : ${COSTS.passive} crédit · Approfondie (domaine vérifié) : ${COSTS.active} crédits · Surveillance : ${COSTS.monitor} crédit par contrôle · Paiement sécurisé Stripe</p>`;
}

export function landing(loggedIn: boolean, freeCredits: string, sitekey?: string) {
  const feat = (ic: any, t: string, d: string) => html`<div class="card feat" style="margin:0"><div class="fi">${ic}</div><h3>${t}</h3><p class="mut" style="margin:0">${d}</p></div>`;
  return html`<section class="hero"><span class="eyebrow">${ICON.shield} Audit de sécurité web en 10 secondes</span>
<h1>Votre site est-il vraiment protégé&nbsp;?</h1>
<p>HTTPS, certificat, en-têtes, cookies, DNS et e-mail : une note de A à F et des correctifs prêts à copier-coller.</p>
${loggedIn ? scanForm(sitekey) : html`<form method="post" action="/essai" class="row" data-scan><input type="text" name="host" placeholder="votre-site.fr" required autocomplete="off" inputmode="url"><button class="btn">${ICON.radar} Analyser gratuitement</button></form>`}
<div class="ticks"><span>Aperçu gratuit sans compte</span><span>${freeCredits} rapports complets offerts</span><span>Sans intrusion</span></div></section>
<div class="sec-t" id="fonctions"><h2>Tout ce qu'un attaquant voit, en un rapport</h2><p>Les contrôles que font les auditeurs, sans le jargon.</p></div>
<div class="grid3">
${feat(ICON.lock, 'HTTPS & certificat', 'Redirection, HSTS, expiration du certificat, contenu mixte.')}
${feat(ICON.shield, 'En-têtes de sécurité', 'CSP, clickjacking, nosniff, Referrer et Permissions-Policy, CORS.')}
${feat(ICON.bolt, 'DNS & e-mail', 'SPF, DMARC, DNSSEC, CAA : empêchez l\'usurpation de votre domaine.')}
${feat(ICON.radar, 'CMS & extensions', 'WordPress, PHP et extensions obsolètes détectés et comparés aux dernières versions.')}
${feat(ICON.user, 'RGPD', 'Traceurs sans consentement, cookies posés d\'office, mentions légales.')}
${feat(ICON.code, 'API & badge', 'Automatisez vos analyses et affichez votre note sur votre site.')}
${feat(ICON.code, 'Correctifs copiables', 'Pour chaque point : la ligne nginx, Apache ou DNS à ajouter.')}
${feat(ICON.bell, 'Surveillance', 'Contrôle quotidien ou hebdo, alerte si la note baisse ou le certificat expire.')}
${feat(ICON.share, 'Rapport partageable', 'Lien public et export PDF pour votre prestataire ou votre client.')}
</div>
<div class="sec-t" id="tarifs"><h2>Payez à l'analyse, sans abonnement</h2><p>Des crédits qui n'expirent pas.</p></div>
${pricing(loggedIn)}`;
}

const ORDER: Category[] = ['vulns', 'files', 'ports', 'tls', 'https', 'headers', 'cookies', 'cms', 'privacy', 'dns', 'exposure'];
const ST = { pass: 'Conforme', warn: 'À améliorer', fail: 'Critique', info: 'Info' } as const;
const GCOL: Record<string, string> = { A: '#1f9d6b', B: '#5f9e2f', C: '#c9a21a', D: '#e07a1f', E: '#d6453d', F: '#8e1f28' };

function ring(grade: string, score: number) {
  const c = 2 * Math.PI * 56, off = c * (1 - score / 100);
  return raw(`<div class="ring"><svg width="132" height="132"><circle cx="66" cy="66" r="56" fill="none" stroke="var(--line)" stroke-width="10"/><circle cx="66" cy="66" r="56" fill="none" stroke="${GCOL[grade] ?? '#888'}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg><b style="color:${GCOL[grade]}">${grade}</b><small>${score}/100</small></div>`);
}

export function report(r: ScanResult, meta: { date: number; shareUrl?: string; owner: boolean; scanId: string }) {
  const counts = { fail: 0, warn: 0, pass: 0 };
  r.checks.forEach((c) => c.status in counts && counts[c.status as keyof typeof counts]++);
  const byCat = (cat: Category) => r.checks.filter((c) => c.category === cat).sort((a, b) => rank(a) - rank(b));
  const catPct = (cat: Category) => { const cs = byCat(cat).filter((c) => c.status !== 'info'); return cs.length ? Math.round((cs.filter((c) => c.status === 'pass').length / cs.length) * 100) : 100; };
  return html`<div class="cover"><div class="row" style="justify-content:space-between">${LOGO}<b>Scanalis · AMN CONSEIL</b></div>
<h1>Rapport de sécurité</h1><h2>${r.hostname}</h2><p>Note ${r.grade} — ${r.score}/100</p><p class="mut">${new Date(meta.date).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })}</p>
<p class="mut small">Analyse passive des éléments publiquement accessibles. Document confidentiel.</p></div>
<div class="card"><div class="row" style="gap:28px;align-items:center">${ring(r.grade, r.score)}
<div style="flex:1;min-width:240px"><div class="mut small">Rapport de sécurité</div><h1 style="font-size:32px;margin:2px 0 10px">${r.hostname}</h1>
<div class="row small" style="gap:8px"><span class="st fail">${counts.fail} critique${counts.fail > 1 ? 's' : ''}</span><span class="st warn">${counts.warn} à améliorer</span><span class="st pass">${counts.pass} conforme${counts.pass > 1 ? 's' : ''}</span></div>
<div class="mut small" style="margin-top:10px">Analyse ${r.deep ? 'approfondie' : 'passive'} du ${new Date(meta.date).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })} · ${(r.durationMs / 1000).toFixed(1)} s</div></div>
${meta.owner ? html`<div class="noprint" style="display:flex;flex-direction:column;gap:8px;min-width:200px">
<button class="btn sec" onclick="print()">Exporter en PDF</button>
${meta.shareUrl ? html`<button class="btn sec" onclick="navigator.clipboard.writeText('${meta.shareUrl}');toast('Lien de partage copié')">${ICON.share} Copier le lien</button>` : html`<form method="post" action="/scan/${meta.scanId}/partage"><button class="btn sec" style="width:100%">${ICON.share} Créer un lien de partage</button></form>`}
<form method="post" action="/badge"><input type="hidden" name="host" value="${r.hostname}"><button class="btn sec" style="width:100%">Badge pour mon site</button></form>
<form method="post" action="/scan" data-scan><input type="hidden" name="host" value="${r.hostname}"><input type="hidden" name="kind" value="passive"><button class="btn" style="width:100%">Relancer</button></form>
</div>` : ''}</div>
<div style="margin-top:22px">${ORDER.filter((cat) => byCat(cat).length).map((cat) => html`<div class="cat"><span>${CATEGORY_LABEL[cat]}</span><div class="bar"><i style="width:${catPct(cat)}%"></i></div><b class="small">${catPct(cat)}%</b></div>`)}</div></div>
${ORDER.filter((cat) => byCat(cat).length).map((cat) => html`<div class="card"><h2>${CATEGORY_LABEL[cat]}</h2>${byCat(cat).map(checkHtml)}</div>`)}`;
}

const rank = (c: Check) => ({ fail: 0, warn: 1, info: 2, pass: 3 })[c.status];

function checkHtml(c: Check) {
  return html`<details class="chk" ${c.status === 'fail' ? 'open' : ''}><summary><span class="st ${c.status}">${ST[c.status]}</span><b>${c.title}</b></summary>
<div class="body"><p>${c.detail}</p>${c.fix ? html`<pre>${c.fix}</pre>` : ''}</div></details>`;
}

export const gradeBadge = (g: string | null) => (g ? html`<span class="grade g${g}">${g}</span>` : html`<span class="mut">—</span>`);
