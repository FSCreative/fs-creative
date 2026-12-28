/* Blitzdings-Admin im Cockpit (Simon 14.12.2026: „kompletten Adminbereich von Blitzdings mit allen Unterseiten und Funktionen“).
   Eigene Ansicht „blitzdings“ wie kochdu: links Unterseiten, rechts Inhalt. Daten/Aktionen über /admin/api/blitzdings/admin
   (server.js → Blitzdings /api/cockpit/admin, Token bleibt am Server; Logik in blitzdings/src/lib/adminApi.ts).
   Nutzt die gemeinsamen Bausteine der kochdu-Seite (F.KD.ui, Klassen kdx-*), damit alles gleich aussieht.
   Lädt nach kd-*.js (alphabetisch). */
(function(){
"use strict";
var F=window.FSC; if(!F) return;
var esc=F.esc, BASE="/admin/api/blitzdings/admin";
var BZ=F.BZ={cache:{},pending:{}};
var S={tab:"start",edit:null,bf:"upcoming",bsort:"date_asc",bq:"",m:"",dmode:"move",vf:"all",upage:1,uq:"",range:"30d",nlSubj:"",nlHtml:"",tm:"open",pick:""};
try{ var sv=F.ls("fsc_bz"); if(sv) ["tab","bf","bsort","m","dmode","vf","range"].forEach(function(k){ if(sv[k]) S[k]=sv[k]; }); }catch(e){}
function keep(){ F.ls("fsc_bz",{tab:S.tab,bf:S.bf,bsort:S.bsort,m:S.m,dmode:S.dmode,vf:S.vf,range:S.range}); }
var TOUCH="@media (max-width:900px),(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){";   /* zu- oder aufgeklapptes Handy */
function ui(){ return F.KD&&F.KD.ui; }
F.icons.camera=F.icons.camera||'<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>';
F.icons.gift=F.icons.gift||'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-2-4-6-4-6-1.5S10 8 12 8zm0 0c2-4 6-4 6-1.5S14 8 12 8z"/>';
F.icons.trophy=F.icons.trophy||'<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>';
F.icons.list=F.icons.list||'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>';
F.icons.calendar=F.icons.calendar||F.icons.kal||'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>';
F.icons.users=F.icons.users||'<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.6a3 3 0 0 1 0 6"/><path d="M18 14.2a5 5 0 0 1 3 5.8"/>';
F.icons.trend=F.icons.trend||'<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>';
F.icons.image=F.icons.image||'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>';

/* ---------- Schnittstelle ---------- */
BZ.api=function(q){ return F.api(BASE+(q?"?"+q:"")); };
BZ.op=function(op,body){ return F.api(BASE,{body:Object.assign({op:op},body||{})}); };
function errOf(j){ if(!j) return "Keine Antwort von Blitzdings"; if(j.ok===false||j.error) return String(j.error==="unauthorized"?"Blitzdings lehnt den Zugang ab (Token prüfen)":j.error||"Fehler"); return ""; }
BZ.get=function(q,maxAge){
  var c=BZ.cache[q]; if(c&&(!maxAge||Date.now()-c.at<maxAge)) return c.data;
  if(!BZ.pending[q]){ BZ.pending[q]=BZ.api(q).then(function(j){ delete BZ.pending[q]; var e=errOf(j); BZ.cache[q]={at:Date.now(),data:e?{__err:e}:j}; if(F.current==="blitzdings") F.renderSoon(); })
    .catch(function(){ delete BZ.pending[q]; BZ.cache[q]={at:Date.now(),data:{__err:"Keine Verbindung zum Cockpit-Server"}}; if(F.current==="blitzdings") F.renderSoon(); }); }
  return c?c.data:null;
};
BZ.drop=function(pre){ Object.keys(BZ.cache).forEach(function(k){ if(!pre||k.indexOf(pre)===0) delete BZ.cache[k]; }); };
/* Aktion ausführen: Toast, Zwischenspeicher leeren, neu zeichnen */
BZ.run=function(op,body,okText,o){ o=o||{};
  return BZ.op(op,body).then(function(j){ var e=errOf(j); if(e){ F.toast(e,true); return Promise.reject(j); }
    if(okText) F.toast(typeof okText==="function"?okText(j):okText); BZ.drop(); F.renderSoon(); return j; },
    function(x){ F.toast("Keine Verbindung zum Server",true); return Promise.reject(x); });
};
function wait(d,retry){ var U=ui(); if(d===null) return [U.loading(),null]; if(d&&d.__err) return [U.error(d.__err,retry?"bzre:"+retry:""),null]; return ["",d]; }
F.action("bzre",function(k){ BZ.drop(k); F.render(); });

/* ---------- Format ---------- */
var eurc=function(c){ return F.eur((+c||0)/100); };
var MON=["Jänner","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"], WD=["Mo","Di","Mi","Do","Fr","Sa","So"];
function dIso(iso){ return iso?new Date(iso+"T00:00:00").toLocaleDateString("de-AT",{weekday:"short",day:"2-digit",month:"2-digit",year:"numeric"}):"—"; }
function dRange(b){ return dIso(b.eventDate)+(b.eventEndDate&&b.eventEndDate!==b.eventDate?" – "+dIso(b.eventEndDate):""); }
function todayIso(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
var ST={PENDING:["Offen","warn"],CONFIRMED:["Bestätigt","ok"],COMPLETED:["Abgeschlossen","grey"],CANCELLED:["Storniert","bad"]};
var PS={UNPAID:["Zahlung offen","warn"],PAID:["Bezahlt","ok"],REFUNDED:["Erstattet","grey"]};
var TYPE={MINI:"Mini",BUSINESS:"Business",VIDEO360:"360°"};
function pill(m,k){ var x=m[k]||[k,"grey"]; return '<span class="bzx-p '+x[1]+'">'+esc(x[0])+'</span>'; }
function shortPkg(n){ return String(n||"").replace("Blitzdings ","").replace("Blitzdings","BD"); }

/* ---------- Unterseiten ---------- */
var TABS=[
  ["start","Übersicht","chart","Termine, Zahlungen, Google-Kalender"],
  ["buchungen","Buchungen","list","Alle Buchungen und Angebote"],
  ["kalender","Kalender","calendar","Monatsansicht mit Ziehen & Ablegen"],
  ["verf","Verfügbarkeit","lock","Tage sperren, Belegung je Box"],
  ["pakete","Pakete & Extras","box","Preise, Texte, Extras"],
  ["gutscheine","Gutscheine","gift","Codes anlegen und verwalten"],
  ["spiel","Gewinnspiel","trophy","Freigabe, Countdown, Gewinner"],
  ["newsletter","Newsletter","post","Schreiben, testen, versenden"],
  ["galerie","Galerie","image","Fotos und Videos der Mottos"],
  ["nutzer","Nutzer","users","Kundenkonten, Passwort-Links"],
  ["statistik","Statistik","trend","Buchungen, Umsatz, Besucher"]
];
function tabOf(id){ return TABS.filter(function(t){ return t[0]===id; })[0]||TABS[0]; }
function go(tab){ S.tab=tab; S.edit=null; keep(); if(F.current!=="blitzdings") F.go("blitzdings"); else { F.render(); window.scrollTo(0,0); } }
BZ.go=go;
F.action("bztab",function(t){ go(t); });

/* ===== Übersicht ===== */
function vStart(){
  var U=ui(), w=wait(BZ.get("view=overview",60000),"view=overview"); if(!w[1]) return w[0]; var d=w[1], s=d.stats;
  var k=function(l,v,cls,act){ return '<button type="button" class="bzx-kpi'+(cls?' '+cls:'')+'"'+(act?' data-act="'+act+'"':'')+'><small>'+esc(l)+'</small><b>'+v+'</b></button>'; };
  var kp='<div class="bzx-kpis">'+k("Umsatz bezahlt",esc(eurc(s.paidCents)),"main","bzbf:paid")+k("Offen",esc(eurc(s.openCents)),s.openCents>0?"warn":"","bzbf:unpaid")+
    k("Buchungen unbezahlt",s.unpaid,"","bzbf:unpaid")+k("Bestätigt",s.confirmed,"","bzbf:confirmed")+k("Offene Angebote",s.offers,s.offers?"warn":"","bzbf:offers")+'</div>';
  var up=d.upcoming.length?d.upcoming.map(bookRow).join(""):F.nk.empty("calendar","Keine anstehenden Termine","");
  var g=d.google;
  var gc=U.card("Google Kalender",'<span class="bzx-p '+(g.connected?"ok":"warn")+'">'+(g.connected?"Verbunden":"Nicht verbunden")+'</span>',
    '<p class="muted" style="margin:0 0 10px">Buchungen werden automatisch in deinen Google Kalender geschrieben (anlegen, ändern, stornieren).</p><div class="kdx-row">'+
    (g.connected?'<button class="btn primary" data-act="bzgsync">'+F.svg("refresh")+'Alle Buchungen synchronisieren</button>':'')+
    '<a class="btn" href="'+esc(g.connectUrl)+'" target="_blank" rel="noopener">'+F.svg("external")+(g.connected?"Neu verbinden":"Mit Google verbinden")+'</a></div>'+
    '<p class="kdx-hint">Verbinden läuft über blitzdings.co.at (dort als Admin angemeldet sein). Synchronisieren legt keine Duplikate an.</p>');
  var wm=U.card("Willkommens-Mailing",'', '<p class="muted" style="margin:0 0 10px">Info-Mail mit persönlichem Login-Link ans Kundenportal – ordnet dem Kunden seine Buchungen samt Treuepunkten zu.</p>'+
    '<div class="kdx-row"><input class="f" id="bzWmTest" type="email" placeholder="Test an name@beispiel.at" style="max-width:280px"><button class="btn" data-act="bzwm:test">Test senden</button>'+
    '<span style="flex:1"></span><button class="btn" data-act="bzwm:all">An alle Bestandskunden …</button></div>');
  return kp+U.card("Kommende Termine",'<button class="btn" data-act="bzedit:new">'+F.svg("plus")+'Neue Buchung</button><button class="btn" data-act="bztab:kalender">'+F.svg("calendar")+'Kalender</button>','<div class="bzx-list">'+up+'</div>')+
    '<div class="bzx-two">'+gc+wm+'</div>';
}
F.action("bzbf",function(f){ S.bf=f; go("buchungen"); });
F.action("bzgsync",function(){ BZ.run("google.syncAll",{},function(j){ return j.synced+" von "+j.total+" Buchungen übertragen"; }); });
F.action("bzwm",function(k){
  if(k==="test"){ var e=(document.getElementById("bzWmTest")||{}).value||""; if(!/@/.test(e)){ F.toast("Bitte eine E-Mail-Adresse eintragen",true); return; } BZ.run("welcome.send",{email:e},"Test-Mail an "+e+" gesendet"); return; }
  F.confirm("Willkommens-Mail an ALLE Bestandskunden (nicht stornierte Buchungen) senden?","An alle senden",function(){ BZ.run("welcome.send",{confirmAll:true},function(j){ return "An "+j.sent+" Kunden gesendet"; }); });
});

/* ===== Buchungen ===== */
function bookRow(b){
  var addr=[b.billingStreet,[b.billingZip,b.billingCity].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return '<div class="bzx-b'+(b.status==="CANCELLED"?" off":"")+'">'+
    '<button type="button" class="bzx-bm" data-act="bzedit:'+esc(b.id)+'" title="Bearbeiten">'+
      '<span class="bzx-date"><b>'+esc(b.eventDate?String(+b.eventDate.slice(8,10)):"")+'</b><i>'+esc(b.eventDate?MON[+b.eventDate.slice(5,7)-1].slice(0,3):"")+'</i></span>'+
      '<span class="bzx-bw"><span class="bzx-bt"><b>'+esc(b.customerName)+'</b>'+(b.companyName?' <em>'+esc(b.companyName)+'</em>':'')+'</span>'+
        '<span class="bzx-bs">'+esc(b.package.name)+' · '+esc(dRange(b))+(b.eventLocation?' · '+esc(b.eventLocation):'')+'</span>'+
        '<span class="bzx-bs">'+esc(b.reference)+' · '+esc(b.customerEmail)+(b.customerPhone?' · '+esc(b.customerPhone):'')+(b.extras.length?' · Extras: '+esc(b.extras.map(function(e){ return e.name; }).join(", ")):'')+'</span>'+
        (b.note?'<span class="bzx-note">„'+esc(b.note)+'“</span>':'')+(b.companyName&&(b.vatId||addr)?'<span class="bzx-bs">'+esc([b.vatId?"UID "+b.vatId:"",addr].filter(Boolean).join(" · "))+'</span>':'')+
      '</span>'+
      '<span class="bzx-br"><b class="money">'+esc(eurc(b.totalCents))+'</b>'+pill(ST,b.status)+pill(PS,b.paymentStatus)+
        (b.offerSentAt&&b.status==="PENDING"?'<span class="bzx-p warn">Angebot offen</span>':'')+(b.cockpitInvoiceNr?'<span class="bzx-p info">'+esc(b.cockpitInvoiceNr)+'</span>':'')+'</span>'+
    '</button>'+
    '<div class="bzx-ba">'+
      (b.status!=="CONFIRMED"?'<button class="btn sm" data-act="bzst:'+esc(b.id)+'~CONFIRMED">'+F.svg("check")+'Bestätigen</button>':'')+
      (b.status!=="COMPLETED"&&b.status!=="CANCELLED"?'<button class="btn sm" data-act="bzst:'+esc(b.id)+'~COMPLETED">Abgeschlossen</button>':'')+
      '<button class="btn sm" data-act="bzpay:'+esc(b.id)+'~'+(b.paymentStatus==="PAID"?"UNPAID":"PAID")+'">'+(b.paymentStatus==="PAID"?"Als offen markieren":F.svg("euro")+"Als bezahlt markieren")+'</button>'+
      '<button class="btn sm" data-act="bzoffer:'+esc(b.id)+'">'+F.svg("send")+'Angebot senden</button>'+
      '<span style="flex:1"></span>'+
      (b.status!=="CANCELLED"?'<button class="btn sm" data-act="bzst:'+esc(b.id)+'~CANCELLED">Stornieren</button>':'<button class="btn sm" data-act="bzst:'+esc(b.id)+'~CONFIRMED">Wieder aktivieren</button>')+
      '<button class="btn sm icon" data-act="bzdel:'+esc(b.id)+'" title="Löschen" aria-label="Buchung löschen">'+F.svg("trash")+'</button>'+
    '</div></div>';
}
function vBuchungen(){
  var U=ui(), q="view=bookings&f="+encodeURIComponent(S.bf)+"&sort="+encodeURIComponent(S.bsort)+(S.bq?"&q="+encodeURIComponent(S.bq):"");
  var d=BZ.get(q,30000), last=BZ.lastB, w=wait(d||last||null,q), data=w[1];
  if(d&&!d.__err) BZ.lastB=d;
  var c=(data&&data.counts)||{};
  var top='<div class="kdx-row" style="margin-bottom:12px">'+U.search("bzQ",S.bq,"Name, E-Mail, Referenz, Ort …")+
    '<select class="f" id="bzSort" style="width:auto">'+[["date_asc","Termin (nächste zuerst)"],["date_desc","Termin (späteste)"],["created_desc","Neueste zuerst"],["status","Status"],["customer","Kundenname"],["total_desc","Betrag (hoch)"]].map(function(o){ return '<option value="'+o[0]+'"'+(S.bsort===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join("")+'</select>'+
    '<button class="btn primary" data-act="bzedit:new">'+F.svg("plus")+'Neue Buchung</button></div>'+
    U.seg("bzbfs",S.bf,[["upcoming","Anstehend",c.upcoming],["all","Alle",c.all],["unpaid","Zahlung offen",c.unpaid],["paid","Bezahlt",c.paid],["confirmed","Bestätigt",c.confirmed],["pending","Offen",c.pending],["offers","Angebote",c.offers],["cancelled","Storniert",c.cancelled]]);
  if(!data) return top+w[0];
  var list=data.bookings;
  return top+'<div class="bzx-list" style="margin-top:12px">'+(list.length?list.map(bookRow).join(""):F.nk.empty("list","Keine Buchungen in dieser Auswahl",""))+'</div>'+(d===null?'<div class="kdx-hint">aktualisiert …</div>':'');
}
F.action("bzbfs",function(f){ S.bf=f; keep(); F.render(); });
F.listen("change","#bzSort",function(el){ S.bsort=el.value; keep(); F.render(); });
var bqT=null; F.listen("input","#bzQ",function(el){ S.bq=el.value; clearTimeout(bqT); bqT=setTimeout(function(){ F.render(); },250); });
F.action("bzst",function(a){ var x=a.split("~"), L={CONFIRMED:"Bestätigt",COMPLETED:"Abgeschlossen",CANCELLED:"Storniert"};
  var run=function(){ BZ.run("booking.status",{id:x[0],status:x[1]},L[x[1]]||"Gespeichert"); };
  if(x[1]==="CANCELLED") F.confirm("Buchung stornieren? Der Termin wird im Kalender wieder frei.","Stornieren",run,true); else run(); });
F.action("bzpay",function(a){ var x=a.split("~"); BZ.run("booking.payment",{id:x[0],paymentStatus:x[1]},x[1]==="PAID"?"Als bezahlt markiert":"Als offen markiert"); });
F.action("bzoffer",function(id){ F.confirm("Angebot per E-Mail an den Kunden senden (mit Annahme-Link und Zahlungswahl)?","Senden",function(){ BZ.run("booking.offer",{id:id},function(j){ return j.sent?"Angebot gesendet":"Gespeichert – E-Mail-Versand fehlgeschlagen"; }); }); });
F.action("bzdel",function(id){ F.confirm("Buchung endgültig löschen? Das kann nicht rückgängig gemacht werden.","Endgültig löschen",function(){ BZ.run("booking.delete",{id:id},"Buchung gelöscht").then(function(){ if(S.edit===id){ S.edit=null; F.render(); } }); },true); });

/* ===== Buchung anlegen / bearbeiten ===== */
F.action("bzedit",function(id){ S.edit=id; S.editDate=null; S.quote=null; if(F.current!=="blitzdings") F.go("blitzdings"); else { F.render(); window.scrollTo(0,0); } });
F.action("bznew",function(date){ S.edit="new"; S.editDate=date||null; S.quote=null; F.render(); window.scrollTo(0,0); });
function vEdit(){
  var U=ui(), fw=wait(BZ.get("view=form",300000),"view=form"); if(!fw[1]) return fw[0];
  var isNew=S.edit==="new", b=null;
  if(!isNew){ var bw=wait(BZ.get("view=booking&id="+encodeURIComponent(S.edit),15000),"view=booking"); if(!bw[1]) return bw[0]; b=bw[1].booking; }
  var fd=fw[1], v=function(k,d){ return b?(b[k]==null?"":b[k]):(d==null?"":d); }, sel={};
  (b?b.extras:[]).forEach(function(e){ var x=fd.extras.filter(function(y){ return y.name===e.name; })[0]; if(x) sel[x.slug]=1; });
  var pkgSlug=b?b.package.slug:((fd.packages.filter(function(p){ return p.active; })[0]||fd.packages[0]||{}).slug);
  var f=U.fld, so=function(n,val,opts){ return '<select class="f" name="'+n+'">'+opts.map(function(o){ return '<option value="'+o[0]+'"'+(String(val)===o[0]?' selected':'')+'>'+esc(o[1])+'</option>'; }).join("")+'</select>'; };
  var custs=fd.customers||[];
  var body='<form data-form="bzbook" class="bzx-form" data-id="'+esc(b?b.id:"")+'">'+
    '<datalist id="bzCustN">'+custs.map(function(c){ return '<option value="'+esc(c.customerName)+'">'+esc(c.customerEmail)+'</option>'; }).join("")+'</datalist>'+
    '<datalist id="bzCustE">'+custs.map(function(c){ return '<option value="'+esc(c.customerEmail)+'">'+esc(c.customerName)+'</option>'; }).join("")+'</datalist>'+
    '<div class="bzx-fs"><h3>Termin</h3><div class="bzx-g3">'+
      '<label class="fl">Paket'+so("packageSlug",pkgSlug,fd.packages.map(function(p){ return [p.slug,p.name+" · "+eurc(p.priceCents)+(p.active?"":" (inaktiv)")]; }))+'</label>'+
      f("Veranstaltung von","eventDate",v("eventDate",S.editDate||""),{type:"date"})+f("bis (optional, mehrtägig)","eventEndDate",v("eventEndDate"),{type:"date",hint:"Jeder weitere Tag −10 % auf den Paketpreis"})+
    '</div>'+f("Veranstaltungsort","eventLocation",v("eventLocation"))+'</div>'+
    '<div class="bzx-fs"><h3>Kunde</h3><div class="bzx-g2">'+
      '<label class="fl">Name<input class="f" name="customerName" list="bzCustN" required value="'+esc(v("customerName"))+'" autocomplete="off"><span class="kdx-hint">Bestehenden Kunden wählen – Daten werden übernommen</span></label>'+
      '<label class="fl">E-Mail<input class="f" name="customerEmail" type="email" list="bzCustE" required value="'+esc(v("customerEmail"))+'" autocomplete="off"></label>'+
      f("Telefon","customerPhone",v("customerPhone"))+
      '<label class="fl">Kundentyp'+so("customerType",v("customerType","PRIVATE"),[["PRIVATE","Privatkunde"],["COMPANY","Firmenkunde"]])+'</label>'+
    '</div></div>'+
    '<div class="bzx-fs"><h3>Rechnungsadresse &amp; Firma</h3><div class="bzx-g2">'+f("Firmenname","companyName",v("companyName"))+f("UID-Nummer","vatId",v("vatId"),{ph:"ATU…"})+
      f("Straße & Nr.","billingStreet",v("billingStreet"),{wide:true})+f("PLZ","billingZip",v("billingZip"))+f("Ort","billingCity",v("billingCity"))+'</div></div>'+
    '<div class="bzx-fs"><h3>Extras</h3><div class="bzx-ex">'+fd.extras.map(function(e){ return '<label class="bzx-chk'+(sel[e.slug]?' on':'')+'"><input type="checkbox" name="extra" value="'+esc(e.slug)+'"'+(sel[e.slug]?' checked':'')+'><span>'+esc(e.name)+'<em>'+esc(eurc(e.priceCents))+(e.active?"":" · inaktiv")+'</em></span></label>'; }).join("")+'</div></div>'+
    '<div class="bzx-fs"><h3>Preis &amp; Status</h3><div class="bzx-g3">'+
      f("Rabatt","discountValue","",{ph:"0"})+'<label class="fl">Einheit'+so("discountUnit","EUR",[["EUR","€"],["PCT","%"]])+'</label>'+
      f("Gesamt überschreiben (€)","totalEuro",b?(b.totalCents/100).toFixed(2):"",{ph:"automatisch"})+
      '<label class="fl">Status'+so("status",v("status","CONFIRMED"),[["PENDING","Offen (Zahlung offen)"],["CONFIRMED","Bestätigt"],["COMPLETED","Abgeschlossen"],["CANCELLED","Storniert"]])+'</label>'+
      '<label class="fl">Zahlungsstatus'+so("paymentStatus",v("paymentStatus","UNPAID"),[["UNPAID","Offen"],["PAID","Bezahlt"],["REFUNDED","Erstattet"]])+'</label>'+
      '<label class="fl">Zahlungsart'+so("paymentMethod",v("paymentMethod","INVOICE"),[["INVOICE","Auf Rechnung"],["STRIPE","Online (Mollie)"]])+'</label>'+
    '</div><div class="bzx-quote" id="bzQuote">'+quoteHtml()+'</div></div>'+
    f("Anmerkung","note",v("note"),{type:"textarea",rows:3})+
    '<div class="bzx-fa">'+(b?'<button type="button" class="btn danger" data-act="bzdel:'+esc(b.id)+'">'+F.svg("trash")+'Löschen</button>':'<span></span>')+
      '<span class="kdx-row"><button type="button" class="btn" data-act="bzeditx">Abbrechen</button><button class="btn primary">'+F.svg("check")+(b?"Speichern":"Buchung anlegen")+'</button></span></div>'+
  '</form>';
  var head='<div class="bzx-eh"><button class="btn icon" data-act="bzeditx" aria-label="Zurück">'+F.svg("back")+'</button><div><h2>'+(b?esc(b.customerName):"Neue Buchung")+'</h2><span class="muted">'+(b?esc(b.reference)+" · "+pill(ST,b.status)+" "+pill(PS,b.paymentStatus)+(b.cockpitInvoiceNr?' · Rechnung '+esc(b.cockpitInvoiceNr):''):"Bei „Bestätigt“ wird der Kalender gesperrt")+'</span></div>'+
    (b?'<span class="kdx-row"><button class="btn" data-act="bzoffer:'+esc(b.id)+'">'+F.svg("send")+'Angebot senden</button><a class="btn" href="mailto:'+esc(b.customerEmail)+'">'+F.svg("post")+'Mail</a></span>':'')+'</div>';
  setTimeout(quoteNow,30);
  return '<section class="panel kdx-card"><div class="kdx-cb">'+head+body+'</div></section>';
}
function quoteHtml(){ var q=S.quote; if(!q) return '<span class="muted">Preis wird berechnet …</span>';
  return '<span>Paket + Extras'+(q.days>1?" · "+q.days+" Tage":"")+'</span><b class="money">'+esc(eurc(q.baseCents))+'</b><span class="muted">'+(q.final!=null?"→ Gesamt "+esc(eurc(q.final)):"")+'</span>'; }
var qT=null;
function quoteNow(){ var f=document.querySelector('form[data-form="bzbook"]'); if(!f) return; clearTimeout(qT); qT=setTimeout(function(){
  var ex=[].map.call(f.querySelectorAll('input[name="extra"]:checked'),function(i){ return i.value; });
  BZ.op("booking.quote",{packageSlug:f.packageSlug.value,eventDate:f.eventDate.value,eventEndDate:f.eventEndDate.value,extras:ex}).then(function(j){ if(!j||j.ok===false) return;
    var base=j.baseCents||0, dv=parseFloat(String(f.discountValue.value||"0").replace(",","."))||0, disc=f.discountUnit.value==="PCT"?Math.round(base*dv/100):Math.round(dv*100), tot=String(f.totalEuro.value||"").trim();
    S.quote={baseCents:base,days:j.days,final:tot?Math.round(parseFloat(tot.replace(",","."))*100):Math.max(0,base-disc)};
    var el=document.getElementById("bzQuote"); if(el) el.innerHTML=quoteHtml(); }); },200); }
F.listen("change",'form[data-form="bzbook"] select, form[data-form="bzbook"] input',function(el){ if(el.name==="extra") el.closest(".bzx-chk").classList.toggle("on",el.checked); quoteNow(); });
F.listen("input",'form[data-form="bzbook"] [name="discountValue"], form[data-form="bzbook"] [name="totalEuro"]',function(){ quoteNow(); });
/* bestehenden Kunden gewählt → Daten übernehmen */
F.listen("change",'form[data-form="bzbook"] [name="customerName"], form[data-form="bzbook"] [name="customerEmail"]',function(el){
  var fd=BZ.cache["view=form"]&&BZ.cache["view=form"].data, f=el.form; if(!fd||!fd.customers) return;
  var c=fd.customers.filter(function(x){ return el.name==="customerEmail"?x.customerEmail===el.value.trim().toLowerCase():x.customerName===el.value.trim(); })[0]; if(!c) return;
  var set=function(n,v){ if(f[n]&&!f[n].value&&v) f[n].value=v; };
  set("customerName",c.customerName); set("customerEmail",c.customerEmail); set("customerPhone",c.customerPhone); set("companyName",c.companyName); set("vatId",c.vatId); set("billingStreet",c.billingStreet); set("billingZip",c.billingZip); set("billingCity",c.billingCity);
  if(c.customerType&&f.customerType) f.customerType.value=c.customerType;
});
F.form("bzbook",function(f){
  var U=ui(), ex=[].map.call(f.querySelectorAll('input[name="extra"]:checked'),function(i){ return i.value; }), body={extras:ex,id:f.getAttribute("data-id")||""};
  ["packageSlug","eventDate","eventEndDate","eventLocation","customerName","customerEmail","customerPhone","customerType","companyName","vatId","billingStreet","billingZip","billingCity","discountValue","discountUnit","totalEuro","status","paymentStatus","paymentMethod","note"].forEach(function(n){ body[n]=U.fv(f,n); });
  if(!body.eventDate){ F.toast("Bitte ein Datum wählen",true); return; }
  var btn=f.querySelector("button.primary"); if(btn) btn.disabled=true;
  BZ.run("booking.save",body,body.id?"Buchung gespeichert":"Buchung angelegt").then(function(){ S.edit=null; F.render(); window.scrollTo(0,0); },function(){ if(btn) btn.disabled=false; });
});
F.action("bzeditx",function(){ S.edit=null; F.render(); });

/* ===== Kalender ===== */
function monthKey(y,m){ return y+"-"+String(m+1).padStart(2,"0"); }
function vKalender(){
  var U=ui(), now=new Date(), m=S.m||monthKey(now.getFullYear(),now.getMonth()), q="view=calendar&m="+m, w=wait(BZ.get(q,30000),q); if(!w[1]) return calHead(m)+w[0];
  var d=w[1], y=d.year, mo=d.month, first=(new Date(Date.UTC(y,mo,1)).getUTCDay()+6)%7, dim=new Date(Date.UTC(y,mo+1,0)).getUTCDate(), by={}, bl={};
  d.bookings.forEach(function(b){ var s=b.eventDate, e=b.eventEndDate||b.eventDate;
    for(var t=Date.parse(s+"T00:00:00Z");t<=Date.parse(e+"T00:00:00Z");t+=864e5){ var dt=new Date(t); if(dt.getUTCMonth()!==mo) continue; (by[dt.getUTCDate()]=by[dt.getUTCDate()]||[]).push(b); } });
  d.blocked.forEach(function(x){ var n=+x.date.slice(8,10); (bl[n]=bl[n]||[]).push(x); });
  var t=todayIso(), cells="", T=touch(), pk=T&&S.pick?d.bookings.filter(function(b){ return b.id===S.pick; })[0]:null; if(!pk) S.pick="";
  for(var i=0;i<first;i++) cells+='<div class="bzx-cd empty"></div>';
  for(var day=1;day<=dim;day++){ var iso=monthKey(y,mo)+"-"+String(day).padStart(2,"0"), wk=((first+day-1)%7)>=5;
    cells+='<div class="bzx-cd'+(iso===t?" today":"")+(wk?" we":"")+(bl[day]?" blk":"")+'" data-bzday="'+iso+'"'+(T&&S.pick?' data-act="bzput:'+iso+'" role="button"':T&&!by[day]&&S.tm==="open"?' data-act="bznew:'+iso+'"':'')+'><div class="bzx-cdh"><span>'+day+'</span><button type="button" class="bzx-add" data-act="bznew:'+iso+'" title="Neue Buchung am '+day+'.'+(mo+1)+'." aria-label="Neue Buchung">+</button></div>'+
      (bl[day]||[]).map(function(x){ return '<div class="bzx-blk">'+F.svg("lock")+esc((x.type?TYPE[x.type]+": ":"")+(x.reason||"gesperrt"))+'</div>'; }).join("")+
      (by[day]||[]).map(function(b){ return '<div class="bzx-chip '+b.status.toLowerCase()+(b.paymentStatus==="PAID"?" paid":"")+(T&&S.pick===b.id?" pick":"")+'" draggable="true" data-bzdrag="'+esc(b.id)+'" data-act="'+(T&&S.tm!=="open"?"bzpick:":"bzedit:")+esc(b.id)+'" title="'+esc(b.package.name+" · "+b.customerName+" · "+(ST[b.status]||[""])[0]+" · "+eurc(b.totalCents))+'"><i>'+esc(shortPkg(b.package.name))+'</i> '+esc(b.customerName)+'</div>'; }).join("")+'</div>'; }
  var modes=[["move","Verschieben"],["copy","Kopieren"],["extend","Bis-Datum ziehen"]];
  var help={move:"Termin auf einen anderen Tag ziehen, um ihn zu verschieben (Dauer bleibt).",copy:"Termin auf einen Tag ziehen legt eine Kopie als neue Buchung an (Zahlung offen).",extend:"Termin auf einen späteren Tag ziehen macht ihn mehrtägig, auf den Starttag zurück wieder eintägig."};
  /* Am Handy gibt es kein Ziehen mit der Maus: Aktion wählen, Termin antippen, neuen Tag antippen (mit Rückfrage) */
  var bar=T?'<div class="bzx-tm">'+U.seg("bztm",S.tm,[["open","Öffnen"],["move","Verschieben"],["copy","Kopieren"],["extend","Verlängern"]])+(S.tm==="open"?'':'<p class="bzx-th'+(pk?' on':'')+'"><span>'+(pk?'<b>'+esc(pk.customerName)+'</b>, '+esc(dRange(pk))+' – jetzt den '+(S.tm==="extend"?"letzten":"neuen")+' Tag antippen':'Zuerst den Termin antippen')+'</span>'+(pk?'<button type="button" class="btn" data-act="bzpick:">Abbrechen</button>':'')+'</p>')+'</div>':
    '<div class="kdx-row" style="margin-bottom:10px"><span class="muted">Ziehen:</span>'+U.seg("bzdm",S.dmode,modes)+'<span class="muted" style="flex:1;min-width:200px">'+esc(help[S.dmode])+'</span></div>';
  var lst=T?'<div class="bzx-ml">'+d.bookings.slice().sort(function(a,b){ return a.eventDate<b.eventDate?-1:1; }).map(function(b){ return '<button type="button" class="'+b.status.toLowerCase()+(S.pick===b.id?" pick":"")+'" data-act="'+(S.tm!=="open"?"bzpick:":"bzedit:")+esc(b.id)+'"><b>'+esc(String(+b.eventDate.slice(8,10)))+'.</b><span><b>'+esc(b.customerName)+'</b><em>'+esc(b.package.name)+(b.eventEndDate&&b.eventEndDate!==b.eventDate?" · bis "+esc(F.de(b.eventEndDate)):"")+'</em></span>'+F.svg("chevR")+'</button>'; }).join("")+'</div>':'';
  return calHead(m)+'<section class="panel kdx-card"><div class="kdx-cb">'+bar+
    '<div class="bzx-cal"><div class="bzx-wd">'+WD.map(function(x){ return '<span>'+x+'</span>'; }).join("")+'</div><div class="bzx-grid">'+cells+'</div></div>'+
    '<div class="bzx-leg"><span class="bzx-chip confirmed">Bestätigt</span><span class="bzx-chip pending">Offen</span><span class="bzx-chip completed">Abgeschlossen</span><span class="bzx-chip confirmed paid">bezahlt</span><span class="muted">Stornierte werden nicht angezeigt · '+(T?"Freien Tag antippen legt eine neue an":"Klick öffnet die Buchung · „+“ legt eine neue an")+'</span></div>'+lst+'</div></section>'+
    (d.subUrl?U.card("Kalender-Abo","",'<p class="muted" style="margin:0 0 8px">In Google/Apple Kalender per URL abonnieren – neue Buchungen erscheinen automatisch.</p><div class="kdx-row"><code class="bzx-code">'+esc(d.subUrl)+'</code><button class="btn" data-act="bzcopy:'+esc(d.subUrl)+'">'+F.svg("copy")+'Kopieren</button></div><p class="kdx-hint">Privater Schlüssel – nicht weitergeben.</p>'):'');
}
function calHead(m){ var y=+m.slice(0,4), mo=+m.slice(5,7)-1, p=new Date(y,mo-1,1), n=new Date(y,mo+1,1);
  return '<div class="bzx-ch"><button class="btn icon" data-act="bzm:'+monthKey(p.getFullYear(),p.getMonth())+'" aria-label="Voriger Monat">'+F.svg("chevL")+'</button><h2>'+MON[mo]+' <i>'+y+'</i></h2><button class="btn icon" data-act="bzm:'+monthKey(n.getFullYear(),n.getMonth())+'" aria-label="Nächster Monat">'+F.svg("chevR")+'</button>'+
    '<button class="btn" data-act="bzm:">Heute</button><span style="flex:1"></span><button class="btn primary" data-act="bznew:">'+F.svg("plus")+'Termin</button></div>'; }
F.action("bzm",function(m){ S.m=m; S.pick=""; keep(); F.render(); });
F.action("bzdm",function(m){ S.dmode=m; keep(); F.render(); });
F.action("bzcopy",function(v){ if(navigator.clipboard) navigator.clipboard.writeText(v).then(function(){ F.toast("Kopiert"); }); });
/* Antippen statt Ziehen (Klapphandy) */
function touch(){ return !!(window.matchMedia&&matchMedia(TOUCH.slice(7,-1)).matches); }
F.action("bztm",function(m){ S.tm=m; S.pick=""; F.render(); });
F.action("bzpick",function(id){ S.pick=S.pick===id?"":id; F.render(); });
F.action("bzput",function(iso){ var c=BZ.cache["view=calendar&m="+(S.m||todayIso().slice(0,7))], b=c&&c.data&&c.data.bookings&&c.data.bookings.filter(function(x){ return x.id===S.pick; })[0], m=S.tm; if(!b||m==="open") return;
  var q={move:"Termin von „"+b.customerName+"“ auf "+F.de(iso)+" verschieben? Die Dauer bleibt.",copy:"Buchung von „"+b.customerName+"“ am "+F.de(iso)+" als neue Buchung anlegen? Die Zahlung ist dann offen.",extend:"Termin von „"+b.customerName+"“ bis "+F.de(iso)+" verlängern?"}[m];
  F.confirm(q,{move:"Verschieben",copy:"Kopieren",extend:"Verlängern"}[m],function(){ S.pick=""; S.tm="open"; BZ.run("booking."+m,{id:b.id,date:iso},{move:"Verschoben auf ",copy:"Kopie angelegt am ",extend:"Bis-Datum gesetzt: "}[m]+F.de(iso)); }); });
/* Ziehen & Ablegen */
var DRAG=null;
document.addEventListener("dragstart",function(e){ var el=e.target.closest&&e.target.closest("[data-bzdrag]"); if(!el) return; DRAG=el.getAttribute("data-bzdrag"); el.classList.add("drag"); try{ e.dataTransfer.setData("text/plain",DRAG); e.dataTransfer.effectAllowed="copyMove"; }catch(x){} });
document.addEventListener("dragend",function(){ DRAG=null; document.querySelectorAll(".bzx-cd.over,.bzx-chip.drag").forEach(function(x){ x.classList.remove("over","drag"); }); });
document.addEventListener("dragover",function(e){ if(!DRAG) return; var c=e.target.closest&&e.target.closest("[data-bzday]"); if(!c) return; e.preventDefault(); document.querySelectorAll(".bzx-cd.over").forEach(function(x){ if(x!==c) x.classList.remove("over"); }); c.classList.add("over"); });
document.addEventListener("drop",function(e){ if(!DRAG) return; var c=e.target.closest&&e.target.closest("[data-bzday]"); if(!c) return; e.preventDefault(); var id=DRAG, iso=c.getAttribute("data-bzday"); DRAG=null; c.classList.remove("over");
  var op=S.dmode==="copy"?"booking.copy":S.dmode==="extend"?"booking.extend":"booking.move", t={move:"Verschoben auf ",copy:"Kopie angelegt am ",extend:"Bis-Datum gesetzt: "}[S.dmode];
  BZ.run(op,{id:id,date:iso},t+F.de(iso)); });

/* ===== Verfügbarkeit ===== */
function vVerf(){
  var U=ui(), w=wait(BZ.get("view=availability&days=60",30000),"view=availability"); if(!w[1]) return w[0]; var d=w[1];
  var form=U.card("Tage sperren","",'<form data-form="bzblock" class="bzx-g4">'+U.fld("Von","from",todayIso(),{type:"date"})+U.fld("Bis (optional)","to","",{type:"date"})+
    '<label class="fl">Box<select class="f" name="type"><option value="">Alle Boxen</option><option value="MINI">Mini</option><option value="BUSINESS">Business</option><option value="VIDEO360">360°</option></select></label>'+
    U.fld("Grund","reason","",{ph:"z. B. Urlaub"})+'<div class="kdx-wide"><button class="btn primary">'+F.svg("lock")+'Sperren</button></div></form>');
  var bl=d.blocked.length?d.blocked.map(function(x){ return '<div class="bzx-li"><span>'+F.svg("lock")+'<b>'+esc(dIso(x.date))+'</b> · '+esc(x.type?TYPE[x.type]:"Alle Boxen")+(x.reason?' · '+esc(x.reason):'')+'</span><button class="btn sm" data-act="bzunblock:'+esc(x.id)+'">Freigeben</button></div>'; }).join(""):'<p class="muted">Keine gesperrten Tage.</p>';
  var rows="", start=Date.parse(d.from+"T00:00:00Z");
  for(var i=0;i<d.days;i++){ var dt=new Date(start+i*864e5), iso=dt.toISOString().slice(0,10), o=d.occ[iso]||{}, we=dt.getUTCDay()===0||dt.getUTCDay()===6;
    rows+='<div class="bzx-or'+(we?" we":"")+'"><span>'+esc(dIso(iso))+'</span>'+d.types.map(function(t){ var x=o[t];
      return x?(x.kind==="booking"?'<button class="bzx-oc bk" data-act="bzedit:'+esc(x.id)+'" title="'+esc(x.label)+'">'+esc(x.label)+'</button>':'<span class="bzx-oc bl" title="'+esc(x.label)+'">'+esc(x.label)+'</span>'):'<span class="bzx-oc fr">frei</span>'; }).join("")+'</div>'; }
  return '<div class="bzx-two">'+form+U.card("Gesperrte Tage",'<span class="muted">'+d.blocked.length+'</span>','<div class="bzx-list">'+bl+'</div>')+'</div>'+
    U.card("Belegung · nächste "+(d.days?d.days+" Tage":"Tage"),'','<div class="bzx-occ"><div class="bzx-or head"><span>Datum</span>'+d.types.map(function(t){ return '<span>'+esc(TYPE[t])+'</span>'; }).join("")+'</div>'+rows+'</div>');
}
F.form("bzblock",function(f){ var U=ui(), a=U.fv(f,"from"), b=U.fv(f,"to")||a, dates=[];
  if(!a){ F.toast("Bitte ein Datum wählen",true); return; }
  for(var t=Date.parse(a+"T00:00:00Z");t<=Date.parse(b+"T00:00:00Z")&&dates.length<120;t+=864e5) dates.push(new Date(t).toISOString().slice(0,10));
  BZ.run("blocked.add",{dates:dates,type:U.fv(f,"type"),reason:U.fv(f,"reason")},dates.length+(dates.length===1?" Tag gesperrt":" Tage gesperrt")); });
F.action("bzunblock",function(id){ BZ.run("blocked.remove",{id:id},"Tag freigegeben"); });

/* ===== Pakete & Extras ===== */
function vPakete(){
  var U=ui(), w=wait(BZ.get("view=packages",60000),"view=packages"); if(!w[1]) return w[0]; var d=w[1];
  var pk=d.packages.map(function(p){ return '<div class="bzx-pk'+(p.active?"":" off")+'"><div class="bzx-pkh"><div><b>'+esc(p.name)+'</b><span class="muted">'+esc(p.tagline||"")+'</span></div><b class="money">'+esc(eurc(p.priceCents))+'</b></div>'+
    '<div class="bzx-tags">'+p.resourceTypes.map(function(t){ return '<span class="bzx-p info">'+esc(TYPE[t]||t)+'</span>'; }).join("")+'<span class="bzx-p grey">'+p.loyaltyPoints+' Treuepunkte</span><span class="bzx-p grey">'+p.bookings+' Buchungen</span>'+(p.extras.length?'<span class="bzx-p grey">'+p.extras.length+' Extras</span>':'<span class="bzx-p grey">alle Extras</span>')+'</div>'+
    (p.features.length?'<ul class="bzx-ul">'+p.features.slice(0,5).map(function(x){ return '<li>'+esc(x)+'</li>'; }).join("")+(p.features.length>5?'<li class="muted">+ '+(p.features.length-5)+' weitere</li>':'')+'</ul>':'')+
    '<div class="kdx-row">'+U.sw("bzpkact:"+p.id+"~"+(p.active?0:1),p.active,p.active?"Auf der Website sichtbar":"Ausgeblendet")+'<button class="btn" data-act="bzpkedit:'+esc(p.id)+'">'+F.svg("edit")+'Bearbeiten</button></div></div>'; }).join("");
  var ex=d.extras.map(function(e){ return '<div class="bzx-li'+(e.active?"":" off")+'"><span><b>'+esc(e.name)+'</b> · <span class="money">'+esc(eurc(e.priceCents))+'</span>'+(e.description?'<em class="muted"> · '+esc(e.description)+'</em>':'')+'</span><span class="kdx-row">'+
    '<button class="btn sm" data-act="bzexact:'+esc(e.id)+'~'+(e.active?0:1)+'">'+(e.active?"Ausblenden":"Aktivieren")+'</button><button class="btn sm" data-act="bzexedit:'+esc(e.id)+'">'+F.svg("edit")+'</button></span></div>'; }).join("");
  return U.card("Pakete",'<button class="btn primary" data-act="bzpkedit:new">'+F.svg("plus")+'Neues Paket</button>','<div class="bzx-pks">'+pk+'</div>')+
    U.card("Extras",'<button class="btn" data-act="bzexedit:new">'+F.svg("plus")+'Neues Extra</button>','<div class="bzx-list">'+(ex||'<p class="muted">Noch keine Extras.</p>')+'</div>');
}
F.action("bzpkact",function(a){ var x=a.split("~"); BZ.run("package.toggle",{id:x[0],active:x[1]==="1"},x[1]==="1"?"Paket sichtbar":"Paket ausgeblendet"); });
F.action("bzexact",function(a){ var x=a.split("~"); BZ.run("extra.toggle",{id:x[0],active:x[1]==="1"},x[1]==="1"?"Extra aktiv":"Extra ausgeblendet"); });
F.action("bzpkedit",function(id){ var U=ui(), d=BZ.cache["view=packages"]&&BZ.cache["view=packages"].data; if(!d) return;
  var p=id==="new"?{id:"",name:"",tagline:"",description:"",priceCents:0,loyaltyPoints:0,sortOrder:100,active:true,features:[],notes:[],resourceTypes:["MINI"],extras:[]}:d.packages.filter(function(x){ return x.id===id; })[0]; if(!p) return;
  var ex={}, rt={}; p.extras.forEach(function(s){ ex[s]=1; }); p.resourceTypes.forEach(function(t){ rt[t]=1; });
  U.formModal(id==="new"?"Neues Paket":"Paket bearbeiten",'<input type="hidden" name="id" value="'+esc(p.id)+'"><div class="grid2">'+U.fld("Name","name",p.name)+U.fld("Untertitel","tagline",p.tagline)+'</div>'+
    U.fld("Beschreibung","description",p.description,{type:"textarea",rows:2})+
    '<div class="bzx-g3">'+U.fld("Preis (€)","priceEuro",(p.priceCents/100).toFixed(2))+U.fld("Treuepunkte","loyaltyPoints",p.loyaltyPoints,{type:"number"})+U.fld("Reihenfolge","sortOrder",p.sortOrder,{type:"number"})+'</div>'+
    (id==="new"?U.fld("Slug (optional)","slug","",{ph:"aus dem Namen"}):'')+
    '<div class="fl">Benötigte Box(en)<div class="bzx-ex">'+["MINI","BUSINESS","VIDEO360"].map(function(t){ return '<label class="bzx-chk'+(rt[t]?' on':'')+'"><input type="checkbox" name="rt" value="'+t+'"'+(rt[t]?' checked':'')+'><span>'+TYPE[t]+'</span></label>'; }).join("")+'</div></div>'+
    '<div class="grid2">'+U.fld("Leistungen (eine pro Zeile)","features",p.features.join("\n"),{type:"textarea",rows:6})+U.fld("Hinweise (eine pro Zeile)","notes",p.notes.join("\n"),{type:"textarea",rows:6})+'</div>'+
    '<div class="fl">Verfügbare Extras <span class="kdx-hint">keine Auswahl = alle Extras werden angeboten</span><div class="bzx-ex">'+d.extras.map(function(e){ return '<label class="bzx-chk'+(ex[e.slug]?' on':'')+'"><input type="checkbox" name="ex" value="'+esc(e.slug)+'"'+(ex[e.slug]?' checked':'')+'><span>'+esc(e.name)+'</span></label>'; }).join("")+'</div></div>'+
    U.fld("Aktiv (auf der Website sichtbar)","active",p.active,{type:"check"}),"bzpk",{wide:true,ok:id==="new"?"Anlegen":"Speichern"});
});
F.form("bzpk",function(f){ var U=ui(), g=function(n){ return [].map.call(f.querySelectorAll('input[name="'+n+'"]:checked'),function(i){ return i.value; }); };
  BZ.run("package.save",{id:U.fv(f,"id"),name:U.fv(f,"name"),tagline:U.fv(f,"tagline"),description:U.fv(f,"description"),priceEuro:U.fv(f,"priceEuro"),loyaltyPoints:U.fv(f,"loyaltyPoints"),sortOrder:U.fv(f,"sortOrder"),
    slug:f.slug?U.fv(f,"slug"):"",resourceTypes:g("rt"),features:U.fv(f,"features"),notes:U.fv(f,"notes"),extras:g("ex"),active:U.fv(f,"active")},"Paket gespeichert").then(function(){ F.closeModal(); }); });
F.action("bzexedit",function(id){ var U=ui(), d=BZ.cache["view=packages"]&&BZ.cache["view=packages"].data; if(!d) return;
  var e=id==="new"?{id:"",name:"",description:"",priceCents:0,sortOrder:100,active:true}:d.extras.filter(function(x){ return x.id===id; })[0]; if(!e) return;
  U.formModal(id==="new"?"Neues Extra":"Extra bearbeiten",'<input type="hidden" name="id" value="'+esc(e.id)+'">'+U.fld("Name","name",e.name)+U.fld("Beschreibung","description",e.description)+
    '<div class="grid2">'+U.fld("Preis (€)","priceEuro",(e.priceCents/100).toFixed(2))+U.fld("Reihenfolge","sortOrder",e.sortOrder,{type:"number"})+'</div>'+U.fld("Aktiv","active",e.active,{type:"check"}),"bzex",{ok:id==="new"?"Anlegen":"Speichern"});
});
F.form("bzex",function(f){ var U=ui(); BZ.run("extra.save",{id:U.fv(f,"id"),name:U.fv(f,"name"),description:U.fv(f,"description"),priceEuro:U.fv(f,"priceEuro"),sortOrder:U.fv(f,"sortOrder"),active:U.fv(f,"active")},"Extra gespeichert").then(function(){ F.closeModal(); }); });

/* ===== Gutscheine ===== */
function vGutscheine(){
  var U=ui(), q="view=vouchers&f="+S.vf, w=wait(BZ.get(q,30000),q);
  var form=U.card("Gutschein anlegen","",'<form data-form="bzvc" class="bzx-g4">'+U.fld("Wert (€)","valueEuro","",{ph:"z. B. 50"})+U.fld("oder Prozent (%)","percent","",{ph:"z. B. 10"})+U.fld("Anzahl","quantity","1",{type:"number",min:1,max:100})+
    U.fld("Fixer Code (optional)","code","",{ph:"automatisch"})+U.fld("Gültig bis","expiresAt","",{type:"date",hint:"leer = unbegrenzt"})+U.fld("Max. Nutzungen","maxUses","",{ph:"unbegrenzt"})+U.fld("Notiz","note","",{ph:"z. B. Aktion",wide:true})+
    '<div class="kdx-wide"><button class="btn primary">'+F.svg("gift")+'Anlegen</button></div></form>');
  if(!w[1]) return form+w[0]; var d=w[1], c=d.counts;
  var list=d.vouchers.length?d.vouchers.map(function(v){ var val=v.percent!=null?v.percent+" %":eurc(v.valueCents);
    return '<div class="bzx-li'+(v.used?" off":"")+'"><span class="bzx-vc"><button class="bzx-code" data-act="bzcopy:'+esc(v.code)+'" title="Code kopieren">'+esc(v.code)+'</button><b>'+esc(val)+'</b><em class="muted">'+
      esc([v.source==="loyalty"?"aus "+(v.pointsSpent?v.pointsSpent+" ":"")+"Treuepunkten":v.source==="gewinnspiel"?"Gewinnspiel":"Admin",v.user?v.user.email:"",v.expiresAt?"bis "+new Date(v.expiresAt).toLocaleDateString("de-AT"):"unbegrenzt gültig",v.maxUses!=null?v.usesCount+"/"+v.maxUses+" genutzt":"unbegrenzt nutzbar",v.note||""].filter(Boolean).join(" · "))+'</em></span>'+
      '<span class="kdx-row"><span class="bzx-p '+(v.used?"grey":"ok")+'">'+(v.used?"eingelöst":"offen")+'</span><button class="btn sm icon" data-act="bzvdel:'+esc(v.id)+'" title="Löschen" aria-label="Gutschein löschen">'+F.svg("trash")+'</button></span></div>'; }).join(""):'<p class="muted">Keine Gutscheine.</p>';
  return form+U.card("Gutscheine",U.seg("bzvf",S.vf,[["all","Alle",c.total],["open","Offen",c.open],["used","Eingelöst",c.used]]),'<div class="bzx-list">'+list+'</div>');
}
F.action("bzvf",function(f){ S.vf=f; keep(); F.render(); });
F.form("bzvc",function(f){ var U=ui(), b={}; ["valueEuro","percent","quantity","code","expiresAt","maxUses","note"].forEach(function(n){ b[n]=U.fv(f,n); });
  BZ.run("voucher.create",b,function(j){ return j.codes.length===1?"Gutschein "+j.codes[0]+" angelegt":j.codes.length+" Gutscheine angelegt"; }).then(function(j){ if(j.codes.length===1&&navigator.clipboard) navigator.clipboard.writeText(j.codes[0]).catch(function(){}); }); });
F.action("bzvdel",function(id){ F.confirm("Gutschein löschen?","Löschen",function(){ BZ.run("voucher.delete",{id:id},"Gutschein gelöscht"); },true); });

/* ===== Gewinnspiel ===== */
function vSpiel(){
  var U=ui(), w=wait(BZ.get("view=game",30000),"view=game"); if(!w[1]) return w[0]; var d=w[1];
  var today=d.days[d.days.length-1].count, week=d.days.slice(-7).reduce(function(a,x){ return a+x.count; },0), mx=Math.max(1,Math.max.apply(null,d.days.map(function(x){ return x.count; })));
  var k=function(l,v,c){ return '<div class="bzx-kpi'+(c?" "+c:"")+'"><small>'+l+'</small><b>'+v+'</b></div>'; };
  var kp='<div class="bzx-kpis">'+k("Status",d.ended?"Beendet":d.released?"Live":"Versteckt",d.ended?"":d.released?"main":"warn")+k("Teilnehmer",d.participants)+k("Läufe heute",today)+k("Läufe 7 Tage",week)+k("Läufe gesamt",d.plays)+'</div>';
  var bars='<div class="bzx-bars">'+d.days.map(function(x){ return '<div title="'+esc(F.de(x.day))+': '+x.count+' Läufe"><em>'+(x.count||"")+'</em><i style="height:'+Math.max(2,Math.round(x.count/mx*100))+'%"></i><span>'+x.day.slice(8,10)+'.'+x.day.slice(5,7)+'</span></div>'; }).join("")+'</div>';
  var endLocal=d.endDate?new Date(new Date(d.endDate).getTime()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16):"";
  var ctl=U.card("Steuerung","",'<div class="bzx-g2">'+U.sw("bzgame:released~"+(d.released?0:1),d.released,"Öffentlich freigegeben",d.released?"Gewinnspiel ist auf der Website sichtbar":"Nur für Admins sichtbar")+
    U.sw("bzgame:ended~"+(d.ended?0:1),d.ended,"Spiel beendet",d.ended?"Keine neuen Läufe – Gewinner stehen fest":"Spiel läuft")+'</div>'+
    '<div class="kdx-row" style="margin-top:12px"><label class="fl" style="margin:0">Countdown / Enddatum<input class="f" type="datetime-local" id="bzGEnd" value="'+esc(endLocal)+'"></label><button class="btn" data-act="bzgend">Speichern</button>'+(d.endDate?'<button class="btn" data-act="bzgend:clear">Countdown entfernen</button>':'')+'</div>'+
    '<div class="bzx-prize"><div><b>Gewinner benachrichtigen</b><span class="muted">Platz 1: gratis 360° SpinCam · Platz 2: gratis All-Inclusive · Platz 3: 50 % – je ein Gutscheincode per E-Mail. Mehrfach klicken ist sicher.</span></div><button class="btn primary" data-act="bzgprize">'+F.svg("trophy")+'Platz 1–3 benachrichtigen</button></div>');
  var PR={1:"360° SpinCam gratis",2:"All-Inclusive Paket",3:"50 % Gutscheincode"};
  var lb=d.leaderboard.length?d.leaderboard.map(function(r){ return '<div class="bzx-li"><span><b class="bzx-rank r'+Math.min(r.rank,4)+'">'+r.rank+'</b><b>'+esc(r.name)+'</b>'+(PR[r.rank]?' <span class="bzx-p info">'+PR[r.rank]+'</span>':'')+'</span><span class="kdx-row"><span class="muted">'+r.points+' P · '+r.coins+' Münzen</span><button class="btn sm icon" data-act="bzgdel:'+esc(r.userId)+'~'+esc(r.name)+'" title="Spieler entfernen" aria-label="Spieler entfernen">'+F.svg("trash")+'</button></span></div>'; }).join(""):'<p class="muted">Noch keine Teilnahmen.</p>';
  return kp+'<div class="bzx-two">'+U.card("Aktivität · 14 Tage","",bars)+ctl+'</div>'+U.card("Scoreboard",'<span class="muted">Top '+d.leaderboard.length+'</span>','<div class="bzx-list">'+lb+'</div>');
}
F.action("bzgame",function(a){ var x=a.split("~"), on=x[1]==="1";
  var run=function(){ BZ.run(x[0]==="released"?"game.released":"game.ended",{value:on},x[0]==="released"?(on?"Gewinnspiel freigegeben":"Gewinnspiel versteckt"):(on?"Spiel beendet":"Spiel wieder geöffnet")); };
  if(x[0]==="ended"&&on) F.confirm("Gewinnspiel beenden? Danach sind keine neuen Läufe mehr möglich.","Beenden",run); else run(); });
F.action("bzgend",function(a){ var v=a==="clear"?"":(document.getElementById("bzGEnd")||{}).value||""; BZ.run("game.enddate",{endDate:v?new Date(v).toISOString():""},v?"Countdown gespeichert":"Countdown entfernt"); });
F.action("bzgprize",function(){ F.confirm("Gutscheincodes an Platz 1–3 per E-Mail senden? Bereits vergebene Plätze werden übersprungen.","Senden",function(){ BZ.run("game.prizes",{},function(j){ return j.sent+" Gewinner benachrichtigt"+(j.skipped?" · "+j.skipped+" schon vergeben":"")+(j.failed?" · "+j.failed+" Mail(s) fehlgeschlagen":""); }); }); });
F.action("bzgdel",function(a){ var x=a.split("~"); F.confirm("Spieler „"+x[1]+"“ mit allen Läufen aus dem Gewinnspiel entfernen?","Entfernen",function(){ BZ.run("game.deletePlayer",{userId:x[0]},"Spieler entfernt"); },true); });

/* ===== Newsletter ===== */
var NL_DEF='<h2 style="color:#1c1a16">Hallo zusammen!</h2>\n<p>Es gibt Neuigkeiten von Blitzdings …</p>\n<p><a href="https://www.blitzdings.co.at/buchen">Jetzt Termin sichern</a></p>';
function nlDoc(html){ return '<!doctype html><html><body style="margin:0;background:#f3efe7;font-family:Helvetica,Arial,sans-serif;color:#2b2b2b"><div style="max-width:560px;margin:0 auto;padding:28px 22px"><div style="font-size:22px;font-weight:700;letter-spacing:.04em;color:#1c1c1c">Blitzdings</div><div style="height:3px;width:48px;background:#c8a24a;margin:14px 0 22px"></div>'+html+'<p style="margin-top:28px;font-size:12px;color:#8a8a8a">Du erhältst diese E-Mail, weil du dem Blitzdings-Newsletter zugestimmt hast.<br><a href="#" style="color:#8a8a8a">Vom Newsletter abmelden</a></p></div></body></html>'; }
function vNewsletter(){
  var U=ui(), w=wait(BZ.get("view=newsletter",60000),"view=newsletter"); if(!w[1]) return w[0]; var d=w[1];
  if(!S.nlHtml) S.nlHtml=NL_DEF;
  var comp=U.card("Newsletter schreiben",'<span class="bzx-p info">'+d.recipients+' Empfänger</span>','<div class="bzx-nl"><div class="bzx-nlf">'+
    '<label class="fl">Betreff<input class="f" id="bzNlS" data-keepfocus="bzNlS" value="'+esc(S.nlSubj)+'" placeholder="z. B. Frühlingsaktion & Gewinnspiel"></label>'+
    '<div class="bzx-nlt">'+[["h2","Überschrift","<h2>Überschrift</h2>"],["p","Absatz","<p>Text …</p>"],["a","Knopf/Link",'<p><a href="https://www.blitzdings.co.at/buchen">Jetzt buchen</a></p>'],["ul","Liste","<ul><li>Punkt</li><li>Punkt</li></ul>"],["b","Fett","<strong>fett</strong>"]].map(function(x){ return '<button type="button" class="btn sm" data-act="bznlins:'+x[0]+'" data-ins="'+esc(x[2])+'">'+esc(x[1])+'</button>'; }).join("")+'</div>'+
    '<label class="fl">Inhalt (HTML)<textarea class="f bzx-mono" id="bzNlH" data-keepfocus="bzNlH" rows="14">'+esc(S.nlHtml)+'</textarea><span class="kdx-hint">Kopf, Fußzeile und Abmelde-Link werden automatisch ergänzt.</span></label>'+
    '<div class="kdx-row"><input class="f" id="bzNlT" type="email" placeholder="Test an name@beispiel.at" style="max-width:240px"><button class="btn" data-act="bznltest">Test senden</button><span style="flex:1"></span>'+
    '<button class="btn primary" data-act="bznlsend"'+(d.recipients?'':' disabled')+'>'+F.svg("send")+(d.recipients?'An '+d.recipients+' senden':'Keine Empfänger')+'</button></div></div>'+
    '<div class="bzx-nlp"><span class="muted">Live-Vorschau</span><iframe id="bzNlP" title="Vorschau" sandbox="" srcdoc="'+esc(nlDoc(S.nlHtml))+'"></iframe></div></div>');
  var hist=d.history.length?d.history.map(function(n){ return '<div class="bzx-li"><span><b>'+esc(n.subject)+'</b></span><span class="muted">'+esc(new Date(n.sentAt).toLocaleDateString("de-AT"))+' · '+n.recipients+' Empfänger</span></div>'; }).join(""):'<p class="muted">Noch nichts versendet.</p>';
  return comp+U.card("Versendete Newsletter","",'<div class="bzx-list">'+hist+'</div>');
}
var nlT=null;
F.listen("input","#bzNlS",function(el){ S.nlSubj=el.value; });
F.listen("input","#bzNlH",function(el){ S.nlHtml=el.value; clearTimeout(nlT); nlT=setTimeout(function(){ var p=document.getElementById("bzNlP"); if(p) p.srcdoc=nlDoc(S.nlHtml); },250); });
F.action("bznlins",function(k,el){ var ta=document.getElementById("bzNlH"); if(!ta) return; var ins=el.getAttribute("data-ins"), s=ta.selectionStart||ta.value.length;
  ta.value=ta.value.slice(0,s)+"\n"+ins+"\n"+ta.value.slice(ta.selectionEnd||s); S.nlHtml=ta.value; var p=document.getElementById("bzNlP"); if(p) p.srcdoc=nlDoc(S.nlHtml); ta.focus(); });
F.action("bznltest",function(){ var t=(document.getElementById("bzNlT")||{}).value||""; if(!/@/.test(t)){ F.toast("Bitte eine Test-Adresse eintragen",true); return; }
  if(!S.nlSubj.trim()){ F.toast("Bitte einen Betreff eintragen",true); return; } BZ.run("newsletter.send",{subject:S.nlSubj,html:S.nlHtml,testEmail:t},"Test an "+t+" gesendet"); });
F.action("bznlsend",function(){ var d=BZ.cache["view=newsletter"]&&BZ.cache["view=newsletter"].data; if(!S.nlSubj.trim()){ F.toast("Bitte einen Betreff eintragen",true); return; }
  F.confirm("Newsletter „"+S.nlSubj+"“ jetzt an "+(d?d.recipients:"alle")+" Empfänger senden?","Jetzt senden",function(){ BZ.run("newsletter.send",{subject:S.nlSubj,html:S.nlHtml},function(j){ return "Newsletter an "+j.sent+" Empfänger gesendet"; }).then(function(){ S.nlSubj=""; S.nlHtml=""; }); }); });

/* ===== Galerie ===== */
function vGalerie(){
  var U=ui(), w=wait(BZ.get("view=gallery",60000),"view=gallery"); if(!w[1]) return w[0]; var d=w[1];
  return U.card("Galerie",'<span class="muted">Ein Foto oder Video je Motto · max. 25 MB · JPG, PNG, WEBP, GIF, MP4, WEBM</span>','<div class="bzx-gal">'+d.categories.map(function(c,i){
    var vid=c.kind==="video", src=c.hasImage?d.base+"/api/gallery/"+encodeURIComponent(c.slug)+"?v="+c.version:"";
    var media=c.hasImage?(vid||/^video/.test(c.contentType||"")?'<video src="'+esc(src)+'" muted loop playsinline autoplay></video>':'<img src="'+esc(src)+'" alt="'+esc(c.title)+'" loading="lazy">'):'<span class="bzx-ph" style="background:linear-gradient(160deg,hsl('+(40+i*8)+' 42% 88%),#e7e0d2)">'+(vid?"Noch kein Video":"Noch kein Foto")+'</span>';
    return '<div class="bzx-gi"><label class="bzx-gm" title="Datei hierher ziehen oder klicken">'+media+'<input type="file" hidden accept="'+(vid?"video/mp4,video/webm":"image/jpeg,image/png,image/webp,image/gif")+'" data-bzup="'+esc(c.slug)+'"><span class="bzx-gu">'+F.svg("upload")+(vid?"Video":"Foto")+(c.hasImage?' austauschen':' hochladen')+'</span></label>'+
      '<div class="bzx-gt"><b>'+esc(c.title)+'</b><span class="muted">'+esc(c.subtitle||"")+'</span></div>'+(c.hasImage?'<button class="btn sm" data-act="bzgaldel:'+esc(c.slug)+'">Entfernen</button>':'')+'</div>'; }).join("")+'</div>');
}
function upload(slug,file){ if(!file) return; if(file.size>25*1024*1024){ F.toast("Datei zu groß (max. 25 MB)",true); return; }
  F.toast("Lädt hoch …"); fetch(BASE+"/gallery?category="+encodeURIComponent(slug),{method:"POST",body:file,headers:{"Content-Type":file.type||"application/octet-stream"},credentials:"same-origin"})
    .then(function(r){ return r.json().catch(function(){ return {ok:false,error:"HTTP "+r.status}; }); }).then(function(j){ if(!j||j.ok===false){ F.toast((j&&j.error)||"Upload fehlgeschlagen",true); return; } F.toast("Gespeichert – auf der Website sichtbar"); BZ.drop("view=gallery"); F.render(); })
    .catch(function(){ F.toast("Upload fehlgeschlagen",true); }); }
F.listen("change","[data-bzup]",function(el){ upload(el.getAttribute("data-bzup"),el.files&&el.files[0]); el.value=""; });
document.addEventListener("dragover",function(e){ var g=e.target.closest&&e.target.closest(".bzx-gm"); if(g&&!DRAG){ e.preventDefault(); g.classList.add("over"); } });
document.addEventListener("dragleave",function(e){ var g=e.target.closest&&e.target.closest(".bzx-gm"); if(g) g.classList.remove("over"); });
document.addEventListener("drop",function(e){ var g=e.target.closest&&e.target.closest(".bzx-gm"); if(!g||DRAG) return; e.preventDefault(); g.classList.remove("over"); var inp=g.querySelector("[data-bzup]"); if(inp&&e.dataTransfer.files[0]) upload(inp.getAttribute("data-bzup"),e.dataTransfer.files[0]); });
F.action("bzgaldel",function(slug){ F.confirm("Foto/Video dieses Mottos entfernen? Auf der Website erscheint dann der Platzhalter.","Entfernen",function(){ BZ.run("gallery.delete",{category:slug},"Entfernt"); },true); });

/* ===== Nutzer ===== */
function vNutzer(){
  var U=ui(), q="view=users&page="+S.upage+(S.uq?"&q="+encodeURIComponent(S.uq):""), d=BZ.get(q,30000), w=wait(d||BZ.lastU||null,q), data=w[1];
  if(d&&!d.__err) BZ.lastU=d;
  var top='<div class="kdx-row" style="margin-bottom:12px">'+U.search("bzUQ",S.uq,"Name, E-Mail oder Firma")+'</div>';
  if(!data) return top+w[0]; var st=data.stats;
  var k=function(l,v){ return '<div class="bzx-kpi"><small>'+l+'</small><b>'+v+'</b></div>'; };
  var rows=data.users.map(function(u){ return '<tr>'+U.td("Name",'<b>'+esc(u.name||"—")+'</b>'+(u.role==="ADMIN"?' <span class="bzx-p info">Admin</span>':'')+(!u.emailVerified?' <span class="bzx-p warn">unbestätigt</span>':''))+
    U.td("E-Mail",'<a href="mailto:'+esc(u.email)+'">'+esc(u.email)+'</a>')+U.td("Typ",esc(u.customerType==="COMPANY"?"Firma"+(u.companyName?" · "+u.companyName:""):"Privat"))+
    U.td("Login",esc(u.googleLinked?"Google":u.appleLinked?"Apple":"E-Mail"))+U.td("Buchungen",String(u._count.bookings),true)+U.td("Punkte",String(u.loyaltyPoints||0),true)+
    U.td("Newsletter",'<button class="bzx-tg'+(u.newsletterOptIn?' on':'')+'" data-act="bzunl:'+esc(u.id)+'~'+(u.newsletterOptIn?0:1)+'" title="Newsletter '+(u.newsletterOptIn?"abmelden":"anmelden")+'">'+(u.newsletterOptIn?"✓":"—")+'</button>')+
    U.td("Registriert",esc(new Date(u.createdAt).toLocaleDateString("de-AT")))+U.td("",u.role==="CUSTOMER"?'<button class="btn sm" data-act="bzupw:'+esc(u.id)+'~'+esc(u.email)+'">Passwort-Link</button>':'')+'</tr>'; });
  return top+'<div class="bzx-kpis">'+k("Konten",st.total)+k("Admins",st.admins)+k("Newsletter",st.newsletter)+(S.uq?k("Treffer",st.filtered):'')+'</div>'+
    U.card("Nutzer",'<span class="muted">Seite '+data.page+' von '+data.pages+'</span>',U.table(["Name","E-Mail","Typ","Login",">Buchungen",">Punkte","Newsletter","Registriert",""],rows,"Keine Nutzer")+
      '<div class="kdx-row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="bzupg:-1"'+(data.page>1?'':' disabled')+'>← Zurück</button><button class="btn" data-act="bzupg:1"'+(data.page<data.pages?'':' disabled')+'>Weiter →</button></div>');
}
var uqT=null; F.listen("input","#bzUQ",function(el){ S.uq=el.value; S.upage=1; clearTimeout(uqT); uqT=setTimeout(function(){ F.render(); },300); });
F.action("bzupg",function(n){ S.upage=Math.max(1,S.upage+(+n)); F.render(); window.scrollTo(0,0); });
F.action("bzupw",function(a){ var x=a.split("~"); F.confirm("Link zum Passwort-Zurücksetzen an "+x[1]+" senden (7 Tage gültig)?","Senden",function(){ BZ.run("user.resetPassword",{userId:x[0]},"Link an "+x[1]+" gesendet"); }); });
F.action("bzunl",function(a){ var x=a.split("~"); BZ.run("user.newsletter",{userId:x[0],value:x[1]==="1"},x[1]==="1"?"Newsletter angemeldet":"Newsletter abgemeldet"); });

/* ===== Statistik ===== */
function vStatistik(){
  var U=ui(), q="view=stats&range="+S.range, w=wait(BZ.get(q,60000),q);
  var seg=U.seg("bzrange",S.range,[["1d","Heute"],["3d","3 Tage"],["7d","7 Tage"],["30d","30 Tage"],["year","Dieses Jahr"],["last_year","Letztes Jahr"]]);
  if(!w[1]) return '<div style="margin-bottom:12px">'+seg+'</div>'+w[0]; var d=w[1], b=d.bookings, v=d.visitors;
  var k=function(l,val,c){ return '<div class="bzx-kpi'+(c?" "+c:"")+'"><small>'+l+'</small><b>'+val+'</b></div>'; };
  var mx=Math.max(1,Math.max.apply(null,d.series.map(function(x){ return x.views; })));
  var lab=function(key){ return d.grouping==="day"?key.slice(8,10)+"."+key.slice(5,7):MON[+key.slice(5,7)-1].slice(0,3); };
  var bars='<div class="bzx-bars tall">'+d.series.map(function(x){ return '<div title="'+esc(key2(x.key,d.grouping))+': '+x.views+' Aufrufe · '+x.visitors+' Besucher"><em>'+(x.views||"")+'</em><i style="height:'+Math.max(2,Math.round(x.views/mx*100))+'%"></i><span>'+esc(lab(x.key))+'</span></div>'; }).join("")+'</div>';
  var pmx=Math.max(1,(d.topPaths[0]||{}).count||1);
  return '<div style="margin-bottom:12px">'+seg+'</div>'+
    '<h3 class="bzx-h3">Buchungen &amp; Umsatz <span class="muted">nach Veranstaltungsdatum</span></h3><div class="bzx-kpis">'+k("Umsatz bezahlt",esc(eurc(b.paidCents)),"main")+k("Umsatz offen",esc(eurc(b.openCents)),b.openCents>0?"warn":"")+k("Buchungen",b.total)+k("Bestätigt",b.confirmed)+k("Zahlung offen",b.unpaid)+k("Offene Angebote",b.offers)+'</div>'+
    '<h3 class="bzx-h3">Besucher</h3><div class="bzx-kpis">'+k("Seitenaufrufe",v.views)+k("Besucher",v.unique)+k("Seiten / Besucher",v.unique?(v.views/v.unique).toFixed(1).replace(".",","):"0")+'</div>'+
    '<div class="bzx-two">'+U.card("Verlauf","",d.series.length?bars:'<p class="muted">Noch keine Daten.</p>')+
    U.card("Meistbesuchte Seiten","",d.topPaths.length?'<div class="bzx-list">'+d.topPaths.map(function(p){ return '<div class="bzx-pr"><span>'+esc(p.path)+'</span><i style="width:'+Math.round(p.count/pmx*100)+'%"></i><b>'+p.count+'</b></div>'; }).join("")+'</div>':'<p class="muted">Noch keine Daten.</p>')+'</div>';
}
function key2(k,g){ return g==="day"?F.de(k):MON[+k.slice(5,7)-1]+" "+k.slice(0,4); }
F.action("bzrange",function(r){ S.range=r; keep(); F.render(); });

/* ---------- Ansicht ---------- */
var VIEWS={start:vStart,buchungen:vBuchungen,kalender:vKalender,verf:vVerf,pakete:vPakete,gutscheine:vGutscheine,spiel:vSpiel,newsletter:vNewsletter,galerie:vGalerie,nutzer:vNutzer,statistik:vStatistik};
function vBlitz(){
  if(!ui()) return F.head("Blitzdings","")+'<div class="panel" style="padding:20px">Bausteine werden geladen …</div>';
  var t=tabOf(S.tab), body;
  try{ body=S.edit?vEdit():VIEWS[t[0]](); }catch(e){ console.error(e); body=ui().error("Fehler beim Anzeigen: "+e.message); }
  var ov=BZ.cache["view=overview"]&&BZ.cache["view=overview"].data, cnt={buchungen:ov&&!ov.__err?ov.stats.unpaid:0};
  var nav='<nav class="kdx-nav" aria-label="Blitzdings">'+F.KD.jump("bztab",S.edit?"":S.tab,[["",(S.edit?[["","Buchung bearbeiten"]]:[]).concat(TABS)]])+'<div class="kdx-ng"><p>Blitzdings</p>'+TABS.map(function(x){ return '<button type="button" class="kdx-nb'+(S.tab===x[0]&&!S.edit?' on':'')+'" data-act="bztab:'+x[0]+'" title="'+esc(x[3])+'">'+F.svg(x[2])+'<span>'+esc(x[1])+'</span>'+(cnt[x[0]]?'<b>'+cnt[x[0]]+'</b>':'')+'</button>'; }).join("")+'</div></nav>';
  var right='<button type="button" class="btn" data-act="pltab:blitz" title="Abrechnung, Rechnungen, Abgleich mit der Buchhaltung">'+F.svg("euro")+'Abrechnung</button><a class="btn" href="https://www.blitzdings.co.at" target="_blank" rel="noopener">'+F.svg("external")+'Website</a><button type="button" class="btn icon" data-act="bzreload" title="Alles neu laden" aria-label="Neu laden">'+F.svg("refresh")+'</button>';
  return F.head("Blitzdings"+(S.edit?' <span class="kdx-ht">· Buchung</span>':' <span class="kdx-ht">· '+esc(t[1])+'</span>'),esc(S.edit?"Buchung anlegen oder bearbeiten":t[0]==="kalender"&&touch()?"Monatsansicht aller Termine":t[3]),right)+(F.plSeg?F.plSeg("blitz","verwalten"):"")+'<div class="kdx-wrap">'+nav+'<div class="kdx-main">'+body+'</div></div>';
}
F.action("bzreload",function(){ BZ.drop(); F.toast("Lädt neu …"); F.render(); });
F.view({id:"blitzdings",label:"Blitzdings",short:"Blitzdings",icon:"zap",order:72,render:vBlitz,after:function(){ if(F.KD.navFit) F.KD.navFit(); },count:function(){ var o=BZ.cache["view=overview"]&&BZ.cache["view=overview"].data; return o&&!o.__err?o.stats.offers||0:0; }});
/* Schnellsuche */
F.searcher&&F.searcher(function(q){ q=String(q||"").toLowerCase(); var d=BZ.lastB; if(!q||!d||!d.bookings) return [];
  return d.bookings.filter(function(b){ return (b.customerName+" "+b.customerEmail+" "+b.reference).toLowerCase().indexOf(q)>-1; }).slice(0,5).map(function(b){ return {group:"Blitzdings",label:b.customerName+" · "+b.package.name,sub:dRange(b),act:"bzedit:"+b.id}; }); });

F.css(
  '.bzx-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}'+
  '.bzx-kpi{display:flex;flex-direction:column;gap:2px;text-align:left;border:0;font:inherit;color:var(--ink);background:var(--panel);box-shadow:var(--card-sh);border-radius:18px;padding:12px 14px;cursor:default}'+
  'button.bzx-kpi{cursor:pointer;transition:transform .12s}button.bzx-kpi:hover{transform:translateY(-2px)}'+
  '.bzx-kpi small{font-size:12px;color:var(--ink-3)}.bzx-kpi b{font-size:20px;font-weight:800;letter-spacing:-.01em}.bzx-kpi.warn b{color:var(--warn)}'+
  '.bzx-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;align-items:start}'+
  '.bzx-list{display:grid;gap:8px}'+
  '.bzx-p{display:inline-block;font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;white-space:nowrap}.bzx-p.ok{background:var(--ok-soft);color:var(--ok)}.bzx-p.warn{background:var(--warn-soft);color:var(--warn)}.bzx-p.bad{background:var(--bad-soft);color:var(--bad)}.bzx-p.grey{background:var(--sunk);color:var(--ink-3)}.bzx-p.info{background:var(--glow-soft);color:var(--glow)}'+
  '.bzx-b{background:var(--sunk);border-radius:16px;overflow:hidden;transition:box-shadow .15s}.bzx-b:hover{box-shadow:0 0 0 1px var(--line-2,var(--line))}.bzx-b.off{opacity:.6}'+
  '.bzx-bm{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:12px;align-items:start;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:12px 14px;cursor:pointer}'+
  '.bzx-date{display:flex;flex-direction:column;align-items:center;background:var(--panel);border-radius:12px;padding:6px 0}.bzx-date b{font-size:20px;line-height:1}.bzx-date i{font-style:normal;font-size:11px;color:var(--ink-3);text-transform:uppercase}'+
  '.bzx-bw{display:flex;flex-direction:column;gap:2px;min-width:0}.bzx-bt b{font-size:15px}.bzx-bt em{font-style:normal;color:var(--ink-3);font-size:13px}.bzx-bs{font-size:12.5px;color:var(--ink-3);overflow-wrap:anywhere}.bzx-note{font-size:12.5px;font-style:italic;color:var(--ink-2)}'+
  '.bzx-br{display:flex;flex-direction:column;align-items:flex-end;gap:4px}.bzx-br .money{font-size:16px}'+
  '.bzx-ba{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 14px 12px;border-top:1px solid var(--line)}'+
  '.bzx-form{display:grid;gap:14px}.bzx-fs{display:grid;gap:10px}.bzx-fs h3{margin:6px 0 0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3)}'+
  '.bzx-g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.bzx-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.bzx-g4{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end}'+
  '.bzx-ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.bzx-chk{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:12px;padding:7px 10px;cursor:pointer;font-size:13.5px;transition:border-color .15s,background .15s}.bzx-chk.on{border-color:var(--glow);background:var(--glow-soft)}.bzx-chk em{display:block;font-style:normal;font-size:11.5px;color:var(--ink-3)}'+
  '.bzx-quote{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:var(--glow-soft);border-radius:12px;padding:10px 14px;margin-top:4px}.bzx-quote .money{font-size:18px}'+
  '.bzx-fa{display:flex;justify-content:space-between;align-items:center;gap:10px;border-top:1px solid var(--line);padding-top:14px}'+
  '.bzx-eh{display:flex;align-items:center;gap:12px;margin-bottom:14px;flex-wrap:wrap}.bzx-eh>div{flex:1;min-width:200px}.bzx-eh h2{margin:0;font-size:20px}'+
  '.bzx-ch{display:flex;align-items:center;gap:8px;margin-bottom:12px}.bzx-ch h2{margin:0;min-width:170px;text-align:center;font-size:20px}'+
  '.bzx-wd,.bzx-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.bzx-wd span{text-align:center;font-size:11px;font-weight:700;color:var(--ink-3);text-transform:uppercase;padding-bottom:4px}'+
  '.bzx-cd{min-height:104px;background:var(--sunk);border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:4px;transition:background .12s,box-shadow .12s}.bzx-cd.empty{background:none}.bzx-cd.we{background:color-mix(in srgb,var(--sunk) 70%,var(--glow-soft))}.bzx-cd.today{box-shadow:0 0 0 2px var(--glow)}.bzx-cd.over{box-shadow:0 0 0 2px var(--ok);background:var(--ok-soft)}.bzx-cd.blk{background:repeating-linear-gradient(135deg,var(--sunk),var(--sunk) 6px,var(--bad-soft) 6px,var(--bad-soft) 12px)}'+
  '.bzx-cdh{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;color:var(--ink-2)}.bzx-add{border:0;background:none;color:var(--ink-3);font-size:16px;line-height:1;cursor:pointer;opacity:0;border-radius:6px;padding:0 5px}.bzx-cd:hover .bzx-add{opacity:1}.bzx-add:hover{background:var(--glow-soft);color:var(--glow)}'+
  '.bzx-chip{display:block;font-size:11.5px;border-radius:8px;padding:4px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:grab;background:var(--panel);border-left:3px solid var(--ink-3)}.bzx-chip i{font-style:normal;font-weight:700}'+
  '.bzx-chip.confirmed{border-left-color:var(--glow)}.bzx-chip.pending{border-left-color:var(--warn)}.bzx-chip.completed{border-left-color:var(--ink-3);opacity:.75}.bzx-chip.paid{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ok) 50%,transparent)}.bzx-chip.drag{opacity:.4}.bzx-chip:hover{background:var(--glow-soft)}'+
  '.bzx-blk{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--bad);font-weight:600}.bzx-blk svg{width:11px;height:11px}'+
  '.bzx-leg{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px;font-size:12px}.bzx-leg .bzx-chip{display:inline-block;cursor:default}'+
  '.bzx-code{font-family:var(--f-mono,monospace);font-size:12.5px;background:var(--sunk);border:0;color:var(--ink);border-radius:8px;padding:5px 9px;overflow-wrap:anywhere;cursor:pointer;letter-spacing:.04em}'+
  '.bzx-li{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;background:var(--sunk);border-radius:12px;padding:9px 12px;font-size:13.5px}.bzx-li.off{opacity:.55}.bzx-li>span:first-child{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}.bzx-li svg{width:14px;height:14px;color:var(--ink-3)}'+
  '.bzx-vc{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.bzx-vc em{font-style:normal;font-size:12px}'+
  '.bzx-occ{display:grid;gap:3px;max-height:520px;overflow:auto}.bzx-or{display:grid;grid-template-columns:160px repeat(3,minmax(0,1fr));gap:4px;align-items:center;font-size:12.5px}.bzx-or.head{position:sticky;top:0;background:var(--panel);font-weight:700;color:var(--ink-3);font-size:11px;text-transform:uppercase;padding:4px 0;z-index:1}.bzx-or.we>span:first-child{color:var(--glow);font-weight:600}'+
  '.bzx-oc{border:0;font:inherit;font-size:11.5px;border-radius:7px;padding:4px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}.bzx-oc.fr{background:var(--ok-soft);color:var(--ok)}.bzx-oc.bk{background:var(--glow-soft);color:var(--glow);cursor:pointer}.bzx-oc.bl{background:var(--bad-soft);color:var(--bad)}'+
  '.bzx-pks{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}.bzx-pk{display:grid;gap:10px;background:var(--sunk);border-radius:16px;padding:14px;align-content:start}.bzx-pk.off{opacity:.6}.bzx-pkh{display:flex;justify-content:space-between;gap:10px}.bzx-pkh>div{display:grid}.bzx-pkh .money{font-size:18px}'+
  '.bzx-tags{display:flex;flex-wrap:wrap;gap:4px}.bzx-ul{margin:0;padding-left:18px;font-size:13px;color:var(--ink-2);display:grid;gap:2px}'+
  '.bzx-bars{display:flex;align-items:flex-end;gap:4px;height:150px}.bzx-bars.tall{height:190px}.bzx-bars>div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:3px;min-width:0}'+
  '.bzx-bars i{display:block;width:100%;background:var(--glow);border-radius:6px 6px 2px 2px;opacity:.85;transition:opacity .15s}.bzx-bars>div:hover i{opacity:1}.bzx-bars em{font-style:normal;font-size:10px;color:var(--ink-3)}.bzx-bars span{font-size:9.5px;color:var(--ink-3);white-space:nowrap}'+
  '.bzx-prize{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:14px;padding:12px 14px;border-radius:14px;background:var(--glow-soft)}.bzx-prize>div{display:grid;gap:2px;flex:1;min-width:220px}.bzx-prize .muted{font-size:12.5px}'+
  '.bzx-rank{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--panel);font-size:12px}.bzx-rank.r1{background:#e8c25a;color:#3b2c00}.bzx-rank.r2{background:#c9ced6;color:#222}.bzx-rank.r3{background:#d39a6a;color:#2b1400}'+
  '.bzx-nl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.bzx-nlf{display:grid;gap:10px;align-content:start}.bzx-nlt{display:flex;flex-wrap:wrap;gap:6px}.bzx-mono{font-family:var(--f-mono,monospace);font-size:12.5px;line-height:1.5}'+
  '.bzx-nlp{display:grid;gap:6px;align-content:start}.bzx-nlp iframe{width:100%;height:520px;border:0;border-radius:14px;background:#f3efe7}'+
  '.bzx-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.bzx-gi{display:grid;gap:8px;align-content:start}'+
  '.bzx-gm{position:relative;display:block;aspect-ratio:4/5;border-radius:16px;overflow:hidden;cursor:pointer;background:var(--sunk);transition:box-shadow .15s}.bzx-gm img,.bzx-gm video,.bzx-ph{width:100%;height:100%;object-fit:cover;display:flex;align-items:flex-end;padding:0}.bzx-ph{padding:12px;color:#6b6250;font-size:12px}'+
  '.bzx-gm.over{box-shadow:0 0 0 3px var(--glow)}.bzx-gu{position:absolute;left:10px;right:10px;bottom:10px;display:flex;align-items:center;justify-content:center;gap:6px;background:rgba(0,0,0,.6);color:#fff;font-size:12.5px;font-weight:600;border-radius:10px;padding:7px;opacity:0;transition:opacity .15s}.bzx-gu svg{width:14px;height:14px}.bzx-gm:hover .bzx-gu{opacity:1}'+
  '.bzx-gt{display:grid}.bzx-gt .muted{font-size:12px}'+
  '.bzx-tg{border:1px solid var(--line);background:none;color:var(--ink-3);border-radius:8px;min-width:30px;padding:2px 6px;cursor:pointer;font:inherit}.bzx-tg.on{background:var(--ok-soft);color:var(--ok);border-color:transparent}'+
  '.bzx-h3{font-size:14px;margin:4px 0 0}.bzx-h3 .muted{font-weight:400;font-size:12px}'+
  '.bzx-pr{display:grid;grid-template-columns:minmax(0,1fr) 30% 40px;gap:8px;align-items:center;font-size:12.5px}.bzx-pr span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bzx-pr i{height:8px;border-radius:4px;background:var(--glow);opacity:.8}.bzx-pr b{text-align:right}'+
  '@media (max-width:900px){.bzx-g3,.bzx-g2,.bzx-nl{grid-template-columns:minmax(0,1fr)}.bzx-bm{grid-template-columns:44px minmax(0,1fr)}.bzx-br{grid-column:2;flex-direction:row;flex-wrap:wrap;align-items:center}.bzx-cd{min-height:64px}.bzx-chip{font-size:10px;padding:2px 4px}.bzx-or{grid-template-columns:110px repeat(3,minmax(0,1fr))}}'
);
/* ---------- Klapphandy ---------- */
F.css('.bzx-ch h2 i{font-style:normal}.bzx-tm,.bzx-ml{display:none}'+TOUCH+'.bzx-tm{display:grid;gap:8px;margin-bottom:10px}.bzx-th{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;margin:0;padding:4px 6px 4px 14px;border-radius:12px;background:var(--sunk);font-size:14px;color:var(--ink-2)}.bzx-th.on{background:var(--glow-soft);color:var(--ink)}'+
  '.bzx-cd[data-act]{cursor:pointer}.bzx-cd[data-act]:active{background:var(--glow-soft)}:root .bzx-chip.pick{background:var(--glow);color:var(--on-glow)}.bzx-chip i{display:block;overflow:hidden;text-overflow:ellipsis;font-size:12px}.bzx-blk{font-size:12px}'+
  /* Formulare: Felder einer Zeile stehen auf gleicher Höhe, „Speichern“ bleibt über der Tastatur */
  '.bzx-g3,.bzx-g2,.bzx-g4{align-items:start}.bzx-chk{min-height:42px;box-sizing:border-box}.bzx-chk input{width:20px;height:20px}.bzx-fa{position:sticky;bottom:0;z-index:4;margin:0 -16px -16px;padding:10px 16px 12px;background:var(--panel-solid,var(--panel));border-radius:0 0 18px 18px}'+
  '.bzx-p{font-size:12px;padding:3px 9px}.bzx-ba .btn.sm,.bzx-li .btn.sm{min-height:40px;font-size:13.5px}.bzx-tg{min-width:42px;min-height:40px}.bzx-code{min-height:40px;font-size:13.5px}.bzx-oc{min-height:34px;box-sizing:border-box;display:flex;align-items:center;font-size:12.5px}button.bzx-oc{min-height:40px}.bzx-or.head{font-size:12px}'+
  '.bzx-ph{align-items:flex-start}.bzx-fa{flex-wrap:nowrap;gap:6px}.bzx-fa>*{flex-wrap:nowrap}:root .bzx-fa .btn{padding-inline:12px}.bzx-bars:has(>:nth-child(13))>:nth-child(even) span,.bzx-bars:has(>:nth-child(24))>:not(:nth-child(4n+1)) span,.bzx-bars:has(>:nth-child(24))>:nth-child(even) em{visibility:hidden}.bzx-gu{opacity:1}.bzx-kpi{padding:10px 14px}.bzx-bars em,.bzx-bars span{font-size:11px}.bzx-wd span{font-size:12px}.bzx-nlp iframe{height:340px}.bzx-two{gap:12px}}'+
  /* zugeklappt: Monatsblatt mit Farbbalken, darunter die Termine als lesbare Liste */
  '@media (max-width:900px){.bzx-grid,.bzx-wd{gap:3px}.bzx-cd{min-height:48px;padding:4px;gap:2px;border-radius:10px}.bzx-cd .bzx-chip{font-size:0;min-height:12px;padding:0;border-left:0;border-radius:4px;background:var(--glow);cursor:pointer}.bzx-cd .bzx-chip i{display:none}.bzx-cd .bzx-chip.pending{background:var(--warn)}.bzx-cd .bzx-chip.completed{background:var(--ink-3)}.bzx-cd .bzx-chip.pick{outline:2px solid var(--ink)}.bzx-cd .bzx-blk{font-size:0}.bzx-cd .bzx-add{display:none}.bzx-leg .bzx-chip{font-size:12px;padding:4px 8px}'+
    '.bzx-ml{display:grid;margin:10px -14px -14px;border-top:1px solid var(--line)}.bzx-ml button{display:grid;grid-template-columns:32px minmax(0,1fr) 18px;gap:10px;align-items:center;min-height:56px;padding:6px 14px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);font:inherit;text-align:left}.bzx-ml button:last-child{border-bottom:0}.bzx-ml span{display:grid;min-width:0}.bzx-ml em{font-style:normal;font-size:13px;color:var(--ink-3)}.bzx-ml svg{width:16px;height:16px;color:var(--ink-3)}.bzx-ml button>b{font-size:18px;color:var(--glow)}.bzx-ml .pending>b{color:var(--warn)}.bzx-ml .completed>b{color:var(--ink-3)}.bzx-ml .pick{background:var(--glow-soft)}'+
    '.bzx-ch{gap:6px}.bzx-ch h2{min-width:0;flex:1;font-size:17px}.bzx-ch>span{display:none}.bzx-gal{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.bzx-tm .kdx-seg{display:grid;grid-template-columns:repeat(4,auto);gap:0}:root .bzx-tm .kdx-seg button{padding:0 2px;font-size:13px}.bzx-ch h2 i{display:block;font:500 12.5px var(--f-body);color:var(--ink-3)}.bzx-ch .btn:not(.icon){padding-inline:11px}.bzx-or{grid-template-columns:92px repeat(3,minmax(0,1fr))}}');
F.duoCss('.bzx-two:has(.bzx-bars){grid-template-columns:minmax(0,1fr)!important}.bzx-bars.tall{height:150px}.bzx-two .bzx-g4{grid-template-columns:repeat(2,minmax(0,1fr))!important}:root .bzx-ba .btn{padding-inline:10px}.view-blitzdings .kdx-seg{flex-wrap:nowrap;max-width:100%;overflow-x:auto;scrollbar-width:none}:root .view-blitzdings .kdx-seg button{padding:0 9px;white-space:nowrap}.bzx-ch{margin-bottom:0}.bzx-ch h2{min-width:0;font-size:19px}.bzx-cd{min-height:78px}.bzx-cd .bzx-chip{min-height:36px;box-sizing:border-box}.bzx-cd .bzx-add{opacity:1;min-width:32px;min-height:28px;margin:-4px -4px -2px 0;font-size:18px}'+
  '.bzx-gal{grid-template-columns:repeat(3,minmax(0,1fr))}.bzx-gm{aspect-ratio:1}.bzx-two{grid-template-columns:repeat(auto-fit,minmax(290px,1fr))}.bzx-kpis{grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}.bzx-pks{grid-template-columns:repeat(2,minmax(0,1fr))}.bzx-g4{grid-template-columns:repeat(4,minmax(0,1fr))}');
/* Zeilen: Text links, Stand und Aktion immer rechts daneben. Kennzahlen: nie eine einzelne Zahl allein in der zweiten Reihe. */
F.css(TOUCH+':root .bzx-li{flex-wrap:nowrap}.bzx-li>span:first-child{flex:1}.bzx-li>:last-child{flex:none;flex-wrap:nowrap}.bzx-nlt{display:grid;grid-template-columns:repeat(5,auto);gap:4px}:root .bzx-nlt .btn.sm{padding:0 4px;font-size:12.5px;justify-content:center}.bzx-kpis{gap:8px}.bzx-kpi b{margin-top:auto}}'+
  '@media (max-width:900px){.bzx-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.bzx-kpis:has(>:nth-child(3):last-child){grid-template-columns:repeat(3,minmax(0,1fr))}.bzx-kpis:has(>:nth-child(5):last-child)>:first-child{grid-column:1/-1}.bzx-kpis:has(>:nth-child(3):last-child) .bzx-kpi{padding:10px 11px}'+
    ':root .bzx-vc{gap:4px 8px}.bzx-vc em{flex-basis:100%}.bzx-vc .bzx-code{margin-left:-2px}.bzx-li>span:first-child:has(.bzx-rank){display:grid;grid-template-columns:24px minmax(0,1fr);gap:4px 8px}.bzx-li>span:first-child>.bzx-rank~.bzx-p{grid-column:2;justify-self:start}html:not(.app-bar) .bzx-fa{bottom:calc(60px + env(safe-area-inset-bottom,0px))}}');
F.duoCss('.bzx-kpis:has(>:nth-child(5):last-child){grid-template-columns:repeat(2,minmax(0,1.4fr)) repeat(3,minmax(0,1fr))}.bzx-kpis:has(>:nth-child(6):last-child){grid-template-columns:repeat(3,minmax(0,1fr))}');
})();
