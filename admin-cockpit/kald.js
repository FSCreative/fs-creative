/* Kalender am PC im Outlook-Stil: links Mini-Monat + Bereiche, rechts Tag / Arbeitswoche / Woche mit Stundenraster oder Monat.
   Daten, Dialoge und Monatsraster kommen aus kal.js (F.kalApi). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, UI=F.UI;
function A(){ return F.kalApi; }
var HR=48, LISTN=28, DOW=["Mo","Di","Mi","Do","Fr","Sa","So"];
UI.kdView=UI.kdView||F.ls("fsc_kal_dview")||"workweek";
var PLUS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

/* Neues Design (03.12.2026, Druckshop-Stil): Kennzahlen oben, Seitenleiste als Karte mit „Braucht dich“, Segment-Umschalter,
   „heute“ als gefüllter Kreis, Termine als getönte Blöcke mit weichen Ecken, Liste als Karten je Tag */
F.css(
'.kd{display:grid;grid-template-columns:260px minmax(0,1fr);gap:18px;align-items:start}'+
'.kd-side{display:grid;gap:20px;padding:16px;position:sticky;top:60px;align-content:start}'+   /* Zeilen nicht strecken (sonst riesiger Knopf, weite Abstände) */
'.kd-new{justify-content:center;width:100%;height:42px;min-height:42px!important;align-self:start;padding:0 14px;font-size:14px;border-radius:12px}'+
'.kd-side .kx-h2{margin-bottom:8px}'+
'.kd-side .kx-needs-l{box-shadow:none;background:var(--sunk);border-radius:16px}'+
'.kd-side .kx-need{padding:10px;gap:10px;min-height:52px}.kd-side .kx-need:hover{background:var(--line)}'+
'.kd-side .kx-ni{width:34px;height:34px;border-radius:10px}.kd-side .kx-ni svg{width:18px;height:18px}'+
'.kd-side .kx-nt b{font-size:14px}.kd-side .kx-nt span{font-size:12.5px}'+
'.kd-side .kx-ok{font-size:13px;padding:8px 12px}'+
'.kd-minibox{padding:0}'+
'.kd-mini-h{display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:15px;text-transform:capitalize;margin-bottom:6px}'+
'.kd-mini-h button{border:0;background:none;color:var(--ink-2);width:30px;height:30px;border-radius:50%;display:inline-grid;place-items:center;cursor:pointer;transition:background .15s}.kd-mini-h button:hover{background:var(--sunk)}.kd-mini-h button svg{width:16px;height:16px}'+
'.kd-mini{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px;text-align:center}'+
'.kd-mini span{font-size:11px;color:var(--ink-3);font-weight:700;padding:2px 0}'+
'.kd-mini button{border:0;background:none;color:var(--ink);font:600 12.5px/1 var(--f-body);font-variant-numeric:tabular-nums;height:30px;border-radius:50%;position:relative;cursor:pointer;transition:background .15s}'+
'.kd-mini button:hover{background:var(--sunk)}'+
'.kd-mini button.out{color:var(--ink-3)}'+
'.kd-mini button.inr{background:var(--glow-soft);color:var(--glow-ink);border-radius:10px}'+
'.kd-mini button.today{background:var(--glow);color:var(--on-glow);font-weight:800;border-radius:50%}'+
'.kd-mini button.has:after{content:"";position:absolute;bottom:3px;left:50%;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--ink-3)}'+
'.kd-mini button.today.has:after{background:var(--on-glow)}'+
'.kd-leg{display:grid;gap:7px;font-size:13px;color:var(--ink-2)}.kd-leg b{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3);font-weight:700}'+
'.kd-leg span{display:flex;align-items:center;gap:8px}.kd-leg i{width:10px;height:10px;border-radius:50%;background:var(--c);flex:none}'+
'.kd-side .kst{padding:0;font-size:12px}'+
'.kd-main{min-width:0;overflow:clip}'+
'.kd-bar{display:flex;align-items:center;gap:8px;padding:14px 16px 12px;flex-wrap:wrap}'+
'.kd-bar .t{font-size:20px;font-weight:800;letter-spacing:-.01em;margin:0 6px;text-transform:capitalize}'+
'.kd-bar .sp{flex:1}'+
'.kd-bar>.btn{border-radius:99px;padding-inline:16px}'+
'.kd-seg{display:inline-grid;grid-auto-flow:column;gap:4px;padding:4px;border-radius:14px;background:var(--sunk)}'+
'.kd-seg button{height:34px;padding:0 14px;border:0;border-radius:10px;background:none;font:inherit;font-size:13.5px;font-weight:700;color:var(--ink-3);cursor:pointer;transition:background .15s,color .15s,box-shadow .15s}.kd-seg button:hover{color:var(--ink)}'+
'.kd-seg button[aria-pressed="true"]{background:var(--panel);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06),0 4px 12px rgba(0,0,0,.06)}'+
'.kd-nav{width:36px;height:36px;border:0;background:none;border-radius:50%;color:var(--ink);display:inline-grid;place-items:center;cursor:pointer;transition:background .15s,transform .12s}.kd-nav:hover{background:var(--sunk)}.kd-nav:active{transform:scale(.94)}.kd-nav svg{width:18px;height:18px}'+
/* Wochenraster */
'.kw{--cols:5;display:grid;grid-template-columns:56px repeat(var(--cols),minmax(0,1fr))}'+
'.kw-h{position:sticky;top:0;z-index:3;background:var(--panel);border-bottom:1px solid var(--line)}'+
'.kw-h .d{padding:6px 6px 10px;display:flex;flex-direction:column-reverse;align-items:center;gap:4px;cursor:pointer;min-width:0}'+
'.kw-h .d b{width:36px;height:36px;display:grid;place-items:center;border-radius:50%;font-size:18px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;transition:background .15s}'+
'.kw-h .d span{font-size:11.5px;color:var(--ink-3);font-weight:700;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}'+
'.kw-h .d:hover b{background:var(--sunk)}'+
'.kw-h .d.today b,.kw-h .d.today:hover b{background:var(--glow);color:var(--on-glow);font-weight:800}.kw-h .d.today span{color:var(--glow)}'+
'.kw-all{border-bottom:1px solid var(--line)}'+
'.kw-all .c{border-left:1px solid var(--line);padding:4px;display:grid;gap:3px;min-height:30px;align-content:start}'+
'.kw-all .lbl{font-size:11px;color:var(--ink-3);padding:8px 5px 8px 0;text-align:right;white-space:nowrap;letter-spacing:-.01em}'+
'.kw-all button{border:0;background:color-mix(in srgb,var(--c) 18%,var(--panel));box-shadow:inset 3px 0 0 var(--c);color:var(--ink);border-radius:8px;padding:3px 7px 3px 9px;font:inherit;font-size:12px;font-weight:600;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;cursor:pointer;transition:background .15s}'+
'.kw-all button:hover{background:color-mix(in srgb,var(--c) 28%,var(--panel))}'+
'.kw-all button svg,.kwe b svg{width:11px;height:11px;vertical-align:-1px;margin-right:3px}'+
'.kw-scroll{max-height:calc(100vh - 290px);min-height:420px;overflow-y:auto}'+
'.kw-times .tm{height:'+HR+'px;position:relative}.kw-times .tm span{position:absolute;top:-7px;right:8px;font:600 11px/1 var(--f-body);font-variant-numeric:tabular-nums;color:var(--ink-3)}'+
'.kw-col{position:relative;border-left:1px solid var(--line);background:repeating-linear-gradient(to bottom,transparent 0,transparent '+(HR-1)+'px,var(--line) '+(HR-1)+'px,var(--line) '+HR+'px)}'+
'.kw-col.today{background-color:color-mix(in srgb,var(--glow-soft) 45%,transparent)}'+
'.kw-col .slot{position:absolute;left:0;right:0;height:'+(HR/2)+'px;cursor:pointer;border-radius:6px}.kw-col .slot:hover{background:color-mix(in srgb,var(--glow) 10%,transparent)}'+
/* Termine im Raster: deckender, getönter Grund mit Farbstreifen, weiche Ecken; feiner Rand trennt Nachbartermine */
'.kwe{position:absolute;z-index:1;border:0;background:color-mix(in srgb,var(--c) 18%,var(--panel));box-shadow:inset 3px 0 0 var(--c),0 0 0 1px var(--panel);color:var(--ink);border-radius:8px;padding:4px 7px 4px 10px;text-align:left;font:inherit;font-size:12px;line-height:1.3;overflow:hidden;cursor:pointer;transition:background .15s}'+
'.kwe:hover{background:color-mix(in srgb,var(--c) 28%,var(--panel));z-index:2}'+
'.kwe b{display:block;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.kwe small{display:block;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}'+
'.kw-now{position:absolute;left:-1px;right:0;height:2px;background:var(--bad);z-index:2}.kw-now:before{content:"";position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--bad)}'+
'.kd-main .kcal-h,.kd-main .kst,.kd-main .klegend{display:none}.kd-main>section.panel{box-shadow:none;border-radius:0;border:0;background:transparent}'+
/* Liste: Karten je Tag. Immer mit .kd-main davor: zfin.js hat gleichnamige Klassen und lädt später (Tage standen sonst zerrissen rechts) */
'.kd-main .kl{display:grid;gap:18px;padding:4px 16px 20px}'+
'.kd-main .kl-day{display:grid;justify-content:normal;padding:0;font-size:inherit;font-weight:inherit;color:inherit;grid-template-columns:56px minmax(0,1fr);gap:14px;align-items:start}'+
'.kd-main .kl-dn{display:grid;justify-items:center;gap:3px;padding-top:2px}'+
'.kd-main .kl-dn span{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3)}'+
'.kd-main .kl-dn b{width:40px;height:40px;display:grid;place-items:center;border-radius:50%;font-size:19px;font-weight:800;font-variant-numeric:tabular-nums}'+
'.kd-main .kl-day.today .kl-dn b{background:var(--glow);color:var(--on-glow)}.kd-main .kl-day.today .kl-dn span{color:var(--glow)}'+
'.kd-main .kl-b{min-width:0}'+
'.kd-main .kl-h{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:36px;margin:0 0 8px}'+
'.kd-main .kl-h b{font-size:15px;font-weight:800}.kd-main .kl-h small{color:var(--ink-3);font-size:13px;font-weight:600;margin-left:8px}'+
'.kd-main .kl-add{width:36px;height:36px;flex:none;border:0;border-radius:50%;background:var(--sunk);color:var(--ink-2);display:grid;place-items:center;cursor:pointer;opacity:0;transition:opacity .15s,background .15s,transform .12s}'+
'.kd-main .kl-day:hover .kl-add,.kd-main .kl-day.today .kl-add,.kd-main .kl-add:focus-visible{opacity:1}.kd-main .kl-add:hover{background:var(--line)}.kd-main .kl-add:active{transform:scale(.94)}.kd-main .kl-add svg{width:18px;height:18px}'+
'.kd-main .kl-card{border-radius:18px;background:var(--sunk);overflow:hidden}.kd-main .kl-card .kdv:first-child{border-top:0}.kd-main .kl-card .kdv:hover{background:var(--line)}'+
'.kd-main .kl-free{padding:14px 16px;color:var(--ink-3);font-size:14px}'+
'.kd-main .kl-empty{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:40px 20px;color:var(--ink-3);font-size:14px}.kd-main .kl-empty b{font-size:16px;color:var(--ink)}'+
'.kd-main .kl-empty>svg{width:44px;height:44px;padding:11px;border-radius:50%;background:var(--ok-soft);color:var(--ok)}'+
'@media (max-width:1100px){.kd{grid-template-columns:minmax(0,1fr)}'+
  '.kd>.kd-side{position:static;padding:0;background:none;box-shadow:none;border-radius:0}.kd>.kd-side>:not(.kx-needs){display:none}'+
  '.kd-side .kx-needs-l{background:var(--panel);box-shadow:var(--card-sh);border-radius:20px}}'+
'@media (prefers-reduced-motion:reduce){.kd-seg button,.kd-nav,.kd-mini button,.kwe,.kw-all button,.kl-add{transition:none}.kd-nav:active,.kl-add:active{transform:none}}'
);
/* iPhone Duo aufgeklappt: Zeitraum und Ansicht in einer Zeile, darunter füllt der Kalender den Bildschirm und scrollt in sich */
F.duoCss(
':root main .view-kal .kd-main{display:flex;flex-direction:column;height:calc(100vh - var(--top-h) - 18px);height:calc(100dvh - var(--top-h) - 18px);min-height:300px}:root main .view-kal:has(>.kn) .kd-main{height:calc(100vh - var(--top-h) - 96px);height:calc(100dvh - var(--top-h) - 96px)}'+
':root .view-kal .kd-bar{flex:none;gap:6px;padding:8px 10px}:root .view-kal .kd-bar .t{flex:1 1 0;min-width:0;margin:0 4px;overflow:hidden;text-overflow:ellipsis}:root .view-kal .kd-bar .sp{display:none}:root .kd-bar>.btn:not(.icon){padding-inline:13px}'+
':root .kd-nav{width:40px;height:42px;flex:none}:root .kd-nav+.kd-nav{margin-left:-4px}:root .kd-seg{gap:0;padding:3px;flex:none}:root .kd-seg button{height:40px;padding:0 12px;font-size:13.5px}'+
':root .kd-main .kw-h,:root .kd-main .kw-all{flex:none}:root .kw-h .d{flex-direction:row-reverse;justify-content:center;gap:6px;padding:2px 4px 4px;min-height:42px}:root .kw-h .d b{width:34px;height:34px;font-size:17px}'+
':root .kw-scroll{flex:1 1 0;min-height:0;max-height:none;overscroll-behavior:contain;touch-action:pan-y}:root .kwe.kedit{touch-action:pan-y}'+   /* Wischen muss auch auf einem Termin beginnen dürfen */
':root .kw-all{max-height:104px;overflow-y:auto}:root .kw-all button{min-height:30px;border-radius:9px}:root .kw-all.one .c{display:flex;flex-wrap:wrap}'+
':root .kd-main .kl{flex:1 1 0;min-height:0;overflow-y:auto;overscroll-behavior:contain;gap:12px;align-content:start}:root .kd-main .kl-add{opacity:1;width:42px;height:42px}'+
/* Monat: sechs Wochen ohne Scrollen, Tippen auf den Tag öffnet seine Einträge (die Zeilen im Raster wären zu klein) */
':root .kd-main>section.panel{flex:1 1 0;min-height:0;display:flex;flex-direction:column;overflow:hidden}:root .kd-main .kgrid{flex:1 1 0;min-height:0;grid-template-rows:repeat(6,minmax(0,1fr))}:root .kd-main .kdows div{padding:0 6px 4px}'+
':root .kd-main .kcell{position:relative;min-height:0;overflow:hidden;padding:3px 4px}:root .kd-main .kcell .kdn{width:26px;height:26px}:root .kd-main .kcell .kc{line-height:1.4}:root .kd-main .kcell>*{pointer-events:none}:root .kd-main .kmore{position:absolute;top:5px;right:3px}'+
/* Darunter: „Braucht dich“ neben Mini-Monat, Bereichen und Stand der Kalender */
':root .kd>.kd-side{display:grid;grid-template-columns:minmax(0,1fr) 312px;gap:12px 18px;align-items:start}:root .kd>.kd-side>.kd-minibox{display:block;grid-column:2;grid-row:1/4;padding:14px;border-radius:20px;background:var(--panel);box-shadow:var(--card-sh)}:root .kd>.kd-side>.kx-needs{grid-column:1}'+
':root .kd>.kd-side>.kd-leg{display:flex;flex-wrap:wrap;gap:8px 16px;grid-column:1}:root .kd-leg b{display:none}:root .kd>.kd-side>.kst{display:flex;grid-column:1;font-size:12.5px}:root .kd-side .kst .link{min-height:42px}'+
':root .kd-mini button{height:40px;font-size:14px}:root .kd-mini-h button{width:42px;height:42px}:root .kd-mini span{font-size:12px}'
);
/* im Browser steht links die Menüleiste: etwas weniger Platz in der Kopfzeile */
F.duoCss('html:not(.app-bar):root .kd-seg button{padding:0 10px;font-size:13px}');

function sel(){ var a=A(); if(!a.isoOk(UI.kalSel)) UI.kalSel=a.today(); return UI.kalSel; }
function wStart(iso){ var d=new Date(iso+"T12:00:00"); return A().addDays(iso,-((d.getDay()+6)%7)); }
function mins(t){ var m=String(t||"").match(/^(\d{1,2}):(\d{2})/); return m?(+m[1])*60+(+m[2]):null; }
function days(){ var a=A(), s=sel(), v=UI.kdView;
  if(v==="day") return [s];
  if(v==="list"){ var l=[]; for(var j=0;j<LISTN;j++) l.push(a.addDays(s,j)); return l; }   /* Liste: 4 Wochen ab dem gewählten Tag */
  var ws=wStart(s), n=v==="workweek"?5:7, out=[]; for(var i=0;i<n;i++) out.push(a.addDays(ws,i)); return out; }
function rangeTitle(ds){
  var f=new Date(ds[0]+"T12:00:00"), l=new Date(ds[ds.length-1]+"T12:00:00");
  if(UI.kdView==="month") return new Date(A().curMonth()+"-15T12:00:00").toLocaleDateString("de-AT",{month:"long",year:"numeric"});
  if(ds.length===1) return f.toLocaleDateString("de-AT",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  var sameM=f.getMonth()===l.getMonth();
  return f.getDate()+"."+(sameM?"":" "+f.toLocaleDateString("de-AT",{month:"long"}))+" – "+l.getDate()+". "+l.toLocaleDateString("de-AT",{month:"long",year:"numeric"});
}
/* kurz fürs aufgeklappte iPhone Duo: „28. Dez. – 1. Jän.“ */
function rangeShort(ds){
  var f=new Date(ds[0]+"T12:00:00"), l=new Date(ds[ds.length-1]+"T12:00:00"), m=function(d){ return d.toLocaleDateString("de-AT",{month:"short"}); };
  if(UI.kdView==="month") return rangeTitle(ds);
  if(ds.length===1) return f.toLocaleDateString("de-AT",{weekday:"short"}).replace(/\.?$/,"., ")+f.getDate()+". "+m(f);
  return f.getDate()+"."+(f.getMonth()===l.getMonth()?"":" "+m(f))+" – "+l.getDate()+". "+m(l);
}
function layout(list){
  var ev=list.map(function(e){ var st=mins(e.time), en=mins(e.end); if(en==null||en<=st) en=st+60; return {e:e,st:st,en:en,col:0,cols:1}; }).sort(function(x,y){ return x.st-y.st||y.en-x.en; });
  var groups=[], cur=null;
  ev.forEach(function(x){ if(!cur||x.st>=cur.end){ cur={items:[],end:x.en}; groups.push(cur); } cur.items.push(x); cur.end=Math.max(cur.end,x.en); });
  groups.forEach(function(g){ var ends=[]; g.items.forEach(function(x){ var c=0; while(ends[c]!=null&&ends[c]>x.st) c++; x.col=c; ends[c]=x.en; }); g.items.forEach(function(x){ x.cols=ends.length; }); });
  return ev;
}
function miniHtml(map){
  var a=A(), s=sel(), m=(UI.kdMini||s.slice(0,7)).split("-"), y=+m[0], mo=+m[1]-1, first=new Date(y,mo,1), start=F.ymd(new Date(y,mo,1-((first.getDay()+6)%7))), t=a.today(), ds=UI.kdView==="month"?[]:days(), cells="";
  for(var i=0;i<42;i++){ var k=a.addDays(start,i), d=new Date(k+"T12:00:00");
    cells+='<button type="button" data-kdday="'+k+'" class="'+(d.getMonth()!==mo?"out ":"")+(k===t?"today ":"")+(ds.indexOf(k)>-1?"inr ":"")+((map[k]||[]).length?"has":"")+'" aria-label="'+esc(a.longDate(k))+'">'+d.getDate()+'</button>'; }
  return '<div class="kd-minibox"><div class="kd-mini-h"><span>'+esc(first.toLocaleDateString("de-AT",{month:"long",year:"numeric"}))+'</span><span><button type="button" data-act="kdmini:-1" aria-label="Voriger Monat">'+F.svg("chevL")+'</button><button type="button" data-act="kdmini:1" aria-label="Nächster Monat">'+F.svg("chevR")+'</button></span></div>'+
    '<div class="kd-mini">'+DOW.map(function(x){ return '<span>'+x.charAt(0)+'</span>'; }).join("")+cells+'</div></div>';
}
function weekHtml(map){
  var a=A(), ds=days(), t=a.today(), n=ds.length;
  var head='<div class="kw kw-h" style="--cols:'+n+'"><div></div>'+ds.map(function(k){ var d=new Date(k+"T12:00:00"); return '<div class="d'+(k===t?" today":"")+'" data-kdday="'+k+'" title="Tagesansicht"><b>'+d.getDate()+'</b><span>'+DOW[(d.getDay()+6)%7]+(n===1?" · "+d.toLocaleDateString("de-AT",{month:"long"}):"")+'</span></div>'; }).join("")+'</div>';
  var all='<div class="kw kw-all'+(n===1?" one":"")+'" style="--cols:'+n+'"><div class="lbl">ganztägig</div>'+ds.map(function(k){ return '<div class="c" data-kdcol="'+k+'">'+(map[k]||[]).filter(function(e){ return mins(e.time)==null; }).map(function(e){ return '<button type="button" style="--c:var(--sp-'+e.c+')" data-act="'+esc(e.act)+'"'+(e.editable?' data-kev="'+esc(e.id)+'" data-kday="'+k+'"':'')+' title="'+esc(e.label+" · "+(e.money?"Rechnung":e.sub))+'">'+(F.kalIco?F.kalIco(e):'')+esc(e.label)+'</button>'; }).join("")+'</div>'; }).join("")+'</div>';
  var times='<div class="kw-times">'; for(var h=0;h<24;h++) times+='<div class="tm">'+(h?'<span>'+String(h).padStart(2,"0")+':00</span>':'')+'</div>'; times+='</div>';
  var cols=ds.map(function(k){
    var slots=""; for(var s2=0;s2<48;s2++) slots+='<div class="slot" style="top:'+(s2*HR/2)+'px" data-kdslot="'+k+'|'+String(Math.floor(s2/2)).padStart(2,"0")+':'+(s2%2?"30":"00")+'"></div>';
    var evs=layout((map[k]||[]).filter(function(e){ return mins(e.time)!=null; })).map(function(x){ var top=x.st/60*HR, hg=Math.max(20,(x.en-x.st)/60*HR-2), w=100/x.cols;
      return '<button type="button" class="kwe'+(x.e.editable?' kedit':'')+'" data-act="'+esc(x.e.act)+'"'+(x.e.editable?' data-kev="'+esc(x.e.id)+'" data-kday="'+k+'" data-kst="'+x.st+'" data-ken="'+x.en+'"':'')+' style="--c:var(--sp-'+x.e.c+');top:'+top+'px;height:'+hg+'px;left:calc('+(w*x.col)+'% + 2px);width:calc('+w+'% - 5px)" title="'+esc(x.e.time+(x.e.end?"–"+x.e.end:"")+" · "+x.e.label+(x.e.loc?" · "+x.e.loc:""))+'"><b>'+(F.kalIco?F.kalIco(x.e):'')+esc(x.e.label)+'</b>'+(hg>34?'<small>'+esc(x.e.time+(x.e.end?"–"+x.e.end:""))+(x.e.loc?" · "+esc(x.e.loc):"")+'</small>':'')+(x.e.editable?'<span class="kwe-rs t" aria-hidden="true"></span><span class="kwe-rs b" aria-hidden="true"></span>':'')+'</button>'; }).join("");
    var now=""; if(k===t){ var d=new Date(); now='<div class="kw-now" style="top:'+((d.getHours()*60+d.getMinutes())/60*HR)+'px"></div>'; }
    return '<div class="kw-col'+(k===t?" today":"")+'" data-kdcol="'+k+'">'+slots+evs+now+'</div>';
  }).join("");
  return head+all+'<div class="kw-scroll" id="kwScroll"><div class="kw" style="--cols:'+n+'">'+times+cols+'</div></div>';
}
/* Liste: Karten je Tag (nur Tage mit Einträgen; heute immer) – Zeilen wie in der Tagesansicht (kal.js dvItem) */
function listHtml(map){
  var a=A(), ds=days(), t=a.today(), out="";
  ds.forEach(function(k){
    var list=map[k]||[]; if(!list.length&&k!==t) return;
    var d=new Date(k+"T12:00:00"), dd=a.diffDays(k,t), rel=dd===0?"Heute":dd===1?"Morgen":dd===-1?"Gestern":"";
    out+='<div class="kl-day'+(k===t?" today":"")+'"><div class="kl-dn" aria-hidden="true"><span>'+DOW[(d.getDay()+6)%7]+'</span><b>'+d.getDate()+'</b></div><div class="kl-b">'+
      '<div class="kl-h"><span><b>'+esc((rel?rel+" · ":"")+a.longDate(k,k.slice(0,4)===t.slice(0,4)))+'</b>'+(list.length?'<small>'+list.length+(list.length===1?" Eintrag":" Einträge")+'</small>':'')+'</span>'+
      '<button type="button" class="kl-add" data-act="newevent:'+k+'" aria-label="Neuer Termin am '+esc(a.longDate(k))+'" title="Neuer Termin an diesem Tag">'+PLUS+'</button></div>'+
      (list.length?'<div class="kl-card">'+list.map(a.dvItem).join("")+'</div>':'<div class="kl-card"><div class="kl-free">Frei – nichts eingetragen.</div></div>')+'</div></div>';
  });
  if(!out) out='<div class="kl-empty">'+F.svg("checkCircle")+'<b>Nichts eingetragen</b>In diesem Zeitraum gibt es keine Einträge.</div>';
  return '<div class="kl">'+out+'</div>';
}
F.kalDesk=function(){
  var a=A(), map=a.calItems(), v=UI.kdView, ds=days(), s=sel();
  var seg=[["day","Tag"],["workweek","Arbeitswoche"],["week","Woche"],["month","Monat"],["list","Liste"]].map(function(o){ return '<button type="button" data-act="kdview:'+o[0]+'" aria-pressed="'+(v===o[0])+'">'+o[1]+'</button>'; }).join("");
  var bar='<div class="kd-bar"><button type="button" class="btn" data-act="kdtoday">Heute</button><button type="button" class="kd-nav" data-act="kdshift:-1" aria-label="Zurück" title="Zurück (←)">'+F.svg("chevL")+'</button><button type="button" class="kd-nav" data-act="kdshift:1" aria-label="Weiter" title="Weiter (→)">'+F.svg("chevR")+'</button><span class="t">'+esc(F.duo&&F.duo()?rangeShort(ds):rangeTitle(ds))+'</span><span class="sp"></span><div class="kd-seg" role="group" aria-label="Ansicht">'+seg+'</div></div>';
  var leg='<div class="kd-leg"><b>Bereiche</b>'+a.SPARTEN.map(function(x){ return '<span><i style="--c:var(--sp-'+x[0]+')"></i>'+esc(x[0]==="privat"?"Privat (iCloud)":x[1])+'</span>'; }).join("")+'<span><i style="--c:var(--sp-todo)"></i>Fristen (Aufträge)</span><span><i style="--c:var(--sp-inv)"></i>Rechnung fällig</span></div>';
  return (a.kpisHtml?a.kpisHtml("kdtoday"):'')+
    '<div class="kd"><aside class="panel kd-side"><button type="button" class="btn primary kd-new" data-act="newevent:'+s+'">+ Neuer Termin</button>'+(a.needsHtml?a.needsHtml():'')+miniHtml(map)+leg+a.statusLine()+'</aside>'+
    '<section class="panel kd-main">'+bar+(v==="month"?a.vCal():v==="list"?listHtml(map):weekHtml(map))+'</section></div>';
};
/* Nach dem Aufbau zur Arbeitszeit scrollen (einmal je Ansicht/Zeitraum) */
var lastKey="";
var _after=null;
function afterDesk(){
  var sc=document.getElementById("kwScroll"); if(!sc) return;
  var key=UI.kdView+"|"+days()[0]; if(key===lastKey&&sc.scrollTop>0) return; lastKey=key;
  var d=new Date(), h=days().indexOf(A().today())>-1&&d.getHours()>=9&&d.getHours()<=17?d.getHours()-2:7; sc.scrollTop=h*HR-10;   /* etwas Luft: die erste Uhrzeit war sonst halb verdeckt */
}
var v=F.views.find(function(x){ return x.id==="kal"; });
if(v){ _after=v.after; v.after=function(){ if(_after) _after(); if(!A().isMobile()&&UI.kalTab!=="todo") afterDesk(); }; }

function shift(n){
  var a=A(), v=UI.kdView;
  if(v==="month"){ var m=a.curMonth().split("-"); UI.kalMonth=F.ymd(new Date(+m[0],+m[1]-1+n,1)).slice(0,7); UI.kalSel=UI.kalMonth+"-01"; }
  else UI.kalSel=a.addDays(sel(),n*(v==="day"?1:v==="list"?LISTN:7));
  UI.kalMonth=UI.kalSel.slice(0,7); UI.kdMini=null; F._forceRender=true; F.render(); return true;
}
F.kalDeskShift=function(n){ if(A().isMobile()||UI.kalTab==="todo") return false; return shift(n); };
F.action("kdshift",function(n){ shift(+n); });
F.action("kdtoday",function(){ UI.kalSel=A().today(); UI.kalMonth=UI.kalSel.slice(0,7); UI.kdMini=null; F._forceRender=true; F.render(); });
F.action("kdview",function(v){ UI.kdView=v; F.ls("fsc_kal_dview",v); lastKey=""; if(v==="month") UI.kalMonth=sel().slice(0,7); F._forceRender=true; F.render(); });
F.action("kdmini",function(n){ var m=(UI.kdMini||sel().slice(0,7)).split("-"); UI.kdMini=F.ymd(new Date(+m[0],+m[1]-1+(+n),1)).slice(0,7); F._forceRender=true; F.render(); });
F.listen("click","[data-kdday]",function(el){ var k=el.getAttribute("data-kdday"); UI.kalSel=k; UI.kalMonth=k.slice(0,7); UI.kdMini=null; if(el.classList.contains("d")){ UI.kdView="day"; F.ls("fsc_kal_dview","day"); } else if(UI.kdView==="month"){ UI.kdView="day"; } F._forceRender=true; F.render(); });
/* Aufgeklapptes iPhone Duo: seitlich wischen = nächster/voriger Zeitraum (wie am Handy) */
(function(){
  var g=null;
  document.addEventListener("touchstart",function(e){ g=null; if(e.touches.length!==1||F.current!=="kal"||!(F.duo&&F.duo())) return; var t=e.touches[0]; if(e.target.closest&&e.target.closest(".view-kal .kd-main")&&!e.target.closest(".kd-bar,#kgrid")) g={x:t.clientX,y:t.clientY}; },{passive:true});
  document.addEventListener("touchend",function(e){ if(!g) return; var t=e.changedTouches[0], dx=t.clientX-g.x, dy=t.clientY-g.y; g=null; if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.8) shift(dx<0?1:-1); },{passive:true});
  document.addEventListener("touchcancel",function(){ g=null; },{passive:true});
})();
/* Klick in eine freie halbe Stunde: neuer Termin mit Uhrzeit */
F.listen("click","[data-kdslot]",function(el){
  var p=el.getAttribute("data-kdslot").split("|"); A().openEventEdit(null,p[0]);
  setTimeout(function(){ var f=document.querySelector('form[data-form="kalevent"]'); if(!f) return; f.time.value=p[1]; var hh=+p[1].slice(0,2)+1; if(f.end) f.end.value=String(Math.min(23,hh)).padStart(2,"0")+p[1].slice(2); },30);
});
})();
