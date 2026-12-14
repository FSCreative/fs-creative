/* Kantineur – Betreiber im Cockpit (Simon 14.12.2026: Betreiberbereich von kantineur.at ins Cockpit umgezogen).
   Übersicht mit Kennzahlen, Kantinen als Karten (Suche, Filter, Sortierung), Verwaltung je Kantine in der Schublade:
   öffnen (Einmal-Link), bearbeiten, Testzeit, Zugänge, interne Notiz, stilllegen/reaktivieren, leeren, löschen, Export.
   Dazu Gutscheine, System und Protokoll. Alles über /admin/api/kantineur-admin (Server leitet mit KANTINEUR_ADMIN_TOKEN weiter). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
var S={ data:null, sys:null, log:null, err:"", busy:false, q:"", filter:"alle", sort:"aktiv", tab:"kantinen", cur:null };
try{ var saved=F.ls("fsc_kaa"); if(saved){ S.filter=saved.filter||"alle"; S.tab=saved.tab||"kantinen"; S.sort=saved.sort||"aktiv"; } }catch(e){}
function keep(){ F.ls("fsc_kaa",{filter:S.filter,tab:S.tab,sort:S.sort}); }

function api(body){ return F.api("/admin/api/kantineur-admin",{body:body}); }
function load(force){
  if(S.busy||(S.data&&!force)) return; S.busy=true; S.err="";
  api({aktion:"uebersicht"}).then(function(j){ S.busy=false; if(!j||j.ok===false){ S.err=(j&&j.error)||"Keine Antwort vom Kantineur"; } else S.data=j; F.render(); drawerNeu(); })
    .catch(function(){ S.busy=false; S.err="Keine Verbindung zum Server"; F.render(); });
}
function loadSys(){ api({aktion:"system"}).then(function(j){ S.sys=j&&j.ok!==false?j:{fehler:(j&&j.error)||"Fehler"}; F.render(); }); }
/* Protokoll: ohne Datum nur die letzten 10 (Simon 14.12.2026), ältere über die Datumssuche (von/bis, max. 500) */
S.logQ={von:"",bis:"",kantineId:"",kantineName:""}; S.logMeta=null;
function loadLog(){ var q=S.logQ, b={aktion:"protokoll",anzahl:10}; if(q.von) b.von=q.von; if(q.bis) b.bis=q.bis; if(q.kantineId) b.kantineId=q.kantineId;
  api(b).then(function(j){ if(!j||j.ok===false){ S.log=[]; S.logMeta=null; fail(j); } else { S.log=j.eintraege||[]; S.logMeta={gesamt:+j.gesamt||0,abgeschnitten:!!j.abgeschnitten}; } F.render(); }); }
/* nach jeder Änderung: Liste + offene Schublade neu, Statistik im Cockpit neu */
function done(msg){ F.toast(msg); S.log=null; load(true); if(S.tab==="protokoll") loadLog(); F.load(true); }
function fail(j){ F.toast((j&&j.error)||"Hat nicht geklappt",true); }
function run(body,msg,after){ return api(body).then(function(j){ if(!j||j.ok===false) return fail(j); if(after) after(j); done(msg); }).catch(function(){ F.toast("Keine Verbindung zum Server",true); }); }

var PLAN={KANTINEUR:"Kantineur",MAGAZINEUR:"Magazineur"};
function d(iso){ return iso?F.de(String(iso).slice(0,10)):"—"; }
function c2e(c){ return (+c||0)/100; }
function tage(iso){ if(!iso) return null; return Math.ceil((Date.parse(iso)-Date.now())/864e5); }
function kById(id){ return ((S.data&&S.data.kantinen)||[]).find(function(k){ return k.id===id; }); }
function zahlend(k){ return k.status==="ACTIVE"&&k.preisCents>0&&!k.gesperrt; }
function problem(k){ return !k.stillgelegtAm&&(k.status==="PAST_DUE"||!!k.aboFehler||(k.status==="ACTIVE"&&k.preisCents>0&&!k.mollieAbo)); }
function inaktiv(k){ return !k.letzteBuchung||(Date.now()-Date.parse(k.letzteBuchung))>30*864e5; }

/* Ein Status je Kantine, in Klartext: was ist los und bis wann */
function status(k){
  var t=tage(k.trialEndsAt);
  if(k.stillgelegtAm) return {l:"Stillgelegt",c:"bad",s:"seit "+d(k.stillgelegtAm)+(k.stillgelegtGrund?" · "+k.stillgelegtGrund:"")};
  if(k.gesperrt&&k.sperrgrund==="testzeit") return {l:"Test abgelaufen",c:"warn",s:"seit "+d(k.trialEndsAt)+" – gesperrt"};
  if(k.gesperrt) return {l:"Gesperrt",c:"bad",s:"kein laufendes Abo"+(k.paidUntil?" (bezahlt bis "+d(k.paidUntil)+")":"")};
  if(k.status==="PAST_DUE") return {l:"Zahlung offen",c:"bad",s:"Einzug geplatzt"+(k.paidUntil?" · bezahlt bis "+d(k.paidUntil):"")};
  if(k.status==="TRIAL") return {l:"Testzeit",c:"info",s:t!==null?("noch "+t+(t===1?" Tag":" Tage")+" · bis "+d(k.trialEndsAt)):"läuft"};
  if(k.status==="ACTIVE") return k.preisCents>0?{l:"Zahlend",c:"ok",s:k.paidUntil?"bezahlt bis "+d(k.paidUntil):"Abo läuft"}:{l:"Gesponsert",c:"ok",s:k.gutschein?"Gutschein "+k.gutschein.code:"gratis"};
  if(k.status==="CANCELED") return {l:"Gekündigt",c:"warn",s:k.paidUntil?"läuft bis "+d(k.paidUntil):""};
  if(k.status==="PENDING") return {l:"Zahlung läuft",c:"grey",s:""};
  return {l:k.status,c:"grey",s:""};
}

var FIL=[["alle","Alle",function(){ return true; }],["zahlend","Zahlend",zahlend],["test","Testzeit",function(k){ return k.status==="TRIAL"&&!k.gesperrt&&!k.stillgelegtAm; }],
  ["endet","Test endet bald",function(k){ var t=tage(k.trialEndsAt); return k.status==="TRIAL"&&!k.gesperrt&&!k.stillgelegtAm&&t!==null&&t>=0&&t<=7; }],
  ["gesperrt","Gesperrt",function(k){ return k.gesperrt&&!k.stillgelegtAm; }],["still","Stillgelegt",function(k){ return !!k.stillgelegtAm; }],
  ["problem","Probleme",problem],["inaktiv","Inaktiv 30 T.",inaktiv]];
var SORT=[["aktiv","Zuletzt aktiv"],["neu","Neueste"],["name","Name"],["umsatz","Umsatz 30 T."],["mitglieder","Mitglieder"]];
function suche(k,q){ return [k.name,k.slug,k.kontaktEmail,k.notiz,k.rechnung&&k.rechnung.ort,k.rechnung&&k.rechnung.name].concat((k.zugaenge||[]).map(function(z){ return z.email+" "+z.name; })).join(" ").toLowerCase().indexOf(q)>-1; }
function liste(){
  var ks=(S.data&&S.data.kantinen)||[], q=S.q.trim().toLowerCase(), f=(FIL.find(function(x){ return x[0]===S.filter; })||FIL[0])[2];
  ks=ks.filter(function(k){ return (!q||suche(k,q))&&f(k); });
  var by={aktiv:function(a,b){ return (Date.parse(b.letzteBuchung)||0)-(Date.parse(a.letzteBuchung)||0); },neu:function(a,b){ return Date.parse(b.createdAt)-Date.parse(a.createdAt); },
    name:function(a,b){ return a.name.localeCompare(b.name,"de"); },umsatz:function(a,b){ return (+b.umsatz30Cents||0)-(+a.umsatz30Cents||0); },mitglieder:function(a,b){ return (+b.mitglieder||0)-(+a.mitglieder||0); }}[S.sort];
  return by?ks.slice().sort(by):ks;
}

function initialen(n){ var w=String(n||"?").replace(/[^\p{L}\p{N} ]/gu," ").trim().split(/\s+/); return ((w[0]||"?")[0]+(w.length>1?w[w.length-1][0]:(w[0]||"")[1]||"")).toUpperCase(); }
function farbe(n){ var h=0; String(n).split("").forEach(function(c){ h=(h*31+c.charCodeAt(0))%360; }); return "hsl("+h+" 42% 42%)"; }
function avatar(k,big){ return '<span class="kaa-av'+(big?" big":"")+'" style="background:'+farbe(k.name)+'">'+esc(initialen(k.name))+'</span>'; }

function kpis(){
  var ks=(S.data&&S.data.kantinen)||[], z=ks.filter(zahlend), mrr=z.reduce(function(a,k){ return a+(+k.preisCents||0); },0);
  var test=ks.filter(FIL[2][2]).length, zu=ks.filter(function(k){ return k.gesperrt||k.stillgelegtAm; }).length, pr=ks.filter(problem).length;
  var b30=ks.reduce(function(a,k){ return a+(+k.buchungen30||0); },0), u30=ks.reduce(function(a,k){ return a+(+k.umsatz30Cents||0); },0);
  var t=function(v,l,s,c,f){ return '<button type="button" class="kaa-kpi'+(c?" "+c:"")+'"'+(f?' data-act="kaa:filter:'+f+'"':'')+'><b>'+v+'</b><span>'+esc(l)+'</span>'+(s?'<i>'+s+'</i>':'')+'</button>'; };
  return '<div class="kaa-kpis">'+
    t(ks.length,"Kantinen","","","alle")+
    t(z.length,"zahlend",F.eur(c2e(mrr))+" / Monat","ok","zahlend")+
    t(test,"in Testzeit","","","test")+
    t(zu,"gesperrt / stillgelegt","",zu?"warn":"","gesperrt")+
    t(pr,"Probleme","",pr?"bad":"","problem")+
    t(b30,"Buchungen 30 T.",F.eur(c2e(u30))+" Umsatz","")+
  '</div>';
}

function karte(k){
  var st=status(k);
  return '<article class="kaa-card c-'+st.c+'" data-act="kaa:verw:'+esc(k.id)+'" tabindex="0">'+
    '<div class="kaa-ch">'+avatar(k)+'<div class="kaa-tt"><b>'+esc(k.name)+'</b><span>'+esc(PLAN[k.plan]||k.plan)+' · /'+esc(k.slug)+'</span></div><span class="tag '+st.c+'">'+esc(st.l)+'</span></div>'+
    (st.s?'<div class="kaa-ss">'+esc(st.s)+'</div>':'')+
    '<div class="kaa-st"><div><b>'+(+k.mitglieder||0)+'</b><span>Mitglieder</span></div><div><b>'+(+k.buchungen30||0)+'</b><span>Buchungen 30 T.</span></div><div><b>'+F.eur(c2e(k.umsatz30Cents))+'</b><span>Umsatz 30 T.</span></div></div>'+
    (k.notiz?'<div class="kaa-nt" title="'+esc(k.notiz)+'">'+F.svg("edit")+esc(k.notiz.length>90?k.notiz.slice(0,90)+"…":k.notiz)+'</div>':'')+
    '<div class="kaa-cf"><span class="muted">'+(k.letzteBuchung?"aktiv "+esc(F.ago(k.letzteBuchung)):"noch nie gebucht")+'</span>'+
      '<span class="row"><button type="button" class="btn" data-act="kaa:verw:'+esc(k.id)+'">Verwalten</button><button type="button" class="btn primary" data-act="kaa:oeffnen:'+esc(k.id)+'">Öffnen'+F.svg("external")+'</button></span></div>'+
  '</article>';
}

function kantinenView(){
  var ks=liste(), all=(S.data&&S.data.kantinen)||[];
  var chips=FIL.map(function(f){ var n=all.filter(f[2]).length; if(!n&&f[0]!=="alle"&&S.filter!==f[0]) return ""; return '<button type="button" class="kaa-chip'+(S.filter===f[0]?' on':'')+'" data-act="kaa:filter:'+f[0]+'">'+esc(f[1])+' <span>'+n+'</span></button>'; }).join("");
  return kpis()+
    '<div class="kaa-tools"><label class="kaa-search">'+F.svg("search")+'<input id="kaaQ" data-keepfocus="kaaQ" type="search" placeholder="Kantine, E-Mail, Ort, Notiz suchen …" value="'+esc(S.q)+'"></label>'+
      '<label class="kaa-sort">Sortieren<select class="f" id="kaaSort">'+SORT.map(function(o){ return '<option value="'+o[0]+'"'+(S.sort===o[0]?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select></label></div>'+
    '<div class="kaa-chips">'+chips+'</div>'+
    (ks.length?'<div class="kaa-grid">'+ks.map(karte).join("")+'</div>':'<div class="empty">Keine Kantine passt'+(S.q||S.filter!=="alle"?' – <a href="#" data-act="kaa:filter:alle">alle zeigen</a>':'')+'.</div>')+
    '<p class="pl-note">'+ks.length+' von '+all.length+' Kantinen · Karte antippen zum Verwalten</p>';
}

/* ---------- Schublade: eine Kantine verwalten ---------- */
function sect(t,inner,cls){ return '<section class="kaa-sec'+(cls?" "+cls:"")+'"><h3>'+esc(t)+'</h3>'+inner+'</section>'; }
function kv(rows){ return '<dl class="kaa-kv">'+rows.filter(Boolean).map(function(r){ return '<dt>'+esc(r[0])+'</dt><dd>'+r[1]+'</dd>'; }).join("")+'</dl>'; }
function drawerHtml(k){
  var st=status(k), r=k.rechnung||{}, id=esc(k.id);
  var zug=(k.zugaenge||[]).map(function(z){
    return '<div class="kaa-z"><div><b>'+esc(z.name)+'</b> '+(z.role==="ADMIN"?'<span class="tag grey">Gründer</span> ':'')+(z.gesperrtAm?'<span class="tag bad">gesperrt</span>':'')+'<div class="sub">'+esc(z.email)+' · seit '+d(z.createdAt)+'</div></div>'+
      '<div class="row"><button type="button" class="btn sm" data-act="kaa:mail:'+esc(z.id)+'">E-Mail ändern</button><button type="button" class="btn sm" data-act="kaa:pwlink:'+esc(z.id)+'">Passwort-Link</button><button type="button" class="btn sm'+(z.gesperrtAm?'':' danger')+'" data-act="kaa:sperre:'+esc(z.id)+'">'+(z.gesperrtAm?'Entsperren':'Sperren')+'</button></div></div>';
  }).join("")||'<p class="muted">Kein Zugang.</p>';
  var aboNoetig=k.status==="ACTIVE"&&k.preisCents>0&&!k.mollieAbo&&!k.stillgelegtAm;
  return '<div class="kaa-dh">'+avatar(k,true)+'<div style="min-width:0;flex:1"><div class="sec-t">Kantine</div><h2>'+esc(k.name)+'</h2><div class="row" style="gap:6px;margin-top:4px"><span class="tag '+st.c+'">'+esc(st.l)+'</span><span class="muted">'+esc(st.s)+'</span></div></div><button class="btn icon" data-close aria-label="Schließen">'+F.svg("close")+'</button></div>'+
    (k.stillgelegtAm?'<div class="kaa-banner bad">'+F.svg("lock")+'<div><b>Stillgelegt seit '+d(k.stillgelegtAm)+'</b><br>Kiosk, Handy-Konto und Verwaltung sind zu. '+(k.stillgelegtGrund?'Grund (sieht die Kantine): „'+esc(k.stillgelegtGrund)+'“':'')+'</div><button type="button" class="btn primary" data-act="kaa:reakt:'+id+'">Reaktivieren</button></div>':'')+
    '<div class="kaa-quick">'+
      '<button type="button" class="btn primary" data-act="kaa:oeffnen:'+id+'">'+F.svg("external")+'Öffnen</button>'+
      '<button type="button" class="btn" data-act="kaa:edit:'+id+'">'+F.svg("edit")+'Bearbeiten</button>'+
      '<button type="button" class="btn" data-act="kaa:test:'+id+'">'+F.svg("clock")+'Testzeit +</button>'+
      '<button type="button" class="btn" data-act="kaa:link:'+id+'">'+F.svg("link")+'Link kopieren</button>'+
      '<a class="btn" href="/admin/api/kantineur-export?id='+encodeURIComponent(k.id)+'">'+F.svg("download")+'Export</a>'+
      '<button type="button" class="btn" data-act="kaa:logk:'+id+'">'+F.svg("history")+'Protokoll</button>'+
    '</div>'+
    sect("Abo",kv([["Tarif",esc(PLAN[k.plan]||k.plan)+(k.planAbNaechstem?' <span class="muted">→ '+esc(PLAN[k.planAbNaechstem]||k.planAbNaechstem)+' ab nächstem Einzug</span>':'')],
      ["Preis",F.eur(c2e(k.preisCents))+" / Monat"],k.gutschein?["Gutschein",esc(k.gutschein.code)+' <span class="muted">'+esc(k.gutschein.bezeichnung)+'</span>']:null,
      k.trialEndsAt?["Testzeit bis",d(k.trialEndsAt)]:null,k.paidUntil?["Bezahlt bis",d(k.paidUntil)]:null,
      ["Mollie-Abo",k.mollieAbo?'<span class="ok-t">läuft</span>':'<span class="muted">keins</span>'],k.aboFehler?["Abo-Fehler",'<span class="warn-t">'+esc(k.aboFehler)+'</span>']:null,
      ["Angelegt",d(k.createdAt)]])+(aboNoetig?'<button type="button" class="btn" data-act="kaa:abo:'+id+'">Monatsabo bei Mollie einrichten</button>':''))+
    sect("Nutzung",'<div class="kaa-st">'+
      '<div><b>'+(+k.mitglieder||0)+'</b><span>Mitglieder</span></div><div><b>'+(+k.produkte||0)+'</b><span>Produkte</span></div><div><b>'+(+k.buchungen||0)+'</b><span>Buchungen gesamt</span></div>'+
      '<div><b>'+(+k.buchungen30||0)+'</b><span>Buchungen 30 T.</span></div><div><b>'+F.eur(c2e(k.umsatz30Cents))+'</b><span>Umsatz 30 T.</span></div><div><b>'+(k.letzteBuchung?esc(F.ago(k.letzteBuchung)):"nie")+'</b><span>zuletzt gebucht</span></div></div>')+
    sect("Zugänge",zug)+
    sect("Rechnung & Kontakt",kv([["Rechnung an",[r.name,r.strasse,[r.plz,r.ort].filter(Boolean).join(" ")].filter(Boolean).map(esc).join("<br>")||'<span class="muted">nicht hinterlegt</span>'],
      r.email?["Rechnungs-E-Mail",esc(r.email)]:null,r.uid?["UID",esc(r.uid)]:null,["Kontakt",esc(k.kontaktEmail||"—")],k.link?["Kiosk-Link",'<a href="'+esc(k.link)+'" target="_blank" rel="noopener">'+esc(k.link.replace(/^https?:\/\//,""))+'</a>']:null]))+
    sect("Interne Notiz",'<form data-form="kaaNotiz"><textarea class="f" name="notiz" rows="3" placeholder="Nur für dich sichtbar – z. B. Ansprechpartner, Absprachen, Sonderkonditionen">'+esc(k.notiz||"")+'</textarea><div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn">Notiz speichern</button></div></form>')+
    sect("Gefahrenzone",
      (k.stillgelegtAm?'':'<div class="kaa-dz"><div><b>Stilllegen</b><span>Sperrt Kiosk, Handy-Konto und Verwaltung sofort. Daten bleiben, jederzeit reaktivierbar.</span></div><button type="button" class="btn danger" data-act="kaa:still:'+id+'">Stilllegen</button></div>')+
      '<div class="kaa-dz"><div><b>Leeren</b><span>Buchungen, Produkte, Fotos und Lager weg – Mitglieder, Zugänge und Abo bleiben.</span></div><button type="button" class="btn danger" data-act="kaa:leeren:'+id+'">Leeren</button></div>'+
      '<div class="kaa-dz"><div><b>Löschen</b><span>Kantine samt allen Daten endgültig entfernen. Laufendes Abo wird gekündigt.</span></div><button type="button" class="btn danger" data-act="kaa:loeschen:'+id+'">'+F.svg("trash")+'Löschen</button></div>',"kaa-danger");
}
function verwalten(id){ var k=kById(id); if(!k) return; S.cur=id; F.openDrawer(drawerHtml(k)); }
/* nach dem Neuladen: offene Schublade mit frischen Daten neu zeichnen – oder schließen, wenn die Kantine weg ist */
function drawerNeu(){
  if(!S.cur) return; var dr=document.getElementById("drawer"); if(!dr||!dr.classList.contains("on")){ S.cur=null; return; }
  var k=kById(S.cur); if(!k){ S.cur=null; F.closeDrawer(); return; }
  var sc=dr.scrollTop; F.openDrawer(drawerHtml(k)); dr.scrollTop=sc;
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
  var demo=(y.demo||[]).map(function(z){ return '<div class="kaa-sysz"><span><b>'+esc(z.kantine)+'</b> <span class="muted">/'+esc(z.kennung)+(z.passwort?' · Login '+esc(z.email)+' / '+esc(z.passwort):'')+' · Vereinscode '+esc(z.geraetecode)+' · '+esc(z.mitglied)+' Code '+esc(z.mitgliedCode)+'</span></span><span class="row"><button type="button" class="btn" data-act="kaa:kopie:'+esc(z.kennung)+'">Notiz kopieren</button></span></div>'; }).join("");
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
var DN={name:"Name",plan:"Tarif",subscriptionStatus:"Status",trialEndsAt:"Testzeit bis",paidUntil:"bezahlt bis",billingName:"Rechnung an",billingStreet:"Straße",billingZip:"PLZ",billingCity:"Ort",billingEmail:"Rechnungs-E-Mail",billingVatId:"UID",contactEmail:"Kontakt",tage:"Tage",code:"Code",art:"Art",email:"E-Mail",gutscheinId:"Gutschein",an:"an",grund:"Grund",aboGekuendigt:"Abo gekündigt",laenge:"Zeichen",danachGesperrt:"danach gesperrt",zugang:"Zugang",bis:"bis"};
function details(s){
  if(!s) return ""; var o; try{ o=JSON.parse(s); }catch(e){ return String(s); }
  if(!o||typeof o!=="object") return String(s);
  return Object.keys(o).filter(function(k){ return o[k]!==null&&o[k]!==""; }).map(function(k){ var v=o[k]; if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(v)) v=d(v); else if(typeof v==="object") v=JSON.stringify(v); return (DN[k]||k)+": "+v; }).join(" · ");
}
function logView(){
  if(!S.log){ loadLog(); return '<div class="empty">Lädt …</div>'; }
  var N={oeffnen:"geöffnet",bearbeiten:"bearbeitet",testzeit:"Testzeit verlängert",leeren:"geleert",loeschen:"gelöscht",export:"exportiert",aboEinrichten:"Monatsabo eingerichtet",zugangEmail:"Zugang: E-Mail geändert",zugangPasswortLink:"Zugang: Passwort-Link",zugangGesperrt:"Zugang gesperrt",zugangEntsperrt:"Zugang entsperrt",gutscheinAnlegen:"Gutschein angelegt",gutscheinStillgelegt:"Gutschein stillgelegt",gutscheinAktiviert:"Gutschein aktiviert",gutscheinGeloescht:"Gutschein gelöscht",testmail:"Testmail",aboPreiseAngleichen:"Abo-Preise angeglichen",demoAnlegen:"Demo angelegt",zurDemo:"Vorführ-Kantine",stilllegen:"stillgelegt",reaktivieren:"reaktiviert",notiz:"Notiz geändert"};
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
    var ks=(S.data&&S.data.kantinen)||[], gs=(S.data&&S.data.gutscheine)||[];
    var TABS=[["kantinen","Kantinen",ks.length],["gutscheine","Gutscheine",gs.filter(function(g){ return g.aktiv; }).length],["system","System",""],["protokoll","Protokoll",""]];
    var body=S.err?'<div class="empty">'+esc(S.err)+(/KANTINEUR_ADMIN_TOKEN/.test(S.err)?'':' – <a href="#" data-act="kaa:neu">erneut versuchen</a>')+'</div>':!S.data?'<div class="empty">Lädt …</div>':
      S.tab==="gutscheine"?gutscheineView():S.tab==="system"?systemView():S.tab==="protokoll"?logView():kantinenView();
    return '<section class="panel kaa"><div class="panel-h kaa-h"><div><h2>Betreiber</h2><span class="muted">Alle Kantinen verwalten</span></div><div class="kaa-tabs" role="tablist">'+
      TABS.map(function(t){ return '<button type="button" role="tab" aria-selected="'+(S.tab===t[0])+'" class="'+(S.tab===t[0]?'on':'')+'" data-act="kaa:tab:'+t[0]+'">'+esc(t[1])+(t[2]!==""&&S.data?' <span>'+t[2]+'</span>':'')+'</button>'; }).join("")+
      '<button type="button" class="kaa-re" data-act="kaa:neu" title="Neu laden" aria-label="Neu laden">'+F.svg("refresh")+'</button></div></div><div class="kaa-body">'+body+'</div></section>';
  },
  /* Für „Zur Prüfung“: Kantine direkt in der Schublade öffnen (ohne Namen: Filter „Probleme“) */
  btn:function(name){ return '<button type="button" class="btn" data-act="kaa:find:'+esc(name||"")+'">'+(name?"Verwalten":"Ansehen")+'</button>'; }
};

F.css(
  '.kaa .kaa-h{flex-wrap:wrap;gap:10px;align-items:center}.kaa .kaa-h h2{margin:0}.kaa .kaa-h .muted{font-size:13px}'+
  '.kaa-tabs{display:flex;flex-wrap:wrap;gap:4px;padding:3px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}'+
  '.kaa-tabs button{border:0;background:none;color:var(--ink-2,inherit);font:600 13.5px var(--f-body,inherit);padding:7px 12px;border-radius:9px;cursor:pointer;display:inline-flex;gap:6px;align-items:center}'+
  '.kaa-tabs button span{font-weight:500;opacity:.6;font-size:12px}.kaa-tabs button.on{background:var(--panel);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.18)}'+
  '.kaa-tabs .kaa-re{padding:7px 9px}.kaa-tabs .kaa-re svg{width:16px;height:16px}'+
  '.kaa-body{padding:16px 18px 18px}'+
  '.kaa-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:16px}'+
  '.kaa-kpi{display:grid;gap:2px;text-align:left;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--sunk);color:inherit;font:inherit;cursor:pointer;transition:border-color .15s}'+
  '.kaa-kpi:hover{border-color:var(--glow)}.kaa-kpi b{font-size:24px;line-height:1.1;font-variant-numeric:tabular-nums}.kaa-kpi span{font-size:13px;color:var(--ink-3)}.kaa-kpi i{font-style:normal;font-size:12.5px;color:var(--ink-3)}'+
  '.kaa-kpi.ok b{color:var(--ok)}.kaa-kpi.warn b{color:var(--warn)}.kaa-kpi.bad b{color:var(--bad)}'+
  '.kaa-tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center}'+
  '.kaa-search{flex:1;min-width:220px;display:flex;align-items:center;gap:8px;padding:0 12px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}'+
  '.kaa-search svg{width:17px;height:17px;opacity:.6;flex:none}.kaa-search input{flex:1;border:0;background:none;color:inherit;font:inherit;padding:10px 0;outline:none;min-width:0}'+
  '.kaa-sort{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-3)}.kaa-sort select{width:auto}'+
  '.kaa-chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 14px}'+
  '.kaa-chip{border:1px solid var(--line);background:none;color:inherit;font:500 13px var(--f-body,inherit);padding:6px 11px;border-radius:99px;cursor:pointer}'+
  '.kaa-chip span{opacity:.55;margin-left:3px}.kaa-chip.on{background:var(--glow);border-color:var(--glow);color:#fff}.kaa-chip.on span{opacity:.85}'+
  '.kaa-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:12px}'+
  '.kaa-card{display:grid;gap:10px;align-content:start;padding:14px 14px 12px;border:1px solid var(--line);border-left:4px solid var(--line);border-radius:14px;background:var(--sunk);cursor:pointer;transition:border-color .15s,transform .15s}'+
  '.kaa-card:hover{border-color:var(--glow);transform:translateY(-1px)}.kaa-card:focus-visible{outline:2px solid var(--glow);outline-offset:2px}'+
  '.kaa-card.c-ok{border-left-color:var(--ok)}.kaa-card.c-info{border-left-color:var(--glow)}.kaa-card.c-warn{border-left-color:var(--warn)}.kaa-card.c-bad{border-left-color:var(--bad)}'+
  '.kaa-card.c-bad .kaa-st,.kaa-card.c-warn .kaa-st{opacity:.75}'+
  '.kaa-ch{display:flex;align-items:center;gap:10px}.kaa-tt{flex:1;min-width:0;display:grid}.kaa-tt b{font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kaa-tt span{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  '.kaa-av{flex:none;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;color:#fff;font:700 14px var(--f-body,inherit);letter-spacing:.02em}.kaa-av.big{width:52px;height:52px;border-radius:14px;font-size:18px}'+
  '.kaa-ss{font-size:13px;color:var(--ink-3);margin-top:-4px}'+
  '.kaa-st{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.kaa-st div{display:grid;gap:1px;padding:8px 10px;border-radius:10px;background:var(--panel)}'+
  '.kaa-st b{font-size:15px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kaa-st span{font-size:11.5px;color:var(--ink-3)}'+
  '.kaa-nt{display:flex;gap:6px;align-items:flex-start;font-size:12.5px;color:var(--ink-2,inherit);padding:7px 9px;border-radius:9px;background:var(--panel)}.kaa-nt svg{width:14px;height:14px;flex:none;margin-top:1px;opacity:.6}'+
  '.kaa-cf{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px}.kaa-cf .row{gap:6px}'+
  /* Schublade */
  '.kaa-dh{display:flex;gap:12px;align-items:flex-start}.kaa-dh h2{margin:2px 0 0;font-size:22px;overflow-wrap:anywhere}'+
  '.kaa-banner{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-radius:12px;font-size:13.5px;line-height:1.45}.kaa-banner>div{flex:1;min-width:200px}.kaa-banner>svg{width:20px;height:20px;flex:none}'+
  '.kaa-banner.bad{background:color-mix(in srgb,var(--bad) 14%,transparent);border:1px solid color-mix(in srgb,var(--bad) 40%,transparent)}'+
  '.kaa-quick{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.kaa-quick .btn{justify-content:center}'+
  '.kaa-sec{display:grid;gap:8px;padding-top:14px;border-top:1px solid var(--line)}.kaa-sec h3{margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--ink-3)}'+
  '.kaa-sec .kaa-st{grid-template-columns:repeat(3,minmax(0,1fr))}.kaa-sec .kaa-st div{background:var(--sunk)}'+
  '.kaa-kv{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0;font-size:14px}.kaa-kv dt{color:var(--ink-3)}.kaa-kv dd{margin:0;overflow-wrap:anywhere}'+
  '.kaa-z{display:grid;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)}.kaa-z:last-child{border-bottom:0}.kaa-z .row{flex-wrap:wrap;gap:6px}'+
  '.kaa-sec textarea{width:100%;resize:vertical}'+
  '.kaa-danger{border-top-color:color-mix(in srgb,var(--bad) 45%,transparent)}.kaa-danger h3{color:var(--bad)}'+
  '.kaa-dz{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid color-mix(in srgb,var(--bad) 30%,transparent);border-radius:12px}'+
  '.kaa-dz>div{display:grid;gap:2px;font-size:13px}.kaa-dz span{color:var(--ink-3)}.kaa-dz .btn{flex:none}'+
  '.kaa-logf{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-bottom:10px}.kaa-logf .fl{min-width:150px}'+
  '.kaa-sysz{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}'+
  '@media (max-width:900px){.kaa-body{padding:12px}.kaa-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.kaa-kpi{padding:9px 11px}.kaa-kpi b{font-size:20px}.kaa-grid{grid-template-columns:minmax(0,1fr)}.kaa-quick{grid-template-columns:repeat(2,minmax(0,1fr))}.kaa-sort{flex:1}.kaa-sort select{flex:1}}'
);

/* Suche und Sortierung */
F.listen("input","#kaaQ",function(el){ S.q=el.value; clearTimeout(S._qt); S._qt=setTimeout(F.render,200); });
F.listen("change","#kaaSort",function(el){ S.sort=el.value; keep(); F.render(); });
/* Karte per Tastatur öffnen */
F.listen("keydown",".kaa-card",function(el,e){ if(e.key==="Enter"&&e.target===el){ e.preventDefault(); verwalten(el.getAttribute("data-act").split(":")[2]); } });

function formModal(title,inner,kind,danger,okLabel){
  F.modal('<h2>'+esc(title)+'</h2><form data-form="'+kind+'">'+inner+'<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn '+(danger?"danger":"primary")+'">'+esc(okLabel||"Speichern")+'</button></span></div></form>');
}
function fv(f,n){ var el=f.elements[n]; return el?String(el.value||"").trim():""; }

F.action("kaa",function(arg,el,ev){
  var i=String(arg).indexOf(":"), cmd=i<0?arg:arg.slice(0,i), x=i<0?"":arg.slice(i+1);
  if(cmd==="verw"){ verwalten(x); return; }
  if(cmd==="tab"){ S.tab=x; keep(); if(x==="system") S.sys=null; if(x==="protokoll") S.log=null; F.render(); return; }
  if(cmd==="filter"){ S.filter=x; S.tab="kantinen"; keep(); F.render(); return; }
  if(cmd==="neu"){ S.data=null; S.sys=null; S.log=null; S.err=""; load(true); F.render(); return; }
  if(cmd==="find"){
    S.tab="kantinen"; var k0=((S.data&&S.data.kantinen)||[]).find(function(y){ return y.name===x; });
    if(k0){ F.render(); verwalten(k0.id); return; }
    S.filter=x?"alle":"problem"; S.q=x; F.render(); setTimeout(function(){ var t=document.querySelector(".kaa"); if(t) t.scrollIntoView({behavior:"smooth"}); },50); return;
  }
  if(cmd==="logk"){ var lk=kById(x); F.closeDrawer(); S.cur=null; S.tab="protokoll"; keep(); S.logQ={von:"",bis:"",kantineId:x,kantineName:lk?lk.name:""}; S.log=null; F.render(); setTimeout(function(){ var t=document.querySelector(".kaa"); if(t) t.scrollIntoView({behavior:"smooth"}); },50); return; }
  if(cmd==="logreset"){ S.logQ={von:"",bis:"",kantineId:"",kantineName:""}; S.log=null; F.render(); return; }
  if(cmd==="oeffnen"){
    /* Fenster sofort öffnen (sonst blockt der Browser das Popup), dann den Einmal-Link hineinladen */
    var w=window.open("about:blank","_blank");
    api({aktion:"oeffnen",id:x}).then(function(j){ if(!j||j.ok===false||!j.url){ if(w) w.close(); return fail(j); } if(w) w.location.href=j.url; else location.href=j.url; S.log=null; }).catch(function(){ if(w) w.close(); F.toast("Keine Verbindung zum Server",true); });
    return;
  }
  var k=kById(x);
  if(cmd==="link"&&k){ if(navigator.clipboard&&k.link) navigator.clipboard.writeText(k.link).then(function(){ F.toast("Kiosk-Link kopiert"); }); return; }
  if(cmd==="still"&&k){
    S.editId=k.id;
    formModal("„"+k.name+"“ stilllegen",
      '<p>Kiosk, Handy-Konto und Verwaltung der Kantine sind ab sofort zu. Alle Daten bleiben erhalten; du kannst jederzeit reaktivieren.</p>'+
      '<label class="fl">Grund (sieht der Kantineur der Kantine, optional)<textarea class="f" name="grund" rows="2" maxlength="500" placeholder="z. B. Rechnung offen – bitte melden"></textarea></label>'+
      (k.mollieAbo?'<label class="kaa-check"><input type="checkbox" name="kuendigen" checked> Monatsabo bei Mollie kündigen (sonst wird weiter abgebucht)</label>':'<p class="muted">Kein laufendes Mollie-Abo – es wird nichts gekündigt.</p>'),
      "kaaStill",true,"Stilllegen");
    return;
  }
  if(cmd==="reakt"&&k){ F.confirm("„"+k.name+"“ reaktivieren? Kiosk, Handy-Konto und Verwaltung sind dann sofort wieder offen.","Reaktivieren",function(){
      run({aktion:"reaktivieren",id:k.id},"Reaktiviert",function(j){ if(j.nochGesperrt) setTimeout(function(){ F.toast("Reaktiviert – aber Testzeit/Abo abgelaufen, daher noch gesperrt. „Testzeit +“ hilft.",true); },1600); }); }); return; }
  if(cmd==="edit"&&k){
    var gs=(S.data.gutscheine||[]).filter(function(g){ return g.aktiv||(k.gutschein&&g.id===k.gutschein.id); }), r=k.rechnung||{};
    var sel=function(name,opts,cur){ return '<select class="f" name="'+name+'">'+opts.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0]===cur?' selected':'')+'>'+esc(o[1])+'</option>'; }).join("")+'</select>'; };
    S.editId=k.id;
    formModal("„"+k.name+"“ bearbeiten",
      '<h4 class="kaa-fh">Allgemein</h4><div class="grid2"><label class="fl">Name<input class="f" name="name" value="'+esc(k.name)+'"></label><label class="fl">Kontakt-E-Mail<input class="f" name="kontaktEmail" type="email" value="'+esc(k.kontaktEmail||"")+'"></label></div>'+
      '<h4 class="kaa-fh">Abo</h4><div class="grid2"><label class="fl">Tarif'+sel("plan",[["KANTINEUR","Kantineur"],["MAGAZINEUR","Magazineur"]],k.plan)+'</label>'+
      '<label class="fl">Status'+sel("status",[["TRIAL","Testzeit"],["PENDING","Zahlung läuft"],["ACTIVE","aktiv"],["PAST_DUE","Zahlung offen"],["CANCELED","gekündigt"]],k.status)+'</label>'+
      '<label class="fl">Testzeit bis<input class="f" name="trialEndsAt" type="date" value="'+esc(k.trialEndsAt?String(k.trialEndsAt).slice(0,10):"")+'"></label>'+
      '<label class="fl">Bezahlt bis<input class="f" name="paidUntil" type="date" value="'+esc(k.paidUntil?String(k.paidUntil).slice(0,10):"")+'"></label>'+
      '<label class="fl">Gutschein'+sel("gutscheinId",[["","– kein –"]].concat(gs.map(function(g){ return [g.id,g.code+" ("+g.bezeichnung+")"]; })),k.gutschein?k.gutschein.id:"")+'</label><span></span></div>'+
      '<h4 class="kaa-fh">Rechnungsadresse</h4><div class="grid2"><label class="fl">Empfänger<input class="f" name="r_name" value="'+esc(r.name||"")+'"></label><label class="fl">Straße<input class="f" name="r_strasse" value="'+esc(r.strasse||"")+'"></label>'+
      '<label class="fl">PLZ<input class="f" name="r_plz" value="'+esc(r.plz||"")+'"></label><label class="fl">Ort<input class="f" name="r_ort" value="'+esc(r.ort||"")+'"></label>'+
      '<label class="fl">Rechnungs-E-Mail<input class="f" name="r_email" type="email" value="'+esc(r.email||"")+'"></label><label class="fl">UID<input class="f" name="r_uid" value="'+esc(r.uid||"")+'"></label></div>'+
      '<p class="muted">Status und Daten von Hand zu ändern ändert nichts bei Mollie – fürs Abo dort „Monatsabo einrichten“ bzw. Mollie selbst.</p>',"kaaEdit");
    return;
  }
  if(cmd==="test"&&k){ S.editId=k.id; formModal("Testzeit verlängern – „"+k.name+"“",'<div class="kaa-presets">'+[7,14,30,60].map(function(n){ return '<button type="button" class="btn" data-act="kaa:tage:'+n+'">+'+n+' Tage</button>'; }).join("")+'</div><label class="fl">Um wie viele Tage?<input class="f num" name="tage" type="number" min="1" max="365" value="14" autofocus></label><p class="muted">Ab heute bzw. ab dem jetzigen Testende, falls das noch in der Zukunft liegt. Hebt eine Sperre wegen abgelaufener Testzeit auf.</p>',"kaaTest",false,"Verlängern"); return; }
  if(cmd==="tage"){ var tf=document.querySelector('form[data-form="kaaTest"]'); if(tf){ tf.elements.tage.value=x; } return; }
  if(cmd==="abo"&&k){ F.confirm("Monatsabo bei Mollie für „"+k.name+"“ einrichten?","Einrichten",function(){ run({aktion:"aboEinrichten",id:k.id},"Monatsabo eingerichtet"); }); return; }
  if((cmd==="leeren"||cmd==="loeschen")&&k){
    S.editId=k.id; S.editCmd=cmd;
    formModal((cmd==="leeren"?"Leeren":"Endgültig löschen")+" – „"+k.name+"“",
      '<p>'+(cmd==="leeren"?"Gelöscht werden alle Buchungen samt Zahlungen und Abrechnungen, Produkte, Kategorien, Fotos, Lagerbewegungen und Gäste. Mitglieder, Tische, Zugänge, Einstellungen und das Abo bleiben.":"Weg sind danach alle Mitglieder ("+(+k.mitglieder||0)+"), Buchungen ("+(+k.buchungen||0)+"), Produkte, Zugänge und Fotos. Ein laufendes Mollie-Abo wird vorher gekündigt; Abo-Rechnungen bleiben.")+' <b>Das lässt sich nicht rückgängig machen.</b></p>'+
      (cmd==="loeschen"&&!k.stillgelegtAm?'<p class="muted">Nur vorübergehend zumachen? Dann lieber <a href="#" data-act="kaa:still:'+esc(k.id)+'">stilllegen</a>.</p>':'')+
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
  if(cmd==="zurdemo"){ var lk2=(S.sys&&S.sys.leereKantinen)||[]; formModal("Leere Kantine zur Vorführ-Kantine",'<label class="fl">Kantine<select class="f" name="id">'+lk2.map(function(y){ return '<option value="'+esc(y.id)+'">'+esc(y.name)+' (/'+esc(y.slug)+')</option>'; }).join("")+'</select></label>',"kaaZurdemo",false,"Beispieldaten einspielen"); return; }
  if(cmd==="kopie"){ var dz=((S.sys&&S.sys.demo)||[]).find(function(y){ return y.kennung===x; }); if(dz&&navigator.clipboard) navigator.clipboard.writeText(dz.notiz||"").then(function(){ F.toast("Notiz kopiert"); }); return; }
});

F.form("kaaEdit",function(f){
  var b={aktion:"bearbeiten",id:S.editId,name:fv(f,"name"),plan:fv(f,"plan"),status:fv(f,"status"),trialEndsAt:fv(f,"trialEndsAt")||"-",paidUntil:fv(f,"paidUntil")||"-",gutscheinId:fv(f,"gutscheinId"),kontaktEmail:fv(f,"kontaktEmail"),
    rechnung:{name:fv(f,"r_name"),strasse:fv(f,"r_strasse"),plz:fv(f,"r_plz"),ort:fv(f,"r_ort"),email:fv(f,"r_email"),uid:fv(f,"r_uid")}};
  var k=kById(S.editId); if(k&&b.gutscheinId===(k.gutschein?k.gutschein.id:"")) delete b.gutscheinId;
  F.closeModal(); run(b,"Gespeichert");
});
F.form("kaaStill",function(f){ var c=f.elements.kuendigen; F.closeModal(); run({aktion:"stilllegen",id:S.editId,grund:fv(f,"grund"),aboKuendigen:!!(c&&c.checked)},"Kantine stillgelegt",function(j){ if(j.aboGekuendigt) setTimeout(function(){ F.toast("Mollie-Abo gekündigt"); },1600); }); });
F.form("kaaNotiz",function(f){ if(!S.cur) return; run({aktion:"notiz",id:S.cur,notiz:fv(f,"notiz")},"Notiz gespeichert"); });
F.form("kaaLog",function(f){ S.logQ.von=fv(f,"von"); S.logQ.bis=fv(f,"bis"); if(S.logQ.von&&S.logQ.bis&&S.logQ.von>S.logQ.bis) return F.toast("„Von“ muss vor „Bis“ liegen.",true); S.log=null; F.render(); });
F.form("kaaTest",function(f){ F.closeModal(); run({aktion:"testzeit",id:S.editId,tage:+fv(f,"tage")},"Testzeit verlängert"); });
F.form("kaaGefahr",function(f){ var c=S.editCmd; F.closeModal(); run({aktion:c,id:S.editId,bestaetigung:fv(f,"bestaetigung")},c==="leeren"?"Kantine geleert":"Kantine gelöscht"); });
F.form("kaaMail",function(f){ F.closeModal(); run({aktion:"zugangEmail",userId:S.editId,email:fv(f,"email")},"E-Mail geändert"); });
F.form("kaaGneu",function(f){ F.closeModal(); run({aktion:"gutscheinAnlegen",code:fv(f,"code"),bezeichnung:fv(f,"bezeichnung"),art:fv(f,"art"),prozent:fv(f,"prozent"),preis:fv(f,"preis"),laufzeit:fv(f,"laufzeit"),max:fv(f,"max"),bis:fv(f,"bis"),notiz:fv(f,"notiz")},"Gutschein angelegt"); });
F.form("kaaMailtest",function(f){ F.closeModal(); api({aktion:"testmail",an:fv(f,"an")}).then(function(j){ F.modal('<h2>Testmail</h2><p>'+esc(j&&j.ok?("Angenommen von "+(j.host||"?")+" für "+((j.angenommen||[]).join(", ")||"niemanden")+". Antwort: "+(j.antwort||"")):("Fehlgeschlagen: "+((j&&(j.fehler||j.error))||"unbekannt")))+'</p><div class="foot"><span></span><button type="button" class="btn primary" data-closemodal>OK</button></div>'); }); });
F.form("kaaZurdemo",function(f){ F.closeModal(); run({aktion:"zurDemo",id:fv(f,"id")},"Vorführ-Kantine bereit",function(){ S.sys=null; }); });
F.css('.kaa-fh{margin:14px 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--ink-3)}.kaa-check{display:flex;gap:8px;align-items:flex-start;margin:10px 0;font-size:14px}.kaa-presets{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}');

/* Schnellsuche im Cockpit: Kantinen finden → direkt verwalten */
F.searcher(function(q){ q=String(q||"").toLowerCase(); if(!q||!S.data) return []; return (S.data.kantinen||[]).filter(function(k){ return (k.name+" "+k.slug).toLowerCase().indexOf(q)>-1; }).slice(0,6).map(function(k){ return {group:"Kantineur",label:k.name,sub:"/"+k.slug+" · "+status(k).l,act:"kaa:find:"+k.name}; }); });
})();
