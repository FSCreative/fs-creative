/* Aufgeklapptes Falt-Handy (Wunsch Simon 24.12.2026: „E-Mails fangen erst unter der Hälfte an“): Desktop-Ansicht mit flacher Kopfzeile.
   Greift nur bei Touch-Geräten im Querformat (901–1000 px breit, höchstens 760 px hoch; die App legt dort auf 920 px aus, siehe admin-cockpit.html) – Mac, iPad und zugeklapptes Handy bleiben unverändert. */
(function(){
"use strict";
var F=window.FSC; if(!F||!F.css) return;
var P=":root .view-post", H=":root .view-heute .hx-strip.has-alp";
F.css("@media (min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){"+
  ":root{--rail-w:calc(64px + env(safe-area-inset-left,0px));--top-h:calc(54px + env(safe-area-inset-top,0px))}"+
  /* Kopfzeile und Seitenleiste flacher */
  ":root .topbar{gap:6px;padding-inline:14px calc(14px + env(safe-area-inset-right,0px))}:root .tb-search{height:40px}:root .tb-search kbd,"+P+" kbd{display:none}"+
  ":root .topbar .tb-new,:root .topbar .tb-i{height:40px;min-height:40px}"+
  ":root .rail-in{padding:calc(8px + env(safe-area-inset-top,0px)) 6px 6px calc(6px + env(safe-area-inset-left,0px))}:root .brand{padding:0 0 4px}:root .rail .nav-btn{padding:0;min-height:40px;align-items:center}"+
  ":root .nav-g{padding:3px 0 2px;margin-top:3px}:root .rail-user{padding:5px 0 0}"+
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
  P+">.mbox{grid-column:1/-1;margin:0;gap:8px;min-height:0;grid-template-columns:minmax(0,min(var(--mlist-w,390px),46%)) minmax(0,1fr)}"+
  P+">.mbanner,"+P+">.mbulk{grid-column:1/-1}"+
  /* Listenkopf in einer Zeile: Auswahl, Filter, Sortierung (Ordner und Anzahl stehen schon im Reiter darüber) */
  P+" .mlistp{display:grid;grid-template:auto minmax(0,1fr) / auto minmax(0,1fr) auto}"+P+" .mlh{display:contents}"+P+" .mlh-t{display:none}"+
  P+" .mlh-ck{grid-row:1;grid-column:1;margin:10px 0 6px 12px;align-self:center}"+P+" .mchips{grid-row:1;grid-column:2;padding:10px 8px 6px;min-width:0}"+
  P+" .mlh-so{grid-row:1;grid-column:3;align-self:center;margin:10px 12px 6px 0;width:34px;padding:0;justify-content:center}"+P+" .mlh-so span,"+P+" .mlh-th{display:none}"+
  P+" .mlh .link{grid-row:1;grid-column:3;align-self:center;margin:10px 52px 6px 0}"+P+" .mscroll{grid-row:2;grid-column:1/-1;min-height:0}"+
  P+" .mlistp,"+P+" .mread{min-height:0;border-radius:18px}"+
  /* Kalender: die Woche füllt den Bildschirm, Kennzahlen und „Braucht dich“ stehen darunter (Seite scrollt) */
  ":root main:has(>.view-kal .kd){height:auto;display:block}:root main>.view-kal:has(.kd){gap:10px}:root .view-kal>.head{flex-wrap:nowrap}:root .view-kal>.head p{display:none}"+
  ":root .view-kal>*{order:2;margin-bottom:0}:root .view-kal>.head{order:0}:root .view-kal>.kd{order:1;flex:none;display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch}"+
  ":root .view-kal .kd-main{order:-1;height:calc(100vh - var(--top-h) - 60px);height:calc(100dvh - var(--top-h) - 60px)}:root .view-kal .kd-side{overflow:visible;height:auto;max-height:none}:root .view-kal .kd-bar{flex-wrap:nowrap}:root .view-kal .kd-bar .t{font-size:16px;white-space:nowrap}"+
  /* Heute: Dorf kleiner, Wetter rechts daneben untereinander (Wunsch Simon 24.12.2026) */
  H+"{--fw:264px;--ph:232px}"+H+">.ag-alp{right:var(--fw)}"+H+" .hx-now{left:18px;top:14px;right:calc(var(--fw) + 16px)}"+H+" .hx-clock{font-size:42px}"+
  H+" .hx-fc{position:absolute;right:0;top:0;width:var(--fw);height:var(--ph);grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(4,minmax(0,1fr))}"+
  H+" .hx-fd{align-content:center;padding:4px 18px;border-left:0;border-top:1px solid var(--line)}"+H+" .hx-fd:first-child{border-top:0}"+H+" .hx-fx{display:none}"+H+" .hx-fh svg{width:30px;height:30px}"+
  H+">.hx-chips{padding:12px 16px}"+
"}");
/* Platz der Knöpfe rechts oben messen, damit die Mailsuche genau daneben endet */
var Q=window.matchMedia&&matchMedia("(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse)");
function fit(){ if(!Q||!Q.matches||F.current!=="post") return; var x=innerWidth; document.querySelectorAll(".topbar>*").forEach(function(e){ var b=e.getBoundingClientRect(); if(b.width) x=Math.min(x,b.left); });
  var m=document.getElementById("main"); if(!m||x>=innerWidth) return; var r=m.getBoundingClientRect(), w=Math.max(0,Math.round(r.right-parseFloat(getComputedStyle(m).paddingRight)-x+8))+"px";
  if(document.documentElement.style.getPropertyValue("--duo-tb")!==w) document.documentElement.style.setProperty("--duo-tb",w); }
var p=0; function soon(){ if(!p) p=requestAnimationFrame(function(){ p=0; fit(); }); }
window.addEventListener("resize",soon); var mn=document.getElementById("main"); if(mn&&window.MutationObserver) new MutationObserver(soon).observe(mn,{childList:true}); soon();
})();
