/* Schnellsuche / Befehlspalette (⌘K bzw. Strg+K): Seiten, Aktionen und Treffer aus allen Modulen (F.searchers). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;

F.css(
'.cmdk{position:fixed;inset:0;z-index:80;display:none;align-items:flex-start;justify-content:center;padding:12vh 16px 16px;background:rgba(10,14,12,.45)}'+
'.cmdk.on{display:flex}'+
/* Neues Design (03.12.2026): Palette als solide Karte mit großem Radius und weichem Schatten, Treffer mit Symbol-Kachel, Glas-Regeln entfernt */
'.cmdk .box{width:min(640px,100%);max-height:min(560px,76vh);display:flex;flex-direction:column;background:var(--panel-solid,var(--panel));border:0;border-radius:24px;overflow:hidden;box-shadow:var(--shadow-pop,0 20px 60px rgba(0,0,0,.25)),0 0 0 1px var(--line);animation:cmdkIn .2s cubic-bezier(.2,.8,.2,1)}'+
'@keyframes cmdkIn{from{opacity:0;transform:translateY(-6px) scale(.98)}}'+
'@media (prefers-reduced-motion:reduce){.cmdk .box{animation:none!important}}'+
'.cmdk .in{display:flex;align-items:center;gap:10px;margin:12px 12px 4px;padding:6px 14px;border-radius:14px;background:var(--sunk)}'+
'.cmdk .in svg{width:18px;height:18px;color:var(--ink-3);flex:none}'+
'.cmdk .in input{flex:1;min-width:0;border:0;background:none;font:inherit;font-size:16px;color:var(--ink);outline:none;padding:6px 0}'+
'.cmdk .res{overflow-y:auto;padding:6px 8px 8px;flex:1}'+
'.cmdk .grp{font-size:12px;letter-spacing:.02em;color:var(--ink-3);font-weight:700;padding:12px 10px 4px}'+
'.cmdk .it{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;font:inherit;text-align:left;padding:7px 10px;border-radius:14px;min-width:0;color:var(--ink);cursor:pointer;transition:background .12s,transform .12s}'+
'.cmdk .it:active{transform:scale(.98)}'+
'.cmdk .it.on{background:var(--sunk)}'+
'.cmdk .it .ii{width:34px;height:34px;flex:none;border-radius:11px;display:grid;place-items:center;background:var(--glow-soft);color:var(--glow)}'+
'.cmdk .it .ii svg{width:18px;height:18px}'+
'.cmdk .it .tt{font-weight:700;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}'+
'.cmdk .it .ss{margin-left:auto;color:var(--ink-3);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 45%;text-align:right}'+
'.cmdk .foot{display:flex;gap:14px;padding:9px 16px;border-top:1px solid var(--line);font-size:12px;color:var(--ink-3);flex-wrap:wrap}'+
'.cmdk kbd{font:11px var(--f-mono);border:0;border-radius:6px;padding:1px 6px;margin-right:4px;background:var(--sunk);color:var(--ink-2)}'+
'.cmdk .none{padding:30px;text-align:center;color:var(--ink-3)}'+
'.cmdk .cx{display:none}@media (pointer:coarse){.cmdk .in{padding-right:4px}.cmdk .cx{display:grid;place-items:center;flex:none;width:42px;height:42px;padding:0;border:0;border-radius:12px;background:none;color:var(--ink-2)}}'+
'@media (max-width:900px){.cmdk{padding:calc(8px + env(safe-area-inset-top,0px)) 8px 8px}.cmdk .box{max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px - env(safe-area-inset-top,0px) - var(--kb,0px));border-radius:22px}.cmdk .foot{display:none}.cmdk .it{min-height:48px}'+
  /* ohne Eingabe zweispaltig, damit die Aktionen nicht erst nach 20 Seiten kommen; bei Treffern steht die Unterzeile (Absender, Datum) unter dem Titel */
  '.cmdk.leer .res{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start}.cmdk.leer .grp{grid-column:1/-1}.cmdk.leer .it .ss{display:none}.cmdk.leer .it{gap:9px;padding:6px}.cmdk.leer .it .tt{white-space:normal;line-height:1.2;font-size:14px}'+
  '.cmdk:not(.leer) .it{display:grid;grid-template-columns:34px minmax(0,1fr);gap:0 12px}.cmdk:not(.leer) .it .ii{grid-row:1/span 2}.cmdk:not(.leer) .it .ss{margin:0;text-align:left}.cmdk:not(.leer) .it .ss:empty{display:none}.cmdk:not(.leer) .it:has(.ss:empty) .tt{grid-row:1/span 2;align-self:center}}'
);

/* ── Gemeinsame Bausteine „neues Design“ (Präfix nk-, Simon 03.12.2026: „alles in dem Stil wie der Druckshop“) ──
   Genutzt von Chat, VIW Cloud, Websites, Plattformen, Rechtliches, KI, FS Cloud, Verbindungen, Einstellungen, Skikaiser, Hüttengaudi u. a.
   Kennzahlen-Karten (.nk-kpis/.nk-kpi, erste als Indigo-Haupt-Kachel .hero), „Braucht dich“ (.nk-needs), Chips (.nk-chips), Segment (.nk-seg),
   Listen-Karten (.nk-cards/.nk-card, Gruppe .nk-group), Status-Pillen (.nk-pill), Symbol-Kacheln (.nk-ic), leere Zustände (.nk-empty).
   Helfer für die Module: F.nk.kpis/needs/empty/ic/pill/chips/seg/h2 (erst beim Rendern aufrufen – alle Module sind dann geladen). */
F.css(
'.nk-h2{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:800;letter-spacing:-.01em;margin:0 0 10px;color:var(--ink)}.nk-h2 .nk-r{margin-left:auto;font-size:13px;font-weight:600;color:var(--ink-3)}'+
'.nk-kpis{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:12px;margin:0 0 20px}'+
'.nk-kpis.n3{grid-template-columns:minmax(0,1.5fr) repeat(2,minmax(0,1fr))}.nk-kpis.n2{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}.nk-kpis.n1{grid-template-columns:minmax(0,1fr)}'+
'.nk-kpi{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:4px;min-width:0;border:0;border-radius:22px;padding:16px 18px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);font:inherit;color:var(--ink);text-align:left;text-decoration:none}'+
'button.nk-kpi,a.nk-kpi{cursor:pointer;transition:transform .12s,box-shadow .15s}button.nk-kpi:hover,a.nk-kpi:hover{box-shadow:var(--card-sh-hi)}button.nk-kpi:active,a.nk-kpi:active{transform:scale(.97)}'+
'.nk-kpi>span{font-size:13px;font-weight:600;color:var(--ink-3)}'+
'.nk-kpi>b{font-size:28px;font-weight:800;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.nk-kpi>i{font-style:normal;font-size:12.5px;color:var(--ink-3);line-height:1.35}'+
'.nk-kpi.hero{background:#1d5068;color:#fff;box-shadow:0 10px 26px rgba(79,91,213,.28)}.nk-kpi.hero>span,.nk-kpi.hero>i{color:inherit;opacity:.9}.nk-kpi.hero strong{font-weight:800}'+
'.nk-kpi.hero>u{display:block;align-self:stretch;height:6px;margin:6px 0 2px;border-radius:99px;background:rgba(255,255,255,.25);overflow:hidden}.nk-kpi.hero>u>s{display:block;height:100%;border-radius:99px;background:#fff}'+
'.nk-kpi.warn{background:var(--warn-soft)}.nk-kpi.warn>b{color:var(--warn)}.nk-kpi.bad{background:var(--bad-soft)}.nk-kpi.bad>b{color:var(--bad)}.nk-kpi.ok>b{color:var(--ok)}'+
'.nk-needs{margin:0 0 22px}.nk-needs-l{border-radius:20px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);overflow:hidden}'+
'.nk-need{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:12px 16px;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:inherit;text-align:left;text-decoration:none;cursor:pointer;transition:background .15s,transform .12s}'+
'.nk-need:first-child{border-top:0}.nk-need:hover{background:var(--sunk)}.nk-need:active{transform:scale(.985)}'+
'.nk-need>svg:last-child{width:18px;height:18px;color:var(--ink-3);flex:none}'+
'.nk-need-t{flex:1;min-width:0;display:grid}.nk-need-t b{font-size:15px;font-weight:700}.nk-need-t span{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.nk-needs-ok{display:inline-flex;align-items:center;gap:8px;margin:0 0 20px;padding:9px 14px;border-radius:99px;background:var(--ok-soft);color:var(--ok);font-weight:700;font-size:13.5px}.nk-needs-ok svg{width:18px;height:18px}'+
'.nk-ic{width:42px;height:42px;flex:none;border-radius:14px;display:grid;place-items:center;background:var(--sunk);color:var(--ink-2)}.nk-ic svg{width:20px;height:20px}.nk-ic.sm{width:36px;height:36px;border-radius:12px}.nk-ic.sm svg{width:18px;height:18px}'+
'.nk-ic.bad{background:var(--bad-soft);color:var(--bad)}.nk-ic.warn{background:var(--warn-soft);color:var(--warn)}.nk-ic.glow{background:var(--glow-soft);color:var(--glow)}.nk-ic.ok{background:var(--ok-soft);color:var(--ok)}'+
'.nk-pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700;line-height:1.5;white-space:nowrap;background:var(--sunk);color:var(--ink-2)}'+
'.nk-pill.ok{background:var(--ok-soft);color:var(--ok)}.nk-pill.warn{background:var(--warn-soft);color:var(--warn)}.nk-pill.bad{background:var(--bad-soft);color:var(--bad)}.nk-pill.glow{background:var(--glow-soft);color:var(--glow)}'+
'.nk-pill.dot{width:auto;height:auto;margin:0;vertical-align:baseline}'+   /* .dot allein ist ein 9-px-Punkt – die Pille schrumpfte sonst darauf zusammen */
'.nk-pill.dot::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}'+
'.nk-flags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.nk-flag{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--sunk);color:var(--ink-2)}'+
'.nk-flag.bad{background:var(--bad-soft);color:var(--bad)}.nk-flag.warn{background:var(--warn-soft);color:var(--warn)}.nk-flag.ok{background:var(--ok-soft);color:var(--ok)}.nk-flag.glow{background:var(--glow-soft);color:var(--glow)}'+
'.nk-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;margin:0 0 12px;scrollbar-width:none}.nk-chips::-webkit-scrollbar{display:none}'+
'.nk-chips>button,.nk-chips>a{flex:none;display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 14px;border:0;border-radius:99px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);color:var(--ink-2);font:inherit;font-weight:700;font-size:14px;cursor:pointer;text-decoration:none;white-space:nowrap;transition:transform .12s,background .15s,color .15s}'+
'.nk-chips>button:active,.nk-chips>a:active{transform:scale(.96)}'+
'.nk-chips>[aria-current=true],.nk-chips>[aria-pressed=true],.nk-chips>[aria-selected=true],.nk-chips>.on{background:var(--ink);color:var(--ground);box-shadow:none}'+
'.nk-chips em{font-style:normal;min-width:20px;height:20px;padding:0 6px;border-radius:99px;background:var(--sunk);color:var(--ink-2);font-size:11px;font-weight:800;display:inline-grid;place-items:center}'+
'.nk-chips>[aria-current=true] em,.nk-chips>[aria-pressed=true] em,.nk-chips>[aria-selected=true] em,.nk-chips>.on em{background:color-mix(in srgb,var(--ground) 22%,transparent);color:inherit}.nk-chips em.bad{background:var(--bad);color:#fff}'+
'.nk-seg{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:4px;border-radius:14px;background:var(--sunk);max-width:460px;margin:0 0 16px}'+
'.nk-seg>button{height:38px;padding:0 10px;border:0;border-radius:10px;background:none;font:inherit;font-size:14px;font-weight:700;color:var(--ink-3);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .15s,color .15s,box-shadow .15s}'+
'.nk-seg>[aria-selected=true],.nk-seg>[aria-pressed=true],.nk-seg>[aria-current=true],.nk-seg>.on{background:var(--panel-solid,var(--panel));color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06),0 4px 12px rgba(0,0,0,.06)}'+
'.nk-cards{display:grid;gap:10px;margin:0 0 22px}'+
'.nk-card{display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:4px 12px;align-items:center;width:100%;padding:14px 16px;border:0;border-radius:20px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);font:inherit;color:var(--ink);text-align:left;text-decoration:none;min-width:0}'+
'button.nk-card,a.nk-card,.nk-card[data-act]{cursor:pointer;transition:transform .12s,box-shadow .15s}button.nk-card:hover,a.nk-card:hover,.nk-card[data-act]:hover{box-shadow:var(--card-sh-hi)}button.nk-card:active,a.nk-card:active,.nk-card[data-act]:active{transform:scale(.985)}'+
'.nk-card.noic{grid-template-columns:minmax(0,1fr) auto}'+
'.nk-card .nk-t{display:grid;gap:2px;min-width:0}.nk-card .nk-t>b{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nk-card .nk-t>.nk-sub,.nk-sub{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.nk-card .nk-rt{display:grid;justify-items:end;gap:3px;text-align:right;font-variant-numeric:tabular-nums}.nk-card .nk-rt>b{font-size:15px;font-weight:700}.nk-card .nk-rt>span{font-size:12px;color:var(--ink-3)}'+
'.nk-card .nk-full{grid-column:1/-1;min-width:0}.nk-card .nk-acts{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}'+
'.nk-group{border-radius:20px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);overflow:hidden;margin:0 0 22px}'+
'.nk-group>.nk-card{border-radius:0;box-shadow:none;background:none;border-top:1px solid var(--line)}.nk-group>.nk-card:first-child{border-top:0}.nk-group>.nk-card:hover{box-shadow:none;background:var(--sunk)}'+
'.nk-empty{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:30px 20px;margin:0 0 22px;border-radius:20px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);color:var(--ink-3);font-size:13.5px}'+
'.nk-empty>i{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:var(--ok-soft);color:var(--ok);margin-bottom:4px}.nk-empty>i svg{width:24px;height:24px}'+
'.nk-empty>i.glow{background:var(--glow-soft);color:var(--glow)}.nk-empty>i.warn{background:var(--warn-soft);color:var(--warn)}.nk-empty>i.bad{background:var(--bad-soft);color:var(--bad)}.nk-empty>b{font-size:16px;color:var(--ink)}.nk-empty .btn{margin-top:8px}'+
'.nk-empty.flat{box-shadow:none;background:none;margin:0}'+
'@media (max-width:700px){'+
  '.nk-kpis{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px 18px;padding:2px 16px 8px;scroll-padding:16px;scrollbar-width:none}.nk-kpis::-webkit-scrollbar{display:none}'+
  /* bis zu vier Werte ohne Wischen sichtbar (vorher ab der zweiten Zahl nur ein Anschnitt) */
  '.nk-kpis:is(.n2,.n3,.n4){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-inline:0;padding:0;overflow:visible}.nk-kpis:is(.n2,.n3,.n4)>.nk-kpi{min-width:0;padding:12px 14px}.nk-kpis.n3>.nk-kpi:first-child{grid-column:1/-1}:root .nk-kpis:is(.n2,.n3,.n4)>.nk-kpi>b{font-size:22px}'+
  '.nk-kpi{flex:0 0 62%;scroll-snap-align:start}.nk-kpi.hero{flex-basis:84%}.nk-kpis.n1 .nk-kpi{flex-basis:100%}'+
  '.nk-chips{margin-left:-16px;margin-right:-16px;padding-left:16px;padding-right:16px}.nk-chips>button,.nk-chips>a{height:40px}'+
  '.nk-seg{max-width:none}.nk-seg>button{height:40px}.nk-card{padding:14px}.nk-need{min-height:60px}'+
'}'+
'@media (prefers-reduced-motion:reduce){.nk-kpi,.nk-need,.nk-card,.nk-chips>*,.nk-seg>button,.cmdk .it{transition:none!important}.nk-kpi:active,.nk-need:active,.nk-card:active,.nk-chips>*:active{transform:none!important}}'
);
/* Helfer: o = {lbl,val,sub,act,href,tone,hero,prog(0–100),title}. act = data-act-Wert (wird escaped). */
F.nk={
  attr:function(o){ return o&&o.act?' data-act="'+esc(o.act)+'"':(o&&o.href?' href="'+esc(o.href)+'"'+(/^https?:/.test(o.href)?' target="_blank" rel="noopener"':''):''); },
  tag:function(o){ return o&&o.act?'button':(o&&o.href?'a':'div'); },
  kpis:function(list){ list=(list||[]).filter(Boolean); if(!list.length) return '';
    return '<div class="nk-kpis n'+Math.min(4,list.length)+'">'+list.map(function(o,i){ var t=F.nk.tag(o), hero=o.hero||(i===0&&o.hero!==false);
      return '<'+t+(t==="button"?' type="button"':'')+' class="nk-kpi'+(hero?' hero':'')+(o.tone?' '+o.tone:'')+'"'+F.nk.attr(o)+(o.title?' title="'+esc(o.title)+'"':'')+'><span>'+o.lbl+'</span><b class="num">'+o.val+'</b>'+
        (hero&&o.prog!=null?'<u aria-hidden="true"><s style="width:'+Math.max(0,Math.min(100,+o.prog||0))+'%"></s></u>':'')+(o.sub?'<i>'+o.sub+'</i>':'')+'</'+t+'>'; }).join('')+'</div>'; },
  needs:function(list,okText){ list=(list||[]).filter(Boolean);
    if(!list.length) return okText===false?'':'<div class="nk-needs-ok">'+F.svg("checkCircle")+'<span>'+(okText||"Nichts offen – alles erledigt")+'</span></div>';
    return '<section class="nk-needs"><h2 class="nk-h2">Braucht dich</h2><div class="nk-needs-l">'+list.map(function(o){ var t=F.nk.tag(o)==="div"?"button":F.nk.tag(o);
      return '<'+t+(t==="button"?' type="button"':'')+' class="nk-need"'+F.nk.attr(o)+'>'+F.nk.ic(o.icon||"alertCircle",o.tone||"warn")+'<span class="nk-need-t"><b>'+o.t+'</b>'+(o.sub?'<span>'+o.sub+'</span>':'')+'</span>'+F.svg("chevR")+'</'+t+'>'; }).join('')+'</div></section>'; },
  ic:function(icon,tone,sm){ return '<span class="nk-ic'+(tone?' '+tone:'')+(sm?' sm':'')+'" aria-hidden="true">'+F.svg(icon||"box")+'</span>'; },
  pill:function(txt,tone,dot){ return '<span class="nk-pill'+(tone?' '+tone:'')+(dot?' dot':'')+'">'+txt+'</span>'; },
  empty:function(icon,title,text,tone,btn){ return '<div class="nk-empty"><i class="'+(tone||"")+'">'+F.svg(icon||"checkCircle")+'</i>'+(title?'<b>'+title+'</b>':'')+(text?'<span>'+text+'</span>':'')+(btn||'')+'</div>'; },
  h2:function(t,right){ return '<h2 class="nk-h2">'+t+(right?'<span class="nk-r">'+right+'</span>':'')+'</h2>'; }
};
F.icons.todo=F.icons.todo||'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>';
F.icons.bolt=F.icons.bolt||'<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>';
F.icons.eye=F.icons.eye||'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>';
F.icons.refresh=F.icons.refresh||'<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/>';

var GROUP_ICON={"Seiten":null,"Aktionen":"bolt","Mails":"post","To-Dos":"todo","Termine":"kal","Rechnungen":"euro","Aufträge":"kunden","Einstellungen":"gear","Websites":"web","Plattformen":"plat"};
var host=null, sel=0, items=[], lastFocus=null;

function ensure(){
  if(host) return host;
  host=document.createElement("div"); host.className="cmdk"; host.id="cmdk";
  host.setAttribute("role","dialog"); host.setAttribute("aria-modal","true"); host.setAttribute("aria-label","Schnellsuche");
  host.innerHTML='<div class="box"><div class="in">'+F.svg("search")+'<input id="cmdkIn" type="text" enterkeyhint="go" placeholder="Seite, Aktion, Mail, Kunde, Rechnung … suchen" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="cmdkRes" aria-autocomplete="list"><button type="button" class="cx" aria-label="Suche schließen">'+F.svg("close")+'</button></div><div class="res" id="cmdkRes" role="listbox"></div>'+
    '<div class="foot"><span><kbd>↑</kbd><kbd>↓</kbd>wählen</span><span><kbd>↵</kbd>öffnen</span><span><kbd>Esc</kbd>schließen</span></div></div>';
  document.body.appendChild(host);
  var inp=host.querySelector("#cmdkIn");
  inp.addEventListener("input",function(){ sel=0; build(); });
  host.addEventListener("mousedown",function(e){ if(e.target===host){ e.preventDefault(); close(); } });
  host.querySelector(".cx").addEventListener("click",function(){ close(); });
  host.addEventListener("click",function(e){ var it=e.target.closest("[data-ci]"); if(it){ e.preventDefault(); e.stopPropagation(); run(+it.getAttribute("data-ci")); } });
  host.addEventListener("mousemove",function(e){ var it=e.target.closest("[data-ci]"); if(!it) return; var n=+it.getAttribute("data-ci"); if(n!==sel){ sel=n; mark(false); } });
  return host;
}
function isOpen(){ return !!(host&&host.classList.contains("on")); }

/* ---------- Einträge ---------- */
function has(n){ return typeof F.actions[n]==="function"; }
function baseActions(){
  var p=!!F.ls("fsc_priv"), t=F.theme();
  var a=[
    {label:"Neue Mail schreiben",sub:"Postfach",icon:"post",act:"_compose",kw:"mail schreiben e-mail verfassen"},
    {label:"Neue Rechnung",sub:"Entwurf anlegen",icon:"euro",act:"_invoice",kw:"rechnung faktura"},
    has("newoffer")?{label:"Neues Angebot",sub:"Entwurf anlegen",icon:"offer",act:"newoffer:",kw:"angebot kostenvoranschlag offerte"}:null,
    has("newlead")?{label:"Neuer Kunde",sub:"Aufträge",icon:"kunden",act:"newlead:",kw:"lead kunde anfrage interessent kundenakte"}:null,
    has("paynew")?{label:"Überweisung anlegen",sub:"Zahlung an einen Lieferanten",icon:"pay",act:"paynew:",kw:"überweisung zahlung bezahlen iban zahlungsauftrag lieferant"}:null,
    {label:"Offene Rechnungen",sub:"Geld",icon:"euro",act:has("openinvoices")?"openinvoices:":"go:geld",kw:"unbezahlt überfällig zahlungseingang"},
    {label:"Neuer Termin",sub:"Kalender",icon:"kal",act:has("newevent")?"newevent:":"go:kal",kw:"termin kalender event"},
    {label:"Neue Aufgabe",sub:"Aufträge – mit Frist und Checkliste",icon:"board",act:has("tknew")?"tknew:":"go:auftraege",kw:"aufgabe auftrag task frist deadline"},
    {label:"Neuer Auftrag",sub:"Aufträge – Projekt für einen Kunden",icon:"board",act:has("tkprojnew")?"tkprojnew:":"go:auftraege",kw:"auftrag projekt kunde"},
    {label:"Einstellungen & E-Mail-Konten",sub:"Passwörter, iCloud, Verbindungen",icon:"gear",act:"settings:",kw:"einstellungen konten passwort"},
    has("conn")?{label:"Verbindungen",sub:F.connErrors&&F.connErrors()?F.connErrors()+" gestört":"Status aller Dienste prüfen",icon:"plug",act:"conn:",kw:"verbindung status dienste api token fehler gestört prüfen"}:null,
    {label:"Darstellung: Wie System",sub:t==="auto"?"aktiv":"hell oder dunkel wie das Gerät",icon:"sun",act:"theme:auto",kw:"theme modus automatisch system"},
    {label:"Darstellung: Hell",sub:t==="light"?"aktiv":"",icon:"sun",act:"theme:light",kw:"theme modus light"},
    {label:"Darstellung: Dunkel",sub:t==="dark"?"aktiv":"",icon:"moon",act:"theme:dark",kw:"theme modus dark nacht"},
    {label:p?"Beträge einblenden":"Beträge ausblenden",sub:"Privatsphäre",icon:"eye",act:"priv:",kw:"beträge privat verbergen ein aus"},
    {label:"Alles aktualisieren",sub:"Live-Daten neu laden",icon:"refresh",act:"reload:",kw:"neu laden refresh"},
    {label:"Abmelden",sub:"",icon:"close",act:"_logout",kw:"logout"}
  ];
  return a.filter(Boolean);
}
function norm(s){ return String(s||"").toLowerCase(); }
function collect(q){
  var out=[], m=function(t){ return !q||norm(t).indexOf(q)>-1; };
  F.views.filter(function(v){ return !v.hidden; }).forEach(function(v){ if(m(v.label+" "+(v.short||"")+" "+v.id)) out.push({group:"Seiten",label:v.label,sub:"Seite öffnen",icon:v.icon,act:"go:"+v.id}); });
  baseActions().forEach(function(a){ if(m(a.label+" "+a.kw)) out.push(Object.assign({group:"Aktionen"},a)); });
  if(q.length>=2&&F.D){
    var ext=[];
    F.searchers.forEach(function(fn){ try{ var r=fn(q); if(Array.isArray(r)) ext=ext.concat(r); }catch(e){ console.error(e); } });
    var seen={};
    ext.forEach(function(r){ if(!r||!r.act) return; var g=r.group||"Treffer"; var key=g+"|"+r.act; if(seen[key]) return; seen[key]=1; out.push({group:g,label:r.label,sub:r.sub,icon:r.icon||GROUP_ICON[g]||"search",act:r.act}); });
    fallback(q,out);
  }
  return out;
}
/* Mails/To-Dos/Termine nur ergänzen, wenn kein Modul in dieser Gruppe etwas liefert (keine Doppelungen). */
function fallback(q,out){
  var D=F.D, g={}; out.forEach(function(x){ g[x.group]=1; });
  var m=function(t){ return norm(t).indexOf(q)>-1; };
  if(!g["Mails"]) (D.mail&&D.mail.messages||[]).filter(function(x){ return !x.deleted&&m((x.subject||"")+" "+(x.fromName||"")+" "+(x.from||"")+" "+(x.to||"")); }).sort(function(a,b){ return Date.parse(b.date||0)-Date.parse(a.date||0); }).slice(0,6).forEach(function(x){
    out.push({group:"Mails",label:x.subject||"(kein Betreff)",sub:(x.fromName||x.from||"")+(Date.parse(x.date)?" · "+F.de(F.ymd(new Date(Date.parse(x.date)))):""),icon:"post",act:has("mail")?"mail:"+x.id:"go:post"}); });
  if(!g["To-Dos"]) (D.todos||[]).filter(function(t){ return m((t.text||"")+" "+(t.notes||"")); }).slice(0,5).forEach(function(t){
    out.push({group:"To-Dos",label:t.text||"Aufgabe",sub:t.done?"erledigt":(t.due?"fällig "+F.de(t.due):"offen"),icon:"todo",act:has("todoedit")?"todoedit:"+t.id:"go:kal"}); });
  if(!g["Termine"]) (D.events||[]).filter(function(e){ return m((e.title||"")+" "+(e.location||"")); }).slice(0,5).forEach(function(e){
    out.push({group:"Termine",label:e.title||"Termin",sub:F.de(e.date)+(e.time?" · "+e.time:""),icon:"kal",act:has("event")&&e.id?"event:"+e.id:"go:kal"}); });
}

/* ---------- Anzeige ---------- */
function build(){
  var inp=host.querySelector("#cmdkIn"), q=norm(inp.value).trim();
  items=collect(q); host.classList.toggle("leer",!q);   /* ohne Eingabe: Seiten und Aktionen als Raster (Duo) */
  if(sel>=items.length) sel=Math.max(0,items.length-1);
  var res=host.querySelector("#cmdkRes");
  if(!items.length){ res.innerHTML='<div class="none">'+(q.length===1?"Weiter tippen …":"Keine Treffer")+'</div>'; inp.removeAttribute("aria-activedescendant"); return; }
  var last=null, h="";
  items.forEach(function(it,i){
    if(it.group!==last){ h+='<div class="grp" role="presentation">'+esc(it.group)+'</div>'; last=it.group; }
    h+='<button type="button" class="it" role="option" id="cmdk-o'+i+'" data-ci="'+i+'" tabindex="-1"><span class="ii">'+F.svg(it.icon||"search")+'</span><span class="tt">'+esc(it.label||"")+'</span><span class="ss">'+esc(it.sub||"")+'</span></button>';
  });
  res.innerHTML=h; mark(true);
}
function mark(scroll){
  var res=host.querySelector("#cmdkRes"), inp=host.querySelector("#cmdkIn");
  res.querySelectorAll(".it").forEach(function(x,j){ var on=j===sel; x.classList.toggle("on",on); x.setAttribute("aria-selected",on?"true":"false"); });
  var on=res.querySelector(".it.on"); if(on){ inp.setAttribute("aria-activedescendant",on.id); if(scroll&&on.scrollIntoView) on.scrollIntoView({block:"nearest"}); }
}
function open(){
  ensure(); lastFocus=document.activeElement;
  var inp=host.querySelector("#cmdkIn"); inp.value=""; sel=0;
  host.classList.add("on"); build();
  inp.focus(); setTimeout(function(){ inp.focus(); },20);
}
function close(){ if(!host) return; host.classList.remove("on"); if(lastFocus&&lastFocus.focus&&document.contains(lastFocus)) try{ lastFocus.focus(); }catch(e){} }

/* Ausführen: "name:arg" über F.actions; Sonderfälle mit "_" */
function exec(act){
  if(act==="_compose"){ F.compose({}); return; }
  if(act==="_invoice"){ F.openInvoice({}); return; }
  if(act==="_todo"){ newTodo(); return; }
  if(act==="_logout"){ location.href="/admin/logout"; return; }
  var i=act.indexOf(":"), k=i>-1?act.slice(0,i):act, v=i>-1?act.slice(i+1):"";
  if(F.actions[k]) F.actions[k](v,null,null); else if(F.views.some(function(x){ return x.id===k; })) F.go(k);
}
function run(i){ var it=items[i]; if(!it) return; lastFocus=null; close(); setTimeout(function(){ try{ exec(it.act); }catch(e){ console.error(e); F.toast("Aktion fehlgeschlagen",true); } },10); }

/* Neues To-Do (falls kein Kalender-/To-Do-Modul ein eigenes "newtodo" anbietet) */
function newTodo(){
  F.modal('<form data-form="cmdkTodo" class="stackf"><div class="row-between"><h2 style="font-size:20px">Neues To-Do</h2>'+F.btnClose()+'</div>'+
    '<label class="fl">Aufgabe<input class="f" name="text" required autofocus></label><label class="fl">Fällig am (optional)<input class="f" type="date" name="due"></label><label class="fl">Notiz (optional)<textarea class="f" name="notes" rows="3"></textarea></label>'+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Anlegen</button></span></div></form>',"narrow");
}
F.form("cmdkTodo",function(f){ var t=f.text.value.trim(); if(!t||!F.D) return; var b=f.querySelector("[type=submit]"); b.disabled=true; F.addTodo({text:t,due:f.due.value||"",notes:f.notes.value.trim()}).then(function(j){ if(j&&Array.isArray(j.todos)){ F.closeModal(); F.toast("To-Do angelegt"); } else b.disabled=false; }); });

F.action("search",function(){ if(isOpen()) close(); else open(); });

/* Tastatur (Capture-Phase, damit Esc nicht zusätzlich Dialoge/Drawer schließt) */
document.addEventListener("keydown",function(e){
  if(!isOpen()) return;
  var k=e.key;
  if((e.metaKey||e.ctrlKey)&&k.toLowerCase()==="k"){ e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
  if(k==="Escape"){ e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
  if(k==="ArrowDown"){ e.preventDefault(); e.stopImmediatePropagation(); if(items.length){ sel=(sel+1)%items.length; mark(true); } return; }
  if(k==="ArrowUp"){ e.preventDefault(); e.stopImmediatePropagation(); if(items.length){ sel=(sel-1+items.length)%items.length; mark(true); } return; }
  if(k==="Enter"){ e.preventDefault(); e.stopImmediatePropagation(); run(sel); return; }
  if(k==="Tab"){ e.preventDefault(); e.stopImmediatePropagation(); host.querySelector("#cmdkIn").focus(); }
},true);
})();
