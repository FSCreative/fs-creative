/* Aufgeklapptes Falt-Handy (Wunsch Simon 24.12.2026: „E-Mails fangen erst unter der Hälfte an“): Desktop-Ansicht mit flacher Kopfzeile.
   Greift nur bei Touch-Geräten im Querformat (901–1000 px breit, höchstens 760 px hoch; die App legt dort auf 920 px aus, siehe admin-cockpit.html) – Mac, iPad und zugeklapptes Handy bleiben unverändert. */
(function(){
"use strict";
var F=window.FSC; if(!F||!F.css) return;
var P=":root .view-post", H=":root .view-heute .hx-strip.has-alp";
F.css("@media (min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){"+
  ":root{--rail-w:calc(86px + env(safe-area-inset-left,0px));--top-h:calc(54px + env(safe-area-inset-top,0px))}"+
  /* Leiste links: sieben große, beschriftete Bereiche (Daumen), der Rest unter „Mehr“ */
  ":root .rail-in>:not(#duoNav){display:none}#duoNav{display:grid;grid-auto-rows:minmax(0,1fr);gap:4px;height:100%;min-height:0}"+
  "#duoNav button{position:relative;display:grid;align-content:center;justify-items:center;gap:5px;min-width:0;padding:0 2px;border:0;border-radius:16px;background:none;color:var(--ink-2);font-family:inherit;font-size:12.5px;line-height:1.15;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:background .15s}#duoNav svg{width:24px;height:24px;color:var(--ink-3)}"+
  "#duoNav button:active{background:var(--sunk)}#duoNav [aria-current=page]{background:var(--sunk);color:var(--ink);font-weight:700}#duoNav [aria-current=page] svg{color:var(--glow)}"+
  "#duoNav i{position:absolute;top:max(4px,calc(50% - 32px));left:calc(50% + 5px);min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:var(--lamp,var(--glow));color:var(--on-lamp,var(--on-glow));font:normal 700 11.5px/20px var(--f-mono);text-align:center}#duoNav i.bad{min-width:10px;width:10px;height:10px;padding:0;background:var(--bad)}"+
  /* Kopfzeile: Suche, Assistent, Mitteilungen, Neu – Beträge, Einstellungen, Aktualisieren stehen unter „Mehr“ */
  ":root .topbar :is([data-act=priv],[data-act=settings],#refresh,.stamp){display:none!important}.nm-grid .nm-f,.qreply .qh,:root .view-post [data-act=mrefresh]{display:none}"+
  "html{overscroll-behavior-y:none}"+   /* beim Herunterziehen federt nicht die ganze Seite mit */
  /* Tippflächen */
  ":root main .btn:not(.icon),:root .dialog .btn,:root .drawer .btn{min-height:42px}:root main .chip,:root main .subnav button{min-height:38px}:root main :is(.btn,.chip,button){touch-action:manipulation}:root :is(input,textarea,select).f{font-size:16px}"+
  /* Fenster: „Speichern“ bleibt immer sichtbar */
  ":root .modal .dialog .foot{position:sticky;bottom:-20px;z-index:3;margin:0 -20px -20px;padding:12px 20px 14px;background:var(--panel-solid,var(--panel));border-top:1px solid var(--line)}"+
  /* „Mehr“ als Raster */
  ":root .ka-b{display:flex;flex-wrap:wrap;gap:6px}:root .ka-b .btn{flex:1 1 0;justify-content:center;padding-inline:6px;background:var(--sunk)}:root .ka-b .btn.primary{flex:1 1 100%;background:var(--glow)}.fsd-nav kbd,.fsd-nav .kbd{display:none}"+
  ".msheet .seg button{text-align:center;justify-content:center}.fsd-nav .fsd-search{display:none}.dialog.msheet{width:min(720px,100%);gap:12px}.msheet-t{font-size:13px;color:var(--ink-3);font-weight:700}.mtiles{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}.mquick{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}"+
  ".mtile,.mquick>*{position:relative;display:grid;justify-items:center;align-content:center;gap:7px;min-height:84px;padding:8px 2px;border:0;border-radius:16px;background:var(--sunk);color:var(--ink);font-family:inherit;font-size:12.5px;line-height:1.2;font-weight:600;text-align:center;text-decoration:none}.mquick>*{min-height:66px;color:var(--ink-2)}.mtile svg{width:26px;height:26px}.mquick svg{width:21px;height:21px}.mtile:active,.mquick>:active{transform:scale(.96)}"+
  ".mtile[aria-current=page]{box-shadow:inset 0 0 0 2px var(--glow)}.mt-i{position:relative;display:grid}.mt-c{position:absolute;top:-7px;left:16px;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:99px;background:var(--lamp,var(--glow));color:var(--on-lamp,var(--on-glow));font:700 11.5px/20px var(--f-mono)}"+
  ".mconn{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 14px;border:0;border-radius:14px;background:var(--bad-soft);color:var(--ink);font:inherit;font-weight:600;text-align:left}.mconn svg{width:20px;height:20px;color:var(--bad)}.mconn span{flex:1}.mq-dot{position:absolute;top:10px;left:calc(50% + 10px);width:9px;height:9px;border-radius:50%;background:var(--bad)}"+
  /* Wischgesten: gleiche Farben wie am Handy */
  ":is(.msw,.gsw){position:relative;overflow:hidden}:is(.msw,.gsw)>:not(.msw-bg){position:relative;z-index:1;background:var(--panel-solid,var(--panel))}.msw-bg{display:flex!important;position:absolute;inset:0;align-items:center;gap:10px;padding:0 24px;color:var(--on-glow);font-weight:700;font-size:15px}.msw-bg svg{width:23px;height:23px;transition:transform .18s}.msw-bg.go svg,.gbg.go span{transform:scale(1.15)}"+
  ".msw-bg.l{justify-content:flex-end;background:var(--bad)}.msw-bg.r{background:var(--glow)}.msw-bg.a-trash{background:var(--bad)}.msw-bg.a-read{background:var(--glow)}.msw-bg:is(.a-archive,.a-restore){background:var(--ok)}.msw-bg.a-move{background:var(--warn)}.gbg:is(.c-l,.c-l2){background:var(--warn)}.gbg.c-g{background:var(--ink-3)}:is(.msw,.gsw).out{transition:height .22s ease,opacity .22s ease}"+
  P+" .mptr{display:grid;place-items:center;position:absolute;left:0;right:0;top:52px;z-index:4;height:0;overflow:hidden;background:var(--panel-solid,var(--panel));color:var(--glow);transition:height .2s}"+P+" .mptr svg{width:22px;height:22px;transition:transform .2s}"+P+" .mptr.ready svg{transform:rotate(180deg)}.mptr.spin svg,.gptr.spin svg{animation:duospin .8s linear infinite}"+
  ".gptr{display:grid;place-items:center;position:fixed;top:8px;left:50%;z-index:60;width:42px;height:42px;border-radius:50%;background:var(--panel-solid,var(--panel));color:var(--glow);box-shadow:var(--shadow-pop);transform:translate(-50%,-60px);opacity:0;transition:transform .25s,opacity .25s;pointer-events:none}.gptr svg{width:22px;height:22px;transition:transform .2s}.gptr.ready svg{transform:rotate(180deg)}"+
  /* Kopfzeile flacher */
  ":root .topbar{gap:6px;padding-inline:14px calc(14px + env(safe-area-inset-right,0px))}:root .tb-search{height:40px}:root .tb-search kbd,"+P+" kbd{display:none}"+
  ":root .topbar .tb-new,:root .topbar .tb-i{height:40px;min-height:40px}"+
  ":root .rail-in{padding:calc(8px + env(safe-area-inset-top,0px)) 5px max(8px,calc(env(safe-area-inset-bottom,0px) - 14px)) calc(5px + env(safe-area-inset-left,0px))}"+
  /* Inhalt */
  ":root main{padding:2px calc(14px + env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) 14px}:root .view{gap:12px}"+
  ":root .view>.head{align-items:center;padding:0;gap:8px}:root .view>.head h1{font-size:22px}:root .view>.head p{margin-top:2px;font-size:13px}"+
  /* Postfach: Mailsuche rückt in die Kopfzeile (statt zweier Suchfelder), Ordner und Knöpfe teilen sich eine Zeile, darunter sofort die Mails */
  ":root main:has(>.view-post){height:100vh;height:100dvh;margin-top:calc(-1*var(--top-h));padding:calc(env(safe-area-inset-top,0px) + 7px) calc(10px + env(safe-area-inset-right,0px)) max(8px,calc(env(safe-area-inset-bottom,0px) - 18px)) 10px}"+
  ":root .app:has(.view-post) .topbar{background:none;backdrop-filter:none;-webkit-backdrop-filter:none;pointer-events:none;justify-content:flex-end}:root .app:has(.view-post) .topbar>*{pointer-events:auto}:root .app:has(.view-post) .tb-search{display:none}"+
  ":root main>.view.view-post{display:grid;grid-template:40px 40px / minmax(0,1fr) auto;grid-auto-rows:auto;grid-auto-flow:row;gap:8px;align-content:stretch}"+
  P+">.head{display:contents}"+P+">.head>div:first-child{display:none}"+
  P+" .mtools.mtools-h{grid-row:1;grid-column:1/-1;margin:0 var(--duo-tb,300px) 0 0;min-width:0;align-self:center}"+P+" .mtools-h .msearch{max-width:none}"+P+" .mtools-h .msearch input{height:40px;min-height:40px}"+
  P+" .head-r{grid-row:2;grid-column:2;display:flex;flex-wrap:nowrap;gap:6px;align-items:center}"+P+" .head-r .btn{height:38px;min-height:38px;white-space:nowrap}"+P+" .head-r [data-act=mkeys],"+P+" .head-r [data-act=mwebmail],"+P+" .mempty .hide-m{display:none}"+
  P+" .head-r [data-act=mailrules]{width:38px;padding:0;font-size:0;gap:0;justify-content:center}"+
  P+" .mfstrip{grid-row:2;grid-column:1;min-width:0;align-self:center;margin:0;padding:0}"+
  P+">.mbox{grid-column:1/-1;margin:0;gap:8px;min-height:0;grid-template-columns:minmax(0,min(var(--mlist-w,390px),37%)) minmax(0,1fr)}"+
  P+">.mbanner,"+P+">.mbulk{grid-column:1/-1}"+
  /* Listenkopf in einer Zeile: Auswahl, Filter, Sortierung (Ordner und Anzahl stehen schon im Reiter darüber) */
  P+" .mlistp{display:grid;grid-template:auto minmax(0,1fr) / auto minmax(0,1fr) auto}"+P+" .mlh{display:contents}"+P+" .mlh-t{display:none}"+
  P+" .mlh-ck{grid-row:1;grid-column:1;margin:10px 0 6px 12px;align-self:center}"+P+" .mchips{grid-row:1;grid-column:2;padding:10px 8px 6px;min-width:0}"+
  P+" .mlh-so{grid-row:1;grid-column:3;align-self:center;margin:10px 12px 6px 0;width:34px;padding:0;justify-content:center}"+P+" .mlh-so span,"+P+" .mlh-th{display:none}"+
  P+" .mlh .link{grid-row:1;grid-column:3;align-self:center;margin:10px 52px 6px 0}"+P+" .mscroll{grid-row:2;grid-column:1/-1;min-height:0}"+
  P+" .mlistp,"+P+" .mread{min-height:0;border-radius:18px}"+
  /* Mail lesen: mehr Platz; Knopf ↗ blendet Liste und Kopfzeile aus */
  P+" .rtool .mgr{display:inline-flex}"+P+" .rin{padding:14px 12px 18px;gap:12px;overflow-x:hidden;touch-action:pan-y}"+P+" .rin>.mhero:first-child{margin:-14px -12px 2px}"+P+" .rin .mframe{min-height:0}"+
  "html.m-gross .view-post>:is(.mtools,.mfstrip,.head,.mbanner),html.m-gross .view-post .mlistp{display:none!important}html.m-gross .app:has(.view-post) .topbar,html.m-gross .app:has(.view-post) .topbar *{visibility:hidden!important;pointer-events:none!important}html.m-gross:root main>.view.view-post{grid-template:minmax(0,1fr) / minmax(0,1fr)}html.m-gross"+P+">.mbox{grid-row:1;grid-column:1;grid-template-columns:minmax(0,1fr)}"+
  /* Eigene App: Felder in den Bildschirmecken folgen der Rundung des Geräts (55 pt laut Apple-Geräteprofil = 58 px hier, minus Abstand 10 px) */
  "html.app-bar:root main:has(>.view-post){padding-bottom:10px}html.app-bar"+P+" .mlistp{border-bottom-left-radius:48px;overflow:hidden}html.app-bar"+P+" .mscroll{padding-bottom:26px}html.app-bar"+P+" .mtools.mtools-h{margin-left:22px}html.app-bar:root .topbar{padding-left:26px}"+
  "html.app-bar"+P+" .mfstrip{margin-left:4px}html.app-bar.m-gross"+P+" .mread{border-radius:48px 26px 26px 48px;overflow:hidden}html.app-bar.m-gross"+P+" .rtool{padding-left:26px}html.app-bar:root #mcDlg{border-radius:40px}html.app-bar:root #mcDlg .mchead{padding-left:28px}html.app-bar:root #mcDlg .foot{padding-left:26px}"+
  /* Kalender: die Woche füllt den Bildschirm, Kennzahlen und „Braucht dich“ stehen darunter (Seite scrollt) */
  ":root main:has(>.view-kal .kd){height:auto;display:block}:root main>.view-kal:has(.kd){gap:10px}:root .view-kal>.head{flex-wrap:nowrap}:root .view-kal>.head p{display:none}"+
  ":root .view-kal>*{order:2;margin-bottom:0}:root .view-kal>.head,:root .view-kal>.kn{order:0}:root .view-kal>.kd{order:1;flex:none;display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch}"+
  ":root .view-kal .kd-main{order:-1;height:calc(100vh - var(--top-h) - 60px);height:calc(100dvh - var(--top-h) - 60px)}:root .view-kal .kd-side{overflow:visible;height:auto;max-height:none}:root .view-kal .kd-bar{flex-wrap:nowrap}:root .view-kal .kd-bar .t{font-size:16px;white-space:nowrap}"+
  /* Heute: Dorf kleiner, Wetter rechts daneben untereinander (Wunsch Simon 24.12.2026) */
  H+"{--fw:264px;--ph:232px}"+H+">.ag-alp{right:var(--fw)}"+H+" .hx-now{left:18px;top:14px;right:calc(var(--fw) + 16px)}"+H+" .hx-clock{font-size:42px}"+
  H+" .hx-fc{position:absolute;right:0;top:0;width:var(--fw);height:var(--ph);grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(4,minmax(0,1fr))}"+
  H+" .hx-fd{align-content:center;padding:4px 18px;border-left:0;border-top:1px solid var(--line)}"+H+" .hx-fd:first-child{border-top:0}"+H+" .hx-fx{display:none}"+H+" .hx-fh svg{width:30px;height:30px}"+
  H+">.hx-chips{display:none}"+   /* steht aufgeklappt gleich darunter in „Braucht dich“ und als Zähler in der Leiste */
  ":root .view-heute .hx-quick{padding:6px;border-radius:18px}:root .view-heute .hx-q{flex-direction:row;gap:10px;min-height:54px;padding:4px 8px;font-size:14px}:root .view-heute .hx-qi{width:38px;height:38px;border-radius:12px}"+
"}@keyframes duospin{to{transform:rotate(360deg)}}#duoNav[hidden]{display:none!important}");
/* Platz der Knöpfe rechts oben messen, damit die Mailsuche genau daneben endet */
var Q=window.matchMedia&&matchMedia("(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse)");
function fit(){ if(F.M&&F.M.gross&&(!Q||!Q.matches||F.current!=="post"||!document.querySelector(".mread .rtool"))) F.M.gross(false); if(!Q||!Q.matches||F.current!=="post") return; var x=innerWidth; document.querySelectorAll(".topbar>*").forEach(function(e){ var b=e.getBoundingClientRect(); if(b.width) x=Math.min(x,b.left); });
  var m=document.getElementById("main"); if(!m||x>=innerWidth) return; var r=m.getBoundingClientRect(), w=Math.max(0,Math.round(r.right-parseFloat(getComputedStyle(m).paddingRight)-x+8))+"px";
  if(document.documentElement.style.getPropertyValue("--duo-tb")!==w) document.documentElement.style.setProperty("--duo-tb",w); }
var p=0; function soon(){ if(!p) p=requestAnimationFrame(function(){ p=0; fit(); }); }
window.addEventListener("resize",soon); var mn=document.getElementById("main"); if(mn&&window.MutationObserver) new MutationObserver(soon).observe(mn,{childList:true}); soon();
/* Leiste mit Namen: Zähler wie in der normalen Leiste; was unter „Mehr“ liegt, zählt dort zusammen */
var BAR=[["heute","Heute"],["post","Postfach"],["kunden","Aufträge"],["kal","Kalender"],["geld","Finanzen"],["print","Druckshop"]], bar=null; F.duoBar=BAR.map(function(b){ return b[0]; });
function cnt(v){ try{ return F.D&&v&&v.count?+v.count()||0:0; }catch(e){ return 0; } }
function draw(){ var host=document.getElementById("railIn"); if(!host) return; if(!bar){ bar=document.createElement("nav"); bar.id="duoNav"; bar.setAttribute("aria-label","Bereiche"); host.appendChild(bar); }
  bar.hidden=!(F.duo&&F.duo()); if(bar.hidden) return;
  var vis=F.views.filter(function(v){ return !v.hidden; }), cv=F.views.find(function(v){ return v.id===F.current; }), cur=cv&&cv.parent||F.current, inBar=BAR.some(function(b){ return b[0]===cur; }), rest=0, bad=F.connErrors?F.connErrors():0;
  vis.forEach(function(v){ if(!BAR.some(function(b){ return b[0]===v.id; })) rest+=cnt(v); });
  var one=function(attr,ic,name,on,badge){ return '<button type="button" '+attr+(on?' aria-current="page"':'')+'>'+ic+'<span>'+name+'</span>'+badge+'</button>'; };
  var h=BAR.map(function(b){ var v=vis.find(function(x){ return x.id===b[0]; }); if(!v) return ""; var c=cnt(v); return one('data-go="'+b[0]+'"',F.navIcon(v),b[1],cur===b[0],c?'<i>'+c+'</i>':''); }).join("")+
    one('data-act="moresheet"',F.svg("more"),"Mehr",!inBar,rest?'<i>'+rest+'</i>':bad?'<i class="bad"></i>':'');
  if(bar._h!==h){ bar.innerHTML=h; bar._h=h; } }
var rn=F.renderNav; F.renderNav=function(){ var r=rn.apply(this,arguments); draw(); return r; };
window.addEventListener("resize",draw);
/* Eigene App (Simon 24.12.2026): die Menüpunkte stehen auf- und zugeklappt im leeren Streifen rechts unter Uhr und Akku. Den Streifen zeichnet die App selbst,
   die Seite meldet ihr nur Bereich, Zähler und ob ein Fenster offen ist, und blendet dafür ihre eigene Leiste (unten bzw. links) aus. Im Browser passiert hier nichts. */
var AB=null, al=""; try{ AB=window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.leiste||null; }catch(e){}
function tell(){ if(!AB||!F.D) return; var cv=F.views.find(function(v){ return v.id===F.current; }), cur=cv&&cv.parent||F.current, c={}, rest=0;
  F.views.forEach(function(v){ if(v.hidden) return; if(F.duoBar.indexOf(v.id)>-1) c[v.id]=cnt(v); else rest+=cnt(v); }); c.mehr=rest;
  var m={cur:F.duoBar.indexOf(cur)>-1?cur:"mehr",c:c,zu:!!(F.modalOpen&&F.modalOpen())}, k=JSON.stringify(m); if(k===al) return; al=k; try{ AB.postMessage(m); }catch(e){} }
F.setAppBar=function(on){ F.appBar=!!on; document.documentElement.classList.toggle("app-bar",F.appBar); };
if(AB){ var rn2=F.renderNav; F.renderNav=function(){ var r=rn2.apply(this,arguments); tell(); return r; }; var mh=document.getElementById("modalHost"); if(mh&&window.MutationObserver) new MutationObserver(tell).observe(mh,{childList:true});
  /* öffnet die App selbst ein Formular, blieb dessen Einblenden bis zum ersten Antippen stehen → in der App ohne Animation */
  F.css(".modal,.modal .dialog{animation:none!important}html.app-bar .tabbar{display:none!important}html.app-bar :is(.mfab,.mfabx){bottom:calc(18px + env(safe-area-inset-bottom,0px))!important}html.app-bar body:not(.mc-min) .toast{bottom:calc(24px + env(safe-area-inset-bottom,0px))}html.app-bar body main{padding-bottom:84px}@media (min-width:901px){html.app-bar:root{--rail-w:0px}html.app-bar .rail{display:none!important}}"); }
/* leichtes Antippen spürbar (nur in der eigenen iPhone-App vorhanden) */
document.addEventListener("click",function(e){ if(F.duo&&F.duo()&&navigator.vibrate&&e.target.closest&&e.target.closest("#duoNav button,.btn.primary,.mtile,.tb-new")) try{ navigator.vibrate(5); }catch(x){} },true);
/* Leiste gedrückt halten → gleich etwas anlegen (Simon 24.12.2026: wie die Schnellaktionen am App-Symbol, das kann eine Web-App am iPhone nicht).
   Gilt für die Leiste am aufgeklappten Duo und die untere Leiste am Handy; nur Formulare öffnen, nie etwas speichern. */
var K={mail:["post","Neue Mail","compose"],termin:["kal","Neuer Termin","newevent"],aufgabe:["check","Neue Aufgabe","tknew"],rechnung:["euro","Neue Rechnung","newinvoice"],angebot:["offer","Neues Angebot","newoffer"],auftrag:["board","Neuer Auftrag","newproj"],kunde:["kunden","Neuer Kunde / Lead","newlead"],beleg:["camera","Beleg erfassen",""]};
var HOLD={heute:["mail","termin","rechnung","beleg"],post:["mail"],kal:["termin","aufgabe"],kunden:["kunde","angebot","auftrag"],geld:["rechnung","beleg"]};
function beleg(){ var i=document.createElement("input"); i.type="file"; i.className="fsd-scan"; i.accept="image/*,application/pdf"; i.multiple=true; i.hidden=true; document.querySelectorAll("body>.fsd-scan").forEach(function(o){ o.remove(); }); document.body.appendChild(i); i.click(); }
function holdMenu(b){ var l=(HOLD[b.getAttribute("data-go")]||[]).filter(function(k){ return !K[k][2]||F.actions[K[k][2]]; }); if(!l.length||!F.M||!F.M.ctx) return false;
  var r=b.getBoundingClientRect(), side=!!b.closest("#duoNav");
  F.M.ctx(side?r.right+8:r.left,side?r.top:r.top-l.length*48-22,l.map(function(k){ return {icon:K[k][0],label:K[k][1],act:function(){ if(K[k][2]) F.actions[K[k][2]](""); else beleg(); }}; }),"",true); return true; }
var hb=null, ht=0, hx=0, hy=0, eat=0;
function off(){ clearTimeout(ht); ht=0; hb=null; }
document.addEventListener("pointerdown",function(e){ off(); eat=0; if(e.pointerType==="mouse"||!e.isPrimary) return; hb=e.target.closest&&e.target.closest("#duoNav [data-go],.tabbar [data-go]"); if(!hb) return; hx=e.clientX; hy=e.clientY;
  ht=setTimeout(function(){ var b=hb; ht=0; if(b&&b.isConnected&&holdMenu(b)) eat=1; },450); },true);
document.addEventListener("pointermove",function(e){ if(ht&&Math.abs(e.clientX-hx)+Math.abs(e.clientY-hy)>12) off(); },true);
["pointerup","pointercancel"].forEach(function(t){ document.addEventListener(t,function(){ off(); if(eat) setTimeout(function(){ eat=0; },350); },true); });
window.addEventListener("click",function(e){ if(!eat) return; e.preventDefault(); e.stopImmediatePropagation(); },true);   /* Loslassen nach dem Halten wechselt nicht zusätzlich die Seite */
document.addEventListener("contextmenu",function(e){ if(e.target.closest&&e.target.closest("#duoNav,.tabbar")&&matchMedia("(pointer:coarse)").matches) e.preventDefault(); });
F.css("#duoNav button,.tabbar button{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}@media (pointer:coarse){.mctx button{min-height:48px;font-size:16px;padding:8px 16px}.mctx .mci{width:24px;height:24px}.mctx .mci svg{width:21px;height:21px}}");
})();
