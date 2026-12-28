/* kochdu im Cockpit – Plattform: Übersicht, Restaurants, Läden, Abrechnung (Simon 14.12.2026).
   Portiert aus kochdu components/admin/AdminHome.tsx, AdminPageviewStats.tsx, AdminRestaurants.tsx (FOOD + SHOP), AdminAbrechnung.tsx,
   dazu die Global-Admin-Schnittstellen ohne eigene Oberfläche auf kochdu.at: admin/provision, admin/billing/run (Probelauf + Lauf,
   Rechnungs-Mail / „nie abrechnen“), admin/monthly-reports (Monatsberichte ansehen + erneut senden), admin/mollie-report.
   Alle Aufrufe über F.KD.api (Cockpit-Server → kochdu /api/…). */
(function(){
"use strict";
var F=window.FSC, KD=F.KD, esc=F.esc; if(!KD) return;
var ui=KD.ui;
var S={ rFilter:"aktiv", rQ:"", lFilter:"aktiv", lQ:"", pvPreset:3, pvFrom:"", pvTo:"",
  month:"", onlyRev:true, sec:"uebersicht", runRes:null, runBusy:false, mrFrom:"", mrTo:"", editId:"", editSlug:"" };
try{ var sv=F.ls("fsc_kda"); if(sv){ S.rFilter=sv.rFilter||S.rFilter; S.lFilter=sv.lFilter||S.lFilter; S.onlyRev=sv.onlyRev!==false; S.sec=sv.sec||S.sec; } }catch(e){}
function keep(){ F.ls("fsc_kda",{rFilter:S.rFilter,lFilter:S.lFilter,onlyRev:S.onlyRev,sec:S.sec}); }

/* ---------- Hilfen ---------- */
function pad(n){ return String(n).padStart(2,"0"); }
function ymd(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function months(n){ var out=[], c=new Date();
  out.push({key:c.getFullYear()+"-"+pad(c.getMonth()+1),label:c.toLocaleDateString("de-AT",{month:"long",year:"numeric"})+" (laufend)"});
  var d=new Date(); d.setDate(1); for(var i=0;i<n;i++){ d.setMonth(d.getMonth()-1); out.push({key:d.getFullYear()+"-"+pad(d.getMonth()+1),label:d.toLocaleDateString("de-AT",{month:"long",year:"numeric"})}); }
  return out; }
var MONTHS=months(12); S.month=S.month||MONTHS[1].key;
function eur(n){ return ui.money(+n||0); }
function pct(rate){ return ((+rate||0)*100).toLocaleString("de-AT",{maximumFractionDigits:2})+" %"; }
function pill(t,tone){ return F.nk.pill(esc(t),tone||""); }
function autoSlug(name){ return String(name||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""); }
function rById(id){ return (KD.rests||[]).find(function(r){ return r.id===id; }); }
function patch(r,body,msg){ return KD.run(KD.api("admin/restaurants/"+encodeURIComponent(r.id),{method:"PATCH",body:body}),msg,{reloadRests:true,drop:"kda:"}); }
function exportUrl(slug,month,fmt){ return "/admin/api/kochdu/admin/export?slug="+encodeURIComponent(slug)+"&month="+encodeURIComponent(month)+"&format="+fmt; }

/* ======================================================================
   Übersicht
   ====================================================================== */
var PV=[["Heute",0],["Gestern",1],["7 Tage",7],["30 Tage",30],["90 Tage",90],["Dieses Jahr",365]];
function pvRange(){ if(S.pvPreset<0&&S.pvFrom&&S.pvTo) return [S.pvFrom,S.pvTo]; var days=PV[S.pvPreset<0?3:S.pvPreset][1], t=new Date();
  if(days===0) return [ymd(t),ymd(t)]; if(days===1){ var y=new Date(t); y.setDate(t.getDate()-1); return [ymd(y),ymd(y)]; }
  var f=new Date(t); f.setDate(t.getDate()-days+1); return [ymd(f),ymd(t)]; }
function bars(list,max,lab,cls){ return '<div class="kda-bars">'+list.map(function(x){ var w=Math.max(x.v>0?2:0,(x.v/max)*100);
  return '<div class="kda-bar"><span>'+esc(x.l)+'</span><u><s class="'+(cls||"")+'" style="width:'+w+'%"></s></u><b class="num">'+(+x.v||0).toLocaleString("de-AT")+'</b></div>'; }).join("")+'</div>'; }
function pageviews(){
  var rg=pvRange(), key="kda:pv:"+rg[0]+":"+rg[1], d=KD.get(key,"admin/pageview-stats?from="+rg[0]+"&to="+rg[1],5*60e3), w=ui.wait(d,key);
  var ctl='<div class="kdx-tools">'+ui.seg("kdapv",String(S.pvPreset),PV.map(function(p,i){ return [String(i),p[0]]; }))+
    '<label class="kda-dr">Von <input class="f" type="date" id="kdaPvFrom" value="'+esc(rg[0])+'"></label><label class="kda-dr">bis <input class="f" type="date" id="kdaPvTo" value="'+esc(rg[1])+'"></label></div>';
  var body;
  if(!w[1]) body=w[0];
  else if(!(+w[1].total)) body=F.nk.empty("chart","Keine Seitenaufrufe im gewählten Zeitraum","");
  else { var bp=w[1].byPage||[], bd=w[1].byDay||[], mp=Math.max.apply(null,bp.map(function(p){ return +p.views||0; }).concat([1])), md=Math.max.apply(null,bd.map(function(p){ return +p.views||0; }).concat([1]));
    body=F.nk.kpis([{lbl:"Aufrufe gesamt",val:(+w[1].total).toLocaleString("de-AT"),sub:rg[0]===rg[1]?ui.date(rg[0]):ui.date(rg[0])+" – "+ui.date(rg[1])}])+
      '<h3 class="kda-h3">Aufrufe pro Seite</h3>'+bars(bp.map(function(p){ return {l:p.label||p.path,v:+p.views||0}; }),mp)+
      (bd.length?'<h3 class="kda-h3">Tagesverlauf</h3>'+bars(bd.map(function(x){ return {l:new Date(x.date).toLocaleDateString("de-AT",{weekday:"short",day:"numeric",month:"numeric"}),v:+x.views||0}; }),md,"","lite"):""); }
  return ui.card("Seitenaufrufe","",ctl+'<div class="kda-pv">'+body+'</div>',{sub:"Startseite und Restaurantseiten · Bots herausgefiltert"});
}
function vStart(){
  var rs=KD.rests;
  if(!rs) return ui.loading("Betriebe werden geladen …");
  var act=rs.filter(function(r){ return r.isActive!==false; }), food=act.filter(function(r){ return !KD.isShop(r); }), shops=act.filter(function(r){ return KD.isShop(r); });
  var on=act.filter(function(r){ return r.isOnline; }), soon=act.filter(function(r){ return r.comingSoon; });
  var off=act.filter(function(r){ return !r.isOnline&&!r.comingSoon; }), hidden=act.filter(function(r){ return r.hiddenFromHome; });
  var prev=MONTHS[1].key, ab=KD.get("kda:abr:"+prev,"admin/abrechnung?month="+prev,10*60e3), abd=ab&&!ab.__err?ab:null;
  var cur=MONTHS[0].key, abc=KD.get("kda:abr:"+cur,"admin/abrechnung?month="+cur,5*60e3), abcd=abc&&!abc.__err?abc:null;
  var sum=function(d,f){ return ((d&&d.restaurants)||[]).reduce(function(a,r){ return a+(+f(r)||0); },0); };
  var kp=F.nk.kpis([
    {lbl:"Gerade bestellbar",val:on.length+" / "+food.length,sub:off.some(function(r){ return /um \d/.test(String(r.closedLabel||"")+String(r.nextOpening||"")); })?"die anderen öffnen später":soon.length?soon.length+" Coming Soon":"Restaurants online",act:"kdtab:k-rest",prog:food.length?on.length/food.length*100:0},
    {lbl:"Bestellungen "+MONTHS[0].label.replace(" (laufend)",""),val:abcd?num(sum(abcd,function(r){ return r.ordersOnline+r.ordersCash; })):"…",sub:abcd?"Umsatz "+F.eur(sum(abcd,function(r){ return r.revenue; })):"",act:"kdtab:k-abr"},
    {lbl:"Provision "+MONTHS[0].label.replace(" (laufend)",""),val:abcd?F.eur(sum(abcd,function(r){ return r.provTotal; })):"…",sub:"brutto, laufender Monat",act:"kdtab:k-abr"},
    {lbl:"Offen "+(abd&&abd.label&&!/^\d{4}-\d\d$/.test(abd.label)?abd.label:MONTHS[1].label),val:abd?F.eur(sum(abd,function(r){ return r.openBalance; })):"…",sub:"Bar-Provision Vormonat",act:"kdtab:k-abr",tone:abd&&sum(abd,function(r){ return r.openBalance; })>0.005?"warn":""}
  ]);
  /* Braucht dich */
  var needs=[];
  /* Simon 22.12.2026: normal geschlossen („Heute um 11:00 Uhr“) braucht niemanden – nur Lokale ohne nächste Öffnung melden */
  var naechste=function(r){ return /um \d{1,2}[:.]\d\d/.test(String(r.closedLabel||"")+" "+String(r.nextOpening||"")); };
  off.filter(function(r){ return !KD.isShop(r)&&!naechste(r); }).forEach(function(r){ needs.push({t:esc(r.name)+" ist offline",sub:esc(r.closedLabel||r.nextOpening||"geschlossen – Öffnungszeiten oder Küche prüfen"),icon:"plug",tone:"info",act:"kdgo:"+KD.firstBetrieb()+"~"+r.slug}); });
  [abcd,abd].forEach(function(d){ ((d&&d.restaurants)||[]).forEach(function(r){
    if(r.onlineWithoutConnect) needs.push({t:esc(r.name)+": Online-Zahlung ohne Mollie Connect",sub:"Geld läuft über FS Creative – Auszahlung ans Lokal nötig ("+esc(d.label||"")+")",icon:"alertCircle",tone:"bad",act:"kdtab:k-abr"});
    if(r.mollie==="connect_update") needs.push({t:esc(r.name)+" muss Mollie neu verbinden",sub:"sonst klappen Rückerstattungen nicht",icon:"link",tone:"warn",act:"kdtab:k-abr"});
    if(+r.refundOpen>0) needs.push({t:esc(r.name)+": "+r.refundOpen+" offene Rückerstattung"+(r.refundOpen>1?"en":""),sub:"abgelehnte Bestellung – in den Bestellungen des Lokals nachholen",icon:"alertCircle",tone:"bad",act:"kdgo:"+KD.firstBetrieb()+"~"+r.slug}); }); });
  var seen={}; needs=needs.filter(function(n){ if(seen[n.t]) return false; seen[n.t]=1; return true; });
  /* Schnellzugriff: alle anderen kochdu-Bereiche */
  var tiles=KD.tabs.filter(function(t){ return t.id!=="k-start"; }).map(function(t){
    return '<button type="button" class="kdx-tile kda-tile" data-act="kdtab:'+esc(t.id)+'">'+F.nk.ic(t.icon||"box","",true)+'<span><b>'+esc(t.label)+'</b>'+(t.hint?'<em>'+esc(t.hint)+'</em>':'')+'</span>'+(t.scope==="betrieb"?'<i class="kda-sc">Betrieb</i>':'')+'</button>'; }).join("");
  var stat='<div class="kda-mini">'+[["Restaurants",food.length],["Läden",shops.length],["Offline",off.length],["Coming Soon",soon.length],["Nicht auf Startseite",hidden.length],["Stillgelegt",rs.length-act.length]].map(function(x){ return '<span><b class="num">'+x[1]+'</b>'+esc(x[0])+'</span>'; }).join("")+'</div>';
  return kp+F.nk.needs(needs,"Alles in Ordnung – nichts offen")+ui.card("Plattform",'',stat)+pageviews()+(tiles?ui.card("Alle Bereiche","",'<div class="kdx-grid">'+tiles+'</div>'):"");
}
function num(n){ return (+n||0).toLocaleString("de-AT"); }
F.action("kdapv",function(i){ S.pvPreset=+i; F.render(); });
F.listen("change","#kdaPvFrom",function(el){ var r=pvRange(); S.pvFrom=el.value; S.pvTo=S.pvTo||r[1]; S.pvPreset=-1; F.render(); });
F.listen("change","#kdaPvTo",function(el){ var r=pvRange(); S.pvTo=el.value; S.pvFrom=S.pvFrom||r[0]; S.pvPreset=-1; F.render(); });

/* ======================================================================
   Restaurants & Läden
   ====================================================================== */
function restCard(r,shop){
  var W=shop?"Laden":"Restaurant", a=r.isActive!==false;
  var st=!a?pill("Stillgelegt","grey"):r.comingSoon?pill("Coming Soon","info"):r.isOnline?pill("Online","ok"):pill("Offline","bad");
  var tags=[st];
  if(r.hiddenFromHome) tags.push(pill("Nicht auf der Startseite","glow"));
  if(r.orderMode==="PICKUP") tags.push(pill("Nur Abholung","ok")); else if(r.orderMode==="DELIVERY") tags.push(pill("Nur Lieferung","info"));
  if(r.billingExclude) tags.push(pill("Nie abrechnen","warn"));
  var meta=["/"+esc(r.slug)]; if(r.address||r.city) meta.push(esc([r.address,[r.postalCode,r.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")));
  var info=[];
  if(r.provisionRate!=null) info.push("Provision <b>"+pct(r.provisionRate)+"</b>");
  if(r.ratingCount>0) info.push("★ "+(+r.avgRating||0).toFixed(1)+" ("+r.ratingCount+")");
  if(!r.isOnline&&a&&!r.comingSoon&&(r.closedLabel||r.nextOpening)) info.push(esc(r.closedLabel||r.nextOpening));
  if(r.billingEmail) info.push("Rechnung an "+esc(r.billingEmail));
  return '<article class="kda-rc'+(a?'':' off')+'">'+
    '<div class="kda-rh">'+ui.img(r.logoUrl,r.name)+'<div class="kda-rt"><b>'+esc(r.name)+'</b><span class="muted">'+meta.join(" · ")+'</span></div></div>'+
    '<div class="kda-tags">'+tags.join("")+'</div>'+(info.length?'<p class="kda-info">'+info.join(" · ")+'</p>':'')+
    '<div class="kda-acts">'+
      '<button type="button" class="btn primary" data-act="kdgo:'+esc(KD.firstBetrieb())+"~"+esc(r.slug)+'">Verwalten</button>'+
      (a?'<a class="btn icon" href="https://kochdu.at/'+esc(r.slug)+'" target="_blank" rel="noopener" title="Seite öffnen" aria-label="Seite öffnen">'+F.svg("external")+'</a>':'')+
      '<button type="button" class="btn" data-act="kdarm:'+esc(r.id)+'">'+F.svg("sliders")+'Einstellungen</button>'+
    '</div></article>';
}
function restView(shop){
  var W=shop?"Laden":"Restaurant", WP=shop?"Läden":"Restaurants";
  if(!KD.rests) return ui.loading(WP+" werden geladen …");
  if(KD.restErr) return ui.error(KD.restErr,"");
  var all=KD.rests.filter(function(r){ return KD.isShop(r)===shop; });
  var fk=shop?"lFilter":"rFilter", qk=shop?"lQ":"rQ", f=S[fk], q=String(S[qk]||"").toLowerCase();
  var act=all.filter(function(r){ return r.isActive!==false; }), ina=all.filter(function(r){ return r.isActive===false; });
  var cnt={aktiv:act.length,online:act.filter(function(r){ return r.isOnline; }).length,offline:act.filter(function(r){ return !r.isOnline&&!r.comingSoon; }).length,soon:act.filter(function(r){ return r.comingSoon; }).length,still:ina.length};
  var list=(f==="still"?ina:act).filter(function(r){ return f==="online"?r.isOnline:f==="offline"?(!r.isOnline&&!r.comingSoon):f==="soon"?r.comingSoon:true; })
    .filter(function(r){ return !q||(r.name+" "+r.slug+" "+(r.city||"")+" "+(r.address||"")).toLowerCase().indexOf(q)>-1; });
  var tools='<div class="kdx-tools">'+ui.search(shop?"kdaLQ":"kdaRQ",S[qk],WP+" durchsuchen …")+
    ui.seg(shop?"kdalf":"kdarf",f,[["aktiv","Aktiv",cnt.aktiv],["online","Online",cnt.online],["offline","Offline",cnt.offline],["soon","Coming Soon",cnt.soon],["still","Stillgelegt",cnt.still]])+'</div>';
  var body=list.length?'<div class="kda-rgrid">'+list.map(function(r){ return restCard(r,shop); }).join("")+'</div>':
    F.nk.empty(f==="still"?"history":"building",q?"Nichts gefunden":(f==="still"?"Keine stillgelegten "+WP:"Keine "+WP+" in dieser Auswahl"),"");
  return ui.card(WP,'<button type="button" class="btn primary" data-act="kdanew:'+(shop?"shop":"food")+'">'+F.svg("plus")+(shop?"Neuer Laden":"Neues Restaurant")+'</button>',tools+body,{sub:all.length+" insgesamt"});
}
F.action("kdarf",function(v){ S.rFilter=v; keep(); F.render(); });
F.action("kdalf",function(v){ S.lFilter=v; keep(); F.render(); });
F.listen("input","#kdaRQ",function(el){ S.rQ=el.value; clearTimeout(S._qt); S._qt=setTimeout(F.render,180); });
F.listen("input","#kdaLQ",function(el){ S.lQ=el.value; clearTimeout(S._qt); S._qt=setTimeout(F.render,180); });

/* Neu anlegen */
F.action("kdanew",function(kind){ var shop=kind==="shop", W=shop?"Laden":"Restaurant"; S.newShop=shop;
  ui.formModal(shop?"Neuer Laden":"Neues Restaurant",
    '<div class="grid2">'+ui.fld(W+"-Name *","name","",{ph:shop?"z. B. Dorfladen":"z. B. La Taverna",wide:true,auto:true})+
    '<label class="fl kdx-wide">Adresse im Web *<span class="kda-slug"><span>kochdu.at/</span><input class="f mono" name="slug" id="kdaNewSlug" placeholder="la-taverna" autocomplete="off"></span><span class="kdx-hint">Wird aus dem Namen vorgeschlagen. Nur Kleinbuchstaben, Ziffern und Bindestriche.</span></label>'+
    ui.fld("Adresse","address","")+ui.fld("Telefon","phone","",{type:"tel"})+ui.fld("PLZ","postalCode","")+ui.fld("Ort","city","")+
    ui.fld("Bestellart","orderMode","BOTH",{type:"select",opts:[["BOTH","Abholung und Lieferung"],["PICKUP","Nur Abholung"],["DELIVERY","Nur Lieferung"]]})+'</div>'+
    '<p class="muted">Wird offline angelegt, mit Standard-Öffnungszeiten (11–21 Uhr, Lieferung bis 20 Uhr). Alle Global-Admins werden automatisch '+W+'-Admins.'+(shop?' Danach wird es als Laden markiert.':'')+'</p>',
    "kdaNew",{ok:W+" anlegen"});
  var nm=document.querySelector('form[data-form="kdaNew"] [name=name]'), sl=document.getElementById("kdaNewSlug"), touched=false;
  if(nm&&sl){ nm.addEventListener("input",function(){ if(!touched) sl.value=autoSlug(nm.value); }); sl.addEventListener("input",function(){ touched=true; var p=sl.selectionStart; sl.value=sl.value.toLowerCase().replace(/[^a-z0-9-]/g,"-"); try{ sl.setSelectionRange(p,p); }catch(e){} }); }
});
F.form("kdaNew",function(f){
  var b={name:ui.fv(f,"name"),slug:ui.fv(f,"slug").toLowerCase().replace(/[^a-z0-9-]/g,"-"),address:ui.fv(f,"address"),phone:ui.fv(f,"phone"),postalCode:ui.fv(f,"postalCode"),city:ui.fv(f,"city"),orderMode:ui.fv(f,"orderMode")||"BOTH"};
  if(!b.name||!b.slug) return F.toast("Name und Adresse im Web sind nötig",true);
  var shop=S.newShop;
  KD.api("admin/restaurants",{body:b}).then(function(j){ var e=KD.err(j); if(e||!j.ok) return F.toast(e||"Fehler beim Anlegen",true);
    F.closeModal();
    var next=shop?KD.api("admin/settings?slug="+encodeURIComponent(b.slug),{method:"PATCH",body:{businessType:"SHOP"}}).catch(function(){}):Promise.resolve();
    next.then(function(){ F.toast("„"+b.name+"“ wurde angelegt"); KD.loadRests(true); });
  }).catch(function(){ F.toast("Keine Verbindung zum Server",true); });
});

/* Einstellungen je Betrieb (Dialog) */
F.action("kdarm",function(id){ var r=rById(id); if(!r) return; S.editId=r.id; S.editSlug=r.slug; var shop=KD.isShop(r), W=shop?"Laden":"Restaurant", a=r.isActive!==false;
  F.modal('<div class="kdx-mh"><h2>'+esc(r.name)+'</h2>'+F.btnClose()+'</div><div class="kdx-mb">'+
    '<p class="muted">/'+esc(r.slug)+' · '+(a?(r.comingSoon?"Coming Soon":r.isOnline?"online":"offline"):"stillgelegt")+'</p>'+
    ui.sw("kdasw:active:"+r.id,a,W+" aktiv",a?"Ausschalten legt "+(shop?"ihn":"es")+" still: verschwindet von kochdu, Daten bleiben.":"Stillgelegt – einschalten macht "+(shop?"ihn":"es")+" wieder sichtbar.")+
    ui.sw("kdasw:soon:"+r.id,!!r.comingSoon,"Coming Soon","Auf der Startseite sichtbar, aber noch nicht bestellbar. Beim Ausschalten Öffnungszeiten prüfen!",!a)+
    ui.sw("kdasw:home:"+r.id,!r.hiddenFromHome,"Auf der Startseite zeigen",r.hiddenFromHome?"Ausgeblendet – die Seite ist nur über den direkten Link erreichbar.":"Ausblenden lässt die Seite über den Link erreichbar.",!a)+
    '<h3 class="kda-h3">Provision &amp; Abrechnung</h3>'+
    '<div class="kda-set"><span>Provision<b>'+(r.provisionRate!=null?pct(r.provisionRate):"—")+'</b></span><button type="button" class="btn" data-act="kdaprov:'+esc(r.id)+'">Ändern</button></div>'+
    '<div class="kda-set"><span>Rechnungs-E-Mail<b>'+esc(r.billingEmail||"– wie Bestell-Mail –")+'</b></span><button type="button" class="btn" data-act="kdabmail:'+esc(r.id)+'">Ändern</button></div>'+
    ui.sw("kdasw:bill:"+r.id,!r.billingExclude,"Barzahlungen monatlich abrechnen",r.billingExclude?"Ausgenommen – bekommt nie eine Bar-Provisionsrechnung.":"Ausschalten nimmt das Lokal dauerhaft von der Bar-Abrechnung aus (z. B. Das Esszimmer).")+
    '<h3 class="kda-h3">Gefahrenzone</h3>'+
    '<button type="button" class="btn danger" data-act="kdadel:'+esc(r.id)+'">'+F.svg("trash")+W+' endgültig löschen</button>'+
  '</div><div class="foot"><span></span><span class="row"><button type="button" class="btn primary" data-act="kdgo:'+esc(KD.firstBetrieb())+"~"+esc(r.slug)+'">Verwalten</button></span></div>');
});
function reopen(){ setTimeout(function(){ if(S.editId&&F.modalOpen()) F.actions.kdarm(S.editId); },0); }
F.action("kdasw",function(arg){ var x=String(arg).split(":"), k=x[0], r=rById(x[1]); if(!r) return; var W=KD.isShop(r)?"Laden":"Restaurant";
  var after=function(){ KD.loadRests(true).then(reopen); };
  if(k==="active"){ var still=r.isActive!==false; var go=function(){ KD.api("admin/restaurants/"+encodeURIComponent(r.id),{method:"PATCH",body:{isActive:!still}}).then(function(j){ var e=KD.err(j); if(e) return F.toast(e,true); F.toast(still?r.name+" wurde stillgelegt":r.name+" ist wieder aktiv"); after(); }); };
    if(still) F.confirm("„"+r.name+"“ stilllegen? "+W+" verschwindet von kochdu, alle Daten bleiben erhalten.","Stilllegen",go,true); else go(); return; }
  if(k==="soon"){ var n=!r.comingSoon; KD.api("admin/restaurants/"+encodeURIComponent(r.id),{method:"PATCH",body:{comingSoon:n}}).then(function(j){ var e=KD.err(j); if(e) return F.toast(e,true); F.toast(n?r.name+" steht jetzt auf Coming Soon":r.name+" ist jetzt bestellbar – Öffnungszeiten prüfen!"); after(); }); return; }
  if(k==="home"){ var h=!r.hiddenFromHome; KD.api("admin/restaurants/"+encodeURIComponent(r.id),{method:"PATCH",body:{hiddenFromHome:h}}).then(function(j){ var e=KD.err(j); if(e) return F.toast(e,true); F.toast(h?r.name+" erscheint nicht mehr auf der Startseite":r.name+" erscheint wieder auf der Startseite"); after(); }); return; }
  if(k==="bill"){ var ex=!r.billingExclude; var go2=function(){ KD.api("admin/billing/run",{body:{setBilling:{slug:r.slug,exclude:ex}}}).then(function(j){ var e=KD.err(j); if(e) return F.toast(e,true); F.toast(ex?r.name+" wird nicht mehr abgerechnet":r.name+" wird wieder abgerechnet"); after(); }); };
    if(ex) F.confirm("„"+r.name+"“ dauerhaft von der monatlichen Bar-Abrechnung ausnehmen?","Ausnehmen",go2); else go2(); return; }
});
F.action("kdaprov",function(id){ var r=rById(id); if(!r) return; S.editId=r.id;
  ui.formModal("Provision – „"+esc(r.name)+"“",ui.fld("Provision in %","rate",r.provisionRate!=null?String(Math.round(r.provisionRate*10000)/100):"",{type:"number",step:"0.01",min:0,max:100,auto:true,hint:"Anteil vom Speisenumsatz ohne Service- und Liefergebühr, brutto inkl. 20 % USt. Gilt für neue Bestellungen."}),"kdaProv"); });
F.form("kdaProv",function(f){ var r=rById(S.editId), v=ui.num(f,"rate"); if(!r) return; if(v==null||v<0||v>100) return F.toast("Bitte einen Wert zwischen 0 und 100 eingeben",true);
  KD.api("admin/provision",{body:{slug:r.slug,provisionRate:Math.round(v*100)/10000}}).then(function(j){ var e=KD.err(j); if(e) return F.toast(e,true); F.toast("Provision gespeichert"); KD.drop("kda:abr"); KD.loadRests(true).then(reopen); }); });
F.action("kdabmail",function(id){ var r=rById(id); if(!r) return; S.editId=r.id;
  ui.formModal("Rechnungs-E-Mail – „"+esc(r.name)+"“",ui.fld("E-Mail für Rechnungen und Monatsbericht","email",r.billingEmail||"",{type:"email",auto:true,hint:"Leer lassen = Bestell-Mail des Lokals"+(r.orderEmail?" ("+r.orderEmail+")":"")+"."}),"kdaBmail"); });
F.form("kdaBmail",function(f){ var r=rById(S.editId); if(!r) return; var em=ui.fv(f,"email");
  KD.api("admin/billing/run",{body:{setBilling:{slug:r.slug,email:em||null}}}).then(function(j){ var e=KD.err(j); if(e) return F.toast(e,true); F.toast("Rechnungs-E-Mail gespeichert"); KD.drop("kda:mr"); KD.loadRests(true).then(reopen); }); });
F.action("kdadel",function(id){ var r=rById(id); if(!r) return; S.editId=r.id; var W=KD.isShop(r)?"Laden":"Restaurant";
  ui.formModal(W+" löschen – „"+esc(r.name)+"“",'<p><b>'+esc(r.name)+'</b> wird komplett gelöscht – mit allen Produkten, Kategorien, Lieferzonen, Zugängen und <b>allen Bestellungen</b>. Das lässt sich nicht rückgängig machen.</p>'+
    (r.isActive!==false?'<p class="muted">Nur vorübergehend zumachen? Dann lieber stilllegen.</p>':'')+
    ui.fld("Zum Bestätigen „"+r.name+"“ abtippen","bestaetigung","",{auto:true}),"kdaDel",{danger:true,ok:"Endgültig löschen"}); });
F.form("kdaDel",function(f){ var r=rById(S.editId); if(!r) return; if(ui.fv(f,"bestaetigung")!==r.name) return F.toast("Name stimmt nicht überein",true);
  F.closeModal(); KD.api("admin/restaurants/"+encodeURIComponent(r.id),{method:"DELETE"}).then(function(j){ var e=KD.err(j); if(e) return F.toast("Fehler: "+e,true); F.toast(r.name+" wurde gelöscht"); S.editId=""; KD.drop(); KD.loadRests(true); }); });

/* ======================================================================
   Abrechnung
   ====================================================================== */
function abrMain(){
  var key="kda:abr:"+S.month, d=KD.get(key,"admin/abrechnung?month="+S.month,S.month===MONTHS[0].key?60e3:10*60e3), w=ui.wait(d,key), isCur=S.month===MONTHS[0].key;
  var tools='<div class="kdx-tools"><select class="f kda-msel" id="kdaMonth">'+MONTHS.map(function(m){ return '<option value="'+m.key+'"'+(m.key===S.month?' selected':'')+'>'+esc(m.label)+'</option>'; }).join("")+'</select>'+
    '<label class="kdx-check"><input type="checkbox" id="kdaOnlyRev"'+(S.onlyRev?' checked':'')+'><span>nur mit Umsatz</span></label>'+(isCur?'<span class="muted">Laufender Monat – Zahlen ändern sich noch.</span>':'')+'</div>';
  if(!w[1]) return tools+w[0];
  var all=w[1].restaurants||[], rows=all.filter(function(r){ return !S.onlyRev||r.provTotal>0||(r.ordersOnline+r.ordersCash)>0; });
  var s={orders:0,revenue:0,paid:0,open:0,total:0,refunded:0,refundOpen:0,rejFee:0};
  rows.forEach(function(r){ s.orders+=r.ordersOnline+r.ordersCash; s.revenue+=+r.revenue||0; s.paid+=+r.provOnline||0; s.open+=+r.openBalance||0; s.total+=+r.provTotal||0; s.refunded+=+r.refunded||0; s.refundOpen+=+r.refundOpen||0; s.rejFee+=+r.rejectedFeeKept||0; });
  var kp=F.nk.kpis([{lbl:"Provision gesamt",val:F.eur(s.total),sub:"brutto inkl. 20 % USt"},{lbl:"Bereits bezahlt",val:F.eur(s.paid),sub:"über Onlinezahlungen",tone:"ok"},
    {lbl:"Offen",val:F.eur(s.open),sub:"Bar-Provision"+(s.rejFee>0?" abzgl. Gutschriften":""),tone:s.open>0.005?"warn":""},{lbl:"Bestellungen",val:num(s.orders),sub:"Umsatz "+F.eur(s.revenue)}]);
  var notes=[], upd=rows.filter(function(r){ return r.mollie==="connect_update"; }), nc=all.filter(function(r){ return r.onlineWithoutConnect; });
  nc.forEach(function(r){ notes.push('<div class="kda-note bad">'+F.svg("alertCircle")+'<span><b>'+esc(r.name)+'</b>: Online-Zahlung ohne Mollie Connect – Geld läuft über FS Creative (Auszahlung an das Lokal nötig, siehe Rechnungslauf „Auszahlung“).</span></div>'); });
  if(upd.length) notes.push('<div class="kda-note warn">'+F.svg("link")+'<span><b>'+upd.length+'</b> Lokal'+(upd.length>1?"e müssen":" muss")+' Mollie neu verbinden (für Rückerstattungen): '+esc(upd.map(function(r){ return r.name; }).join(", "))+'</span></div>');
  if(s.refundOpen>0) notes.push('<div class="kda-note bad">'+F.svg("alertCircle")+'<span><b>'+s.refundOpen+'</b> abgelehnte Bestellung'+(s.refundOpen>1?"en":"")+' mit offener Rückerstattung – in den Bestellungen des Lokals nachholen.</span></div>');
  if(s.rejFee>0) notes.push('<div class="kda-note">'+F.svg("alertCircle")+'<span>Bei abgelehnten Connect-Bestellungen hat Mollie '+F.eur(s.rejFee)+' Provision einbehalten. Das ist als <b>Gutschrift</b> mit der offenen Provision verrechnet (Spalte „Offen“).</span></div>');
  var MO={connect:["Connect","ok"],connect_update:["Neu verbinden","warn"],direct:["Direkt (kochdu)","glow"]};
  var tr=rows.map(function(r){ var m=MO[r.mollie];
    return '<tr>'+ui.td("Lokal",'<b>'+esc(r.name)+'</b><div class="sub">'+pct(r.provisionRate)+' · '+(r.businessType==="SHOP"?"Laden":"Gastro")+'</div>')+
      ui.td("Bestellungen",num(r.ordersOnline+r.ordersCash)+'<div class="sub">'+r.ordersOnline+' online · '+r.ordersCash+' bar</div>',true)+
      ui.td("Umsatz",eur(r.revenue),true)+
      ui.td("Provision online",'<span class="ok-t">'+eur(r.provOnline)+'</span><div class="sub">bezahlt</div>',true)+
      ui.td("Offen",'<b class="'+(r.openBalance>0.005?"warn-t":r.openBalance<-0.005?"ok-t":"muted")+'">'+eur(Math.abs(r.openBalance))+'</b><div class="sub">'+(r.rejectedFeeKept>0?F.eur(r.provCash)+" bar − "+F.eur(r.rejectedFeeKept)+" Gutschr.":"")+(r.openBalance<-0.005?" · Guthaben":r.rejectedFeeKept>0?"":"offen")+'</div>',true)+
      ui.td("Erstattet",(r.refunded>0?eur(r.refunded):'<span class="muted">–</span>')+(r.refundOpen>0?'<div>'+pill(r.refundOpen+" offen","bad")+'</div>':''),true)+
      ui.td("Mollie",(m?pill(m[0],m[1]):'<span class="muted">–</span>')+(r.onlineWithoutConnect?'<div>'+pill("ohne Connect","bad")+'</div>':''))+
      ui.td("Bericht",'<span class="kdx-row"><a class="btn sm" href="'+esc(exportUrl(r.slug,S.month,"pdf"))+'" target="_blank" rel="noopener">PDF</a><a class="btn sm" href="'+esc(exportUrl(r.slug,S.month,"csv"))+'">CSV</a></span>')+'</tr>'; });
  if(rows.length>1) tr.push('<tr class="kda-sum">'+ui.td("","<b>Summe</b>")+ui.td("Bestellungen","<b>"+num(s.orders)+"</b>",true)+ui.td("Umsatz","<b>"+eur(s.revenue)+"</b>",true)+ui.td("Provision online",'<b class="ok-t">'+eur(s.paid)+'</b>',true)+ui.td("Offen",'<b class="warn-t">'+eur(s.open)+'</b>',true)+ui.td("Erstattet","<b>"+(s.refunded>0?eur(s.refunded):"–")+"</b>",true)+'<td></td><td></td></tr>');
  return tools+kp+(notes.length?'<div class="kda-notes">'+notes.join("")+'</div>':'')+
    ui.table(["Lokal",">Bestellungen",">Umsatz",">Provision online",">Offen",">Erstattet","Mollie","Bericht"],tr,"Keine Umsätze in diesem Monat")+
    '<p class="pl-note">Provision = Speisenumsatz ohne Service-/Liefergebühr × Satz (bei Connect: tatsächlich von Mollie einbehaltener Betrag). Abgelehnte Bestellungen zählen nicht. Onlinezahlungen gelten als bereits bezahlt, offen ist nur die Provision auf Barzahlungen.</p>';
}
/* Monatsberichte: wer hat ihn bekommen, erneut senden */
function abrReports(){
  var key="kda:mr:"+S.month, d=KD.get(key,"admin/monthly-reports?month="+S.month,5*60e3), w=ui.wait(d,key);
  var tools='<div class="kdx-tools"><select class="f kda-msel" id="kdaMonth">'+MONTHS.map(function(m){ return '<option value="'+m.key+'"'+(m.key===S.month?' selected':'')+'>'+esc(m.label)+'</option>'; }).join("")+'</select><span class="muted">Der Monatsbericht geht am Monatsende automatisch an jedes Lokal.</span></div>';
  if(!w[1]) return tools+w[0];
  var list=w[1].restaurants||[];
  return tools+ui.table(["Lokal","Verschickt","Ginge jetzt an",""],list.map(function(x){
    return '<tr>'+ui.td("Lokal",'<b>'+esc(x.name)+'</b><div class="sub">/'+esc(x.slug)+'</div>')+
      ui.td("Verschickt",x.sentAt?ui.dt(x.sentAt)+'<div class="sub">an '+esc(x.sentTo||"?")+'</div>':'<span class="muted">noch nicht</span>')+
      ui.td("Ginge jetzt an",x.wouldSendTo?esc(x.wouldSendTo)+(x.billingEmail?'<div class="sub">Rechnungs-Mail</div>':x.orderEmail?'<div class="sub">Bestell-Mail</div>':''):'<span class="warn-t">keine Adresse</span>')+
      ui.td("",'<button type="button" class="btn sm" data-act="kdamr:'+esc(x.slug)+'">Erneut senden</button>')+'</tr>'; }),"Keine Lokale");
}
F.action("kdamr",function(slug){ var x=(((KD.cache["kda:mr:"+S.month]||{}).data||{}).restaurants||[]).find(function(y){ return y.slug===slug; })||{slug:slug,name:slug}; S.mrSlug=slug;
  ui.formModal("Monatsbericht senden – „"+esc(x.name)+"“",'<p>Bericht für <b>'+esc((MONTHS.find(function(m){ return m.key===S.month; })||{}).label||S.month)+'</b> noch einmal an das Lokal schicken.</p>'+
    ui.fld("Rechnungs-E-Mail (optional ändern)","email",x.billingEmail||"",{type:"email",hint:"Leer lassen und nichts ändern = an "+(x.wouldSendTo||"die hinterlegte Adresse")+". Eine neue Adresse wird dauerhaft als Rechnungs-Mail gespeichert."}),"kdaMr",{ok:"Senden"}); });
F.form("kdaMr",function(f){ var x=(((KD.cache["kda:mr:"+S.month]||{}).data||{}).restaurants||[]).find(function(y){ return y.slug===S.mrSlug; })||{}; var em=ui.fv(f,"email"), b={slug:S.mrSlug,month:S.month,send:true};
  if(em!==(x.billingEmail||"")) b.email=em||null;
  F.closeModal(); F.toast("Wird gesendet …");
  KD.api("admin/monthly-reports",{body:b}).then(function(j){ var e=KD.err(j)||(j&&j.billing&&j.billing.ok===false?j.billing.error:""); if(e) return F.toast(e,true); F.toast("Monatsbericht verschickt"); KD.drop("kda:mr"); if(b.email!==undefined) KD.loadRests(true); F.render(); }); });

/* Rechnungslauf (Buchhaltung im Cockpit) */
function abrRun(){
  var res=S.runRes;
  var form='<form data-form="kdaRun" class="kda-run"><div class="grid2">'+
    '<label class="fl">Monat<select class="f" name="month">'+MONTHS.slice(1).map(function(m){ return '<option value="'+m.key+'"'+(m.key===(S.runMonth||MONTHS[1].key)?' selected':'')+'>'+esc(m.label)+'</option>'; }).join("")+'</select></label>'+
    ui.fld("Lokale auslassen","exclude",S.runEx||"",{ph:"z. B. taverna, esszimmer",hint:"Slugs oder Namensteile, mit Komma getrennt"})+'</div>'+
    '<div class="kda-parts">'+[["cash","Barzahlungsrechnungen","Provision auf Barzahlungen je Lokal"],["online","Online-Sammelrechnung","Mollie-Connect-Provisionen"],["payout","Auszahlung","Gutschrift, wenn Online-Geld über FS Creative lief"]].map(function(p){
      var on=!S.runParts||S.runParts.indexOf(p[0])>-1; return '<label class="kdx-check"><input type="checkbox" name="p_'+p[0]+'"'+(on?' checked':'')+'><span>'+esc(p[1])+'<em>'+esc(p[2])+'</em></span></label>'; }).join("")+
    '<label class="kdx-check"><input type="checkbox" name="send"'+(S.runSend===false?'':' checked')+'><span>Barzahlungsrechnungen fertigstellen und mailen<em>Aus = nur Entwürfe in der Buchhaltung</em></span></label>'+
    '<label class="kdx-check"><input type="checkbox" name="noRej"'+(S.runNoRej?' checked':'')+'><span>Keine Gutschrift für einbehaltene Gebühren bei abgelehnten Bestellungen</span></label></div>'+
    '<div class="kdx-tools"><button class="btn primary"'+(S.runBusy?' disabled':'')+'>'+F.svg("eye")+(S.runBusy?"Rechnet …":"Probelauf")+'</button>'+
    (res&&res.dry&&!res.error?'<button type="button" class="btn danger" data-act="kdarunreal"'+(S.runBusy?' disabled':'')+'>Jetzt wirklich abrechnen</button>':'')+
    '<span class="muted">Der Probelauf legt nichts an. Normal läuft die Abrechnung automatisch (Bar am Monatsende, Online am 1.–3.).</span></div></form>';
  return form+(res?runResult(res):"");
}
function runResult(r){
  if(r.error&&!r.cash&&!r.online&&!r.payout) return '<div class="kda-note bad">'+F.svg("alertCircle")+'<span>'+esc(r.error)+'</span></div>';
  var head='<div class="kda-note'+(r.ok===false?' bad':r.dry?'':' ok')+'">'+F.svg(r.dry?"eye":"checkCircle")+'<span><b>'+(r.dry?"Probelauf":"Abrechnung")+' '+esc(r.month||"")+'</b>'+(r.skipped?" – "+esc(r.skipped):"")+(r.excluded&&r.excluded.length?" · ausgelassen: "+esc(r.excluded.join(", ")):"")+(r.error?" · "+esc(r.error):"")+'</span></div>';
  var st=function(l){ return l.error?'<span class="bad-t">'+esc(l.error)+'</span>':l.skipped?'<span class="muted">'+esc(l.skipped)+'</span>':l.created||l.docId?pill(l.docType||"angelegt","ok"):r.dry?pill("würde angelegt","info"):""; };
  var sec=function(title,part,amt){ if(!part) return ""; var ls=part.lines||[];
    return '<h3 class="kda-h3">'+esc(title)+(part.totalGross!=null?' · '+F.eur(part.totalGross):'')+'</h3>'+(part.header?'<p class="muted">'+esc(part.header)+'</p>':'')+(part.skipped?'<p class="muted">'+esc(part.skipped)+'</p>':'')+(part.note?'<p class="muted">'+esc(part.note)+'</p>':'')+
      (ls.length?ui.table(["Lokal",">Bestellungen",">Betrag","Status"],ls.map(function(l){ return '<tr>'+ui.td("Lokal",'<b>'+esc(l.name||l.restaurant)+'</b>')+ui.td("Bestellungen",num(l.orders!=null?l.orders:(l.cnt!=null?l.cnt:l.onCnt)),true)+ui.td("Betrag",eur(amt(l)),true)+ui.td("Status",st(l))+'</tr>'; }),""):'<p class="muted">Nichts abzurechnen.</p>'); };
  return head+sec("Online-Sammelrechnung",r.online,function(l){ return l.gross; })+sec("Barzahlungsrechnungen",r.cash,function(l){ return l.gross; })+sec("Auszahlungen",r.payout,function(l){ return l.payout; });
}
function runBody(f,dry){ var parts=["cash","online","payout"].filter(function(p){ return f?ui.fv(f,"p_"+p):(S.runParts||[]).indexOf(p)>-1; });
  if(f){ S.runMonth=ui.fv(f,"month"); S.runEx=ui.fv(f,"exclude"); S.runParts=parts; S.runSend=!!ui.fv(f,"send"); S.runNoRej=!!ui.fv(f,"noRej"); }
  return {monthKey:S.runMonth||MONTHS[1].key,only:S.runParts,excludeRestaurants:String(S.runEx||"").split(",").map(function(x){ return x.trim(); }).filter(Boolean),dry:dry,send:S.runSend!==false,noRejectedCredit:!!S.runNoRej}; }
function doRun(b){ S.runBusy=true; F.render();
  KD.api("admin/billing/run",{body:b}).then(function(j){ S.runBusy=false; S.runRes=j||{error:"Keine Antwort"}; if(!b.dry){ F.toast(j&&j.ok!==false?"Abrechnung erstellt":"Abrechnung mit Fehlern",j&&j.ok===false); KD.drop("kda:abr"); } F.render(); })
    .catch(function(){ S.runBusy=false; F.toast("Keine Verbindung zum Server",true); F.render(); }); }
F.form("kdaRun",function(f){ var b=runBody(f,true); if(!b.only.length) return F.toast("Bitte mindestens einen Teil auswählen",true); S.runRes=null; doRun(b); });
F.action("kdarunreal",function(){ var b=runBody(null,false), lbl=(MONTHS.find(function(m){ return m.key===b.monthKey; })||{}).label||b.monthKey;
  ui.formModal("Abrechnung "+esc(lbl)+" wirklich erstellen?",'<p>Legt die Belege in der Cockpit-Buchhaltung an'+(b.send&&b.only.indexOf("cash")>-1?' und <b>mailt die Barzahlungsrechnungen an die Lokale</b>':'')+'. Bereits Abgerechnetes wird übersprungen.</p>'+ui.fld("Zum Bestätigen „ABRECHNEN“ eintippen","ok","",{auto:true}),"kdaRunReal",{danger:true,ok:"Abrechnen"}); });
F.form("kdaRunReal",function(f){ if(ui.fv(f,"ok").toUpperCase()!=="ABRECHNEN") return F.toast("Bitte „ABRECHNEN“ eintippen",true); F.closeModal(); doRun(runBody(null,false)); });

/* Mollie-Bericht: Connect-Provision vs. Direktzahlungen in einem Zeitraum */
function abrMollie(){
  var t=new Date(), f0=new Date(t.getFullYear(),t.getMonth(),1);
  var from=S.mrFrom||ymd(f0), to=S.mrTo||ymd(t), key="kda:mol:"+from+":"+to, d=KD.get(key,"admin/mollie-report?from="+from+"&to="+to,5*60e3), w=ui.wait(d,key);
  var tools='<div class="kdx-tools"><label class="kda-dr">Von <input class="f" type="date" id="kdaMolFrom" value="'+esc(from)+'"></label><label class="kda-dr">bis <input class="f" type="date" id="kdaMolTo" value="'+esc(to)+'"></label></div>';
  if(!w[1]) return tools+w[0];
  var x=w[1], ART={mollie_connect:"Mollie Connect",mollie:"Mollie direkt (kochdu)"};
  return tools+F.nk.kpis([{lbl:"Connect-Provision",val:F.eur((x.connect||{}).provision),sub:num((x.connect||{}).anzahl)+" Bestellungen · von Mollie einbehalten"},{lbl:"Direkt über kochdu",val:F.eur((x.direkt||{}).umsatz),sub:num((x.direkt||{}).anzahl)+" Bestellungen · Geld bei FS Creative",tone:(x.direkt||{}).anzahl>0?"warn":""}])+
    ui.table(["Lokal","Art",">Bestellungen",">Umsatz",">Provision"],(x.zeilen||[]).map(function(z){ return '<tr>'+ui.td("Lokal",'<b>'+esc(z.name)+'</b>')+ui.td("Art",esc(ART[z.art]||z.art))+ui.td("Bestellungen",num(z.anzahl),true)+ui.td("Umsatz",eur(z.umsatz),true)+ui.td("Provision",eur(z.provision),true)+'</tr>'; }),"Keine Onlinezahlungen im Zeitraum");
}
F.listen("change","#kdaMolFrom",function(el){ S.mrFrom=el.value; F.render(); });
F.listen("change","#kdaMolTo",function(el){ S.mrTo=el.value; F.render(); });

function vAbr(){
  var SECS=[["uebersicht","Provisionen"],["berichte","Monatsberichte"],["lauf","Rechnungslauf"],["mollie","Mollie-Bericht"]];
  var body=S.sec==="berichte"?abrReports():S.sec==="lauf"?abrRun():S.sec==="mollie"?abrMollie():abrMain();
  var sub={uebersicht:"Provisionen aller Lokale je Monat · PDF/CSV für die Buchhaltung",berichte:"Monatsberichte an die Lokale",lauf:"Belege in der Cockpit-Buchhaltung anlegen",mollie:"Onlinezahlungen nach Zahlungsweg"}[S.sec];
  return ui.card("Abrechnung",ui.seg("kdasec",S.sec,SECS),body,{sub:sub});
}
F.action("kdasec",function(v){ S.sec=v; keep(); F.render(); });
F.listen("change","#kdaMonth",function(el){ S.month=el.value; F.render(); });
F.listen("change","#kdaOnlyRev",function(el){ S.onlyRev=!!el.checked; keep(); F.render(); });

/* ---------- Registrierung ---------- */
KD.tab({id:"k-start",scope:"plattform",label:"Übersicht",hint:"Plattform auf einen Blick",icon:"chart",order:1,render:vStart});
KD.tab({id:"k-rest",scope:"plattform",label:"Restaurants",hint:"Alle Betriebe verwalten",icon:"building",order:2,render:function(){ return restView(false); }});
KD.tab({id:"k-laeden",scope:"plattform",label:"Läden",hint:"Alle Shops verwalten",icon:"box",order:3,render:function(){ return restView(true); }});
KD.tab({id:"k-abr",scope:"plattform",label:"Abrechnung",hint:"Provisionen je Lokal",icon:"receipt",order:4,render:vAbr});

F.css(
  '.kda-h3{margin:16px 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--ink-3)}'+
  '.kda-dr{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--ink-3)}.kda-dr input{width:auto}'+
  '.kda-pv{margin-top:12px}.kda-bars{display:grid;gap:6px}.kda-bar{display:grid;grid-template-columns:minmax(90px,150px) 1fr 64px;align-items:center;gap:10px;font-size:13px}'+
  '.kda-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink-2,inherit)}.kda-bar b{text-align:right}.kda-bar u{display:block;height:14px;border-radius:99px;background:var(--sunk);overflow:hidden;text-decoration:none}'+
  '.kda-bar s{display:block;height:100%;border-radius:99px;background:var(--glow);text-decoration:none}.kda-bar s.lite{background:color-mix(in srgb,var(--glow) 55%,transparent)}'+
  '.kda-mini{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}.kda-mini span{display:grid;gap:2px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--sunk);font-size:12.5px;color:var(--ink-3)}.kda-mini b{font-size:20px;color:var(--ink)}'+
  '.kda-tile{grid-template-columns:auto 1fr auto;align-items:center;gap:10px}.kda-tile span{display:grid;gap:2px;min-width:0}.kda-tile em{font-style:normal;font-size:12.5px;color:var(--ink-3)}.kda-sc{font-style:normal;font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3)}'+
  '.kda-rgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-top:14px}'+
  '.kda-rc{display:grid;gap:10px;align-content:start;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--sunk)}.kda-rc.off{opacity:.72}'+
  '.kda-rh{display:flex;gap:12px;align-items:center;min-width:0}.kda-rt{display:grid;min-width:0}.kda-rt b{font-size:15.5px}.kda-rt .muted{font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.kda-tags{display:flex;flex-wrap:wrap;gap:5px}.kda-info{margin:0;font-size:12.5px;color:var(--ink-3)}.kda-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}'+
  '.kda-set{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}.kda-set span{display:grid;gap:2px;font-size:12.5px;color:var(--ink-3)}.kda-set b{font-size:14.5px;color:var(--ink)}'+
  '.kda-slug{display:flex;align-items:center;gap:0;border:1px solid var(--line);border-radius:10px;overflow:hidden}.kda-slug span{padding:0 10px;color:var(--ink-3);font-size:13px;white-space:nowrap}.kda-slug input{border:0!important;border-radius:0!important;flex:1}'+
  '.kda-msel{width:auto;min-width:200px}.kda-notes{display:grid;gap:6px;margin:12px 0}.kda-note{display:flex;gap:10px;align-items:flex-start;padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--sunk);font-size:13.5px;margin:10px 0}'+
  '.kda-note svg{width:17px;height:17px;flex:none;margin-top:1px}.kda-note.bad{border-color:color-mix(in srgb,var(--bad,#dc2626) 45%,transparent)}.kda-note.bad svg{color:var(--bad,#dc2626)}.kda-note.warn{border-color:color-mix(in srgb,var(--warn,#d97706) 45%,transparent)}.kda-note.warn svg{color:var(--warn,#d97706)}.kda-note.ok svg{color:var(--ok,#16a34a)}'+
  '.view-kochdu .btn.sm{padding:5px 10px;font-size:12.5px;min-height:0}.kda-sum td{border-top:2px solid var(--line)}.kda-run{display:grid;gap:12px}.kda-run .grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.kda-parts{display:grid;gap:2px}'+
  '@media (max-width:640px){.kda-run .grid2{grid-template-columns:1fr}.kda-bar{grid-template-columns:90px 1fr 48px}}'
);
})();
