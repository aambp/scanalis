import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import { CATEGORY_LABEL, type Category, type Check, type ScanResult } from './scan/types';
import { PACKS, COSTS } from './lib';
import { aiButton } from './pro';
import { docFor } from './help';
import { type Infra, sev } from './infra';

type H = HtmlEscapedString | Promise<HtmlEscapedString> | string;

export const LOGO = raw(`<svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lgc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2ad4c0"/><stop offset="1" stop-color="#2a9fd6"/></linearGradient></defs><path d="M32 4 9 13v16c0 15 10 26 23 31 13-5 23-16 23-31V13z" fill="#0b1630" stroke="url(#lgc)" stroke-width="3.4"/><path d="M19 31h8l4-9 5 17 4-8h5" fill="none" stroke="url(#lgc)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);

const I = (d: string) => raw(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
export const ICON = {
  grid: I('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  globe: I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  crown: I('<path d="m3 8 4 4 5-7 5 7 4-4-2 11H5z"/>'),
  sun: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: I('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  coin: I('<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5v1.5M12 16v1.5"/>'),
  logout: I('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>'),
  key: I('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>'),
  lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  radar: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 19 5"/>'),
  bell: I('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
  bolt: I('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  code: I('<path d="m8 8-5 4 5 4M16 8l5 4-5 4"/>'),
  share: I('<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 11 7.6-3.8M8.2 13l7.6 3.8"/>'),
  shield: I('<path d="M12 3 5 6v5c0 4.5 3 8.2 7 9.5 4-1.3 7-5 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>'),
  user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
};

const CSS = raw(`<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet"><style>
:root{--bg:#050a14;--bg2:#0a1324;--card:rgba(15,25,46,.72);--card2:rgba(20,33,60,.6);--line:rgba(120,170,220,.12);--line2:rgba(42,163,156,.35);
--txt:#e6eefb;--mut:#8796b3;--a:#2ad4c0;--a2:#2a9fd6;--p:#22407f;--ok:#22d39a;--warn:#ffb547;--bad:#ff4d6d;--glow:0 0 0 1px rgba(42,212,192,.18),0 10px 40px rgba(0,0,0,.45);--r:18px;
--mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
--hdr:rgba(10,18,34,.72);--tabs:rgba(255,255,255,.035);--menu:rgba(12,21,40,.96);--shd:rgba(0,0,0,.45);--inp:rgba(3,8,18,.6);--trk:rgba(255,255,255,.07);--sec:rgba(255,255,255,.04);
--hero:linear-gradient(160deg,rgba(18,34,66,.9),rgba(6,14,30,.95));--heroTxt:#a9b8d4;--h1:linear-gradient(180deg,#fff,#a9c3e6)}
[data-theme=light]{--bg:#eef2f8;--bg2:#fff;--card:rgba(255,255,255,.88);--card2:#f6f8fc;--line:rgba(20,45,90,.10);--line2:rgba(20,160,150,.35);--txt:#0d1830;--mut:#5a6a86;
--a:#0fa99a;--a2:#1f86c4;--ok:#0f9f6e;--warn:#c27a00;--bad:#d92d4f;--glow:0 1px 2px rgba(20,40,80,.05),0 10px 30px rgba(20,40,80,.07);
--hdr:rgba(255,255,255,.78);--tabs:rgba(20,45,90,.045);--menu:rgba(255,255,255,.97);--shd:rgba(20,40,80,.12);--inp:#fff;--trk:rgba(20,45,90,.08);--sec:#fff;
--hero:linear-gradient(160deg,#ffffff,#e8f3f6);--heroTxt:#4c5d7a;--h1:linear-gradient(180deg,#0d1830,#22407f)}
*{box-sizing:border-box}html{scroll-behavior:smooth;background:var(--bg)}
body{margin:0;font:15px/1.6 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--txt);-webkit-font-smoothing:antialiased;min-height:100vh;
background:radial-gradient(900px 500px at 85% -10%,rgba(42,159,214,.16),transparent 60%),radial-gradient(800px 500px at -10% 20%,rgba(42,212,192,.10),transparent 60%),var(--bg);transition:background .3s,color .3s}
body:before{content:"";position:fixed;inset:0;pointer-events:none;z-index:-1;background-image:linear-gradient(rgba(120,170,220,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(120,170,220,.05) 1px,transparent 1px);background-size:44px 44px;mask-image:linear-gradient(180deg,#000,transparent 85%)}
a{color:var(--a)}.ico{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.wrap{max-width:1120px;margin:0 auto;padding:0 22px}
header{position:sticky;top:12px;z-index:20;margin:12px auto 0;max-width:1160px;padding:0 16px}
.nav{display:flex;align-items:center;gap:10px;height:62px;padding:0 10px 0 16px;border-radius:18px;background:var(--hdr);backdrop-filter:blur(18px) saturate(160%);border:1px solid var(--line);box-shadow:0 10px 30px var(--shd),inset 0 1px 0 rgba(255,255,255,.05)}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:18px;letter-spacing:-.02em;color:var(--txt);text-decoration:none;margin-right:10px}.brand span{display:flex;flex-direction:column;line-height:1}
.brand .acc{color:var(--a);font-weight:800}.brand span{display:block}.brand i{display:block;font:600 9.5px var(--mono);font-style:normal;letter-spacing:.16em;color:var(--a);text-transform:uppercase;margin-top:4px}.brand svg{filter:drop-shadow(0 0 10px rgba(42,212,192,.45))}
.tabs{display:flex;gap:2px;padding:4px;border-radius:13px;background:var(--tabs);border:1px solid var(--line)}
.nl{display:flex;align-items:center;gap:7px;color:var(--mut);text-decoration:none;font-weight:600;font-size:13.5px;padding:7px 12px;border-radius:10px;transition:.15s}.nl .ico{width:17px;height:17px}
.nl:hover{color:var(--txt)}.nl.on{color:var(--txt);background:var(--card);box-shadow:0 1px 2px var(--shd),inset 0 0 0 1px var(--line2)}.nl.on .ico{color:var(--a)}
.iconbtn{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;border:1px solid var(--line);background:var(--tabs);color:var(--mut);cursor:pointer;transition:.15s}.iconbtn:hover{color:var(--txt);border-color:var(--line2)}
[data-theme=dark] .i-sun,[data-theme=light] .i-moon{display:grid}[data-theme=dark] .i-moon,[data-theme=light] .i-sun{display:none}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--a);box-shadow:0 0 8px var(--a);animation:pu 2s infinite}@keyframes pu{50%{opacity:.35}}
details.me{position:relative}details.me summary{list-style:none;cursor:pointer}details.me summary::-webkit-details-marker{display:none}
.av{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,#2ad4c0,#2a9fd6);color:#04121c;font:800 13px var(--mono);box-shadow:0 0 0 2px var(--bg),0 0 0 3px rgba(42,212,192,.4)}
.menu{position:absolute;right:0;top:calc(100% + 10px);width:250px;padding:8px;border-radius:16px;background:var(--menu);border:1px solid var(--line);box-shadow:0 20px 50px var(--shd);backdrop-filter:blur(18px);animation:cin .18s ease-out}
.menu .who{display:flex;gap:10px;align-items:center;padding:8px 8px 12px;border-bottom:1px solid var(--line);margin-bottom:6px}.menu .who b{display:block;font-size:14px}.menu .who small{color:var(--mut);font-size:12px}
.menu a,.menu button{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border-radius:10px;color:var(--txt);text-decoration:none;font:600 13.5px Inter,system-ui;background:none;border:0;cursor:pointer}.menu .ico{width:17px;height:17px;color:var(--mut)}
.menu a:hover,.menu button:hover{background:var(--tabs)}.menu form{margin:6px 0 0;padding-top:6px;border-top:1px solid var(--line)}.menu button{color:var(--bad)}.menu button .ico{color:var(--bad)}
[data-theme=light] .pill.adm{color:#05514b;box-shadow:inset 0 0 0 1px rgba(15,169,154,.45)}[data-theme=light] .brand svg{filter:none}
@media(max-width:760px){.nl span{display:none}.brand .acc{color:var(--a);font-weight:800}.brand span{display:block}.brand i{display:block;display:none}.nav{gap:6px}}
.sp{flex:1}.pill{display:inline-flex;align-items:center;gap:6px;font:700 12.5px var(--mono);padding:7px 12px;border-radius:99px;background:rgba(42,212,192,.12);color:var(--a);text-decoration:none;box-shadow:inset 0 0 0 1px rgba(42,212,192,.3)}
.pill.adm{background:linear-gradient(135deg,rgba(42,212,192,.25),rgba(42,159,214,.25));color:#dffcf8;box-shadow:inset 0 0 0 1px rgba(42,212,192,.5),0 0 18px rgba(42,212,192,.25)}
main{padding:30px 0 80px;animation:pg .5s ease-out}@keyframes pg{from{opacity:0;transform:translateY(10px)}}
.card{position:relative;background:var(--card);transition:background .3s;border:1px solid var(--line);border-radius:var(--r);padding:26px;margin-bottom:18px;box-shadow:var(--glow);backdrop-filter:blur(10px);animation:cin .55s ease-out both}
.card:nth-child(2){animation-delay:.05s}.card:nth-child(3){animation-delay:.1s}.card:nth-child(4){animation-delay:.15s}.card:nth-child(5){animation-delay:.2s}.card:nth-child(n+6){animation-delay:.25s}
@keyframes cin{from{opacity:0;transform:translateY(12px)}}
h1{font-size:clamp(30px,4.6vw,52px);line-height:1.05;letter-spacing:-.035em;margin:0 0 14px;font-weight:800}h2{font-size:19px;letter-spacing:-.01em;margin:0 0 16px;font-weight:700}h3{margin:0 0 6px;font-size:16px}
.k{font:600 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--a)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:linear-gradient(135deg,#2ad4c0,#2a9fd6);color:#04121c;border:0;border-radius:12px;padding:12px 20px;font:inherit;font-weight:800;cursor:pointer;text-decoration:none;white-space:nowrap;transition:transform .15s,box-shadow .2s;box-shadow:0 0 0 1px rgba(255,255,255,.08) inset,0 8px 28px rgba(42,212,192,.3)}
.btn:hover{transform:translateY(-1px);box-shadow:0 0 0 1px rgba(255,255,255,.15) inset,0 10px 36px rgba(42,212,192,.45)}
.btn.sec{background:var(--sec);color:var(--txt);box-shadow:inset 0 0 0 1px var(--line);font-weight:700}.btn.sec:hover{background:var(--tabs);box-shadow:inset 0 0 0 1px var(--line2)}
.btn.sm{padding:7px 12px;font-size:13px;border-radius:10px}.btn.ghost{background:transparent;color:var(--mut);box-shadow:none;padding:8px 10px;font-weight:600}.btn.ghost:hover{color:var(--txt)}
.btn[disabled]{opacity:.45;cursor:not-allowed;transform:none}
input[type=text],input[type=email],input[type=number],select{font:inherit;color:var(--txt);background:var(--inp);padding:12px 14px;border:1px solid var(--line);border-radius:12px;width:100%;outline:none;transition:.15s}
input::placeholder{color:var(--mut);opacity:.7}input:focus,select:focus{border-color:var(--a);box-shadow:0 0 0 4px rgba(42,212,192,.15)}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.row>input{flex:1;min-width:180px}.mut{color:var(--mut)}.small{font-size:13px}code{font-family:var(--mono);font-size:.92em}
.hero{position:relative;overflow:hidden;border-radius:26px;padding:clamp(34px,6vw,72px);background:var(--hero);border:1px solid var(--line2);box-shadow:0 0 0 1px rgba(42,212,192,.1),0 30px 80px rgba(0,0,0,.5),0 0 80px rgba(42,212,192,.08) inset;margin-bottom:34px}
.hero:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(42,212,192,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(42,212,192,.07) 1px,transparent 1px);background-size:32px 32px;mask-image:radial-gradient(ellipse at 75% 30%,#000 5%,transparent 70%);pointer-events:none}
.hero:after{content:"";position:absolute;left:0;right:0;height:140px;top:-140px;background:linear-gradient(180deg,transparent,rgba(42,212,192,.14),transparent);animation:hs 5s linear infinite;pointer-events:none}@keyframes hs{to{top:110%}}
.hero>*{position:relative;z-index:1}.hero h1{background:var(--h1);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p{color:var(--heroTxt);font-size:18px;max-width:640px;margin:0 0 28px}.hero .eyebrow{display:inline-flex;gap:8px;align-items:center;font:600 12px var(--mono);letter-spacing:.08em;color:var(--a);background:rgba(42,212,192,.08);box-shadow:inset 0 0 0 1px rgba(42,212,192,.3);padding:7px 13px;border-radius:99px;margin-bottom:20px}
.hero form{background:var(--inp);border:1px solid var(--line2);padding:8px;border-radius:16px;max-width:640px;box-shadow:0 0 40px rgba(42,212,192,.12)}.hero form input[type=text]{border:0;background:transparent;font-size:17px}
.hero .ticks{display:flex;gap:20px;flex-wrap:wrap;margin-top:20px;color:var(--heroTxt);font-size:14px}.hero .ticks span:before{content:"▸ ";color:var(--a);font-weight:800}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.grid4{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px}
.feat{transition:.2s}.feat:hover{border-color:var(--line2);transform:translateY(-3px)}.feat .fi{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:rgba(42,212,192,.1);color:var(--a);box-shadow:inset 0 0 0 1px rgba(42,212,192,.3),0 0 20px rgba(42,212,192,.15);margin-bottom:14px}
.sec-t{text-align:center;margin:56px 0 22px}.sec-t p{color:var(--mut);margin:0}
.price{font-size:40px;font-weight:800;letter-spacing:-.04em}.plan{text-align:center}.plan.pop{border-color:var(--a);box-shadow:0 0 0 1px var(--a),0 0 50px rgba(42,212,192,.2)}
.badge{position:absolute;top:-12px;left:50%;transform:translateX(-50%);background:linear-gradient(135deg,#2ad4c0,#2a9fd6);color:#04121c;font:800 11px var(--mono);letter-spacing:.06em;padding:4px 12px;border-radius:99px;text-transform:uppercase}
table{width:100%;border-collapse:collapse}td,th{padding:12px 8px;border-bottom:1px solid var(--line);text-align:left;font-size:14px;vertical-align:middle}th{color:var(--mut);font:600 11px var(--mono);text-transform:uppercase;letter-spacing:.1em}tr:last-child td{border-bottom:0}tr:hover td{background:var(--tabs)}
.tbl{overflow-x:auto}
.grade{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;color:#fff;font-weight:800;font-family:var(--mono)}
.gA{background:#18b884;box-shadow:0 0 16px rgba(24,184,132,.45)}.gB{background:#6fae2f;box-shadow:0 0 16px rgba(111,174,47,.4)}.gC{background:#d6a51a;box-shadow:0 0 16px rgba(214,165,26,.4)}.gD{background:#ea7a1f;box-shadow:0 0 16px rgba(234,122,31,.45)}.gE{background:#ff4d6d;box-shadow:0 0 16px rgba(255,77,109,.45)}.gF{background:#b3123a;box-shadow:0 0 16px rgba(179,18,58,.5)}
.ring{position:relative;width:150px;height:150px;flex:none}.ring svg{transform:rotate(-90deg);overflow:visible}.ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:62px;font-weight:800;letter-spacing:-.05em}
.ring small{position:absolute;bottom:26px;left:0;right:0;text-align:center;font:600 12px var(--mono);color:var(--mut)}.ring circle:last-child{animation:rg 1.6s cubic-bezier(.2,.8,.2,1) both}@keyframes rg{from{stroke-dashoffset:351.86}}
.kpi{display:flex;flex-direction:column;gap:2px}.kpi b{font-size:30px;letter-spacing:-.03em}.kpi span{color:var(--mut);font:500 12px var(--mono);text-transform:uppercase;letter-spacing:.06em}
.bar{height:6px;border-radius:99px;background:var(--trk);overflow:hidden}.bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#2ad4c0,#2a9fd6);box-shadow:0 0 12px rgba(42,212,192,.6);animation:bw 1.3s ease-out both}@keyframes bw{from{width:0!important}}
.cats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-top:24px}
.cat{background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:14px 16px;text-decoration:none;color:var(--txt);transition:.2s}.cat:hover{border-color:var(--line2);transform:translateY(-2px)}
.cat .ct{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:10px;font-size:13px;font-weight:600}.cat .ct b{font:700 18px var(--mono)}
.cat.good .ct b{color:var(--ok)}.cat.mid .ct b{color:var(--warn)}.cat.low .ct b{color:var(--bad)}.cat.low .bar i{background:linear-gradient(90deg,#ff4d6d,#ff8a5b);box-shadow:0 0 12px rgba(255,77,109,.6)}.cat.mid .bar i{background:linear-gradient(90deg,#ffb547,#ffd36e);box-shadow:0 0 12px rgba(255,181,71,.5)}
details.chk{border-top:1px solid var(--line);border-left:3px solid transparent;margin-left:-26px;padding-left:23px;transition:background .15s}details.chk:first-of-type{border-top:0}
details.chk.fail{border-left-color:var(--bad)}details.chk.warn{border-left-color:var(--warn)}details.chk.pass{border-left-color:rgba(34,211,154,.35)}details.chk:hover{background:var(--tabs)}
details.chk summary{list-style:none;cursor:pointer;display:flex;gap:14px;align-items:center;padding:15px 2px}
details.chk summary::-webkit-details-marker{display:none}details.chk summary:after{content:"›";margin-left:auto;color:var(--mut);font-size:20px;transition:transform .2s}details[open].chk summary:after{transform:rotate(90deg)}
.chk .body{padding:0 2px 18px 118px}.chk .body p{margin:0;color:var(--mut)}
.st{display:inline-block;min-width:104px;font:700 11px var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:4px 10px;border-radius:8px;text-align:center}
.st.pass{background:rgba(34,211,154,.1);color:var(--ok);box-shadow:inset 0 0 0 1px rgba(34,211,154,.3)}.st.warn{background:rgba(255,181,71,.1);color:var(--warn);box-shadow:inset 0 0 0 1px rgba(255,181,71,.3)}
.st.fail{background:rgba(255,77,109,.12);color:var(--bad);box-shadow:inset 0 0 0 1px rgba(255,77,109,.35)}.st.info{background:var(--tabs);color:var(--mut);box-shadow:inset 0 0 0 1px var(--line)}
pre{background:#02060e;color:#bdf7ec;padding:15px;border-radius:12px;overflow:auto;font:13px/1.6 var(--mono);position:relative;margin:12px 0 0;border:1px solid var(--line)}
.copy{position:absolute;top:8px;right:8px;font:600 11px var(--mono);padding:5px 10px;border-radius:8px;border:0;background:rgba(42,212,192,.15);color:var(--a);cursor:pointer}
.alert{padding:14px 16px;border-radius:12px;background:rgba(42,212,192,.08);border:1px solid var(--line2);margin-bottom:16px}.alert.err{background:rgba(255,77,109,.08);border-color:rgba(255,77,109,.35)}
.empty{text-align:center;padding:30px;color:var(--mut)}
footer{color:var(--mut);font-size:13px;padding:28px 0;border-top:1px solid var(--line)}footer .wrap{display:flex;gap:14px;flex-wrap:wrap;align-items:center}
.radar{position:relative;width:130px;height:130px;margin:0 auto 18px;border-radius:50%;border:1px solid rgba(42,212,192,.5);box-shadow:0 0 30px rgba(42,212,192,.2),inset 0 0 30px rgba(42,212,192,.1);background:radial-gradient(circle,transparent 30%,rgba(42,212,192,.1) 31%,transparent 32%,transparent 60%,rgba(42,212,192,.1) 61%,transparent 62%),linear-gradient(0deg,transparent 49.5%,rgba(42,212,192,.25) 50%,transparent 50.5%),linear-gradient(90deg,transparent 49.5%,rgba(42,212,192,.25) 50%,transparent 50.5%)}
.sweep{position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(42,212,192,.6),transparent 70deg);animation:sp 2.2s linear infinite}
.blip{position:absolute;width:7px;height:7px;border-radius:50%;background:#5ff2d8;box-shadow:0 0 10px #5ff2d8;animation:bl 2.2s infinite}.b1{top:28%;left:62%}.b2{top:64%;left:30%;animation-delay:.8s}.b3{top:44%;left:76%;animation-delay:1.5s;background:#ff6b7a;box-shadow:0 0 10px #ff6b7a}
@keyframes bl{0%,100%{opacity:0}10%,40%{opacity:1}}@keyframes sp{to{transform:rotate(360deg)}}
#ov{position:fixed;inset:0;z-index:50;display:none;place-items:center;background:#03070f;color:#b9fbe9;font-family:var(--mono);opacity:0;transition:opacity .35s}#ov.on{display:grid}#ov.in{opacity:1}
#mx{position:absolute;inset:0;width:100%;height:100%;opacity:.28}
#ov:after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px)}
.cy{position:relative;width:min(980px,94vw);display:grid;grid-template-columns:250px 1fr;gap:22px;padding:26px;border:1px solid rgba(42,212,192,.35);border-radius:20px;background:rgba(4,12,26,.82);box-shadow:0 0 0 1px rgba(42,212,192,.1),0 0 80px rgba(42,212,192,.18),inset 0 0 50px rgba(42,212,192,.05);backdrop-filter:blur(4px)}
.cy .side{text-align:center;display:flex;flex-direction:column;gap:12px}
.glitch{position:relative;font-weight:800;font-size:15px;letter-spacing:.22em;color:#e9fffa;text-shadow:0 0 12px rgba(95,242,216,.6)}
.glitch:before,.glitch:after{content:attr(data-t);position:absolute;inset:0;overflow:hidden}
.glitch:before{color:#ff3d6e;clip-path:inset(0 0 60% 0);animation:g1 2.4s infinite steps(2)}.glitch:after{color:#2ad6ff;clip-path:inset(55% 0 0 0);animation:g2 1.9s infinite steps(2)}
@keyframes g1{0%,86%{transform:none;opacity:0}88%{transform:translate(3px,-1px);opacity:1}92%{transform:translate(-3px,1px)}96%{opacity:0}}
@keyframes g2{0%,80%{transform:none;opacity:0}83%{transform:translate(-3px,1px);opacity:1}90%{transform:translate(2px,0)}94%{opacity:0}}
.tgt{font-size:12px;color:#7fb8b1;word-break:break-all}.tgt b{color:#5ff2d8}
.ctr{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}.ctr div{background:rgba(255,255,255,.03);border:1px solid rgba(42,212,192,.15);border-radius:10px;padding:8px 4px}.ctr b{display:block;font-size:20px}.ctr span{font-size:10px;color:#7fb8b1;letter-spacing:.08em}
.ctr .o b{color:#22d39a}.ctr .w b{color:#ffb547}.ctr .x b{color:#ff4d6d}
.term{height:340px;overflow:hidden;font-size:12.5px;line-height:1.75;padding:14px 16px;border-radius:12px;background:rgba(0,0,0,.5);border:1px solid rgba(42,212,192,.2);display:flex;flex-direction:column;justify-content:flex-end}
.term div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:ln .25s ease-out}.term .tg{display:inline-block;min-width:118px;color:#2a9fd6}.term .ts{color:#3c5566;margin-right:8px}
.term .ok{color:#7af5d6}.term .warn{color:#ffcc66}.term .bad{color:#ff6b81}.term .dim{color:#6f8fa0}
.term div:last-child:after{content:"▋";margin-left:4px;color:#5ff2d8;animation:bk 1s steps(1) infinite}@keyframes bk{50%{opacity:0}}@keyframes ln{from{opacity:0;transform:translateX(-6px)}}
.prog{height:6px;margin-top:14px;border-radius:99px;background:rgba(42,212,192,.12);overflow:hidden}.prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#2ad4c0,#5ff2d8);box-shadow:0 0 12px #5ff2d8;transition:width .35s}
.pct{margin-top:8px;font-size:12px;color:#7fb8b1;display:flex;justify-content:space-between}
@media(max-width:760px){.cy{grid-template-columns:1fr}.cy .side .radar{width:90px;height:90px}.term{height:260px}}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:12px;max-width:min(520px,calc(100vw - 32px));padding:12px 12px 12px 14px;border-radius:16px;background:var(--menu);backdrop-filter:blur(10px);border:1px solid var(--line2);box-shadow:0 12px 40px var(--shd);overflow:hidden;animation:tin .22s ease-out}
.toast.out{animation:tout .18s ease-in forwards}@keyframes tin{from{opacity:0;transform:translate(-50%,12px) scale(.97)}}@keyframes tout{to{opacity:0;transform:translate(-50%,8px) scale(.98)}}
.t-ic{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(42,212,192,.15);color:var(--a)}.t-ic svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.toast.bad{border-color:rgba(255,77,109,.4)}.toast.bad .t-ic{background:rgba(255,77,109,.15);color:var(--bad)}.t-spin{width:16px;height:16px;border-radius:50%;border:2.4px solid currentColor;border-right-color:transparent;animation:sp .8s linear infinite}
.t-msg{flex:1;font-size:14px;font-weight:500}.t-act{display:flex;gap:6px}.t-btn{font:700 13px Inter,system-ui;padding:6px 12px;border-radius:99px;border:0;cursor:pointer;background:rgba(42,212,192,.15);color:var(--a)}
.toast.bad .t-btn{background:rgba(255,77,109,.15);color:var(--bad)}.t-x{border:0;background:none;color:var(--mut);font-size:20px;cursor:pointer;padding:0 4px}
.t-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;background:var(--a);transform-origin:left}.toast.bad .t-bar{background:var(--bad)}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media(max-width:720px){.nl.hide-m{display:none}.chk .body{padding-left:2px}}
.ai-out{margin-top:10px}.ai-out .aibox{border:1px solid var(--line2);background:linear-gradient(135deg,rgba(42,212,192,.07),rgba(42,159,214,.05));border-radius:14px;padding:14px 16px;font-size:14px;line-height:1.65}
.aibox p{margin:0 0 8px;color:var(--txt)}.aibox h4{margin:10px 0 4px;font-size:14px;color:var(--a)}.aibox ol,.aibox ul{margin:0 0 8px;padding-left:20px}.aibox pre{margin:6px 0 10px}
.ai-btn{color:var(--a)!important}.brandbar{border-top:3px solid var(--bc);padding:14px 20px}
.row>.ai-out{flex-basis:100%}
.ipc{font-weight:700;color:var(--a2)}.hchip{display:inline-block;margin:2px 4px 2px 0;padding:3px 8px;border-radius:8px;background:var(--tabs);border:1px solid var(--line);font-size:12px;white-space:nowrap}.hchip b{color:var(--a);font:700 10px var(--mono);margin-left:4px}
table.infra td{vertical-align:top}.kc b{color:var(--bad)}.kh b{color:#ff8a3d}.km b{color:var(--warn)}.kl b{color:var(--ok)}
details.shr summary{list-style:none;cursor:pointer}details.shr summary::-webkit-details-marker{display:none}details.shr div{max-width:260px;margin-top:6px}
.myip{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:18px;padding:9px 14px;border-radius:12px;background:var(--inp);border:1px solid var(--line2);font-size:13.5px}
.myip code{font:700 14px var(--mono);color:var(--a)}.myip a{font-weight:700;text-decoration:none;margin-left:4px}.dotlive{width:8px;height:8px;border-radius:50%;background:var(--ok);box-shadow:0 0 10px var(--ok);animation:pu 2s infinite}
.expo{padding:0;overflow:hidden;margin:0 0 22px;border-color:var(--line2)}
.expo-st{display:inline-flex;align-items:center;gap:10px;margin:10px 0 14px;padding:8px 14px;border-radius:12px;font-size:15px;background:var(--tabs);border:1px solid var(--line)}
.expo-st.bad{background:rgba(255,77,109,.12);border-color:rgba(255,77,109,.4);color:var(--bad)}.expo-st.ok{background:rgba(34,211,154,.12);border-color:rgba(34,211,154,.4);color:var(--ok)}.expo-st.warn{background:rgba(255,181,71,.12);border-color:rgba(255,181,71,.4);color:var(--warn)}
.xdot{width:10px;height:10px;border-radius:50%;background:currentColor;box-shadow:0 0 12px currentColor;animation:pu 1.6s infinite}
.expo-ip code{display:block;font:800 clamp(26px,4vw,40px)/1.1 var(--mono);letter-spacing:-.02em;color:var(--txt);margin-top:2px;word-break:break-all}
.expo-meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;font-size:14px}
.expo-r{display:flex;flex-direction:column;gap:8px}.xrow{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--tabs);border:1px solid var(--line);transition:.3s}
.xrow b{display:block;font-size:14px}.xrow small{color:var(--mut);font-size:12.5px}.xi{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;flex:none;font-weight:800;background:var(--line);color:var(--mut);animation:sp 1.2s linear infinite}
.xrow.ok .xi{background:rgba(34,211,154,.15);color:var(--ok);animation:none}.xrow.bad .xi{background:rgba(255,77,109,.15);color:var(--bad);animation:none}.xrow.warn .xi{background:rgba(255,181,71,.15);color:var(--warn);animation:none}
.xbar{all:unset;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:10px;width:100%;padding:16px 22px;cursor:pointer}
.xbar code{font:800 20px var(--mono);color:var(--txt)}.xbar .xloc{font-size:13.5px;color:var(--mut)}.xbar:hover{background:var(--tabs)}
.xstate{margin-left:auto;font:700 12px var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:5px 10px;border-radius:8px;background:var(--tabs);color:var(--mut)}
.xstate.ok{background:rgba(34,211,154,.12);color:var(--ok)}.xstate.warn{background:rgba(255,181,71,.14);color:var(--warn)}.xstate.bad{background:rgba(255,77,109,.12);color:var(--bad)}
.xmore{font-weight:700;font-size:13.5px;color:var(--a)}.xmore i{display:inline-block;font-style:normal;transition:transform .2s}.xbar[aria-expanded=true] .xmore i{transform:rotate(180deg)}
#xDot{color:var(--mut)}#xDot.ok{color:var(--ok)}#xDot.warn{color:var(--warn)}#xDot.bad{color:var(--bad)}
.xbody{display:grid;grid-template-columns:1.1fr 1fr;gap:26px;padding:4px 22px 22px;border-top:1px solid var(--line);animation:cin .3s ease-out}.xbody[hidden]{display:none}
@media(max-width:820px){.xbody{grid-template-columns:1fr}.xmore{width:100%}}
.xb{flex:1;min-width:0}.xfix{margin-top:6px}.xfix summary{cursor:pointer;font-size:12.5px;font-weight:700;color:var(--a);list-style:none}.xfix summary::-webkit-details-marker{display:none}.xfix summary:before{content:'▸ '}.xfix[open] summary:before{content:'▾ '}
.xfix ol{margin:6px 0 0;padding-left:18px;font-size:13px;line-height:1.55;color:var(--txt)}.xfix li{margin-bottom:3px}
.xscore{margin-top:16px;display:flex;align-items:center;gap:12px}.xs-bar{flex:1;height:8px;border-radius:99px;background:var(--trk);overflow:hidden}.xs-bar i{display:block;height:100%;width:0;border-radius:99px;transition:width 1.2s cubic-bezier(.2,.8,.2,1)}
.xs-bar i.ok{background:linear-gradient(90deg,#22d39a,#2ad4c0)}.xs-bar i.warn{background:linear-gradient(90deg,#ffb547,#ffd36e)}.xs-bar i.bad{background:linear-gradient(90deg,#ff4d6d,#ff8a5b)}#xLbl{font:700 13px var(--mono);white-space:nowrap}
#xAiOut{margin-top:12px}
.cover{display:none}
@media print{html,body{background:#fff!important;color:#14203b}body:before{display:none}header,footer,.noprint,#ov{display:none!important}
.card{background:#fff;box-shadow:none;border:1px solid #dde3ee;animation:none;break-inside:avoid;backdrop-filter:none}main{animation:none}.mut,.chk .body p{color:#555}pre{background:#f3f5f9;color:#14203b}
.cat{background:#f7f9fc}details.chk .body{display:block}details.chk summary:after{display:none}
.cover{display:flex;flex-direction:column;justify-content:center;min-height:92vh;break-after:page;padding:40px;border-left:10px solid #2aa39c}.cover h1{font-size:44px;margin-top:40vh;color:#14203b}.cover h2{font-size:28px;color:#22407f;margin:0}@page{margin:14mm}}
</style>`);

const SCRIPT = raw(`<script>
function toast(msg,ok=true,opts={}){document.querySelectorAll('.toast').forEach(x=>x.remove());const wait=ok&&/…$/.test(msg);const ms=opts.duration??(wait?0:ok?4000:7000);const t=document.createElement('div');t.className='toast'+(ok?'':' bad')+(wait?' wait':'');t.setAttribute('role',ok?'status':'alert');const ic=wait?'<span class="t-spin"></span>':ok?'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':'<svg viewBox="0 0 24 24"><path d="M12 7v6M12 16.5v.5"/></svg>';t.innerHTML='<span class="t-ic">'+ic+'</span><span class="t-msg"></span><span class="t-act"></span><button class="t-x" aria-label="Fermer">×</button>'+(ms?'<i class="t-bar"></i>':'');t.querySelector('.t-msg').textContent=msg;let timer,left=ms,start;const close=()=>{clearTimeout(timer);t.classList.add('out');setTimeout(()=>t.remove(),180)};for(const a of opts.actions||[]){const b=document.createElement('button');b.className='t-btn';b.textContent=a.label;b.onclick=async()=>{close();try{await a.onClick?.()}catch(e){toast(e.message,false)}};t.querySelector('.t-act').appendChild(b)}t.querySelector('.t-x').onclick=close;const bar=t.querySelector('.t-bar');const run=()=>{if(!ms)return;start=Date.now();timer=setTimeout(close,left);if(bar){bar.style.transition='transform '+left+'ms linear';bar.style.transform='scaleX(0)'}};const pause=()=>{if(!ms||!start)return;clearTimeout(timer);left-=Date.now()-start;start=0;if(bar){bar.style.transition='none';bar.style.transform='scaleX('+left/ms+')'}};t.onmouseenter=pause;t.onmouseleave=run;t.addEventListener('focusin',pause);t.addEventListener('focusout',run);document.body.appendChild(t);requestAnimationFrame(()=>requestAnimationFrame(run));return{close}}
(()=>{const u=new URL(location.href),ok=u.searchParams.get('ok'),err=u.searchParams.get('err');if(ok||err){toast(ok||err,!!ok);u.searchParams.delete('ok');u.searchParams.delete('err');history.replaceState(null,'',u.pathname+(u.search||'')+u.hash)}})();
document.querySelectorAll('pre').forEach(p=>{const b=document.createElement('button');b.className='copy';b.textContent='Copier';b.onclick=()=>{navigator.clipboard.writeText(p.firstChild.textContent.trim());b.textContent='Copié ✓';toast('Correctif copié')};p.appendChild(b)});
document.getElementById('theme').onclick=()=>{const t=document.documentElement.dataset.theme==='light'?'dark':'light';document.documentElement.dataset.theme=t;try{localStorage.setItem('sc-theme',t)}catch(e){}};
addEventListener('click',e=>{document.querySelectorAll('details.me[open]').forEach(d=>{if(!d.contains(e.target))d.removeAttribute('open')})});
function md(t){const out=document.createElement('div');out.className='aibox';const parts=t.split(String.fromCharCode(96).repeat(3));parts.forEach((p,i)=>{if(i%2){const pre=document.createElement('pre');pre.textContent=p.replace(/^[a-z]*/,'').trim();out.appendChild(pre);return}let list=null;p.split(NL).forEach(l=>{const s=l.trim();if(!s){list=null;return}const m=s.match(/^([0-9]+[.)]|[-*•])[ ]+(.*)/);const node=document.createElement(m?'li':(/^[*][*][^*]+[*][*]:?$/.test(s)||/^#+ /.test(s)?'h4':'p'));const txt=(m?m[2]:s).replace(/^#+ /,'');txt.split('**').forEach((seg,k)=>{if(k%2){const b=document.createElement('b');b.textContent=seg;node.appendChild(b)}else node.appendChild(document.createTextNode(seg))});if(m){if(!list){list=document.createElement(/[0-9]/.test(m[1])?'ol':'ul');out.appendChild(list)}if(/[0-9]/.test(m[1]))node.value=parseInt(m[1]);list.appendChild(node)}else{list=null;out.appendChild(node)}})});return out}
document.querySelectorAll('.ai-btn').forEach(b=>b.addEventListener('click',async()=>{const o=b.nextElementSibling;b.disabled=true;b.textContent='✦ Analyse par l’IA…';try{const r=await fetch('/scan/'+b.dataset.sid+'/ai/'+encodeURIComponent(b.dataset.check),{method:'POST'});const j=await r.json();if(!r.ok)throw new Error(j.error||'Erreur');o.innerHTML='';o.appendChild(md(j.text));b.remove()}catch(e){toast(e.message,false);b.disabled=false;b.textContent='✦ Expliquer avec l’IA'}}));
document.querySelectorAll('form[data-wait]').forEach(f=>f.addEventListener('submit',()=>{toast('Analyse en cours…');f.querySelector('button').disabled=true}));
(async()=>{const ex=document.getElementById('expo');if(!ex)return;const tg=document.getElementById('xToggle'),bd=document.getElementById('xBody');tg.onclick=()=>{const o=bd.hidden;bd.hidden=!o;tg.setAttribute('aria-expanded',String(o));tg.querySelector('.xmore').firstChild.textContent=o?'Masquer ':'Voir mon exposition '};const set=(id,cls,title,txt,fix)=>{const r=document.getElementById(id);r.className='xrow '+cls;r.querySelector('.xi').textContent=cls==='ok'?'✓':cls==='bad'?'!':'~';if(title)r.querySelector('b').textContent=title;r.querySelector('small').textContent=txt;if(fix&&cls!=='ok'){const d=document.createElement('details');d.className='xfix';const sm=document.createElement('summary');sm.textContent='Comment corriger';const ol=document.createElement('ol');fix.forEach(t=>{const li=document.createElement('li');li.textContent=t;ol.appendChild(li)});d.append(sm,ol);r.querySelector('.xb').appendChild(d)}};
let rtcIps=[];const rtc=new Promise(res=>{try{const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});pc.createDataChannel('x');pc.onicecandidate=e=>{if(!e.candidate){pc.close();return res()}const m=e.candidate.candidate.match(/([0-9]{1,3}(?:[.][0-9]{1,3}){3}|[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,7})/i);if(m&&e.candidate.candidate.includes('srflx'))rtcIps.push(m[1])};pc.createOffer().then(o=>pc.setLocalDescription(o));setTimeout(()=>{try{pc.close()}catch(e){}res()},3500)}catch(e){res()}});
const [j]=await Promise.all([fetch('/api/exposure').then(r=>r.json()).catch(()=>null),rtc,new Promise(r=>setTimeout(r,1800))]);if(!j)return;
const bad=[];set('xVpn',j.masked?'ok':'warn',null,j.masked?'Votre connexion passe par un VPN ou un hébergeur : votre adresse réelle est masquée.':'Non : votre adresse réelle et votre opérateur ('+(j.org||'inconnu')+') sont visibles.',['C’est normal sans VPN : ce n’est pas une faille en soi.','Sur un Wi-Fi public ou pour plus de confidentialité, activez un VPN (Proton VPN gratuit, Mullvad, NordVPN…).','Activez la protection « Relais privé » / « Protection IP » de votre navigateur si disponible.']);if(!j.masked)bad.push('ip');
const ports=(j.ports||[]);set('xPorts',ports.length?'bad':'ok',null,ports.length?'Visibles depuis Internet : '+ports.map(p=>p.port+' ('+p.label+')').join(', ')+(j.vulns?' · '+j.vulns+' CVE connue(s)':''):'Aucun port ouvert référencé sur votre adresse.',['Ouvrez l’interface de votre box : '+(j.boxHelp||'192.168.1.1'),'Supprimez les redirections de ports que vous n’utilisez pas, et désactivez l’UPnP.','Si vous hébergez volontairement un site ou un NAS : HTTPS, mots de passe forts, mises à jour, et idéalement un tunnel (Cloudflare Tunnel, Tailscale) au lieu d’un port ouvert.','Désactivez l’accès à distance de la box et du NAS si vous ne vous en servez pas.']);if(ports.length)bad.push('ports');
set('xBl',j.blacklists&&j.blacklists.length?'bad':'ok',null,j.blacklists&&j.blacklists.length?'Votre IP figure sur : '+j.blacklists.join(', ')+' (appareil infecté ou IP partagée ?)':'Votre IP ne figure sur aucune liste noire testée.',['Analysez vos ordinateurs avec un antivirus à jour (Windows Defender suffit).','Changez les mots de passe de la box, du Wi-Fi et des comptes e-mail.','Redémarrez la box : chez la plupart des opérateurs l’IP change, sinon demandez le retrait sur le site de la liste noire.']);if(j.blacklists&&j.blacklists.length)bad.push('bl');
const leak=rtcIps.filter(x=>x&&x!==j.ip);set('xRtc',leak.length&&j.masked?'bad':'ok',null,leak.length&&j.masked?'Votre navigateur révèle une autre adresse ('+leak[0]+') malgré le VPN.':rtcIps.length?'Pas de fuite : WebRTC montre la même adresse.':'WebRTC ne révèle aucune adresse supplémentaire.',['Activez l’option « Protection contre les fuites WebRTC » de votre VPN.','Firefox : about:config → media.peerconnection.enabled = false.','Chrome / Edge : extension « WebRTC Leak Prevent ».']);
set('xTls',(j.tls||'').includes('1.3')?'ok':'warn',null,(j.tls||'TLS ?')+' · '+(j.http||'HTTP'),['Mettez à jour votre navigateur et votre système.']);
const sc=Math.max(5,100-(j.masked?0:25)-(ports.length?35:0)-((j.blacklists||[]).length?30:0)-(leak.length&&j.masked?20:0)-((j.tls||'').includes('1.3')?0:5));const xs=document.getElementById('xScore');xs.hidden=false;const xb=document.getElementById('xBar');xb.style.width=sc+'%';xb.className=sc>=75?'ok':sc>=45?'warn':'bad';document.getElementById('xLbl').textContent='Indice de protection : '+sc+'/100';
const ai=document.getElementById('xAi');ai.hidden=false;ai.onclick=async()=>{ai.disabled=true;ai.textContent='✦ L’IA analyse votre connexion…';try{const r=await fetch('/api/exposure/ai',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rtcLeak:!!(leak.length&&j.masked)})});const k=await r.json();if(!r.ok)throw new Error(k.error||'Erreur');const o=document.getElementById('xAiOut');o.innerHTML='';o.appendChild(md(k.text));ai.remove()}catch(e){toast(e.message,false);ai.disabled=false;ai.textContent='✦ Conseils personnalisés par l’IA'}};
const st=document.getElementById('xSt');const lvl=bad.includes('ports')||bad.includes('bl')?'bad':bad.length?'warn':'ok';st.className='expo-st '+lvl;
st.querySelector('b').textContent=lvl==='ok'?'Protégé':lvl==='warn'?'Exposé':'Exposé · risques détectés';const xsE=document.getElementById('xState');xsE.className='xstate '+lvl;xsE.textContent=lvl==='ok'?'Protégé':lvl==='warn'?'IP visible':(bad.length)+' risque(s)';document.getElementById('xDot').className='xdot '+lvl;
document.getElementById('xTxt').textContent=lvl==='ok'?'Votre adresse réelle est masquée et aucun service n’est exposé.':'Chaque site que vous visitez voit votre adresse IP, votre ville approximative et votre opérateur.'+(bad.includes('ports')?' Des services de votre box sont accessibles depuis Internet.':'')})();
const ov=document.getElementById('ov');let mxOn=false;
function matrix(){if(mxOn||matchMedia('(prefers-reduced-motion: reduce)').matches)return;mxOn=true;const c=document.getElementById('mx'),x=c.getContext('2d');const f=()=>{c.width=innerWidth;c.height=innerHeight};f();addEventListener('resize',f);const ch='01アイウエオカキクケコサシスセソ<>/{}#$%&*ABCDEF0123456789'.split(''),fs=15;let d=Array(Math.ceil(innerWidth/fs)).fill(0).map(()=>Math.random()*-50);setInterval(()=>{x.fillStyle='rgba(3,7,15,.12)';x.fillRect(0,0,c.width,c.height);x.font=fs+'px monospace';d.forEach((y,i)=>{x.fillStyle=Math.random()>.975?'#e9fffa':'#1fbf9f';x.fillText(ch[Math.random()*ch.length|0],i*fs,y*fs);d[i]=y*fs>c.height&&Math.random()>.975?0:y+1})},45)}
function openOv(host,title){ov.classList.add('on');requestAnimationFrame(()=>ov.classList.add('in'));document.getElementById('tg').textContent=host||'—';const g=ov.querySelector('.glitch');g.textContent=title;g.dataset.t=title;matrix();document.getElementById('term').innerHTML='';['cO','cW','cX'].forEach(i=>document.getElementById(i).textContent='0')}
function closeOv(){ov.classList.remove('on','in')}
const MIN_MS=10000,NL=String.fromCharCode(10);
async function streamScan(form){const host=(form.querySelector('[name=host]')||form.querySelector('[name=ip]')||{}).value||form.dataset.host||'';openOv(host,form.dataset.title||'SCAN EN COURS');
const term=document.getElementById('term'),pg=document.getElementById('pg'),pt=document.getElementById('pt'),st=ov.querySelector('.st-txt'),el=document.getElementById('el');
const t0=Date.now(),q=[],cnt={ok:0,warn:0,bad:0};let done=null,shown=0;
const pad=n=>String(n).padStart(2,'0');const clock=setInterval(()=>{const s=Math.floor((Date.now()-t0)/1000);el.textContent='T+'+pad(Math.floor(s/60))+':'+pad(s%60)},250);
const add=(tag,msg,level)=>{const e=document.createElement('div');e.className=level||'dim';const ts=document.createElement('span');ts.className='ts';ts.textContent=((Date.now()-t0)/1000).toFixed(2).padStart(6,'0');const tg=document.createElement('span');tg.className='tg';tg.textContent='['+tag+']';e.append(ts,tg,document.createTextNode(' '+msg));term.appendChild(e);while(term.children.length>40)term.firstChild.remove();
const meta=['DNS','HTTP','INIT','CT','FINGERPRINT','SCORE','DONE','RESOLVE','RDAP','PTR','BROWSER','LOAD','AXE','LEAK'].includes(tag);if(meta){}else if(level==='ok'){cnt.ok++}else if(level==='warn'){cnt.warn++}else if(level==='bad'){cnt.bad++}
document.getElementById('cO').textContent=cnt.ok;document.getElementById('cW').textContent=cnt.warn;document.getElementById('cX').textContent=cnt.bad;st.textContent=msg.slice(0,70)};
add('INIT','$ cyberalis --target '+host+' --mode '+(form.dataset.mode||'passive'),'dim');
(async()=>{try{const r=await fetch(form.getAttribute('action')+'/stream',{method:'POST',body:new FormData(form)});if(!r.ok&&!(r.headers.get('content-type')||'').includes('ndjson')){const j=await r.json().catch(()=>({message:'Erreur '+r.status}));done={t:'error',message:j.message};return}
const rd=r.body.getReader(),dec=new TextDecoder();let buf='';for(;;){const{value,done:d}=await rd.read();if(d)break;buf+=dec.decode(value,{stream:true});let i;while((i=buf.indexOf(NL))>=0){const l=buf.slice(0,i);buf=buf.slice(i+1);if(!l.trim())continue;const o=JSON.parse(l);if(o.t==='log')q.push(o);else done=o}}
if(!done)done={t:'error',message:'Connexion interrompue.'}}catch(e){done={t:'error',message:'Connexion impossible.'}}})();
const step=()=>{const now=Date.now(),left=Math.max(0,t0+MIN_MS-now);
if(q.length){const o=q.shift();add(o.tag,o.msg,o.level);shown++}
const total=shown+q.length,p=done?Math.min(99,Math.round(shown/Math.max(1,total)*100*Math.min(1,(now-t0)/MIN_MS))):Math.min(60,Math.round((now-t0)/MIN_MS*60));pg.style.width=p+'%';pt.textContent=p;
if(done&&!q.length&&left<=0){clearInterval(clock);pg.style.width='100%';pt.textContent='100';
if(done.t==='error'){add('ERREUR',done.message,'bad');setTimeout(()=>{closeOv();toast(done.message,false)},1400);return}
add('DONE','rapport prêt · redirection…','ok');setTimeout(()=>{if(done.url)location.href=done.url;else if(done.html){document.open();document.write(done.html);document.close()}},700);return}
const delay=done?(q.length?Math.max(120,Math.min(900,left/q.length)):250):(q.length?380:200);setTimeout(step,delay)};step()}
document.querySelectorAll('form[data-scan]').forEach(f=>f.addEventListener('submit',e=>{if(f.querySelector('[name=kind]')&&f.querySelector('[name=kind]').value==='active'){openOv((f.querySelector('[name=host]')||{}).value,'MOTEUR APPROFONDI');document.getElementById('term').innerHTML='<div class="dim"><span class="tg">[ENGINE]</span> vérification de la propriété du domaine et démarrage du conteneur…</div>';return}e.preventDefault();streamScan(f)}));
addEventListener('pageshow',e=>{if(e.persisted)closeOv()});
</script>`);

export type LayoutOpts = { user?: { email: string } | null; balance?: number; admin?: boolean; sitekey?: string; active?: string };

export function layout(title: string, body: H, o: LayoutOpts = {}) {
  const nl = (href: string, label: string, key: string, cls = '', ic: any = '') => html`<a class="nl ${cls} ${key && o.active === key ? 'on' : ''}" href="${href}">${ic}<span>${label}</span></a>`;
  return html`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Cyberalis</title><meta name="description" content="Vérifiez la sécurité de votre site web : note de A à F et correctifs prêts à copier.">
<script>try{document.documentElement.dataset.theme=localStorage.getItem("sc-theme")||"dark"}catch(e){document.documentElement.dataset.theme="dark"}</script><link rel="icon" href="/favicon.svg"><meta name="theme-color" content="#15254a">${CSS}
${o.sitekey ? raw('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>') : ''}</head><body>
<header><div class="wrap nav"><a class="brand" href="/">${LOGO}<span>Cyber<b class="acc">alis</b><i>Radar de sécurité</i></span></a>
<nav class="tabs">${o.user ? html`${nl('/compte', 'Analyses', 'compte', '', ICON.grid)}${nl('/parc', 'Parc', 'parc', 'hide-m', ICON.shield)}${nl('/comparer', 'Comparer', 'comparer', 'hide-m', ICON.radar)}${nl('/ip', 'IP', 'ip', 'hide-m', ICON.code)}${nl('/domaines', 'Domaines', 'domaines', '', ICON.globe)}${o.admin ? nl('/admin', 'Admin', 'admin', '', ICON.crown) : ''}` : html`${nl('/#fonctions', 'Fonctions', '', 'hide-m', ICON.grid)}${nl('/#tarifs', 'Tarifs', '', '', ICON.coin)}${nl('/api', 'API', '', 'hide-m', ICON.code)}`}</nav>
<span class="sp"></span>
<button class="iconbtn" id="theme" type="button" title="Thème clair / sombre" aria-label="Changer de thème"><span class="i-sun">${ICON.sun}</span><span class="i-moon">${ICON.moon}</span></button>
${o.user ? html`<a class="pill ${o.admin ? 'adm' : ''}" href="/compte#credits"><span class="dot"></span>${o.admin ? '∞ Illimité' : `${o.balance ?? 0} crédit${(o.balance ?? 0) > 1 ? 's' : ''}`}</a>
<details class="me"><summary title="${o.user.email}"><span class="av">${o.user.email.slice(0, 2).toUpperCase()}</span></summary>
<div class="menu"><div class="who"><span class="av">${o.user.email.slice(0, 2).toUpperCase()}</span><div><b>${o.user.email.split('@')[0]}</b><small>${o.user.email}</small></div></div>
<a href="/compte">${ICON.grid} Mes analyses</a><a href="/compte#credits">${ICON.coin} Crédits</a><a href="/compte#api">${ICON.key} Clés API</a>${o.admin ? html`<a href="/admin">${ICON.crown} Super admin</a>` : ''}
<form method="post" action="/deconnexion"><button>${ICON.logout} Déconnexion</button></form></div></details>`
    : html`<a class="btn sm" href="/connexion">Se connecter</a>`}
</div></header><main><div class="wrap">${body}</div></main>
<footer><div class="wrap">${LOGO}<span>Cyberalis — un service AMN CONSEIL</span><span class="sp"></span><a href="/aide">Aide</a><a href="/api">API</a><a href="/bot">Notre robot</a><a href="/cgu">CGU</a><a href="/mentions-legales">Mentions légales</a><a href="/confidentialite">Confidentialité</a></div></footer>
<div id="ov"><canvas id="mx"></canvas><div class="cy"><div class="side">
<div class="radar"><i class="sweep"></i><i class="blip b1"></i><i class="blip b2"></i><i class="blip b3"></i></div>
<div class="glitch" data-t="SCAN EN COURS">SCAN EN COURS</div><div class="tgt">cible <b id="tg">—</b></div>
<div class="ctr"><div class="o"><b id="cO">0</b><span>OK</span></div><div class="w"><b id="cW">0</b><span>ALERTES</span></div><div class="x"><b id="cX">0</b><span>CRITIQUES</span></div></div>
<div class="tgt" id="el">T+00:00</div></div>
<div><div class="term" id="term"></div><div class="prog"><i id="pg"></i></div><div class="pct"><span class="st-txt">Initialisation…</span><span><span id="pt">0</span>%</span></div></div></div></div>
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

export type Visitor = { ip?: string; country?: string; city?: string; org?: string; asn?: number };
export function landing(loggedIn: boolean, freeCredits: string, sitekey?: string, v: Visitor = {}) {
  const fl = v.country && /^[A-Z]{2}$/.test(v.country) ? String.fromCodePoint(...[...v.country].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🌐';
  const feat = (ic: any, t: string, d: string) => html`<div class="card feat" style="margin:0"><div class="fi">${ic}</div><h3>${t}</h3><p class="mut" style="margin:0">${d}</p></div>`;
  return html`<section class="expo card" id="expo" data-ip="${v.ip ?? ''}">
<button class="xbar" id="xToggle" type="button" aria-expanded="false" aria-controls="xBody">
<span class="xdot" id="xDot"></span><span class="mut small">Votre IP</span><code>${v.ip ?? '—'}</code>
<span class="xloc">${fl} ${[v.city, v.country].filter(Boolean).join(', ')}${v.org ? html` · ${v.org}` : ''}</span>
<span class="xstate" id="xState">Analyse…</span><span class="xmore">Voir mon exposition <i>▾</i></span></button>
<div class="xbody" id="xBody" hidden>
<div class="expo-l"><div class="k">Votre exposition en ce moment</div>
<div class="expo-st" id="xSt"><span class="xdot"></span><b>Analyse de votre connexion…</b></div>
<p class="mut small" id="xTxt" style="margin:12px 0 0">Ces informations sont visibles par chaque site que vous visitez.</p>
<div class="xscore" id="xScore" hidden><div class="xs-bar"><i id="xBar"></i></div><span id="xLbl"></span></div>
<div class="row" style="margin-top:14px"><button class="btn sm" id="xAi" type="button" hidden>✦ Conseils personnalisés par l'IA</button></div><div id="xAiOut"></div>
${v.ip ? html`<a class="btn sec sm" style="margin-top:14px" href="/ip?ip=${encodeURIComponent(v.ip)}">Analyse détaillée de mon IP →</a>` : ''}</div>
<div class="expo-r"><div class="xrow" id="xVpn"><span class="xi">◎</span><div class="xb"><b>IP masquée (VPN)</b><small>vérification…</small></div></div>
<div class="xrow" id="xPorts"><span class="xi">◎</span><div class="xb"><b>Ports ouverts sur votre box</b><small>vérification…</small></div></div>
<div class="xrow" id="xBl"><span class="xi">◎</span><div class="xb"><b>Listes noires (spam, botnet)</b><small>vérification…</small></div></div>
<div class="xrow" id="xRtc"><span class="xi">◎</span><div class="xb"><b>Fuite WebRTC</b><small>vérification…</small></div></div>
<div class="xrow" id="xTls"><span class="xi">◎</span><div class="xb"><b>Chiffrement de la connexion</b><small>vérification…</small></div></div></div>
</div>
</section>
<section class="hero"><span class="eyebrow">${ICON.shield} AUDIT DE SÉCURITÉ WEB · EN DIRECT</span>
<h1>Votre site est-il vraiment protégé&nbsp;?</h1>
<p>HTTPS, certificat, en-têtes, cookies, DNS et e-mail : une note de A à F et des correctifs prêts à copier-coller.</p>
${loggedIn ? scanForm(sitekey) : html`<form method="post" action="/essai" class="row" data-scan data-stream><input type="text" name="host" placeholder="votre-site.fr" required autocomplete="off" inputmode="url"><button class="btn">${ICON.radar} Analyser gratuitement</button></form>`}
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

const ORDER: Category[] = ['infra', 'vulns', 'files', 'ports', 'tls', 'https', 'headers', 'cookies', 'cms', 'privacy', 'dns', 'exposure', 'a11y'];
const ST = { pass: 'Conforme', warn: 'À améliorer', fail: 'Critique', info: 'Info' } as const;
const GCOL: Record<string, string> = { A: '#1f9d6b', B: '#5f9e2f', C: '#c9a21a', D: '#e07a1f', E: '#d6453d', F: '#8e1f28' };

function ring(grade: string, score: number) {
  const c = 2 * Math.PI * 64, off = c * (1 - score / 100);
  return raw(`<div class="ring"><svg width="150" height="150"><circle cx="75" cy="75" r="64" fill="none" style="stroke:var(--trk)" stroke-width="9"/><circle cx="75" cy="75" r="64" fill="none" stroke="${GCOL[grade] ?? '#888'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="filter:drop-shadow(0 0 8px ${GCOL[grade] ?? '#888'})"/></svg><b style="color:${GCOL[grade]}">${grade}</b><small>${score}/100</small></div>`);
}

export type Brand = { name?: string | null; color?: string | null; logo?: string | null };
export function report(r: ScanResult, meta: { date: number; shareUrl?: string; owner: boolean; scanId: string; brand?: Brand }) {
  const b = meta.brand ?? {};
  const counts = { fail: 0, warn: 0, pass: 0 };
  r.checks.forEach((c) => c.category !== 'a11y' && c.status in counts && counts[c.status as keyof typeof counts]++);
  const byCat = (cat: Category) => r.checks.filter((c) => c.category === cat).sort((a, b) => rank(a) - rank(b));
  const catPct = (cat: Category) => { const cs = byCat(cat).filter((c) => c.status !== 'info'); return cs.length ? Math.round((cs.filter((c) => c.status === 'pass').length / cs.length) * 100) : 100; };
  return html`${b.name || b.logo ? html`<div class="card brandbar" style="--bc:${b.color ?? '#2ad4c0'}"><div class="row">${b.logo ? html`<img src="${b.logo}" alt="" style="height:36px;max-width:160px;object-fit:contain">` : ''}<b>${b.name ?? ''}</b><span class="sp"></span><span class="mut small">Audit réalisé avec Cyberalis</span></div></div>` : ''}
<div class="cover" style="${b.color ? `border-left-color:${b.color}` : ''}"><div class="row" style="justify-content:space-between">${b.logo ? html`<img src="${b.logo}" alt="" style="height:48px;max-width:220px;object-fit:contain">` : LOGO}<b>${b.name ?? 'Cyberalis · AMN CONSEIL'}</b></div>
<h1>Rapport de sécurité</h1><h2>${r.hostname}</h2><p>Note ${r.grade} — ${r.score}/100</p><p class="mut">${new Date(meta.date).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })}</p>
<p class="mut small">Analyse passive des éléments publiquement accessibles. Document confidentiel.</p></div>
<div class="card"><div class="row" style="gap:28px;align-items:center">${ring(r.grade, r.score)}
<div style="flex:1;min-width:240px"><div class="k">Rapport de sécurité</div><h1 style="font-size:36px;margin:4px 0 12px">${r.hostname}</h1>
<div class="row small" style="gap:8px"><span class="st fail">${counts.fail} critique${counts.fail > 1 ? 's' : ''}</span><span class="st warn">${counts.warn} à améliorer</span><span class="st pass">${counts.pass} conforme${counts.pass > 1 ? 's' : ''}</span></div>
<div class="mut small" style="margin-top:10px">Analyse ${r.deep ? 'approfondie' : r.ipOnly ? 'IP' : 'passive'} du ${new Date(meta.date).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })} · ${(r.durationMs / 1000).toFixed(1)} s</div></div>
${meta.owner ? html`<div class="noprint" style="display:flex;flex-direction:column;gap:8px;min-width:200px">
<button class="btn sec" onclick="print()">Exporter en PDF</button>
${meta.shareUrl ? html`<button class="btn sec" onclick="navigator.clipboard.writeText('${meta.shareUrl}');toast('Lien de partage copié')">${ICON.share} Copier le lien</button>` : html`<form method="post" action="/scan/${meta.scanId}/partage"><button class="btn sec" style="width:100%">${ICON.share} Créer un lien de partage</button></form>`}
${r.infra || r.ipOnly ? '' : html`<form method="post" action="/scan/${meta.scanId}/infra" data-scan data-stream data-title="CARTOGRAPHIE IP" data-mode="infra" data-host="${r.hostname}"><button class="btn sec" style="width:100%">Cartographie IP &amp; hôtes</button></form>`}
${r.checks.some((c) => c.category === 'a11y') ? '' : html`<form method="post" action="/scan/${meta.scanId}/a11y" data-scan data-stream data-title="AUDIT RGAA" data-mode="a11y" data-host="${r.hostname}"><button class="btn sec" style="width:100%">Audit accessibilité RGAA</button></form>`}
<form method="post" action="/badge"><input type="hidden" name="host" value="${r.hostname}"><button class="btn sec" style="width:100%">Badge pour mon site</button></form>
<form method="post" action="/scan" data-scan><input type="hidden" name="host" value="${r.hostname}"><input type="hidden" name="kind" value="passive"><button class="btn" style="width:100%">Relancer</button></form>
</div>` : ''}</div>
<div class="cats">${ORDER.filter((cat) => byCat(cat).length).map((cat) => { const p = catPct(cat); return html`<a class="cat ${p >= 80 ? 'good' : p >= 50 ? 'mid' : 'low'}" href="#c-${cat}"><div class="ct"><span>${CATEGORY_LABEL[cat]}</span><b>${p}%</b></div><div class="bar"><i style="width:${p}%"></i></div></a>`; })}</div></div>
${r.infra ? infraTable(r.infra) : ''}
${ORDER.filter((cat) => byCat(cat).length).map((cat) => html`<div class="card" id="c-${cat}"><div class="k">${byCat(cat).filter((c) => c.status === 'fail').length} critique(s) · ${byCat(cat).length} contrôle(s)</div><h2 style="margin-top:4px">${CATEGORY_LABEL[cat]}</h2>${byCat(cat).map((c) => checkHtml(c, meta.owner ? meta.scanId : null))}</div>`)}`;
}

const flag = (cc?: string) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🌐');
const SEVC: Record<string, string> = { critique: 'fail', haute: 'fail', moyenne: 'warn', basse: 'info', info: 'info' };
function infraTable(inf: Infra) {
  const all = inf.ips.flatMap((e) => e.vulns);
  const cnt = (k: string) => all.filter((v) => sev(v.cvss) === k).length;
  const acc = Math.round(all.reduce((a, v) => a + (v.cvss ?? 0), 0) * 10) / 10;
  const k = (v: any, l: string, cls = '') => html`<div class="card kpi ${cls}" style="margin:0;padding:16px"><b>${v}</b><span>${l}</span></div>`;
  return html`<div class="card" id="infra"><div class="k">Cartographie</div><h2 style="margin-top:4px">IP et hôtes associés au domaine</h2>
<div class="grid4" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:18px">${k(inf.ips.length, 'adresses IP')}${k(inf.ips.reduce((a, e) => a + e.hosts.length, 0), 'hôtes')}${k(inf.subdomains.length, 'sous-domaines')}
${k(cnt('critique'), 'CVE critiques', 'kc')}${k(cnt('haute'), 'CVE hautes', 'kh')}${k(cnt('moyenne'), 'CVE moyennes', 'km')}${k(cnt('basse'), 'CVE basses', 'kl')}${k(acc, 'CVSS cumulé')}</div>
<div class="tbl"><table class="infra"><tr><th>IP / réseau</th><th>Hôtes (type)</th><th>Pays</th><th>Organisation</th><th>Ports</th><th>CVE</th><th>IP partagée</th><th>Responsable</th></tr>
${inf.ips.map((e) => { const c = (x: string) => e.vulns.filter((v) => sev(v.cvss) === x).length; return html`<tr><td><code class="ipc">${e.ip}</code>${e.network ? html`<div class="mut small">${e.network}</div>` : ''}${e.ptr ? html`<div class="mut small">↩ ${e.ptr}</div>` : ''}</td>
<td>${e.hosts.slice(0, 3).map((h) => html`<span class="hchip">${h.name} <b>${h.type === 'SUB' ? 'sous-dom.' : h.type}</b></span>`)}${e.hosts.length > 3 ? html`<span class="mut small">+${e.hosts.length - 3}</span>` : ''}</td>
<td style="font-size:20px" title="${e.country ?? ''}">${flag(e.country)}</td><td class="small">${e.org ?? '—'}</td>
<td class="small">${e.ports.length ? e.ports.slice(0, 8).join(', ') : html`<span class="mut">—</span>`}</td>
<td style="white-space:nowrap">${e.vulns.length ? ['critique', 'haute', 'moyenne', 'basse'].filter((x) => c(x)).map((x) => html`<span class="st ${SEVC[x]}" style="min-width:0;margin-right:4px" title="${x}">${c(x)} ${x.slice(0, 4)}.</span>`) : html`<span class="st pass" style="min-width:0">0</span>`}</td>
<td>${(e.shared ?? []).length ? html`<details class="shr"><summary><span class="st warn" style="min-width:0">${e.shared!.length} site(s)</span></summary><div class="small mut">${e.shared!.join(', ')}</div></details>` : html`<span class="mut small">Dédiée</span>`}</td>
<td>${e.owner === 'client' ? html`<span class="st warn" style="min-width:0">Vous</span>` : html`<span class="st info" style="min-width:0">Fournisseur</span>`}</td></tr>`; })}</table></div>
<p class="mut small" style="margin-top:12px">Sources : DNS publics, journaux Certificate Transparency, registres RIR (RDAP), Shodan InternetDB. Les CVE sont déduites des versions annoncées par les services et peuvent inclure des faux positifs.</p></div>`;
}

const rank = (c: Check) => ({ fail: 0, warn: 1, info: 2, pass: 3 })[c.status];

function checkHtml(c: Check, scanId: string | null = null) {
  return html`<details class="chk ${c.status}" ${c.status === 'fail' ? 'open' : ''}><summary><span class="st ${c.status}">${ST[c.status]}</span><b>${c.title}</b></summary>
<div class="body"><p>${c.detail}</p>${c.fix ? html`<pre>${c.fix}</pre>` : ''}${(c.status === 'fail' || c.status === 'warn') && (scanId || docFor(c.id)) ? html`<div class="noprint row" style="margin-top:12px">${scanId ? aiButton(scanId, c.id) : ''}${docFor(c.id) ? html`<a class="btn ghost sm" href="/aide/${docFor(c.id)!.slug}" target="_blank">Guide complet →</a>` : ''}</div>` : ''}</div></details>`;
}

export const gradeBadge = (g: string | null) => (g ? html`<span class="grade g${g}">${g}</span>` : html`<span class="mut">—</span>`);
