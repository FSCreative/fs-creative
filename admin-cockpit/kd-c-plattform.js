/* kochdu im Cockpit – Plattform-Werkzeuge (Simon 14.12.2026, Umzug des Global-Admins von kochdu.at/admin):
   Liefergebiet (Karten-Editor), 10er-Serien, Nutzer & Rechte, Gewinnspiel, Newsletter, Drucker-App.
   Gleiche kochdu-Schnittstellen wie bisher (über /admin/api/kochdu/…, siehe kd-0.js). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, KD=F.KD; if(!KD) return;
var ui=KD.ui;
function eur(n){ return ui.money(+n||0); }

/* =====================================================================
   Liefergebiet – Polygon je Restaurant auf der Karte zeichnen
   (kochdu: app/admin/liefergebiet, /api/admin/delivery-polygon)
   Die Karte lebt in einem eigenen DOM-Knoten, der bei jedem Neuaufbau nur
   wieder eingehängt wird – so geht beim Rendern nichts verloren.
   ===================================================================== */
var G={ slug:"", pts:[], map:null, layer:null, poly:null, el:null, loading:false, ready:false, dirty:false, msg:"", msgBad:false };
var LEAF_JS="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js", LEAF_CSS="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
function leaflet(){
  if(window.L&&window.L.map) return Promise.resolve(window.L);
  if(G._lp) return G._lp;
  G._lp=new Promise(function(ok,no){
    var l=document.createElement("link"); l.rel="stylesheet"; l.href=LEAF_CSS; document.head.appendChild(l);
    var s=document.createElement("script"); s.src=LEAF_JS; s.onload=function(){ ok(window.L); }; s.onerror=function(){ G._lp=null; no(new Error("Karte konnte nicht geladen werden")); }; document.head.appendChild(s);
  });
  return G._lp;
}
function gStat(){ var e=document.getElementById("kdcGebStat"); if(!e) return;
  var n=G.pts.length;
  e.innerHTML=F.nk.pill(n+(n===1?" Punkt":" Punkte"),n>=3?"ok":n?"warn":"")+(G.dirty?" "+F.nk.pill("nicht gespeichert","warn",true):"")+(G.msg?' <span class="'+(G.msgBad?"bad-t":"muted")+'">'+esc(G.msg)+'</span>':''); }
function gMsg(t,bad){ G.msg=t||""; G.msgBad=!!bad; gStat(); }
function gRedraw(){
  var L=window.L; if(!L||!G.layer) return;
  if(G.poly){ G.layer.removeLayer(G.poly); G.poly=null; }
  var ll=G.pts.map(function(p){ return [p.lat,p.lng]; });
  if(ll.length>=2){ G.poly=L.polygon(ll,{color:"#7c4ddb",weight:2,fillOpacity:.15}); G.layer.addLayer(G.poly); }
  gStat();
}
function gAdd(lat,lng,silent){
  var L=window.L; if(!L||!G.layer) return;
  var pt={lat:lat,lng:lng}; G.pts.push(pt);
  var m=L.marker([lat,lng],{draggable:true}).addTo(G.layer);
  m.on("drag",function(e){ var p=e.target.getLatLng(); pt.lat=p.lat; pt.lng=p.lng; G.dirty=true; gRedraw(); });
  pt.m=m; if(!silent){ G.dirty=true; G.msg=""; } gRedraw();
}
function gClear(){ if(G.layer) G.layer.clearLayers(); G.pts=[]; G.poly=null; gStat(); }
function gInit(){
  if(G.map||G.loading) return; G.loading=true;
  G.el=document.createElement("div"); G.el.className="kdc-map"; G.el.id="kdcMapEl";
  leaflet().then(function(L){
    G.loading=false; gMount();
    G.map=L.map(G.el).setView([47.079,9.921],13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"© OpenStreetMap",maxZoom:19}).addTo(G.map);
    G.layer=L.layerGroup().addTo(G.map);
    G.map.on("click",function(e){ if(!G.slug){ gMsg("Zuerst oben ein Restaurant wählen.",true); return; } gAdd(e.latlng.lat,e.latlng.lng); });
    G.ready=true; if(G.slug) gLoad(G.slug,true); setTimeout(function(){ G.map.invalidateSize(); },60);
  }).catch(function(e){ G.loading=false; G.el=null; gMsg(e.message,true); var s=document.getElementById("kdcMapSlot"); if(s) s.innerHTML=ui.error(e.message); });
}
function gMount(){ var s=document.getElementById("kdcMapSlot"); if(!s||!G.el) return; if(G.el.parentNode!==s){ s.innerHTML=""; s.appendChild(G.el); if(G.map) setTimeout(function(){ G.map.invalidateSize(); },30); } gStat(); }
function gLoad(slug,keepMsg){
  var d=KD.cache["c:poly"]&&KD.cache["c:poly"].data, rs=(d&&d.restaurants)||[], r=rs.find(function(x){ return x.slug===slug; });
  G.slug=slug; gClear(); G.dirty=false; if(!keepMsg) G.msg="";
  if(!r||!G.ready){ gStat(); return; }
  var poly=null; try{ poly=r.deliveryPolygon?JSON.parse(r.deliveryPolygon):null; }catch(e){}
  if(Array.isArray(poly)&&poly.length){ poly.forEach(function(p){ gAdd(+p.lat,+p.lng,true); }); try{ G.map.fitBounds(window.L.polygon(poly.map(function(p){ return [p.lat,p.lng]; })).getBounds().pad(.2)); }catch(e){} }
  gStat();
}
function vGebiet(){
  var w=ui.wait(KD.get("c:poly","admin/delivery-polygon"),"c:poly"); if(!w[1]) return w[0];
  var rs=w[1].restaurants||[], mit=rs.filter(function(r){ return !!r.deliveryPolygon; }).length;
  if(!G.slug){ var c=KD.cur(); if(c&&rs.some(function(r){ return r.slug===c.slug; })) G.slug=c.slug; }
  var sel='<select class="f" id="kdcGebSel" aria-label="Restaurant"><option value="">— Restaurant wählen —</option>'+rs.map(function(r){ return '<option value="'+esc(r.slug)+'"'+(r.slug===G.slug?' selected':'')+'>'+esc(r.name)+(r.deliveryPolygon?" ✓":"")+'</option>'; }).join("")+'</select>';
  var tools='<div class="kdx-tools kdc-geb-tools">'+sel+
    '<button type="button" class="btn" data-act="kdcgeb:undo">'+F.svg("history")+'Letzten Punkt weg</button>'+
    '<button type="button" class="btn" data-act="kdcgeb:clear">'+F.svg("trash")+'Alle löschen</button>'+
    '<button type="button" class="btn primary" data-act="kdcgeb:save">Speichern</button><span id="kdcGebStat" class="kdx-row"></span></div>';
  return ui.card("Liefergebiet auf der Karte",'<span class="muted">'+mit+" von "+rs.length+" mit eigenem Gebiet</span>",
    '<p class="muted kdc-p">Restaurant wählen, dann auf die Karte tippen – jeder Klick setzt einen Eckpunkt. Punkte lassen sich verschieben. Leer speichern entfernt das Gebiet; dann gelten wieder die PLZ-Zonen bzw. der Radius.</p>'+
    tools+'<div id="kdcMapSlot" class="kdc-mapslot">'+(G.el?'':ui.loading("Karte lädt …"))+'</div>');
}
function gAfter(){ if(!G.el&&!G.loading) gInit(); gMount(); }
F.listen("change","#kdcGebSel",function(el){
  var go=function(){ gLoad(el.value); }; if(G.dirty&&G.pts.length) F.confirm("Ungespeicherte Änderungen verwerfen?","Verwerfen",go,true); else go(); });
F.action("kdcgeb",function(cmd){
  if(cmd==="undo"){ var p=G.pts.pop(); if(p&&p.m&&G.layer) G.layer.removeLayer(p.m); G.dirty=true; gRedraw(); return; }
  if(cmd==="clear"){ if(!G.pts.length) return; F.confirm("Alle Punkte entfernen? (Erst beim Speichern wirksam.)","Entfernen",function(){ gClear(); G.dirty=true; gStat(); },true); return; }
  if(cmd==="save"){
    if(!G.slug) return gMsg("Bitte Restaurant wählen.",true);
    if(G.pts.length&&G.pts.length<3) return gMsg("Mindestens 3 Punkte – oder alles löschen, um das Gebiet zu entfernen.",true);
    var polygon=G.pts.map(function(p){ return {lat:p.lat,lng:p.lng}; });
    var doit=function(){ gMsg("Speichere …");
      KD.api("admin/delivery-polygon",{method:"POST",body:{slug:G.slug,polygon:polygon}}).then(function(j){ var e=KD.err(j); if(e) return gMsg(e,true);
        var d=KD.cache["c:poly"]&&KD.cache["c:poly"].data; if(d&&d.restaurants) d.restaurants.forEach(function(r){ if(r.slug===G.slug) r.deliveryPolygon=polygon.length?JSON.stringify(polygon):null; });
        G.dirty=false; gMsg(polygon.length?"Gespeichert ("+polygon.length+" Punkte).":"Liefergebiet entfernt."); F.toast(polygon.length?"Liefergebiet gespeichert":"Liefergebiet entfernt"); F.renderSoon(); })
        .catch(function(){ gMsg("Keine Verbindung zum Server",true); }); };
    if(!polygon.length) F.confirm("Liefergebiet dieses Restaurants entfernen? Dann gelten wieder PLZ-Zonen/Radius.","Entfernen",doit,true); else doit();
  }
});

/* =====================================================================
   10er-Serien – jede 10. Bestellung gebührenfrei, Erstattung je Restaurant
   (kochdu: app/admin/serien, /api/admin/streak-report)
   ===================================================================== */
var SR={ open:{} };
function vSerien(){
  var w=ui.wait(KD.get("c:serien","admin/streak-report",120000),"c:serien"); if(!w[1]) return w[0];
  var d=w[1], rs=d.restaurants||[];
  var head=F.nk.kpis([{lbl:"Erlassen gesamt",val:eur(d.grandTotalWaived),sub:"zum Erstatten an die Restaurants"},{lbl:"Gratis-Bestellungen",val:String(+d.freeOrderCount||0)},{lbl:"Restaurants",val:String(rs.length)}]);
  var intro='<p class="muted kdc-p">Jede 10. Bestellung eines Kunden ist gebührenfrei – Service- und Liefergebühr werden erlassen. Hier steht je Restaurant die erlassene Summe zum Erstatten (berechnet aus den aktuellen Gebühren-Einstellungen).</p>';
  if(!rs.length) return ui.card("10er-Serien","",intro+F.nk.empty("star","Noch keine Gratis-Bestellungen","Kein Kunde hat bisher 10 Bestellungen erreicht."));
  return head+ui.card("10er-Serien",'<button type="button" class="btn" data-act="kdre:c:serien">'+F.svg("refresh")+'Aktualisieren</button>',intro+
    '<div class="kdc-acc">'+rs.map(function(r){ var on=!!SR.open[r.slug];
      return '<div class="kdc-acc-i'+(on?' on':'')+'"><button type="button" class="kdc-acc-h" data-act="kdcsr:'+esc(r.slug)+'" aria-expanded="'+on+'"><span><b>'+esc(r.restaurantName)+'</b><em>'+(r.orders||[]).length+' Gratis-Bestellung'+((r.orders||[]).length===1?'':'en')+'</em></span><span class="kdc-acc-v">'+eur(r.totalWaived)+F.svg("chevD")+'</span></button>'+
        (on?'<div class="kdc-acc-b">'+ui.table(["Datum","Best.-Nr.","Kunde","Art",">Bestellwert",">Erlassen"],(r.orders||[]).map(function(o){
          return '<tr>'+ui.td("Datum",ui.date(o.date))+ui.td("Best.-Nr.","#"+esc(o.orderNumber))+ui.td("Kunde",esc(o.customerName||"—"))+ui.td("Art",o.type==="DELIVERY"?"Lieferung":"Abholung")+ui.td("Bestellwert",eur(o.total),true)+ui.td("Erlassen","<b>"+eur(o.waived)+"</b>",true)+'</tr>'; }))+'</div>':'')+'</div>'; }).join("")+'</div>');
}
F.action("kdcsr",function(slug){ SR.open[slug]=!SR.open[slug]; F.render(); });

/* =====================================================================
   Nutzer – alle Konten, globale Rechte, Passwort, löschen
   (kochdu: app/admin/users, /api/admin/users?global=true, /api/admin/users/password)
   ===================================================================== */
var U={ q:"", f:"alle", lim:60, pwId:"" };
try{ var su=F.ls("fsc_kdc_u"); if(su&&su.f) U.f=su.f; }catch(e){}
function uList(){ var d=KD.cache["c:users"]&&KD.cache["c:users"].data; return Array.isArray(d)?d:(d&&d.users)||[]; }
function uById(id){ return uList().find(function(u){ return u.id===id; }); }
function vNutzer(){
  var w=ui.wait(KD.get("c:users","admin/users?global=true",300000),"c:users"); if(!w[1]) return w[0];
  var all=Array.isArray(w[1])?w[1]:(w[1].users||[]);
  var n={alle:all.length,admin:0,koch:0,rechte:0,neu:0}, now=Date.now();
  all.forEach(function(u){ if(u.isAdmin) n.admin++; if(u.isChef) n.koch++; if(u.hasRights) n.rechte++; if(u.createdAt&&now-Date.parse(u.createdAt)<30*864e5) n.neu++; });
  var q=U.q.toLowerCase();
  var list=all.filter(function(u){
    if(U.f==="admin"&&!u.isAdmin) return false; if(U.f==="koch"&&!u.isChef) return false; if(U.f==="rechte"&&!u.hasRights) return false;
    if(U.f==="neu"&&!(u.createdAt&&now-Date.parse(u.createdAt)<30*864e5)) return false;
    return !q||((u.name||"")+" "+(u.email||"")).toLowerCase().indexOf(q)>-1; }).slice().reverse();
  var shown=list.slice(0,U.lim);
  var rows=shown.map(function(u){
    var tags=(u.isAdmin?F.nk.pill("Global-Admin","glow"):"")+(u.isChef?F.nk.pill("Koch","info"):"")+(u.hasRights&&!u.isAdmin&&!u.isChef?F.nk.pill("Restaurant-Rechte",""):"");
    return '<div class="kdc-u"><div class="kdc-u-m"><span class="kdc-av" aria-hidden="true">'+esc(((u.name||u.email||"?").trim()[0]||"?").toUpperCase())+'</span><div class="kdc-u-t"><b>'+esc(u.name||"–")+'</b><span>'+esc(u.email||"")+'</span><em>seit '+ui.date(u.createdAt)+'</em></div><div class="kdc-u-tags">'+tags+'</div></div>'+
      '<div class="kdc-u-a">'+
        ui.sw("kdcu:isAdmin:"+u.id,!!u.isAdmin,"Global-Admin","Vollzugriff auf kochdu")+
        ui.sw("kdcu:isChef:"+u.id,!!u.isChef,"Koch","Küchenzugang")+
        '<button type="button" class="btn" data-act="kdcu:pw:'+esc(u.id)+'">'+F.svg("key")+'Passwort</button>'+
        (u.isAdmin?'<span class="muted kdc-prot" title="Admin-Konten können nicht gelöscht werden">'+F.svg("shield")+'geschützt</span>':'<button type="button" class="btn danger" data-act="kdcu:del:'+esc(u.id)+'">'+F.svg("trash")+'Löschen</button>')+
      '</div></div>'; });
  return F.nk.kpis([{lbl:"Konten",val:String(n.alle),act:"kdcuf:alle"},{lbl:"Neu (30 Tage)",val:String(n.neu),act:"kdcuf:neu",hero:false},{lbl:"Mit Rechten",val:String(n.rechte),act:"kdcuf:rechte",hero:false},{lbl:"Global-Admins",val:String(n.admin),act:"kdcuf:admin",hero:false}])+
    ui.card("Nutzer & Berechtigungen",'<button type="button" class="btn" data-act="kdre:c:users">'+F.svg("refresh")+'</button>',
      '<p class="muted kdc-p">Alle kochdu-Konten. Hier vergibst du globale Rechte (Global-Admin, Koch), setzt Passwörter und löschst Konten – Bestellungen bleiben dabei anonymisiert als Beleg erhalten. Restaurant-Rechte vergibst du beim jeweiligen Betrieb unter „Team“.</p>'+
      '<div class="kdx-tools">'+ui.search("kdcUq",U.q,"Name oder E-Mail …")+ui.seg("kdcuf",U.f,[["alle","Alle",n.alle],["neu","Neu",n.neu],["rechte","Mit Rechten",n.rechte],["koch","Köche",n.koch],["admin","Admins",n.admin]])+'</div>'+
      (rows.length?'<div class="kdc-ul">'+rows.join("")+'</div>':F.nk.empty("user","Keine Treffer",q?"Andere Suche versuchen.":""))+
      (list.length>shown.length?'<div class="kdc-more"><button type="button" class="btn" data-act="kdcumore">Weitere '+Math.min(60,list.length-shown.length)+' von '+(list.length-shown.length)+' anzeigen</button></div>':''));
}
F.listen("input","#kdcUq",function(el){ U.q=el.value; U.lim=60; clearTimeout(U._t); U._t=setTimeout(F.render,180); });
F.action("kdcuf",function(f){ U.f=f; U.lim=60; F.ls("fsc_kdc_u",{f:f}); F.render(); });
F.action("kdcumore",function(){ U.lim+=60; F.render(); });
function uPatch(u,field,val,okText){
  return KD.run(KD.api("admin/users",{method:"PATCH",body:(function(){ var b={id:u.id}; b[field]=val; return b; })()}),okText).then(function(){ u[field]=val; if(val) u.hasRights=true; F.render(); KD.drop("c:users"); });
}
F.action("kdcu",function(arg){
  var x=String(arg).split(":"), cmd=x[0], u=uById(x.slice(1).join(":")); if(!u) return;
  if(cmd==="isAdmin"){ var on=!u.isAdmin;
    F.confirm(on?(u.email+" zum Global-Admin machen? Das Konto bekommt Vollzugriff auf ganz kochdu."):(u.email+" die Global-Admin-Rechte entziehen?"),on?"Zum Admin machen":"Rechte entziehen",function(){ uPatch(u,"isAdmin",on,on?"Global-Admin vergeben":"Admin-Rechte entzogen"); },!on); return; }
  if(cmd==="isChef"){ uPatch(u,"isChef",!u.isChef,!u.isChef?"Koch-Recht vergeben":"Koch-Recht entzogen"); return; }
  if(cmd==="pw"){ U.pwId=u.id; ui.formModal("Passwort für „"+esc(u.name||u.email)+"“",
      '<p class="muted">'+esc(u.email)+'</p>'+ui.fld("Neues Passwort","pw","",{type:"password",ph:"mindestens 8 Zeichen",auto:true,hint:"Das Konto wird danach auf allen Geräten abgemeldet."}),"kdcPw",{ok:"Passwort setzen"});
    var i=document.querySelector('form[data-form="kdcPw"] input[name="pw"]'); if(i) i.setAttribute("autocomplete","new-password"); return; }
  if(cmd==="del"){ if(u.isAdmin) return F.toast("Admin-Konten können nicht gelöscht werden.",true);
    F.confirm("Nutzer "+u.email+" endgültig löschen? Adressen, Rollen und Sitzungen werden entfernt; Bestellungen bleiben anonymisiert erhalten.","Endgültig löschen",function(){
      KD.run(KD.api("admin/users",{method:"DELETE",body:{id:u.id}}),"Nutzer gelöscht",{drop:"c:users"}); },true); return; }
});
F.form("kdcPw",function(f){ var pw=ui.fv(f,"pw"), u=uById(U.pwId); if(!u) return F.closeModal();
  if(pw.length<8) return F.toast("Mindestens 8 Zeichen.",true);
  F.closeModal(); KD.run(KD.api("admin/users/password",{method:"POST",body:{id:u.id,password:pw}}),"Passwort für "+u.email+" geändert"); });

/* =====================================================================
   Gewinnspiel – Mini-Game freigeben, beenden, zurücksetzen, Rangliste
   (kochdu: app/admin/gewinnspiel, /api/game/admin)
   ===================================================================== */
var GM={ winners:null };
function fmtMs(ms){ return ((+ms||0)/1000).toFixed(1).replace(".",",")+" s"; }
function gmPost(body,okText){ return KD.run(KD.api("game/admin",{method:"POST",body:body}),okText,{drop:"c:game"}); }
function vGame(){
  var w=ui.wait(KD.get("c:game","game/admin",60000),"c:game"); if(!w[1]) return w[0];
  var d=w[1], st=d.state||{}, winners=GM.winners||d.winners||null, by=d.playsByDay||[], scores=d.scores||[];
  var status=st.ended?["Beendet","ink-3"]:st.live?["Live","ok"]:["Nicht freigegeben","warn"];
  var head=F.nk.kpis([{lbl:"Status",val:status[0],sub:st.ended&&st.endedAt?"am "+ui.dt(st.endedAt):st.live?"für alle sichtbar":"nur Global-Admins sehen das Spiel",tone:status[1]},{lbl:"Teilnehmer",val:String(+d.participants||0),hero:false},{lbl:"Läufe gesamt",val:String(+d.totalPlays||0),hero:false}]);
  var acts=st.ended?'<div class="kdx-tools"><span class="ok-t"><b>✓ Beendet</b>'+(st.endedAt?" am "+esc(ui.dt(st.endedAt)):"")+'</span><button type="button" class="btn" data-act="kdcgm:reset">'+F.svg("refresh")+'Neues Spiel starten (zurücksetzen)</button></div>':
    '<div class="kdx-grid kdc-gm-acts">'+ui.sw("kdcgm:live",!!st.live,st.live?"Spiel ist live":"Spiel freigeben",st.live?"Ausschalten = Spiel pausieren und verbergen":"Live schalten – alle Gäste können spielen")+
      '<button type="button" class="kdx-tile" data-act="kdcgm:end"><b>🏁 Spiel beenden</b><span class="muted">Gewinner ermitteln, Gutscheincodes 50/20/10 € für die Top 3 erzeugen</span></button>'+
      '<button type="button" class="kdx-tile" data-act="kdcgm:reset"><b class="bad-t">↺ Zurücksetzen</b><span class="muted">Alle Scores löschen, erzeugte Codes bleiben bestehen</span></button></div>';
  var max=by.reduce(function(m,x){ return Math.max(m,+x.count||0); },0)||1;
  var chart=by.length?'<div class="kdc-bars">'+by.slice().reverse().map(function(x){ var p=x.day.split("-");
      return '<div class="kdc-bar" title="'+esc(x.count+" Läufe")+'"><b>'+(+x.count||0)+'</b><i style="height:'+(Math.round((+x.count||0)/max*92)+6)+'px"></i><span>'+esc(p.length===3?p[2]+"."+p[1]+".":x.day)+'</span></div>'; }).join("")+'</div>':F.nk.empty("chart","Noch keine Läufe","");
  var win=winners&&winners.length?ui.card("🏆 Gewinner & Gutscheincodes","",'<div class="kdc-win">'+winners.map(function(w){
      return '<div class="kdc-win-i"><span class="kdc-medal">'+(["🥇","🥈","🥉"][w.rank-1]||w.rank)+'</span><div class="kdc-win-t"><b>'+esc(w.userName)+'</b><span>'+esc(w.email||"(keine E-Mail)")+' · '+(+w.points||0)+' Pkt · 🪙 '+(+w.coins||0)+' · '+fmtMs(w.timeMs)+'</span></div><div class="kdc-win-c"><b>'+(+w.value||0)+' € Gutschein</b><button type="button" class="kdc-code" data-act="kdcgm:copy:'+esc(w.code)+'" title="Kopieren">'+esc(w.code)+F.svg("copy")+'</button></div></div>'; }).join("")+'</div>'+
      '<p class="muted kdc-p">Die Codes sind als globale Rabattcodes (€, 1× pro Person) angelegt und unter „Rabattcodes“ sichtbar. Schick sie den Gewinnern zu.</p>'):"";
  var tbl=ui.table(["#","Name","E-Mail",">🪙",">Zeit",">💥",">☠",">Punkte",""],scores.map(function(s){
    return '<tr>'+ui.td("#","<b>"+s.rank+"</b>")+ui.td("Name","<b>"+esc(s.userName)+"</b>")+ui.td("E-Mail",'<span class="muted">'+esc(s.email||"")+'</span>')+ui.td("🪙",String(+s.coins||0),true)+ui.td("Zeit",fmtMs(s.timeMs),true)+ui.td("💥",String(+s.kills||0),true)+ui.td("☠",String(+s.deaths||0),true)+ui.td("Punkte","<b>"+(+s.points||0)+"</b>",true)+
      ui.td("",'<button type="button" class="btn icon danger" data-act="kdcgm:del:'+esc(s.userId)+'" title="Spieler aus der Rangliste löschen" aria-label="Spieler löschen">'+F.svg("trash")+'</button>',true)+'</tr>'; }),"Noch keine Läufe");
  return head+ui.card("Gewinnspiel",'<a class="btn" href="https://kochdu.at/gewinnspiel" target="_blank" rel="noopener">'+F.svg("external")+'Spiel öffnen</a><button type="button" class="btn icon" data-act="kdre:c:game" aria-label="Neu laden">'+F.svg("refresh")+'</button>',acts)+
    win+ui.card("Aktivität","",chart,{sub:"Läufe pro Tag"})+ui.card("Rangliste","",tbl+'<p class="muted kdc-p">Bester Lauf je Teilnehmer. 💥 = Gegner besiegt · ☠ = Tode. Mit dem Papierkorb entfernst du Testspieler oder unpassende Namen.</p>');
}
F.action("kdcgm",function(arg){
  var x=String(arg).split(":"), cmd=x[0], id=x.slice(1).join(":"), d=KD.cache["c:game"]&&KD.cache["c:game"].data, st=(d&&d.state)||{};
  if(cmd==="live"){ var on=!st.live; gmPost({action:"setLive",live:on},on?"Spiel ist live":"Spiel pausiert"); return; }
  if(cmd==="end"){ F.confirm("Spiel wirklich beenden? Es werden 3 Gutscheincodes (50/20/10 €) für die Top 3 erzeugt. Danach kann niemand mehr spielen.","Beenden & Gewinner ermitteln",function(){
      KD.run(KD.api("game/admin",{method:"POST",body:{action:"end"}}),"Spiel beendet",{drop:"c:game"}).then(function(j){ if(j&&j.winners) GM.winners=j.winners; F.render(); }); },true); return; }
  if(cmd==="reset"){ F.confirm("Alle Scores löschen und das Spiel zurücksetzen? Erzeugte Gutscheincodes bleiben bestehen.","Zurücksetzen",function(){ GM.winners=null; gmPost({action:"reset"},"Spiel zurückgesetzt"); },true); return; }
  if(cmd==="del"){ var s=((d&&d.scores)||[]).find(function(y){ return String(y.userId)===id; });
    F.confirm("Spieler „"+((s&&s.userName)||"?")+"“ aus der Rangliste löschen? Alle Läufe dieses Spielers werden entfernt.","Löschen",function(){ gmPost({action:"deletePlayer",userId:id},"Spieler entfernt"); },true); return; }
  if(cmd==="copy"){ if(navigator.clipboard) navigator.clipboard.writeText(id).then(function(){ F.toast("Code kopiert"); }); return; }
});

/* =====================================================================
   Newsletter – Mail aus Feldern bauen, Vorschau, Testmail, an alle senden
   (kochdu: app/admin/newsletter, /api/newsletter/admin, /api/newsletter/upload)
   Eingaben werden lokal gemerkt (Entwurf) und die Vorschau direkt aktualisiert,
   ohne die Seite neu aufzubauen.
   ===================================================================== */
var NL={ subject:"", heading:"", text:"", buttonText:"", buttonUrl:"", imageUrl:"", busy:false, imgBusy:false, msg:null };
try{ var sn=F.ls("fsc_kdc_nl"); if(sn) ["subject","heading","text","buttonText","buttonUrl","imageUrl"].forEach(function(k){ if(typeof sn[k]==="string") NL[k]=sn[k]; }); }catch(e){}
function nlKeep(){ F.ls("fsc_kdc_nl",{subject:NL.subject,heading:NL.heading,text:NL.text,buttonText:NL.buttonText,buttonUrl:NL.buttonUrl,imageUrl:NL.imageUrl}); }
function e2(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function nlHtml(){
  var blocks=String(NL.text).replace(/\r\n/g,"\n").split(/\n\s*\n/).map(function(b){ return b.trim(); }).filter(Boolean);
  var body=blocks.map(function(b){ return '<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3a3548">'+e2(b).replace(/\n/g,"<br>")+'</p>'; }).join("");
  var heading=NL.heading.trim()?'<h1 style="margin:0 0 16px;font-size:23px;font-weight:800;color:#1a1625">'+e2(NL.heading)+'</h1>':"";
  var image=NL.imageUrl?'<img src="'+e2(NL.imageUrl)+'" alt="" width="544" style="width:100%;max-width:544px;border-radius:14px;margin:0 0 20px;display:block" />':"";
  var button=(NL.buttonText.trim()&&NL.buttonUrl.trim())?'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 4px"><tr><td style="border-radius:12px;background:#6645ef"><a href="'+e2(NL.buttonUrl)+'" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">'+e2(NL.buttonText)+'</a></td></tr></table>':"";
  return '<div style="background:#faf8ff;padding:24px 12px;font-family:\'Helvetica Neue\',Arial,sans-serif">\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">\n<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">\n<tr><td style="background:#6645ef;padding:26px 24px;border-radius:18px 18px 0 0;text-align:center">\n<span style="font-size:27px;font-weight:800;color:#ffffff;letter-spacing:-0.02em">kochdu</span>\n<div style="font-size:13px;color:#e7e0ff;margin-top:2px">Essen bestellen im Montafon</div>\n</td></tr>\n<tr><td style="background:#ffffff;padding:30px 30px 26px;border-radius:0 0 18px 18px">\n'+heading+image+body+'<div style="text-align:center">'+button+'</div>\n</td></tr>\n</table>\n<p style="font-size:12px;color:#8a8580;margin:16px 0 0;font-family:\'Helvetica Neue\',Arial,sans-serif">kochdu · <a href="https://www.kochdu.at" style="color:#6645ef;text-decoration:none">kochdu.at</a></p>\n</td></tr></table>\n</div>';
}
function nlCan(){ return NL.subject.trim().length>0&&NL.text.trim().length>0; }
function nlCount(){ var d=KD.get("c:nl","newsletter/admin",300000); return d&&!d.__err&&typeof d.count==="number"?d.count:null; }
function nlSync(){ var fr=document.getElementById("kdcNlPrev"); if(fr) fr.srcdoc=nlHtml();
  var c=nlCan(); [].forEach.call(document.querySelectorAll("[data-kdcnlsend]"),function(b){ b.disabled=!c||NL.busy; }); }
function vNews(){
  var c=nlCount(), d=KD.cache["c:nl"]&&KD.cache["c:nl"].data, err=d&&d.__err;
  var f=function(label,name,ph,o){ o=o||{}; return '<label class="fl'+(o.wide?' kdx-wide':'')+'">'+esc(label)+(o.area?'<textarea class="f" name="'+name+'" rows="8" placeholder="'+esc(ph)+'">'+esc(NL[name])+'</textarea>':'<input class="f" name="'+name+'" value="'+esc(NL[name])+'" placeholder="'+esc(ph)+'">')+'</label>'; };
  var img='<div class="fl">Bild (optional)<div class="kdx-tools"><label class="btn'+(NL.imgBusy?' disabled':'')+'">'+F.svg("upload")+(NL.imgBusy?"Lädt …":NL.imageUrl?"Bild ersetzen":"Bild hochladen")+'<input type="file" accept="image/*" id="kdcNlImg" hidden></label>'+(NL.imageUrl?'<button type="button" class="btn" data-act="kdcnl:noimg">'+F.svg("trash")+'Entfernen</button>':'')+'</div></div>';
  var m=NL.msg?'<p class="'+(NL.msg.ok?"ok-t":"bad-t")+'"><b>'+esc(NL.msg.text)+'</b></p>':"";
  var form='<form class="kdc-nl-f" id="kdcNlForm" onsubmit="return false">'+f("Betreff (E-Mail-Zeile)","subject","z. B. Neue Restaurants & 10 % Gutschein 🎉")+f("Überschrift","heading","Große Überschrift in der Mail")+
    f("Text","text","Schreib deinen Text.\n\nLeere Zeile = neuer Absatz.",{area:true})+img+
    '<div class="grid2">'+f("Button-Text (optional)","buttonText","Jetzt bestellen")+f("Button-Link","buttonUrl","https://www.kochdu.at")+'</div>'+
    '<div class="kdx-tools"><button type="button" class="btn" data-kdcnlsend data-act="kdcnl:test"'+(nlCan()&&!NL.busy?'':' disabled')+'>'+F.svg("mailOpen")+'Testmail an mich</button><button type="button" class="btn primary" data-kdcnlsend data-act="kdcnl:all"'+(nlCan()&&!NL.busy?'':' disabled')+'>'+F.svg("send")+'An alle senden'+(c!=null?" ("+c+")":"")+'</button>'+
    (NL.subject||NL.text||NL.heading?'<button type="button" class="btn" data-act="kdcnl:clear">Entwurf leeren</button>':'')+'</div>'+m+'</form>';
  var sub=err?'<span class="bad-t">'+esc(err)+'</span>':c!=null?c+" Abonnent"+(c===1?"":"en"):"Abonnenten werden gezählt …";
  return '<div class="kdc-nl">'+ui.card("Newsletter","",'<p class="muted kdc-p">Felder ausfüllen – die kochdu-Mail wird automatisch gebaut. „Testmail“ geht an das Cockpit-Admin-Konto bei kochdu. Dein Entwurf bleibt in diesem Browser gespeichert.</p>'+form,{sub:sub})+
    ui.card("Vorschau","",'<iframe id="kdcNlPrev" class="kdc-nl-prev" title="Vorschau" sandbox srcdoc="'+esc(nlHtml())+'"></iframe>')+'</div>';
}
F.listen("input","#kdcNlForm [name]",function(el){ if(!(el.name in NL)) return; NL[el.name]=el.value; NL.msg=null; nlKeep(); clearTimeout(NL._t); NL._t=setTimeout(nlSync,150); });
function resizeImg(file,max){ return new Promise(function(ok,no){ var img=new Image(), url=URL.createObjectURL(file);
  img.onload=function(){ URL.revokeObjectURL(url); var w=img.width,h=img.height; if(w>max){ h=Math.round(h*max/w); w=max; } var c=document.createElement("canvas"); c.width=w; c.height=h; var cx=c.getContext("2d"); if(!cx) return no(new Error("ctx")); cx.drawImage(img,0,0,w,h); ok(c.toDataURL("image/jpeg",.85)); };
  img.onerror=no; img.src=url; }); }
F.listen("change","#kdcNlImg",function(el){ var file=el.files&&el.files[0]; if(!file) return;
  if(!/^image\//.test(file.type)) return F.toast("Bitte ein Bild auswählen.",true);
  NL.imgBusy=true; F.render();
  resizeImg(file,1000).then(function(dataUrl){ return KD.api("newsletter/upload",{method:"POST",body:{dataUrl:dataUrl}}); })
    .then(function(j){ NL.imgBusy=false; if(j&&j.ok&&j.url){ NL.imageUrl=j.url; nlKeep(); F.toast("Bild hochgeladen"); } else F.toast((j&&j.error)||"Upload fehlgeschlagen",true); F.render(); })
    .catch(function(){ NL.imgBusy=false; F.toast("Upload fehlgeschlagen",true); F.render(); }); });
function nlSend(test){
  if(!nlCan()){ NL.msg={ok:false,text:"Bitte Betreff und Text ausfüllen."}; return F.render(); }
  NL.busy=true; NL.msg=null; F.render();
  KD.api("newsletter/admin",{method:"POST",body:{subject:NL.subject,html:nlHtml(),test:!!test}}).then(function(j){ NL.busy=false;
    if(j&&j.ok){ NL.msg={ok:true,text:test?"Testmail gesendet.":"Newsletter an "+j.sent+" Empfänger gesendet!"}; F.toast(test?"Testmail gesendet":"Newsletter verschickt"); }
    else NL.msg={ok:false,text:(j&&j.error)||"Senden fehlgeschlagen."}; F.render(); })
    .catch(function(){ NL.busy=false; NL.msg={ok:false,text:"Verbindungsfehler."}; F.render(); });
}
F.action("kdcnl",function(cmd){
  if(cmd==="test") return nlSend(true);
  if(cmd==="all"){ var c=nlCount(); F.confirm("Newsletter „"+NL.subject+"“ wirklich an alle "+(c!=null?c+" ":"")+"Abonnenten senden? Das lässt sich nicht zurückholen.","An alle senden",function(){ nlSend(false); },true); return; }
  if(cmd==="noimg"){ NL.imageUrl=""; nlKeep(); F.render(); return; }
  if(cmd==="clear"){ F.confirm("Entwurf leeren?","Leeren",function(){ ["subject","heading","text","buttonText","buttonUrl","imageUrl"].forEach(function(k){ NL[k]=""; }); NL.msg=null; nlKeep(); F.render(); },true); }
});

/* =====================================================================
   Drucker-App (Sunmi) – APK laden, Einrichtung
   ===================================================================== */
function vDruck(){
  var steps=[
    ["Entwickleroptionen","Am Sunmi: Einstellungen → Über das Gerät → 7× auf „Build-Nummer“ tippen."],
    ["USB-Debugging","Einstellungen → System → Entwickleroptionen → USB-Debugging an. Beim Anstecken „Immer von diesem Computer zulassen“."],
    ["App installieren","APK unten laden und per Kabel installieren (oder direkt am Gerät öffnen). Updates holt sich die App danach selbst."],
    ["Kiosk & Bildschirm","Per Kabel: Kiosk-Modus an (kochdu wird Startbildschirm, startet nach Neustart von selbst), Bildschirmschoner aus, Bildschirm nie aus."],
    ["Anmelden","Mit dem Küchen-Login des Restaurants anmelden und einen Testbon drucken."]];
  return ui.card("Drucker-App für Sunmi","",'<div class="kdc-dl"><span class="kdc-dl-ic">'+F.svg("printer")+'</span><div><b>kochdu Drucker-App (Android-APK)</b><span class="muted">Immer die neueste Version aus dem GitHub-Release · Sunmi V2/V3</span></div>'+
      '<a class="btn primary" href="/admin/api/kochdu/drucker-app" download="kochdu-drucker.apk">'+F.svg("download")+'APK herunterladen</a></div>'+
      '<ol class="kdc-steps">'+steps.map(function(s){ return '<li><b>'+esc(s[0])+'</b><span>'+esc(s[1])+'</span></li>'; }).join("")+'</ol>');
}

/* ---------- Anmelden ---------- */
KD.tab({id:"k-gebiet",scope:"plattform",order:20,label:"Liefergebiet",hint:"Liefergebiete als Karte zeichnen",icon:"pin",render:vGebiet,after:gAfter});
KD.tab({id:"k-serien",scope:"plattform",order:21,label:"10er-Serien",hint:"Gratis-Bestellungen und Erstattungen",icon:"star",render:vSerien});
KD.tab({id:"k-nutzer",scope:"plattform",order:22,label:"Nutzer",hint:"Alle Konten und globale Rechte",icon:"user",render:vNutzer});
KD.tab({id:"k-game",scope:"plattform",order:23,label:"Gewinnspiel",hint:"Mini-Game verwalten",icon:"zap",render:vGame});
KD.tab({id:"k-news",scope:"plattform",order:24,label:"Newsletter",hint:"Mail an alle Abonnenten",icon:"send",render:vNews,after:nlSync});
KD.tab({id:"k-druck",scope:"plattform",order:25,label:"Drucker-App",hint:"Sunmi-Druck-App laden und einrichten",icon:"printer",render:vDruck});

/* Schnellsuche: Nutzer finden → Nutzer-Seite mit Suche */
F.searcher(function(q){ q=String(q||"").toLowerCase(); if(q.length<3) return []; var all=uList();
  return all.filter(function(u){ return ((u.name||"")+" "+(u.email||"")).toLowerCase().indexOf(q)>-1; }).slice(0,4).map(function(u){ return {group:"kochdu-Nutzer",label:u.name||u.email,sub:u.email+(u.isAdmin?" · Global-Admin":u.isChef?" · Koch":""),act:"kdcfind:"+u.email}; }); });
F.action("kdcfind",function(mail){ U.q=mail; U.f="alle"; KD.go("k-nutzer"); });

F.css(
  '.kdc-p{margin:0 0 12px;font-size:13.5px;line-height:1.5}'+
  '.kdc-geb-tools select{max-width:280px}.kdc-mapslot{margin-top:12px;border:1px solid var(--line);border-radius:14px;overflow:hidden;min-height:200px}'+
  '.kdc-map{height:min(62vh,580px);width:100%;background:var(--sunk)}.kdc-map .leaflet-control-attribution{font-size:10px}'+
  '.kdc-acc{display:grid;gap:8px}.kdc-acc-i{border:1px solid var(--line);border-radius:14px;overflow:hidden}.kdc-acc-h{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;padding:12px 14px;border:0;background:var(--sunk);color:inherit;font:inherit;text-align:left;cursor:pointer}'+
  '.kdc-acc-h span{display:grid;gap:2px}.kdc-acc-h em{font-style:normal;font-size:12.5px;color:var(--ink-3)}.kdc-acc-v{display:flex!important;grid-auto-flow:column;align-items:center;gap:8px;font-weight:700}.kdc-acc-v svg{width:16px;height:16px;transition:transform .2s}.kdc-acc-i.on .kdc-acc-v svg{transform:rotate(180deg)}.kdc-acc-b{padding:4px 8px 8px}'+
  '.kdc-ul{display:grid;gap:8px;margin-top:12px}.kdc-u{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--sunk)}'+
  '.kdc-u-m{display:flex;align-items:center;gap:12px;min-width:0}.kdc-av{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-weight:700;background:var(--panel);border:1px solid var(--line)}'+
  '.kdc-u-t{display:grid;gap:1px;min-width:0}.kdc-u-t span{font-size:13px;color:var(--ink-2,inherit);word-break:break-all}.kdc-u-t em{font-style:normal;font-size:12px;color:var(--ink-3)}.kdc-u-tags{display:flex;gap:4px;flex-wrap:wrap}'+
  '.kdc-u-a{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}.kdc-u-a .kdx-sw{width:auto;padding:7px 10px}.kdc-u-a .kdx-sw em{display:none}.kdc-prot{display:inline-flex;gap:4px;align-items:center;font-size:12.5px}.kdc-prot svg{width:14px;height:14px}.kdc-more{text-align:center;margin-top:12px}'+
  '.kdc-gm-acts{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}'+
  '.kdc-bars{display:flex;align-items:flex-end;gap:8px;height:150px;overflow-x:auto;padding:4px 2px}.kdc-bar{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:40px}.kdc-bar b{font-size:12px}.kdc-bar i{width:24px;border-radius:6px 6px 3px 3px;background:linear-gradient(180deg,#a184ff,#7c4ddb)}.kdc-bar span{font-size:11px;color:var(--ink-3)}'+
  '.kdc-win{display:grid;gap:8px;margin-bottom:10px}.kdc-win-i{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px;border-radius:12px;background:var(--sunk);border:1px solid var(--line)}.kdc-medal{font-size:22px}.kdc-win-t{flex:1;min-width:160px;display:grid;gap:2px}.kdc-win-t span{font-size:13px;color:var(--ink-3)}.kdc-win-c{text-align:right;display:grid;gap:4px;justify-items:end}'+
  '.kdc-code{display:inline-flex;align-items:center;gap:6px;font:700 14px ui-monospace,monospace;padding:4px 10px;border:1px dashed var(--line);border-radius:8px;background:var(--panel);color:var(--ink);cursor:pointer}.kdc-code svg{width:14px;height:14px;opacity:.6}'+
  '.kdc-nl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}.kdc-nl-f{display:grid;gap:10px}.kdc-nl-f .grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.kdc-nl-prev{width:100%;height:660px;border:1px solid var(--line);border-radius:12px;background:#faf8ff}'+
  '.kdc-dl{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--sunk)}.kdc-dl>div{flex:1;min-width:200px;display:grid;gap:2px}.kdc-dl-ic{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:var(--panel);border:1px solid var(--line)}.kdc-dl-ic svg{width:22px;height:22px}'+
  '.kdc-steps{margin:16px 0 0;padding-left:20px;display:grid;gap:10px}.kdc-steps li{padding-left:4px}.kdc-steps b{display:block}.kdc-steps span{font-size:13.5px;color:var(--ink-3)}'+
  '@media (max-width:900px){.kdc-nl{grid-template-columns:1fr}.kdc-nl-prev{height:520px}.kdc-u{grid-template-columns:1fr}.kdc-u-a{justify-content:flex-start}.kdc-nl-f .grid2{grid-template-columns:1fr}}'
);
})();
