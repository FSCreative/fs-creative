/* kochdu im Cockpit – Betrieb: Restaurant & Zeiten, Lieferzonen, Team, Einstellungen (Simon 14.12.2026).
   Portiert aus kochdu components/admin/AdminRestaurant.tsx, AdminDeliveryZones.tsx, AdminUsers.tsx, AdminSettings.tsx.
   Gleiche Schnittstellen wie kochdu.at/admin (über F.KD.api → /admin/api/kochdu/…):
     GET/PATCH admin/settings?slug=…   (…&log=1 = Änderungsprotokoll)
     POST admin/upload-logo (FormData: logo, slug, kind=logo|header)
     GET/POST admin/online             (nur auf ausdrücklichen Klick, mit Rückfrage)
     GET/POST/DELETE admin/delivery-zones
     GET/PATCH admin/users, POST admin/users/create, POST admin/users/password
     GET call?slug=…                   (Anrufzähler bei „nur telefonisch“)
   Eingaben bleiben beim Neuaufbau erhalten: jedes Formular hat einen Entwurf (D[fk]), der bei jeder Eingabe mitgeschrieben wird. */
(function(){
"use strict";
var F=window.FSC, KD=F.KD, esc=F.esc;
if(!KD) return;
var ui=KD.ui;
var D={};            // Entwürfe je Formular-Schlüssel
var T={};            // Team: Änderungen je Slug, Ansicht, Suche
var DAYS=["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"];
var HF=["pickupFrom","pickupUntil","pausePickupFrom","pausePickupUntil","deliveryFrom","deliveryUntil","pauseDeliveryFrom","pauseDeliveryUntil"];
var HDEF={pickupFrom:"11:00",pickupUntil:"21:00",deliveryFrom:"11:00",deliveryUntil:"20:00"};
var MODES=[["BOTH","Lieferung & Abholung"],["DELIVERY","Nur Lieferung"],["PICKUP","Nur Abholung"]];
var MAX_TIERS=10;
var ALL_TAGS=["Pizza","Burger","Pasta","Hauptspeisen","Schnitzel","Steak","Salat","Fisch","Suppe","Fingerfood","Sushi","Risotto","Gnocchi","Vegetarisch","Vegan","Friihstiick","Desserts","Snacks","Fleisch","Meeresfriichte","Gefliigel","Antipasti","Wraps","Doener","Sandwich"];
var TAG_DISP={"Friihstiick":"Frühstück","Meeresfriichte":"Meeresfrüchte","Gefliigel":"Geflügel","Doener":"Döner"};
function tagName(t){ return TAG_DISP[t]||t; }
var PLZ_MAP={"6700":"Bludenz","6701":"Bludenz","6702":"Bludenz","6703":"Bludenz","6706":"Bürserberg","6707":"Bürserberg","6710":"Nenzing","6712":"Thüringen","6713":"Ludesch","6714":"Nüziders","6719":"Bludesch","6721":"Thüringerberg","6722":"St. Gerold","6723":"Blons","6731":"Sonntag","6733":"Fontanella","6741":"Raggal","6751":"Braz","6752":"Dalaas","6753":"Innerbraz","6754":"Klösterle","6762":"Klösterle","6763":"Zürs","6764":"Lech","6767":"Warth",
  "6774":"Tschagguns","6780":"Schruns","6781":"Bartholomäberg","6782":"St. Gallenkirch","6783":"Vandans","6784":"Gaschurn","6786":"Silbertal","6787":"Gargellen","6791":"St. Gallenkirch","6792":"Gortipohl","6793":"Gaschurn","6794":"Partenen",
  "6800":"Feldkirch","6805":"Feldkirch","6806":"Feldkirch","6811":"Göfis","6812":"Meiningen","6820":"Frastanz","6822":"Satteins","6824":"Schlins","6830":"Rankweil","6832":"Röthis","6833":"Klaus","6834":"Übersaxen","6835":"Zwischenwasser","6836":"Viktorsberg","6837":"Weiler","6840":"Götzis","6841":"Mäder","6842":"Koblach","6844":"Altach","6845":"Hohenems",
  "6850":"Dornbirn","6851":"Dornbirn","6852":"Dornbirn","6858":"Schwarzach","6861":"Alberschwende","6863":"Egg","6866":"Andelsbuch","6867":"Schwarzenberg","6870":"Bezau","6874":"Bizau","6882":"Schnepfau","6883":"Au","6884":"Damüls","6886":"Schoppernau","6888":"Schröcken",
  "6900":"Bregenz","6911":"Lochau","6912":"Hörbranz","6914":"Hohenweiler","6921":"Kennelbach","6922":"Wolfurt","6923":"Lauterach","6932":"Langen bei Bregenz","6933":"Doren","6934":"Sulzberg","6941":"Langenegg","6942":"Krumbach","6943":"Riefensberg","6951":"Lingenau","6952":"Hittisau","6960":"Wolfurt","6971":"Hard","6972":"Fußach","6973":"Höchst","6974":"Gaißau",
  "6991":"Riezlern","6992":"Hirschegg","6993":"Mittelberg"};

/* ---------- Hilfen ---------- */
function enc(s){ return encodeURIComponent(s||""); }
function setKey(slug){ return "kdf:set:"+slug; }
function settings(slug){ return KD.get(setKey(slug),"admin/settings?slug="+enc(slug)); }
function n(v){ var x=parseFloat(String(v==null?"":v).replace(",",".")); return isNaN(x)?0:x; }
function v(fk,name,def){ var d=D[fk]; if(d&&d[name]!==undefined) return d[name]; return def; }
function fld(fk,label,name,o){ return ui.fld(label,name,v(fk,name,""),o); }
function dirtyTag(fk){ return D[fk]&&D[fk].__dirty?F.nk.pill("Nicht gespeichert","warn",true):""; }
function shopOf(data){ return String((data&&data.businessType)||"").toUpperCase()==="SHOP"; }
function parseJSON(s,def){ try{ var x=JSON.parse(String(s||"")); return x==null?def:x; }catch(e){ return def; } }
function patch(slug,body,okText,after){
  return KD.run(KD.api("admin/settings?slug="+enc(slug),{method:"PATCH",body:body}),okText,{drop:setKey(slug)}).then(function(j){ if(after) after(j); return j; });
}
function deDate(iso,withYear){ if(!iso) return ""; var d=new Date(iso+"T12:00:00"); if(isNaN(d)) return iso; return d.toLocaleDateString("de-AT",withYear===false?{day:"2-digit",month:"2-digit"}:{day:"2-digit",month:"2-digit",year:"numeric"}); }

/* Entwürfe mitschreiben: name="feld" oder name="liste__index__feld" */
function onField(el){
  var f=el.closest("[data-kdfd]"); if(!f||el.type==="file") return;
  var fk=f.getAttribute("data-kdfd"), d=D[fk]; if(!d) return;
  var val=el.type==="checkbox"?el.checked:el.value, p=String(el.name||"").split("__");
  if(!el.name) return;
  if(p.length===3){ var arr=d[p[0]]; if(arr&&arr[+p[1]]) arr[+p[1]][p[2]]=val; } else d[el.name]=val;
  d.__dirty=true;
  if(fk.indexOf("zo:")===0&&el.name==="postalCode"){ var nm=PLZ_MAP[String(val).trim()]; if(nm){ d.name=nm; var ni=f.elements.name; if(ni) ni.value=nm; } }
  if(el.hasAttribute("data-kdfrr")) F.renderSoon();
}
F.listen("input","[data-kdfd] [name]",onField);
F.listen("change","[data-kdfd] [name]",onField);
F.listen("keydown","#kdfTagIn",function(el,e){ if(e.key==="Enter"){ e.preventDefault(); addTag(el.getAttribute("data-slug"),el.value); } });

/* Bild verkleinern wie im kochdu-Admin (Logo 300 px PNG, Header 1280 px JPEG) */
function resize(file,maxDim,mime,q){
  return new Promise(function(ok){
    var img=new Image(), url=URL.createObjectURL(file);
    img.onload=function(){ URL.revokeObjectURL(url); var w=img.width,h=img.height;
      if(w>maxDim||h>maxDim){ if(w>=h){ h=Math.round(h*maxDim/w); w=maxDim; } else { w=Math.round(w*maxDim/h); h=maxDim; } }
      var c=document.createElement("canvas"); c.width=w; c.height=h; var cx=c.getContext("2d"); if(!cx){ ok(file); return; }
      cx.drawImage(img,0,0,w,h); c.toBlob(function(b){ ok(b||file); },mime,q); };
    img.onerror=function(){ URL.revokeObjectURL(url); ok(file); };
    img.src=url;
  });
}
var UP={};
F.listen("change","[data-kdfup]",function(el){
  var f=el.files&&el.files[0]; if(!f) return;
  var kind=el.getAttribute("data-kdfup"), slug=el.getAttribute("data-slug");
  if(f.size>15e6){ F.toast("Bild zu groß",true); return; }
  UP[slug+kind]=true; F.render();
  resize(f,kind==="header"?1280:300,kind==="header"?"image/jpeg":"image/png",kind==="header"?0.82:0.92).then(function(b){
    var fd=new FormData(); fd.append("logo",b,kind==="header"?"header.jpg":"logo.png"); fd.append("slug",slug); if(kind==="header") fd.append("kind","header");
    return KD.run(KD.upload("admin/upload-logo",fd),kind==="header"?"Header-Bild hochgeladen":"Logo hochgeladen",{drop:setKey(slug)});
  }).then(function(){ UP[slug+kind]=false; KD.loadRests(true); F.render(); },function(){ UP[slug+kind]=false; F.render(); });
});

/* =====================================================================
   1) Restaurant & Zeiten  (AdminRestaurant.tsx + Online-Schalter)
   ===================================================================== */
function initHours(data){
  var h=parseJSON(data.openingHours,null)||{};
  return DAYS.map(function(day){ var x=h[day]||{open:true}; var o={day:day,open:x.open!==false};
    HF.forEach(function(k){ o[k]=x[k]!=null&&x[k]!==""?String(x[k]):(HDEF[k]||""); });
    return o; });
}
function hoursObj(arr){ var o={}; arr.forEach(function(x){ var d={open:!!x.open}; HF.forEach(function(k){ d[k]=x[k]||""; }); HF.forEach(function(k){ if(!d[k]&&HDEF[k]) d[k]=HDEF[k]; }); o[x.day]=d; }); return o; }

function onlineCard(r,data){
  var on=KD.get("kdf:on:"+r.slug,"admin/online?slug="+enc(r.slug));
  var isOn=on&&!on.__err?!!on.isOnline:!!data.isOnline;
  var man=on&&!on.__err&&on.manualOverrideActive, until=on&&on.manualOverrideUntil?ui.dt(on.manualOverrideUntil):"";
  var body='<div class="kdf-on">'+F.nk.ic(isOn?"checkCircle":"xCircle",isOn?"ok":"bad")+'<div><b>'+(isOn?"Gerade online – Gäste können bestellen":"Gerade offline – keine Bestellungen")+'</b>'+
    '<span>'+(man?"Von Hand gesetzt"+(until?" bis "+esc(until):"")+", danach wieder nach Öffnungszeiten.":"Läuft automatisch nach den Öffnungszeiten unten.")+'</span></div>'+
    '<button type="button" class="btn '+(isOn?"danger":"primary")+'" data-act="kdfOnline:'+esc(r.slug)+'~'+(isOn?"0":"1")+'">'+(isOn?"Jetzt schließen":"Jetzt öffnen")+'</button></div>';
  return ui.card("Online-Status","",body,{sub:"Wie der Schalter in der Küche – gilt bis zur nächsten Schließ- bzw. Öffnungszeit"});
}
F.action("kdfOnline",function(arg){
  var x=String(arg).split("~"), slug=x[0], on=x[1]==="1", r=(KD.rests||[]).find(function(y){ return y.slug===slug; })||{name:slug};
  F.confirm(on?"„"+r.name+"“ jetzt öffnen? Gäste können sofort bestellen (bis zur Schließzeit).":"„"+r.name+"“ jetzt schließen? Bis zur nächsten Öffnungszeit sind keine Bestellungen möglich.",on?"Öffnen":"Schließen",function(){
    KD.run(KD.api("admin/online",{body:{slug:slug,isOnline:on,manualOverride:true,source:"cockpit"}}),on?"Geöffnet":"Geschlossen",{drop:"kdf:on:"+slug}).then(function(){ KD.drop(setKey(slug)); KD.loadRests(true); });
  },!on);
});

function stammCard(r,data){
  var fk="st:"+r.slug;
  if(!D[fk]) D[fk]={name:data.name||"",address:data.address||"",uid:data.uid||"",steuernummer:data.steuernummer||"",postalCode:data.postalCode||"",city:data.city||"",phone:data.phone||"",orderMode:data.orderMode||"BOTH"};
  var shop=shopOf(data);
  var body='<form data-form="kdfStamm" data-kdfd="'+esc(fk)+'" data-slug="'+esc(r.slug)+'"><div class="kdf-g2">'+
    fld(fk,shop?"Name des Ladens":"Name des Restaurants","name",{wide:true,ph:"z. B. La Taverna"})+
    fld(fk,"Adresse","address",{wide:true,ph:"Straße und Hausnummer",hint:"Bei Änderung wird der Kartenpunkt neu ermittelt (Entfernungen für die Liefergebühr)."})+
    fld(fk,"PLZ","postalCode",{ph:"6793"})+fld(fk,"Ort","city",{ph:"Gaschurn"})+
    fld(fk,"Telefon","phone",{ph:"+43 5558 …"})+fld(fk,"Bestellmodus","orderMode",{type:"select",opts:MODES})+
    fld(fk,"UID-Nummer","uid",{ph:"ATU12345678"})+fld(fk,"Steuernummer","steuernummer",{ph:"z. B. 93/123/4567"})+
    '</div><div class="kdf-foot">'+dirtyTag(fk)+'<button class="btn primary">Stammdaten speichern</button></div></form>';
  return ui.card("Stammdaten","",body);
}
F.form("kdfStamm",function(f){ var slug=f.getAttribute("data-slug"), fk="st:"+slug, d=D[fk]; if(!d) return;
  patch(slug,{name:d.name,address:d.address,phone:d.phone,city:d.city,postalCode:d.postalCode,orderMode:d.orderMode,uid:d.uid,steuernummer:d.steuernummer},"Stammdaten gespeichert",function(){ delete D[fk]; KD.loadRests(true); }); });

function bilderCard(r,data){
  var up=function(kind,label){ var busy=UP[r.slug+kind]; return '<label class="btn'+(busy?'':' primary')+' kdf-up">'+F.svg("upload")+(busy?"Lädt hoch …":label)+'<input type="file" accept="image/*" data-kdfup="'+kind+'" data-slug="'+esc(r.slug)+'"'+(busy?' disabled':'')+'></label>'; };
  var body='<div class="kdf-imgs">'+
    '<div class="kdf-imgbox"><div class="kdf-logo">'+(data.logoUrl?'<img src="'+esc(data.logoUrl)+'" alt="Logo">':F.svg("box"))+'</div><div><b>Logo</b><span>JPG, PNG · max. 5 MB · wird auf 300 px verkleinert</span>'+up("logo","Logo hochladen")+'</div></div>'+
    '<div class="kdf-imgbox"><div class="kdf-head">'+(data.imageUrl?'<img src="'+esc(data.imageUrl)+'" alt="Header">':'<span>Kein Bild</span>')+'</div><div><b>Header-Bild</b><span>Hintergrund für Start- und Restaurantseite</span>'+up("header","Header hochladen")+'</div></div></div>';
  return ui.card("Bilder","",body);
}

function closedCard(r,data){
  var fk="cd:"+r.slug;
  if(!D[fk]) D[fk]={list:parseJSON(data.closedDays,[])||[],type:"day",date:"",from:"",to:"",label:""};
  var d=D[fk]; if(!Array.isArray(d.list)) d.list=[];
  var rows=d.list.map(function(x,i){
    var txt=x.type==="day"?((x.label&&x.label!==x.date?x.label+" · ":"")+deDate(x.date)):((x.label?x.label+": ":"")+deDate(x.from,false)+" – "+deDate(x.to));
    return '<div class="kdf-li"><div><b>'+esc(txt)+'</b><span>'+(x.type==="day"?"Einzeltag":"Zeitraum")+'</span></div><button type="button" class="btn icon" data-act="kdfCdDel:'+esc(r.slug)+'~'+i+'" aria-label="Entfernen">'+F.svg("trash")+'</button></div>';
  }).join("");
  var add='<div class="kdf-add">'+ui.seg("kdfCdType:"+r.slug,d.type,[["day","Einzeltag"],["range","Zeitraum"]])+'<div class="kdf-g3">'+
    (d.type==="day"?fld(fk,"Datum","date",{type:"date"})+fld(fk,"Bezeichnung (optional)","label",{ph:"z. B. Nationalfeiertag"}):
      fld(fk,"Von","from",{type:"date"})+fld(fk,"Bis","to",{type:"date"})+fld(fk,"Bezeichnung (optional)","label",{ph:"z. B. Urlaub"}))+
    '</div><button type="button" class="btn" data-act="kdfCdAdd:'+esc(r.slug)+'">'+F.svg("plus")+'Hinzufügen</button></div>';
  var body='<div data-kdfd="'+esc(fk)+'"><p class="muted kdf-p">Bestimmte Tage oder Zeiträume als geschlossen markieren – der Betrieb geht dann auch zu den normalen Öffnungszeiten nicht online.</p>'+
    '<div class="kdf-list">'+(rows||'<p class="muted kdf-p"><i>Keine Sperrtage eingetragen</i></p>')+'</div>'+add+
    '<div class="kdf-foot">'+dirtyTag(fk)+'<button type="button" class="btn primary" data-act="kdfCdSave:'+esc(r.slug)+'">Sperrtage speichern</button></div></div>';
  return ui.card("Sperrtage & Urlaub","",body);
}
F.action("kdfCdType",function(arg){ var x=String(arg).split(":"), slug=x[0], t=x[1], d=D["cd:"+slug]; if(d){ d.type=t; } F.render(); });
F.action("kdfCdAdd",function(slug){ var d=D["cd:"+slug]; if(!d) return;
  if(d.type==="day"&&!d.date) return F.toast("Bitte ein Datum wählen",true);
  if(d.type==="range"&&(!d.from||!d.to)) return F.toast("Bitte Von und Bis wählen",true);
  if(d.type==="range"&&d.from>d.to) return F.toast("„Von“ muss vor „Bis“ liegen",true);
  d.list.push(d.type==="day"?{type:"day",date:d.date,label:d.label||d.date}:{type:"range",from:d.from,to:d.to,label:d.label||(d.from+" – "+d.to)});
  d.date=d.from=d.to=d.label=""; d.__dirty=true; F.render(); });
F.action("kdfCdDel",function(arg){ var x=String(arg).split("~"), d=D["cd:"+x[0]]; if(!d) return; d.list.splice(+x[1],1); d.__dirty=true; F.render(); });
F.action("kdfCdSave",function(slug){ var d=D["cd:"+slug]; if(!d) return; patch(slug,{closedDays:JSON.stringify(d.list)},"Sperrtage gespeichert",function(){ delete D["cd:"+slug]; }); });

var QA={pickup:"Abholung",delivery:"Lieferung",pausePickup:"Pause Abholung",pauseDelivery:"Pause Lieferung"};
function hoursCard(r,data){
  var fk="oh:"+r.slug;
  if(!D[fk]) D[fk]={h:initHours(data),qArea:"pickup",qBound:"From",qTime:""};
  var d=D[fk], tin=function(i,k,dis){ return '<input class="f kdf-t" type="time" name="h__'+i+'__'+k+'" value="'+esc(d.h[i][k]||"")+'"'+(dis?' disabled':'')+'>'; };
  var rows=d.h.map(function(x,i){ var dis=!x.open;
    return '<tr class="'+(dis?'kdf-off':'')+'"><td data-l="Tag"><label class="kdf-day"><input type="checkbox" name="h__'+i+'__open"'+(x.open?' checked':'')+' data-kdfrr><b>'+esc(x.day)+'</b></label></td>'+
      '<td data-l="Abholung">'+tin(i,"pickupFrom",dis)+'<span>–</span>'+tin(i,"pickupUntil",dis)+'</td>'+
      '<td data-l="Pause Abholung">'+tin(i,"pausePickupFrom",dis)+'<span>–</span>'+tin(i,"pausePickupUntil",dis)+'</td>'+
      '<td data-l="Lieferung">'+tin(i,"deliveryFrom",dis)+'<span>–</span>'+tin(i,"deliveryUntil",dis)+'</td>'+
      '<td data-l="Pause Lieferung">'+tin(i,"pauseDeliveryFrom",dis)+'<span>–</span>'+tin(i,"pauseDeliveryUntil",dis)+'</td></tr>'; }).join("");
  var quick='<div class="kdf-quick"><b>'+F.svg("zap")+'Schnell setzen – eine Zeit für mehrere Tage</b><div class="kdf-qrow">'+
    ui.fld("Bereich","qArea",d.qArea,{type:"select",opts:[["pickup","Abholung"],["delivery","Lieferung"],["pausePickup","Pause Abholung"],["pauseDelivery","Pause Lieferung"]]})+
    ui.fld("Feld","qBound",d.qBound,{type:"select",opts:[["From","von"],["Until","bis"]]})+
    ui.fld("Zeit","qTime",d.qTime,{type:"time"})+
    '<button type="button" class="btn primary" data-act="kdfQuick:'+esc(r.slug)+'">'+F.svg("history")+'Tage wählen</button></div>'+
    '<span class="kdx-hint">Die Zeit wird für alle gewählten Tage übernommen und sofort gespeichert. Andere Zeiten bleiben, wie sie sind.</span></div>';
  var body='<div data-kdfd="'+esc(fk)+'"><p class="muted kdf-p">Steuert, wann bestellt werden kann. Pausen sind optional (leer lassen = keine Pause).</p>'+quick+
    '<div class="scroll"><table class="pl-tbl kdf-oh"><thead><tr><th>Tag</th><th>Abholung</th><th>Pause Abholung</th><th>Lieferung</th><th>Pause Lieferung</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<div class="kdf-foot">'+dirtyTag(fk)+'<button type="button" class="btn primary" data-act="kdfHoursSave:'+esc(r.slug)+'">Öffnungszeiten speichern</button></div></div>';
  return ui.card("Öffnungszeiten","",body);
}
F.action("kdfHoursSave",function(slug){ var d=D["oh:"+slug]; if(!d) return; patch(slug,{openingHours:JSON.stringify(hoursObj(d.h))},"Öffnungszeiten gespeichert",function(){ delete D["oh:"+slug]; }); });
F.action("kdfQuick",function(slug){ var d=D["oh:"+slug]; if(!d) return; if(!d.qTime) return F.toast("Bitte zuerst eine Zeit eingeben",true);
  ui.formModal("Tage wählen",'<input type="hidden" name="slug" value="'+esc(slug)+'"><p>'+esc(QA[d.qArea])+' '+(d.qBound==="From"?"von":"bis")+' → <b>'+esc(d.qTime)+'</b> für diese Tage:</p>'+
    '<label class="kdx-check kdf-all"><input type="checkbox" id="kdfQAll"><span><b>Alle Tage</b></span></label><div class="kdf-days">'+
    DAYS.map(function(x){ return '<label class="kdx-check"><input type="checkbox" name="qd" value="'+esc(x)+'"><span>'+esc(x)+'</span></label>'; }).join("")+'</div>',"kdfQuick",{ok:"Übernehmen & speichern"}); });
F.listen("change","#kdfQAll",function(el){ var f=el.form; [].forEach.call(f.querySelectorAll('input[name="qd"]'),function(c){ c.checked=el.checked; }); });
F.form("kdfQuick",function(f){ var slug=f.elements.slug.value, d=D["oh:"+slug]; if(!d) return;
  var days=[].filter.call(f.querySelectorAll('input[name="qd"]'),function(c){ return c.checked; }).map(function(c){ return c.value; });
  if(!days.length) return F.toast("Bitte mindestens einen Tag wählen",true);
  var field=d.qArea+d.qBound; d.h.forEach(function(x){ if(days.indexOf(x.day)>-1) x[field]=d.qTime; });
  F.closeModal(); F.render();
  patch(slug,{openingHours:JSON.stringify(hoursObj(d.h))},"Für "+days.length+(days.length===1?" Tag":" Tage")+" übernommen",function(){ delete D["oh:"+slug]; }); });

F.action("kdfDiscard",function(fk){ delete D[fk]; F.render(); });

function vLokal(ctx){
  var r=ctx.r, w=ui.wait(settings(r.slug),setKey(r.slug)); if(!w[1]) return w[0];
  var data=w[1];
  return '<div class="kdf-cols">'+onlineCard(r,data)+stammCard(r,data)+bilderCard(r,data)+closedCard(r,data)+'</div>'+hoursCard(r,data);
}
var tLokal={id:"b-lokal",scope:"betrieb",hint:"Stammdaten, Bilder, Sperrtage und Öffnungszeiten",icon:"home",order:120,render:vLokal};
try{ Object.defineProperty(tLokal,"label",{get:function(){ return KD.isShop()?"Laden & Zeiten":"Restaurant & Zeiten"; },enumerable:true}); }catch(e){ tLokal.label="Betrieb & Zeiten"; }
KD.tab(tLokal);

/* =====================================================================
   2) Lieferzonen  (AdminDeliveryZones.tsx + Übersicht Entfernungsstufen)
   ===================================================================== */
function zonesKey(slug){ return "kdf:zo:"+slug; }
function vZonen(ctx){
  var r=ctx.r, slug=r.slug;
  var zw=ui.wait(KD.get(zonesKey(slug),"admin/delivery-zones?slug="+enc(slug)),zonesKey(slug)); if(!zw[1]) return zw[0];
  var zones=Array.isArray(zw[1])?zw[1]:(zw[1].zones||[]), st=settings(slug), sd=st&&!st.__err?st:null;
  var umk=zones.find(function(z){ return z.name==="UMKREIS"; }), km=umk?+umk.deliveryFee||0:0, plz=zones.filter(function(z){ return z.name!=="UMKREIS"; });
  var out="";
  if(sd&&sd.hasDeliveryPolygon) out+='<div class="kdf-note warn">'+F.svg("pin")+'<div><b>Liefergebiet ist auf der Karte festgelegt</b><span>Für diesen Betrieb wurde ein Gebiet mit Pins gezeichnet (Plattform → Liefergebiet). Die PLZ-Zonen und der Umkreis unten werden dadurch nicht verwendet. Der Betrieb selbst kann hier nichts ändern, du als Global-Admin schon.</span></div></div>';
  var fk="zo:"+slug; if(!D[fk]) D[fk]={postalCode:"",name:"",deliveryFee:"0",km:""};
  var mode=km>0?
    '<p class="kdf-p">Aktiv: <b>Umkreis '+esc(String(km).replace(".",","))+' km</b> vom Lokal. Die PLZ-Zonen sind währenddessen ausgeschaltet (bleiben aber gespeichert).</p>'+
      '<div class="kdf-qrow">'+fld(fk,"Neuer Umkreis (km)","km",{ph:String(km),type:"text"})+'<button type="button" class="btn primary" data-act="kdfUmk:'+esc(slug)+'">Aktualisieren</button><button type="button" class="btn" data-act="kdfUmkOff:'+esc(slug)+'">Auf PLZ-Zonen umstellen</button></div>':
    '<p class="kdf-p">Aktuell: <b>PLZ-Zonen</b> (unten). Alternativ im Umkreis um das Lokal liefern:</p>'+
      '<div class="kdf-qrow">'+fld(fk,"Umkreis (km)","km",{ph:"z. B. 5"})+'<button type="button" class="btn primary" data-act="kdfUmk:'+esc(slug)+'">Umkreis aktivieren</button></div>';
  out+=ui.card("Liefergebiet-Modus","",'<div data-kdfd="'+esc(fk)+'">'+mode+'</div>');
  var list=plz.length?plz.map(function(z){ var fee=+z.deliveryFee||0;
      return '<div class="kdf-li"><div><b>'+esc(z.name)+'</b><span>PLZ '+esc(z.postalCode)+' · '+(fee>0?F.eur(fee)+" Liefergebühr":"kostenlose Lieferung")+(z.isActive===false?" · inaktiv":"")+'</span></div><button type="button" class="btn icon" data-act="kdfZoDel:'+esc(z.id)+'~'+esc(slug)+'" aria-label="Zone löschen">'+F.svg("trash")+'</button></div>'; }).join(""):
    F.nk.empty("pin","Keine PLZ-Zonen","Lege unten die erste Zone an.");
  var plzIn=String(v(fk,"postalCode","")).trim(), unknown=plzIn.length===4&&!PLZ_MAP[plzIn];
  var add='<form data-form="kdfZoAdd" data-slug="'+esc(slug)+'" data-kdfd="'+esc(fk)+'" class="kdf-add"><div class="kdf-g3">'+
    fld(fk,"PLZ","postalCode",{ph:"6793"})+fld(fk,"Ortsname"+(unknown?" (bitte selbst eingeben)":""),"name",{ph:"wird automatisch befüllt …"})+fld(fk,"Liefergebühr €","deliveryFee",{type:"number",step:"0.5",min:0})+
    '</div><button class="btn primary">'+F.svg("plus")+'Zone speichern</button></form>';
  out+=ui.card("PLZ-Zonen",'<span class="muted">'+plz.length+(plz.length===1?" Zone":" Zonen")+'</span>','<div class="kdf-list">'+list+'</div>'+add);
  /* Entfernungsstufen (werden unter Einstellungen gepflegt) */
  if(sd){ var tiers=Array.isArray(sd.deliveryTiers)?sd.deliveryTiers:[];
    var tb=tiers.length?ui.table(["Bereich",">Mindestbestellwert",">Liefergebühr"],tiers.map(function(t,i){ var from=i===0?0:tiers[i-1].upToKm; return '<tr>'+ui.td("Bereich",esc(String(from).replace(".",",")+"–"+String(t.upToKm).replace(".",",")+" km"))+ui.td("Mindestbestellwert",ui.money(t.minOrder),true)+ui.td("Liefergebühr",ui.money(t.fee),true)+'</tr>'; })):
      '<p class="muted kdf-p">Aus – es gelten Liefergebühr und Mindestbestellwert aus den Einstellungen.</p>';
    out+=ui.card("Liefergebühr nach Entfernung",'<button type="button" class="btn" data-act="kdtab:b-einst">'+F.svg("edit")+'Bearbeiten</button>',tb+(tiers.length?'<p class="muted kdf-p">Weiter als die letzte Stufe wird nicht geliefert. Liefergebiet/PLZ-Zonen gelten zusätzlich.</p>':''),{sub:"Luftlinie zwischen Lokal und Lieferadresse"});
  }
  return out;
}
F.form("kdfZoAdd",function(f){ var slug=f.getAttribute("data-slug"), fk="zo:"+slug, d=D[fk]; if(!d) return;
  var plz=String(d.postalCode||"").trim(), name=String(d.name||"").trim();
  if(!plz||!name) return F.toast("PLZ und Ortsname angeben",true);
  KD.run(KD.api("admin/delivery-zones?slug="+enc(slug),{body:{name:name,postalCode:plz,deliveryFee:n(d.deliveryFee),isActive:true}}),"Zone „"+name+"“ angelegt",{drop:zonesKey(slug)}).then(function(){ delete D[fk]; F.render(); }); });
F.action("kdfZoDel",function(arg){ var x=String(arg).split("~"); F.confirm("Diese Lieferzone löschen?","Löschen",function(){
  KD.run(KD.api("admin/delivery-zones",{method:"DELETE",body:{id:x[0]}}),"Zone gelöscht",{drop:zonesKey(x[1])}); },true); });
function zonesOf(slug){ var z=KD.cache[zonesKey(slug)]; z=z&&z.data; return Array.isArray(z)?z:((z&&z.zones)||[]); }
F.action("kdfUmk",function(slug){ var d=D["zo:"+slug]||{}, km=n(d.km); if(km<=0) return F.toast("Bitte km eingeben",true);
  var umk=zonesOf(slug).find(function(z){ return z.name==="UMKREIS"; });
  var p=umk?KD.api("admin/delivery-zones",{method:"DELETE",body:{id:umk.id}}):Promise.resolve({ok:true});
  KD.run(p.then(function(j){ var e=KD.err(j); if(e) return j; return KD.api("admin/delivery-zones?slug="+enc(slug),{body:{name:"UMKREIS",postalCode:"0",deliveryFee:km,isActive:true}}); }),"Umkreis "+String(km).replace(".",",")+" km aktiv",{drop:zonesKey(slug)}).then(function(){ if(D["zo:"+slug]) D["zo:"+slug].km=""; }); });
F.action("kdfUmkOff",function(slug){ var umk=zonesOf(slug).find(function(z){ return z.name==="UMKREIS"; }); if(!umk) return;
  F.confirm("Umkreis ausschalten und wieder nach PLZ-Zonen liefern?","Umstellen",function(){ KD.run(KD.api("admin/delivery-zones",{method:"DELETE",body:{id:umk.id}}),"Wieder PLZ-Zonen",{drop:zonesKey(slug)}); }); });
KD.tab({id:"b-zonen",scope:"betrieb",label:"Lieferzonen",hint:"Wohin geliefert wird: PLZ, Umkreis, Entfernungsstufen",icon:"truck",order:121,restOnly:false,render:vZonen});

/* =====================================================================
   3) Team  (AdminUsers.tsx, Global-Admin-Sicht)
   ===================================================================== */
function usKey(slug){ return "kdf:us:"+slug; }
function tst(slug){ if(!T[slug]) T[slug]={ch:{},view:"staff",q:"",max:60}; return T[slug]; }
function gv(slug,u,f){ var c=tst(slug).ch[u.id]; if(c&&f in c) return c[f]; return !!u[f]; }
function vTeam(ctx){
  var r=ctx.r, slug=r.slug, s=tst(slug);
  var w=ui.wait(KD.get(usKey(slug),"admin/users?restaurantSlug="+enc(slug)+"&global=true"),usKey(slug)); if(!w[1]) return w[0];
  var users=Array.isArray(w[1])?w[1]:[];
  var staff=users.filter(function(u){ return u.restaurantIsChef||u.restaurantIsAdmin||u.isAdmin||u.isChef; });
  var cust=users.filter(function(u){ return !u.restaurantIsChef&&!u.restaurantIsAdmin&&!u.isAdmin&&!u.isChef; }).sort(function(a,b){ return (Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0); });
  var list=s.view==="staff"?staff:cust, q=s.q.toLowerCase();
  if(q) list=list.filter(function(u){ return ((u.name||"")+" "+(u.email||"")).toLowerCase().indexOf(q)>-1; });
  var nCh=Object.keys(s.ch).length, more=list.length>s.max;
  var head=(nCh?'<div class="kdf-note info">'+F.svg("alertCircle")+'<div><b>'+nCh+(nCh===1?" Änderung":" Änderungen")+' noch nicht gespeichert</b></div><span class="row"><button type="button" class="btn" data-act="kdfUsReset:'+esc(slug)+'">Verwerfen</button><button type="button" class="btn primary" data-act="kdfUsSave:'+esc(slug)+'">Alle speichern</button></span></div>':'')+
    '<div class="kdx-tools">'+ui.seg("kdfUsView:"+slug,s.view,[["staff","Mit Rechten",staff.length],["all","Kunden ohne Rechte",cust.length]])+ui.search("kdfUsQ",s.q,"Name oder E-Mail …")+
    '<button type="button" class="btn primary" data-act="kdfUsNew:'+esc(slug)+'">'+F.svg("plus")+'Benutzer anlegen</button></div>'+
    '<p class="muted kdf-p">'+(s.view==="staff"?"<b>Global</b>-Rechte gelten für alle Betriebe, <b>Betriebs</b>-Rechte nur für „"+esc(r.name)+"“. Koch = Küchenansicht, Admin = Verwaltung.":"Registrierte Kunden ohne Rechte – hier kannst du ihnen Rechte für „"+esc(r.name)+"“ geben.")+'</p>';
  var rows=list.slice(0,s.max).map(function(u){
    var b=function(f,on,lab,tone){ return '<button type="button" class="kdf-role'+(on?' on '+tone:'')+'" data-act="kdfUsT:'+esc(slug)+'~'+esc(u.id)+'~'+f+'" aria-pressed="'+on+'">'+esc(lab)+'</button>'; };
    var gA=gv(slug,u,"isAdmin"), gC=gv(slug,u,"isChef"), rA=gv(slug,u,"restaurantIsAdmin"), rC=gv(slug,u,"restaurantIsChef");
    return '<div class="kdf-user'+(s.ch[u.id]?' ch':'')+'"><div class="kdf-uinfo"><b>'+esc(u.name||"—")+'</b><span>'+esc(u.email||"")+(u.createdAt?' · seit '+esc(ui.date(u.createdAt)):'')+'</span>'+
      (s.ch[u.id]?F.nk.pill("Nicht gespeichert","warn",true):'')+'</div>'+
      '<div class="kdf-roles"><span>Global</span>'+b("isChef",gC,"Koch","ok")+b("isAdmin",gA,"Admin","acc")+'</div>'+
      '<div class="kdf-roles"><span>Betrieb</span>'+b("restaurantIsChef",rC,"Koch","info")+b("restaurantIsAdmin",rA,"Admin","warn")+'</div>'+
      '<button type="button" class="btn icon" data-act="kdfUsPw:'+esc(u.id)+'" title="Passwort setzen" aria-label="Passwort setzen">'+F.svg("key")+'</button></div>'; }).join("");
  var body=list.length?'<div class="kdf-users">'+rows+'</div>'+(more?'<p class="kdf-more"><button type="button" class="btn" data-act="kdfUsMore:'+esc(slug)+'">Weitere anzeigen ('+(list.length-s.max)+')</button></p>':''):
    F.nk.empty("user",s.view==="all"?"Keine Kunden ohne Rechte":"Noch niemand mit Rechten",q?"Keine Treffer für „"+esc(s.q)+"“":"");
  return ui.card("Team & Zugänge","",head+body);
}
F.listen("input","#kdfUsQ",function(el){ var r=KD.cur(); if(!r) return; tst(r.slug).q=el.value; tst(r.slug).max=60; clearTimeout(T._qt); T._qt=setTimeout(F.render,200); });
F.action("kdfUsView",function(arg){ var x=String(arg).split(":"); var s=tst(x[0]); s.view=x[1]; s.max=60; F.render(); });
F.action("kdfUsMore",function(slug){ tst(slug).max+=100; F.render(); });
F.action("kdfUsT",function(arg){ var x=String(arg).split("~"), slug=x[0], id=x[1], f=x[2], s=tst(slug);
  var users=(KD.cache[usKey(slug)]||{}).data||[], u=Array.isArray(users)?users.find(function(y){ return y.id===id; }):null; if(!u) return;
  var c=s.ch[id]||{}; c[f]=!gv(slug,u,f);
  Object.keys(c).forEach(function(k){ if(c[k]===!!u[k]) delete c[k]; });
  if(Object.keys(c).length) s.ch[id]=c; else delete s.ch[id];
  F.render(); });
F.action("kdfUsReset",function(slug){ tst(slug).ch={}; F.render(); });
F.action("kdfUsSave",function(slug){ var s=tst(slug), users=(KD.cache[usKey(slug)]||{}).data||[];
  var grant=Object.keys(s.ch).filter(function(id){ return s.ch[id].isAdmin===true; }).map(function(id){ var u=users.find(function(y){ return y.id===id; }); return u?(u.name||u.email):id; });
  var go=function(){
    var ids=Object.keys(s.ch), fails=0;
    var seq=ids.reduce(function(p,id){ return p.then(function(){ var ch=s.ch[id], u=users.find(function(y){ return y.id===id; })||{}, body={id:id};
      if("isChef" in ch||"isAdmin" in ch){ body.isChef=ch.isChef; body.isAdmin=ch.isAdmin; }
      if("restaurantIsChef" in ch||"restaurantIsAdmin" in ch){ body.restaurantSlug=slug; body.restaurantIsChef="restaurantIsChef" in ch?ch.restaurantIsChef:!!u.restaurantIsChef; body.restaurantIsAdmin="restaurantIsAdmin" in ch?ch.restaurantIsAdmin:!!u.restaurantIsAdmin; }
      return KD.api("admin/users",{method:"PATCH",body:body}).then(function(j){ if(KD.err(j)) fails++; else delete s.ch[id]; },function(){ fails++; }); }); },Promise.resolve());
    seq.then(function(){ KD.drop(usKey(slug)); F.toast(fails?fails+" Änderung(en) fehlgeschlagen":"Rechte gespeichert",!!fails); F.render(); });
  };
  if(grant.length) F.confirm("Global-Admin-Rechte vergeben an: "+grant.join(", ")+"? Damit hat die Person vollen Zugriff auf ganz kochdu.","Speichern",go); else go(); });
F.action("kdfUsNew",function(slug){ var r=KD.cur(); ui.formModal("Neuen Benutzer anlegen",'<div class="grid2">'+ui.fld("Name","name","",{ph:"Max Mustermann",auto:true})+ui.fld("E-Mail","email","",{type:"email",ph:"max@example.com"})+'</div>'+
    ui.fld("Passwort (optional)","pw","",{ph:"leer lassen = Einladung per E-Mail",hint:"Mit Passwort ist das Konto sofort nutzbar und es geht keine E-Mail raus. Ohne Passwort bekommt die Person einen Link zum Passwort-Setzen (7 Tage gültig)."})+
    '<p class="muted"><b>Rechte für „'+esc(r?r.name:slug)+'“</b></p>'+ui.fld("Koch (Küchenansicht)","rChef",true,{type:"check"})+ui.fld("Admin (Verwaltung dieses Betriebs)","rAdmin",false,{type:"check"})+
    '<input type="hidden" name="slug" value="'+esc(slug)+'">',"kdfUsNew",{ok:"Anlegen"});
  var i=document.querySelector('form[data-form="kdfUsNew"] input[name="pw"]'); if(i) i.setAttribute("autocomplete","new-password"); });
F.form("kdfUsNew",function(f){ var name=ui.fv(f,"name"), email=ui.fv(f,"email"), slug=ui.fv(f,"slug"), pw=f.elements.pw?f.elements.pw.value:"", rC=!!(f.elements.rChef&&f.elements.rChef.checked), rA=!!(f.elements.rAdmin&&f.elements.rAdmin.checked);
  if(!name||!email) return F.toast("Name und E-Mail angeben",true); if(pw&&pw.length<8) return F.toast("Passwort: mindestens 8 Zeichen",true);
  F.closeModal(); KD.run(KD.api("admin/users/create",{body:{name:name,email:email,password:pw||undefined,restaurantSlug:slug,restaurantIsChef:rC,restaurantIsAdmin:rA}}),pw?"Benutzer angelegt – Login sofort möglich":"Eingeladen – Mail mit Passwort-Link ist unterwegs",{drop:usKey(slug)}).then(function(){ var s=tst(slug); s.view=(rC||rA)?"staff":"all"; s.q=email; F.render(); }); });
F.action("kdfUsPw",function(id){ var r=KD.cur(), users=r?((KD.cache[usKey(r.slug)]||{}).data||[]):[], u=(Array.isArray(users)?users:[]).find(function(y){ return y.id===id; })||{};
  ui.formModal("Passwort setzen – "+esc(u.name||u.email||""),'<input type="hidden" name="id" value="'+esc(id)+'">'+ui.fld("Neues Passwort (mind. 8 Zeichen)","pw","",{type:"password",auto:true})+'<p class="muted">'+esc(u.email||"")+' · Alle Sitzungen dieses Kontos werden abgemeldet. Gib das Passwort der Person auf sicherem Weg weiter.</p>',"kdfUsPw",{ok:"Passwort setzen"}); });
F.form("kdfUsPw",function(f){ var pw=f.elements.pw.value; if(pw.length<8) return F.toast("Mindestens 8 Zeichen",true);
  var id=ui.fv(f,"id"); F.closeModal(); KD.run(KD.api("admin/users/password",{body:{id:id,password:pw}}),"Passwort gesetzt"); });
KD.tab({id:"b-team",scope:"betrieb",label:"Team",hint:"Benutzer, Köche und Admins dieses Betriebs",icon:"user",order:141,render:vTeam});

/* =====================================================================
   4) Einstellungen  (AdminSettings.tsx)
   ===================================================================== */
function validTiers(rows){
  var out=[]; if(rows.length>MAX_TIERS) return {error:"Maximal "+MAX_TIERS+" Entfernungsstufen möglich."};
  for(var i=0;i<rows.length;i++){ var t=rows[i], num=function(x){ return String(x==null?"":x).trim()===""?NaN:Number(String(x).replace(",",".")); };
    var a=num(t.upToKm), b=num(t.minOrder), c=num(t.fee);
    if(![a,b,c].every(function(x){ return isFinite(x)&&x>=0; })) return {error:"Stufe "+(i+1)+": alle Werte müssen Zahlen ≥ 0 sein."};
    if(a<=0) return {error:"Stufe "+(i+1)+": „bis km“ muss größer als 0 sein."};
    if(a>500||b>10000||c>1000) return {error:"Stufe "+(i+1)+": Wert zu groß."};
    if(out.length&&a<=out[out.length-1].upToKm) return {error:"„bis km“ muss von Stufe zu Stufe größer werden."};
    var r2=function(x){ return Math.round(x*100)/100; }; out.push({upToKm:r2(a),minOrder:r2(b),fee:r2(c)}); }
  return {tiers:out};
}
function initSet(data){
  var st=data.settings||{}, shop=shopOf(data), pt=st.pickupTimeMinutes!=null?st.pickupTimeMinutes:20, dt=st.deliveryTimeMinutes!=null?st.deliveryTimeMinutes:45;
  var tags=String(data.foodTags||"").split(",").map(function(t){ return t.trim(); }).filter(Boolean);
  return { productSort:String(data.productSort||"name"), orderEmail:String(data.orderEmail||""), orderMode:data.orderMode||"BOTH",
    pickupTime:String(shop?Math.round(+pt/1440):pt), deliveryTime:String(shop?Math.round(+dt/1440):dt),
    pickupFeePct:String(data.pickupFeePct!=null?data.pickupFeePct:6), serviceFeeMaxEur:String(data.serviceFeeMaxEur!=null?data.serviceFeeMaxEur:0),
    deliveryFeePct:String(data.deliveryFeePct!=null?data.deliveryFeePct:8), minOrderValue:String(st.minOrderValue!=null?st.minOrderValue:15),
    minOrderDeliveryOnly:data.minOrderDeliveryOnly===true, preorderEnabled:data.preorderEnabled===true, maxOpenOrders:String(data.maxOpenOrders||0),
    phoneOrderOnly:data.phoneOrderOnly===true, orderPhone:String(data.orderPhone||""),
    tags:tags, tiers:(Array.isArray(data.deliveryTiers)?data.deliveryTiers:[]).map(function(t){ return {upToKm:String(t.upToKm),minOrder:String(t.minOrder),fee:String(t.fee)}; }),
    gew:(parseJSON(data.weightStepsDefault,[])||[]).map(function(g){ return {g:String(g.g||""),sur:String(g.sur||"")}; }),
    ship:(parseJSON(data.shippingOptions,[])||[]).map(function(x){ return {label:String(x.label||""),kind:String(x.kind||"PICKUP"),leadDays:String(x.leadDays||0),price:String(x.price||0)}; }),
    gewRaw:data.weightStepsDefault||"", shipRaw:data.shippingOptions||"", gewT:false, shipT:false, businessType:String(data.businessType||"FOOD"), err:"" };
}
var FELD={preorderEnabled:"Vorbestellung",orderMode:"Bestellmodus",isOnline:"Online-Status",deliveryPaused:"Lieferung pausiert",productSort:"Reihenfolge der Artikel",orderEmail:"Bestell-Mail",pickupFeePct:"Servicegebühr (%)",deliveryFeePct:"Liefergebühr",maxOpenOrders:"Max. offene Bestellungen",openingHours:"Öffnungszeiten",closedDays:"Sperrtage",businessType:"Betriebsart",deliveryTiers:"Liefergebühr nach Entfernung"};
function kurz(x){ var s=String(x==null?"":x); if(!s) return "(leer)";
  if(s.indexOf('[{"upToKm"')===0){ var t=parseJSON(s,null); if(t) return t.map(function(y){ return "bis "+y.upToKm+" km: ab € "+y.minOrder+" · € "+y.fee; }).join(" | "); }
  var m={PICKUP:"Nur Abholung",DELIVERY:"Nur Lieferung",BOTH:"Abholung & Lieferung","true":"an","false":"aus",price:"Nach Preis",name:"Alphabetisch",SHOP:"Laden",FOOD:"Restaurant"};
  if(m[s]) return m[s]; return s.length>70?s.slice(0,70)+"…":s; }

function vEinst(ctx){
  var r=ctx.r, slug=r.slug, w=ui.wait(settings(slug),setKey(slug)); if(!w[1]) return w[0];
  var data=w[1], shop=shopOf(data), fk="se:"+slug;
  if(!D[fk]) D[fk]=initSet(data);
  var d=D[fk], pick=d.orderMode==="BOTH"||d.orderMode==="PICKUP", del=d.orderMode==="BOTH"||d.orderMode==="DELIVERY", S1=esc(slug);
  var out='<div data-kdfd="'+esc(fk)+'" class="kdf-set">';
  /* Bestellung */
  var modeBtns='<div class="kdf-modes">'+MODES.map(function(m){ return '<button type="button" class="kdx-tile'+(d.orderMode===m[0]?' kdf-on2':'')+'" data-act="kdfMode:'+S1+'~'+m[0]+'"><b>'+F.svg(m[0]==="PICKUP"?"user":"truck")+esc(m[1])+'</b></button>'; }).join("")+'</div>';
  var b1='<p class="muted kdf-p">Welche Bestellarten sind verfügbar?</p>'+modeBtns+'<div class="kdf-g2">'+
    fld(fk,"Reihenfolge der Artikel in der Karte","productSort",{type:"select",opts:[["name","Alphabetisch (A–Z)"],["price","Nach Preis (günstigste zuerst)"]]})+
    fld(fk,"Bestell-Mail (hierhin gehen neue Bestellungen)","orderEmail",{type:"email",ph:"bestellungen@betrieb.at"})+'</div>';
  if(shop){
    b1+='<h4 class="kdf-h">Gewichtsstufen-Vorlage (für Artikel mit Kilopreis)</h4>'+d.gew.map(function(g,i){ return '<div class="kdf-row3"><label class="fl">Gramm<input class="f num" type="number" step="50" name="gew__'+i+'__g" value="'+esc(g.g)+'"></label><label class="fl">Aufschlag €<input class="f num" type="number" step="0.10" name="gew__'+i+'__sur" value="'+esc(g.sur)+'"></label><button type="button" class="btn icon" data-act="kdfLDel:'+S1+'~gew~'+i+'" aria-label="Stufe entfernen">'+F.svg("trash")+'</button></div>'; }).join("")+
      '<button type="button" class="btn" data-act="kdfLAdd:'+S1+'~gew">'+F.svg("plus")+'Stufe</button><span class="kdx-hint">Diese Stufen kannst du bei jedem Artikel mit einem Klick übernehmen und dort anpassen.</span>';
    b1+='<h4 class="kdf-h">Versandarten (der Kunde wählt eine davon)</h4>'+d.ship.map(function(x,i){ return '<div class="kdf-row5"><label class="fl">Bezeichnung<input class="f" name="ship__'+i+'__label" value="'+esc(x.label)+'" placeholder="Lieferung in 2 Tagen"></label><label class="fl">Art<select class="f" name="ship__'+i+'__kind"><option value="PICKUP"'+(x.kind==="PICKUP"?" selected":"")+'>Abholung</option><option value="DELIVERY"'+(x.kind==="DELIVERY"?" selected":"")+'>Lieferung</option></select></label><label class="fl">Vorlauf (Tage)<input class="f num" type="number" min="0" name="ship__'+i+'__leadDays" value="'+esc(x.leadDays)+'"></label><label class="fl">Aufpreis €<input class="f num" type="number" min="0" step="0.5" name="ship__'+i+'__price" value="'+esc(x.price)+'"></label><button type="button" class="btn icon" data-act="kdfLDel:'+S1+'~ship~'+i+'" aria-label="Versandart entfernen">'+F.svg("trash")+'</button></div>'; }).join("")+
      '<button type="button" class="btn" data-act="kdfLAdd:'+S1+'~ship">'+F.svg("plus")+'Versandart</button><span class="kdx-hint">Ohne Eintrag gelten die Zeiten unten.</span>';
  }
  out+=ui.card("Bestellung","",b1);
  /* Zeiten & Gebühren */
  var b2='<div class="kdf-g2">'+
    (pick?fld(fk,shop?"Abholbereit in (Tagen)":"Abholzeit (Minuten)","pickupTime",{type:"number",min:0})+fld(fk,"Servicegebühr (%)","pickupFeePct",{type:"number",step:"0.1"})+fld(fk,"Servicegebühr max. (€, 0 = kein Limit)","serviceFeeMaxEur",{type:"number",step:"0.01",min:0}):"")+
    (del?fld(fk,shop?"Lieferung in (Tagen)":"Lieferzeit (Minuten)","deliveryTime",{type:"number",min:0})+fld(fk,"Liefergebühr (€)","deliveryFeePct",{type:"number",step:"0.1",hint:"Gilt, wenn keine Entfernungsstufen/PLZ-Gebühr greifen."}):"")+
    fld(fk,"Mindestbestellwert (€)","minOrderValue",{type:"number",step:"0.5"})+
    '</div>'+ui.fld("Nur für Lieferung (Abholung ohne Mindestbestellwert)","minOrderDeliveryOnly",d.minOrderDeliveryOnly,{type:"check"});
  out+=ui.card("Zeiten & Gebühren","",b2);
  /* Entfernungsstufen */
  if(del){
    var tr=d.tiers.map(function(t,i){ return '<div class="kdf-row4"><label class="fl">Bis km<input class="f num" type="number" step="0.5" min="0" name="tiers__'+i+'__upToKm" value="'+esc(t.upToKm)+'"></label><label class="fl">Mindestbestellwert €<input class="f num" type="number" step="0.5" min="0" name="tiers__'+i+'__minOrder" value="'+esc(t.minOrder)+'"></label><label class="fl">Liefergebühr €<input class="f num" type="number" step="0.1" min="0" name="tiers__'+i+'__fee" value="'+esc(t.fee)+'"></label><button type="button" class="btn icon" data-act="kdfLDel:'+S1+'~tiers~'+i+'" aria-label="Stufe '+(i+1)+' entfernen">'+F.svg("trash")+'</button></div>'; }).join("");
    out+=ui.card("Liefergebühr nach Entfernung",d.tiers.length?F.nk.pill(d.tiers.length+" Stufen","ok"):F.nk.pill("aus",""),
      '<p class="muted kdf-p">Liefergebühr und Mindestbestellwert hängen von der Entfernung (Luftlinie) ab. Es gilt die erste Zeile, deren „bis km“ passt; weiter als die letzte Zeile wird nicht geliefert. Liefergebiet/PLZ-Zonen gelten zusätzlich. <b>Keine Zeilen = aus</b> (dann gelten die Werte oben).</p>'+tr+
      '<button type="button" class="btn" data-act="kdfTierAdd:'+S1+'"'+(d.tiers.length>=MAX_TIERS?' disabled':'')+'>'+F.svg("plus")+'Stufe hinzufügen</button>');
  }
  /* Vorbestellung */
  if(!shop) out+=ui.card("Vorbestellung",d.preorderEnabled?F.nk.pill("an","ok"):F.nk.pill("aus",""),'<p class="muted kdf-p">Gäste können für heute, morgen und übermorgen eine Uhrzeit innerhalb der Öffnungszeiten wählen – auch wenn der Betrieb gerade geschlossen ist.</p><label class="kdx-check"><input type="checkbox" name="preorderEnabled"'+(d.preorderEnabled?' checked':'')+' data-kdfrr><span>Vorbestellung auf Uhrzeit erlauben</span></label>');
  /* Limit */
  out+=ui.card("Maximal gleichzeitige Bestellungen","",'<p class="muted kdf-p">Sind so viele Bestellungen offen (noch nicht abgeschlossen), nimmt der Betrieb vorübergehend keine neuen an – der Gast sieht einen Hinweis. <b>0 = unbegrenzt.</b></p><div class="kdf-narrow">'+fld(fk,"Limit","maxOpenOrders",{type:"number",min:0,step:"1"})+'</div>');
  /* Kategorien */
  var all=ALL_TAGS.concat(d.tags.filter(function(t){ return ALL_TAGS.indexOf(t)<0; }));
  out+=ui.card("Speisekategorien für die Startseite",'<span class="muted">'+d.tags.length+' gewählt</span>',
    '<p class="muted kdf-p">Gewählte Kategorien erscheinen als Filter auf der Startseite und als Tags auf der Karte des Betriebs.</p><div class="kdf-chips">'+
    all.map(function(t){ var on=d.tags.indexOf(t)>-1; return '<button type="button" class="kdf-chip'+(on?' on':'')+'" data-act="kdfTag:'+S1+'~'+esc(t)+'" aria-pressed="'+on+'">'+(on?F.svg("check"):'')+esc(tagName(t))+'</button>'; }).join("")+
    '</div><div class="kdf-qrow"><label class="fl kdf-grow">Eigene Kategorie<input class="f" id="kdfTagIn" data-slug="'+S1+'" placeholder="Eigene Kategorie hinzufügen …"></label><button type="button" class="btn" data-act="kdfTagAdd:'+S1+'">'+F.svg("plus")+'Hinzufügen</button></div>');
  /* Telefon */
  var call="";
  if(d.phoneOrderOnly){ var c=KD.get("kdf:call:"+slug,"call?slug="+enc(slug)); if(c&&!c.__err) call='<div class="kdf-note info">'+F.svg("phone")+'<div><b>Anrufe diesen Monat: '+(+c.anrufe||0)+'</b><span>Klicks auf Anruf-Buttons: '+(+c.klicks||0)+' – gewertet wird erst ab 20 Sekunden.</span></div></div>'; }
  out+=ui.card("Telefonische Bestellung","",'<p class="muted kdf-p">Gäste sehen die Karte, bestellen aber per Anruf.</p><label class="kdx-check"><input type="checkbox" name="phoneOrderOnly"'+(d.phoneOrderOnly?' checked':'')+' data-kdfrr><span>Bestellung nur telefonisch</span></label>'+fld(fk,"Telefonnummer für Bestellungen","orderPhone",{ph:"+43 5556 72247"})+call);
  /* Speichern */
  out+='<div class="kdf-savebar">'+(d.err?'<span class="bad-t" role="alert">'+esc(d.err)+'</span>':dirtyTag(fk))+'<span class="row">'+(d.__dirty?'<button type="button" class="btn" data-act="kdfDiscard:'+esc(fk)+'">Verwerfen</button>':'')+'<button type="button" class="btn primary" data-act="kdfSetSave:'+S1+'">Einstellungen speichern</button></span></div>';
  /* Protokoll */
  var lg=KD.get(setKey(slug)+":log","admin/settings?slug="+enc(slug)+"&log=1"), lw=ui.wait(lg);
  var lb=lw[1]?(Array.isArray(lw[1])&&lw[1].length?'<div class="kdf-list">'+lw[1].map(function(e){ return '<div class="kdf-li kdf-log"><div><b>'+esc(FELD[e.field]||e.field)+'</b><span>'+esc(kurz(e.o))+' → <b>'+esc(kurz(e.n))+'</b></span><span>'+esc(e.u||"unbekannt")+'</span></div><time>'+esc(ui.dt(e.t))+'</time></div>'; }).join("")+'</div>':'<p class="muted kdf-p">Noch keine Änderungen aufgezeichnet.</p>'):lw[0];
  out+=ui.card("Änderungsprotokoll","",lb,{sub:"Wer hat wann welche Einstellung geändert (letzte 60)"});
  return out+'</div>';
}
function sd(slug){ return D["se:"+slug]; }
F.action("kdfMode",function(arg){ var x=String(arg).split("~"), d=sd(x[0]); if(!d) return; d.orderMode=x[1]; d.__dirty=true; F.render(); });
F.action("kdfLAdd",function(arg){ var x=String(arg).split("~"), d=sd(x[0]); if(!d) return;
  if(x[1]==="gew"){ d.gew.push({g:"250",sur:"0"}); d.gewT=true; } else if(x[1]==="ship"){ d.ship.push({label:"",kind:"PICKUP",leadDays:"0",price:"0"}); d.shipT=true; }
  d.__dirty=true; F.render(); });
F.action("kdfLDel",function(arg){ var x=String(arg).split("~"), d=sd(x[0]); if(!d||!d[x[1]]) return; d[x[1]].splice(+x[2],1); if(x[1]==="gew") d.gewT=true; if(x[1]==="ship") d.shipT=true; d.__dirty=true; F.render(); });
F.action("kdfTierAdd",function(slug){ var d=sd(slug); if(!d||d.tiers.length>=MAX_TIERS) return; var last=d.tiers[d.tiers.length-1], lk=last?n(last.upToKm):0;
  d.tiers.push({upToKm:String(lk+3),minOrder:last?last.minOrder:"",fee:last?last.fee:""}); d.__dirty=true; F.render(); });
F.action("kdfTag",function(arg){ var i=String(arg).indexOf("~"), slug=arg.slice(0,i), t=arg.slice(i+1), d=sd(slug); if(!d) return;
  var k=d.tags.indexOf(t); if(k>-1) d.tags.splice(k,1); else d.tags.push(t); d.__dirty=true; F.render(); });
function addTag(slug,val){ var d=sd(slug), t=String(val||"").trim(); if(!d||!t) return; if(d.tags.indexOf(t)<0) d.tags.push(t); d.__dirty=true; var el=document.getElementById("kdfTagIn"); if(el) el.value=""; F.render(); }
F.action("kdfTagAdd",function(slug){ var el=document.getElementById("kdfTagIn"); addTag(slug,el&&el.value); });
F.action("kdfSetSave",function(slug){ var d=sd(slug); if(!d) return; d.err="";
  var rows=d.tiers.filter(function(t){ return [t.upToKm,t.minOrder,t.fee].some(function(x){ return String(x==null?"":x).trim()!==""; }); });
  var tv=validTiers(rows); if(tv.error){ d.err=tv.error; F.render(); return; }
  var shop=String(d.businessType).toUpperCase()==="SHOP";
  var body={ pickupTimeMinutes:shop?Math.max(0,n(d.pickupTime))*1440:n(d.pickupTime), deliveryTimeMinutes:shop?Math.max(0,n(d.deliveryTime))*1440:n(d.deliveryTime),
    minOrderValue:n(d.minOrderValue), minOrderDeliveryOnly:!!d.minOrderDeliveryOnly, preorderEnabled:!!d.preorderEnabled, pickupFeePct:n(d.pickupFeePct), deliveryFeePct:n(d.deliveryFeePct), serviceFeeMaxEur:n(d.serviceFeeMaxEur),
    orderMode:d.orderMode, maxOpenOrders:Math.max(0,Math.floor(n(d.maxOpenOrders))), businessType:d.businessType, orderEmail:d.orderEmail, productSort:d.productSort,
    phoneOrderOnly:!!d.phoneOrderOnly, orderPhone:d.orderPhone, foodTags:d.tags.join(","), deliveryTiers:tv.tiers,
    weightStepsDefault:d.gewT?JSON.stringify(d.gew.map(function(g){ return {g:n(g.g),sur:n(g.sur)}; })):d.gewRaw,
    shippingOptions:d.shipT?JSON.stringify(d.ship.map(function(x){ return {label:x.label,kind:x.kind,leadDays:Math.max(0,n(x.leadDays)),price:Math.max(0,n(x.price))}; })):d.shipRaw };
  /* Listen ohne Klick aufs Plus/Entfernen, aber mit geänderten Werten: trotzdem übernehmen */
  if(!d.gewT&&d.gew.length) body.weightStepsDefault=JSON.stringify(d.gew.map(function(g){ return {g:n(g.g),sur:n(g.sur)}; }));
  if(!d.shipT&&d.ship.length) body.shippingOptions=JSON.stringify(d.ship.map(function(x){ return {label:x.label,kind:x.kind,leadDays:Math.max(0,n(x.leadDays)),price:Math.max(0,n(x.price))}; }));
  patch(slug,body,"Einstellungen gespeichert",function(){ delete D["se:"+slug]; KD.drop("kdf:call:"+slug); }).catch(function(j){ var e=KD.err(j); if(e&&D["se:"+slug]){ D["se:"+slug].err=e; F.render(); } }); });
KD.tab({id:"b-einst",scope:"betrieb",label:"Einstellungen",hint:"Bestellmodus, Zeiten, Gebühren, Kategorien",icon:"sliders",order:142,render:vEinst});

/* Betrieb gewechselt: Team-Suche zurücksetzen ist nicht nötig (je Slug); Entwürfe bleiben je Betrieb erhalten. */

F.css(
  '.kdf-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:16px;align-items:start}'+
  '.kdf-g2{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}.kdf-g3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px 12px}'+
  '.kdf-p{margin:0 0 12px;font-size:13.5px;line-height:1.5}.kdf-h{margin:18px 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--ink-3)}'+
  '.kdf-foot,.kdf-savebar{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:14px}'+
  '.kdf-savebar{position:sticky;bottom:10px;z-index:3;margin:0;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--panel);box-shadow:0 6px 24px rgba(0,0,0,.18);justify-content:space-between}'+
  '.kdf-on{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.kdf-on>div{flex:1;min-width:180px;display:grid;gap:2px}.kdf-on span{font-size:13px;color:var(--ink-3)}'+
  '.kdf-imgs{display:grid;gap:14px}.kdf-imgbox{display:flex;gap:14px;align-items:center;flex-wrap:wrap}.kdf-imgbox>div:last-child{display:grid;gap:4px;justify-items:start}.kdf-imgbox span{font-size:12.5px;color:var(--ink-3)}'+
  '.kdf-logo{width:84px;height:84px;border-radius:16px;overflow:hidden;background:var(--sunk);border:1px solid var(--line);display:grid;place-items:center;flex:none}.kdf-logo svg{width:28px;opacity:.4}'+
  '.kdf-head{width:160px;height:90px;border-radius:12px;overflow:hidden;background:var(--sunk);border:1px solid var(--line);display:grid;place-items:center;flex:none;font-size:12px;color:var(--ink-3)}'+
  '.kdf-logo img,.kdf-head img{width:100%;height:100%;object-fit:cover}.kdf-up{position:relative;overflow:hidden;cursor:pointer;margin-top:4px}.kdf-up input{position:absolute;inset:0;opacity:0;cursor:pointer}'+
  '.kdf-list{display:grid;gap:6px;margin-bottom:12px}.kdf-li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}'+
  '.kdf-li>div{display:grid;gap:2px;min-width:0}.kdf-li span{font-size:12.5px;color:var(--ink-3);word-break:break-word}.kdf-log time{font-size:12px;color:var(--ink-3);white-space:nowrap;align-self:flex-start}'+
  '.kdf-add{display:grid;gap:10px;padding:12px;border:1px dashed var(--line);border-radius:12px;margin-top:6px;justify-items:start}.kdf-add .kdf-g3{width:100%}'+
  '.kdf-quick{display:grid;gap:8px;padding:12px 14px;border:1px dashed var(--line);border-radius:12px;margin-bottom:14px}.kdf-quick>b{display:flex;align-items:center;gap:8px;font-size:13.5px}.kdf-quick>b svg{width:16px;height:16px}'+
  '.kdf-qrow{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}.kdf-qrow .fl{min-width:120px}.kdf-grow{flex:1}'+
  '.kdf-oh td{white-space:nowrap}.kdf-oh td span{margin:0 4px;color:var(--ink-3)}input.f.kdf-t{width:104px;min-width:0;display:inline-block;padding:6px 8px}.kdf-off td:not(:first-child){opacity:.45}'+
  '.kdf-day{display:flex;align-items:center;gap:8px;cursor:pointer}.kdf-days{display:grid;grid-template-columns:1fr 1fr;gap:2px 12px}'+
  '.kdf-note{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--sunk);flex-wrap:wrap;margin-bottom:4px}.kdf-note>svg{width:20px;height:20px;flex:none;margin-top:1px}.kdf-note>div{flex:1;display:grid;gap:3px;min-width:200px}.kdf-note span{font-size:13px;color:var(--ink-3)}'+
  '.kdf-note.warn>svg{color:var(--warn,#d97706)}.kdf-note.info>svg{color:var(--info,#2f62e0)}'+
  '.kdf-users{display:grid;gap:8px}.kdf-user{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:10px 14px;align-items:center;padding:11px 14px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}.kdf-user.ch{border-color:var(--warn,#d97706)}'+
  '.kdf-uinfo{display:grid;gap:2px;min-width:0}.kdf-uinfo span{font-size:12.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis}.kdf-uinfo .nk-pill{justify-self:start}'+
  '.kdf-roles{display:flex;gap:5px;align-items:center}.kdf-roles>span{font-size:11px;color:var(--ink-3);min-width:44px}'+
  '.kdf-role{border:1px solid var(--line);background:var(--panel);color:var(--ink-3);font:600 12px var(--f-body,inherit);padding:5px 10px;border-radius:8px;cursor:pointer}'+
  '.kdf-role.on{color:var(--ground);border-color:transparent}.kdf-role.on.ok{background:var(--ok,#16a34a)}.kdf-role.on.acc{background:var(--glow)}.kdf-role.on.info{background:var(--info,#2f62e0)}.kdf-role.on.warn{background:var(--warn,#d97706)}'+
  '.kdf-more{text-align:center;margin:12px 0 0}'+
  '.kdf-modes{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}.kdf-modes .kdx-tile b{display:flex;align-items:center;gap:8px;font-size:13.5px}.kdf-modes svg{width:17px;height:17px}.kdx-tile.kdf-on2{border-color:var(--glow);box-shadow:inset 0 0 0 1px var(--glow)}'+
  '.kdf-row3,.kdf-row4,.kdf-row5{display:grid;gap:8px;align-items:end;margin-bottom:8px}.kdf-row3{grid-template-columns:1fr 1fr auto}.kdf-row4{grid-template-columns:1fr 1fr 1fr auto}.kdf-row5{grid-template-columns:2fr 1.2fr 1fr 1fr auto}'+
  '.kdf-narrow{max-width:220px}.kdf-chips{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:12px}'+
  '.kdf-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line);background:var(--sunk);color:var(--ink-2,inherit);font:500 13px var(--f-body,inherit);padding:6px 13px;border-radius:99px;cursor:pointer}.kdf-chip svg{width:13px;height:13px}.kdf-chip.on{background:var(--glow);border-color:transparent;color:var(--on-glow);font-weight:700}'+
  '.kdf-set{display:grid;gap:16px}'+
  '@media (max-width:700px){.kdf-g2,.kdf-g3{grid-template-columns:1fr}.kdf-modes{grid-template-columns:1fr}.kdf-user{grid-template-columns:1fr auto}.kdf-user .kdf-roles{grid-column:1/-1}.kdf-row5{grid-template-columns:1fr 1fr}.kdf-row4{grid-template-columns:1fr 1fr}.kdf-days{grid-template-columns:1fr}}'
);
/* Felder einer Reihe beginnen oben auf gleicher Höhe, auch wenn eines einen Hinweis hat. Als Web-App steht „Speichern“ über der unteren Menüleiste. */
F.css('.kdf-g2,.kdf-g3{align-items:start}.kdf-g2>.fl,.kdf-g3>.fl{align-content:start}@media (max-width:900px){html:not(.app-bar) .kdf-savebar{bottom:calc(68px + env(safe-area-inset-bottom,0px))}}');
/* Öffnungszeiten am iPhone: je Tag Abholung, Lieferung und die Pausen mit Beschriftung untereinander statt fünf Spalten – „von“ und „bis“ liegen nie übereinander */
F.css('@media (max-width:900px){:root .kdf-oh,.kdf-oh tbody{display:block}:root .kdf-oh thead{display:none}:root .kdf-oh tr{display:grid;gap:8px 14px;padding:12px 0;border-top:1px solid var(--line);margin:0;background:none;box-shadow:none;border-radius:0}:root .kdf-oh tbody tr:first-child{border-top:0}:root .kdf-oh td{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:4px 0;align-items:center;padding:0;border:0;min-width:0;width:auto;text-align:left}:root .kdf-oh td::before{content:attr(data-l);grid-column:1/-1;font-size:12px;font-weight:600;color:var(--ink-3);text-transform:none;letter-spacing:0}:root .kdf-oh td:first-child{display:block}:root .kdf-oh td:first-child::before{content:none}:root .kdf-oh input.f.kdf-t{width:100%;min-height:42px}:root .kdf-oh .kdf-day{min-height:40px;display:flex;align-items:center;gap:8px}:root .kdf-oh tr{grid-template-columns:repeat(2,minmax(0,1fr))}:root .kdf-oh td:first-child{grid-column:1/-1}:root .kdf-oh td:not(:first-child){grid-column:1/-1}}');
F.duoCss(':root .kdf-oh,.kdf-oh tbody{display:block}:root .kdf-oh thead{display:none}:root .kdf-oh tr{display:grid;gap:8px 14px;padding:12px 0;border-top:1px solid var(--line);margin:0;background:none;box-shadow:none;border-radius:0}:root .kdf-oh tbody tr:first-child{border-top:0}:root .kdf-oh td{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:4px 0;align-items:center;padding:0;border:0;min-width:0;width:auto;text-align:left}:root .kdf-oh td::before{content:attr(data-l);grid-column:1/-1;font-size:12px;font-weight:600;color:var(--ink-3);text-transform:none;letter-spacing:0}:root .kdf-oh td:first-child{display:block}:root .kdf-oh td:first-child::before{content:none}:root .kdf-oh input.f.kdf-t{width:100%;min-height:42px}:root .kdf-oh .kdf-day{min-height:40px;display:flex;align-items:center;gap:8px}:root .kdf-oh tr{grid-template-columns:110px repeat(2,minmax(0,1fr))}:root .kdf-oh td:first-child{grid-row:1/3;align-self:center}');
})();
