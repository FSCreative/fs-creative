/* KI (Claude) – Ausgangsrechnung vorbereiten: Feld „Mit KI ausfüllen“ im Rechnungsdialog (shared.js ruft F.kiInvoiceHtml auf).
   Freitext oder Kundenmail/Anfrage → Kunde, Positionen (netto → brutto für den Dialog), Leistungszeitraum, Steuerfall (AT 20 %, EU-B2B Reverse Charge,
   Drittland nicht steuerbar), Zahlungsziel, Kopf-/Fußtext. Angelegt wird wie bisher erst mit „Entwurf anlegen“. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
var K=F.KI=F.KI||{};
var PRE=null, BUSY=false;
var CASE={inland:"Inland (österr. USt)",eu_rc:"EU-Unternehmer – Reverse Charge",drittland:"Drittland – nicht steuerbar"};

function sources(sel){
  var D=F.D||{}, o=['<option value="">— oder Quelle wählen —</option>'];
  var ls=(D.leads||[]).filter(function(l){ return l.stage!=="verloren"; }).slice(0,15);
  if(ls.length) o.push('<optgroup label="Anfragen">'+ls.map(function(l){ return '<option value="lead:'+esc(l.id)+'"'+(sel&&sel===l.id?" selected":"")+'>'+esc((l.company||l.name)+" – "+(l.topic||""))+'</option>'; }).join("")+'</optgroup>');
  var M=F.M||{}, ms=((M.store&&M.store.messages&&M.store.messages.length?M.store.messages:(D.mail&&D.mail.messages))||[]).filter(function(m){ return !m.deleted&&!(M.isSent&&M.isSent(m))&&!(M.isSpam&&M.isSpam(m)); })
    .slice().sort(function(a,b){ return String(b.date||"").localeCompare(String(a.date||"")); }).slice(0,25);
  if(ms.length) o.push('<optgroup label="Mails">'+ms.map(function(m){ return '<option value="mail:'+esc(m.id)+'">'+esc((m.fromName||m.from||"")+" – "+(m.subject||"").slice(0,50))+'</option>'; }).join("")+'</optgroup>');
  return o.join("");
}
F.kiInvoiceHtml=function(pre){
  PRE=pre||{};
  var k=PRE.kiInfo, out="";
  if(k) out+='<div class="kibox"><div class="row-between"><b>'+F.svg("spark")+' Von der KI vorbereitet</b>'+K.conf(k.confidence)+'</div>'+
    '<div class="kitags"><span class="tag '+(k.existing?"ok":"warn")+'">'+(k.existing?"Kunde vorhanden":"neuer Kunde – wird als Kontakt angelegt")+'</span><span class="tag '+(k.taxCase==="inland"?"grey":"info")+'">'+esc(CASE[k.taxCase]||k.taxCase)+'</span>'+(k.uid?'<span class="tag grey">UID '+esc(k.uid)+'</span>':'')+(k.deliveryDateUntil?'<span class="tag grey">Leistung bis '+esc(F.de(k.deliveryDateUntil))+'</span>':'')+'</div>'+
    '<div class="muted"><b>Fußtext:</b> '+esc(k.footText).replace(/\n/g,"<br>")+'</div>'+(k.notes?'<div class="bad-t" style="font-size:13px">'+esc(k.notes)+'</div>':'')+
    '<div class="muted">Preise im Dialog sind brutto (aus netto umgerechnet). Steuerregel und Fußtext werden mit angelegt.</div></div>';
  out+='<details class="kiinv"'+(k?'':' open')+'><summary>'+F.svg("spark")+' Mit KI ausfüllen</summary><div class="stackf" style="gap:8px;margin-top:8px">'+
    '<textarea class="f" id="kiInvText" rows="3" placeholder="'+(PRE.kind==="offer"?"z. B. Angebot für Lerch: Website-Relaunch 2.400 € netto, optional Hosting 12 Monate":"z. B. Rechnung an Lerch: Website-Relaunch 2.400 € netto, Hosting 12 Monate")+'">'+esc(PRE.kiText||"")+'</textarea>'+
    '<div class="row wrap"><select class="f" id="kiInvSrc" style="flex:1;min-width:200px">'+sources(PRE.after&&PRE.after.leadId)+'</select><button type="button" class="btn primary" data-act="kiinvfill"'+(BUSY?" disabled":"")+'>'+(BUSY?"KI füllt aus …":"Ausfüllen")+'</button></div>'+
    '<div class="err" id="kiInvErr"></div></div></details>';
  return out;
};
function fill(inv,pre){
  var nm=inv.contactName||pre.contactName, same=String(nm||"").toLowerCase().replace(/\s+/g," ").trim()===String(pre.contactName||"").toLowerCase().replace(/\s+/g," ").trim();
  F.openInvoice(Object.assign({},pre,{contactName:nm,email:inv.email||pre.email,address:inv.address,invoiceDate:inv.invoiceDate,deliveryDate:inv.deliveryDate,headText:inv.headText,
    items:inv.items.map(function(i){ return {name:i.name,text:i.text,qty:i.qty,priceGross:i.priceGross,taxRate:i.taxRate}; }),
    taxRule:inv.taxRule||undefined,footText:inv.footText,anrede:(F.anrCur&&F.anrCur())||pre.anrede||undefined,country:inv.country||undefined,uid:inv.uid||undefined,timeToPay:inv.timeToPay,deliveryDateUntil:inv.deliveryDateUntil||undefined,kiInfo:inv,
    contactId:same?pre.contactId:undefined},   /* andere Firma laut KI → vorher bekannter Kontakt gilt nicht mehr */
    pre.kind==="offer"?{validUntil:inv.validUntil||undefined,header:inv.header||pre.header}:{}));
}
K.invoiceDraft=function(req,pre){
  pre=Object.assign({title:pre&&pre.kind==="offer"?"Neues Angebot (KI)":"Neue Rechnung (KI)"},pre||{}); pre.kiText=req.text||"";
  if(pre.kind==="offer") req.kind="offer";   /* KI schreibt ein Angebot statt einer Rechnung */
  BUSY=true;
  return K.api("rechnung",req).then(function(j){ BUSY=false; K.load(true); if(!j.invoice.items.length) throw new Error("Die KI hat keine Positionen gefunden – bitte genauer beschreiben."); fill(j.invoice,pre); return j.invoice; })
    .catch(function(e){ BUSY=false; throw e; });
};
F.action("kiinvfill",function(){
  var t=document.getElementById("kiInvText"), s=document.getElementById("kiInvSrc"), err=document.getElementById("kiInvErr");
  var req={text:(t&&t.value||"").trim()}, v=s&&s.value||"";
  if(/^lead:/.test(v)) req.leadId=v.slice(5); if(/^mail:/.test(v)) req.mailId=v.slice(5);
  var an=F.anrCur&&F.anrCur(); if(an) req.anrede=an;   /* Du/Sie aus dem Angebotsdialog */
  if(!req.text&&!req.leadId&&!req.mailId){ err.textContent=PRE&&PRE.kind==="offer"?"Bitte beschreiben, was angeboten wird, oder eine Mail/Anfrage wählen.":"Bitte beschreiben, was verrechnet wird, oder eine Mail/Anfrage wählen."; return; }
  if(K.st&&!K.st.configured){ err.textContent=K.NOT_SET; return; }
  var b=document.querySelector('[data-act="kiinvfill"]'); if(b){ b.disabled=true; b.textContent="KI füllt aus …"; } err.textContent="";
  var keep=Object.assign({},PRE); delete keep.kiInfo;
  K.invoiceDraft(req,keep).catch(function(e){ var er=document.getElementById("kiInvErr"); if(er) er.textContent=e.message; var bb=document.querySelector('[data-act="kiinvfill"]'); if(bb){ bb.disabled=false; bb.textContent="Ausfüllen"; } });
});
/* Rechnung oder Angebot direkt aus einer Mail (Postfach: Leiste, Rechtsklick, „Mehr“): Kunde aus Absender (bei gesendeten Mails: Empfänger) –
   vorhandener Buchhaltungskontakt bzw. Lead per E-Mail bevorzugt –, dann füllt die KI Positionen und Texte aus der Mail aus. Angelegt wird erst mit „Entwurf anlegen“. */
function mailAddr(m){ var M=F.M||{}, sent=M.isSent&&M.isSent(m), raw=sent?String(m.to||""):String(m.from||""), a=(raw.match(/[^\s<>,;"]+@[^\s<>,;"]+/)||[""])[0].toLowerCase();
  var nm=sent?String(raw.split(/[<,;]/)[0]||"").replace(/"/g,"").trim():String(m.fromName||"").trim(); return {email:a,name:nm&&nm.indexOf("@")<0?nm:""}; }
F.invoiceFromMail=function(m,kind){ if(!m) return; var offer=kind==="offer", who=mailAddr(m);
  F.loadMeta(function(meta){
    var cs=who.email?((meta&&meta.contacts)||[]).filter(function(x){ return String(x.email||"").toLowerCase()===who.email; }):[], c=cs[0];
    var l=who.email&&((F.D&&F.D.leads)||[]).find(function(x){ return String(x.email||"").toLowerCase()===who.email; });
    var pre={title:(offer?"Neues Angebot":"Neue Rechnung")+" aus Mail",contactName:c?c.name:l?(l.company||l.name):(who.name||who.email),email:who.email};
    if(cs.length===1&&c.id) pre.contactId=String(c.id);   /* genau ein Kontakt mit dieser E-Mail – gilt nur, solange der Name im Dialog unverändert bleibt */
    if(l) pre.after={leadId:l.id};            /* Lead-Phase rückt vor, Lead merkt sich den Kontakt */
    if(offer) pre.kind="offer";
    var M=F.M||{}, body=m.bodyHtml?String(m.body||"").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|div|tr|li)>/gi,"\n").replace(/<[^>]+>/g," ").replace(/&nbsp;/g," "):String(m.body||m.preview||"");
    var req={text:"",mailId:m.id,mail:{from:m.from,fromName:m.fromName,to:m.to,date:m.date,subject:m.subject,text:body.slice(0,12000)}};
    F.openInvoice(Object.assign({},pre));
    var start=function(){ if(K.st&&!K.st.configured){ var e0=document.getElementById("kiInvErr"); if(e0) e0.textContent="KI nicht eingerichtet – Positionen bitte von Hand eintragen."; return; }
      var er=document.getElementById("kiInvErr"); if(er) er.textContent="KI liest die Mail „"+String(m.subject||"").slice(0,60)+"“ …";
      K.invoiceDraft(req,pre).catch(function(e){ var e2=document.getElementById("kiInvErr"); if(e2) e2.textContent=e.message; else F.toast(e.message,true); }); };
    if(K.st) start(); else K.load(true).then(start);
  }); };
/* Vorschlag aus dem Assistenten: Dialog öffnen und ausfüllen */
K.invoiceFromProposal=function(d){
  F.openInvoice({title:"Neue Rechnung (KI)",kiText:d.text||""});
  var err=document.getElementById("kiInvErr"); if(err) err.textContent="KI füllt aus …";
  return K.invoiceDraft({text:d.text||"",leadId:d.leadId||undefined,mailId:d.mailId||undefined},{}).catch(function(e){ var er=document.getElementById("kiInvErr"); if(er) er.textContent=e.message; else F.toast(e.message,true); });
};
F.css([
/* Neues Design (03.12.2026): KI-Ausfüllen als ruhige Akzent-Fläche (Radius 16, ohne gestrichelten Rahmen) */
".kiinv summary{cursor:pointer;font-weight:700;font-size:14px;color:var(--glow);display:inline-flex;gap:8px;align-items:center;min-height:32px}.kiinv summary svg{width:16px;height:16px}",
".kiinv{border:0;border-radius:16px;padding:8px 14px;background:var(--glow-soft)}.kiinv[open]{padding-bottom:14px}.kiinv textarea.f,.kiinv input.f{background:var(--panel-solid,var(--panel))}",
"@media (max-width:900px){.kiinv summary{min-height:44px}}"
].join("\n"));
})();
