/* kochdu im Cockpit – Betrieb: Übersicht, Bestellungen, Umsatz, Zahlungen, Rabatte, Bewertungen
   (Simon 14.12.2026, portiert aus fs-order components/admin: AdminDashboard, AdminOrders, AdminStats,
   AdminPaymentMethods, AdminDiscounts, AdminFeedback). Gleiche kochdu-Schnittstellen wie kochdu.at/admin. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, KD=F.KD; if(!KD) return;
var ui=KD.ui;

/* ---------- Hilfen ---------- */
function eur(n){ return ui.money(+n||0); }
function n2(n){ return (+n||0).toFixed(2).replace(".",","); }
function today(){ return F.ymd(new Date()); }
function shift(days){ var d=new Date(); d.setDate(d.getDate()+days); return F.ymd(d); }
function enc(s){ return encodeURIComponent(s); }
function fail(j){ F.toast(KD.err(j)||"Hat nicht geklappt",true); }
function call(path,opts){ return KD.api(path,opts).then(function(j){ var e=KD.err(j); if(e) throw {kd:e}; return j; }); }
function onErr(x){ F.toast((x&&x.kd)||"Keine Verbindung zum Server",true); }
function dLong(iso){ var d=new Date(String(iso).slice(0,10)+"T12:00:00"); return isNaN(d)?"":d.toLocaleDateString("de-AT",{day:"numeric",month:"long",year:"numeric"}); }
function dWd(iso){ var d=new Date(String(iso).slice(0,10)+"T12:00:00"); return isNaN(d)?iso:d.toLocaleDateString("de-AT",{weekday:"short",day:"numeric",month:"numeric"}); }
function stars(r){ r=Math.round(+r||0); var s=""; for(var i=1;i<=5;i++) s+='<span class="'+(i<=r?"on":"")+'">★</span>'; return '<span class="kde-stars" aria-label="'+r+' von 5 Sternen">'+s+'</span>'; }
function bars(days,valKey,lblFn){ var max=1; days.forEach(function(d){ max=Math.max(max,+d[valKey]||0); });
  return '<div class="kde-bars">'+days.map(function(d){ var v=+d[valKey]||0; return '<div class="kde-bar"><em>'+(v>0?Math.round(v):"")+'</em><i style="height:'+Math.max(3,v/max*96)+'px"></i><span>'+esc(lblFn(d))+'</span></div>'; }).join("")+'</div>'; }

var S={ ord:{range:"day",date:today(),to:"",st:"all",q:"",open:null,busy:""}, stat:{preset:0,from:today(),to:today(),month:""},
  fb:{r:0}, pay:{slug:"",draft:null}, ueb:{all:false}, cur:null };

/* =====================================================================
   Übersicht (AdminDashboard)
   ===================================================================== */
function kpi(lbl,val,sub,tone){ return {lbl:esc(lbl),val:val,sub:sub?esc(sub):"",tone:tone||"",hero:false}; }
function vUeber(ctx){
  var r=ctx.r, sl=r.slug;
  var tdy=KD.get("e:dash:"+sl+":t","admin/stats?slug="+enc(sl),60000);
  var from=shift(-6), to=today();
  var wk=KD.get("e:dash:"+sl+":w","admin/stats?slug="+enc(sl)+"&from="+from+"&to="+to,120000);
  var w=ui.wait(tdy,"e:dash:"+sl+":t"); var out;
  if(!w[1]) out=w[0];
  else { var s=w[1], rc=+r.ratingCount||0;
    out=F.nk.kpis([
      {lbl:"Bestellungen heute",val:String(+s.totalOrders||0),sub:(+s.pending>0?s.pending+" offen":"keine offen"),hero:true,act:"kdtab:b-best"},
      kpi("Umsatz heute (netto)",eur(s.revenueExclFees)),
      kpi("Ø Bestellwert",eur(s.avgOrderValue)),
      kpi("Bewertung",rc>0?"★ "+(+r.avgRating||0).toFixed(1):"–",rc>0?rc+" Bewertungen":"noch keine")
    ])+F.nk.kpis([
      kpi("Barzahlung heute",eur(s.cashRevenueExcl),(+s.cashOrders||0)+" Bestellungen"),
      kpi("Online heute",eur(s.onlineRevenueExcl),(+s.onlineOrders||0)+" Bestellungen"),
      kpi("Servicegebühren",eur(s.totalServiceFees)),
      kpi("Liefergebühren",eur(s.totalDeliveryFees))
    ].map(function(o){ o.hero=false; return o; }));
    var wv=wk&&!wk.__err?wk:null;
    if(wv&&wv.byDay&&wv.byDay.length) out+=ui.card("Umsatz letzte 7 Tage (netto)","",bars(wv.byDay,"revenueExcl",function(d){ return String(d.date).slice(8,10)+"."+String(d.date).slice(5,7); }));
    if(wv&&wv.topProducts&&wv.topProducts.length) out+=ui.card("Top-Produkte (7 Tage)","",'<ol class="kde-top">'+wv.topProducts.slice(0,5).map(function(p){ return '<li><span>'+esc(p.name)+'</span><em>'+(+p.count||0)+'× · '+eur(p.revenue)+'</em></li>'; }).join("")+'</ol>');
  }
  /* Plattform-Blick (nur Global-Admin im Original): Nutzer nach Gerät + alle Restaurants heute */
  out+=allView();
  return out;
}
function allView(){
  if(!S.ueb.all) return ui.card("Alle Restaurants – heute",'<button class="btn" data-act="kdeall">'+F.svg("chart")+'Laden</button>',
    '<p class="muted">Umsatz, Provision und Mollie-Status aller Restaurants für heute, dazu registrierte Nutzer nach Gerät. Lädt jedes Restaurant einzeln, dauert daher ein paar Sekunden.</p>',{sub:"Plattform-Blick"});
  var pf=KD.get("e:dash:plat","admin/user-platforms",300000), html="";
  if(pf&&!pf.__err){ var tot=+pf.total||0, it=[["iOS (Apple)",+pf.ios||0],["Android",+pf.android||0],["Web / Desktop",+pf.web||0]];
    html+=ui.card("Registrierte Nutzer nach Plattform ("+tot+")","",'<div class="kde-plat">'+it.map(function(x){ return '<div><span>'+esc(x[0])+'</span><b>'+x[1]+'</b><em>'+(tot?Math.round(x[1]/tot*100):0)+' %</em></div>'; }).join("")+'</div><p class="muted kde-sm">Zählung je Nutzer nach zuletzt genutztem Gerät; ohne App-Anmeldung = Web.</p>'); }
  var rows=S.ueb.rows;
  if(!rows) return html+ui.card("Alle Restaurants – heute","",ui.loading("Restaurants werden einzeln geladen …"));
  var tr=0,tp=0,to=0,tpend=0; rows.forEach(function(x){ tr+=x.revenue; tp+=x.provision; to+=x.orders; tpend+=x.pending; });
  html+=ui.card("Alle Restaurants – heute",'<button class="btn icon" data-act="kdeall:neu" title="Neu laden" aria-label="Neu laden">'+F.svg("refresh")+'</button>',
    F.nk.kpis([{lbl:"Umsatz gesamt (netto)",val:eur(tr),hero:true},{lbl:"Deine Provision",val:eur(tp),tone:"ok"},{lbl:"Bestellungen",val:String(to),sub:tpend>0?tpend+" offen":"keine offen"}])+
    '<div class="kdx-grid">'+rows.map(function(x){ return '<button type="button" class="kdx-tile" data-act="kdgo:b-ueber~'+esc(x.slug)+'"><div class="kdx-row" style="justify-content:space-between"><b>'+esc(x.name)+'</b>'+F.nk.pill(x.online?"Online":"Offline",x.online?"ok":"bad")+'</div>'+
      '<div class="kdx-row kde-sb"><span>'+x.orders+' Best.</span><span>'+eur(x.revenue)+'</span></div><div class="kdx-row kde-sb muted"><span>'+(x.pending>0?x.pending+" offen":"–")+'</span><span class="'+(x.connected?"ok-t":"warn-t")+'">'+(x.connected?"Mollie verbunden":"Mollie offen")+'</span></div></button>'; }).join("")+'</div>');
  return html;
}
function loadAll(){
  S.ueb.rows=null; F.renderSoon();
  KD.api("restaurants").then(function(list){
    list=Array.isArray(list)?list:[]; var out=[];
    return list.reduce(function(p,r){ return p.then(function(){
      return Promise.all([KD.api("admin/stats?slug="+enc(r.slug)),KD.api("payment-methods?slug="+enc(r.slug)).catch(function(){ return {}; })]).then(function(a){
        var s=a[0]||{}; if(KD.err(s)) return; out.push({slug:r.slug,name:r.name,online:!!r.isOnline,orders:+s.totalOrders||0,revenue:+s.revenueExclFees||0,provision:+s.provision||0,pending:+s.pending||0,connected:!!(a[1]&&a[1].mollieConnected)}); }).catch(function(){}); }); },Promise.resolve())
      .then(function(){ S.ueb.rows=out; F.renderSoon(); });
  }).catch(function(){ S.ueb.rows=[]; F.renderSoon(); });
}
F.action("kdeall",function(a){ S.ueb.all=true; if(a==="neu") KD.drop("e:dash:plat"); loadAll(); });

/* =====================================================================
   Bestellungen (AdminOrders)
   ===================================================================== */
var ST={PENDING:["Ausstehend","warn"],ACCEPTED:["Angenommen","info"],READY:["Bereit","ok"],DELIVERED:["Geliefert","glow"],REJECTED:["Abgelehnt","bad"]};
var PAY={cash:"Barzahlung",mollie:"Onlinezahlung",wimo:"WIMO",credit:"kochdu-Guthaben"};
function ordQs(){ var o=S.ord;
  if(o.range==="custom") return "from="+o.date+"&to="+(o.to||o.date);
  if(o.range==="day") return "date="+o.date;
  return "from="+shift(o.range==="7"?-6:-29)+"&to="+today(); }
function ordKey(sl){ return "e:ord:"+sl+":"+ordQs(); }
function ordList(sl){ return KD.get(ordKey(sl),"admin/orders?slug="+enc(sl)+"&"+ordQs(),30000); }
function ordReload(sl){ KD.drop("e:ord:"+sl); KD.drop("e:dash:"+sl); F.renderSoon(); }
function canRefund(o){ return o.paymentMethod==="mollie"&&!!o.molliePaymentId&&(o.paymentProvider==="mollie"||o.paymentProvider==="mollie_connect"); }
function rest(o){ return Math.max(0,Math.round(((+o.total||0)-(+o.refundedAmount||0))*100)/100); }
function ordFind(id){ var l=S.cur&&KD.cache[ordKey(S.cur)]; l=l&&Array.isArray(l.data)?l.data:[]; return l.find(function(o){ return o.id===id; }); }
function feeCap(sl){ var s=KD.get("e:set:"+sl,"admin/settings?slug="+enc(sl),300000); return s&&!s.__err?(+s.serviceFeeMaxEur||0):0; }

function vBest(ctx){
  var r=ctx.r, sl=r.slug, o=S.ord; S.cur=sl;
  var data=ordList(sl), cap=feeCap(sl);
  var rs=KD.get("e:mref:"+sl,"mollie/refund-status?slug="+enc(sl),600000);
  var banner=rs&&!rs.__err&&rs.needsReconnect?'<div class="kde-banner"><span class="nk-pill warn">Update</span><span>Für neue Rückerstattungsfunktionen und Mollie-Gebühren/Auszahlungen im Monatsbericht mit Mollie erneut verbinden.</span><a class="btn" href="https://kochdu.at/api/mollie/connect?slug='+enc(sl)+'" target="_blank" rel="noopener">'+F.svg("link")+'Mit Mollie neu verbinden</a></div>':"";
  var list=Array.isArray(data)?data:[];
  var umsatz=list.filter(function(x){ return x.status!=="REJECTED"; }).reduce(function(s,x){ return s+(+x.total||0); },0);
  var tools='<div class="kdx-tools kde-ordtools">'+
    '<input class="f" type="date" id="kdeOd" value="'+esc(o.date)+'" aria-label="Datum"><span class="muted">bis</span><input class="f" type="date" id="kdeOt" value="'+esc(o.to)+'" aria-label="Bis-Datum">'+
    ui.seg("kdeor",o.range,[["day","Tag"],["7","7 Tage"],["30","30 Tage"]])+
    '<span class="nk-pill ok kde-sum">Umsatz: '+eur(umsatz)+'</span></div>'+
    '<div class="kdx-tools">'+ui.search("kdeOq",o.q,"Name oder Nummer suchen …")+
    ui.seg("kdeos",o.st,[["all","Alle",list.length]].concat(Object.keys(ST).map(function(k){ return [k,ST[k][0],list.filter(function(x){ return x.status===k; }).length]; })))+'</div>';
  var w=ui.wait(data,ordKey(sl)); var body;
  if(!w[1]) body=w[0];
  else {
    var q=o.q.toLowerCase();
    var fl=list.filter(function(x){ return (o.st==="all"||x.status===o.st)&&(!q||String(x.orderNumber).indexOf(q)>=0||String(x.customerName||"").toLowerCase().indexOf(q)>=0); });
    body=fl.length?'<div class="kde-ords">'+fl.map(function(x){ return ordCard(x,cap,ctx.shop); }).join("")+'</div>':F.nk.empty("inbox","Keine Bestellungen im gewählten Zeitraum","");
  }
  return banner+ui.card("","",tools)+body;
}
function ordCard(x,cap,shop){
  var sc=ST[x.status]||ST.PENDING, op=S.ord.open===x.id, busy=S.ord.busy===x.id;
  var sf=+x.serviceFee||0, sfc=cap>0?Math.min(sf,cap):sf, totc=(+x.total||0)-(sf-sfc);
  var refOpen=x.refundError&&x.status==="REJECTED"&&rest(x)>0, refd=+x.refundedAmount||0;
  var d=new Date(x.createdAt);
  var head='<button type="button" class="kde-oh" data-act="kdeo:'+esc(x.id)+'" aria-expanded="'+op+'"><div class="kde-oht"><div class="kdx-row"><b>#'+esc(x.orderNumber)+'</b>'+F.nk.pill(sc[0],sc[1])+F.nk.pill(x.type==="PICKUP"?"Abholung":"Lieferung",x.type==="PICKUP"?"ok":"info")+'<span class="kde-cn">'+esc(x.customerName||"")+'</span>'+
    (refOpen?F.nk.pill("Erstattung offen","bad"):"")+(refd>0?F.nk.pill("erstattet","warn"):"")+'</div>'+
    '<div class="muted kde-sm">'+esc([x.customerPhone,x.type==="DELIVERY"?x.customerAddress:"",x.customerEmail].filter(Boolean).join(" · "))+(x.customerPhone||x.customerEmail?" · ":"")+esc(PAY[x.paymentMethod]||x.paymentMethod||"—")+'</div></div>'+
    '<div class="kde-ohr"><b>'+eur(totc)+'</b><span class="muted kde-sm">'+esc(isNaN(d)?"":d.toLocaleDateString("de-AT",{day:"2-digit",month:"2-digit",year:"2-digit"})+" · "+d.toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}))+'</span>'+F.svg("chevD")+'</div></button>';
  if(!op) return '<div class="kde-ord">'+head+'</div>';
  var dis=busy?" disabled":"";
  var shopBar="";
  if(shop){ var amStueck=(x.items||[]).some(function(it){ return String(it.variantName||"").indexOf("Am Stück")===0; });
    shopBar='<div class="kdx-tools kde-ob">'+(x.readyAt?F.nk.pill("🗓 "+esc(x.readyAt),"info"):"")+
      (amStueck?'<button class="btn" data-act="kdeend:'+esc(x.id)+'"'+dis+'>⚖️ Endpreis</button>':"")+
      '<button class="btn" data-act="kdeter:'+esc(x.id)+'"'+dis+'>'+F.svg("clock")+(x.readyAt?"Termin ändern":"Termin setzen")+'</button>'+
      (x.status==="PENDING"?'<button class="btn" data-act="kdess:'+esc(x.id)+'~ACCEPTED"'+dis+'>✓ Annehmen</button>':"")+
      (x.status==="ACCEPTED"||x.status==="PENDING"?'<button class="btn" data-act="kdess:'+esc(x.id)+'~READY"'+dis+'>Bereit</button>':"")+
      (x.status!=="DELIVERED"&&x.status!=="REJECTED"?'<button class="btn primary" data-act="kdess:'+esc(x.id)+'~DELIVERED"'+dis+'>'+(x.type==="DELIVERY"?"Zugestellt":"Abgeholt")+'</button>':"")+
      (x.status!=="REJECTED"?'<button class="btn danger" data-act="kdess:'+esc(x.id)+'~REJECTED"'+dis+'>Ablehnen</button>':"")+'</div>'; }
  var items=(x.items||[]).map(function(it){ return '<div class="kde-li"><span>'+(+it.quantity||0)+'× '+esc((it.product&&it.product.name)||"–")+(it.variantName?' <em>('+esc(it.variantName)+')</em>':"")+'</span><b>'+eur(it.totalPrice)+'</b></div>'; }).join("");
  var sub=x.subtotal!=null?+x.subtotal:((+x.total||0)-sf-(+x.deliveryFee||0));
  var rab=Math.round(((+x.subtotal||0)+sf+(+x.deliveryFee||0)-(+x.total||0))*100)/100;
  var sums='<div class="kde-sums"><div><span>Zwischensumme</span><span>'+eur(sub)+'</span></div>'+(x.subtotal!=null&&rab>0.004?'<div class="ok-t"><span>Rabatt</span><span>− '+eur(rab)+'</span></div>':"")+
    (sf>0?'<div><span>Servicegebühr</span><span>'+eur(sfc)+'</span></div>':"")+((+x.deliveryFee||0)>0?'<div><span>Liefergebühr</span><span>'+eur(x.deliveryFee)+'</span></div>':"")+
    '<div class="kde-tot"><span>Gesamt</span><span>'+eur(totc)+'</span></div></div>';
  var acts='<div class="kdx-tools kde-oa">'+(refOpen?'<span class="nk-pill bad" title="'+esc(x.refundError)+'">Erstattung offen – '+esc(x.refundError)+'</span>':"")+(refd>0?F.nk.pill(eur(refd)+" erstattet","warn"):"")+
    (canRefund(x)&&rest(x)>0?'<button class="btn" data-act="kderef:'+esc(x.id)+'"'+dis+'>↩︎ Rückerstatten</button>':"")+
    '<button class="btn primary" data-act="kderec:'+esc(x.id)+'"'+dis+'>'+F.svg("refresh")+(busy?"Arbeitet …":"Gebühren neu berechnen")+'</button></div>'+
    '<div class="kdx-tools kde-oa"><label class="kde-stl"><span class="muted">Status:</span><select class="f kde-stsel" data-id="'+esc(x.id)+'"'+dis+'>'+Object.keys(ST).map(function(k){ return '<option value="'+k+'"'+(k===x.status?" selected":"")+'>'+ST[k][0]+'</option>'; }).join("")+'</select></label>'+
    '<button class="btn danger" data-act="kdedel:'+esc(x.id)+'"'+dis+'>'+F.svg("trash")+'Löschen</button></div>';
  return '<div class="kde-ord open">'+head+'<div class="kde-ob">'+shopBar+items+sums+acts+'</div></div>';
}
F.action("kdeo",function(id){ S.ord.open=S.ord.open===id?null:id; F.render(); });
F.action("kdeor",function(k){ S.ord.range=k; if(k==="day") S.ord.date=today(); S.ord.to=""; F.render(); });
F.action("kdeos",function(k){ S.ord.st=k; F.render(); });
F.listen("change","#kdeOd",function(el){ S.ord.date=el.value||today(); S.ord.range=S.ord.to?"custom":"day"; F.render(); });
F.listen("change","#kdeOt",function(el){ S.ord.to=el.value; S.ord.range=el.value?"custom":"day"; F.render(); });
F.listen("input","#kdeOq",function(el){ S.ord.q=el.value; clearTimeout(S._qt); S._qt=setTimeout(F.render,200); });
function withBusy(id,p){ S.ord.busy=id; F.render(); return p.then(function(j){ S.ord.busy=""; ordReload(S.cur); return j; },function(x){ S.ord.busy=""; F.render(); onErr(x); }); }
F.action("kderec",function(id){ var o=ordFind(id); if(!o) return;
  F.confirm("Gebühren für #"+o.orderNumber+" aus der aktuell hinterlegten Servicegebühr (%) + Liefergebühr (€) neu berechnen und speichern?","Neu berechnen",function(){
    withBusy(id,call("admin/recompute-order",{body:{orderId:id}})).then(function(j){ if(j) F.toast("Gebühren neu berechnet"); }); }); });
F.listen("change",".kde-stsel",function(el){ var id=el.getAttribute("data-id"), st=el.value;
  withBusy(id,call("admin/orders",{method:"PATCH",body:{id:id,status:st}})).then(function(j){ if(!j) return; F.toast(j.refunded?"€ "+n2(j.refunded)+" automatisch über Mollie zurückerstattet":"Status geändert"); }); });
F.action("kdedel",function(id){ var o=ordFind(id); if(!o) return;
  F.confirm("Bestellung #"+o.orderNumber+" wirklich endgültig löschen?","Endgültig löschen",function(){
    withBusy(id,call("admin/orders",{method:"DELETE",body:{id:id}})).then(function(j){ if(j){ S.ord.open=null; F.toast("Bestellung gelöscht"); } }); },true); });
F.action("kderef",function(id){ var o=ordFind(id); if(!o) return; var r=rest(o); S.refId=id;
  ui.formModal("Rückerstattung über Mollie – #"+esc(o.orderNumber),
    '<p>An <b>'+esc(o.customerName||"den Kunden")+'</b>. Bereits erstattet: '+eur(o.refundedAmount||0)+'.</p>'+
    ui.fld("Betrag in Euro (höchstens "+n2(r)+")","amount",r.toFixed(2),{type:"number",step:"0.01",min:"0.01",max:r.toFixed(2),auto:true}),"kdeRef",{ok:"Weiter"}); });
F.form("kdeRef",function(f){ var o=ordFind(S.refId); if(!o) return F.closeModal(); var r=rest(o), a=ui.num(f,"amount");
  if(a===null||!isFinite(a)||a<=0||a>r+0.001) return F.toast("Bitte einen Betrag zwischen 0,01 und "+n2(r)+" eingeben.",true);
  F.closeModal();
  F.confirm("€ "+n2(a)+" an "+(o.customerName||"den Kunden")+" zurückerstatten? Das kann nicht rückgängig gemacht werden.","€ "+n2(a)+" erstatten",function(){
    withBusy(o.id,call("admin/orders/refund",{body:{id:o.id,amount:a}})).then(function(j){ if(j) F.toast("Rückerstattung über € "+n2(a)+" ausgelöst"); }); },true); });
/* Laden: Status über die Küchen-Schnittstelle (wie im Original), Ablehnen mit Grund per Mail */
F.action("kdess",function(arg){ var x=String(arg).split("~"), id=x[0], st=x[1], o=ordFind(id); if(!o) return;
  if(st==="REJECTED"){ S.rejId=id; ui.formModal("Bestellung #"+esc(o.orderNumber)+" ablehnen",ui.fld("Grund der Ablehnung (geht per Mail an den Kunden)","reason","",{type:"textarea",rows:3,auto:true}),"kdeRej",{ok:"Ablehnen",danger:true}); return; }
  withBusy(id,call("kitchen/orders/"+enc(id),{method:"PATCH",body:{status:st}})).then(function(j){ if(j) F.toast("Status geändert"); }); });
F.form("kdeRej",function(f){ var g=ui.fv(f,"reason"); if(!g) return F.toast("Bitte einen Grund angeben.",true); F.closeModal(); var id=S.rejId;
  withBusy(id,call("kitchen/orders/"+enc(id),{method:"PATCH",body:{status:"REJECTED",reason:g}})).then(function(j){ if(j) F.toast("Bestellung abgelehnt"); }); });
F.action("kdeend",function(id){ var o=ordFind(id); if(!o) return; var cur=+o.total||0; S.endId=id;
  ui.formModal("Endpreis – #"+esc(o.orderNumber),ui.fld("Tatsächlicher Endbetrag in Euro (höchstens "+n2(cur)+")","val",cur.toFixed(2),{type:"number",step:"0.01",min:"0.01",max:cur.toFixed(2),auto:true}),"kdeEnd"); });
F.form("kdeEnd",function(f){ var v=ui.num(f,"val"); if(v===null||!isFinite(v)||v<=0) return F.toast("Bitte einen gültigen Betrag eingeben.",true); F.closeModal(); var id=S.endId;
  withBusy(id,call("kitchen/orders/"+enc(id),{method:"PATCH",body:{finalTotal:v}})).then(function(j){ if(j) F.toast("Endpreis gespeichert"); }); });
F.action("kdeter",function(id){ var o=ordFind(id); if(!o) return; var p=String(o.readyAtRaw||"").split("|"); S.terId=id;
  ui.formModal((o.type==="DELIVERY"?"Liefertermin":"Abholtermin")+" festlegen",'<p class="muted">Bestellung #'+esc(o.orderNumber)+' – der Kunde bekommt den Termin per Mail.</p>'+
    ui.fld("Tag","d",p[0]||today(),{type:"date"})+'<div class="grid2">'+ui.fld("Von","a",p[1]||"10:00",{type:"time"})+ui.fld("Bis","b",p[2]||"12:00",{type:"time"})+'</div>',"kdeTer",{ok:"Speichern & melden"}); });
F.form("kdeTer",function(f){ var dd=ui.fv(f,"d"), a=ui.fv(f,"a"), b=ui.fv(f,"b"); if(!dd||!a) return F.toast("Tag und Uhrzeit angeben.",true);
  var d=new Date(dd+"T00:00:00"), wt=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  var lbl=wt+" "+String(d.getDate()).padStart(2,"0")+"."+String(d.getMonth()+1).padStart(2,"0")+"."+d.getFullYear()+", "+a+(b?" - "+b:"")+" Uhr";
  F.closeModal(); var id=S.terId;
  withBusy(id,call("kitchen/orders/"+enc(id),{method:"PATCH",body:{readyAt:lbl,readyAtRaw:dd+"|"+a+"|"+b}})).then(function(j){ if(j) F.toast("Termin gespeichert und gemeldet"); }); });

/* =====================================================================
   Umsatz (AdminStats)
   ===================================================================== */
var PRE=[["Heute",0],["Gestern",1],["7 Tage",7],["30 Tage",30],["90 Tage",90],["Dieses Jahr",365]];
function months(){ var out=[], d=new Date(); d.setDate(1); for(var i=0;i<13;i++){ out.push([d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),d.toLocaleDateString("de-AT",{month:"long",year:"numeric"})+(i===0?" (laufend)":"")]); d.setMonth(d.getMonth()-1); } return out; }
function vUmsatz(ctx){
  var sl=ctx.r.slug, s=S.stat, ms=months(); if(!s.month) s.month=ms[1][0];
  var exp=function(fmt){ return "/admin/api/kochdu/admin/export?slug="+enc(sl)+"&month="+s.month+"&format="+fmt; };
  var bh=ui.card("Monatsbericht für die Buchhaltung","",'<p class="muted">Alle Bestellungen mit Zahlungsart, USt 10 %/20 %, Gebühren, Rückerstattungen und kochdu-Provision – zum Weitergeben an den Steuerberater.</p>'+
    '<div class="kdx-tools"><select class="f" id="kdeMon" aria-label="Monat">'+ms.map(function(m){ return '<option value="'+m[0]+'"'+(m[0]===s.month?" selected":"")+'>'+esc(m[1])+'</option>'; }).join("")+'</select>'+
    '<a class="btn primary" href="'+exp("pdf")+'" target="_blank" rel="noopener">'+F.svg("download")+'PDF</a><a class="btn" href="'+exp("csv")+'">'+F.svg("download")+'CSV</a></div>');
  var ctl=ui.card("Zeitraum","",'<div class="kdx-tools">'+ui.seg("kdepr",String(s.preset),PRE.map(function(p,i){ return [String(i),p[0]]; }))+'</div>'+
    '<div class="kdx-tools" style="margin-top:10px"><span class="muted">Von</span><input class="f" type="date" id="kdeSf" value="'+esc(s.from)+'"><span class="muted">bis</span><input class="f" type="date" id="kdeSt" value="'+esc(s.to)+'">'+
    '<span class="muted kde-sm">'+esc(s.from===s.to?dLong(s.from):F.de(s.from)+" – "+F.de(s.to))+'</span></div>');
  var key="e:stat:"+sl+":"+s.from+":"+s.to, st=KD.get(key,"admin/stats?slug="+enc(sl)+"&from="+s.from+"&to="+s.to,60000), w=ui.wait(st,key);
  if(!w[1]) return bh+ctl+w[0];
  var x=w[1];
  if(!(+x.totalOrders)) return bh+ctl+F.nk.empty("chart","Keine Bestellungen im gewählten Zeitraum","");
  var out=bh+ctl+F.nk.kpis([
    {lbl:"Umsatz exkl. Gebühren",val:eur(x.revenueExclFees),sub:"Speisen & Getränke (brutto)",hero:true},
    {lbl:"Bestellungen",val:String(+x.totalOrders||0),sub:(+x.delivered||0)+" geliefert · "+(+x.rejected||0)+" abgelehnt"},
    {lbl:"Ø Bestellwert",val:eur(x.avgOrderValue),sub:"inkl. Gebühren"},
    {lbl:"Servicegebühren",val:eur(x.totalServiceFees),sub:(+x.totalDeliveryFees>0?"+ € "+n2(x.totalDeliveryFees)+" Liefergebühr":"")}]);
  if(x.byDay&&x.byDay.length){ var mx=1; x.byDay.forEach(function(d){ mx=Math.max(mx,+d.revenueExcl||0); });
    var mk="e:moll:"+sl+":"+s.from+":"+s.to, mo=KD.get(mk,"admin/mollie-report?slug="+enc(sl)+"&from="+s.from+"&to="+s.to,300000), mb="";
    if(mo&&!mo.__err){ var c=mo.connect||{anzahl:0,provision:0}, dr=mo.direkt||{anzahl:0,umsatz:0};
      if(+c.anzahl||+dr.anzahl) mb='<h3 class="kde-h3">Mollie</h3><div class="kde-info"><p>Über Mollie Connect: <b>'+(+c.anzahl||0)+'</b> Zahlungen · Provision direkt an kochdu: <b>'+eur(c.provision)+'</b></p><p class="kde-sm">Direkt über das kochdu-Konto: '+(+dr.anzahl||0)+' Zahlungen · '+eur(dr.umsatz)+' (davon zahlst du das Lokal aus)</p></div>'; }
    var row=function(l,v,cls){ return '<div class="'+(cls||"")+'"><span>'+l+'</span><span>'+v+'</span></div>'; };
    out+=ui.card("Tagesumsatz","",'<div class="kde-hbars">'+x.byDay.map(function(d){ var v=+d.revenueExcl||0; return '<div><span>'+esc(dWd(d.date))+'</span><u><s style="width:'+Math.max(v>0?2:0,v/mx*100)+'%"></s></u><b>'+eur(v)+'</b><em>'+(+d.orders||0)+' Bst.</em></div>'; }).join("")+'</div>'+mb+
      '<h3 class="kde-h3">Abrechnung</h3><div class="kde-sums">'+row("Barzahlungen exkl. Gebühren",eur(x.cashRevenueExcl))+row("Onlinezahlungen exkl. Gebühren",eur(x.onlineRevenueExcl))+
      row("<b>Summe exkl. Gebühren</b>","<b>"+eur(x.revenueExclFees)+"</b>","kde-div")+row("Servicegebühren","+ "+eur(x.totalServiceFees),"ok-t")+(+x.totalDeliveryFees>0?row("Liefergebühren","+ "+eur(x.totalDeliveryFees),"info-t"):"")+
      row("Summe inkl. Gebühren",eur(x.totalRevenue),"kde-tot")+'</div>'); }
  if(+x.provision>0) out+=ui.card("kochdu-Gebühr",'<b class="kde-big">'+eur(x.provision)+'</b>','<p class="muted">'+((+x.provisionRate||0)*100).toFixed(1).replace(".",",")+' % vom Umsatz exkl. Gebühren</p>');
  if(x.topProducts&&x.topProducts.length) out+=ui.card("Top-Produkte","",'<ol class="kde-top">'+x.topProducts.slice(0,10).map(function(p){ return '<li><span>'+esc(p.name)+'</span><em>'+(+p.count||0)+'× · '+eur(p.revenue)+'</em></li>'; }).join("")+'</ol>');
  return out;
}
F.action("kdepr",function(i){ i=+i; var p=PRE[i]; if(!p) return; S.stat.preset=i; var t=today();
  if(p[1]===0){ S.stat.from=t; S.stat.to=t; } else if(p[1]===1){ S.stat.from=S.stat.to=shift(-1); } else { S.stat.from=shift(-p[1]+1); S.stat.to=t; } F.render(); });
F.listen("change","#kdeSf",function(el){ if(el.value){ S.stat.from=el.value; S.stat.preset=-1; F.render(); } });
F.listen("change","#kdeSt",function(el){ if(el.value){ S.stat.to=el.value; S.stat.preset=-1; F.render(); } });
F.listen("change","#kdeMon",function(el){ S.stat.month=el.value; F.render(); });

/* =====================================================================
   Zahlungen (AdminPaymentMethods)
   ===================================================================== */
var METH=[["payCash","Barzahlung","Zahlung bei Abholung oder Lieferung.","wallet"],["payMollie","Mollie (Online-Zahlung)","Kreditkarte, EPS, Apple Pay u. a. Jedes Restaurant verbindet sein eigenes Mollie-Konto.","card"],["payWimo","WIMO-Gutscheine","Gutscheine der Wirtschaft Montafon (WIMO).","tag"]];
function vZahl(ctx){
  var sl=ctx.r.slug, key="e:pay:"+sl, d=KD.get(key,"payment-methods?slug="+enc(sl)), w=ui.wait(d,key);
  if(!w[1]) return w[0];
  var x=w[1];
  if(S.pay.slug!==sl||!S.pay.draft){ S.pay.slug=sl; S.pay.draft={payCash:x.payCash!==undefined&&x.payCash!==null?!!x.payCash:true,payMollie:!!x.payMollie,payWimo:!!x.payWimo,mollieSoon:x.mollieSoon===true,sevdeskContactId:x.sevdeskContactId||""}; S.pay.dirty=false; }
  var dr=S.pay.draft, none=!dr.payCash&&!dr.payMollie&&!dr.payWimo;
  var warn=dr.payMollie&&!x.mollieConnected?'<div class="kde-banner bad">'+F.svg("alertCircle")+'<span>Online-Zahlung ohne Mollie Connect – das Geld läuft über FS Creative. Unten das eigene Mollie-Konto verbinden, damit Zahlungen direkt beim Restaurant ankommen.</span></div>':"";
  var out=warn+ui.card("Zahlungsmöglichkeiten","",'<p class="muted">Welche Zahlungsarten werden den Kunden im Checkout angeboten? Pro Restaurant einzeln einstellbar.</p><div class="kde-sws">'+
    METH.map(function(m){ return ui.sw("kdepm:"+m[0],dr[m[0]],m[1],m[2]); }).join("")+ui.sw("kdepm:mollieSoon",dr.mollieSoon,"„Onlinezahlung folgt“ anzeigen","Online-Zahlung wird im Checkout angekündigt, ist aber noch nicht wählbar.")+'</div>'+
    (none?'<p class="bad-t kde-sm"><b>Mindestens eine Zahlungsart sollte aktiv sein, sonst kann nicht bestellt werden.</b></p>':""));
  out+=ui.card("Mollie-Konto verbinden","",'<p class="muted">Jedes Restaurant verbindet sein EIGENES Mollie-Konto – Online-Zahlungen dieses Restaurants gehen direkt auf dessen Konto, die kochdu-Provision wird automatisch abgezogen.</p>'+
    (x.mollieConnected?'<div class="kdx-tools">'+F.nk.pill("Verbunden"+(x.mollieOrgName?" – "+esc(x.mollieOrgName):""),"ok",true)+'<button class="btn danger" data-act="kdemd">Verbindung trennen</button></div>':
     x.mollieConfigured?'<a class="btn primary" href="https://kochdu.at/api/mollie/connect?slug='+enc(sl)+'" target="_blank" rel="noopener">Mit Mollie verbinden '+F.svg("external")+'</a><p class="muted kde-sm">Öffnet kochdu.at – dort musst du als Admin angemeldet sein. Nach dem Verbinden hier neu laden.</p>':
     '<p class="warn-t"><b>Mollie Connect ist serverseitig noch nicht konfiguriert.</b></p>'));
  out+='<form data-form="kdePay">'+ui.card("Buchhaltung","",ui.fld("Buchhaltungs-Kontakt-ID (Monatsrechnung)","sevdeskContactId",dr.sevdeskContactId,{ph:"leer = wird beim ersten Lauf automatisch angelegt",hint:"Optional. Leer lassen – beim ersten Abrechnungslauf wird der Kontakt in der Buchhaltung (FS-Cockpit) automatisch angelegt und die ID hier gespeichert."}))+
    '<div class="kdx-tools"><button class="btn primary">'+F.svg("check")+'Speichern</button>'+(S.pay.dirty?'<span class="warn-t kde-sm">Ungespeicherte Änderungen</span>':"")+'</div></form>';
  return out;
}
F.action("kdepm",function(k){ if(!S.pay.draft) return; var inp=document.querySelector('form[data-form="kdePay"] [name=sevdeskContactId]'); if(inp) S.pay.draft.sevdeskContactId=inp.value.trim(); S.pay.draft[k]=!S.pay.draft[k]; S.pay.dirty=true; F.render(); });
F.form("kdePay",function(f){ var sl=S.pay.slug, dr=S.pay.draft; if(!dr) return; dr.sevdeskContactId=ui.fv(f,"sevdeskContactId");
  call("payment-methods?slug="+enc(sl),{method:"PATCH",body:{payCash:dr.payCash,payMollie:dr.payMollie,payWimo:dr.payWimo,mollieSoon:!!dr.mollieSoon,sevdeskContactId:dr.sevdeskContactId}}).then(function(){ F.toast("Gespeichert"); S.pay.draft=null; KD.drop("e:pay:"+sl); F.renderSoon(); },onErr); });
F.action("kdemd",function(){ var sl=S.pay.slug;
  F.confirm("Mollie-Verbindung für dieses Restaurant trennen?","Trennen",function(){
    call("payment-methods?slug="+enc(sl),{method:"PATCH",body:{mollieDisconnect:true}}).then(function(){ F.toast("Mollie getrennt"); S.pay.draft=null; KD.drop("e:pay:"+sl); F.renderSoon(); },onErr); },true); });

/* =====================================================================
   Rabatte (AdminDiscounts)
   ===================================================================== */
var WD=["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"];
var TYP=[["percent","Prozent (%)"],["percent_min","% ab Mindesteinkauf"],["euro","Euro (€)"]];
var PLAN=[["always","Immer aktiv"],["weekday","Bestimmter Wochentag"],["biweekly","Zweiwöchentlich (ungerade KW)"],["monthly","Monatlich (bestimmter Tag)"],["daterange","Zeitraum"]];
function schedLabel(d){ switch(d.schedule){ case "always": return "Immer"; case "weekday": return WD[+d.weekday||0]; case "biweekly": return "Zweiwöchentlich"; case "monthly": return "Tag "+d.weekday+" des Monats"; case "daterange": return (d.dateFrom?F.de(d.dateFrom):"")+" – "+(d.dateTo?F.de(d.dateTo):""); default: return d.schedule||""; } }
function discs(sl){ return KD.get("e:disc:"+sl,"admin/discounts?slug="+enc(sl)); }
function cats(sl){ var c=KD.get("e:cats:"+sl,"admin/categories?slug="+enc(sl),300000); return Array.isArray(c)?c:[]; }
function vRabatte(ctx){
  var sl=ctx.r.slug, d=discs(sl); cats(sl); var w=ui.wait(d,"e:disc:"+sl); S.cur=sl;
  if(!w[1]) return w[0];
  var list=Array.isArray(w[1])?w[1]:[];
  var rows=list.map(function(x){ var wert=x.type==="euro"?"€ "+n2(x.value)+" Rabatt":(+x.value||0)+" % Rabatt"+(x.type==="percent_min"?" ab € "+n2(x.minOrder):"");
    return '<div class="kde-disc"><div><div class="kdx-row"><b>'+esc(x.title)+'</b>'+(x.active?F.nk.pill("aktiv","ok"):F.nk.pill("inaktiv","bad"))+'</div>'+
      '<div class="muted kde-sm">'+esc(wert)+' · '+esc(schedLabel(x))+' · '+(x.restaurantId?"nur dieses Restaurant":"alle Restaurants")+(x.categories&&x.categories.length?" · "+esc(x.categories.join(", ")):"")+' · Rabattsumme: '+eur(x.discountSum||0)+'</div></div>'+
      '<div class="kdx-row"><button class="btn icon" data-act="kdedi:'+esc(x.id)+'" title="Bearbeiten" aria-label="Bearbeiten">'+F.svg("edit")+'</button><button class="btn icon danger" data-act="kdedx:'+esc(x.id)+'" title="Löschen" aria-label="Löschen">'+F.svg("trash")+'</button></div></div>'; });
  return ui.card("Rabatt-Aktionen",'<button class="btn primary" data-act="kdedi:">'+F.svg("plus")+'Neuer Rabatt</button>',
    rows.length?'<div class="kde-discs">'+rows.join("")+'</div>':F.nk.empty("tag","Noch keine Rabatte","Mit „Neuer Rabatt“ eine Aktion anlegen, z. B. Montags 10 %."),{sub:list.length?list.length+" bestehend":"Aktionen trägt das Lokal"});
}
function discForm(x){ x=x||{title:"",type:"percent",value:0,active:true,schedule:"always",categories:[],minOrder:0};
  var cs=cats(S.cur), sel=x.categories||[];
  return ui.fld("Titel","title",x.title,{ph:"z. B. Montags-Rabatt",auto:true})+
    '<div class="grid2">'+ui.fld("Typ","type",x.type,{type:"select",opts:TYP})+ui.fld("Wert","value",x.value,{type:"number",step:"0.5",min:0})+'</div>'+
    '<div data-kdes="percent_min"'+(x.type==="percent_min"?"":" hidden")+'>'+ui.fld("Mindestbestellwert (€)","minOrder",x.minOrder||0,{type:"number",step:"0.5",min:0})+'</div>'+
    ui.fld("Zeitplan","schedule",x.schedule,{type:"select",opts:PLAN})+
    '<div data-kdes="weekday"'+(x.schedule==="weekday"?"":" hidden")+'>'+ui.fld("Wochentag","wd",x.schedule==="weekday"?(x.weekday==null?1:x.weekday):1,{type:"select",opts:WD.map(function(n,i){ return [String(i),n]; })})+'</div>'+
    '<div data-kdes="monthly"'+(x.schedule==="monthly"?"":" hidden")+'>'+ui.fld("Tag des Monats (1–31)","md",x.schedule==="monthly"?(x.weekday||1):1,{type:"number",min:1,max:31})+'</div>'+
    '<div class="grid2" data-kdes="daterange"'+(x.schedule==="daterange"?"":" hidden")+'>'+ui.fld("Von","dateFrom",x.dateFrom?String(x.dateFrom).slice(0,10):"",{type:"date"})+ui.fld("Bis","dateTo",x.dateTo?String(x.dateTo).slice(0,10):"",{type:"date"})+'</div>'+
    ui.fld("Aktiv","active",x.active,{type:"check"})+
    '<div><p class="kde-lbl">Kategorien <span class="muted">(leer = ganze Bestellung)</span></p><div class="kde-chips">'+(cs.length?cs.map(function(c){ return '<label class="kde-chip"><input type="checkbox" name="cat" value="'+esc(c.name)+'"'+(sel.indexOf(c.name)>-1?" checked":"")+'><span>'+esc(c.name)+'</span></label>'; }).join(""):'<span class="muted kde-sm">Keine Kategorien geladen</span>')+'</div></div>';
}
F.action("kdedi",function(id){ var l=(KD.cache["e:disc:"+S.cur]||{}).data; var x=id&&Array.isArray(l)?l.find(function(d){ return d.id===id; }):null; S.discId=x?x.id:null;
  ui.formModal(x?"Rabatt bearbeiten":"Neuer Rabatt",discForm(x),"kdeDisc"); });
F.listen("change",'form[data-form="kdeDisc"] select',function(el){ var f=el.form; if(!f) return; var t=f.elements.type.value, s=f.elements.schedule.value;
  [].forEach.call(f.querySelectorAll("[data-kdes]"),function(b){ var k=b.getAttribute("data-kdes"); b.hidden=!(k===t||k===s); }); });
F.form("kdeDisc",function(f){ var title=ui.fv(f,"title"); if(!title) return F.toast("Bitte einen Titel angeben.",true);
  var sch=ui.fv(f,"schedule"), b={title:title,type:ui.fv(f,"type"),value:ui.num(f,"value")||0,active:ui.fv(f,"active"),schedule:sch,
    categories:[].map.call(f.querySelectorAll('input[name=cat]:checked'),function(i){ return i.value; }),minOrder:ui.num(f,"minOrder")||0,slug:S.cur};
  if(sch==="weekday") b.weekday=+ui.fv(f,"wd"); if(sch==="monthly") b.weekday=ui.num(f,"md")||1;
  if(sch==="daterange"){ b.dateFrom=ui.fv(f,"dateFrom"); b.dateTo=ui.fv(f,"dateTo"); }
  if(S.discId) b.id=S.discId; F.closeModal();
  call("admin/discounts",{method:S.discId?"PATCH":"POST",body:b}).then(function(){ F.toast("Gespeichert"); KD.drop("e:disc:"+S.cur); F.renderSoon(); },onErr); });
F.action("kdedx",function(id){ F.confirm("Rabatt löschen?","Löschen",function(){
  call("admin/discounts?id="+enc(id),{method:"DELETE"}).then(function(){ F.toast("Rabatt gelöscht"); KD.drop("e:disc:"+S.cur); F.renderSoon(); },onErr); },true); });

/* =====================================================================
   Bewertungen (AdminFeedback, Sternebewertungen je Betrieb)
   ===================================================================== */
function vFeedback(ctx){
  var sl=ctx.r.slug, key="e:fb:"+sl, d=KD.get(key,"admin/feedback-list?type=ratings&slug="+enc(sl),120000), w=ui.wait(d,key);
  if(!w[1]) return w[0];
  var items=Array.isArray(w[1])?w[1]:[];
  if(!items.length) return F.nk.empty("star","Noch keine Bewertungen","");
  var avg=items.reduce(function(s,i){ return s+(+i.rating||0); },0)/items.length;
  var dist=[5,4,3,2,1].map(function(r){ return [r,items.filter(function(i){ return +i.rating===r; }).length]; });
  var fr=S.fb.r, fl=fr?items.filter(function(i){ return +i.rating===fr; }):items;
  var top='<div class="kde-fbtop"><div class="kde-avg"><b>'+avg.toFixed(1).replace(".",",")+'</b>'+stars(avg)+'<span class="muted">'+items.length+' Bewertung'+(items.length!==1?"en":"")+'</span></div>'+
    '<div class="kde-dist">'+dist.map(function(x){ return '<div><span>'+x[0]+'★</span><u><s style="width:'+(x[1]/items.length*100)+'%"></s></u><em>'+x[1]+'</em></div>'; }).join("")+'</div></div>';
  var seg=ui.seg("kdefb",String(fr),[["0","Alle",items.length]].concat(dist.map(function(x){ return [String(x[0]),x[0]+"★",x[1]]; })));
  var list=fl.length?'<div class="kde-fbl">'+fl.map(function(i){ var dd=new Date(i.createdAt);
    return '<div class="kde-fb"><div><div class="kdx-row">'+(i.rating?stars(i.rating):"")+'<b>'+esc(i.customerName||"")+'</b>'+(i.restaurantName?'<span class="nk-pill">'+esc(i.restaurantName)+'</span>':"")+'</div>'+
      '<div class="muted kde-sm">#'+esc(i.orderNumber)+' · '+(i.type==="PICKUP"?"Abholung":"Lieferung")+' · '+eur(i.total)+'</div>'+(i.feedbackComment?'<p class="kde-quote">„'+esc(i.feedbackComment)+'“</p>':"")+'</div>'+
      '<span class="muted kde-sm">'+esc(isNaN(dd)?"":dd.toLocaleDateString("de-AT"))+'</span></div>'; }).join("")+'</div>':F.nk.empty("star","Keine Bewertungen mit "+fr+" Sternen","");
  return ui.card("","",top)+'<div class="kdx-tools">'+seg+'</div>'+list;
}
F.action("kdefb",function(r){ S.fb.r=+r||0; F.render(); });

/* ---------- Anmelden ---------- */
KD.tab({id:"b-ueber",scope:"betrieb",order:100,label:"Übersicht",hint:"Zahlen und Trends",icon:"chart",render:vUeber});
KD.tab({id:"b-best",scope:"betrieb",order:101,label:"Bestellungen",hint:"Laufende und vergangene",icon:"inbox",render:vBest});
KD.tab({id:"b-umsatz",scope:"betrieb",order:130,label:"Umsatz",hint:"Auswertungen und Monatsbericht",icon:"chart",render:vUmsatz});
KD.tab({id:"b-zahl",scope:"betrieb",order:131,label:"Zahlungen",hint:"Bar, Mollie, WIMO",icon:"card",render:vZahl});
KD.tab({id:"b-rabatte",scope:"betrieb",order:132,label:"Rabatte",hint:"Aktionen",icon:"tag",render:vRabatte});
KD.tab({id:"b-feedback",scope:"betrieb",order:140,label:"Bewertungen",hint:"Was Gäste sagen",icon:"star",render:vFeedback});

F.css(
  '.kde-sm{font-size:12.5px}.kde-h3{margin:16px 0 8px;font-size:14px}.kde-big{font-size:24px}.kde-lbl{margin:0 0 6px;font-size:13px;font-weight:600}'+
  '.kde-banner{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 16px;border:1px solid var(--warn,#d97706);border-radius:14px;background:var(--sunk)}.kde-banner span:nth-child(2){flex:1;min-width:200px}.kde-banner.bad{border-color:var(--bad,#dc2626)}.kde-banner svg{width:18px;height:18px;flex:none}'+
  '.kde-bars{display:flex;align-items:flex-end;gap:6px;height:130px}.kde-bar{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:10.5px;color:var(--ink-3)}.kde-bar i{width:100%;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#9b7dff,#6645ef)}.kde-bar em{font-style:normal}'+
  '.kde-top{margin:0;padding:0;list-style:none;counter-reset:t}.kde-top li{counter-increment:t;display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:14px}.kde-top li:last-child{border:0}.kde-top li span:before{content:counter(t)". ";color:var(--ink-3)}.kde-top em{font-style:normal;color:var(--ink-3);white-space:nowrap}'+
  '.kde-plat{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}.kde-plat div{display:grid;gap:2px;padding:12px 14px;border-radius:12px;background:var(--sunk)}.kde-plat span{font-size:12px;color:var(--ink-3);font-weight:600}.kde-plat b{font-size:22px}.kde-plat em{font-style:normal;font-size:11.5px;color:var(--ink-3)}'+
  '.kde-sb{justify-content:space-between;font-size:13px}'+
  '.kde-ordtools{justify-content:flex-start}.kde-ordtools input[type=date]{width:auto}.kde-sum{margin-left:auto}'+
  '.kde-ords{display:grid;gap:8px}.kde-ord{border:1px solid var(--line);border-radius:14px;background:var(--panel);overflow:hidden}.kde-ord.open{border-color:var(--accent,#7c4ddb)}'+
  '.kde-oh{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;padding:12px 16px;cursor:pointer}.kde-oht{display:grid;gap:4px;min-width:0;flex:1}.kde-cn{font-weight:600}'+
  '.kde-ohr{display:flex;align-items:center;gap:10px;flex:none}.kde-ohr svg{width:16px;height:16px;transition:transform .2s;color:var(--ink-3)}.kde-ord.open .kde-ohr svg{transform:rotate(180deg)}'+
  '.kde-ob{border-top:1px solid var(--line);padding:12px 16px;background:var(--sunk);display:grid;gap:6px}.kde-ob .kde-ob{border:0;padding:0 0 6px;background:none}'+
  '.kde-li{display:flex;justify-content:space-between;gap:10px;font-size:14px;padding:2px 0}.kde-li em{font-style:normal;color:var(--ink-3)}'+
  '.kde-sums{display:grid;gap:2px;margin-top:6px;padding-top:8px;border-top:1px dashed var(--line);font-size:13.5px}.kde-sums>div{display:flex;justify-content:space-between;gap:10px;padding:3px 0}.kde-sums .kde-tot{font-weight:700;font-size:14.5px;padding-top:6px;border-top:1px solid var(--line)}.kde-sums .kde-div{border-top:1px solid var(--line);padding-top:6px}'+
  '.kde-oa{justify-content:flex-end;margin-top:6px}.kde-stl{display:flex;align-items:center;gap:6px}.kde-stl select{width:auto}'+
  '.kde-info{padding:12px 14px;border-radius:12px;background:var(--sunk);border:1px solid var(--line)}.kde-info p{margin:0}.kde-info p+p{margin-top:6px}'+
  '.kde-hbars{display:grid;gap:6px}.kde-hbars>div{display:grid;grid-template-columns:90px 1fr auto 44px;align-items:center;gap:10px;font-size:13px}.kde-hbars u{display:block;height:16px;border-radius:99px;background:var(--sunk);overflow:hidden;text-decoration:none}.kde-hbars s{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#6645ef,#9b7dff)}.kde-hbars em{font-style:normal;color:var(--ink-3);font-size:11.5px}'+
  '.kde-sws{display:grid;gap:8px;margin-top:10px}'+
  '.kde-discs{display:grid}.kde-disc{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}.kde-disc:last-child{border:0}.kde-disc>div:first-child{display:grid;gap:3px;min-width:0}'+
  '.kde-chips{display:flex;flex-wrap:wrap;gap:6px}.kde-chip{cursor:pointer}.kde-chip input{position:absolute;opacity:0;pointer-events:none}.kde-chip span{display:inline-block;padding:5px 11px;border-radius:99px;border:1px solid var(--line);font-size:13px}.kde-chip input:checked+span{background:var(--accent,#7c4ddb);border-color:var(--accent,#7c4ddb);color:#fff}.kde-chip input:focus-visible+span{outline:2px solid var(--accent,#7c4ddb)}'+
  '.kde-stars{letter-spacing:1px;color:var(--line)}.kde-stars .on{color:#f59e0b}'+
  '.kde-fbtop{display:grid;grid-template-columns:auto 1fr;gap:24px;align-items:center}.kde-avg{display:grid;justify-items:center;gap:4px;padding:6px 18px}.kde-avg b{font-size:46px;line-height:1;color:#f59e0b}.kde-avg .kde-stars{font-size:20px}'+
  '.kde-dist{display:grid;gap:6px}.kde-dist div{display:grid;grid-template-columns:28px 1fr 28px;align-items:center;gap:10px;font-size:13px}.kde-dist u{display:block;height:9px;border-radius:99px;background:var(--sunk);overflow:hidden;text-decoration:none}.kde-dist s{display:block;height:100%;background:#f59e0b;border-radius:99px}.kde-dist em{font-style:normal;color:var(--ink-3)}'+
  '.kde-fbl{display:grid;gap:8px}.kde-fb{display:flex;justify-content:space-between;gap:14px;padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}.kde-fb>div{display:grid;gap:4px}.kde-quote{margin:4px 0 0;padding:10px 14px;border-radius:10px;background:var(--sunk);font-size:14px;line-height:1.5}'+
  '@media (max-width:640px){.kde-fbtop{grid-template-columns:1fr}.kde-oh{flex-direction:column;align-items:stretch}.kde-ohr{justify-content:space-between}.kde-sum{margin-left:0}.kde-hbars>div{grid-template-columns:70px 1fr auto}.kde-hbars em{display:none}.kde-disc{align-items:flex-start}}'
);
})();
