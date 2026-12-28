/* Ansicht "Plattformen": Überblick, kochdu, Kantineur, Blitzdings, VALUERO, Skikaiser (eigene Datei skikaiser.js), Hüttengaudi (huettengaudi.js).
   Verrechnen läuft über die gemeinsamen Flows: Rechnung via F.openInvoice (pre.after: billing / kochduSettle),
   Rückgängig über /admin/api/kochdu-settle bzw. /admin/api/billing {op:"unbill"}. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, eur=F.eur, eur0=F.eur0, de=F.de, deShort=F.deShort;

var TABS=[["ueb","Überblick"],["kochdu","kochdu"],["kantineur","Kantineur"],["blitz","Blitzdings"],["valuero","VALUERO"],["ski","Skikaiser"],["druck","Druckshop"]];   /* Druckshop statt Hüttengaudi (Simon 12.11.2026) */
F.UI.plat=F.UI.plat||F.ls("fsc_plat_tab")||"ueb";
if(!TABS.some(function(t){return t[0]===F.UI.plat;})) F.UI.plat="ueb";
F.UI.platOpen=F.UI.platOpen||{};          // VALUERO: aufgeklappte Monatsaufstellungen
var BILL=null;                              // /admin/api/billing (Rechnungs-Historie je Schlüssel)
/* Druckshop: Bestellungen aus /admin/api/print/state (einmal je 5 Min.) – Umsatz brutto, Marge, Anzahl im Jahr; Rechnungen zählen im Gesamtumsatz (Finanzen) ohnehin mit */
var PRS=null, PRS_AT=0, PRS_BUSY=false, PR_OK={paid:1,invoice_requested:1,ordered:1,in_production:1,shipped:1,delivered:1,problem:1};
function loadPrint(){ if(PRS_BUSY||(PRS&&Date.now()-PRS_AT<300000)) return Promise.resolve(PRS); PRS_BUSY=true;
  return F.api("/admin/api/print/state").then(function(j){ PRS_BUSY=false; if(j&&j.ok){ PRS=j.orders||[]; PRS_AT=Date.now(); } return PRS; }).catch(function(){ PRS_BUSY=false; return PRS; }); }
function prStats(){ if(!PRS) return null; var y=String(F.D.year), m=new Date().toISOString().slice(0,7), l=PRS.filter(function(o){ return PR_OK[o.status]&&String(o.createdAt||"").slice(0,4)===y; });
  var sum=function(a,k){ return a.reduce(function(s,o){ return s+(+o[k]||0); },0); }, lm=l.filter(function(o){ return String(o.createdAt||"").slice(0,7)===m; });
  var open=PRS.filter(function(o){ return o.status==="invoice_requested"||(o.status==="pending_payment"&&o.payment!=="mollie"); });
  return { n:l.length, gross:sum(l,"gross"), net:sum(l,"net"), margin:sum(l,"margin"), mN:lm.length, mGross:sum(lm,"gross"), mMargin:sum(lm,"margin"), open:sum(open,"gross"), last:PRS.slice().sort(function(a,b){ return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0,8), all:l }; }
F.prStats=prStats; F.loadPrint=loadPrint;   /* auch für die Finanzen-Übersicht (zfin.js) */
function vDruck(){ var st=prStats(); if(!st) return F.nk.empty("printer","Druckshop-Zahlen werden geladen …","Einen Moment – die Bestellungen kommen gleich.","glow");
  var by={}, mo={}; st.all.forEach(function(o){ var k=o.product||o.title||"Sonstiges", m=String(o.createdAt||"").slice(0,7), x=mo[m]=mo[m]||{n:0,g:0,m:0}; by[k]=(by[k]||0)+(+o.gross||0); x.n++; x.g+=+o.gross||0; x.m+=+o.margin||0; });
  var names=Object.keys(by).sort(function(a,b){ return by[b]-by[a]; }), open=!!F.UI.platOpen.drprod, top=names.slice(0,open?30:6), cur=String(F.D.today||"").slice(0,7);
  var mN=function(m){ var d=new Date(m+"-15T12:00:00"); return isNaN(d)?m:d.toLocaleDateString("de-AT",{month:"long"}); };
  return plTop([{k:"Umsatz "+F.D.year,v:eur0(st.gross),s:num(st.n)+" Bestellungen"},{k:"Davon bleibt dir",v:eur0(st.margin),s:"Marge nach Einkauf"},{k:"Dieser Monat",v:eur0(st.mGross),s:num(st.mN)+" Bestellungen · Marge "+eur0(st.mMargin)}].concat(st.open>0.005?[{k:"Noch offen",v:eur0(st.open),s:"auf Rechnung",cls:"w"}]:[]))+
    sec("Letzte Bestellungen",'<button class="btn sm" data-go="print">Alle Bestellungen</button>',st.last.length?'<ul class="pw pf">'+st.last.map(function(o){ var act=F.actions.prord&&o.id?'button type="button" data-act="prord:'+esc(o.id)+'"':'div';
      return '<li><'+act+' class="pf-m o"><span class="pw-t"><b>'+esc(o.customer||o.nr||"Bestellung")+'</b><span>'+esc(o.product||o.nr||"")+'</span></span><span class="pf-s '+(PR_TONE[o.status]||"")+'">'+esc(o.statusText||o.status)+'</span><b class="pf-v num money">'+eur(o.gross)+'</b></'+(act.slice(0,3)==="div"?"div":"button")+'></li>'; }).join("")+'</ul>'
      :F.nk.empty("box","Noch keine Bestellungen","Sobald im Shop bestellt wird, steht es hier.","glow").replace('class="nk-empty"','class="nk-empty flat"'))+
    (Object.keys(mo).length?sec("Monat für Monat",'<span class="muted">Umsatz, der kräftige Teil ist deine Marge</span>',hbars(Object.keys(mo).sort().reverse().map(function(m){ var x=mo[m], g=Math.max(0,x.m); return {label:mN(m)+(m===cur?" (läuft noch)":""),right:'<span class="money">'+eur0(x.g)+'</span> · Marge <span class="money">'+eur0(x.m)+'</span> · '+num(x.n)+(x.n===1?" Bestellung":" Bestellungen"),parts:[[g,"d","Marge "+eur(x.m)],[Math.max(0,x.g-g),"e","Umsatz "+eur(x.g)]]}; }))):'')+
    (top.length?sec("Was am meisten bringt",'<span class="muted">Umsatz '+esc(F.D.year)+'</span>',hbars(top.map(function(k){ return {label:k,right:'<span class="money">'+eur0(by[k])+'</span>',parts:[[by[k],"d",eur(by[k])]]}; }))+(names.length>6?'<div class="pf-more"><button type="button" class="link" data-act="plvtog:drprod">'+(open?"Weniger zeigen":"Mehr Produkte zeigen")+'</button></div>':'')):''); }
var BUSY={};                                // laufende Aktionen (Doppelklick-Schutz)
var PR_TONE={delivered:"ok",shipped:"ok",paid:"ok",problem:"bad",rejected:"bad",payment_failed:"bad",pending_payment:"warn",invoice_requested:"warn"};   /* Status-Pillen Druckshop-Bestellungen (neues Design) */

F.css(
'.pl-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}'+
'.pl-card{padding:16px 18px;display:grid;gap:8px;align-content:start;text-align:left;font:inherit;color:inherit;cursor:pointer;min-width:0}'+
'.pl-card:hover{border-color:var(--ink-3)}'+
'.pl-card .pl-t{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 8px;min-width:0}'+
'.pl-card .pl-t .muted{text-align:right;text-wrap:balance}'+
'.pl-card h3{font-size:17px;min-width:0;overflow-wrap:anywhere}'+
'.pl-fig{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;font-size:13.5px;margin:0;padding-top:8px;border-top:1px solid var(--line)}'+
'.pl-fig dt{color:var(--ink-2);min-width:0}.pl-fig dd{margin:0;text-align:right;font-family:var(--f-mono);font-variant-numeric:tabular-nums;white-space:nowrap}'+
'.pl-bars{display:grid;gap:14px;padding:16px 18px}'+
'.pl-bar .pl-bl{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;margin-bottom:5px;flex-wrap:wrap}'+
'.pl-bar .pl-bl b{font-weight:600}'+
'.pl-track{display:flex;height:12px;border-radius:99px;background:var(--sunk);overflow:hidden}'+
'.pl-track i{display:block;height:100%}'+
'.pl-track .a{background:var(--ok)} .pl-track .b{background:var(--warn)} .pl-track .c{background:var(--info)} .pl-track .d{background:var(--glow)} .pl-track .e{background:color-mix(in srgb,var(--glow) 30%,transparent)}'+
'.pl-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--ink-2)}'+
'.pl-leg span::before{content:"";display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px;vertical-align:0;background:var(--c)}'+
'.pl-quote{padding:14px 18px;display:grid;gap:8px}'+
'.pl-quote .row-between{font-size:13.5px}'+
'.pl-quote .bar i{background:var(--ok)}'+
'.pl-sub .count{margin-left:6px}'+
'.pl-head-r{align-items:center}'+
'.pl-tbl td.r,.pl-tbl th.r{text-align:right}'+
'.pl-tbl .invs{align-items:flex-start}'+
'.pl-tbl tfoot td{font-weight:700;border-top:1px solid var(--line);background:var(--sunk)}'+
'.pl-acts{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}'+
'.pl-donut{display:grid;grid-template-columns:150px minmax(0,1fr);gap:18px;align-items:center;padding:16px 18px}'+
'.pl-donut svg{width:150px;height:150px;display:block}'+
'.pl-donut ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;font-size:13.5px}'+
'.pl-donut li{display:grid;grid-template-columns:12px max-content minmax(0,1fr);gap:8px;align-items:center}.pl-donut li .num{text-align:right}'+
'.pl-donut li i{width:10px;height:10px;border-radius:3px;background:var(--c)}'+
'.pl-bk{display:grid;grid-template-columns:58px minmax(0,1fr) auto;gap:14px;align-items:start;padding:14px 18px;border-bottom:1px solid var(--line)}'+
'.pl-bk:last-child{border-bottom:0}'+
'.pl-date{border:1px solid var(--line);border-radius:10px;text-align:center;padding:6px 0;background:var(--sunk)}'+
'.pl-date b{display:block;font-family:var(--f-display);font-size:22px;line-height:1}'+
'.pl-date span{font-size:11.5px;color:var(--ink-3);text-transform:uppercase;letter-spacing:.05em}'+
'.pl-bk .pl-meta{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13px;color:var(--ink-2);margin-top:4px}'+
'.pl-bk .pl-right{display:grid;gap:6px;justify-items:end}'+
'.pl-bk .pl-amt{font-family:var(--f-mono);font-weight:700;font-size:15px}'+
'.pl-obj{border-bottom:1px solid var(--line)}'+
'.pl-obj:last-child{border-bottom:0}'+
'.pl-objh{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:14px 18px}'+
'.pl-objh .pl-tog{border:0;background:none;font:inherit;color:inherit;text-align:left;padding:0;display:grid;gap:4px;min-width:0;cursor:pointer}'+
'.pl-objh .pl-tog h3{font-size:16px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}'+
'.pl-chev{display:inline-block;transition:transform .15s;color:var(--ink-3)}'+
'.pl-chev.on{transform:rotate(90deg)}'+'@media (prefers-reduced-motion:reduce){.pl-chev{transition:none}}'+
'.pl-refund{margin:0 18px 12px;padding:10px 12px;border-radius:10px;background:var(--bad-soft);color:var(--bad);font-size:13.5px}'+
'.pl-block{margin:0 18px 12px;padding:10px 12px;border-radius:10px;background:var(--warn-soft);color:var(--ink);font-size:13.5px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between}'+
'.pl-notes{margin:0 18px 12px;padding:0 0 0 18px;font-size:13px;color:var(--ink-2)}.pl-notes li{margin:2px 0}'+
'.pl-months{padding:0 18px 14px}'+
'.pl-months table{border:1px solid var(--line);border-radius:10px;overflow:hidden}'+
'.pl-note{font-size:12.5px;color:var(--ink-3)}'+
'body.priv .kpi.pl-nopriv .v{filter:none}'+
/* Kennzahlen: Beschriftung ausgewogen, Zahl bricht nicht aus der Kachel, Zusatz leise */
'.view-plat .kpi{min-width:0}.view-plat .kpi .k{text-wrap:balance}.view-plat .kpi .v{line-height:1.15}.view-plat .kpi .s{font-weight:500;color:var(--ink-3);text-wrap:pretty}'+
/* Kacheln in einem Panel (z. B. App-Statistiken) sind verschachtelt: kein zweiter Panel-Grund */
'@media (min-width:901px){.view-plat .panel .kpi.panel{background:transparent;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}}'+
'.pl-fig:empty{display:none}'+
/* Prüfpunkte (Plattform-Audit): je Zeile Stufe, Text, Aktionen */
'.pl-checks{display:grid}'+
'.pl-ck{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:6px 12px;align-items:center;padding:11px 18px;border-bottom:1px solid var(--line);font-size:13.5px}'+
'.pl-ck:last-child{border-bottom:0}.pl-ck .pl-ckt{min-width:0;overflow-wrap:anywhere;text-wrap:pretty}'+
'.pl-ck.bad{background:var(--bad-soft)}'+
'@media (max-width:900px){'+
  '.pl-cards{grid-template-columns:minmax(0,1fr)}'+
  '.pl-tbl thead{display:none}'+
  '.pl-tbl tr{display:block;border-bottom:1px solid var(--line);padding:8px 0}'+
  '.pl-tbl tbody tr:last-child{border-bottom:0}'+
  '.pl-tbl td{display:flex;justify-content:space-between;gap:12px;border:0;padding:4px 16px;text-align:right}'+
  '.pl-tbl td:first-child{text-align:left}'+
  '.pl-tbl td[data-l]::before{content:attr(data-l);color:var(--ink-3);font:400 12.5px var(--f-body);letter-spacing:0;text-align:left;flex:none}'+
  '.pl-tbl td:empty{display:none}'+
  '.pl-tbl td.pl-a{justify-content:flex-end}'+
  '.pl-tbl tfoot tr{display:block}'+
  '.pl-donut{grid-template-columns:minmax(0,1fr);justify-items:center}'+
  '.pl-donut ul{width:100%}'+
  '.pl-bk{grid-template-columns:50px minmax(0,1fr)}'+
  '.pl-bk .pl-right{grid-column:1/-1;justify-items:stretch;grid-template-columns:auto 1fr;align-items:center}'+
  '.pl-bk .pl-right .pl-acts{grid-column:1/-1;justify-content:flex-start}'+
  '.pl-objh{grid-template-columns:minmax(0,1fr)}'+
  '.pl-objh .pl-acts{justify-content:flex-start}'+
  '.pl-ck{grid-template-columns:minmax(0,1fr)}.pl-ck .pl-acts{justify-content:flex-start}'+
'}'
);

/* ---------- Hilfen ---------- */
function c2e(v){ return (+v||0)/100; }
function money(v,cls){ return '<span class="money num'+(cls?" "+cls:"")+'">'+eur(v)+'</span>'; }
function P(){ return (F.D&&F.D.platforms)||{}; }
function item(key){ return ((F.D&&F.D.abgleich&&F.D.abgleich.items)||[]).find(function(x){return x.key===key;})||null; }
function items(src){ return ((F.D&&F.D.abgleich&&F.D.abgleich.items)||[]).filter(function(x){return x.src===src;}); }
function billRecs(key){ return (BILL&&BILL.invoices&&BILL.invoices[key])||[]; }
function vaYear(x){ return x&&x.invoicedYear!=null?(+x.invoicedYear||0):((x&&+x.invoiced)||0); }   /* VALUERO „Verrechnet <Jahr>“: nur Rechnungen dieses Jahres, ohne Stornos (alter Server: invoiced) */
function stamp(iso){ return iso?'Stand '+new Date(iso).toLocaleString("de-AT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):""; }
F.icons.external=F.icons.external||'<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>';
function ext(url,label){ return '<a class="btn" href="'+esc(url)+'" target="_blank" rel="noopener" title="'+esc(label)+' in neuem Tab öffnen">'+esc(label)+F.svg("external")+'</a>'; }
function okRes(j){ return j&&!j.error&&j.ok!==false; }
function num(n){ return (+n||0).toLocaleString("de-AT"); }
function kpi(k,v,s,opts){ opts=opts||{}; var tag=opts.act?'button':'div';
  return '<'+tag+' class="panel kpi'+(opts.cls?" "+opts.cls:"")+'"'+(opts.act?' data-act="'+opts.act+'"':'')+'><span class="k">'+k+'</span><span class="v num'+(opts.vcls?" "+opts.vcls:"")+'">'+v+'</span>'+(opts.prog!=null?'<u class="pl-prog" aria-hidden="true"><s style="width:'+Math.max(0,Math.min(100,+opts.prog||0)).toFixed(1)+'%"></s></u>':'')+(s?'<span class="s">'+s+'</span>':'')+'</'+tag+'>'; }
F.platKpi=kpi;
/* Einzelseiten (Simon 22.12.2026 „auch die einzelnen Plattformseiten“): überall gleich – eine Zeile Kennzahlen, darunter was dich braucht, dann EINE Liste
   (Zeile antippen = Einzelheiten). Keine Zahl steht zweimal auf der Seite. */
function plTop(l){ return '<div class="pw-sum pf-top">'+l.filter(Boolean).map(function(x){ var t=x.act?'button type="button" data-act="'+x.act+'"':'div';
  return '<'+t+'><span>'+esc(x.k)+'</span><b class="num'+(/€/.test(x.v)?" money":"")+(x.cls?" "+x.cls:"")+'">'+x.v+'</b>'+(x.s?'<i>'+x.s+'</i>':'')+'</'+(x.act?"button":"div")+'>'; }).join("")+'</div>'; }
F.platTop=plTop;
function chev(on){ return '<span class="pl-chev'+(on?" on":"")+'" aria-hidden="true">›</span>'; }
function facts(l){ return '<dl class="pf-d">'+l.filter(function(x){ return x&&x[1]; }).map(function(x){ return '<div><dt>'+x[0]+'</dt><dd>'+x[1]+'</dd></div>'; }).join("")+'</dl>'; }
function fold(id,title,sub,body){ var on=!!F.UI.platOpen[id]; return '<section class="panel pf-fold"><button type="button" data-act="plvtog:'+id+'" aria-expanded="'+on+'"><b>'+title+'</b><span>'+(sub||"")+'</span>'+chev(on)+'</button>'+(on?body:'')+'</section>'; }
function sevTag(l){ if(!l) return ""; var m={bezahlt:"ok",offen:"warn",ueberfaellig:"bad",entwurf:"grey",fehlt:"bad",manuell:"grey",alt:"grey",neu:"info",sonst:"grey",storniert:"grey"}; return '<span class="tag '+(m[l.state]||"grey")+'">'+esc(l.label||"")+'</span>'; }
function invLine(l){
  if(!l) return '<span class="muted">noch nie</span>';
  /* Rechnung öffnet das Rechnungsdetail (Finanzen) – ohne Finanzen-Modul das PDF. <a>, weil invLine auch in Knöpfen steht (kein Knopf im Knopf) */
  var nr=l.id&&F.actions.fin?'<a href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(l.id)+'" data-act="fin:invd:'+esc(l.id)+'" title="Rechnung öffnen">'+esc(l.nr||"Entwurf")+'</a>'
    :l.id?'<a href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(l.id)+'" target="_blank" rel="noopener" data-docview data-doctitle="Rechnung '+esc(l.nr||"Entwurf")+'">'+esc(l.nr||"Entwurf")+'</a>':esc(l.nr||"ohne Rechnung");
  return '<span>'+nr+' · '+deShort(l.date)+' · '+money(l.gross)+' '+sevTag(l)+'</span>';
}
/* Waagrechte Balken (HTML, damit am Handy lesbar): rows=[{label,parts:[[wert,cls,titel]],right}] */
function hbars(rows,legend){
  var mx=Math.max.apply(null,rows.map(function(r){ return r.parts.reduce(function(a,p){return a+(+p[0]||0);},0); }).concat([0.01]));
  return '<div class="pl-bars">'+(legend?'<div class="pl-leg">'+legend.map(function(l){ return '<span style="--c:var(--'+l[1]+')">'+esc(l[0])+'</span>'; }).join("")+'</div>':'')+
    rows.map(function(r){ return '<div class="pl-bar"><div class="pl-bl"><b>'+esc(r.label)+'</b><span class="muted">'+(r.right||"")+'</span></div><div class="pl-track" role="img" aria-label="'+esc(r.label)+'">'+
      r.parts.map(function(p){ var w=Math.max(0,(+p[0]||0)/mx*100); return w>0?'<i class="'+p[1]+'" style="width:'+w.toFixed(2)+'%" title="'+esc(p[2]||"")+'"></i>':''; }).join("")+'</div></div>'; }).join("")+'</div>';
}
/* Ring-Diagramm: segs=[[label,wert,tokenName,anzeige]] */
function donut(segs,center){
  var tot=segs.reduce(function(a,s){return a+(+s[1]||0);},0), R=52, C=2*Math.PI*R, off=0, g="";
  g+='<circle cx="70" cy="70" r="'+R+'" fill="none" stroke="var(--sunk)" stroke-width="18"/>';
  if(tot>0) segs.forEach(function(s){ var v=+s[1]||0; if(v<=0) return; var len=v/tot*C;
    g+='<circle cx="70" cy="70" r="'+R+'" fill="none" stroke="var(--'+s[2]+')" stroke-width="18" stroke-dasharray="'+len.toFixed(2)+' '+(C-len).toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'" transform="rotate(-90 70 70)"><title>'+esc(s[0])+'</title></circle>'; off+=len; });
  g+='<text x="70" y="75" text-anchor="middle" font-size="16" font-weight="700" fill="var(--ink)" font-family="ui-monospace,monospace">'+esc(center!=null?center:"")+'</text>';
  return '<div class="pl-donut"><svg viewBox="0 0 140 140" role="img" aria-label="'+esc(segs.map(function(s){return s[0];}).join(", "))+'">'+g+'</svg><ul>'+
    segs.map(function(s){ return '<li style="--c:var(--'+s[2]+')"><i></i><span>'+esc(s[0])+'</span><span class="num">'+(s[3]!=null?s[3]:esc(s[1]))+'</span></li>'; }).join("")+'</ul></div>';
}
F.platHbars=hbars; F.platDonut=donut;
function sec(title,right,body){ return '<section class="panel"><div class="panel-h"><h2>'+title+'</h2>'+(right||"")+'</div>'+body+'</section>'; }
/* Prüfpunkte: rows=[{lvl:"bad"|"warn"|"info",tag,text,inv (Rechnung öffnen),acts (HTML)}] – rot = Achtung, nie automatisch gebucht */
var CK_TAG={bad:"Achtung",warn:"Prüfen",info:"Hinweis"}, CK_ORD={bad:0,warn:1,info:2};
function checkRows(rows){ return rows.slice().sort(function(a,b){ return (CK_ORD[a.lvl]||2)-(CK_ORD[b.lvl]||2); }); }
function checkList(rows){
  return '<div class="pl-checks">'+checkRows(rows).map(function(r){ var l=CK_TAG[r.lvl]?r.lvl:"info";
    return '<div class="pl-ck '+l+'"><span class="tag '+l+'">'+esc(r.tag||CK_TAG[l])+'</span><span class="pl-ckt">'+esc(r.text||"")+'</span><span class="pl-acts">'+
      (r.inv&&F.actions.fin?'<button class="btn" data-act="fin:invd:'+esc(r.inv)+'">Rechnung öffnen</button>':'')+(r.acts||"")+'</span></div>'; }).join("")+'</div>';
}
function checkSec(title,rows){ if(!rows.length) return ""; var bad=rows.filter(function(r){ return r.lvl==="bad"; }).length;
  return sec(title,'<span class="tag '+(bad?"bad":"warn")+'">'+rows.length+(bad?" · "+bad+" dringend":"")+'</span>',checkList(rows)); }
function mmOf(m){ return String(m||"").split("-").reverse().join("/"); }

/* ---------- Billing-Historie (für Rückgängig & Blitzdings-Rechnungen) ---------- */
function loadBill(){ return F.api("/admin/api/billing").then(function(b){ if(b&&b.invoices){ BILL=b; } return BILL; }).catch(function(){ return BILL; }); }
/* nur auf „Plattformen“ bei jedem Laden; sonst höchstens alle 10 min (Simon 16.11.2026) */
var billAt=0;
F.onData(function(){ if(F.current!=="plat"&&BILL&&Date.now()-billAt<600000) return; billAt=Date.now(); loadBill().then(function(){ if(F.current==="plat") F.renderSoon(); }); });

/* ---------- Ausstehende Änderungen ----------
   Der Server puffert Plattform-Daten bis zu 25 s. Damit eine gerade gespeicherte Änderung (verrechnet, bezahlt …)
   nach dem Neuladen nicht kurz wieder "zurückspringt", wird sie bis zu 45 s lokal über die Serverdaten gelegt. */
var PEND=[];
function pend(kind,id,val){ PEND=PEND.filter(function(x){ return !(x.kind===kind&&x.id===String(id)); }); PEND.push({kind:kind,id:String(id),val:val,exp:Date.now()+45000}); applyPend(F.D); }
function applyPend(d){
  if(!d||!d.platforms) return; var now=Date.now(); PEND=PEND.filter(function(x){ return x.exp>now; });
  PEND.forEach(function(x){
    if(x.kind==="kochdu"&&d.platforms.kochdu){ var ko=d.platforms.kochdu, r=(ko.restaurants||[]).find(function(y){return String(y.id)===x.id;}); if(!r) return; var t=ko.totals=ko.totals||{};
      if(x.val==="settle"&&+r.barOpenCents>0){ var o=+r.barOpenCents; r.barSettledCents=(+r.barSettledCents||0)+o; r.barOpenCents=0; r.lastSettledAt=new Date().toISOString(); t.barOpenCents=Math.max(0,(+t.barOpenCents||0)-o); t.barSettledCents=(+t.barSettledCents||0)+o;
        var it=(d.abgleich.items||[]).find(function(y){return y.key==="kochdu:"+x.id;}); if(it){ it.unbilled=0; it.action=null; } }
      if(x.val==="unsettle"&&+r.barSettledCents>0){ var sc=+r.barSettledCents; r.barOpenCents=(+r.barOpenCents||0)+sc; r.barSettledCents=0; t.barOpenCents=(+t.barOpenCents||0)+sc; t.barSettledCents=Math.max(0,(+t.barSettledCents||0)-sc); } }
    if(x.kind==="blitz"&&d.platforms.blitzdings){ var b=(d.platforms.blitzdings.upcoming||[]).find(function(y){return String(y.id)===x.id;}); if(b) bzApply(b,x.val,d); }
  });
}
F.onData(applyPend);

/* ---------- "Neue Buchungen seit dem letzten Besuch" (gleiche Basis wie im klassischen Dashboard) ---------- */
var SEENK="fsc_seen_counts_v1";
function curCounts(){
  var p=P(), ko=p.kochdu, bz=p.blitzdings, va=p.valuero, out={};
  if(ko){ var t=ko.totals||{}; var bo=t.barOrders, oo=t.onlineOrders;
    if(bo==null&&oo==null){ bo=0; oo=0; (ko.restaurants||[]).forEach(function(r){ bo+=+r.barOrders||0; oo+=+r.onlineOrders||0; }); }
    out.kochdu=(+bo||0)+(+oo||0); }
  if(bz){ var bk=bz.bookings||{}; out.blitz=(bk.paidCount!=null||bk.openCount!=null)?(+bk.paidCount||0)+(+bk.openCount||0):(+bk.total||0); }
  if(va){ var vb=0; (va.objects||[]).forEach(function(o){ vb+=+o.feeBookings||0; }); out.valuero=vb; }
  return out;
}
function seenFresh(){ return String(F.D&&F.D.year)===String(new Date().getFullYear()); }  // Basis nur im laufenden Jahr pflegen
F.platNewCounts=function(){ return newCounts(); };   /* Menü „Plattformen“: Zähler je Plattform */
function newCounts(){
  if(!F.D||!seenFresh()) return {};
  var seen=F.ls(SEENK)||{}, cur=curCounts(), ch=false, out={};
  Object.keys(cur).forEach(function(k){ if(seen[k]==null){ seen[k]=cur[k]; ch=true; } out[k]=Math.max(0,cur[k]-(+seen[k]||0)); });
  if(ch) F.ls(SEENK,seen);
  return out;
}
function clearSeen(k){
  if(!F.D||!seenFresh()) return false;
  var seen=F.ls(SEENK)||{}, cur=curCounts(); if(cur[k]==null||seen[k]===cur[k]) return false;
  seen[k]=cur[k]; F.ls(SEENK,seen); return true;
}
var TAB2SEEN={kochdu:"kochdu",blitz:"blitz",valuero:"valuero"};

/* ---------- Kennzahlen je Plattform (Überblick) ---------- */
function fscRevenue(){
  if(!BILL||!BILL.invoices) return null;
  var yr=String(F.D.year), byId={}, r={paid:0,open:0};
  ((F.D.sev&&F.D.sev.invoices)||[]).forEach(function(i){ byId[i.id]=i; });
  Object.keys(BILL.invoices).forEach(function(k){ if(k.indexOf("site:")!==0) return;
    (BILL.invoices[k]||[]).forEach(function(inv){ if(String(inv.date||"").slice(0,4)!==yr) return; var x=byId[inv.id];
      if(x&&(x.cancelled||x.type==="SR")) return;   /* storniert: weder bezahlt noch offen */
      if(x){ if(x.status===100||x.status===50){ r.open+=+inv.gross||0; return; } r.paid+=+x.paid||(x.status===1000?+x.gross||0:0); r.open+=+x.open||0; }
      else r.open+=+inv.gross||0; }); });
  return r;
}
function sums(){
  var p=P(), out=[];
  /* kochdu: bezahlt = verlinkte Monatsrechnungen laut Buchhaltung + Online-Provision (behält Mollie ein); offen = Rechnungen offen + Rückstand + laufender Monat (KO-12/X4) */
  if(p.kochdu){ var t=p.kochdu.totals||{}, ki=items("kochdu"), kn=ki.length&&ki.some(function(x){ return x.pendingAuto!=null; });
    out.push({id:"kochdu",label:"kochdu",paid:kn?ki.reduce(function(a,x){ return a+(+x.paid||0); },0)+c2e(t.onlineProvisionCents):c2e(t.barSettledCents)+c2e(t.onlineProvisionCents),open:kn?ki.reduce(function(a,x){ return a+(+x.open||0)+(+x.unbilled||0)+(+x.pendingAuto||0); },0):c2e(t.barOpenCents),note:"Bar per Monatsrechnung + Online-Provision"}); }
  if(p.kantineur) out.push({id:"kantineur",label:"Kantineur",paid:c2e(p.kantineur.revenueGrossCents),open:0,note:"Abos laufen automatisch"});
  if(p.blitzdings){ var r=p.blitzdings.revenue||{}; out.push({id:"blitz",label:"Blitzdings",paid:c2e(r.paidCents),open:c2e(r.openCents),note:"laut Blitzdings"}); }
  if(p.valuero){ var v=items("valuero"); out.push({id:"valuero",label:"VALUERO",paid:v.reduce(function(a,x){return a+vaYear(x);},0),open:v.reduce(function(a,x){return a+(+x.unbilled||0);},0),refund:v.reduce(function(a,x){return a+(+x.refund||0);},0),note:"verrechnet "+F.D.year}); }
  var ski=F.D.skikaiser; if(ski&&ski.configured&&ski.totals) out.push({id:"ski",label:"Skikaiser",paid:c2e(ski.totals.proceedsCents),open:0,note:"Erlös nach Store-Gebühr"});
  var ps=prStats(); if(ps) out.push({id:"druck",label:"Druckshop",paid:ps.gross,open:ps.open,note:"Bestellungen brutto"});
  return out;
}

/* „Braucht dich“ im Überblick (neues Design, Simon 03.12.2026): nur echte offene Punkte aus vorhandenen Daten –
   Prüfpunkte der Plattformen (dieselben wie im jeweiligen Reiter unter „Zur Prüfung“), vergangene Blitzdings-Buchungen ohne Rechnung,
   fällige/zu erstattende VALUERO-Gebühren, gesperrte Objekte, fehlende Verbindungen und offene Skikaiser-Einträge. Je Eintrag ein Klick zum Reiter. */
var PL_IC={kochdu:"truck",kantineur:"wallet",blitz:"zap",valuero:"building",ski:"snow",druck:"printer",hg:"snow"};
function platIssues(){
  var p=P(), out=[], per={}, t=(F.D&&F.D.today)||"";
  var add=function(id,tone,icon,tt,sub,n){ out.push({tone:tone,icon:icon,t:tt,sub:sub,act:"pltab:"+id}); if(n){ per[id]=(per[id]||0)+n; if(tone==="bad") per[id+"Bad"]=1; } };
  var ck=function(id,name,fn){ var rows=[]; try{ rows=fn()||[]; }catch(e){ rows=[]; } var b=0,w=0; rows.forEach(function(r){ if(r.lvl==="bad") b++; else if(r.lvl==="warn") w++; });
    if(b+w) add(id,b?"bad":"warn",b?"alertCircle":"check",esc(name)+": "+(b+w)+(b+w===1?" Punkt":" Punkte")+" zur Prüfung",(b?b+" dringend":"")+(b&&w?" · ":"")+(w?w+" prüfen":""),b+w); };
  var off=function(id,name){ add(id,"bad","plug","Keine Verbindung zu "+name,"Statistik antwortet nicht – Zugangsdaten in Railway prüfen",1); };
  if(p.kochdu) ck("kochdu","kochdu",function(){ return koChecks(p.kochdu); }); else off("kochdu","kochdu");
  if(p.kantineur) ck("kantineur","Kantineur",function(){ return kaChecks(p.kantineur); }); else off("kantineur","Kantineur");
  ck("blitz","Blitzdings",function(){ return bzChecks(p.blitzdings||null); }); if(!p.blitzdings) off("blitz","Blitzdings");
  var past=items("blitzdings").filter(function(x){ return (+x.unbilled||0)>0.005&&x.date&&x.date<t; });
  if(past.length) add("blitz","warn","euro",past.length+(past.length===1?" Blitzdings-Buchung":" Blitzdings-Buchungen")+" ohne Rechnung",eur(past.reduce(function(a,x){ return a+(+x.unbilled||0); },0))+" · vergangen, noch nicht verrechnet",past.length);
  if(p.valuero){ var va=items("valuero"), vo=va.reduce(function(a,x){ return a+(+x.unbilled||0); },0), vr=va.reduce(function(a,x){ return a+(+x.refund||0); },0), bl=va.filter(function(x){ return x.blocked; });
    if(vr>0.005) add("valuero","bad","alertCircle","VALUERO: zu viel verrechnet",eur(vr)+" · Gutschrift prüfen",1);
    if(vo>0.005) add("valuero","warn","euro","VALUERO: Gebühren fällig",eur(vo)+" verrechnen",1);
    if(bl.length) add("valuero","warn","lock","VALUERO: Abrechnung gesperrt",bl.map(function(x){ return esc(x.name||x.key); }).join(", "),bl.length);
  } else off("valuero","VALUERO");
  var ski=F.D&&F.D.skikaiser;
  if(ski&&ski.configured&&(ski.error||!ski.totals)) add("ski","warn","plug","Skikaiser liefert gerade keine Daten","Statistik prüfen",1);
  else { var so=F.skikaiserOffen?F.skikaiserOffen():0; if(so) add("ski","glow","message","Skikaiser: "+so+" zu erledigen","Feedback, neue Spielernamen und Abstürze",so); }
  var ord={bad:0,warn:1,glow:2}; out.sort(function(a,b){ return (ord[a.tone]||0)-(ord[b.tone]||0); });
  return {needs:out,per:per};
}

/* ---------- Überblick ---------- */
function vUeb(){
  var p=P(), s=sums(), fsc=fscRevenue(), nc=newCounts();
  var paidAll=s.reduce(function(a,x){return a+x.paid;},0)+(fsc?fsc.paid:0), openAll=s.reduce(function(a,x){return a+x.open;},0)+(fsc?fsc.open:0);
  var refund=(s.find(function(x){return x.id==="valuero";})||{}).refund||0;
  var ka=p.kantineur, ski=F.D.skikaiser, ps=prStats(), iss=platIssues();
  /* Simon 21.12.2026 („intuitiver“): EINE Zeile je Plattform statt Karten + Balken mit denselben Zahlen – größte Einnahmen zuerst, ein Satz was gerade los ist,
     Betrag mit Balken, daneben was offen ist (und ob du etwas tun musst). Ohne Einnahmen: klein darunter. */
  var ko=p.kochdu, bz=p.blitzdings, by=function(id){ return s.find(function(x){ return x.id===id; }); }, today=F.D.today;
  var dS=function(d){ return new Date(d+"T12:00:00").toLocaleDateString("de-AT",{weekday:"short",day:"numeric",month:"numeric"}); }, pl=function(n,a,b){ return num(n)+" "+(+n===1?a:b); };
  var up=((bz&&bz.upcoming)||[]).filter(function(b){ return String(b.eventDate||"").slice(0,10)>=today; }).sort(function(a,b){ return String(a.eventDate).localeCompare(String(b.eventDate)); });
  /* unbezahlte bestätigte Termine der nächsten 30 Tage gehören zu „Braucht dich“ */
  var lim=new Date(today+"T12:00:00"); lim.setDate(lim.getDate()+30); lim=F.ymd(lim);
  up.filter(function(b){ return b.paymentStatus==="UNPAID"&&b.status!=="CANCELLED"&&b.status!=="PENDING"&&String(b.eventDate).slice(0,10)<=lim; }).forEach(function(b){ iss.needs.push({tone:"warn",icon:"euro",t:esc(b.customerName||"Fotobox-Buchung")+" hat noch nicht bezahlt",sub:"Fotobox am "+esc(dS(String(b.eventDate).slice(0,10)))+(b.totalCents?" · "+eur(c2e(b.totalCents)):""),act:"pltab:blitz~"+esc(b.id)}); });
  up.filter(function(b){ return b.status==="PENDING"; }).forEach(function(b){ iss.needs.push({tone:"glow",icon:"message",t:"Neue Fotobox-Anfrage: "+esc(b.customerName||""),sub:esc(dS(String(b.eventDate).slice(0,10)))+(b.totalCents?" · "+eur(c2e(b.totalCents)):""),act:"pltab:blitz~"+esc(b.id)}); });
  var kn=((ko&&ko.lastOrders)||[]).filter(function(o){ return o&&o.at&&F.ymd(new Date(o.at))===today; }).length, vis=function(id){ return F.views.some(function(v){ return v.id===id; }); };
  var R=[], add=function(id,name,status,money0,open,openTxt,mg,act){ R.push({id:id,name:name,status:status,paid:+money0||0,open:+open||0,openTxt:openTxt,mg:mg,act:act||"pltab:"+id}); };
  if(ps) add("druck","Druckshop",pl(ps.n,"Bestellung","Bestellungen")+' · Marge <span class="money">'+eur0(ps.margin)+'</span>',ps.gross,ps.open,"auf Rechnung",["Bestellungen","go:print"]);
  if(bz) add("blitz","Blitzdings",up[0]?"Nächster Termin "+esc(dS(String(up[0].eventDate).slice(0,10)))+(up[0].customerName?" · "+esc(up[0].customerName):""):"Kein Termin gebucht",c2e((bz.revenue||{}).paidCents),c2e((bz.revenue||{}).openCents),pl((bz.bookings||{}).openCount||0,"Buchung unbezahlt","Buchungen unbezahlt"),vis("blitzdings")?["Verwalten","go:blitzdings"]:null);
  if(ko) add("kochdu","kochdu",(kn?(kn>=5?"mind. ":"")+pl(kn,"Bestellung","Bestellungen")+" heute":"Heute noch keine Bestellung")+" · "+pl((ko.restaurants||[]).length,"Restaurant","Restaurants"),by("kochdu").paid,by("kochdu").open,"wird automatisch verrechnet",vis("kochdu")?["Verwalten","go:kochdu"]:null);
  if(p.valuero){ var vi=items("valuero"), nb=vi.map(function(x){ return x.nextBilling||""; }).filter(Boolean).sort()[0]; add("valuero","VALUERO",pl((p.valuero.objects||[]).length,"Haus","Häuser")+(nb?" · nächste Abrechnung "+de(nb):""),by("valuero").paid,by("valuero").open,"jetzt verrechnen"); }
  if(ka) add("kantineur","Kantineur",pl((ka.subscribers||{}).active||0,"aktives Abo","aktive Abos")+' · <span class="money">'+eur0(c2e(ka.mrrCents))+'</span> pro Monat',c2e(ka.revenueGrossCents),0,"");
  if(fsc) add("web","Websites","Hosting, Domains &amp; Mail",fsc.paid,fsc.open,"Rechnungen offen",null,"go:web");
  if(ski&&ski.configured&&ski.totals) add("ski","Skikaiser",pl(ski.totals.count||0,"In-App-Kauf","In-App-Käufe"),c2e(ski.totals.proceedsCents),0,"");
  var act=R.filter(function(x){ return x.paid>0.005||x.open>0.005; }).sort(function(a,b){ return b.paid-a.paid; }), nul=R.filter(function(x){ return act.indexOf(x)<0; }), mx=act.length?act[0].paid||1:1;
  var AUTO={kochdu:1};
  var row=function(x){ var n=nc[x.id]||0;
    return '<li class="pw-r"><button type="button" class="pw-m" data-act="'+x.act+'"><span class="pw-i">'+F.svg(x.id==="web"?"web":PL_IC[x.id]||"plat")+'</span><span class="pw-t"><b>'+x.name+(n?'<em>'+num(n)+' neu</em>':'')+'</b><span>'+x.status+'</span></span>'+
      '<span class="pw-v"><b class="num money">'+eur0(x.paid)+'</b><u aria-hidden="true"><s style="width:'+Math.max(1.5,x.paid/mx*100).toFixed(1)+'%"></s></u></span>'+
      '<span class="pw-o'+(AUTO[x.id]?" auto":"")+'">'+(x.open>0.005?'<b class="num money">'+eur0(x.open)+' offen</b><span>'+x.openTxt+'</span>':(x.id==="druck"?'<span>Offenes steht unter Finanzen</span>':'<span class="ok">alles bezahlt</span>'))+'</span></button>'+
      (x.mg?'<button type="button" class="btn sm" data-act="'+x.mg[1]+'">'+x.mg[0]+'</button>':'<span class="pw-n"></span>')+'</li>'; };
  return '<div class="pw-sum"><div><span>Umsatz '+esc(F.D.year)+'</span><b class="num money">'+eur0(paidAll)+'</b></div><div><span>Noch offen</span><b class="num money'+(openAll>0.005?" w":"")+'">'+eur0(openAll)+'</b></div>'+(refund>0.005?'<button type="button" data-act="pltab:valuero"><span>Zu erstatten (VALUERO)</span><b class="num money b">'+eur0(refund)+'</b></button>':'')+'</div>'+
    (iss.needs.length?F.nk.needs(iss.needs):'')+
    '<ul class="pw">'+act.map(row).join("")+'</ul>'+
    (nul.length?'<div class="pw-0"><span>Noch ohne Umsatz '+esc(F.D.year)+':</span>'+nul.map(function(x){ return '<button type="button" class="btn sm" data-act="'+x.act+'">'+F.svg(x.id==="web"?"web":PL_IC[x.id]||"plat")+x.name+'</button>'; }).join("")+'</div>':'')+
    (ps?'':'<p class="muted small">Druckshop-Zahlen werden geladen …</p>');
}
/* Zahlen und Verwaltung einer Plattform gehören zusammen: gleicher Umschalter auf beiden Seiten (auch in kd-0.js und kz-blitz.js) */
F.plSeg=function(id,on){ var S={kochdu:["kochdu","Verwalten"],blitz:["blitzdings","Verwalten"],druck:["print","Bestellungen"]}[id]; if(!S||!F.views.some(function(v){ return v.id===S[0]; })) return "";
  return '<div class="oa-seg" role="tablist"><button type="button" role="tab" data-act="pltab:'+id+'" aria-selected="'+(on==="zahlen")+'">Zahlen</button><button type="button" role="tab" data-act="go:'+S[0]+'" aria-selected="'+(on!=="zahlen")+'">'+S[1]+'</button></div>'; };
F.css('.pw-sum{display:flex;flex-wrap:wrap;gap:10px 44px;margin:4px 0 24px}.pw-sum>*{display:grid;gap:2px;padding:0;border:0;background:none;color:var(--ink);font:inherit;text-align:left}.pw-sum span{font-size:13.5px;font-weight:600;color:var(--ink-3)}.pw-sum b{font-size:36px;font-weight:800;line-height:1.1;letter-spacing:-.03em}.pw-sum b.w{color:var(--warn)}.pw-sum b.b{color:var(--bad)}'+
  '.view-plat .pw{list-style:none;margin:0 0 18px;padding:0;border-radius:var(--r-card);background:var(--panel);overflow:hidden}.pw-r{display:grid;grid-template-columns:minmax(0,1fr) 118px;align-items:center;gap:12px;padding-right:16px;border-top:1px solid var(--line);transition:background .15s}.pw-r:first-child{border-top:0}.pw-r:hover{background:var(--panel-2)}.pw-r>.btn{justify-content:center}'+
  '.pw-m{display:grid;grid-template-columns:42px minmax(0,1.5fr) minmax(110px,1fr) minmax(120px,.8fr);align-items:center;gap:16px;min-width:0;padding:16px 0 16px 16px;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}'+
  '.pw-i{display:grid;place-items:center;width:42px;height:42px;border-radius:13px;background:var(--sunk);color:var(--glow)}.pw-i svg{width:20px;height:20px}.pw-t,.pw-v,.pw-o{display:grid;gap:3px;min-width:0}.pw-t b{font-size:16px;font-weight:700}.pw-t b em{margin-left:8px;padding:2px 8px;border-radius:99px;background:var(--lamp,var(--warn));color:var(--on-lamp,#fff);font-style:normal;font-size:11.5px;font-weight:800;vertical-align:1px}.pw-t>span{font-size:13.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.pw-v b{font-size:18px;font-weight:800;letter-spacing:-.01em}.pw-v u{display:block;height:5px;border-radius:99px;background:var(--sunk);overflow:hidden}.pw-v s{display:block;height:100%;border-radius:99px;background:var(--glow)}'+
  '.pw-o b{font-size:14.5px;font-weight:700;color:var(--warn)}.pw-o span{font-size:12.5px;color:var(--ink-3)}.pw-o.auto b{color:var(--ink-2)}.pw-o .ok{color:var(--ok);font-size:13.5px;font-weight:600}'+
  '.pw-0{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.pw-0>span{font-size:13.5px;color:var(--ink-3);margin-right:4px}.pw-0 svg{width:15px;height:15px}'+
  '@media (min-width:1181px){.view-plat .subnav.pl-sub{display:none}}'+
  '@media (max-width:900px){.pw-sum{gap:10px 30px;margin-bottom:18px}.pw-sum b{font-size:30px}.pw-r{grid-template-columns:minmax(0,1fr);gap:0;padding:0}.pw-r>.btn{margin:0 16px 14px 70px;min-height:42px}.pw-n{display:none}.pw-m{grid-template-columns:42px minmax(0,1fr) auto;gap:4px 12px;padding:14px 16px}.pw-i{grid-row:1/3}.pw-t>span{white-space:normal}.pw-v{justify-items:end}.pw-v u{display:none}.pw-o{grid-column:2/-1;grid-auto-flow:column;justify-content:start;align-items:baseline;gap:8px}}');

F.css('.pf-top i{font-style:normal;font-size:13px;color:var(--ink-3);line-height:1.35}.pf-top>*{align-content:start;min-width:0}.pf-top b{font-size:32px}.pf-top button{cursor:pointer}.pf-top button:hover i{color:var(--glow-ink);text-decoration:underline}'+
  '.view-plat .pw.pf{margin:0;border-radius:0 0 var(--r-card) var(--r-card);background:none}.pf>li{border-top:1px solid var(--line)}.pf-m{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(100px,.9fr) minmax(130px,.9fr) 14px;align-items:center;gap:16px;width:100%;min-width:0;padding:14px 18px;border:0;background:none;color:var(--ink);font:inherit;text-align:left}button.pf-m,button.pf-bm{cursor:pointer;transition:background .15s}button.pf-m:hover,button.pf-bm:hover{background:var(--panel-2)}'+
  '.pf-m.o{grid-template-columns:minmax(0,1.5fr) minmax(110px,.8fr) minmax(84px,auto)}.pf .pw-t b{font-size:15.5px}.pf .pw-v b{font-size:16px}.pf .pw-v>span{font-size:12.5px;color:var(--ink-3)}.pf-v{text-align:right;font-size:15.5px;font-weight:700;display:grid}.pf-v span{font-size:12.5px;font-weight:500}'+
  '.pf-s{font-size:13.5px;font-weight:600;color:var(--ink-3)}.pf-s.ok{color:var(--ok)}.pf-s.warn{color:var(--warn)}.pf-s.bad{color:var(--bad)}.pf-s.glow{color:var(--glow-ink)}'+
  '.pf-d{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px 22px;margin:0 18px;padding:4px 0 16px}.pf-d dt{font-size:12.5px;color:var(--ink-3)}.pf-d dd{margin:2px 0 0;font-size:14.5px;font-weight:600;overflow-wrap:anywhere}'+
  '.pf-mo{margin:0 18px 14px;padding:4px 14px;border-radius:12px;background:var(--sunk)}.pf-mo>div{display:grid;grid-template-columns:minmax(0,1fr) auto 90px;gap:14px;padding:8px 0;font-size:14px;border-top:1px solid var(--line)}.pf-mo>div:first-child{border-top:0}.pf-mo b{text-align:right}'+
  '.pf-m.va0{grid-template-columns:minmax(0,1.5fr) minmax(0,2fr);padding-top:9px;padding-bottom:9px}.va0 .pw-t b{font-weight:500;color:var(--ink-3)}.va0 .pf-s{font-weight:500}.pf-n{margin:0 18px 12px;font-size:13px;color:var(--ink-3)}.pf-nul{margin:-6px 4px 22px;font-size:13.5px;color:var(--ink-3)}.pf-more{padding:12px 18px;border-top:1px solid var(--line)}'+
  '.pf-ba{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:0 18px 14px}.pf-b .pf-ba{padding-left:92px}.pf-b .pf-ba:empty{display:none}.pf-inv{font-size:13px;color:var(--ink-3)}'+
  '.pf-bm{display:grid;grid-template-columns:58px minmax(0,1fr) auto;gap:16px;align-items:center;width:100%;padding:14px 18px 10px;border:0;background:none;color:var(--ink);font:inherit;text-align:left}.pf-bm .pl-date{display:block}.pf-bm .pw-t>span{white-space:normal}.pf-bv{display:grid;gap:3px;justify-items:end}.pf-bv b{font-size:16.5px;font-weight:800}.view-plat .need .pl-date{background:var(--lamp,var(--warn));color:var(--on-lamp,#fff)}'+
  '.pf-fold>button{display:flex;align-items:center;gap:12px;width:100%;padding:16px 18px;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}.pf-fold>button b{font-size:16px}.pf-fold>button>span:not(.pl-chev){flex:1;font-size:13.5px;color:var(--ink-3)}'+
  '@media (max-width:900px){.pf-top{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px}.pf-top b{font-size:26px}.pf-m{grid-template-columns:minmax(0,1fr) auto;gap:3px 12px;padding:13px 16px}.pf-m .pw-t{grid-row:1/3}.pf-m .pf-s{text-align:right;font-size:12.5px}.pf-m>.pl-chev{display:none}.pf-m.o{grid-template-columns:minmax(0,1fr) auto}.pf-m.o .pf-v{grid-column:2;grid-row:1}.pf-m.o .pf-s{grid-column:2;grid-row:2}.pf-m .pw-v{text-align:right}'+
    '.pf-bm{grid-template-columns:52px minmax(0,1fr) auto;gap:12px;padding:13px 16px 9px}.pf-b .pf-ba{padding-left:80px}.pf-ba{padding:0 16px 13px}.pf-ba .btn.btn{min-height:40px}.pf-fold>button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 12px}.pf-fold>button>.pl-chev{grid-column:2;grid-row:1/3}.pf-bv .pf-s{max-width:92px;text-align:right;font-size:12.5px}}');

/* ---------- kochdu ---------- */
function vKochdu(){
  var ko=P().kochdu;
  if(!ko) return F.nk.empty("plug","Keine Verbindung zu kochdu","Prüfe KOCHDU_STATS_URL und KOCHDU_STATS_TOKEN in Railway.","warn");
  var t=ko.totals||{}, rs=(ko.restaurants||[]).slice(), n=ko.nutzer||{};
  var bo=t.barOrders, oo=t.onlineOrders; if(bo==null&&oo==null){ bo=0; oo=0; rs.forEach(function(r){ bo+=+r.barOrders||0; oo+=+r.onlineOrders||0; }); }
  var S=sums().find(function(x){ return x.id==="kochdu"; })||{paid:0,open:0}, wait=c2e(t.barOpenCents), inv=Math.max(0,S.open-wait);
  /* Gebühr je Lokal gesamt = online einbehalten + bar verrechnet + bar noch nicht verrechnet */
  var all=function(r){ return c2e(r.barOpenCents)+c2e(r.barSettledCents)+c2e(r.onlineProvisionCents); };
  var act=rs.filter(function(r){ return all(r)>0.005||(+r.barOrders||0)+(+r.onlineOrders||0)>0; }).sort(function(a,b){ return all(b)-all(a)||String(a.name||"").localeCompare(String(b.name||"")); }), nul=rs.filter(function(r){ return act.indexOf(r)<0; }), mx=Math.max.apply(null,act.map(all).concat([0.01]));
  var row=function(r){
    var ro=c2e(r.barOpenCents), rp=c2e(r.barSettledCents), ron=c2e(r.onlineProvisionCents), it=item("kochdu:"+r.id), id="ko-"+r.id, on=!!F.UI.platOpen[id], cnt=(+r.barOrders||0)+(+r.onlineOrders||0);
    var li=r.lastInvoice, liAt=li?String(li.at||"").slice(0,10):"";   // Bar-Monatsrechnung, die kochdu selbst erstellt und verschickt hat
    var last=it&&it.last?invLine(it.last):li&&(!r.lastSettledAt||liAt>=String(r.lastSettledAt).slice(0,10))?'<span>'+(li.docId?'<a href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(li.docId)+'" target="_blank" rel="noopener" data-docview data-doctitle="Rechnung '+esc(li.nr||"")+'">'+esc(li.nr||"Rechnung")+'</a>':esc(li.nr||"Rechnung"))+' · '+esc(String(li.month||"").split("-").reverse().join("/"))+' <span class="tag '+(li.sent?"ok":"warn")+'">'+(li.sent?"verschickt":"nicht verschickt")+'</span></span>'
      :(r.lastSettledAt?'<span>'+de(String(r.lastSettledAt).slice(0,10))+' <span class="tag grey">ohne Rechnung</span></span>':'<span class="muted">noch keine</span>');
    var due=it&&it.last&&it.last.state==="ueberfaellig", st=due?["bad",esc(it.last.nr||"Rechnung")+" überfällig"]:it&&+it.open>0.005?["warn",'<span class="money">'+eur(it.open)+'</span> Rechnung offen']:ro>0.005?["",'<span class="money">'+eur(ro)+'</span> kommt am 1.']:["ok","alles bezahlt"];
    return '<li class="'+(on?"on":"")+'"><button type="button" class="pf-m" data-act="plvtog:'+esc(id)+'" aria-expanded="'+on+'"><span class="pw-t"><b>'+esc(r.name||"—")+(r.active===false?' <span class="tag grey" title="Lokal stillgelegt – Provisionen bleiben sichtbar">stillgelegt</span>':'')+'</b><span>'+num(cnt)+(cnt===1?" Bestellung":" Bestellungen")+(r.provisionRatePct!=null?' · '+esc(r.provisionRatePct)+' %':'')+'</span></span>'+
      '<span class="pw-v"><b class="num money">'+eur(all(r))+'</b><u aria-hidden="true"><s style="width:'+Math.max(1.5,all(r)/mx*100).toFixed(1)+'%"></s></u></span><span class="pf-s '+st[0]+'">'+st[1]+'</span>'+chev(on)+'</button>'+
      (on?facts([["Bestellungen",num(r.barOrders)+" bar · "+num(r.onlineOrders)+" online"],["Online einbehalten",money(ron)],["Bar verrechnet",money(rp)],["Bar noch nicht verrechnet",money(ro)],["Letzte Rechnung",last],it&&it.settledWithoutInvoice>0.005?["Ohne Rechnung verrechnet",money(it.settledWithoutInvoice)]:null]):'')+'</li>';
  };
  var kunden=n.kunden!=null?n.kunden:n.total, hasApp=ko.nutzer&&(kunden!=null||n.apple!=null||n.android!=null);
  return (F.D.sev?'':'<div class="notice"><span>Die Buchhaltung antwortet gerade nicht – Rechnungen und Zahlungen fehlen hier.</span><button class="btn" data-act="reload">Neu laden</button></div>')+
    plTop([{k:"Eingenommen "+F.D.year,v:eur0(S.paid),s:"Provision, bezahlt"},{k:"Noch offen",v:eur0(S.open),s:(inv>0.5?'<span class="money">'+eur0(inv)+'</span> Rechnungen · ':'')+'<span class="money">'+eur0(wait)+'</span> kommen am 1.',cls:inv>0.5?"w":""},{k:"Bestellungen",v:num((+bo||0)+(+oo||0)),s:num(bo)+" bar · "+num(oo)+" online"},
      hasApp?{k:"Kunden",v:num(kunden),s:"App: "+(n.apple!=null?num(n.apple):"–")+" iPhone · "+(n.android!=null?num(n.android):"–")+" Android"}:null])+
    checkSec("Braucht dich",koChecks(ko))+
    sec("Restaurants",'<span class="muted">Provision '+esc(F.D.year)+' · Barzahlungen rechnet kochdu am 1. selbst ab</span>',act.length?'<ul class="pw pf">'+act.map(row).join("")+'</ul>':'<div class="empty">Noch keine Bestellungen im Zeitraum.</div>')+
    (nul.length?'<p class="pf-nul">Noch ohne Bestellung: '+nul.map(function(r){ return esc(r.name||"—"); }).join(", ")+'</p>':'')+
    lastOrdersSec(ko);
}
/* Letzte 5 Bestellungen über alle Restaurants */
var KO_ST={PENDING:["neu","info"],ACCEPTED:["angenommen","info"],PREPARING:["in Zubereitung","info"],READY:["fertig","ok"],OUT_FOR_DELIVERY:["unterwegs","info"],DELIVERED:["geliefert","ok"],COMPLETED:["abgeschlossen","ok"],PICKED_UP:["abgeholt","ok"],REJECTED:["abgelehnt","bad"],CANCELLED:["storniert","bad"],DECLINED:["abgelehnt","bad"]};
function lastOrdersSec(ko){
  var lo=ko.lastOrders||[]; if(!lo.length) return "";
  return sec("Letzte Bestellungen","",'<ul class="pw pf">'+lo.map(function(o){ var st=KO_ST[o.status]||[String(o.status||"").toLowerCase(),""];
    return '<li><div class="pf-m o"><span class="pw-t"><b>'+esc(o.restaurant)+'</b><span>'+esc(o.at?new Date(o.at).toLocaleString("de-AT",{weekday:"short",hour:"2-digit",minute:"2-digit"}):"")+(o.customer?' · '+esc(o.customer):'')+(o.type?' · '+esc(o.type==="DELIVERY"?"Lieferung":o.type==="PICKUP"?"Abholung":o.type==="DINE_IN"?"vor Ort":o.type.toLowerCase()):'')+(o.payment?' · '+(o.payment==="cash"?"bar":"online"):'')+'</span></span><span class="pf-s '+(st[1]==="info"?"":st[1])+'">'+esc(st[0])+'</span><b class="pf-v num money">'+eur(c2e(o.totalCents))+'</b></div></li>'; }).join("")+'</ul>');
}
function kochduRest(id){ return ((P().kochdu||{}).restaurants||[]).find(function(r){ return String(r.id)===String(id); }); }
/* Prüfpunkte aus der kochdu-Statistik (CONTRACT-fs-order §4): stornierte/fehlende Monatsabrechnung → „neu abrechnen“ (billMonth, erst Probelauf),
   doppelt verrechnet → Gutschrift-Vorschlag unter „Zur Prüfung“ (nur auf Klick), alte Auszahlungs-Gutschrift → melden, nie still ändern */
function koChecks(ko){
  var rows=[], inv={}; ((F.D.sev&&F.D.sev.invoices)||[]).forEach(function(i){ inv[i.id]=i; });
  var bm=function(r,m,part,lbl){ var k=r.id+"~"+m+"~"+part; return '<button class="btn primary" data-act="plkbm:'+esc(k)+'"'+(BUSY["m"+k]?" disabled":"")+'>'+esc(lbl)+'</button>'; };
  (ko.restaurants||[]).forEach(function(r){ var nm=r.name||"Lokal";
    (r.months||[]).forEach(function(m){ var mm=mmOf(m.month), d=m.doc||{};
      /* B11: schon gebuchte Gutschriften zur Monatsrechnung abziehen – erledigt → keine Zeile mehr */
      var dbl=c2e(m.doubleBilledCents), di=d.docId&&inv[d.docId], cred=di?(+di.credited||0):0, restD=Math.round((dbl-cred)*100)/100;
      if(dbl>0.005&&restD>0.005){ var paid=!!di&&(di.status===750||di.status===1000);
        rows.push({lvl:"bad",tag:"Doppelt verrechnet",text:nm+" "+mm+": "+eur(dbl)+" schon per Verrechnung von Hand abgerechnet und nochmals in "+(d.nr||"der Monatsrechnung")+(cred>0.005?" – davon "+eur(cred)+" gutgeschrieben, offen "+eur(restD):"")+". "+(paid?"Gutschrift-Vorschlag unter „Zur Prüfung“ (nur auf Klick; entfällt, wenn die Rechnung der Verrechnung von Hand storniert wurde).":"Die Monatsrechnung ist noch nicht bezahlt – eine Gutschrift geht erst danach; nichts wird automatisch korrigiert."),inv:d.docId||"",acts:paid&&F.actions.fin?'<button class="btn" data-act="fin:review">Zur Prüfung</button>':''}); }
      if(m.state==="storniert"&&+m.openCents>0){ var cd=(m.cancelledDocs||[])[0]||{}; rows.push({lvl:"warn",tag:"Storniert",text:nm+" "+mm+": Monatsrechnung "+(cd.nr||"")+" storniert – "+eur(c2e(m.openCents))+" neu abrechnen.",inv:cd.docType==="CreditNote"?"":(cd.docId||""),acts:bm(r,m.month,"cash","Neu abrechnen")}); }
      else if(m.state==="ueberschneidung"&&+m.openCents>0) rows.push({lvl:"warn",tag:"Teilweise von Hand",text:nm+" "+mm+": "+eur(c2e(m.manualCents))+" schon von Hand verrechnet, Rest "+eur(c2e(m.openCents))+" offen.",acts:bm(r,m.month,"cash","Rest abrechnen")});
      else if(m.state==="rueckstand"&&+m.openCents>0) rows.push({lvl:"warn",tag:"Rückstand",text:nm+" "+mm+": weder Monatsrechnung noch Verrechnung von Hand ("+eur(c2e(m.openCents))+"). Vorsicht: Die alte Sammelrechnung „kochdu Provisionen "+mm+"“ kann den Monat schon enthalten – vorher prüfen.",acts:bm(r,m.month,"cash","Abrechnen …")});
      else if(m.state==="offen"&&!m.autoPending&&+m.openCents>0) rows.push({lvl:"warn",tag:"Monatslauf fehlt",text:nm+" "+mm+": abgeschlossen, aber noch keine Monatsrechnung ("+eur(c2e(m.openCents))+").",acts:bm(r,m.month,"cash","Abrechnen")});
      else if(m.state==="haengt") rows.push({lvl:"info",tag:"Lauf hängt",text:nm+" "+mm+": Abrechnungslauf ohne Beleg – der nächste Lauf übernimmt den Beleg oder legt ihn an."});
      if(+m.owedCents>0&&!(m.doc&&m.state==="gutschrift")) rows.push({lvl:"warn",tag:"An das Lokal",text:nm+" "+mm+": kochdu schuldet dem Lokal "+eur(c2e(m.owedCents))+" (Guthaben/Gutscheine übersteigen die Gebühr).",acts:bm(r,m.month,"cash","Abrechnung an das Lokal erstellen")});
    });
    (r.payouts||[]).forEach(function(x){ if(!x||!x.legacySign||x.cancelled||x.deleted) return;
      rows.push({lvl:"warn",tag:"Alte Auszahlungs-Gutschrift",text:nm+" "+mmOf(x.month)+": Auszahlungs-Gutschrift "+(x.nr||"(Entwurf)")+" in alter Form (Gebühr ohne USt). Bitte den Entwurf löschen und neu erzeugen – nichts wird still geändert.",acts:bm(r,x.month,"payout","Neu erzeugen …")}); });
  });
  var now=Date.now(); (((ko.billing||{}).hanging)||[]).forEach(function(h){ if(h&&h.since&&now-Date.parse(h.since)>864e5) rows.push({lvl:"info",tag:"Lauf hängt",text:"Abrechnung "+mmOf(h.month)+" ("+(h.part||"")+") seit "+deShort(String(h.since).slice(0,10))+" ohne Beleg."}); });
  return rows;
}
/* „Neu abrechnen“: kochdu-Aktion billMonth über den bestehenden Proxy – erst Probelauf (zeigt, was entsteht), dann auf Klick echt */
function kbmErr(j){ var e=(j&&(j.error||(j.line&&j.line.error)))||"unbekannter Fehler"; return {bad_month:"ungültiger Monat",month_not_closed:"Monat ist noch nicht abgeschlossen",not_found:"Lokal nicht gefunden",billing_exclude:"Lokal ist von der Barabrechnung ausgenommen",unknown_action:"kochdu kennt „neu abrechnen“ noch nicht (Update ausstehend)",bad_part:"unbekannte Abrechnungsart"}[e]||String(e); }
F.action("plkbm",function(v){
  var x=String(v).split("~"), rid=x[0], month=x[1], part=x[2]==="payout"?"payout":"cash", r=kochduRest(rid); if(!r||BUSY["m"+v]) return;
  if(!Array.isArray(r.months)){ F.toast("kochdu kennt „neu abrechnen“ noch nicht (Update ausstehend)",true); return; }   /* altes kochdu würde jede unbekannte Aktion als „verrechnet“ speichern */
  var m=(r.months||[]).find(function(y){ return y.month===month; })||{}, mm=mmOf(month), body={action:"billMonth",restaurantId:rid,month:month,part:part};
  BUSY["m"+v]=1; F.render();
  F.api("/admin/api/kochdu-settle",{body:Object.assign({dry:true},body)}).then(function(j){
    delete BUSY["m"+v]; F.render();
    if(!j||j.ok===false||j.error){ F.toast("kochdu: "+kbmErr(j),true); return; }
    var l=j.line||{};
    if(j.nothing||l.skipped){ F.toast((r.name||"")+" "+mm+": "+(l.skipped||"nichts abzurechnen")); F.load(true); return; }
    var g=+l.gross||0, neg=g<0||part==="payout";
    var txt=(r.name||"")+" "+mm+": "+(part==="payout"?"Auszahlungs-Abrechnung":"Barzahlungsabrechnung")+" über "+eur(g)+(+l.manualSettledGross>0?" (abzüglich bereits von Hand verrechnet "+eur(+l.manualSettledGross)+")":"")+". "+
      (neg?"Wird als Entwurf angelegt – du überweist und sendest selbst.":"Wird angelegt, fertiggestellt und per Mail an das Lokal geschickt.")+(l.addressWarning?" Hinweis: "+l.addressWarning:"")+
      (m.state==="rueckstand"?" Achtung: Monat vor 10/2026 – die alte Sammelrechnung „kochdu Provisionen "+mm+"“ kann diese Gebühren schon als Erlös enthalten. Bitte vorher prüfen.":"");
    F.confirm(txt,neg?"Entwurf anlegen":"Abrechnen & senden",function(){
      BUSY["m"+v]=1; F.render();
      F.api("/admin/api/kochdu-settle",{body:Object.assign({dry:false,send:true},body)}).then(function(k2){
        delete BUSY["m"+v];
        if(!k2||k2.ok===false||k2.error){ F.toast("kochdu: "+kbmErr(k2)+" – bitte in kochdu prüfen, bevor du es noch einmal versuchst",true); F.load(true); return; }
        var l2=k2.line||{}; F.toast((r.name||"")+" "+mm+": "+(l2.skipped?l2.skipped:(l2.invoiceNumber?"Rechnung "+l2.invoiceNumber:"Beleg")+" angelegt"+(l2.mail?" und versendet":"")));
        F.load(true);
      }).catch(function(){ delete BUSY["m"+v]; F.toast("Keine Verbindung zu kochdu – bitte in kochdu prüfen, ob der Beleg entstanden ist",true); F.render(); });
    });
  }).catch(function(){ delete BUSY["m"+v]; F.toast("Keine Verbindung zum Server",true); F.render(); });
});
function kochduSettleOnly(r){
  var cents=Math.round(+r.barOpenCents||0); BUSY["k"+r.id]=1; F.render();
  F.api("/admin/api/kochdu-settle",{body:{action:"settle",restaurantId:r.id,amountCents:cents}}).then(function(j){
    delete BUSY["k"+r.id];
    if(!okRes(j)){ F.toast("kochdu hat abgelehnt: "+((j&&j.error)||"unbekannter Fehler"),true); F.render(); return; }
    pend("kochdu",r.id,"settle"); F.toast(r.name+" als verrechnet markiert (ohne Rechnung)"); F.load(true);
  }).catch(function(){ delete BUSY["k"+r.id]; F.toast("Keine Verbindung zum Server",true); F.render(); });
}
F.action("plkbill",function(id){
  var r=kochduRest(id); if(!r||!(+r.barOpenCents>0)) return;
  if(!F.D.sev){ F.confirm("Die Buchhaltung ist gerade nicht erreichbar. "+r.name+" nur als verrechnet markieren (ohne Rechnung)?","Nur markieren",function(){ kochduSettleOnly(r); }); return; }
  var it=item("kochdu:"+r.id), amt=c2e(r.barOpenCents);
  var pre=it&&it.action?JSON.parse(JSON.stringify(it.action)):{title:"Rechnung · kochdu · "+(r.name||""),contactName:r.name||"",headText:"kochdu-Gebühren für Bestellungen mit Barzahlung bis "+de(F.D.today)+".",
    items:[{name:"kochdu Vermittlungsgebühren (Barzahlungen)",text:(+r.barOrders||0)+" Bar-Bestellungen bis "+de(F.D.today),qty:1,priceGross:amt,taxRate:20}],
    after:{billing:{key:"kochdu:"+r.id,label:r.name||""},kochduSettle:{restaurantId:r.id,amountCents:Math.round(+r.barOpenCents||0)}}};
  pre.onDone=function(){ if(pre.after&&pre.after.kochduSettle) pend("kochdu",r.id,"settle"); loadBill(); };
  F.openInvoice(pre);
});
/* Rückgängig: kochdu-Stand zurücksetzen und – falls die letzte Abrechnung zu dieser Verrechnung gehört – den Rechnungs-Eintrag entfernen */
F.action("plkundo",function(id){
  var r=kochduRest(id); if(!r) return;
  loadBill().then(function(){
    var recs=billRecs("kochdu:"+r.id), last=recs[recs.length-1], sd=String(r.lastSettledAt||"").slice(0,10);
    var belongs=!!(last&&sd&&Math.abs(Date.parse(String(last.date).slice(0,10))-Date.parse(sd))<=864e5*1.01);
    var txt="Verrechnung für "+(r.name||"Restaurant")+" zurücknehmen? Die Bar-Gebühren gelten in kochdu dann wieder als offen."+(belongs?" Die zugehörige Rechnung "+(last.nr||"")+" wird aus der Abrechnungs-Historie entfernt – stornieren musst du sie selbst unter Finanzen › Rechnungen.":"");
    F.confirm(txt,"Zurücknehmen",function(){
      BUSY["k"+r.id]=1; F.render();
      F.api("/admin/api/kochdu-settle",{body:{action:"unsettle",restaurantId:r.id}}).then(function(j){
        if(!okRes(j)) throw new Error((j&&j.error)||"kochdu hat abgelehnt");
        pend("kochdu",r.id,"unsettle");
        return belongs?F.api("/admin/api/billing",{body:{op:"unbill",key:"kochdu:"+r.id}}).then(function(b){ return {unbilled:okRes(b)}; }):{unbilled:false};
      }).then(function(res){
        delete BUSY["k"+r.id];
        if(belongs&&!res.unbilled) F.toast("kochdu zurückgesetzt, aber der Rechnungs-Eintrag konnte nicht entfernt werden",true);
        else F.toast("Verrechnung zurückgenommen"+(belongs&&last.id?" – Rechnung "+(last.nr||"")+" prüfen":""),false,belongs&&last.id&&F.sevOpenInvoice?"Rechnung öffnen":null,belongs&&last.id&&F.sevOpenInvoice?function(){ F.sevOpenInvoice(last.id); }:null);
        F.load(true);
      }).catch(function(e){ delete BUSY["k"+r.id]; F.toast("Rückgängig fehlgeschlagen: "+(e&&e.message||"keine Verbindung"),true); F.render(); });
    },true);
  });
});

/* ---------- Kantineur ---------- */
var KA_PLANS={KANTINEUR:{label:"Kantineur",price:9},MAGAZINEUR:{label:"Magazineur",price:14.9}};
/* Betreiber ist ins Cockpit umgezogen (kantineur-admin.js): „Ansehen“ springt zur Kantine im Betreiber-Panel unten */
function kaGo(name){ return F.kaAdmin?F.kaAdmin.btn(name||""):""; }
function kaPlan(p){ return (KA_PLANS[p]||{}).label||p||"—"; }
/* Prüfpunkte Kantineur (KA-7/KA-10, Abo-Fehler, Rechnungen aus dem Abgleich): Doppelabbuchung und „Zahlung offen“ rot */
function kaChecks(k){
  var a=k.attention||{}, rows=[], it=item("kantineur"), dd=function(v){ return v?de(String(v).slice(0,10)):""; };
  (a.subscriptionErrors||[]).forEach(function(x){ var dbl=/zweites mollie-abo|doppelt abgebucht/i.test(x.error||"");
    rows.push({lvl:dbl?"bad":"warn",tag:dbl?"Doppelabbuchung":"Abo-Fehler",text:(x.name||"Kantine")+": "+(x.error||"Monatsabo bei Mollie nicht in Ordnung")+(dbl?" – zweites Abo bei Mollie beenden und doppelt Eingezogenes erstatten.":""),acts:kaGo(x.name)}); });
  (a.pastDue||[]).forEach(function(x){ rows.push({lvl:"bad",tag:"Zahlung offen",text:(x.name||"Kantine")+": Monatseinzug geplatzt oder zurückgebucht"+(x.paidUntil?" · bezahlt bis "+dd(x.paidUntil):"")+".",acts:kaGo(x.name)}); });
  (a.activeWithoutMollie||[]).forEach(function(x){ rows.push({lvl:"warn",tag:"Kein Monatsabo",text:(x.name||"Kantine")+": bezahlt, aber kein Monatsabo bei Mollie – es wird nicht mehr abgebucht"+(x.paidUntil?" (bezahlt bis "+dd(x.paidUntil)+")":"")+". Nachholen mit „Monatsabo einrichten“ bei der Kantine.",acts:kaGo(x.name)}); });
  (a.planChanges||[]).forEach(function(x){ rows.push({lvl:"info",tag:"Tarifwechsel",text:(x.name||"Kantine")+": "+kaPlan(x.plan)+" → "+kaPlan(x.nextPlan)+" ab dem nächsten Einzug."}); });
  /* ältere Kantineur-Version ohne attention: Status-Zähler */
  var cs=(k.canteens||{}).byStatus||{};
  if(!a.pastDue&&+cs.PAST_DUE>0) rows.push({lvl:"bad",tag:"Zahlung offen",text:num(cs.PAST_DUE)+(+cs.PAST_DUE===1?" Kantine":" Kantinen")+" mit geplatztem Monatseinzug – unten unter Betreiber → Probleme ansehen.",acts:kaGo("")});
  ((it&&it.notes)||[]).forEach(function(n){ rows.push(n); });
  return rows;
}
/* Abo-Zahlungen mit Rechnung (Kantineur ab apiVersion 2) */
function kaPaySec(k){
  var all=k.payments||[], on=!!F.UI.platOpen.kapay, ps=all.slice(0,on?12:4); if(!ps.length) return "";
  var inv={}; ((F.D.sev&&F.D.sev.invoices)||[]).forEach(function(i){ inv[i.id]=i; if(i.mpid&&i.type!=="SR"&&!inv[i.mpid]) inv[i.mpid]=i; });
  var ST={sent:["verschickt","ok"],unsent:["nicht verschickt","warn"],missing:["Rechnung fehlt","bad"]};
  return sec("Zahlungen",'<span class="muted">Rechnung schreibt Kantineur selbst</span>','<ul class="pw pf">'+ps.map(function(p){ var i=(p.invoiceId&&inv[p.invoiceId])||inv[p.molliePaymentId], st=ST[p.invoiceState]||["?",""], back=(+p.refundedCents||0)+(+p.chargedBackCents||0);
      var nr=i?(F.actions.fin?'<a href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(i.id)+'" data-act="fin:invd:'+esc(i.id)+'">'+esc(i.nr||"Entwurf")+'</a>':esc(i.nr||"Entwurf")):(p.invoiceNumber?esc(p.invoiceNumber):"");
      return '<li><div class="pf-m o"><span class="pw-t"><b>'+esc(p.canteenName||"—")+'</b><span>'+(p.paidAt?deShort(String(p.paidAt).slice(0,10))+' · ':'')+esc(kaPlan(p.plan))+(p.periodStart?" "+deShort(p.periodStart)+"–"+deShort(p.periodEnd):"")+'</span>'+(p.invoiceError?'<span class="warn-t">'+esc(p.invoiceError)+'</span>':'')+'</span>'+
        '<span class="pf-s '+(i&&i.status===100?"warn":st[1])+'">'+nr+' '+esc(i&&i.status===100?"Entwurf":i&&i.cancelled?"storniert":st[0])+(i&&Math.abs((+i.gross||0)-c2e(p.grossCents))>0.005?' <span class="bad-t">Betrag weicht ab</span>':'')+'</span>'+
        '<span class="pf-v"><b class="num money">'+eur(c2e(p.grossCents))+'</b>'+(back>0?'<span class="bad-t">'+(+p.chargedBackCents>0?"zurückgebucht ":"erstattet ")+'<span class="money">'+eur(c2e(back))+'</span></span>':'')+'</span></div></li>'; }).join("")+'</ul>'+
    (all.length>4?'<div class="pf-more"><button type="button" class="link" data-act="plvtog:kapay">'+(on?"Weniger zeigen":all.length>12?"Die letzten 12 zeigen":"Alle "+all.length+" zeigen")+'</button></div>':''));
}
function vKantineur(){
  var k=P().kantineur;
  if(!k) return F.nk.empty("plug","Keine Verbindung zu Kantineur","Prüfe KANTINEUR_STATS_URL und KANTINEUR_STATS_TOKEN in Railway.","warn");
  var sub=k.subscribers||{}, bp=sub.byPlan||{}, mrr=c2e(k.mrrCents);
  var planObj=function(x){ return (x&&typeof x==="object")?x:{active:+x||0,paying:0,sponsored:0,mrrCents:0}; };
  var keys=Object.keys(KA_PLANS).concat(Object.keys(bp).filter(function(x){return !KA_PLANS[x];}));
  var plans=keys.map(function(key){ var o=planObj(bp[key]); return {key:key,label:(KA_PLANS[key]||{}).label||key,price:(KA_PLANS[key]||{}).price,active:+o.active||0,paying:+o.paying||0,sponsored:+o.sponsored||0,mrr:c2e(o.mrrCents)}; });
  var spon=+sub.sponsored||0, cks=kaChecks(k), ki=k.invoices||{}, ad=F.kaAdmin&&F.kaAdmin.stat?F.kaAdmin.stat():null, tr=k.trial||{};
  return plTop([{k:"Pro Monat",v:eur(mrr),s:num(sub.paying)+" zahlend"+(spon?" · "+num(spon)+" gratis":"")},{k:"Eingenommen "+F.D.year,v:eur(c2e(k.revenueGrossCents)),s:"Abos, automatisch abgebucht"},
      ad?{k:"Los in den Kantinen",v:num(ad.b30),s:'Buchungen in 30 Tagen · <span class="money">'+eur0(ad.u30)+'</span>'}:null,
      tr.running||tr.expired?{k:"Testzeit",v:num(tr.running),s:tr.endingSoon?num(tr.endingSoon)+(+tr.endingSoon===1?" endet":" enden")+" in 3 Tagen":tr.expired?num(tr.expired)+" abgelaufen ohne Abo":"laufen gerade",cls:tr.endingSoon?"w":""}:null])+
    checkSec("Braucht dich",cks)+
    (F.kaAdmin?F.kaAdmin.render():"")+
    kaPaySec(k)+
    fold("kaplan","Tarife",plans.filter(function(p){ return p.active; }).map(function(p){ return esc(p.label)+" "+num(p.active); }).join(" · ")||"noch keine Abos",
      '<ul class="pw pf">'+plans.map(function(p){ return '<li><div class="pf-m o"><span class="pw-t"><b>'+esc(p.label)+'</b><span>'+(p.price!=null?'Listenpreis '+eur(p.price):'')+'</span></span><span class="pf-s">'+num(p.paying)+' zahlend'+(p.sponsored?' · '+num(p.sponsored)+' gratis':'')+'</span><b class="pf-v num money">'+eur(p.mrr)+'</b></div></li>'; }).join("")+'</ul>')+
    (ki.missing||ki.unsent?'<p class="pl-note">'+[ki.missing?'<span class="bad-t">'+num(ki.missing)+' Rechnungen fehlen</span>':'',ki.unsent?num(ki.unsent)+' nicht versendet':''].filter(Boolean).join(" · ")+'</p>':'');
}

/* ---------- Blitzdings ---------- */
/* BD-10: Buchungsliste nicht (aktuell) geladen → sichtbar, nie still „0 zu verrechnen“ */
function bzStatusNote(){ var s=F.D&&F.D.abgleich&&F.D.abgleich.blitzStatus; if(!s||(s.status!=="fehlt"&&s.status!=="stale"&&!s.partial)) return "";
  return '<div class="notice" style="background:var(--warn-soft)"><span><b>Blitzdings-Buchungen '+(s.status==="fehlt"?"nicht geladen":"nicht aktuell")+'</b> – Liste unvollständig'+(s.status==="stale"&&s.at?" (Stand "+esc(new Date(s.at).toLocaleString("de-AT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}))+")":"")+(s.error?": "+esc(s.error):"")+'. „Zu verrechnen“ kann zu niedrig sein.</span><button class="btn" data-act="reload">Neu laden</button></div>'; }
/* Prüfpunkte Blitzdings: Abgleich-Hinweise (Storno prüfen, offenes Angebot, Doppelrechnung, Betrag geändert …) + Rechnungsmeldung an Blitzdings */
function bzChecks(bz){
  var rows=[], rep=bz&&bz.invoiceReport;
  items("blitzdings").forEach(function(x){ (x.notes||[]).forEach(function(n){ if(n.lvl==="ok") return; var id=x.bookingId||String(x.key).replace(/^blitz:/,"");
    var acts=(F.actions.bkshow?'<button class="btn" data-act="bkshow:'+esc(id)+'">Buchung</button>':'')+(x.offerOpen?'<button class="btn primary" data-act="plbaccept:'+esc(id)+'">Als angenommen markieren</button>':'')+'<button class="btn" data-act="plbnoteok:'+esc(x.key)+'" title="Gelesen, passt so – kommt wieder, wenn sich etwas ändert">Passt so</button>';
    rows.push({lvl:n.lvl,tag:n.lvl==="bad"&&x.cancelled?"Storno prüfen":x.offerOpen?"Angebot offen":"",text:(x.name||"Buchung")+(x.reference?" ("+x.reference+")":"")+": "+n.text,inv:n.inv||((x.cancelled||/Doppelrechnung/.test(n.text))&&x.last&&x.last.id)||"",acts:acts}); }); });
  if(rep){
    if((rep.stock||[]).length) rows.push({lvl:"warn",tag:"An Blitzdings melden",text:rep.stock.length+(rep.stock.length===1?" Cockpit-Rechnung ist":" Cockpit-Rechnungen sind")+" Blitzdings noch nicht gemeldet (ältere Einträge). Melden sperrt dort die automatische Rechnung bei Online-Zahlung oder Angebotsannahme – keine Rechnung wird geändert.",acts:'<button class="btn primary" data-act="plbrep:stock"'+(BUSY.brep?" disabled":"")+'>An Blitzdings melden</button>'});
    (rep.duplicates||[]).forEach(function(d){ rows.push({lvl:"bad",tag:"Doppelrechnung",text:"Buchung "+(d.reference||d.bookingId)+": Cockpit-Rechnung "+(d.nr||"(Entwurf)")+(d.other?" und Blitzdings-Rechnung "+(d.otherNr||"")+"":"")+(d.inProgress?" – Blitzdings legt gerade selbst eine an":"")+". Eine davon stornieren bzw. den Entwurf löschen – nicht automatisch.",inv:d.invoiceId}); });
    var pend=(rep.pending||[]).filter(function(x){ return x.tries>0; });
    if(pend.length) rows.push({lvl:"info",tag:"Meldung wartet",text:pend.length+(pend.length===1?" Rechnungsmeldung wartet":" Rechnungsmeldungen warten")+" auf Blitzdings: "+(pend[0].err||"nicht erreichbar")+" – wird von selbst wiederholt.",acts:'<button class="btn" data-act="plbrep:pending"'+(BUSY.brep?" disabled":"")+'>Jetzt versuchen</button>'});
  }
  return rows;
}
/* „Passt so“: Hinweis ausblenden, solange er gleich bleibt (Simon 07.11.2026) */
F.action("plbnoteok",function(key){ var x=items("blitzdings").find(function(y){ return y.key===key; }); if(!x) return;
  F.api("/admin/api/billing",{body:{op:"noteok",key:key,sig:(x.notes||[]).map(function(n){ return n.text; }).join("|")}}).then(function(j){ if(j&&j.ok===false){ F.toast("Nicht gespeichert",true); return; } F.toast("Erledigt"); F.load(true); }); });
F.action("plbrep",function(what){
  var rep=(P().blitzdings||{}).invoiceReport||{}, list=what==="stock"?(rep.stock||[]):(rep.pending||[]); if(!list.length||BUSY.brep) return;
  var go=function(){ BUSY.brep=1; F.render();
    F.api("/admin/api/blitz/booking-invoice",{body:{items:list.map(function(x){ return {bookingId:x.bookingId,invoiceId:x.invoiceId,nr:x.nr||""}; })}}).then(function(j){
      delete BUSY.brep; if(!j||j.ok===false){ F.toast("Blitzdings: "+((j&&j.error)||"nicht erreichbar"),true); F.render(); return; }
      F.toast(j.reported+" gemeldet"+(j.duplicates?" · "+j.duplicates+" mögliche Doppelrechnung(en) – bitte prüfen":"")+(j.queued?" · "+j.queued+" warten (Blitzdings-Update ausstehend)":""),!!j.duplicates||!!j.queued); F.load(true);
    }).catch(function(){ delete BUSY.brep; F.toast("Keine Verbindung zum Server",true); F.render(); }); };
  if(what==="stock") F.confirm(list.length+(list.length===1?" Cockpit-Rechnung":" Cockpit-Rechnungen")+" an Blitzdings melden? Blitzdings legt für diese Buchungen dann keine eigene Rechnung mehr an. Rechnungen werden nicht geändert.","Melden",go); else go();
});
/* offenes Angebot: Kunde hat z. B. telefonisch zugesagt → in Blitzdings bestätigen (danach normale Verrechnung, keine Blitzdings-Rechnung) */
F.action("plbaccept",function(id){
  F.confirm("Angebot als angenommen markieren? Die Buchung wird in Blitzdings bestätigt und erscheint danach normal unter „Zu verrechnen“.","Als angenommen markieren",function(){
    F.api("/admin/api/blitz/booking-status",{body:{id:id,status:"CONFIRMED"}}).then(function(j){ if(!j||j.ok===false){ F.toast("Blitzdings hat nicht gespeichert: "+((j&&j.error)||"Fehler"),true); return; } F.toast("Angebot als angenommen markiert"); F.load(true); }).catch(function(){ F.toast("Keine Verbindung",true); });
  });
});
function vBlitz(){
  var bz=P().blitzdings;
  var kal=F.blitzKal?F.blitzKal():"";   /* Verfügbarkeitskalender + Buchung anlegen (blitz-kal.js) */
  if(!bz) return bzStatusNote()+F.nk.empty("plug","Keine Verbindung zu Blitzdings","Prüfe BLITZDINGS_STATS_URL und BLITZDINGS_STATS_TOKEN in Railway.","warn")+checkSec("Zur Prüfung",bzChecks(null))+kal;
  var r=bz.revenue||{}, bk=bz.bookings||{}, ups=(bz.upcoming||[]).slice().sort(function(a,b){ return String(a.eventDate||"").localeCompare(String(b.eventDate||"")); });
  var sevOk=!!F.D.sev;
  var row=function(b){
    var day=String(b.eventDate||"").slice(0,10), d=day?new Date(day+"T12:00:00"):null, end=b.eventEndDate&&String(b.eventEndDate).slice(0,10)!==day?" – "+deShort(b.eventEndDate):"";
    var it=item("blitz:"+b.id), recs=billRecs("blitz:"+b.id), rec=recs[recs.length-1], inv="";
    if(it&&it.last) inv=invLine(it.last);
    else if(rec) inv='<span>'+(rec.id?'<a href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(rec.id)+'" target="_blank" rel="noopener" data-docview data-doctitle="Rechnung '+esc(rec.nr||"Entwurf")+'">'+esc(rec.nr||"Entwurf")+'</a>':esc(rec.nr||"Rechnung"))+' · angelegt '+deShort(rec.date)+'</span>';
    var sto=!!(it&&it.last&&it.last.state==="storniert"), diff=!!(it&&it.action&&inv&&!sto&&+it.unbilled>0.005&&!it.depositOnly);   /* storniert → wieder zu verrechnen; Betrag geändert → Differenz */
    var offer=b.offerOpen===true||(b.status==="PENDING"&&b.paymentStatus!=="PAID");   /* Angebot/Anfrage noch nicht angenommen: nie eine Rechnung (sonst Doppelrechnung bei Annahme) */
    var canInv=(!inv||sto||diff)&&+b.totalCents>0&&!offer&&b.invoiceInProgress!==true, paid=b.paymentStatus==="PAID", back=b.paymentStatus==="REFUNDED";
    var ex=(b.extras||[]).map(function(e){return e&&e.name;}).filter(Boolean).join(", "), st=offer?["glow",b.offerOpen?"Angebot offen":"Neue Anfrage"]:paid?["ok","bezahlt"]:back?["","erstattet"]:["warn","noch nicht bezahlt"];
    var show=F.actions.bkshow, tag=show?'button type="button" data-act="bkshow:'+esc(b.id)+'"':'div';
    return '<li class="pf-b'+(offer||(!paid&&!back)?" need":"")+'"><'+tag+' class="pf-bm"><span class="pl-date"><b>'+(d?d.getDate():"–")+'</b><span>'+(d?esc(d.toLocaleDateString("de-AT",{month:"short"})+(day.slice(0,4)!==String(F.D.today||"").slice(0,4)?" "+day.slice(2,4):"")):"")+'</span></span>'+
      '<span class="pw-t"><b>'+esc(b.customerName||"Buchung")+'</b><span>'+(d?esc(d.toLocaleDateString("de-AT",{weekday:"long"})):"")+esc(end)+' · '+esc(String(b.package||"Buchung").replace(/^Blitzdings\s+/,""))+(b.location?' · '+esc(b.location):'')+'</span>'+(ex?'<span>+ '+esc(ex)+'</span>':'')+'</span>'+
      '<span class="pf-bv"><b class="num money">'+eur(c2e(b.totalCents))+'</b><span class="pf-s '+st[0]+'">'+st[1]+'</span></span></'+(show?"button":"div")+'>'+
      '<div class="pf-ba">'+(b.customerPhone?'<a class="btn sm" href="tel:'+esc(String(b.customerPhone).replace(/[^\d+]/g,""))+'">Anrufen</a>':'')+
        (offer&&show?'<button class="btn sm primary" data-act="bkshow:'+esc(b.id)+'">Anfrage ansehen</button>':'')+
        (!paid&&!back&&!offer?'<button class="btn sm primary" data-act="plbpay:'+esc(b.id)+'"'+(BUSY["b"+b.id]?" disabled":"")+'>Ist bezahlt</button>':'')+
        (canInv?'<button class="btn sm" data-act="plbinv:'+esc(b.id)+'"'+(F.D.sev?'':' disabled title="Buchhaltung ist gerade nicht erreichbar"')+'>'+(diff?"Differenz verrechnen · "+money(+it.unbilled):"Rechnung schreiben")+'</button>':'')+
        (it&&it.depositOnly&&+it.unbilled>0.005&&show?'<button class="btn sm" data-act="bkshow:'+esc(b.id)+'" title="Anzahlung verrechnet – Restrechnung im Buchungsfenster vorbereiten">Restrechnung · '+money(+it.unbilled)+'</button>':'')+
        (inv?'<span class="pf-inv">'+inv+'</span>':'')+
      '</div></li>';
  };
  var allU=!!F.UI.platOpen.bzall, un=+bk.openCount||0;
  return bzStatusNote()+plTop([{k:"Eingenommen "+F.D.year,v:eur0(c2e(r.paidCents)),s:num(bk.paidCount)+" bezahlte Buchungen"+(r.refundedCents?' · <span class="money">'+eur0(c2e(r.refundedCents))+'</span> erstattet':'')},
      {k:"Noch offen",v:eur0(c2e(r.openCents)),s:un?num(un)+(un===1?" Buchung":" Buchungen")+(F.actions.bzbf?" ansehen":""):"alles bezahlt",cls:r.openCents>0?"w":"",act:un&&F.actions.bzbf?"bzbf:unpaid":""},
      {k:"Dieser Monat",v:eur0(c2e(r.thisMonthPaidCents)),s:"bezahlt"}])+
    checkSec("Braucht dich",bzChecks(bz))+bzPastSec(sevOk)+
    sec("Nächste Termine",'<button class="btn sm primary" data-act="bknew:">+ Buchung anlegen</button>',ups.length?'<ul class="pw pf">'+ups.slice(0,allU?99:5).map(row).join("")+'</ul>'+(ups.length>5?'<div class="pf-more"><button type="button" class="link" data-act="plvtog:bzall">'+(allU?"Weniger zeigen":"Alle "+ups.length+" Termine zeigen")+'</button></div>':''):'<div class="empty">Keine anstehenden Termine.</div>')+
    kal+bzDocs();
}
/* Anleitungen zum Download (Simon 07.11.2026): Papierwechsel (geht auch automatisch am Vortag an den Kunden) + DNP-Bedienungsanleitung */
function bzDocs(){ var b="https://www.blitzdings.co.at/papierwechsel/", d=function(f,t,s2){ return '<a class="pl-doc" href="'+b+f+'" target="_blank" rel="noopener" download><b>'+t+'</b><span class="muted small">'+s2+'</span></a>'; };
  return fold("bzdocs","Anleitungen zum Drucker","Papierwechsel, DNP-Handbuch",'<div class="panel-b"><div class="pl-docs">'+d("papierwechsel-anleitung.pdf","Papierwechsel","12 Schritte mit Bildern · Kunden mit Drucker bekommen sie am Vortag automatisch")+d("dnp-ds620-ds820-bedienungsanleitung.pdf","DNP DS620 / DS820","Handbuch des Herstellers, 28 Seiten")+'</div></div>'); }
F.css('.pl-docs{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}.pl-doc{display:grid;gap:3px;padding:14px 16px;border:1px solid var(--line);border-radius:16px;background:var(--panel);color:var(--ink);text-decoration:none}.pl-doc:hover{background:var(--hover,var(--sunk))}.pl-doc b{font-weight:600}');
/* Vergangene Buchungen ohne Rechnung (aus dem Abgleich): Rechnung, bezahlte Rechnung, einer bestehenden zuordnen oder ausblenden */
function bzPastSec(sevOk){
  var t=F.D.today||"", past=items("blitzdings").filter(function(x){ return (+x.unbilled||0)>0.005&&x.date&&x.date<t; }).sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
  if(!past.length) return "";
  var A=F.actions, sum=past.reduce(function(a,x){ return a+(+x.unbilled||0); },0);
  var rows=past.map(function(x){ var id=String(x.key).replace(/^blitz:/,""), d=new Date(x.date+"T12:00:00"), dis=sevOk?"":' disabled title="Buchhaltung ist gerade nicht erreichbar"';
    return '<div class="pl-bk"><div class="pl-date"><b>'+d.getDate()+'</b><span>'+esc(d.toLocaleDateString("de-AT",{month:"short"}))+'</span></div>'+
      '<div style="min-width:0"><div><b>'+esc(x.name||"Buchung")+'</b></div><div class="pl-meta"><span>'+esc(x.sub||"")+'</span></div>'+(x.last&&(x.last.state==="storniert"||x.depositOnly)?'<div class="pl-meta"><span class="invs">'+(x.depositOnly?"Anzahlung: ":"")+invLine(x.last)+'</span></div>':'')+'</div>'+
      '<div class="pl-right"><span class="pl-amt money">'+eur(x.unbilled)+'</span>'+(x.depositOnly?'<span class="tag warn">Rest offen</span>':x.paidOnPlatform?'<span class="tag ok">online bezahlt</span>':'<span class="tag warn">ohne Rechnung</span>')+
        '<div class="pl-acts">'+(x.action?'<button class="btn primary" data-act="plbinv:'+esc(id)+'"'+dis+'>Rechnung</button>':'')+
          (x.depositOnly&&A.bkshow?'<button class="btn primary" data-act="bkshow:'+esc(id)+'" title="Anzahlung verrechnet – Restrechnung im Buchungsfenster vorbereiten">Restrechnung</button>':'')+
          (x.paidOnPlatform&&x.action&&A.sdpaidinv?'<button class="btn" data-act="sdpaidinv:'+esc(x.key)+'"'+dis+' title="Rechnung anlegen und gleich als bezahlt verbuchen">Bezahlte Rechnung</button>':'')+
          (A.sdassign?'<button class="btn" data-act="sdassign:'+esc(x.key)+'" title="Einer bestehenden (Sammel-)Rechnung zuordnen">Zuordnen</button>':'')+
          (A.sdign?'<button class="btn" data-act="sdign:'+esc(x.key)+'" title="Ohne Rechnung erledigt – ausblenden">Ausblenden</button>':'')+
      '</div></div></div>'; }).join("");
  return sec("Ohne Rechnung (vergangen)",'<span class="muted">'+past.length+' Buchung'+(past.length===1?"":"en")+' · <span class="money">'+eur(sum)+'</span></span>',rows);
}
function bzBooking(id){ return ((P().blitzdings||{}).upcoming||[]).find(function(b){ return String(b.id)===String(id); }); }
function bzApply(b,paid,d){
  var bz=((d||F.D).platforms).blitzdings, r=bz.revenue=bz.revenue||{}, bk=bz.bookings=bz.bookings||{}, amt=+b.totalCents||0, was=b.paymentStatus==="PAID";
  if(was===paid) return;
  b.paymentStatus=paid?"PAID":"UNPAID";
  var s=paid?1:-1;
  r.paidCents=Math.max(0,(+r.paidCents||0)+s*amt); r.openCents=Math.max(0,(+r.openCents||0)-s*amt);
  bk.paidCount=Math.max(0,(+bk.paidCount||0)+s); bk.openCount=Math.max(0,(+bk.openCount||0)-s);
  r.thisMonthPaidCents=Math.max(0,(+r.thisMonthPaidCents||0)+s*amt);
}
function bzSetPaid(id,paid,quiet){
  var b=bzBooking(id); if(!b) return;
  var prev=b.paymentStatus, prevR=JSON.stringify(P().blitzdings.revenue||{}), prevB=JSON.stringify(P().blitzdings.bookings||{});
  bzApply(b,paid); BUSY["b"+id]=1; F.render();
  F.api("/admin/api/blitz-pay",{body:{id:b.id,paid:paid}}).then(function(j){
    delete BUSY["b"+id];
    if(!okRes(j)) throw new Error((j&&j.error)||"abgelehnt");
    pend("blitz",id,paid);
    if(!quiet) F.toast((b.customerName||"Buchung")+(paid?" als bezahlt markiert":" wieder auf offen"),false,"Rückgängig",function(){ bzSetPaid(id,!paid,true); });
    F.render(); setTimeout(function(){ F.load(true); },1500);
  }).catch(function(e){
    delete BUSY["b"+id]; b.paymentStatus=prev; P().blitzdings.revenue=JSON.parse(prevR); P().blitzdings.bookings=JSON.parse(prevB);
    F.toast("Blitzdings hat nicht gespeichert: "+(e&&e.message||"keine Verbindung"),true); F.render();
  });
}
F.action("plbpay",function(id){ var b=bzBooking(id); if(b) bzSetPaid(id,b.paymentStatus!=="PAID"); });
F.action("plbinv",function(id){
  var b=bzBooking(id), it=item("blitz:"+id); if(!b&&!(it&&it.action)) return;   /* vergangene Buchung: nur im Abgleich (Vorlage it.action) */
  if(!F.D.sev){ F.toast("Buchhaltung ist gerade nicht erreichbar",true); return; }
  b=b||{id:id};
  var day=String(b.eventDate||"").slice(0,10), extras=(b.extras||[]).map(function(e){return e&&e.name;}).filter(Boolean).join(", ");
  var to=F.blitzInvTo?F.blitzInvTo(b):{contactName:b.customerName||"",email:b.customerEmail||""};   /* Firma vor Person, Person als z. H. (blitz-kal.js) */
  var pre=it&&it.action?JSON.parse(JSON.stringify(it.action)):Object.assign({title:"Rechnung · Blitzdings-Buchung",deliveryDate:day||undefined,headText:(b.reference?"Buchung "+b.reference+" – ":"")+"vielen Dank für Ihre Buchung bei Blitzdings.",
    items:[{name:"Blitzdings "+(b.package||"Fotobox"),text:[day?"Event am "+de(day):"",b.location?"Ort: "+b.location:"",extras?"inkl. "+extras:""].filter(Boolean).join(" · "),qty:1,priceGross:c2e(b.totalCents),taxRate:20}]},to);
  if(b.customerEmail&&!pre.email) pre.email=b.customerEmail;
  /* Bug #4 behoben: Rechnung wird in der Abrechnungs-Historie vermerkt */
  var lbl=b.customerName?b.customerName+(b.reference?" · "+b.reference:""):((pre.after&&pre.after.billing&&pre.after.billing.label)||"Buchung");
  pre.after=Object.assign({},pre.after||{},{billing:{key:"blitz:"+id,label:lbl,bookingAmount:b.totalCents!=null?c2e(b.totalCents):(it&&it.amount)}});   /* Buchungsbetrag beim Verrechnen (B6) */
  pre.onDone=function(){ loadBill(); };
  F.openInvoice(pre);
});

/* ---------- VALUERO ---------- */
function vValuero(){
  var va=P().valuero;
  if(!va) return F.nk.empty("plug","Keine Verbindung zu VALUERO","Die VALUERO-Objekte (Antonhaus, Alpinappart) antworten gerade nicht.","warn");
  var objs=va.objects||[], sevOk=!!F.D.sev, today=F.D.today||"", tOpen=0,tPaid=0,tPend=0,tRef=0,next="";
  var cards=objs.map(function(o){
    var it=item("valuero:"+o.key)||{invoiced:0,unbilled:0,refund:0}, prov=c2e(o.provisionCents), settled=vaYear(it), open=+it.unbilled||0, refund=+it.refund||0, pend0=+it.pending||0;
    var canUndo=billRecs("valuero:"+o.key).length>0||!!it.last, busy=!!BUSY["v"+o.key], opened=!!F.UI.platOpen[o.key], n=+o.feeBookings||0, later=it.start&&it.start>today;
    tOpen+=open; tPaid+=settled; tPend+=pend0; tRef+=refund; if(it.nextBilling&&(!next||it.nextBilling<next)) next=it.nextBilling;
    var months=(o.months||[]).slice().sort(function(a,b){ return String(a.month).localeCompare(String(b.month)); });
    var mName=function(m){ var d=new Date(m+"-15T12:00:00"); return isNaN(d)?m:d.toLocaleDateString("de-AT",{month:"long",year:"numeric"}); };
    var st=refund>0.005?["bad",'<span class="money">'+eur(refund)+'</span> zu viel verrechnet']:open>0.005?["warn",'<span class="money">'+eur(open)+'</span> fällig']:later?["","Abrechnung ab "+esc(de(it.start))]:pend0>0.005?["",'<span class="money">'+eur(pend0)+'</span> kommt'+(it.nextBilling?" am "+esc(deShort(it.nextBilling)):" noch")]:["ok","nichts offen"];
    var sw=BILL&&BILL.valuero&&BILL.valuero[o.key]&&BILL.valuero[o.key].switch;
    return '<li class="'+(opened?"on":"")+'"><button type="button" class="pf-m" data-act="plvtog:'+esc(o.key)+'" aria-expanded="'+opened+'"><span class="pw-t"><b>'+esc(o.name)+'</b><span>'+num(n)+(n===1?" Buchung":" Buchungen")+(o.ratesLabel?' · '+esc(o.ratesLabel):'')+'</span></span>'+
        '<span class="pw-v"><b class="num money">'+eur(prov)+'</b><span>Gebühren '+esc(F.D.year)+'</span></span><span class="pf-s '+st[0]+'">'+st[1]+'</span>'+chev(opened)+'</button>'+
      (open>0.005||it.catchupAction?'<div class="pf-ba">'+(open>0.005?'<button class="btn primary" data-act="plvbill:'+esc(o.key)+'"'+(busy?" disabled":"")+' title="Rechnungsentwurf für die fälligen Zeiträume anlegen">Verrechnen · '+money(open)+'</button>':'')+
        (it.catchupAction?'<button class="btn" data-act="vacatch:'+esc(o.key)+'"'+(busy?" disabled":"")+' title="Rechnungsentwurf für Anreisen, die nach der Abrechnung dazugekommen sind">Nachverrechnen · '+money(it.catchup)+'</button>':'')+'</div>':'')+
      vaBlock(o.key,it)+
      (refund>0.005?'<div class="pl-refund">Zu viel verrechnet: <b class="money">'+eur(refund)+'</b>. Es wurde mehr verrechnet, als heute an Gebühren angefallen ist (Storno, Senkung oder später online bezahlt). Nicht „Rückgängig“ – die Rechnung bleibt gültig: Gutschrift prüfen.'+(it.last&&it.last.id?' <button class="btn" data-act="'+(/bezahlt|teil/i.test(it.last.label||"")?"fincn:":"fin:invd:")+esc(it.last.id)+'">'+(/bezahlt|teil/i.test(it.last.label||"")?"Gutschrift zu "+esc(it.last.nr||"Rechnung"):"Rechnung "+esc(it.last.nr||"")+" öffnen")+'</button>':'')+'</div>':'')+
      (opened?facts([["Verrechnet "+esc(F.D.year),money(settled)],["Noch nicht fällig",pend0>0.005?money(pend0):""],["Nächste Abrechnung",it.nextBilling?esc(de(it.nextBilling)):""],["Letzte Rechnung",it.last?invLine(it.last):""]])+
        (months.length?'<div class="pf-mo">'+months.map(function(m){ return '<div><span>'+esc(mName(m.month))+'</span><span class="muted">'+num(m.bookings)+(+m.bookings===1?" Buchung":" Buchungen")+'</span><b class="num money">'+eur(c2e(m.provisionCents))+'</b></div>'; }).join("")+'</div>':'')+
        (sw?'<p class="pf-n">Umstellung auf Anreise bestätigt am '+esc(de(String(sw.confirmedAt||"").slice(0,10)))+' (bis '+esc(de(sw.cutoff))+' nach Eingang, '+esc(sw.invoiceNr||"RE-1272")+' bleibt bestehen) · <button class="link" data-act="vaswitchundo:'+esc(o.key)+'">zurücknehmen</button></p>':'')+
        (canUndo?'<div class="pf-ba"><button class="btn sm" data-act="plvundo:'+esc(o.key)+'"'+(busy?" disabled":"")+'>Letzte Abrechnung zurücknehmen</button></div>':''):'')+
    '</li>';
  }).join("");
  var AH=vaMonths();
  var miss=items("valuero").filter(function(x){ return x.missing; }), nl=va.notLive||[];
  return (sevOk?'':'<div class="notice"><span>Die Buchhaltung antwortet gerade nicht. „Verrechnen“ vermerkt dann nur den Betrag, ohne Rechnung.</span><button class="btn" data-act="reload">Neu laden</button></div>')+
    (miss.length?'<div class="notice"><span><b>Gebührendaten fehlen:</b> '+miss.map(function(x){ return esc(x.name)+(x.last&&x.last.nr?" (zuletzt "+esc(x.last.nr)+")":""); }).join(" · ")+' – kein Verrechnen und keine Erstattung, bis die Daten wieder da sind.</span><button class="btn" data-act="reload">Neu laden</button></div>':'')+
    (nl.length?'<div class="notice"><span><b>Auf der Partner-Plattform, aber nicht für die Abrechnung freigegeben:</b> '+nl.map(function(h){ return esc(h.name||h.key)+(h.billingStartSuggestion?" (Start-Vorschlag "+esc(h.billingStartSuggestion.slice(5,7)+"/"+h.billingStartSuggestion.slice(0,4))+")":""); }).join(" · ")+' – wird nicht verrechnet.</span></div>':'')+
    plTop([{k:"Jetzt zu verrechnen",v:eur0(tOpen),s:tOpen>0.005?"abgelaufene Zeiträume":"nichts fällig",cls:tOpen>0.005?"w":""},{k:"Nächste Abrechnung",v:eur0(tPend),s:next?"am "+esc(de(next)):""},AH.length?{k:"Schon gebucht",v:eur0(AH.reduce(function(a,x){ return a+x.sum; },0)),s:"kommt bis "+esc(vaMon(AH[AH.length-1].month))}:null,{k:"Verrechnet "+F.D.year,v:eur0(tPaid),s:"ohne Stornos"},tRef>0.005?{k:"Zu viel verrechnet",v:eur0(tRef),s:"Gutschrift prüfen",cls:"b"}:null])+
    vaAhead(AH)+
    sec("Häuser",'<span class="muted">Gebühr je Buchung, abgerechnet nach dem Aufenthalt</span>',objs.length?'<ul class="pw pf">'+cards+'</ul>':'<div class="empty">Keine Gebühren im Zeitraum.</div>');
}
/* Kommende Monate (22.12.2026): Gebühren aus schon gebuchten Aufenthalten je Anreisemonat über alle Häuser, auch nächstes Jahr (abgleich.items[].ahead vom Server).
   Lückenlos vom laufenden bis zum letzten gebuchten Monat, abgerechnet wird jeweils am 1. des Folgemonats. */
function vaMon(m){ var d=new Date(m+"-15T12:00:00"); return isNaN(d)?m:d.toLocaleDateString("de-AT",{month:"long",year:"numeric"}); }
function vaMonths(){ var by={}, l=[]; items("valuero").forEach(function(it){ (it.ahead||[]).forEach(function(m){ var x=by[m.month]=by[m.month]||{month:m.month,sum:0,n:0,h:[]}; x.sum+=+m.amount||0; x.n+=+m.bookings||0; if(m.bookings||m.amount) x.h.push({name:it.name,n:+m.bookings||0,sum:+m.amount||0,free:+m.free||0}); }); });
  var ks=Object.keys(by).sort(); if(!ks.length) return l; var d=new Date(ks[0]+"-15T12:00:00"), k;
  for(var i=0;i<24;i++){ k=F.ymd(d).slice(0,7); if(k>ks[ks.length-1]) break; l.push(by[k]||{month:k,sum:0,n:0,h:[]}); d.setMonth(d.getMonth()+1); } return l; }
function vaAhead(l){ if(!l.length) return ""; var mx=Math.max.apply(null,l.map(function(x){ return x.sum; }).concat([0.01])), cur=String(F.D.today||"").slice(0,7);
  return sec("Kommende Monate",'<span class="muted">aus schon gebuchten Aufenthalten, Stornos und neue Buchungen ändern es noch</span>','<ul class="pw pf">'+l.map(function(x){ var id="va-"+x.month, on=!!F.UI.platOpen[id], d=new Date(x.month+"-15T12:00:00"); d.setMonth(d.getMonth()+1); d=F.ymd(d).slice(0,7)+"-01";
    if(!x.n&&!(x.sum>0.005)) return '<li><div class="pf-m va0"><span class="pw-t"><b>'+esc(vaMon(x.month))+'</b></span><span class="pf-s">noch keine Buchung</span></div></li>';
    return '<li class="'+(on?"on":"")+'"><button type="button" class="pf-m" data-act="plvtog:'+id+'" aria-expanded="'+on+'"><span class="pw-t"><b>'+esc(vaMon(x.month))+(x.month===cur?' <span class="tag grey">läuft</span>':'')+'</b><span>'+num(x.n)+(x.n===1?" Buchung":" Buchungen")+'</span></span>'+
      '<span class="pw-v"><b class="num money">'+eur(x.sum)+'</b><u aria-hidden="true"><s style="width:'+Math.max(1.5,x.sum/mx*100).toFixed(1)+'%"></s></u></span><span class="pf-s">'+(x.sum>0.005?'Rechnung am '+esc(de(d)):'nichts zu verrechnen')+'</span>'+chev(on)+'</button>'+
      (on?'<div class="pf-mo">'+x.h.map(function(h){ return '<div><span>'+esc(h.name)+(h.free>0.005?' <span class="muted">· '+eur(h.free)+' vor Abrechnungsbeginn, wird nicht verrechnet</span>':'')+'</span><span class="muted">'+num(h.n)+(h.n===1?" Buchung":" Buchungen")+'</span><b class="num money">'+eur(h.sum)+'</b></div>'; }).join("")+'</div>':'')+'</li>'; }).join("")+'</ul>'); }
function vaObj(key){ return ((P().valuero||{}).objects||[]).find(function(o){ return o.key===key; }); }
/* Gesperrtes Objekt (Daten fehlen, Datumsbasis, Umstellung/Freigabe/Abrechnungsbeginn offen): Hinweis + Ein-Klick-Vorschlag, dazu Hinweise ohne Aktion */
function vaBlock(key,it){
  if(!it) return "";
  var p=it.proposal;
  return (it.blocked?'<div class="pl-block"><span>'+esc(it.blocked)+'</span>'+(p?'<button class="btn primary" data-act="vaprop:'+esc(key)+'">'+esc(p.label||"Prüfen")+'</button>':(it.missing?'<button class="btn" data-act="reload">Neu laden</button>':''))+'</div>':'')+
    ((it.notes||[]).length?'<ul class="pl-notes">'+it.notes.map(function(n){ return '<li>'+esc(n)+'</li>'; }).join("")+'</ul>':'');
}
function vaPost(body,msg){ BUSY["v"+body.key]=1; F.render();
  return F.api("/admin/api/billing",{body:body}).then(function(j){ delete BUSY["v"+body.key]; if(!okRes(j)){ F.toast("Nicht gespeichert: "+((j&&j.error)||"unbekannt"),true); F.render(); return; } BILL=j.billing||BILL; F.toast(msg); F.load(true); })
    .catch(function(){ delete BUSY["v"+body.key]; F.toast("Keine Verbindung zum Server",true); F.render(); }); }
/* Ein-Klick-Vorschläge (nur auf ausdrücklichen Klick; Rechnungen bleiben unverändert) */
F.action("vaprop",function(key){
  var it=item("valuero:"+key), p=it&&it.proposal; if(!p) return;
  var lines=(p.lines||[]).map(function(l){ return '<li>'+esc(l)+'</li>'; }).join("");
  if(p.op==="vastart"&&!p.start){
    F.modal('<form data-form="vastart" data-key="'+esc(key)+'" class="stackf"><div class="row-between"><h2 style="font-size:19px">Abrechnungsbeginn · '+esc(it.name||key)+'</h2>'+F.btnClose()+'</div>'+(lines?'<ul class="pl-notes" style="margin:0">'+lines+'</ul>':'')+
      '<label class="fl">Erster Anreisemonat, der verrechnet wird<input class="f" type="month" name="m" required value="'+esc(F.D.today.slice(0,7))+'"></label>'+
      '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Übernehmen</button></span></div></form>',"narrow"); return; }
  var title=p.title||(p.op==="vastart"?"Abrechnungsbeginn · "+(it.name||key):(it.name||key)+" prüfen");
  F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">'+esc(title)+'</h2>'+F.btnClose()+'</div>'+(it.blocked?'<p class="muted" style="margin:0">'+esc(it.blocked)+'</p>':'')+(lines?'<ul class="pl-notes" style="margin:0">'+lines+'</ul>':'')+
    (p.op==="vaswitch"?'<p class="muted" style="margin:0;font-size:13px">Es wird nichts storniert und keine Rechnung geändert. Gespeichert wird nur, was je Anreisemonat schon verrechnet ist – das wird ab der nächsten Abrechnung abgezogen und auf der Rechnung ausgewiesen.</p>':'')+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" data-act="vapropok:'+esc(key)+'">'+esc(p.label||"Übernehmen")+'</button></span></div></div>',"wide");
});
F.action("vapropok",function(key){
  var it=item("valuero:"+key), p=it&&it.proposal; if(!p) return; F.closeModal();
  if(p.op==="vaswitch") vaPost({op:"vaswitch",key:key},"Umstellung übernommen – ab jetzt nach Anreise");
  else if(p.op==="vaack") vaPost({op:"vaack",key:key,liveSince:p.liveSince||undefined,src:p.src||undefined},"Bestätigt – Verrechnen wieder möglich");   /* Freigabe und Quellenwechsel auf einen Klick */
  else if(p.op==="vastart") vaPost({op:"vastart",key:key,start:p.start},"Abrechnungsbeginn gespeichert");
});
F.form("vastart",function(f){ var key=f.getAttribute("data-key"), m=String(f.m.value||""); if(!/^\d{4}-\d{2}$/.test(m)) return; F.closeModal(); vaPost({op:"vastart",key:key,start:m+"-01"},"Abrechnungsbeginn gespeichert"); });
F.action("vaswitchundo",function(key){ F.confirm("Umstellung auf Anreise für "+key+" zurücknehmen? Danach gibt es bis zur erneuten Bestätigung kein Verrechnen.","Zurücknehmen",function(){ vaPost({op:"vaswitch",key:key,undo:true},"Umstellung zurückgenommen"); },true); });
F.action("vacatch",function(key){ var it=item("valuero:"+key); if(!it||!it.catchupAction) return; var pre=JSON.parse(JSON.stringify(it.catchupAction)); pre.onDone=function(){ loadBill(); }; F.openInvoice(pre); });
F.action("plvtog",function(k){ F.UI.platOpen[k]=!F.UI.platOpen[k]; F.render(); });
F.action("plvbill",function(key){
  var o=vaObj(key), it=item("valuero:"+key); if(!o) return;
  if(!it){ F.toast("Abgleich noch nicht geladen – bitte neu laden",true); return; }   /* nie die ganze Jahresprovision ohne Abgleich verrechnen */
  if(it.blocked){ F.toast(it.blocked,true); return; }
  var open=+it.unbilled||0; if(!(open>0.005)){ F.toast("Noch nichts fällig – VALUERO wird am 1. nach Aufenthalt verrechnet (bis Ende 2026 quartalsweise, ab 2027 monatlich)"+(it&&it.nextBilling?" (nächste Abrechnung "+de(it.nextBilling)+")":"")); return; }
  if(!F.D.sev){ F.confirm("Die Buchhaltung ist gerade nicht erreichbar. "+eur(open)+" für "+o.name+" nur als verrechnet vermerken (ohne Rechnung)?","Nur vermerken",function(){
      BUSY["v"+key]=1; F.render();
      F.api("/admin/api/billing",{body:{op:"invoice",key:"valuero:"+key,invoice:{id:"",nr:"",gross:open,date:F.D.today,label:(o.name||key)+" (ohne Rechnung)",from:it&&it.action&&it.action.after.billing.from,to:it&&it.action&&it.action.after.billing.to,src:it&&it.action&&it.action.after.billing.src,basis:it&&it.action&&it.action.after.billing.basis}}}).then(function(j){
        delete BUSY["v"+key]; if(!okRes(j)){ F.toast("Speichern fehlgeschlagen",true); F.render(); return; } F.toast(o.name+" als verrechnet vermerkt"); F.load(true);
      }).catch(function(){ delete BUSY["v"+key]; F.toast("Keine Verbindung zum Server",true); F.render(); });
    }); return; }
  var pre=it&&it.action?JSON.parse(JSON.stringify(it.action)):{title:"Rechnung · VALUERO-Gebühren",contactName:o.name||"",headText:"Vermittlungsgebühren VALUERO "+F.D.year+".",
    items:[{name:"VALUERO Vermittlungsgebühren "+F.D.year,text:(o.ratesLabel?o.ratesLabel+" · ":"")+"lt. Buchungsaufstellung",qty:1,priceGross:open,taxRate:20}],after:{billing:{key:"valuero:"+key,label:o.name||key}}};
  F.openInvoice(pre);
});
F.action("plvundo",function(key){
  var o=vaObj(key); if(!o) return;
  loadBill().then(function(){
    var recs=billRecs("valuero:"+key), last=recs[recs.length-1];
    if(!last){ F.toast("Keine Abrechnung zum Zurücknehmen gefunden",true); return; }
    if(String(last.date||"").slice(0,4)!==String(F.D.year)){ F.toast("Die letzte Abrechnung stammt aus "+String(last.date||"").slice(0,4)+". Wechsle dorthin, um sie zurückzunehmen.",true); return; }
    F.confirm("Letzte Abrechnung für "+o.name+" ("+(last.nr||"ohne Rechnung")+", "+eur(last.gross)+" vom "+de(last.date)+") zurücknehmen?"+(last.id?" Die Rechnung musst du selbst unter Finanzen › Rechnungen stornieren.":""),"Zurücknehmen",function(){
      BUSY["v"+key]=1; F.render();
      F.api("/admin/api/billing",{body:{op:"unbill",key:"valuero:"+key}}).then(function(j){
        delete BUSY["v"+key];
        if(!okRes(j)){ F.toast("Rückgängig fehlgeschlagen: "+((j&&j.error)||"unbekannt"),true); F.render(); return; }
        F.toast("Abrechnung zurückgenommen",false,last.id&&F.sevOpenInvoice?"Rechnung öffnen":null,last.id&&F.sevOpenInvoice?function(){ F.sevOpenInvoice(last.id); }:null);
        F.load(true);
      }).catch(function(){ delete BUSY["v"+key]; F.toast("Keine Verbindung zum Server",true); F.render(); });
    },true);
  });
});

/* ---------- Ansicht ---------- */
var LINKS={kochdu:["https://www.kochdu.at/admin","kochdu-Admin"],kantineur:["https://www.kantineur.at","kantineur.at"],blitz:["https://www.blitzdings.co.at/admin","Blitzdings-Admin"]};
F.action("pltab",function(t){ var x=String(t).split("~"); t=x[0]; if(!TABS.some(function(y){return y[0]===t;})) t="ueb"; if(t==="valuero"&&x[1]) F.UI.platOpen[x[1]]=true; F.UI.plat=t; F.ls("fsc_plat_tab",t); if(F.current!=="plat") F.go("plat"); else { F.render(); window.scrollTo(0,0); }
  if(t==="blitz"&&x[1]&&F.actions.bkshow) F.actions.bkshow(x[1]); });   /* blitz~<id>: Buchung gleich öffnen */
function vPlat(){
  var tab=F.UI.plat, nc=newCounts(), p=P();
  var subnav='<nav class="subnav pl-sub" aria-label="Plattformen">'+TABS.map(function(t){ var n=nc[TAB2SEEN[t[0]]]||(t[0]==="ski"&&F.skikaiserOffen?F.skikaiserOffen():0); return '<button type="button" data-act="pltab:'+t[0]+'" aria-current="'+(t[0]===tab)+'">'+t[1]+(n?'<b>'+n+'</b>':'')+'</button>'; }).join("")+'</nav>';
  var src={kochdu:p.kochdu,kantineur:p.kantineur,blitz:p.blitzdings,valuero:p.valuero}[tab];
  var right=LINKS[tab]&&(tab==='kantineur'||!F.views.some(function(v){ return v.id===(tab==='blitz'?'blitzdings':tab); }))?ext(LINKS[tab][0],LINKS[tab][1]+' öffnen'):'';   /* kochdu und Blitzdings: „Verwalten“ liegt im Umschalter */
  var subs={ueb:"Was jedes Produkt "+esc(F.D.year)+" bringt und wo du etwas tun musst.",druck:"Was der Online-Druckshop bringt.",kochdu:"Bestellplattform für Restaurants.",kantineur:"Digitale Kasse für Vereine und Kantinen.",blitz:"Fotobox-Verleih.",valuero:"Vermittlung von Ferienhäusern.",ski:"Das Skispiel fürs Handy.",hg:"Idle-Game für iOS mit Edelweiß-Paketen (Einmalkäufe)."};
  var body=tab==="kochdu"?vKochdu():tab==="kantineur"?vKantineur():tab==="blitz"?vBlitz():tab==="valuero"?vValuero():tab==="ski"?(F.skikaiserView?F.skikaiserView():F.nk.empty("snow","Skikaiser-Modul fehlt","","warn")):tab==="druck"?vDruck():tab==="hg"?(F.huettengaudiView?F.huettengaudiView():F.nk.empty("snow","Hüttengaudi-Modul fehlt","","warn")):vUeb();
  var NM={ueb:"Plattformen",kochdu:"kochdu",kantineur:"Kantineur",blitz:"Blitzdings",valuero:"VALUERO",ski:"Skikaiser",druck:"Druckshop",hg:"Hüttengaudi"};
  return F.head(NM[tab]||"Plattformen",subs[tab]+(src&&src.fetchedAt?' <span class="muted">· '+esc(stamp(src.fetchedAt))+'</span>':''),right?'<div class="row wrap pl-head-r">'+right+'</div>':'')+subnav+F.plSeg(tab,"zahlen")+body;
}
F.view({id:"plat",label:"Plattformen",short:"Plattf.",icon:"plat",order:70,
  count:function(){ var n=newCounts(); return (n.kochdu||0)+(n.blitz||0)+(n.valuero||0); },
  render:vPlat,
  after:function(){ setTimeout(function(){ var nv=document.querySelector('.pl-sub'), on=nv&&nv.querySelector('[aria-current="true"]'); if(!on||nv.scrollWidth<=nv.clientWidth) return; var a=nv.getBoundingClientRect(), b=on.getBoundingClientRect(); nv.scrollLeft+=b.left-a.left-(a.width-b.width)/2; },0);   /* Handy: gewählte Plattform in der Leiste sichtbar */
    var k=TAB2SEEN[F.UI.plat]; if(k&&clearSeen(k)) setTimeout(F.renderNav,0); if(F.UI.plat==="blitz"&&F.blitzKalAfter) F.blitzKalAfter(); if((F.UI.plat==="ueb"||F.UI.plat==="druck")&&(!PRS||Date.now()-PRS_AT>300000)) loadPrint().then(function(r){ if(r&&F.current==="plat") F.render(); }); if(!BILL) loadBill().then(function(b){ if(b&&F.current==="plat") F.render(); }); }
});

/* Schnellsuche: Restaurants, Buchungen, Objekte */
F.searcher(function(q){
  var p=P(), out=[];
  ((p.kochdu||{}).restaurants||[]).forEach(function(r){ if(String(r.name||"").toLowerCase().indexOf(q)>-1) out.push({group:"Plattformen",label:"kochdu · "+r.name,sub:"Bar offen "+eur(c2e(r.barOpenCents)),act:"pltab:kochdu~"+r.id}); });
  ((p.blitzdings||{}).upcoming||[]).forEach(function(b){ if((String(b.customerName||"")+" "+(b.reference||"")+" "+(b.package||"")+" "+(b.location||"")).toLowerCase().indexOf(q)>-1) out.push({group:"Plattformen",label:"Blitzdings · "+(b.customerName||"Buchung"),sub:de(String(b.eventDate||"").slice(0,10))+" · "+(b.package||"")+" · "+eur(c2e(b.totalCents)),act:(F.actions.bkshow?"bkshow:":"pltab:blitz~")+b.id}); });
  ((p.valuero||{}).objects||[]).forEach(function(o){ if(String(o.name||"").toLowerCase().indexOf(q)>-1) out.push({group:"Plattformen",label:"VALUERO · "+o.name,sub:num(o.feeBookings)+" Buchungen",act:"pltab:valuero~"+o.key}); });
  [["kochdu","kochdu"],["kantineur","Kantineur"],["blitzdings","Blitzdings","blitz"],["valuero","VALUERO"],["skikaiser","Skikaiser","ski"]].forEach(function(t){ if(t[0].indexOf(q)===0) out.push({group:"Plattformen",label:t[1],sub:"Plattform öffnen",act:"pltab:"+(t[2]||t[0])}); });
  if(["druckshop","druck"].some(function(n){ return n.indexOf(q)===0; })) out.push({group:"Plattformen",label:"Druckshop",sub:"Umsatz & Marge",act:"pltab:druck"});
  return out.slice(0,8);
});
/* ── Neues Design Plattformen (Simon 03.12.2026: „alles in dem Stil wie der Druckshop“) ──
   Reiter als Chips (aktiv = var(--ink) gefüllt, Zähler als Plakette), Haupt-Kachel Indigo mit Fortschritt, Kacheln ohne Rahmen,
   Plattform-Karten mit Symbol-Kachel und Status-Pille, Termine/Objekte/Prüfpunkte als ruhige Zeilen, Datums-Kachel rund. Skikaiser/Hüttengaudi laufen im selben Container. */
F.css(
'.view-plat .subnav.pl-sub{gap:8px;margin:2px 0 16px;padding:2px 2px 6px}'+
'.view-plat .subnav.pl-sub>button{height:38px;min-height:38px;padding:0 14px;border:0;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);color:var(--ink-2);font-size:14px;font-weight:700}'+
'.view-plat .subnav.pl-sub>button[aria-current="true"],.view-plat .subnav.pl-sub>button[aria-current="true"]:hover{background:var(--ink);color:var(--ground);box-shadow:none}'+
'.view-plat .subnav.pl-sub>button b{min-width:20px;height:20px;font-family:var(--f-body);font-size:11px;font-weight:800}'+
'.view-plat .kpis{gap:12px;margin-bottom:20px}'+
'.view-plat .kpis:has(>.kpi.hero){grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr))}'+
'.view-plat .kpi{border:0;border-radius:22px;box-shadow:var(--card-sh);padding:16px 18px;align-content:start;transition:transform .12s,box-shadow .15s}'+
'.view-plat button.kpi:hover{box-shadow:var(--card-sh-hi)}.view-plat button.kpi:active{transform:scale(.97)}'+
'.view-plat .kpi .k{font-size:13px;font-weight:600;color:var(--ink-3);text-transform:none;letter-spacing:0}'+
'.view-plat .kpi .v{font-family:var(--f-body);font-size:28px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}'+
'.view-plat .kpi .s{font-size:12.5px}'+
'.view-plat .kpi.hero{background:#1d5068;color:#fff;box-shadow:0 10px 26px rgba(79,91,213,.28)}'+
'.view-plat .kpi.hero .k,.view-plat .kpi.hero .s{color:#fff;opacity:.9}.view-plat .kpi.hero .v,.view-plat .kpi.hero .v *,.view-plat .kpi.hero .s *{color:#fff!important}'+
'.view-plat .kpi .pl-prog{display:block;height:6px;margin:6px 0 2px;border-radius:99px;background:var(--sunk);overflow:hidden}.view-plat .kpi .pl-prog s{display:block;height:100%;border-radius:99px;background:var(--ok)}'+
'.view-plat .kpi.hero .pl-prog{background:rgba(255,255,255,.25)}.view-plat .kpi.hero .pl-prog s{background:#fff}'+
'.view-plat .panel .kpi.panel{box-shadow:none;background:var(--sunk);border-radius:16px}'+
'.view-plat .pl-cards{gap:12px;margin-bottom:22px}'+
'.view-plat .pl-card{border:0;border-radius:20px;box-shadow:var(--card-sh);padding:16px;gap:10px;transition:transform .12s,box-shadow .15s}'+
'.view-plat .pl-card:hover{border-color:transparent;box-shadow:var(--card-sh-hi)}.view-plat button.pl-card:active{transform:scale(.985)}'+
'.view-plat .pl-card .pl-t{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:12px}'+
'.view-plat .pl-card .pl-tt{display:grid;gap:1px;min-width:0}.view-plat .pl-card .pl-tt .muted{text-align:left;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.view-plat .pl-card h3{font-size:15px;font-weight:700}'+
'.view-plat .pl-fig{border-top:1px solid var(--line);padding-top:10px}.view-plat .pl-fig dd{font-family:var(--f-body);font-weight:700}'+
'.view-plat .pl-quote{border:0;border-radius:20px;box-shadow:var(--card-sh);margin-bottom:20px}.view-plat .pl-quote .bar{height:8px;border-radius:99px}.view-plat .pl-quote .bar i{border-radius:99px}'+
'.view-plat .pl-track{height:10px}'+
'.view-plat .pl-ck{padding:12px 18px;border-bottom-color:var(--line)}.view-plat .pl-ck.bad{background:color-mix(in srgb,var(--bad-soft) 70%,transparent)}'+
'.view-plat .pl-ck>.tag,.view-plat .pl-bk .tag,.view-plat .pl-objh .tag,.view-plat .pl-tbl .tag{border-radius:99px;border:0}'+
'.view-plat .pl-bk{padding:14px 18px}'+
'.view-plat .pl-date{border:0;border-radius:14px;background:var(--glow-soft);color:var(--glow);padding:7px 0}.view-plat .pl-date b{font-family:var(--f-body);font-weight:800}.view-plat .pl-date span{color:inherit;opacity:.85;font-weight:700}'+
'.view-plat .pl-bk .pl-amt{font-family:var(--f-body);font-weight:800}'+
'.view-plat .pl-objh .pl-tog h3{font-size:15px;font-weight:700}'+
'.view-plat .pl-refund,.view-plat .pl-block{border-radius:14px}'+
'.view-plat .pl-months table{border:0;border-radius:14px;background:var(--sunk)}'+
'.view-plat .pl-docs .pl-doc{border:0;border-radius:18px;background:var(--sunk);transition:transform .12s}.view-plat .pl-docs .pl-doc:active{transform:scale(.98)}'+
'.view-plat .nk-group.pl-in{box-shadow:none;background:none;margin:0 -18px -8px;border-radius:0}.view-plat .nk-group.pl-in>.nk-card{padding:12px 18px}'+
'.view-plat .panel .empty{color:var(--ink-3);text-align:center}'+
'.view-plat .pl-note{margin-top:4px}'+
'@media (max-width:900px){'+
  '.view-plat .kpi .v{font-size:24px}'+
  '.view-plat .kpi.hero{flex-basis:84%}'+
  '.view-plat .subnav.pl-sub{margin-left:-16px;margin-right:-16px;padding-left:16px;padding-right:16px}'+
  '.view-plat .subnav.pl-sub>button{height:40px;min-height:40px}'+
  '.view-plat .pl-card{padding:14px}'+
'}'+
'@media (prefers-reduced-motion:reduce){.view-plat .kpi,.view-plat .pl-card,.view-plat .pl-doc{transition:none}.view-plat button.kpi:active,.view-plat button.pl-card:active{transform:none}}'
);
/* Klapphandy aufgeklappt: Reiter, Zahlen und erste Liste ohne Leerraum dazwischen – der Inhalt beginnt im oberen Drittel */
F.duoCss(':root .view-plat .subnav.pl-sub{margin:0;padding:2px 0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}:root .view-plat .subnav.pl-sub>button{height:42px;min-height:42px;flex:none}.view-plat>.oa-seg{margin:0}.view-plat .pw-sum{margin:2px 0 4px;gap:8px 40px}.view-plat .pw-sum b{font-size:28px}.view-plat .pw,.view-plat .nk-needs,.view-plat .nk-kpis{margin-bottom:0}'+
  '.view-plat .pw-m{padding:12px 0 12px 16px}.view-plat .pf-m{min-height:56px;padding-block:10px}.view-plat .pf-m.va0{min-height:0}.view-plat .pf-ba .btn{min-height:42px}');
F.css('@media (max-width:900px){.view-plat .subnav.pl-sub{margin-bottom:0}.view-plat>.oa-seg{margin-bottom:0}}@media (max-width:900px),(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){:root .view-plat .panel-h .btn,.view-plat .pf-more :is(.btn,.link){min-height:42px}}');
})();
