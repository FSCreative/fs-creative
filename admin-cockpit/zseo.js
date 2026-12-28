/* SEO (Server: seo.js): alle eigenen Websites – Seiten-Check mit Punkten, KI-Vorschläge je Seite, PageSpeed (Handy/Desktop),
   Google Search Console (Suchbegriffe, Seiten, Klicks, Position, Sitemap, Indexierung) und Google Unternehmensprofil (Bewertungen beantworten,
   Beiträge, Öffnungszeiten). Website-Liste wie unter „Websites“ (Railway + Cloudflare) plus von Hand ergänzte Domains. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, UI=F.UI;
F.icons.seo='<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/><path d="M8.5 11.5 10.3 13l3.2-3.6"/>';
var ST=null, LOAD=false, SITE={}, GSC={}, GBP={}, POLL=null;
UI.seoSel=UI.seoSel||F.ls("fsc_seo_sel")||""; UI.seoTab=UI.seoTab||F.ls("fsc_seo_tab")||"ueb";

/* Neues Design (Simon 03.12.2026, Druckshop-Konzept): „Braucht dich“ oben, Website-Liste als Karte (Handy: wischbare Karten), Kennzahlen als Karten
   mit Haupt-Kachel, Prüfpunkte als Kartenliste mit Ampel-Pillen, Bewertungen als Karten. Punkte-Ring per Maske, lange Adressen einzeilig mit „…“. */
F.css(
'.seo-grid{display:grid;grid-template-columns:290px minmax(0,1fr);gap:16px;align-items:start}'+
'@media(max-width:900px){.seo-grid{grid-template-columns:minmax(0,1fr)}.seo-list{max-height:none;overflow:visible}}'+
'.seo-grid>div,.seo-si,.seo-si>*{min-width:0}'+
'.seo-side{display:grid;gap:0;overflow:hidden}'+
'.seo-list{display:grid;gap:0;max-height:calc(100vh - 250px);overflow:auto;overscroll-behavior:contain;padding:4px 0}'+
'.seo-si{display:flex;gap:12px;align-items:center;width:100%;border:0;border-top:1px solid var(--line);background:transparent;padding:10px 14px;min-height:58px;font:inherit;color:var(--ink);text-align:left;cursor:pointer}'+
'.seo-si:first-child{border-top:0}'+
'.seo-si:hover{background:var(--sunk)}'+
'.seo-si[aria-current="true"]{background:var(--glow-soft);box-shadow:inset 3px 0 0 var(--glow)}'+
'.seo-si.hid{opacity:.62}'+
'.seo-si .seo-tx{display:grid;gap:1px;min-width:0}'+
'.seo-si b{display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.seo-si span.d{font-size:12px;color:var(--ink-3);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.seo-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:10px 12px;border-top:1px solid var(--line)}'+
'.seo-ring{--v:0;--c:var(--ink-3);--w:4px;position:relative;flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font:700 12px var(--f-mono);font-variant-numeric:tabular-nums;color:var(--ink)}'+
'.seo-ring::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(var(--c) calc(var(--v)*1%),var(--line) 0);'+
  '-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - var(--w) - .5px),#000 calc(100% - var(--w)));mask:radial-gradient(farthest-side,transparent calc(100% - var(--w) - .5px),#000 calc(100% - var(--w)))}'+
'.seo-ring i{position:relative;font-style:normal}'+
'.seo-ring.big{--w:7px;width:76px;height:76px;font-size:21px}'+
'.seo-head{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:16px 18px}'+
'.seo-head .ti{display:grid;gap:3px;min-width:0;flex:1 1 220px}'+
'.seo-head h2{margin:0;font-size:20px;line-height:1.2;overflow-wrap:anywhere}.seo-head .acts{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}'+
'.seo-dom{display:inline-flex;gap:5px;align-items:center;max-width:100%;min-width:0;font-size:13px;font-weight:600;color:var(--glow-ink);text-decoration:none;justify-self:start}'+
'.seo-dom:hover{text-decoration:underline}.seo-dom span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.seo-dom svg{width:13px;height:13px;flex:none}'+
'.seo-tabs{margin:0 18px}.seo-tabs button{display:inline-flex;gap:6px;align-items:center;white-space:nowrap}.seo-tabs button svg{width:15px;height:15px;flex:none}'+
'.seo-iss{display:grid;gap:0;padding:6px 18px 10px}'+
'.seo-is{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 10px;align-items:start;font-size:13.5px;padding:9px 0;border-bottom:1px solid var(--line)}'+
'.seo-is:last-child{border-bottom:0}.seo-is>span:nth-child(2){min-width:0;overflow-wrap:anywhere;text-wrap:pretty}'+
'.seo-is a{grid-column:2;min-width:0;font-size:12px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.seo-sev{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;flex:none}.seo-sev svg{width:15px;height:15px}'+
'.seo-sev.bad{background:var(--bad-soft);color:var(--bad)}.seo-sev.warn{background:var(--warn-soft);color:var(--warn)}.seo-sev.info{background:var(--glow-soft);color:var(--glow)}.seo-sev.ok{background:var(--ok-soft);color:var(--ok)}'+
'.seo-tbl{width:100%;border-collapse:collapse;font-size:13px}.seo-tbl th{text-align:left;font-size:11.5px;color:var(--ink-3);font-weight:600;padding:8px 10px;border-bottom:1px solid var(--line);white-space:normal;text-wrap:balance;vertical-align:bottom}'+
'.seo-tbl td{padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}.seo-tbl td.r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'+
'.seo-tbl tbody tr:hover>td{background:var(--sunk)}.seo-tbl tbody tr.sg:hover>td{background:none}'+
'.seo-tbl b{overflow-wrap:anywhere}'+
'.seo-tbl .u,.seo-tbl .pg{display:block;max-width:min(44ch,60vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.seo-tbl td:last-child .btn{white-space:nowrap}'+
'.seo-tbl .u{font-size:11.5px;color:var(--ink-3)}'+
'.seo-tbl .q{overflow-wrap:anywhere}'+
'.seo-len{font:600 11px var(--f-mono);padding:1px 6px;border-radius:6px}'+
'.seo-sug{display:grid;gap:12px;padding:16px 18px;margin:0 10px 10px;border-radius:16px;background:var(--sunk)}'+
'.seo-sug .row{display:grid;grid-template-columns:110px minmax(0,1fr) auto;gap:8px;align-items:start;font-size:13.5px}'+
'.seo-sug .row>span:nth-child(2){min-width:0;overflow-wrap:anywhere;text-wrap:pretty}'+
'@media(max-width:700px){.seo-sug .row{grid-template-columns:minmax(0,1fr) auto}.seo-sug .row>span:first-child{grid-column:1/-1;font-weight:600}}'+
'.seo-sug pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:11.5px;max-height:220px;overflow:auto;background:var(--panel);border:0;border-radius:12px;padding:10px;margin:6px 0 0}'+
'.seo-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:14px 18px}@media(max-width:700px){.seo-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}'+
'.seo-k{border:0;background:var(--sunk);border-radius:18px;padding:14px 16px;display:grid;gap:3px;align-content:start;min-width:0}'+
'.seo-k .l{font-size:13px;font-weight:600;color:var(--ink-3);text-wrap:balance}'+
'.seo-k .v{font-size:26px;font-weight:800;letter-spacing:-.02em;line-height:1.15;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}'+
'.seo-k .s{font-size:12px;font-weight:500;color:var(--ink-3)}'+
'.seo-k.ring{display:flex;gap:10px;align-items:center}'+
'.seo-lab{display:grid;gap:4px;padding:0 18px 12px;font-size:13px;text-wrap:pretty}.seo-lab .muted{font-weight:600;margin-right:4px}'+
'.seo-spark{display:flex;align-items:flex-end;gap:3px;height:76px;padding:0 18px 16px}.seo-spark i{flex:1;background:var(--glow);opacity:.8;border-radius:4px 4px 0 0;min-height:2px}.seo-spark i:hover{opacity:1}'+
'.seo-rev{display:grid;gap:8px;padding:14px 16px;margin:0 10px 10px;border-radius:18px;background:var(--sunk)}'+
'.seo-rev .rh{display:flex;gap:4px 10px;align-items:baseline;flex-wrap:wrap}.seo-rev .st{color:var(--warn);letter-spacing:1px}'+
'.seo-rev .seo-rtx{overflow-wrap:anywhere;text-wrap:pretty}'+
'.seo-rev .rp{border-left:3px solid var(--glow);border-radius:0 12px 12px 0;background:var(--panel);padding:8px 12px;font-size:13px;color:var(--ink-2);overflow-wrap:anywhere}'+
'.seo-rev .rr{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}.seo-rev .rr .f{flex:1 1 220px;min-width:0}'+
'.seo-gacc{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;font-size:13px;color:var(--ink-2)}'+
'.seo-acc{display:inline-flex;gap:6px;align-items:center;min-width:0;max-width:100%}.seo-acc svg{width:15px;height:15px;flex:none}.seo-acc b{max-width:28ch;color:var(--ink);font-weight:600}'+
'.seo-mini{display:inline-flex;gap:5px;align-items:center}.seo-mini svg{width:13px;height:13px;flex:none}'+
'@media(max-width:900px){.seo-head .acts .btn,.seo-tools .btn{min-height:40px}}'
);
/* ── Neues Design SEO: Seitenliste, Kopf, Kennzahlen-Karten, „Braucht dich“, Prüfpunkte mit Ampel-Pillen (nur in .view-seo) ── */
F.css(
'.view-seo .seo-grid{gap:18px}'+
'.view-seo .seo-side{border-radius:22px}'+
'.view-seo .seo-list{padding:6px}'+
'.view-seo .seo-si{border-top:0;border-radius:14px;padding:10px 12px;transition:background .15s,transform .12s}.view-seo .seo-si:active{transform:scale(.985)}'+
'.view-seo .seo-si+.seo-si{margin-top:2px}'+
'.view-seo .seo-si[aria-current="true"]{background:var(--glow-soft);box-shadow:none}'+
'.view-seo .seo-si b{font-size:15px;font-weight:700}.view-seo .seo-si span.d{font-size:12.5px}'+
'.view-seo .seo-tools{border-top:1px solid var(--line);padding:10px 12px 12px}'+
'.view-seo .seo-head{padding:18px 18px 12px}.view-seo .seo-head h2{font-size:20px;font-weight:800;letter-spacing:-.02em}'+
'.view-seo .seo-tabs{margin:0 18px;padding-bottom:4px}'+
'.view-seo .seo-iss{padding:4px 10px 10px}'+
'.view-seo .seo-is{padding:10px 8px}'+
/* Kennzahlen als eigene Karten (oben im Überblick) */
'.view-seo .seo-kpis.top{grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:12px;padding:0;margin:0 0 18px}'+
'.view-seo .seo-kpis.top .seo-k{background:var(--panel);box-shadow:var(--card-sh);border-radius:22px;padding:16px 18px}'+
'.view-seo .seo-k.hero{background:#1d5068;color:#fff;box-shadow:0 10px 26px color-mix(in srgb,#1d5068 32%,transparent)}.view-seo .seo-kpis.top .seo-k.hero{background:#1d5068}'+
'.view-seo .seo-k.hero .l,.view-seo .seo-k.hero .s{color:inherit;opacity:.88}.view-seo .seo-k.hero .s span{color:inherit!important}'+
'.view-seo .seo-k.hero u{display:block;height:6px;margin:8px 0 2px;border-radius:99px;background:rgba(255,255,255,.25);overflow:hidden}.view-seo .seo-k.hero s{display:block;height:100%;border-radius:99px;background:#fff}'+
'.view-seo .seo-kpis.top .seo-k.bad,.view-seo .seo-k.bad{background:var(--bad-soft)}.view-seo .seo-k.bad .v{color:var(--bad)}'+
'.view-seo .seo-kpis.top .seo-k.warn,.view-seo .seo-k.warn{background:var(--warn-soft)}.view-seo .seo-k.warn .v{color:var(--warn)}'+
'.view-seo .seo-k.okk .v{color:var(--ok)}'+
'.view-seo .seo-k .v{font-family:var(--f-body)}'+
'.view-seo .seo-of{font:700 16px var(--f-body);letter-spacing:0;opacity:.8}'+
'@media(max-width:700px){.view-seo .seo-kpis.top{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px 18px;padding:2px 16px 8px;scroll-padding:16px;scrollbar-width:none}.view-seo .seo-kpis.top::-webkit-scrollbar{display:none}.view-seo .seo-kpis.top .seo-k{flex:0 0 62%;scroll-snap-align:start}.view-seo .seo-kpis.top .seo-k.hero{flex-basis:84%}}'+
/* „Braucht dich“ */
'.view-seo #seoNeeds{margin:0 0 20px}'+
'.view-seo .seo-h2{font-size:17px;font-weight:800;letter-spacing:-.01em;margin:0 0 10px;color:var(--ink)}'+
'.view-seo .seo-needs-l{border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);overflow:hidden}'+
'.view-seo .seo-need{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;padding:12px 16px;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background .15s,transform .12s}'+
'.view-seo .seo-need:first-child{border-top:0}.view-seo .seo-need:hover{background:var(--sunk)}.view-seo .seo-need:active{transform:scale(.985)}'+
'.view-seo .seo-need>svg:last-child{width:18px;height:18px;color:var(--ink-3);flex:none}'+
'.view-seo .seo-ti{width:42px;height:42px;flex:none;border-radius:14px;display:grid;place-items:center}.view-seo .seo-ti svg{width:20px;height:20px}'+
'.view-seo .seo-ti.bad{background:var(--bad-soft);color:var(--bad)}.view-seo .seo-ti.warn{background:var(--warn-soft);color:var(--warn)}.view-seo .seo-ti.glow{background:var(--glow-soft);color:var(--glow)}.view-seo .seo-ti.ok{background:var(--ok-soft);color:var(--ok)}'+
'.view-seo .seo-need-t{flex:1;min-width:0;display:grid;gap:1px}.view-seo .seo-need-t b{font-size:15px;font-weight:700}.view-seo .seo-need-t span{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.view-seo .seo-needs-ok{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border-radius:99px;background:var(--ok-soft);color:var(--ok);font-weight:700;font-size:13.5px}.view-seo .seo-needs-ok svg{width:18px;height:18px}'+
/* Prüfpunkte: Kartenliste mit Ampel-Pillen */
'.view-seo .seo-ph{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:16px 18px 6px}.view-seo .seo-ph h2{margin:0 auto 0 0;font-size:17px;font-weight:800;letter-spacing:-.01em}'+
'.view-seo .seo-amp{display:inline-flex;align-items:center;gap:5px;flex:none;font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px;white-space:nowrap;font-variant-numeric:tabular-nums}'+
'.view-seo .seo-amp::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}'+
'.view-seo .seo-amp.bad{background:var(--bad-soft);color:var(--bad)}.view-seo .seo-amp.warn{background:var(--warn-soft);color:var(--warn)}.view-seo .seo-amp.info{background:var(--glow-soft);color:var(--glow-ink)}.view-seo .seo-amp.ok{background:var(--ok-soft);color:var(--ok)}'+
'.view-seo .seo-pl{display:grid;gap:0;padding:4px 10px 10px}'+
'.view-seo .seo-pi{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:3px 12px;align-items:start;padding:11px 8px;border-top:1px solid var(--line)}.view-seo .seo-pi:first-child{border-top:0}'+
'.view-seo .seo-pi .seo-sev{grid-row:1/3;width:36px;height:36px;border-radius:12px}.view-seo .seo-pi .seo-sev svg{width:18px;height:18px}'+
'.view-seo .seo-pi>span:nth-child(2){min-width:0;font-size:14px;font-weight:600;line-height:1.4;overflow-wrap:anywhere;text-wrap:pretty}'+
'.view-seo .seo-pi .seo-amp{grid-column:3;grid-row:1}'+
'.view-seo .seo-pi a{grid-column:2/-1;min-width:0;font-size:12.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.view-seo .seo-ok{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:30px 20px;color:var(--ink-3);font-size:13.5px}.view-seo .seo-ok svg{width:44px;height:44px;padding:10px;border-radius:50%;background:var(--ok-soft);color:var(--ok)}.view-seo .seo-ok b{font-size:16px;color:var(--ink)}'+
'.view-seo .seo-rev .rh b{font-size:15px}.view-seo .seo-rev .rr .f{background:var(--panel)}'+
/* Handy: Websites als wischbare Karten statt langer Liste */
'@media(max-width:900px){.view-seo .seo-side{background:none;box-shadow:none;border-radius:0;overflow:visible}'+
  '.view-seo .seo-list{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px;padding:2px 16px 10px;scroll-padding:16px;scrollbar-width:none}.view-seo .seo-list::-webkit-scrollbar{display:none}'+
  '.view-seo .seo-si{flex:0 0 min(250px,74%);scroll-snap-align:start;margin:0!important;background:var(--panel);box-shadow:var(--card-sh);border-radius:18px;min-height:64px}'+
  '.view-seo .seo-si[aria-current="true"]{background:var(--glow-soft);box-shadow:inset 0 0 0 2px var(--glow)}'+
  '.view-seo .seo-tools{border-top:0;padding:2px 0 0}.view-seo .seo-tools .btn{min-height:44px}'+
  '.view-seo .seo-pi{grid-template-columns:36px minmax(0,1fr)}.view-seo .seo-pi .seo-amp{grid-column:2;grid-row:auto;justify-self:start;margin-top:4px}}'+
'@media (prefers-reduced-motion:reduce){.view-seo .seo-si,.view-seo .seo-need{transition:none}.view-seo .seo-si:active,.view-seo .seo-need:active{transform:none}}'
);

function api(p,b){ return F.api(p,b?{body:b}:undefined); }
function load(force){ if(LOAD) return; LOAD=true; api("/admin/api/seo/state"+(force?"?force=1":"")).then(function(j){ LOAD=false; ST=j&&j.ok?j:{ok:false,error:(j&&j.error)||"Fehler beim Laden",sites:[]}; if(F.current==="seo") F.render(); }); }
function loadSite(id){ api("/admin/api/seo/site?id="+encodeURIComponent(id)).then(function(j){ if(j&&j.ok){ SITE[id]=j; ST.sites=ST.sites.map(function(s){ return s.id===id?j.site:s; }); } paint(); poll(); }); }
function poll(){ clearTimeout(POLL); var s=cur(); if(s&&SITE[s.id]&&(SITE[s.id].site.running.check||SITE[s.id].site.running.psi)) POLL=setTimeout(function(){ if(F.current==="seo") loadSite(s.id); },4000); }
function cur(){ return ST&&ST.sites?(ST.sites.find(function(s){ return s.id===UI.seoSel; })||null):null; }
function paint(){ var el=document.getElementById("seoMain"); if(el) el.innerHTML=mainHtml(); var l=document.getElementById("seoList"); if(l) l.innerHTML=listHtml(); var n=document.getElementById("seoNeeds"); if(n) n.innerHTML=needsHtml(); mitte(); }
/* gewählter Reiter immer im Blick, wenn die Leiste über den Rand läuft */
function mitte(){ var n=document.querySelector(".seo-tabs"), b=n&&n.querySelector('[aria-current="true"]'); if(b&&n.scrollWidth>n.clientWidth) n.scrollLeft+=b.getBoundingClientRect().left-n.getBoundingClientRect().left-(n.clientWidth-b.offsetWidth)/2; }
function col(v){ return v==null?"var(--ink-3)":v>=85?"var(--ok)":v>=60?"var(--warn)":"var(--bad)"; }
function ring(v,big){ return '<span class="seo-ring'+(big?" big":"")+'" style="--v:'+(v||0)+';--c:'+col(v)+'"'+(v==null?' title="Noch nicht geprüft"':' title="'+v+' von 100 Punkten"')+'><i>'+(v==null?"–":v)+'</i></span>'; }
function ago(iso){ if(!iso) return "noch nie"; var d=Math.round((Date.now()-Date.parse(iso))/864e5); return d<1?"heute":d===1?"gestern":"vor "+d+" Tagen"; }
function n0(x){ return Math.round(x||0).toLocaleString("de-AT"); }
function pct(x){ return ((x||0)*100).toFixed(1).replace(".",",")+" %"; }
function pos(x){ return x?(Math.round(x*10)/10).toString().replace(".",","):"–"; }
function lenTag(n,lo,hi){ if(n==null) return '<span class="seo-len tag bad">fehlt</span>'; return '<span class="seo-len tag '+(n<lo?"warn":n>hi?"warn":"ok")+'">'+n+'</span>'; }
/* Schwere als Symbol: Fehler ✕, Warnung/Hinweis !, in Ordnung ✓ */
function sev(cls,label,icon){ return '<span class="seo-sev '+cls+'" title="'+esc(label)+'">'+F.svg(icon||(cls==="bad"?"xCircle":cls==="ok"?"checkCircle":"alertCircle"))+'</span>'; }
function urlLink(u){ return '<a href="'+esc(u)+'" target="_blank" rel="noopener" title="'+esc(u)+'">'+esc(u)+'</a>'; }

function listHtml(){
  var list=(ST.sites||[]).filter(function(s){ return !s.hidden||UI.seoShowHidden; });
  return list.map(function(s){ var is=s.issues, parts=is?[is.fehler?is.fehler+' Fehler':'',is.warnung?is.warnung+' Warn.':''].filter(Boolean):[];
    return '<button type="button" class="seo-si'+(s.hidden?' hid':'')+'" data-act="seosel:'+esc(s.id)+'" aria-current="'+(s.id===UI.seoSel)+'" title="'+esc(s.name+" · "+s.domain)+'">'+ring(s.score)+'<span class="seo-tx"><b>'+esc(s.name)+'</b><span class="d">'+esc(s.domain)+(is?' · '+(parts.length?parts.join(", "):'ohne Fehler'):' · noch nicht geprüft')+'</span></span></button>'; }).join("")||'<div class="empty">Keine Websites gefunden.</div>';
}
function googleBar(){ var g=ST.google||{};
  if(g.connected){ var L=g.accounts&&g.accounts.length?g.accounts:[{email:g.email}];
    return '<span class="seo-gacc">'+L.map(function(x){ var em=x.email||"verbunden"; return '<span class="seo-acc" title="Verbundenes Google-Konto">'+F.svg("google")+'<b class="ell" title="'+esc(em)+'">'+esc(em)+'</b><button type="button" class="link" data-act="seogdis:'+esc(x.email||"")+'" title="Dieses Konto trennen">trennen</button></span>'; }).join("")+'<button type="button" class="btn sm" data-act="seogcon" title="Weiteres Google-Konto verbinden (z. B. mit weiteren Unternehmensprofilen)">'+F.svg("plus")+' Konto</button></span>'; }
  return '<button type="button" class="btn sm primary" data-act="seogcon"'+(g.app?'':' title="Zuerst Google-App-Zugang eintragen"')+'>'+F.svg("google")+' Google verbinden</button>'+(g.app?'':' <span class="muted small">Google-App-Zugang fehlt (Marketing › Kanäle › YouTube/Google). Weiterleitungs-Adresse: <code class="anyw">'+esc(g.redirect||"")+'</code></span>');
}
/* „Braucht dich“ (neues Design 03.12.2026): Websites mit Fehlern, unbeantwortete Bewertungen der geladenen Unternehmensprofile, noch nie geprüfte Websites */
function needsHtml(){
  if(!ST||!ST.ok) return "";
  var it=[], add=function(tone,ic,t,sub,act){ it.push('<button type="button" class="seo-need" data-act="'+esc(act)+'"><span class="seo-ti '+tone+'">'+F.svg(ic)+'</span><span class="seo-need-t"><b>'+t+'</b><span>'+sub+'</span></span>'+F.svg("chevR")+'</button>'); };
  var vis=(ST.sites||[]).filter(function(s){ return !s.hidden; });
  vis.filter(function(s){ return s.issues&&s.issues.fehler>0; }).sort(function(a,b){ return b.issues.fehler-a.issues.fehler; }).slice(0,3).forEach(function(s){
    add("bad","alertCircle",s.issues.fehler+" Fehler auf "+esc(s.name),esc(s.domain)+" · stört Google beim Finden","seogo:"+s.id+"|ueb"); });
  vis.forEach(function(s){ var g=GBP[s.id]; if(!g||!g.locations) return; var n=0; g.locations.forEach(function(l){ n+=((l.reviews||{}).reviews||[]).filter(function(r){ return !r.reply; }).length; });
    if(n) add("warn","star",n+(n===1?" Bewertung":" Bewertungen")+" unbeantwortet",esc(s.name)+" · im Unternehmensprofil antworten","seogo:"+s.id+"|gbp"); });
  var nc=vis.filter(function(s){ return !s.issues&&s.score==null; }).length;
  if(nc) add("glow","search",nc+(nc===1?" Website":" Websites")+" noch nicht geprüft","„Alle prüfen“ liest Startseite und Sitemap","seoall");
  if(!it.length) return '<div class="seo-needs-ok">'+F.svg("checkCircle")+'<span>Nichts offen – alles erledigt</span></div>';
  return '<section aria-label="Braucht dich"><h2 class="seo-h2">Braucht dich</h2><div class="seo-needs-l">'+it.slice(0,5).join("")+'</div></section>';
}
var TABS=[["ueb","Überblick","chart"],["seiten","Seiten","copy"],["gsc","Google Suche","google"],["speed","Geschwindigkeit","zap"],["gbp","Unternehmensprofil","building"]];
function mainHtml(){
  var s=cur(); if(!s) return '<div class="panel empty">Links eine Website wählen.</div>';
  var d=SITE[s.id]; if(!d){ loadSite(s.id); return '<div class="panel empty">Lade …</div>'; }
  var run=d.site.running, c=d.check;
  var head='<div class="panel"><div class="seo-head">'+ring(d.site.score,true)+'<div class="ti"><h2>'+esc(s.name)+'</h2><a class="seo-dom" href="'+esc(s.url)+'" target="_blank" rel="noopener" title="'+esc(s.url)+'"><span>'+esc(s.domain)+'</span>'+F.svg("external")+'</a><div class="muted small">Geprüft: '+ago(c&&c.at)+(c?' · '+c.pages.length+' Seiten':'')+(d.site.perf!=null?' · Handy-Tempo '+d.site.perf:'')+'</div></div>'+
    '<div class="acts"><button type="button" class="btn primary" data-act="seocheck:'+esc(s.id)+'"'+(run.check?' disabled':'')+'>'+F.svg("refresh")+(run.check?' Prüfe … (ca. 1 Min.)':' Jetzt prüfen')+'</button><button type="button" class="btn" data-act="seohide:'+esc(s.id)+'">'+F.svg(d.site.hidden?"eye":"eyeOff")+(d.site.hidden?' Wieder einblenden':' Ausblenden')+'</button></div></div>'+
    '<nav class="subnav seo-tabs" aria-label="SEO">'+TABS.map(function(t){ return '<button type="button" data-act="seotab:'+t[0]+'" aria-current="'+(UI.seoTab===t[0])+'">'+F.svg(t[2])+'<span>'+t[1]+'</span></button>'; }).join("")+'</nav><div style="height:10px"></div></div>';
  var body=UI.seoTab==="seiten"?pagesHtml(s,d):UI.seoTab==="gsc"?gscHtml(s):UI.seoTab==="speed"?speedHtml(s,d):UI.seoTab==="gbp"?gbpHtml(s):overHtml(s,d);
  return head+'<div style="height:12px"></div>'+body;
}
function overHtml(s,d){
  var c=d.check; if(!c) return '<div class="panel empty">'+(d.checkError?'<span class="bad-t">'+esc(d.checkError)+'</span><br>':'')+'Noch nicht geprüft – „Jetzt prüfen“ liest Startseite und Sitemap und zeigt, was Google stört.</div>';
  var grp={fehler:[],warnung:[],hinweis:[]}; c.issues.forEach(function(i){ (grp[i.sev]||grp.hinweis).push(i); });
  /* Kennzahlen als Karten: Haupt-Kachel Punkte mit Balken, dann Fehler, Warnungen, Seiten (mit Sitemap und robots.txt) */
  var sc=d.site.score, nF=grp.fehler.length, nW=grp.warnung.length;
  var k='<div class="seo-kpis top">'+
    '<div class="seo-k hero"><span class="l">SEO-Punkte</span><span class="v">'+(sc==null?"–":sc)+'<span class="seo-of"> von 100</span></span>'+(sc!=null?'<u aria-hidden="true"><s style="width:'+Math.max(0,Math.min(100,sc))+'%"></s></u>':'')+'<span class="s">Geprüft '+ago(c.at)+' · Prüfdauer '+Math.round(c.ms/1000)+' s</span></div>'+
    '<div class="seo-k'+(nF?" bad":" okk")+'"><span class="l">Fehler</span><span class="v">'+nF+'</span><span class="s">wichtig für Google</span></div>'+
    '<div class="seo-k'+(nW?" warn":"")+'"><span class="l">Warnungen</span><span class="v">'+nW+'</span><span class="s">verbessern</span></div>'+
    '<div class="seo-k"><span class="l">Seiten geprüft</span><span class="v">'+c.pages.length+'</span><span class="s">'+(c.sitemap?c.urlsInSitemap+' in der Sitemap':'keine Sitemap')+' · robots.txt '+(c.robots?"✓ vorhanden":"fehlt")+'</span></div></div>';
  /* Prüfpunkte: eine Karte, Einträge nach Schwere (Fehler → Warnung → Hinweis), Ampel-Pille je Punkt */
  var AMP={fehler:["bad","Fehler"],warnung:["warn","Warnung"],hinweis:["info","Hinweis"]};
  var all=grp.fehler.concat(grp.warnung,grp.hinweis);
  var cnt=function(kk,one,many){ var n=grp[kk].length; return n?'<span class="seo-amp '+AMP[kk][0]+'">'+n+' '+(n===1?one:many)+'</span>':''; };
  var list=all.length?'<div class="panel"><div class="seo-ph"><h2>Prüfpunkte</h2>'+cnt("fehler","Fehler","Fehler")+cnt("warnung","Warnung","Warnungen")+cnt("hinweis","Hinweis","Hinweise")+'</div><div class="seo-pl">'+
    all.map(function(i){ var a=AMP[i.sev]||AMP.hinweis; return '<div class="seo-pi">'+sev(a[0],a[1])+'<span>'+esc(i.msg)+'</span><span class="seo-amp '+a[0]+'">'+a[1]+'</span>'+(i.url?urlLink(i.url):'')+'</div>'; }).join("")+'</div></div>'
    :'<div class="panel"><div class="seo-ok">'+F.svg("checkCircle")+'<b>Keine Probleme gefunden</b><span>Google findet auf den geprüften Seiten nichts zu bemängeln.</span></div></div>';
  return k+list;
}
function pagesHtml(s,d){
  var c=d.check; if(!c) return '<div class="panel empty">Zuerst „Jetzt prüfen“.</div>';
  var sug=d.suggest||{};
  return '<div class="panel"><div class="panel-h"><h2>Seiten</h2><span class="muted small">Titel ideal 45–60, Beschreibung 120–155 Zeichen · „KI-Vorschlag“ schreibt bessere Texte (wenige Cent)</span></div><div style="overflow:auto"><table class="seo-tbl seo-pgt"><thead><tr><th>Seite</th><th>Titel</th><th>Beschr.</th><th>H1</th><th class="r">Wörter</th><th class="r">Bilder ohne Alt</th><th></th></tr></thead><tbody>'+
    c.pages.map(function(p,i){ var sg=sug[p.url];
      return '<tr><td><b>'+esc(p.title||"(kein Titel)")+'</b><span class="u" title="'+esc(p.url)+'">'+esc(p.url)+'</span>'+(p.status!==200?'<span class="small bad-t">'+esc(p.status||p.error)+'</span>':'')+'</td><td>'+lenTag(p.title?p.title.length:null,30,65)+'</td><td>'+lenTag(p.desc?p.desc.length:null,70,165)+'</td><td>'+(p.h1&&p.h1.length===1?'<span class="seo-len tag ok">1</span>':'<span class="seo-len tag warn">'+(p.h1?p.h1.length:0)+'</span>')+'</td><td class="r">'+n0(p.words)+'</td><td class="r">'+(p.noAlt?'<span class="warn-t">'+p.noAlt+'</span>':'0')+'</td>'+
        '<td><button type="button" class="btn sm" data-act="seosug:'+esc(s.id)+'|'+i+'">'+F.svg("sparkle")+(sg?" Neu vorschlagen":" KI-Vorschlag")+'</button></td></tr>'+(sg?'<tr class="sg"><td colspan="7" style="padding:0">'+sugHtml(p,sg)+'</td></tr>':'');
    }).join("")+'</tbody></table></div></div>';
}
function copyBtn(t){ return '<button type="button" class="btn sm" data-act="seocopy" data-copy="'+esc(t)+'">'+F.svg("copy")+' Kopieren</button>'; }
function sugHtml(p,g){
  return '<div class="seo-sug">'+
    '<div class="row"><span class="muted">Titel</span><span><b>'+esc(g.title)+'</b> '+lenTag(g.title.length,30,65)+'<br><span class="muted small">bisher: '+esc(p.title||"–")+'</span></span>'+copyBtn(g.title)+'</div>'+
    '<div class="row"><span class="muted">Beschreibung</span><span>'+esc(g.description)+' '+lenTag(g.description.length,70,165)+'<br><span class="muted small">bisher: '+esc(p.desc||"–")+'</span></span>'+copyBtn(g.description)+'</div>'+
    '<div class="row"><span class="muted">H1</span><span>'+esc(g.h1)+'</span>'+copyBtn(g.h1)+'</div>'+
    (g.keywords.length?'<div class="row"><span class="muted">Suchbegriffe</span><span>'+g.keywords.map(esc).join(" · ")+'</span><span></span></div>':'')+
    (g.tips.length?'<div class="row"><span class="muted">Tipps</span><span><ul style="margin:0;padding-left:18px">'+g.tips.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join("")+'</ul></span><span></span></div>':'')+
    (g.faqJsonLd?'<div class="row"><span class="muted">FAQ für Google</span><span>'+g.faq.map(function(f){ return '<b>'+esc(f.q)+'</b><br><span class="small">'+esc(f.a)+'</span>'; }).join("<br>")+'<pre>&lt;script type="application/ld+json"&gt;\n'+esc(g.faqJsonLd)+'\n&lt;/script&gt;</pre></span>'+copyBtn('<script type="application/ld+json">\n'+g.faqJsonLd+'\n</script>')+'</div>':'')+
    '</div>';
}
function speedHtml(s,d){
  var p=d.psi, run=d.site.running.psi;
  var btn='<button type="button" class="btn sm primary" data-act="seopsi:'+esc(s.id)+'"'+(run?' disabled':'')+'>'+F.svg("zap")+(run?' Messe … (ca. 1 Min.)':p?' Neu messen':' Jetzt messen')+'</button>';
  if(!p) return '<div class="panel empty">'+(d.psiError?'<span class="bad-t">'+esc(d.psiError)+'</span><br>':'')+'Google PageSpeed misst Ladezeit und Technik am Handy und am Computer. '+btn+'</div>';
  var blk=function(label,x){ if(!x||x.error) return '<div class="panel empty">'+label+': '+esc(x&&x.error||"–")+'</div>'; var sc=x.scores, f=x.field||{}, fv=function(m,u){ return m?'<span class="tag '+(m.cat==="FAST"?"ok":m.cat==="AVERAGE"?"warn":"bad")+'">'+(u==="s"?(m.p75/1000).toFixed(1).replace(".",",")+" s":u==="cls"?(m.p75/100).toFixed(2).replace(".",","):m.p75+" ms")+'</span>':'<span class="muted">–</span>'; };
    return '<div class="panel" style="margin-bottom:12px"><div class="panel-h"><h2>'+label+'</h2><span class="muted small">'+ago(p.at)+'</span></div><div class="seo-kpis">'+
      [["Leistung",sc.performance],["SEO (Technik)",sc.seo],["Barrierefreiheit",sc.accessibility],["Best Practices",sc.best]].map(function(k){ return '<div class="seo-k ring">'+ring(k[1])+'<span class="l">'+k[0]+'</span></div>'; }).join("")+'</div>'+
      '<div class="seo-lab"><div><span class="muted">Labor:</span>Größter Inhalt (LCP) <b>'+esc(x.lab.lcp)+'</b> · Verschiebung (CLS) <b>'+esc(x.lab.cls)+'</b> · Blockierzeit <b>'+esc(x.lab.tbt)+'</b> · Erster Inhalt <b>'+esc(x.lab.fcp)+'</b></div><div><span class="muted">Echte Besucher (Chrome, 28 Tage):</span>LCP '+fv(f.lcp,"s")+' · INP '+fv(f.inp,"ms")+' · CLS '+fv(f.cls,"cls")+'</div></div>'+
      (x.opportunities.length?'<div class="seo-iss">'+x.opportunities.map(function(o){ return '<div class="seo-is">'+sev("warn","Verbesserung","zap")+'<span>'+esc(o.title)+(o.saving?' <span class="muted">('+esc(o.saving)+')</span>':'')+'</span></div>'; }).join("")+'</div>':'')+'</div>'; };
  return '<div style="display:flex;justify-content:flex-end;margin-bottom:10px">'+btn+'</div>'+blk("Handy",p.mobile)+blk("Computer",p.desktop);
}
function gscHtml(s){
  var g=ST.google||{}; if(!g.connected) return '<div class="panel empty">Für Suchbegriffe, Klicks und Positionen Google verbinden (oben rechts).</div>';
  var d=GSC[s.id]; if(!d){ api("/admin/api/seo/gsc?id="+encodeURIComponent(s.id)).then(function(j){ GSC[s.id]=j&&j.ok?j.gsc:{error:(j&&j.error)||"Fehler"}; paint(); }); return '<div class="panel empty">Lade Search Console …</div>'; }
  if(d.error) return '<div class="notice"><span>'+esc(d.error)+'</span><button type="button" class="btn sm" data-act="seogscre:'+esc(s.id)+'">'+F.svg("refresh")+' Nochmal</button></div>';
  if(!d.property) return '<div class="panel empty">'+esc(d.note||"")+'<br><a class="btn sm" href="https://search.google.com/search-console/welcome" target="_blank" rel="noopener">In der Search Console hinzufügen'+F.svg("external")+'</a></div>';
  /* Veränderung zu den 28 Tagen davor – eigene Zeile unter der Zahl */
  var t=d.total, pv=d.prev, dlt=function(a,b,inv){ if(!b) return ""; var x=(a-b)/b*100; if(inv) x=-x; return '<span class="s"><span class="'+(x>=0?"ok-t":"bad-t")+'">'+(x>=0?"+":"")+Math.round(x)+' %</span> ggü. davor</span>'; };
  var mx=Math.max.apply(null,d.days.map(function(x){ return x.clicks; }).concat([1]));
  var tbl=function(rows,label){ return '<table class="seo-tbl"><thead><tr><th>'+label+'</th><th class="r">Klicks</th><th class="r">Impressionen</th><th class="r">CTR</th><th class="r">Position</th></tr></thead><tbody>'+rows.map(function(r){ var k=label==="Seite"?r.key.replace(/^https?:\/\/[^/]+/,"")||"/":r.key; return '<tr><td>'+(label==="Seite"?'<span class="pg" title="'+esc(r.key)+'">'+esc(k)+'</span>':'<span class="q">'+esc(k)+'</span>')+'</td><td class="r">'+n0(r.clicks)+'</td><td class="r">'+n0(r.impressions)+'</td><td class="r">'+pct(r.ctr)+'</td><td class="r">'+pos(r.position)+'</td></tr>'; }).join("")+'</tbody></table>'; };
  return '<div class="panel" style="margin-bottom:12px"><div class="panel-h"><h2>Google Suche · letzte 28 Tage</h2><span class="muted small">'+esc(d.property)+' · <button type="button" class="link" data-act="seogscre:'+esc(s.id)+'">aktualisieren</button></span></div>'+
    '<div class="seo-kpis"><div class="seo-k hero"><span class="l">Klicks</span><span class="v">'+n0(t.clicks)+'</span>'+dlt(t.clicks,pv.clicks)+'</div><div class="seo-k"><span class="l">Impressionen</span><span class="v">'+n0(t.impressions)+'</span>'+dlt(t.impressions,pv.impressions)+'</div>'+
    '<div class="seo-k"><span class="l">Klickrate</span><span class="v">'+pct(t.ctr)+'</span></div><div class="seo-k"><span class="l">Ø Position</span><span class="v">'+pos(t.position)+'</span>'+dlt(t.position,pv.position,true)+'</div></div>'+
    '<div class="seo-spark" title="Klicks pro Tag">'+d.days.map(function(x){ return '<i style="height:'+Math.max(2,x.clicks/mx*100)+'%" title="'+esc(x.key)+': '+x.clicks+' Klicks"></i>'; }).join("")+'</div></div>'+
    '<div class="panel" style="margin-bottom:12px"><div class="panel-h"><h2>Suchbegriffe</h2><span class="muted small">Position 4–15 mit vielen Impressionen = Chance mit wenig Aufwand</span></div><div style="overflow:auto">'+tbl(d.queries,"Suchbegriff")+'</div></div>'+
    '<div class="panel" style="margin-bottom:12px"><div class="panel-h"><h2>Seiten</h2></div><div style="overflow:auto">'+tbl(d.pages,"Seite")+'</div></div>'+
    '<div class="panel"><div class="panel-h"><h2>Sitemaps &amp; Indexierung</h2><span class="row wrap"><button type="button" class="btn sm" data-act="seosm:'+esc(s.id)+'">'+F.svg("upload")+' Sitemap einreichen</button><button type="button" class="btn sm" data-act="seoinsp:'+esc(s.id)+'">'+F.svg("search")+' Startseite prüfen</button></span></div>'+
    (d.sitemaps.length?'<div style="overflow:auto"><table class="seo-tbl"><tbody>'+d.sitemaps.map(function(x){ return '<tr><td><span class="pg" title="'+esc(x.path)+'">'+esc(x.path)+'</span></td><td>'+(x.errors?'<span class="bad-t">'+x.errors+' Fehler</span>':'<span class="ok-t">ok</span>')+'</td><td><span class="u">eingereicht '+esc(String(x.submitted).slice(0,10))+' · gelesen '+esc(String(x.downloaded).slice(0,10))+'</span></td></tr>'; }).join("")+'</tbody></table></div>':'<div class="empty">Noch keine Sitemap eingereicht.</div>')+'<div id="seoInsp"></div></div>';
}
function gbpHtml(s){
  var g=ST.google||{}; if(!g.connected) return '<div class="panel empty">Für Bewertungen, Beiträge und Öffnungszeiten Google verbinden (oben rechts). Google muss den Zugang zum Unternehmensprofil einmalig freischalten.</div>';
  var d=GBP[s.id]; if(!d){ api("/admin/api/seo/gbp?id="+encodeURIComponent(s.id)).then(function(j){ GBP[s.id]=j&&j.ok?j.gbp:{error:(j&&j.error)||"Fehler"}; paint(); }); return '<div class="panel empty">Lade Unternehmensprofil …</div>'; }
  if(d.error) return '<div class="notice"><span>'+esc(d.error)+'</span><button type="button" class="btn sm" data-act="seogbpre:'+esc(s.id)+'">'+F.svg("refresh")+' Nochmal</button></div>';
  if(!d.locations.length) return '<div class="panel empty">Kein Unternehmensprofil mit dieser Website-Adresse gefunden.'+(d.all&&d.all.length?'<div style="display:grid;gap:6px;margin-top:10px;justify-items:center">'+d.all.map(function(l){ return '<button type="button" class="btn sm" data-act="seogbplink:'+esc(s.id)+'|'+esc(l.name)+'">'+F.svg("link")+' '+esc(l.title)+' zuordnen</button>'; }).join("")+'</div>':'')+'</div>';
  return d.locations.map(function(l){ var rv=l.reviews||{reviews:[]}, open=rv.reviews.filter(function(r){ return !r.reply; }).length;
    return '<div class="panel" style="margin-bottom:12px"><div class="panel-h"><h2>'+esc(l.title)+'</h2><span class="muted small">'+esc(l.address)+(l.maps?' · <a class="seo-mini" href="'+esc(l.maps)+'" target="_blank" rel="noopener">'+F.svg("pin")+'Google Maps</a>':'')+'</span></div>'+
      (l.error?'<div class="notice"><span>'+esc(l.error)+'</span></div>':'')+
      '<div class="seo-kpis"><div class="seo-k hero"><span class="l">Bewertung</span><span class="v">'+(rv.avg?String(Math.round(rv.avg*10)/10).replace(".",",")+' ★':'–')+'</span></div><div class="seo-k"><span class="l">Bewertungen</span><span class="v">'+n0(rv.total)+'</span></div><div class="seo-k'+(open?" warn":" okk")+'"><span class="l">Unbeantwortet</span><span class="v">'+open+'</span></div>'+
      '<div class="seo-k"><span class="l">Bewertungslink</span><span class="s">'+(l.review?'<button type="button" class="btn sm" data-act="seocopy" data-copy="'+esc(l.review)+'">'+F.svg("copy")+' Link kopieren</button>':'–')+'</span></div></div>'+
      '<div class="seo-rev"><b>Beitrag im Unternehmensprofil</b><textarea class="f" rows="2" data-gbppost="'+esc(s.id)+'|'+esc(l.name)+'" placeholder="Neuigkeit, Angebot oder Veranstaltung …"></textarea><div class="rr"><input class="f" data-gbplink="'+esc(l.name)+'" placeholder="Link (optional), z. B. '+esc(s.url)+'"><button type="button" class="btn sm primary" data-act="seogbppost:'+esc(s.id)+'|'+esc(l.name)+'">'+F.svg("send")+' Veröffentlichen</button></div></div>'+
      rv.reviews.map(function(r){ return '<div class="seo-rev"><div class="rh"><b>'+esc(r.name)+'</b> <span class="st" aria-label="'+r.stars+' von 5 Sternen">'+"★★★★★".slice(0,r.stars)+'<span style="opacity:.25">'+"★★★★★".slice(r.stars)+'</span></span> <span class="muted small">'+esc(String(r.at).slice(0,10))+'</span></div>'+(r.text?'<div class="seo-rtx">'+esc(r.text)+'</div>':'')+
        (r.reply?'<div class="rp"><b>Deine Antwort:</b> '+esc(r.reply.text)+'</div>':'<div class="rr"><textarea class="f" rows="1" data-gbprep="'+esc(s.id)+'|'+esc(l.name)+'|'+esc(r.id)+'" placeholder="Antworten …"></textarea><button type="button" class="btn sm primary" data-act="seogbprep:'+esc(s.id)+'|'+esc(l.name)+'|'+esc(r.id)+'">'+F.svg("send")+' Senden</button></div>')+'</div>'; }).join("")+'</div>';
  }).join("");
}
function render(){
  if(!ST){ load(); return F.head("SEO","Alle Websites für Google optimieren")+'<div class="muted" style="padding:20px">Lade …</div>'; }
  if(!ST.ok) return F.head("SEO","")+'<div class="notice"><span>'+esc(ST.error)+'</span><button type="button" class="btn sm" data-act="seoreload">'+F.svg("refresh")+' Erneut</button></div>';
  if(!cur()&&ST.sites.length){ UI.seoSel=ST.sites[0].id; }
  return F.head("SEO",ST.sites.length+" Websites"+(innerWidth<=700||F.duo&&F.duo()?"":" · Google-Suche, Geschwindigkeit, Unternehmensprofil"),googleBar())+
    '<div id="seoNeeds">'+needsHtml()+'</div><div class="seo-grid"><div class="panel seo-side"><div class="seo-list" id="seoList">'+listHtml()+'</div><div class="seo-tools"><button type="button" class="btn sm" data-act="seoadd">'+F.svg("plus")+' Domain</button><button type="button" class="btn sm" data-act="seoall">'+F.svg("refresh")+' Alle prüfen</button><button type="button" class="link small" data-act="seoshowhid">'+(UI.seoShowHidden?"Ausgeblendete verstecken":"Ausgeblendete zeigen")+'</button></div></div><div id="seoMain">'+mainHtml()+'</div></div>';
}
F.action("seosel",function(id){ UI.seoSel=id; F.ls("fsc_seo_sel",id); paint(); });
F.action("seotab",function(t){ UI.seoTab=t; F.ls("fsc_seo_tab",t); paint(); });
/* aus „Braucht dich“: Website und Bereich in einem Klick öffnen */
F.action("seogo",function(a){ var x=String(a).split("|"); UI.seoSel=x[0]; F.ls("fsc_seo_sel",x[0]); if(x[1]){ UI.seoTab=x[1]; F.ls("fsc_seo_tab",x[1]); } paint();
  var m=document.getElementById("seoMain"); if(m&&m.scrollIntoView) m.scrollIntoView({behavior:window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"}); });
F.action("seoreload",function(){ ST=null; F.render(); });
F.action("seoshowhid",function(){ UI.seoShowHidden=!UI.seoShowHidden; F.render(); });
F.action("seocheck",function(id){ api("/admin/api/seo/check",{id:id}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); setTimeout(function(){ loadSite(id); },600); }); });
F.action("seopsi",function(id){ api("/admin/api/seo/psi",{id:id}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); setTimeout(function(){ loadSite(id); },600); }); });
F.action("seoall",function(){ var l=(ST.sites||[]).filter(function(s){ return !s.hidden; }); F.confirm(l.length+" Websites nacheinander prüfen? Das dauert einige Minuten, du kannst weiterarbeiten.","Prüfen",function(){ var i=0; (function next(){ if(i>=l.length){ load(true); return F.toast("Alle Websites geprüft"); } var s=l[i++]; api("/admin/api/seo/check",{id:s.id}).then(function(){ var w=setInterval(function(){ api("/admin/api/seo/site?id="+encodeURIComponent(s.id)).then(function(j){ if(j&&j.ok&&!j.site.running.check){ clearInterval(w); SITE[s.id]=j; ST.sites=ST.sites.map(function(x){ return x.id===s.id?j.site:x; }); paint(); next(); } }); },5000); }); })(); }); });
F.action("seohide",function(id){ var s=SITE[id]; api("/admin/api/seo/hide",{id:id,hidden:!(s&&s.site.hidden)}).then(function(){ delete SITE[id]; load(true); }); });
F.action("seoadd",function(){ F.modal('<form data-form="seoadd"><div class="row-between"><h2 style="font-size:19px">Website ergänzen</h2>'+F.btnClose()+'</div><label class="fl">Domain<input class="f" name="domain" placeholder="beispiel.at" required></label><label class="fl">Name<input class="f" name="name" placeholder="Beispiel GmbH"></label><div class="foot"><span></span><button type="submit" class="btn primary">Hinzufügen</button></div></form>',"narrow"); });
F.form("seoadd",function(f){ api("/admin/api/seo/add",{domain:f.domain.value,name:f.name.value}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); F.closeModal(); UI.seoSel=j.id; ST=null; load(true); }); });
F.action("seosug",function(a){ var x=a.split("|"), d=SITE[x[0]], p=d&&d.check&&d.check.pages[+x[1]]; if(!p) return; F.toast("KI schreibt Vorschläge …");
  api("/admin/api/seo/suggest",{id:x[0],url:p.url}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); d.suggest=d.suggest||{}; d.suggest[p.url]=j.suggest; paint(); }); });
F.action("seocopy",function(a,el){ var t=el&&el.getAttribute("data-copy")||""; (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){ F.toast("Kopiert"); },function(){ F.toast("Kopieren nicht möglich",true); }); });
F.action("seogcon",function(){ api("/admin/api/seo/google/connect",{}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); location.href=j.url; }); });
F.action("seogdis",function(email){ F.confirm((email?"Google-Konto "+email+" trennen? Websites und Unternehmensprofile dieses Kontos sind dann nicht mehr sichtbar.":"Google trennen? Search Console und Unternehmensprofil sind dann nicht mehr sichtbar."),"Trennen",function(){ api("/admin/api/seo/google/disconnect",{email:email||""}).then(function(){ GSC={}; GBP={}; load(true); }); },true); });
F.action("seogscre",function(id){ delete GSC[id]; api("/admin/api/seo/gsc?force=1&id="+encodeURIComponent(id)).then(function(j){ GSC[id]=j&&j.ok?j.gsc:{error:(j&&j.error)||"Fehler"}; paint(); }); });
F.action("seosm",function(id){ var s=ST.sites.find(function(x){ return x.id===id; }); api("/admin/api/seo/sitemap",{id:id,sitemap:s.url+"sitemap.xml"}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); F.toast("Sitemap eingereicht"); delete GSC[id]; paint(); }); });
F.action("seoinsp",function(id){ var el=document.getElementById("seoInsp"); if(el) el.innerHTML='<div class="empty">Frage Google …</div>'; api("/admin/api/seo/inspect",{id:id}).then(function(j){ var e=document.getElementById("seoInsp"); if(!e) return; if(!j||!j.ok){ e.innerHTML='<div class="notice"><span>'+esc((j&&j.error)||"Fehler")+'</span></div>'; return; } var r=j.result;
  e.innerHTML='<div class="seo-iss"><div class="seo-is">'+sev(r.verdict==="PASS"?"ok":"warn",r.verdict==="PASS"?"Indexiert":"Prüfen")+'<span>'+esc(r.coverage||r.verdict)+(r.lastCrawl?' · zuletzt gecrawlt '+esc(String(r.lastCrawl).slice(0,10)):'')+(r.canonical?' · Google-Canonical: '+esc(r.canonical):'')+(r.link?' · <a class="seo-mini" href="'+esc(r.link)+'" target="_blank" rel="noopener">in der Search Console'+F.svg("external")+'</a>':'')+'</span></div></div>'; }); });
F.action("seogbpre",function(id){ delete GBP[id]; paint(); });
F.action("seogbplink",function(a){ var x=a.split("|"); api("/admin/api/seo/gbp/link",{id:x[0],locations:[x[1]]}).then(function(){ delete GBP[x[0]]; paint(); }); });
F.action("seogbprep",function(a){ var x=a.split("|"), ta=document.querySelector('[data-gbprep="'+CSS.escape(a)+'"]'), t=ta?ta.value.trim():""; if(!t) return F.toast("Bitte zuerst eine Antwort schreiben",true);
  api("/admin/api/seo/gbp/reply",{id:x[0],location:x[1],review:x[2],text:t}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); F.toast("Antwort veröffentlicht"); delete GBP[x[0]]; api("/admin/api/seo/gbp?force=1&id="+encodeURIComponent(x[0])).then(function(k){ GBP[x[0]]=k&&k.ok?k.gbp:{error:"Fehler"}; paint(); }); }); });
F.action("seogbppost",function(a){ var x=a.split("|"), ta=document.querySelector('[data-gbppost="'+CSS.escape(a)+'"]'), ln=document.querySelector('[data-gbplink="'+CSS.escape(x[1])+'"]'), t=ta?ta.value.trim():""; if(!t) return F.toast("Bitte einen Text eingeben",true);
  F.confirm("Beitrag im Google-Unternehmensprofil veröffentlichen? Er ist danach öffentlich auf Google sichtbar.","Veröffentlichen",function(){ api("/admin/api/seo/gbp/post",{id:x[0],location:x[1],text:t,link:ln&&ln.value.trim()||""}).then(function(j){ if(!j||!j.ok) return F.toast((j&&j.error)||"Fehler",true); F.toast("Beitrag veröffentlicht"); if(ta) ta.value=""; }); }); });

/* Rückkehr von der Google-Anmeldung */
(function(){ try{ var q=new URLSearchParams(location.search), m=q.get("seo"); if(!m) return; history.replaceState(null,"",location.pathname+location.hash); setTimeout(function(){ F.toast(m.replace(/^(ok|fehler):/,""),m.indexOf("ok:")!==0); ST=null; if(F.current==="seo") F.render(); },1200); }catch(e){} })();

F.view({id:"seo",label:"SEO",short:"SEO",icon:"seo",order:19,render:render,after:function(){ poll(); requestAnimationFrame(mitte); }});
/* Kennzahl im Karteninneren: Leiste sitzt mit Abstand in der Karte (vorher über der Grafik darunter), Hauptzahl in voller Farbe statt grau */
F.css('#seoMain{scroll-margin-top:calc(var(--top-h,56px) + 8px)}:root .view-seo .seo-k.hero>.v{color:var(--ink)!important}:root .view-seo .panel .seo-kpis>.seo-k{background:var(--sunk)!important}'+
  '@media (min-width:901px){:root .view-seo .panel .seo-kpis{padding:0;margin:4px 18px 14px}}'+
  '@media (max-width:700px){:root .view-seo .seo-tabs{margin:0 14px;padding-inline:0}:root .view-seo .seo-tabs button{height:40px;min-height:40px}.view-seo .seo-head{padding:14px 14px 10px;gap:12px}.view-seo .seo-ring.big{width:58px;height:58px;font-size:18px;--w:6px}.view-seo .seo-head .acts{width:100%}.view-seo .seo-head .acts .btn{flex:1 1 auto;justify-content:center;min-height:44px}'+
  '.view-seo .seo-need{min-height:54px;padding:8px 14px}.view-seo #seoMain .btn.sm{min-height:42px}.view-seo .seo-k.ring{padding:12px}.view-seo .seo-k.ring .l{font-size:12px;min-width:0;overflow-wrap:anywhere;hyphens:auto}}'+
  '@media (max-width:700px) and (hover:none),(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){.view-seo .seo-dom,.view-seo .seo-tools .link,.view-seo .seo-gacc .link,.view-seo .seo-mini{min-height:40px;align-items:center}.view-seo .link{display:inline-flex;align-items:center;min-height:36px}}');
/* iPhone Duo (Simon 28.12.2026): „Braucht dich“ zweispaltig, Website-Kopf in einer Zeile, alle Reiter sichtbar, Seitentabelle ohne seitliches Schieben */
F.duoCss('.view-seo .seo-h2{margin-bottom:6px}.view-seo #seoNeeds{margin-bottom:12px}.view-seo .seo-needs-l{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:var(--line)}.view-seo .seo-need{border-top:0;background:var(--panel);min-height:52px;padding:6px 12px;gap:10px}.view-seo .seo-need:last-child:nth-child(odd){grid-column:1/-1}.view-seo .seo-ti{width:34px;height:34px;border-radius:11px}.view-seo .seo-need-t b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.view-seo .seo-need-t span{font-size:12.5px}'+
  '.view-seo .seo-grid{grid-template-columns:212px minmax(0,1fr);gap:12px}.view-seo .seo-side{position:sticky;top:calc(var(--top-h) + 4px)}.view-seo .seo-list{max-height:calc(100dvh - var(--top-h) - 128px);padding:4px}.view-seo .seo-si{padding:7px 8px;gap:9px;min-height:52px}.view-seo .seo-si b{font-size:14px}.view-seo .seo-si span.d{font-size:12px}.view-seo .seo-tools{padding:6px 8px;gap:4px}.view-seo .seo-tools .btn{flex:1 1 auto;padding-inline:8px;justify-content:center}'+
  '.view-seo .seo-head{flex-wrap:nowrap;padding:10px 12px;gap:12px}.view-seo .seo-ring.big{width:52px;height:52px;font-size:17px;--w:5px}.view-seo .seo-head .ti{flex:1 1 0;gap:0}.view-seo .seo-head h2{font-size:17px}.view-seo .seo-head .ti .small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.view-seo .seo-head .acts{flex-wrap:nowrap;gap:6px}.view-seo .seo-head .acts .btn{padding-inline:11px}'+
  ':root .view-seo .seo-tabs{margin:0 10px;gap:4px;-webkit-mask-image:none;mask-image:none}:root .view-seo .seo-tabs button{padding:0 9px;font-size:12.5px;gap:0;height:40px;flex:1 0 auto;justify-content:center}.view-seo .seo-tabs button svg{display:none}'+
  ':root .view-seo .seo-kpis.top{margin-bottom:12px}:root .view-seo .seo-k{padding:9px 11px;gap:0}:root .view-seo .seo-k .v{font-size:21px}:root .view-seo .seo-k .l{font-size:12.5px}:root .view-seo .seo-k .s{text-wrap:pretty}.view-seo .seo-k.ring{gap:7px}.view-seo .seo-k.ring .l{font-size:12px;min-width:0;overflow-wrap:anywhere;hyphens:auto}.view-seo .panel .seo-kpis{margin-inline:12px!important}'+
  '.view-seo .seo-pgt{table-layout:fixed}.view-seo .seo-pgt th,.view-seo .seo-pgt td{padding-inline:6px}.view-seo .seo-pgt th{font-size:12px;letter-spacing:0;text-transform:none}.view-seo .seo-pgt th:nth-child(2){width:46px}.view-seo .seo-pgt th:nth-child(3){width:52px}.view-seo .seo-pgt th:nth-child(4){width:32px}.view-seo .seo-pgt th:nth-child(5){width:50px}.view-seo .seo-pgt th:nth-child(6){width:62px}.view-seo .seo-pgt th:nth-child(7){width:122px}.view-seo .seo-pgt .u{max-width:100%}.view-seo .seo-pgt td:last-child .btn{white-space:normal;font-size:12px;padding:4px 8px;line-height:1.2}.view-seo .seo-sug{margin:0 8px 8px;padding:12px}.view-seo .seo-sug .row{grid-template-columns:88px minmax(0,1fr) auto}');
})();
