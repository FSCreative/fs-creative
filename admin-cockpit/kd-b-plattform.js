/* kochdu im Cockpit – Plattform: Globale Einstellungen, E-Mail-Texte, Rabattcodes, Bewertungen
   (Simon 14.12.2026: kompletter kochdu-Global-Admin ins Cockpit). Portiert aus kochdu:
     components/admin/AdminGlobalSettings.tsx (+ AdminPageviewStats.tsx), AdminMailTexts.tsx,
     AdminDiscountCodes.tsx, AdminFeedbackGlobal.tsx.
   Schnittstellen (über F.KD.api → kochdu /api/…):
     admin/provision GET/POST {slug, provisionRate 0–1} · admin/stats?slug&from&to · admin/pageview-stats?from&to
     admin/mail-texts GET {defs,values} / POST {values} · admin/discount-codes GET/POST/PATCH/DELETE?id=
     admin/feedback-list (Sternebewertungen) · admin/feedback-list?type=feedback (Textfeedback + App-Feedback) */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, KD=F.KD; if(!KD) return;
var ui=KD.ui;

function ymd(d){ return d.toISOString().slice(0,10); }
function daysAgo(n){ var d=new Date(); d.setDate(d.getDate()-n); return ymd(d); }
function n2(v){ return (+v||0).toLocaleString("de-AT",{minimumFractionDigits:2,maximumFractionDigits:2}); }
function stars(r,big){ r=+r||0; var s=""; for(var i=1;i<=5;i++) s+='<span class="'+(i<=r?'on':'')+'">★</span>'; return '<span class="kdb-stars'+(big?' big':'')+'" aria-label="'+r+' von 5 Sternen">'+s+'</span>'; }
function restsOnly(){ return (KD.rests||[]).filter(function(r){ return !KD.isShop(r); }); }

/* ======================================================================
   Globale Einstellungen: kochdu-Gebühr je Restaurant, Gebühren gesamt, Seitenaufrufe
   ====================================================================== */
var G={ edits:{}, saving:"", saved:"",
  fFrom:ymd(new Date()), fTo:ymd(new Date()), fSlug:"__all__", fPreset:0, fRes:null, fBusy:false, fKey:"",
  pFrom:daysAgo(29), pTo:ymd(new Date()), pPreset:3 };
var PRESETS=[["Heute",0],["Gestern",1],["7 Tage",7],["30 Tage",30],["90 Tage",90],["Dieses Jahr",365]];

function provRows(){ var d=KD.get("kdb:prov","admin/provision"); if(!d||d.__err) return d; return d.restaurants||[]; }

function feesLoad(rows){
  var key=G.fFrom+"|"+G.fTo+"|"+G.fSlug+"|"+rows.length; if(G.fKey===key||G.fBusy) return; G.fKey=key; G.fBusy=true;
  var targets=G.fSlug==="__all__"?rows.map(function(r){ return r.slug; }):[G.fSlug];
  Promise.all(targets.map(function(s){ return KD.api("admin/stats?slug="+encodeURIComponent(s)+"&from="+G.fFrom+"&to="+G.fTo).catch(function(){ return null; }); }))
    .then(function(res){ var p=0,rv=0,o=0,miss=0; res.forEach(function(d){ if(d&&!KD.err(d)){ p+=+d.provision||0; rv+=+d.revenueExclFees||0; o+=+d.delivered||0; } else miss++; });
      G.fRes={provision:Math.round(p*100)/100,revenueExcl:Math.round(rv*100)/100,orders:o,miss:miss}; G.fBusy=false; if(F.current==="kochdu") F.renderSoon(); });
}
function applyPreset(days,which){
  var t=new Date(), from, to=ymd(t);
  if(days===0) from=to; else if(days===1){ from=to=daysAgo(1); }
  else from=which==="p"?daysAgo(days-1):daysAgo(days);   /* wie im Original: Seitenaufrufe zählen den heutigen Tag mit */
  if(which==="p"){ G.pFrom=from; G.pTo=to; } else { G.fFrom=from; G.fTo=to; }
}
function presetBtns(which,cur){ return '<div class="kdx-seg kdb-pre">'+PRESETS.map(function(p,i){ return '<button type="button" class="'+(cur===i?'on':'')+'" data-act="kdbpre:'+which+'~'+i+'">'+esc(p[0])+'</button>'; }).join("")+'</div>'; }

function vGlob(){
  var rows=provRows(), w=ui.wait(rows,"kdb:prov"); if(!w[1]) return ui.card("kochdu-Gebühr je Restaurant","",w[0]);
  rows=w[1];
  /* 1) Provision je Restaurant */
  var list=rows.map(function(r){
    var v=G.edits[r.slug]!=null?G.edits[r.slug]:(((+r.provisionRate||0)*100).toFixed(1));
    var st=G.saving===r.slug?"…":G.saved===r.slug?"Gespeichert":"Speichern";
    return '<div class="kdb-prow"><div class="kdb-pn"><b>'+esc(r.name)+'</b><span class="muted">/'+esc(r.slug)+'</span></div>'+
      '<form class="kdb-pf" data-form="kdbProv" data-slug="'+esc(r.slug)+'"><label class="kdb-pct"><input class="f num" name="pct" type="number" step="0.1" min="0" max="100" value="'+esc(v)+'" data-kdbslug="'+esc(r.slug)+'" data-keepfocus="kdbp-'+esc(r.slug)+'" aria-label="Provision in Prozent für '+esc(r.name)+'"><span>%</span></label>'+
      '<button class="btn '+(G.saved===r.slug?'ok':'primary')+'"'+(G.saving===r.slug?' disabled':'')+'>'+st+'</button></form></div>'; }).join("");
  var c1=ui.card("kochdu-Gebühr je Restaurant","",rows.length?'<div class="kdb-plist">'+list+'</div>':F.nk.empty("building","Keine aktiven Restaurants",""),
    {sub:"Prozent der Provision auf den Umsatz ohne Service- und Liefergebühr. Nur für dich sichtbar und änderbar."});

  /* 2) Gebühren gesamt */
  feesLoad(rows);
  var r=G.fRes;
  var c2=ui.card("kochdu-Gebühren gesamt","",
    presetBtns("f",G.fPreset)+
    '<div class="kdx-tools kdb-range"><input class="f" type="date" id="kdbFFrom" value="'+esc(G.fFrom)+'" aria-label="Von"><span class="muted">bis</span><input class="f" type="date" id="kdbFTo" value="'+esc(G.fTo)+'" aria-label="Bis">'+
    '<select class="f" id="kdbFSlug" aria-label="Restaurant"><option value="__all__">Alle Restaurants (gesamt)</option>'+rows.map(function(x){ return '<option value="'+esc(x.slug)+'"'+(x.slug===G.fSlug?' selected':'')+'>'+esc(x.name)+'</option>'; }).join("")+'</select></div>'+
    F.nk.kpis([
      {lbl:"kochdu-Gebühren",val:G.fBusy?"…":ui.money(r?r.provision:0),hero:true},
      {lbl:"Bestellungen",val:G.fBusy||!r?"…":String(r.orders)},
      {lbl:"Netto-Umsatz",val:G.fBusy||!r?"…":ui.money(r.revenueExcl),sub:"ohne Service- & Liefergebühr"}
    ])+(r&&r.miss&&!G.fBusy?'<p class="muted">'+r.miss+' Restaurant(s) lieferten keine Zahlen.</p>':''),
    {sub:"Summe der kochdu-Provision aus dem Umsatz aller (oder eines) Restaurants im gewählten Zeitraum."});

  /* Seitenaufrufe stehen in der Plattform-Übersicht (kd-a-plattform.js) */
  return c1+c2+'<p class="muted kdb-foot">Kundenfeedback mit Text findest du unter <a href="#" data-act="kdtab:k-fbglob">Bewertungen</a>.</p>';
}
F.listen("input","[data-kdbslug]",function(el){ G.edits[el.getAttribute("data-kdbslug")]=el.value; });
F.form("kdbProv",function(f){
  var slug=f.getAttribute("data-slug"), raw=String(f.elements.pct.value||"").replace(",","."), pct=parseFloat(raw);
  if(isNaN(pct)||pct<0||pct>100) return F.toast("Bitte einen Wert zwischen 0 und 100 eingeben.",true);
  G.saving=slug; G.saved=""; F.render();
  KD.api("admin/provision",{method:"POST",body:{slug:slug,provisionRate:pct/100}}).then(function(j){
    G.saving=""; var e=KD.err(j); if(e){ F.toast(e,true); F.render(); return; }
    var rows=provRows(); if(rows&&!rows.__err) rows.forEach(function(r){ if(r.slug===slug) r.provisionRate=pct/100; });
    delete G.edits[slug]; G.saved=slug; G.fKey=""; F.toast("Provision gespeichert"); F.render();
    setTimeout(function(){ if(G.saved===slug){ G.saved=""; F.renderSoon(); } },2000);
  }).catch(function(){ G.saving=""; F.toast("Speichern fehlgeschlagen",true); F.render(); });
});
F.action("kdbpre",function(arg){ var x=String(arg).split("~"), i=+x[1], p=PRESETS[i]; if(!p) return; applyPreset(p[1],x[0]); if(x[0]==="p") G.pPreset=i; else G.fPreset=i; F.render(); });
F.listen("change","#kdbFFrom",function(el){ if(el.value){ G.fFrom=el.value; G.fPreset=-1; F.render(); } });
F.listen("change","#kdbFTo",function(el){ if(el.value){ G.fTo=el.value; G.fPreset=-1; F.render(); } });
F.listen("change","#kdbFSlug",function(el){ G.fSlug=el.value; F.render(); });
F.listen("change","#kdbPFrom",function(el){ if(el.value){ G.pFrom=el.value; G.pPreset=-1; F.render(); } });
F.listen("change","#kdbPTo",function(el){ if(el.value){ G.pTo=el.value; G.pPreset=-1; F.render(); } });

/* ======================================================================
   E-Mail-Texte
   ====================================================================== */
var M={ vals:null, dirty:{}, saving:"", open:"" };
var PH_INFO=[["{name}","Vorname des Empfängers (z. B. bei Konto-Mails)"],["{customerName}","Name des Kunden bei einer Bestellung"],["{orderNumber}","Bestellnummer"],["{restaurantName}","Name des Restaurants"]];
var SAMPLE={"{name}":"Anna","{customerName}":"Anna Muster","{orderNumber}":"1042","{restaurantName}":"La Taverna"};
function fillPh(s){ return String(s||"").replace(/\{(name|customerName|orderNumber|restaurantName)\}/g,function(m){ return SAMPLE[m]; }); }
function mval(m,f){ var k=m.id+"."+f.key; return M.vals&&M.vals[k]!=null?M.vals[k]:f.default; }
function preview(m){
  return '<div class="kdb-prev" id="kdbPrev-'+esc(m.id)+'"><span class="kdb-prev-l">Vorschau mit Beispielwerten</span>'+m.fields.map(function(f){
    var v=fillPh(mval(m,f)), k=f.key.toLowerCase();
    var cls=k==="subject"?"subj":/heading|title|headline/.test(k)?"h":/button|cta/.test(k)?"btnp":"t";
    return '<div class="kdb-pv '+cls+'" data-kdbpv="'+esc(m.id+"."+f.key)+'">'+(cls==="subj"?'<em>Betreff:</em> ':'')+esc(v)+'</div>'; }).join("")+'</div>';
}
function vMail(){
  var d=KD.get("kdb:mail","admin/mail-texts"), w=ui.wait(d,"kdb:mail"); if(!w[1]) return w[0];
  d=w[1]; if(!M.vals) M.vals=Object.assign({},d.values||{});
  var defs=d.defs||[];
  var head=ui.card("System-Mail-Texte",'<button type="button" class="btn" data-act="kdbphinfo">'+F.svg("alertCircle")+'Platzhalter erklärt</button>',
    '<p class="muted">Texte der automatischen E-Mails bearbeiten. Layout, Logo und dynamische Inhalte (Bestellpositionen, Links) bleiben automatisch erhalten.</p>'+
    '<div class="kdb-mjump">'+defs.map(function(m){ return '<a href="#" class="kdb-chip'+(M.dirty[m.id]?' dirty':'')+'" data-act="kdbmjump:'+esc(m.id)+'">'+esc(m.label)+(M.dirty[m.id]?' •':'')+'</a>'; }).join("")+'</div>');
  return head+defs.map(function(m){
    var body='<form data-form="kdbMail" data-mail="'+esc(m.id)+'"><div class="kdb-mgrid"><div class="kdb-mfields">'+
      '<p class="kdb-ph">Platzhalter: '+(m.placeholders||[]).map(function(p){ return '<code>'+esc(p)+'</code>'; }).join(" ")+'</p>'+
      m.fields.map(function(f){ return '<label class="fl">'+esc(f.label)+(f.type==="textarea"?'<textarea class="f" rows="3" name="'+esc(f.key)+'" data-kdbm="'+esc(m.id+"."+f.key)+'" data-keepfocus="kdbm-'+esc(m.id+"-"+f.key)+'">'+esc(mval(m,f))+'</textarea>':'<input class="f" name="'+esc(f.key)+'" data-kdbm="'+esc(m.id+"."+f.key)+'" data-keepfocus="kdbm-'+esc(m.id+"-"+f.key)+'" value="'+esc(mval(m,f))+'">')+
        '<span class="kdx-hint">Standard: '+esc(f.default)+(mval(m,f)!==f.default?' · <a href="#" data-act="kdbmdef:'+esc(m.id+"."+f.key)+'">zurücksetzen</a>':'')+'</span></label>'; }).join("")+
      '</div>'+preview(m)+'</div><div class="kdx-tools"><button class="btn primary"'+(M.saving===m.id?' disabled':'')+'>'+(M.saving===m.id?"Speichert …":"Speichern")+'</button>'+(M.dirty[m.id]?'<span class="nk-pill warn dot">Ungespeicherte Änderungen</span>':'')+'</div></form>';
    return ui.card(esc(m.label),"",body,{sub:esc(m.description||""),id:"kdbMail-"+esc(m.id)});
  }).join("");
}
function mailDef(id){ var d=KD.cache["kdb:mail"]; d=d&&d.data; return d&&d.defs?d.defs.find(function(m){ return m.id===id; }):null; }
F.listen("input","[data-kdbm]",function(el){
  var k=el.getAttribute("data-kdbm"), id=k.split(".")[0]; M.vals[k]=el.value;
  var pv=document.querySelector('[data-kdbpv="'+k.replace(/"/g,"")+'"]'); if(pv){ var subj=pv.classList.contains("subj"); pv.innerHTML=(subj?'<em>Betreff:</em> ':'')+esc(fillPh(el.value)); }
  if(!M.dirty[id]){ M.dirty[id]=true; F.renderNavSoon(); }
});
F.form("kdbMail",function(f){
  var id=f.getAttribute("data-mail"), m=mailDef(id); if(!m) return;
  var payload={}; m.fields.forEach(function(x){ payload[id+"."+x.key]=mval(m,x); });
  M.saving=id; F.render();
  KD.api("admin/mail-texts",{method:"POST",body:{values:payload}}).then(function(j){ M.saving=""; var e=KD.err(j); if(e){ F.toast(e,true); F.render(); return; }
    var c=KD.cache["kdb:mail"]; if(c&&c.data&&c.data.values) Object.assign(c.data.values,payload); delete M.dirty[id]; F.toast("„"+m.label+"“ gespeichert"); F.render(); })
    .catch(function(){ M.saving=""; F.toast("Speichern fehlgeschlagen",true); F.render(); });
});
F.action("kdbmdef",function(k){ var id=k.split(".")[0], m=mailDef(id); if(!m) return; var f=m.fields.find(function(x){ return id+"."+x.key===k; }); if(!f) return; M.vals[k]=f.default; M.dirty[id]=true; F.render(); });
F.action("kdbmjump",function(id){ var el=document.getElementById("kdbMail-"+id); if(el) el.scrollIntoView({behavior:"smooth",block:"start"}); });
F.action("kdbphinfo",function(){ F.modal('<div class="kdx-mh"><h2>Platzhalter</h2>'+F.btnClose()+'</div><p class="muted">Diese Platzhalter werden beim Versand automatisch durch die echten Werte ersetzt.</p>'+
  '<div class="kdb-phl">'+PH_INFO.map(function(p){ return '<div><code>'+esc(p[0])+'</code><span>'+esc(p[1])+'</span></div>'; }).join("")+'</div><div class="foot"><span></span><button type="button" class="btn primary" data-closemodal>Schließen</button></div>'); });

/* ======================================================================
   Rabattcodes (global, im Checkout einlösbar)
   ====================================================================== */
var C={ q:"", f:"alle", edit:null, rids:[], scope:"all" };
function codeLabel(c){ return c.type==="euro"?"€ "+n2(c.value):(+c.value||0)+" %"; }
function codeExpired(c){ return c.validUntil&&String(c.validUntil).slice(0,10)<ymd(new Date()); }
function codeUsedUp(c){ return +c.totalLimit>0&&(+c.usedCount||0)>=+c.totalLimit; }
function vCodes(){
  var d=KD.get("kdb:codes","admin/discount-codes"), w=ui.wait(d,"kdb:codes"); if(!w[1]) return w[0];
  var all=Array.isArray(w[1])?w[1]:[], q=C.q.toLowerCase();
  var cnt={alle:all.length,aktiv:all.filter(function(c){ return c.active&&!codeExpired(c)&&!codeUsedUp(c); }).length,inaktiv:all.filter(function(c){ return !c.active||codeExpired(c)||codeUsedUp(c); }).length,personal:all.filter(function(c){ return !!c.assignedEmail; }).length};
  var list=all.filter(function(c){
    if(C.f==="aktiv"&&!(c.active&&!codeExpired(c)&&!codeUsedUp(c))) return false;
    if(C.f==="inaktiv"&&(c.active&&!codeExpired(c)&&!codeUsedUp(c))) return false;
    if(C.f==="personal"&&!c.assignedEmail) return false;
    return !q||(String(c.code)+" "+(c.assignedEmail||"")).toLowerCase().indexOf(q)>-1; });
  var used=all.reduce(function(s,c){ return s+(+c.usedCount||0); },0);
  var rmap={}; (KD.rests||[]).forEach(function(r){ rmap[r.id]=r.name; });
  var rows=list.map(function(c){
    var st=!c.active?F.nk.pill("inaktiv","bad"):codeExpired(c)?F.nk.pill("abgelaufen","grey"):codeUsedUp(c)?F.nk.pill("aufgebraucht","warn"):F.nk.pill("aktiv","ok",true);
    var scope=c.scope==="all"?"Alle Restaurants":(c.restaurantIds||[]).map(function(id){ return rmap[id]||"?"; }).join(", ")||"0 Restaurants";
    var lim="pro Person "+(+c.perPersonLimit>0?c.perPersonLimit:"∞")+" · gesamt "+(+c.totalLimit>0?c.totalLimit:"∞");
    return '<tr'+(c.active?'':' class="kdb-off"')+'>'+ui.td("Code",'<b class="mono kdb-code">'+esc(c.code)+'</b>'+(c.assignedEmail?'<div class="sub">nur '+esc(c.assignedEmail)+'</div>':''))+
      ui.td("Rabatt",'<b>'+esc(codeLabel(c))+'</b>'+(+c.minOrder>0?'<div class="sub">ab € '+n2(c.minOrder)+'</div>':''))+
      ui.td("Gilt für",'<span title="'+esc(scope)+'">'+esc(scope.length>48?scope.slice(0,46)+"…":scope)+'</span><div class="sub">'+esc(lim)+'</div>')+
      ui.td("Gültig bis",c.validUntil?ui.date(c.validUntil):'<span class="muted">unbegrenzt</span>')+
      ui.td("Eingelöst",String(+c.usedCount||0)+(+c.totalLimit>0?' <span class="muted">/ '+c.totalLimit+'</span>':''),true)+
      ui.td("Status",st)+
      ui.td("",'<span class="kdx-row kdb-acts"><button type="button" class="btn" data-act="kdbcact:tog~'+esc(c.id)+'" title="'+(c.active?"Deaktivieren":"Aktivieren")+'">'+(c.active?"Pausieren":"Aktivieren")+'</button><button type="button" class="btn" data-act="kdbcact:edit~'+esc(c.id)+'">'+F.svg("edit")+'Bearbeiten</button><button type="button" class="btn icon" data-act="kdbcact:copy~'+esc(c.id)+'" title="Code kopieren" aria-label="Code kopieren">'+F.svg("copy")+'</button><button type="button" class="btn icon danger" data-act="kdbcact:del~'+esc(c.id)+'" title="Löschen" aria-label="Löschen">'+F.svg("trash")+'</button></span>')+'</tr>';
  });
  return F.nk.kpis([{lbl:"Aktive Codes",val:String(cnt.aktiv),hero:true,sub:all.length+" insgesamt"},{lbl:"Einlösungen",val:String(used)},{lbl:"Persönliche Codes",val:String(cnt.personal)}])+
    ui.card("Rabattcodes",'<button type="button" class="btn primary" data-act="kdbcact:new">'+F.svg("plus")+'Neuer Code</button>',
      '<div class="kdx-tools">'+ui.search("kdbCQ",C.q,"Code oder E-Mail suchen …")+ui.seg("kdbcf",C.f,[["alle","Alle",cnt.alle],["aktiv","Aktiv",cnt.aktiv],["inaktiv","Inaktiv",cnt.inaktiv],["personal","Persönlich",cnt.personal]])+'</div>'+
      ui.table(["Code","Rabatt","Gilt für","Gültig bis",">Eingelöst","Status",""],rows,all.length?"Kein Code passt zur Suche":"Noch keine Rabattcodes angelegt"),
      {sub:"Globale Codes, die Gäste im Checkout eingeben – für alle oder ausgewählte Restaurants."});
}
function codeById(id){ var d=KD.cache["kdb:codes"]; return d&&Array.isArray(d.data)?d.data.find(function(c){ return c.id===id; }):null; }
function ridChips(){ var rs=restsOnly();
  if(!rs.length) return '<p class="muted">Restaurants werden geladen …</p>';
  return '<div class="kdb-chips">'+rs.map(function(r){ var on=C.rids.indexOf(r.id)>-1; return '<button type="button" class="kdb-chip'+(on?' on':'')+'" data-act="kdbrid:'+esc(r.id)+'" aria-pressed="'+on+'">'+(on?'✓ ':'')+esc(r.name)+'</button>'; }).join("")+'</div>'+
    '<div class="kdx-row"><a href="#" data-act="kdbrid:__all">alle wählen</a><a href="#" data-act="kdbrid:__none">keine</a><span class="muted" id="kdbRidN">'+C.rids.length+' gewählt</span></div>'; }
function codeForm(c){
  C.edit=c?c.id:null; C.rids=c?(c.restaurantIds||[]).slice():[]; C.scope=c?c.scope:"all";
  c=c||{code:"",type:"percent",value:10,scope:"all",perPersonLimit:1,totalLimit:0,minOrder:0,validUntil:null,active:true,assignedEmail:null};
  ui.formModal(C.edit?"Rabattcode bearbeiten":"Neuer Rabattcode",
    '<div class="grid2">'+
    '<label class="fl">Code<input class="f mono kdb-up" name="code" value="'+esc(c.code)+'" placeholder="z. B. WILLKOMMEN10" autocomplete="off" autofocus></label>'+
    ui.fld("Art","type",c.type,{type:"select",opts:[["percent","Prozent (%)"],["euro","Betrag (€)"]]})+
    ui.fld("Wert (% bzw. €)","value",c.value,{type:"number",step:"0.01",min:0})+
    ui.fld("Mindestbestellwert (€)","minOrder",c.minOrder,{type:"number",step:"0.01",min:0})+
    ui.fld("Limit pro Person","perPersonLimit",c.perPersonLimit,{type:"number",min:0,hint:"0 = unbegrenzt"})+
    ui.fld("Gesamt-Limit","totalLimit",c.totalLimit,{type:"number",min:0,hint:"0 = unbegrenzt"})+
    ui.fld("Gültig bis","validUntil",c.validUntil?String(c.validUntil).slice(0,10):"",{type:"date",hint:"leer = unbegrenzt"})+
    ui.fld("Nur für E-Mail","assignedEmail",c.assignedEmail||"",{type:"email",ph:"kunde@beispiel.at",hint:"leer = für alle"})+
    ui.fld("Geltungsbereich","scope",c.scope,{type:"select",opts:[["all","Alle Restaurants"],["restaurants","Bestimmte Restaurants"]]})+
    '<span></span></div>'+
    '<div id="kdbRidBox"'+(C.scope==="restaurants"?'':' hidden')+'><p class="kdb-lbl">Gültige Restaurants</p><div id="kdbRids">'+ridChips()+'</div></div>'+
    ui.fld("Aktiv","active",c.active!==false,{type:"check",hint:"Inaktive Codes lassen sich im Checkout nicht einlösen."}),
    "kdbCode",{ok:C.edit?"Änderungen speichern":"Code anlegen",wide:true});
}
function ridRefresh(){ var b=document.getElementById("kdbRids"); if(b) b.innerHTML=ridChips(); }
F.listen("change",'form[data-form="kdbCode"] select[name="scope"]',function(el){ C.scope=el.value; var b=document.getElementById("kdbRidBox"); if(b) b.hidden=el.value!=="restaurants"; });
F.action("kdbrid",function(id){
  if(id==="__all") C.rids=restsOnly().map(function(r){ return r.id; }); else if(id==="__none") C.rids=[];
  else { var i=C.rids.indexOf(id); if(i>-1) C.rids.splice(i,1); else C.rids.push(id); }
  ridRefresh();
});
F.form("kdbCode",function(f){
  var code=ui.fv(f,"code").toUpperCase(); if(!code) return F.toast("Bitte einen Code eingeben.",true);
  var scope=ui.fv(f,"scope"); if(scope==="restaurants"&&!C.rids.length) return F.toast("Bitte mindestens ein Restaurant wählen.",true);
  var body={code:code,type:ui.fv(f,"type"),value:ui.num(f,"value")||0,scope:scope,restaurantIds:C.rids.slice(),perPersonLimit:ui.num(f,"perPersonLimit")||0,totalLimit:ui.num(f,"totalLimit")||0,
    minOrder:ui.num(f,"minOrder")||0,validUntil:ui.fv(f,"validUntil")||null,active:ui.fv(f,"active"),assignedEmail:ui.fv(f,"assignedEmail")||null};
  if(body.type==="percent"&&(body.value<=0||body.value>100)) return F.toast("Prozent bitte zwischen 0 und 100.",true);
  if(C.edit) body.id=C.edit;
  KD.run(KD.api("admin/discount-codes",{method:C.edit?"PATCH":"POST",body:body}),C.edit?"Code gespeichert":"Code angelegt",{drop:"kdb:codes"}).then(function(){ F.closeModal(); },function(){});
});
F.action("kdbcact",function(arg){
  var x=String(arg).split("~"), cmd=x[0], c=x[1]?codeById(x[1]):null;
  if(cmd==="new") return codeForm(null);
  if(!c) return;
  if(cmd==="edit") return codeForm(c);
  if(cmd==="copy"){ if(navigator.clipboard) navigator.clipboard.writeText(c.code).then(function(){ F.toast("„"+c.code+"“ kopiert"); }); return; }
  if(cmd==="tog"){ var b={id:c.id,code:c.code,type:c.type,value:c.value,scope:c.scope,restaurantIds:c.restaurantIds||[],perPersonLimit:c.perPersonLimit,totalLimit:c.totalLimit,minOrder:c.minOrder,validUntil:c.validUntil?String(c.validUntil).slice(0,10):null,active:!c.active,assignedEmail:c.assignedEmail||null};
    KD.run(KD.api("admin/discount-codes",{method:"PATCH",body:b}),c.active?"Code pausiert":"Code aktiviert",{drop:"kdb:codes"}).catch(function(){}); return; }
  if(cmd==="del") F.confirm("Rabattcode „"+c.code+"“ wirklich löschen? Bereits eingelöste Bestellungen bleiben unverändert.","Löschen",function(){
    KD.run(KD.api("admin/discount-codes?id="+encodeURIComponent(c.id),{method:"DELETE"}),"Code gelöscht",{drop:"kdb:codes"}).catch(function(){}); },true);
});
F.action("kdbcf",function(v){ C.f=v; F.render(); });
F.listen("input","#kdbCQ",function(el){ C.q=el.value; clearTimeout(C._t); C._t=setTimeout(F.render,200); });

/* ======================================================================
   Bewertungen: Sternebewertungen aller Restaurants + Textfeedback/App-Feedback
   ====================================================================== */
var R={ seg:"sterne", star:"all", rest:"", q:"" };
function vFb(){
  var seg=ui.seg("kdbfseg",R.seg,[["sterne","Sternebewertungen"],["feedback","Feedback & App"]]);
  return '<div class="kdx-tools">'+seg+'</div>'+(R.seg==="feedback"?vFeedback():vRatings());
}
function restFilterSel(list){ var names={}; list.forEach(function(e){ if(e.restaurantName) names[e.restaurantName]=1; });
  return '<select class="f kdb-rsel" id="kdbFbRest" aria-label="Restaurant"><option value="">Alle Restaurants</option>'+Object.keys(names).sort(function(a,b){ return a.localeCompare(b,"de"); }).map(function(n){ return '<option value="'+esc(n)+'"'+(n===R.rest?' selected':'')+'>'+esc(n)+'</option>'; }).join("")+'</select>'; }
function fbCard(e,txt){
  var pu=e.type==="PICKUP"?"Abholung":e.type==="DELIVERY"?"Lieferung":"";
  return '<article class="kdb-fb"><div class="kdb-fbh"><div class="kdx-row">'+(e.rating?stars(e.rating):'')+'<b>'+esc(e.customerName||"Anonym")+'</b>'+F.nk.pill(esc(e.restaurantName||"—"),e.restaurantName==="App-Feedback"?"info":"")+(e.orderNumber?F.nk.pill("#"+esc(e.orderNumber)):'')+'</div>'+
    '<span class="muted">'+esc(new Date(e.createdAt).toLocaleDateString("de-AT",{day:"2-digit",month:"2-digit",year:"numeric"}))+'</span></div>'+
    (pu||+e.total>0?'<p class="muted kdb-fbm">'+[pu,+e.total>0?"€ "+n2(e.total):""].filter(Boolean).join(" · ")+'</p>':'')+
    (txt?'<blockquote>„'+esc(txt)+'“</blockquote>':'')+'</article>';
}
function vRatings(){
  var d=KD.get("kdb:fbr","admin/feedback-list"), w=ui.wait(d,"kdb:fbr"); if(!w[1]) return w[0];
  var all=Array.isArray(w[1])?w[1]:[];
  var withC=all.filter(function(e){ return (e.feedbackComment||e.comment)&&String(e.feedbackComment||e.comment).trim(); });
  var avg=all.length?all.reduce(function(s,e){ return s+(+e.rating||0); },0)/all.length:0;
  var dist=[5,4,3,2,1].map(function(s){ var n=all.filter(function(e){ return +e.rating===s; }).length; return '<div class="kdb-bar sm"><span class="kdb-bl">'+s+' ★</span><u><s style="width:'+(all.length?Math.max(n?2:0,n/all.length*100):0)+'%"></s></u><b>'+n+'</b></div>'; }).join("");
  var list=withC.filter(function(e){ return (R.star==="all"||String(e.rating)===R.star)&&(!R.rest||e.restaurantName===R.rest)&&(!R.q||(String(e.customerName||"")+" "+(e.feedbackComment||e.comment||"")).toLowerCase().indexOf(R.q.toLowerCase())>-1); });
  return F.nk.kpis([{lbl:"Bewertungen",val:String(all.length),hero:true,sub:"die letzten 100, alle Restaurants"},{lbl:"⌀ Bewertung",val:avg>0?avg.toFixed(1)+" ★":"–"},{lbl:"Mit Kommentar",val:String(withC.length)},{lbl:"5 Sterne",val:String(all.filter(function(e){ return +e.rating===5; }).length)}])+
    ui.card("Verteilung","",'<div class="kdb-bars">'+dist+'</div>')+
    ui.card("Kundenfeedback mit Kommentar ("+withC.length+")","",
      '<div class="kdx-tools">'+ui.search("kdbFbQ",R.q,"Name oder Text suchen …")+restFilterSel(withC)+ui.seg("kdbfstar",R.star,[["all","Alle"],["5","5★"],["4","4★"],["3","3★"],["2","2★"],["1","1★"]])+'</div>'+
      (list.length?'<div class="kdb-fbl">'+list.map(function(e){ return fbCard(e,e.feedbackComment||e.comment); }).join("")+'</div>':F.nk.empty("message","Keine Kommentare","Für diesen Filter gibt es noch keine Kommentare.")));
}
function vFeedback(){
  var d=KD.get("kdb:fbt","admin/feedback-list?type=feedback"), w=ui.wait(d,"kdb:fbt"); if(!w[1]) return w[0];
  var all=Array.isArray(w[1])?w[1]:[], app=all.filter(function(e){ return e.restaurantName==="App-Feedback"; });
  var list=all.filter(function(e){ return (!R.rest||e.restaurantName===R.rest)&&(!R.q||(String(e.customerName||"")+" "+(e.feedbackComment||"")).toLowerCase().indexOf(R.q.toLowerCase())>-1); });
  return F.nk.kpis([{lbl:"Feedback-Einträge",val:String(all.length),hero:true,sub:"Bestellungen + App, die letzten je 100"},{lbl:"Davon App-Feedback",val:String(app.length)},{lbl:"Mit Text",val:String(all.filter(function(e){ return e.feedbackComment&&String(e.feedbackComment).trim(); }).length)}])+
    ui.card("Kundenfeedback","",
      '<div class="kdx-tools">'+ui.search("kdbFbQ",R.q,"Name oder Text suchen …")+restFilterSel(all)+'</div>'+
      (list.length?'<div class="kdb-fbl">'+list.map(function(e){ return fbCard(e,e.feedbackComment); }).join("")+'</div>':F.nk.empty("message","Noch kein Textfeedback vorhanden","")),
      {sub:"Alle Textkommentare und Feedback-Sterne, die Gäste nach einer Bestellung oder in der App hinterlassen haben. Nur für dich sichtbar."});
}
F.action("kdbfseg",function(v){ R.seg=v; R.rest=""; F.render(); });
F.action("kdbfstar",function(v){ R.star=v; F.render(); });
F.listen("change","#kdbFbRest",function(el){ R.rest=el.value; F.render(); });
F.listen("input","#kdbFbQ",function(el){ R.q=el.value; clearTimeout(R._t); R._t=setTimeout(F.render,200); });

/* ---------- Anmelden ---------- */
KD.tab({id:"k-glob",scope:"plattform",order:10,label:"Globale Einstellungen",hint:"Provision je Restaurant, Gebühren gesamt",icon:"globe",render:vGlob});
KD.tab({id:"k-mail",scope:"plattform",order:11,label:"E-Mail-Texte",hint:"Texte der automatischen Mails",icon:"mailOpen",render:vMail,count:function(){ return Object.keys(M.dirty).length; }});
KD.tab({id:"k-codes",scope:"plattform",order:12,label:"Rabattcodes",hint:"Globale Gutscheincodes für den Checkout",icon:"tag",render:vCodes});
KD.tab({id:"k-fbglob",scope:"plattform",order:13,label:"Bewertungen",hint:"Sterne, Kommentare und App-Feedback aller Restaurants",icon:"star",render:vFb});

F.css(
  '.kdb-plist{display:grid;gap:8px}.kdb-prow{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}'+
  '.kdb-pn{display:grid;gap:1px;min-width:0}.kdb-pn .muted{font-size:12px}.kdb-pf{display:flex;align-items:center;gap:8px}.kdb-pct{display:flex;align-items:center;gap:6px;font-weight:600}.kdb-pct input{width:84px;text-align:right}.kdb-pf .btn{min-width:110px;justify-content:center}'+
  '.kdb-pre{margin-bottom:10px}.kdb-range{margin-bottom:14px}.kdb-range input[type=date]{width:auto}.kdb-range select{width:auto;min-width:200px}'+
  '.kdb-bars{display:grid;gap:6px;margin-bottom:14px}.kdb-bar{display:grid;grid-template-columns:minmax(90px,170px) 1fr 60px;align-items:center;gap:10px;font-size:13.5px}.kdb-bar.sm{font-size:12.5px}'+
  '.kdb-bl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink-2,inherit)}.kdb-bar u{display:block;height:14px;border-radius:99px;background:var(--sunk);overflow:hidden;text-decoration:none}.kdb-bar.sm u{height:10px}'+
  '.kdb-bar s{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c4ddb,#a98bf0);text-decoration:none}.kdb-bar b{text-align:right;font-variant-numeric:tabular-nums}'+
  '.kdb-foot{margin:0;font-size:13px}'+
  '.kdb-mjump{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}'+
  '.kdb-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);background:var(--sunk);color:inherit;border-radius:99px;padding:5px 12px;font:600 13px var(--f-body,inherit);cursor:pointer;text-decoration:none}'+
  '.kdb-chip.on{border-color:var(--accent,#7c4ddb);background:color-mix(in srgb,var(--accent,#7c4ddb) 18%,transparent);color:var(--ink)}.kdb-chip.dirty{border-color:var(--warn,#d97706)}'+
  '.kdb-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.kdb-lbl{margin:4px 0;font-size:13px;font-weight:600}'+
  '.kdb-mgrid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px;align-items:start}.kdb-mfields{display:grid;gap:10px}'+
  '.kdb-ph{margin:0;font-size:12.5px;color:var(--ink-3)}.kdb-ph code,.kdb-phl code{background:var(--sunk);border:1px solid var(--line);border-radius:6px;padding:1px 6px;font-size:12px}'+
  '.kdb-prev{position:sticky;top:12px;display:grid;gap:8px;padding:16px;border:1px solid var(--line);border-radius:14px;background:#fff;color:#1a1814;font-size:14px;line-height:1.45}'+
  '.kdb-prev-l{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#8a8680}.kdb-pv.subj{font-size:13px;color:#555;padding-bottom:8px;border-bottom:1px solid #eee}.kdb-pv.subj em{font-style:normal;color:#999}'+
  '.kdb-pv.h{font-size:19px;font-weight:800;color:#6645ef}.kdb-pv.btnp{justify-self:start;background:#6645ef;color:#fff;border-radius:10px;padding:8px 14px;font-weight:700}.kdb-pv.t{white-space:pre-wrap}'+
  '.kdb-phl{display:grid;gap:0;margin:8px 0}.kdb-phl div{display:flex;gap:10px;padding:9px 0;border-top:1px solid var(--line);align-items:baseline}'+
  '.kdb-code{letter-spacing:.04em}.kdb-up{text-transform:uppercase}.kdb-off td{opacity:.6}.kdb-acts{justify-content:flex-end;flex-wrap:nowrap}'+
  '.kdb-stars{letter-spacing:1px;font-size:15px;color:var(--line)}.kdb-stars .on{color:#f59e0b}.kdb-stars.big{font-size:19px}'+
  '.kdb-fbl{display:grid;gap:10px}.kdb-fb{padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:var(--sunk);display:grid;gap:6px}'+
  '.kdb-fbh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}.kdb-fbm{margin:0;font-size:12.5px}'+
  '.kdb-fb blockquote{margin:0;padding:10px 14px;border-radius:10px;background:var(--panel);font-style:italic;line-height:1.5}.kdb-rsel{width:auto;min-width:180px}'+
  '@media (max-width:900px){.kdb-mgrid{grid-template-columns:1fr}.kdb-prev{position:static}.kdb-pf{width:100%}.kdb-pf .btn{flex:1}.kdb-bar{grid-template-columns:minmax(70px,110px) 1fr 48px}.kdb-acts{flex-wrap:wrap}}'
);
})();
