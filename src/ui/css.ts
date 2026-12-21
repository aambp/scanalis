import { raw } from 'hono/html';

export const CSS = raw(`<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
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
input[type=text],input[type=email],input[type=number],input[type=url],input:not([type]),select{font:inherit;color:var(--txt);background:var(--inp);padding:12px 14px;border:1px solid var(--line);border-radius:12px;width:100%;outline:none;transition:.15s}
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
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px}.grid2>.card{margin:0}
.grid3>.card,.grid4>.card{margin:0}
.qa{display:flex;flex-direction:column;gap:8px;min-width:200px}
.tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:10px}.tools form{margin:0}
.tool{all:unset;box-sizing:border-box;display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:12px;row-gap:2px;align-items:center;width:100%;height:100%;padding:14px;border-radius:14px;background:var(--card2);border:1px solid var(--line);color:var(--txt);cursor:pointer;transition:.2s;text-decoration:none}
.tool .ico{grid-row:1/3;width:34px;height:34px;padding:7px;border-radius:10px;background:rgba(42,212,192,.1);color:var(--a);box-shadow:inset 0 0 0 1px rgba(42,212,192,.25)}
.tool b{font-size:14px}.tool small{color:var(--mut);font-size:12.5px;line-height:1.35}.tool:hover{border-color:var(--line2);transform:translateY(-2px)}
.dl{margin:6px 0 0;padding-left:18px;font-size:14px}.dl li{margin-bottom:5px}
.pg-head{text-align:center;max-width:760px;margin:24px auto 34px}.pg-head h1{font-size:clamp(30px,4.4vw,48px);margin-top:8px}.pg-head p{font-size:17px;margin:0 0 20px}
.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;align-items:stretch}.plans .card{margin:0;display:flex;flex-direction:column}
.plan{text-align:left}.plan h3{font-size:18px;margin:4px 0 8px}.plan .price small{font-size:15px;color:var(--mut);font-weight:600;letter-spacing:0;margin-left:4px}.plan form,.plan>a.btn{margin-top:auto}
.plan.pro{background:linear-gradient(160deg,rgba(42,212,192,.12),rgba(42,159,214,.06)),var(--card);border-color:var(--line2)}
.ticks-l{list-style:none;padding:0;margin:14px 0 18px;font-size:14px}.ticks-l li{padding:4px 0 4px 24px;position:relative}.ticks-l li:before{content:"✓";position:absolute;left:0;color:var(--a);font-weight:800}
.faq{border-top:1px solid var(--line);padding:12px 0}.faq:first-of-type{border-top:0}.faq summary{cursor:pointer;font-weight:600;list-style:none}.faq summary::-webkit-details-marker{display:none}.faq summary:after{content:"+";float:right;color:var(--a);font-weight:800}.faq[open] summary:after{content:"–"}.faq p{margin:8px 0 0;font-size:14px}
.fgrp{margin:56px 0 0}.fgrp>h2{font-size:clamp(22px,3vw,30px);letter-spacing:-.02em;margin:6px 0 20px}.feat p{margin:0}
.hero-g{display:grid;grid-template-columns:1.25fr .9fr;gap:40px;align-items:center}@media(max-width:900px){.hero-g{grid-template-columns:1fr}.hv{display:none}}
.hv{background:var(--card);border:1px solid var(--line2);border-radius:20px;padding:18px;box-shadow:0 30px 60px var(--shd);transform:rotate(1.2deg);animation:fl 6s ease-in-out infinite}@keyframes fl{50%{transform:rotate(1.2deg) translateY(-8px)}}
.hv-top{display:flex;gap:12px;align-items:center;margin-bottom:12px}.hv-top b{display:block}.hv-top small{color:var(--mut);font:600 12px var(--mono)}
.hv-g{width:52px;height:52px;border-radius:14px;display:grid;place-items:center;font:800 26px var(--mono);color:#fff;background:#6fae2f;box-shadow:0 0 20px rgba(111,174,47,.45)}
.hv-r{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;font-size:13.5px;border-top:1px solid var(--line)}.hv-r i{width:9px;height:9px;border-radius:50%;flex:none;background:var(--ok);box-shadow:0 0 8px var(--ok)}
.hv-r.warn i{background:var(--warn);box-shadow:0 0 8px var(--warn)}.hv-r.fail i{background:var(--bad);box-shadow:0 0 8px var(--bad)}
.hv-alert{display:flex;gap:8px;align-items:center;margin-top:10px;padding:10px 12px;border-radius:12px;font-size:13px;font-weight:600;background:rgba(255,77,109,.1);color:var(--bad);border:1px solid rgba(255,77,109,.3)}.hv-alert .ico{width:16px;height:16px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:0 0 8px}@media(max-width:760px){.stats{grid-template-columns:repeat(2,1fr)}}
.stats div{text-align:center;padding:18px 10px;border-radius:16px;background:var(--card);border:1px solid var(--line)}.stats b{display:block;font:800 30px var(--mono);letter-spacing:-.03em;background:linear-gradient(135deg,#2ad4c0,#2a9fd6);-webkit-background-clip:text;background-clip:text;color:transparent}.stats span{color:var(--mut);font-size:13px}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;counter-reset:s}.step{padding:24px;border-radius:var(--r);background:var(--card);border:1px solid var(--line)}
.step>span{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;font:800 16px var(--mono);color:#04121c;background:linear-gradient(135deg,#2ad4c0,#2a9fd6);margin-bottom:14px}.step p{margin:0}
.cta-band{display:flex;flex-wrap:wrap;gap:18px;align-items:center;justify-content:space-between;margin:48px 0 0;padding:28px 30px;border-radius:22px;border:1px solid var(--line2);background:linear-gradient(135deg,rgba(42,212,192,.12),rgba(42,159,214,.08)),var(--card)}.cta-band h2{margin:0 0 4px}.cta-band p{margin:0}
.ft{margin-top:40px;border-top:1px solid var(--line);background:linear-gradient(180deg,transparent,rgba(42,212,192,.04));color:var(--mut);font-size:14px}
.ft-grid{display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:30px;padding:46px 0 30px}@media(max-width:820px){.ft-grid{grid-template-columns:1fr 1fr}.ft-brand{grid-column:1/-1}}
.ft h4{margin:4px 0 12px;color:var(--txt);font:700 12px var(--mono);letter-spacing:.12em;text-transform:uppercase}.ft-grid a:not(.brand){display:block;color:var(--mut);text-decoration:none;padding:4px 0}.ft-grid a:not(.brand):hover{color:var(--a)}
.ft-brand p{max-width:330px;margin:14px 0}.ft-status{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;padding:6px 12px;border-radius:99px;background:var(--tabs);border:1px solid var(--line)}
.ft-bot{display:flex;flex-wrap:wrap;gap:10px;padding:18px 0 26px;border-top:1px solid var(--line);font-size:12.5px}
.seg{display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:13px;background:var(--tabs);border:1px solid var(--line)}.seg button{font:600 13.5px Inter,system-ui;padding:8px 14px;border:0;border-radius:10px;background:none;color:var(--mut);cursor:pointer}.seg button.on{background:var(--card);color:var(--txt);box-shadow:inset 0 0 0 1px var(--line2)}
.nis-org{display:flex;flex-direction:column;gap:6px;margin-top:14px;padding-top:12px;border-top:1px dashed var(--line);font-size:14px}.nis-org label{display:flex;gap:8px;align-items:flex-start;cursor:pointer}.nis-org input{margin-top:4px;accent-color:var(--a)}
@media print{.ft,.cta-band{display:none!important}.nis-org input{-webkit-appearance:checkbox}}
[hidden]{display:none!important}
/* Mobile : rien ne dépasse de l'écran, pas de zoom automatique d'iOS sur les champs */
html,body{max-width:100%;overflow-x:clip}
.hide-m{}
@media(max-width:720px){.hide-m{display:none!important}.tbl,.card table{max-width:100%}.card td,.card th{white-space:normal!important;word-break:break-word}}
@media(max-width:640px){.wrap{padding-left:12px;padding-right:12px}.nav{gap:6px;padding:0 8px 0 10px}.brand{margin-right:2px;gap:0}.brand>span{display:none}
.tabs{min-width:0;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.nl{padding:7px 9px}.sp{min-width:0}
.pill .pl-w{display:none}.pill{padding:6px 10px}.iconbtn{width:36px;height:36px}.btn.sm{padding:8px 12px}
input,select,textarea{font-size:16px!important}.card{padding:18px}.hero h1{font-size:34px}}
</style>`);
