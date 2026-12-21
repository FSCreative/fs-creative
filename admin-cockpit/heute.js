/* Ansicht „Heute“ im neuen Cockpit-Design (Simon 03.12.2026, wie der Druckshop): Gruß + Datum als Seitenkopf (F.head), darunter eine
   kompakte Leiste mit Uhr, Wetter und 4-Tage-Vorschau; „Braucht dich“ (die offenen Einträge aller Module, F.feedItems), Kennzahlen als
   Karten (Haupt-Kachel Indigo = Umsatz im Monat, am Handy wischbar), „Überblick“ (Websites, Fotobox, kochdu, Druckshop),
   Schnellaktionen als Kachel-Reihe und die übrigen Abschnitte (Termine, Druck, Aufgaben, Post, Plattformen, Aufträge, Einkommen) als Karten.
   Desktop: links Braucht dich/Kennzahlen/Überblick/Post/Plattformen/Aufträge/Einkommen, rechts Schnellaktionen/Termine/Druck/Aufgaben.
   Handy: eine Spalte – Leiste, Braucht dich, Kennzahlen, Schnellaktionen, Termine, Druck, Überblick, Aufgaben, Post, Plattformen, Einkommen. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, eur=F.eur, eur0=F.eur0, de=F.de, deShort=F.deShort;
var SRC={website:"Websites",kochdu:"kochdu",valuero:"VALUERO",blitzdings:"Blitzdings",kantineur:"Kantineur"};
F.SRC=SRC;
F.isInbox=function(m){ return /^inbox$/i.test(m.folder||"INBOX"); };
F.unreadMails=function(){ return F.D?F.D.mail.messages.filter(function(m){ return !m.read && F.isInbox(m); }):[]; };
F.newLeads=function(){ return F.D?F.D.leads.filter(function(l){ return (l.stage||"anfrage")==="anfrage"; }):[]; };
F.siteBad=function(s){ return s.up===false||/FAILED|CRASHED/.test(s.status||""); };

/* Symbole aus dem Alpenglas-Satz – nur als Ersatz, falls core.js sie (noch) nicht mitbringt */
var ICF={
  sparkle:'<path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  send:'<path d="M21 3 10.5 13.5"/><path d="M21 3 14.5 21l-4-7.5L3 9.5z"/>',
  chevR:'<path d="m9 6 6 6-6 6"/>',
  chevD:'<path d="m6 9 6 6 6-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  plug:'<path d="M9 2v6M15 2v6"/><path d="M6 8h12v4a6 6 0 0 1-12 0z"/><path d="M12 18v4"/>',
  checkCircle:'<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  alertCircle:'<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
  cloud:'<path d="M7 19h10a4.5 4.5 0 0 0 .5-9 6 6 0 0 0-11.5 1.6A3.8 3.8 0 0 0 7 19z"/>',
  cloudSun:'<path d="M9 2.5v1.5M3.5 8H5M4.9 3.9l1 1M14.1 3.9l-1 1"/><path d="M6.3 11a3.5 3.5 0 0 1 6.1-3.6"/><path d="M8 20h9a4 4 0 0 0 .4-8 5 5 0 0 0-9.5 1.4A3.3 3.3 0 0 0 8 20z"/>',
  snow:'<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
  rain:'<path d="M7 15h10a4.5 4.5 0 0 0 .5-9 6 6 0 0 0-11.5 1.6A3.8 3.8 0 0 0 7 15z"/><path d="m8.5 18-1 3M12.5 18l-1 3M16.5 18l-1 3"/>',
  fog:'<path d="M4 8h16M3 12h18M5 16h14M8 20h8"/>',
  storm:'<path d="M7 15h10a4.5 4.5 0 0 0 .5-9 6 6 0 0 0-11.5 1.6A3.8 3.8 0 0 0 7 15z"/><path d="m12.5 15-2 3.5h3l-2 3.5"/>'
};
Object.keys(ICF).forEach(function(k){ if(!F.icons[k]) F.icons[k]=ICF[k]; });

/* Basis-Einträge für "Heute" */
F.feed(function(){
  var D=F.D, out=[], today=D.today;
  F.newLeads().forEach(function(l){ out.push({id:"lead:"+l.id,rank:1,sev:"glow",icon:"lead",tag:["glow","Neue Anfrage"],t:(l.company?l.company+" · ":"")+l.name,d:(l.topic||"Anfrage")+(l.entwurf?" · möchte einen Gratis-Entwurf":"")+(l.source?" · über "+l.source:"")+" · "+F.ago(l.created),acts:[["Kundenakte","lead:"+l.id],["Antworten","replylead:"+l.id,"primary"]]}); });
  var sev=D.sev;
  /* Überfällige Rechnung: „Details“ öffnet die Rechnungsseite (fin:invd), Zahlungseingang über den bestehenden Dialog (gebucht wird erst dort) */
  if(sev) sev.invoices.filter(function(i){return i.overdue&&i.open>0.005&&!i.cancelled&&i.type!=="SR";}).forEach(function(i){
    /* Simon 21.12.2026: „Erinnern“ ist die Hauptaktion (öffnet den bestehenden Dialog, erstellt noch nichts), „Ist bezahlt“ steht daneben, ein Klick auf die Zeile zeigt die Rechnung */
    var det=(F.actions.fin?"fin:invd:":"sdinv:")+i.id, rem=i.type==="RE"||i.type==="AR", stufe=+i.dunning||0;
    out.push({id:"inv:"+i.id,grp:"inv",sum:+i.open||0,rank:2,sev:"bad",icon:"euro",tag:["bad","Überfällig"],t:(i.contact||"Kunde")+" · "+(i.nr||"Entwurf"),d:eur(i.open)+" offen · fällig seit "+de(i.due)+(stufe?" · "+stufe+"-mal erinnert":""),body:["Details",det],
      acts:(rem?[["Erinnern","sdremind:"+i.id,"primary"]]:[]).concat([["Ist bezahlt","book:"+i.id,rem?"s2":"primary"],["Details",det]])}); });
  (D.sites||[]).forEach(function(s){
    if(/FAILED|CRASHED/.test(s.status||"")) out.push({id:"rw:"+s.key,rank:2,sev:"bad",icon:"alert",tag:["bad","Deploy"],t:"Deploy fehlgeschlagen: "+s.name,d:"Railway · letzter Versuch "+(s.lastDeploy?F.ago(s.lastDeploy):""),acts:[["Websites","go:web"]]});
    else if(s.up===false&&(s.active||!s.own)) out.push({id:"down:"+s.key,rank:2,sev:"bad",icon:"alert",tag:["bad","Offline"],t:s.name+" ist nicht erreichbar",d:s.domain||"",acts:s.url?[["Öffnen","url:"+s.url]]:[]});
  });
  // Plattform-Abgleich („Zu verrechnen“) bewusst nicht mehr unter „Zu erledigen“ – kochdu & Co. rechnen automatisch ab
  /* Mail eines bekannten Kunden (Postfach: F.M.custOf) bekommt zusätzlich „Kundenakte“ */
  F.unreadMails().filter(function(m){ return !m.answered && (Date.now()-Date.parse(m.date||0))<14*864e5; }).slice(0,8).forEach(function(m){
    var c=null; try{ c=F.M&&F.M.custOf?F.M.custOf(m):null; }catch(e){ c=null; }
    var acts=[["Lesen","mail:"+m.id,"primary"]]; if(c&&c.lead) acts.push(["Kundenakte","lead:"+c.lead.id]);
    out.push({id:"mail:"+m.id,grp:"mail",rank:4,sev:"info",icon:"post",tag:["info","Mail"],t:(m.fromName||m.from||"")+": „"+(m.subject||"(kein Betreff)")+"“",d:F.ago(m.date)+" · ungelesen"+(c&&c.lead?" · Kunde: "+(c.lead.company||c.lead.name||""):""),acts:acts}); });
  /* Bankumsätze & Entwürfe: Feed kommt aus sevdesk.js (Dateiname historisch) */
  return out;
});

/* Hinweis „Auftrag abgeschlossen, aber keine Rechnung“ – nur ein Hinweis mit Knopf, nie automatisch eine Rechnung.
   Gilt nur für Aufträge, die ihre Belege kennen (project.docs) oder ab heute angelegt wurden; ältere Aufträge bleiben wie bisher still.
   Als verrechnet gilt: verknüpfte Rechnung (nicht storniert) oder eine Rechnung an den Buchhaltungs-Kontakt des Leads seit Auftragsbeginn. */
var NOINV_FROM=Date.parse("2026-10-28T00:00:00");
function projBilled(p){
  var inv=(F.D.sev&&F.D.sev.invoices)||[], byId=function(id){ return inv.find(function(i){ return String(i.id)===String(id); }); };
  if((Array.isArray(p.docs)?p.docs:[]).some(function(d){ if(!d||d.kind!=="invoice") return false; var i=byId(d.docId!=null?d.docId:d.id); return !i||(!i.cancelled&&i.type!=="SR"); })) return true;
  var ld=p.leadId&&(F.D.leads||[]).find(function(l){ return l.id===p.leadId; }), cid=p.contactId||(ld&&ld.contactId), from=p.created?F.ymd(new Date(+p.created)):"";
  return !!(cid&&inv.some(function(i){ return String(i.contactId)===String(cid)&&!i.cancelled&&i.type!=="SR"&&i.type!=="MA"&&(!from||String(i.date||"")>=from); }));
}
F.feed(function(){
  var A=F.D.auftraege, ok=F.ls("fsc_noinv_ok")||{}; if(!A||!Array.isArray(A.projects)||!F.D.sev) return [];
  return A.projects.filter(function(p){ return p&&p.status==="abgeschlossen"&&p.id!=="pdruckshop"&&!ok[p.id]&&(Array.isArray(p.docs)||(+p.created||0)>=NOINV_FROM)&&!projBilled(p); }).slice(0,5).map(function(p){
    return {id:"noinv:"+p.id,rank:3,sev:"warn",icon:"euro",tag:["warn","Rechnung fehlt"],t:"Auftrag abgeschlossen: "+p.name,d:(p.customer?p.customer+" · ":"")+"noch keine Rechnung verknüpft",
      acts:[["Rechnung erstellen","tkinvoice:"+p.id,"primary"],["Auftrag","tkprojopen:"+p.id],["Keine nötig","hnoinv:"+p.id]]}; });
});
F.action("hnoinv",function(id){ var ok=F.ls("fsc_noinv_ok")||{}; ok[id]=Date.now(); F.ls("fsc_noinv_ok",ok); F.toast("Ausgeblendet – für diesen Auftrag kommt kein Hinweis mehr"); F.render(); });

/* „Meine Aufgaben“ (früher To-Dos): offene Aufgaben aus „Aufgaben“, nächste Frist zuerst; Haken = erledigt (mit Rückgängig), + legt eine Aufgabe ohne Auftrag an */
function openTasks(){ var T=(F.D.auftraege&&F.D.auftraege.tasks)||[]; return T.filter(function(x){ return x.status!=="erledigt"&&!(F.tkIsLeadInq&&F.tkIsLeadInq(x)); }).sort(function(a,b){ var pa=a.prio==="dringend"?0:a.prio==="hoch"?1:2, pb=b.prio==="dringend"?0:b.prio==="hoch"?1:2; return String(a.due||"9999").localeCompare(String(b.due||"9999"))||pa-pb; }); }
F.taskList=function(n){ var t=F.D.today, arr=openTasks().slice(0,n||8), P=(F.D.auftraege&&F.D.auftraege.projects)||[];
  return arr.length?arr.map(function(x){ var p=P.find(function(y){ return y.id===x.projectId; });
    return '<div class="tdrow"><input type="checkbox" data-tkdone="'+esc(x.id)+'" aria-label="Erledigt"><button type="button" class="todo-t" data-act="tkopen:'+esc(x.id)+'" title="'+esc(x.title||"")+'">'+esc(x.title||"")+(x.due?' <span class="due'+(x.due<t?" late":"")+'">'+(x.due<t?"überfällig · ":"")+de(x.due)+'</span>':'')+(p?' <span class="due">· '+esc(p.name)+'</span>':'')+'</button></div>'; }).join(""):'<div class="empty">Keine offenen Aufgaben.</div>'; };
F.taskAdd=function(){ return '<form class="todo-add" data-form="todo"><input class="f" name="text" placeholder="Neue Aufgabe …" aria-label="Neue Aufgabe" required><input class="f" type="date" name="due" aria-label="Fällig am" style="max-width:150px"><button class="btn primary" type="submit" aria-label="Aufgabe anlegen">+</button></form>'; };
F.form("todo",function(f){ var txt=f.text.value.trim(); if(!txt) return; F.addTodo({text:txt,due:f.due.value||""}).then(function(j){ if(j&&j.ok) F.toast("Aufgabe angelegt",false,"Ansehen",function(){ F.go("auftraege"); }); }); });
F.listen("change","[data-tkdone]",function(el){ var id=el.getAttribute("data-tkdone"), T=(F.D.auftraege&&F.D.auftraege.tasks)||[], x=T.find(function(y){ return y.id===id; }); if(!x||!F.tkApi) return;
  if(x.print){ el.checked=false; F.toast("Druckaufträge schließt du auf der Druck-Seite ab",true); return; }
  var prev=x.status; F.tkApi("task.move",{id:id,status:"erledigt"}).then(function(j){ if(j&&j.ok) F.toast("Erledigt ✓",false,"Rückgängig",function(){ F.tkApi("task.move",{id:id,status:prev}); }); }); });

/* ---------- Hilfen ---------- */
function p2(n){ return String(n).padStart(2,"0"); }
function hhmm(d){ return p2(d.getHours())+":"+p2(d.getMinutes()); }
function isMob(){ return window.innerWidth<=900; }
function greet(){ var h=new Date().getHours(); return h<11?"Guten Morgen":h<17?"Hallo":"Guten Abend"; }
function openTxt(n){ return n?n+(n===1?" Sache offen":" Sachen offen"):"alles erledigt"; }
function c2e(c){ return (+c||0)/100; }
function byDateDesc(a,b){ return String(b.date||"").localeCompare(String(a.date||"")); }
/* eine Karte darf nie die ganze Seite mitreißen */
function safe(fn){ try{ return fn()||""; }catch(e){ console.error(e); return ""; } }
function dayShort(iso){ var t=F.D.today; if(iso===t) return "Heute"; var d1=new Date(t+"T12:00:00"); d1.setDate(d1.getDate()+1); if(iso===F.ymd(d1)) return "Morgen";
  return new Date(iso+"T12:00:00").toLocaleDateString("de-AT",{weekday:"short",day:"numeric",month:"numeric"}); }
function hdr(title,right){ return '<div class="hx-h"><h2>'+esc(title)+'</h2>'+(right||'')+'</div>'; }
function lnk(label,attr){ return '<button type="button" class="link hx-lk" '+attr+'>'+esc(label)+F.svg("chevR")+'</button>'; }
/* Symbol mit Ersatz, falls ein Modul einen unbekannten Namen liefert */
function ic(k,fb){ return F.svg(Object.prototype.hasOwnProperty.call(F.icons,k)?k:(fb||"alertCircle")); }
/* Farbton der Symbol-Kachel aus dem Schweregrad (info → glow) */
var TONE={bad:"bad",warn:"warn",glow:"glow",info:"glow",ok:"ok"};
function tone(s){ return TONE[s]||"glow"; }
/* Reihenfolge wie F.feedItems (Rang), bei gleichem Rang zuerst Kritisches */
var SEVO={bad:0,warn:1,glow:2,info:3,ok:4};
function sevo(x){ var v=SEVO[x.sev]; return v==null?5:v; }
function feedSorted(){ return F.feedItems().map(function(x,i){ return [x,i]; }).sort(function(a,b){ return (a[0].rank-b[0].rank)||(sevo(a[0])-sevo(b[0]))||(a[1]-b[1]); }).map(function(p){ return p[0]; }); }
/* Gleichartiges zusammenfassen (Simon 21.12.2026: „Braucht dich“ kürzer): überfällige Rechnungen und ungelesene Mails je eine Zeile zum Aufklappen, größte Beträge zuerst */
var GRP={inv:{icon:"euro",sev:"bad",t:function(l){ return l.length+" Rechnungen überfällig"; },d:function(l){ return eur(l.reduce(function(a,x){ return a+x.sum; },0))+" offen · größte: "+l[0].t; },all:["Alle in Finanzen","sdtab:rechnungen|overdue"]},
  mail:{icon:"post",sev:"info",t:function(l){ return l.length+" ungelesene Mails"; },d:function(l){ return l.map(function(x){ return x.t.split(": „")[0]; }).filter(function(n,i,a){ return a.indexOf(n)===i; }).slice(0,3).join(", "); },all:["Postfach öffnen","go:post"]}};
function grouped(f){ var by={}, out=[];
  f.forEach(function(x){ if(x.grp&&GRP[x.grp]) (by[x.grp]=by[x.grp]||[]).push(x); });
  f.forEach(function(x){ var l=x.grp&&by[x.grp]; if(!l||l.length<2){ out.push(x); return; } if(l.done) return; l.done=1;
    var g=GRP[x.grp], s=l.slice(); if(x.grp==="inv") s.sort(function(a,b){ return b.sum-a.sum; });
    out.push({id:"grp:"+x.grp,key:x.grp,items:s,rank:x.rank,sev:g.sev,icon:g.icon,t:g.t(s),d:g.d(s),all:g.all}); });
  return out; }
F.action("hgrp",function(k){ var o=F.UI.feedGrp=F.UI.feedGrp||{}; o[k]=!o[k]; F._forceRender=true; F.render(); });
/* Initialen + Farbe aus dem Namen (Posteingang) */
function initials(name){ var s=String(name||"").replace(/["'„“”()<>]/g," ").trim(); if(s.indexOf("@")>0) s=s.split("@")[0].replace(/[._+-]+/g," ");
  var w=s.split(/\s+/).filter(function(x){ return /[0-9A-Za-zÀ-ž]/.test(x); });
  var a=w.length>1?w[0].charAt(0)+w[1].charAt(0):(w[0]||"?").slice(0,2); return a.toUpperCase(); }
function avc(name){ var s=String(name||""), h=0; for(var i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))|0; return "c"+(Math.abs(h)%6); }

/* ---------- Kopf: Gruß + Datum (F.head), darunter kompakte Leiste mit Uhr, Wetter, Vorschau und Hinweis-Chips ---------- */
/* Die Uhr bleibt im HTML leer und wird nur vom eigenen Takt befüllt – so baut die Uhr die Seite nie neu auf */
function wxLine(){ var w=F.D.weather; if(!w||w.temp==null||!isFinite(+w.temp)) return "";
  var parts=[w.place||"",Math.round(+w.temp)+"°",w.text||""];
  if(w.min!=null&&w.max!=null&&isFinite(+w.min)&&isFinite(+w.max)) parts.push(Math.round(+w.min)+"° bis "+Math.round(+w.max)+"°");
  if(w.snowLine!=null&&isFinite(+w.snowLine)&&+w.snowLine>0) parts.push("Schneefallgrenze "+Math.round(+w.snowLine).toLocaleString("de-AT")+" m");
  var txt=parts.filter(Boolean).join(" · ");
  return '<span class="hx-wx" title="'+esc(txt)+'">'+F.svg(Object.prototype.hasOwnProperty.call(F.icons,w.icon)?w.icon:"cloud")+'<span>'+esc(txt)+'</span></span>'; }
/* Vorschau heute + 3 Tage (Wunsch Simon 31.10.2026): Symbol, Höchst/Tiefst, Regenrisiko ab 30 %.
   Simon 04.12.2026: ausgebaut – Niederschlagsmenge, bei Schnee Neuschnee + erwartete Schneehöhe, Schneefallgrenze an Niederschlagstagen */
var WX_DROP='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5c3.2 4 5.5 7.1 5.5 10a5.5 5.5 0 0 1-11 0c0-2.9 2.3-6 5.5-10z"/></svg>';
var WX_FLAKE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2.5L15 4M9 20l3-2.5 3 2.5"/></svg>';
function wxNum(v,d){ var n=Number(v); return d?n.toLocaleString("de-AT",{maximumFractionDigits:d}):String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,"."); }
function wxPrec(d){ var mm=+d.mm, cm=+d.snow, sl=d.snowLine!=null&&isFinite(+d.snowLine)?+d.snowLine:null, sd=d.snowDepth!=null&&isFinite(+d.snowDepth)?+d.snowDepth:null, main="", ex=[];
  if(cm>0){ main='<em class="hx-pr sn">'+WX_FLAKE+wxNum(cm)+' cm neu</em>'; }
  else if(mm>0) main='<em class="hx-pr">'+WX_DROP+wxNum(mm,1)+' mm</em>';
  else if(d.mm!=null||d.snow!=null) main='<em class="hx-pr dry">trocken</em>';
  if((cm>0||mm>0)&&sl!=null) ex.push(sl<=1000?"Schnee bis ins Tal":"Grenze "+wxNum(sl)+" m");
  if(cm>0&&sd!=null&&sd>0) ex.push("Schneehöhe "+wxNum(sd)+" cm");
  return main+(ex.length?'<em class="hx-fx">'+esc(ex.join(" · "))+'</em>':''); }
function wxDays(){ var ds=(F.D.weather&&F.D.weather.days)||[]; if(ds.length<2) return "";
  return '<div class="hx-fc" role="list" aria-label="Wetter der nächsten Tage">'+ds.slice(0,4).map(function(d,i){
    var dt=new Date(d.date+"T12:00:00"), lbl=i===0||d.date===F.D.today?"Heute":dt.toLocaleDateString("de-AT",{weekday:"short"}).replace(/\.$/,""), ok=d.max!=null&&d.min!=null, rain=d.pop!=null&&d.pop>=30;
    var t=dt.toLocaleDateString("de-AT",{weekday:"long",day:"numeric",month:"numeric"})+": "+(d.text||"")+(ok?", "+d.min+"° bis "+d.max+"°":"")+(d.pop!=null?", Niederschlag "+d.pop+" %":"")+
      (+d.mm>0?", "+wxNum(d.mm,1)+" mm":"")+(+d.snow>0?", Neuschnee "+wxNum(d.snow)+" cm":"")+(d.snowDepth>0&&+d.snow>0?", Schneehöhe "+wxNum(d.snowDepth)+" cm":"")+(d.snowLine!=null&&(+d.mm>0||+d.snow>0)?", Schneefallgrenze "+wxNum(d.snowLine)+" m":"");
    return '<span class="hx-fd" role="listitem" title="'+esc(t)+'"><span class="hx-fh"><b>'+esc(lbl)+'</b>'+F.svg(Object.prototype.hasOwnProperty.call(F.icons,d.icon)?d.icon:"cloud")+'</span>'+
      (ok?'<span class="hx-ft">'+d.max+'°<i>/'+d.min+'°</i></span>':'')+'<span class="hx-fp">'+wxPrec(d)+(rain?'<i class="hx-pop">'+d.pop+' %</i>':'')+'</span></span>'; }).join("")+'</div>'; }
function chips(){ var out="", nl=F.newLeads().length, cust=(F.D.sites||[]).filter(function(s){ return !s.own&&s.active; }), bad=cust.filter(F.siteBad).length;
  if(nl) out+='<button type="button" class="hx-chip glow" data-go="kunden">'+nl+(nl===1?" neue Anfrage":" neue Anfragen")+'</button>';
  if(bad) out+='<button type="button" class="hx-chip bad" data-go="web">'+bad+(bad===1?" Website mit Problem":" Websites mit Problem")+'</button>';
  return out; }
function headHtml(f){ var dl=new Date().toLocaleDateString("de-AT",{weekday:"long",day:"numeric",month:"long"});
  return F.head(esc(greet())+", Simon",esc(dl)+" · "+esc(openTxt(f.length))); }
function topHtml(){ var ch=safe(chips);
  /* Simon 03.12.2026: „Die Stadt aber lassen bitte“ – die gezeichnete Montafon-Landschaft mit Dorf (zwetter.js hängt sich an .ag-hero) liegt hinter dieser Karte */
  /* Simon 04.12.2026: am Desktop Uhr + Wetter untereinander in einer Glas-Karte (.hx-glass), dahinter das ganze breite Bild; am Handy wie bisher (display:contents) */
  return '<div class="hx-strip ag-hero"><div class="hx-glass"><div class="hx-now ag-greet"><time class="hx-clock ag-clock" id="agClock"></time>'+safe(wxLine)+'</div>'+safe(wxDays).replace('class="hx-fc"','class="hx-fc ag-fc4"')+'</div>'+(ch?'<div class="hx-chips">'+ch+'</div>':'')+'</div>'; }
/* Schnellaktionen (gleich wie „+ Neu“ oben, plus Beleg) als Kachel-Reihe: Symbol-Kachel + Text */
function scanIn(cap){ return '<input type="file" class="fsd-scan" accept="image/*,application/pdf"'+(cap?' capture="environment"':'')+' multiple hidden>'; }
var QA=[["compose","mail","Neue Mail","glow"],["newevent:","cal","Termin","ok"],["newinvoice","inv","Rechnung","warn"]];
function quickHtml(mob){ return '<section class="hx-quick" aria-label="Schnellaktionen">'+QA.map(function(q){ return '<button type="button" class="hx-q" data-act="'+q[0]+'"><span class="hx-qi '+q[3]+'">'+F.mxIc(q[1])+'</span><span>'+q[2]+'</span></button>'; }).join("")+
  '<label class="hx-q" role="button" tabindex="0"><span class="hx-qi glow">'+F.mxIc("cam")+'</span><span>'+"Beleg"+'</span>'+scanIn(mob)+'</label></section>'; }
F.listen("keydown","label.hx-q,label.ag-q,label.ag-qs",function(el,e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); var i=el.querySelector("input"); if(i) i.click(); } });
/* Hinweis, wenn Verbindungen gestört sind (Daten aus /admin/api/cockpit → connections) – erster Eintrag in „Braucht dich“ */
function connNote(){ var c=F.D.connections; if(!c||!(+c.error>0)) return "";
  var p=(c.problems||[]).filter(function(x){ return x&&x.state==="error"; }).map(function(x){ return x.label; }).filter(Boolean), n=+c.error;
  return '<button type="button" class="hx-need hx-conn" data-act="'+(F.actions.conn?"conn":"settings")+'"><span class="hx-ni bad">'+F.svg("plug")+'</span><span class="hx-nb"><span class="t">'+n+(n===1?" Verbindung gestört":" Verbindungen gestört")+'</span><span class="d">'+esc(p.slice(0,3).join(", ")||"Details ansehen")+'</span></span>'+F.svg("chevR")+'</button>'; }

/* ---------- Überblick (früher „Für dich, jetzt“, Wunsch Simon 29.10.2026): Kacheln – Websites online, nächste Blitzdings-Buchung,
   kochdu-Provisionen vom Vortag (montags Freitag bis Sonntag), Druckshop-Marge ---------- */
function snoozeBtn(x){ return '<button type="button" class="btn icon" data-snooze="'+esc(x.id)+'" title="Bis morgen ausblenden" aria-label="Bis morgen ausblenden">'+F.svg("close")+'</button>'; }
function tileHtml(o){ var tn=o.cls==="bad"?"bad":o.cls==="ok"?"ok":"glow";
  return '<button type="button" class="hx-tile'+(o.cls?" "+o.cls:"")+'" data-act="'+esc(o.act)+'"><span class="hx-tt"><span class="hx-ti '+tn+'">'+ic(o.icon,"sparkle")+'</span><span class="hx-tk">'+esc(o.k)+'</span>'+(o.tag?'<span class="tag '+esc(o.tag[0])+'">'+esc(o.tag[1])+'</span>':'')+'</span>'+
  '<b class="hx-tv">'+esc(o.v)+'</b><span class="hx-td" title="'+esc(o.d)+'">'+esc(o.d)+'</span></button>'; }
function dShort(iso){ return new Date(iso+"T12:00:00").toLocaleDateString("de-AT",{weekday:"short",day:"numeric",month:"short"}); }
function siteTile(){
  var all=(F.D.sites||[]).filter(function(s){ return !s.hidden; }), mon=all.filter(function(s){ return s.up!=null; }), bad=all.filter(F.siteBad);
  if(!all.length) return tileHtml({k:"Websites",icon:"web",v:"Lade …",d:"Railway & Cloudflare",act:"go:web"});
  return tileHtml({k:"Websites",icon:"web",cls:bad.length?"bad":"ok",tag:bad.length?["bad",bad.length+" Problem"+(bad.length===1?"":"e")]:["ok","OK"],act:"go:web",
    v:bad.length?bad.length+(bad.length===1?" Website gestört":" Websites gestört"):"Alle online",
    d:bad.length?bad.map(function(s){ return s.name+(s.up===false?" offline":" Deploy fehlgeschlagen"); }).join(" · "):mon.length+" Websites geprüft · keine Störung"}); }
function blitzTile(){
  var bz=F.D.platforms&&F.D.platforms.blitzdings, t=F.D.today;
  if(!bz) return tileHtml({k:"Blitzdings",icon:"kal",v:"Nicht verbunden",d:"Buchungen können nicht geladen werden",act:"pltab:blitz"});
  var n=(bz.upcoming||[]).filter(function(b){ return String(b.eventDate||"").slice(0,10)>=t; }).sort(function(a,b){ return String(a.eventDate).localeCompare(String(b.eventDate)); })[0];
  if(!n) return tileHtml({k:"Nächste Fotobox",icon:"kal",v:"Keine Buchung",d:"In nächster Zeit ist nichts gebucht",act:"pltab:blitz"});
  var d=String(n.eventDate).slice(0,10), dd=Math.round((new Date(d+"T12:00:00")-new Date(t+"T12:00:00"))/864e5), pk=n.package&&typeof n.package==="object"?n.package.name:n.package;
  return tileHtml({k:"Nächste Fotobox",icon:"kal",tag:dd<=2?["warn",dd===0?"heute":dd===1?"morgen":"übermorgen"]:["grey","in "+dd+" Tagen"],act:n.id!=null?"bzopen:"+n.id:"pltab:blitz",
    v:dShort(d)+(n.customerName?" · "+n.customerName:""),d:[pk,n.eventLocation||n.location].filter(Boolean).join(" · ")||"Blitzdings-Buchung"}); }
function druckTile(){
  var M=F.prMargin?F.prMargin():null;
  if(!M) return tileHtml({k:"Druckshop-Marge",icon:"printer",v:"Lade …",d:"Bestellungen im Druckshop",act:"go:print"});
  var m=M.m||{}, y=M.y||{}, mon=new Date(F.D.today+"T12:00:00").toLocaleDateString("de-AT",{month:"long"});
  /* Durchsicht 19.11.2026: kurzer Titel (wurde abgeschnitten), klar „Marge“ beim Betrag, ohne verwirrenden Jahreswert */
  return tileHtml({k:"Druckshop",icon:"printer",tag:["grey",mon],act:"go:print",v:eur(m.margin||0),
    d:"Marge · "+(m.n||0)+((m.n||0)===1?" Bestellung":" Bestellungen")+" · "+eur(m.net||0)+" Umsatz netto"}); }
function kochduTile(){
  var kd=F.D.kochduDay; if(!kd) return tileHtml({k:"kochdu-Provision",icon:"euro",v:"Nicht verbunden",d:"kochdu-Statistik fehlt",act:"pltab:kochdu"});
  var when=kd.weekend?"Fr–So, "+de(kd.from).slice(0,6)+"–"+de(kd.to).slice(0,6):"gestern, "+dShort(kd.to);
  if(!kd.ready) return tileHtml({k:"kochdu-Provision",icon:"euro",v:"Ab "+dShort(kd.since),d:"Der Tagesstand wird jede Nacht gemerkt – dann siehst du hier "+(kd.weekend?"Fr–So":"den Vortag"),act:"pltab:kochdu"});
  return tileHtml({k:"kochdu-Provision",icon:"euro",tag:["grey",kd.weekend?"Wochenende":"Vortag"],v:eur(c2e(kd.cents)),d:when+" · bar "+eur(c2e(kd.bar))+" · online "+eur(c2e(kd.online)),act:"pltab:kochdu"}); }
function overviewHtml(){ return '<section class="hx-ov" aria-label="Überblick">'+hdr("Überblick")+'<div class="hx-tiles">'+safe(siteTile)+safe(blitzTile)+safe(kochduTile)+safe(druckTile)+'</div></section>'; }

/* ---------- Braucht dich: alle offenen Einträge (F.feedItems) als Liste – Symbol-Kachel, Titel fett, Unterzeile grau.
   Desktop: Klick auf die Zeile = Hauptaktion, weitere Aktionen beim Überfahren, ✕ = bis morgen ausblenden.
   Handy: Antippen öffnet das Aktions-Blatt, Wischen = Hauptaktion / bis morgen (beides aus mobile.js über .view-heute .item). ---------- */
var NEED_MAX=6;
function needGroup(g,mob){ var open=!!(F.UI.feedGrp||{})[g.key];
  return '<li class="hx-grp'+(open?" on":"")+'"><button type="button" class="hx-need hx-gh" data-act="hgrp:'+esc(g.key)+'" aria-expanded="'+open+'"><span class="hx-ni '+tone(g.sev)+'">'+ic(g.icon)+'</span><span class="hx-nb"><span class="t">'+esc(g.t)+'</span><span class="d">'+esc(g.d)+'</span></span>'+F.svg("chevD")+'</button>'+
    (open?'<ul class="feed hx-sub">'+g.items.map(function(x){ return needItem(x,mob); }).join("")+'</ul><button type="button" class="hx-tog" data-act="'+esc(g.all[1])+'">'+esc(g.all[0])+F.svg("chevR")+'</button>':'')+'</li>'; }
function needItem(x,mob){ if(x.items) return needGroup(x,mob);
  var tg=x.tag||["grey",""], acts=x.acts||[], pri=x.body||acts.filter(function(a){ return a&&a[2]==="primary"; })[0]||acts[0];
  var txt='<span class="t">'+(tg[1]?'<span class="tag '+esc(tg[0])+'">'+esc(tg[1])+'</span>':'')+esc(x.t)+'</span><span class="d">'+esc(x.d||"")+'</span>';
  var body=!mob&&pri?'<button type="button" class="hx-nb" data-act="'+esc(pri[1])+'" title="'+esc(pri[0]+": "+x.t)+'">'+txt+'</button>':'<div class="hx-nb">'+txt+'</div>';
  return '<li class="item hx-need"><span class="sev '+esc(x.sev||"")+'"></span><span class="ico hx-ni '+tone(x.sev)+'">'+ic(x.icon)+'</span>'+body+
    '<div class="acts">'+acts.map(function(a){ return '<button type="button" class="btn '+esc(a[2]||"")+'" data-act="'+esc(a[1])+'">'+esc(a[0])+'</button>'; }).join("")+snoozeBtn(x)+'</div></li>'; }
function needsHtml(f,mob){
  var cn=safe(connNote), open=!!F.UI.feedAll, list=open?f:f.slice(0,NEED_MAX), n=f.length+(cn?1:0);
  if(!n) return '<div class="hx-ok" role="status">'+F.svg("checkCircle")+'<span>Nichts offen – alles erledigt</span></div>';
  return '<section class="hx-needs" aria-label="Braucht dich">'+hdr("Braucht dich",'<span class="hx-badge">'+n+'</span>')+'<div class="hx-nl">'+cn+
    (list.length?'<ul class="feed">'+list.map(function(x){ return needItem(x,mob); }).join("")+'</ul>':'')+
    (f.length>NEED_MAX?'<button type="button" class="hx-tog'+(open?" on":"")+'" data-act="togglefeed" aria-expanded="'+open+'">'+(open?"Weniger anzeigen":"Alle "+f.length+" anzeigen")+F.svg("chevD")+'</button>':'')+'</div></section>'; }

/* ---------- Termine: heute (jetzt hervorgehoben, nächster mit „in 25 Min.“), danach die nächsten Tage ---------- */
function bzEvents(){ var D=F.D;
  return ((D.platforms&&D.platforms.blitzdings&&D.platforms.blitzdings.upcoming)||[]).map(function(b){ var d=String(b.eventDate||"").slice(0,10), e=String(b.eventEndDate||"").slice(0,10), pk=b.package&&typeof b.package==="object"?b.package.name:b.package;
    return {id:"bz_"+b.id,bid:b.id,bz:true,cust:b.customerName||"",title:"Fotobox: "+(b.customerName||"Buchung")+(pk?" · "+pk:""),date:d,end:/^\d{4}-\d{2}-\d{2}$/.test(e)&&e>d?e:"",
      time:String(b.eventDate||"").slice(11,16).replace(/^00:00$/,""),endTime:String(b.eventEndDate||"").slice(11,16).replace(/^00:00$/,""),location:b.location||"",cal:"Blitzdings"}; })
    .filter(function(b){ return /^\d{4}-\d{2}-\d{2}$/.test(b.date); }); }
/* Ganztägige Termine, die an mehreren Tagen hintereinander gleich im Kalender stehen (Urlaub, Ferien), nur einmal mit „bis …“ (until) – auch für die Leiste rechts (Simon 21.12.2026) */
F.evRuns=function(list,evs,today){ var key=function(e,d){ return d+"|"+(e.title||"")+"|"+(e.cal||""); }, days={}, shift=function(d,n){ var x=new Date(d+"T12:00:00"); x.setDate(x.getDate()+n); return F.ymd(x); };
  evs.forEach(function(e){ if(e.date&&!e.time) days[key(e,e.date)]=1; });
  return list.filter(function(e){ return e.time||e.bz||e.date===today||!days[key(e,shift(e.date,-1))]; }).map(function(e){ if(e.time||e.bz) return e;
    var u=e.date; while(days[key(e,shift(u,1))]) u=shift(u,1); return u>e.date?Object.assign({},e,{until:u}):e; }); };
function agendaData(){
  var D=F.D, today=D.today, evs=(D.events||[]).filter(function(e){ return e&&e.date; });
  var lim=new Date(today+"T12:00:00"); lim.setDate(lim.getDate()+14); lim=F.ymd(lim);
  /* Fotobox-Buchungen, die schon (über „In iCloud eintragen“) im Kalender stehen, nicht doppelt zeigen; mehrtägige auch an den Folgetagen */
  var bz=bzEvents().filter(function(b){ return !evs.some(function(e){ return e.date===b.date&&b.cust&&String(e.title||"").indexOf("Fotobox: "+b.cust)===0; }); })
    .map(function(b){ return b.date<today&&b.end>=today?Object.assign({},b,{date:today,time:"",endTime:""}):b; });
  var all=evs.concat(bz).filter(function(e){ return e.date>=today&&e.date<=lim; }).sort(function(a,b){ return (a.date+(a.time||"")).localeCompare(b.date+(b.time||"")); });
  all=F.evRuns(all,evs,today);
  var tdy=all.filter(function(e){ return e.date===today; }), later=all.filter(function(e){ return e.date>today; });
  return {today:tdy,later:later.slice(0,Math.max(2,6-tdy.length))}; }
function tm(t){ var m=String(t||"").match(/^(\d{1,2}):(\d{2})/); return m?p2(m[1])+":"+m[2]:""; }
function evTimes(e){ var s0=tm(e.time); if(!s0) return null; var s=new Date(e.date+"T"+s0+":00").getTime(); if(isNaN(s)) return null;
  var e0=tm(e.endTime), en=e0?new Date(e.date+"T"+e0+":00").getTime():NaN; if(isNaN(en)||en<=s) en=s+3600e3; return [s,en]; }
function evRow(e,isToday){ var t=isToday?evTimes(e):null, meta=[e.until?"bis "+dayShort(e.until):"",e.location||"",e.cal||""].filter(Boolean).join(" · "), tt=tm(e.time);
  var act=e.bz?' data-act="'+(e.bid!=null&&F.actions.bzopen?"bzopen:"+esc(e.bid):e.bid!=null?"pltab:blitz~"+esc(e.bid):"pltab:blitz")+'"':(e.id?' data-act="event:'+esc(e.id)+'"':' data-go="kal"');
  return '<button type="button" class="ag-ev"'+act+(t?' data-s="'+t[0]+'" data-e="'+t[1]+'"':'')+' title="'+esc(e.title+(tt?" · "+tt+(tm(e.endTime)?"–"+tm(e.endTime):""):" · ganztags")+(meta?" · "+meta:""))+'">'+
    '<span class="ag-ev-t'+(tt?"":" ad")+'">'+esc(tt||"ganztags")+'</span><span class="ag-ev-b"><b>'+esc(e.title||"Termin")+'</b><small><span class="ag-rel"></span><span class="ag-m">'+esc(meta)+'</span></small></span></button>'; }
function agendaCard(){ var A=agendaData(), today=F.D.today, out="", last="";
  out+=A.today.length?A.today.map(function(e){ return evRow(e,true); }).join(""):'<p class="hx-none">Heute keine Termine.</p>';
  A.later.forEach(function(e){ if(e.date!==last){ last=e.date; out+='<div class="ag-dl">'+esc(dayShort(e.date))+'</div>'; } out+=evRow(e,false); });
  return '<section class="hx-card hx-cal">'+hdr("Termine",'<span class="hx-meta">'+A.today.length+' heute</span><button type="button" class="hx-ib" data-act="newevent:'+esc(today)+'" title="Neuer Termin heute" aria-label="Neuer Termin heute">'+F.svg("plus")+'</button>'+lnk("Kalender",'data-go="kal"'))+
    '<div class="ag-evs">'+out+'</div></section>'; }

/* ---------- Kennzahlen: Umsatz dieses Monats (Haupt-Kachel, Balken gegen den Schnitt der letzten 3 vollen Monate, sonst Vormonat),
   offene, überfällige Rechnungen und Entwürfe ---------- */
function monthsOfYear(sev,y){ var m=[0,0,0,0,0,0,0,0,0,0,0,0];
  (sev.invoices||[]).forEach(function(i){ if((i.status===200||i.status===750||i.status===1000)&&String(i.date||"").slice(0,4)===String(y)){ var k=parseInt(String(i.date).slice(5,7),10)-1; if(k>=0&&k<12) m[k]+=+i.gross||0; } }); return m; }
function moneyData(){ var D=F.D, sev=D.sev, now=new Date(), cy=now.getFullYear(), cm=now.getMonth();
  if(String(D.year)!==String(cy)) return {other:true};
  var bm=sev.byMonth||[], py=null;
  /* Jänner–März: Vormonate aus dem Vorjahr */
  var val=function(i){ if(i>=0) return +bm[i]||0; if(!py) py=monthsOfYear(sev,cy-1); return py[12+i]||0; };
  var mn=function(i){ return new Date(cy,i,1).toLocaleDateString("de-AT",{month:"short"}).replace(/\.$/,""); };
  var cur=val(cm), l3=[val(cm-3),val(cm-2),val(cm-1)], avg=(l3[0]+l3[1]+l3[2])/3, ref=null;
  if(avg>0) ref={v:avg,lbl:"vom Schnitt",sub:"Ø "+mn(cm-3)+"–"+mn(cm-1)};
  else if(l3[2]>0) ref={v:l3[2],lbl:"vom Vormonat",sub:new Date(cy,cm-1,1).toLocaleDateString("de-AT",{month:"long"})};
  return {cur:cur,ref:ref,month:now.toLocaleDateString("de-AT",{month:"long"}),pct:ref?Math.round(cur/ref.v*100):null}; }
function kpisHtml(){ var D=F.D, sev=D.sev;
  if(!sev) return '<div class="hx-kpis"><button type="button" class="hx-kpi hero" data-go="geld"><span>Geld</span><b>—</b><i>Die Buchhaltung ist gerade nicht erreichbar – die Zahlen kommen mit dem nächsten Laden.</i></button></div>';
  var m=moneyData(), hero;
  if(m.other) hero='<button type="button" class="hx-kpi hero" data-go="geld" title="Finanzen öffnen"><span>Umsatz '+esc(D.year)+'</span><b class="num money">'+eur0(sev.revenueYear)+'</b><i>Jahr '+esc(D.year)+' gewählt</i></button>';
  else { var p=m.pct, fill=p==null?0:Math.min(100,Math.max(0,p));
    hero='<button type="button" class="hx-kpi hero'+(p!=null&&p>=100?" full":"")+'" data-go="geld" title="Finanzen öffnen"><span>Umsatz '+esc(m.month)+'</span><b class="num money">'+eur0(m.cur)+'</b>'+
      (m.ref?'<u role="img" aria-label="'+esc(p+" % "+m.ref.lbl)+'"><s style="width:'+fill+'%"></s></u><i><strong>'+p+' %</strong> '+esc(m.ref.lbl)+' · '+esc(m.ref.sub)+' <span class="money">'+eur0(m.ref.v)+'</span></i>':'<i>laut Rechnungen · kein Vergleichswert</i>')+'</button>'; }
  var k=function(cls,act,lbl,val,sub,money,tip){ return '<button type="button" class="hx-kpi'+(cls?" "+cls:"")+'" data-act="'+act+'" title="'+esc(tip)+'"><span>'+esc(lbl)+'</span><b class="num'+(money?" money":"")+'">'+esc(val)+'</b><i>'+esc(sub)+'</i></button>'; };
  var oc=+sev.openCount||0, ov=+sev.overdueCount||0;
  return '<div class="hx-kpis">'+hero+
    k("","sdtab:rechnungen|open","Offen",eur0(sev.openSum),oc+(oc===1?" offene Rechnung":" offene Rechnungen"),true,oc+(oc===1?" offene Rechnung":" offene Rechnungen"))+
    (ov?k("bad","sdtab:rechnungen|overdue","Überfällig",eur0(sev.overdueSum),ov+(ov===1?" Rechnung überfällig":" Rechnungen überfällig"),true,ov+(ov===1?" überfällige Rechnung":" überfällige Rechnungen"))
      :k("ok","sdtab:rechnungen|overdue","Überfällig","0","keine Rechnung überfällig",false,"Keine überfälligen Rechnungen"))+
    (sev.drafts?k("warn","sdtab:rechnungen|draft","Entwürfe",String(sev.drafts),"zum Festschreiben",false,"Rechnungsentwürfe festschreiben"):'')+'</div>'; }

/* ---------- Druck live: laufende Druckaufträge (Daten aus zprint.js über F.prLive) ---------- */
var PR_RANK={pending_payment:0,payment_failed:0,paid:1,invoice_requested:1,ordered:2,in_production:3,shipped:4,delivered:5};
var PR_LIVE={ordered:1,in_production:1,shipped:1,problem:1};
var PR_STEPS=["Bestellt","Bei Print.com","In Produktion","Versendet","Zugestellt"];
function druckCard(){ var L=null; try{ L=F.prLive?F.prLive():null; }catch(e){ L=null; } if(!L) return "";
  var act=(L.orders||[]).filter(function(o){ return o&&PR_LIVE[o.status]; }).sort(function(a,b){ return String(b.updatedAt||b.createdAt||"").localeCompare(String(a.updatedAt||a.createdAt||"")); }), rv=+L.review||0;
  if(!act.length&&!rv) return "";
  var rows=act.slice(0,2).map(function(o){ var pr=o.progress||{}, bad=o.status==="problem", on=Math.min(5,bad?(o.pcOrder?2:1):(PR_RANK[o.status]||0));
    var dl=pr.delivery?new Date(pr.delivery+"T12:00:00"):null, dTxt=dl&&!isNaN(dl)?dl.toLocaleDateString("de-AT",{weekday:"short",day:"numeric",month:"numeric"}):"";
    var line=bad?'<span class="bad-t">Problem bei '+esc((o.own&&o.own.supplier)||"Print.com")+'</span>':esc((o.statusText||PR_STEPS[Math.max(0,on-1)])+(dTxt?" · "+(o.status==="shipped"?"Zustellung":"Lieferung")+" voraussichtlich "+dTxt:""));
    var bars=""; for(var i=0;i<5;i++) bars+='<i class="'+(i<on?(bad&&i===on-1?"bad":"on"):"")+(i===on-1&&!bad?" cur":"")+'"></i>';
    var name=[o.customer,o.product].filter(Boolean).join(" · ")||o.nr||"Druckauftrag";
    return '<button type="button" class="ag-pr" data-act="prord:'+esc(o.id)+'" title="'+esc(name+(o.nr?" · "+o.nr:""))+'"><b>'+esc(name)+'</b><span class="ag-stp" role="img" aria-label="'+esc("Schritt "+on+" von 5: "+(PR_STEPS[Math.max(0,on-1)]||""))+'">'+bars+'</span><small>'+(o.nr?esc(o.nr)+' · ':'')+line+'</small></button>'; }).join("");
  return '<section class="hx-card hx-druck">'+hdr("Druck",(act.length?'<span class="hx-meta ag-live"><i></i>live</span>':'')+(rv?'<button type="button" class="hx-pill" data-go="print">'+rv+' zur Prüfung</button>':'')+(act.length>2?lnk("Alle "+act.length,'data-go="print"'):''))+
    (rows?'<div class="ag-prs">'+rows+'</div>':'<p class="hx-none">Gerade läuft kein Druckauftrag. <button type="button" class="link" data-go="print">Zur Prüfung</button></p>')+'</section>'; }

/* ---------- Meine Aufgaben ---------- */
function tasksCard(){ var T=openTasks(), t0=F.D.today, over=T.filter(function(x){ return x.due&&x.due<t0; }).length;
  return '<section class="hx-card hx-tasks">'+hdr("Meine Aufgaben",'<span class="hx-meta'+(over?" bad-t":"")+'">'+(over?over+" überfällig":T.length+" offen")+'</span>'+lnk("Alle",'data-go="auftraege"'))+F.taskList(isMob()?6:5)+F.taskAdd()+'</section>'; }

/* ---------- Posteingang: die 3 neuesten ungelesenen Mails (sonst die 3 neuesten) ---------- */
function mailWhen(d){ return F.M&&F.M.fmtMailDate?F.M.fmtMailDate(d):F.ago(d); }
function mailRow(m){ var nm=m.fromName||m.from||"—", sub=m.subject||"(kein Betreff)", pv=String(m.preview||"").replace(/\s+/g," ").trim();
  return '<button type="button" class="ag-row'+(m.read?"":" un")+'" data-act="mail:'+esc(m.id)+'" title="'+esc(nm+" – "+sub)+'"><span class="ag-av '+avc(nm)+'" aria-hidden="true">'+esc(initials(nm))+'</span>'+
    '<span class="ag-rb"><b>'+esc(nm)+'</b><small>'+esc(sub)+(pv?' – '+esc(pv):'')+'</small></span><span class="ag-rt">'+esc(mailWhen(m.date))+'</span></button>'; }
function inboxCard(){ var M=(F.D.mail&&F.D.mail.messages)||[], un=F.unreadMails().filter(function(m){ return !m.deleted; }).sort(byDateDesc), list=un.slice(0,3);
  if(!list.length) list=M.filter(function(m){ return F.isInbox(m)&&!m.deleted; }).sort(byDateDesc).slice(0,3);
  var ms=F.D.mail||{}, warn=ms.error||(ms.stale?"Der Mail-Dienst liefert gerade ältere Daten.":"");
  return '<section class="hx-card hx-inbox">'+hdr("Posteingang",'<span class="hx-meta">'+(un.length?un.length+" neu":"alles gelesen")+'</span>'+lnk("Postfach",'data-go="post"'))+
    (warn?'<button type="button" class="ag-warn" data-act="'+(F.actions.conn?"conn:mail":"go:post")+'">'+F.svg("alertCircle")+'<span>'+esc(warn)+'</span></button>':'')+
    (list.length?'<div class="ag-rows">'+list.map(mailRow).join("")+'</div>':'<p class="hx-none">Keine Mails.</p>')+'</section>'; }

/* ---------- Plattformen heute ---------- */
/* Markenfarben (mkt-brands.json) */
var BRAND={kochdu:["#6645ef","#f0edff","kd"],valuero:["#1f6a49","#f4f1ea","VA"],blitz:["#c79c47","#1c1a16","BD"],kantineur:["#5980a6","#e9f0f7","KA"]};
function platRow(k,title,sub){ var b=BRAND[k], tip=(title+" – "+sub).replace(/<span class="money">[^<]*<\/span>/g,"…").replace(/<[^>]+>/g,"");
  return '<button type="button" class="ag-row" data-act="pltab:'+k+'" title="'+tip+'"><span class="ag-av" style="background:'+b[0]+';color:'+b[1]+'" aria-hidden="true">'+b[2]+'</span><span class="ag-rb"><b>'+title+'</b><small>'+sub+'</small></span>'+F.svg("chevR")+'</button>'; }
function platCard(){ var D=F.D, P=D.platforms||{}, today=D.today, now=new Date(), ym=today.slice(0,7), curY=String(D.year)===String(now.getFullYear()), mon=now.toLocaleDateString("de-AT",{month:"long"}), rows="";
  var ko=P.kochdu; if(ko){ var lo=(ko.lastOrders||[]).filter(function(o){ return o&&o.at&&!isNaN(new Date(o.at)); }).sort(function(a,b){ return String(b.at).localeCompare(String(a.at)); });
    var td=lo.filter(function(o){ return F.ymd(new Date(o.at))===today; }), sum=td.reduce(function(a,o){ return a+(+o.totalCents||0); },0), last=lo[0], capped=td.length>=5&&td.length===lo.length;
    rows+=platRow("kochdu",esc("kochdu · "+(td.length?(capped?"mind. ":"")+td.length+(td.length===1?" Bestellung":" Bestellungen")+" heute":"heute noch keine Bestellung")),
      td.length?'<span class="money">'+esc(eur(c2e(sum)))+'</span>'+(last?esc(" · zuletzt "+hhmm(new Date(last.at))+(last.restaurant?" · "+last.restaurant:"")):'')
        :esc(last?"zuletzt "+F.ago(last.at)+(last.restaurant?" · "+last.restaurant:""):(ko.restaurants||[]).length+" Restaurants")); }
  var va=P.valuero; if(va&&va.objects&&va.objects.length){ var bk=0, prov=0, names=[];
    va.objects.forEach(function(o){ if(curY){ var m=(o.months||[]).find(function(x){ return String(x.month||"").slice(0,7)===ym; }); if(m){ bk+=+m.bookings||0; prov+=+m.provisionCents||0; if(+m.bookings>0) names.push(o.name); } } else { bk+=+o.feeBookings||0; prov+=+o.provisionCents||0; } });
    var when=curY?"im "+mon:D.year;
    rows+=platRow("valuero",esc("VALUERO · "+(bk?bk+(bk===1?" Buchung ":" Buchungen ")+when:(curY?"im "+mon+" noch keine Buchung":"keine Buchungen "+D.year))),
      esc(names.length?names.slice(0,3).join(", ")+(names.length>3?" …":""):va.objects.length+(va.objects.length===1?" Haus":" Häuser"))+(prov?' · Provision <span class="money">'+esc(eur0(c2e(prov)))+'</span>':'')); }
  var bz=P.blitzdings; if(bz){ var up=(bz.upcoming||[]).filter(function(b){ return b&&String(b.eventDate||"").slice(0,10)>=today; }).sort(function(a,b){ return String(a.eventDate).localeCompare(String(b.eventDate)); }), bkk=bz.bookings||{};
    var hasSt=up.some(function(b){ return b.status; }), pend=hasSt?up.filter(function(b){ return b.status==="PENDING"&&b.paymentStatus!=="PAID"; }).length:0, nUp=bkk.upcomingCount!=null?+bkk.upcomingCount:up.length, nx=up[0];
    var sub=nx?"nächster Termin "+dayShort(String(nx.eventDate).slice(0,10))+(nx.customerName?" · "+nx.customerName:""):"keine anstehenden Termine";
    if(+bkk.openCount) sub+=" · "+bkk.openCount+" unbezahlt";
    rows+=platRow("blitz",esc("Blitzdings · "+(pend?pend+(pend===1?" Anfrage":" Anfragen"):nUp+(nUp===1?" Termin":" Termine")+" anstehend")),esc(sub)); }
  var ka=P.kantineur; if(ka){ var sb=ka.subscribers||{}, tr=ka.trial||{}, ac=+sb.active||0;
    rows+=platRow("kantineur",'Kantineur · <span class="money">'+esc(eur0(c2e(ka.thisMonthGrossCents)))+'</span> im '+esc(mon),
      esc(ac+(ac===1?" aktives Abo":" aktive Abos"))+(+tr.endingSoon?' · <span class="warn-t">'+esc(tr.endingSoon+(+tr.endingSoon===1?" Testzeit endet bald":" Testzeiten enden bald"))+'</span>':'')+(ka.mrrCents?' · MRR <span class="money">'+esc(eur0(c2e(ka.mrrCents)))+'</span>':'')); }
  return '<section class="hx-card hx-plat">'+hdr("Plattformen heute",lnk("Alle",'data-go="plat"'))+(rows?'<div class="ag-rows">'+rows+'</div>':'<p class="hx-none">Gerade keine Plattform-Daten.</p>')+'</section>'; }

/* ---------- Aufträge im Blick: aktive Aufträge mit Fortschritt (erledigte/alle Aufgaben) und nächster Abgabe – Druckshop läuft separat ---------- */
function projectsPanel(){
  var A=F.D.auftraege||{projects:[],tasks:[]}, t0=F.D.today, PC=F.tkPCOL||["#7b8bff"];
  var P=(A.projects||[]).filter(function(p){ return p.status==="aktiv"&&p.id!=="pdruckshop"; }).map(function(p){ var T=(A.tasks||[]).filter(function(t){ return t.projectId===p.id; }), o=T.filter(function(t){ return t.status!=="erledigt"; });
    var due=o.filter(function(t){ return t.due; }).map(function(t){ return t.due; }).sort()[0]||p.due||"";
    return {p:p,n:T.length,open:o.length,pct:T.length?Math.round((T.length-o.length)/T.length*100):0,due:due,over:o.some(function(t){ return t.due&&t.due<t0; })}; })
    .sort(function(a,b){ return (b.over-a.over)||String(a.due||"9999").localeCompare(String(b.due||"9999")); }).slice(0,5);
  /* Kunden in „In Arbeit“ und Angebote, die liegen geblieben sind (Simon 21.12.2026) */
  var W=F.leadsWork?F.leadsWork():[], I=F.leadsIdle?F.leadsIdle():[];
  if(W.length||I.length){ var lr=function(act,b,m,cl){ return '<button type="button" class="ab-r" data-act="'+act+'"><span class="ab-t"><b>'+esc(b)+'</b><span class="ab-m'+(cl||"")+'">'+esc(m)+'</span></span></button>'; };
    return '<section class="hx-card hx-proj">'+hdr("Kunden & Aufträge",lnk("Alle",'data-go="kunden"'))+'<div class="ab">'+W.slice(0,4).map(function(l){ return lr("lead:"+esc(l.id),l.company||l.name,"in Arbeit"); }).join("")+(I.length?lr("leadgo:angebot",I.length+(I.length===1?" Angebot wartet":" Angebote warten")+" schon lange","nachfassen"," warn-t"):"")+
      P.map(function(x){ return lr("tkprojopen:"+esc(x.p.id),x.p.name,x.open?x.open+" offen":"alles erledigt",x.over?" bad-t":""); }).join("")+'</div></section>'; }
  var body=P.length?P.map(function(x){ var c=PC[x.p.color||0]||PC[0];
    return '<button type="button" class="ab-r" data-act="tkprojopen:'+esc(x.p.id)+'" title="'+esc(x.p.name)+'"><span class="ab-t"><i style="background:'+c+'"></i><b>'+esc(x.p.name)+'</b><span class="ab-m'+(x.over?" bad-t":"")+'">'+(x.open?x.open+" offen":"alles erledigt")+(x.over?" · überfällig":x.due?" · Abgabe "+esc(deShort?deShort(x.due):de(x.due)):"")+'</span></span><span class="ab-b"><span style="width:'+x.pct+'%;background:'+c+'"></span></span></button>'; }).join("")
    :(function(){ var loose=(A.tasks||[]).filter(function(t){ return t.status!=="erledigt"&&!t.projectId&&!t.print&&!(F.tkIsLeadInq&&F.tkIsLeadInq(t)); }).length;
      return '<p class="hx-none">Keine aktiven Aufträge'+(loose?' – <button type="button" class="link" data-go="auftraege">'+loose+(loose===1?" offene Aufgabe":" offene Aufgaben")+' ohne Auftrag</button>':'')+'. <button type="button" class="link" data-act="newproj">Auftrag anlegen</button></p>'; })();
  return '<section class="hx-card hx-proj">'+hdr("Aufträge im Blick",lnk("Alle",'data-go="auftraege"'))+'<div class="ab">'+body+'</div></section>'; }

/* ---------- Geschätztes Monatseinkommen (Desktop offen, Handy zum Aufklappen) ---------- */
function incomeCard(mob){ var inc=F.D.income; if(!inc||!inc.lines||!inc.lines.length) return "";
  var open=!mob||!!F.UI.incOpen;
  /* Simon 21.12.2026: kompakt – größte zuerst, Verlauf klein daneben, Quellen ohne Einnahmen in einer Zeile */
  var on=inc.lines.filter(function(l){ return Math.round(+l.monthly||0)!==0; }).sort(function(a,b){ return (+b.monthly||0)-(+a.monthly||0); }), off=inc.lines.filter(function(l){ return on.indexOf(l)<0; });
  var lines=on.map(function(l){ return '<div class="hx-il" title="'+esc(l.basis||"")+'"><span class="hx-iln"><b>'+esc(l.label)+'</b><small>'+esc(l.basis)+(l.live&&l.key==="kochdu"?' · live':'')+'</small></span>'+monthsBar(l)+'<span class="num money">'+eur0(l.monthly)+'</span></div>'; }).join("")+
    (off.length?'<p class="muted hx-il0">Noch ohne Einnahmen: '+esc(off.map(function(l){ return l.label; }).join(", "))+'</p>':'');
  var total='<b class="hx-big num money">'+eur0(inc.total)+'</b><span class="hx-sub">pro Monat, geschätzt</span>';
  return '<section class="hx-card hx-inc">'+hdr("Monatseinkommen",mob?'':lnk("Wie gerechnet?",'data-act="incomeinfo"'))+
    (mob?'<button type="button" class="ag-incb" data-act="hmincome" aria-expanded="'+open+'">'+total+F.svg("chevD")+'</button>':'<div class="ag-incb">'+total+'</div>')+
    (open?'<div class="income">'+lines+(mob?'<button type="button" class="hx-tog hx-tog-in" data-act="incomeinfo">Wie gerechnet?</button>':(inc.computedAt?'<p class="muted">Prognose für VALUERO und Skikaiser vom '+F.de(inc.computedAt)+', nächste Neuberechnung am '+F.de(inc.nextAt)+'.</p>':''))+'</div>':'')+'</section>'; }
/* kleiner Monatsverlauf (z. B. kochdu-Provision der letzten Monate) */
function monthsBar(l){
  var ms=(l.months||[]).filter(function(m){ return m&&m.month; }); if(ms.length<2) return "";
  var max=Math.max.apply(null,ms.map(function(m){ return +m.eur||0; }))||1;
  return '<div class="mbars" aria-label="Verlauf '+esc(l.label)+'">'+ms.map(function(m){ var h=Math.max(2,Math.round((+m.eur||0)/max*28)); var lbl=new Date(+m.month.slice(0,4),+m.month.slice(5,7)-1,1).toLocaleDateString("de-AT",{month:"short"});
    return '<span class="mb" title="'+esc(lbl+" "+m.month.slice(0,4)+": "+F.eur(m.eur)+(m.orders!=null?" · "+m.orders+" Bestellungen":""))+'"><i style="height:'+h+'px"></i><em>'+esc(lbl)+'</em></span>'; }).join("")+'</div>';
}

/* ---------- KI-Frage (Formular „agask“) – das Eingabefeld auf Heute ist entfernt, die Aktion bleibt für andere Stellen ---------- */
var KEYJ=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent||"")?"⌘J":"Strg+J";
function askKi(q){ if(F.kiAsk) F.kiAsk(q); else if(F.KI&&F.KI.chatSend&&q) F.KI.chatSend(q); else if(F.actions.kichat) F.actions.kichat(); }
F.form("agask",function(f){ var q=(f.q&&f.q.value||"").trim(); if(f.q){ f.q.value=""; if(isMob()) f.q.blur(); } F.UI.agAsk=""; askKi(q); });
F.listen("input","[data-agask]",function(el){ F.UI.agAsk=el.value; });
F.listen("keydown","#agDock input",function(el,e){ if(e.key==="Escape"){ el.value=""; el.blur(); } });

/* ---------- Ansicht ---------- */
function desktopHeute(f){
  return headHtml(f)+'<div class="hx hx-d">'+safe(topHtml)+
    safe(function(){ return quickHtml(false); })+'<div class="hx-col hx-main">'+safe(function(){ return needsHtml(f,false); })+safe(kpisHtml)+safe(overviewHtml)+
      '<div class="hx-pair"><div class="hx-col">'+safe(inboxCard)+safe(projectsPanel)+'</div><div class="hx-col">'+safe(platCard)+safe(function(){ return incomeCard(false); })+'</div></div></div>'+
    '<div class="hx-col hx-side">'+safe(agendaCard)+safe(druckCard)+safe(tasksCard)+'</div></div>'; }
function mobileHeute(f){
  return headHtml(f)+'<div class="hx hx-m">'+safe(topHtml)+safe(function(){ return needsHtml(f,true); })+safe(kpisHtml)+safe(function(){ return quickHtml(true); })+
    safe(agendaCard)+safe(druckCard)+safe(overviewHtml)+safe(tasksCard)+safe(inboxCard)+safe(platCard)+safe(function(){ return incomeCard(true); })+'</div>'; }
F.view({id:"heute",label:"Heute",short:"Heute",icon:"heute",order:10,mobile:true,
  count:function(){ return grouped(F.feedItems()).length; },
  render:function(){ var f=grouped(feedSorted()); return isMob()?mobileHeute(f):desktopHeute(f); },
  after:function(){ var d=document.getElementById("agDock"); if(d&&d.parentNode) d.parentNode.removeChild(d); tick(); }
});

/* Eigener Takt (jede Minute): Uhr, laufender Termin („Jetzt · bis …“), nächster Termin („in 25 Min.“) – nur Text/Klassen, kein Neuaufbau */
function relTxt(min){ if(min<1) return "gleich"; if(min<60) return "in "+min+" Min."; if(min>=12*60) return ""; var h=Math.floor(min/60), m=min%60; return "in "+h+" Std."+(m&&h<3?" "+m+" Min.":""); }
function tick(){
  var c=document.getElementById("agClock"); if(!c) return;
  var now=new Date(), ms=now.getTime(), t=hhmm(now), nx=false;
  if(c.textContent!==t){ c.textContent=t; c.setAttribute("datetime",t); }
  Array.prototype.forEach.call(document.querySelectorAll("#main .ag-ev[data-s]"),function(r){
    var s=+r.getAttribute("data-s"), e=+r.getAttribute("data-e"), st=ms>=e?"past":ms>=s?"now":"", rel="";
    if(st==="now") rel="Jetzt · bis "+hhmm(new Date(e));
    else if(!st&&!nx){ nx=true; rel=relTxt(Math.ceil((s-ms)/60000)); }
    r.classList.toggle("now",st==="now"); r.classList.toggle("past",st==="past"); r.classList.toggle("next",!st&&!!rel);
    var el=r.querySelector(".ag-rel"); if(el&&el.textContent!==rel) el.textContent=rel;
  });
}
var loopT=null;
function loop(){ tick(); clearTimeout(loopT); loopT=setTimeout(loop,60400-Date.now()%60000); }
loop();
document.addEventListener("visibilitychange",function(){ if(!document.hidden) loop(); });

F.action("leadgo",function(k){ F.go("kunden"); setTimeout(function(){ F.actions.leadf(k); },60); });
F.action("hmincome",function(){ F.UI.incOpen=!F.UI.incOpen; F._forceRender=true; F.render(); });
F.action("togglefeed",function(){ F.UI.feedAll=!F.UI.feedAll; F.render(); });
/* Beim Drehen/Größenändern zwischen Handy- und Desktop-Darstellung wechseln */
var wasMx=window.innerWidth<=900;
window.addEventListener("resize",function(){ var m=window.innerWidth<=900; if(m!==wasMx){ wasMx=m; if(F.D&&(F.current==="heute"||F.current==="kunden")){ F._forceRender=true; F.render(); } } });

F.action("incomeinfo",function(){
  F.modal('<div class="row-between"><h2 style="font-size:19px">So wird das Monatseinkommen geschätzt</h2>'+F.btnClose()+'</div>'+
    '<ul class="plain"><li><b>Kantineur:</b> die aktuell laufenden Abos (monatlich wiederkehrend), immer tagesaktuell.</li>'+
    '<li><b>kochdu:</b> Provision (bar und online) der letzten 30 Tage direkt aus kochdu, bei jedem Aufruf live; dazu die Veränderung zu den 30 Tagen davor. Falls kochdu diese Werte nicht liefert: Zuwachs der letzten bis zu 60 Tage bzw. Schnitt seit dem ersten Monat mit Provision.</li>'+
    '<li><b>VALUERO:</b> Schnitt der letzten 3 vollen Monate, angepasst mit dem Saisonverlauf aus dem Vorjahr (Winter und Sommer im Montafon).</li>'+
    '<li><b>Skikaiser:</b> Schnitt der letzten 3 Monate nach Store-Gebühr, sobald die App angebunden ist.</li>'+
    '<li><b>Druckshop:</b> Marge der echten Bestellungen (Verkauf netto minus Einkauf und Zahlungsgebühr) im Schnitt der letzten 90 Tage bzw. seit der ersten Bestellung, umgerechnet auf einen Monat – live.</li>'+
    '<li><b>Websites:</b> fixe Hosting- und Domain-Verträge, Jahresbetrag ÷ 12.</li></ul>'+
    '<p class="muted">VALUERO und Skikaiser (und kochdu ohne Live-Werte) werden nur alle 14 Tage neu berechnet, damit die Zahl ruhig bleibt.</p><div class="foot"><span></span><button class="btn" data-act="incomerecalc">Jetzt neu berechnen</button></div>',"narrow");
});
F.action("incomerecalc",function(){ F.closeModal(); F.api("/admin/api/cockpit?year="+F.year+"&forecast=1").then(function(d){ if(d&&d.income){ F.D=d; F.render(); F.toast("Prognose neu berechnet"); } }); });

/* ---------- Handy-Bausteine (≤ 900 px), auch von „Kunden“ genutzt ---------- */
var MXI={
  mail:'<rect x="3" y="5" width="18" height="14" rx="2.4"/><path d="m4 7.5 8 5.6 8-5.6"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15" rx="2.4"/><path d="M8 3v4M16 3v4M3.5 10h17M12 13v4M10 15h4"/>',
  inv:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  chev:'<path d="m9 6 6 6-6 6"/>',
  phone:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  offer:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',
  todo:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  back:'<path d="m15 6-6 6 6 6"/>'
};
F.mxIc=function(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(MXI[k]||"")+'</svg>'; };

/* ---------- Styles ---------- */
F.css(
/* gemeinsam genutzte Bausteine (Aufgaben-Zeilen, Aufträge, Einkommen, Listen in Dialogen) */
".glow-t{color:var(--glow)}"+
".ab{display:grid}.ab-r{display:grid;gap:9px;border:0;border-top:1px solid var(--line);background:none;text-align:left;padding:13px 18px 14px;width:100%;color:var(--ink);font:inherit}.ab-r:first-child{border-top:0}.ab-r:hover{background:var(--hover,var(--sunk))}"+
".ab-t{display:flex;align-items:center;gap:10px;min-width:0}.ab-t i{width:10px;height:10px;border-radius:3px;flex:none}.ab-t b{font-weight:600;font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ab-m{margin-left:auto;font-size:12.5px;color:var(--ink-3);white-space:nowrap;flex:none}"+
".ab-b{height:5px;border-radius:5px;background:var(--sunk);overflow:hidden}.ab-b span{display:block;height:100%;border-radius:5px}"+
".tdrow{display:grid;grid-template-columns:18px minmax(0,1fr);gap:10px;align-items:center;padding:8px 16px;border-top:1px solid var(--line)}"+
".tdrow input{width:16px;height:16px;margin:0;accent-color:var(--glow)}"+
".tdrow .todo-t{border:0;background:none;padding:0;text-align:left;font:inherit;font-size:13.5px;color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"+
".tdrow .due{font-size:12px;color:var(--ink-3)}.tdrow .due.late{color:var(--bad)}"+
"ul.plain{margin:0;padding-left:18px;display:grid;gap:8px} .income .v{font-size:28px} .mbars{display:flex;gap:6px;align-items:flex-end;margin:-2px 0 6px;min-height:44px}.mbars .mb{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;color:var(--ink-3)}.mbars .mb i{display:block;width:16px;border-radius:3px 3px 0 0;background:var(--glow-soft)}.mbars .mb em{font-style:normal}"+

/* ── Neues Design Heute (Simon 03.12.2026, Stil wie Druckshop): Karten ohne Rahmen mit weichem Schatten, fette Überschriften,
   Symbol-Kacheln, Haupt-Kachel Indigo; alles unter .view-heute, damit keine andere Seite betroffen ist ── */
/* Raster Desktop: oben die Leiste über die ganze Breite, links Braucht dich/Kennzahlen/Überblick/Post/Plattformen/Aufträge/Einkommen,
   rechts Schnellaktionen/Termine/Druck/Aufgaben */
".view-heute .hx{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;min-width:0}.view-heute .hx>*,.view-heute .hx-col>*{min-width:0}"+
".view-heute .hx-d{grid-template-columns:minmax(0,1fr) clamp(300px,32%,384px);align-items:start}"+
".view-heute .hx-d>.hx-strip{grid-column:1/-1}.view-heute .hx-d{grid-template-rows:auto auto 1fr}.view-heute .hx-d>.hx-quick{grid-column:2;grid-row:2}.view-heute .hx-d>.hx-main{grid-column:1;grid-row:2/span 2}.view-heute .hx-d>.hx-side{grid-column:2;grid-row:3}"+
".view-heute .hx-col{display:grid;gap:20px;align-content:start;min-width:0}"+
".view-heute .hx-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:20px;align-items:start;min-width:0}.view-heute .hx-pair:empty{display:none}"+
"@media (max-width:1100px){.view-heute .hx-d{grid-template-columns:minmax(0,1fr)}.view-heute .hx-d{grid-template-rows:none}.view-heute .hx-d>:is(.hx-quick,.hx-main,.hx-side){grid-column:1;grid-row:auto}.view-heute .hx-side{grid-template-columns:repeat(auto-fit,minmax(290px,1fr));align-items:start}.view-heute .hx-d>.hx-quick .hx-q{flex-direction:row;min-height:60px;gap:10px;font-size:14px}}"+

/* Überschriften, Zähler, Links, kleine Knöpfe, leere Zustände */
".view-heute .hx-h{display:flex;align-items:center;gap:8px;min-height:28px;margin:0 0 10px}"+
".view-heute .hx-h h2{flex:1;min-width:0;margin:0;font:800 17px/1.25 var(--f-body);letter-spacing:-.01em;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .hx-meta{font-size:12.5px;font-weight:700;color:var(--ink-3);white-space:nowrap;font-variant-numeric:tabular-nums}.view-heute .hx-meta.bad-t{color:var(--bad)}"+
".view-heute .hx-badge{min-width:24px;height:24px;padding:0 8px;border-radius:99px;background:var(--bad-soft);color:var(--bad);font-size:12.5px;font-weight:800;display:inline-grid;place-items:center;font-variant-numeric:tabular-nums}"+
".view-heute .hx-lk{display:inline-flex;align-items:center;gap:1px;font-size:13px;font-weight:700;white-space:nowrap;padding:4px 0 4px 6px}.view-heute .hx-lk svg{width:15px;height:15px}"+
".view-heute .hx-ib{width:32px;height:32px;flex:none;border-radius:50%;border:0;background:var(--sunk);color:var(--ink-2);display:grid;place-items:center;padding:0;cursor:pointer}.view-heute .hx-ib:hover{color:var(--ink)}.view-heute .hx-ib svg{width:16px;height:16px}"+
".view-heute .hx-pill{border:0;border-radius:99px;padding:4px 10px;background:var(--warn-soft);color:var(--warn);font:inherit;font-size:12px;font-weight:700;white-space:nowrap;cursor:pointer}"+
".view-heute .hx-none{margin:2px 0 4px;color:var(--ink-3);font-size:13.5px;text-wrap:pretty}"+
".view-heute .hx-tog{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:46px;padding:10px 16px;border:0;border-top:1px solid var(--line);background:none;color:var(--glow);font:inherit;font-size:14px;font-weight:700;cursor:pointer}"+
".view-heute .hx-tog:hover{background:var(--sunk)}.view-heute .hx-tog svg{width:16px;height:16px}.view-heute .hx-tog.on svg{transform:rotate(180deg)}"+
".view-heute .hx-tog-in{margin-top:6px;border-radius:12px;border-top:0;background:var(--sunk)}"+

/* Karte */
".view-heute .hx-card{min-width:0;padding:16px 18px;border:0;border-radius:22px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink)}"+

/* Leiste: Uhr, Wetter, 4-Tage-Vorschau, Hinweis-Chips */
".view-heute .hx-strip{display:flex;flex-wrap:wrap;align-items:center;align-content:flex-start;gap:10px 18px;min-width:0;padding:14px 18px;border-radius:22px;background:var(--panel);box-shadow:var(--card-sh)}"+
".view-heute .hx-strip.has-alp{min-height:210px;overflow:hidden}.view-heute .hx-strip.has-alp .hx-fd{background:color-mix(in srgb,var(--panel) 72%,transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}"+
".view-heute .hx-now{display:flex;align-items:center;gap:14px;min-width:0;flex:1 1 280px}"+
".view-heute .hx-clock{flex:none;min-width:3.4ch;font:800 28px/1 var(--f-body);letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--ink)}"+
".view-heute .hx-wx{display:flex;align-items:center;gap:8px;min-width:0;font-size:14px;color:var(--ink-2)}.view-heute .hx-wx svg{width:20px;height:20px;flex:none;color:var(--glow)}"+
".view-heute .hx-wx span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"+
".view-heute .hx-fc{display:flex;flex-wrap:wrap;gap:6px}"+
".view-heute .hx-fd{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:99px;background:var(--sunk);font-size:12.5px;color:var(--ink);white-space:nowrap;font-variant-numeric:tabular-nums}"+
".view-heute .hx-fd b{font-weight:700;color:var(--ink-2)}.view-heute .hx-fd svg{width:16px;height:16px;flex:none;color:var(--ink-2)}.view-heute .hx-fd i{font-style:normal;color:var(--ink-3)}.view-heute .hx-fd .hx-pop{color:var(--glow);font-weight:700;font-size:11.5px}"+
".view-heute .hx-chips{display:flex;flex-wrap:wrap;gap:6px;flex-basis:100%}"+
".view-heute .hx-glass{display:contents}"+
".view-heute .hx-fh{display:inline-flex;align-items:center;gap:5px}.view-heute .hx-ft,.view-heute .hx-fp{display:inline-flex;align-items:center;gap:5px}"+
".view-heute .hx-fd em{font-style:normal}.view-heute .hx-pr{display:inline-flex;align-items:center;gap:3px;font-weight:700;color:var(--glow)}.view-heute .hx-pr svg{width:12px;height:12px}"+
".view-heute .hx-pr.sn{color:var(--ink)}.view-heute .hx-pr.dry{font-weight:600;color:var(--ink-3)}.view-heute .hx-fx{display:none}"+
/* Desktop: eigenes Feld mit dem ganzen breiten Bild (Höhe ≈ Breite/5 wie das Bild), Uhr + Wetter in einer leichten Glas-Karte links (Simon 04.12.2026) */
"@media (min-width:901px){"+
  ".view-heute .hx-d{container-type:inline-size}"+
  ".view-heute .hx-strip.has-alp{height:clamp(330px,20cqw,470px);min-height:0;align-items:flex-start;align-content:flex-start;padding:18px}"+
  ".view-heute .hx-glass{display:flex;flex-direction:column;gap:14px;width:min(470px,100%);padding:16px 18px 18px;border-radius:20px;color:var(--ink);"+
    "background:color-mix(in srgb,var(--panel) 58%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.35);backdrop-filter:blur(14px) saturate(1.35);"+
    "box-shadow:inset 0 0 0 1px color-mix(in srgb,#fff 38%,transparent),0 10px 30px rgba(15,23,42,.10)}"+
  ":root[data-theme='dark'] .view-heute .hx-glass{box-shadow:inset 0 0 0 1px rgba(255,255,255,.10),0 10px 30px rgba(0,0,0,.35)}"+
  ".view-heute .hx-glass .hx-now{flex:none;flex-direction:column;align-items:flex-start;gap:6px}"+
  ".view-heute .hx-glass .hx-clock{font-size:46px;letter-spacing:-.03em}"+
  ".view-heute .hx-glass .hx-wx{align-items:flex-start;font-size:14px;color:var(--ink-2)}.view-heute .hx-glass .hx-wx span{white-space:normal}"+
  ".view-heute .hx-glass .hx-fc{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}"+
  ".view-heute .hx-strip.has-alp .hx-glass .hx-fd{flex-direction:column;align-items:flex-start;gap:4px;padding:9px 10px 10px;border-radius:14px;white-space:normal;"+
    "background:color-mix(in srgb,var(--panel) 50%,transparent);-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--line) 70%,transparent)}"+
  ".view-heute .hx-glass .hx-fh{width:100%;justify-content:space-between}.view-heute .hx-glass .hx-ft{font-size:15px;font-weight:800}.view-heute .hx-glass .hx-fp{flex-wrap:wrap;gap:2px 6px;font-size:12px}"+
  ".view-heute .hx-glass .hx-fx{display:block;width:100%;font-size:11px;line-height:1.3;color:var(--ink-3)}"+
  ".view-heute .hx-strip.has-alp>.hx-chips{flex-basis:auto;align-self:flex-start}"+
"}"+

".view-heute .hx-chip{border:0;border-radius:99px;padding:7px 13px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.view-heute .hx-chip.glow{background:var(--glow-soft);color:var(--glow-ink)}.view-heute .hx-chip.bad{background:var(--bad-soft);color:var(--bad)}"+

/* Symbol-Kacheln (Braucht dich, Überblick, Schnellaktionen) */
".view-heute :is(.hx-ni,.hx-ti,.hx-qi){display:grid;place-items:center;flex:none;background:var(--glow-soft);color:var(--glow)}"+
".view-heute :is(.hx-ni,.hx-ti,.hx-qi).bad{background:var(--bad-soft);color:var(--bad)}.view-heute :is(.hx-ni,.hx-ti,.hx-qi).warn{background:var(--warn-soft);color:var(--warn)}"+
".view-heute :is(.hx-ni,.hx-ti,.hx-qi).ok{background:var(--ok-soft);color:var(--ok)}"+

/* Braucht dich */
".view-heute .hx-nl{border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);overflow:hidden}"+
".view-heute .hx-nl .feed{margin:0;padding:0}"+
".view-heute .hx-need{display:flex;align-items:center;gap:12px;width:100%;min-width:0;margin:0;padding:12px 14px 12px 16px;border:0;border-top:1px solid var(--line);background:var(--panel);color:var(--ink);font:inherit;text-align:left;cursor:pointer;transition:background .15s ease}"+
".view-heute .hx-nl>.hx-need:first-child,.view-heute .hx-nl>.feed:first-child>.hx-need:first-child{border-top:0}"+
".view-heute .hx-need:hover{background:var(--sunk)}"+
".view-heute .hx-need .sev{display:none}"+
".view-heute .hx-ni{width:42px;height:42px;border-radius:14px}.view-heute .hx-ni svg{width:20px;height:20px}"+
".view-heute .hx-nl .item .ico{display:grid!important}"+
".view-heute .hx-nb{flex:1;min-width:0;display:grid;gap:2px;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}"+
".view-heute .hx-need .t{font-size:15px;font-weight:700;line-height:1.3;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .hx-need .t .tag{font-size:11px;padding:2px 8px;margin-right:6px;vertical-align:1px}"+
".view-heute .hx-need .d{font-size:13px;line-height:1.35;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .hx-need>svg{width:18px;height:18px;flex:none;color:var(--ink-3)}"+
".view-heute .hx-conn .t{color:var(--bad)}"+
/* Gruppe (überfällige Rechnungen, Mails): Kopfzeile klappt auf, Einträge leicht eingerückt auf ruhiger Fläche */
".view-heute .hx-grp{list-style:none}.view-heute .feed>.hx-grp:first-child>.hx-gh{border-top:0}.view-heute .hx-nl>.hx-conn+.feed>.hx-grp:first-child>.hx-gh{border-top:1px solid var(--line)}"+
".view-heute .hx-gh>svg{transition:transform .2s ease}.view-heute .hx-grp.on .hx-gh>svg{transform:rotate(180deg)}"+
".view-heute .hx-sub{background:var(--sunk)}.view-heute .hx-sub .hx-need{background:none;padding-left:24px}.view-heute .hx-sub .hx-need:hover{background:var(--panel)}.view-heute .hx-sub .hx-ni{width:8px;height:8px;border-radius:50%;background:var(--bad)}.view-heute .hx-sub .hx-ni.glow{background:var(--glow)}.view-heute .hx-sub .hx-ni svg,.view-heute .hx-sub .t .tag{display:none}"+
".view-heute .hx-need .acts .btn.s2:not(.primary){display:inline-flex}"+
".view-heute .hx-need .acts{flex:none;display:flex;align-items:center;gap:6px;flex-wrap:nowrap}"+
".view-heute .hx-need .acts .btn{min-height:32px;padding:5px 12px;font-size:13px}"+
".view-heute .hx-need .acts .btn:not(.primary):not([data-snooze]){display:none}"+
".view-heute .hx-need:hover .acts .btn:not(.primary),.view-heute .hx-need:focus-within .acts .btn:not(.primary){display:inline-flex}"+
".view-heute .hx-need .acts [data-snooze]{width:32px;padding:0;justify-content:center;border:0;box-shadow:none;background:none;color:var(--ink-3)}"+
".view-heute .hx-need .acts [data-snooze]:hover{background:var(--panel);color:var(--ink)}.view-heute .hx-need .acts [data-snooze] svg{width:15px;height:15px}"+
".view-heute .hx-ok{display:inline-flex;align-items:center;gap:8px;justify-self:start;padding:9px 14px;border-radius:99px;background:var(--ok-soft);color:var(--ok);font-weight:700;font-size:13.5px}.view-heute .hx-ok svg{width:18px;height:18px}"+

/* Kennzahlen: Haupt-Kachel Indigo + normale Kacheln (Desktop nebeneinander, Handy wischbar) */
".view-heute .hx-kpis{display:flex;gap:12px;min-width:0}"+
".view-heute .hx-kpi{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:16px 18px;border:0;border-radius:22px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink);font:inherit;text-align:left;cursor:pointer;transition:transform .12s ease,box-shadow .15s ease}"+
".view-heute .hx-kpi:hover{box-shadow:var(--card-sh-hi)}"+
".view-heute .hx-kpi>span{max-width:100%;font-size:13px;font-weight:700;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .hx-kpi>b{max-width:100%;font-size:28px;font-weight:800;line-height:1.1;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}"+
".view-heute .hx-kpi>i{font-style:normal;font-size:12.5px;line-height:1.4;color:var(--ink-3);text-wrap:pretty}"+
".view-heute .hx-kpi.hero{flex-grow:1.7;background:#4f5bd5;color:#fff;box-shadow:0 10px 24px color-mix(in srgb,#4f5bd5 28%,transparent)}"+
".view-heute .hx-kpi.hero>span,.view-heute .hx-kpi.hero>i{color:inherit;opacity:.9}.view-heute .hx-kpi.hero strong{font-weight:800}"+
".view-heute .hx-kpi.hero u{display:block;width:100%;height:6px;margin:6px 0 2px;border-radius:99px;background:rgba(255,255,255,.25);overflow:hidden}.view-heute .hx-kpi.hero s{display:block;height:100%;border-radius:99px;background:#fff}"+
".view-heute .hx-kpi.bad{background:var(--bad-soft)}.view-heute .hx-kpi.bad>b{color:var(--bad)}"+
".view-heute .hx-kpi.warn{background:var(--warn-soft)}.view-heute .hx-kpi.warn>b{color:var(--warn)}"+
".view-heute .hx-kpi.ok>b{color:var(--ok)}"+

/* Überblick: Websites, Fotobox, kochdu, Druckshop */
".view-heute .hx-ov{container-type:inline-size}.view-heute .hx-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}@container (min-width:1040px){.view-heute .hx-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}"+
".view-heute .hx-tile{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;padding:14px 16px;border:0;border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink);font:inherit;text-align:left;cursor:pointer;transition:transform .12s ease,box-shadow .15s ease}"+
".view-heute .hx-tile:hover{box-shadow:var(--card-sh-hi)}"+
".view-heute .hx-tt{display:flex;align-items:center;gap:10px;width:100%;min-width:0;margin-bottom:6px}"+
".view-heute .hx-ti{width:40px;height:40px;border-radius:14px}.view-heute .hx-ti svg{width:19px;height:19px}"+
".view-heute .hx-tk{flex:1;min-width:0;font-size:13px;font-weight:700;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .hx-tt .tag{flex:none;margin:0}"+
".view-heute .hx-tv{max-width:100%;font-size:17px;font-weight:800;line-height:1.25;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}"+
".view-heute .hx-td{font-size:13px;line-height:1.4;color:var(--ink-3);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}"+
".view-heute .hx-tile.bad{background:var(--bad-soft)}.view-heute .hx-tile.bad .hx-tv{color:var(--bad)}"+

/* Schnellaktionen: Kachel-Reihe */
".view-heute .hx-quick{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:8px;border-radius:22px;background:var(--panel);box-shadow:var(--card-sh)}"+
".view-heute .hx-q{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;min-width:0;min-height:84px;margin:0;padding:10px 4px;border:0;border-radius:16px;background:none;color:var(--ink);font:inherit;font-size:12.5px;font-weight:700;line-height:1.2;text-align:center;cursor:pointer;transition:transform .12s ease,background .15s ease}"+
".view-heute .hx-q:hover{background:var(--sunk)}.view-heute .hx-q:focus-visible{outline:2px solid var(--glow);outline-offset:2px}"+
".view-heute .hx-qi{width:44px;height:44px;border-radius:14px}.view-heute .hx-qi svg{width:22px;height:22px}"+

/* Termine */
".view-heute .ag-evs{display:grid;margin:0 -10px}"+
".view-heute .ag-ev{display:grid;grid-template-columns:54px minmax(0,1fr);gap:12px;align-items:start;width:100%;min-width:0;margin:0;text-align:left;border:0;background:none;color:var(--ink);font:inherit;padding:10px;border-radius:14px;cursor:pointer;box-shadow:inset 0 1px 0 var(--line);transition:background .15s ease}"+
".view-heute .ag-evs>.ag-ev:first-child,.view-heute .ag-dl+.ag-ev,.view-heute .ag-ev.now,.view-heute .ag-ev.now+.ag-ev{box-shadow:none}"+
".view-heute .ag-ev:hover{background:var(--sunk)}"+
".view-heute .ag-ev-t{font-weight:800;font-size:14px;line-height:1.35;font-variant-numeric:tabular-nums;white-space:nowrap}.view-heute .ag-ev-t.ad{font-size:11.5px;font-weight:700;color:var(--ink-2);padding-top:2px}"+
".view-heute .ag-ev-b{display:grid;min-width:0}.view-heute .ag-ev b{font-weight:700;font-size:14.5px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .ag-ev small{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.view-heute .ag-ev small:has(.ag-rel:empty):has(.ag-m:empty){display:none}"+
".view-heute .ag-rel:not(:empty)+.ag-m:not(:empty):before{content:' · '}.view-heute .ag-ev.next .ag-rel{color:var(--glow);font-weight:700}"+
".view-heute .ag-ev.now{background:var(--glow-soft)}.view-heute .ag-ev.now .ag-ev-t{color:var(--glow)}.view-heute .ag-ev.now .ag-rel{color:var(--glow-ink);font-weight:700}"+
".view-heute .ag-ev.past{opacity:.55}"+
".view-heute .ag-dl{padding:12px 10px 2px;font-size:12px;font-weight:800;color:var(--ink-3)}"+
".view-heute .hx-cal .hx-none{padding:0 10px;margin:0 0 4px}"+

/* Druck */
".view-heute .ag-live{display:inline-flex;align-items:center;gap:6px;color:var(--ok)}.view-heute .ag-live i{width:7px;height:7px;border-radius:50%;background:var(--ok)}"+
".view-heute .ag-prs{display:grid;margin:0 -10px}"+
".view-heute .ag-pr{display:grid;width:100%;min-width:0;margin:0;text-align:left;border:0;background:none;color:var(--ink);font:inherit;padding:10px;border-radius:14px;cursor:pointer;transition:background .15s ease}.view-heute .ag-pr+.ag-pr{box-shadow:inset 0 1px 0 var(--line)}.view-heute .ag-pr:hover{background:var(--sunk)}"+
".view-heute .ag-pr b{font-size:15px;font-weight:700;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .ag-stp{display:flex;gap:4px;margin:10px 0 8px}.view-heute .ag-stp i{flex:1;height:6px;border-radius:99px;background:var(--sunk)}.view-heute .ag-stp i.on{background:var(--glow)}.view-heute .ag-stp i.bad{background:var(--bad)}"+
".view-heute .ag-pr small{font-size:12.5px;color:var(--ink-3);text-wrap:pretty}"+

/* Zeilen: Posteingang, Plattformen */
".view-heute .ag-rows{display:grid;margin:0 -10px}"+
".view-heute .ag-row{display:flex;align-items:center;gap:12px;width:100%;min-width:0;margin:0;text-align:left;border:0;background:none;color:var(--ink);font:inherit;padding:8px 10px;border-radius:14px;cursor:pointer;transition:background .15s ease}"+
".view-heute .ag-row:hover{background:var(--sunk)}.view-heute .ag-row>svg{width:16px;height:16px;color:var(--ink-3);flex:none}"+
".view-heute .ag-av{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;font:800 13px/1 var(--f-body);letter-spacing:.02em;flex:none}"+
".view-heute .ag-av.c0{background:var(--glow-soft);color:var(--glow-ink)}.view-heute .ag-av.c1{background:var(--ok-soft);color:var(--ok)}.view-heute .ag-av.c2{background:var(--warn-soft);color:var(--warn)}"+
".view-heute .ag-av.c3{background:var(--bad-soft);color:var(--bad)}.view-heute .ag-av.c4{background:var(--sunk);color:var(--ink-2)}.view-heute .ag-av.c5{background:color-mix(in srgb,var(--glow) 14%,transparent);color:var(--glow)}"+
".view-heute .ag-rb{flex:1;min-width:0;display:grid;gap:1px}.view-heute .ag-rb b{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.view-heute .ag-row.un .ag-rb b{font-weight:800}"+
".view-heute .ag-rb small{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
".view-heute .ag-rt{flex:none;align-self:flex-start;padding-top:3px;font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums;white-space:nowrap}"+
".view-heute .ag-row.un .ag-rt:before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--glow);margin-right:6px;vertical-align:1px}"+
".view-heute .ag-warn{display:flex;align-items:center;gap:8px;width:100%;margin:0 0 8px;padding:9px 12px;border:0;border-radius:14px;background:var(--warn-soft);color:var(--ink);font:inherit;font-size:13px;text-align:left;cursor:pointer}.view-heute .ag-warn svg{width:16px;height:16px;color:var(--warn);flex:none}"+

/* Aufgaben */
".view-heute .hx-tasks .tdrow{padding:9px 0}.view-heute .hx-tasks .hx-h+.tdrow{border-top:0}.view-heute .hx-tasks .empty{padding:6px 0 10px;text-align:left;font-size:13.5px}"+
".view-heute .hx-tasks .todo-add{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'t t' 'd b';gap:8px;padding:12px 0 2px;border-top:1px solid var(--line)}"+
".view-heute .hx-tasks .todo-add input[name=text]{grid-area:t}.view-heute .hx-tasks .todo-add input[name=due]{grid-area:d;max-width:none!important}.view-heute .hx-tasks .todo-add .btn{grid-area:b;min-width:44px;justify-content:center;font-size:18px}"+

/* Aufträge + Einkommen */
".view-heute .hx-card .ab{margin:0 -10px}.view-heute .hx-card .ab-r{padding:10px;border-top:0;border-radius:14px}.view-heute .hx-card .ab-r+.ab-r{box-shadow:inset 0 1px 0 var(--line)}.view-heute .hx-card .ab-r:hover{background:var(--sunk);box-shadow:none}"+
".view-heute .ag-incb{display:flex;align-items:baseline;gap:8px;width:100%;border:0;background:none;padding:0;color:var(--ink);font:inherit;text-align:left}.view-heute button.ag-incb{cursor:pointer}"+
".view-heute .ag-incb svg{width:18px;height:18px;margin-left:auto;align-self:center;color:var(--ink-3)}.view-heute .ag-incb[aria-expanded=true] svg{transform:rotate(180deg)}"+
".view-heute .hx-big{font:800 28px/1.15 var(--f-body);letter-spacing:-.02em;white-space:nowrap;font-variant-numeric:tabular-nums}.view-heute .hx-sub{font-size:12.5px;color:var(--ink-3);text-wrap:pretty}"+
".view-heute .hx-il{display:flex;align-items:center;gap:12px;padding:9px 0;border-top:1px solid var(--line)}.view-heute .hx-iln{flex:1;min-width:0;display:grid;gap:1px}.view-heute .hx-iln b{font-size:14.5px;font-weight:700}.view-heute .hx-iln small{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.view-heute .hx-il>.num{flex:none;min-width:58px;text-align:right;font-weight:800;font-size:15px}.view-heute .hx-il .mbars{flex:none;margin:0;min-height:0;gap:3px}.view-heute .hx-il .mbars .mb i{width:7px;background:var(--glow);opacity:.55}.view-heute .hx-il .mbars .mb:last-child i{opacity:1}.view-heute .hx-il .mbars .mb em{display:none}.view-heute .hx-il0{margin:0;padding:9px 0;border-top:1px solid var(--line);font-size:12.5px}"+
".view-heute .hx-inc .income{margin-top:12px}.view-heute .hx-inc .income .muted{text-wrap:pretty}"+

/* Druck-Rückmeldung */
".view-heute :is(.hx-kpi,.hx-tile,.hx-q,.hx-chip,.hx-ib,.hx-pill,.hx-ok):active{transform:scale(.97)}"+
".view-heute :is(.hx-need,.ag-row,.ag-ev,.ag-pr,.ab-r):active{transform:scale(.99)}"+

/* Handy */
"@media (max-width:900px){"+
  ".view-heute .hx-m{gap:16px}"+
  ".view-heute .hx-strip{padding:12px 14px;gap:10px;border-radius:20px}.view-heute .hx-strip.has-alp{min-height:250px}"+
  ".view-heute .hx-now{flex-basis:100%;align-items:flex-start;gap:12px}"+
  ".view-heute .hx-clock{font-size:26px}"+
  ".view-heute .hx-wx{align-items:flex-start;font-size:13.5px;padding-top:2px}.view-heute .hx-wx span{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}"+
  ".view-heute .hx-fc{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;width:100%}"+
  ".view-heute .hx-fd{flex-direction:column;gap:2px;padding:7px 4px;border-radius:14px}.view-heute .hx-fd b{font-size:12px}.view-heute .hx-fp{flex-direction:column;gap:1px;font-size:11.5px}"+
  ".view-heute .hx-chip{min-height:40px}"+
  ".view-heute .hx-h h2{font-size:17px}.view-heute .hx-lk{min-height:44px}.view-heute .hx-ib{width:40px;height:40px}"+
  /* Braucht dich: Zeile antippen = Aktions-Blatt (mobile.js); Symbol-Kachel bleibt sichtbar */
  ".view-heute .hx-nl .item{padding:12px 14px 12px 14px!important;min-height:66px}"+
  ".view-heute .hx-nl .item:after{flex:none}"+
  ".view-heute .hx-need .d{font-size:13px}"+
  /* Kennzahlen und Überblick wischbar */
  ".view-heute :is(.hx-kpis,.hx-tiles){display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 calc(-1*clamp(16px,4vw,44px));padding:2px clamp(16px,4vw,44px) 10px;scroll-padding:0 clamp(16px,4vw,44px);scrollbar-width:none;gap:10px}"+
  ".view-heute :is(.hx-kpis,.hx-tiles)::-webkit-scrollbar{display:none}"+
  ".view-heute .hx-kpi{flex:0 0 62%;scroll-snap-align:start;border-radius:20px}.view-heute .hx-kpi.hero{flex:0 0 84%}"+
  ".view-heute .hx-tile{flex:0 0 74%;scroll-snap-align:start}"+
  ".view-heute .hx-ov .hx-h{margin-bottom:6px}"+
  ".view-heute .hx-quick{padding:6px;gap:4px;border-radius:20px}.view-heute .hx-q{min-height:86px}"+
  ".view-heute .hx-card{padding:14px 16px;border-radius:20px}"+
  ".view-heute .ag-ev{min-height:52px}.view-heute .ag-row{min-height:58px}"+
  /* Aufgaben: große Häkchen + Eingabe */
  ".view-heute .hx-tasks .tdrow{grid-template-columns:28px minmax(0,1fr);gap:12px;min-height:52px}.view-heute .hx-tasks .tdrow input{width:24px;height:24px}"+
  ".view-heute .hx-tasks .tdrow .todo-t{font-size:15px;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;margin:6px 0;line-height:1.35}"+
  ".view-heute .hx-tasks .todo-add{grid-template-columns:minmax(0,1fr) 54px}.view-heute .hx-tasks .todo-add input.f{height:46px;font-size:16px;border-radius:12px}.view-heute .hx-tasks .todo-add .btn{font-size:22px;border-radius:12px}"+
  ".view-heute .hx-inc .income .line{padding:6px 0;border-top:1px solid var(--line)}"+
"}"+
"@media (prefers-reduced-motion:no-preference){"+
  ".view-heute .ag-live i,.view-heute .ag-stp i.cur{animation:agPulse 2s ease-in-out infinite}"+
  "@keyframes agPulse{50%{opacity:.4}}"+
"}"+
"@media (prefers-reduced-motion:reduce){"+
  ".view-heute :is(.hx-kpi,.hx-tile,.hx-q,.hx-need,.ag-row,.ag-ev,.ag-pr){transition:none}"+
  ".view-heute :is(.hx-kpi,.hx-tile,.hx-q,.hx-chip,.hx-ib,.hx-pill,.hx-ok,.hx-need,.ag-row,.ag-ev,.ag-pr,.ab-r):active{transform:none}"+
"}");
/* Handy-Bausteine (.mx-*), die „Kunden“ nutzt */
F.css(
"@media (max-width:900px){"+
  ".mx{display:grid;gap:12px;min-width:0}"+
  ".mx-card{background:var(--panel);border-radius:14px;border:1px solid color-mix(in srgb,var(--line) 75%,transparent);padding:12px 16px 14px;min-width:0}"+
  ".mx-card.flush{padding:0;overflow:hidden}"+
  ".mx-h{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px}.mx-card.flush .mx-h{padding:4px 16px 0}"+
  ".mx-h h3{font-size:16px;font-weight:650;margin:0;display:flex;align-items:center;gap:8px;letter-spacing:-.01em}.mx-h h3 .tag{font-size:12px}"+
  ".mx-badge{min-width:24px;height:24px;border-radius:99px;background:var(--glow);color:var(--on-glow);font:700 12.5px/24px var(--f-mono);text-align:center;padding:0 7px}"+
  ".mx-link{display:inline-flex;align-items:center;gap:2px;border:0;background:none;color:var(--glow);font-size:14px;font-weight:600;padding:10px 0 10px 10px;min-height:44px}.mx-link svg{width:16px;height:16px}"+
  ".mx-more{display:block;width:100%;border:0;border-top:1px solid var(--line);background:none;color:var(--glow);font-weight:600;font-size:15px;min-height:50px}"+
  ".mx-empty{color:var(--ink-3);text-align:center;padding:18px 16px;margin:0;font-size:14px}"+
  /* Schnellaktionen */
  ".mx-quick{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}"+
  ".mx-q{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:70px;padding:8px 4px;border-radius:14px;border:1px solid color-mix(in srgb,var(--line) 75%,transparent);background:var(--panel);color:var(--ink);font-size:12.5px;font-weight:600;line-height:1.15;text-align:center;cursor:pointer}"+
  ".mx-q svg{width:22px;height:22px;flex:none}.mx-q:active{transform:scale(.97)}"+
  ".mx-q1{background:var(--glow);border-color:var(--glow);color:var(--on-glow)}"+
  /* Kennzahlen-Chips */
  ".mx-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 calc(-1*clamp(16px,4vw,44px));padding:0 clamp(16px,4vw,44px) 2px;scroll-padding:0 16px}.mx-chips::-webkit-scrollbar{display:none}"+
  ".mx-chip{flex:none;display:grid;gap:1px;min-width:142px;text-align:left;background:var(--panel);border:1px solid color-mix(in srgb,var(--line) 75%,transparent);border-radius:14px;padding:10px 14px;color:var(--ink);font:inherit;cursor:pointer}"+
  ".mx-chip>span{font-size:12.5px;color:var(--ink-3);white-space:nowrap}.mx-chip>b{font-size:20px;font-weight:650;letter-spacing:-.02em;white-space:nowrap}.mx-chip>i{font-style:normal;font-size:12px;color:var(--ink-3);white-space:nowrap}.mx-chip>i em{font-style:normal}"+
  ".mx-chip.glow{border-color:var(--glow);background:var(--glow-soft)}.mx-chip.bad{border-color:color-mix(in srgb,var(--bad) 40%,transparent);background:var(--bad-soft)}.mx-chip.warn{border-color:color-mix(in srgb,var(--warn) 40%,transparent);background:var(--warn-soft)}"+
  ".mx-chip:active{transform:scale(.97)}"+
  /* Zeilen */
  ".mx-row{display:flex;width:100%;gap:12px;align-items:center;justify-content:space-between;text-align:left;border:0;border-top:1px solid var(--line);background:none;padding:10px 12px 10px 16px;min-height:60px;color:var(--ink);font:inherit;cursor:pointer}"+
  ".mx-row:active{background:var(--sunk)}"+
  ".mx-l{display:grid;min-width:0;gap:2px}.mx-l b{font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mx-l>span{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
  ".mx-r{display:flex;align-items:center;gap:4px;flex:none;color:var(--ink-3)}.mx-r small{font-size:12.5px}.mx-r>svg{width:18px;height:18px}.mx-r.up>svg{transform:rotate(90deg)}"+
  ".mx-row:not(.unread) .mx-l b{font-weight:500}.mx-row.unread{box-shadow:inset 3px 0 0 var(--glow)}"+
  /* Feed-Zeilen größer */
  ".mx-feed .feed{border-top:1px solid var(--line)}.mx-feed .feed .item{min-height:62px;padding:10px 14px 10px 0!important}"+
  ".mx-feed .item .t{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mx-feed .item .d{font-size:13px}"+
  /* Tagesliste */
  ".mx-day{padding:4px 0 6px}.mx-day+.mx-day{border-top:1px solid var(--line);padding-top:10px}"+
  ".mx-dh{font-size:13px;font-weight:700;color:var(--ink-3);margin-bottom:4px}.mx-dh.today{color:var(--glow)}"+
  ".mx-ev{display:grid;grid-template-columns:60px 3px minmax(0,1fr);gap:10px;align-items:stretch;padding:6px 0;min-height:44px}"+
  ".mx-ev>span{font-size:13px;font-weight:600;color:var(--ink-2);padding-top:1px}.mx-ev>i{border-radius:2px;background:var(--glow)}"+
  ".mx-ev b{display:block;font-weight:600;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mx-ev small{display:block;color:var(--ink-3);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"+
  ".mx-none{font-size:14px;color:var(--ink-3);padding:4px 0 6px}"+
  /* To-Dos: große Häkchen + Eingabe */
  ".mx-todos .tdrow{grid-template-columns:28px minmax(0,1fr);gap:12px;min-height:54px;padding:8px 16px}"+
  ".mx-todos .tdrow input{width:24px;height:24px}"+
  ".mx-todos .tdrow .todo-t{font-size:15px;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;padding:0;margin:6px 0;line-height:1.35}"+
  ".mx-todos .tdrow .due{font-size:12.5px}"+
  ".mx-todos .todo-add{display:grid;grid-template-columns:minmax(0,1fr) 54px;grid-template-areas:'t t' 'd b';gap:8px;padding:12px 16px 14px;border-top:1px solid var(--line)}"+
  ".mx-todos .todo-add input[name=text]{grid-area:t}.mx-todos .todo-add input[name=due]{grid-area:d;max-width:none!important}.mx-todos .todo-add .btn{grid-area:b;justify-content:center;font-size:22px;border-radius:12px}"+
  ".mx-todos .todo-add input.f{height:46px;font-size:16px;border-radius:12px}"+
  ".mx .empty{padding:14px 16px;color:var(--ink-3);font-size:14px}"+
  /* Monatseinkommen */
  ".mx-inc .mx-row{border-top:0;min-height:64px}.mx-inc .mx-l>span{font-size:13px}.mx-inc .mx-l b{font-size:20px;font-weight:650}.mx-inc .mx-l b small{font:500 13px var(--f-body);color:var(--ink-3)}"+
  ".mx-incb{border-top:1px solid var(--line)}.mx-il{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--line);min-height:52px}"+
  ".mx-il span{display:grid;min-width:0;font-size:15px}.mx-il small{font-size:12.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mx-il b{font-weight:600;font-size:15px;white-space:nowrap}.mx-incb .mx-more{border-top:0}"+
"}");
})();
