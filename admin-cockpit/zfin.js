/* Finanzen (eigene Buchhaltung): eigene Navigation links (Übersicht, Angebote, Rechnungen, Belege, Bank, Steuern, Verwalten),
   Tabellen, Rechnung als eigene Seite mit PDF links und Details rechts.
   Nutzt die vorhandenen Aktionen (senden, Zahlung, Mahnung, Storno, Beleg, Bank-Zuordnung …) und Unterseiten (UVA, U1, JAB, Prognose, Firma & Einstellungen). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, eur=F.eur, eur0=F.eur0, de=F.de, UI=F.UI;
function deShort(v){ var m=String(v||"").match(/^(\d{4})-(\d{2})-(\d{2})/); return m?m[3]+"."+m[2]+"."+m[1].slice(2):""; }
UI.fin=UI.fin||"dash";   // Finanzen öffnet immer mit der Übersicht (Simon 12.11.2026) – Sprünge aus anderen Bereichen setzen UI.fin vorher selbst
(function(){ var _go=F.go; F.go=function(id){ if(F.current==="geld"&&id!=="geld") UI.fin="dash"; return _go.apply(this,arguments); }; })();
if(/^(fa|steuer|uva|u1|jab|anlagen|prognose)(:|$)/.test(UI.fin)) UI.fin="dash";   // Steuerliches ist jetzt der eigene Menüpunkt „Finanzamt“
if(/^invd(:|$)/.test(UI.fin)&&!UI.fin.split(":")[1]) UI.fin="inv";   // Detailseite ohne Rechnung nie wiederherstellen
var C={tx:null,vou:{},cn:null,busy:{}};
var IC={
  dash:'<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/>',
  orders:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  inv:'<path d="M3 7h18v12H3z"/><path d="M3 7l3-3h12l3 3"/>',
  vou:'<path d="M6 3h12v18H6z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  bank:'<path d="M3 10h18L12 4z"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  tax:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  ct:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  prod:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  sync:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  set:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  back:'<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  dl:'<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  cash:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
  left:'<path d="m15 18-6-6 6-6"/>', right:'<path d="m9 18 6-6-6-6"/>',
  id:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.4 1.7-2 3-2s2.4.6 3 2M14 10h4M14 14h3"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><path d="M12 17h.01"/>',
  cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  chevD:'<path d="m6 9 6 6 6-6"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  up:'<path d="M12 20V9"/><path d="m7 14 5-5 5 5"/><path d="M5 4h14"/>',
  rules:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
};
/* eigene Finanz-Symbole, sonst die gemeinsamen aus FSC.icons */
function ic(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(IC[k]||F.icons[k]||"")+'</svg>'; }
/* Navigation */
var NAV=[
  {id:"dash",label:"Übersicht",icon:"dash"},
  {id:"review",label:"Zur Prüfung",icon:"tag"},   /* Vorschläge statt automatischer Buchungen (zreview.js) */
  {id:"orders",label:"Angebote",icon:"orders",sub:[["orders","Angebote"]]},   /* „Aufträge“ sind im Cockpit die Projekte (Seitenleiste) */
  {id:"inv",label:"Rechnungen",icon:"inv",sub:[["inv","Alle"],["wkr","Wiederkehrend"],["dun","Mahnungen"],["cn","Gutschriften"]]},
  {id:"vou",label:"Belege",icon:"vou",sub:[["vou","Alle"],["rvou","Wiederkehrend"]]},
  {id:"bank",label:"Bank & Kasse",icon:"bank",sub:[["bank","Kontoumsätze"],["open","Nicht zugeordnet"],["pay","Zahlungsaufträge"],["kasse","Kassenbuch"]]},
  {sep:"Verwalten"},
  {id:"ct",label:"Kontakte",icon:"ct"},
  {id:"prod",label:"Produkte",icon:"prod"},
  {id:"abgl",label:"Plattformen verrechnen",icon:"sync"},   /* Abgleich Plattformen ↔ Rechnungen (war seit 15.10.2026 nicht mehr erreichbar) */
  {id:"lock",label:"Festschreiben",icon:"lock"},
  {id:"archiv",label:"Archiv (7 Jahre)",icon:"dl"},   /* Jahres-ZIP mit allen PDFs, Belegen, Bank – Aufbewahrungspflicht, sevDesk endet */
  {id:"mydata",label:"Meine Daten",icon:"id"},
  {id:"umstieg",label:"Firma & Einstellungen",icon:"set"}
];
function groupOf(p){ for(var i=0;i<NAV.length;i++){ var n=NAV[i]; if(n.id===p) return n.id; if(n.sub&&n.sub.some(function(s){return s[0]===p;})) return n.id; } return p; }
function sidebar(){
  var cur=UI.fin, g=groupOf(cur.split(":")[0]);
  return '<nav class="fsd-nav" aria-label="Finanzen"><button type="button" class="fsd-search" data-act="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>Suchen<kbd>⌘K</kbd></button>'+NAV.map(function(n){
    if(n.sep) return '<div class="fsd-sep">'+esc(n.sep)+'</div>';
    var on=g===n.id;
    return '<button type="button" class="fsd-i'+(on?" on":"")+'" data-act="fin:'+n.id+'">'+ic(n.icon)+'<span>'+esc(n.label)+(n.id==="review"&&F.reviewCount&&F.reviewCount()?' <b class="rv-cnt">'+F.reviewCount()+'</b>':'')+'</span></button>'+
      (on&&n.sub&&n.sub.length>1&&n.id!=="orders"?'<div class="fsd-sub">'+n.sub.map(function(s){ return '<button type="button" class="'+(cur.split(":")[0]===s[0]?"on":"")+'" data-act="fin:'+s[0]+'">'+esc(s[1])+'</button>'; }).join("")+'</div>':'');
  }).join("")+'<button type="button" class="fsd-i fsd-help" data-act="help">'+ic("help")+'<span>Hilfe</span><kbd>?</kbd></button></nav>';
}
/* iPhone Duo aufgeklappt: Finanz-Menü als eine Zeile Reiter statt Spalte (195 px mehr Breite für Listen und Beträge), Unterseiten darunter,
   Verwalten unter „Mehr“ – gleiche Seiten und Sprungziele wie links am Mac */
function duo(){ return !!(F.duo&&F.duo()); }
function duoNav(){
  var p=UI.fin.split(":")[0]; if(p==="invd") p="inv"; var g=groupOf(p), n=NAV.find(function(x){ return x.id===g; })||{}, sep=0, top=NAV.filter(function(x){ if(x.sep) sep=1; return !sep; }), rest=top.indexOf(n)<0&&n.label;
  return '<nav class="fsd-dn" aria-label="Finanzen"><div class="fsm-nav">'+top.map(function(x){ return '<button type="button" data-act="fin:'+x.id+'"'+(g===x.id?' aria-current="page"':'')+'>'+esc(x.label)+(x.id==="review"&&F.reviewCount&&F.reviewCount()?' <b>'+F.reviewCount()+'</b>':'')+'</button>'; }).join("")+
    '<button type="button" data-act="fmore" aria-haspopup="dialog"'+(rest?' aria-current="page"':'')+'>'+esc(rest||"Mehr")+ic("chevD")+'</button></div>'+
    (UI.fin.split(":")[0]!=="invd"&&n.sub&&n.sub.length>1?'<div class="fsd-ds">'+n.sub.map(function(x){ return '<button type="button" data-act="fin:'+x[0]+'"'+(p===x[0]?' aria-current="true"':'')+'>'+esc(x[1])+'</button>'; }).join("")+'</div>':'')+'</nav>'; }
/* auch von außerhalb (Heute, Suche, Feed „Ansehen“): erst zu Finanzen wechseln */
F.action("fin",function(p){ var tx=String(p).split(":")[0]; if(/^(fa|steuer|uva|u1|jab|anlagen|prognose)$/.test(tx)&&F.actions.fatab){ F.actions.fatab(tx==="fa"?"start":tx==="steuer"?"details":tx); return; } if(/^invd/.test(p)&&!p.split(":")[1]) p="inv"; UI.fin=p; if(!/^invd/.test(p)) F.ls("fsc_fin_page",p.split(":")[0]); UI.fpg=0; if(F.current!=="geld"){ F.go("geld"); return; } F._forceRender=true; F.render(); window.scrollTo(0,0); });

/* Status-Pillen */
/* Druckshop-Entwurf (src/printId vom Server, fehlt bei altem Server → wie bisher normaler Entwurf) */
function isPrintDraft(i){ return !!i&&i.status===100&&i.src==="print"; }
/* bezahlt = wirklich bezahlt: stornierte Originale (intern Status 1000) und Stornorechnungen nicht */
function isPaidInv(i){ return i.status===1000&&!i.cancelled&&!i.writtenOff&&i.type!=="SR"; }
function pill(kind,label){ return '<span class="fsd-pill '+kind+'">'+esc(label)+'</span>'; }
/* teilbezahlt: Status 750 oder schon ein Teil eingegangen (offen < brutto) */
function isPart(i){ return !i.cancelled&&i.type!=="SR"&&i.status!==100&&i.status!==1000&&i.open>0.005&&(i.status===750||i.open<Math.abs(+i.gross||0)-0.005); }
function invPill(i){
  if(i.cancelled) return pill("grey","Storniert");
  if(i.type==="SR") return pill("grey","Storno");
  if(i.status===100) return pill("draft","Entwurf");
  if(i.writtenOff) return pill("grey","Ausgebucht");
  if(i.status===1000) return pill("paid","Bezahlt");
  if(i.mpaid) return pill("paid","Bei Mollie bezahlt");   /* Zahlungslink bezahlt, Auszahlung offen – verbucht wird mit dem Mollie-Abruf */
  if(isPart(i)) return pill(i.overdue?"due":"part",i.overdue?"Teilbezahlt · fällig":"Teilbezahlt");
  if(i.sepa) return pill("open","Lastschrift");
  if(i.overdue) return pill("due","Fällig");
  return pill("open","Offen");
}
function relDue(i){
  if(i.status===100||!i.due) return '<span class="m">– – –</span>';
  if(i.status===1000||i.cancelled||i.type==="SR") return '<span class="fsd-strike">'+de(i.due)+'</span>';
  var d=Math.round((new Date(i.due+"T12:00:00")-new Date(F.D.today+"T12:00:00"))/864e5);
  if(i.sepa) return '<span style="color:var(--sd-ink2)">wird eingezogen</span>';
  if(d<0) return '<span class="fsd-due">Seit '+(-d)+' Tag'+(d===-1?"":"en")+'</span>';
  if(d===0) return '<span class="fsd-due">Heute</span>';
  return '<span style="color:var(--sd-ink2)">In '+d+' Tag'+(d===1?"":"en")+'</span>';
}
/* Simon 14.12.2026: welche Mahnstufe ist raus und wann (letzte versendete Mahnung) */
var DUN_N=["Zahlungserinnerung","1. Mahnung","2. Mahnung"];
function dunLbl(i){ var m=i.lastDun, lv=(m&&m.level)||i.dunning||0; if(!lv) return '';
  var dd=m&&m.date?Math.round((new Date(F.D.today+"T12:00:00")-new Date(m.date+"T12:00:00"))/864e5):null;
  return '<div class="sub fsd-dunl" title="'+esc((m&&m.nr?m.nr+" · ":"")+(m&&m.count>1?m.count+" Mahnungen versendet":"zuletzt versendete Mahnung"))+'">'+esc(DUN_N[Math.min(3,lv)-1]||(lv+". Stufe"))+(m&&m.date?' · '+de(m.date)+(dd!=null&&dd>=0?' ('+(dd===0?'heute':'vor '+dd+' Tag'+(dd===1?'':'en'))+')':''):'')+'</div>'; }
function pager(n,per){ var pg=UI.fpg||0, pages=Math.max(1,Math.ceil(n/per)); if(pages<=1) return ''; return '<div class="fsd-pager"><button type="button" data-act="fpg:'+(pg-1)+'"'+(pg<=0?" disabled":"")+' aria-label="Vorherige Seite">'+ic("left")+'</button><span>'+(pg*per+1)+' – '+Math.min(n,(pg+1)*per)+' von '+n+'</span><button type="button" data-act="fpg:'+(pg+1)+'"'+(pg>=pages-1?" disabled":"")+' aria-label="Nächste Seite">'+ic("right")+'</button></div>'; }
F.action("fdl",function(id){ location.href="/admin/api/sevdesk/pdf?id="+encodeURIComponent(id)+"&dl=1"; });
F.action("fpg",function(v){ UI.fpg=Math.max(0,+v||0); F.render(); });
function tabs(act,cur,list){ return '<div class="fsd-tabs">'+list.map(function(t){ return '<button type="button" data-act="'+act+':'+t[0]+'" aria-pressed="'+(cur===t[0])+'">'+esc(t[1])+(t[2]!=null?' <span class="n">'+t[2]+'</span>':'')+'</button>'; }).join("")+'</div>'; }
function head(title,sub,btns){ return '<div class="fsd-head"><div><h1>'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div><div class="fsd-btns">'+(btns||"")+'</div></div>'; }
/* lange Erklärung: am aufgeklappten Duo kurze Unterzeile im Kopf, der ganze Satz steht lesbar in der Seite */
function headL(title,kurz,lang,btns){ return duo()?head(title,kurz,btns)+'<p class="fsd-lead">'+lang+'</p>':head(title,lang,btns); }
function search(key,ph){ return '<input class="f fsd-q" data-fq="'+key+'" data-keepfocus="fq'+key+'" placeholder="'+esc(ph)+'" value="'+esc(UI["fq_"+key]||"")+'">'; }
F.listen("input","[data-fq]",function(el){ UI["fq_"+el.getAttribute("data-fq")]=el.value; UI.fpg=0; clearTimeout(el._t); el._t=setTimeout(F.render,220); });
function sevOk(){ return !!(F.D&&F.D.sev); }
function noSev(){ return '<div class="notice">Die Buchhaltung antwortet gerade nicht. <button class="btn" data-act="reload">Neu laden</button></div>'; }

/* ---------- Übersicht (Dashboard) ---------- */
function vouLoad(){ var y=String(F.D.year); if(C.vou[y]||C.busy["v"+y]) return; C.busy["v"+y]=1;
  var fail=function(){ C.busy["v"+y]=0; C.vouErr=(C.vouErr||0)+1; if(C.vouErr<6) setTimeout(function(){ vouLoad(); },C.vouErr*4000); else { C.vou[y]={ok:false}; F.render(); } };
  F.api("/admin/api/sev/vouchers?year="+y).then(function(j){ if(!j||!j.ok) return fail(); C.busy["v"+y]=0; C.vouErr=0; C.vou[y]=j; F.render(); }).catch(fail); }

/* Ertrag/Aufwand-Diagramm: Raster mit Beträgen, abgerundete Balken (Aufwand + Abschreibung gestapelt), Ergebnis-Linie,
   aktueller Monat markiert, kommende Monate blass; Drüberfahren/Antippen zeigt die Zahlen des Monats */
var MNL=["Jänner","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"], MNS=["Jän","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"];
var CH=null;
function niceMax(v){ if(v<=0) return 1000; var p=Math.pow(10,Math.floor(Math.log10(v))), n=v/p; return (n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p; }
function chTip(i){ if(!CH) return ""; var r=CH.rev[i], e=CH.exp[i], a=CH.afa[i], g=r-e-a, f=CH.y+"-"+String(i+1).padStart(2,"0")>F.D.today.slice(0,7), md=CH.mode||"all", bs=CH.gross?" brutto":" netto";
  var sr='<span><i style="background:var(--ok)"></i>'+(md==="rev"?"Umsatz":"Ertrag")+bs+' '+eur(r)+'</span>', se='<span><i style="background:var(--bad)"></i>'+(md==="exp"?"Ausgaben":"Aufwand")+bs+' '+eur(e)+'</span>', sa='<span><i style="background:var(--warn)"></i>Abschreibung '+eur(a)+'</span>', sg='<span><i style="background:var(--glow)"></i>'+(md==="res"?"Gewinn":"Ergebnis")+bs+' <b class="'+(g<0?"bad-t":"ok-t")+'">'+eur(g)+'</b></span>';
  return '<b>'+MNL[i]+' '+CH.y+'</b>'+(f?' <span class="muted">(kommt noch)</span>':'')+(md==="rev"?sr:md==="exp"?se+sa:md==="res"?sr+se+sa+sg:sr+se+sa+sg); }
/* mode (Simon 07.12.2026: Umschalter): "all" = Ertrag + Aufwand + Ergebnis-Linie, "rev" = nur Umsatz, "exp" = nur Ausgaben (+ Abschreibung), "res" = nur Gewinn je Monat (grün/rot) */
function finChart(rev,exp,afa,y,mode,gross){
  mode=mode||"all"; CH={rev:rev,exp:exp,afa:afa,y:y,mode:mode,gross:!!gross};
  var W=720,H=230,L=52,T=10,B=26,ih=H-T-B,iw=W-L-8,bw=iw/12;
  var res=rev.map(function(r,i){ return r-exp[i]-afa[i]; }), mx=mode==="rev"?Math.max.apply(null,rev):mode==="exp"?Math.max.apply(null,exp.map(function(e,i){ return e+afa[i]; })):mode==="res"?Math.max.apply(null,res.concat([0])):Math.max.apply(null,rev.concat(exp.map(function(e,i){ return e+afa[i]; })));
  var top=niceMax(mx), mn=mode==="res"?Math.min.apply(null,res.concat([0])):0, bot=mn<0?-niceMax(-mn):0;
  if(mode==="res"&&bot<0&&top<=1000&&mx<=0) top=0;
  var span=(top-bot)||1, yv=function(v){ return T+(top-v)/span*ih; };
  var cm=+F.D.today.slice(5,7)-1, cy=+F.D.today.slice(0,4), curI=cy===y?cm:(y<cy?11:-1);
  var g='', steps=4; for(var k=0;k<=steps;k++){ var v=bot+span*k/steps, yy=yv(v); g+='<line x1="'+L+'" x2="'+(W-8)+'" y1="'+yy+'" y2="'+yy+'" stroke="var(--sd-line)" '+(Math.abs(v)<0.5?'stroke-width="1.2" stroke="var(--sd-line2)"':'stroke-dasharray="3 4"')+'/><text x="'+(L-8)+'" y="'+(yy+4)+'" text-anchor="end" font-size="11" fill="var(--sd-mut2)">'+(Math.abs(v)>=1000?(Math.round(v/100)/10).toLocaleString("de-AT")+"k":Math.round(v))+'</text>'; }
  var rb=function(x,y0,w,h){ if(h<=0.5) return ''; var r=Math.min(4,w/2,h); return 'M'+x+','+(y0+h)+'V'+(y0+r)+'Q'+x+','+y0+' '+(x+r)+','+y0+'H'+(x+w-r)+'Q'+(x+w)+','+y0+' '+(x+w)+','+(y0+r)+'V'+(y0+h)+'Z'; };
  var b='', pts=[];
  for(var i=0;i<12;i++){
    var x0=L+i*bw, w=Math.min(18,bw*0.32), gx=x0+bw/2-w-1.5, ex=x0+bw/2+1.5, fut=y>cy||(y===cy&&i>cm), op=fut?' opacity=".35"':'', w1=Math.min(30,bw*0.55), cx1=x0+bw/2-w1/2;
    var y0=yv(0), hr=y0-yv(Math.max(0,rev[i])), he=y0-yv(exp[i]), ha=y0-yv(exp[i]+afa[i])-he, bars;
    if(mode==="rev") bars='<path d="'+rb(cx1,y0-hr,w1,hr)+'" fill="var(--ok)"'+op+'/>';
    else if(mode==="exp") bars=(ha>0.5?'<path d="'+rb(cx1,y0-he-ha,w1,ha)+'" fill="var(--warn)"'+op+'/>':'')+'<rect x="'+cx1+'" y="'+(y0-he)+'" width="'+w1+'" height="'+he+'" fill="var(--bad)"'+op+(ha>0.5?'':' rx="3"')+'/>';
    else if(mode==="res"){ var hv=Math.abs(yv(res[i])-y0); bars=res[i]>=0?'<path d="'+rb(cx1,y0-hv,w1,hv)+'" fill="var(--ok)"'+op+'/>':'<rect x="'+cx1+'" y="'+y0+'" width="'+w1+'" height="'+hv+'" rx="3" fill="var(--bad)"'+op+'/>'; }
    else bars='<path d="'+rb(gx,y0-hr,w,hr)+'" fill="var(--ok)"'+op+'/>'+(ha>0.5?'<path d="'+rb(ex,y0-he-ha,w,ha)+'" fill="var(--warn)"'+op+'/>':'')+'<rect x="'+ex+'" y="'+(y0-he)+'" width="'+w+'" height="'+he+'" fill="var(--bad)"'+op+(ha>0.5?'':' rx="3"')+'/>';
    b+='<g class="fch-m" data-chm="'+i+'" data-act="chm:'+i+'"><rect class="fch-hit" x="'+x0+'" y="'+T+'" width="'+bw+'" height="'+ih+'" rx="6"/>'+bars+
      '<text x="'+(x0+bw/2)+'" y="'+(H-8)+'" text-anchor="middle" font-size="11" '+(i===curI?'font-weight="700" fill="var(--sd-ink)"':'fill="var(--sd-mut2)"')+'>'+MNS[i]+'</text>'+(i===curI?'<circle cx="'+(x0+bw/2)+'" cy="'+(H-2)+'" r="2.5" fill="var(--glow)"/>':'')+'</g>';
    if(!fut&&mode==="all") pts.push((x0+bw/2)+','+yv(res[i]));
  }
  var line=pts.length>1?'<polyline points="'+pts.join(" ")+'" fill="none" stroke="var(--glow)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>'+pts.map(function(p){ var q=p.split(","); return '<circle cx="'+q[0]+'" cy="'+q[1]+'" r="3" fill="var(--panel-solid,var(--panel))" stroke="var(--glow)" stroke-width="2" pointer-events="none"/>'; }).join(""):'';
  return {svg:'<svg viewBox="0 0 '+W+' '+H+'" class="fsd-chart fch-svg" role="img" aria-label="'+({rev:"Umsatz",exp:"Ausgaben",res:"Gewinn"}[mode]||"Ertrag und Aufwand")+' je Monat">'+g+b+'</svg>',tip:chTip(curI>=0?curI:11)};
}
function chShow(i,el){ var t=document.getElementById("fchTip"); if(t) t.innerHTML=chTip(i); document.querySelectorAll(".fch-m.on").forEach(function(x){ x.classList.remove("on"); }); if(el) el.classList.add("on"); }
document.addEventListener("mouseover",function(e){ var g=e.target&&e.target.closest&&e.target.closest(".fch-m"); if(g) chShow(+g.getAttribute("data-chm"),g); });
F.action("chm",function(v,el){ chShow(+v,el); });
F.action("chv",function(v){ C.chView=String(v); F.ls("fsc_fin_chv",C.chView); F.render(); });   // Diagramm-Ansicht (Simon 07.12.2026)
F.action("chg",function(v){ C.chG=String(v)==="1"; F.ls("fsc_fin_chg",C.chG); F.render(); });

/* Plattform-Kacheln (Blitzdings, kochdu, Kantineur, Skikaiser, Druckshop): Umsatz groß, Kennzahlen darunter, Mollie-Stand */
function platTiles(){
  var P=(F.D&&F.D.platforms)||{}, c=function(v){ return eur0((+v||0)/100); }, out=[];
  var moOf=function(rx){ var p=null; (MO&&MO.summary||[]).forEach(function(m){ (m.byProfile||[]).forEach(function(b){ if(rx.test(b.name)) p=b; }); }); if(!p) return "";
    return '<div class="pt-mo">Mollie: '+eur0(p.gross+p.provisions)+' eingenommen · Gebühren '+eur(p.fees)+(p.unmatched?' · <b class="bad-t">'+p.unmatched+' ohne Rechnung</b>':'')+'</div>'; };
  var tile=function(key,name,big,bigl,rows,mo){ return '<button type="button" class="fsd-card pt" data-act="platgo:'+key+'"><div class="pt-h"><b>'+name+'</b><span>'+ic("right")+'</span></div><div class="pt-big">'+big+'</div><div class="pt-bl">'+bigl+'</div><div class="pt-rows">'+rows.map(function(r){ return '<div><span>'+r[0]+'</span><b>'+r[1]+'</b></div>'; }).join("")+'</div>'+(mo||"")+'</button>'; };
  var b=P.blitzdings; if(b&&b.revenue) out.push(tile("blitzdings","Blitzdings",c(b.revenue.paidCents),"bezahlt (brutto)",[["offen",c(b.revenue.openCents)],["diesen Monat",c(b.revenue.thisMonthPaidCents)],["Buchungen",((b.bookings||{}).total||0)+" · "+((b.bookings||{}).upcomingCount||0)+" kommend"]],moOf(/blitz/i)));
  var k=P.kochdu; if(k&&k.totals){ var t=k.totals; out.push(tile("kochdu","kochdu",c((+t.onlineProvisionCents||0)+(+t.barProvisionCents||0)),"Provisionen gesamt",[["online / bar",c(t.onlineProvisionCents)+" / "+c(t.barProvisionCents)],["Bar noch offen",c(t.barOpenCents)],["Bestellungen",((+t.onlineOrders||0)+(+t.barOrders||0))+" · "+((k.restaurants||[]).length)+" Lokale"],["Nutzer",(k.nutzer&&k.nutzer.gesamt)||0]],moOf(/koch/i))); }
  var q=P.kantineur; if(q&&q.canteens) out.push(tile("kantineur","Kantineur",c(q.mrrCents)+"<small>/Monat</small>","wiederkehrend (MRR)",[["Umsatz bisher",c(q.revenueGrossCents)],["Kantinen aktiv",(q.canteens.byStatus&&q.canteens.byStatus.ACTIVE)||q.canteens.total||0],["zahlend / gesponsert",((q.subscribers||{}).paying||0)+" / "+((q.subscribers||{}).sponsored||0)]],moOf(/kantin/i)));
  var game=function(key,name,d){ if(!d||!d.configured) return; var t=d.totals||{}, u=d.users||{}; out.push(tile(key,name,c(t.proceedsCents),"Erlöse (nach Store-Gebühr)",[["Käufe",(t.count||0)+(t.refunds?" · "+t.refunds+" erstattet":"")],["Spieler",(u.total!=null?u.total:u.gesamt)||0],["aktiv 30 Tage",(u.aktiv&&u.aktiv.monat!=null?u.aktiv.monat:u.aktiv30)||0]])); };
  game("skikaiser","Skikaiser",F.D&&F.D.skikaiser);
  /* Druckshop statt Hüttengaudi (Simon 12.11.2026) – Zahlen wie unter Plattformen → Druckshop */
  var ps=F.prStats&&F.prStats(); if(!ps&&F.loadPrint&&!C.busy.pr){ C.busy.pr=1; F.loadPrint().then(function(r){ C.busy.pr=0; if(r&&F.current==="geld") F.render(); }); }
  if(ps) out.push(tile("druck","Druckshop",eur0(ps.gross),"Umsatz (brutto)",[["Marge",eur0(ps.margin)],["diesen Monat",eur0(ps.mGross)],["Bestellungen",ps.n]],moOf(/print|druck/i)));
  if(!out.length) return "";
  if(!MO&&!C.busy.mo){ C.busy.mo=1; F.api("/admin/api/fin/mollie?year="+F.D.year).then(function(j){ C.busy.mo=0; MO=j||{ok:false}; F.render(); }); }
  return '<div class="pt-wrap"><div class="fsd-ch" style="margin:4px 2px 8px"><b>Plattformen</b><span class="muted">'+esc(String(F.D.year))+' · live</span></div><div class="pt-grid">'+out.join("")+'</div></div>';
}
F.action("platgo",function(k){ var t={blitzdings:"blitz",kochdu:"kochdu",kantineur:"kantineur",skikaiser:"ski",huettengaudi:"hg",druck:"druck"}[k]||"ueb"; F.UI.plat=t; F.ls("fsc_plat_tab",t); F.go("plat"); window.scrollTo(0,0); });
/* Jahreszahlen wie in der Desktop-Übersicht: Umsatz netto (Rechnungen ohne Stornierte + Einnahme-Belege), Aufwand netto ohne Anlagenkäufe + AfA */
function yearFig(){
  var sev=F.D.sev, y=String(F.D.year); vouLoad();
  var inv=sev.invoices.filter(function(i){ return i.type!=="MA"&&i.type!=="SR"&&!i.cancelled&&(i.status>=200)&&String(i.date||"").slice(0,4)===y; });
  var rev=new Array(12).fill(0), exp=new Array(12).fill(0), afa=new Array(12).fill(0), trG=0;
  inv.forEach(function(i){ var m=+String(i.date).slice(5,7)-1; rev[m]+=Math.abs(i.net||i.gross/1.2); trG+=(+i.gross||0); });
  var vd=C.vou[y];
  if(vd&&vd.ok) vd.vouchers.forEach(function(v){ if(v.cd!=="D"||v.status<100||v.type==="RV"||/durchlaufend/i.test(v.category||"")) return; var m=+String(v.date||"").slice(5,7)-1, sg=/erl(ö|oe)sminderung/i.test(v.category||"")?-1:1; if(m>=0) rev[m]+=sg*(v.net||0); trG+=sg*(v.gross||0); });
  if(F.steuerLoad) F.steuerLoad();
  var AID=F.assetDocIds?F.assetDocIds():{}, AF=F.afaByMonth?F.afaByMonth(+y):null;
  if(AF) Object.keys(AF.months).forEach(function(k){ afa[+k.slice(5,7)-1]+=AF.months[k]; });
  if(vd&&vd.ok) vd.vouchers.forEach(function(v){ if(v.cd!=="C"||v.status<100||v.type==="RV"||/geldtransit|privat/i.test(v.category||"")) return; var m=+String(v.date||"").slice(5,7)-1, n=v.net||0, ak=window.FSC_STEUER?FSC_STEUER.docKey(v):v.id, an=AID[ak]?(AID[ak]===true?n:Math.min(n,AID[ak])):0; if(m>=0) exp[m]+=n-an; });
  var sum=function(a){ return a.reduce(function(x,v){ return x+v; },0); };
  return { y:y, ready:!!(vd&&vd.ok), rev:rev, exp:exp, afa:afa, tr:sum(rev), te:sum(exp)+sum(afa), trG:trG };
}
function pageDash(){
  if(!sevOk()) return noSev();
  var sev=F.D.sev, y=String(F.D.year); vouLoad();
  var inv=sev.invoices.filter(function(i){ return i.type!=="MA"&&i.type!=="SR"&&!i.cancelled&&(i.status>=200)&&String(i.date||"").slice(0,4)===y; });
  var rev=new Array(12).fill(0), exp=new Array(12).fill(0), revG=new Array(12).fill(0), expG=new Array(12).fill(0);   // …G: brutto (Umschalter netto/brutto)
  inv.forEach(function(i){ var m=+String(i.date).slice(5,7)-1, sg=i.type==="SR"?-1:1; rev[m]+=sg*Math.abs(i.net||i.gross/1.2); revG[m]+=sg*Math.abs(+i.gross||0); });
  var vd=C.vou[y], cats={};
  // „Gewinn und Verlust“: Umsatz = Rechnungen netto (ohne Stornierte) + Einnahme-Belege (Erlösminderung abziehen, durchlaufende Posten nicht)
  if(vd&&vd.ok) vd.vouchers.forEach(function(v){ if(v.cd!=="D"||v.status<100||v.type==="RV") return; if(/durchlaufend/i.test(v.category||"")) return; var m=+String(v.date||"").slice(5,7)-1, sg=/erl(ö|oe)sminderung/i.test(v.category||"")?-1:1; if(m>=0){ rev[m]+=sg*(v.net||0); revG[m]+=sg*(v.gross||v.net||0); } });
  // Aufwand: Anlagen-Käufe nicht als Ausgabe (sie kommen über die Abschreibung), Geldtransit/Privat nie
  if(F.steuerLoad) F.steuerLoad();
  var AID=F.assetDocIds?F.assetDocIds():{}, AF=F.afaByMonth?F.afaByMonth(+y):null, afa=new Array(12).fill(0);
  if(AF) Object.keys(AF.months).forEach(function(k){ afa[+k.slice(5,7)-1]+=AF.months[k]; });
  if(vd&&vd.ok) vd.vouchers.forEach(function(v){ if(v.cd!=="C"||v.status<100||v.type==="RV") return; if(/geldtransit|privat/i.test(v.category||"")) return; var m=+String(v.date||"").slice(5,7)-1, n=v.net||0, ak=window.FSC_STEUER?FSC_STEUER.docKey(v):v.id, an=AID[ak]?(AID[ak]===true?n:Math.min(n,AID[ak])):0, gr=+v.gross||n; if(m>=0) expG[m]+=n?gr*(n-an)/n:gr; n-=an; if(m>=0) exp[m]+=n;
    if(n){ var c=v.category||"Sonstiges"; cats[c]=(cats[c]||0)+n; } });
  if(AF&&AF.total) cats["Abschreibungen"]=(cats["Abschreibungen"]||0)+AF.total;
  var CV=C.chView||F.ls("fsc_fin_chv")||"all", CG=C.chG!=null?C.chG:!!F.ls("fsc_fin_chg"), RV=CG?revG:rev, EX=CG?expG:exp;
  var chart=finChart(RV,EX,afa,+y,CV,CG), sm=function(a){ return a.reduce(function(x,v){ return x+v; },0); }, cR=sm(RV), cE=sm(EX), cA=sm(afa);
  var tg=function(act,cur,opts){ return '<span class="fch-tg" role="group">'+opts.map(function(o){ return '<button type="button" data-act="'+act+':'+o[0]+'" aria-pressed="'+(String(cur)===o[0])+'">'+o[1]+'</button>'; }).join("")+'</span>'; };
  var chHead='<div class="fch-tgs">'+tg("chv",CV,[["all","Alles"],["rev","Umsatz"],["exp","Ausgaben"],["res","Gewinn"]])+tg("chg",CG?"1":"0",[["0","netto"],["1","brutto"]])+'</div>';
  var chSum=CV==="rev"?'<div><span><i style="background:var(--ok)"></i>Umsatz</span><b>'+eur0(cR)+'</b></div><div><span>Ø je Monat (bisher)</span><b>'+eur0(cR/Math.max(1,(+y<+F.D.today.slice(0,4)?12:+F.D.today.slice(5,7))))+'</b></div>'
    :CV==="exp"?'<div><span><i style="background:var(--bad)"></i>Ausgaben</span><b>'+eur0(cE)+'</b></div><div><span><i style="background:var(--warn)"></i>Abschreibung</span><b>'+eur0(cA)+'</b></div><div><span>Gesamt</span><b>'+eur0(cE+cA)+'</b></div>'
    :CV==="res"?'<div><span><i style="background:var(--glow)"></i>Gewinn</span><b class="'+(cR-cE-cA<0?"bad-t":"ok-t")+'">'+eur0(cR-cE-cA)+'</b></div><div><span>Ertrag</span><b>'+eur0(cR)+'</b></div><div><span>Aufwand + AfA</span><b>'+eur0(cE+cA)+'</b></div>'
    :'<div><span><i style="background:var(--ok)"></i>Erträge</span><b>'+eur0(cR)+'</b></div><div><span><i style="background:var(--bad)"></i>Aufwand</span><b>'+eur0(cE)+'</b></div><div><span><i style="background:var(--warn)"></i>Abschreibung</span><b>'+eur0(cA)+'</b></div><div><span><i style="background:var(--glow)"></i>Ergebnis</span><b class="'+(cR-cE-cA<0?"bad-t":"ok-t")+'">'+eur0(cR-cE-cA)+'</b></div>';
  var tr=rev.reduce(function(a,b){return a+b;},0), te=exp.reduce(function(a,b){return a+b;},0)+afa.reduce(function(a,b){return a+b;},0);
  var trG=inv.reduce(function(a,i){ return a+(+i.gross||0); },0);
  if(vd&&vd.ok) vd.vouchers.forEach(function(v){ if(v.cd!=="D"||v.status<100||v.type==="RV"||/durchlaufend/i.test(v.category||"")) return; trG+=(/erl(ö|oe)sminderung/i.test(v.category||"")?-1:1)*(v.gross||0); });
  var catArr=Object.keys(cats).map(function(k){return [k,cats[k]];}).sort(function(a,b){return b[1]-a[1];});
  var donut=function(parts,colors,center){ var tot=parts.reduce(function(a,p){return a+Math.max(0,p[1]);},0)||1, acc=0, R=46, Cc=2*Math.PI*R;
    return '<svg viewBox="0 0 120 120" class="fsd-donut"><circle cx="60" cy="60" r="'+R+'" fill="none" stroke="var(--sunk)" stroke-width="16"/>'+parts.map(function(p,k){ var f=Math.max(0,p[1])/tot, s='<circle cx="60" cy="60" r="'+R+'" fill="none" stroke="'+colors[k%colors.length]+'" stroke-width="16" stroke-dasharray="'+(f*Cc)+' '+Cc+'" stroke-dashoffset="'+(-acc*Cc)+'" transform="rotate(-90 60 60)"><title>'+esc(p[0])+': '+eur(p[1])+'</title></circle>'; acc+=f; return s; }).join("")+'<text x="60" y="64" text-anchor="middle" font-size="13" font-weight="700" fill="var(--ink)">'+center+'</text></svg>'; };
  var cols=["var(--bad)","var(--warn)","var(--pink)","var(--glow)","var(--ok)","var(--ink-3)"];   /* Kategorien: klar unterscheidbare Themenfarben (hell, dunkel, Glas) */
  var invAll=sev.invoices.filter(function(i){ return i.type!=="MA"&&i.type!=="SR"&&!i.cancelled&&String(i.date||"").slice(0,4)===y&&i.status>=200; });
  var paid=invAll.filter(function(i){return i.status===1000&&!i.writtenOff;}).reduce(function(a,i){return a+i.gross;},0), open=invAll.filter(function(i){return i.open>0.005&&!i.overdue;}).reduce(function(a,i){return a+i.open;},0), over=invAll.filter(function(i){return i.overdue;}).reduce(function(a,i){return a+i.open;},0);
  var accs=sev.accounts||[], bal=accs.reduce(function(a,x){return a+(+x.balance||0);},0);
  var ab=F.D.abgleich.totals;
  var tasks=[];
  var drafts=sev.invoices.filter(function(i){return i.status===100&&!isPrintDraft(i);}); if(drafts.length) tasks.push(["inv:draft",drafts.length+(drafts.length===1?" Rechnungsentwurf":" Rechnungsentwürfe"),"noch nicht versendet"]);
  var od=sev.invoices.filter(function(i){return i.overdue;}); if(od.length) tasks.push(["inv:due",od.length+" überfällig",eur0(od.reduce(function(a,i){return a+i.open;},0))+" offen"]);
  if(sev.unassigned) tasks.push(["open",sev.unassigned+" Bankumsätze","noch nicht zugeordnet"]);
  if(sev.vouchers&&sev.vouchers.drafts) tasks.push(["vou:draft",sev.vouchers.drafts+" Beleg-Entwürfe","prüfen & abschließen"]);
  extraTasks().forEach(function(t){ if(t[0]==="review") tasks.unshift(t); else tasks.push(t); });
  /* Neues Design (03.12.2026): „Braucht dich“ oben, Jahreszahlen als Haupt-Kachel + Kacheln – gleiche Werte wie bisher, nur anders angeordnet */
  var op=sev.invoices.filter(function(i){ return i.type!=="MA"&&i.type!=="SR"&&!i.cancelled&&(i.status===200||i.status===750); }), nf=function(i){ return i.gross?i.open*(i.net/i.gross):i.open; };
  var due=op.filter(function(i){return i.overdue;}).reduce(function(a,i){return a+nf(i);},0), notdue=op.filter(function(i){return !i.overdue;}).reduce(function(a,i){return a+nf(i);},0), tot=due+notdue||1;
  var invSum=paid+open+over, paidPct=invSum>0.005?Math.round(paid/invSum*100):0;
  var kpi=function(act0,lbl,val,sub,cls,extra){ return '<button type="button" class="fz-kpi'+(cls?" "+cls:"")+'"'+(act0?' data-act="'+act0+'"':' tabindex="-1"')+'><span>'+lbl+'</span><b class="num">'+val+'</b><i>'+sub+'</i>'+(extra||"")+'</button>'; };
  var kpis='<div class="fz-kpis">'+
    '<button type="button" class="fz-kpi hero" data-act="fin:inv"><span>Umsatz '+esc(y)+' · netto</span><b class="num">'+(vd&&vd.ok?eur(tr):'…')+'</b><i>'+(vd&&vd.ok?'brutto '+eur(trG)+' · ':'')+'Rechnungen ohne Stornierte + Einnahme-Belege</i>'+
      (invSum>0.005?'<u aria-hidden="true"><s style="width:'+Math.min(100,paidPct)+'%"></s></u><i>'+paidPct+' % der Rechnungen '+esc(y)+' bezahlt ('+eur0(paid)+')</i>':'')+'</button>'+
    kpi("fin:inv:open","Offene Forderungen · netto",eur(due+notdue),'brutto '+eur(op.reduce(function(a,i){return a+i.open;},0))+(due>0.005?' · <strong class="bad-t">fällig '+eur(due)+'</strong>':''),due>0.005?"warn":"",
      '<span class="fz-bar2" aria-hidden="true"><em style="width:'+(due/tot*100)+'%;background:var(--bad)"></em><em style="width:'+(notdue/tot*100)+'%;background:var(--warn)"></em></span>')+
    kpi("","Ergebnis · netto",(vd&&vd.ok?eur0(tr-te):'…'),"Erträge minus Aufwand und Abschreibung",vd&&vd.ok?(tr-te<0?"bad":"ok"):"")+
    kpi("fin:bank","Konto",eur(bal),"Gesamtsaldo · "+accs.length+(accs.length===1?" Konto":" Konten"),bal<0?"bad":"")+'</div>';
  return head("Übersicht","Jahr "+esc(y),'<button class="btn" data-act="voucher">'+ic("vou")+'Ausgabe erfassen</button><button class="btn primary" data-act="newinvoice">'+ic("plus")+'Rechnung schreiben</button>')+
    needsHtml(tasks)+kpis+'<div class="fsd-grid">'+
      '<section class="fsd-card span2 fch"><div class="fsd-ch"><b>'+({rev:"Umsatz",exp:"Ausgaben",res:"Gewinn"}[CV]||"Ertrag / Aufwand")+'</b><span class="muted">'+(CG?"brutto":"netto")+' · '+esc(y)+(vd?'':' · lädt …')+'</span></div>'+chHead+
        '<div class="fch-sum">'+chSum+'</div>'+(CG&&(CV==="res"||CV==="all")?'<p class="muted fch-note">Brutto inkl. USt – der steuerliche Gewinn ist immer netto.</p>':'')+
        '<div class="fch-tip" id="fchTip">'+chart.tip+'</div>'+chart.svg+'</section>'+
      '<section class="fsd-card"><div class="fsd-ch"><b>Aufwand</b><span class="muted">nach Kategorie</span></div><div class="fsd-dn">'+donut(catArr.slice(0,6),cols,eur0(te))+'<div class="fsd-dl">'+catArr.slice(0,6).map(function(c,k){ return '<span title="'+esc(c[0])+'"><i style="background:'+cols[k%cols.length]+'"></i><em>'+esc(c[0])+'</em><b>'+eur0(c[1])+'</b></span>'; }).join("")+'</div></div></section>'+
      '<section class="fsd-card"><div class="fsd-ch"><b>Rechnungen</b><span class="muted">'+esc(y)+'</span></div><div class="fsd-dn">'+donut([["Bezahlt",paid],["Offen",open],["Überfällig",over]],["var(--ok)","var(--warn)","var(--bad)"],eur0(paid+open+over))+'<div class="fsd-dl"><span><i style="background:var(--ok)"></i><em>Bezahlt</em><b>'+eur0(paid)+'</b></span><span><i style="background:var(--warn)"></i><em>Offen</em><b>'+eur0(open)+'</b></span><span><i style="background:var(--bad)"></i><em>Überfällig</em><b>'+eur0(over)+'</b></span></div></div></section>'+
      '<section class="fsd-card"><div class="fsd-ch"><b>Konto</b></div><div class="fsd-big">'+eur(bal)+'</div><div class="fsd-bigl">Gesamtsaldo</div>'+accs.map(function(a){ return '<button type="button" class="fsd-acc" data-act="fin:bank:'+esc(a.id)+'"><span title="'+esc(a.name)+'">'+esc(a.name)+'</span><b'+(a.balance<0?' class="bad-t"':'')+'>'+(a.balance==null?"—":eur(a.balance))+'</b></button>'; }).join("")+'</section>'+
    '</div>'+platTiles();
}
/* „Braucht dich“ (neues Design 03.12.2026, wie im Druckshop): je Aufgabe eine farbige Symbol-Kachel, Titel fett, Unterzeile grau, Pfeil rechts.
   Aufgaben = dieselben wie bisher unter „Zu erledigen“ ([Schlüssel, Titel, Unterzeile, Aktion]) – nichts wird hier neu berechnet */
var NEED_IC={review:["warn","tag"],inv:["glow","mail"],"inv:due":["bad","alertCircle"],open:["warn","bank"],vou:["glow","vou"],dun:["bad","mail"],valuero:["warn","alertCircle"],abgl:["warn","sync"],uva:["warn","building"]};
function needRow(t){ var k=String(t[0]||""), m=NEED_IC[k]||NEED_IC[k.split(":")[0]]||["glow","right"], tone=k==="uva"&&/^überfällig/.test(String(t[2]||""))?"bad":m[0];
  return '<button type="button" class="fz-need" data-act="'+esc(t[3]||"fin:"+k)+'"><span class="fz-need-i '+tone+'">'+ic(m[1])+'</span><span class="fz-need-t"><b>'+esc(t[1])+'</b><span>'+esc(t[2])+'</span></span>'+ic("right")+'</button>'; }
function needsHtml(tasks){
  if(!tasks.length) return '<div class="fz-needs-ok">'+ic("checkCircle")+'<span>Nichts offen – alles erledigt</span></div>';
  return '<section class="fz-needs"><h2 class="fz-h2">Braucht dich</h2><div class="fz-needs-l">'+tasks.map(needRow).join("")+'</div></section>'; }
/* freundlicher leerer Zustand: Symbol im Kreis + Satz */
function fzEmpty(t,icon){ return '<div class="fz-empty'+(icon&&icon!=="checkCircle"?"":" ok")+'">'+ic(icon||"checkCircle")+'<span>'+t+'</span></div>'; }

/* ---------- Rechnungen ---------- */
function pageInv(kind){
  if(!sevOk()) return noSev();
  var parts=UI.fin.split(":"), f=parts[1]||"all", q=(UI.fq_inv||"").toLowerCase(), per=25;
  var base=F.D.sev.invoices.slice().sort(function(a,b){ return (+b.id||0)-(+a.id||0); }).filter(function(i){ return kind==="dun"?i.dunning>0:i.type!=="MA"; });
  var cnt={all:base.length,draft:0,open:0,part:0,due:0,paid:0,locked:0};
  base.forEach(function(i){ if(i.status===100) cnt.draft++; if(i.open>0.005&&i.status!==100) cnt.open++; if(isPart(i)) cnt.part++; if(i.overdue) cnt.due++; if(isPaidInv(i)) cnt.paid++; if(i.enshrined) cnt.locked++; });
  var list=base.filter(function(i){ if(f==="draft"&&i.status!==100) return false; if(f==="open"&&!(i.open>0.005&&i.status!==100)) return false; if(f==="part"&&!isPart(i)) return false; if(f==="due"&&!i.overdue) return false; if(f==="paid"&&!isPaidInv(i)) return false; if(f==="locked"&&!i.enshrined) return false; return !q||(i.nr+" "+i.contact+" "+i.header+" "+i.gross).toLowerCase().indexOf(q)>-1; });
  var openSum=base.reduce(function(a,i){ return a+(i.status!==100?i.open:0); },0), pg=UI.fpg||0;
  var rows=list.slice(pg*per,(pg+1)*per).map(function(i){
    var sub=i.type==="SR"?(i.header||"Stornorechnung"):(i.header&&!/^rechnung$/i.test(i.header)?i.header:("Rechnung "+(i.nr||""))), pr=isPrintDraft(i);
    if(pr) sub="Wartet auf Druckauftrag"+(i.printNr?" "+i.printNr:"")+" · "+sub;
    var icons='<span class="fsd-ic">'+(i.status===100?(pr&&i.printId?'<button type="button" title="Druckauftrag öffnen – die Rechnung wird beim Bestellen automatisch gesendet" data-act="prord:'+esc(i.printId)+'">'+ic("printer")+'</button>':'<button type="button" title="Per E-Mail senden" data-act="sdsend:'+esc(i.id)+'">'+ic("mail")+'</button>'):(i.open>0.005?'<button type="button" title="Zahlungseingang erfassen" data-act="book:'+esc(i.id)+'">'+ic("cash")+'</button>':''))+'<button type="button" title="Herunterladen" data-act="fdl:'+esc(i.id)+'">'+ic("dl")+'</button></span>';
    return '<tr class="fsd-row" data-act="fin:invd:'+esc(i.id)+'"><td>'+invPill(i)+'</td><td class="nowrap c-due">'+relDue(i)+dunLbl(i)+(i.overdue&&(i.status===200||i.status===750)&&(i.type==="RE"||i.type==="AR")&&!i.cancelled?' <button type="button" class="btn sm k-mahn" data-act="sdremq:'+esc(i.id)+'" title="Mahnung erstellen, Vorschau öffnen, dann senden">Mahnen</button>':'')+'</td><td class="nowrap m c-nr">'+(i.status===100?'– – –':(i.enshrined?'<span class="fsd-lock" title="Festgeschrieben">'+ic("lock")+'</span>':'')+esc(i.nr||"–"))+'</td><td><div class="k-who">'+kAv(i.contact)+'<div><div class="fsd-who">'+esc(i.contact||"—")+'</div><div class="sub" title="'+esc(sub)+'">'+esc(sub)+'</div></div></div></td><td class="m nowrap c-date">'+deShort(i.date)+'</td><td class="r nowrap">'+eur(i.type==="SR"?-Math.abs(i.gross):i.gross)+'</td><td class="r nowrap">'+eur(i.status===100?i.gross:i.open)+(isPart(i)?'<div class="sub">bezahlt '+eur(Math.abs(+i.gross||0)-i.open)+'</div>':'')+(F.D.sev.local&&F.overToAssign(i)?'<div class="sub"><button type="button" class="fin-overl" data-act="overpay:'+esc(i.id)+'" title="Woher kommt die Differenz? (Mahnspesen, Zinsen, Trinkgeld, weitere Rechnung, Guthaben)">Überzahlung <span class="money">'+eur(i.over)+'</span> – zuordnen</button></div>':(i.credit>0.005?'<div class="sub">Guthaben <span class="money">'+eur(i.credit)+'</span></div>':''))+'</td><td class="r">'+icons+'</td></tr>';
  }).join("");
  return head(kind==="dun"?"Mahnungen":"Rechnungen",'Offene Rechnungen: '+eur(openSum),'<button class="btn primary" data-act="newinvoice">'+ic("plus")+'Rechnung schreiben</button>')+(kind==="dun"?remDraftsCard()+dunCard():'')+
    '<section class="fsd-card flush fsd-tc"><div class="fsd-bar">'+tabs("fin:"+(kind==="dun"?"dun":"inv"),f,[["all","Alle"],["draft","Entwurf"],["open","Offen"],["part","Teilbezahlt"],["due","Fällig"],["locked","Festgeschrieben"],["paid","Bezahlt"]])+search("inv","Suchen …")+'</div>'+
    '<div class="scroll"><table class="fsd-t"><thead><tr><th>Status</th><th class="c-due">Fälligkeit</th><th class="c-nr">Rechnungsnr.</th><th>Kunde</th><th class="c-date">Datum</th><th class="r">Betrag (brutto)</th><th class="r">Offen (brutto)</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="8" class="empty">'+fzEmpty("Keine Rechnungen in dieser Ansicht.","inv")+'</td></tr>')+'</tbody></table></div>'+pager(list.length,per)+'</section>';
}
/* Rechnung als eigene Seite */
function dHead(t,btns){ return '<div class="fsd-head fsd-dhead"><div class="fsd-dt"><button class="fsd-back" data-act="fin:inv" aria-label="Zurück">'+ic("back")+'</button><h1>'+t+'</h1></div><div class="fsd-btns">'+btns+'</div></div>'; }
var DET={};
function pageInvDetail(id){
  var d=DET[id];
  if(!d){ if(!C.busy["d"+id]){ C.busy["d"+id]=1; F.api("/admin/api/sev/invoice?id="+encodeURIComponent(id)).then(function(j){ C.busy["d"+id]=0; DET[id]=j||{ok:false}; F.render(); }); } return '<div class="sd-empty">Lade Rechnung …</div>'; }
  if(!d.ok) return (duo()?dHead("Rechnung",""):'<div class="fsd-dhead"><button class="fsd-back" data-act="fin:inv" aria-label="Zurück">'+ic("back")+'</button><h1>Rechnung</h1></div>')+'<div class="notice">Diese Rechnung wurde nicht gefunden.</div>';
  var st=d.status, draft=st===100, open=st===200||st===750, i0=(F.D.sev.invoices||[]).find(function(x){return x.id===id;})||{};
  var kind=d.type==="MA"?"Mahnung":d.type==="SR"?"Stornorechnung":"Rechnung", canc=!!(i0.cancelled||d.cancelled), pr=isPrintDraft(Object.assign({},i0,{status:st}));
  var more=moreActs(id,d,i0);
  var main=draft?(pr&&i0.printId?'<button class="btn primary" data-act="prord:'+esc(i0.printId)+'">'+ic("printer")+'Druckauftrag öffnen</button>':'<button class="btn primary" data-act="sdsend:'+esc(id)+'">'+ic("mail")+'Per E-Mail senden</button>'):(open?((i0.overdue&&(d.type==="RE"||d.type==="AR"))?'<button class="btn" data-act="sdremq:'+esc(id)+'">'+ic("mail")+'Mahnen</button>':'')+'<button class="btn primary" data-act="book:'+esc(id)+'">'+ic("cash")+'Zahlungseingang erfassen</button>':'');
  var pos=(d.positions||[]).map(function(p){ return '<tr><td>'+esc(p.name)+(p.text?'<div class="sub fsd-ptx">'+esc(p.text)+'</div>':'')+'</td><td class="r num">'+esc(String(p.qty).replace(".",","))+'</td><td class="r num">'+eur(p.sumGross)+'</td></tr>'; }).join("");
  var ids=(F.D.sev.invoices||[]).map(function(x){return x.id;}), ix=ids.indexOf(id), prev=ix>0?ids[ix-1]:"", next=ix>-1&&ix<ids.length-1?ids[ix+1]:"";
  var row=function(k,v){ return '<div><dt>'+k+'</dt><dd>'+v+'</dd></div>'; };
  var amt=String(eur(d.gross)).replace(/€\s?/,"").trim();
  /* Duo: gleiche klebende Kopfzeile wie auf den anderen Seiten; „Mahnen“ steht unter „Mehr“, „Neue Rechnung“ unter dem Plus daneben */
  var top=duo()?dHead(kind+(d.nr?' '+esc(d.nr):' (Entwurf)'),'<a class="btn icon" href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(id)+'&dl=1" aria-label="Herunterladen" title="Herunterladen">'+ic("dl")+'</a>'+(more.length?'<button class="btn" data-act="finmore:'+esc(id)+'" aria-haspopup="menu">Mehr'+ic("chevD")+'</button>':'')+main.replace(/<button class="btn" data-act="sdremq:[^]*?<\/button>/,"")):'';
  return (top||'<div class="fsd-dhead"><button class="fsd-back" data-act="fin:inv" aria-label="Zurück">'+ic("back")+'</button><h1>'+kind+(d.nr?' Nr. '+esc(d.nr):' (Entwurf)')+'</h1><span class="sp"></span>'+
      '<button class="btn" data-act="newinvoice">'+ic("plus")+'Neue Rechnung</button>'+(more.length?'<button class="btn" data-act="finmore:'+esc(id)+'" aria-haspopup="menu">Mehr'+ic("chevD")+'</button>':'')+'<a class="btn" href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(id)+'&dl=1">'+ic("dl")+'Herunterladen</a>'+main+'</div>')+
    '<div class="fsd-detail">'+F.docEmbed("/admin/api/sevdesk/pdf?id="+encodeURIComponent(id),kind+" "+(d.nr||"Entwurf"),'<div class="fsd-pdf"><iframe title="PDF" src="/admin/api/sevdesk/pdf?id='+encodeURIComponent(id)+'#view=FitH"></iframe></div>',"PDF ansehen")+
    '<aside class="fsd-side"><section class="fsd-card fsd-nrbar"><b>'+esc(d.nr||"Entwurf")+'</b><span class="fsd-ic"><button type="button" title="Vorherige"'+(prev?' data-act="fin:invd:'+esc(prev)+'"':' disabled style="opacity:.3"')+'>'+ic("left")+'</button><button type="button" title="Nächste"'+(next?' data-act="fin:invd:'+esc(next)+'"':' disabled style="opacity:.3"')+'>'+ic("right")+'</button></span></section>'+
      '<section class="fsd-card"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px"><div style="min-width:0"><div class="fsd-cname">'+esc(d.contact.name||"")+'</div><div class="fsd-cdate">'+de(d.date)+'</div></div>'+invPill(Object.assign({},i0,{status:st,cancelled:canc,type:d.type}))+'</div><div class="fsd-amt"><span>Betrag <i>(Brutto)</i></span><b>'+esc(amt)+'<small>EUR</small></b></div>'+(d.open>0.005&&d.paid>0?'<div class="fsd-cdate" style="text-align:right">davon offen '+eur(d.open)+'</div>':'')+
        overHtml(id,d,i0)+
        (pr?'<div class="notice" style="margin-top:12px">Wird beim Bestellen bei Print.com automatisch fertiggestellt und gesendet'+(i0.printNr?' (Druckauftrag '+esc(i0.printNr)+')':'')+'. Von Hand senden nur, wenn der Druckauftrag nicht bestellt wird.</div>':'')+'</section>'+
      '<section class="fsd-card"><div class="fsd-ctitle">Rechnungsdetails</div><dl class="fsd-rows" style="margin:0">'+
        row("Fälligkeit",relDue(Object.assign({},i0,{status:st,cancelled:canc})))+row("Zahlungsziel",d.due?'<b style="font-weight:600">'+de(d.due)+'</b>'+(d.timeToPay!=null&&d.timeToPay!==""?' ('+d.timeToPay+' Tage)':''):'—')+
        row("Rechnungsdatum",de(d.date))+row("Leistungsdatum",de(d.delivery)+(d.deliveryUntil?' – '+de(d.deliveryUntil):''))+
        row("Versendet am",d.sent?de(d.sendDate)+(d.sendType?' <span style="color:var(--sd-ink2)">als '+({VM:"E-Mail",VPR:"Druck",VP:"Post",VPDF:"PDF"}[d.sendType]||d.sendType)+'</span>':''):'—')+
        row("Festgeschrieben",d.enshrined?ic("lock")+de(d.sendDate||d.date):'nein')+(d.payDate&&!canc?row("Bezahlt am",de(d.payDate)):'')+(canc?row("Storniert",stornoHtml(id,i0,d)):'')+(d.emails&&d.emails[0]?row("E-Mail",esc(d.emails[0].value)):'')+
      '</dl></section>'+payCard(id,d,false,canc)+invLinksCard(id,d,i0)+
      '<section class="fsd-card"><div class="fsd-ctitle">Positionen</div><table class="fsd-t sm fsd-ptab"><tbody>'+pos+'</tbody></table></section></aside></div>';
}
/* „Mehr“ (Seite + Menü): gleiche Regeln wie bisher. Neu: Mahnung auch für Abschlagsrechnungen (AR, der Server erlaubt das),
   Storno-Status auch aus dem Detail, Druck-Entwurf: Senden nur hier (mit Rückfrage), Hauptknopf öffnet den Druckauftrag */
function moreActs(id,d,i1){
  var acts=[], st=d.status, draft=st===100, open=st===200||st===750, canc=!!(i1.cancelled||d.cancelled), pr=isPrintDraft(Object.assign({},i1,{status:st}));
  if(draft){ if(pr&&i1.printId) acts.push(["Per E-Mail senden","sdsend"]); acts.push(["Bearbeiten","sdedit"]); acts.push(["Als versendet markieren","sdsent"]); }
  if(open||st===1000) acts.push(["Per E-Mail senden","sdsend"]);
  if(open&&(d.type==="RE"||d.type==="AR"||d.type==="MA")) acts.push(["Zahlungslink (online bezahlen)","invpaylink"]);
  if(open&&(d.type==="RE"||d.type==="AR")){ acts.push(["Mahnen (sofort mit Vorschau)","sdremq"]); acts.push(["Mahnung erstellen (Gebühr/Frist wählen)","sdremind"]); }
  if(open&&d.type==="RE"&&st===200&&!(d.paid>0)&&!d.enshrined) acts.push(["Zurück auf Entwurf","sddraft"]);
  if((st===750||st===1000)&&!canc&&!i1.writtenOff&&d.type!=="SR"&&d.type!=="MA") acts.push(["Gutschrift (Minderleistung)","fincn"]);
  if(i1.writtenOff) acts.push(["Ausbuchen rückgängig","finwoundo"]);
  if(d.type==="RE"&&st>=200&&!canc) acts.push(["Als wiederkehrend anlegen","finwkr"]);
  if(open&&!canc&&["RE","AR","ER","TR"].indexOf(d.type||"RE")>-1) acts.push(["Ausbuchen (uneinbringlich, z. B. Konkurs)","finwo",1]);
  if(st===200&&d.type==="RE"&&!canc) acts.push(["Stornieren","sdcancel",1]);
  /* Entwurf löschen (Simon 21.12.2026): nur echte Entwürfe ohne Zahlung; Druckshop-Entwürfe hängen am Druckauftrag und werden dort storniert */
  if(draft&&!pr&&!(d.paid>0)) acts.push(["Entwurf löschen","sdinvdel",1]);
  return acts;
}
F.action("finmore",function(id,el){
  var d=DET[id]; if(!d) return;
  var i1=(F.D.sev.invoices||[]).find(function(x){return x.id===id;})||{}, acts=moreActs(id,d,i1);
  var r=el.getBoundingClientRect();
  if(F.M&&F.M.ctx) F.M.ctx(r.left,r.bottom+4,acts.map(function(a){ return {label:a[0],danger:!!a[2],act:function(){ delete DET[id]; F.actions[a[1]](id); }}; }));
});
/* Storniert durch: Stornorechnung (SR mit origin = diese Rechnung) als Link, sonst nur die Nummer */
function stornoHtml(id,i0,d){ var sr=(F.D.sev.invoices||[]).find(function(x){ return x.type==="SR"&&x.origin===id; }), nr=(sr&&sr.nr)||i0.stornoNr||d.stornoNr||"";
  return sr?'<button type="button" class="link" data-act="fin:invd:'+esc(sr.id)+'">'+esc(nr||"Stornorechnung")+'</button>':(nr?esc(nr):'ja'); }

/* ---------- Herkunft & Verknüpfungen (nur Daten im Client, nichts wird geändert) ---------- */
var SRCN={website:"Website",kochdu:"kochdu",valuero:"VALUERO",blitzdings:"Blitzdings",kantineur:"Kantineur"};
function srcAct(x){ var k=String(x.key||""), v=k.slice(k.indexOf(":")+1);
  if(x.src==="website") return "website:"+v; if(x.src==="valuero") return "pltab:valuero~"+v; if(x.src==="blitzdings") return "pltab:blitz~"+v; if(x.src==="kochdu") return "pltab:kochdu"; if(x.src==="kantineur") return "pltab:kantineur"; return ""; }
function invLinks(id,d,i0){
  var L=[], inv=F.D.sev.invoices||[], cid=(d.contact&&d.contact.id)||i0.contactId||"", em=d.emails&&d.emails[0]?d.emails[0].value:"";
  var add=function(k,act,label){ if(act) L.push([k,act,label]); };
  if(cid) add("Kontakt","sdct:"+cid,(d.contact&&d.contact.name)||i0.contact||"Kontakt öffnen");
  if(F.who&&(cid||em)){ try{ var w=F.who({contactId:cid,email:em}); if(w&&w.lead&&w.lead.id) add("Kundenakte","lead:"+w.lead.id,w.lead.company||w.lead.name||"Kundenakte öffnen"); }catch(e){} }
  var o=d.origin||null, oid=o&&o.id?String(o.id):String(i0.origin||""), isInv=o&&o.type?o.type==="Invoice":(d.type==="SR"||d.type==="MA");
  if(oid){ if(isInv){ var oi=inv.find(function(x){ return x.id===oid; }); add(d.type==="SR"?"Storno zu":d.type==="MA"?"Mahnung zu":"Bezug","fin:invd:"+oid,"Rechnung "+((oi&&oi.nr)||"öffnen")); }
    else { var of=((F.OFF&&F.OFF.list)||[]).find(function(x){ return String(x.id)===oid; }); add("Aus Angebot","offpdf:"+oid,of&&of.nr?"Angebot "+of.nr:"Angebot ansehen (PDF)"); } }
  if(d.type!=="SR"){ var sr=inv.find(function(x){ return x.type==="SR"&&x.origin===id; }); if(sr) add("Storniert durch","fin:invd:"+sr.id,"Stornorechnung "+(sr.nr||"")); }
  ((F.D.sev.reminderDrafts||[]).filter(function(m){ return String(m.invoiceId)===id; })).forEach(function(m){ add("Mahnung","sdsendma:"+m.id+"|"+(d.nr||m.invoiceNr||""),(m.nr||"Mahnung")+" – nicht versendet, jetzt senden"); });
  if(i0.src==="print"&&i0.printId) add("Druckauftrag","prord:"+i0.printId,i0.printNr||"Druckauftrag öffnen");
  var pl=((F.D.abgleich&&F.D.abgleich.items)||[]).filter(function(x){ return (x.invoices||[]).some(function(l){ return l&&String(l.id)===id; }); });
  pl.slice(0,6).forEach(function(x){ add(SRCN[x.src]||x.src,srcAct(x),x.name||x.key); }); if(pl.length>6) L.push(["","","… und "+(pl.length-6)+" weitere (Sammelrechnung)"]);
  if(F.projectsOfDoc){ try{ (F.projectsOfDoc(id)||[]).forEach(function(p){ if(p&&p.id) add("Auftrag","tkprojopen:"+p.id,p.name||"Auftrag öffnen"); }); }catch(e){} }
  return L;
}
function invLinksCard(id,d,i0,mob){ var L=invLinks(id,d,i0); if(!L.length) return '';
  return (mob?'<section class="fsm-card"><h3>Herkunft &amp; Verknüpfungen</h3>':'<section class="fsd-card"><div class="fsd-ctitle">Herkunft &amp; Verknüpfungen</div>')+'<dl class="fsd-rows" style="margin:0">'+L.map(function(r){ return '<div><dt>'+esc(r[0])+'</dt><dd>'+(r[1]?'<button type="button" class="link" data-act="'+esc(r[1])+'">'+esc(r[2])+'</button>':'<span class="muted">'+esc(r[2])+'</span>')+'</dd></div>'; }).join("")+'</dl></section>'; }

/* ---------- Gutschriften ---------- */
function pageCn(){
  if(!C.cn){ if(!C.busy.cn){ C.busy.cn=1; F.api("/admin/api/sev/creditnotes").then(function(j){ C.busy.cn=0; C.cn=j||{ok:false}; F.render(); }); } return head("Gutschriften","")+'<div class="sd-empty">Lade …</div>'; }
  var list=C.cn.creditNotes||[];
  return head("Gutschriften",list.length+" Gutschriften","")+'<section class="fsd-card flush"><div class="scroll"><table class="fsd-t"><thead><tr><th>Status</th><th>Nr.</th><th>Kunde</th><th>Datum</th><th class="r">Betrag (brutto)</th></tr></thead><tbody>'+
    (list.map(function(c){ return '<tr><td>'+(c.status>=1000?pill("paid","Bezahlt"):c.status===100?pill("draft","Entwurf"):pill("open","Offen"))+'</td><td class="nowrap"><a href="/admin/api/sevdesk/cn-pdf?id='+encodeURIComponent(c.id)+'&nr='+encodeURIComponent(c.nr||"")+'" target="_blank" rel="noopener" data-docview data-doctitle="Gutschrift '+esc(c.nr||"Entwurf")+'" title="Gutschrift öffnen">'+esc(c.nr||"Entwurf")+'</a></td><td><a href="/admin/api/sevdesk/cn-pdf?id='+encodeURIComponent(c.id)+'&nr='+encodeURIComponent(c.nr||"")+'" target="_blank" rel="noopener" data-docview data-doctitle="Gutschrift '+esc(c.nr||"Entwurf")+'" style="color:inherit;text-decoration:none"><b>'+esc(c.contact)+'</b></a>'+(c.header?'<div class="sub" title="'+esc(c.header)+'">'+esc(c.header)+'</div>':'')+'</td><td class="num">'+deShort(c.date)+'</td><td class="r num">'+eur(c.gross)+'</td></tr>'; }).join("")||'<tr><td colspan="5" class="empty">Keine Gutschriften.</td></tr>')+'</tbody></table></div></section>';
}

/* Zahlungsgebühren ohne Kategorie (PayPal/Mollie bis 10.11.2026) – Ein-Klick-Zuordnung, Handy und PC */
function feeNote(all){ var nocat=(all||[]).filter(function(v){ return !v.category&&v.status!==50&&/zahlungsgeb|zahlungsverkehr/i.test(v.desc||""); }); if(!nocat.length) return "";
  var sum=nocat.reduce(function(a,v){ return a+(+v.gross||0); },0);
  return '<div class="notice" style="margin:0 0 12px"><span><b>'+nocat.length+' Zahlungsgebühr'+(nocat.length===1?"":"en")+' ohne Kategorie</b> ('+eur(sum)+') – z. B. PayPal-Gebühren. Richtig ist „Kontoführung / Kartengebühren“ wie bei Mollie.</span><button type="button" class="btn primary" data-act="ffeecat:'+esc(nocat.map(function(v){return v.id;}).join(","))+'">Alle zuordnen</button></div>'; }
/* ---------- Belege mit Kategorien links ---------- */
function pageVou(){
  var y=String(F.D.year); vouLoad(); var vd=C.vou[y];
  if(!vd) return head("Belege","")+'<div class="sd-empty">Lade Belege '+esc(y)+' …</div>';
  if(!vd.ok) return head("Belege","")+noSev();
  var parts=UI.fin.split(":"), f=parts[1]||"all", cat=UI.fvcat||"", q=(UI.fq_vou||"").toLowerCase(), per=25, pg=UI.fpg||0;
  var all=vd.vouchers, cats={};
  all.forEach(function(v){ var c=v.category||"Ohne Kategorie"; var o=cats[c]=cats[c]||{n:0,s:0,cd:v.cd}; o.n++; o.s+=(v.cd==="D"?1:-1)*v.gross; });
  var totalS=all.reduce(function(a,v){return a+(v.cd==="D"?1:-1)*v.gross;},0);
  var list=all.filter(function(v){ if(cat&&(v.category||"Ohne Kategorie")!==cat) return false; if(f==="draft"&&v.status!==50) return false; if(f==="open"&&!(v.open>0.005)) return false; if(f==="paid"&&v.status!==1000) return false; if(f==="nodoc"&&v.hasDoc) return false; return !q||(v.supplier+" "+v.desc+" "+v.category+" "+v.gross).toLowerCase().indexOf(q)>-1; });
  var catHtml='<button type="button" class="fsd-cat'+(cat?"":" on")+'" data-act="fvcat:">'+ic("tag")+'<b>Alle Kategorien</b><span><span class="'+(totalS<0?"bad-t":"ok-t")+'">'+eur(Math.abs(totalS))+'</span> ('+all.length+')</span></button>'+
    Object.keys(cats).sort(function(a,b){ return Math.abs(cats[b].s)-Math.abs(cats[a].s); }).map(function(k){ var c=cats[k]; return '<button type="button" class="fsd-cat'+(cat===k?" on":"")+'" data-act="fvcat:'+esc(k)+'">'+ic("tag")+'<b>'+esc(k)+'</b><span><span class="'+(c.s<0?"bad-t":"ok-t")+'">'+eur(Math.abs(c.s))+'</span> ('+c.n+')</span></button>'; }).join("");
  var nodocN=all.filter(noDocV).length;
  var vp=function(v){ if(v.status===50) return pill("draft","Entwurf"); if(v.status===1000) return pill("paid","Bezahlt"); if(v.open>0.005){ var due=v.dueDate||""; return due&&due<F.D.today?pill("due","Fällig"):pill("open","Offen"); } return pill("grey",v.statusLabel); };
  var rows=list.slice(pg*per,(pg+1)*per).map(function(v){ return '<tr class="fsd-row" data-act="sdvou:'+esc(v.id)+'"'+(v.hasDoc&&v.docId&&F.vouDocUrl?' data-prefetch-doc="'+esc(F.vouDocUrl(v))+'"':'')+'><td>'+vp(v)+'</td><td class="m nowrap">'+(v.status===50?'– – –':de(v.date))+'</td><td><div class="k-who">'+kAv(v.supplier)+'<div><div class="sub fsd-who" style="max-width:260px" title="'+esc(v.supplier||"")+'">'+esc(v.supplier||"—")+'</div><div class="sub" style="max-width:260px" title="'+esc(v.desc||"")+'">'+esc(v.desc||"")+'</div></div></div></td><td class="r nowrap">'+(v.cd==="D"?"":"-")+eur(v.gross)+'</td><td class="r nowrap c-open">'+eur(v.open||0)+'</td><td class="c-cat">'+(v.category?'<span class="fsd-chip" title="'+esc(v.category)+'">'+esc(v.category)+'</span>':'')+'</td><td>'+docBadge(v)+'</td></tr>'; }).join("");
  return head("Belege","",'<button class="btn" data-act="sdvoureload">'+ic("sync")+'Aktualisieren</button><button class="btn primary" data-act="voucher">'+ic("plus")+'Ausgabe erfassen</button>')+feeNote(all)+
    '<div class="fsd-vou"><aside class="fsd-card fsd-cats">'+catHtml+'</aside><section class="fsd-card flush fsd-tc"><div class="fsd-bar">'+tabs("fin:vou",f,[["all","Alle"],["draft","Entwurf"],["open","Offen"],["paid","Bezahlt"],["nodoc","Ohne Belegdatei",nodocN]])+search("vou","Suchen …")+'</div>'+
    (f==="nodoc"?mdocPanel(q)+'</section></div>':'<div class="scroll"><table class="fsd-t"><thead><tr><th>Status</th><th>Belegdatum</th><th>Lieferant / Kunde</th><th class="r">Betrag (Brutto)</th><th class="r c-open">Offen (Brutto)</th><th class="c-cat">Kategorie</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="8" class="empty">'+fzEmpty("Keine Belege in dieser Ansicht.","vou")+'</td></tr>')+'</tbody></table></div>'+pager(list.length,per)+'</section></div>');
}
F.action("fvcat",function(k){ UI.fvcat=k; UI.fpg=0; F.render(); });

/* ---------- Belege ohne Datei: Liste, Upload, Vorschläge aus Rechnungsmails (fin-docmatch.js) ---------- */
var MDOC=null;
function noDocV(v){ return !v.hasDoc&&v.status>=100&&(v.type||"VOU")==="VOU"; }
function docBadge(v){ if(v.hasDoc) return v.docSource&&v.docSource.auto?'<span class="m small" title="Automatisch aus Mail: '+esc(v.docSource.subject||"")+'">aus Mail</span>':''; return v.status>=100?'<span class="fsd-pill grey" title="Keine Belegdatei hinterlegt">ohne Datei</span>':''; }
function mdocLoad(force){ var y=String(F.D.year); if(!force&&MDOC&&(MDOC.year===y||MDOC.busy)) return; MDOC={busy:1,year:y};
  F.api("/admin/api/fin/missing-docs?year="+y).then(function(j){ MDOC=j&&j.ok?j:{err:(j&&j.error)||"Fehler",year:y}; MDOC.year=y; F.render(); }); }
function mdAttHref(s){ return "/admin/api/mail-attachment?folder="+encodeURIComponent(s.folder||"INBOX")+"&uid="+encodeURIComponent(s.uid)+"&index="+encodeURIComponent(s.index||0)+"&account="+encodeURIComponent(s.account||""); }
function mdocPanel(q){
  mdocLoad(); var d=MDOC;
  if(!d||d.busy) return '<div class="sd-empty">Lade Belege ohne Datei …</div>';
  if(d.err) return '<div class="notice">'+esc(d.err)+'</div>';
  var list=(d.vouchers||[]).filter(function(v){ return !q||(v.supplier+" "+v.desc+" "+v.category+" "+v.gross).toLowerCase().indexOf(q)>-1; });
  var l=d.last||{}, info=(d.mail?'Rechnungsmails werden alle 15 Minuten geprüft'+(d.ki?' (KI liest die Anhänge)':' (ohne KI: Absender + Beträge im Mailtext)')+(l.at?' · zuletzt '+esc(String(l.at).slice(11,16))+' Uhr'+(l.proposed?', '+l.proposed+' zur Prüfung vorgeschlagen':''):''):'Kein Postfach verbunden – nur manuelles Hochladen');
  var rows=list.map(function(v){
    var sg=(v.suggestions||[]).map(function(s,i){ return '<div class="fmd-s"><button type="button" class="btn sm" data-act="fmdatt:'+esc(v.id)+'~'+i+'" title="'+esc((s.fromName||s.from)+" · "+deShort(s.date)+(s.gross?" · "+(s.currency&&s.currency!=="EUR"?s.currency+" "+s.gross:eur(s.gross)):"")+(s.invoiceNumber?" · Nr. "+s.invoiceNumber:""))+'">aus Mail: '+esc((s.subject||s.filename||"Anhang").slice(0,60))+' anhängen</button><a class="link small" href="'+esc(mdAttHref(s))+'&inline=1" target="_blank" rel="noopener" data-docview data-doctitle="'+esc(s.filename||s.subject||"Anhang")+'">ansehen</a>'+(s.sim?'':'<span class="m small">nur Betrag</span>')+'</div>'; }).join("");
    var meta=deShort(v.date)+(v.category?' · '+v.category:'')+(v.desc?' · '+v.desc.slice(0,80):'')+(v.enshrined?' · festgeschrieben':'');
    return '<div class="fmd-row"><div class="fmd-l"><b>'+esc(v.supplier||"—")+'</b><span title="'+esc(meta)+'">'+esc(meta)+'</span>'+sg+'</div>'+
      '<b class="fmd-amt">'+(v.cd==="D"?"":"-")+eur(v.gross)+'</b><div class="fmd-a"><label class="btn sm">'+ic("up")+'Datei hochladen<input type="file" data-fmdup="'+esc(v.id)+'" accept="application/pdf,image/png,image/jpeg,image/webp,.xml" hidden></label><button type="button" class="link small" data-act="sdvou:'+esc(v.id)+'">Beleg</button></div></div>';
  }).join("");
  return '<div class="fmd-head"><span>'+info+'</span><button type="button" class="btn sm" data-act="fmdrun">'+ic("sync")+'Mails jetzt prüfen</button></div>'+(rows||'<p class="sd-empty">Alle Belege haben eine Datei.</p>');
}
function mdocDone(j,msg){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast(msg); MDOC=null; delete C.vou[String(F.D.year)]; F.render(); }
F.action("fmdrun",function(){ F.toast("Prüfe Rechnungsmails …"); F.api("/admin/api/fin/missing-docs",{body:{op:"run"}}).then(function(j){ var r=(j&&j.result)||{}; mdocDone(j,r.busy?"Prüfung läuft bereits":r.err?"Fehler: "+r.err:(r.scanned||0)+" Rechnungsmails geprüft · "+(r.proposed||0)+" Zuordnungen unter „Zur Prüfung“"); }); });
F.action("fmdatt",function(a){ var p=String(a).split("~"), v=MDOC&&(MDOC.vouchers||[]).find(function(x){ return x.id===p[0]; }), s=v&&v.suggestions[+p[1]]; if(!s) return;
  F.confirm("Anhang „"+(s.filename||"")+"“ aus der Mail „"+(s.subject||"")+"“ an den Beleg "+(v.supplier||"")+" ("+eur(v.gross)+") hängen?","Anhängen",function(){ F.api("/admin/api/fin/missing-docs",{body:{confirm:true,op:"attach",voucherId:v.id,mailRef:{key:s.key}}}).then(function(j){ mdocDone(j,"Belegdatei angehängt"); }); }); });
F.listen("change","[data-fmdup]",function(el){ var f=el.files&&el.files[0], id=el.getAttribute("data-fmdup"); if(!f) return; if(f.size>15*1024*1024){ F.toast("Die Datei ist größer als 15 MB",true); return; }
  F.toast("Lade „"+f.name+"“ hoch …"); var r=new FileReader(); r.onload=function(){ F.api("/admin/api/fin/missing-docs",{body:{confirm:true,op:"upload",voucherId:id,filename:f.name,mime:f.type,data:String(r.result)}}).then(function(j){ mdocDone(j,"Belegdatei gespeichert"); }); }; r.onerror=function(){ F.toast("Datei konnte nicht gelesen werden",true); }; r.readAsDataURL(f); });

/* ---------- Bank: Konten-Tabelle ---------- */
function txLoad(force){ if(C.busy.tx) return; C.busy.tx=1; F.api("/admin/api/sev/transactions"+(force?"?force=1":"")).then(function(j){ C.busy.tx=0; C.tx=j||{ok:false}; F.render(); }); }
F.action("ftxreload",function(){ C.tx=null; txLoad(true); });
var MO=null;
/* Filter „Geldtransit ausblenden“ (Umbuchungen zwischen eigenen Konten, Mollie-/PayPal-Auszahlungen) – gemerkt */
function noTransit(){ return F.ls?!!F.ls("fsc_notransit"):!!UI.noTransit; }
function transitBtn(short){ var on=noTransit(); return '<button type="button" class="btn'+(on?" primary":"")+'" data-act="ftxnotransit" aria-pressed="'+on+'"'+(short?' title="Geldtransit (Umbuchungen, Auszahlungen) '+(on?'wieder zeigen':'ausblenden')+'"':'')+'>'+(short?(on?"✓ ohne Transit":"ohne Transit"):(on?"Geldtransit ausgeblendet":"Geldtransit ausblenden"))+'</button>'; }
F.action("ftxnotransit",function(){ var v=!noTransit(); if(F.ls) F.ls("fsc_notransit",v); UI.noTransit=v; UI.fpg=0; F.render(); });
/* nach jeder Zuordnung/Buchung: Mollie-Abgleich, Bankliste und Prüf-Liste frisch laden (sonst bleibt „Zuordnen“ stehen) */
F.finAfterBook=function(){ MO=null; C.tx=null; if(F.reviewReset) F.reviewReset(); };
F.finInvReset=function(id){ if(id) delete DET[id]; else DET={}; C.tx=null; F.render(); };

/* ---------- Überzahlung, Guthaben, Zahlungen einer Rechnung (Zahlung lösen – auch bei festgeschriebener Rechnung) ---------- */
F.css(
  '.fin-over{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;width:100%;margin-top:10px;padding:9px 12px;border:1px solid var(--warn);border-radius:12px;background:var(--warn-soft);color:var(--ink);font:inherit;font-size:13.5px;text-align:left;cursor:pointer;min-height:44px}'+
  '.fin-over:hover{filter:brightness(1.08)}.fin-over b{font-variant-numeric:tabular-nums}.fin-over svg{width:16px;height:16px;vertical-align:-3px;margin-right:6px;color:var(--warn)}.fin-over .go{font-weight:600;white-space:nowrap}'+
  '.fin-over.cr{border-color:var(--line);background:var(--sunk);cursor:default}.fin-over.cr svg{color:var(--ink-2)}.fin-over small{color:var(--ink-2);font-size:12.5px}'+
  '.fin-overl{background:none;border:0;padding:0;color:var(--warn);font:inherit;font-size:12px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}'+
  '.fin-overl.fsm-ovl{display:flex;align-items:center;width:100%;min-height:40px;margin-top:-4px;padding:0 16px 6px;font-size:13px}'+
  '.fin-pay{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.fin-pay:first-of-type{border-top:0}'+
  '.fin-pay>div{min-width:0}.fin-pay b{font-variant-numeric:tabular-nums;font-weight:600;font-size:13.5px}.fin-pay small{display:block;color:var(--ink-2);font-size:12.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.fin-auto{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;padding:10px 0;border-top:1px solid var(--line);flex-wrap:wrap}.fin-auto:first-of-type{border-top:0}.fin-auto>div{min-width:0;flex:1 1 240px}'+
  '.fin-auto b{display:block;font-size:14px;font-weight:600;overflow-wrap:anywhere}.fin-auto small{display:block;color:var(--ink-2);font-size:12.5px}.fin-auto .amt{font-variant-numeric:tabular-nums;font-weight:700;color:var(--ok);white-space:nowrap}'
);
function overHtml(id,d,i0,mobile){
  var o=Math.round((+(d&&d.over)||+(i0&&i0.over)||0)*100)/100, cr=+(d&&d.credit)||+(i0&&i0.credit)||0, h="";
  if(o>0.005&&(F.overOnline(i0)||F.overOnline(d))) h+='<div class="fin-over cr"><span>'+ic("alertCircle")+'Mehr bezahlt <b class="money">'+eur(o)+'</b></span><small>Mollie-Connect-Provisionen über der Rechnungssumme – siehe Mollie-Abgleich</small></div>';
  else if(o>0.005) h+=F.D.sev.local?'<button type="button" class="fin-over" data-act="overpay:'+esc(id)+'"><span>'+ic("alertCircle")+'Überzahlung <b class="money">'+eur(o)+'</b></span><span class="go">zuordnen →</span></button>'
    :'<div class="fin-over cr"><span>'+ic("alertCircle")+'Überzahlung <b class="money">'+eur(o)+'</b></span><small>Guthaben beim Kunden</small></div>';
  /* Guthaben: es gibt nur die Rücküberweisung (Vorschlag „Guthaben zurückgezahlt“), kein nachträgliches Verrechnen – Text entsprechend */
  if(cr>0.005) h+='<div class="fin-over cr"><span>'+ic("wallet")+'Guthaben beim Kunden <b class="money">'+eur(cr)+'</b></span><small>wartet auf die Rücküberweisung</small></div>';
  return h;
}
function payCard(id,d,mobile,canc){
  var ps=(d&&d.payments)||[], loc=F.D.sev.local&&!canc&&!(d&&d.cancelled)&&(d&&d.type)!=="SR"; if(!ps.length) return "";   /* storniert: Zahlungen löst Storno/Gutschrift (Server lehnt „Lösen“ ab) */
  return '<section class="'+(mobile?"fsm-card":"fsd-card")+'">'+(mobile?'<h3>Zahlungen</h3>':'<div class="fsd-ctitle">Zahlungen</div>')+ps.map(function(p){
    var sub=(p.name?p.name+" · ":"")+(p.purpose||"");
    return '<div class="fin-pay"><div><b class="money">'+(p.date?de(p.date)+' · ':'')+eur(p.amount)+'</b>'+(p.auto?' '+pill("grey","automatisch"):'')+(p.extra?' '+pill("grey",{fee:"+ Mahnspesen",interest:"+ Verzugszinsen",tip:"+ Trinkgeld",credit:"+ Guthaben",invoices:"+ weitere Rechnung"}[p.extra]||""):'')+(sub?'<small title="'+esc(sub)+'">'+esc(sub)+'</small>':'')+'</div>'+
      (loc&&p.txId?'<button type="button" class="btn sm" data-act="finunbook:'+esc(id)+'|'+esc(p.txId)+'" title="Nur die Zuordnung lösen – der Bankumsatz ist danach wieder offen">Lösen</button>':'')+'</div>'; }).join("")+'</section>';
}
/* Forderungsausfall: offene Rechnung ohne Zahlung als erledigt ausbuchen (z. B. Konkurs) – rückgängig über das Menü */
F.action("finwo",function(id){
  var i=(F.D.sev.invoices||[]).find(function(x){ return x.id===id; })||DET[id]||{};
  F.confirm("Rechnung "+(i.nr||"")+(i.contact?" ("+(i.contact.name||i.contact)+")":"")+" mit offen "+F.eur(i.open!=null?i.open:(i.gross||0))+" als uneinbringlich ausbuchen? Sie gilt danach als erledigt (kein Mahnlauf, nicht mehr offen), es wird keine Zahlung gebucht. Wird später doch gezahlt: „Ausbuchen rückgängig“ und die Zahlung normal zuordnen.","Ausbuchen",function(){
    F.api("/admin/api/fin/payment",{body:{confirm:true,op:"writeoff",invoiceId:id,reason:"uneinbringlich"}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Rechnung ausgebucht"); F.finInvReset(id); F.load(true); });
  },true);
});
F.action("finwoundo",function(id){
  F.confirm("Ausbuchen rückgängig machen? Die Rechnung ist danach wieder offen.","Wieder offen",function(){
    F.api("/admin/api/fin/payment",{body:{confirm:true,op:"writeoffundo",invoiceId:id}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Rechnung wieder offen"); F.finInvReset(id); F.load(true); });
  });
});
F.action("finunbook",function(v){
  var q=String(v).split("|"), id=q[0], txId=q[1], d=DET[id], p=d&&(d.payments||[]).find(function(x){ return x.txId===txId; });
  F.confirm("Zahlung"+(p?" vom "+de(p.date)+" ("+F.eur(p.amount)+")":"")+" von "+((d&&d.nr)||"dieser Rechnung")+" lösen? Die Rechnung ist danach wieder offen, der Bankumsatz unter „Bank“ wieder zuzuordnen. Zusatzbelege aus dieser Zahlung (Mahnspesen, Zinsen, Trinkgeld, Zahlungsgebühr, Guthaben) und eine Aufteilung auf weitere Rechnungen werden mit entfernt. Die Rechnung selbst bleibt unverändert.","Zahlung lösen",function(){
    F.api("/admin/api/fin/payment",{body:{confirm:true,op:"unbook",invoiceId:id,txId:txId}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Zahlung gelöst – Umsatz wieder offen"); F.finInvReset(id); if(F.finAfterBook) F.finAfterBook(); F.load(true); });
  },true);
});
/* „Zur Prüfung“: Zahlungseingang ↔ Rechnung mit Überzahlung → beim Bestätigen erst „Woher kommt die Differenz?“ (statt stiller Überzahlung) */
function wrapReview(){
  var o=F.actions.rvok; if(!o||o._over) return;
  var w=function(id,el,e){
    if(!/^im:/.test(String(id))||!F.D.sev||!F.D.sev.local||!F.bankOver) return o(id,el,e);
    F.api("/admin/api/fin/proposals?detail="+encodeURIComponent(id)).then(function(j){
      var x=j&&j.ok&&j.item; if(!x||!(x.over>0.004)) return o(id,el,e);
      var t=(j.txs||[])[0]||{}; F.closeModal();
      if(!F.bankOver({id:x.txId,amount:+t.amount||+x.amount||0,name:t.name||"",purpose:t.purpose||""},x.invoiceId)) o(id,el,e);
    }).catch(function(){ o(id,el,e); });
  };
  w._over=true; F.actions.rvok=w;
}
window.addEventListener("load",function(){ wrapReview(); });
/* Automatisch verbuchte Zahlungseingänge (Bank/Mollie, exakt und eindeutig) – jederzeit „Rückgängig“ */
function autoList(){ return ((F.D&&F.D.sev&&F.D.sev.autoBooked)||[]).filter(function(a){ return !a.undone; }); }
function autoCard(mobile){
  var l=autoList(); if(!l.length) return "";
  return '<section class="'+(mobile?"fsm-card":"fsd-card")+'"><div class="rv-gh"><b>Automatisch verbucht <span class="muted">(letzte 7 Tage)</span></b></div><p class="muted small" style="margin:0 0 6px">Zahlungseingänge, die genau und eindeutig zu einer Rechnung passten. Passt etwas nicht: „Rückgängig“ löst nur die Zahlung, der Umsatz kommt wieder zur Prüfung.</p>'+
    l.map(function(a){ return '<div class="fin-auto"><div><b>'+esc(a.contact||a.payer||"Zahlung")+' → Rechnung '+esc(a.nr||"")+'</b><small>'+(a.date?de(a.date)+' · ':'')+esc(a.source==="Mollie"?"Mollie":"Bank")+(a.why?' · '+esc(a.why):'')+'</small></div><span class="amt money">'+eur(a.amount)+'</span><span class="row" style="gap:6px"><button type="button" class="btn sm" data-act="fin:invd:'+esc(a.invoiceId)+'">Ansehen</button><button type="button" class="btn sm" data-act="autoundo:'+esc(a.id)+'">Rückgängig</button></span></div>'; }).join("")+'</section>';
}
F.action("autoundo",function(id){
  var a=autoList().find(function(x){ return x.id===id; }); if(!a) return;
  F.confirm("Automatische Buchung rückgängig machen? Die Zahlung "+F.eur(a.amount)+(a.contact?" von "+a.contact:"")+" wird von Rechnung "+(a.nr||"")+" gelöst, der Umsatz ist wieder offen und landet unter „Zur Prüfung“.","Rückgängig",function(){
    F.api("/admin/api/fin/payment",{body:{confirm:true,op:"autoundo",id:id}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; }
      a.undone=true; F.toast("Rückgängig – Umsatz wieder offen"); F.finInvReset(a.invoiceId); if(F.finAfterBook) F.finAfterBook(); F.load(true); });
  });
});
F.action("autoseen",function(id){ var s=F.ls("fsc_autobook_seen")||{}; s[id]=Date.now(); Object.keys(s).forEach(function(k){ if(Date.now()-s[k]>30*864e5) delete s[k]; }); F.ls("fsc_autobook_seen",s); F.render(); });
/* „Heute“: ruhige Zeile je automatisch verbuchter Zahlung („Zahlung eingegangen: …“) mit „Rückgängig“ */
F.feed(function(){
  var seen=F.ls("fsc_autobook_seen")||{};
  return autoList().filter(function(a){ return !seen[a.id]; }).slice(0,5).map(function(a){
    return {id:"autobook:"+a.id,rank:6,sev:"ok",icon:"euro",tag:["ok","Zahlung"],t:"Zahlung eingegangen: "+(a.contact||a.payer||"Kunde")+" · "+F.eur(a.amount),d:"Rechnung "+(a.nr||"")+" automatisch verbucht"+(a.date?" · "+de(a.date):"")+(a.source==="Mollie"?" · über Mollie":""),
      acts:[["Rückgängig","autoundo:"+a.id],["Rechnung","fin:invd:"+a.invoiceId],["Gesehen","autoseen:"+a.id,"primary"]]}; });
});
/* Mollie-Abgleich je Konto: eingenommen → Gebühren → netto → ausbezahlt (auf der Bank?) → noch bei Mollie, Kontrolle gegen den Mollie-Saldo */
function mollieCard(m){
  var ok=m.diff==null?null:Math.abs(m.diff)<0.02, st=function(l,v,cls,sub){ return '<div class="mo-k"><span>'+l+'</span><b class="num'+(cls?" "+cls:"")+'">'+v+'</b>'+(sub?'<i>'+sub+'</i>':'')+'</div>'; };
 var op=!!(UI.moOpen&&UI.moOpen[m.id]), bal=m.mollieBalance!=null?m.mollieBalance:m.stillAtMollie, todo=(m.unmatched||[]).length;
  /* einzeilig wie die Bankkonten: Name · Guthaben bei Mollie; Klick klappt den Abgleich auf */
  return '<details class="fsd-card mo mo-x" data-mo="'+esc(m.id)+'"'+(op?' open':'')+'><summary class="mo-line"><span class="mo-an"><b>'+esc(m.name)+'</b></span><span class="muted small">'+(m.pending?'davon '+eur(m.pending)+' in Bearbeitung':'Guthaben bei Mollie')+(todo?' · <span class="bad-t">'+todo+' offen</span>':'')+'</span><b class="num">'+eur(bal)+'</b>'+
    (ok==null?'<span class="fsd-pill grey">noch nicht abgerufen</span>':ok?'<span class="fsd-pill paid">Saldo stimmt</span>':'<span class="fsd-pill due">Abweichung '+eur(m.diff)+'</span>')+'</summary><div class="mo-body"><div class="muted small" style="margin:4px 0 2px">Abgleich '+esc(String(F.D.year))+'</div>'+
    '<div class="mo-flow">'+st("Eingenommen (brutto)",eur(m.gross),"",m.countPayments+" Zahlungen")+'<em>−</em>'+st("Mollie-Gebühren",eur(m.fees),"bad-t","an den Rechnungen gebucht")+'<em>=</em>'+st("Netto",eur(m.net),"")+
      '<em>→</em>'+st("Ausbezahlt",eur(m.payouts),"",m.payoutsMissing.length?'<b class="bad-t">'+m.payoutsMissing.length+' nicht auf der Bank gefunden</b>':"alle auf der Bank gefunden")+'<em>·</em>'+st("Noch bei Mollie",eur(m.stillAtMollie),"",m.mollieBalance!=null?"Mollie meldet "+eur(m.mollieBalance)+(m.pending?" (davon "+eur(m.pending)+" in Bearbeitung)":""):"")+'</div>'+
    ((m.byProfile||[]).length>1?'<div class="mo-prof">'+m.byProfile.map(function(b){ return '<span><b>'+esc(b.name)+'</b> '+eur(b.gross+b.provisions)+' · Gebühren '+eur(b.fees)+(b.unmatched?' · <i class="bad-t">'+b.unmatched+' offen</i>':'')+'</span>'; }).join("")+'</div>':'')+
    (m.provisions||m.refunds?'<div class="muted small" style="margin-top:6px">'+(m.provisions?'Provisionen (Connect) '+eur(m.provisions)+' · ':'')+(m.refunds?'Rückerstattungen '+eur(m.refunds):'')+'</div>':'')+
    ((m.notices||[]).map(function(t){ return '<div class="notice" style="margin-top:8px">'+esc(t)+'</div>'; }).join(""))+
    ((m.passthrough||[]).map(function(p){ return '<div class="notice" style="margin-top:8px">Fremdgeld <b>'+esc(p.party)+'</b>: '+p.count+' Zahlungen '+deShort(p.from)+'–'+deShort(p.to)+' · '+eur(p.net)+' netto (brutto '+eur(p.gross)+') – kein Umsatz, an den Betrieb weiterzuleiten (abzüglich deiner Provision).'+
      (p.late&&p.late.count?'<div style="margin-top:6px">Davon <b>'+p.late.count+' später automatisch erkannt</b> ('+eur(p.late.net)+'): '+p.late.list.slice(0,12).map(function(x){ return deShort(x.date)+" "+eur(x.amount)+(x.desc?" "+esc(x.desc):""); }).join(" · ")+(p.late.count>12?" …":"")+' – bitte prüfen, ob sie in der letzten Abrechnung an den Betrieb schon enthalten sind.</div>':'')+'</div>'; }).join(""))+
    ((m.unmatchedGroups||[]).map(function(g){ return '<div class="row-between" style="margin-top:8px;gap:10px;flex-wrap:wrap"><span class="small">'+g.count+' offene Zahlungen für <b>'+esc(g.party)+'</b> ('+eur(g.sum)+')</span><button class="btn sm" data-act="mopass:'+esc(m.id)+'|'+esc(g.party)+'">Als Fremdgeld für '+esc(g.party)+' markieren</button></div>'; }).join(""))+
    (m.unmatched.length?'<details class="mo-open"><summary><b>'+m.unmatched.length+' Zahlung'+(m.unmatched.length===1?"":"en")+' noch keiner Rechnung zugeordnet</b> <span class="muted">('+eur(m.unmatched.reduce(function(a,x){ return a+x.gross; },0))+' brutto)</span></summary>'+m.unmatched.slice(0,30).map(function(x){ return '<div class="mo-row" id="tx-'+esc(x.id)+'"><span>'+deShort(x.date)+'</span><span class="mo-who" title="'+esc((x.name||"")+(x.purpose?" · "+x.purpose:""))+'">'+esc(x.name||"")+' <i>'+esc(x.purpose||"")+'</i></span><b class="num">'+eur(x.gross)+'</b><span class="muted">Gebühr '+eur(x.fee)+'</span><button class="btn sm" data-act="ftxassign:'+esc(x.id)+'">Zuordnen</button></div>'; }).join("")+'</details>':'<div class="muted small" style="margin-top:6px">Alle Zahlungen einer Rechnung zugeordnet.</div>')+
    (m.payoutsMissing.length?'<div class="notice" style="margin-top:8px">Auszahlungen ohne Bankumsatz: '+m.payoutsMissing.map(function(x){ return deShort(x.date)+" "+eur(x.amount); }).join(", ")+' – Kontoauszug aus George importieren, dann werden sie automatisch verknüpft.</div>':'')+'</div></details>';
}
document.addEventListener("toggle",function(e){ var el=e.target; if(!el||!el.matches||!el.matches("details.mo-x")) return; UI.moOpen=UI.moOpen||{}; UI.moOpen[el.getAttribute("data-mo")]=el.open; },true);
F.action("mopass",function(v){ var i=v.indexOf("|"), acc=v.slice(0,i), party=v.slice(i+1);
  F.confirm("Alle offenen Mollie-Zahlungen für „"+party+"“ als Fremdgeld markieren? Sie zählen dann nicht als dein Umsatz und gelten als erledigt; die Summe siehst du hier als „an den Betrieb weiterzuleiten“.","Markieren",function(){ F.api("/admin/api/fin/mollie",{body:{confirm:true,op:"passthrough",party:party,accountId:acc}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast(j.result.count+" Zahlungen markiert ("+eur(j.result.sum)+")"); if(F.finAfterBook) F.finAfterBook(); F.render(); }); }); });
F.action("fmollie",function(){ F.toast("Rufe Mollie ab …"); F.api("/admin/api/fin/mollie",{body:{confirm:true}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Mollie-Abruf fehlgeschlagen",true); return; } MO=null; C.tx=null; var o=(j.result.orgs||[]).reduce(function(a,x){ a.n+=x.added||0; a.f+=x.fees||0; a.p+=x.linked||0; if(x.error) a.e.push(x.org+": "+x.error); return a; },{n:0,f:0,p:0,e:[]}); F.toast(o.e.length?o.e.join(" · "):(o.n+" Zahlungen, "+o.f+" Gebühren abgerufen – Zuordnungen liegen unter „Zur Prüfung“"),!!o.e.length); if(F.reviewReset) F.reviewReset(); F.load(true); }); });
/* PayPal direkt (nur lesend): täglicher Abruf am Server, hier Status, Saldo-Kontrolle und manueller Abruf */
var PP=null;
function paypalBox(){
  if(!PP||!PP.ok) return "";
  if(!PP.configured) return '<section class="fsd-card"><div class="fsd-ctitle">PayPal verbinden</div><p class="muted" style="font-size:13px;margin:6px 0 0">Unter <b>developer.paypal.com → Apps &amp; Credentials → Live → Create App</b> eine App anlegen, bei den Funktionen nur <b>Transaction search</b> anhaken und Client-ID und Secret in Railway als <b>PAYPAL_CLIENT_ID</b> und <b>PAYPAL_SECRET</b> eintragen. Danach kommen die PayPal-Umsätze täglich automatisch – Gebühren an der jeweiligen Zahlung, Auszahlungen aufs Bankkonto als Geldtransit.</p></section>';
  var l=PP.last||{}, d=l.diff;
  return '<section class="fsd-card mo"><div class="row-between"><div class="fsd-ctitle" style="margin:0">PayPal <span class="muted" style="font-size:12px;font-weight:400">'+(PP.at?"zuletzt abgerufen "+de(PP.at.slice(0,10))+" "+PP.at.slice(11,16):"wird täglich automatisch abgerufen")+'</span></div>'+
    (PP.error?'<span class="fsd-pill due">'+esc(PP.error)+'</span>':d==null?'<span class="fsd-pill grey">noch nicht abgerufen</span>':Math.abs(d)<0.02?'<span class="fsd-pill paid">Saldo stimmt mit PayPal überein</span>':'<span class="fsd-pill due">Abweichung zum PayPal-Saldo '+eur(d)+'</span>')+'</div>'+
    (l.at?'<div class="muted small" style="margin-top:6px">Letzter Abruf: '+(l.added||0)+' neue Umsätze'+(l.fees?', '+l.fees+' mit Gebühr':'')+(l.dup?', '+l.dup+' schon vorhanden':'')+(l.balance!=null?' · PayPal-Saldo '+eur(l.balance):'')+'</div>':'')+'</section>';
}
F.action("fpaypal",function(){ F.toast("Rufe PayPal ab …"); F.api("/admin/api/fin/paypal",{body:{confirm:true}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"PayPal-Abruf fehlgeschlagen",true); return; } PP=null; C.tx=null; var r=j.result||{}; F.toast((r.added||0)+" neue PayPal-Umsätze"+(r.fees?", "+r.fees+" mit Gebühr":"")); F.load(true); }); });
/* George direkt (PSD2 über Enable Banking, nur Kontoinformation): verbinden, Freigabe-Laufzeit, Saldo-Kontrolle, manueller Abruf */
var EB=null;
/* Abruf gestört (29.12.2026): die Bank lehnt ab oder der letzte erfolgreiche Abruf ist über 36 Stunden her (auch nach einem Server-Neustart erkennbar) →
   „Freigabe erneuern“ anbieten, nicht erst 14 Tage vor Ablauf. Die alte Freigabe bleibt gültig, bis die neue in George bestätigt ist. */
function ebBad(x){ var ats=(x.accounts||[]).map(function(a){ return a.at; }).filter(Boolean).sort(), last=ats[0]||"";
  var err=((EB&&EB.problems)||[]).some(function(p){ return p.bank===x.bank; }), old=!!last&&Date.now()-Date.parse(last)>36*36e5;
  return err||old?{last:last}:null; }
function ebDays(x){ return x.validUntil?Math.round((Date.parse(x.validUntil)-Date.now())/864e5):null; }
function ebRenew(x){ var d=ebDays(x); return (d!=null&&d<14)||!!ebBad(x); }
function ebNote(x){ var b=ebBad(x); return b?'<div class="notice" style="margin-top:8px"><b>Die Bank liefert gerade keine Umsätze.</b> '+(b.last?"Letzter erfolgreicher Abruf: "+new Date(b.last).toLocaleString("de-AT",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"})+". ":"")+'„Freigabe erneuern“ öffnet George – dort bestätigen. Klappt es danach nicht, den Kontoauszug importieren.'+ebWhy(x)+'</div>':""; }
/* Genauer Grund bleibt stehen: Meldung vom letzten Abruf und von der letzten Freigabe (fsc_ebfehler, 7 Tage) */
function ebWhy(x){ var l=[], t=((EB&&EB.problems)||[]).filter(function(p){ return p.bank===x.bank; }).map(function(p){ return p.error; }).filter(function(e,i,a){ return e&&a.indexOf(e)===i; }), f=F.ls&&F.ls("fsc_ebfehler");
  if(t.length) l.push("<b>Meldung beim Abruf:</b> "+esc(t.join(" · ")));
  if(f&&f.msg&&Date.now()-f.at<7*864e5) l.push("<b>Freigabe am "+new Date(f.at).toLocaleString("de-AT",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+" nicht geklappt:</b> "+esc(f.msg));
  return l.length?'<div class="eb-why small" style="margin-top:8px;overflow-wrap:anywhere">'+l.join("<br>")+'</div>':""; }
function ebankBox(){
  if(!EB||!EB.ok) return "";
  if(!EB.configured) return '<section class="fsd-card"><div class="fsd-ctitle">George direkt verbinden</div><p class="muted" style="font-size:13px;margin:6px 0 0">Bei <b>enablebanking.com</b> kostenlos registrieren, im Control Panel eine Anwendung (Production, „Restricted“ – nur eigene Konten) anlegen, als Redirect-URL <b>https://www.fs-creative.at/admin/api/fin/ebank/callback</b> eintragen und den Schlüssel erzeugen lassen. Danach in Railway <b>EB_APP_ID</b> (Application-ID) und <b>EB_PRIVATE_KEY</b> (Inhalt der .pem-Datei) setzen. Dann erscheint hier „George verbinden“.</p></section>';
  var ss=EB.sessions||[];
  if(!ss.length) return '<section class="fsd-card"><div class="row-between"><div><div class="fsd-ctitle" style="margin:0">George direkt verbinden</div><div class="muted small">Freigabe einmal in George bestätigen – danach kommen die Umsätze täglich automatisch (gilt 180 Tage).</div></div><button class="btn primary" data-act="febconnect">George verbinden</button></div></section>';
  return ss.map(function(x){ var days=x.validUntil?Math.round((Date.parse(x.validUntil)-Date.now())/864e5):null;
    return '<section class="fsd-card mo"><div class="row-between"><div class="fsd-ctitle" style="margin:0">'+esc(x.bank)+' <span class="muted" style="font-size:12px;font-weight:400">'+(days!=null?(days>0?"Freigabe noch "+days+" Tage":"Freigabe abgelaufen"):"")+(EB.at?" · zuletzt abgerufen "+de(EB.at.slice(0,10))+" "+EB.at.slice(11,16):" · täglich automatisch")+'</span></div>'+
      (ebRenew(x)?'<button class="btn primary" data-act="febconnect">Freigabe erneuern</button>':'')+'</div>'+ebNote(x)+
      x.accounts.map(function(a){ var d=a.diff; return '<div class="mo-acc"><span class="mo-an" title="'+esc(a.name)+'"><b>'+esc(a.name)+'</b><button type="button" class="link small fsd-ren" data-act="febren:'+esc(a.id)+'" title="Umbenennen" aria-label="Konto umbenennen">'+ic("edit")+'</button></span><span class="muted mo-iban">'+esc(a.iban||"")+'</span><b class="num">'+(a.balance!=null?eur(a.balance):"—")+'</b>'+(d==null?'<span class="fsd-pill grey">noch nicht abgerufen</span>':Math.abs(d)<0.02?'<span class="fsd-pill paid">Saldo stimmt</span>':'<span class="fsd-pill due">Abweichung '+eur(d)+'</span>')+'</div>'; }).join("")+
      (EB.error?'<div class="notice" style="margin-top:8px">'+esc(EB.error)+'</div>':'')+'</section>'; }).join("");
}
F.action("febconnect",function(){ F.toast("Öffne George-Freigabe …"); var w=window.open("about:blank","_blank"); F.api("/admin/api/fin/ebank",{body:{op:"start"}}).then(function(j){ if(!j||!j.ok||!j.url){ if(w) w.close(); F.toast((j&&j.error)||"Verbinden fehlgeschlagen",true); return; }
    // eigenes Fenster (in der Dock-App öffnet die Bank sowieso im Browser) – hier warten, bis die Freigabe angekommen ist
    if(w) w.location.href=j.url; else { location.href=j.url; return; }
    var before=EB&&EB.sessions?JSON.stringify(EB.sessions.map(function(x){ return x.validUntil; })):"", n=0;
    F.toast("Freigabe im Browserfenster bestätigen – das Cockpit aktualisiert sich danach von selbst");
    var t=setInterval(function(){ if(++n>120){ clearInterval(t); return; } F.api("/admin/api/fin/ebank").then(function(e){ if(e&&e.ok&&JSON.stringify((e.sessions||[]).map(function(x){ return x.validUntil; }))!==before&&(e.sessions||[]).length){ clearInterval(t); EB=e; C.tx=null; F.toast("George verbunden – Umsätze werden abgerufen"); F.render(); setTimeout(function(){ EB=null; C.tx=null; F.load(true); },8000); } }); },5000); }); });
F.action("febren",function(id){ var a=null; (EB.sessions||[]).forEach(function(x){ x.accounts.forEach(function(y){ if(y.id===id) a=y; }); }); var nm=prompt("Neuer Name für das Konto",a?a.name:""); if(!nm) return; F.api("/admin/api/fin/ebank",{body:{op:"rename",id:id,name:nm}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } EB=null; C.tx=null; F.render(); }); });
F.action("febdisc",function(b){ F.confirm("Verbindung zu "+b+" trennen? Bereits importierte Umsätze bleiben.","Trennen",function(){ F.api("/admin/api/fin/ebank",{body:{op:"disconnect",bank:b}}).then(function(){ EB=null; F.render(); }); },true); });
F.action("febsync",function(){ F.toast("Rufe Bankumsätze ab …"); F.api("/admin/api/fin/ebank",{body:{op:"sync",confirm:true}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Abruf fehlgeschlagen",true); return; } EB=null; C.tx=null; var e=(j.result.accounts||[]).filter(function(x){ return x.error; }), n=(j.result.accounts||[]).reduce(function(a,x){ return a+(x.added||0); },0); F.toast(e.length?e.map(function(x){ return x.account+": "+x.error; }).join(" · "):n+" neue Bankumsätze",!!e.length); F.load(true); }); });
(function(){ var h=location.hash||""; if(h.indexOf("#bank-verbunden")===0||h.indexOf("#bank-fehler=")===0){ var bm=""; if(h.indexOf("#bank-fehler=")===0){ try{ bm=decodeURIComponent(h.slice(13)); }catch(e){ bm=h.slice(13); } } if(F.ls) F.ls("fsc_ebfehler",bm?{at:Date.now(),msg:bm.slice(0,400)}:null); setTimeout(function(){ if(bm) F.toast("George: "+bm,true); else F.toast("George verbunden – Umsätze werden abgerufen"); try{ history.replaceState(null,"",location.pathname+location.search); }catch(e){} },800); } })();
/* ---------- Konten im George-Stil (Simon 07.11.2026): Kontokarten mit Farbe, Gesamtkarte, Karten/Liste, „Anpassen“
   (Reihenfolge, ausblenden, Farbe), Filter Eingänge/Ausgänge + Zeitraum, Sortierung, Tagesgruppen, Monats-Spotlight.
   Alles nur Ansicht – gemerkt im Browser (fsc_konten, fsc_txf); keine Funktion fällt weg. ---------- */
var KCOL=["#2870ed","#0b8f6a","#7a4fd6","#e0692b","#d23f6a","#1f9bb5","#4a5568","#b8860b"];
function kPrefs(){ var p=(F.ls&&F.ls("fsc_konten"))||{}; p.order=p.order||[]; p.hide=p.hide||{}; p.col=p.col||{}; p.view=p.view||"cards"; return p; }
function kSave(p){ if(F.ls) F.ls("fsc_konten",p); F.render(); }
/* Farbe je Anbieter (Simon 07.11.2026): George/Erste blau, Mollie dunkel, PayPal navy, Kasse grün – eigene Farbe aus „Anpassen“ geht vor */
function kProv(a){ var n=String(a.name||"")+" "+String(a.type||""); if(/mollie/i.test(n)) return "mollie"; if(/paypal/i.test(n)) return "paypal"; if(/kass|register|bar/i.test(n)) return "kasse"; if(/stripe/i.test(n)) return "stripe"; return "george"; }
var KPROV={george:"#2870ed",mollie:"#1f2430",paypal:"#003087",kasse:"#0b8f6a",stripe:"#635bff"};
function kColor(a,i){ var p=kPrefs(); return p.col[a.id]||KPROV[kProv(a)]||KCOL[i%KCOL.length]; }
function kSorted(accs){ var o=kPrefs().order; return accs.slice().sort(function(a,b){ var x=o.indexOf(a.id), y=o.indexOf(b.id); return (x<0?999:x)-(y<0?999:y); }); }
function kNorm(n){ return String(n||"").toLowerCase().replace(/[–—-]/g," ").replace(/\s+/g," ").trim(); }
function kStat(a){ var n=kNorm(a.name), hit=null;
  ((EB&&EB.sessions)||[]).forEach(function(x){ (x.accounts||[]).forEach(function(y){ if(kNorm(y.name)===n||(a.iban&&y.iban&&String(y.iban).replace(/\s/g,"")===String(a.iban).replace(/\s/g,""))) hit={d:y.diff}; }); });
  ((MO&&MO.summary)||[]).forEach(function(m){ if(kNorm(m.name)===n) hit={d:m.diff,sw:-(+m.pending||0),why:"Laut Buchhaltung liegen noch "+eur(m.stillAtMollie)+" bei Mollie, Mollie meldet "+eur(m.mollieBalance!=null?m.mollieBalance:0)+(m.pending?" (davon "+eur(m.pending)+" in Bearbeitung – die sind in der Buchhaltung noch nicht drin)":"")+". Meist fehlt eine Auszahlung als Geldtransit oder Zahlungen sind noch in Bearbeitung."}; });
  if(hit&&hit.why==null&&hit.d!=null) hit.why="Die Bank zählt vorgemerkte Umsätze schon zum Kontostand, gebucht sind sie noch nicht – darum unterscheidet sich der Saldo um "+eur(Math.abs(+hit.d||0))+". Nach der Buchung (meist 1–2 Werktage) verschwindet das von selbst. Bleibt es länger, fehlt oder doppelt ein Umsatz.";
  if(!hit||hit.d==null) return ""; if(Math.abs(hit.d)<0.02) return '<span class="k-st ok">✓ Saldo stimmt</span>';
  /* „In Schwebe“ statt „Abweichung“ (Simon 07.11.2026): erklärt sich die Differenz durch vorgemerkte Zahlungen (Mollie „in Bearbeitung“) bzw. bei der Bank durch
     vorgemerkte, noch nicht gebuchte Umsätze, ist sie keine Abweichung. Echte Abweichung nur, wenn Mollie den Rest nicht erklärt. */
  if(hit.sw!=null&&Math.abs(hit.d-hit.sw)>=0.02) return '<span class="k-st bad" data-act="kwhy" title="'+esc(hit.why||"")+'">Abweichung '+eur(hit.d-hit.sw)+' ⓘ</span>';
  return '<span class="k-st sw" data-act="kwhy" title="'+esc(hit.why||"")+'">'+eur(Math.abs(hit.d))+' in Schwebe ⓘ</span>'; }
/* ⓘ auch ohne Maus lesbar: antippen zeigt die Erklärung */
F.action("kwhy",function(v,el){ F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">'+esc(el.textContent.replace("ⓘ","").trim())+'</h2>'+F.btnClose()+'</div><p style="margin:0">'+esc(el.title)+'</p></div>',"narrow"); });
function kIban(a){ var s=String(a.iban||"").replace(/\s+/g,""); return s?s.replace(/(.{4})/g,"$1 ").trim():""; }
function txF(){ var f=(F.ls&&F.ls("fsc_txf"))||{}; return {t:f.t||"all",p:f.p||"all",s:f.s||"date"}; }
F.action("ktxf",function(v){ var k=v.split("|"), f=txF(); f[k[0]]=k[1]; if(F.ls) F.ls("fsc_txf",f); UI.fpg=0; F.render(); });
F.listen("change","[data-ktxs]",function(el){ var f=txF(); f.s=el.value; if(F.ls) F.ls("fsc_txf",f); UI.fpg=0; F.render(); });
F.action("kview",function(v){ var p=kPrefs(); p.view=v; kSave(p); });
F.action("kedit",function(){ UI.kEdit=!UI.kEdit; F.render(); });
F.action("khide",function(id){ var p=kPrefs(); if(p.hide[id]) delete p.hide[id]; else p.hide[id]=1; kSave(p); });
F.action("kcol",function(v){ var k=v.split("|"), p=kPrefs(); p.col[k[0]]=k[1]; kSave(p); });
F.action("kmove",function(v){ var k=v.split("|"), ids=kSorted(C.tx.accounts||[]).map(function(a){ return a.id; }), i=ids.indexOf(k[0]), j=i+(+k[1]);
  if(i<0||j<0||j>=ids.length) return; ids.splice(j,0,ids.splice(i,1)[0]); var p=kPrefs(); p.order=ids; kSave(p); });
/* „Alle aktualisieren“ (Simon 07.11.2026): George, Mollie und PayPal nacheinander abrufen, danach die Umsätze frisch laden */
F.action("fallsync",function(){ if(UI.kSync) return; UI.kSync=1; F.render();
  var jobs=[], res=[], err=[];
  if(EB&&EB.sessions&&EB.sessions.length) jobs.push(["George",function(){ return F.api("/admin/api/fin/ebank",{body:{op:"sync",confirm:true}}).then(function(j){ if(!j||!j.ok) throw new Error((j&&j.error)||"Abruf fehlgeschlagen"); var n=(j.result.accounts||[]).reduce(function(a,x){ if(x.error) err.push(x.account+": "+x.error); return a+(x.added||0); },0); return n+" neu"; }); }]);
  if(MO&&MO.configured) jobs.push(["Mollie",function(){ return F.api("/admin/api/fin/mollie",{body:{confirm:true}}).then(function(j){ if(!j||!j.ok) throw new Error((j&&j.error)||"Abruf fehlgeschlagen"); var n=(j.result.orgs||[]).reduce(function(a,x){ if(x.error) err.push("Mollie "+x.org+": "+x.error); return a+(x.added||0); },0); return n+" neu"; }); }]);
  if(PP&&PP.configured) jobs.push(["PayPal",function(){ return F.api("/admin/api/fin/paypal",{body:{confirm:true}}).then(function(j){ if(!j||!j.ok) throw new Error((j&&j.error)||"Abruf fehlgeschlagen"); return ((j.result||{}).added||0)+" neu"; }); }]);
  F.toast(jobs.length?"Aktualisiere "+jobs.map(function(x){ return x[0]; }).join(", ")+" …":"Lade Umsätze neu …");
  var i=0, next=function(){ if(i>=jobs.length){ UI.kSync=0; EB=null; MO=null; PP=null; C.tx=null; if(F.reviewReset) F.reviewReset(); txLoad(true); F.toast(err.length?err.join(" · "):(res.length?res.join(" · "):"Umsätze neu geladen"),!!err.length); F.load(true); return; }
    var jb=jobs[i++]; jb[1]().then(function(m){ res.push(jb[0]+": "+m); },function(e){ err.push(jb[0]+": "+(e&&e.message||"Fehler")); }).then(next); };
  next(); });
function allSyncBtn(sm){ return '<button type="button" class="btn primary'+(sm?" sm":"")+'" data-act="fallsync"'+(UI.kSync?" disabled":"")+'>'+ic("sync")+(UI.kSync?"Aktualisiere …":"Alle aktualisieren")+'</button>'; }
/* Zeitraum: Dieser Monat, Vormonat, 3 Monate, dieses Jahr */
function txPeriod(p){ var n=new Date(), y=n.getFullYear(), m=n.getMonth(), d=function(Y,M,D){ var x=new Date(Y,M,D); return x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0"); };
  if(p==="m") return [d(y,m,1),d(y,m+1,0)]; if(p==="vm") return [d(y,m-1,1),d(y,m,0)]; if(p==="3m") return [d(y,m-2,1),d(y,m+1,0)]; if(p==="y") return [y+"-01-01",y+"-12-31"]; return null; }
var TXP=[["all","Alle"],["m","Dieser Monat"],["vm","Vormonat"],["3m","3 Monate"],["y","Dieses Jahr"]], TXT=[["all","Alle"],["in","Eingänge"],["out","Ausgänge"]];
var TXS=[["date","Neueste zuerst"],["old","Älteste zuerst"],["hi","Betrag: höchster zuerst"],["lo","Betrag: niedrigster zuerst"],["name","Name A–Z"]];
function txApply(list){ var f=txF(), r=txPeriod(f.p);
  var l=list.filter(function(t){ if(f.t==="in"&&!(t.amount>0)) return false; if(f.t==="out"&&!(t.amount<0)) return false; if(r&&(!t.date||t.date<r[0]||t.date>r[1])) return false; return true; });
  if(f.s==="old") l.sort(function(a,b){ return String(a.date||"").localeCompare(String(b.date||"")); });
  else if(f.s==="hi") l.sort(function(a,b){ return Math.abs(b.amount)-Math.abs(a.amount); });
  else if(f.s==="lo") l.sort(function(a,b){ return Math.abs(a.amount)-Math.abs(b.amount); });
  else if(f.s==="name") l.sort(function(a,b){ return String(a.name||"").localeCompare(String(b.name||""),"de",{sensitivity:"base"}); });
  return l; }
/* George-Avatar: Initialen in einer Farbe je Gegenüber */
function txName(t){ if(t.name) return t.name; var m={payment:"Mollie-Zahlung","outgoing-transfer":"Mollie-Auszahlung","application-fee":"Mollie-Provision","invoice-compensation":"Mollie-Gebühr",opening:"Anfangsbestand"}[t.mollie]; if(m) return m; var p=txPurpose(t).split(/ · |: /)[0]; return p?p.slice(0,40):"Umsatz"; }
function txAv(t){ return kAv(txName(t)); }
function kAv(name){ var n=String(name||"").replace(/[^A-Za-zÄÖÜäöüß0-9 ]/g," ").trim(), w=n.split(/\s+/).filter(Boolean), ini=(w[0]?w[0][0]:"?")+(w[1]?w[1][0]:""), h=0;
  for(var i=0;i<n.length;i++) h=(h*31+n.charCodeAt(i))%360; return '<span class="k-av" style="--h:'+h+'" aria-hidden="true">'+esc(ini.toUpperCase())+'</span>'; }
function txDay(d){ if(!d) return "Ohne Datum"; var x=new Date(d+"T12:00:00"), n=new Date(); n.setHours(12,0,0,0); var diff=Math.round((n-x)/864e5);
  if(diff===0) return "Heute"; if(diff===1) return "Gestern"; return x.toLocaleDateString("de-AT",{weekday:"long",day:"numeric",month:"long",year:x.getFullYear()===n.getFullYear()?undefined:"numeric"}); }
function txDaySums(l){ var s={}; l.forEach(function(t){ s[t.date||""]=(s[t.date||""]||0)+(+t.amount||0); }); return s; }
function txFilterBar(mobile){ var f=txF(), seg=function(key,list){ return '<div class="k-seg" role="group">'+list.map(function(o){ return '<button type="button" data-act="ktxf:'+key+'|'+o[0]+'" aria-pressed="'+(f[key]===o[0])+'">'+esc(o[1])+'</button>'; }).join("")+'</div>'; };
  return '<div class="k-filt'+(mobile?" m":"")+'">'+seg("t",TXT)+seg("p",TXP)+'<label class="k-sort"><span>Sortieren</span><select class="f" data-ktxs>'+TXS.map(function(o){ return '<option value="'+o[0]+'"'+(f.s===o[0]?" selected":"")+'>'+o[1]+'</option>'; }).join("")+'</select></label></div>'; }
/* Kontokarten (Karten oder Liste) + Gesamtkarte; Klick filtert die Umsätze auf das Konto */
function kontenCards(accs,acc,cur,mobile,used){
  var p=kPrefs(), all=kSorted(accs).filter(function(a){ return UI.kEdit||!used||used[a.id]||Math.abs(+a.balance||0)>0.004; }), vis=all.filter(function(a){ return !p.hide[a.id]; }), idx={};
  accs.forEach(function(a,i){ idx[a.id]=i; });
  var tot=vis.reduce(function(s,a){ return s+(+a.balance||0); },0), list=p.view==="list"&&!UI.kEdit;
  var card=function(a){ var c=kColor(a,idx[a.id]), b=+a.balance||0, on=acc===a.id, hid=!!p.hide[a.id];
    var edit=UI.kEdit?'<div class="k-ed"><button type="button" data-act="kmove:'+esc(a.id)+'|-1" aria-label="Nach vorne">'+ic("left")+'</button><button type="button" data-act="kmove:'+esc(a.id)+'|1" aria-label="Nach hinten">'+ic("right")+'</button><button type="button" data-act="khide:'+esc(a.id)+'" aria-pressed="'+hid+'">'+(hid?"Einblenden":"Ausblenden")+'</button></div><div class="k-sw">'+KCOL.map(function(k){ return '<button type="button" data-act="kcol:'+esc(a.id)+'|'+k+'" style="background:'+k+'" aria-label="Farbe" aria-pressed="'+(k===c)+'"></button>'; }).join("")+'</div>':'';
    var inner='<span class="k-nm">'+esc(a.name)+'</span>'+(kIban(a)?'<span class="k-ib">'+esc(kIban(a))+'</span>':'<span class="k-ib">'+esc(a.type==="register"?"Kasse":a.type==="online"?"Online-Konto":"Konto")+'</span>')+'<b class="k-bal num'+(b<0?" neg":"")+'">'+eur(b)+'</b>'+kStat(a);
    return '<div class="k-card'+(on?" on":"")+(hid?" hid":"")+'" style="--kc:'+c+'">'+(UI.kEdit?'<div class="k-in">'+inner+'</div>':'<button type="button" class="k-in" data-act="fin:'+cur+':'+(on?"all":esc(a.id))+'" aria-pressed="'+on+'">'+inner+'</button>')+edit+'</div>'; };
  var sum='<div class="k-card k-sum'+(acc==="all"?" on":"")+'"><button type="button" class="k-in" data-act="fin:'+cur+':all" aria-pressed="'+(acc==="all")+'"><span class="k-nm">Alle Konten</span><span class="k-ib">'+vis.length+(vis.length===1?" Konto":" Konten")+(vis.length<all.length?" · "+(all.length-vis.length)+" ausgeblendet":"")+'</span><b class="k-bal num'+(tot<0?" neg":"")+'">'+eur(tot)+'</b></button></div>';
  var tools='<div class="k-tools"><div class="k-seg" role="group"><button type="button" data-act="kview:cards" aria-pressed="'+(p.view!=="list")+'">Karten</button><button type="button" data-act="kview:list" aria-pressed="'+(p.view==="list")+'">Liste</button></div><button type="button" class="btn sm'+(UI.kEdit?" primary":"")+'" data-act="kedit">'+(UI.kEdit?"Fertig":ic("edit")+"Anpassen")+'</button></div>';
  return '<section class="k-wrap'+(mobile?" m":"")+'"><div class="k-head"><h2>Meine Konten</h2>'+tools+'</div>'+(UI.kEdit?'<p class="muted small" style="margin:0 0 8px">Reihenfolge mit den Pfeilen, Farbe antippen, Konten aus- oder einblenden. Ausgeblendete Konten zählen nicht zur Summe.</p>':'')+
    '<div class="k-grid'+(list?" list":"")+'">'+sum+(UI.kEdit?all:vis).map(card).join("")+'</div></section>'; }
/* Spotlight wie bei George: Geld rein/raus im Zeitraum (ohne „Alle“: dieser Monat) + wohin das meiste ging/woher es kam */
function txSpot(list,mobile){ var f=txF(), p=f.p==="all"?"m":f.p, r=txPeriod(p), lbl=(TXP.find(function(x){ return x[0]===p; })||[])[1];
  var l=list.filter(function(t){ return !t.transit&&!t.refund&&!t.passthrough&&!t.correction&&t.date&&t.date>=r[0]&&t.date<=r[1]; });
  var inn=0, out=0, by={in:{},out:{}}; l.forEach(function(t){ var a=+t.amount||0, k=a<0?"out":"in", n=(t.name||"Ohne Name").trim(); if(a<0) out-=a; else inn+=a; by[k][n]=(by[k][n]||0)+Math.abs(a); });
  var top=function(o){ return Object.keys(o).map(function(k){ return [k,o[k]]; }).sort(function(a,b){ return b[1]-a[1]; }).slice(0,5); };
  var bars=function(rows,cls){ var mx=rows.length?rows[0][1]:1; return rows.length?rows.map(function(x){ return '<div class="k-bar"><span title="'+esc(x[0])+'">'+esc(x[0])+'</span><i><em class="'+cls+'" style="width:'+Math.max(3,Math.round(x[1]/mx*100))+'%"></em></i><b class="num">'+eur0(x[1])+'</b></div>'; }).join(""):'<p class="muted small">Keine Umsätze.</p>'; };
  var mx=Math.max(inn,out,1);
  return '<details class="k-spot'+(mobile?" m":"")+'"'+(UI.kSpot===false?'':' open')+' data-kspot><summary><b>Spotlight</b><span class="muted">'+esc(lbl)+(f.p==="all"?"":" · laut Filter")+'</span><span class="k-net num '+(inn-out<0?"bad-t":"ok-t")+'">'+(inn-out>=0?"+":"")+eur0(inn-out)+'</span></summary>'+
    '<div class="k-spg"><div class="k-io"><div><span>Geld rein</span><b class="num ok-t">'+eur0(inn)+'</b><i><em class="in" style="width:'+Math.round(inn/mx*100)+'%"></em></i></div><div><span>Geld raus</span><b class="num bad-t">'+eur0(out)+'</b><i><em class="out" style="width:'+Math.round(out/mx*100)+'%"></em></i></div></div>'+
    '<div><div class="k-st">Größte Ausgaben</div>'+bars(top(by.out),"out")+'</div><div><div class="k-st">Größte Eingänge</div>'+bars(top(by.in),"in")+'</div></div></details>'; }
document.addEventListener("toggle",function(e){ var el=e.target; if(el&&el.matches&&el.matches("details[data-kspot]")) UI.kSpot=el.open; if(el&&el.matches&&el.matches("details[data-kconn]")) UI.kConn=el.open; },true);
F.css('.k-wrap{margin:0 0 14px}.k-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;flex-wrap:wrap}.k-head h2{font-size:17px;margin:0}.k-tools{display:flex;gap:8px;align-items:center}'+
  '.k-seg{display:inline-flex;background:var(--sunk);border-radius:10px;padding:3px;gap:2px;flex-wrap:nowrap}.k-seg button{border:0;background:none;border-radius:8px;padding:6px 11px;font:inherit;font-size:12.5px;font-weight:500;color:var(--sd-ink2,var(--ink-2));cursor:pointer;white-space:nowrap}.k-seg button[aria-pressed=true]{background:var(--panel-solid,var(--panel));color:var(--sd-ink,var(--ink));box-shadow:0 1px 3px rgba(0,0,0,.12)}'+
  '.k-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}.k-card{--kc:#1d2b3a;position:relative;border-radius:16px;background:linear-gradient(135deg,var(--kc),color-mix(in srgb,var(--kc) 62%,#000));color:#fff;box-shadow:0 4px 14px color-mix(in srgb,var(--kc) 28%,transparent);transition:transform .15s,box-shadow .15s}.k-card.k-sum{--kc:#14202e}'+
  '.k-card .k-in{display:flex;flex-direction:column;gap:3px;width:100%;min-height:118px;padding:14px 16px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:16px}.k-card:hover{transform:translateY(-1px)}.k-card.on{outline:3px solid color-mix(in srgb,var(--kc) 45%,#fff);outline-offset:2px}.k-card.hid{opacity:.45}'+
  '.k-nm{font-weight:600;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.k-ib{font-size:11.5px;opacity:.78;letter-spacing:.02em;font-variant-numeric:tabular-nums}.k-bal{margin-top:auto;font-size:22px;font-weight:700;letter-spacing:-.01em}.k-bal.neg{color:#ffd2d2}'+
  '.k-grid.list{grid-template-columns:1fr;gap:0;border-radius:14px;overflow:hidden;background:var(--panel);border:1px solid var(--sd-line,var(--line))}.k-grid.list .k-card{border-radius:0;background:none;color:var(--sd-ink,var(--ink));box-shadow:none;border-bottom:1px solid var(--sd-line,var(--line));border-left:5px solid var(--kc)}.k-grid.list .k-card:last-child{border-bottom:0}.k-grid.list .k-card:hover{transform:none;background:var(--sd-hov)}.k-grid.list .k-card.on{outline:0;background:color-mix(in srgb,var(--kc) 10%,transparent)}'+
  '.k-grid.list .k-in{display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;min-height:0;padding:11px 16px;column-gap:12px}.k-grid.list .k-bal{grid-row:1/3;grid-column:2;align-self:center;font-size:17px;margin:0}.k-grid.list .k-bal.neg{color:var(--bad,#c62828)}.k-grid.list .k-ib{opacity:.65}'+
  '.k-ed{display:flex;gap:4px;padding:0 12px 6px;flex-wrap:wrap}.k-ed button{border:0;border-radius:8px;background:rgba(255,255,255,.2);color:#fff;font:inherit;font-size:12px;padding:5px 8px;cursor:pointer;display:inline-flex;align-items:center}.k-ed svg{width:15px;height:15px}.k-sw{display:flex;gap:6px;padding:0 12px 12px}.k-sw button{width:20px;height:20px;border-radius:50%;border:2px solid rgba(255,255,255,.55);cursor:pointer;padding:0}.k-sw button[aria-pressed=true]{border-color:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.25)}'+
  '.k-filt{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 14px;border-bottom:1px solid var(--sd-line,var(--line))}.k-filt.m{padding:0;border:0;margin:0 0 10px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.k-filt.m::-webkit-scrollbar{display:none}.k-sort{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--sd-ink2,var(--ink-2));margin-left:auto;white-space:nowrap}.k-sort select{width:auto;min-height:32px;padding:4px 8px;font-size:13px}'+
  '.k-av{flex:none;display:inline-grid;place-items:center;width:34px;height:34px;border-radius:50%;background:hsl(var(--h) 55% 92%);color:hsl(var(--h) 55% 32%);font-size:12px;font-weight:700;letter-spacing:.02em}.k-who{display:flex;gap:10px;align-items:center;min-width:0}.k-who>div{min-width:0}'+
  '.fsd-t tr.k-day td{background:var(--sunk);font-size:12px;font-weight:600;color:var(--sd-ink2,var(--ink-2));padding:7px 12px;text-transform:none}.fsd-t tr.k-day td b{float:right;font-variant-numeric:tabular-nums}'+
  '.k-spot{border:1px solid var(--sd-line,var(--line));border-radius:16px;background:var(--panel);margin:0 0 14px;padding:0}.k-spot summary{display:flex;gap:10px;align-items:center;padding:12px 16px;cursor:pointer;list-style:none}.k-spot summary::-webkit-details-marker{display:none}.k-spot summary .muted{font-size:12.5px}.k-net{margin-left:auto;font-weight:700}'+
  '.k-spg{display:grid;grid-template-columns:1fr 1.3fr 1.3fr;gap:18px;padding:4px 16px 16px}.k-spot.m .k-spg{grid-template-columns:1fr;gap:14px}.k-io{display:flex;flex-direction:column;gap:12px}.k-io span{font-size:12px;color:var(--sd-ink2,var(--ink-2))}.k-io b{display:block;font-size:20px}.k-io i,.k-bar i{display:block;height:8px;border-radius:5px;background:var(--sunk);overflow:hidden;margin-top:4px}.k-io em,.k-bar em{display:block;height:100%;border-radius:5px}em.in{background:#1e9e6a}em.out{background:#e0692b}'+
  '.k-st{font-size:12px;font-weight:600;color:var(--sd-ink2,var(--ink-2));margin:0 0 6px}.k-bar{display:grid;grid-template-columns:minmax(0,1fr) 1.2fr auto;gap:8px;align-items:center;font-size:12.5px;margin:0 0 6px}.k-bar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.k-bar i{margin:0}.k-bar b{font-size:12.5px}'+
  '.fsm-body{grid-template-columns:minmax(0,1fr)}.fsm-body>*{min-width:0;max-width:100%}.k-wrap,.k-spot,.k-filt{min-width:0;max-width:100%}'+
  '.k-wrap.m .k-grid:not(.list){display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding:0 12px;margin:0 -12px;padding:4px 12px 8px;scrollbar-width:none}.k-wrap.m .k-grid:not(.list)::-webkit-scrollbar{display:none}.k-wrap.m .k-grid:not(.list) .k-card{flex:0 0 78%;scroll-snap-align:start}.k-wrap.m .k-in{min-height:108px}'+
  '.fsm-txm .k-av{width:36px;height:36px}.fsm-txm .fsm-l{flex:1;min-width:0}.fsm-dh{display:flex;justify-content:space-between;padding:8px 16px 6px;font-size:12px;font-weight:600;color:var(--ink-2);background:var(--sunk);border-bottom:1px solid var(--line)}'+
  '.k-st{display:inline-block;margin-top:6px;font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,.2);color:#fff;width:max-content}.k-st.bad{background:#fff;color:#b3261e}.k-st.sw{background:rgba(255,255,255,.28)}.k-grid.list .k-st.sw{background:var(--warn-soft,rgba(224,105,43,.12));color:var(--warn,#b8860b)}.k-grid.list .k-st{grid-column:1;background:var(--ok-soft,rgba(30,158,106,.12));color:var(--ok,#1e8e3e)}.k-grid.list .k-st.bad{background:var(--bad-soft,rgba(198,40,40,.1));color:var(--bad,#c62828)}'+
  '.k-conn{border:1px solid var(--sd-line,var(--line));border-radius:18px;background:var(--panel);margin:0 0 14px}.k-conn summary{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 16px;cursor:pointer;list-style:none}.k-conn summary::-webkit-details-marker{display:none}.k-conn summary .muted{font-size:12.5px}.k-conn summary .k-st{margin:0}.k-conn summary .k-st.bad{background:var(--bad-soft,rgba(198,40,40,.1));color:var(--bad,#c62828)}.k-conn summary .k-st.sw{background:var(--warn-soft,rgba(224,105,43,.12));color:var(--warn,#b8860b)}.k-connb{padding:0 16px 14px}.k-connb .fsd-card{box-shadow:none}'+
  '@media(max-width:900px){.k-spg{grid-template-columns:1fr}.k-sort{margin-left:0}}');
/* Verwendungszweck lesbar: JSON-Reste, Mollie-IDs (tr_…) und doppelte Trenner weg – der volle Text steht im Tooltip */
function txPurpose(t){ return String(t.purpose||"").replace(/\{[^}]*\}?/g," ").replace(/\btr_\w+/g," ").replace(/brutto\s*[\d.,]+,?\s*Gebühr\s*[\d.,]+/i," ").replace(/\s*·\s*(·\s*)+/g," · ").replace(/^\s*·\s*|\s*·\s*$/g,"").replace(/\s+/g," ").trim(); }
function accName(id){ var a=((C.tx&&C.tx.accounts)||[]).find(function(x){ return x.id===id; }); return a?a.name:""; }
F.css('.kl{display:grid;gap:6px;padding:10px 12px 12px}.kl-day{display:flex;justify-content:space-between;align-items:center;padding:14px 6px 4px;font-size:12.5px;font-weight:600;color:var(--sd-ink2,var(--ink-2))}.kl-day:first-child{padding-top:4px}'+
  '.kl-r{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:"av m c a" "av x x x";column-gap:14px;row-gap:0;align-items:center;padding:12px 14px;border:1px solid color-mix(in srgb,var(--sd-line,var(--line)) 70%,transparent);border-radius:16px;background:var(--panel-solid,var(--panel));transition:box-shadow .15s,transform .15s,border-color .15s}'+
  '.kl-r:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(0,0,0,.07);border-color:var(--sd-line,var(--line))}.kl-r.open{border-color:color-mix(in srgb,var(--warn) 45%,transparent);background:color-mix(in srgb,var(--warn-soft) 55%,var(--panel-solid,var(--panel)))}'+
  '.kl-m .kl-sug{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;padding:6px 8px;border-radius:10px;background:color-mix(in srgb,var(--accent,#2870ed) 9%,transparent);border:1px solid color-mix(in srgb,var(--accent,#2870ed) 28%,transparent)}.kl-m .kl-sug>span{white-space:normal;color:var(--ink);font-size:12.5px;flex:1;min-width:0}.kl-m .kl-sug>span span{white-space:normal}.kl-m .kl-sug svg{width:13px;height:13px;vertical-align:-2px;margin-right:3px}'+
  '.kl-r>.k-av{grid-area:av}.kl-m{grid-area:m;display:grid;min-width:0}.kl-m b{font-weight:600;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.kl-m span{font-size:12.5px;color:var(--sd-ink2,var(--ink-3));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.kl-c{grid-area:c;display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap}.kl-acc{font-size:11.5px;padding:2px 8px;border-radius:99px;background:var(--sunk);color:var(--sd-ink2,var(--ink-2));white-space:nowrap}'+
  '.kl-a{grid-area:a;display:grid;justify-items:end;min-width:96px}.kl-a b{font-size:15.5px;font-weight:700;white-space:nowrap}.kl-a small{font-size:11.5px;color:var(--ink-3)}'+
  '.kl-x{grid-area:x;display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding-top:8px}.kl-x:empty{display:none}.kl-x .btn{border-radius:99px}.kl-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:99px;border:1px solid var(--sd-line,var(--line));background:var(--sunk);font:inherit;font-size:12px;color:var(--ink);cursor:pointer}.kl-chip:hover{border-color:var(--glow);color:var(--glow)}.kl-chip svg{width:13px;height:13px}'+
  '.kl.m{padding:8px}.kl.m .kl-r{padding:12px}.kl-x .kl-chip{min-height:32px}'+
  '@media(max-width:760px){.kl-r{grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"av m a" "av c c" "av x x"}.kl-c{justify-content:flex-start;padding-top:6px}}');
function pageBank(mode){
  if(!C.tx){ txLoad(); return head("Konten","")+'<div class="sd-empty">Lade Bankumsätze …</div>'; }
  if(!C.tx.ok) return head("Konten","")+noSev();
  var parts=UI.fin.split(":"), acc=mode==="kasse"?(((C.tx.accounts||[]).find(function(a){return /kasse|register/i.test(a.name+" "+a.type);})||{}).id||"none"):(parts[1]||"all"), q=(UI.fq_tx||"").toLowerCase(), per=50, pg=UI.fpg||0;
  var accs=C.tx.accounts||[];
  var list=C.tx.transactions.filter(function(t){ if(noTransit()&&(t.transit||t.refund||t.settled||t.passthrough||t.correction)) return false; if(t.mollie==="application-fee") return false; if(acc!=="all"&&t.accountId!==acc) return false; if(mode==="open"&&t.status!==100) return false; return !q||(t.name+" "+t.purpose+" "+t.amount).toLowerCase().indexOf(q)>-1; });
  var spotSrc=list; list=txApply(list); var dsum=txDaySums(list), byDay=/^(date|old)$/.test(txF().s), lastDay=null;
  var stp=function(t){ if(t.refund) return '<span title="'+esc(t.refund)+'">'+pill("grey","Doppelzahlung")+'</span>'; if(t.transit) return pill("grey","Geldtransit"); if(t.settled) return '<span title="'+esc(t.settled)+'">'+pill("grey","Erledigt")+'</span>'; if(t.correction) return '<span title="'+esc(t.correction)+'">'+pill("grey","Korrektur")+'</span>'; if(t.passthrough) return '<span title="Durchlaufend für '+esc(t.passthrough)+'">'+pill("grey","Fremdgeld")+'</span>'; return t.status===100?pill("open","Offen"):t.status===300?pill("grey","Privat"):""; };
  txSugEnsure();
  /* Umsatzliste im neuen Look (Simon 07.11.2026): Zeilen als ruhige Karten, Verwendungszweck ohne technische Reste, Verknüpfungen als Chips */
  var rows=list.slice(pg*per,(pg+1)*per).map(function(t){
    var lk=t.links.map(function(l){ return l.type==="Invoice"?'<button type="button" class="kl-chip" data-act="fin:invd:'+esc(l.id)+'">'+ic("inv")+esc(l.nr||"Rechnung")+'</button>':'<button type="button" class="kl-chip" data-act="sdvou:'+esc(l.id)+'">'+ic("vou")+'Beleg</button>'; }).join("");
    var dh=byDay&&t.date!==lastDay?'<div class="kl-day"><span>'+esc(txDay(t.date))+'</span><b class="num '+((dsum[t.date||""]||0)<0?"bad-t":"ok-t")+'">'+((dsum[t.date||""]||0)>0?"+":"")+eur(dsum[t.date||""]||0)+'</b></div>':''; lastDay=t.date;
    var act=lk?lk+txUndo(t):(t.status===100?'<button class="btn sm primary" data-act="ftxassign:'+esc(t.id)+'">'+ic("link")+'Zuordnen</button><button class="btn sm" data-act="ftxpriv:'+esc(t.id)+'" title="'+(t.amount<0?"Privatentnahme":"Privateinlage")+' – kein Betriebsumsatz">Privat</button><button class="btn sm" data-act="ftxtransit:'+esc(t.id)+'" title="Umbuchung zwischen eigenen Konten (z. B. Bank → Kasse, PayPal → Bank)">Geldtransit</button>':t.status===300?'<button class="btn sm" data-act="ftxunpriv:'+esc(t.id)+'">Privat aufheben</button>':t.refund?txUndo(t):t.transit?'<button class="btn sm" data-act="ftxuntransit:'+esc(t.id)+'">Geldtransit aufheben</button>':'');
    return dh+'<div class="kl-r'+(t.status===100?" open":"")+'">'+txAv(t)+'<div class="kl-m"><b>'+esc(txName(t))+'</b><span title="'+esc(t.purpose)+'">'+esc(txPurpose(t))+'</span>'+txSug(t)+'</div>'+
      '<div class="kl-c">'+(acc==="all"&&accName(t.accountId)?'<span class="kl-acc">'+esc(accName(t.accountId))+'</span>':'')+stp(t)+'</div>'+
      '<div class="kl-a"><b class="num '+(t.amount<0?"":"ok-t")+'">'+(t.amount>0?"+ ":"")+eur(t.amount)+'</b><small>'+deShort(t.date)+'</small></div><div class="kl-x">'+act+'</div></div>'; }).join("");
  var title=mode==="kasse"?"Kassenbuch":mode==="open"?"Nicht zugeordnet":"Alle Konten";
  var accTabs=mode==="kasse"?"":tabs("fin:"+(mode==="open"?"open":"bank"),acc,[["all","Alle"]].concat(accs.map(function(a){ return [a.id,a.name]; })));
  if(!MO&&!C.busy.mo){ C.busy.mo=1; F.api("/admin/api/fin/mollie?year="+F.D.year).then(function(j){ C.busy.mo=0; MO=j||{ok:false}; F.render(); }); }
  var moBox=MO&&MO.ok&&!MO.configured&&mode==="bank"?'<section class="fsd-card"><div class="fsd-ctitle">Mollie verbinden</div><p class="muted" style="font-size:13px;margin:6px 0 0">Damit Mollie-Zahlungen (Blitzdings) und Connect-Provisionen (kochdu) automatisch hereinkommen: in Mollie unter <b>Entwickler → Organisations-Zugangstoken</b> ein Token mit Leserechten (balances, payments, profiles, organizations, settlements) erstellen und in Railway als Variable <b>MOLLIE_ORG_TOKEN</b> eintragen (zweite Organisation: MOLLIE_ORG_TOKEN_2). Danach erscheint hier „Mollie abrufen“.</p></section>':'';
  var moSum=mode==="bank"&&MO&&MO.summary&&MO.summary.length?MO.summary.map(mollieCard).join(""):"";
  if(mode==="bank"&&!PP&&!C.busy.pp){ C.busy.pp=1; F.api("/admin/api/fin/paypal").then(function(j){ C.busy.pp=0; PP=j||{ok:false}; F.render(); }); }
  if(mode==="bank"&&!EB&&!C.busy.eb){ C.busy.eb=1; F.api("/admin/api/fin/ebank").then(function(j){ C.busy.eb=0; EB=j||{ok:false}; F.render(); }); }
  if(mode==="bank") moSum=ebankBox()+moSum+paypalBox();
  if(mode==="bank"){
    var nDiff=0, nSw=0, freeWarn=false, ebErr=false; ((EB&&EB.sessions)||[]).forEach(function(x){ (x.accounts||[]).forEach(function(y){ if(y.diff!=null&&Math.abs(y.diff)>=0.02) nSw++; }); var dd=x.validUntil?Math.round((Date.parse(x.validUntil)-Date.now())/864e5):null; if(dd!=null&&dd<14) freeWarn=true; if(ebBad(x)) ebErr=true; });
    ((MO&&MO.summary)||[]).forEach(function(m){ if(m.diff!=null&&Math.abs(m.diff+(+m.pending||0))>=0.02) nDiff++; });
    var connBtns=(EB&&EB.sessions&&EB.sessions.length?'<button class="btn" data-act="febsync">'+ic("sync")+'George abrufen</button>':'')+(MO&&MO.configured?'<button class="btn" data-act="fmollie">'+ic("sync")+'Mollie abrufen</button>':'')+(PP&&PP.configured?'<button class="btn" data-act="fpaypal">'+ic("sync")+'PayPal abrufen</button>':'')+'<button class="btn" data-act="ftxreload">'+ic("sync")+'Umsätze neu laden</button>'+((EB&&EB.sessions)||[]).map(function(x){ return '<button class="btn" data-act="febdisc:'+esc(x.bank)+'" title="Verbindung zu '+esc(x.bank)+' trennen">'+esc(x.bank)+' trennen</button>'; }).join("");
    var conn='<details class="k-conn"'+(UI.kConn||((freeWarn||ebErr)&&UI.kConn!==false)?' open':'')+' data-kconn><summary><b>Abgleich &amp; Verbindungen</b><span class="muted">George, Mollie, PayPal · Saldo-Kontrolle, Freigabe, Mollie-Abgleich</span>'+(nDiff?'<span class="k-st bad">'+nDiff+(nDiff===1?" Abweichung":" Abweichungen")+'</span>':'')+(nSw?'<span class="k-st sw">'+nSw+' in Schwebe</span>':'')+(ebErr?'<span class="k-st bad">Bankabruf gestört</span>':freeWarn?'<span class="k-st bad">Freigabe läuft ab</span>':'')+'</summary><div class="k-connb"><div class="fsd-btns" style="margin:0 0 12px;flex-wrap:wrap">'+connBtns+'</div>'+moBox+moSum+'</div></details>';
    return head(title,MO&&MO.at?(duo()?"Mollie: ":"Mollie zuletzt abgerufen: ")+de(MO.at.slice(0,10))+" "+MO.at.slice(11,16):"",allSyncBtn()+'<button class="btn" data-act="bankrules">'+ic("rules")+'Regeln</button><button class="btn" data-act="sdbkimp">'+ic("up")+(duo()?'Kontoauszug':'Kontoauszug importieren')+'</button>')+
      kontenCards(accs,acc,"bank",false)+conn+txSpot(spotSrc,false)+
      '<section class="fsd-card flush fsd-tc"><div class="fsd-bar">'+search("tx","Name, Verwendungszweck, Betrag …")+transitBtn()+'</div>'+txFilterBar(false)+'<div class="kl">'+(rows||fzEmpty(mode==="open"?"Alles zugeordnet – nichts offen.":"Keine Umsätze.",mode==="open"?"checkCircle":"bank"))+'</div>'+pager(list.length,per)+'</section>';
  }
  /* Duo: Kopfknöpfe in einer Zeile – Kontoauszug und Aktualisieren stehen unter „Mehr“ */
  if(mode==="open"&&duo()) return head(title,list.length+(list.length===1?" Umsatz":" Umsätze")+" ohne Zuordnung",(MO&&MO.configured?'<button class="btn" data-act="fmollie">'+ic("sync")+'Mollie abrufen</button>':'')+'<button class="btn" data-act="bankrules">'+ic("rules")+'Regeln</button><button class="btn" data-act="ftxmore" aria-haspopup="menu">Mehr'+ic("chevD")+'</button>')+openBody();
  return head(title,mode==="open"?list.length+" Umsätze ohne Zuordnung":(MO&&MO.at?"Mollie zuletzt abgerufen: "+de(MO.at.slice(0,10))+" "+MO.at.slice(11,16):""),(MO&&MO.configured?'<button class="btn" data-act="fmollie">'+ic("sync")+'Mollie abrufen</button>':'')+(EB&&EB.sessions&&EB.sessions.length&&mode==="bank"?'<button class="btn" data-act="febsync">'+ic("sync")+'George abrufen</button>':'')+(PP&&PP.configured&&mode==="bank"?'<button class="btn" data-act="fpaypal">'+ic("sync")+'PayPal abrufen</button>':'')+'<button class="btn" data-act="bankrules">'+ic("rules")+'Regeln</button><button class="btn" data-act="sdbkimp">'+ic("up")+'Kontoauszug importieren</button><button class="btn" data-act="ftxreload">'+ic("sync")+'Aktualisieren</button>'+(EB&&EB.sessions&&EB.sessions.length&&mode==="bank"?EB.sessions.map(function(x){ return '<button class="btn" data-act="febdisc:'+esc(x.bank)+'" title="Verbindung zu '+esc(x.bank)+' trennen">George trennen</button>'; }).join(""):''))+openBody();
  function openBody(){ return moBox+moSum+
    (mode==="kasse"?'':kontenCards(accs,acc,mode==="open"?"open":"bank",false))+txSpot(spotSrc,false)+
    '<section class="fsd-card flush fsd-tc"><div class="fsd-bar">'+(mode==="kasse"?accTabs:'')+search("tx","Name, Verwendungszweck, Betrag …")+transitBtn()+'</div>'+txFilterBar(false)+'<div class="kl">'+(rows||fzEmpty(mode==="open"?"Alles zugeordnet – nichts offen.":"Keine Umsätze.",mode==="open"?"checkCircle":"bank"))+'</div>'+pager(list.length,per)+'</section>'; }
}
F.action("ftxmore",function(v,el){ var r=el.getBoundingClientRect(); if(F.M&&F.M.ctx) F.M.ctx(r.left,r.bottom+4,[["Kontoauszug importieren","sdbkimp"],["Umsätze neu laden","ftxreload"]].map(function(a){ return {label:a[0],act:function(){ F.actions[a[1]](""); }}; })); });
/* Doppelzahlung + Rückzahlung bzw. Guthaben-Rückzahlung wieder lösen (stellt einen entfernten Korrektur-Umsatz wieder her) */
function txUndo(t,mob){
  if(t.refund) return mob?'<button type="button" data-act="ftxunrefund:'+esc(t.id)+'">Doppelzahlung lösen</button>':' <button class="btn sm" data-act="ftxunrefund:'+esc(t.id)+'" title="'+esc(t.refund)+'">Lösen</button>';
  if(t.amount<0&&(t.links||[]).some(function(l){ return l.credit; })) return mob?'<button type="button" data-act="ftxuncredit:'+esc(t.id)+'">Guthaben-Rückzahlung lösen</button>':' <button class="btn sm" data-act="ftxuncredit:'+esc(t.id)+'">Lösen</button>';
  return "";
}
F.action("ftxunrefund",function(id){ F.confirm("Doppelzahlung + Rückzahlung lösen? Beide Umsätze kommen in den vorherigen Zustand zurück (ein entfernter Korrektur-Umsatz wird wiederhergestellt).","Lösen",function(){ F.api("/admin/api/fin/payment",{body:{confirm:true,op:"refundundo",txId:id}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Gelöst"); C.tx=null; if(F.finAfterBook) F.finAfterBook(); F.load(true); F.render(); }); }); });
F.action("ftxuncredit",function(id){ F.confirm("Rücküberweisung vom Guthaben lösen? Das Guthaben ist danach wieder offen, der Umsatz wieder zuzuordnen.","Lösen",function(){ F.api("/admin/api/fin/payment",{body:{confirm:true,op:"creditrefundundo",txId:id}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Gelöst"); C.tx=null; if(F.finAfterBook) F.finAfterBook(); F.load(true); F.render(); }); }); });
/* Offenen Umsatz zuordnen: vorhandene Bank-Zuordnung (Vorschläge) verwenden */
F.finTxReset=function(){ setTimeout(function(){ C.tx=null; F.render(); },1200); };
F.action("ftxpriv",function(id){ var t=(C.tx&&C.tx.transactions||[]).find(function(x){ return x.id===id; }); var w=t&&t.amount>0?"Privateinlage":"Privatentnahme";
  F.confirm("Umsatz als "+w+" markieren? Er zählt dann nicht als Einnahme oder Ausgabe (keine Steuer) und gilt als erledigt.",w,function(){ F.api("/admin/api/sev/bank-op",{body:{txId:id,op:"privat",confirm:true}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Als "+w+" markiert"); C.tx=null; F.render(); }); }); });
// Geldtransit von Hand: Gegenbuchung auf anderem eigenem Konto wählen, in/aus der Kasse, oder Konto außerhalb des Cockpits (z. B. Sparbuch)
F.action("ftxtransit",function(id){ var t=(C.tx&&C.tx.transactions||[]).find(function(x){ return x.id===id; }); if(!t) return;
  var bop=function(body,msg){ F.api("/admin/api/sev/bank-op",{body:Object.assign({txId:id,confirm:true},body)}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.closeModal(); F.toast(msg); C.tx=null; F.render(); }); };
  F.modal('<div class="row-between"><h2 style="font-size:19px">Geldtransit</h2>'+F.btnClose()+'</div><p class="muted small" style="margin:4px 0 12px">'+esc(t.name||"")+' · '+deShort(t.date)+' · <b>'+eur(t.amount)+'</b> – Umbuchung zwischen eigenen Konten, zählt nicht als Einnahme/Ausgabe.</p><div id="ftxTr" class="muted">Suche passende Gegenbuchung …</div>',"");
  F.api("/admin/api/sev/bank-op",{body:{txId:id,op:"transit-cands"}}).then(function(j){ var el=document.getElementById("ftxTr"); if(!el) return; if(!j||!j.ok){ el.textContent=(j&&j.error)||"Fehler"; return; }
    var h=(j.cands.length?'<div class="fl"><span>Gegenbuchung auf anderem Konto</span>'+j.cands.map(function(c){ return '<button type="button" class="btn" style="justify-content:space-between;width:100%;margin-top:6px" data-trw="'+esc(c.id)+'"><span style="text-align:left"><b>'+esc(c.account)+'</b> · '+deShort(c.date)+'<br><span class="muted small">'+esc((c.name||"")+(c.purpose?" · "+c.purpose:""))+'</span></span><b>'+eur(c.amount)+'</b></button>'; }).join("")+'</div>':'<p class="muted small">Keine offene Gegenbuchung mit '+eur(-t.amount)+' auf einem anderen Konto (±21 Tage).</p>')+
      (j.cash?'<button type="button" class="btn" style="width:100%;margin-top:10px" data-trcash="1">'+(t.amount<0?"Bargeld behoben → in die ":"Bar eingezahlt ← aus der ")+esc(j.cash.name)+' buchen <span class="muted small">(Bestand '+eur(j.cash.balance)+')</span></button>':'')+
      '<div class="fl" style="margin-top:12px"><span>Eigenes Konto, das nicht im Cockpit ist</span><div class="row" style="gap:8px"><input class="f" id="ftxExt" placeholder="z. B. Sparbuch, Tagesgeld"><button type="button" class="btn" data-trext="1">Als Geldtransit buchen</button></div></div>';
    el.classList.remove("muted"); el.innerHTML=h;
    Array.prototype.forEach.call(el.querySelectorAll("[data-trw]"),function(b){ b.addEventListener("click",function(){ bop({op:"transit",withTxId:b.getAttribute("data-trw")},"Geldtransit verbunden"); }); });
    var cb=el.querySelector("[data-trcash]"); if(cb) cb.addEventListener("click",function(){ bop({op:"transit-cash"},"Geldtransit mit der Kasse gebucht"); });
    el.querySelector("[data-trext]").addEventListener("click",function(){ bop({op:"transit-ext",note:document.getElementById("ftxExt").value.trim()},"Als Geldtransit gebucht"); }); }); });
F.action("ftxuntransit",function(id){ F.confirm("Geldtransit aufheben? Der Umsatz (und eine verbundene Gegenbuchung) ist dann wieder offen.","Aufheben",function(){ F.api("/admin/api/sev/bank-op",{body:{txId:id,op:"transit-undo",confirm:true}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Wieder offen"); C.tx=null; F.render(); }); }); });
F.action("ftxunpriv",function(id){ F.api("/admin/api/sev/bank-op",{body:{txId:id,op:"unprivat",confirm:true}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Wieder offen"); C.tx=null; F.render(); }); });
F.action("ftxassign",function(id){ F.actions.sdbkother(id); });   /* sdbkother lädt die offenen Belege frisch */


/* ---------- Automatischer Mahnlauf: Vorschläge freigeben (einzeln oder alle), Einstellungen ---------- */
var DN=null;
function dnLoad(){ if(C.busy.dn) return; C.busy.dn=1; F.api("/admin/api/fin/dunning").then(function(j){ C.busy.dn=0; DN=j||{ok:false}; F.render(); }); }
/* für den manuellen Mahn-Dialog: Gebühren/Fristen wie im Mahnlauf, Firma/privat aus dem Vorschlag */
F.dunSettings=function(){ return DN&&DN.ok&&DN.settings?DN.settings:null; };
F.dunProposal=function(id){ return DN&&DN.ok?((DN.proposals||[]).find(function(p){ return String(p.id)===String(id); })||null):null; };
/* Nicht versendete Mahnungen (MA-Entwürfe, vom Server als reminderDrafts; fehlt bei altem Server) */
function remDrafts(){ var r=F.D&&F.D.sev&&F.D.sev.reminderDrafts; return Array.isArray(r)?r:[]; }
function remDraftsCard(){
  var L=remDrafts(); if(!L.length) return '';
  return '<section class="fsd-card"><div class="fsd-ch"><b>Nicht versendete Mahnungen</b><span class="muted">'+L.length+(L.length===1?" Entwurf":" Entwürfe")+'</span></div>'+
    '<p class="muted" style="font-size:12.5px;margin:0 0 4px">Erstellt, aber nie verschickt. Die Rechnung zeigt die Mahnstufe trotzdem, und der Mahnlauf schlägt sie erst wieder vor, wenn diese Mahnung versendet ist.</p>'+
    L.map(function(m){ return '<div class="dn-row"><div><b>'+esc((m.nr?m.nr+" · ":"")+"zu "+(m.invoiceNr||"Rechnung")+" · "+(m.contact||"—"))+'</b><span>'+(m.level?"Mahnstufe "+esc(m.level)+" · ":"")+(m.date?"erstellt am "+de(m.date)+" · ":"")+(+m.fee>0?'Mahngebühr <b class="num money">'+eur(+m.fee)+'</b>':"ohne Mahngebühr")+'</span></div>'+
      '<span class="dn-acts"><button class="btn primary" data-act="sdsendma:'+esc(m.id)+'|'+esc(m.invoiceNr||"")+'">Senden</button>'+(m.invoiceId?'<button class="btn" data-act="fin:invd:'+esc(m.invoiceId)+'">Rechnung ansehen</button>':'')+'</span></div>'; }).join("")+'</section>';
}
function dnPost(b,msg){ return F.api("/admin/api/fin/dunning",{body:b}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } DN=j; var r=j.result||[], bad=r.filter(function(x){ return !x.ok; });
  if(r.length){ F.toast(bad.length?(r.length-bad.length)+" gesendet, "+bad.length+" fehlgeschlagen: "+bad[0].error:(r.length===1?"Mahnung gesendet":r.length+" Mahnungen gesendet"),!!bad.length); F.load(true); } else if(msg) F.toast(msg); F.render(); }); }
/* Aufgaben für Übersicht (Desktop + Handy): Mahnungen zur Freigabe, nicht versendete Mahnungen, Plattformen verrechnen, VALUERO, offene USt-Zahllast */
function extraTasks(){ var t=[]; if(!DN) dnLoad();
  var rc=F.reviewCount?F.reviewCount():0; if(rc) t.push(["review",rc+(rc===1?" Vorschlag":" Vorschläge")+" zur Prüfung","Zuordnungen bestätigen oder ablehnen – nichts wird automatisch gebucht"]);
  if(!rc&&DN&&DN.ok&&DN.settings.enabled&&(DN.proposals||[]).length){ var n=DN.proposals.length; t.push(["dun",n+(n===1?" Mahnung":" Mahnungen")+" zur Freigabe","Mahnlauf – mit einem Klick senden"]); }
  var rd=remDrafts().length; if(rd) t.push(["dun",rd+(rd===1?" Mahnung":" Mahnungen")+" nicht versendet","erstellt, aber nie verschickt – jetzt senden"]);
  /* VALUERO-Gebühren: fällig, sobald der Abgleich einen offenen Betrag zeigt – verrechnet wird unter Plattformen (nur Entwurf) */
  var vi=((F.D&&F.D.abgleich&&F.D.abgleich.items)||[]).filter(function(x){ return x.src==="valuero"&&x.unbilled>0.005; });
  if(vi.length){ var vs=vi.reduce(function(a,x){ return a+(+x.unbilled||0); },0); t.push(["valuero","VALUERO: "+eur(vs)+" fällig",vi.length+(vi.length===1?" Objekt":" Objekte")+" – unter Plattformen verrechnen","pltab:valuero"]); }
  /* VALUERO gesperrt (Gebührendaten fehlen, Umstellung/Abrechnungsbeginn offen): sonst verschwände die Aufgabe genau am Stichtag */
  var vb=((F.D&&F.D.abgleich&&F.D.abgleich.items)||[]).filter(function(x){ return x.src==="valuero"&&x.blocked; });
  if(vb.length) t.push(["valuero","VALUERO: "+(vb.length===1?vb[0].name+" – ":vb.length+" Objekte – ")+"Verrechnen gesperrt",vb.length===1?vb[0].blocked:vb.map(function(x){ return x.name; }).join(", ")+" – Hinweis ansehen","pltab:valuero"+(vb.length===1?"~"+String(vb[0].key).replace(/^valuero:/,""):"")]);
  /* Plattformen verrechnen (Websites, Blitzdings …): kochdu rechnet seit 15.10.2026 selbst monatlich ab, VALUERO hat die eigene Aufgabe oben */
  var zi=((F.D&&F.D.abgleich&&F.D.abgleich.items)||[]).filter(function(x){ return x.unbilled>0.005&&x.src!=="kochdu"&&x.src!=="valuero"; });
  if(zi.length){ var zs=zi.reduce(function(a,x){ return a+(+x.unbilled||0); },0), zn={}; zi.forEach(function(x){ zn[SRCN[x.src]||x.src]=1; });
    t.push(["abgl",eur0(zs)+" zu verrechnen",zi.length+" Posten ohne Rechnung · "+Object.keys(zn).join(", ")]); }
  (F.uvaOpen?F.uvaOpen():[]).forEach(function(u){ t.push(["uva","USt-Zahllast "+u.short+" · "+eur0(u.amount),(u.due<F.D.today?"überfällig seit ":"fällig ")+de(u.due)+" – bis zur Zahlung offen","stgo:uva:"+u.key]); });
  return t; }
function dunCard(){
  if(!DN){ dnLoad(); return '<section class="fsd-card"><div class="fsd-ctitle">Mahnlauf</div><div class="sd-empty">Lade …</div></section>'; }
  if(!DN.ok) return '';
  var S=DN.settings, pr=DN.proposals||[], ok=pr.filter(function(p){ return !p.hint; }), fee=function(a,i){ return '<input class="f num" name="'+a+i+'" type="number" step="0.01" min="0" value="'+(+(S[a]||[])[i]||0).toFixed(2)+'">'; };
  var rows=pr.map(function(p){ return '<div class="dn-row"><div><b>'+esc(p.title)+' · '+esc(p.nr)+' · '+esc(p.contact||"—")+'</b><span>'+p.overdueDays+' Tage überfällig · offen '+eur(p.open)+' · '+(p.fee>0?'Mahngebühr <b>'+eur(p.fee)+'</b>':'ohne Mahngebühr')+(p.feeOpen>0?' (bisher '+eur(p.feeOpen)+')':'')+' · '+(p.b2b?'Firma':'privat')+(p.email?' · an '+esc(p.email):'')+'</span>'+(p.hint?'<span class="bad-t">'+esc(p.hint)+'</span>':'')+'</div>'+
    '<span class="dn-acts"><button class="btn primary" data-act="dnok:'+esc(p.id)+'"'+(p.email?'':' disabled')+'>Senden</button><button class="btn" data-act="fin:invd:'+esc(p.id)+'">Ansehen</button><button class="btn" data-act="dnskip:'+esc(p.id)+'" title="Diese Stufe nicht senden">Überspringen</button><button class="btn" data-act="dnnever:'+esc(p.id)+'" title="Diese Rechnung nie automatisch mahnen">Nie mahnen</button></span></div>'; }).join("");
  var st='<details class="dn-set"'+(S.enabled?'':' open')+'><summary>Einstellungen</summary><form data-form="dnset" class="stackf" style="margin-top:10px">'+
    '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="enabled"'+(S.enabled?' checked':'')+'> Mahnlauf aktiv (täglich ab 8 Uhr)</label>'+
    '<p class="muted" style="font-size:12.5px;margin:0">Ablauf: Mahnungen werden nur vorgeschlagen (auch unter „Zur Prüfung“) – gesendet wird erst nach deiner Freigabe.</p>'+
    '<div style="overflow-x:auto"><table class="dn-t"><thead><tr><th></th><th>Tage</th><th>Zahlungsfrist</th><th>Gebühr Firma</th><th>Gebühr privat</th></tr></thead><tbody>'+["Zahlungserinnerung","1. Mahnung","2. Mahnung"].map(function(l,i){ return '<tr><td><b>'+l+'</b><div class="muted" style="font-size:12px">'+(i?'Tage nach der vorigen Stufe':'Tage nach Fälligkeit')+'</div></td><td><input class="f num" name="d'+i+'" type="number" min="0" value="'+(+S.days[i]||0)+'"></td><td><input class="f num" name="t'+i+'" type="number" min="1" value="'+(+S.ttp[i]||7)+'"></td><td>'+fee("b2bFees",i)+'</td><td>'+fee("b2cFees",i)+'</td></tr>'; }).join("")+'</tbody></table></div>'+
    '<p class="muted" style="font-size:12.5px;margin:0">Gebühren je Stufe kommen zu bereits offenen Mahngebühren dazu. Firmen: Pauschale bis 40 € nach § 458 UGB; darüber nur tatsächliche Kosten. Privat: nur angemessene tatsächliche Kosten (§ 1333 ABGB). Mahngebühren sind Schadenersatz – ohne USt, nicht in der UVA. „Firma“ = Kontakt mit UID oder Firmenname.</p>'+
    '<div style="display:flex;justify-content:flex-end"><button class="btn primary" type="submit">Speichern</button></div></form></details>';
  return '<section class="fsd-card"><div class="fsd-ch"><b>Mahnlauf</b><span class="muted">'+(S.enabled?"schlägt vor – du gibst frei":"aus")+(DN.lastRun?' · zuletzt '+de(DN.lastRun):'')+'</span></div>'+
    (pr.length?'<div class="row-between" style="margin:6px 0 8px"><span>'+pr.length+(pr.length===1?" Rechnung":" Rechnungen")+' reif für die nächste Stufe</span>'+(ok.length?'<button class="btn primary" data-act="dnall">Alle senden ('+ok.length+')</button>':'')+'</div>'+rows:'<div class="sd-empty">Keine Rechnung ist reif für eine Erinnerung oder Mahnung.</div>')+
    ((DN.log||[]).length?'<details class="dn-set"><summary>Zuletzt gesendet</summary>'+DN.log.slice(0,10).map(function(l){ return '<div class="muted" style="font-size:12.5px;padding:3px 0">'+de(l.at.slice(0,10))+' · '+esc(l.ma||"")+' zu '+esc(l.nr)+' · Stufe '+l.level+(l.fee?' · '+eur(l.fee):'')+' · '+esc(l.to||"")+'</div>'; }).join("")+'</details>':'')+st+'</section>';
}
F.action("dnok",function(id){ var p=(DN.proposals||[]).find(function(x){ return x.id===id; }); if(!p) return;
  F.confirm(p.title+" zu "+p.nr+" ("+(p.contact||"")+") erstellen und an "+p.email+" senden?"+(p.fee>0?" Mahngebühr "+eur(p.fee)+".":""),"Senden",function(){ F.toast("Sende …"); dnPost({confirm:true,op:"approve",id:id}); }); });
F.action("dnall",function(){ var ok=(DN.proposals||[]).filter(function(p){ return !p.hint; });
  F.confirm(ok.length+(ok.length===1?" Erinnerung/Mahnung":" Erinnerungen/Mahnungen")+" erstellen und per E-Mail senden? ("+ok.map(function(p){ return p.nr; }).join(", ")+")","Alle senden",function(){ F.toast("Sende "+ok.length+" …"); dnPost({confirm:true,op:"approveAll",ids:ok.map(function(p){ return p.id; })}); }); });
F.action("dnskip",function(id){ dnPost({confirm:true,op:"skip",id:id},"Übersprungen – nächste Stufe kommt später"); });
F.action("dnnever",function(id){ F.confirm("Diese Rechnung nie im Mahnlauf vorschlagen? (Manuell mahnen geht weiterhin.)","Nie mahnen",function(){ dnPost({confirm:true,op:"nodunning",id:id,on:true},"Rechnung wird nicht mehr gemahnt"); }); });
/* Modus gibt es nicht mehr im Formular – der Server erzwingt ohnehin „suggest“ (nur vorschlagen) */
F.form("dnset",function(f){ var g=function(n){ return f[n].value; };
  dnPost({op:"settings",settings:{enabled:f.enabled.checked,days:[g("d0"),g("d1"),g("d2")],ttp:[g("t0"),g("t1"),g("t2")],b2bFees:[g("b2bFees0"),g("b2bFees1"),g("b2bFees2")],b2cFees:[g("b2cFees0"),g("b2cFees1"),g("b2cFees2")]}},"Mahnlauf gespeichert"); });

/* ---------- Festschreiben ---------- */
var LK=null;
function lkLoad(){ if(C.busy.lk) return; C.busy.lk=1; F.api("/admin/api/fin/settings").then(function(j){ C.busy.lk=0; LK=j||{ok:false}; F.render(); }); }
function pageLock(){
  if(!LK){ lkLoad(); return head("Festschreiben","")+'<div class="sd-empty">Lade …</div>'; }
  if(!LK.ok) return head("Festschreiben","")+'<div class="notice">'+esc(LK.error||"Nicht verfügbar")+'</div>';
  var y=String(F.D.year), T=[["Invoice","Rechnungen"],["Voucher","Belege"],["CreditNote","Gutschriften"],["CheckAccountTransaction","Zahlungen"]];
  return headL("Festschreiben","Nicht umkehrbar","Festgeschriebene Dokumente können nicht mehr geändert oder gelöscht werden – Korrektur nur per Storno, Gutschrift oder Gegenbuchung. Nicht umkehrbar.")+
    '<section class="fsd-card"><div class="fsd-ctitle">Automatisch</div><label style="display:flex;gap:10px;align-items:center;font-size:14px;margin-top:8px"><input type="checkbox" data-lkauto="1"'+(LK.autoEnshrine?" checked":"")+'> Rechnungen bei Fertigstellung (Versand, Download, „als versendet“) automatisch festschreiben</label><p class="muted" style="font-size:12.5px;margin:8px 0 0">Empfohlen (GoBD/BAO). Gilt nur für Ausgangsrechnungen – Belege, Gutschriften und Zahlungen schreibst du unten je Zeitraum fest.</p></section>'+
    '<section class="fsd-card"><div class="fsd-ctitle">Noch nicht festgeschrieben</div><dl class="fsd-rows" style="margin:0">'+T.map(function(t){ var o=LK.open[t[0]]||{}; return '<div><dt>'+t[1]+'</dt><dd>'+(o.count||0)+(o.oldest?' <span class="muted">seit '+de(o.oldest)+'</span>':'')+'</dd></div>'; }).join("")+'</dl></section>'+
    '<form class="fsd-card" data-form="finlock"><div class="fsd-ctitle">Zeitraum festschreiben</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:12px 0"><label class="fl">Von<input class="f" type="date" name="from" value="'+y+'-01-01"></label><label class="fl">Bis<input class="f" type="date" name="to" value="'+lastMonthEnd()+'"></label></div>'+
    '<div style="display:flex;gap:16px;flex-wrap:wrap;font-size:14px">'+T.map(function(t){ return '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="t" value="'+t[0]+'" checked> '+t[1]+'</label>'; }).join("")+'</div>'+
    '<p class="muted" style="font-size:12.5px">Entwürfe werden nicht festgeschrieben. Später im Zeitraum erfasste Dokumente musst du erneut festschreiben. Empfehlung: monatlich, spätestens mit der UVA.</p><div style="display:flex;justify-content:flex-end"><button class="btn primary" type="submit">Festschreiben …</button></div></form>';
}
/* ---------- Archiv: je Jahr ein ZIP (Rechnungen/Gutschriften/Angebote als PDF, Belegdateien, Bank-CSV, Listen, Rohdaten, Prüfsummen) ---------- */
var AR=null;
function arLoad(){ if(C.busy.ar) return; C.busy.ar=1; F.api("/admin/api/fin/archive").then(function(j){ C.busy.ar=0; AR=j||{ok:false}; F.render(); }); }
function pageArchiv(){
  var h=headL("Archiv","Je Jahr ein ZIP","Aufbewahrungspflicht 7 Jahre (§ 132 BAO): je Jahr ein ZIP mit allen Rechnungen, Gutschriften und Angeboten als PDF, allen Belegdateien, Bankumsätzen und Listen (Excel-tauglich) – lesbar auch ohne Cockpit.");
  if(!AR){ arLoad(); return h+'<div class="sd-empty">Lade …</div>'; }
  if(!AR.ok) return h+'<div class="notice">'+esc(AR.error||"Nicht verfügbar")+'</div>';
  return h+'<section class="fsd-card"><div class="fsd-ctitle">Jahre</div><dl class="fsd-rows fsd-ar" style="margin:0">'+(AR.years||[]).map(function(y){
    return '<div><dt><b>'+esc(y.year)+'</b> <span class="muted">'+y.invoices+' Rechnungen · '+y.vouchers+' Belege ('+y.withFile+' mit Datei) · '+y.bank+' Bankumsätze'+(y.creditNotes?' · '+y.creditNotes+' Gutschriften':'')+(y.offers?' · '+y.offers+' Angebote':'')+'</span></dt>'+
      '<dd><a class="btn" href="/admin/api/fin/archive?year='+encodeURIComponent(y.year)+'" download>'+ic("dl")+' ZIP</a></dd></div>'; }).join("")+'</dl></section>'+
    '<p class="muted" style="font-size:12.5px">Empfehlung: nach jedem Jahresabschluss (und einmalig jetzt für alle früheren Jahre) herunterladen und zusätzlich außerhalb des Cockpits sichern, z. B. iCloud Drive oder externe Festplatte. Große Jahre brauchen ein paar Sekunden.</p>';
}
function lastMonthEnd(){ var d=new Date(F.D.today+"T12:00:00"); d.setDate(0); return d.toISOString().slice(0,10); }
F.listen("change","[data-lkauto]",function(el){ F.api("/admin/api/fin/settings",{body:{confirm:true,autoEnshrine:el.checked}}).then(function(j){ if(j&&j.ok){ F.toast(el.checked?"Automatisches Festschreiben an":"Automatisches Festschreiben aus"); LK=null; F.render(); } else F.toast((j&&j.error)||"Fehler",true); }); });
F.form("finlock",function(f){
  var types=[].slice.call(f.querySelectorAll('input[name=t]:checked')).map(function(x){return x.value;}); if(!types.length){ F.toast("Bitte Dokumentart wählen",true); return; }
  var was=types.map(function(x){ return {Invoice:"Rechnungen",Voucher:"Belege",CreditNote:"Gutschriften",CheckAccountTransaction:"Zahlungen"}[x]||x; }).join(", ");
  F.confirm("Alle fertigen Dokumente ("+was+") vom "+de(f.from.value)+" bis "+de(f.to.value)+" festschreiben? Das lässt sich nicht rückgängig machen.","Festschreiben",function(){
    F.api("/admin/api/fin/enshrine",{body:{confirm:true,from:f.from.value,to:f.to.value,types:types}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } var r=j.result||{}, n=Object.keys(r).reduce(function(a,k){return a+r[k];},0); F.toast(n+" Dokumente festgeschrieben"); LK=null; F.load(true); });
  },true);
});

/* ---------- Gutschrift „Minderleistung“ (nur zu bezahlten/teilbezahlten Rechnungen, sonst Storno) ---------- */
F.action("fincn",function(id){
  var go=function(d){ if(!d||!d.ok){ F.toast("Rechnung nicht geladen",true); return; }
    F.modal('<form data-form="fincn" data-id="'+esc(id)+'" class="stackf"><div class="row-between"><h2 style="font-size:19px">Gutschrift zu '+esc(d.nr||"")+'</h2>'+F.btnClose()+'</div>'+
      '<p class="muted" style="margin:0;font-size:13px">Minderleistung/Teilstorno einer bezahlten Rechnung: Menge oder Preis anpassen, nicht betroffene Positionen auf 0 setzen. Erlös und USt werden im Monat der Gutschrift gemindert.</p>'+
      '<div class="scroll"><table class="fsd-t sm" style="min-width:420px"><thead><tr><th>Position</th><th class="r">Menge</th><th class="r">Preis netto</th><th class="r">USt</th></tr></thead><tbody>'+(d.positions||[]).map(function(p,k){ return '<tr><td>'+esc(p.name)+'<input type="hidden" name="n'+k+'" value="'+esc(p.name)+'"><input type="hidden" name="t'+k+'" value="'+p.taxRate+'"></td><td class="r"><input class="f num" style="width:80px" name="q'+k+'" type="number" step="0.01" value="0"></td><td class="r"><input class="f num" style="width:110px" name="p'+k+'" type="number" step="0.01" value="'+p.priceNet.toFixed(2)+'"></td><td class="r">'+p.taxRate+' %</td></tr>'; }).join("")+'</tbody></table></div>'+
      '<label class="fl">Grund / Text<input class="f" name="reason" value="Gutschrift wegen Minderleistung zu Rechnung '+esc(d.nr||"")+'"></label><label class="fl">Datum<input class="f" type="date" name="date" value="'+F.D.today+'"></label>'+
      '<div class="foot"><span class="err" id="cnErr"></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Gutschrift erstellen</button></span></div></form>',"wide"); };
  if(DET[id]) go(DET[id]); else F.api("/admin/api/sev/invoice?id="+encodeURIComponent(id)).then(function(j){ DET[id]=j; go(j); });
});
F.form("fincn",function(f){
  var id=f.getAttribute("data-id"), d=DET[id]||{}, pos=[];
  (d.positions||[]).forEach(function(p,k){ var q=+f["q"+k].value||0, pr=+f["p"+k].value||0; if(q&&pr) pos.push({name:f["n"+k].value,quantity:q,price:pr,taxRate:+f["t"+k].value||0}); });
  if(!pos.length){ document.getElementById("cnErr").textContent="Bitte bei mindestens einer Position eine Menge eintragen."; return; }
  F.api("/admin/api/fin/creditnote",{body:{confirm:true,invoiceId:id,positions:pos,reason:f.reason.value,date:f.date.value}}).then(function(j){ if(!j||!j.ok){ document.getElementById("cnErr").textContent=(j&&j.error)||"Fehler"; return; } F.closeModal(); C.cn=null; F.toast("Gutschrift "+(j.result.nr||"")+" erstellt"); F.actions.fin("cn"); });
});

/* ---------- Wiederkehrende Rechnungen ---------- */
var WK=null, IVL=[["7D","wöchentlich"],["14D","alle 2 Wochen"],["1M","monatlich"],["2M","alle 2 Monate"],["3M","vierteljährlich"],["6M","halbjährlich"],["12M","jährlich"],["24M","alle 2 Jahre"],["36M","alle 3 Jahre"]];
function ivName(k){ var x=IVL.find(function(i){return i[0]===k;}); return x?x[1]:k; }
function wkrForm(t,fromId){ var r=(t&&t.recur)||{}, nd=function(){ var x=new Date(F.D.today+"T12:00:00"); x.setMonth(x.getMonth()+1); x.setDate(1); return x.toISOString().slice(0,10); };
  return '<form data-form="finwkr" data-id="'+esc(t?t.id:"")+'" data-from="'+esc(fromId||"")+'" class="stackf"><div class="row-between"><h2 style="font-size:19px">'+(t?"Wiederkehrende Rechnung bearbeiten":"Als wiederkehrende Rechnung anlegen")+'</h2>'+F.btnClose()+'</div>'+
    '<div class="grid2"><label class="fl">Intervall<select class="f" name="interval">'+IVL.map(function(i){ return '<option value="'+i[0]+'"'+((r.interval||"1M")===i[0]?" selected":"")+'>'+i[1]+'</option>'; }).join("")+'</select></label><label class="fl">Nächste Rechnung am<input class="f" type="date" name="start" value="'+(r.next||nd())+'" required></label></div>'+
    '<div class="grid2"><label class="fl">Enddatum (optional)<input class="f" type="date" name="end" value="'+(r.end||"")+'"></label><label class="fl">Abrechnung<select class="f" name="advance"><option value="1"'+(r.advance!==false?" selected":"")+'>im Voraus (Zeitraum ab Rechnungsdatum)</option><option value="0"'+(r.advance===false?" selected":"")+'>nachträglich (zurückliegender Zeitraum)</option></select></label></div>'+
    '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="autoSend"'+(r.autoSend?" checked":"")+'> Versand an den Kunden vorschlagen (unter „Zur Prüfung“ bestätigen – sonst nur Entwurf)</label>'+
    '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active"'+(r.active!==false?" checked":"")+'> aktiv</label>'+
    '<div class="foot"><span class="err" id="wkErr"></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Speichern</button></span></div></form>'; }
F.action("finwkr",function(id){ F.modal(wkrForm(null,id),"narrow"); });
F.action("finwkredit",function(id){ var t=WK&&WK.templates.find(function(x){return x.id===id;}); if(t) F.modal(wkrForm(t),"narrow"); });
F.form("finwkr",function(f){
  var body={confirm:true,interval:f.interval.value,start:f.start.value,end:f.end.value,advance:f.advance.value,autoSend:f.autoSend.checked,active:f.active.checked};
  if(f.getAttribute("data-id")) body.id=f.getAttribute("data-id"); else body.fromId=f.getAttribute("data-from");
  F.api("/admin/api/fin/recurring",{body:body}).then(function(j){ if(!j||!j.ok){ document.getElementById("wkErr").textContent=(j&&j.error)||"Fehler"; return; } F.closeModal(); WK=null; F.toast("Wiederkehrende Rechnung gespeichert"); F.actions.fin("wkr"); });
});
F.action("finwkrrun",function(id){ F.confirm("Jetzt sofort eine Rechnung aus dieser Vorlage erstellen (als Entwurf)? Der nächste Termin verschiebt sich um ein Intervall.","Jetzt erstellen",function(){ F.api("/admin/api/fin/recurring",{body:{confirm:true,op:"run",id:id}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } WK=null; F.load(true); F.toast("Rechnungsentwurf erstellt"); if(j.result&&j.result[0]) F.actions.fin("invd:"+j.result[0].id); }); }); });
F.action("finwkrdel",function(id){ F.confirm("Vorlage löschen? Bereits erstellte Rechnungen bleiben.","Löschen",function(){ F.api("/admin/api/fin/recurring",{body:{confirm:true,op:"delete",id:id}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } WK=null; F.render(); }); },true); });
function pageWkr(){
  if(!WK){ if(!C.busy.wk){ C.busy.wk=1; F.api("/admin/api/fin/recurring").then(function(j){ C.busy.wk=0; WK=j||{ok:false}; F.render(); }); } return head("Wiederkehrende Rechnungen","")+'<div class="sd-empty">Lade …</div>'; }
  if(!WK.ok) return head("Wiederkehrende Rechnungen","")+'<div class="notice">'+esc(WK.error||"Nicht verfügbar")+'</div>';
  var rows=WK.templates.map(function(t){ var r=t.recur; return '<tr><td>'+(r?(r.active?pill("paid","Aktiv"):pill("grey","Pausiert")):pill("draft","übernommen"))+'</td><td><div class="fsd-who">'+esc(t.contact||"—")+'</div><div class="sub" title="'+esc(t.positions.join(", ")||t.header)+'">'+esc(t.positions.join(", ")||t.header)+'</div></td><td class="m">'+(r?esc(ivName(r.interval))+(r.advance===false?" · nachträglich":""):"– – –")+'</td><td class="m">'+(r&&r.active?de(r.next):"–")+(r&&r.end?'<div class="sub">bis '+de(r.end)+'</div>':'')+'</td><td class="m">'+(r&&r.autoSend?"Versand vorschlagen":"Entwurf")+'</td><td class="r nowrap">'+eur(t.gross)+'</td>'+
    '<td class="r"><span class="fsd-btns" style="justify-content:flex-end"><button class="btn sm" data-act="finwkredit:'+esc(t.id)+'">Bearbeiten</button>'+(r?'<button class="btn sm" data-act="finwkrrun:'+esc(t.id)+'">Jetzt erstellen</button>':'')+'<button class="btn sm" data-act="finwkrdel:'+esc(t.id)+'">Löschen</button></span></td></tr>'; }).join("");
  return headL("Wiederkehrende Rechnungen","Entstehen am Termin automatisch","Anlegen: Rechnung öffnen → Mehr → „Als wiederkehrend anlegen“. Fällige Rechnungen entstehen automatisch (stündliche Prüfung).","")+
    '<section class="fsd-card flush"><div class="scroll"><table class="fsd-t fsd-tv"><thead><tr><th>Status</th><th>Kunde</th><th>Intervall</th><th>Nächste</th><th>Versand</th><th class="r">Betrag (brutto)</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="7" class="empty">Noch keine wiederkehrenden Rechnungen.</td></tr>')+'</tbody></table></div></section>';
}

/* ---------- Wiederkehrende Belege (Vorlagen, z. B. Versicherung, Abos): automatisch am Fälligkeitstag als Beleg angelegt ---------- */
var RV=null;
function rvLoad(){ if(C.busy.rv) return; C.busy.rv=1; F.api("/admin/api/fin/rv").then(function(j){ C.busy.rv=0; RV=j||{ok:false}; F.render(); }); }
function rvPost(body,msg){ body.confirm=true; F.api("/admin/api/fin/rv",{body:body}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } RV=j; F.closeModal&&F.closeModal(); F.toast(msg+(j.made?" · "+j.made+" fällige Belege angelegt":"")); if(j.made) F.load(true); F.render(); }); }
var RVST={active:["paid","Aktiv"],paused:["grey","Pausiert"],stale:["draft","Pausiert (übernommen)"],ended:["grey","Beendet"]};
function pageRv(){
  if(!RV){ rvLoad(); return head("Wiederkehrende Belege","")+'<div class="sd-empty">Lade …</div>'; }
  if(!RV.ok) return head("Wiederkehrende Belege","")+'<div class="notice">'+esc(RV.error||"Nicht verfügbar")+'</div>';
  var it=RV.items||[], act=it.filter(function(x){ return x.state==="active"; }), perMonth=act.reduce(function(a,x){ var m=/^(\d+)M$/.exec(x.interval), d=/^(\d+)D$/.exec(x.interval); return a+(x.credit?-1:1)*x.gross/(m?+m[1]:d?(+d[1]/30.4):1); },0);
  var rows=it.map(function(x){ var st=RVST[x.state]||["grey",x.state];
    return '<tr><td class="rv-st">'+pill(st[0],st[1])+'</td><td><b>'+esc(x.supplier)+'</b><div class="sub" title="'+esc((x.description||x.categories.join(", "))+(x.description&&x.categories.length?' · '+x.categories.join(", "):''))+'">'+esc(x.description||x.categories.join(", "))+(x.description&&x.categories.length?' · '+esc(x.categories.join(", ")):'')+'</div></td><td class="m">'+esc(ivName(x.interval)||"–")+'</td><td class="m num">'+(x.state==="active"?de(x.next):'–')+(x.end?'<div class="sub">bis '+de(x.end)+'</div>':'')+'</td><td class="m num">'+(x.last?de(x.last):'–')+(x.made?'<div class="sub">'+x.made+'× im Cockpit</div>':'')+'</td><td class="r num nowrap '+(x.credit?"ok-t":"")+'">'+eur(x.gross)+'</td>'+
      '<td class="r"><span class="fsd-btns" style="justify-content:flex-end"><button class="btn sm" data-act="rvedit:'+esc(x.id)+'">Bearbeiten</button>'+(x.state==="active"?'<button class="btn sm" data-act="rvpause:'+esc(x.id)+'">Pausieren</button>':'<button class="btn sm" data-act="rvresume:'+esc(x.id)+'">Aktivieren</button>')+'<button class="btn sm" data-act="rvdel:'+esc(x.id)+'">Löschen</button></span></td></tr>'; }).join("");
  return headL("Wiederkehrende Belege","Fixkosten, automatisch angelegt","Fixkosten wie Versicherungen oder Abos: am Fälligkeitstag entsteht automatisch der Beleg (stündliche Prüfung) – zuordnen zur Abbuchung wie gewohnt.","")+
    '<section class="fsd-card mo"><div class="mo-flow"><div class="mo-k"><span>Aktive Vorlagen</span><b class="num">'+act.length+'</b></div><em>·</em><div class="mo-k"><span>Fixkosten pro Monat (brutto)</span><b class="num">'+eur(perMonth)+'</b></div><em>·</em><div class="mo-k"><span>Nächster Beleg</span><b class="num">'+(act.length?de(act.map(function(x){return x.next;}).sort()[0]):"–")+'</b></div></div></section>'+
    '<section class="fsd-card flush"><div class="scroll"><table class="fsd-t fsd-tv"><thead><tr><th>Status</th><th>Lieferant / Beschreibung</th><th>Intervall</th><th>Nächster</th><th>Zuletzt</th><th class="r">Betrag (brutto)</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="7" class="empty">Keine wiederkehrenden Belege.</td></tr>')+'</tbody></table></div></section>';
}
F.action("rvedit",function(id){ var x=(RV.items||[]).find(function(i){ return i.id===id; }); if(!x) return;
  F.modal('<form data-form="rvsave" data-id="'+esc(id)+'" class="stackf"><div class="row-between"><h2 style="font-size:19px">'+esc(x.supplier)+'</h2>'+F.btnClose()+'</div><p class="muted" style="margin:0">'+esc(x.description||"")+' · '+eur(x.gross)+' brutto</p>'+
    '<div class="grid2"><label class="fl">Intervall<select class="f" name="interval">'+IVL.map(function(i){ return '<option value="'+i[0]+'"'+(x.interval===i[0]?" selected":"")+'>'+i[1]+'</option>'; }).join("")+'</select></label><label class="fl">Nächster Beleg am<input class="f" type="date" name="next" value="'+esc(x.next||"")+'" required></label></div>'+
    '<label class="fl">Endet am (optional)<input class="f" type="date" name="end" value="'+esc(x.end||"")+'"></label><p class="muted small" style="margin:0">Speichern aktiviert die Vorlage. Liegt der Termin in der Vergangenheit, werden die fehlenden Belege sofort angelegt.</p>'+
    '<div class="foot"><span></span><button type="submit" class="btn primary">Speichern</button></div></form>',"narrow"); });
F.form("rvsave",function(f){ rvPost({op:"save",id:f.getAttribute("data-id"),interval:f.interval.value,next:f.next.value,end:f.end.value},"Gespeichert"); });
F.action("rvpause",function(id){ rvPost({op:"pause",id:id},"Pausiert"); });
F.action("rvresume",function(id){ F.confirm("Vorlage wieder aktivieren? Der nächste Termin wird auf das nächste Fälligkeitsdatum ab heute gesetzt.","Aktivieren",function(){ rvPost({op:"resume",id:id},"Aktiviert"); }); });
F.action("rvdel",function(id){ F.confirm("Vorlage entfernen? Bereits angelegte Belege bleiben.","Entfernen",function(){ rvPost({op:"delete",id:id},"Entfernt"); },true); });

/* ---------- Kassenbuch: unveränderbar, Korrektur per Gegenbuchung, nie negativ ---------- */
var KB=null;
function kbLoad(){ if(C.busy.kb) return; C.busy.kb=1; F.api("/admin/api/fin/cash").then(function(j){ C.busy.kb=0; KB=j||{ok:false}; F.render(); }); }
function pageKasse(){
  if(!KB){ kbLoad(); return head("Kassenbuch","")+'<div class="sd-empty">Lade …</div>'; }
  if(!KB.ok) return head("Kassenbuch","")+'<div class="notice">'+esc(KB.error||"Nicht verfügbar")+'</div>';
  var a=KB.accounts[0];
  if(!a) return head("Kassenbuch","Für Barzahlungen: jede Buchung ist sofort unveränderbar, Korrekturen nur per Gegenbuchung.")+
    '<form class="fsd-card" data-form="kbopen" style="max-width:520px"><div class="fsd-ctitle">Kasse anlegen</div><div class="grid2" style="margin:12px 0"><label class="fl">Name<input class="f" name="name" value="Kasse"></label><label class="fl">Anfangsbestand (€)<input class="f num" name="amount" type="number" step="0.01" min="0" value="0"></label></div><label class="fl">Stichtag<input class="f" type="date" name="date" value="'+F.D.today+'"></label><p class="muted" style="font-size:12.5px">Der Anfangsbestand ist nach dem Anlegen nicht mehr änderbar.</p><div style="display:flex;justify-content:flex-end"><button class="btn primary" type="submit">Kasse anlegen</button></div></form>';
  var rows=a.rows.map(function(r){ var lk=r.links.map(function(l){ return l.type==="Invoice"?'<a href="#" data-act="fin:invd:'+esc(l.id)+'">Rechnung</a>':'<a href="#" data-act="sdvou:'+esc(l.id)+'">Beleg</a>'; }).join(", ");
    return '<tr'+(r.reversedBy?' style="opacity:.55"':'')+'><td class="m nowrap">'+de(r.date)+'</td><td><div class="fsd-who">'+esc(r.text||"—")+'</div>'+(r.name?'<div class="sub" title="'+esc(r.name)+'">'+esc(r.name)+'</div>':'')+'</td><td class="r nowrap '+(r.amount<0?"bad-t":"ok-t")+'">'+eur(r.amount)+'</td><td class="r nowrap">'+eur(r.balance)+'</td><td>'+(r.kind==="start"?'<span class="m">Anfangsbestand</span>':r.reversedBy?'<span class="m">storniert</span>':r.reverses?'<span class="m">Gegenbuchung</span>':(lk||(r.status===100?'<button class="btn sm" data-act="ftxassign:'+esc(r.id)+'">Zuordnen</button>':'')))+'</td><td class="r">'+(!r.kind&&!r.reversedBy&&!r.reverses&&!r.links.length?'<button class="btn sm" data-act="kbrev:'+esc(a.id)+'|'+esc(r.id)+'">Stornieren</button>':'')+'</td></tr>'; }).join("");
  return head("Kassenbuch",esc(a.name)+' · Bestand <b>'+eur(a.balance)+'</b>','')+
    '<form class="fsd-card" data-form="kbbook" data-acc="'+esc(a.id)+'"><div class="fsd-ctitle">Neue Kassenbuchung</div><div style="display:grid;grid-template-columns:140px 150px 140px minmax(0,1fr) minmax(0,1fr) auto;gap:10px;align-items:end;margin-top:10px" class="kbgrid">'+
      '<label class="fl">Art<select class="f" name="dir"><option value="in">Einnahme</option><option value="out">Ausgabe</option></select></label><label class="fl">Datum<input class="f" type="date" name="date" value="'+F.D.today+'" max="'+F.D.today+'"></label><label class="fl">Betrag (€)<input class="f num" name="amount" type="number" step="0.01" min="0.01" required></label><label class="fl">Text<input class="f" name="text" required placeholder="z. B. Barverkauf, Tankquittung"></label><label class="fl">Name (optional)<input class="f" name="name"></label><button class="btn primary" type="submit">Buchen</button></div>'+
      '<p class="muted" style="font-size:12.5px;margin:8px 0 0">Kassenbuchungen sind sofort festgeschrieben. Danach mit „Zuordnen“ einem Beleg oder einer Rechnung zuweisen. Der Bestand kann nie negativ werden.</p></form>'+
    '<section class="fsd-card flush"><div class="scroll"><table class="fsd-t"><thead><tr><th>Datum</th><th>Text</th><th class="r">Betrag</th><th class="r">Bestand</th><th>Verknüpfung</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="6" class="empty">Noch keine Buchungen.</td></tr>')+'</tbody></table></div></section>';
}
F.form("kbopen",function(f){ F.confirm("Kasse „"+f.name.value+"“ mit Anfangsbestand "+F.eur(+f.amount.value||0)+" anlegen? Der Anfangsbestand ist danach nicht mehr änderbar.","Anlegen",function(){ F.api("/admin/api/fin/cash",{body:{confirm:true,op:"open",name:f.name.value,amount:f.amount.value,date:f.date.value}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } KB=null; F.load(true); F.render(); }); }); });
F.form("kbbook",function(f){ var acc=f.getAttribute("data-acc"); F.api("/admin/api/fin/cash",{body:{confirm:true,op:"book",accountId:acc,dir:f.dir.value,date:f.date.value,amount:f.amount.value,text:f.text.value,name:f.name.value}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } KB=null; C.tx=null; F.toast("Gebucht"); F.render(); }); });
F.action("kbrev",function(v){ var p=v.split("|"); F.confirm("Diese Kassenbuchung per Gegenbuchung (mit heutigem Datum) stornieren?","Stornieren",function(){ F.api("/admin/api/fin/cash",{body:{confirm:true,op:"reverse",accountId:p[0],id:p[1]}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } KB=null; C.tx=null; F.render(); }); },true); });

/* ---------- Meine Daten: Firmen-, Steuer-, Bank- und Kontaktdaten zum Kopieren ---------- */
var MD=null, MDE=false;
function mdDefaults(f){ f=f||{}; var ad=[f.street||"Dorfstraße 3/Top 1",[f.zip||"6793",f.city||"Gaschurn"].join(" "),"Vorarlberg",f.country||"Österreich"].join(", ");
  return [["Firma","Firmenname","Simon Leonhard Felder"],["Firma","Freie Bezeichnung",f.name||"FS Creative"],["Firma","Inhaber",f.owner||"Simon Leonhard Felder"],["Firma","Anschrift",ad],["Firma","Branche (SIC)","7311-0000 – Werbeagenturen"],
    ["Steuer & Register","UID-Nummer",f.uid||"ATU82622967"],["Steuer & Register","Steuernummer",f.taxNumber||"98159/4260"],["Steuer & Register","D-U-N-S® Nummer","30-108-8847"],["Steuer & Register","EORI-Nummer","ATEOS1000169199"],["Steuer & Register","Gerichtsstand",f.court||"BG Bludenz"],
    ["Bank","Bank",f.bank||"Sparkasse Bludenz"],["Bank","IBAN",f.iban||"AT09 2060 7032 0137 9702"],["Bank","BIC",f.bic||"SSBLAT21XXX"],["Bank","Kontoinhaber",f.owner||"Simon Leonhard Felder"],
    ["Kontakt","Telefon","0664/1430620"],["Kontakt","Telefon international","+43 664 1430620"],["Kontakt","E-Mail","simon@fs-creative.at"],["Kontakt","E-Mail auf Rechnungen",f.email||"simon@fs-creative.at"],["Kontakt","Website",f.web||"www.fs-creative.at"]]
    .map(function(r){ return {g:r[0],l:r[1],v:r[2]}; }); }
function mdLoad(){ if(C.busy.md) return; C.busy.md=1; F.api("/admin/api/mydata").then(function(j){ C.busy.md=0; MD=j&&j.ok?(j.rows&&j.rows.length?j.rows:mdDefaults(j.firm)):{err:(j&&j.error)||"Fehler"}; F.render(); }); }
function pageMyData(){
  if(!MD){ mdLoad(); return head("Meine Daten","")+'<div class="sd-empty">Lade …</div>'; }
  if(MD.err) return head("Meine Daten","")+'<div class="notice">'+esc(MD.err)+'</div>';
  var groups=[]; MD.forEach(function(r,i){ var g=groups.find(function(x){ return x.g===r.g; }); if(!g){ g={g:r.g,rows:[]}; groups.push(g); } g.rows.push({r:r,i:i}); });
  var body=MDE?'<section class="fsd-card"><div class="md-edit">'+MD.map(function(r,i){ return '<input class="f" data-md="'+i+':g" value="'+esc(r.g)+'" placeholder="Gruppe"><input class="f" data-md="'+i+':l" value="'+esc(r.l)+'" placeholder="Bezeichnung"><input class="f" data-md="'+i+':v" value="'+esc(r.v)+'" placeholder="Wert"><button class="btn sm" data-act="mddel:'+i+'" aria-label="Entfernen" title="Zeile entfernen">'+ic("x")+'</button>'; }).join("")+'</div><div class="fsd-btns" style="margin-top:12px"><button class="btn" data-act="mdadd">'+ic("plus")+'Zeile hinzufügen</button></div></section>':
    '<div class="md-grid">'+groups.map(function(g){ return '<section class="fsd-card"><div class="row-between" style="margin-bottom:6px"><div class="fsd-ctitle" style="margin:0">'+esc(g.g)+'</div><button class="btn sm" data-act="mdcopyg:'+esc(g.g)+'">Gruppe kopieren</button></div>'+
      g.rows.map(function(x){ return '<button type="button" class="md-row" data-act="mdcopy:'+x.i+'" title="Klicken zum Kopieren"><span>'+esc(x.r.l)+'</span><b>'+esc(x.r.v)+'</b><i>'+ic("copy")+'</i></button>'; }).join("")+'</section>'; }).join("")+'</div>';
  return head("Meine Daten","Alles zum Nachschlagen – Klick auf eine Zeile kopiert den Wert.",MDE?'<button class="btn" data-act="mdcancel">Abbrechen</button><button class="btn primary" data-act="mdsave">Speichern</button>':'<button class="btn" data-act="mdedit">'+ic("edit")+'Bearbeiten</button><button class="btn primary" data-act="mdcopyall">'+ic("copy")+'Alles kopieren</button>')+body;
}
function mdCopy(txt,msg){ var ok=function(){ F.toast(msg||"Kopiert"); }; if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok,function(){ mdFallback(txt); ok(); }); else { mdFallback(txt); ok(); } }
function mdFallback(t){ var a=document.createElement("textarea"); a.value=t; a.style.position="fixed"; a.style.opacity="0"; document.body.appendChild(a); a.select(); try{ document.execCommand("copy"); }catch(e){} a.remove(); }
F.action("mdcopy",function(i){ var r=MD[+i]; if(r) mdCopy(r.v,r.l+" kopiert"); });
F.action("mdcopyg",function(g){ mdCopy(MD.filter(function(r){ return r.g===g; }).map(function(r){ return r.l+": "+r.v; }).join("\n"),g+" kopiert"); });
F.action("mdcopyall",function(){ var out=[], last=null; MD.forEach(function(r){ if(r.g!==last){ if(last!==null) out.push(""); out.push(r.g); last=r.g; } out.push(r.l+": "+r.v); }); mdCopy(out.join("\n"),"Alle Daten kopiert"); });
F.action("mdedit",function(){ MDE=true; MD=MD.map(function(r){ return {g:r.g,l:r.l,v:r.v}; }); F.render(); });
F.action("mdcancel",function(){ MDE=false; MD=null; F.render(); });
F.action("mdadd",function(){ MD.push({g:(MD[MD.length-1]||{}).g||"Sonstiges",l:"",v:""}); F.render(); });
F.action("mddel",function(i){ MD.splice(+i,1); F.render(); });
F.listen("input","[data-md]",function(el){ var a=el.getAttribute("data-md").split(":"); MD[+a[0]][a[1]]=el.value; });
F.action("mdsave",function(){ F.api("/admin/api/mydata",{body:{confirm:true,rows:MD}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Nicht gespeichert",true); return; } MD=j.rows; MDE=false; F.toast("Gespeichert"); F.render(); }); });

/* ---------- Bankregeln: offene Umsätze automatisch privat / Geldtransit / als Beleg buchen ---------- */
var BR={list:null,cats:[],accs:[],edit:null,prev:null,sug:null};
function brLoad(){ return F.api("/admin/api/fin/bankrules").then(function(j){ if(!j||!j.ok){ BR.list=[]; BR.err=(j&&j.error)||"Fehler"; } else { BR.err=""; BR.list=j.rules; BR.cats=j.categories||[]; BR.accs=j.accounts||[]; } brPaint(); if(!BR.err) brSugLoad(); }); }
// Regel-Vorschläge: offene Umsätze je Händler + wie derselbe Händler früher gebucht wurde
function brSugLoad(){ return brPost({op:"suggest"}).then(function(j){ BR.sug=j&&j.ok?j.suggestions||[]:[]; BR.sugOpen=j&&j.open; if(!BR.edit) brPaint(); }); }
/* Steuerliche Regel einer Bankregel: act.taxRule (8/9/10/12/13/14) oder alt act.rc (= Reverse Charge, Land automatisch) */
var BR_TR=[["","nach Steuersatz (ohne Regel)"],["9","Vorsteuer abziehbar"],["10","Keine Vorsteuer"],["8","Innergemeinschaftlicher Erwerb (Ware aus der EU)"],["rc","Reverse Charge – EU/Drittland automatisch"],["14","Reverse Charge EU"],["12","Reverse Charge Drittland"],["13","Reverse Charge ohne Vorsteuer"]];
function brTr(a){ return a&&a.taxRule?String(a.taxRule):(a&&a.rc?"rc":""); }
function brZero(a){ var t=brTr(a); return t==="rc"||["8","12","13","14"].indexOf(t)>-1; }
function brTrTxt(a){ var t=brTr(a); return t==="rc"?"0 % laut Rechnung + Reverse Charge 20 %":t==="8"?"0 % laut Rechnung + ig. Erwerb 20 %":["12","13","14"].indexOf(t)>-1?"0 % + "+F.taxRuleName(t):t==="10"?a.rate+" % · keine Vorsteuer":a.rate+" % USt"; }
function brCat(id){ var c=BR.cats.find(function(x){ return x.id===id; }); return c?c.name:""; }
function brSugHtml(){ if(BR.sug==null) return '<div class="mr-sec">Vorschläge</div><div class="muted small">Suche passende Regeln für offene Umsätze …</div>'; if(!BR.sug.length) return '';
  return '<div class="mr-sec">Vorschläge <span class="muted small">('+BR.sug.reduce(function(a,x){ return a+x.count; },0)+' von '+(BR.sugOpen||0)+' offenen Umsätzen ohne Regel)</span></div>'+BR.sug.map(function(x,i){ var a=x.rule.act, p=x.prev;
    return '<div class="mr-row"><span class="tag grey">'+x.count+'×</span><div class="mr-main"><b>'+esc(x.label)+(x.rc?' <span class="tag warn" title="'+esc(x.why)+'">RC</span>':'')+'</b><span>'+esc(brSum(x.rule))+' · Summe '+eur(x.sum)+'</span><i>'+(p?"früher gebucht "+deShort(p.date)+": „"+esc(p.catName||brCat(p.category)||"?")+"“, "+p.rate+" %"+(p.taxRule?" · "+F.taxRuleName(p.taxRule):p.rc?" Reverse Charge":"")+(p.supplier?" · "+esc(p.supplier):""):"noch nie gebucht – Kategorie wählen")+(x.rc&&x.why?" · "+esc(x.why):"")+'</i></div><div class="mr-btns">'+(a.category?'<button class="btn primary" data-act="brsugok:'+i+'">Übernehmen</button>':'')+'<button class="btn" data-act="brsuged:'+i+'">Bearbeiten</button></div></div>'; }).join(""); }
function brSum(r){ var c=r.cond, a=r.act, w=[]; if(c.name) w.push("Name „"+c.name+"“"); if(c.purpose) w.push("Zweck „"+c.purpose+"“"); if(c.dir) w.push(c.dir==="in"?"Eingang":"Ausgang"); if(c.min!==""||c.max!=="") w.push("Betrag "+(c.min!==""?"ab "+c.min+" ":"")+(c.max!==""?"bis "+c.max:"")); if(c.account){ var ac=BR.accs.find(function(x){ return x.id===c.account; }); w.push("Konto "+(ac?ac.name:c.account)); }
  var cat=BR.cats.find(function(x){ return x.id===a.category; });
  return "Wenn "+w.join(" und ")+" → "+(a.type==="privat"?"privat (Entnahme/Einlage)":a.type==="transit"?"Geldtransit (eigenes Konto)":a.type==="done"?"als erledigt markieren":"Beleg „"+(cat?cat.name:"?")+"“, "+brTrTxt(a)); }
function brPrevHtml(p){ return '<div class="mr-prev"><b>'+p.count+' offene Umsätze passen</b>'+(p.sample||[]).map(function(t){ return '<div><span>'+deShort(t.date)+' · '+esc(t.name||"")+'</span> '+esc(t.purpose||"")+' <b class="'+(t.amount<0?"bad-t":"ok-t")+'">'+eur(t.amount)+'</b></div>'; }).join("")+'</div>'; }
function brBody(){
  var head='<div class="row-between"><h2 style="font-size:19px">'+(BR.edit?(BR.edit.id?"Bankregel bearbeiten":"Neue Bankregel"):"Bankregeln")+'</h2>'+F.btnClose()+'</div>';
  if(BR.list==null) return '<div class="stackf" id="brBox">'+head+'<div class="empty">Lade …</div></div>';
  if(BR.err) return '<div class="stackf" id="brBox">'+head+'<div class="notice">'+esc(BR.err)+'</div></div>';
  if(!BR.edit) return '<div class="stackf br-list" id="brBox">'+head+'<p class="muted" style="margin:0">Regeln buchen offene Bankumsätze automatisch – nach jedem Kontoauszug-Import und Mollie-Abruf. Die oberste passende Regel gewinnt.</p>'+
    (BR.list.length?BR.list.map(function(r,i){ return '<div class="mr-row'+(r.active?"":" off")+'"><label class="mr-sw"><input type="checkbox" data-brtog="'+esc(r.id)+'"'+(r.active?" checked":"")+'><span></span></label><div class="mr-main"><b>'+esc(r.name)+(r.act&&brTr(r.act)?' <span class="tag '+(brZero(r.act)?"warn":"grey")+'" title="Steuerliche Regel des Belegs">'+esc(brTr(r.act)==="rc"?"RC":F.taxRuleName(brTr(r.act)))+'</span>':'')+'</b><span>'+esc(brSum(r))+'</span><i>'+(r.hits?r.hits+"× angewendet":"noch nicht angewendet")+'</i></div><div class="mr-btns">'+(i>0?'<button class="btn icon" data-act="brup:'+i+'" aria-label="Nach oben">↑</button>':'')+'<button class="btn" data-act="bredit:'+esc(r.id)+'">Bearbeiten</button><button class="btn" data-act="brapply:'+esc(r.id)+'">Jetzt anwenden</button><button class="btn icon" data-act="brdel:'+esc(r.id)+'" aria-label="Löschen">✕</button></div></div>'; }).join(""):'<div class="empty">Noch keine Regeln. Beispiele: „Kontoführung“ → Beleg Bankspesen 0 %, „SVS“ → Beleg Sozialversicherung 0 %, Überweisung an dein Privatkonto → privat.</div>')+brSugHtml()+
    '<div class="foot"><button class="btn" data-act="brrunall">Alle Regeln jetzt anwenden</button><button class="btn primary" data-act="brnew">Neue Regel</button></div></div>';
  var r=BR.edit, c=r.cond, a=r.act;
  return '<div class="stackf" id="brBox">'+head+'<label class="fl">Name der Regel<input class="f" data-brn="1" value="'+esc(r.name||"")+'" placeholder="z. B. Kontoführung Sparkasse"></label>'+
    '<div class="mr-sec">Wenn ein offener Umsatz … <span class="muted small">(mehrere Begriffe mit Komma = einer reicht)</span></div>'+
    '<div class="grid2"><label class="fl">Name enthält<input class="f" data-brc="name" value="'+esc(c.name||"")+'" placeholder="Sparkasse, SVS"></label><label class="fl">Verwendungszweck enthält<input class="f" data-brc="purpose" value="'+esc(c.purpose||"")+'" placeholder="Kontoführung, Entgelt"></label></div>'+
    '<div class="grid2"><label class="fl">Richtung<select class="f" data-brc="dir"><option value="">egal</option><option value="out"'+(c.dir==="out"?" selected":"")+'>Ausgang (Geld raus)</option><option value="in"'+(c.dir==="in"?" selected":"")+'>Eingang (Geld rein)</option></select></label><label class="fl">Konto<select class="f" data-brc="account"><option value="">alle Konten</option>'+BR.accs.map(function(x){ return '<option value="'+esc(x.id)+'"'+(c.account===x.id?" selected":"")+'>'+esc(x.name)+'</option>'; }).join("")+'</select></label></div>'+
    '<div class="grid2"><label class="fl">Betrag ab (€)<input class="f num" type="number" step="0.01" data-brc="min" value="'+esc(c.min)+'"></label><label class="fl">Betrag bis (€)<input class="f num" type="number" step="0.01" data-brc="max" value="'+esc(c.max)+'"></label></div>'+
    '<div class="mr-sec">… dann</div><div class="row wrap" style="gap:16px">'+[["beleg","als Beleg buchen (Kategorie + Steuer)"],["privat","privat (Entnahme/Einlage)"],["transit","Geldtransit (zwischen eigenen Konten)"],["done","nur als erledigt markieren (z. B. 0-€-Infobuchung)"]].map(function(o){ return '<label class="row small"><input type="radio" name="brt" data-bra="type" value="'+o[0]+'"'+(a.type===o[0]?" checked":"")+'> '+o[1]+'</label>'; }).join("")+'</div>'+
    (a.type==="beleg"?'<div class="grid2"><label class="fl">Kategorie<select class="f" data-bra="category"><option value="">– wählen –</option>'+BR.cats.map(function(x){ return '<option value="'+esc(x.id)+'"'+(a.category===x.id?" selected":"")+'>'+esc(x.name)+'</option>'; }).join("")+'</select></label><label class="fl">USt im Betrag<select class="f" data-bra="rate"'+(brZero(a)?" disabled":"")+'>'+[[20,"20 % (Vorsteuer abziehen)"],[13,"13 %"],[10,"10 %"],[0,"0 % – keine Vorsteuer (Bankspesen, Versicherung, SVS …)"]].map(function(o){ return '<option value="'+o[0]+'"'+(+a.rate===o[0]?" selected":"")+'>'+o[1]+'</option>'; }).join("")+'</select></label></div>'+
      '<label class="fl">Steuerliche Regel des Belegs<select class="f" data-brtr="1">'+BR_TR.map(function(o){ return '<option value="'+o[0]+'"'+(brTr(a)===o[0]?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select>'+
        '<span class="muted small">'+esc(brTr(a)==="rc"?"Beleg mit 0 % (Betrag = Zahlung) und Reverse Charge – Land aus Lieferant/Kartenumsatz (EU → Regel 14, sonst 12): UVA KZ 057 + gleich hohe Vorsteuer KZ 066, Zahllast unverändert. Fremdwährungsspesen („SPESEN: …“) als eigener Beleg 0 %.":brTr(a)?F.taxRuleHint(brTr(a)):"Ohne Regel ordnet die UVA nach Steuersatz und Lieferant ein.")+'</span></label>'+
      '<div class="grid2"><label class="fl">Lieferant (leer = Name aus der Bank)<input class="f" data-bra="supplier" value="'+esc(a.supplier||"")+'"></label><label class="fl">Beschreibung<input class="f" data-bra="desc" value="'+esc(a.desc||"")+'" placeholder="z. B. Kontoführung"></label></div>':'')+
    '<div class="row wrap" style="justify-content:space-between"><button class="btn" data-act="brprev">Vorschau: welche offenen Umsätze passen?</button><span class="err" id="brErr"></span></div><div id="brPrev">'+(BR.prev?brPrevHtml(BR.prev):'')+'</div>'+
    '<div class="foot"><span class="muted small">Belege per Regel sind normale Belege – unter Belege prüfbar und änderbar.</span><span class="row"><button class="btn" data-act="brback">Zurück</button><button class="btn" data-act="brsaveapply">Speichern &amp; anwenden</button><button class="btn primary" data-act="brsave">Speichern</button></span></div></div>';
}
function brPaint(){ var b=document.getElementById("brBox"); if(b) b.outerHTML=brBody(); }
function brErr(t){ var e=document.getElementById("brErr"); if(e) e.textContent=t||""; }
function brPost(b){ return F.api("/admin/api/fin/bankrules",{body:Object.assign({confirm:true},b)}); }
F.action("bankrules",function(){ BR.edit=null; BR.prev=null; BR.list=null; BR.sug=null; F.modal(brBody(),"wide"); brLoad(); });
F.action("brnew",function(){ BR.edit={name:"",active:true,cond:{dir:"out",min:"",max:""},act:{type:"beleg",rate:0}}; BR.prev=null; brPaint(); });
F.action("bredit",function(id){ var r=BR.list.find(function(x){ return x.id===id; }); if(r){ BR.edit=JSON.parse(JSON.stringify(r)); BR.prev=null; brPaint(); } });
F.action("brback",function(){ BR.edit=null; brPaint(); });
F.listen("input","[data-brc],[data-brn],[data-bra]",function(el){ if(!BR.edit) return; if(el.hasAttribute("data-brn")) BR.edit.name=el.value; else if(el.hasAttribute("data-brc")) BR.edit.cond[el.getAttribute("data-brc")]=el.value; else BR.edit.act[el.getAttribute("data-bra")]=el.value; });
F.listen("change","[data-brc],[data-bra]",function(el){ if(!BR.edit) return; if(el.hasAttribute("data-brc")) BR.edit.cond[el.getAttribute("data-brc")]=el.value; else { BR.edit.act[el.getAttribute("data-bra")]=el.value; if(el.getAttribute("data-bra")==="type") brPaint(); } });
F.listen("change","[data-brtr]",function(el){ if(!BR.edit) return; var v=el.value; BR.edit.act.rc=v==="rc"; BR.edit.act.taxRule=v==="rc"?"":v; if(brZero(BR.edit.act)) BR.edit.act.rate=0; brPaint(); });
F.action("brsuged",function(i){ var x=BR.sug&&BR.sug[+i]; if(!x) return; BR.edit=JSON.parse(JSON.stringify(x.rule)); BR.prev={count:x.count,sample:x.sample}; brPaint(); });
F.action("brsugok",function(i){ var x=BR.sug&&BR.sug[+i]; if(!x) return; F.confirm("Regel „"+x.rule.name+"“ speichern und gleich auf "+x.count+" offene Umsätze anwenden? ("+brSum(x.rule)+")","Übernehmen",function(){ brPost({op:"adopt",rule:x.rule}).then(brDone); }); });
F.listen("change","[data-brtog]",function(el){ var r=BR.list.find(function(x){ return x.id===el.getAttribute("data-brtog"); }); if(!r) return; r.active=el.checked; brPost({op:"save",rule:r}).then(function(j){ F.toast(j&&j.ok?(el.checked?"Regel aktiv":"Regel pausiert"):((j&&j.error)||"Fehler"),!(j&&j.ok)); brLoad(); }); });
F.action("brprev",function(){ brErr(""); brPost({op:"preview",rule:BR.edit}).then(function(j){ if(!j||!j.ok){ brErr((j&&j.error)||"Fehler"); return; } BR.prev=j; var p=document.getElementById("brPrev"); if(p) p.innerHTML=brPrevHtml(j); }); });
F.action("brsave",function(){ brErr(""); brPost({op:"save",rule:BR.edit}).then(function(j){ if(!j||!j.ok){ brErr((j&&j.error)||"Fehler"); return; } F.toast("Regel gespeichert"); BR.edit=null; brLoad(); }); });
F.action("brsaveapply",function(){ brErr(""); brPost({op:"adopt",rule:BR.edit}).then(function(j){ if(!j||!j.ok){ brErr((j&&j.error)||"Fehler"); return; } BR.edit=null; brDone(j); }); });
F.action("brdel",function(id){ F.confirm("Bankregel löschen? Bereits gebuchte Umsätze bleiben unverändert.","Löschen",function(){ brPost({op:"delete",id:id}).then(function(){ F.actions.bankrules(); }); },true); });
F.action("brup",function(i){ i=+i; var L2=BR.list.slice(); if(i<1) return; var x=L2[i]; L2[i]=L2[i-1]; L2[i-1]=x; BR.list=L2; brPaint(); brPost({op:"order",ids:L2.map(function(r){ return r.id; })}); });
function brDone(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } var b=j.by||{}; F.toast(j.done?j.done+" Umsätze gebucht"+(b.beleg?" · "+b.beleg+" Belege":"")+(b.privat?" · "+b.privat+" privat":"")+(b.transit?" · "+b.transit+" Geldtransit":""):"Keine passenden offenen Umsätze"); C.tx=null; F.load(true); brLoad(); }
F.action("brapply",function(id){ brPost({op:"preview",id:id}).then(function(p){ if(!p||!p.ok){ F.toast((p&&p.error)||"Fehler",true); return; } if(!p.count){ F.toast("Keine passenden offenen Umsätze"); return; } F.confirm("Regel jetzt auf "+p.count+" offene Umsätze anwenden?","Anwenden",function(){ brPost({op:"apply",id:id}).then(brDone); }); }); });
F.action("brrunall",function(){ F.confirm("Alle aktiven Regeln jetzt auf die offenen Umsätze anwenden?","Anwenden",function(){ brPost({op:"runall"}).then(brDone); }); });
/* ---------- Ansicht registrieren: ersetzt „Finanzen“ ---------- */
function pageTab(id){ var t=(F.geldTabs||[]).find(function(x){return x.id===id;}); if(!t) return '<div class="sd-empty">Nicht verfügbar.</div>'; var prev=UI.geldTab; UI.geldTab=id; try{ return head(t.label,t.sub||"","")+t.render(); } finally { UI.geldTab=prev; } }
function pageAbgl(){ var prev=UI.geldTab; UI.geldTab="uebersicht"; try{ var v=F.views.find(function(x){return x.id==="geld";}); var h=F._geldOrig?F._geldOrig.call(v):"";
  /* zugeklappt und am Duo: eigener Titel, offene Posten zuerst, doppelte Reiter weg (stehen schon im Menü) */
  return window.innerWidth<=900||duo()?'<div class="fsd-abgl">'+h.replace("<h1>Finanzen</h1>","<h1>Plattformen verrechnen</h1>").replace(/<p>Was ansteht[^<]*<\/p>/,"<p>Offene Posten deiner Plattformen – je Posten eine Rechnung.</p>")+'</div>':h; } finally { UI.geldTab=prev; } }
function content(){
  var p=UI.fin.split(":")[0], id=UI.fin.split(":")[1];
  if(p==="dash") return pageDash();
  if(p==="review"){ wrapReview(); return (F.reviewPage?F.reviewPage():'')+autoCard(); }
  if(p==="inv") return pageInv("inv");
  if(p==="dun") return pageInv("dun");
  if(p==="invd") return pageInvDetail(id);
  if(p==="cn") return pageCn();
  if(p==="vou") return pageVou();
  if(p==="bank") return pageBank("bank");
  if(p==="kasse") return pageKasse();
  if(p==="wkr") return pageWkr();
  if(p==="rvou") return pageRv();
  if(p==="open") return pageBank("open");
  if(p==="pay") return F.payPage?F.payPage():'<div class="sd-empty">Zahlungsaufträge nicht verfügbar.</div>';
  if(p==="orders"){ return head("Angebote","",'<button class="btn primary" data-act="newoffer">Angebot erstellen</button>')+(F.offersPanelHtml?F.offersPanelHtml():'<div class="sd-empty">Angebote findest du unter Kunden & Leads.</div>'); }
  if(p==="ct"){ F.UI.stT="kontakte"; return pageTab("stamm"); }
  if(p==="prod"){ F.UI.stT="artikel"; return pageTab("stamm"); }
  if(p==="fa") return head("Finanzamt","Fristen, Voranmeldungen, Zahlungen und Post vom Finanzamt.","")+(F.finanzamtPage?F.finanzamtPage():"");
  if(p==="steuer") return head("Steuer-Details "+esc(String(F.D.year)),"Was steht an, was ist schon bezahlt, was kommt noch.","")+(F.steuerOverview?F.steuerOverview():"");
  if(p==="uva"||p==="u1"||p==="jab"||p==="prognose"||p==="umstieg"||p==="anlagen") return p==="prognose"?head("Jahresprognose","")+(F.renderPrognose?F.renderPrognose():pageTab("prognose")):pageTab(p);
  if(p==="abgl") return pageAbgl();
  if(p==="lock") return pageLock();
  if(p==="archiv") return pageArchiv();
  if(p==="mydata") return pageMyData();
  return pageDash();
}
/* ---------- Handy: gleiche Struktur als App-Ansicht (Reiter oben, Listen statt Tabellen, Beleg-Scan mit der Kamera) ---------- */
var MNAV=[["dash","Übersicht"],["review","Zur Prüfung"],["inv","Rechnungen"],["vou","Belege"],["bank","Bank"]];
var MMORE=[["Rechnungen & Belege",[["wkr","Wiederkehrende Rechnungen"],["rvou","Wiederkehrende Belege"],["dun","Mahnungen"],["cn","Gutschriften"],["orders","Angebote"]]],
  ["Bank",[["pay","Zahlungsaufträge"],["open","Nicht zugeordnet"],["kasse","Kassenbuch"]]],
  ["Verwalten",[["ct","Kontakte"],["prod","Produkte"],["abgl","Plattformen verrechnen"],["mydata","Meine Daten"],["lock","Festschreiben"],["archiv","Archiv"],["umstieg","Firma & Einstellungen"]]]];
/* gewählten Reiter in der wischbaren Leiste zeigen – sonst sieht man rechts nur seinen Rand */
function navShow(){ var mt=document.querySelector('.fsd-abgl>.mh .mh-t b'); if(mt) mt.textContent='Plattformen verrechnen';
  var n=document.querySelector(".fsd .fsm-nav"), a=n&&n.querySelector("[aria-current]"); if(!a||n.scrollWidth<=n.clientWidth+1) return; n.scrollLeft=Math.max(0,a.offsetLeft-n.offsetLeft-(n.clientWidth-a.offsetWidth)/2); }
function mNav(){ setTimeout(navShow,0); var g=UI.fin.split(":")[0]; if(g==="invd") g="inv"; 
  var main=MNAV.some(function(n){ return n[0]===g; }), more=null; MMORE.forEach(function(sec){ sec[1].forEach(function(x){ if(x[0]===g) more=x[1]; }); });
  return '<nav class="fsm-nav" aria-label="Finanzen">'+MNAV.map(function(n){ return '<button type="button" data-act="fin:'+n[0]+'"'+(g===n[0]?' aria-current="page"':'')+'>'+esc(n[1])+(n[0]==="review"&&F.reviewCount&&F.reviewCount()?' ('+F.reviewCount()+')':'')+'</button>'; }).join("")+
    '<button type="button" data-act="fmore" aria-haspopup="dialog"'+(!main&&more?' aria-current="page"':'')+'>'+esc(!main&&more?more:"Mehr")+ic("chevD")+'</button></nav>'; }
F.action("fmore",function(){ F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">Finanzen</h2>'+F.btnClose()+'</div>'+(duo()?MMORE.slice(-1):MMORE).map(function(sec){ return '<div class="fsm-msec"><div class="sec-t">'+esc(sec[0])+'</div><div class="fsm-mgrid">'+sec[1].map(function(x){ return '<button type="button" class="fsm-mbtn" data-act="fmgo:'+x[0]+'">'+esc(x[1])+'</button>'; }).join("")+(sec[0]==="Verwalten"?'<button type="button" class="fsm-mbtn" data-act="fmhelp">Hilfe</button>':'')+'</div></div>'; }).join("")+'</div>',"narrow"); });
F.action("fmgo",function(k){ F.closeModal(); F.actions.fin(k); });
F.action("fmhelp",function(){ F.closeModal(); F.actions.help(); });   /* sonst öffnet sich die Hilfe hinter dem Fenster */
function scanInput(cls,label){ return '<label class="'+cls+'">'+ic("cam")+(label?'<span>'+label+'</span>':'')+'<input type="file" class="fsd-scan" accept="image/*,application/pdf" capture="environment" multiple hidden></label>'; }
F.listen("change",".fsd-scan",function(el){ var fs=el.files; if(fs&&fs.length){ if(F.KI&&F.KI.scan) F.KI.scan(fs); else F.toast("Beleg-Scan ist gerade nicht verfügbar",true); } el.value=""; });
function mRow(act,title,sub,amt,right,cls){ return '<button type="button" class="fsm-row'+(cls?" "+cls:"")+'" data-act="'+act+'">'+(/^(fin:invd|sdvou|fin:od|sdinv)/.test(act)?kAv(title):'')+'<span class="fsm-l"><b title="'+esc(title||"")+'">'+esc(title||"—")+'</b><span>'+sub+'</span></span><span class="fsm-r"><b>'+amt+'</b>'+(right||"")+'</span></button>'; }
function mDash(){
  if(!sevOk()) return noSev();
  var sev=F.D.sev, ab=F.D.abgleich.totals, accs=(sev.accounts||[]).filter(function(a){ return Math.abs(+a.balance||0)>0.004||/george|erste|kochdu|fs creative$|paypal|mollie/i.test(a.name||""); });
  var od=sev.invoices.filter(function(i){return i.overdue&&!i.cancelled;}), op=sev.invoices.filter(function(i){return i.open>0.005&&i.status!==100&&!i.cancelled&&i.type!=="SR";}), dr=sev.invoices.filter(function(i){return i.status===100&&!isPrintDraft(i);});   /* Druck-Entwürfe warten auf den Druckauftrag */
  var nt=function(l){ return l.reduce(function(a,i){ return a+(i.gross?i.open*i.net/i.gross:i.open); },0); };
  var fg=yearFig(), res=fg.tr-fg.te, mx=Math.max.apply(null,fg.rev.concat(fg.exp.map(function(v,k){ return v+fg.afa[k]; })).concat([1])), cm=new Date().getFullYear()===+fg.y?new Date().getMonth():11;
  var bars=fg.rev.map(function(v,k){ var e=fg.exp[k]+fg.afa[k]; return '<div class="fsm-bar'+(k>cm?" fut":"")+'" title="'+"JFMAMJJASOND"[k]+'"><i style="height:'+Math.round(v/mx*100)+'%"></i><u style="height:'+Math.round(e/mx*100)+'%"></u><span>'+"JFMAMJJASOND"[k]+'</span></div>'; }).join("");
  var rcN=F.reviewCount?F.reviewCount():0;
  /* „Braucht dich“ (neues Design 03.12.2026): dieselben Aufgaben wie bisher unter „Zu erledigen“, je Art eine Symbol-Kachel */
  var todo=[rcN?["review",rcN+(rcN===1?" Vorschlag":" Vorschläge")+" zur Prüfung","bestätigen oder ablehnen – nichts wird automatisch gebucht"]:null,dr.length?["inv:draft",dr.length+(dr.length===1?" Rechnungsentwurf":" Rechnungsentwürfe"),"noch nicht versendet"]:null,
     od.length?["inv:due",od.length+" Rechnungen überfällig",eur0(od.reduce(function(a,i){return a+i.open;},0))+" offen – erinnern oder mahnen"]:null,
     sev.unassigned?["open",sev.unassigned+" Bankumsätze zuordnen","Rechnung, Beleg oder privat"]:null,
     sev.vouchers&&sev.vouchers.drafts?["vou:draft",sev.vouchers.drafts+" Beleg-Entwürfe","prüfen & abschließen"]:null].filter(Boolean)
     .concat(extraTasks().filter(function(t){ return t[0]!=="review"; }));
  var P=(F.D&&F.D.platforms)||{}, c=function(v){ return eur0((+v||0)/100); }, plat=[];
  if(P.blitzdings&&P.blitzdings.revenue) plat.push(mRow("platgo:blitzdings","Blitzdings",((P.blitzdings.bookings||{}).upcomingCount||0)+" Buchungen kommend · offen "+c(P.blitzdings.revenue.openCents),c(P.blitzdings.revenue.paidCents),"<span class='fsm-s'>bezahlt</span>"));
  if(P.kochdu&&P.kochdu.totals){ var t=P.kochdu.totals; plat.push(mRow("platgo:kochdu","kochdu","Provisionen · bar offen "+c(t.barOpenCents),c((+t.onlineProvisionCents||0)+(+t.barProvisionCents||0)),"<span class='fsm-s'>gesamt</span>")); }
  if(P.kantineur&&P.kantineur.canteens) plat.push(mRow("platgo:kantineur","Kantineur",((P.kantineur.canteens.byStatus&&P.kantineur.canteens.byStatus.ACTIVE)||0)+" Kantinen aktiv",c(P.kantineur.mrrCents),"<span class='fsm-s'>pro Monat</span>"));
  var psm=F.prStats&&F.prStats(); if(!psm&&F.loadPrint&&!C.busy.pr){ C.busy.pr=1; F.loadPrint().then(function(r){ C.busy.pr=0; if(r&&F.current==="geld") F.render(); }); } if(psm) plat.push(mRow("platgo:druck","Druckshop",psm.n+" Bestellungen · Marge "+eur0(psm.margin),eur0(psm.gross),"<span class='fsm-s'>Umsatz</span>"));
  [["skikaiser","Skikaiser"]].forEach(function(g){ var d=F.D&&F.D[g[0]]; if(d&&d.configured) plat.push(mRow("platgo:"+g[0],g[1],((d.users||{}).total||(d.users||{}).gesamt||0)+" Spieler",c((d.totals||{}).proceedsCents),"<span class='fsm-s'>Erlöse</span>")); });
  return '<div class="fsm-quick">'+scanInput("fsm-q fsm-q1","Scannen")+'<button type="button" class="fsm-q" data-act="newinvoice">'+ic("inv")+'<span>Rechnung</span></button><button type="button" class="fsm-q" data-act="voucher">'+ic("vou")+'<span>Ausgabe</span></button></div>'+
    needsHtml(todo)+
    '<section class="fz-hero"><div class="fz-hh"><span>'+esc(fg.y)+' bis heute · netto</span><button type="button" class="fz-hl" data-act="fin:steuer">Steuern'+ic("right")+'</button></div>'+
      '<span class="fz-hk">Umsatz netto</span><b class="num fz-hb">'+(fg.ready?eur0(fg.tr):"…")+'</b><i class="fz-hs">brutto '+(fg.ready?eur0(fg.trG):"…")+'</i>'+
      '<div class="fz-h2c"><div><span>Ausgaben</span><b class="num">'+(fg.ready?eur0(fg.te):"…")+'</b><i>inkl. Abschreibung</i></div><div><span>Gewinn</span><b class="num">'+(fg.ready?eur0(res):"…")+'</b><i>vor Steuern</i></div></div>'+
      '<div class="fsm-bars">'+bars+'</div><div class="fsm-leg"><span><i class="g"></i>Umsatz</span><span><i class="r"></i>Ausgaben</span></div></section>'+
    '<div class="fsm-tiles">'+'<button type="button" class="fsm-tile" data-act="fin:inv:open"><span>Offen (netto)</span><b class="num">'+eur0(nt(op))+'</b><i>'+op.length+' Rechnungen</i></button>'+
      '<button type="button" class="fsm-tile'+(od.length?" bad":"")+'" data-act="fin:inv:due"><span>Überfällig (netto)</span><b class="num">'+eur0(nt(od))+'</b><i>'+od.length+' Rechnungen</i></button></div>'+
    '<section class="fsm-card"><h3>Konten</h3>'+accs.map(function(a){ return mRow("fin:bank:"+esc(a.id),a.name,"","<span class='"+((+a.balance||0)<0?"bad-t":"")+"'>"+eur(+a.balance||0)+"</span>",""); }).join("")+'</section>'+
    (plat.length?'<section class="fsm-card"><h3>Plattformen '+esc(fg.y)+'</h3>'+plat.join("")+'</section>':'')+
    '<section class="fsm-card"><h3>Letzte Rechnungen</h3>'+sev.invoices.slice().sort(function(a,b){return (+b.id||0)-(+a.id||0);}).slice(0,5).map(mInvRow).join("")+'<button type="button" class="fsm-more" data-act="fin:inv">Alle Rechnungen</button></section>';
}
function mInvRow(i){ return mRow("fin:invd:"+esc(i.id),i.contact,esc(i.nr||"Entwurf")+" · "+deShort(i.date)+" · "+relDue(i),eur(i.type==="SR"?-Math.abs(i.gross):i.gross),invPill(i)); }
/* Handy-Listen: Kennzahlen als Filter-Chips, große Suche, nach Monat gruppiert mit fixierten Monatsköpfen */
function mChips(list){ return '<div class="fsm-chips">'+list.filter(Boolean).map(function(c){ return c.act?'<button type="button" class="fsm-chip'+(c.on?" on":"")+(c.cls?" "+c.cls:"")+'" data-act="'+c.act+'"'+(c.on?' aria-pressed="true"':'')+'><span>'+esc(c.label)+'</span><b>'+c.val+'</b>'+(c.sub?'<i>'+c.sub+'</i>':'')+'</button>':'<div class="fsm-chip static'+(c.cls?" "+c.cls:"")+'"><span>'+esc(c.label)+'</span><b>'+c.val+'</b>'+(c.sub?'<i>'+c.sub+'</i>':'')+'</div>'; }).join("")+'</div>'; }
function mSearch(key,ph){ return '<label class="fsm-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'+search(key,ph)+'</label>'; }
function mMonth(d){ var m=String(d||"").match(/^(\d{4})-(\d{2})/); return m?m[1]+"-"+m[2]:""; }
function mMonthName(k){ return k?MNL[+k.slice(5,7)-1]+" "+k.slice(0,4):"Ohne Datum"; }
/* full = ganze gefilterte Liste (für Monatssummen), page = sichtbare Seite */
function mGrouped(full,page,dateOf,sumOf,rowFn,fmt){
  var sums={}, cnt={}; full.forEach(function(x){ var k=mMonth(dateOf(x)); sums[k]=(sums[k]||0)+sumOf(x); cnt[k]=(cnt[k]||0)+1; });
  var out="", cur=null;
  page.forEach(function(x){ var k=mMonth(dateOf(x)); if(k!==cur){ cur=k; out+='<div class="fsm-mh"><span>'+esc(mMonthName(k))+'</span><b>'+(fmt?fmt(sums[k]):eur0(sums[k]))+'</b></div>'; } out+=rowFn(x); });
  return out;
}
function mSum(l,f){ return l.reduce(function(a,x){ return a+(+f(x)||0); },0); }
function mInvRowL(i){ var sub=esc(i.nr||"Entwurf")+" · "+deShort(i.date)+(isPrintDraft(i)?" · wartet auf Druckauftrag":"")+(i.status===100||i.status===1000||i.cancelled||i.type==="SR"?"":" · "+relDue(i))+(isPart(i)?" · bezahlt "+eur(Math.abs(+i.gross||0)-i.open)+", offen "+eur(i.open):"");
  return mRow("fin:invd:"+esc(i.id),i.contact,sub,eur(i.type==="SR"?-Math.abs(i.gross):i.gross),invPill(i),"lx")+
    (F.D.sev.local&&F.overToAssign(i)?'<button type="button" class="fin-overl fsm-ovl" data-act="overpay:'+esc(i.id)+'" title="Woher kommt die Differenz? (Mahnspesen, Zinsen, Trinkgeld, weitere Rechnung, Guthaben)">Überzahlung <span class="money">'+eur(i.over)+'</span> – zuordnen</button>':''); }
function mInv(kind){
  if(!sevOk()) return noSev();
  var f=UI.fin.split(":")[1]||"all", q=(UI.fq_inv||"").toLowerCase(), per=30, pg=UI.fpg||0, pre="fin:"+(kind==="dun"?"dun":"inv")+":";
  var base=F.D.sev.invoices.filter(function(i){ return kind==="dun"?i.dunning>0:i.type!=="MA"; });
  var isOpen=function(i){ return i.open>0.005&&i.status!==100; }, F0={draft:function(i){return i.status===100;},open:isOpen,part:isPart,due:function(i){return !!i.overdue;},paid:isPaidInv,locked:function(i){return !!i.enshrined;}};
  var by=function(k){ return base.filter(F0[k]); }, od=by("due"), op=by("open"), dr=by("draft"), pd=by("paid"), pt=by("part");
  var list=base.filter(function(i){ if(F0[f]&&!F0[f](i)) return false; return !q||(i.nr+" "+i.contact+" "+i.header+" "+i.gross).toLowerCase().indexOf(q)>-1; })
    .sort(function(a,b){ return String(b.date||"").localeCompare(String(a.date||""))||((+b.id||0)-(+a.id||0)); });
  var tg=function(k){ return pre+(f===k?"all":k); };
  var chips=mChips([
    {label:"Offen",val:eur0(mSum(op,function(i){return i.open;})),sub:op.length+" Rechnung"+(op.length===1?"":"en"),act:tg("open"),on:f==="open"},
    {label:"Überfällig",val:eur0(mSum(od,function(i){return i.open;})),sub:od.length+" Rechnung"+(od.length===1?"":"en"),act:tg("due"),on:f==="due",cls:od.length?"bad":""},
    pt.length?{label:"Teilbezahlt",val:eur0(mSum(pt,function(i){return i.open;})),sub:pt.length+" Rechnung"+(pt.length===1?"":"en")+" · offen",act:tg("part"),on:f==="part"}:null,
    {label:"Entwürfe",val:String(dr.length),sub:eur0(mSum(dr,function(i){return i.gross;})),act:tg("draft"),on:f==="draft"},
    {label:"Bezahlt",val:String(pd.length),sub:eur0(mSum(pd,function(i){return i.gross;})),act:tg("paid"),on:f==="paid"},
    {label:"Alle",val:String(base.length),sub:"Rechnungen",act:pre+"all",on:f==="all"}]);
  var rows=mGrouped(list,list.slice(pg*per,(pg+1)*per),function(i){return i.date;},function(i){ return i.type==="SR"?-Math.abs(i.gross):i.gross; },mInvRowL);
  /* „Rechnung schreiben“ steht neben der Suche statt schwebend – der runde Knopf lag auf den Beträgen (Simon 28.12.2026) */
  return (kind==="dun"?'<div class="fsm-wide">'+remDraftsCard()+dunCard()+'</div>':'')+chips+'<div class="fsm-filt fsm-new">'+mSearch("inv","Rechnung, Kunde, Betrag …")+'<button type="button" class="btn primary icon" data-act="newinvoice" aria-label="Rechnung schreiben">'+ic("plus")+'</button></div>'+
    '<section class="fsm-card flush fsm-list">'+(rows||fzEmpty('Keine Rechnungen'+(f!=="all"||q?" in dieser Ansicht":"")+'.',"inv"))+pager(list.length,per)+'</section>';
}
function mInvDetail(id){
  var d=DET[id]; if(!d){ pageInvDetail(id); return '<p class="fsm-empty">Lade Rechnung …</p>'; }
  if(!d.ok) return '<div class="fsm-dh"><button type="button" class="fsd-back" data-act="fin:inv" aria-label="Zurück">'+ic("back")+'</button><b>Rechnung</b></div><div class="notice">Diese Rechnung wurde nicht gefunden.</div>';
  var st=d.status, i0=(F.D.sev.invoices||[]).find(function(x){return x.id===id;})||{}, draft=st===100, open=st===200||st===750, ix=Object.assign({},i0,{status:st,due:d.due||i0.due});
  var kind=d.type==="MA"?"Mahnung":d.type==="SR"?"Stornorechnung":"Rechnung", canc=!!(i0.cancelled||d.cancelled), pr=isPrintDraft(ix);
  ix.cancelled=canc; ix.type=d.type;
  /* Hauptaktionen (groß, untereinander), weitere Aktionen, Gefährliches zuletzt – gleiche Regeln wie am Desktop (moreActs) */
  /* Nur die großen Knöpfe stehen hier; alles Weitere kommt aus moreActs – so gilt am Handy und am Mac immer dieselbe Liste (Simon 21.12.2026) */
  var b=[];
  if(draft) b.push(pr&&i0.printId?["prord","Druckauftrag öffnen",ic("printer"),i0.printId]:["sdsend","Per E-Mail senden",ic("mail")]);
  if(open){ b.push(["book","Zahlungseingang erfassen",ic("cash")]); b.push(["sdsend","Per E-Mail senden",ic("mail")]); if(d.type==="RE"||d.type==="AR") b.push(["sdremq","Mahnen",ic("mail")]); }
  if(st===1000) b.push(["sdsend","Per E-Mail senden",ic("mail")]);
  var SHORT={sdremind:"Mahnung mit Gebühr/Frist wählen",fincn:"Gutschrift",finwkr:"Wiederkehrend",finwo:"Ausbuchen (uneinbringlich)"}, rest=moreActs(id,d,Object.assign({},i0,{type:d.type})).filter(function(a){ return !b.some(function(y){ return y[0]===a[1]; }); }).map(function(a){ return [a[1],SHORT[a[1]]||a[0],a[2]]; });
  var s=rest.filter(function(a){ return !a[2]; }).map(function(a){ return a.slice(0,2); }), x=rest.filter(function(a){ return a[2]; }).map(function(a){ return a.slice(0,2); });
  var pdf='/admin/api/sevdesk/pdf?id='+encodeURIComponent(id);
  var ids=(F.D.sev.invoices||[]).map(function(y){return y.id;}), k=ids.indexOf(id), prev=k>0?ids[k-1]:"", next=k>-1&&k<ids.length-1?ids[k+1]:"";
  var row=function(a,v){ return '<div><dt>'+a+'</dt><dd>'+v+'</dd></div>'; };
  /* Verlauf aus den Rechnungsdaten (+ Bankzahlungen, falls die Umsätze schon geladen sind) */
  var hist=[];
  if(d.date) hist.push([d.date,draft?"Entwurf erstellt":kind+" erstellt",""]);
  if(d.sent) hist.push([d.sendDate,"Versendet"+(d.sendType?" als "+({VM:"E-Mail",VPR:"Druck",VP:"Post",VPDF:"PDF"}[d.sendType]||d.sendType):""),""]);
  if(d.dunningLevel>0||i0.lastDun){ var _m=i0.lastDun||{}, _lv=Math.max(d.dunningLevel||0,_m.level||0); hist.push([_m.date||d.reminderDeadline||"",(DUN_N[Math.min(3,_lv)-1]||"Mahnstufe "+_lv)+(_m.date?" versendet"+(_m.nr?" ("+_m.nr+")":""):"")+(d.reminderDeadline?" · Frist "+de(d.reminderDeadline):""),""]); }
  if(d.mpaid) hist.push([String(d.mpaid.at||"").slice(0,10),"Über Zahlungslink bei Mollie bezahlt – Auszahlung offen, wird beim Mollie-Abruf verbucht",eur(d.mpaid.amount)]);
  var pays=[]; if(C.tx&&C.tx.ok) (C.tx.transactions||[]).forEach(function(t){ (t.links||[]).forEach(function(l){ if(l.type==="Invoice"&&l.id===id) pays.push([t.date,"Zahlung "+(t.name||""),eur(l.amount||t.amount)]); }); });
  hist=hist.concat(pays);
  if(canc) hist.push(["","Storniert"+((i0.stornoNr||d.stornoNr)?" ("+(i0.stornoNr||d.stornoNr)+")":""),""]);
  else if(!pays.length&&d.paid>0.005) hist.push([d.payDate||"",st===1000?"Bezahlt":"Teilzahlung",eur(d.paid)]);
  else if(d.payDate&&st===1000&&!pays.length) hist.push([d.payDate,"Bezahlt",""]);
  if(d.enshrined) hist.push([d.sendDate||d.date,"Festgeschrieben",""]);
  hist.sort(function(a,c){ return (!a[0])-(!c[0])||String(a[0]).localeCompare(String(c[0])); });
  var btn=function(a,cls){ return '<button type="button" class="btn'+(cls?" "+cls:"")+'" data-act="'+a[0]+':'+esc(a[3]||id)+'">'+(a[2]||"")+esc(a[1])+'</button>'; };
  return '<div class="fsm-dh"><button type="button" class="fsd-back" data-act="fin:inv" aria-label="Zurück">'+ic("back")+'</button><b>'+esc(kind)+' '+esc(d.nr||"(Entwurf)")+'</b><span class="sp"></span>'+
      '<button type="button" class="fsm-hbtn"'+(prev?' data-act="fin:invd:'+esc(prev)+'"':' disabled')+' aria-label="Vorherige">'+ic("left")+'</button><button type="button" class="fsm-hbtn"'+(next?' data-act="fin:invd:'+esc(next)+'"':' disabled')+' aria-label="Nächste">'+ic("right")+'</button></div>'+
    '<section class="fsm-card fsm-ihead"><div class="fsm-top"><div><b>'+esc(d.contact.name||"—")+'</b><span>'+esc(d.nr||"Entwurf")+' · '+de(d.date)+'</span></div>'+invPill(ix)+'</div>'+
      '<div class="fsm-amt">'+eur(d.gross)+'</div><div class="fsm-sub">netto '+eur(d.net)+' · USt '+eur(d.tax)+'</div>'+overHtml(id,d,i0,true)+
      (pr?'<div class="notice" style="margin-top:10px">Wird beim Bestellen bei Print.com automatisch fertiggestellt und gesendet'+(i0.printNr?' (Druckauftrag '+esc(i0.printNr)+')':'')+'.</div>':'')+
      '<div class="fsm-ikv">'+(open?'<div><span>Offen</span><b>'+eur(d.open)+'</b></div>':'')+'<div><span>'+(st===1000?"Bezahlt am":"Fällig")+'</span><b>'+(st===1000?(de(d.payDate)||"—"):(d.due?de(d.due):"—"))+'</b>'+(st!==1000&&!draft?'<i>'+relDue(ix)+'</i>':'')+'</div></div></section>'+
    '<div class="fsm-acts1">'+b.map(function(a,n){ return btn(a,n===0?"primary":""); }).join("")+'<a class="btn" href="'+pdf+'" target="_blank" rel="noopener"'+F.docAttrs(pdf,kind+" "+(d.nr||"Entwurf"))+'>'+ic("vou")+'PDF ansehen</a></div>'+
    '<div class="fsm-acts">'+s.map(function(a){ return btn(a); }).join("")+'<button type="button" class="btn" data-act="fdl:'+esc(id)+'">'+ic("dl")+'Herunterladen</button>'+x.map(function(a){ return btn(a,"fsm-danger"); }).join("")+'</div>'+
    '<section class="fsm-card"><h3>Positionen</h3>'+((d.positions||[]).map(function(p){ return '<div class="fsm-pos"><span>'+esc(p.name)+(p.qty!==1?' <i>× '+esc(String(p.qty).replace(".",","))+'</i>':'')+(p.text?'<small>'+esc(p.text)+'</small>':'')+'</span><b>'+eur(p.sumGross)+'</b></div>'; }).join("")||'<p class="fsm-empty">Keine Positionen.</p>')+
      '<div class="fsm-pos tot"><span>Gesamt brutto</span><b>'+eur(d.gross)+'</b></div></section>'+
    (hist.length?'<section class="fsm-card"><h3>Zahlungen &amp; Verlauf</h3><ol class="fsm-hist">'+hist.map(function(h){ return '<li><span>'+(h[0]?deShort(h[0]):"")+'</span><b>'+esc(h[1])+'</b>'+(h[2]?'<i>'+h[2]+'</i>':'')+'</li>'; }).join("")+'</ol></section>':'')+
    '<section class="fsm-card"><h3>Rechnungsdetails</h3><dl class="fsd-rows" style="margin:0">'+row("Zahlungsziel",d.due?de(d.due)+(d.timeToPay!=null&&d.timeToPay!==""?' ('+d.timeToPay+' Tage)':''):'—')+row("Leistungsdatum",(de(d.delivery)||"—")+(d.deliveryUntil?' – '+de(d.deliveryUntil):''))+row("Versendet am",d.sent?de(d.sendDate):'—')+row("Festgeschrieben",d.enshrined?'ja':'nein')+(d.payDate&&!canc?row("Bezahlt am",de(d.payDate)):'')+(canc?row("Storniert",stornoHtml(id,i0,d)):'')+(d.emails&&d.emails[0]?row("E-Mail",esc(d.emails[0].value)):'')+'</dl></section>'+
    payCard(id,d,true,canc)+invLinksCard(id,d,i0,true);
}
function mVou(){
  var y=String(F.D.year); vouLoad(); var vd=C.vou[y];
  var top='<section class="fsm-scan slim">'+scanInput("fsm-scanbtn","Beleg scannen")+'<button type="button" class="btn" data-act="kiupload">'+ic("up")+'Datei</button></section>';
  if(!vd) return top+'<p class="fsm-empty">Lade Belege …</p>';
  if(!vd.ok) return top+noSev();
  var f=UI.fin.split(":")[1]||"all", cat=UI.fvcat||"", q=(UI.fq_vou||"").toLowerCase(), per=30, pg=UI.fpg||0, cats={}, all=vd.vouchers;
  all.forEach(function(v){ var c=v.category||"Ohne Kategorie"; cats[c]=(cats[c]||0)+1; });
  var F0={draft:function(v){return v.status===50;},open:function(v){return v.open>0.005;},paid:function(v){return v.status===1000;},nodoc:function(v){return noDocV(v);}};
  var list=all.filter(function(v){ if(cat&&(v.category||"Ohne Kategorie")!==cat) return false; if(F0[f]&&!F0[f](v)) return false; return !q||(v.supplier+" "+v.desc+" "+v.category+" "+v.gross).toLowerCase().indexOf(q)>-1; })
    .sort(function(a,b){ return (!!a.date)-(!!b.date)||String(b.date||"").localeCompare(String(a.date||""))||((+b.id||0)-(+a.id||0)); });
  var vp=function(v){ if(v.status===50) return pill("draft","Entwurf"); if(v.status===1000) return pill("paid","Bezahlt"); if(v.open>0.005){ var due=v.dueDate||""; return due&&due<F.D.today?pill("due","Fällig"):pill("open","Offen"); } return pill("grey",v.statusLabel); };
  var sg=function(v){ return (v.cd==="D"?1:-1)*v.gross; };
  var dr=all.filter(F0.draft), op=all.filter(F0.open), nd=all.filter(F0.nodoc), tg=function(k){ return "fin:vou:"+(f===k?"all":k); };
  var mk=String(F.D.today||"").slice(0,7), thisY=mk.slice(0,4)===y, ex=all.filter(function(v){ return v.cd!=="D"&&v.status!==50&&(thisY?mMonth(v.date)===mk:true); });
  var chips=mChips([
    {label:"Entwürfe",val:String(dr.length),sub:"prüfen & abschließen",act:tg("draft"),on:f==="draft",cls:dr.length?"warn":""},
    {label:"Offen",val:eur0(mSum(op,function(v){return v.open;})),sub:op.length+" Beleg"+(op.length===1?"":"e"),act:tg("open"),on:f==="open"},
    {label:"Ohne Datei",val:String(nd.length),sub:"Beleg fehlt",act:tg("nodoc"),on:f==="nodoc"},
    {label:"Ausgaben "+(thisY?MNL[+mk.slice(5,7)-1]:y),val:eur0(mSum(ex,function(v){return v.gross;})),sub:ex.length+" Beleg"+(ex.length===1?"":"e")},
    {label:"Alle",val:String(all.length),sub:"Belege "+y,act:"fin:vou:all",on:f==="all"}]);
  var row=function(v){ return mRow("sdvou:"+esc(v.id),v.supplier,esc(v.category||"ohne Kategorie")+" · "+(v.date?deShort(v.date):"ohne Datum")+(v.hasDoc?"":' · <span class="fsm-warn">ohne Datei</span>'),(v.cd==="D"?"":"-")+eur(v.gross),vp(v),"lx"); };
  var feeH=feeNote(all);
  return top+feeH+chips+
    '<div class="fsm-filt">'+mSearch("vou","Lieferant, Betrag …")+'<select class="f" data-fvsel="1" aria-label="Kategorie"><option value="">Alle Kategorien</option>'+Object.keys(cats).sort().map(function(k){ return '<option'+(k===cat?" selected":"")+' value="'+esc(k)+'">'+esc(k)+' ('+cats[k]+')</option>'; }).join("")+'</select></div>'+
    (f==="nodoc"?'<section class="fsm-card">'+mdocPanel(q)+'</section>':'<section class="fsm-card flush fsm-list">'+(mGrouped(list,list.slice(pg*per,(pg+1)*per),function(v){return v.date;},sg,row,function(s){ return (s>0?"+":"")+eur0(s); })||fzEmpty('Keine Belege'+(f!=="all"||q||cat?" in dieser Ansicht":"")+'.',"vou"))+pager(list.length,per)+'</section>');   /* Scannen steht oben – der zusätzliche runde Knopf verdeckte Beträge */
}
F.action("ffeecat",function(v){ var ids=String(v).split(",").filter(Boolean); if(!ids.length) return; F.toast("Ordne "+ids.length+" Beleg"+(ids.length===1?"":"e")+" zu …");
  var ok=0, bad=0; ids.reduce(function(p,id){ return p.then(function(){ return F.api("/admin/api/sev/voucher-op",{body:{op:"feecat",id:id,confirm:true}}).then(function(j){ if(j&&j.ok) ok++; else bad++; }).catch(function(){ bad++; }); }); },Promise.resolve()).then(function(){ F.toast(ok+" Zahlungsgebühr"+(ok===1?"":"en")+" auf „Kontoführung / Kartengebühren“ gesetzt"+(bad?" · "+bad+" nicht möglich":""),!!bad); C.vou[String(F.D.year)]=null; vouLoad(); F.render(); }); });
F.listen("change","[data-fvsel]",function(el){ UI.fvcat=el.value; UI.fpg=0; F.render(); });
/* Handy: Konten aktualisieren (Wunsch Simon 31.10.2026) – George/Mollie/PayPal abrufen, Kontoauszug importieren, Freigabe & Saldo-Abgleich */
function mSync(){
  if(!MO&&!C.busy.mo){ C.busy.mo=1; F.api("/admin/api/fin/mollie?year="+F.D.year).then(function(j){ C.busy.mo=0; MO=j||{ok:false}; F.render(); }); }
  if(!PP&&!C.busy.pp){ C.busy.pp=1; F.api("/admin/api/fin/paypal").then(function(j){ C.busy.pp=0; PP=j||{ok:false}; F.render(); }); }
  if(!EB&&!C.busy.eb){ C.busy.eb=1; F.api("/admin/api/fin/ebank").then(function(j){ C.busy.eb=0; EB=j||{ok:false}; F.render(); }); }
  var ss=(EB&&EB.sessions)||[], b=[], info=[], accs="", note="";
  ss.forEach(function(x){ var d=x.validUntil?Math.round((Date.parse(x.validUntil)-Date.now())/864e5):null;
    info.push(x.bank+(d!=null?(d>0?" · Freigabe noch "+d+" Tage":" · Freigabe abgelaufen"):""));
    note+=ebNote(x); if(ebRenew(x)) b.unshift('<button type="button" class="btn primary" data-act="febconnect">'+ic("sync")+'Freigabe erneuern</button>');
    accs+=x.accounts.map(function(a){ var df=a.diff; return '<div class="fsm-sacc"><span>'+esc(a.name)+'</span><b class="num">'+(a.balance!=null?eur(a.balance):"—")+'</b>'+
      (df==null?'<span class="fsd-pill grey">offen</span>':Math.abs(df)<0.02?'<span class="fsd-pill paid">stimmt</span>':'<span class="fsd-pill due">'+eur(df)+'</span>')+'</div>'; }).join(""); });
  if(EB&&EB.at) info.push("zuletzt "+de(EB.at.slice(0,10))+" "+EB.at.slice(11,16));
  if(ss.length) b.push('<button type="button" class="btn'+(b.length?'':' primary')+'" data-act="febsync">'+ic("sync")+'George abrufen</button>');
  else if(EB&&EB.ok&&EB.configured) b.push('<button type="button" class="btn primary" data-act="febconnect">George verbinden</button>');
  if(MO&&MO.configured) b.push('<button type="button" class="btn" data-act="fmollie">'+ic("sync")+'Mollie</button>');
  if(PP&&PP.configured) b.push('<button type="button" class="btn" data-act="fpaypal">'+ic("sync")+'PayPal</button>');
  b.push('<button type="button" class="btn" data-act="sdbkimp">'+ic("up")+'Auszug importieren</button>');
  b.unshift(allSyncBtn());
  return '<section class="fsm-card fsm-sync"><div class="fsm-st"><b>Konten aktualisieren</b>'+(info.length?'<span class="muted">'+esc(info.join(" · "))+'</span>':'')+'</div>'+
    (accs?'<div class="fsm-saccs">'+accs+'</div>':'')+'<div class="fsm-sb">'+b.join("")+'</div>'+note+(EB&&EB.error?'<div class="notice">'+esc(EB.error)+'</div>':'')+'</section>';
}
function mBank(mode){
  if(!C.tx){ txLoad(); return '<p class="fsm-empty">Lade Bankumsätze …</p>'; }
  if(!C.tx.ok) return noSev();
  var acc=UI.fin.split(":")[1]||"all", q=(UI.fq_tx||"").toLowerCase(), per=40, pg=UI.fpg||0, accs=C.tx.accounts||[], all=C.tx.transactions||[], an={};
  accs.forEach(function(a){ an[a.id]=a.name; });
  var list=all.filter(function(t){ if(noTransit()&&(t.transit||t.refund||t.settled||t.passthrough||t.correction)) return false; if(t.mollie==="application-fee") return false; if(acc!=="all"&&t.accountId!==acc) return false; if(mode==="open"&&t.status!==100) return false; return !q||(t.name+" "+t.purpose+" "+t.amount).toLowerCase().indexOf(q)>-1; });
  var spotSrc=list; list=txApply(list);
  var nOpen=all.filter(function(t){ return t.status===100&&(acc==="all"||t.accountId===acc); }).length, cur=mode==="open"?"open":"bank";
  var used={}; all.forEach(function(t){ used[t.accountId]=1; });
  var chips=[{label:nOpen?"Zuzuordnen":"Alles zugeordnet",val:String(nOpen),sub:mode==="open"?"Alle zeigen":"offen zuordnen",act:"fin:"+(mode==="open"?"bank":"open")+":"+acc,on:mode==="open",cls:nOpen?"warn":""}];
  var stp=function(t){ if(t.refund) return '<span title="'+esc(t.refund)+'">'+pill("grey","Doppelzahlung")+'</span>'; if(t.transit) return pill("grey","Geldtransit"); if(t.settled) return '<span title="'+esc(t.settled)+'">'+pill("grey","Erledigt")+'</span>'; if(t.correction) return '<span title="'+esc(t.correction)+'">'+pill("grey","Korrektur")+'</span>'; if(t.passthrough) return '<span title="Durchlaufend für '+esc(t.passthrough)+'">'+pill("grey","Fremdgeld")+'</span>'; return t.status===100?pill("open","Offen"):t.status===300?pill("grey","Privat"):"";};
  txSugEnsure();
  /* gleiche Zeilen wie am Desktop (neuer Look, Simon 07.11.2026); offene Umsätze: Antippen öffnet die Zuordnung */
  var row=function(t){ var id=esc(t.id);
    var lk=t.links.map(function(l){ return l.type==="Invoice"?'<button type="button" class="kl-chip" data-act="fin:invd:'+esc(l.id)+'">'+ic("inv")+esc(l.credit?(l.nr||"Guthaben"):(l.nr||"Rechnung"))+'</button>':'<button type="button" class="kl-chip" data-act="sdvou:'+esc(l.id)+'">'+ic("vou")+'Beleg</button>'; }).join("");
    var act=t.status===100?'<button type="button" class="btn sm primary" data-act="ftxassign:'+id+'">'+ic("link")+'Zuordnen</button><button type="button" class="btn sm" data-act="ftxpriv:'+id+'" title="'+(t.amount<0?"Privatentnahme":"Privateinlage")+' – kein Betriebsumsatz">Privat</button><button type="button" class="btn sm" data-act="ftxtransit:'+id+'">Geldtransit</button>'
      :t.links.length?lk+txUndo(t,true):t.refund?txUndo(t,true):t.status===300?'<button type="button" class="btn sm" data-act="ftxunpriv:'+id+'">Privat aufheben</button>':t.transit?'<button type="button" class="btn sm" data-act="ftxuntransit:'+id+'">Geldtransit aufheben</button>':'';
    return '<div class="kl-r'+(t.status===100?" open":"")+'">'+txAv(t)+'<div class="kl-m"><b>'+esc(txName(t))+'</b><span title="'+esc(t.purpose)+'">'+esc(txPurpose(t))+'</span>'+txSug(t)+'</div>'+
      '<div class="kl-c">'+(acc==="all"&&an[t.accountId]?'<span class="kl-acc">'+esc(an[t.accountId])+'</span>':'')+stp(t)+'</div>'+
      '<div class="kl-a"><b class="num '+(t.amount<0?"":"ok-t")+'">'+(t.amount>0?"+ ":"")+eur(t.amount)+'</b><small>'+deShort(t.date)+'</small></div><div class="kl-x">'+act+'</div></div>'; };
  var page=list.slice(pg*per,(pg+1)*per), dsum=txDaySums(list), lastDay=null, grouped=/^(date|old)$/.test(txF().s)?page.map(function(t){ var h=t.date!==lastDay?'<div class="kl-day"><span>'+esc(txDay(t.date))+'</span><b class="'+((dsum[t.date||""]||0)<0?"bad-t":"ok-t")+'">'+((dsum[t.date||""]||0)>0?"+":"")+eur(dsum[t.date||""]||0)+'</b></div>':''; lastDay=t.date; return h+row(t); }).join(""):page.map(row).join("");
  return kontenCards(accs,acc,cur,true,used)+mChips(chips)+txSpot(spotSrc,true)+(mode==="bank"?mSync():'')+
    '<div class="fsm-filt fsm-filt3">'+mSearch("tx","Name, Zweck, Betrag …")+'<div class="fsm-fb">'+transitBtn(true)+'<button type="button" class="btn" data-act="bankrules">'+ic("rules")+'Regeln</button></div></div>'+txFilterBar(true)+
    '<section class="fsm-card flush fsm-list"><div class="kl m">'+(grouped||(mode==="open"?fzEmpty("Alles zugeordnet – nichts offen."):fzEmpty("Keine Umsätze.","bank")))+'</div>'+pager(list.length,per)+'</section>';
}
function mobile(){
  var p=UI.fin.split(":")[0], id=UI.fin.split(":")[1], body;
  if(p==="dash") body=mDash(); else if(p==="review"){ wrapReview(); body=(F.reviewPage?F.reviewPage(true):'')+autoCard(true); } else if(p==="inv") body=mInv("inv"); else if(p==="dun") body=mInv("dun"); else if(p==="invd") body=mInvDetail(id);
  else if(p==="vou") body=mVou(); else if(p==="bank") body=mBank("bank"); else if(p==="open") body=mBank("open");
  else body='<div class="fsm-wide">'+content()+'</div>';
  return '<div class="fsd fsm">'+(p==="invd"?"":'<div class="fsm-head"><h1>Finanzen</h1><button type="button" class="fsm-hbtn" data-act="help" aria-label="Hilfe">'+ic("help")+'</button></div>'+mNav())+'<div class="fsm-body">'+body+'</div></div>';
}
var gv=F.views.find(function(x){return x.id==="geld";});
if(gv){
  F._geldOrig=gv.render;
  // alte Sprungziele (F.UI.geldTab aus Heute, Suche, Steuer-Hinweisen …) auf die neuen Seiten abbilden
  var GT={rechnungen:"inv",bank:"open",belege:"vou",stamm:"ct",uva:"uva",u1:"u1",jab:"jab",prognose:"prognose",umstieg:"umstieg",steuer:"fa"};
  gv.render=function(){
    if(UI.geldTab&&/^(uva|u1|jab|prognose|steuer|anlagen)$/.test(UI.geldTab)&&F.actions.fatab){ var gt=UI.geldTab; UI.geldTab="__z"; setTimeout(function(){ F.actions.fatab(gt==="steuer"?"start":gt); },0); }
    if(UI.geldTab&&UI.geldTab!=="__z"){ var m=GT[UI.geldTab]; if(m){ UI.fin=m+(m==="inv"&&UI.rgF&&UI.rgF!=="todo"&&UI.rgF!=="all"?":"+({open:"open",overdue:"due",draft:"draft"}[UI.rgF]||"all"):""); } UI.geldTab="__z"; }
    if(window.innerWidth<=900) return mobile();
    if(duo()) return '<div class="fsd fsd-duo">'+duoNav()+'<div class="fsd-main">'+content()+'</div></div>';
    return '<div class="fsd">'+sidebar()+'<div class="fsd-main">'+content()+'</div></div>';
  };
}
/* nach Aktionen Detail neu laden */
var _load=F.load; F.load=function(force){ if(force){ DET={}; C.tx=null; C.cn=null; C.vou={}; KB=null; WK=null; DN=null; } return _load.apply(this,arguments); };

/* Aussehen der Finanzen – folgt dem Look „Montafon Night/Day“ (Farben aus den globalen Variablen, hell und dunkel) */
F.css('.dn-row{display:flex;gap:12px;justify-content:space-between;align-items:center;border-top:1px solid var(--sd-line,var(--line));padding:10px 0;flex-wrap:wrap}.dn-row>div{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 260px}.dn-row span{font-size:13px;color:var(--sd-ink2,var(--ink-2))}.dn-acts{display:flex;gap:6px;flex-wrap:wrap}'+
'.dn-set{margin-top:10px}.dn-set summary{cursor:pointer;font-weight:600;font-size:13.5px}.dn-t{width:100%;border-collapse:collapse}.dn-t th{font-size:12px;text-align:left;color:var(--sd-ink2,var(--ink-2));font-weight:600}.dn-t td{padding:4px 6px 4px 0;vertical-align:top}.dn-t .f{width:100%;min-width:60px}.fsm-wide .dn-t{font-size:12.5px}');
F.css(
'main:has(>.view-geld .fsd),main:has(.fsd){padding:0!important;max-width:none!important}'+
'.view-geld:has(.fsd){max-width:none;padding:0;margin:0}.view-geld:has(.fsd:not(.fsm)){container:fsdw/inline-size}'+
'.fsd{--sd-ink:var(--ink);--sd-ink2:var(--ink-2);--sd-mut:var(--ink-3);--sd-mut2:var(--ink-3);--sd-line:var(--line);--sd-line2:var(--line-2);--sd-navy:var(--glow);--sd-coral:var(--glow);--sd-hov:var(--hover,var(--sunk));--sd-bg:var(--ground);--sd-side:var(--ground);--sd-red:var(--bad);'+
  '--sd-pri:var(--btn-pri,var(--glow));--sd-pri-ink:var(--btn-pri-ink,var(--on-glow));--sd-tip:var(--ground);--sd-btn:var(--panel);--sd-field:var(--field,var(--panel));--sd-solid:var(--panel-solid,var(--panel));--sd-mh:var(--sunk);--sd-strip:var(--ground);'+
  'font-family:var(--f-body);font-size:14px;color:var(--sd-ink);display:grid;grid-template-columns:243px minmax(0,1fr);min-height:calc(100vh - var(--top-h,72px));background:var(--sd-bg);-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}'+
'.fsd *{font-family:inherit}'+
'.fsd-nav{background:var(--sd-side);border-right:1px solid var(--sd-line);padding:14px 16px;display:flex;flex-direction:column;gap:2px;position:sticky;top:var(--top-h,72px);height:calc(100vh - var(--top-h,72px));overflow-y:auto}'+
'.fsd-search{display:flex;align-items:center;gap:8px;background:var(--sunk);border-radius:8px;height:34px;padding:0 10px;margin:0 0 12px;border:0;color:var(--sd-ink2);font-size:14px;cursor:pointer;text-align:left}'+
'.fsd-search svg{width:16px;height:16px}.fsd-search kbd{margin-left:auto;font:inherit;font-size:11px;color:var(--sd-mut)}'+
'.fsd-i{display:flex;align-items:center;gap:12px;border:0;background:none;border-radius:8px;padding:8px;font-size:14px;font-weight:500;color:var(--sd-ink2);text-align:left;cursor:pointer;line-height:20px}'+
'.fsd-i svg{width:18px;height:18px;flex:none;stroke-width:1.6}'+
'.fsd-i:hover{background:var(--sd-hov)}.fsd-i.on{color:var(--sd-ink);font-weight:600}.fsd-i.on svg{color:var(--sd-ink);stroke-width:2.2}.fsd-i>span{min-width:0;flex:1;text-wrap:balance}'+
'.fsd-sub{display:grid;margin:0 0 4px 18px;padding-left:2px;border-left:2px solid var(--line-2)}'+
'.fsd-sub button{border:0;background:none;text-align:left;font-size:14px;font-weight:500;color:var(--sd-ink2);padding:5px 0 5px 18px;margin-left:-2px;border-left:2px solid transparent;cursor:pointer;line-height:18px}'+
'.fsd-sub button:hover{color:var(--sd-ink)}.fsd-sub button.on{color:var(--sd-ink);font-weight:600;border-left-color:var(--sd-navy)}'+
'.fsd-sep{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--sd-mut2);padding:16px 8px 6px;font-weight:500}'+
'.fsd-main{padding:22px 24px 48px;min-width:0;display:flex;flex-direction:column;gap:16px}'+
'.fsd-main.narrow{max-width:940px;margin:0 auto;width:100%}'+
'.fsd-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;min-height:44px}'+
'.fsd-head>div:first-child{min-width:0}.fsd-head h1{font-size:20px;font-weight:500;letter-spacing:-.3px;color:var(--ink);margin:0;text-wrap:balance}.fsd-head p{margin:2px 0 0;color:var(--sd-mut2);font-size:13px;text-wrap:pretty;max-width:80ch}'+
'.fsd-btns{display:flex;gap:8px;flex-wrap:wrap;align-items:center}'+
'body .fsd .btn,body .fsd .btn:not(.primary){height:40px;border-radius:8px;border:1px solid var(--sd-line2);background:var(--sd-btn);color:var(--sd-ink);font-size:14px;font-weight:400;padding:8px 12px;box-shadow:none;display:inline-flex;align-items:center;gap:6px;text-decoration:none}body .fsd .btn svg{width:16px;height:16px;flex:none}'+
'body .fsd .btn:hover{background:var(--sd-hov)}body .fsd .btn.primary,body[data-view] .fsd .btn.primary{background:var(--sd-pri)!important;border:1px solid transparent!important;color:var(--sd-pri-ink)!important;box-shadow:none!important;font-weight:500}body .fsd .btn.primary:hover{background:color-mix(in srgb,var(--sd-pri) 86%,var(--ink))!important}'+
'.fsd .btn.sm,body .fsd:not(.fsm) .btn.sm{height:30px;font-size:12.5px;font-weight:500;padding:4px 10px}'+
'.fsd-card{background:var(--panel);border:1px solid var(--sd-line);border-radius:12px;padding:16px 18px;min-width:0}'+
'.fsd-card.flush{padding:0;overflow:hidden}'+
'.fsd-ch{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:12px}.fsd-ch b{font-size:14px;font-weight:600}.fsd-ch .muted{font-size:12px;color:var(--sd-mut2)}'+
'.fsd-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;grid-auto-flow:dense}.fsd-grid .span2{grid-column:span 2}.fsd-grid>.fsd-card{min-height:250px}'+
'@container fsdw (min-width:1620px){.fsd-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}'+
'.fch-tgs{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 8px}.fch-tg{display:inline-flex;background:var(--sunk);border-radius:999px;padding:3px;gap:2px}.fch-tg button{border:0;background:none;font:inherit;font-size:12.5px;padding:5px 12px;border-radius:999px;color:var(--ink-2,inherit);cursor:pointer}.fch-tg button[aria-pressed=true]{background:var(--panel-solid,var(--panel));color:var(--ink);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12)}.fch-note{font-size:12px;margin:2px 0 0}'+
'.fsd-chart{width:100%;height:auto}.fch-svg{display:block;margin-top:4px}.fch-hit{fill:transparent;cursor:pointer}.fch-m:hover .fch-hit,.fch-m.on .fch-hit{fill:var(--line)}'+
'.fch-sum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:2px 0 10px}.fch-sum>div{display:grid;gap:2px}.fch-sum span{font-size:12px;color:var(--sd-mut2);display:flex;align-items:center;gap:6px}.fch-sum i,.fch-tip i{width:8px;height:8px;border-radius:50%;display:inline-block}.fch-sum b{font-size:16px;font-weight:600}'+
'.fch-tip{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;font-size:12.5px;background:var(--sd-tip);border:1px solid var(--sd-line);border-radius:8px;padding:7px 12px;min-height:34px}.fch-tip span{display:inline-flex;align-items:center;gap:6px;color:var(--sd-ink2)}.fch-tip>b{font-size:13px}'+
'@media (max-width:700px){.fch-sum{grid-template-columns:repeat(2,minmax(0,1fr))}}'+
'.fsd-chart{width:100%;height:auto}.fsd-leg{display:flex;gap:16px;font-size:12px;color:var(--sd-ink);margin-top:8px}.fsd-leg i,.fsd-dl i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}'+
'.fsd-dn{display:flex;flex-wrap:wrap;justify-content:center;gap:14px 18px;align-items:center}.fsd-donut{width:140px;height:140px;flex:none}.fsd-dn>.fsd-dl{flex:1 1 180px}'+
'.fsd-dl span{white-space:nowrap}.fsd-dl span>i{flex:none}.fsd-dl em{font-style:normal;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}'+
'.fsd-dl{display:grid;gap:7px;font-size:12px;color:var(--sd-ink2);min-width:0}.fsd-dl span{display:flex;align-items:center;gap:4px;min-width:0}.fsd-dl b{margin-left:auto;padding-left:8px;color:var(--sd-ink);font-weight:500;white-space:nowrap}'+
'.fsd-bar2{display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--sd-line);margin-top:10px}.fsd-bar2 i{display:block;height:100%}'+
'.fsd-big{font-size:20px;font-weight:600}.fsd-bigl{font-size:11px;color:var(--sd-mut2);margin:2px 0 10px;padding-bottom:10px;border-bottom:1px solid var(--sd-line)}'+
'.fsd-acc{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;border:0;background:none;padding:6px 0;font-size:13px;cursor:pointer;color:var(--sd-ink);text-align:left}.fsd-acc span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fsd-acc b{flex:none;white-space:nowrap}.fsd-acc:hover span{color:var(--glow)}.fsd-go{display:grid}.fsd-go svg{width:16px;height:16px}'+
'.fsd-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px;border-bottom:1px solid var(--sd-line)}'+
'.fsd-tabs{display:flex;gap:4px;flex-wrap:wrap}.fsd-tabs button{border:1px solid transparent;background:none;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:500;color:var(--sd-ink);cursor:pointer;line-height:16px}'+
'.fsd-tabs button:hover{background:var(--sd-hov)}.fsd-tabs button[aria-pressed="true"]{background:var(--sd-line)}.fsd-tabs .n{color:var(--sd-mut);font-weight:400}'+
'.fsd-q.f{height:32px;max-width:240px;border-radius:8px;border:1px solid var(--sd-line2);font-size:13px;padding:0 10px;background:var(--sd-field)}'+
'.fsd-t{width:100%;border-collapse:collapse}body .fsd .fsd-t th{background:var(--sunk)!important;color:var(--ink)!important;font-size:12px;text-transform:none;letter-spacing:0;color:var(--sd-ink);font-weight:500;padding:12px;border-bottom:1px solid var(--sd-line);text-align:left;white-space:nowrap;position:static}'+
'.fsd-t td{padding:8px 12px;height:48px;border-bottom:1px solid var(--sd-line);vertical-align:middle;font-size:14px;color:var(--sd-ink);background:transparent}.fsd-t td.m{color:var(--sd-ink2)}.fsd-t .sub{font-size:13px;color:var(--sd-mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:420px;margin-top:1px}'+
'.fsd-t .sub.sub2{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;line-height:1.35}.fsd-t .fsd-who{color:var(--sd-ink);font-weight:500;overflow-wrap:anywhere}.fsd-t td.r{white-space:nowrap}'+
'.fsd-t tr:last-child td{border-bottom:0}.fsd-t.sm td{padding:8px 0;height:auto;font-size:13px}.fsd-t .r{text-align:right}.fsd-t .nowrap{white-space:nowrap}'+
'.fsd-row{cursor:pointer}.fsd-row:hover td{background:var(--sd-hov)}'+
'.fsd-lock svg{width:13px;height:13px;vertical-align:-2px;margin-right:6px;color:var(--sd-mut)}'+
'.fsd-strike{text-decoration:line-through;color:var(--sd-mut)}.fsd-due{color:var(--sd-red)}'+
'.fsd-pill{display:inline-flex;align-items:center;gap:5px;border-radius:99px;padding:2px 8px;font-size:12px;font-weight:500;white-space:nowrap;line-height:20px;color:var(--sd-ink)}'+
'.fsd-pill:before{content:"";width:5px;height:5px;border-radius:50%;box-sizing:border-box}'+
'.fsd-pill.open{background:var(--warn-soft)}.fsd-pill.open:before{border:1.5px solid var(--warn);width:7px;height:7px}'+
'.fsd-pill.due{background:var(--bad-soft)}.fsd-pill.due:before{border:1.5px solid var(--sd-red);width:7px;height:7px}'+
'.fsd-pill.part{background:var(--glow-soft)}.fsd-pill.part:before{width:8px;height:8px;border:1.5px solid var(--info);background:linear-gradient(90deg,var(--info) 50%,transparent 50%)}'+
'.fsd-pill.paid{background:var(--ok-soft)}.fsd-pill.paid:before{background:var(--ok);width:6px;height:6px}'+
'.fsd-pill.draft{background:var(--glow-soft)}.fsd-pill.draft:before{background:var(--glow)}'+
'.fsd-pill.grey{background:var(--sunk);color:var(--sd-mut)}.fsd-pill.grey:before{display:none}'+
'.fsd-chip{display:inline-block;background:var(--sunk);border-radius:6px;padding:2px 8px;font-size:12px;color:var(--sd-ink2);max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}'+
'.fsd-ic{display:inline-flex;gap:10px;color:var(--sd-ink2)}.fsd-ic button,.fsd-ic a{border:0;background:none;padding:2px;cursor:pointer;color:inherit;display:grid}.fsd-ic svg{width:16px;height:16px}.fsd-ic button:hover,.fsd-ic a:hover{color:var(--sd-ink)}'+
'.fsd-pager{display:flex;justify-content:center;align-items:center;gap:18px;padding:14px;font-size:13px;color:var(--sd-ink);border-top:1px solid var(--sd-line)}.fsd-pager button{border:0;background:none;width:32px;height:32px;border-radius:8px;cursor:pointer;color:var(--sd-ink);display:grid;place-items:center}.fsd-pager button svg{width:18px;height:18px}.fsd-pager button:not(:disabled):hover{background:var(--sd-hov)}.fsd-pager button:disabled{opacity:.3;cursor:default}'+
'.fsd-vou{display:grid;grid-template-columns:200px minmax(0,1fr);gap:16px;align-items:start}'+
'.fsd-cats{padding:8px;display:grid;gap:2px;position:sticky;top:64px;max-height:calc(100vh - 90px);overflow-y:auto}'+
'.fsd-cat{display:grid;grid-template-columns:26px minmax(0,1fr);text-align:left;border:0;background:none;border-radius:8px;padding:9px 8px;cursor:pointer;color:var(--sd-ink)}.fsd-cat svg{width:18px;height:18px;color:var(--sd-mut);grid-row:span 2}'+
'.fsd-cat b{font-weight:400;font-size:14px;line-height:19px;overflow-wrap:anywhere}.fsd-cat span{font-size:13px;line-height:19px;color:var(--sd-ink2)}.fsd-cat:hover{background:var(--sd-hov)}.fsd-cat.on{background:var(--line)}'+
'.fsd .ok-t{color:var(--ok)}.fsd .bad-t{color:var(--bad)}'+
'.fsd-dhead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.fsd-dhead h1{font-size:20px;font-weight:500;letter-spacing:-.3px;margin:0 0 0 8px}.fsd-dhead .sp{flex:1}'+
'.fsd-back{width:30px;height:30px;border-radius:8px;border:0;background:var(--sunk);display:grid;place-items:center;cursor:pointer;color:var(--sd-ink)}.fsd-back svg{width:16px;height:16px}'+
'.fsd-detail{display:grid;grid-template-columns:minmax(0,1fr) 372px;gap:14px;align-items:start}'+
'.fsd-pdf{background:var(--sd-solid);border-radius:12px;overflow:hidden;padding:0}.fsd-pdf iframe{width:100%;height:calc(100vh - 150px);min-height:560px;border:0;display:block}'+
'.fsd-side{display:grid;gap:14px;position:sticky;top:64px}.fsd-side .fsd-card{padding:18px 20px}'+
'.fsd-nrbar{display:flex;align-items:center;justify-content:space-between}.fsd-nrbar b{font-size:18px;font-weight:500}.fsd-nrbar .fsd-ic svg{width:18px;height:18px}'+
'.fsd-cname{font-size:16px;font-weight:500;overflow-wrap:anywhere;text-wrap:balance}.fsd-cdate{font-size:13px;color:var(--sd-ink2);margin-top:4px}'+
'.fsd-amt{display:flex;justify-content:space-between;align-items:baseline;margin-top:44px}.fsd-amt span{color:var(--sd-ink2);font-size:13px}.fsd-amt span i{font-style:normal;color:var(--sd-mut)}.fsd-amt b{font-size:26px;font-weight:600;letter-spacing:-.5px}.fsd-amt b small{font-size:11px;font-weight:500;margin-left:3px}'+
'.fsd-rows{display:grid}.fsd-rows>div{display:flex;justify-content:space-between;gap:12px;padding:14px 0;border-bottom:1px solid var(--sd-line);font-size:13px}.fsd-rows>div:last-child{border-bottom:0}.fsd-rows dt{color:var(--sd-ink2);flex:none}.fsd-rows dd{margin:0;text-align:right;min-width:0;overflow-wrap:anywhere}.fsd-rows svg{width:12px;height:12px;vertical-align:-1px;margin-right:4px}'+
'.fsd-ctitle{font-size:17px;font-weight:500;margin-bottom:4px}'+
'.fsd .notice,.fsd .sd-empty{font-size:14px}'+
'.fsm{display:block;min-height:calc(100vh - 60px);background:var(--sd-bg);margin:0;padding-bottom:110px;padding-top:env(safe-area-inset-top,0px)}'+
'.fsm::before{content:"";position:fixed;top:0;left:0;right:0;height:env(safe-area-inset-top,0px);background:var(--sd-strip);z-index:6}'+
'.fsm-head{padding:8px 16px 4px;display:flex;justify-content:space-between;align-items:center;gap:10px}.fsm-hbtn{width:44px;height:44px;flex:none;border-radius:50%;border:1px solid var(--line);background:var(--panel);display:grid;place-items:center;color:var(--ink)}.fsm-hbtn svg{width:20px;height:20px}'+
'.fsd-help{margin-top:auto}.fsd-help kbd{margin-left:auto;font:inherit;font-size:11px;color:var(--sd-mut);border:1px solid var(--sd-line2);border-radius:4px;padding:0 5px}'+
'.fsm-head h1{font-size:24px;font-weight:600;letter-spacing:-.4px;margin:0;color:var(--ink);text-wrap:balance}'+
'.fsm-nav{display:flex;gap:6px;overflow-x:auto;padding:6px 16px 10px;margin-bottom:12px;scrollbar-width:none;position:sticky;top:env(safe-area-inset-top,0px);z-index:5;background:var(--glass-bar,color-mix(in srgb,var(--ground) 90%,transparent));backdrop-filter:var(--bar-blur,blur(14px));-webkit-backdrop-filter:var(--bar-blur,blur(14px));border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}.fsm-nav::-webkit-scrollbar{display:none}'+
'.fsm-nav button{flex:none;border:1px solid var(--line);background:var(--panel);border-radius:99px;padding:7px 14px;min-height:36px;font-size:14px;font-weight:500;color:var(--ink);display:inline-flex;align-items:center;gap:4px;white-space:nowrap}.fsm-nav button svg{width:15px;height:15px}'+
'.fsm-nav button[aria-current]{background:var(--ink);border-color:var(--ink);color:var(--ground)}'+
'.fsm-body{padding:0 12px;display:grid;gap:12px}'+
'.fsm-sync{display:grid;gap:10px;margin:0 0 12px}.fsm-st{display:grid;gap:2px}.fsm-st b{font-size:15px}.fsm-st .muted{font-size:12.5px}.fsm-sb{display:flex;flex-wrap:wrap;gap:8px}.fsm-sb .btn{flex:1 1 auto;justify-content:center;min-height:40px}'+
'.fsm-saccs{display:grid;gap:6px}.fsm-sacc{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center;font-size:13.5px}.fsm-sacc span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.fsm-card{background:var(--panel);border-radius:14px;border:1px solid var(--line);padding:14px 16px}.fsm-card.flush{padding:0;overflow:hidden}.fsm-card h3{font-size:15px;font-weight:600;margin:0 0 6px}'+
'.fsm-row{display:flex;width:100%;gap:12px;align-items:center;justify-content:space-between;text-align:left;border:0;background:transparent;padding:12px 16px;border-bottom:1px solid var(--line);min-height:62px;color:var(--ink);font:inherit}'+
'.fsm-card:not(.flush) .fsm-row{padding:11px 0}.fsm-row:last-child{border-bottom:0}.fsm-row:active{background:var(--sd-hov)}'+
'.fsm-l{display:grid;min-width:0;gap:2px}.fsm-l b{font-weight:500;font-size:15px;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}.fsm-l span{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.fsm-r{display:grid;justify-items:end;gap:4px;flex:none;text-align:right}.fsm-r b{font-weight:600;font-size:15px;white-space:nowrap}'+
'.fsm-scan{background:var(--glow);color:var(--on-glow);border-radius:16px;padding:18px 16px;display:grid;gap:10px}.fsm-scan p{margin:0;font-size:13px;opacity:.8}'+
'.fsm-scanbtn{display:flex;align-items:center;justify-content:center;gap:10px;background:var(--glow);color:var(--on-glow);border-radius:12px;height:56px;font-size:17px;font-weight:600;cursor:pointer}.fsm-scanbtn svg{width:24px;height:24px}'+
'.fsm-scan2{display:grid;grid-template-columns:1fr 1fr;gap:8px}body .fsm-scan2 .btn,body .fsm-scan .btn{background:color-mix(in srgb,var(--on-glow) 12%,transparent);color:var(--on-glow);border-color:color-mix(in srgb,var(--on-glow) 24%,transparent);justify-content:center}'+
'.fsm-scan.slim{grid-template-columns:1fr auto;align-items:center;padding:10px}.fsm-scan.slim .fsm-scanbtn{height:46px;font-size:15px}.fsm-scan.slim .btn{height:46px}'+
'.fsm-tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fsm-tile{display:grid;gap:2px;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;color:var(--ink)}'+
'.fsm-tile span{font-size:12.5px;color:var(--ink-3)}.fsm-tile b{font-size:20px;font-weight:600;letter-spacing:-.3px;white-space:nowrap}.fsm-tile i{font-style:normal;font-size:12px;color:var(--ink-3)}.fsm-tile.bad b{color:var(--bad)}'+
'.mo-x{padding:0}.mo-x>summary{list-style:none;cursor:pointer}.mo-x>summary::-webkit-details-marker{display:none}.mo-line{display:grid;grid-template-columns:minmax(140px,1.3fr) minmax(0,1fr) auto auto;gap:14px;align-items:center;padding:12px 16px;font-size:13px}.mo-line .num{text-align:right}.mo-x .mo-body{padding:0 16px 14px;border-top:1px solid var(--sd-line)}@media(max-width:700px){.mo-line{grid-template-columns:1fr auto}.mo-line>span.muted{grid-column:1/-1;order:3}}'+
'.mo-row.gone,tr.gone{opacity:.3;pointer-events:none;transition:opacity .2s}'+
'.fsm-quick{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:8px}.fsm-q{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:64px;border-radius:14px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font-size:13px;font-weight:600;cursor:pointer}.fsm-q svg{width:22px;height:22px}.fsm-q1{background:var(--glow);border-color:var(--glow);color:var(--on-glow)}'+
'.fsm-bars{display:grid;grid-template-columns:repeat(12,1fr);gap:4px;height:84px;align-items:end}.fsm-bar{position:relative;height:100%;display:flex;align-items:flex-end;justify-content:center;gap:1px;padding-bottom:14px}.fsm-bar i,.fsm-bar u{display:block;width:42%;border-radius:3px 3px 0 0;min-height:1px}.fsm-bar i{background:var(--ok)}.fsm-bar u{background:var(--bad)}.fsm-bar.fut{opacity:.35}.fsm-bar span{position:absolute;bottom:0;font-size:10px;color:var(--ink-3)}'+
'.fsm-leg{display:flex;gap:14px;font-size:11.5px;color:var(--ink-3)}.fsm-leg i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px}.fsm-leg .g{background:var(--ok)}.fsm-leg .r{background:var(--bad)}'+
'.fsm-r svg{width:18px;height:18px;color:var(--ink-3)}.fsm-s{font-size:11.5px;color:var(--ink-3)}'+
'.fsm-mgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.fsm-mbtn{min-height:48px;border-radius:12px;border:1px solid var(--line-2);background:var(--sunk);font:inherit;font-size:14px;font-weight:500;text-align:left;padding:8px 12px;color:inherit;text-wrap:balance}.fsm-mbtn:active{background:var(--sd-hov)}.fsm-msec{margin-top:4px}'+
'.fsm-more{width:100%;border:0;background:none;color:var(--glow);font-weight:500;padding:12px 0 2px;font-size:14px}.fsm-empty{color:var(--ink-3);text-align:center;padding:18px 0;margin:0}'+
'.fsm-tabs{overflow-x:auto;scrollbar-width:none}.fsm-tabs .fsd-tabs{flex-wrap:nowrap}.fsm-tabs .fsd-tabs button{flex:none;font-size:13px;padding:7px 12px}'+
'.fsm .fsd-q.f{max-width:none;width:100%;height:42px;font-size:16px}.fsm-filt{display:grid;grid-template-columns:1fr auto;gap:8px}.fsm-filt select.f{height:42px;max-width:150px;border-radius:8px;border:1px solid var(--line);background:var(--sd-solid);font-size:16px}'+
'.fsm-fab{position:fixed;right:18px;bottom:calc(84px + env(safe-area-inset-bottom));width:58px;height:58px;border-radius:50%;background:var(--glow);color:var(--on-glow);display:grid;place-items:center;border:0;box-shadow:0 6px 18px color-mix(in srgb,var(--glow) 35%,transparent);z-index:30;cursor:pointer}.fsm-fab svg{width:26px;height:26px}'+
'.fsm-dh{display:flex;align-items:center;gap:10px;padding:12px 4px 0}.fsm-dh b{font-size:19px;font-weight:600}'+
'.fsm-top{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.fsm-top>div{display:grid}.fsm-top b{font-size:16px;font-weight:600}.fsm-top span{font-size:13px;color:var(--ink-3)}'+
'.fsm-amt{font-size:30px;font-weight:600;letter-spacing:-.6px;margin-top:16px}.fsm-sub{font-size:13px;color:var(--ink-3)}'+
'.fsm-acts{display:flex;flex-wrap:wrap;gap:8px}.fsm-acts>.btn{flex:1 1 40%;min-width:0;padding-left:8px!important;padding-right:8px!important}body .fsm .fsm-acts .btn{justify-content:center;height:auto;min-height:46px;white-space:normal;text-align:center;line-height:1.25}body .fsm-acts .btn.primary,body .fsm .fsm-acts .btn.fsm-danger{flex-basis:100%}'+
'.fsm-pos{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px}.fsm-pos>span{min-width:0;overflow-wrap:anywhere}.fsm-pos>b{flex:none;white-space:nowrap}.fsm-pos:last-child{border-bottom:0}.fsm-pos i{color:var(--ink-3);font-style:normal}'+
'.fsm-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -12px;padding:0 12px 2px}.fsm-chips::-webkit-scrollbar{display:none}'+
'.fsm-chip{flex:none;display:grid;gap:1px;min-width:118px;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:10px 12px;color:var(--ink);cursor:pointer;font:inherit}.fsm-chip>span{font-size:12px;color:var(--ink-3);white-space:nowrap}.fsm-chip>b{font-size:18px;font-weight:650;letter-spacing:-.3px;white-space:nowrap}.fsm-chip>i{font-style:normal;font-size:11.5px;color:var(--ink-3);white-space:nowrap}'+
'.fsm-chip.on{background:var(--glow);border-color:var(--glow);color:var(--on-glow)}.fsm-chip.on>span,.fsm-chip.on>i{color:color-mix(in srgb,var(--on-glow) 75%,transparent)}.fsm-chip.on .bad-t{color:color-mix(in srgb,var(--bad) 55%,var(--on-glow))}.fsm-chip.static{cursor:default;background:var(--sunk);border-color:transparent}'+
'.fsm-chip.bad:not(.on){border-color:color-mix(in srgb,var(--bad) 35%,transparent);background:var(--bad-soft)}.fsm-chip.bad:not(.on)>b{color:var(--bad)}.fsm-chip.warn:not(.on){border-color:color-mix(in srgb,var(--glow) 35%,transparent);background:var(--bad-soft)}'+
'.fsm-search{position:relative;display:block}.fsm-search svg{position:absolute;left:14px;top:50%;width:18px;height:18px;transform:translateY(-50%);color:var(--ink-3);pointer-events:none}.fsm .fsm-search .fsd-q.f{height:48px;border-radius:12px;padding-left:42px;font-size:16px;background:var(--sd-field);border:1px solid var(--line)}'+
'.fsm-filt .fsm-search{min-width:0}.fsm-filt>.btn{height:48px!important;border-radius:12px!important}.fsm .fsm-filt select.f{height:48px;border-radius:12px}'+
'.fsm-card.fsm-list{overflow:visible;overflow:clip}'+
'.fsm-mh{position:sticky;top:calc(53px + env(safe-area-inset-top,0px));z-index:3;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 16px;background:var(--sd-mh);border-bottom:1px solid var(--line);font-size:12.5px;font-weight:600;color:var(--ink-2)}.fsm-mh b{font-weight:600;color:var(--ink);white-space:nowrap}'+
'.fsm-list .fsm-row,.fsm-list .fsm-row:active{border-radius:0}.fsm-row.lx .fsm-l b{font-weight:600}.fsm-row.lx .fsm-l span .fsd-due{font-weight:500}.fsm-l .fsm-warn{color:var(--bad)}'+
'.fsm-tx{border-bottom:1px solid var(--line);background:transparent}.fsm-tx.open{background:var(--warn-soft)}.fsm-txm{display:flex;width:100%;gap:12px;align-items:center;justify-content:space-between;text-align:left;border:0;background:none;padding:12px 16px 8px;color:var(--ink);font:inherit}.fsm-txm .fsm-l b{font-weight:600}.fsm-txm .fsm-l span{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}'+
'.fsm-txa{display:grid;grid-template-columns:1fr auto;gap:8px;padding:0 16px 12px}body .fsm .fsm-txa .btn{height:40px;justify-content:center}'+
'.fsm-filt3{grid-template-columns:1fr}.fsm-fb{display:flex;gap:8px}.fsm .fsm-fb .btn{flex:1;height:40px!important;border-radius:10px!important;justify-content:center;font-size:14px}.fsm-txm .fsm-l span{-webkit-line-clamp:1!important}.fsm-txm{padding:11px 16px 6px}.fsm-txm .fsm-r{gap:3px}.fsm-tx:not(.open) .fsm-txm:only-child{padding-bottom:11px}.fsm-tx.open{box-shadow:inset 3px 0 0 var(--warn)}'+
'.fsm-txl{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 12px}.fsm-txl button{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line);background:var(--sunk);border-radius:99px;padding:5px 11px;min-height:32px;font:inherit;font-size:12.5px;color:var(--glow-ink,var(--glow));font-weight:500}.fsm-txl svg{width:14px;height:14px}'+
'.fsm-dh .sp{flex:1}.fsm-dh .fsm-hbtn[disabled]{opacity:.3}'+
'.fsm-ihead .fsm-amt{margin-top:12px;font-size:34px}.fsm-ikv{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}.fsm-ikv div{display:grid;gap:1px;align-content:start}.fsm-ikv span{font-size:12px;color:var(--ink-3)}.fsm-ikv b{font-size:16px;font-weight:600}.fsm-ikv i{font-style:normal;font-size:12.5px}'+
'.fsm-acts1{display:grid;gap:8px}body .fsm .fsm-acts1 .btn{height:52px;justify-content:center;font-size:16px;font-weight:500;border-radius:12px}.fsm-acts1 .btn svg{width:20px;height:20px}body[data-view] .fsd.fsm .fsm-acts1 .btn.primary,body .fsd.fsm .fsm-acts1 .btn.primary{background:var(--sd-pri)!important;color:var(--sd-pri-ink)!important}'+
'body .fsm .fsm-acts .btn.fsm-danger{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 35%,transparent);grid-column:1/-1}'+
'.fsd-ptab{table-layout:fixed;width:100%}.fsd-ptab td:first-child{width:auto}.fsd-ptab td.r{width:72px;white-space:nowrap;vertical-align:top}.fsd-ptab td{vertical-align:top}.fsd-ptx{white-space:pre-line!important;overflow:visible!important;text-overflow:clip!important;overflow-wrap:anywhere;line-height:1.45;margin-top:3px;max-width:none!important;font-size:12.5px!important}'+
'.fsm-pos small{white-space:pre-line;display:block;font-size:12px;color:var(--ink-3);margin-top:2px}.fsm-pos.tot{border-top:1px solid var(--line);border-bottom:0;font-weight:600}'+
'.fsm-hist{list-style:none;margin:0;padding:0}.fsm-hist li{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:14px;align-items:baseline}.fsm-hist li:last-child{border-bottom:0}.fsm-hist span{font-size:12.5px;color:var(--ink-3)}.fsm-hist b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fsm-hist i{font-style:normal;font-weight:600;white-space:nowrap}'+
'.fsm .fsd-pager{border-top:1px solid var(--line)}.fsm-wide{overflow-x:auto}.fsm .fsd-head h1{font-size:20px}'+
'.md-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}.md-row{display:grid;grid-template-columns:150px minmax(0,1fr) 20px;gap:10px;align-items:center;width:100%;text-align:left;border:0;border-top:1px solid var(--sd-line);background:none;padding:10px 4px;cursor:pointer;font:inherit;color:var(--sd-ink)}.md-row span{font-size:13px;color:var(--sd-mut2)}.md-row b{font-weight:500;font-size:14px;word-break:break-word}.md-row i{color:var(--sd-mut);opacity:0;display:grid}.md-row i svg{width:15px;height:15px}.md-row:hover{background:var(--sd-hov)}.md-row:hover i{opacity:1}'+
'.md-edit{display:grid;grid-template-columns:150px 200px minmax(0,1fr) auto;gap:8px;align-items:center}@media (max-width:700px){.md-row{grid-template-columns:110px minmax(0,1fr) 18px}.md-row i{opacity:1}.md-edit{grid-template-columns:1fr 1fr}}'+
'.mo-flow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin-top:12px}.mo-flow em{font-style:normal;color:var(--sd-mut);font-size:18px}.mo-k{display:grid;gap:1px}.mo-k span{font-size:12px;color:var(--sd-mut2)}.mo-k b{font-size:17px;font-weight:600}.mo-k i{font-style:normal;font-size:11.5px;color:var(--sd-mut2)}'+
'.mo-prof{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:10px;font-size:12.5px;color:var(--sd-ink2)}.mo-prof i{font-style:normal}.mo-open{margin-top:10px}.mo-open summary{cursor:pointer;font-size:13.5px}.mo-row{display:grid;grid-template-columns:70px minmax(0,1fr) 90px 100px auto;gap:10px;align-items:center;padding:6px 0;border-top:1px solid var(--sd-line);font-size:13px}.mo-row i{font-style:normal;color:var(--sd-mut2)}.mo-acc{display:grid;grid-template-columns:minmax(140px,1.3fr) minmax(0,1fr) auto auto;gap:14px;align-items:center;padding:8px 0;border-top:1px solid var(--sd-line);font-size:13px}.mo-acc .fsd-pill,.mo .fsd-pill{white-space:nowrap;flex:none}.mo-acc .num{text-align:right}.mo-an{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mo-an .link{margin-left:6px;opacity:.5}.mo-an .link:hover{opacity:1}@media(max-width:700px){.mo-acc{grid-template-columns:1fr auto}.mo-acc>span.muted{grid-column:1/-1;order:3;font-size:12px}}.rv-st{white-space:nowrap}'+
'.pt-wrap{margin-bottom:4px}.pt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.pt{display:grid;gap:4px;text-align:left;cursor:pointer;font:inherit;color:var(--sd-ink);padding:14px 16px}.pt:hover{border-color:var(--sd-line2);background:var(--sunk)}.pt-h{display:flex;justify-content:space-between;align-items:center}.pt-h b{font-size:14px;font-weight:600}.pt-h span{color:var(--sd-mut)}.pt-h svg{width:16px;height:16px}'+
'.pt-big{font-size:22px;font-weight:650;letter-spacing:-.3px;margin-top:4px}.pt-big small{font-size:12px;font-weight:500;color:var(--sd-mut2);margin-left:2px}.pt-bl{font-size:11.5px;color:var(--sd-mut2);margin-bottom:6px}.pt-rows{display:grid;gap:3px;border-top:1px solid var(--sd-line);padding-top:6px}.pt-rows div{display:flex;justify-content:space-between;gap:8px;font-size:12.5px}.pt-rows span{color:var(--sd-mut2)}.pt-rows b{font-weight:500;white-space:nowrap}.pt-mo{font-size:11.5px;color:var(--sd-ink2);background:var(--sd-tip);border-radius:6px;padding:4px 8px;margin-top:6px}'+
'.fsm .pt-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.fsm .pt{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px}.fsm .pt-big{font-size:18px}.fsm .pt-rows div{font-size:11.5px}'+
'.fmd-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;font-size:12.5px;color:var(--sd-mut2);border-bottom:1px solid var(--sd-line)}'+
'.fmd-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px 14px;align-items:start;padding:10px 12px;border-bottom:1px solid var(--sd-line)}.fmd-row:last-child{border-bottom:0}'+
'.fmd-l{display:grid;gap:3px;min-width:0}.fmd-l>b{font-weight:500;font-size:14px}.fmd-l>span{font-size:13px;color:var(--sd-mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fmd-amt{font-weight:500;white-space:nowrap;font-size:14px}'+
'.fmd-a{display:flex;gap:8px;align-items:center}.fmd-s{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:3px}.fmd-s .btn{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'@media (max-width:700px){.fmd-row{grid-template-columns:minmax(0,1fr) auto}.fmd-a{grid-column:1/-1}}'+
'@container fsdw (max-width:1180px){.kbgrid{grid-template-columns:1fr 1fr!important}.fsd-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.fsd-detail{grid-template-columns:minmax(0,1fr)}.fsd-side{position:static}}'+
'@container fsdw (max-width:1030px){.fsd{grid-template-columns:200px minmax(0,1fr)}.fsd-vou{grid-template-columns:minmax(0,1fr)}.fsd-cats{position:static;max-height:240px}}'+
/* Textaufteilung: lange Namen/IBAN umbrechen, Meta einzeilig mit Tooltip, Handy-Zeilen nicht gequetscht */
'.fsd p{text-wrap:pretty}.fsd-ctitle{text-wrap:balance}'+
'.mo-row .mo-who{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mo-iban{overflow-wrap:anywhere;font-size:12.5px}'+
'.fsd-ren{display:inline-grid;place-items:center;vertical-align:middle;padding:2px 4px}.fsd-ren svg{width:14px;height:14px}'+
'@media (max-width:700px){.mo-row{grid-template-columns:56px minmax(0,1fr) auto}.mo-row>span.muted{grid-column:2;font-size:12px}}'+
'.fsm .fsd-pager{gap:10px}.fsm .fsd-pager button{width:44px;height:44px}'+
'.fsd-tc{container:fsdt/inline-size}.fsd-t .fsd-who{hyphens:auto}.fsd-t td>.sub{width:0;min-width:100%}.fsd-t td.r>.sub,.fsd-t td>.sub.fsd-who{width:auto;min-width:0}.fsd-t td.r>.sub{max-width:none}body .fsd .fsd-t th.r{text-align:right}'+
'@container fsdt (max-width:900px){.fsd-t .c-nr,.fsd-t .c-date,.fsd-t .c-cat{display:none}}@container fsdt (max-width:700px){.fsd-t .c-due,.fsd-t .c-open{display:none}.fsd-t td,body .fsd .fsd-t th{padding-left:10px;padding-right:10px}}'
);
/* Beleg löschen (nur ohne Zahlung und nicht festgeschrieben): Knopf im Beleg (Handy + Mac) und Rechtsklick auf eine Zeile */
F.action("sdvoudel",function(id){
  var vd=C.vou&&C.vou[String(F.D.year)], v=vd&&(vd.vouchers||[]).filter(function(x){ return x.id===id; })[0]; if(!v){ F.toast("Beleg nicht gefunden – bitte die Belegliste neu laden",true); return; }
  var paid=(+v.paid||0)>0.004, lock=!!v.enshrined;
  if(lock||paid){ F.toast(lock?"Festgeschriebene Belege werden per Gegenbuchung korrigiert, nicht gelöscht.":"Der Beleg hat schon eine Zahlung – bitte zuerst die Zuordnung lösen.",true); return; }
  F.confirm("Beleg „"+(v.supplier||"ohne Lieferant")+"“ über "+eur(v.gross)+" vom "+de(v.date)+" löschen?","Löschen",function(){
    F.api("/admin/api/sev/voucher-op",{body:{confirm:true,op:"delete",id:id}}).then(function(j){ if(!j||j.ok===false){ F.toast("Nicht gelöscht: "+((j&&j.error)||"Fehler"),true); return; }
      F.toast("Beleg gelöscht"); if(F.closeDrawer) F.closeDrawer(); if(vd&&vd.vouchers) vd.vouchers=vd.vouchers.filter(function(x){ return x.id!==id; }); if(F.actions.sdvoureload) F.actions.sdvoureload(); else F.render(); }).catch(function(){ F.toast("Keine Verbindung zum Server.",true); });
  },true); });
F.listen("contextmenu",'tr.fsd-row[data-act^="sdvou:"]',function(el,e){
  var id=el.getAttribute("data-act").slice(6), vd=C.vou&&C.vou[String(F.D.year)], v=vd&&(vd.vouchers||[]).filter(function(x){ return x.id===id; })[0]; if(!v) return;
  if(!F.M||!F.M.ctx) return; e.preventDefault();
  var paid=(+v.paid||0)>0.004, lock=!!v.enshrined;
  F.M.ctx(e.clientX,e.clientY,[
    {label:"Öffnen",act:function(){ F.actions.sdvou(id); }},
    {sep:true},
    {label:lock?"Festgeschrieben – nicht löschbar":paid?"Bezahlt – erst Zahlung lösen":"Beleg löschen",danger:!lock&&!paid,act:function(){ F.actions.sdvoudel(id); }}
  ],(v.supplier||"Beleg")+" · "+eur(v.gross));
});

/* George-Look für den ganzen Finanzbereich (Simon 07.11.2026): runde, ruhige Karten mit weichem Schatten, Segment-Tabs,
   luftige Tabellen mit Zeilen-Hover, große Zahlen in den Kennzahlen, Pill-Knöpfe. Nur Optik – alle Funktionen bleiben. */
F.css('.fsd .fsd-head h1{font-size:26px;font-weight:600;letter-spacing:-.5px}.fsd .fsd-head p{font-size:13.5px}'+
  '.fsd .fsd-card,.fsd .panel{border-radius:18px;border-color:color-mix(in srgb,var(--sd-line) 70%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.04),0 6px 18px rgba(0,0,0,.05)}.fsd .fsd-card.flush{overflow:hidden}'+
  '.fsd .panel.kpi{border-radius:18px;padding:16px 18px;transition:transform .15s,box-shadow .15s}.fsd .panel.kpi:hover{transform:translateY(-1px);box-shadow:0 2px 4px rgba(0,0,0,.05),0 10px 24px rgba(0,0,0,.08)}.fsd .panel.kpi .v{font-size:26px;font-weight:700;letter-spacing:-.02em}.fsd .panel.kpi .k{font-size:12.5px;color:var(--sd-ink2)}'+
  '.fsd .fsd-tabs{background:var(--sunk);border-radius:12px;padding:3px;gap:2px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;max-width:100%}.fsd .fsd-tabs::-webkit-scrollbar{display:none}.fsd .fsd-tabs button{flex:none;border:0;border-radius:9px;padding:7px 12px;font-size:12.5px;color:var(--sd-ink2);white-space:nowrap}.fsd .fsd-tabs button[aria-pressed=true]{background:var(--panel-solid,var(--panel));color:var(--sd-ink);box-shadow:0 1px 3px rgba(0,0,0,.12);border:0}'+
  '.fsd .fsd-t th{background:transparent!important;color:var(--sd-ink2)!important;font-size:11.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:12px 14px}.fsd .fsd-t td{height:58px;padding:8px 14px;border-bottom-color:color-mix(in srgb,var(--sd-line) 65%,transparent)}.fsd .fsd-t tbody tr:hover td,.fsd .fsd-t tr.fsd-row:hover td{background:var(--sd-hov)}.fsd .fsd-t td.r{font-variant-numeric:tabular-nums;font-weight:600}'+
  '.fsd .fsd-bar{padding:12px 14px;gap:10px}.fsd .fsd-q{border-radius:12px;min-height:38px;padding-left:14px}.fsd .fsd-pill{border-radius:99px;padding:3px 10px}'+
  '.fsd .fsd-head .btn,.fsd .fsd-dhead .btn,.fsd .k-tools .btn,.fsd .fsm-sb .btn{border-radius:99px}.fsd .k-mahn{margin-left:6px;padding:2px 10px;border-radius:99px;font-size:12px;border-color:var(--bad);color:var(--bad)}'+
  '.fsm .fsm-card{border-radius:18px;box-shadow:0 1px 2px rgba(0,0,0,.04),0 6px 18px rgba(0,0,0,.05)}.fsm .fsm-chip{border-radius:18px;box-shadow:0 1px 2px rgba(0,0,0,.04)}.fsm .fsm-chip b{font-size:19px;font-weight:700;letter-spacing:-.02em}.fsm .fsm-chip.on{box-shadow:0 0 0 2px var(--sd-pri) inset}'+
  '.fsm .fsm-row,.fsm .fsm-txm{gap:12px;align-items:center}.fsm .fsm-row .k-av{width:36px;height:36px}.fsm .fsm-row .k-av+.fsm-l{flex:1;min-width:0}.fsm .fsm-mh,.fsm .fsm-dh{position:sticky;top:0;z-index:1;background:var(--panel-solid,var(--panel))}'+
  '.k-av{background:hsl(var(--h) 55% 92%);color:hsl(var(--h) 55% 32%)}@media(prefers-color-scheme:dark){.k-av{background:hsl(var(--h) 35% 26%);color:hsl(var(--h) 70% 82%)}}');

/* „Beträge ausblenden“ auch in den neuen Ansichten (Konten, Spotlight, Umsatzliste, Finanzamt, Druck) */
F.css('body.priv .fz-kpi>b,body.priv .fz-kpi>i,body.priv .fz-hb,body.priv .fz-hs,body.priv .fz-h2c b,body.priv .fsm-tile b,body.priv .fx-k b,body.priv .fx-big,body.priv .fx-qz,body.priv .fsd-big,body.priv .fsd-amt b,body.priv .pt-big,body.priv .k-bal,body.priv .k-st,body.priv .kl-a b,body.priv .kl-day b,body.priv .k-net,body.priv .k-io b,body.priv .k-bar b,body.priv .fsm-r b,body.priv .fsm-sacc b,body.priv .fsm-chip b,body.priv .fsm-mh b,body.priv .fsm-dh b,'+
  'body.priv .fa-k b,body.priv .fa-qz,body.priv .fa-qd,body.priv .fa-p b,body.priv .mo-line b.num,body.priv .mo-k b,body.priv .mo-acc b.num,body.priv .fin-auto .amt,body.priv .k-conn .num,'+
  'body.priv .pr-kpi:nth-child(3) b,body.priv .pr-kpi:nth-child(4) b,body.priv .prlv-t.warn b,body.priv .pr-row .num b,body.priv .pr-row .num .muted,body.priv .prlv-fr small{filter:blur(7px)}');
/* Vorschlag direkt am offenen Umsatz (Simon 10.11.2026: „kommt nirgends als Vorschlag“): bester Treffer des Servers (gleicher Betrag/Name) mit „Verbinden“ */
function txSugEnsure(){ var st=F.sevState; if(!st||C.busy.txsug) return; if(st.bank&&st.bank.ok&&st.bank._at&&Date.now()-st.bank._at<90000) return;
  C.busy.txsug=1; F.api("/admin/api/sev/bank").then(function(j){ C.busy.txsug=0; if(j&&j.ok){ j._at=Date.now(); st.bank=j; F.render(); } }).catch(function(){ C.busy.txsug=0; }); }
function txSug(t){ var st=F.sevState, b=st&&st.bank; if(t.status!==100||!b||!b.ok) return ""; var x=(b.transactions||[]).find(function(y){ return y.id===t.id; }), s=x&&(x.suggestions||[])[0]; if(!s||s.score<3) return "";
  return '<div class="kl-sug"><span>'+ic("link")+'Vorschlag: <b>'+esc(s.label.length>70?s.label.slice(0,70)+"…":s.label)+'</b> <span class="muted">'+esc(s.sub||"")+'</span></span><button type="button" class="btn sm primary" data-act="ftxsug:'+esc(t.id)+'|'+esc(s.kind)+'|'+esc(s.id)+'">Verbinden</button></div>'; }
F.action("ftxsug",function(v){ var p=String(v).split("|"); F.api("/admin/api/sev/bank-op",{body:p[1]==="invoice"?{op:"invoice",invoiceId:p[2],txId:p[0]}:{op:"voucher",voucherId:p[2],txId:p[0]}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Verbinden fehlgeschlagen",true); return; }
  var st=F.sevState; if(st&&st.bank) st.bank.transactions=st.bank.transactions.filter(function(t){ return t.id!==p[0]; }); if(F.finAfterBook) F.finAfterBook(); F.toast("Verbunden"); F.load(true); F.render(); }); });
/* ── Neues Design Finanzen (Simon 03.12.2026: „alles im Druckshop-Stil“): Karten ohne Rahmen mit weichem Schatten, „Braucht dich“ oben,
   Haupt-Kachel (Indigo) + Kacheln, Reiter und Filter als Chips, Listen als Karten mit Status-Pillen, Symbol-Kacheln 42 px.
   Nur Darstellung – Aktionen, Werte, Berechnungen und Abläufe bleiben unverändert. Hell und dunkel über die gemeinsamen Farb-Tokens. ── */
F.css(
  /* Kopf, Karten, Überschriften */
  '.fsd-main{gap:18px}.fsd .fsd-head h1,.fsd .fsd-dhead h1{font-size:26px;font-weight:800;letter-spacing:-.025em}.fsd .fsd-dhead h1{font-size:22px}.fsm-head h1{font-size:24px;font-weight:800;letter-spacing:-.025em}'+
  '.fsd .fsd-card,.fsd .panel{border:0;border-radius:20px;box-shadow:var(--card-sh)}.fsm .fsm-card{border:0;border-radius:20px;box-shadow:var(--card-sh)}'+
  '.fsd .fsd-ch{align-items:center}.fsd .fsd-ch b,.fsd .fsd-ctitle,.fsm .fsm-card h3{font-size:17px;font-weight:800;letter-spacing:-.01em}.fsm .fsm-card h3{margin:0 0 8px}'+
  /* Knöpfe: ruhige Nebenaktionen, eine gefüllte Hauptaktion, Druck-Rückmeldung */
  'body .fsd .btn,body .fsd .btn:not(.primary){border-radius:12px;font-weight:700;border-color:transparent;box-shadow:0 0 0 1px var(--line);transition:transform .12s ease,background .15s ease,box-shadow .15s ease}'+
  'body .fsd .btn:not(.primary):hover{background:var(--sunk)}body .fsd .btn:active{transform:scale(.97)}'+
  'body .fsd .btn.primary,body[data-view] .fsd .btn.primary{font-weight:700;box-shadow:0 6px 16px color-mix(in srgb,var(--sd-pri) 28%,transparent)!important}'+
  'body .fsd .btn.sm,body .fsd:not(.fsm) .btn.sm{font-weight:700;border-radius:10px}'+
  '.fsd .fsd-head .btn,.fsd .fsd-dhead .btn,.fsd .k-tools .btn,.fsd .fsm-sb .btn,.fsd .kl-x .btn{border-radius:12px}'+
  'body .fsm .fsm-acts1 .btn{border-radius:14px}body .fsm .fsm-acts .btn{border-radius:14px}'+
  /* Finanz-Menü links */
  '.fsd-nav{padding:16px 14px;gap:3px}.fsd-search{height:40px;border-radius:12px;padding:0 12px}'+
  '.fsd-i{border-radius:12px;padding:9px 10px;font-weight:600;transition:background .15s,color .15s}.fsd-i.on{background:var(--glow-soft);color:var(--glow-ink,var(--ink));font-weight:800}.fsd-i.on svg{color:var(--glow)}'+
  '.fsd-sub button{font-weight:600}.fsd-sub button.on{font-weight:800;border-left-color:var(--glow)}.fsd-sep{font-weight:700}'+
  /* Reiter/Filter als Chips (aktiv = Tinte gefüllt, Zähler als Plakette) */
  '.fsd .fsd-tabs{background:none;padding:2px 2px 4px;gap:8px;border-radius:0}'+
  '.fsd .fsd-tabs button{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border:0;border-radius:99px;background:var(--sunk);color:var(--ink-2);font-size:13.5px;font-weight:700;box-shadow:none;transition:background .15s,color .15s,transform .12s}'+
  '.fsd .fsd-tabs button:hover{background:color-mix(in srgb,var(--ink) 10%,transparent);color:var(--ink)}.fsd .fsd-tabs button:active{transform:scale(.97)}'+
  '.fsd .fsd-tabs button[aria-pressed=true]{background:var(--ink);color:var(--ground);box-shadow:none}'+
  '.fsd .fsd-tabs .n{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 6px;border-radius:99px;background:color-mix(in srgb,var(--ink) 11%,transparent);color:inherit;font-size:11px;font-weight:800}.fsd .fsd-tabs button[aria-pressed=true] .n{background:color-mix(in srgb,var(--ground) 22%,transparent)}'+
  '.fsd .chips{display:flex;gap:8px;flex-wrap:wrap}.fsd .chips .chip{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border:0;border-radius:99px;background:var(--sunk);color:var(--ink-2);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;box-shadow:none;transition:background .15s,color .15s,transform .12s}'+
  '.fsd .chips .chip:active{transform:scale(.97)}.fsd .chips .chip[aria-pressed=true]{background:var(--ink);color:var(--ground)}'+
  /* Listen: Gruppe in einer Karte mit feinen Trennlinien, Symbol-Kachel 42 px, Titel fett, Betrag rechts, Status als Pille */
  '.fsd .fsd-bar{border-bottom:1px solid var(--line);padding:12px 16px}.fsd .fsd-q{border-radius:12px}'+
  '.fsd .fsd-t td{height:64px;border-bottom-color:var(--line)}.fsd .fsd-t tbody tr:last-child td{border-bottom:0}.fsd .fsd-t .fsd-who{font-weight:700;font-size:15px}.fsd .fsd-t td.r{font-weight:700}'+
  '.fsm .fsm-row .k-av,.fsd .kl-r>.k-av,.fsd .fsd-t .k-who .k-av{width:42px;height:42px;border-radius:14px;font-size:13px}.fsd .k-who{gap:12px}'+
  ':root[data-theme="dark"] .k-av{background:hsl(var(--h) 35% 26%);color:hsl(var(--h) 70% 82%)}:root[data-theme="light"] .k-av{background:hsl(var(--h) 55% 92%);color:hsl(var(--h) 55% 32%)}'+
  '.fsd .fsd-pill{padding:3px 10px;font-size:12px;font-weight:700;line-height:18px}.fsd-pill.open{color:var(--warn)}.fsd-pill.due{color:var(--bad)}.fsd-pill.paid{color:var(--ok)}.fsd-pill.draft,.fsd-pill.part{color:var(--glow-ink,var(--glow))}.fsd-pill.grey{color:var(--ink-3)}'+
  '.fsd .fsd-chip{border-radius:99px;padding:2px 9px;font-weight:600}.fsd-pager button{border-radius:12px}.fsd-back{width:40px;height:40px;border-radius:12px}.fsd-amt b,.fsm-amt{font-weight:800}'+
  '.fsd .fsd-cats{padding:8px}.fsd .fsd-cat{border-radius:12px}.fsd .fsd-cat.on{background:var(--glow-soft)}.fsd .fsd-cat.on b{font-weight:700}'+
  /* Kennzahlen: Haupt-Kachel + Kacheln */
  '.fz-kpis{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:12px}'+
  '.fz-kpi{display:grid;align-content:start;gap:4px;min-width:0;text-align:left;border:0;border-radius:22px;padding:16px 18px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);color:var(--ink);font:inherit;cursor:pointer;transition:transform .12s,box-shadow .15s}'+
  '.fz-kpi[tabindex="-1"],div.fz-kpi{cursor:default}button.fz-kpi:not([tabindex="-1"]):hover{box-shadow:var(--card-sh-hi,var(--card-sh));transform:translateY(-1px)}button.fz-kpi:not([tabindex="-1"]):active{transform:scale(.97)}'+
  '.fz-kpi>span{font-size:13px;font-weight:600;color:var(--ink-3)}.fz-kpi>b{font-size:28px;font-weight:800;letter-spacing:-.02em;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}'+
  '.fz-kpi>i{font-style:normal;font-size:12.5px;color:var(--ink-3);text-wrap:pretty}.fz-kpi strong{font-weight:800}'+
  '.fz-kpi.warn{background:var(--warn-soft)}.fz-kpi.warn>b{color:var(--warn)}.fz-kpi.warn>span,.fz-kpi.warn>i{color:var(--ink-2)}.fz-kpi.ok>b{color:var(--ok)}.fz-kpi.bad>b{color:var(--bad)}'+
  '.fz-kpi.hero{background:#1d5068;color:#fff;box-shadow:0 10px 28px color-mix(in srgb,#1d5068 30%,transparent)}.fz-kpi.hero>span,.fz-kpi.hero>i{color:inherit;opacity:.9}'+
  '.fz-kpi.hero u{display:block;height:6px;margin:8px 0 2px;border-radius:99px;background:rgba(255,255,255,.25);overflow:hidden;text-decoration:none}.fz-kpi.hero s{display:block;height:100%;border-radius:99px;background:#fff}'+
  '.fz-bar2{display:flex;height:6px;margin-top:8px;border-radius:99px;overflow:hidden;background:var(--sunk)}.fz-bar2 em{display:block;height:100%}'+
  '@container fsdw (max-width:1180px){.fz-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.fz-kpi.hero{grid-column:1/-1}}'+
  /* „Braucht dich“ */
  '.fz-h2{font-size:17px;font-weight:800;letter-spacing:-.01em;margin:0 0 10px;color:var(--ink)}'+
  '.fz-needs-l{border-radius:20px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);overflow:hidden}'+
  '.fz-need{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:12px 16px;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background .15s,transform .12s}'+
  '.fz-need:first-child{border-top:0}.fz-need:hover{background:var(--sunk)}.fz-need:active{transform:scale(.985)}.fz-need>svg{width:18px;height:18px;flex:none;color:var(--ink-3)}'+
  '.fz-need-i{width:42px;height:42px;flex:none;border-radius:14px;display:grid;place-items:center}.fz-need-i svg{width:20px;height:20px}'+
  '.fz-need-i.bad{background:var(--bad-soft);color:var(--bad)}.fz-need-i.warn{background:var(--warn-soft);color:var(--warn)}.fz-need-i.glow{background:var(--glow-soft);color:var(--glow)}.fz-need-i.ok{background:var(--ok-soft);color:var(--ok)}'+
  '.fz-need-t{flex:1;min-width:0;display:grid;gap:1px}.fz-need-t b{font-size:15px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fz-need-t span{font-size:13px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.fz-needs-ok{display:inline-flex;align-items:center;gap:8px;align-self:flex-start;justify-self:start;width:max-content;max-width:100%;padding:9px 14px;border-radius:99px;background:var(--ok-soft);color:var(--ok);font-weight:700;font-size:13.5px}.fz-needs-ok svg{width:18px;height:18px;flex:none}'+
  /* leere Zustände: Symbol im Kreis + Satz */
  '.fz-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:28px 18px;text-align:center;color:var(--ink-3);font-size:14px;font-weight:500;text-wrap:pretty}'+
  '.fz-empty svg{width:44px;height:44px;padding:11px;box-sizing:border-box;border-radius:50%;background:var(--sunk);color:var(--ink-3)}.fz-empty.ok svg{background:var(--ok-soft);color:var(--ok)}td.empty .fz-empty{padding:18px 8px}'+
  /* Plattform-Kacheln, Konten, Umsätze */
  '.fsm .pt{border:0;border-radius:18px;box-shadow:var(--card-sh)}.pt-big{font-weight:800}.pt-h b{font-weight:800}'+
  '.fsd .k-head h2{font-weight:800}.fsd .k-seg{border-radius:12px;padding:4px}.fsd .k-seg button{border-radius:9px;font-weight:700}.fsd .k-card{border-radius:18px}.fsd .k-card .k-in{border-radius:18px}'+
  '.fsd .k-spot,.fsd .k-conn{border:0;border-radius:20px;box-shadow:var(--card-sh)}.fsd .k-grid.list{border:0;border-radius:20px;box-shadow:var(--card-sh)}'+
  '.fsd em.in{background:var(--ok)}.fsd em.out{background:var(--warn)}'+
  /* Spotlight-Überschriften („Größte Ausgaben“) teilen sich die Klasse .k-st mit der Saldo-Pille der Kontokarten – hier wieder als ruhige Überschrift (war hell auf hell) */
  '.fsd .k-spot .k-st{display:block;width:auto;margin:0 0 8px;padding:0;border-radius:0;background:none;color:var(--ink-2);font-size:12.5px;font-weight:700}'+
  '.fsd .kl{gap:8px}.fsd .kl-r{border:0;border-radius:16px;box-shadow:0 0 0 1px var(--line)}.fsd .kl-r:hover{box-shadow:0 0 0 1px var(--line-2),var(--card-sh)}'+
  '.fsd .kl-r.open{background:color-mix(in srgb,var(--warn-soft) 55%,var(--panel-solid,var(--panel)));box-shadow:inset 4px 0 0 var(--warn),0 0 0 1px color-mix(in srgb,var(--warn) 30%,transparent)}'+
  '.fsd .kl-m b{font-size:15px;font-weight:700}.fsd .kl-a b{font-weight:800}.fsd .kl-day{font-weight:700}.fsd .kl-m .kl-sug{background:var(--glow-soft);border-color:color-mix(in srgb,var(--glow) 28%,transparent)}'+
  '.fsd .kl-chip{border:0;box-shadow:0 0 0 1px var(--line);font-weight:600}'+
  /* Handy: Schnellaktionen, Jahreskarte (Indigo), Kacheln, Kennzahl-Chips, Listenzeilen */
  '.fsm-quick{gap:10px}.fsm-q{border:0;border-radius:18px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);height:72px;font-weight:700;transition:transform .12s}.fsm-q:active{transform:scale(.97)}'+
  '.fsm-q1{background:var(--glow);color:var(--on-glow);box-shadow:0 8px 20px color-mix(in srgb,var(--glow) 30%,transparent)}'+
  '.fz-hero{display:grid;gap:4px;padding:18px;border-radius:22px;background:#1d5068;color:#fff;box-shadow:0 10px 28px color-mix(in srgb,#1d5068 30%,transparent)}'+
  '.fz-hh{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12.5px;font-weight:600}.fz-hh>span{opacity:.9}'+
  '.fz-hl{display:inline-flex;align-items:center;gap:2px;min-height:34px;padding:0 6px 0 12px;border:0;border-radius:99px;background:rgba(255,255,255,.18);color:#fff;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}.fz-hl svg{width:16px;height:16px}.fz-hl:active{transform:scale(.97)}'+
  '.fz-hk{font-size:13px;font-weight:600;opacity:.9;margin-top:6px}.fz-hb{font-size:30px;font-weight:800;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums}.fz-hs{font-style:normal;font-size:12.5px;opacity:.88}'+
  '.fz-h2c{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 4px;padding-top:10px;border-top:1px solid rgba(255,255,255,.22)}.fz-h2c div{display:grid;gap:1px;min-width:0}.fz-h2c span{font-size:12px;opacity:.88}.fz-h2c b{font-size:18px;font-weight:800;white-space:nowrap}.fz-h2c i{font-style:normal;font-size:11.5px;opacity:.8}'+
  '.fz-hero .fsm-bars{margin-top:8px}.fz-hero .fsm-bar i{background:#fff}.fz-hero .fsm-bar u{background:rgba(255,255,255,.42)}.fz-hero .fsm-bar span{color:rgba(255,255,255,.85)}.fz-hero .fsm-leg{color:rgba(255,255,255,.9)}.fz-hero .fsm-leg .g{background:#fff}.fz-hero .fsm-leg .r{background:rgba(255,255,255,.42)}'+
  '.fsm-tiles{gap:12px}.fsm-tile{border:0;border-radius:20px;box-shadow:var(--card-sh);background:var(--panel-solid,var(--panel));padding:14px 16px;font:inherit;cursor:pointer;transition:transform .12s}.fsm-tile:active{transform:scale(.97)}.fsm-tile span{font-weight:600}.fsm-tile b{font-size:22px;font-weight:800;letter-spacing:-.02em}.fsm-tile.bad{background:var(--bad-soft)}'+
  '.fsm-chips{padding:2px 12px 8px}.fsm .fsm-chip{border:0;border-radius:18px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);padding:11px 14px;transition:transform .12s}.fsm .fsm-chip:active{transform:scale(.97)}'+
  '.fsm .fsm-chip>span{font-weight:600}.fsm .fsm-chip b{font-size:19px;font-weight:800}'+
  '.fsm .fsm-chip.on{background:var(--ink);color:var(--ground);box-shadow:none}.fsm .fsm-chip.on>span,.fsm .fsm-chip.on>i{color:color-mix(in srgb,var(--ground) 75%,transparent)}'+
  '.fsm .fsm-chip.bad:not(.on){background:var(--bad-soft)}.fsm .fsm-chip.bad:not(.on)>b{color:var(--bad)}.fsm .fsm-chip.warn:not(.on){background:var(--warn-soft)}.fsm .fsm-chip.warn:not(.on)>b{color:var(--warn)}.fsm .fsm-chip.static{background:var(--sunk);box-shadow:none}'+
  '.fsm-row{min-height:66px;transition:background .15s}.fsm .fsm-l b{font-weight:700}.fsm .fsm-r b{font-weight:700;font-variant-numeric:tabular-nums}.fsm-more{font-weight:700}'+
  '.fsm .fsm-search .fsd-q.f{border:0;border-radius:14px;background:var(--sunk)}.fsm .fsm-filt select.f{border:0;border-radius:14px;background:var(--sunk)}'+
  '.fsm-scan{border-radius:20px}.fsm-scanbtn{border-radius:14px;font-weight:700}.fsm-hbtn{border:0;background:var(--sunk)}.fsm-fab{transition:transform .12s}.fsm-fab:active{transform:scale(.95)}'+
  '.fsm-mbtn{border:0;border-radius:14px;background:var(--sunk);font-weight:700;transition:transform .12s}.fsm-mbtn:active{transform:scale(.97)}'+
  '@media (max-width:900px){.fsm-body{gap:14px}.fz-kpis{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -12px;padding:2px 12px 8px;scroll-padding:12px;scrollbar-width:none}.fz-kpis::-webkit-scrollbar{display:none}.fz-kpi{flex:0 0 64%;scroll-snap-align:start}.fz-kpi.hero{flex-basis:84%}.fsd .chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.fsd .chips::-webkit-scrollbar{display:none}.fsd .chips .chip{flex:none;height:40px}.fsd .fsd-tabs{flex-wrap:nowrap}.fsd .fsd-tabs button{height:40px}}'+
  '@media (prefers-reduced-motion:reduce){.fz-kpi,.fz-need,.fz-hl,.fsm-q,.fsm-tile,.fsm-mbtn,.fsm-fab,.fsm .fsm-chip,.fsd .fsd-tabs button,.fsd .chips .chip,body .fsd .btn{transition:none}'+
    'button.fz-kpi:active,button.fz-kpi:hover,.fz-need:active,.fz-hl:active,.fsm-q:active,.fsm-tile:active,.fsm-mbtn:active,.fsm-fab:active,.fsm .fsm-chip:active,.fsd .fsd-tabs button:active,.fsd .chips .chip:active,body .fsd .btn:active{transform:none}}'
);
/* ---------- iPhone Duo aufgeklappt (Simon 28.12.2026): volle Breite, Kopf und Menü in zwei flachen Zeilen, Listen dichter, Tippflächen ab 40 px ----------
   .fsd-main löst sich auf (display:contents), damit Titelzeile (klebt oben) und Reiter untereinander stehen */
if(F.duoCss) F.duoCss(
  ':root #main .fsd.fsd-duo{display:flex;flex-direction:column;gap:12px;padding:0 calc(14px + env(safe-area-inset-right,0px)) 28px 14px;min-height:0}:root .fsd-duo>.fsd-main{display:contents}:root .fsd-duo>.fsd-main>*{min-width:0;margin-block:0}'+
  ':root #main .fsd-duo>.fsd-main>:is(.fsd-head,.fsd-dhead,.dhead){order:-3;margin:0 calc(-14px - env(safe-area-inset-right,0px)) -8px -14px;padding-left:14px}html.app-bar:root #main .fsd-duo>.fsd-main>:is(.fsd-head,.fsd-dhead,.dhead){padding-left:26px}'+
  ':root .fsd-duo>.fsd-dn{order:-2;display:grid;grid-template-columns:minmax(0,1fr);justify-items:stretch;gap:6px;min-width:0}:root .fsd-duo .fsd-dn .fsm-nav{position:static;margin:0;padding:0;background:none;backdrop-filter:none;-webkit-backdrop-filter:none;border:0;gap:4px}:root .fsd-duo .fsd-dn .fsm-nav>button{height:40px;min-height:40px;padding:0 13px}'+
  ':root .fsd-duo .fsd-ds{display:flex;gap:4px;border-bottom:1px solid var(--line)}:root .fsd-duo .fsd-ds button{height:40px;padding:0 13px;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;color:var(--ink-2);font:inherit;font-size:14px;font-weight:600;cursor:pointer}:root .fsd-duo .fsd-ds [aria-current]{color:var(--ink);font-weight:800;border-bottom-color:var(--glow)}'+
  /* Übersicht: „Braucht dich“ zweispaltig, vier Kennzahlen in einer Zeile */
  ':root .fsd-duo .fz-h2{margin:0 0 6px;font-size:15px}:root .fsd-duo .fz-needs-l{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}:root .fsd-duo .fz-need{min-height:58px;padding:8px 12px}:root .fsd-duo .fz-need:nth-child(2){border-top:0}:root .fsd-duo .fz-need:nth-child(even){border-left:1px solid var(--line)}:root .fsd-duo .fz-need:last-child:nth-child(odd){grid-column:1/-1}'+
  ':root .fsd-duo .fz-need-i{width:38px;height:38px;border-radius:12px}'+
  ':root .fsd-duo .fz-kpis{grid-template-columns:minmax(0,1.35fr) repeat(3,minmax(0,1fr));gap:10px}:root .fsd-duo .fz-kpi.hero{grid-column:auto}:root .fsd-duo .fz-kpi{padding:12px 14px;border-radius:18px}:root .fsd-duo .fz-kpi>b{font-size:21px}:root .fsd-duo .fz-kpi>i{font-size:12px;line-height:1.35}'+
  ':root .fsd-duo .fsd-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}:root .fsd-duo .fsd-grid>.fsd-card{min-height:0}'+
  /* Listen */
  ':root .fsd-duo .fsd-bar{padding:10px 12px;flex-wrap:nowrap}:root .fsd-duo .fsd-tabs{gap:5px;min-width:0;padding:0}:root .fsd-duo .fsd-tabs button{height:40px;padding:0 12px}:root .fsd-duo .fsd-q.f{flex:1 1 130px;min-width:110px;height:40px;font-size:16px}'+
  ':root .fsd-duo .fsd-t td{height:58px;padding:6px 10px}:root .fsd-duo .fsd-t th{padding:9px 10px}:root .fsd-duo .fsd-t.sm td{height:auto;padding:8px 0}'+
  ':root .fsd-duo .fsd-ic{gap:2px}:root .fsd-duo .fsd-ic :is(button,a){width:40px;height:40px;place-items:center;border-radius:12px;background:var(--sunk)}:root .fsd-duo .fsd-ic svg{width:19px;height:19px}'+
  ':root .fsd-duo .fsd-pager button{width:44px;height:44px;background:var(--sunk)}:root .fsd-duo .fsd-pager{padding:10px}'+
  ':root body .fsd-duo .btn.sm{height:40px;min-height:40px;font-size:13.5px}'+
  /* Vorlagen: Knöpfe in eigener Zeile statt drei übereinander in einer schmalen Spalte */
  ':root .fsd-duo .fsd-tv,:root .fsd-duo .fsd-tv tbody{display:block}:root .fsd-duo .fsd-tv thead{display:none}:root .fsd-duo .fsd-tv tr{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto auto 110px;gap:2px 14px;align-items:center;padding:12px 14px;border-top:1px solid var(--line)}:root .fsd-duo .fsd-tv tr:first-child{border-top:0}'+
  ':root .fsd-duo .fsd-tv td{height:auto;padding:0;border:0;hyphens:none}:root .fsd-duo .fsd-tv td.m{font-size:13.5px}:root .fsd-duo .fsd-tv td:nth-child(6){font-size:15.5px;font-weight:800}:root .fsd-duo .fsd-tv td:nth-child(7){grid-column:1/-1;padding-top:8px}:root .fsd-duo .fsd-tv td.empty{grid-column:1/-1}'+
  /* Belege: Kategorien als wischbare Zeile */
  ':root .fsd-duo .fsd-vou{grid-template-columns:minmax(0,1fr);gap:10px}:root .fsd-duo .fsd-cats{display:flex;gap:6px;padding:0;max-height:none;overflow-x:auto;scrollbar-width:none;background:none;box-shadow:none;border-radius:0}:root .fsd-duo .fsd-cat{flex:none;grid-template-columns:minmax(0,1fr);min-height:52px;max-width:200px;padding:7px 14px;border-radius:14px;background:var(--panel-solid,var(--panel))}:root .fsd-duo .fsd-cat svg{display:none}:root .fsd-duo .fsd-cat b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}:root .fsd-duo .fsd-cat.on{background:var(--glow-soft);box-shadow:inset 0 0 0 1.5px var(--glow)}'+
  /* Rechnung: PDF links, Angaben rechts */
  ':root #main .fsd-duo .fsd-detail{grid-template-columns:minmax(0,1fr) 330px;gap:12px}:root .fsd-duo .fsd-side{gap:10px}:root .fsd-duo .fsd-side .fsd-card{padding:12px 14px}:root .fsd-duo .fsd-nrbar b{font-size:16px}:root .fsd-duo .fsd-amt{margin-top:14px}:root .fsd-duo .fsd-rows>div{padding:9px 0}:root .fsd-duo .fsd-pdf iframe{height:calc(100vh - 130px);min-height:0}'+
  /* Bank: Konten in einer wischbaren Zeile */
  ':root .fsd-duo .k-head{margin:0 0 8px}:root .fsd-duo .k-head h2{font-size:15px}:root .fsd-duo .k-seg button{min-height:40px;padding:0 13px;font-size:13.5px}:root .fsd-duo .k-sort select{height:40px;min-height:40px}'+
  ':root .fsd-duo .k-grid:not(.list){grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(204px,1fr);gap:10px;margin:0 -14px;padding:4px 14px 6px;overflow-x:auto;scrollbar-width:none}:root .fsd-duo .k-grid:not(.list) .k-in{min-height:104px;padding:12px 14px}'+
  ':root .fsd-duo .k-ed button{min-height:40px;min-width:40px;justify-content:center}:root .fsd-duo .k-sw{flex-wrap:wrap}:root .fsd-duo .k-sw button{width:34px;height:34px}:root .fsd-duo .k-st[data-act]{position:relative}:root .fsd-duo .k-st[data-act]::after{content:"";position:absolute;inset:-10px}'+
  ':root .fsd-duo .kl-chip{min-height:40px;font-size:13px;padding:4px 13px}:root .fsd-duo .kl-r{padding:10px 12px}'+
  /* Kassenbuch: Formular in zwei statt drei Zeilen */
  ':root .fsd-duo .kbgrid{grid-template-columns:repeat(3,minmax(0,1fr))!important}'+
  /* Plattformen verrechnen: offene Posten zuerst; die Reiter darüber stehen schon im Menü */
  ':root .fsd-duo #zuVerrechnen{order:-1}:root .fsd-duo .subnav{display:none}'+
  /* Rechnung: Titel in die obere Leiste, Knöpfe darunter in einer Zeile – der wichtigste zuerst */
  ':root #main .fsd.fsd-duo>.fsd-main>.fsd-head.fsd-dhead>div.fsd-dt:first-child{display:flex;align-items:center;gap:8px;min-width:0}:root .fsd-duo .fsd-dt .fsd-back{flex:none;width:40px;height:40px}:root #main .fsd-duo .fsd-dt h1{min-width:0;overflow:hidden;text-overflow:ellipsis}'+
  ':root .fsd-duo .fsd-lead{margin:-2px 0 0;font-size:13.5px;line-height:1.45;color:var(--ink-2)}'+
  /* Mahnstufe ganz lesbar, „Mahnen“ darunter bündig; Angebote: Aktionen in einer Reihe */
  ':root .fsd-duo .fsd-t td.c-due .fsd-dunl{max-width:none;width:max-content;overflow:visible;white-space:normal;max-inline-size:170px}:root .fsd-duo .fsd-dunl+.k-mahn{margin:4px 0 0}:root .fsd-duo .fsd-tv .sub{max-width:none;overflow:visible}'+
  ':root .fsd-duo .ku-oa{max-width:none;flex-wrap:nowrap;gap:5px}:root .fsd-duo .ku-oa .btn{padding-inline:9px;font-size:13px}'+
  ':root .fsd-duo .fsd-dn .fsm-nav{justify-content:flex-start}:root .fsd-duo .chseg button{min-height:40px;padding:0 13px}:root .fsd-duo :is(.ku-sh .ku-h2,.ku-sh .btn){display:none}'+
  ':root .fsd-duo .fsd-tc .fsd-bar .fsd-q.f[data-fq="tx"]{flex:1 1 200px;width:auto;max-width:none}:root .fsd-duo .kbgrid .btn{justify-content:center}'+
  ':root .fsd-duo .fsd-abgl{display:contents}:root .fsd-duo .fsd-abgl>*{min-width:0;margin-block:0}:root #main .fsd-duo .fsd-abgl>.dhead{order:-3;margin:0 calc(-14px - env(safe-area-inset-right,0px)) -8px -14px}'
);
/* Zugeklappt: Reiter und Umschalter gut treffbar, Tabellen-Karten ohne leere Zeilen, nichts läuft rechts hinaus */
F.css('@media (max-width:900px){'+
  ':root .fsm .fsm-nav>button,:root .fsm :is(.k-seg,.chseg) button{height:40px;min-height:40px}:root .fsm .fsd-tabs button{min-height:40px}'+
  ':root .fsm .fsm-wide{display:flex;flex-direction:column;gap:14px;overflow-x:clip}:root .fsm .fsm-wide>*{min-width:0;margin-block:0}:root .fsm .fsd-head{gap:8px}'+
  ':root .fsm :is(.ku-sh .ku-h2,.ku-sh .btn){display:none}'+
  ':root .fsm table.mcards.fsd-t td{height:auto;min-height:0}:root .fsm table.mcards.fsd-t tr{gap:8px 14px}:root .fsm table.mcards.fsd-t td .sub{white-space:normal;overflow:visible}:root .fsm table.mcards.fsd-t td a{display:inline-block;min-height:28px}'+
  ':root .fsm .kbgrid{grid-template-columns:repeat(2,minmax(0,1fr))!important}:root .fsm .kbgrid :is(.fl:nth-child(4),.fl:nth-child(5),.btn){grid-column:1/-1}:root .fsm .kbgrid .btn{justify-content:center;min-height:48px}:root .fsm .kbgrid .fl:nth-child(3){grid-column:1/-1;order:-1}'+
  ':root .fsm .fsm-body>.fsm-chips{max-width:none;scroll-padding:0 12px}:root .fsm .dn-acts{display:grid;grid-template-columns:1fr 1fr;flex:1 1 100%}:root .fsm .dn-acts .btn{justify-content:center;min-height:42px}'+
  ':root .fsm .fsm-new{grid-template-columns:minmax(0,1fr) 48px}:root .fsm .fsm-new>.btn{width:48px;padding:0;justify-content:center}:root .fsm .fsm-new>.btn svg{width:22px;height:22px}'+
  /* Bankregeln: ↑ und ✕ rechts oben neben dem Namen, darunter die zwei Aktionen */
  ':root .br-list .mr-row{position:relative}:root .br-list .mr-main{padding-right:44px}:root .br-list .mr-row:has([data-act^="brup:"]) .mr-main{padding-right:88px}:root .br-list .mr-btns>.btn{flex:1 1 0;justify-content:center}:root .br-list .mr-btns>.btn.icon{position:absolute;top:10px;right:10px;flex:none;width:40px;min-width:40px;height:40px;min-height:40px;padding:0;background:none;border-color:transparent}:root .br-list .mr-btns>.btn.icon[data-act^="brup:"]{right:52px}'+
  ':root .fsm .fsd-abgl{display:flex;flex-direction:column;gap:14px}:root .fsm .fsd-abgl>*{margin-block:0;min-width:0}:root .fsm .fsd-abgl>.subnav{display:none}:root .fsm .fsd-abgl>#zuVerrechnen{order:-1}:root .fsm .fsd-abgl>.mh{order:-2}'+
'}');
/* Archiv: langer Text bricht um, „ZIP“ bleibt in jeder Breite sichtbar */
F.css('.fsd-ar>div{align-items:center;flex-wrap:nowrap}.fsd .fsd-ar dt{flex:1 1 0;min-width:0}.fsd-ar dt b{display:block;color:var(--ink);font-size:16px}.fsd-ar dd{flex:none}');
})();
