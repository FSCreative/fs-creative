/* KI (Claude) – Kern: Status, Ansicht „KI“ (vorbereitete Belege, Beleg-Prüfung, UVA-Check, Anfragen, Kosten & Einstellungen),
   Abschnitt in den Einstellungen, Hinweis in „Heute“. Weitere Teile: ki-belege.js, ki-chat.js, ki-mail.js (gemeinsamer Zustand in FSC.KI).
   Ohne ANTHROPIC_API_KEY zeigt jede KI-Funktion nur den Hinweis zum Einrichten. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
var K=F.KI=F.KI||{};
F.icons.spark='<path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>';
K.ui=K.ui||{belege:null,belegeP:"",uva:null,uvaP:"",busy:{},sendersDraft:null,open:{}};
K.st=K.st||null;
K.NOT_SET="KI nicht eingerichtet – ANTHROPIC_API_KEY in Railway setzen";

/* ---------- Server ---------- */
K.api=function(path,body){
  return F.api("/admin/api/ki/"+path,body?{body:body}:{}).then(function(j){
    if(!j||j.ok===false){ var e=new Error((j&&j.error)||"KI-Anfrage fehlgeschlagen."); e.code=(j&&j.code)||"error"; if(e.code==="not_configured"&&K.st) K.st.configured=false; throw e; }
    return j;
  });
};
var stAt=0, stP=null;
K.load=function(force){
  if(stP) return stP; if(!force&&K.st&&Date.now()-stAt<60000) return Promise.resolve(K.st);
  stP=F.api("/admin/api/ki/status").then(function(j){ stP=null; if(j&&j.ok){ K.st=j; stAt=Date.now(); } return K.st; }).catch(function(){ stP=null; return K.st; });
  return stP;
};
K.ready=function(){ return !!(K.st&&K.st.configured); };
K.fail=function(e){ var msg=(e&&e.message)||String(e); F.toast(msg,true); return msg; };
K.pct=function(c){ return Math.round((+c||0)*100)+" %"; };
K.conf=function(c){ c=+c||0; var t=c>=0.85?"ok":c>=0.6?"warn":"bad"; return '<span class="tag '+t+'" title="Sicherheit der KI">'+K.pct(c)+'</span>'; };
K.notSetHtml=function(){ return '<div class="notice"><span>'+esc(K.NOT_SET)+'. Danach den Dienst neu starten – die übrigen Funktionen laufen ohne KI unverändert.</span></div>'; };
K.rerender=function(){ if(F.current==="ki") F.render(); };
F.onData(function(){ if(F.current!=="ki"&&K.st&&Date.now()-stAt<300000) return; K.load(false).then(function(){ F.renderNavSoon(); }); });   // außerhalb „KI“ höchstens alle 5 min (Simon 16.11.2026)

/* ---------- Texte ---------- */
var RULE_TXT={"8":"ig. Erwerb","9":"Vorsteuer abziehbar","10":"keine Vorsteuer","12":"RC Drittland (mit VSt)","13":"RC ohne Vorsteuer","14":"RC EU (mit VSt)"};
var CLASS_TXT={"060":"Vorsteuer KZ 060","rc":"Reverse Charge 057/066","rcnv":"RC ohne VSt 057","ige":"ig. Erwerb 070/072/065","ige3":"ig. Erwerb Dreieck 070/077","ige0":"steuerfreier ig. Erwerb 070/071","eust":"EUSt 061","fx":"ausl. USt – keine VSt","none":"keine Vorsteuer"};
K.RULE_TXT=RULE_TXT; K.CLASS_TXT=CLASS_TXT;
K.e1aTxt=function(code){ var E=(window.FSC_STEUER&&FSC_STEUER.E1A)||[]; for(var i=0;i<E.length;i++) if(E[i][0]===code) return code+" "+E[i][1]; return code||"–"; };
K.periods=function(){
  var t=F.D?F.D.today:F.ymd(), y=+t.slice(0,4), q=Math.floor((+t.slice(5,7)-1)/3)+1, out=[];
  for(var i=0;i<6;i++){ out.push([y+"-Q"+q,q+". Quartal "+y]); q--; if(!q){ q=4; y--; } }
  out.push([String(+t.slice(0,4)),"Jahr "+t.slice(0,4)]); out.push([String(+t.slice(0,4)-1),"Jahr "+(+t.slice(0,4)-1)]);
  return out;
};
function sel(id,cur,opts){ return '<select class="f" id="'+id+'" style="width:auto">'+opts.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0]===cur?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select>'; }
K.sel=sel;

/* ---------- Ansicht „KI“ ---------- */
function costLine(){
  var s=K.st; if(!s) return "Lade KI-Status …";
  if(!s.configured) return esc(K.NOT_SET);
  /* Duo: kurz – Umrechnung und Monatslimit stehen unter „Kosten & Einstellungen“ */
  if(F.duo&&F.duo()) return "Kosten "+esc(monthName(s.month))+': <b class="money">'+F.eur(s.cost.eur)+'</b>'+(s.overLimit?' · Limit erreicht':'');
  return "Claude · Kosten "+esc(monthName(s.month))+": <b class=\"money\">"+F.eur(s.cost.eur)+"</b> (≈, umgerechnet mit 1 $ = "+String(s.usdEur).replace(".",",")+" €)"+limitTxt(s);
}
/* Monatslimit Cockpit/Hintergrund (Simon 16.11.2026): Website-Chat und Druckshop zählen nicht mit */
function limitTxt(s){ if(!s.limitEur) return ""; return " · Cockpit "+F.eur(s.cockpitEur||0)+" von "+F.eur(s.limitEur)+(s.overLimit?' <span class="tag bad">Limit erreicht</span>':" (noch "+F.eur(s.leftEur||0)+")"); }
K.limitTxt=limitTxt;
function monthName(mk){ var m=String(mk||"").match(/^(\d{4})-(\d{2})$/); if(!m) return mk||""; return new Date(+m[1],+m[2]-1,15).toLocaleDateString("de-AT",{month:"long",year:"numeric"}); }
/* Bereich der KI-Seite: Symbol + Überschrift + Unterzeile links, Knöpfe rechts (umbrechend) – auch für ki-belege.js/ki-upload.js */
var KIP_IC={"ki-queue":"inbox","ki-leads":"user","ki-set":"sliders","ki-belege":"checkCircle","ki-uva":"shield","ki-upload":"upload"};
function panel(id,title,sub,right,inner){ var ic=KIP_IC[id]; return '<section class="panel kip" id="'+id+'"><div class="panel-h"><div class="kip-h">'+(ic&&F.icons[ic]?'<span class="kip-ic">'+F.svg(ic)+'</span>':'')+'<div class="kip-tt"><h2>'+title+'</h2>'+(sub?'<div class="muted">'+sub+'</div>':'')+'</div></div><div class="row wrap">'+(right||"")+'</div></div><div class="kib">'+inner+'</div></section>'; }
K.panel=panel;

function queueHtml(){
  var s=K.st, q=K.queue||[];
  var right='<button type="button" class="btn" data-act="kiscan"'+(K.ui.busy.scan?" disabled":"")+'>'+F.svg("refresh")+(K.ui.busy.scan?" Prüfe Postfach …":" Postfach jetzt prüfen")+'</button>';
  var sub="Rechnungsmails bekannter Absender werden stündlich ausgelesen und hier vorbereitet. Als Beleg gespeichert wird nur, was du freigibst.";
  var inner;
  if(!s||!s.configured) inner=K.notSetHtml();
  else if(!q.length) inner=emptyHtml("inbox","Keine vorbereiteten Belege",(s.scan&&s.scan.at?'Letzte Prüfung '+esc(F.ago(new Date(s.scan.at).toISOString()))+(s.scan.err?' – '+esc(s.scan.err):'')+'.':''),s.scan&&s.scan.err?"warn":"ok");
  else inner='<div class="kilist">'+q.map(function(it){ var x=it.x||{};
    return '<div class="kirow"><div class="kimain"><b>'+esc(x.supplier||it.mail.fromName||it.mail.from)+'</b> <span class="muted">'+esc(F.de(x.invoiceDate)||"")+(x.invoiceNumber?" · Nr. "+esc(x.invoiceNumber):"")+'</span><div class="muted">'+esc(it.att.filename)+' · '+esc(it.mail.subject||"")+'</div>'+
      '<div class="kitags"><span class="tag grey">'+esc(RULE_TXT[x.taxRule]||x.taxRule)+'</span><span class="tag grey">E1a '+esc(x.e1a)+'</span>'+(x.accountingTypeName?'<span class="tag grey">'+esc(x.accountingTypeName)+'</span>':'')+K.conf(x.confidence)+(x.currency&&x.currency!=="EUR"?'<span class="tag warn">'+esc(x.currency)+'</span>':'')+'</div>'+(x.notes?'<div class="muted">'+esc(x.notes)+'</div>':'')+'</div>'+
      '<div class="kiamt num money">'+F.eur(x.gross)+'</div><div class="row wrap kiacts"><button type="button" class="btn primary" data-act="kiqopen:'+esc(it.key)+'">'+F.svg("checkCircle")+' Prüfen &amp; erfassen</button><button type="button" class="btn" data-act="kiqdrop:'+esc(it.key)+'">'+F.svg("trash")+' Verwerfen</button></div></div>'; }).join("")+'</div>';
  return panel("ki-queue","Vorbereitete Belege","",right,'<p class="muted kip-sub">'+sub+'</p>'+inner);
}
function leadsHtml(){
  var s=K.st, ls=((F.D&&F.D.leads)||[]).filter(function(l){ return (l.stage||"anfrage")==="anfrage"; }).slice(0,12);
  var inner;
  if(!ls.length) inner=emptyHtml("user","Keine offenen Anfragen","Neue Anfragen aus dem Kontaktformular erscheinen hier und werden automatisch eingeschätzt.","ok");
  else inner='<div class="kilist">'+ls.map(function(l){ var r=s&&s.leads&&s.leads[l.id];
    return '<div class="kirow"><div class="kimain"><b>'+esc(l.company||l.name)+'</b> <span class="muted">'+esc(l.topic||"")+' · '+esc(F.de(l.created))+'</span>'+
      (r?'<div class="kitags"><span class="tag '+(r.priority==="hoch"?"bad":r.priority==="mittel"?"warn":"grey")+'">Priorität '+esc(r.priority)+'</span>'+(r.budgetRange?'<span class="tag grey">'+esc(r.budgetRange)+'</span>':'')+(r.projectType?'<span class="tag grey">'+esc(r.projectType)+'</span>':'')+'</div><div class="muted">Nächster Schritt: '+esc(r.nextStep)+'</div>':'<div class="muted">'+esc(String(l.message||"").slice(0,140))+'</div>')+'</div>'+
      '<div class="row wrap kiacts"><button type="button" class="btn" data-act="lead:'+esc(l.id)+'">'+F.svg("chevR")+' Öffnen</button>'+(r?'':'<button type="button" class="btn" data-act="kilead:'+esc(l.id)+'"'+(K.ui.busy["lead"+l.id]?" disabled":"")+'>'+F.svg("sparkle")+(K.ui.busy["lead"+l.id]?" Schätze ein …":" Einschätzen")+'</button>')+'</div></div>'; }).join("")+'</div>';
  return panel("ki-leads","Neue Anfragen","Priorität, Budget und nächster Schritt – neue Anfragen werden automatisch eingeschätzt.","",inner);
}
function settingsHtml(){
  var s=K.st; if(!s) return panel("ki-set","Kosten &amp; Einstellungen","","",'<div class="empty">Lade …</div>');
  var by=s.cost.byFeature||{}, lab={}; (s.features||[]).forEach(function(f){ lab[f.key]=f.label; });
  var rows=Object.keys(by).map(function(k){ var b=by[k]; return '<tr><td>'+esc(lab[k]||k)+'</td><td class="num">'+b.calls+'</td><td class="num">'+Math.round((b.input+b.cacheRead+b.cacheWrite)/1000)+'k / '+Math.round(b.output/1000)+'k</td><td class="num money">'+F.eur(b.eur)+'</td></tr>'; }).join("");
  var hist=(s.months||[]).map(function(m){ return '<span class="tag grey">'+esc(monthName(m.month))+': <span class="money">'+F.eur(m.eur)+'</span></span>'; }).join(" ");
  var pub=s.publicFeatures||["chat","printdesign"];
  var toggles=(s.features||[]).map(function(f){ return '<label class="kitog"><input type="checkbox" data-kifeat="'+esc(f.key)+'"'+(f.on?" checked":"")+'> <span>'+esc(f.label)+(pub.indexOf(f.key)>-1?' <span class="muted">(eigenes Tageslimit, zählt nicht zum Monatslimit)</span>':f.essential?' <span class="muted">(auf Klick auch über dem Limit)</span>':'')+'</span></label>'; }).join("");
  var senders=K.ui.sendersDraft!=null?K.ui.sendersDraft:(s.senders||"");
  /* Modell je Funktion (Simon 16.11.2026): Opus nur für Steuer/UVA/Assistent/Rechnungen, sonst Sonnet, kurze Aufgaben Haiku */
  var opus=(s.opusFor||[]).map(function(k){ return lab[k]||k; }), haiku=s.haikuFor||[];
  var models=s.modelFast?("Opus 5.5 für "+opus.join(", ")+" · Sonnet 5.5 für alle anderen Funktionen"+(haiku.length?" · Haiku 5.5 für "+haiku.join(", "):"")):("Modell "+s.model);
  var limVal=K.ui.limitDraft!=null?K.ui.limitDraft:String(s.limitEur==null?10:s.limitEur).replace(".",",");
  return panel("ki-set","Kosten &amp; Einstellungen","Preise je 1 Mio. Tokens (Eingabe/Ausgabe): Opus 5.5 4 $ / 20 $, Sonnet 5.5 2 $ / 10 $, Haiku 5.5 1 $ / 5 $. Euro-Beträge sind umgerechnet (≈).","",
    '<div class="kigrid"><div><div class="sec-t">Status</div>'+(s.configured?'<div class="amsg ok">Verbunden · '+esc(models)+'</div>':K.notSetHtml())+
      '<div class="sec-t" style="margin-top:12px">Diesen Monat</div>'+(rows?'<table class="kitab"><thead><tr><th>Funktion</th><th>Aufrufe</th><th>Tokens ein/aus</th><th>Kosten</th></tr></thead><tbody>'+rows+'</tbody><tfoot><tr><td colspan="3"><b>Summe</b></td><td class="num money"><b>'+F.eur(s.cost.eur)+'</b></td></tr></tfoot></table>':'<div class="muted">Noch keine KI-Aufrufe.</div>')+
      (hist?'<div class="kitags" style="margin-top:8px">'+hist+'</div>':'')+
      '<div class="sec-t" style="margin-top:12px">Monatslimit Cockpit &amp; Automatik</div><div class="row wrap"><input class="f" id="kiLimit" data-keepfocus="kiLimit" inputmode="decimal" style="width:90px" value="'+esc(limVal)+'"> € <button type="button" class="btn" data-act="kisavelimit">'+F.svg("checkCircle")+' Speichern</button></div>'+
      '<p class="muted">'+(s.limitEur?'Diesen Monat '+F.eur(s.cockpitEur||0)+' von '+F.eur(s.limitEur)+(s.overLimit?' – <b>erreicht</b>':' – noch '+F.eur(s.leftEur||0))+'. ':'Kein Limit (0). ')+'Darüber pausieren automatische Läufe (Rechnungsmails, Belegdateien, Anfragen) und Assistent/Mail/Marketing; Beleg-, Steuer- und Rechnungsfunktionen laufen auf Klick weiter. Website-Chat und Druckshop haben eigene Tageslimits.</p></div>'+
    '<div><div class="sec-t">Funktionen</div><div class="kitogs">'+toggles+'</div>'+
      '<div class="sec-t" style="margin-top:12px">Bekannte Rechnungsabsender (Automatik)</div><textarea class="f" id="kiSenders" data-keepfocus="kiSenders" rows="6" placeholder="ein Begriff pro Zeile, z. B. railway">'+esc(senders)+'</textarea>'+
      '<p class="muted">Trifft auf Absender, Name oder Betreff zu (Groß-/Kleinschreibung egal).</p><div><button type="button" class="btn" data-act="kisavesenders">'+F.svg("checkCircle")+' Absender speichern</button></div></div></div>');
}
/* Freundlicher leerer Zustand (Symbol im Kreis + Satz) – nutzt das gemeinsame Kit (search.js), sonst die alte Zeile */
function emptyHtml(ic,t,txt,tone){ return F.nk?'<div class="kiempty">'+F.nk.empty(ic,esc(t),txt,tone)+'</div>':'<div class="empty">'+esc(t)+(txt?' '+txt:'')+'</div>'; }
K.emptyHtml=emptyHtml;
/* Neues Design (03.12.2026): Kennzahlen, „Braucht dich“ und Bereichs-Chips über den bisherigen Bereichen (alle Bereiche bleiben, „Alles“ zeigt sie wie bisher) */
var KI_TABS=[["all","Alles"],["belege","Belege"],["uva","UVA-Check"],["leads","Anfragen"],["set","Kosten & Einstellungen"]];
function openLeads(){ return ((F.D&&F.D.leads)||[]).filter(function(l){ return (l.stage||"anfrage")==="anfrage"; }); }
function kiKpis(){
  var s=K.st; if(!s||!s.configured||!F.nk) return "";
  var q=K.queue?K.queue.length:(s.queue||0), up=K.uploadOpenCount?K.uploadOpenCount():0, ls=openLeads(), rated=ls.filter(function(l){ return s.leads&&s.leads[l.id]; }).length;
  var fs=s.features||[], on=fs.filter(function(f){ return f.on; }).length, lim=+s.limitEur||0, used=+s.cockpitEur||0;
  return F.nk.kpis([
    {lbl:"Vorbereitete Belege",val:String(q+up),sub:q+" aus Mails"+(up?" · "+up+" hochgeladen":"")+" · gespeichert wird erst nach deiner Freigabe",act:"kitab:belege",hero:true},
    {lbl:"Kosten "+esc(monthName(s.month)),val:F.eur(s.cost&&s.cost.eur),sub:lim?"Cockpit "+F.eur(used)+" von "+F.eur(lim)+(s.overLimit?" · Limit erreicht":""):"kein Monatslimit",act:"kitab:set",tone:s.overLimit?"bad":""},
    {lbl:"Offene Anfragen",val:String(ls.length),sub:ls.length?rated+" eingeschätzt":"nichts offen",act:"kitab:leads"},
    {lbl:"Funktionen",val:on+" / "+fs.length,sub:"eingeschaltet",act:"kitab:set",tone:"ok"}
  ]);
}
function kiNeeds(){
  var s=K.st; if(!s||!F.nk) return "";
  var it=[];
  if(!s.configured) it.push({tone:"bad",icon:"key",t:"KI nicht eingerichtet",sub:"ANTHROPIC_API_KEY in Railway setzen, danach den Dienst neu starten",act:"kitab:set"});
  else {
    var q=K.queue?K.queue.length:(s.queue||0), up=K.uploadReadyCount?K.uploadReadyCount():0, ls=openLeads(), un=ls.filter(function(l){ return !(s.leads&&s.leads[l.id]); }).length, U=K.ui;
    if(s.overLimit) it.push({tone:"bad",icon:"alertCircle",t:"KI-Monatslimit erreicht",sub:"Automatik und Assistent pausieren – Limit unter Kosten & Einstellungen",act:"kitab:set"});
    if(q) it.push({tone:"glow",icon:"inbox",t:q+(q===1?" Beleg":" Belege")+" aus Mails vorbereitet",sub:"kurz prüfen und als Beleg erfassen",act:"kitab:belege"});
    if(up) it.push({tone:"glow",icon:"upload",t:up+(up===1?" hochgeladener Beleg":" hochgeladene Belege")+" bereit",sub:"prüfen und speichern",act:"kiupload"});
    if(s.scan&&s.scan.err) it.push({tone:"warn",icon:"alertCircle",t:"Postfach-Prüfung meldet einen Fehler",sub:esc(s.scan.err),act:"kitab:belege"});
    if(U.uva&&U.uva.verdict&&U.uva.verdict!=="ok") it.push({tone:U.uva.verdict==="kritisch"?"bad":"warn",icon:"shield",t:"UVA-Check: "+(U.uva.verdict==="kritisch"?"kritisch":"bitte prüfen"),sub:esc(U.uva.label||""),act:"kitab:uva"});
    if(un) it.push({tone:"warn",icon:"user",t:un+(un===1?" Anfrage":" Anfragen")+" noch nicht eingeschätzt",sub:"Priorität, Budget und nächster Schritt",act:"kitab:leads"});
  }
  return F.nk.needs(it);
}
/* Handy und iPhone Duo: Bereiche zuerst – „Braucht dich“ und Kennzahlen stehen unter „Alles“, sonst müsste man bei jedem Bereich daran vorbei */
function knapp(){ return window.innerWidth<=900||!!(F.duo&&F.duo()); }
function kiShow(){ var n=document.querySelector(".view-ki .kichips"), a=n&&n.querySelector("[aria-current]"); if(a&&n.scrollWidth>n.clientWidth+1) n.scrollLeft=Math.max(0,a.offsetLeft-n.offsetLeft-(n.clientWidth-a.offsetWidth)/2); }
function kiChips(){
  setTimeout(kiShow,0);
  var s=K.st, cur=K.ui.tab||"all", n={belege:(K.queue?K.queue.length:(s&&s.queue)||0)+(K.uploadOpenCount?K.uploadOpenCount():0),leads:openLeads().length};
  return '<nav class="nk-chips kichips" aria-label="Bereiche">'+KI_TABS.map(function(t){ var c=n[t[0]]||0;
    return '<button type="button" data-act="kitab:'+t[0]+'"'+(t[0]===cur?' aria-current="true"':'')+'>'+esc(t[1])+(c?'<em>'+c+'</em>':'')+'</button>'; }).join("")+'</nav>';
}
F.action("kitab",function(v){ K.ui.tab=KI_TABS.some(function(t){ return t[0]===v; })?v:"all"; K.rerender(); var c=document.querySelector(".view-ki .kichips"); if(c&&c.scrollIntoView&&c.getBoundingClientRect().top<0) c.scrollIntoView({block:"start",behavior:"smooth"}); });
function vKi(){
  var s=K.st, tab=K.ui.tab||"all", on=function(k){ return tab==="all"||tab===k; };
  var kp=F.head("KI",costLine(),'<button type="button" class="btn" data-act="newinvoice">'+F.svg("edit")+' Rechnung mit KI</button><button type="button" class="btn primary" data-act="kichat">'+F.svg(F.icons.sparkle?"sparkle":"spark")+' Assistent öffnen <kbd class="kbd ki-kbd">⌘J</kbd></button>');
  kp=kp.replace(/(class="mfabx"[^>]*>)<svg[^]*?<\/svg>/,"$1"+F.svg(F.icons.sparkle?"sparkle":"spark"));   /* Knopf unten rechts: Funken statt Plus – hier wird nichts angelegt */
  return kp+
    (s&&!s.configured&&!F.nk?K.notSetHtml():'')+(knapp()?kiChips()+(tab==="all"?kiNeeds()+kiKpis():''):kiNeeds()+kiKpis()+kiChips())+
    '<div class="kistack">'+(on("belege")?(K.uploadPanelHtml?K.uploadPanelHtml():'')+queueHtml()+(K.belegeHtml?K.belegeHtml():''):'')+(on("uva")&&K.uvaHtml?K.uvaHtml():'')+(on("leads")?leadsHtml():'')+(on("set")?settingsHtml():'')+'</div>';
}
F.view({id:"ki",label:"KI",short:"KI",icon:"spark",order:80,count:function(){ return K.st&&K.st.configured?(K.st.queue||0):0; },render:vKi,after:function(){ if(!K.st||Date.now()-stAt>60000) K.load(true).then(K.rerender); if(K.queue==null&&!K.ui.busy.q){ K.ui.busy.q=1; K.loadQueue(); } }});

/* ---------- Vorbereitete Belege ---------- */
K.queue=null;
K.loadQueue=function(){ return F.api("/admin/api/ki/queue").then(function(j){ K.ui.busy.q=0; K.queue=(j&&j.queue)||[]; K.rerender(); }).catch(function(){ K.ui.busy.q=0; K.queue=[]; }); };
F.action("kiscan",function(){
  if(!K.ready()){ F.toast(K.NOT_SET,true); return; }
  K.ui.busy.scan=1; K.rerender();
  K.api("queue",{op:"scan"}).then(function(j){ K.ui.busy.scan=0; K.queue=j.queue||[]; F.toast(j.scan&&j.scan.found?j.scan.found+" neue Belege vorbereitet":"Keine neuen Rechnungsmails gefunden"+(j.scan&&j.scan.err?" ("+j.scan.err+")":"")); K.load(true).then(K.rerender); })
    .catch(function(e){ K.ui.busy.scan=0; K.fail(e); K.rerender(); });
});
/* Verwerfen: Eintrag weg und die Mail dazu in den Papierkorb (nur wenn aus dieser Mail kein anderer Beleg mehr wartet) */
F.action("kiqdrop",function(key){
  var it=(K.queue||[]).filter(function(q){ return q.key===key; })[0];
  K.api("queue",{op:"dismiss",key:key}).then(function(j){ K.queue=j.queue||[]; if(K.st) K.st.queue=K.queue.length;
    var m=it&&it.mail, more=m&&K.queue.some(function(q){ return q.mail&&q.mail.id===m.id; }), M=F.M, its=m&&!more&&M&&M.items?M.items([{id:m.id,account:m.account,folder:m.folder,uid:m.uid}]):[];
    if(its.length) F.api("/admin/api/mail-action",{body:{op:"trash",items:its}}).then(function(r){ F.toast(r&&r.ok===false?"Verworfen – Mail konnte nicht in den Papierkorb":"Verworfen – Mail im Papierkorb"); if(M.scheduleReload) M.scheduleReload(1500); }).catch(function(){ F.toast("Verworfen – Mail konnte nicht in den Papierkorb",true); });
    else F.toast("Verworfen");
    K.rerender(); F.renderNav(); }).catch(K.fail); });
F.action("kiqopen",function(key){
  var it=(K.queue||[]).filter(function(q){ return q.key===key; })[0]; if(!it) return;
  if(!F.M||!F.M.openVoucher){ F.toast("Postfach-Modul nicht geladen.",true); return; }
  var m0={id:it.mail.id,account:it.mail.account,folder:it.mail.folder,uid:it.mail.uid,subject:it.mail.subject,from:it.mail.from,fromName:it.mail.fromName,date:it.mail.date};
  var a0={index:it.att.index,filename:it.att.filename,size:it.att.size};
  /* Mail seit dem Auslesen verschoben (Mailregel, Ordner) oder gelöscht? Aktuelle Stelle im Postfach suchen, sonst Hinweis statt leerem Download */
  F.api("/admin/api/mail").then(function(md){
    var all=(md&&md.messages)||[], acc=m0.account||"";
    var same=function(x){ return (x.account||"")===acc&&String(x.uid)===String(m0.uid)&&(x.folder||"INBOX")===(m0.folder||"INBOX"); };
    var cand=all.filter(same)[0]||all.filter(function(x){ return !x.deleted&&(x.account||"")===acc&&(x.subject||"")===(m0.subject||"")&&(x.from||"")===(m0.from||"")&&Math.abs(Date.parse(x.date||0)-Date.parse(m0.date||0))<6e4&&!/trash|papierkorb|gelösch/i.test(x.folder||""); })[0];
    var att=cand&&((cand.attachments||[]).filter(function(x){ return x.filename===a0.filename; })[0]||(cand.attachments||[]).filter(function(x){ return String(x.index)===String(a0.index); })[0]);
    if(!cand||!att){ F.confirm("Die Mail zu diesem Beleg ist nicht mehr im Postfach (gelöscht oder verschoben) – die Datei kann nicht geladen werden. Eintrag verwerfen?","Verwerfen",function(){ F.actions.kiqdrop(key); }); return; }
    open(Object.assign({},m0,{id:cand.id,folder:cand.folder,uid:cand.uid,account:cand.account||acc}),{index:att.index,filename:att.filename,size:att.size});
  }).catch(function(){ open(m0,a0); });
  function open(m,a){ K.openVoucherWith(m,a,it.x,function(j){ K.api("queue",{op:"done",key:key,voucherId:j&&j.id}).then(function(r){ K.queue=r.queue||[]; if(K.st) K.st.queue=K.queue.length; K.rerender(); F.renderNav(); }).catch(function(){}); }); }
});

/* ---------- Anfragen ---------- */
F.action("kilead",function(id){
  if(!K.ready()){ F.toast(K.NOT_SET,true); return; }
  K.ui.busy["lead"+id]=1; K.rerender();
  K.api("lead",{id:id}).then(function(j){ K.ui.busy["lead"+id]=0; if(K.st){ K.st.leads=K.st.leads||{}; K.st.leads[id]=j.lead; } K.rerender(); if(K.onLead) K.onLead(id,j.lead); })
    .catch(function(e){ K.ui.busy["lead"+id]=0; K.fail(e); K.rerender(); });
});

/* ---------- Einstellungen ---------- */
F.listen("change","[data-kifeat]",function(el){
  var f={}; f[el.getAttribute("data-kifeat")]=el.checked;
  K.api("settings",{features:f}).then(function(j){ K.st=j; stAt=Date.now(); F.toast(el.checked?"Eingeschaltet":"Ausgeschaltet"); K.rerender(); }).catch(K.fail);
});
F.listen("input","#kiSenders",function(el){ K.ui.sendersDraft=el.value; });
F.listen("input","#kiLimit",function(el){ K.ui.limitDraft=el.value; });
F.action("kisavelimit",function(){ var t=document.getElementById("kiLimit"); if(!t) return; K.api("settings",{limitEur:t.value}).then(function(j){ K.st=j; stAt=Date.now(); K.ui.limitDraft=null; F.toast(j.limitEur?"Monatslimit "+F.eur(j.limitEur)+" gespeichert":"Kein Monatslimit"); K.rerender(); F.renderNav(); }).catch(K.fail); });
F.action("kisavesenders",function(){ var t=document.getElementById("kiSenders"); if(!t) return; K.api("settings",{senders:t.value}).then(function(j){ K.st=j; stAt=Date.now(); K.ui.sendersDraft=null; F.toast("Absender gespeichert"); K.rerender(); }).catch(K.fail); });

/* Abschnitt im Einstellungen-Dialog (settings.js ruft F.kiSettingsHtml auf) */
F.kiSettingsHtml=function(){
  var s=K.st; if(!s){ K.load(true); return '<p class="set-p">Lade …</p>'; }
  return (s.configured?'<div class="amsg ok">Verbunden · Claude (Opus/Sonnet/Haiku) · '+esc(monthName(s.month))+': <span class="money">'+F.eur(s.cost.eur)+'</span> (≈'+(F.duo&&F.duo()?', 1 $ = '+String(s.usdEur).replace(".",",")+' €':'')+')'+limitTxt(s)+'</div>':'<div class="amsg wait">'+esc(K.NOT_SET)+'.</div>')+
    '<p class="set-p">'+(s.features||[]).filter(function(f){ return f.on; }).length+' von '+(s.features||[]).length+' KI-Funktionen eingeschaltet.</p><button type="button" class="btn" data-go="ki">KI-Einstellungen &amp; Kosten</button>';
};

/* ---------- Heute: Hinweise ---------- */
F.feed(function(){
  var s=K.st; if(!s||!s.configured) return [];
  var out=[];
  if(s.queue) out.push({id:"ki-queue-"+s.queue,rank:4,sev:"info",icon:"spark",tag:["info","KI"],t:s.queue+(s.queue===1?" Beleg":" Belege")+" aus Mails vorbereitet",d:"Von der KI ausgelesen – kurz prüfen und als Beleg-Entwurf speichern.",acts:[["Ansehen","go:ki","primary"]]});
  if(s.overLimit) out.push({id:"ki-limit-"+s.month,rank:6,sev:"warn",icon:"spark",tag:["warn","KI"],t:"KI-Monatslimit erreicht",d:"Automatik, Assistent, Mail- und Marketing-Funktionen sind bis Monatsende pausiert; Belege, Steuer und Rechnungen laufen auf Klick weiter. Limit änderbar unter KI → Kosten & Einstellungen.",acts:[["Kosten","go:ki"]]});
  return out;
});
F.searcher(function(q){ return /^(ki|kü|ass|claude|chat|frag)/.test(q)?[{group:"KI",label:"KI-Assistent fragen",sub:"⌘J",act:"kichat"},{group:"KI",label:"KI-Übersicht & Kosten",sub:"Belege, UVA-Check, Anfragen",act:"go:ki"}]:[]; });

/* Neues Design (03.12.2026): Bereiche als Karten mit Symbol-Kachel, Listen mit feinen Trennlinien, Kennzeichen als Pillen, Beträge tabellarisch */
F.css([
".kistack{display:grid;gap:18px}",
".kip-h{display:flex;gap:12px;align-items:center;min-width:0;flex:1 1 260px}",
".kip-ic{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;flex:none;background:var(--glow-soft);color:var(--glow)}.kip-ic svg{width:20px;height:20px}",
".kip-tt{display:grid;gap:2px;min-width:0}.kip-tt h2{font-size:17px;font-weight:800;letter-spacing:-.01em;line-height:1.3}.kip-tt .muted{font-size:13px;text-wrap:pretty}",
".view-ki .kip>.panel-h{display:flex;align-items:center;gap:10px 12px;flex-wrap:wrap}",
".kib{padding:10px 18px 18px;display:grid;gap:10px}",
".kip-sub{margin:0;font-size:13px;text-wrap:pretty}",
".kilist{display:grid;gap:0;border-radius:16px;background:var(--sunk);padding:0 14px}",
".kirow{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px 14px;align-items:center;padding:13px 0;border-top:1px solid var(--line)}",
".kirow:first-child{border-top:0}",
".kimain{min-width:0;display:grid;gap:3px;overflow-wrap:anywhere}",
".kimain>b{font-size:15px;font-weight:700}",
".kitags{display:flex;flex-wrap:wrap;gap:5px}.view-ki .kitags .tag,.kibox .kitags .tag{border-radius:99px;font-size:11.5px;padding:2px 9px}",
".kiamt{font-weight:800;font-size:15px;white-space:nowrap;font-variant-numeric:tabular-nums}",
".kiacts{justify-content:flex-end}",
".ki-kbd{font:600 11px var(--f-mono);opacity:.65;border:0;background:none;padding:0;margin-left:2px;color:inherit}",
".kigrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px}",
".view-ki .sec-t{font-size:13px;font-weight:800;color:var(--ink-2);margin-bottom:6px}",
".kitab{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}.kitab th,.kitab td{padding:7px 6px;border-bottom:1px solid var(--line);text-align:left}.kitab th{font-size:12px;color:var(--ink-3);font-weight:700;white-space:nowrap}.kitab .num{text-align:right;white-space:nowrap}.kitab tfoot td{border-bottom:0;border-top:1px solid var(--line-2)}",
".kitogs{display:grid;gap:2px;border-radius:16px;background:var(--sunk);padding:6px 12px}.kitog{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;padding:8px 0;text-wrap:pretty;cursor:pointer}.kitog+.kitog{border-top:1px solid var(--line)}.kitog input{margin-top:2px;width:18px;height:18px;accent-color:var(--glow);flex:none}",
".kiempty .nk-empty{box-shadow:none;background:var(--sunk);margin:0;border-radius:16px;padding:24px 18px}",
".view-ki .kichips{margin:0 0 14px}@media (max-width:700px){.view-ki .kichips{margin:0 -16px 14px;scroll-padding:0 16px}}",
".view-ki .kib>.empty{border-radius:16px;background:var(--sunk);padding:22px 18px;text-align:center;color:var(--ink-3);text-wrap:pretty}",
"@media (max-width:700px){.kirow{grid-template-columns:minmax(0,1fr) auto}.kirow>.row{grid-column:1/-1;justify-content:flex-start}.kirow>.row .btn{min-height:44px}.kib{padding:10px 14px 16px}.kilist{padding:0 12px}.view-ki .kip>.panel-h>.row{width:100%}}"
].join("\n"));
if(F.duoCss) F.duoCss(":root .view-ki .ki-kbd{display:none}:root .view-ki .nk-needs-l{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}:root .view-ki .nk-needs-l>:nth-child(2){border-top:0}:root .view-ki .nk-needs-l>:last-child:nth-child(odd){grid-column:1/-1}:root .view-ki .kichips{margin-block:0}:root .view-ki .kichips button{min-height:40px}");
})();
