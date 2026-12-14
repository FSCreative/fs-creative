/* Kantineur – Betreiber im Cockpit (Simon 14.12.2026: Betreiberbereich von kantineur.at ins Cockpit umgezogen).
   Kantinen ansehen/suchen/filtern, bearbeiten (Name, Tarif, Status, Testzeit, Gutschein, Rechnungsadresse), öffnen
   (Einmal-Link, angemeldet als Kantineur der Kantine), Zugänge (E-Mail, Passwort-Link, sperren), leeren, löschen,
   Export; Gutscheine; System (Dienste, Demo-Kantine, Abo-Preise, Testmail); Protokoll aller Aktionen.
   Alles läuft über /admin/api/kantineur-admin (Server leitet mit KANTINEUR_ADMIN_TOKEN an kantineur.at weiter). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
var S={ data:null, sys:null, log:null, err:"", busy:false, q:"", filter:"alle", tab:"kantinen", open:{} };
try{ var saved=F.ls("fsc_kaa"); if(saved){ S.filter=saved.filter||"alle"; S.tab=saved.tab||"kantinen"; } }catch(e){}
function keep(){ F.ls("fsc_kaa",{filter:S.filter,tab:S.tab}); }

function api(body){ return F.api("/admin/api/kantineur-admin",{body:body}); }
function load(force){
  if(S.busy||(S.data&&!force)) return; S.busy=true; S.err="";
  api({aktion:"uebersicht"}).then(function(j){ S.busy=false; if(!j||j.ok===false){ S.err=(j&&j.error)||"Keine Antwort vom Kantineur"; } else S.data=j; F.render(); })
    .catch(function(){ S.busy=false; S.err="Keine Verbindung zum Server"; F.render(); });
}
function loadSys(){ api({aktion:"system"}).then(function(j){ S.sys=j&&j.ok!==false?j:{fehler:(j&&j.error)||"Fehler"}; F.render(); }); }
/* Protokoll: ohne Datum nur die letzten 10 (Simon 14.12.2026), ältere über die Datumssuche (von/bis, max. 500) */
S.logQ={von:"",bis:"",kantineId:"",kantineName:""}; S.logMeta=null;
function loadLog(){ var q=S.logQ, b={aktion:"protokoll",anzahl:10}; if(q.von) b.von=q.von; if(q.bis) b.bis=q.bis; if(q.kantineId) b.kantineId=q.kantineId;
  api(b).then(function(j){ if(!j||j.ok===false){ S.log=[]; S.logMeta=null; fail(j); } else { S.log=j.eintraege||[]; S.logMeta={gesamt:+j.gesamt||0,abgeschnitten:!!j.abgeschnitten}; } F.render(); }); }
/* nach jeder Änderung: Liste neu, Statistik im Cockpit neu */
function done(msg){ F.toast(msg); S.log=null; load(true); if(S.tab==="protokoll") loadLog(); F.load(true); }
function fail(j){ F.toast((j&&j.error)||"Hat nicht geklappt",true); }
function run(body,msg,after){ return api(body).then(function(j){ if(!j||j.ok===false) return fail(j); if(after) after(j); done(msg); }).catch(function(){ F.toast("Keine Verbindung zum Server",true); }); }

var ST={TRIAL:["Testzeit","info"],PENDING:["Zahlung läuft","grey"],ACTIVE:["aktiv","ok"],PAST_DUE:["Zahlung offen","bad"],CANCELED:["gekündigt","warn"]};
var PLAN={KANTINEUR:"Kantineur",MAGAZINEUR:"Magazineur"};
function d(iso){ return iso?F.de(String(iso).slice(0,10)):"—"; }
function c2e(c){ return (+c||0)/100; }
function tage(iso){ if(!iso) return null; return Math.ceil((Date.parse(iso)-Date.now())/864e5); }
function kById(id){ return ((S.data&&S.data.kantinen)||[]).find(function(k){ return k.id===id; }); }

function filtered(){
  var ks=(S.data&&S.data.kantinen)||[], q=S.q.trim().toLowerCase();
  return ks.filter(function(k){
    if(q&&[k.name,k.slug,k.kontaktEmail,k.rechnung&&k.rechnung.ort].concat((k.zugaenge||[]).map(function(z){ return z.email+" "+z.name; })).join(" ").toLowerCase().indexOf(q)<0) return false;
    var t=tage(k.trialEndsAt);
    switch(S.filter){
      case "zahlend": return k.status==="ACTIVE"&&k.preisCents>0;
      case "test": return k.status==="TRIAL"&&!k.gesperrt;
      case "endet": return k.status==="TRIAL"&&t!==null&&t>=0&&t<=7;
      case "gesperrt": return k.gesperrt;
      case "problem": return k.status==="PAST_DUE"||!!k.aboFehler||(k.status==="ACTIVE"&&k.preisCents>0&&!k.mollieAbo);
      case "inaktiv": return !k.letzteBuchung||(Date.now()-Date.parse(k.letzteBuchung))>30*864e5;
      default: return true;
    }
  });
}

function rowHtml(k){
  var st=ST[k.status]||[k.status,"grey"], t=tage(k.trialEndsAt), open=S.open[k.id];
  var stand=k.status==="TRIAL"?(t!==null?(t>=0?"Test bis "+d(k.trialEndsAt)+" ("+t+" T.)":"Test abgelaufen "+d(k.trialEndsAt)):"Testzeit"):(k.paidUntil?"bezahlt bis "+d(k.paidUntil):"");
  var probleme=[]; if(k.gesperrt) probleme.push('<span class="tag bad">gesperrt</span>'); if(k.aboFehler) probleme.push('<span class="tag warn" title="'+esc(k.aboFehler)+'">Abo-Fehler</span>'); if(k.status==="ACTIVE"&&k.preisCents>0&&!k.mollieAbo) probleme.push('<span class="tag warn">kein Monatsabo</span>');
  return '<tr class="kaa-row'+(open?' on':'')+'" data-act="kaa:auf:'+esc(k.id)+'" style="cursor:pointer">'+
    '<td data-l="Kantine"><b>'+esc(k.name)+'</b><div class="sub">/'+esc(k.slug)+' · seit '+d(k.createdAt)+'</div></td>'+
    '<td data-l="Tarif">'+esc(PLAN[k.plan]||k.plan)+(k.gutschein?'<div class="sub">'+esc(k.gutschein.code)+'</div>':'')+'</td>'+
    '<td data-l="Status"><span class="tag '+st[1]+'">'+esc(st[0])+'</span> '+probleme.join(" ")+'<div class="sub">'+esc(stand)+'</div></td>'+
    '<td class="r" data-l="€/Monat">'+F.eur(c2e(k.preisCents))+'</td>'+
    '<td class="r" data-l="Mitglieder">'+(+k.mitglieder||0)+'</td>'+
    '<td class="r" data-l="30 Tage">'+(+k.buchungen30||0)+'<div class="sub">'+F.eur(c2e(k.umsatz30Cents))+'</div></td>'+
    '<td data-l="Zuletzt">'+(k.letzteBuchung?esc(F.ago(k.letzteBuchung)):'<span class="muted">nie</span>')+'</td>'+
    '<td class="r nowrap"><button type="button" class="btn primary" data-act="kaa:oeffnen:'+esc(k.id)+'">Öffnen'+F.svg("external")+'</button></td></tr>'+
    (open?'<tr class="kaa-det"><td colspan="8">'+detailHtml(k)+'</td></tr>':'');
}

function detailHtml(k){
  var r=k.rechnung||{};
  var zug=(k.zugaenge||[]).map(function(z){
    return '<div class="kaa-z"><span><b>'+esc(z.name)+'</b> '+(z.role==="ADMIN"?'<span class="tag grey">Gründer</span> ':'')+(z.gesperrtAm?'<span class="tag bad">gesperrt</span> ':'')+'<span class="muted">'+esc(z.email)+' · seit '+d(z.createdAt)+'</span></span>'+
      '<span class="row"><button type="button" class="btn" data-act="kaa:mail:'+esc(z.id)+'">E-Mail ändern</button><button type="button" class="btn" data-act="kaa:pwlink:'+esc(z.id)+'">Passwort-Link schicken</button><button type="button" class="btn'+(z.gesperrtAm?'':' danger')+'" data-act="kaa:sperre:'+esc(z.id)+'">'+(z.gesperrtAm?'Entsperren':'Sperren')+'</button></span></div>';
  }).join("")||'<p class="muted">Kein Zugang.</p>';
  return '<div class="kaa-detail">'+
    '<div class="kaa-actions row">'+
      '<button type="button" class="btn primary" data-act="kaa:oeffnen:'+esc(k.id)+'">Kantine öffnen'+F.svg("external")+'</button>'+
      '<button type="button" class="btn" data-act="kaa:edit:'+esc(k.id)+'">'+F.svg("edit")+'Bearbeiten</button>'+
      '<button type="button" class="btn" data-act="kaa:test:'+esc(k.id)+'">Testzeit verlängern</button>'+
      (k.status==="ACTIVE"&&k.preisCents>0&&!k.mollieAbo?'<button type="button" class="btn" data-act="kaa:abo:'+esc(k.id)+'">Monatsabo einrichten</button>':'')+
      '<a class="btn" href="/admin/api/kantineur-export?id='+encodeURIComponent(k.id)+'">'+F.svg("download")+'Export</a>'+
      '<button type="button" class="btn" data-act="kaa:leeren:'+esc(k.id)+'">Leeren</button>'+
      '<button type="button" class="btn danger" data-act="kaa:loeschen:'+esc(k.id)+'">'+F.svg("trash")+'Löschen</button>'+
    '</div>'+
    '<div class="grid2 kaa-info">'+
      '<div><h4>Zahlen</h4><p>'+(+k.mitglieder||0)+' Mitglieder · '+(+k.produkte||0)+' Produkte · '+(+k.buchungen||0)+' Buchungen gesamt<br>Letzte Buchung: '+(k.letzteBuchung?d(k.letzteBuchung)+' ('+esc(F.ago(k.letzteBuchung))+')':'noch nie')+'<br>Monatsabo bei Mollie: '+(k.mollieAbo?'ja':'nein')+(k.planAbNaechstem?'<br>Wechsel auf '+esc(PLAN[k.planAbNaechstem]||k.planAbNaechstem)+' ab nächstem Einzug':'')+(k.aboFehler?'<br><span class="warn-t">'+esc(k.aboFehler)+'</span>':'')+'</p></div>'+
      '<div><h4>Rechnungsadresse</h4><p>'+([r.name,r.strasse,[r.plz,r.ort].filter(Boolean).join(" "),r.email,r.uid?"UID "+r.uid:""].filter(Boolean).map(esc).join("<br>")||'<span class="muted">nicht hinterlegt</span>')+'</p><p class="muted">Kontakt: '+esc(k.kontaktEmail||"—")+'</p></div>'+
    '</div>'+
    '<h4>Zugänge</h4>'+zug+
    '<p class="muted" style="margin-top:8px"><a href="#" data-act="kaa:logk:'+esc(k.id)+'">Protokoll dieser Kantine</a></p>'+
  '</div>';
}

function kantinenView(){
  var ks=filtered(), all=(S.data&&S.data.kantinen)||[];
  var cnt=function(f){ var o=S.filter; S.filter=f; var n=filtered().length; S.filter=o; return n; };
  var FIL=[["alle","Alle"],["zahlend","Zahlend"],["test","Testzeit"],["endet","Test endet ≤ 7 T."],["gesperrt","Gesperrt"],["problem","Probleme"],["inaktiv","Inaktiv 30 T."]];
  var qOld=S.q; S.q="";
  var chips=FIL.map(function(f){ return '<button type="button" class="btn'+(S.filter===f[0]?' primary':'')+'" data-act="kaa:filter:'+f[0]+'">'+esc(f[1])+' <span class="muted">'+cnt(f[0])+'</span></button>'; }).join("");
  S.q=qOld;
  return '<div class="row kaa-tools"><input class="f" id="kaaQ" data-keepfocus="kaaQ" type="search" placeholder="Kantine, Kennung, E-Mail, Ort suchen …" value="'+esc(S.q)+'" style="flex:1;min-width:200px"></div>'+
    '<div class="row kaa-chips">'+chips+'</div>'+
    '<div class="scroll"><table class="pl-tbl"><thead><tr><th>Kantine</th><th>Tarif</th><th>Status</th><th class="r">€/Monat</th><th class="r">Mitglieder</th><th class="r">30 Tage</th><th>Zuletzt</th><th></th></tr></thead><tbody>'+
    (ks.length?ks.map(rowHtml).join(""):'<tr><td colspan="8" class="muted">Keine Kantine passt.</td></tr>')+
    '</tbody></table></div><p class="pl-note">'+ks.length+' von '+all.length+' Kantinen · Zeile antippen für Details</p>';
}

function gutscheineView(){
  var gs=(S.data&&S.data.gutscheine)||[];
  var art=function(g){ return g.art==="GRATIS"?"gratis":g.art==="PROZENT"?(g.prozent+" % Rabatt"):("Festpreis "+F.eur(c2e(g.preisCents))); };
  return '<div class="row" style="margin-bottom:10px"><button type="button" class="btn primary" data-act="kaa:gneu">'+F.svg("plus")+'Gutschein anlegen</button></div>'+
    '<div class="scroll"><table class="pl-tbl"><thead><tr><th>Code</th><th>Wirkung</th><th class="r">Eingelöst</th><th>Gültig</th><th></th></tr></thead><tbody>'+
    (gs.length?gs.map(function(g){ return '<tr><td data-l="Code"><b class="mono">'+esc(g.code)+'</b><div class="sub">'+esc(g.bezeichnung)+(g.notiz?" · "+esc(g.notiz):"")+'</div></td><td data-l="Wirkung">'+esc(art(g))+(g.laufzeitMonate?'<div class="sub">'+g.laufzeitMonate+' Monate</div>':'<div class="sub">dauerhaft</div>')+'</td><td class="r" data-l="Eingelöst">'+(+g.eingeloest||0)+(g.maxEinloesungen?" / "+g.maxEinloesungen:"")+'</td><td data-l="Gültig">'+(g.aktiv?'<span class="tag ok">aktiv</span>':'<span class="tag grey">stillgelegt</span>')+(g.gueltigBis?'<div class="sub">bis '+d(g.gueltigBis)+'</div>':'')+'</td>'+
      '<td class="r nowrap"><button type="button" class="btn" data-act="kaa:gum:'+esc(g.id)+'">'+(g.aktiv?'Stilllegen':'Aktivieren')+'</button>'+(+g.eingeloest?'':'<button type="button" class="btn danger" data-act="kaa:gdel:'+esc(g.id)+'">Löschen</button>')+'</td></tr>'; }).join(""):'<tr><td colspan="5" class="muted">Noch keine Gutscheine.</td></tr>')+
    '</tbody></table></div>';
}

function systemView(){
  if(!S.sys){ loadSys(); return '<div class="empty">Lädt …</div>'; }
  if(S.sys.fehler) return '<div class="empty">'+esc(S.sys.fehler)+'</div>';
  var y=S.sys, dn=y.dienste||{};
  var line=function(t,ok,z,x){ return '<tr><td><b>'+esc(t)+'</b><div class="sub">'+esc(x||"")+'</div></td><td><span class="tag '+(ok?"ok":"warn")+'">'+esc(z)+'</span></td></tr>'; };
  var demo=(y.demo||[]).map(function(z){ return '<div class="kaa-z"><span><b>'+esc(z.kantine)+'</b> <span class="muted">/'+esc(z.kennung)+(z.passwort?' · Login '+esc(z.email)+' / '+esc(z.passwort):'')+' · Vereinscode '+esc(z.geraetecode)+' · '+esc(z.mitglied)+' Code '+esc(z.mitgliedCode)+'</span></span><span class="row"><button type="button" class="btn" data-act="kaa:kopie:'+esc(z.kennung)+'">Notiz kopieren</button></span></div>'; }).join("");
  return '<div class="two">'+
    '<section class="panel"><div class="panel-h"><h2>Dienste</h2></div><table class="pl-tbl"><tbody>'+
      line("Mollie",dn.mollie&&dn.mollie.ok,dn.mollie&&dn.mollie.ok?(dn.mollie.live?"scharf":"Testmodus"):(dn.mollie&&dn.mollie.eingerichtet?"antwortet nicht":"fehlt"),dn.mollie&&dn.mollie.text)+
      line("Buchhaltung",dn.buchhaltung&&dn.buchhaltung.ok,dn.buchhaltung&&dn.buchhaltung.ok?"verbunden":"Problem",dn.buchhaltung&&dn.buchhaltung.text)+
      line("Mailversand",dn.mail&&dn.mail.ok,dn.mail&&dn.mail.ok?"eingerichtet":"fehlt","")+
      line("Baustelle",!dn.baustelle,dn.baustelle?"Vorhang zu":"offen","")+
      line("Betreiberdaten",!(dn.betreiberdatenOffen||[]).length,(dn.betreiberdatenOffen||[]).length?(dn.betreiberdatenOffen.length+" offen"):"vollständig",(dn.betreiberdatenOffen||[]).join(", "))+
      line("Rechnungen ohne Versand",!y.offeneRechnungen,String(+y.offeneRechnungen||0),y.letzteRechnung?"zuletzt "+d(y.letzteRechnung):"")+
    '</tbody></table></section>'+
    '<section class="panel"><div class="panel-h"><h2>Werkzeuge</h2></div><div style="padding:12px 16px;display:grid;gap:8px">'+
      '<button type="button" class="btn" data-act="kaa:preise">Abo-Preise bei Mollie angleichen</button>'+
      '<button type="button" class="btn" data-act="kaa:testmail">Testmail schicken</button>'+
      '<button type="button" class="btn" data-act="kaa:demo">Demo-Kantine (App-Prüfung) anlegen / zurücksetzen</button>'+
      ((y.leereKantinen||[]).length?'<button type="button" class="btn" data-act="kaa:zurdemo">Leere Kantine zur Vorführ-Kantine machen</button>':'')+
    '</div></section></div>'+
    (demo?'<section class="panel"><div class="panel-h"><h2>App-Prüfung</h2></div><div style="padding:8px 16px">'+demo+'</div></section>':'');
}

/* Protokoll-Details (JSON) lesbar: „Name: …, Status: …“ – leere Felder weg, Daten als Datum */
var DN={name:"Name",plan:"Tarif",subscriptionStatus:"Status",trialEndsAt:"Testzeit bis",paidUntil:"bezahlt bis",billingName:"Rechnung an",billingStreet:"Straße",billingZip:"PLZ",billingCity:"Ort",billingEmail:"Rechnungs-E-Mail",billingVatId:"UID",contactEmail:"Kontakt",tage:"Tage",code:"Code",art:"Art",email:"E-Mail",gutscheinId:"Gutschein",an:"an"};
function details(s){
  if(!s) return ""; var o; try{ o=JSON.parse(s); }catch(e){ return String(s); }
  if(!o||typeof o!=="object") return String(s);
  return Object.keys(o).filter(function(k){ return o[k]!==null&&o[k]!==""; }).map(function(k){ var v=o[k]; if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(v)) v=d(v); else if(typeof v==="object") v=JSON.stringify(v); return (DN[k]||k)+": "+v; }).join(" · ");
}
function logView(){
  if(!S.log){ loadLog(); return '<div class="empty">Lädt …</div>'; }
  var N={oeffnen:"geöffnet",bearbeiten:"bearbeitet",testzeit:"Testzeit verlängert",leeren:"geleert",loeschen:"gelöscht",export:"exportiert",aboEinrichten:"Monatsabo eingerichtet",zugangEmail:"Zugang: E-Mail geändert",zugangPasswortLink:"Zugang: Passwort-Link",zugangGesperrt:"Zugang gesperrt",zugangEntsperrt:"Zugang entsperrt",gutscheinAnlegen:"Gutschein angelegt",gutscheinStillgelegt:"Gutschein stillgelegt",gutscheinAktiviert:"Gutschein aktiviert",gutscheinGeloescht:"Gutschein gelöscht",testmail:"Testmail",aboPreiseAngleichen:"Abo-Preise angeglichen",demoAnlegen:"Demo angelegt",zurDemo:"Vorführ-Kantine"};
  var q=S.logQ, m=S.logMeta, zr=!!(q.von||q.bis);
  var note=!m?"":zr?(m.abgeschnitten?"Die neuesten "+S.log.length+" von "+m.gesamt+" Einträgen im Zeitraum – bitte enger eingrenzen.":m.gesamt+(m.gesamt===1?" Eintrag":" Einträge")+" im Zeitraum."):
    (m.gesamt>S.log.length?"Die letzten "+S.log.length+" von "+m.gesamt+" Einträgen – ältere über die Datumssuche.":"");
  var form='<form data-form="kaaLog" class="row kaa-logf"><label class="fl">Von<input class="f" type="date" name="von" value="'+esc(q.von)+'"></label><label class="fl">Bis<input class="f" type="date" name="bis" value="'+esc(q.bis)+'"></label>'+
    '<button class="btn primary">'+F.svg("search")+'Suchen</button>'+(zr||q.kantineId?'<button type="button" class="btn" data-act="kaa:logreset">Zurücksetzen</button>':"")+'</form>'+
    (q.kantineId?'<p class="muted">Nur Kantine „'+esc(q.kantineName)+'“</p>':"");
  return form+'<div class="scroll"><table class="pl-tbl"><thead><tr><th>Wann</th><th>Was</th><th>Kantine</th><th>Details</th></tr></thead><tbody>'+
    (S.log.length?S.log.map(function(e){ return '<tr><td class="nowrap" data-l="Wann">'+esc(new Date(e.at).toLocaleString("de-AT",{dateStyle:"short",timeStyle:"short"}))+'</td><td data-l="Was">'+esc(N[e.aktion]||e.aktion)+'<div class="sub">'+esc(e.wer)+'</div></td><td data-l="Kantine">'+esc(e.kantineName||"—")+'</td><td data-l="Details" class="sub" style="max-width:420px;word-break:break-word">'+esc(details(e.details))+'</td></tr>'; }).join(""):'<tr><td colspan="4" class="muted">'+(zr?"Keine Einträge in diesem Zeitraum.":"Noch nichts protokolliert.")+'</td></tr>')+
    '</tbody></table></div>'+(note?'<p class="pl-note">'+esc(note)+'</p>':"");
}

F.kaAdmin={
  render:function(){
    if(!S.data&&!S.err) load();
    var TABS=[["kantinen","Kantinen"],["gutscheine","Gutscheine"],["system","System"],["protokoll","Protokoll"]];
    var body=S.err?'<div class="empty">'+esc(S.err)+(/KANTINEUR_ADMIN_TOKEN/.test(S.err)?'':' – <a href="#" data-act="kaa:neu">erneut versuchen</a>')+'</div>':!S.data?'<div class="empty">Lädt …</div>':
      S.tab==="gutscheine"?gutscheineView():S.tab==="system"?systemView():S.tab==="protokoll"?logView():kantinenView();
    return '<section class="panel kaa"><div class="panel-h"><h2>Betreiber</h2><span class="row">'+TABS.map(function(t){ return '<button type="button" class="btn'+(S.tab===t[0]?' primary':'')+'" data-act="kaa:tab:'+t[0]+'">'+esc(t[1])+'</button>'; }).join("")+
      '<button type="button" class="btn icon" data-act="kaa:neu" title="Neu laden">'+F.svg("refresh")+'</button></span></div><div class="kaa-body">'+body+'</div></section>';
  },
  /* Für „Zur Prüfung“: Kantine in der Liste suchen und aufklappen */
  btn:function(name){ return '<button type="button" class="btn" data-act="kaa:find:'+esc(name||"")+'">Ansehen</button>'; }
};

F.css('.kaa .panel-h{flex-wrap:wrap;gap:8px}.kaa-body{padding:12px 16px}.kaa-chips{flex-wrap:wrap;gap:6px;margin:10px 0}.kaa-row.on td{background:var(--glass-2,rgba(127,127,127,.08))}'+
  '.kaa-det td{padding:0!important}.kaa-detail{padding:14px 16px;border-top:1px solid var(--line,rgba(127,127,127,.2))}.kaa-actions{flex-wrap:wrap;gap:6px;margin-bottom:12px}'+
  '.kaa-detail h4{margin:10px 0 6px;font-size:13px;opacity:.75;text-transform:uppercase;letter-spacing:.05em}.kaa-info p{margin:0 0 6px;line-height:1.5}'+
  '.kaa-z{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--line,rgba(127,127,127,.15))}.kaa-z .row{flex-wrap:wrap;gap:6px}.kaa .panel-h>.row{flex-wrap:wrap;gap:6px}.kaa-logf{flex-wrap:wrap;gap:8px;align-items:flex-end;margin-bottom:10px}.kaa-logf .fl{min-width:150px}'+
  '@media (max-width:900px){.kaa .pl-tbl tr.kaa-det td{display:block;padding:0 0 4px;text-align:left}.kaa-detail{padding:12px 4px}.kaa-body{padding:12px}.kaa .pl-tbl td.r.nowrap{justify-content:flex-end}}');

/* Suche: tippen ohne die ganze Ansicht bei jedem Buchstaben zu verlieren */
F.listen("input","#kaaQ",function(el){ S.q=el.value; clearTimeout(S._qt); S._qt=setTimeout(F.render,200); });

function formModal(title,inner,kind,danger,okLabel){
  F.modal('<h2>'+esc(title)+'</h2><form data-form="'+kind+'">'+inner+'<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn '+(danger?"danger":"primary")+'">'+esc(okLabel||"Speichern")+'</button></span></div></form>');
}
function fv(f,n){ var el=f.elements[n]; return el?String(el.value||"").trim():""; }

F.action("kaa",function(arg,el,ev){
  var i=String(arg).indexOf(":"), cmd=i<0?arg:arg.slice(0,i), x=i<0?"":arg.slice(i+1);
  if(cmd==="auf"){ S.open[x]=!S.open[x]; F.render(); return; }
  if(cmd==="tab"){ S.tab=x; keep(); if(x==="system") S.sys=null; if(x==="protokoll") S.log=null; F.render(); return; }
  if(cmd==="filter"){ S.filter=x; keep(); F.render(); return; }
  if(cmd==="neu"){ S.data=null; S.sys=null; S.log=null; S.err=""; load(true); F.render(); return; }
  if(cmd==="find"){ S.tab="kantinen"; S.filter=x?"alle":"problem"; S.q=x; var k=((S.data&&S.data.kantinen)||[]).find(function(y){ return y.name===x; }); if(k) S.open[k.id]=true; F.render(); setTimeout(function(){ var t=document.querySelector(".kaa"); if(t) t.scrollIntoView({behavior:"smooth"}); },50); return; }
  if(cmd==="logk"){ var lk=kById(x); S.tab="protokoll"; keep(); S.logQ={von:"",bis:"",kantineId:x,kantineName:lk?lk.name:""}; S.log=null; F.render(); return; }
  if(cmd==="logreset"){ S.logQ={von:"",bis:"",kantineId:"",kantineName:""}; S.log=null; F.render(); return; }
  if(cmd==="oeffnen"){
    /* Fenster sofort öffnen (sonst blockt der Browser das Popup), dann den Einmal-Link hineinladen */
    var w=window.open("about:blank","_blank");
    api({aktion:"oeffnen",id:x}).then(function(j){ if(!j||j.ok===false||!j.url){ if(w) w.close(); return fail(j); } if(w) w.location.href=j.url; else location.href=j.url; S.log=null; }).catch(function(){ if(w) w.close(); F.toast("Keine Verbindung zum Server",true); });
    return;
  }
  var k=kById(x);
  if(cmd==="edit"&&k){
    var gs=(S.data.gutscheine||[]).filter(function(g){ return g.aktiv||(k.gutschein&&g.id===k.gutschein.id); }), r=k.rechnung||{};
    var sel=function(name,opts,cur){ return '<select class="f" name="'+name+'">'+opts.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0]===cur?' selected':'')+'>'+esc(o[1])+'</option>'; }).join("")+'</select>'; };
    S.editId=k.id;
    formModal("„"+k.name+"“ bearbeiten",
      '<div class="grid2"><label class="fl">Name<input class="f" name="name" value="'+esc(k.name)+'"></label><label class="fl">Kontakt-E-Mail<input class="f" name="kontaktEmail" type="email" value="'+esc(k.kontaktEmail||"")+'"></label>'+
      '<label class="fl">Tarif'+sel("plan",[["KANTINEUR","Kantineur"],["MAGAZINEUR","Magazineur"]],k.plan)+'</label>'+
      '<label class="fl">Status'+sel("status",[["TRIAL","Testzeit"],["PENDING","Zahlung läuft"],["ACTIVE","aktiv"],["PAST_DUE","Zahlung offen"],["CANCELED","gekündigt"]],k.status)+'</label>'+
      '<label class="fl">Testzeit bis<input class="f" name="trialEndsAt" type="date" value="'+esc(k.trialEndsAt?String(k.trialEndsAt).slice(0,10):"")+'"></label>'+
      '<label class="fl">Bezahlt bis<input class="f" name="paidUntil" type="date" value="'+esc(k.paidUntil?String(k.paidUntil).slice(0,10):"")+'"></label>'+
      '<label class="fl">Gutschein'+sel("gutscheinId",[["","– kein –"]].concat(gs.map(function(g){ return [g.id,g.code+" ("+g.bezeichnung+")"]; })),k.gutschein?k.gutschein.id:"")+'</label><span></span>'+
      '<label class="fl">Rechnungsempfänger<input class="f" name="r_name" value="'+esc(r.name||"")+'"></label><label class="fl">Straße<input class="f" name="r_strasse" value="'+esc(r.strasse||"")+'"></label>'+
      '<label class="fl">PLZ<input class="f" name="r_plz" value="'+esc(r.plz||"")+'"></label><label class="fl">Ort<input class="f" name="r_ort" value="'+esc(r.ort||"")+'"></label>'+
      '<label class="fl">Rechnungs-E-Mail<input class="f" name="r_email" type="email" value="'+esc(r.email||"")+'"></label><label class="fl">UID<input class="f" name="r_uid" value="'+esc(r.uid||"")+'"></label></div>'+
      '<p class="muted">Status und Daten von Hand ändern ändert nichts bei Mollie – fürs Abo dort „Monatsabo einrichten“ bzw. Mollie selbst.</p>',"kaaEdit");
    return;
  }
  if(cmd==="test"&&k){ S.editId=k.id; formModal("Testzeit verlängern – „"+k.name+"“",'<label class="fl">Um wie viele Tage?<input class="f num" name="tage" type="number" min="1" max="365" value="14" autofocus></label><p class="muted">Ab heute bzw. ab dem jetzigen Testende, falls das noch in der Zukunft liegt.</p>',"kaaTest",false,"Verlängern"); return; }
  if(cmd==="abo"&&k){ F.confirm("Monatsabo bei Mollie für „"+k.name+"“ einrichten?","Einrichten",function(){ run({aktion:"aboEinrichten",id:k.id},"Monatsabo eingerichtet"); }); return; }
  if((cmd==="leeren"||cmd==="loeschen")&&k){
    S.editId=k.id; S.editCmd=cmd;
    formModal((cmd==="leeren"?"Leeren":"Endgültig löschen")+" – „"+k.name+"“",
      '<p>'+(cmd==="leeren"?"Gelöscht werden alle Buchungen samt Zahlungen und Abrechnungen, Produkte, Kategorien, Fotos, Lagerbewegungen und Gäste. Mitglieder, Tische, Zugänge, Einstellungen und das Abo bleiben.":"Weg sind danach alle Mitglieder ("+(+k.mitglieder||0)+"), Buchungen ("+(+k.buchungen||0)+"), Produkte, Zugänge und Fotos. Ein laufendes Mollie-Abo wird vorher gekündigt; Abo-Rechnungen bleiben.")+' Das lässt sich nicht rückgängig machen.</p>'+
      '<p><a class="btn" href="/admin/api/kantineur-export?id='+encodeURIComponent(k.id)+'">'+F.svg("download")+'Vorher exportieren</a></p>'+
      '<label class="fl">Zum Bestätigen „'+esc(k.name)+'“ abtippen<input class="f" name="bestaetigung" autocomplete="off"></label>',"kaaGefahr",true,cmd==="leeren"?"Endgültig leeren":"Endgültig löschen");
    return;
  }
  var z=null; ((S.data&&S.data.kantinen)||[]).some(function(kk){ return (kk.zugaenge||[]).some(function(y){ if(y.id===x){ z=y; return true; } return false; }); });
  if(cmd==="mail"&&z){ S.editId=z.id; formModal("E-Mail von „"+z.name+"“ ändern",'<label class="fl">Neue E-Mail<input class="f" name="email" type="email" value="'+esc(z.email)+'" autofocus></label><p class="muted">Gleiche Kontakt- und Rechnungsadresse der Kantine wird mitgeändert; offene Passwort-Links verfallen.</p>',"kaaMail"); return; }
  if(cmd==="pwlink"&&z){ F.confirm("Passwort-Link an "+z.email+" schicken? (2 Stunden gültig)","Schicken",function(){ run({aktion:"zugangPasswortLink",userId:z.id},"Link verschickt"); }); return; }
  if(cmd==="sperre"&&z){ var sp=!z.gesperrtAm; F.confirm(sp?"„"+z.name+"“ sperren? Anmeldung und laufende Sitzungen gelten sofort nicht mehr.":"„"+z.name+"“ wieder freigeben?",sp?"Sperren":"Freigeben",function(){ run({aktion:"zugangSperren",userId:z.id,gesperrt:sp},sp?"Zugang gesperrt":"Zugang freigegeben"); },sp); return; }
  if(cmd==="gneu"){ formModal("Gutschein anlegen",
      '<div class="grid2"><label class="fl">Code<input class="f mono" name="code" placeholder="FEUERWEHR-2027" autofocus></label><label class="fl">Bezeichnung<input class="f" name="bezeichnung" placeholder="Feuerwehren Vorarlberg"></label>'+
      '<label class="fl">Art<select class="f" name="art"><option value="PROZENT">Prozent Rabatt</option><option value="FESTPREIS">Festpreis / Monat</option><option value="GRATIS">Gratis (gesponsert)</option></select></label>'+
      '<label class="fl">Prozent (bei Rabatt)<input class="f num" name="prozent" type="number" min="1" max="100"></label><label class="fl">Monatspreis € (bei Festpreis)<input class="f num" name="preis" type="number" step="0.01" min="0"></label>'+
      '<label class="fl">Laufzeit in Monaten (leer = dauerhaft)<input class="f num" name="laufzeit" type="number" min="1" max="120"></label><label class="fl">Max. Einlösungen (leer = unbegrenzt)<input class="f num" name="max" type="number" min="1"></label>'+
      '<label class="fl">Einlösbar bis (leer = immer)<input class="f" name="bis" type="date"></label><label class="fl">Notiz<input class="f" name="notiz"></label></div>',"kaaGneu",false,"Anlegen"); return; }
  if(cmd==="gum"){ run({aktion:"gutscheinUmschalten",id:x},"Gutschein geändert"); return; }
  if(cmd==="gdel"){ F.confirm("Diesen Gutschein löschen?","Löschen",function(){ run({aktion:"gutscheinLoeschen",id:x},"Gutschein gelöscht"); },true); return; }
  if(cmd==="preise"){ F.confirm("Alle laufenden Mollie-Abos auf den aktuellen Preis (mit Gutschein) bringen?","Angleichen",function(){ api({aktion:"aboPreiseAngleichen"}).then(function(j){ if(!j||j.ok===false) return fail(j); var b=j.bericht||[]; F.modal('<h2>Abo-Preise</h2><p>'+b.length+' geprüft</p><ul>'+b.map(function(r){ return '<li>'+esc(r.kantine)+': '+esc(r.text||r.ergebnis)+(r.grund?" – "+esc(r.grund):"")+'</li>'; }).join("")+'</ul><div class="foot"><span></span><button type="button" class="btn primary" data-closemodal>OK</button></div>'); done("Abo-Preise geprüft"); }); }); return; }
  if(cmd==="testmail"){ formModal("Testmail schicken",'<label class="fl">An (leer = Betreiber-Adresse)<input class="f" name="an" type="email"></label>',"kaaMailtest",false,"Schicken"); return; }
  if(cmd==="demo"){ F.confirm("Demo-Kantine für die App-Prüfung anlegen bzw. komplett zurücksetzen (neue Zugangsdaten)?","Los",function(){ run({aktion:"demoAnlegen"},"Demo-Kantine bereit",function(){ S.sys=null; }); }); return; }
  if(cmd==="zurdemo"){ var lk=(S.sys&&S.sys.leereKantinen)||[]; formModal("Leere Kantine zur Vorführ-Kantine",'<label class="fl">Kantine<select class="f" name="id">'+lk.map(function(y){ return '<option value="'+esc(y.id)+'">'+esc(y.name)+' (/'+esc(y.slug)+')</option>'; }).join("")+'</select></label>',"kaaZurdemo",false,"Beispieldaten einspielen"); return; }
  if(cmd==="kopie"){ var dz=((S.sys&&S.sys.demo)||[]).find(function(y){ return y.kennung===x; }); if(dz&&navigator.clipboard) navigator.clipboard.writeText(dz.notiz||"").then(function(){ F.toast("Notiz kopiert"); }); return; }
});

F.form("kaaEdit",function(f){
  var b={aktion:"bearbeiten",id:S.editId,name:fv(f,"name"),plan:fv(f,"plan"),status:fv(f,"status"),trialEndsAt:fv(f,"trialEndsAt")||"-",paidUntil:fv(f,"paidUntil")||"-",gutscheinId:fv(f,"gutscheinId"),kontaktEmail:fv(f,"kontaktEmail"),
    rechnung:{name:fv(f,"r_name"),strasse:fv(f,"r_strasse"),plz:fv(f,"r_plz"),ort:fv(f,"r_ort"),email:fv(f,"r_email"),uid:fv(f,"r_uid")}};
  var k=kById(S.editId); if(k&&b.gutscheinId===(k.gutschein?k.gutschein.id:"")) delete b.gutscheinId;
  F.closeModal(); run(b,"Gespeichert");
});
F.form("kaaLog",function(f){ S.logQ.von=fv(f,"von"); S.logQ.bis=fv(f,"bis"); if(S.logQ.von&&S.logQ.bis&&S.logQ.von>S.logQ.bis) return F.toast("„Von“ muss vor „Bis“ liegen.",true); S.log=null; F.render(); });
F.form("kaaTest",function(f){ F.closeModal(); run({aktion:"testzeit",id:S.editId,tage:+fv(f,"tage")},"Testzeit verlängert"); });
F.form("kaaGefahr",function(f){ var c=S.editCmd; F.closeModal(); run({aktion:c,id:S.editId,bestaetigung:fv(f,"bestaetigung")},c==="leeren"?"Kantine geleert":"Kantine gelöscht",function(){ delete S.open[S.editId]; }); });
F.form("kaaMail",function(f){ F.closeModal(); run({aktion:"zugangEmail",userId:S.editId,email:fv(f,"email")},"E-Mail geändert"); });
F.form("kaaGneu",function(f){ F.closeModal(); run({aktion:"gutscheinAnlegen",code:fv(f,"code"),bezeichnung:fv(f,"bezeichnung"),art:fv(f,"art"),prozent:fv(f,"prozent"),preis:fv(f,"preis"),laufzeit:fv(f,"laufzeit"),max:fv(f,"max"),bis:fv(f,"bis"),notiz:fv(f,"notiz")},"Gutschein angelegt"); });
F.form("kaaMailtest",function(f){ F.closeModal(); api({aktion:"testmail",an:fv(f,"an")}).then(function(j){ F.modal('<h2>Testmail</h2><p>'+esc(j&&j.ok?("Angenommen von "+(j.host||"?")+" für "+((j.angenommen||[]).join(", ")||"niemanden")+". Antwort: "+(j.antwort||"")):("Fehlgeschlagen: "+((j&&(j.fehler||j.error))||"unbekannt")))+'</p><div class="foot"><span></span><button type="button" class="btn primary" data-closemodal>OK</button></div>'); }); });
F.form("kaaZurdemo",function(f){ F.closeModal(); run({aktion:"zurDemo",id:fv(f,"id")},"Vorführ-Kantine bereit",function(){ S.sys=null; }); });

/* Schnellsuche im Cockpit: Kantinen finden */
F.searcher(function(q){ q=String(q||"").toLowerCase(); if(!q||!S.data) return []; return (S.data.kantinen||[]).filter(function(k){ return (k.name+" "+k.slug).toLowerCase().indexOf(q)>-1; }).slice(0,6).map(function(k){ return {group:"Kantineur",label:k.name,sub:"/"+k.slug+" · "+((ST[k.status]||[k.status])[0]),act:"kaa:find:"+k.name}; }); });
})();
