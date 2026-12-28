/* Ansicht "Aufträge": Pipeline + Kundenakte. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, eur=F.eur, eur0=F.eur0, de=F.de, deShort=F.deShort;
var STAGES=F.STAGES=[["anfrage","Anfrage"],["entwurf","Entwurf"],["angebot","Angebot"],["auftrag","Auftrag"],["erledigt","Erledigt"]];   /* „Live“ heißt seit 11.11.2026 „Erledigt“ */
function val(l){ return +l.value||0; }

F.icons.pdfdoc=F.icons.pdfdoc||'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>';
/* Status einer Rechnung wie in Finanzen – Storno zuerst (ein storniertes Original ist nie „bezahlt“) */
F.invState=function(i){ if(!i) return ["grey","—"]; if(i.cancelled) return ["grey","storniert"]; if(i.type==="SR") return ["grey","Storno"]; if(i.overdue) return ["bad","überfällig"];
  return i.writtenOff?["grey","ausgebucht"]:i.status===1000?["ok","bezahlt"]:i.status===100?["grey","Entwurf"]:i.status===750?["warn","teilbezahlt"]:["warn","offen"]; };
function docA(url,title){ return F.docAttrs?F.docAttrs(url,title):' data-docview data-doctitle="'+esc(title)+'"'; }
/* Rechnungszeile: Klick öffnet die Rechnung in Finanzen, das PDF bleibt als kleines Symbol */
F.invLine=function(i){ var s=F.invState(i), nr=i.nr||"Entwurf", url="/admin/api/sevdesk/pdf?id="+encodeURIComponent(i.id);
  return '<span class="invl"><button type="button" class="link" data-act="fin:invd:'+esc(i.id)+'" title="Rechnung öffnen">'+esc(nr)+'</button> · '+de(i.date)+' · <span class="num money">'+eur(i.gross)+'</span> <span class="tag '+s[0]+'">'+s[1]+'</span> '+
    '<a class="invl-pdf" href="'+esc(url)+'" target="_blank" rel="noopener"'+docA(url,"Rechnung "+nr)+' title="PDF ansehen" aria-label="PDF '+esc(nr)+' ansehen">'+F.svg("pdfdoc")+'</a></span>'; };
/* ---------- Zuordnung Kunde ↔ Beleg: exakt, nie per Teilstring ----------
   1) gespeicherte contactId des Leads · 2) Lead ohne contactId: genau EIN Buchhaltungs-Kontakt mit derselben E-Mail · 3) exakter Name (Firma oder Name) */
var MIX={m:null,byId:{},byMail:{}}, metaBusy=false, metaAt=0;
function metaIdx(){ var m=F.metaCached?F.metaCached():null; if(!m) return null;
  if(MIX.m!==m){ MIX={m:m,byId:{},byMail:{}}; m.contacts.forEach(function(c){ MIX.byId[String(c.id)]=c; var e=F.normMail(c.email); if(e) (MIX.byMail[e]=MIX.byMail[e]||[]).push(c); }); }
  return MIX; }
/* Kontakte im Hintergrund laden (höchstens einmal pro Minute versuchen); cb nur bei Erfolg */
function metaWarm(cb){ if(!F.loadMeta||!F.metaCached||F.metaCached()||metaBusy||Date.now()-metaAt<60000) return; metaBusy=true; metaAt=Date.now();
  F.loadMeta(function(){ metaBusy=false; if(F.metaCached()&&cb) cb(); }); }
function mailContact(e){ var M=metaIdx(), cs=e&&M?M.byMail[e]:null; return cs&&cs.length===1?cs[0]:null; }
function leadCid(l){ if(!l) return ""; if(l.contactId) return String(l.contactId); var c=mailContact(F.normMail(l.email)); return c?String(c.id):""; }
function nameHit(c,l){ c=F.normName(c); return !!c&&(c===F.normName(l.company)||c===F.normName(l.name)); }
function docHit(l,d,cid){ if(cid===undefined) cid=leadCid(l); if(cid&&d.contactId) return String(d.contactId)===cid; return nameHit(d.contact,l); }
function recent(a,b){ return String(b.updated||b.created||"").localeCompare(String(a.updated||a.created||"")); }
function isOpenInv(i){ return (i.status===200||i.status===750)&&(+i.open||0)>0.005&&!i.cancelled&&i.type!=="SR"; }
function pickLead(ls){ if(!ls.length) return null; var act=ls.filter(function(l){ return l.stage!=="verloren"; }); return (act.length?act:ls).slice().sort(recent)[0]; }
/* Wer ist das? Für Mail-Leser, Druck, Kontakt, Rechnung … – nur lesen, nie Teilstring.
   q: {email, contactId, leadId} → {lead, contact, contactId, openInvoices[], openSum, overdueCount, projects[]}
   contact nur, wenn die Kontakte schon geladen sind (lädt sonst im Hintergrund nach); openInvoices überfällige zuerst; projects aktive zuerst. */
F.who=function(q){ q=q||{}; var L=(F.D&&F.D.leads)||[], em=F.normMail(q.email), cid=q.contactId!=null&&q.contactId!==""?String(q.contactId):"", lead=null, M=metaIdx();
  if(!M) metaWarm();
  if(q.leadId) lead=L.find(function(l){ return l.id===q.leadId; })||null;
  if(!lead&&cid) lead=pickLead(L.filter(function(l){ return leadCid(l)===cid; }));
  if(!lead&&em) lead=pickLead(L.filter(function(l){ return F.normMail(l.email)===em; }));
  var person=null;   /* weitere Ansprechperson der Firma (zugeordnet im Postfach, Simon 15.12.2026) */
  if(!lead&&em){ lead=pickLead(L.filter(function(l){ return (l.persons||[]).some(function(p){ return F.normMail(p.email)===em; }); }));
    if(lead) person=(lead.persons||[]).filter(function(p){ return F.normMail(p.email)===em; })[0]||null; }
  if(!cid&&lead) cid=leadCid(lead);
  if(!cid&&em){ var mc=mailContact(em); if(mc) cid=String(mc.id); }
  var inv=(F.D&&F.D.sev&&F.D.sev.invoices)||[];
  var mine=cid?inv.filter(function(i){ return i.contactId?String(i.contactId)===cid:!!lead&&nameHit(i.contact,lead); }):lead?inv.filter(function(i){ return nameHit(i.contact,lead); }):[];
  var open=mine.filter(isOpenInv).sort(function(a,b){ return (b.overdue?1:0)-(a.overdue?1:0)||String(a.due||a.date||"").localeCompare(String(b.due||b.date||"")); });
  var P=(F.D&&F.D.auftraege&&F.D.auftraege.projects)||[], seen={}, projects=[], rank=function(p){ return p.status==="aktiv"?0:p.status==="pausiert"?1:2; };
  ((lead&&F.tkLeadProjects)?F.tkLeadProjects(lead.id):[]).concat(P.filter(function(p){ return (lead&&p.leadId===lead.id)||(cid&&p.contactId&&String(p.contactId)===cid); }))
    .forEach(function(p){ if(!seen[p.id]){ seen[p.id]=1; projects.push(p); } });
  projects.sort(function(a,b){ return rank(a)-rank(b); });
  return {lead:lead,person:person,contact:cid&&M?M.byId[cid]||null:null,contactId:cid,openInvoices:open,openSum:Math.round(open.reduce(function(s,i){ return s+(+i.open||0); },0)*100)/100,
    overdueCount:open.filter(function(i){ return i.overdue; }).length,projects:projects}; };
/* Mails zur Kundenakte: Absender/Empfänger, „Antwort an“, CC und Text (Formular-Mails kommen von FS Creative mit der Kundenadresse als „Antwort an“).
   Zusätzlich wird beim Öffnen das ganze Postfach nach der Adresse durchsucht – der Schnappschuss enthält nur die letzten 200 Mails. */
var LMS={};
function mailHdr(m,e){ return JSON.stringify([m.from,m.to,m.replyTo,m.toList,m.ccList]).toLowerCase().indexOf(e)>-1; }
function leadMails(l){ var e=String(l.email||"").toLowerCase().trim(), es=[e].concat((l.persons||[]).map(function(p){ return String(p.email||"").toLowerCase().trim(); })).filter(Boolean); if(!es.length) return [];
  var seen={}, all=F.D.mail.messages.filter(function(m){ return es.some(function(x){ return mailHdr(m,x)||String(m.preview||"").toLowerCase().indexOf(x)>-1; }); }).concat((LMS[e]&&LMS[e].list)||[]);
  return all.filter(function(m){ if(seen[m.id]||m.deleted) return false; seen[m.id]=1; return true; }).sort(function(a,b){ return String(b.date||"").localeCompare(String(a.date||"")); }).slice(0,12); }
function leadMailSearch(l){ var e=String(l.email||"").toLowerCase().trim(); if(!e||(LMS[e]&&(LMS[e].busy||Date.now()-LMS[e].at<300000))) return;
  LMS[e]={busy:true,at:Date.now(),list:[]};
  F.api("/admin/api/mail-search?q="+encodeURIComponent(e)+"&account=all").then(function(j){
    LMS[e]={busy:false,at:Date.now(),list:j&&j.ok?(j.messages||[]).filter(function(m){ return mailHdr(m,e); }):[]};
    var d=document.getElementById("drawer"); if(F.UI.leadSel===l.id&&d&&d.classList.contains("on")) openLead(l.id);
  }); }
function leadMailBusy(l){ var e=String(l.email||"").toLowerCase().trim(); return !!(LMS[e]&&LMS[e].busy); }
F.action("leadmail",function(id){ var e=String((F.D.leads.find(function(x){ return x.id===F.UI.leadSel; })||{}).email||"").toLowerCase(), hit=LMS[e]&&LMS[e].list.find(function(m){ return m.id===id; });
  if(hit&&!F.D.mail.messages.some(function(m){ return m.id===id; })) F.UI.msr={q:e,acc:"all",busy:false,list:LMS[e].list,err:""};   /* ältere Mail aus der Suche: Postfach findet sie darüber */
  if(F.M&&F.M.open) F.M.open(id,{fromOutside:true}); });
function leadInvoices(l){ if(!F.D.sev) return []; var cid=leadCid(l); return (F.D.sev.invoices||[]).filter(function(i){ return docHit(l,i,cid); }); }

/* ---------- Angebote (Order, Typ AN) ---------- */
var OFF=F.OFF={list:null,err:"",at:0,busy:false};
var OSTAT={100:["Entwurf","grey"],200:["versendet","info"],300:["abgelehnt","bad"],500:["angenommen","ok"],750:["teilw. berechnet","ok"],1000:["berechnet","ok"]};
function offOpen(o){ return o.status===100||o.status===200; }
F.offersLoad=function(force){
  if(OFF.busy) return Promise.resolve(); OFF.busy=true;
  return F.api("/admin/api/sevdesk/offers"+(force?"?force=1":"")).then(function(j){ OFF.busy=false; OFF.at=Date.now(); if(j&&j.ok&&Array.isArray(j.offers)){ OFF.list=j.offers; OFF.err=""; } else OFF.err=(j&&j.error)||"Fehler"; if(F.current==="kunden"||F.current==="geld") F.render(); })
    .catch(function(){ OFF.busy=false; OFF.at=Date.now(); OFF.err="Keine Verbindung zum Server."; if(F.current==="kunden") F.render(); });
};
/* Zuordnung Angebot ↔ Lead wie bei den Rechnungen (Kontakt-ID, eindeutige E-Mail, exakter Name) */
function leadOffers(l){ var cid=leadCid(l); return (OFF.list||[]).filter(function(o){ return docHit(l,o,cid); }); }
/* Lead zu einem Angebot: per Kontakt (Regel 1/2), sonst nur bei genau einem exakten Namenstreffer */
function offerLead(o){ var strong=[], weak=[];
  (F.D.leads||[]).forEach(function(l){ if(l.stage==="verloren") return; var cid=leadCid(l); if(cid&&o.contactId){ if(cid===String(o.contactId)) strong.push(l); } else if(nameHit(o.contact,l)) weak.push(l); });
  return strong.length?strong.sort(recent)[0]:weak.length===1?weak[0]:null; }
F.offerLead=offerLead;   /* zangebot.js: Empfänger-Mail vorbelegen */
function offTag(o){ var s=OSTAT[o.status]||[String(o.status),"grey"]; return o.overdue?'<span class="tag bad">abgelaufen</span>':'<span class="tag '+s[1]+'">'+s[0]+'</span>'; }
F.offTag=offTag;
F.offerLine=function(o){ return '<span><a href="/admin/api/sevdesk/offer-pdf?id='+encodeURIComponent(o.id)+'" target="_blank" rel="noopener" data-docview data-doctitle="Angebot '+esc(o.nr||"")+'">'+esc(o.nr||"Angebot")+'</a> · '+de(o.date)+' · <span class="num money">'+eur(o.gross)+'</span> '+offTag(o)+'</span>'; };
/* Angebotskarte (neues Design 03.12.2026): Kunde als Titel, Nr. (PDF) · Datum · gültig bis, rechts Betrag + Status, darunter die Aktionen – eine Hauptaktion gefüllt */
var OFLT={open:offOpen,acc:function(o){ return o.status>=500; },rej:function(o){ return o.status===300; },all:function(){ return true; }};
function offerCard(o){
  var l=offerLead(o), canInv=o.status===200||o.status===500||o.status===750, id=esc(o.id);
  var btn=function(act,lb,cls,title){ return '<button type="button" class="btn'+(cls?" "+cls:"")+'" data-act="'+act+'"'+(title?' title="'+title+'"':'')+'>'+lb+'</button>'; };
  var desc=o.header&&!/^angebot( |$)/i.test(o.header)?o.header:(o.lines||[]).map(function(x){ return x.name; }).slice(0,3).join(", ");
  var tone=o.overdue||o.status===300?"bad":o.status===100?"warn":o.status>=500?"ok":"glow";
  return '<div class="ku-off"><div class="ku-ot"><span class="ku-ic '+tone+'">'+F.svg("offer")+'</span>'+
    '<span class="ku-ol">'+(l?'<button type="button" class="ku-oc" data-act="lead:'+esc(l.id)+'" title="Kundenakte öffnen">'+esc(o.contact||"—")+'</button>':'<b class="ku-oc">'+esc(o.contact||"—")+'</b>')+
      '<span class="ku-om"><a href="/admin/api/sevdesk/offer-pdf?id='+encodeURIComponent(o.id)+'" target="_blank" rel="noopener" data-docview data-doctitle="Angebot '+esc(o.nr||"Entwurf")+'">'+esc(o.nr||"Entwurf")+'</a> · '+deShort(o.date)+
      (o.validUntil?' · <span class="'+(o.overdue?'bad-t':'')+'" title="'+(o.validEst?'geschätzt: Angebotsdatum + 30 Tage':'laut Angebotstext')+'">gültig bis '+(o.validEst?'~':'')+de(o.validUntil)+'</span>':'')+'</span>'+
      (desc?'<span class="ku-od">'+esc(desc)+'</span>':'')+'</span>'+
    '<span class="ku-or"><b class="num money">'+eur(o.gross)+'</b><small class="num">netto <span class="money">'+eur(o.net)+'</span></small>'+offTag(o)+'</span></div>'+
    '<div class="ku-oa">'+(canInv?btn("offinv:"+id,"In Rechnung","primary"):'')+
      (o.status===100&&F.offerDeliver?btn("offmail:"+id,"Per Mail senden","primary","Mail mit PDF zum Prüfen öffnen – gesendet wird erst mit „Senden“")+btn("offprint:"+id,"Drucken","","Drucken und persönlich übergeben – keine Mail"):'')+
      (o.status===100?btn("offedit:"+id,"Bearbeiten","","Entwurf ändern – Nummer bleibt gleich"):'')+btn("offpdf:"+id,"PDF")+
      (canInv?btn("offar:"+id,"Abschlag","","Abschlagsrechnung (Anzahlung) erstellen"):'')+(o.status===750?btn("offer:"+id,"Schlussrechnung","","Schlussrechnung abzüglich der bezahlten Abschläge"):'')+
      (o.status<750?btn("offstat:"+id,"Status"):'')+'</div></div>';
}
F.offersPanelHtml=function(){ if(!OFF.busy&&((!OFF.list&&!OFF.err)||!OFF.at||Date.now()-OFF.at>30000)) F.offersLoad(!!OFF.list); return offersPanel(); };   /* beim Öffnen frisch laden – sonst fehlen neu angelegte Angebote */
function offersPanel(){
  var f=F.UI.offF||"open", all=OFF.list||[];
  var list=all.filter(OFLT[f]||OFLT.open), openL=all.filter(offOpen);
  var chip=function(k,lb){ var n=all.filter(OFLT[k]).length; return '<button type="button" data-act="offf:'+k+'" aria-pressed="'+(f===k)+'">'+lb+(n?'<em>'+n+'</em>':'')+'</button>'; };
  var body=OFF.list==null?'<div class="ku-empty sm">'+F.svg("offer")+'<span>'+(OFF.err?'Angebote konnten nicht geladen werden: '+esc(OFF.err)+'</span><button type="button" class="btn" data-act="offreload">Erneut versuchen</button>':'Lade Angebote …</span>')+'</div>':
    (list.map(offerCard).join("")||'<div class="ku-empty sm">'+F.svg("offer")+'<span>Keine Angebote in dieser Ansicht.</span></div>');
  return '<section class="ku-offers" id="offers"><div class="ku-sh"><h2 class="ku-h2">Angebote</h2><span class="ku-sum num">'+(openL.length?openL.length+' offen · <span class="money">'+eur0(openL.reduce(function(s,o){return s+o.gross;},0))+'</span>':'')+'</span>'+
    '<button type="button" class="btn" data-act="newoffer">'+F.svg("plus")+'Neues Angebot</button></div>'+
    '<div class="ku-chips" role="toolbar" aria-label="Angebote filtern">'+chip("open","Offen")+chip("acc","Angenommen")+chip("rej","Abgelehnt")+chip("all","Alle")+'</div>'+
    '<div class="ku-olist">'+body+'</div></section>';
}
F.action("offf",function(k,el){ var jump=el&&el.closest&&el.closest(".pipe,.ku-kpis,.ku-needs"); F.UI.offF=k; F._forceRender=true; F.render(); var s=jump&&document.getElementById("offers"); if(s&&s.scrollIntoView) s.scrollIntoView({behavior:"smooth",block:"start"}); });
/* „Braucht dich“: Angebots-Entwurf → derselbe Dialog wie nach dem Anlegen (Per Mail / Drucken / Später) */
F.action("offdeliver",function(id){ var o=offById(id); if(!o||!F.offerDeliver) return; F.offerDeliver({id:o.id,nr:o.nr,contact:o.contact,contactId:o.contactId,gross:o.gross,validUntil:o.validUntil,status:o.status}); });
F.action("offreload",function(){ OFF.list=null; OFF.err=""; F.render(); F.offersLoad(true); });
/* Angebots-Entwurf bearbeiten (Simon 11.11.2026): gleicher Dialog wie „Neues Angebot“, vorausgefüllt; Speichern überschreibt denselben Entwurf */
F.action("offedit",function(id){ F.toast("Lade Angebot …"); F.api("/admin/api/sevdesk/offer-detail?id="+encodeURIComponent(id)).then(function(j){
  if(!j||!j.ok){ F.toast("Laden nicht möglich: "+((j&&j.error)||"Fehler"),true); return; } var o=j.offer;
  if(o.status!==100){ F.toast("Nur Entwürfe können bearbeitet werden",true); return; }
  var m=String(o.footText||"").match(/gültig bis (\d{2})\.(\d{2})\.(\d{4})\.?/i), valid=m?m[3]+"-"+m[2]+"-"+m[1]:"", foot=String(o.footText||"").replace(/^Dieses Angebot ist gültig bis \d{2}\.\d{2}\.\d{4}\.\n?/,"");
  F.openInvoice({kind:"offer",id:o.id,nr:o.nr,title:"Angebot "+(o.nr||"")+" bearbeiten",contactName:o.contactName,address:o.address,header:o.header,headText:o.headText,footText:foot,invoiceDate:o.orderDate,validUntil:valid,alternatives:o.alternatives,taxRule:o.taxRule||undefined,items:j.items});
}).catch(function(){ F.toast("Keine Verbindung zum Server.",true); }); });
F.action("offpdf",function(id){ F.viewDoc("/admin/api/sevdesk/offer-pdf?id="+encodeURIComponent(id),"Angebot"); });
function offById(id){ return (OFF.list||[]).find(function(o){ return o.id===id; }); }
function offPost(path,body,okMsg){ return F.api(path,{body:Object.assign({confirm:true},body)}).then(function(j){ if(!j||!j.ok){ F.toast("Abgelehnt: "+((j&&j.error)||"unbekannt"),true); return null; } F.toast(okMsg); F.offersLoad(true); return j; }).catch(function(){ F.toast("Keine Verbindung zum Server.",true); return null; }); }
F.action("offstat",function(id){
  var o=offById(id); if(!o) return;
  var opts=[[200,"Versendet / offen"],[500,"Angenommen"],[300,"Abgelehnt"]].filter(function(x){ return x[0]!==o.status; });
  F.modal('<h2 style="font-size:19px">Status von '+esc(o.nr||"Angebot")+' ändern</h2><p class="muted" style="margin:0">'+esc(o.contact)+' · '+eur(o.gross)+' · jetzt: '+esc((OSTAT[o.status]||[o.status])[0])+'</p><p class="muted">Wird sofort gespeichert.'+(o.status===100?' „Versendet“ markiert den Entwurf als per PDF versendet (es wird keine Mail verschickt).':'')+'</p>'+
    '<div class="foot"><span>'+(o.status===100?'<button type="button" class="btn danger" data-act="offdel:'+esc(id)+'">Entwurf löschen</button>':'')+'</span><span class="row wrap">'+opts.map(function(x){ return '<button type="button" class="btn'+(x[0]===500?" primary":x[0]===300?" danger":"")+'" data-act="offsetstat:'+esc(id)+'|'+x[0]+'">'+x[1]+'</button>'; }).join("")+'<button type="button" class="btn" data-closemodal>Abbrechen</button></span></div>',"narrow");
});
F.action("offdel",function(id){
  var o=offById(id); if(!o||o.status!==100) return;
  F.modal('<h2 style="font-size:19px">'+esc(o.nr||"Angebot")+' löschen?</h2><p class="muted" style="margin:0">'+esc(o.contact)+' · '+eur(o.gross)+' · Entwurf</p><p class="muted">Der Entwurf wird endgültig gelöscht.</p>'+
    '<div class="foot"><span></span><span class="row wrap"><button type="button" class="btn" data-closemodal>Abbrechen</button><button type="button" class="btn danger" data-act="offdelgo:'+esc(id)+'">Endgültig löschen</button></span></div>',"narrow");
});
F.action("offdelgo",function(id){ var o=offById(id); F.closeModal(); offPost("/admin/api/sevdesk/offer-delete",{id:id},"Angebot "+((o&&o.nr)||"")+" gelöscht"); });
F.action("offsetstat",function(v){
  var p=v.split("|"), id=p[0], st=+p[1], o=offById(id); F.closeModal();
  offPost("/admin/api/sevdesk/offer-status",{id:id,status:st},"Angebot "+((o&&o.nr)||"")+": "+(OSTAT[st]||[st])[0]).then(function(j){
    if(!j||st!==500) return; var l=o&&offerLead(o), order=["anfrage","entwurf","angebot","auftrag","erledigt"];
    if(l&&order.indexOf(l.stage||"anfrage")<order.indexOf("auftrag")) F.toast("Angebot angenommen",false,"Lead → Auftrag",function(){ leadPost({op:"update",id:l.id,patch:{stage:"auftrag"}}).then(function(r){ if(r){ F.toast((l.company||l.name)+" ist jetzt in „Auftrag“"); F.render(); } }); });
  });
});
/* Abschlags- und Schlussrechnung (Abschläge aus dem Angebot, Schlussrechnung erst wenn alle Abschläge bezahlt) */
F.action("offar",function(id){
  var o=offById(id); if(!o) return;
  F.modal('<form data-form="offar" data-id="'+esc(id)+'" class="stackf"><div class="row-between"><h2 style="font-size:19px">Abschlagsrechnung zu '+esc(o.nr||"Angebot")+'</h2>'+F.btnClose()+'</div><p style="margin:0">'+esc(o.contact||"")+' · Angebot '+eur(o.gross)+' brutto</p>'+
    '<div class="grid2"><label class="fl">Prozent<input class="f num" name="percent" type="number" step="0.1" min="0" max="100" value="50"></label><label class="fl">oder Betrag brutto (€)<input class="f num" name="amount" type="number" step="0.01" min="0" placeholder="leer = Prozent"></label></div>'+
    '<p class="muted" style="margin:0;font-size:13px">USt auf Anzahlungen ist mit Zahlungseingang fällig (Mindest-Istbesteuerung) – das berücksichtigt die UVA automatisch. Die Schlussrechnung zieht alle bezahlten Abschläge ab.</p>'+
    '<div class="foot"><span class="err" id="offArErr"></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Entwurf erstellen</button></span></div></form>',"narrow");
});
/* Rechnung aus einem Angebot, das in einem Auftrag hängt → der Auftrag merkt sich auch die Rechnung (nur Cockpit-Daten, blockiert nie) */
function linkFromOffer(offerId,inv){ if(!inv||!inv.id||!F.projectsOfDoc||!F.projLinkDoc) return;
  F.projectsOfDoc(offerId,"offer").forEach(function(p){ F.projLinkDoc(p.id,"invoice",{id:String(inv.id),nr:inv.nr||inv.invoiceNumber||""}).then(function(ok){ if(!ok) F.toast("Rechnung angelegt – Verknüpfung mit dem Auftrag „"+p.name+"“ nicht gespeichert",true); }); }); }
F.form("offar",function(f){ var id=f.getAttribute("data-id"), amt=+f.amount.value||0, pct=amt?0:(+f.percent.value||0), err=document.getElementById("offArErr");
  F.api("/admin/api/fin/partial",{body:{confirm:true,orderId:id,percent:pct,amount:amt}}).then(function(j){ if(!j||!j.ok){ err.textContent=(j&&j.error)||"Fehler"; return; } F.closeModal(); F.toast("Abschlagsrechnung als Entwurf angelegt"); linkFromOffer(id,j.result); F.offersLoad(true); F.load(true); F.UI.fin="invd:"+j.result.id; F.go("geld"); }); });
F.action("offer",function(id){
  var o=offById(id); if(!o) return;
  F.confirm("Schlussrechnung zu "+(o.nr||"dem Angebot")+" erstellen? Alle Positionen des Angebots, abzüglich der bezahlten Abschlagsrechnungen.","Schlussrechnung erstellen",function(){
    F.api("/admin/api/fin/final",{body:{confirm:true,orderId:id}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Schlussrechnung als Entwurf angelegt"); linkFromOffer(id,j.result); F.offersLoad(true); F.load(true); F.UI.fin="invd:"+j.result.id; F.go("geld"); });
  });
});
F.action("offinv",function(id){
  var o=offById(id); if(!o) return;
  F.confirm("Aus "+(o.nr||"dem Angebot")+" ("+eur(o.gross)+") eine Rechnung als Entwurf erstellen?","Rechnung erstellen",function(){
    offPost("/admin/api/sevdesk/offer-invoice",{id:id},"Rechnungsentwurf aus "+(o.nr||"Angebot")+" angelegt").then(function(j){ if(j){ F.load(true); if(j.id) F.toast("Rechnungsentwurf angelegt",false,"Öffnen",function(){ F.UI.fin="invd:"+j.id; F.go("geld"); }); linkFromOffer(id,j); } });
  });
});
F.openOffer=function(pre){ F.openInvoice(Object.assign({kind:"offer",title:"Neues Angebot",header:"Angebot"},pre||{})); };
F.action("newoffer",function(){ F.openOffer({}); });
/* Vorbelegung Rechnung/Angebot aus der Kundenakte: verknüpfter Buchhaltungs-Kontakt (Name wie dort, damit Adresse & Kunden-Nr. passen), sonst Firma/Name des Leads */
function leadPre(l){ var M=metaIdx(), c=l.contactId&&M?M.byId[String(l.contactId)]||null:null, nm=c?c.name:(l.company||l.name), person=l.name&&F.normName(l.name)!==F.normName(nm)?l.name:"";   /* Person als z. H., wenn der Rechnungsname eine Firma ist */
  var pre={contactName:nm,email:l.email||(c&&c.email)||"",address:[nm,person].filter(Boolean).join("\n"),after:{leadId:l.id}};
  if(l.contactId) pre.contactId=String(l.contactId);   /* greift im Dialog nur, solange der Name unverändert bleibt */
  return pre; }
/* mit verknüpftem Kontakt erst die Kontakte laden (sonst öffnet der Dialog sofort) */
function withMeta(l,fn){ if(!l.contactId||metaIdx()||!F.loadMeta) return fn(); F.loadMeta(function(){ fn(); }); }
F.action("leadoffer",function(id){ var l=F.D.leads.find(function(y){return y.id===id;}); if(!l) return;
  var g=+l.value||0;
  withMeta(l,function(){ F.openOffer(Object.assign(leadPre(l),{title:"Angebot · "+(l.company||l.name),
    header:"Angebot"+(l.topic?" "+l.topic:""),headText:"Vielen Dank für Ihre Anfrage"+(l.topic?" zum Thema „"+l.topic+"“":"")+". Gerne biete ich Ihnen folgende Leistungen an:",
    items:[{name:l.topic||"Website",priceGross:g?String(Math.round(g*1.2*100)/100):"",priceNet:g?g:undefined,taxRate:20,qty:1}]})); }); });   /* Wert netto → netto-genau (A10) */
function leadPost(body){ return F.api("/admin/api/leads",{body:body}).then(function(j){ if(!j||!j.ok){ F.toast("Speichern fehlgeschlagen: "+((j&&j.error)||""),true); return null; } F.D.leads=j.leads; return j; })
  .catch(function(){ F.toast("Keine Verbindung zum Server.",true); return null; }); }

function drawerOn(){ var d=document.getElementById("drawer"); return !!(d&&d.classList.contains("on")); }
function curLead(){ return ((F.D&&F.D.leads)||[]).find(function(x){ return x.id===F.UI.leadSel; })||null; }
/* Auffrischen der offenen Kundenakte: getippte, noch nicht gespeicherte Eingaben und die Scroll-Position bleiben erhalten */
var LEDIRTY="";
F.listen("input",'#drawer form[data-form="leadedit"]',function(){ LEDIRTY=F.UI.leadSel||""; });
function formKeep(id){ var d=document.getElementById("drawer"), f=d&&d.querySelector('form[data-form="leadedit"]'); if(!f||!drawerOn()||F.UI.leadSel!==id) return null;
  var v=null; if(LEDIRTY===id){ v={}; ["name","company","email","phone","topic","value","notes"].forEach(function(k){ if(f[k]) v[k]=f[k].value; }); }
  return {top:d.scrollTop,v:v}; }
function formRestore(k){ if(!k) return; var d=document.getElementById("drawer"), f=d&&d.querySelector('form[data-form="leadedit"]');
  if(k.v&&f) Object.keys(k.v).forEach(function(n){ if(f[n]) f[n].value=k.v[n]; }); if(d) d.scrollTop=k.top; }
function typing(){ var a=document.activeElement, d=document.getElementById("drawer"); return !!(a&&d&&d.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); }
function ctLabel(c){ return c?c.name+(c.nr?" · Kd.-Nr. "+c.nr:""):"Kontakt verknüpft"; }
/* ---------- Kundenakte (neues Design 03.12.2026, PC und Handy gleich): Kopf mit Avatar + Hauptaktion „Mail schreiben“, Schnellaktionen,
   „Nächster Schritt“, danach Abschnitte als Karten (Kontakt & Buchhaltung, Phase, Aufträge, KI, Nachricht, Mails, Angebote, Rechnungen, Daten, Verlauf) ---------- */
function kRow(k,v,tail){ return '<div class="kua-row"><span class="kua-k">'+k+'</span><span class="kua-v">'+v+'</span>'+(tail?'<span class="kua-tl">'+tail+'</span>':'')+'</div>'; }
function kLink(attr,k,v,cls){ return '<button type="button" class="kua-row kua-go'+(cls?" "+cls:"")+'" '+attr+'><span class="kua-k">'+k+'</span><span class="kua-v">'+v+'</span>'+F.svg("chevR")+'</button>'; }
/* Buchhaltungs-Kontakt (verknüpft / per E-Mail erkannt / verknüpfen) und offene Rechnungen */
function acctRows(l){ if(F.D.sevConfigured===false) return "";
  var w=F.who({leadId:l.id}), c=w.contact, out="";
  if(l.contactId) out+=kRow("Buchhaltung ✓",F.actions.sdct?'<button type="button" class="link" data-act="sdct:'+esc(l.contactId)+'" title="Kontakt in der Buchhaltung öffnen">'+esc(ctLabel(c))+'</button>':esc(ctLabel(c)),'<button type="button" class="link" data-act="leadctunset">Lösen</button>');
  else if(w.contactId&&c) out+=kRow("Buchhaltung",esc(ctLabel(c))+' <span class="kua-mu">· gleiche E-Mail</span>','<button type="button" class="btn sm" data-act="leadctset:'+esc(c.id)+'">Verknüpfen</button><button type="button" class="link" data-act="leadct">Anderen wählen</button>');
  else out+=kRow("Buchhaltung",'<span class="kua-mu">nicht verknüpft</span>','<button type="button" class="btn sm" data-act="leadct">Mit Kontakt verknüpfen</button>');
  if(w.openInvoices.length) out+=kLink('data-act="kdopen:'+esc(l.id)+'"',w.openInvoices.length+' offen'+(w.overdueCount?' <span class="bad-t">('+w.overdueCount+' überfällig)</span>':''),'<span class="num money">'+eur(w.openSum)+'</span>',w.overdueCount?"bad":"warn");
  return out; }
function kCard(title,body,right,cls){ return '<section class="kua-card'+(cls?" "+cls:"")+'"><div class="kua-ch"><h3>'+title+'</h3>'+(right||"")+'</div>'+body+'</section>'; }
function kEmpty(t){ return '<p class="kua-none">'+t+'</p>'; }
function akte(l,st,mails,invs,offs){
  var m=mob(), tel=l.phone?String(l.phone).replace(/[^\d+]/g,""):"", person=l.company&&l.name&&F.normName(l.name)!==F.normName(l.company)?l.name:"", ns=nextStep(l), id=esc(l.id);
  var tile=function(act,icn,lb,title){ return '<button type="button" class="kua-a" data-act="'+act+'"'+(title?' title="'+title+'"':'')+'>'+F.svg(icn)+'<span>'+lb+'</span></button>'; };
  var h='<div class="kua">'+
    '<div class="kua-h">'+(m?'<button type="button" class="kua-x" data-close aria-label="Zurück">'+F.svg("chevL")+'</button>':'')+av(l.company||l.name,true)+
      '<div class="kua-ht"><small>Kundenakte</small><h2>'+esc(l.company||l.name)+'</h2><span>'+esc([person,l.topic||"","seit "+de(l.created)].filter(Boolean).join(" · "))+'</span></div>'+
      (m?'':'<button type="button" class="kua-x" data-close aria-label="Schließen">'+F.svg("close")+'</button>')+'</div>'+
    '<div class="kua-pills">'+stPill(st)+(val(l)?'<span class="ku-ph grey num money">'+eur0(l.value)+'</span>':'')+(l.entwurf?'<span class="ku-ph glow">Gratis-Entwurf gewünscht</span>':'')+'</div>'+
    '<div class="kua-cta"><button type="button" class="btn primary kua-pri" data-act="replylead:'+id+'"'+(l.email?'':' disabled title="Keine E-Mail-Adresse hinterlegt"')+'>'+F.svg("send")+'Mail schreiben</button>'+
      '<div class="kua-acts">'+(tel?'<a class="kua-a" href="tel:'+esc(tel)+'">'+F.svg("phone")+'<span>Anrufen</span></a>':'<button type="button" class="kua-a" disabled title="Keine Telefonnummer">'+F.svg("phone")+'<span>Anrufen</span></button>')+
        tile("leadoffer:"+id,"offer","Angebot","Angebot erstellen")+tile("leadinvoice:"+id,"euro","Rechnung","Rechnung erstellen")+
        (F.actions.tkprojfromlead?tile("tkprojfromlead:"+id,"board","Auftrag","Auftrag anlegen"):'')+tile("leadtodo:"+id,"check","Aufgabe","Als Aufgabe für heute anlegen")+'</div></div>'+
    (ns&&ns!=="—"?'<div class="kua-next"><span class="ku-ic glow">'+F.svg("flag")+'</span><span><small>Nächster Schritt</small><b>'+esc(ns)+'</b></span></div>':'')+
    kCard("Kontakt",
      (l.email?(F.actions.mmailto?kLink('data-act="mmailto:'+esc(l.email)+'"',"E-Mail",esc(l.email)):'<a class="kua-row kua-go" href="mailto:'+esc(l.email)+'"><span class="kua-k">E-Mail</span><span class="kua-v">'+esc(l.email)+'</span>'+F.svg("chevR")+'</a>'):kRow("E-Mail",'<span class="kua-mu">keine</span>'))+
      (tel?'<a class="kua-row kua-go" href="tel:'+esc(tel)+'"><span class="kua-k">Telefon</span><span class="kua-v">'+esc(l.phone)+'</span>'+F.svg("chevR")+'</a>':'')+
      acctRows(l)+kRow("Gekommen über",esc(l.source||"—"))+kRow("Gratis-Entwurf",l.entwurf?"Ja, gewünscht":"Nein"),"","kua-flush")+
    kCard("Phase",'<div class="kua-stages">'+STAGES.map(function(s){ return '<button type="button" data-stage="'+s[0]+'" class="'+(s[0]===st?"on":"")+'"'+(s[0]===st?' aria-pressed="true"':'')+'>'+s[1]+'</button>'; }).join("")+'</div>'+
      '<button type="button" class="kua-lost" data-stage="verloren">'+(st==="verloren"?"✓ als verloren markiert":"Als verloren markieren")+'</button>')+
    (F.tkLeadHtml?(function(x){ return x?'<section class="kua-card kua-ext">'+x+'</section>':''; })(F.tkLeadHtml(l)):'')+
    (F.kiLeadHtml?'<section class="kua-card kua-ki">'+F.kiLeadHtml(l)+'</section>':'')+
    (l.message?kCard("Nachricht aus dem Formular",'<div class="mbody quote kua-msg">'+esc(l.message)+'</div>'):'')+
    kCard("Mails",mails.length?'<div class="kua-list">'+mails.map(function(x){ return '<button type="button" class="kua-li" data-act="leadmail:'+esc(x.id)+'"><span class="kua-li-t"><b>'+esc(x.subject||"(kein Betreff)")+'</b><span>'+deShort(String(x.date).slice(0,10))+'</span></span>'+F.svg("chevR")+'</button>'; }).join("")+'</div>':
      kEmpty(leadMailBusy(l)?'Durchsucht das Postfach …':'Keine Mails mit '+esc(l.email||"dieser Adresse")+' im Postfach.'),'<span class="kua-cnt">'+(leadMailBusy(l)?'sucht …':(mails.length||""))+'</span>')+
    kCard("Angebote",offs.length?'<div class="kua-list">'+offs.slice(0,8).map(function(o){ return '<a class="kua-li" href="/admin/api/sevdesk/offer-pdf?id='+encodeURIComponent(o.id)+'" target="_blank" rel="noopener" data-docview data-doctitle="Angebot '+esc(o.nr||"")+'"><span class="kua-li-t"><b>'+esc(o.nr||"Angebot")+'</b><span>'+de(o.date)+'</span></span><span class="kua-li-r"><b class="num money">'+eur(o.gross)+'</b>'+offTag(o)+'</span></a>'; }).join("")+'</div>':
      kEmpty(OFF.list==null?(OFF.err?"Angebote nicht geladen.":"Lade …"):"Noch keine."),'<button type="button" class="link" data-act="leadoffer:'+id+'">+ Neu</button>')+
    kCard("Rechnungen",invs.length?'<div class="kua-list">'+invs.slice(0,10).map(function(i){ var s=F.invState(i), nr=i.nr||"Entwurf", url="/admin/api/sevdesk/pdf?id="+encodeURIComponent(i.id);
        return '<div class="kua-li kua-inv"><button type="button" class="kua-li-m" data-act="fin:invd:'+esc(i.id)+'" title="Rechnung öffnen"><span class="kua-li-t"><b>'+esc(nr)+'</b><span>'+de(i.date)+'</span></span><span class="kua-li-r"><b class="num money">'+eur(i.gross)+'</b><span class="tag '+s[0]+'">'+s[1]+'</span></span></button>'+
          '<a class="kua-pdf" href="'+esc(url)+'" target="_blank" rel="noopener"'+docA(url,"Rechnung "+nr)+' title="PDF ansehen" aria-label="PDF '+esc(nr)+' ansehen">'+F.svg("pdfdoc")+'</a></div>'; }).join("")+'</div>'+
        (invs.length>10&&F.actions.fin?'<button type="button" class="kua-more" data-act="kdinv:'+id+'">Alle '+invs.length+' Rechnungen in Finanzen</button>':''):kEmpty("Noch keine."),
      invs.length>10?'<span class="kua-cnt">'+invs.length+'</span>':'<button type="button" class="link" data-act="leadinvoice:'+id+'">+ Neu</button>')+
    kCard("Daten &amp; Notizen",'<form data-form="leadedit" class="stackf kua-form"><div class="kua-g2"><label class="fl">Name<input class="f" name="name" value="'+esc(l.name||"")+'"></label><label class="fl">Firma / Verein<input class="f" name="company" value="'+esc(l.company||"")+'"></label>'+
      '<label class="fl">E-Mail<input class="f" name="email" type="email" value="'+esc(l.email||"")+'"></label><label class="fl">Telefon<input class="f" name="phone" type="tel" value="'+esc(l.phone||"")+'"></label>'+
      '<label class="fl">Thema<input class="f" name="topic" value="'+esc(l.topic||"")+'"></label><label class="fl">Projektwert (€)<input class="f num" name="value" type="number" inputmode="decimal" min="0" step="50" value="'+(l.value||"")+'"></label></div>'+
      '<label class="fl">Notizen<textarea class="f" name="notes" rows="4" placeholder="Was wurde besprochen, was ist der nächste Schritt?">'+esc(l.notes||"")+'</textarea></label><div class="kua-save"><button class="btn primary" type="submit">Speichern</button></div></form>')+
    ((l.history||[]).length?kCard("Verlauf",'<ol class="kua-hist">'+l.history.slice().reverse().map(function(x){ return '<li><span>'+de(x.at)+'</span><b>'+esc(stageName(x.stage))+'</b></li>'; }).join("")+'</ol>'):'')+
    '<div class="kua-foot"><button type="button" class="kua-del" data-act="leaddel:'+id+'">'+F.svg("trash")+'Kunde löschen</button></div>'+
  '</div>';
  return h;
}
function openLead(id){
  var l=F.D.leads.find(function(x){return x.id===id;}); if(!l) return;
  var keep=formKeep(id); if(F.UI.leadSel!==id) LEDIRTY=""; F.UI.leadSel=id;
  var st=l.stage||"anfrage", mails=leadMails(l), invs=leadInvoices(l), offs=leadOffers(l); leadMailSearch(l);
  if(!metaIdx()) metaWarm(function(){ if(F.UI.leadSel===id&&drawerOn()&&!typing()) openLead(id); });   /* Kontakte da → exakte Zuordnung per E-Mail */
  var refresh=function(){ if(F.UI.leadSel&&curLead()) openLead(F.UI.leadSel); };
  F.openDrawer(akte(l,st,mails,invs,offs),refresh);
  formRestore(keep);
}
F.openLead=openLead;
/* Sprungziel lead:<id> – fehlt der Lead (gerade erst angelegt, z. B. aus dem Chat), einmal neu laden */
F.action("lead",function(id){ if((F.D.leads||[]).some(function(x){ return x.id===id; })) return openLead(id);
  F.toast("Lade Kundenakte …"); F.load(true).then(function(){ if((F.D.leads||[]).some(function(x){ return x.id===id; })) openLead(id); else F.toast("Lead nicht gefunden",true); }); });
/* offene Rechnungen des Kunden: eine → direkt, mehrere → Finanzen, gefiltert auf den Kunden */
F.action("kdopen",function(id){ var o=F.who({leadId:id}).openInvoices; if(!o.length||!F.actions.fin) return; if(o.length===1) return F.actions.fin("invd:"+o[0].id); F.UI.fq_inv=o[0].contact||""; F.actions.fin("inv:open"); });
F.action("kdinv",function(id){ var l=(F.D.leads||[]).find(function(x){ return x.id===id; }); if(!l||!F.actions.fin) return; var inv=leadInvoices(l); F.UI.fq_inv=(inv[0]&&inv[0].contact)||l.company||l.name||""; F.actions.fin("inv:all"); });
/* Lead ↔ Buchhaltungs-Kontakt: nur per Klick (Vorschläge per E-Mail, dann exakter Name, sonst Suche) */
function ctSuggest(l){ var M=metaIdx(); if(!M) return []; var out=[], seen={}, add=function(c,why){ if(!c||seen[c.id]) return; seen[c.id]=1; out.push({c:c,why:why}); };
  var em=F.normMail(l.email); if(em) (M.byMail[em]||[]).forEach(function(c){ add(c,"gleiche E-Mail"); });
  M.m.contacts.forEach(function(c){ if(nameHit(c.name,l)) add(c,"gleicher Name"); });
  return out.slice(0,8); }
function ctRow(c,why){ return '<button type="button" class="tk-lr" data-act="leadctset:'+esc(c.id)+'"><span class="sw" style="background:var(--glow)"></span><span><b>'+esc(c.name)+'</b><small>'+esc([c.nr?"Kd.-Nr. "+c.nr:"",c.email,[c.zip,c.city].filter(Boolean).join(" "),why].filter(Boolean).join(" · "))+'</small></span></button>'; }
function ctDialog(l,state){ var M=metaIdx(), s=ctSuggest(l);
  F.modal('<div class="stackf" id="leadCtDlg"><div class="row-between"><h2 style="font-size:19px">Mit Buchhaltungs-Kontakt verknüpfen</h2>'+F.btnClose()+'</div>'+
    '<p class="muted" style="margin:0">'+esc(l.company||l.name)+': Die Kundenakte zeigt danach genau die Rechnungen und Angebote dieses Kontakts, neue Rechnungen aus der Kundenakte gehen an ihn.</p>'+
    (!M?'<p class="muted" style="margin:0">'+(state==="err"?"Kontakte konnten nicht geladen werden.":"Lade Kontakte …")+'</p>':
      (s.length?'<div><div class="sec-t">Vorschläge</div>'+s.map(function(x){ return ctRow(x.c,x.why); }).join("")+'</div>':'<p class="muted" style="margin:0">Kein Kontakt mit gleicher E-Mail oder gleichem Namen.</p>')+
      '<label class="fl">Anderen Kontakt suchen<input class="f" data-sugg="leadct" autocomplete="off" placeholder="Name, Kunden-Nr. oder E-Mail"></label>')+
    '<div class="foot"><span></span><button type="button" class="btn" data-closemodal>Abbrechen</button></div></div>',"narrow"); }
F.SUGG=F.SUGG||{};
F.SUGG.leadct={items:function(q){ var M=metaIdx(); if(!M) return []; return F.suggMatch(M.m.contacts.map(function(c){ return {label:c.name,sub:[c.nr?"Kd.-Nr. "+c.nr:"",c.email,[c.zip,c.city].filter(Boolean).join(" ")].filter(Boolean).join(" · "),nr:c.nr,email:c.email,id:c.id}; }),q,["label","nr","email"],10); },
  pick:function(input,it){ if(it&&it.id) F.actions.leadctset(String(it.id)); }};
F.action("leadct",function(){ var l=curLead(); if(!l) return; ctDialog(l);
  if(!metaIdx()&&F.loadMeta) F.loadMeta(function(){ if(document.getElementById("leadCtDlg")&&F.UI.leadSel===l.id) ctDialog(l,metaIdx()?"":"err"); }); });
F.action("leadctset",function(cid){ var l=curLead(); cid=String(cid||""); if(!l||!/^\d{1,12}$/.test(cid)) return;
  leadPost({op:"update",id:l.id,patch:{contactId:cid}}).then(function(j){ if(!j) return; var n=(j.leads||[]).find(function(x){ return x.id===l.id; }); F.closeModal();
    if(!n||String(n.contactId||"")!==cid){ F.toast("Der Server speichert die Verknüpfung noch nicht – bitte nach dem nächsten Update erneut versuchen",true); return; }
    var M=metaIdx(), c=M&&M.byId[cid]; F.toast("Verknüpft"+(c?" mit "+c.name:"")); F.render(); if(drawerOn()) openLead(l.id); }); });
F.action("leadctunset",function(){ var l=curLead(); if(!l) return;
  F.confirm("Verknüpfung mit dem Buchhaltungs-Kontakt lösen? Rechnungen und Angebote werden dann wieder über E-Mail bzw. Namen zugeordnet.","Lösen",function(){
    leadPost({op:"update",id:l.id,patch:{contactId:""}}).then(function(j){ if(j){ F.toast("Verknüpfung gelöst"); F.render(); if(drawerOn()) openLead(l.id); } }); }); });
F.listen("click","[data-stage]",function(el){ var sid=F.UI.leadSel, stage=el.getAttribute("data-stage"); if(!sid) return; leadPost({op:"update",id:sid,patch:{stage:stage}}).then(function(j){ if(j){ var nm="Phase: "+((STAGES.find(function(s){return s[0]===stage;})||[0,"verloren"])[1]); var at=stage!=="anfrage"&&F.tkLeadTasks&&F.tkApi?F.tkLeadTasks(sid).filter(function(t){ return /^Anfrage: /.test(t.title||""); })[0]:null;   /* automatische Anfrage-Aufgabe: ein Klick, keine Automatik */
  if(stage==="auftrag"&&F.actions.tkprojfromlead&&!(F.tkLeadProjects&&F.tkLeadProjects(sid).length)) F.toast(nm,false,"Auftrag anlegen",function(){ F.actions.tkprojfromlead(sid); });
  else if(at) F.toast(nm,false,"Anfrage-Aufgabe erledigen",function(){ F.tkApi("task.move",{id:at.id,status:"erledigt"}).then(function(r){ if(r&&r.ok) F.toast("Erledigt ✓"); }); });
  else F.toast(nm); F.render(); openLead(sid); } }); });
F.form("leadedit",function(f){ var sid=F.UI.leadSel; leadPost({op:"update",id:sid,patch:{name:f.name.value,company:f.company.value,email:f.email.value,phone:f.phone.value,topic:f.topic.value,value:f.value.value,notes:f.notes.value}}).then(function(j){ if(j){ LEDIRTY=""; F.toast("Gespeichert"); F.render(); openLead(sid); } }); });
/* Rechnung aus der Kundenakte: Adresse wie beim Angebot, Lead-Kontext (Phase → „Auftrag“, Kontakt merken) */
F.action("leadinvoice",function(id){ var l=F.D.leads.find(function(y){return y.id===id;}); if(l) withMeta(l,function(){ F.openInvoice(Object.assign(leadPre(l),{title:"Rechnung · "+(l.company||l.name)})); }); });
F.action("leadtodo",function(id){ var l=F.D.leads.find(function(y){return y.id===id;}); if(l) F.addTodo({text:"Lead: "+(l.company||l.name)+" – nächster Schritt",due:F.D.today,leadId:l.id}).then(function(j){ if(j&&j.ok) F.toast("Aufgabe angelegt",false,"Ansehen",function(){ F.go("auftraege"); }); }); });
F.action("replylead",function(id){ var l=F.D.leads.find(function(y){return y.id===id;}); if(l) F.compose({title:"Antwort an "+l.name,to:l.email,subject:"Deine Anfrage bei FS Creative"+(l.topic?" – "+l.topic:""),text:"Hallo "+String(l.name||"").split(" ")[0]+",\n\nvielen Dank für deine Anfrage!\n\n\nLiebe Grüße\nSimon\n\nFS Creative · Dorfstraße 3/1 · 6793 Gaschurn · +43 664 1430620"+(l.message?"\n\n> "+l.message.split("\n").join("\n> "):"")}); });
/* „Neuer Kunde“ – auch vorbefüllt von außen: F.newLead({name, company, email, phone, message, source, topic}) → danach öffnet die Kundenakte */
var NLSTAY=false;
function leadFormHtml(pre){ pre=pre||{}; var em=F.normMail(pre.email), dup=em&&(F.D.leads||[]).filter(function(l){ return F.normMail(l.email)===em; }).sort(recent)[0];
  return '<form data-form="newlead" class="stackf"><div class="row-between"><h2 style="font-size:20px">Neuer Kunde</h2>'+F.btnClose()+'</div>'+
    (dup?'<div class="notice"><span>Zu '+esc(em)+' gibt es schon einen Lead: <b>'+esc(dup.company||dup.name)+'</b>.</span><button type="button" class="btn" data-act="newleaddup:'+esc(dup.id)+'">Kundenakte öffnen</button></div>':'')+
    '<div class="grid2"><label class="fl">Name<input class="f" name="name" required'+(pre.name?'':' autofocus')+' value="'+esc(pre.name||"")+'"></label><label class="fl">Firma / Verein<input class="f" name="company" value="'+esc(pre.company||"")+'"></label><label class="fl">E-Mail<input class="f" name="email" type="email" value="'+esc(em||pre.email||"")+'"></label><label class="fl">Telefon<input class="f" name="phone" type="tel" value="'+esc(pre.phone||"")+'"></label></div>'+
    '<label class="fl">Thema<input class="f" name="topic" value="'+esc(pre.topic||"Website")+'"></label><label class="fl">Notiz<textarea class="f" name="message" rows="'+(pre.message?5:3)+'">'+esc(pre.message||"")+'</textarea></label><input type="hidden" name="source" value="'+esc(pre.source||"")+'">'+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Anlegen</button></span></div></form>'; }
F.newLead=function(pre){ NLSTAY=true; F.modal(leadFormHtml(pre),"narrow"); };
F.action("newlead",function(){ NLSTAY=false; F.modal(leadFormHtml({}),"narrow"); });
F.action("newleaddup",function(id){ F.closeModal(); F.actions.lead(id); });
F.form("newlead",function(f){ var before={}, btn=f.querySelector("[type=submit]"), stay=NLSTAY; (F.D.leads||[]).forEach(function(l){ before[l.id]=1; }); if(btn) btn.disabled=true;
  leadPost({op:"create",name:f.name.value,company:f.company.value,email:f.email.value,phone:f.phone.value,topic:f.topic.value,message:f.message.value,source:f.source&&f.source.value||undefined}).then(function(j){ if(btn) btn.disabled=false; if(!j) return;
    var nl=(j.leads||[]).find(function(l){ return !before[l.id]; }); F.closeModal(); F.toast("Lead angelegt");
    if(!stay&&F.current!=="kunden") F.go("kunden"); else F.render();
    if(nl) openLead(nl.id); }); });
F.searcher(function(q){ return F.D.leads.filter(function(l){ return (l.name+" "+(l.company||"")+" "+(l.email||"")+" "+(l.topic||"")).toLowerCase().indexOf(q)>-1; }).slice(0,6).map(function(l){ return {group:"Aufträge",label:l.company||l.name,sub:(l.topic||"")+" · "+((STAGES.find(function(s){return s[0]===(l.stage||"anfrage");})||[0,"verloren"])[1]),act:"lead:"+l.id}; }); });

/* ---------- Übersicht im neuen Design (Simon 03.12.2026): Kennzahlen als Karten, „Braucht dich“, Phasen-Chips, Lead-Karten; am PC zusätzlich Pipeline mit Ziehen ---------- */
function mob(){ return window.innerWidth<=900; }
var MSTAGES=STAGES.concat([["verloren","Verloren"]]);
var NEXT={anfrage:"Anfrage beantworten",entwurf:"Gratis-Entwurf erstellen",angebot:"Angebot schicken / nachfassen",auftrag:"Projekt umsetzen, Rechnung stellen",live:"Betreuung & Wartung",verloren:"—"};
function stageName(k){ return (MSTAGES.find(function(s){ return s[0]===k; })||[0,k])[1]; }
/* nächster Schritt: letzte Zeile der Notizen, sonst offenes Angebot, sonst Hinweis je Phase */
function nextStep(l){
  var n=String(l.notes||"").split("\n").map(function(x){ return x.trim(); }).filter(Boolean), st=l.stage||"anfrage";
  if(n.length) return n[n.length-1];
  var lo=leadOffers(l).filter(offOpen)[0]; if(lo) return (lo.nr||"Angebot")+" "+(lo.overdue?"abgelaufen – nachfassen":"offen – nachfassen");
  if(st==="anfrage"&&l.entwurf) return "Möchte einen Gratis-Entwurf";
  return NEXT[st]||"";
}
function stageOf(l){ var st=l.stage||"anfrage"; return st==="live"?"erledigt":st; }
var TONE={anfrage:"glow",entwurf:"grey",angebot:"warn",auftrag:"ok",erledigt:"done",verloren:"bad"};
function stPill(st){ st=st==="live"?"erledigt":(st||"anfrage"); return '<span class="ku-ph '+(TONE[st]||"grey")+'">'+(st==="erledigt"?"✓ ":"")+esc(stageName(st))+'</span>'; }
/* Avatar: Initialen, Farbton aus dem Namen (nur Design-Tokens) */
function av(n,big){ var t=String(n||"").replace(/[^A-Za-zÄÖÜäöüß0-9 ]/g," ").trim(), w=t.split(/\s+/).filter(Boolean), h=0; for(var i=0;i<t.length;i++) h=(h*31+t.charCodeAt(i))%997;
  return '<span class="ku-av t'+(h%4)+(big?' lg':'')+'" aria-hidden="true">'+esc(((w[0]?w[0][0]:"?")+(w[1]?w[1][0]:"")).toUpperCase())+'</span>'; }
function byRecent(a,b){ return String(b.updated||b.created||"").localeCompare(String(a.updated||a.created||"")); }
/* ---------- „Aufträge“ (Simon 21.12.2026: „logisch und intuitiv“): EIN Weg von links nach rechts – Neue Anfragen → Angebot → In Arbeit, darunter Erledigt/Verloren.
   Druck-Anfragen (Aufgaben „Anfrage: …“ ohne Lead) stehen hier mit dabei. Jede Karte hat genau einen Hauptknopf: den nächsten Schritt. Nur Anzeige – Phasen und Daten bleiben wie bisher. ---------- */
var STEPS=[["neu","Neue Anfragen","anfrage","Keine offene Anfrage"],["angebot","Angebot","angebot","Kein Angebot offen"],["arbeit","In Arbeit","auftrag","Gerade nichts in Arbeit"]];
var STILL=14;   /* ab so vielen Tagen ohne Änderung: nachfassen */
function stepOf(l){ var s=stageOf(l); return s==="anfrage"?"neu":s==="entwurf"||s==="angebot"?"angebot":s==="auftrag"?"arbeit":s; }
function idle(l){ return Math.max(0,Math.floor((Date.now()-Date.parse(l.updated||l.created||0))/864e5)); }
function hit(t){ var q=String(F.UI.leadQ||"").trim().toLowerCase(); return !q||String(t).toLowerCase().indexOf(q)>-1; }
function leadHit(l){ return hit([l.name,l.company,l.email,l.topic].join(" ")); }
function oldest(a,b){ return String(a.updated||a.created||"").localeCompare(String(b.updated||b.created||"")); }
F.leadsIdle=function(){ return (F.D.leads||[]).filter(function(l){ return stepOf(l)==="angebot"&&idle(l)>=STILL; }); };
F.leadsWork=function(){ return (F.D.leads||[]).filter(function(l){ return stepOf(l)==="arbeit"; }); };
/* nächster Schritt als Knopf: [Text, Aktion] – Hauptknopf zuerst */
function leadBtns(l){ var st=stageOf(l), id=l.id, o=leadOffers(l).filter(offOpen)[0];
  if(st==="anfrage") return [l.email?["Antworten","replylead:"+id]:["Öffnen","lead:"+id],["Angebot schreiben","leadoffer:"+id]];
  if(st==="entwurf") return [["Angebot schreiben","leadoffer:"+id],["Zusage","leadstep:"+id+"|auftrag"]];
  if(st==="angebot") return [l.email&&(o||idle(l)>=STILL)?["Nachfassen","leadnudge:"+id]:["Angebot schreiben","leadoffer:"+id],["Zusage","leadstep:"+id+"|auftrag"],["Absage","leadstep:"+id+"|verloren"]];
  if(st==="auftrag") return [["Rechnung schreiben","leadinvoice:"+id],["Fertig","leadstep:"+id+"|erledigt"]];
  return []; }
function kaBtns(b){ return b.length?'<div class="ka-b">'+b.map(function(x,i){ return '<button type="button" class="btn sm'+(i?"":" primary")+'" data-act="'+esc(x[1])+'">'+esc(x[0])+'</button>'; }).join("")+'</div>':''; }
function kaCard(l){ var st=stageOf(l), person=l.company&&l.name&&l.name!==l.company?l.name:"", topic=l.topic&&!/^(angebot|kunde)$/i.test(l.topic)?l.topic:"", o=leadOffers(l).filter(offOpen)[0], d=idle(l), still=stepOf(l)==="angebot"&&d>=STILL;
  var n=String(l.notes||"").split("\n").map(function(x){ return x.trim(); }).filter(Boolean).pop()||(st==="anfrage"?String(l.message||"").replace(/\s+/g," ").trim().slice(0,140):"");
  return '<article class="ka-card" draggable="true" data-lid="'+esc(l.id)+'"><button type="button" class="ka-h" data-act="lead:'+esc(l.id)+'" title="Kundenakte öffnen">'+av(l.company||l.name)+'<span class="ka-t"><b>'+esc(l.company||l.name||"—")+'</b><span>'+esc([person,topic].filter(Boolean).join(" · ")||F.ago(l.updated||l.created))+'</span></span>'+(val(l)?'<b class="ka-v num money">'+eur0(l.value)+'</b>':'')+'</button>'+
    '<div class="ka-p">'+(st==="entwurf"||l.entwurf&&st==="anfrage"?'<span class="ku-ph glow">Gratis-Entwurf</span>':'')+(o?'<span class="ku-ph '+(o.overdue?"bad":"grey")+'">'+esc(o.nr||"Angebot")+(o.overdue?" · abgelaufen":"")+'</span>':'')+
      '<span class="ku-ph '+(still?"warn":"grey")+'">'+(still?"seit "+d+" Tagen still":F.ago(l.updated||l.created))+'</span></div>'+
    (n?'<p class="ka-n">'+esc(n)+'</p>':'')+kaBtns(leadBtns(l))+'</article>'; }
/* Druck-Anfrage aus den Aufgaben: Vorschlag mit Shop-Link liegt meist fertig bereit */
function kaTask(t){ var nm=String(t.title||"").replace(/^Anfrage:\s*/,"").split(" – "), of=t.offer&&t.offer.ok&&t.offer.text?t.offer:null, it=of&&(of.items||[])[0], v=it&&(it.variants||[])[0], re=F.tkReplyAct?F.tkReplyAct(t):"", neu=t.status==="offen", late=neu&&t.due&&t.due<F.D.today;
  return '<article class="ka-card"><button type="button" class="ka-h" data-act="tkopen:'+esc(t.id)+'" title="Anfrage öffnen">'+av(nm[0])+'<span class="ka-t"><b>'+esc(nm[0])+'</b><span>'+esc(it?it.title+(v?" · "+v.copies+" Stk.":""):nm.slice(1).join(" – ")||"Anfrage")+'</span></span>'+(v?'<b class="ka-v num money">'+eur0(of.company?v.net:v.gross)+'</b>':'')+'</button>'+
    '<div class="ka-p"><span class="ku-ph grey">Druck</span>'+(neu&&re?'<span class="ku-ph glow">Antwort fertig</span>':'')+(t.due&&neu?'<span class="ku-ph '+(late?"bad":"grey")+'">'+(late?"wartet seit ":"bis ")+F.deShort(t.due)+'</span>':'')+'</div>'+
    kaBtns(neu?[re?["Antwort ansehen",re]:["Öffnen","tkopen:"+t.id],["Beantwortet","tkmove1:"+t.id+"|arbeit"],["Erledigt","tkdone1:"+t.id]]:[["Öffnen","tkopen:"+t.id],["Erledigt","tkdone1:"+t.id]])+'</article>'; }
function kaBoard(){ var L=(F.D.leads||[]).filter(leadHit), Q=(F.tkInquiries?F.tkInquiries():[]).filter(function(t){ return hit(t.title+" "+(t.notes||"")); });
  return '<div class="ka-board">'+STEPS.map(function(s,i){ var ls=L.filter(function(l){ return stepOf(l)===s[0]; }).sort(s[0]==="arbeit"?byRecent:oldest), ts=s[0]==="neu"?Q.filter(function(t){ return t.status==="offen"; }):s[0]==="angebot"?Q.filter(function(t){ return t.status!=="offen"; }):[], n=ls.length+ts.length, sum=ls.reduce(function(a,l){ return a+val(l); },0);
    return '<section class="ka-col '+s[0]+'" id="ka-'+s[0]+'" data-ldrop="'+s[2]+'" aria-label="'+s[1]+'"><header><i>'+(i+1)+'</i><h2>'+s[1]+'</h2><span class="num">'+n+(sum?' · <span class="money">'+eur0(sum)+'</span>':'')+'</span></header>'+(ts.map(kaTask).join("")+ls.map(kaCard).join("")||'<p class="ka-none">'+(F.UI.leadQ?"Kein Treffer":s[3])+'</p>')+'</section>'; }).join("")+'</div>'; }
/* Erledigt / Verloren: zugeklappt, damit oben nur steht, was läuft */
function kaDone(k,lbl){ var ls=(F.D.leads||[]).filter(function(l){ return stepOf(l)===k&&leadHit(l); }).sort(byRecent), open=F.UI.leadF===k||!!(F.UI.leadQ&&ls.length); if(!ls.length) return "";
  return '<section class="ka-done" id="ka-'+k+'"><button type="button" class="ka-dh" data-act="leadf:'+(open?"aktiv":k)+'" aria-expanded="'+open+'"><b>'+lbl+'</b><span class="num">'+ls.length+'</span>'+F.svg("chevD")+'</button>'+
    (open?'<div class="ka-dl">'+ls.map(function(l){ return '<button type="button" data-act="lead:'+esc(l.id)+'"><b>'+esc(l.company||l.name)+'</b><span>'+esc([l.company&&l.name!==l.company?l.name:"",l.topic].filter(Boolean).join(" · "))+'</span>'+(val(l)?'<em class="num money">'+eur0(l.value)+'</em>':'')+'<small>'+esc(F.ago(l.updated||l.created))+'</small></button>'; }).join("")+'</div>':'')+'</section>'; }
F.action("leadstep",function(v){ var a=String(v).split("|"), l=(F.D.leads||[]).find(function(x){ return x.id===a[0]; }); if(!l) return; var prev=l.stage||"anfrage", set=function(st){ return leadPost({op:"update",id:a[0],patch:{stage:st}}).then(function(j){ F.render(); return j; }); };
  set(a[1]).then(function(j){ if(j) F.toast((l.company||l.name)+" → "+stageName(a[1]),false,"Rückgängig",function(){ set(prev); }); }); });
F.action("leadnudge",function(id){ var l=(F.D.leads||[]).find(function(x){ return x.id===id; }); if(!l) return; var o=leadOffers(l).filter(offOpen)[0], vn=String(l.name||"").split(" ")[0];
  F.compose({title:"Nachfassen bei "+(l.company||l.name),to:l.email,subject:"Kurze Nachfrage zu "+(o&&o.nr?"Angebot "+o.nr:"deinem Angebot"),text:"Hallo"+(vn?" "+vn:"")+",\n\nich wollte kurz nachfragen, ob du schon Zeit hattest, dir "+(o&&o.nr?"das Angebot "+o.nr:"mein Angebot")+" anzuschauen. Gibt es noch Fragen, oder soll ich etwas anpassen?\n\nLiebe Grüße\nSimon"}); });
F.listen("input","[data-leadq]",function(el){ F.UI.leadQ=el.value; clearTimeout(el._d); el._d=setTimeout(function(){ F._forceRender=true; F.render(); },200); });
/* „Braucht dich“: neue Anfragen, abgelaufene Angebote, nicht versendete Entwürfe – nur echte offene Punkte, je ein Klick zur Stelle */
function needs(){
  var it=[], add=function(tone,icn,t,sub,act){ it.push('<button type="button" class="ku-need" data-act="'+act+'"><span class="ku-ic '+tone+'">'+F.svg(icn)+'</span><span class="ku-nt"><b>'+t+'</b><span>'+sub+'</span></span>'+F.svg("chevR")+'</button>'); };
  if(F.D.sevConfigured!==false){ var O=OFF.list||[];
    O.filter(function(o){ return offOpen(o)&&o.overdue&&!offerLead(o); }).slice(0,3).forEach(function(o){ var l=offerLead(o); add("bad","alertCircle","Angebot "+esc(o.nr||"")+" abgelaufen",esc(o.contact||"")+' · <span class="money">'+eur(o.gross)+'</span> · nachfassen',l?"lead:"+esc(l.id):"offf:open"); });
    if(F.offerDeliver) O.filter(function(o){ return o.status===100; }).slice(0,2).forEach(function(o){ add("warn","send","Angebot "+esc(o.nr||"Entwurf")+" noch nicht beim Kunden",esc(o.contact||"")+' · <span class="money">'+eur(o.gross)+'</span> · per Mail senden oder drucken',"offdeliver:"+esc(o.id)); }); }
  if(!it.length) return "";
  return '<section class="ku-needs"><h2 class="ku-h2">Braucht dich</h2><div class="ku-nl">'+it.join("")+'</div></section>';
}
function srcCard(){
  var bySrc={}; F.D.leads.forEach(function(l){ var k=l.source||"unbekannt"; bySrc[k]=(bySrc[k]||0)+1; });
  var rows=Object.keys(bySrc).sort(function(a,b){return bySrc[b]-bySrc[a];}).slice(0,8), mx=rows.length?bySrc[rows[0]]:1;
  if(!rows.length) return "";
  return '<section class="ku-card ku-src"><div class="ku-sh"><h2 class="ku-h2">Woher kommen die Anfragen?</h2><span class="ku-sum">Seite, auf der das Formular abgeschickt wurde</span></div><div class="ku-bars">'+
    rows.map(function(k){ return '<div><div class="ku-bl"><span>'+esc(k)+'</span><span class="num">'+bySrc[k]+'</span></div><div class="ku-meter"><i style="width:'+(bySrc[k]/mx*100)+'%"></i></div></div>'; }).join("")+'</div></section>';
}
/* Sprung zu einem Schritt (aus Suche, Kundenakte …); „erledigt“/„verloren“ klappt auf */
F.action("leadf",function(k){ F.UI.leadF=k; F._forceRender=true; F.render(); var b=document.getElementById("ka-"+({anfrage:"neu",entwurf:"angebot",auftrag:"arbeit"}[k]||k)); if(b) b.scrollIntoView({behavior:"smooth",block:"nearest"}); });
F.css(
  '.ka-top{display:flex;gap:10px;margin:0 0 16px}.ka-top .f{flex:1;max-width:420px}'+
  '.ka-board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;align-items:start;margin:0 0 18px}'+
  '.ka-col{--c:var(--glow);display:grid;gap:10px;min-width:0;padding:12px;border-radius:22px;background:var(--sunk);border-top:3px solid var(--c)}.ka-col.angebot{--c:var(--warn)}.ka-col.arbeit{--c:var(--ok)}.ka-col.ldrop{outline:2px dashed var(--c);outline-offset:-2px}'+
  '.ka-col>header{display:flex;align-items:center;gap:10px;min-height:30px;padding:0 4px}.ka-col>header i{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:color-mix(in srgb,var(--c) 20%,transparent);color:var(--c);font:800 13px/1 var(--f-body)}.ka-col>header h2{flex:1;min-width:0;margin:0;font:800 16px/1.2 var(--f-body);letter-spacing:-.01em;color:var(--ink)}.ka-col>header>span{font-size:13px;font-weight:700;color:var(--ink-3);white-space:nowrap}'+
  '.ka-card{display:grid;gap:10px;min-width:0;padding:14px;border-radius:18px;background:var(--panel);box-shadow:var(--card-sh)}.ka-card.dragging{opacity:.45}'+
  '.ka-h{display:flex;align-items:center;gap:10px;width:100%;min-width:0;padding:0;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}.ka-t{flex:1;min-width:0;display:grid;gap:1px}.ka-t b{font-size:15px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ka-h:hover .ka-t b{color:var(--glow)}.ka-t span{font-size:13px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ka-v{flex:none;font-size:15px;font-weight:800}'+
  '.ka-p{display:flex;flex-wrap:wrap;gap:6px}.ka-n{margin:0;font-size:13px;line-height:1.45;color:var(--ink-2);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}'+
  '.ka-b{display:flex;flex-wrap:wrap;gap:6px}.ka-b .btn{min-height:34px}.ka-none{margin:0;padding:18px 8px;text-align:center;font-size:13.5px;color:var(--ink-3)}'+
  '.ka-done{margin:0 0 12px;border-radius:18px;background:var(--panel);box-shadow:var(--card-sh);overflow:hidden}.ka-dh{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:0 16px;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}.ka-dh b{font-weight:800}.ka-dh span{flex:1;color:var(--ink-3);font-size:13px;font-weight:700}.ka-dh svg{width:18px;height:18px;color:var(--ink-3)}.ka-dh[aria-expanded=true] svg{transform:rotate(180deg)}'+
  '.ka-dl button{display:flex;align-items:center;gap:10px;width:100%;min-height:46px;padding:8px 16px;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}.ka-dl button:hover{background:var(--sunk)}.ka-dl b{flex:none;max-width:45%;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ka-dl span{flex:1;min-width:0;font-size:13px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ka-dl em{font-style:normal;font-weight:700;font-size:13.5px}.ka-dl small{flex:none;font-size:12px;color:var(--ink-3)}'+
  '@media (max-width:900px){.ka-board{grid-template-columns:minmax(0,1fr)}.ka-top .f{max-width:none;min-height:46px;font-size:16px}.ka-b .btn.sm{flex:1 1 auto;min-height:44px;justify-content:center;font-size:14px}.ka-b .btn.primary{flex-basis:100%}}'+
  /* Übersicht */
  '.view-kunden .ku,.ku-offers{--ku-g:clamp(16px,2.6vw,36px)}.view-kunden .ku{display:grid;min-width:0}'+
  '.ku-h2{font-size:17px;font-weight:800;letter-spacing:-.01em;margin:0;color:var(--ink)}'+
  '.ku-kpis{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:12px;margin:6px 0 20px}'+
  '.ku-kpi{display:grid;align-content:start;gap:4px;min-width:0;text-align:left;border:0;border-radius:22px;padding:16px 18px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink);font:inherit;cursor:pointer;transition:transform .12s,box-shadow .15s}'+
  '.ku-kpi:hover{box-shadow:var(--card-sh-hi)}.ku-kpi:active{transform:scale(.97)}'+
  '.ku-kpi>span{font-size:13px;font-weight:600;color:var(--ink-3)}.ku-kpi>b{font-size:28px;font-weight:800;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums}.ku-kpi>i{font-style:normal;font-size:12.5px;color:var(--ink-3)}'+
  '.ku-kpi.warn{background:var(--warn-soft)}.ku-kpi.warn>b{color:var(--warn)}.ku-kpi.ok>b{color:var(--ok)}'+
  '.ku-kpi.hero{background:#1d5068;color:#fff}.ku-kpi.hero>span,.ku-kpi.hero>i{color:inherit;opacity:.88}.ku-kpi.hero strong{font-weight:800}'+
  '.ku-kpi.hero u{display:block;height:6px;margin:8px 0 2px;border-radius:99px;background:rgba(255,255,255,.25);overflow:hidden}.ku-kpi.hero s{display:block;height:100%;border-radius:99px;background:#fff}'+
  /* Braucht dich */
  '.ku-needs{margin:0 0 22px}.ku-needs>.ku-h2{margin:0 0 10px}'+
  '.ku-nl{border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);overflow:hidden}'+
  '.ku-need{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:12px 16px;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background .15s}'+
  '.ku-need:first-child{border-top:0}.ku-need:hover{background:var(--sunk)}.ku-need:active{background:var(--sunk)}.ku-need>svg:last-child{width:18px;height:18px;flex:none;color:var(--ink-3)}'+
  '.ku-ic{width:40px;height:40px;flex:none;border-radius:12px;display:grid;place-items:center;background:var(--sunk);color:var(--ink-2)}.ku-ic svg{width:20px;height:20px}'+
  '.ku-ic.bad{background:var(--bad-soft);color:var(--bad)}.ku-ic.warn{background:var(--warn-soft);color:var(--warn)}.ku-ic.glow{background:var(--glow-soft);color:var(--glow)}.ku-ic.ok{background:var(--ok-soft);color:var(--ok)}'+
  '.ku-nt{flex:1;min-width:0;display:grid;gap:1px}.ku-nt b{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ku-nt>span{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  '.ku-ok{display:inline-flex;align-items:center;gap:8px;justify-self:start;margin:0 0 20px;padding:9px 14px;border-radius:99px;background:var(--ok-soft);color:var(--ok);font-weight:700;font-size:13.5px}.ku-ok svg{width:18px;height:18px}'+
  /* Kopfleiste: Chips + Umschalter Liste/Pipeline */
  '.ku-bar{display:flex;align-items:center;gap:10px;margin:0 0 14px;min-width:0;scroll-margin-top:84px}.ku-bar>.ku-chips{flex:1;min-width:0}'+
  '.ku-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none}.ku-chips::-webkit-scrollbar{display:none}'+
  '.ku-chips>button{flex:none;display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border:0;border-radius:99px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink-2);font:inherit;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s,transform .12s}'+
  '.ku-chips>button:active{transform:scale(.97)}.ku-chips>button[aria-pressed="true"]{background:var(--ink);color:var(--ground);box-shadow:none}'+
  '.ku-chips em{font-style:normal;min-width:20px;height:20px;padding:0 6px;border-radius:99px;display:inline-grid;place-items:center;background:var(--sunk);color:var(--ink-2);font-size:11.5px;font-weight:800;font-variant-numeric:tabular-nums}'+
  '.ku-chips>button[aria-pressed="true"] em{background:color-mix(in srgb,var(--ground) 22%,transparent);color:inherit}'+
  '.ku-vseg{flex:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:4px;border-radius:14px;background:var(--sunk)}'+
  '.ku-vseg button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border:0;border-radius:10px;background:none;font:inherit;font-size:13.5px;font-weight:700;color:var(--ink-3);cursor:pointer;transition:background .15s,color .15s}'+
  '.ku-vseg button svg{width:16px;height:16px}.ku-vseg button[aria-selected="true"]{background:var(--panel);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06),0 4px 12px rgba(0,0,0,.06)}'+
  /* Abschnitte */
  '.ku-sec{margin:0 0 24px}.ku-sh{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:0 0 10px}.ku-sh>.btn{margin-left:auto;align-self:center}.ku-sh>.btn svg{width:16px;height:16px}'+
  '.ku-sum{font-size:13px;color:var(--ink-3);font-weight:600}'+
  '.ku-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:10px}'+
  /* Lead-Karte */
  '.ku-lead{display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:3px 12px;align-items:start;width:100%;min-width:0;padding:14px 16px;border:0;border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink);font:inherit;text-align:left;cursor:pointer;transition:transform .12s,box-shadow .15s}'+
  '.ku-lead:hover{box-shadow:var(--card-sh-hi);transform:translateY(-1px)}.ku-lead:active{transform:scale(.985)}'+
  '.ku-lead.st-anfrage{box-shadow:inset 4px 0 0 var(--glow),var(--card-sh)}.ku-lead.st-anfrage:hover{box-shadow:inset 4px 0 0 var(--glow),var(--card-sh-hi)}.ku-lead.st-verloren,.ku-lead.st-erledigt{opacity:.86}'+
  '.ku-lead>.ku-av{grid-row:1/3}'+
  '.ku-lt{display:grid;gap:2px;min-width:0}.ku-lt b{font-size:15px;font-weight:800;line-height:1.3;overflow-wrap:anywhere;hyphens:auto;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.ku-lt>span{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  '.ku-lr{display:grid;justify-items:end;gap:2px;text-align:right}.ku-lr b{font-size:15px;font-weight:800;white-space:nowrap}.ku-lr small{font-size:12px;color:var(--ink-3);white-space:nowrap}'+
  '.ku-lf{grid-column:2/-1;display:flex;flex-wrap:wrap;gap:5px;margin-top:4px;min-width:0}'+
  '.ku-ln{grid-column:1/-1;display:grid;gap:1px;margin-top:8px;padding:9px 12px;border-radius:14px;background:var(--sunk);min-width:0}.ku-ln i{font-style:normal;font-size:11.5px;font-weight:800;letter-spacing:.02em;color:var(--glow)}.ku-ln>span{font-size:13.5px;font-weight:600;color:var(--ink);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}'+
  /* Phase / Hinweis als Pille */
  '.ku-ph{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:700;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:var(--sunk);color:var(--ink-2)}'+
  '.ku-ph.glow{background:var(--glow-soft);color:var(--glow)}.ku-ph.warn{background:var(--warn-soft);color:var(--warn)}.ku-ph.ok{background:var(--ok-soft);color:var(--ok)}.ku-ph.bad{background:var(--bad-soft);color:var(--bad)}.ku-ph.done{background:var(--sunk);color:var(--ink-3)}'+
  /* Avatar */
  '.ku-av{flex:none;width:42px;height:42px;border-radius:14px;display:grid;place-items:center;font-size:14px;font-weight:800;letter-spacing:.02em}'+
  '.ku-av.t0{background:var(--glow-soft);color:var(--glow)}.ku-av.t1{background:var(--ok-soft);color:var(--ok)}.ku-av.t2{background:color-mix(in srgb,var(--glow-soft) 55%,var(--ok-soft));color:color-mix(in srgb,var(--glow) 50%,var(--ok))}.ku-av.t3{background:var(--sunk);color:var(--ink-2)}'+
  '.ku-av.lg{width:54px;height:54px;border-radius:18px;font-size:18px}'+
  /* leer */
  '.ku-empty{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:30px 20px;border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink-3);font-size:13.5px}'+
  '.ku-empty>svg{width:44px;height:44px;padding:10px;border-radius:50%;background:var(--glow-soft);color:var(--glow)}.ku-empty b{font-size:16px;color:var(--ink)}.ku-empty.sm{padding:22px 18px}'+
  /* Angebote */
  '.ku-offers{margin:0 0 24px;min-width:0}.ku-offers>.ku-chips{margin:0 0 8px}'+
  '.ku-olist{display:grid;gap:10px}'+
  '.ku-off{display:grid;gap:10px;padding:14px 16px;border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);min-width:0}'+
  '.ku-ot{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:12px;align-items:start}'+
  '.ku-ol{display:grid;gap:2px;min-width:0}.ku-oc{justify-self:start;max-width:100%;padding:0;border:0;background:none;font:inherit;font-size:15px;font-weight:800;color:var(--ink);text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}button.ku-oc:hover{color:var(--glow)}'+
  '.ku-om{font-size:13px;color:var(--ink-3);overflow-wrap:anywhere}.ku-om a{color:var(--ink-2);font-weight:700}.ku-od{font-size:13px;color:var(--ink-2);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'+
  '.ku-or{display:grid;justify-items:end;gap:3px;text-align:right}.ku-or b{font-size:15px;font-weight:800;white-space:nowrap}.ku-or small{font-size:12px;color:var(--ink-3);white-space:nowrap}'+
  '.ku-oa{display:flex;flex-wrap:wrap;gap:6px;padding-left:52px}.ku-oa .btn{min-height:34px;padding:0 12px;font-size:13px}'+
  /* Herkunft */
  '.ku-card{margin:0 0 24px;padding:16px 18px 18px;border-radius:22px;background:var(--panel);box-shadow:var(--card-sh)}'+
  '.ku-bars{display:grid;gap:10px}.ku-bl{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;margin-bottom:4px}.ku-bl span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.ku-meter{height:8px;border-radius:99px;background:var(--sunk);overflow:hidden}.ku-meter i{display:block;height:100%;border-radius:99px;background:var(--glow)}'+
  '.ku-lost{margin:-12px 0 24px;font-size:13.5px;color:var(--ink-3)}.ku-lost .link{padding:0}'+
  /* Pipeline (PC) */
  '.view-kunden .ku-pipe{margin:0 0 24px;gap:12px}'+
  '.view-kunden .ku-pipe .col{border:0;border-radius:20px;background:var(--sunk);padding:10px;display:grid;align-content:start;gap:8px;transition:background .15s}'+
  '.view-kunden .ku-pipe .col-h{display:flex;justify-content:space-between;gap:8px;align-items:baseline;padding:4px 6px 2px;font-weight:800;font-size:14px;color:var(--ink)}.view-kunden .ku-pipe .col-h>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.view-kunden .ku-pipe .col-h .num{white-space:nowrap;font-size:12.5px;font-weight:700;color:var(--ink-3)}'+
  '.view-kunden .ku-pipe .card{display:grid;gap:5px;width:100%;text-align:left;padding:12px 13px;border:0;border-radius:16px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink);font:inherit;transition:transform .12s,box-shadow .15s}.view-kunden .ku-pipe .card:hover{box-shadow:var(--card-sh-hi);transform:translateY(-1px)}'+
  '.view-kunden .ku-pipe .card .n{font-size:14.5px;font-weight:800;line-height:1.3;hyphens:auto;text-wrap:pretty;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'+
  '.view-kunden .ku-pipe .card .m{display:flex;justify-content:space-between;gap:8px;align-items:baseline;min-width:0;font-size:13px;color:var(--ink-2)}.view-kunden .ku-pipe .card .m>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.view-kunden .ku-pipe .card .m .num{flex:none;font-weight:800;color:var(--ink)}'+
  '.view-kunden .ku-pipe .card .x{font-size:12px;color:var(--ink-3);line-height:1.35;overflow-wrap:anywhere}'+
  '.view-kunden .ku-pipe .ku-poff{padding:0 6px 2px;text-align:left}.view-kunden .ku-pipe .ku-pnone{padding:6px;font-size:13px}'+
  '.view-kunden .pipe .card[draggable=true]{cursor:grab}.view-kunden .pipe .card.dragging{opacity:.45}.view-kunden .pipe .col.ldrop{outline:2px dashed var(--glow);outline-offset:-2px;background:var(--glow-soft)}'+
  /* Rechnungszeile (F.invLine: Nummer → Rechnung, Symbol → PDF) – wird auch auf anderen Seiten genutzt */
  '.invl .link{padding:0;font-size:inherit}.invl-pdf{display:inline-flex;vertical-align:-2px;margin-left:2px;color:var(--ink-3)}.invl-pdf:hover{color:var(--ink)}.invl-pdf svg{width:14px;height:14px}'+
  /* Kundenakte */
  '.drawer:has(.kua){background:var(--ground)}'+
  '.kua{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0}.kua>*{min-width:0}'+
  '.kua-h{display:flex;align-items:center;gap:12px}.kua-ht{flex:1;min-width:0;display:grid;gap:1px}.kua-ht small{font-size:11.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}'+
  '.kua-ht h2{margin:0;font-size:21px;font-weight:800;letter-spacing:-.02em;line-height:1.2;overflow-wrap:anywhere;hyphens:auto}.kua-ht>span{font-size:13px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.kua-x{flex:none;width:40px;height:40px;border:0;border-radius:50%;background:var(--sunk);display:grid;place-items:center;color:var(--ink-2);cursor:pointer;align-self:flex-start}.kua-x svg{width:18px;height:18px}.kua-x:active{transform:scale(.94)}'+
  '.kua-pills{display:flex;flex-wrap:wrap;gap:6px}.kua-pills .ku-ph{font-size:12.5px;padding:3px 10px}'+
  '.kua-cta{display:grid;gap:8px}.kua-pri{justify-content:center;min-height:46px;font-size:15px;border-radius:14px}.kua-pri svg{width:18px;height:18px}'+
  '.kua-acts{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}'+
  '.kua-a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:66px;padding:6px 2px;border:0;border-radius:16px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink);font:inherit;font-size:12.5px;font-weight:700;text-decoration:none;cursor:pointer;transition:transform .12s,box-shadow .15s}'+
  '.kua-a svg{width:21px;height:21px;color:var(--glow)}.kua-a span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.kua-a:hover{box-shadow:var(--card-sh-hi)}.kua-a:active{transform:scale(.96)}.kua-a[disabled]{opacity:.45;cursor:default}'+
  '.kua-next{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:18px;background:var(--glow-soft)}.kua-next>span:last-child{display:grid;min-width:0}.kua-next small{font-size:11.5px;font-weight:800;color:var(--glow);letter-spacing:.02em}.kua-next b{font-size:14.5px;font-weight:700;color:var(--ink);overflow-wrap:anywhere}.kua-next .ku-ic{background:var(--panel)}'+
  '.kua-card{padding:14px 16px 16px;border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);display:grid;gap:8px;min-width:0}'+
  '.kua-ch{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:28px}.kua-ch h3{margin:0;font-size:16px;font-weight:800;letter-spacing:-.01em}.kua-cnt{font-size:12.5px;font-weight:700;color:var(--ink-3)}.kua-ch .link{padding:0}'+
  '.kua-card.kua-flush{padding:14px 0 6px;gap:0}.kua-flush>.kua-ch{padding:0 16px 6px}'+
  '.kua-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;width:100%;min-height:48px;padding:9px 16px;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:var(--ink);text-align:left;text-decoration:none}'+
  '.kua-k{flex:0 0 118px;font-size:13px;color:var(--ink-3);font-weight:600}.kua-v{flex:1 1 140px;min-width:0;font-size:14px;font-weight:600;overflow-wrap:anywhere}.kua-v .link{padding:0;font-size:inherit;text-align:left;overflow-wrap:anywhere}'+
  '.kua-tl{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-left:auto}.kua-tl .link{padding:0}.kua-mu{color:var(--ink-3);font-weight:500}'+
  '.kua-go{cursor:pointer;transition:background .15s}.kua-go:hover{background:var(--sunk)}.kua-go>svg{width:17px;height:17px;flex:none;color:var(--ink-3)}.kua-go.bad .kua-v{color:var(--bad)}'+
  '.kua-stages{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;padding:4px;border-radius:14px;background:var(--sunk)}'+
  '.kua-stages button{min-height:38px;border:0;border-radius:10px;background:none;font:inherit;font-size:12.5px;font-weight:700;color:var(--ink-3);padding:0 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;transition:background .15s,color .15s}'+
  '.kua-stages button:hover{color:var(--ink)}.kua-stages button.on{background:var(--glow);color:var(--on-glow);box-shadow:0 4px 12px color-mix(in srgb,var(--glow) 28%,transparent)}'+
  '.kua-lost{justify-self:start;border:0;background:none;padding:4px 0;font:inherit;font-size:13.5px;font-weight:600;color:var(--ink-3);cursor:pointer}.kua-lost:hover{color:var(--bad)}'+
  '.kua-ext{gap:12px}.kua-ext .sec-t{font-size:16px;font-weight:800;letter-spacing:-.01em;text-transform:none;color:var(--ink);margin:0 0 2px}.kua-ext .tk-lr{border:0;border-radius:14px;background:var(--sunk)}.kua-ext .tk-lr:hover{background:var(--line)}'+
  '.kua-ki>.kibox{border:0;background:none;padding:0;box-shadow:none;border-radius:0;overflow-wrap:anywhere}.kua-ki .kitags{display:flex;flex-wrap:wrap;gap:6px}.kua-ki .tag{white-space:normal;max-width:100%;height:auto;line-height:1.35}'+
  '.kua-msg{font-size:14px;max-height:240px;overflow:auto;border-radius:14px}'+
  '.kua-list{display:grid;margin:0 -16px}.kua-li{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:9px 16px;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:var(--ink);text-align:left;text-decoration:none;cursor:pointer;transition:background .15s}'+
  '.kua-li:hover{background:var(--sunk)}.kua-li>svg{width:17px;height:17px;flex:none;color:var(--ink-3)}'+
  '.kua-li-t{flex:1;display:grid;min-width:0}.kua-li-t b{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kua-li-t span{font-size:12.5px;color:var(--ink-3)}'+
  '.kua-li-r{display:grid;justify-items:end;gap:3px}.kua-li-r b{font-size:14px;font-weight:800;white-space:nowrap}'+
  '.kua-inv{padding:0 8px 0 0;cursor:default}.kua-inv:hover{background:none}.kua-li-m{flex:1;display:flex;align-items:center;gap:10px;min-width:0;min-height:52px;padding:9px 6px 9px 16px;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;border-radius:0 14px 14px 0}.kua-li-m:hover{background:var(--sunk)}'+
  '.kua-pdf{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;color:var(--ink-3)}.kua-pdf:hover{background:var(--sunk);color:var(--ink)}.kua-pdf svg{width:17px;height:17px}'+
  '.kua-more{width:calc(100% + 32px);margin:0 -16px -16px;min-height:46px;border:0;border-top:1px solid var(--line);background:none;font:inherit;font-weight:700;font-size:14px;color:var(--glow);cursor:pointer}'+
  '.kua-none{margin:0;font-size:13.5px;color:var(--ink-3)}'+
  '.kua-g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.kua-save{display:flex;justify-content:flex-end}.kua-save .btn{min-width:140px;justify-content:center}'+
  '.kua-hist{list-style:none;margin:0;padding:0}.kua-hist li{display:grid;grid-template-columns:100px minmax(0,1fr);gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:14px}.kua-hist li:first-child{border-top:0}.kua-hist span{color:var(--ink-3);font-size:13px}.kua-hist b{font-weight:600}'+
  '.kua-foot{display:flex;justify-content:center;padding:4px 0 8px}.kua-del{display:inline-flex;align-items:center;gap:6px;border:0;background:none;padding:10px 14px;border-radius:12px;font:inherit;font-size:14px;font-weight:700;color:var(--bad);cursor:pointer}.kua-del:hover{background:var(--bad-soft)}.kua-del svg{width:16px;height:16px}'+
  /* PC mittel */
  '@media (max-width:1180px){.ku-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ku-kpi.hero{grid-column:1/-1}}'+
  /* Handy */
  '@media (max-width:900px){'+
    '.ku-kpis{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 calc(-1*var(--ku-g)) 18px;padding:2px var(--ku-g) 8px;scroll-padding:var(--ku-g);scrollbar-width:none}.ku-kpis::-webkit-scrollbar{display:none}.ku-kpi{flex:0 0 62%;scroll-snap-align:start}.ku-kpi.hero{flex-basis:84%}'+
    '.ku-bar{position:sticky;top:calc(64px + env(safe-area-inset-top,0px));z-index:6;margin:0 calc(-1*var(--ku-g)) 12px;padding:6px var(--ku-g) 4px;background:var(--ground)}'+
    '.ku-chips{margin:0 calc(-1*var(--ku-g));padding:2px var(--ku-g) 6px}.ku-bar>.ku-chips{margin:0;padding:2px 0 6px}'+
    '.ku-list{grid-template-columns:minmax(0,1fr)}.ku-lead{padding:14px}'+
    '.ku-ot{grid-template-columns:40px minmax(0,1fr)}.ku-or{grid-column:2;justify-items:start;text-align:left;grid-auto-flow:column;justify-content:start;align-items:center;gap:8px}.ku-oa{padding-left:0}.ku-oa .btn{min-height:42px;padding:0 14px;font-size:14px}'+
    '.ku-need{min-height:62px}'+
    '.drawer:has(.kua){padding:0 0 calc(28px + env(safe-area-inset-bottom,0px));gap:0}'+
    '.kua{padding:0 12px}'+
    '.kua-h{position:sticky;top:0;z-index:5;margin:0 -12px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;background:color-mix(in srgb,var(--ground) 92%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}'+
    '.kua-x{width:44px;height:44px;align-self:center}.kua-h .ku-av.lg{width:44px;height:44px;border-radius:14px;font-size:15px}.kua-ht h2{font-size:19px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'+
    '.kua-acts:has(>:nth-child(5)) .kua-a{font-size:12px;letter-spacing:-.01em}.kua-a{min-height:70px}'+
    '.kua-pri{min-height:50px;font-size:16px}'+
    '.kua-stages button{min-height:44px}'+
    '.kua-g2{grid-template-columns:minmax(0,1fr)}.kua-form input.f,.kua-form textarea.f{font-size:16px;min-height:46px}.kua-save .btn{width:100%;min-height:50px;font-size:16px}'+
    '.kua-k{flex-basis:100%}.kua-row{gap:2px 10px;min-height:56px}.kua-tl{margin-left:0}'+
    '.kua-li,.kua-li-m{min-height:56px}'+
  '}'+
  '@media (prefers-reduced-motion:reduce){.ku-kpi,.ku-lead,.ku-chips>button,.kua-a,.view-kunden .ku-pipe .card{transition:none}.ku-kpi:active,.ku-lead:active,.ku-lead:hover,.ku-chips>button:active,.kua-a:active,.view-kunden .ku-pipe .card:hover{transform:none}}'
);
F.action("leaddoneall",function(){ F.UI.doneAll=!F.UI.doneAll; F.render(); });
/* Lead löschen: mit Bestätigung; Rechnungen und Angebote in der Buchhaltung bleiben */
F.action("leaddel",function(id){ var l=(F.D.leads||[]).find(function(x){ return x.id===id; }); if(!l) return;
  F.confirm("„"+(l.company||l.name)+"“ aus „Aufträge“ löschen? Rechnungen und Angebote in der Buchhaltung bleiben erhalten. Das lässt sich nicht rückgängig machen.","Löschen",function(){
    leadPost({op:"delete",id:id,confirm:true}).then(function(j){ if(!j) return; if(F.UI.leadSel===id){ F.UI.leadSel=null; if(F.closeDrawer) F.closeDrawer(); } F.toast("Gelöscht"); F.render(); }); },true); });
/* Drag & Drop: Karte in eine andere Spalte ziehen → Phase ändern */
var LDRAG=null;
F.listen("dragstart",".ka-card[data-lid]",function(el,e){ LDRAG=el.getAttribute("data-lid"); el.classList.add("dragging"); try{ e.dataTransfer.effectAllowed="move"; e.dataTransfer.setData("text/plain",LDRAG); }catch(x){} });
document.addEventListener("dragend",function(){ if(!LDRAG) return; LDRAG=null; document.querySelectorAll(".ka-board .ldrop,.ka-board .dragging").forEach(function(b){ b.classList.remove("ldrop","dragging"); }); });
F.listen("dragover","[data-ldrop]",function(el,e){ if(!LDRAG) return; e.preventDefault(); try{ e.dataTransfer.dropEffect="move"; }catch(x){} document.querySelectorAll(".ka-board .ldrop").forEach(function(b){ if(b!==el) b.classList.remove("ldrop"); }); el.classList.add("ldrop"); });
F.listen("drop","[data-ldrop]",function(el,e){ if(!LDRAG) return; e.preventDefault(); var id=LDRAG, st=el.getAttribute("data-ldrop"); LDRAG=null; el.classList.remove("ldrop");
  var l=(F.D.leads||[]).find(function(x){ return x.id===id; }); if(!l||stageOf(l)===st) { F.render(); return; } var prev=l.stage;
  l.stage=st; l.updated=new Date().toISOString(); F.render();   /* sofort umsetzen, Server bestätigt */
  leadPost({op:"update",id:id,patch:{stage:st}}).then(function(j){ F.render(); if(!j) return;
    var nm=(l.company||l.name)+" → "+((STAGES.find(function(s){ return s[0]===st; })||[0,st])[1]);
    if(st==="auftrag"&&F.actions.tkprojfromlead&&!(F.tkLeadProjects&&F.tkLeadProjects(id).length)) F.toast(nm,false,"Auftrag anlegen",function(){ F.actions.tkprojfromlead(id); }); else F.toast(nm); }); });
/* EINE Seite „Aufträge“ (Simon 21.12.2026: „zusammenführen, doppelt nervt“): Umschalter Kunden | Aufgaben; die Aufgaben-Ansicht (zauftrag.js) hat keinen eigenen Menüpunkt mehr */
F.oaSeg=function(on){ var k=(F.D.leads||[]).filter(function(l){ var s=stepOf(l); return s==="neu"||s==="angebot"||s==="arbeit"; }).length+(F.tkInquiries?F.tkInquiries().length:0), a=F.tkOpenCount?F.tkOpenCount():0;
  return '<div class="oa-seg" role="tablist" aria-label="Aufträge">'+[["kunden","Kunden",k],["auftraege","Aufgaben",a]].map(function(x){ return '<button type="button" role="tab" data-go="'+x[0]+'" aria-selected="'+(on===x[0])+'">'+x[1]+(x[2]?'<span>'+x[2]+'</span>':'')+'</button>'; }).join("")+'</div>'; };
F.css('.oa-seg{display:flex;gap:26px;margin:0 0 18px;border-bottom:1px solid var(--line)}.oa-seg button{display:inline-flex;align-items:center;gap:8px;min-height:46px;margin:0 0 -1px;padding:0 2px;border:0;border-bottom:3px solid transparent;background:none;color:var(--ink-3);font:700 16px/1 var(--f-body);cursor:pointer}.oa-seg button:hover{color:var(--ink)}.oa-seg button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--glow)}.oa-seg span{font-size:13px;color:var(--ink-3);font-weight:700}');
F.view({id:"kunden",label:"Aufträge",short:"Aufträge",icon:"board",order:20,mobile:true,
  count:function(){ return F.newLeads().length+(F.tkInquiries?F.tkInquiries().filter(function(t){ return t.status==="offen"; }).length:0)+(F.tkDueCount?F.tkDueCount():0); },
  after:function(){ if(F.D.sevConfigured!==false&&!OFF.busy&&(!OFF.at||Date.now()-OFF.at>120000)) F.offersLoad(false);
    if(F.D.sevConfigured!==false) metaWarm(function(){ if(F.current==="kunden"&&!drawerOn()&&!(F.modalOpen&&F.modalOpen())) F.render(); }); },   /* Kontakte für die exakte Zuordnung per E-Mail */
  render:function(){
    var D=F.D, st=F.leadsIdle().length;
    var head=F.head("Aufträge",st?st+(st===1?" Angebot wartet":" Angebote warten")+" seit über "+STILL+" Tagen – nachfassen":"Von der Anfrage bis zur Rechnung",'<button class="btn" data-act="newoffer">Neues Angebot</button><button class="btn primary" data-act="newlead">Neuer Kunde</button>');
    return head+'<div class="ku">'+F.oaSeg("kunden")+'<div class="ka-top"><input class="f" type="search" data-leadq data-keepfocus="leadq" placeholder="'+(window.innerWidth<=1000?"Suchen …":"Kunde oder Thema suchen …")+'" aria-label="Kunden durchsuchen" value="'+esc(F.UI.leadQ||"")+'">'+(D.sevConfigured===false?'':'<button type="button" class="btn ka-ang" data-act="kaoffers">Angebote'+(offN()?' <span class="num">'+offN()+'</span>':'')+'</button>')+'</div>'+
      kaBoard()+needs()+kaDone("erledigt","Erledigt")+kaDone("verloren","Verloren")+(D.sevConfigured===false?'':offersPanel())+srcCard()+'</div>';
  }
});
/* Falt-Handy: die Angebote stehen unter allen Karten – ein Knopf springt hin */
function offN(){ return (OFF.list||[]).filter(offOpen).length; }
F.action("kaoffers",function(){ var s=document.getElementById("offers"); if(!s) return; var y=s.getBoundingClientRect().top+window.scrollY-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--top-h"))||64)-8; window.scrollTo({top:Math.max(0,y),behavior:"smooth"}); });
/* Angebotskarte (auch in Finanzen): am Falt-Handy Name und Nummer mit 40 px Tippfläche – der Name wächst nach oben, die Nummer nach unten, damit sie sich nicht überdecken */
var OFT='.ku-off button.ku-oc{padding:13px 0 5px;margin:-13px 0 -5px}.ku-off .ku-om a{display:inline-block;padding:4px 6px 19px 0;margin:-4px -6px -19px 0}';
F.duoCss(OFT);
F.css('@media (max-width:900px){'+OFT+'.ku-offers>.ku-chips{margin:0 calc(-1*var(--ku-g)) 8px}.ku-off{padding:14px}.ku-oa{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.ku-oa .btn{min-width:0;justify-content:center;min-height:44px}.ku-oa:has(>:last-child:nth-child(odd))>:first-child{grid-column:1/-1}.kua .btn.sm{min-height:42px}}');
F.css('.ka-ang{display:none}.ka-ang .num{color:var(--ink-3)}@media (max-width:900px){.ka-ang{display:inline-flex;min-height:46px}.oa-seg{margin-bottom:12px}.ka-top{margin-bottom:12px}}');
/* iPhone Duo aufgeklappt: Reiter, Suche und Sprung zu den Angeboten stehen in EINER Zeile, darunter beginnen sofort die Karten */
F.duoCss(
':root .view:is(.view-kunden,.view-auftraege) .oa-seg{gap:18px;width:max-content;margin:0;border:0;position:relative;z-index:1}:root .view:is(.view-kunden,.view-auftraege) .oa-seg button{min-height:44px;margin:0;gap:6px}'+
':root .view-kunden .ku{gap:10px;grid-template-columns:minmax(0,1fr)}:root .view-kunden .ka-top{align-items:center;margin:-54px 0 0 204px;gap:8px;position:relative;z-index:1}:root .view-kunden .ka-top .f{min-width:0;max-width:none;height:42px;min-height:42px}:root .view-kunden .ka-ang{display:inline-flex;flex:none;padding-inline:12px}'+
/* „Braucht dich“ als Zeile über den Karten statt ganz unten */
':root .view-kunden .ku-needs{order:1;margin:0}:root .view-kunden .ku-needs>.ku-h2{display:none}:root .view-kunden .ku-nl{display:flex;overflow-x:auto;scrollbar-width:none}:root .view-kunden .ku-need{flex:1 0 300px;min-height:50px;padding:5px 12px;border-top:0;border-left:1px solid var(--line)}:root .view-kunden .ku-need:first-child{border-left:0}:root .view-kunden .ku-need .ku-ic{width:34px;height:34px}:root .view-kunden .ku>:is(.ka-board,.ka-done,.ku-offers,.ku-src){order:2}'+
':root .view-kunden .ka-board{gap:10px;margin:0}:root .view-kunden .ka-col{gap:8px}:root .view-kunden .ka-col>header{padding-bottom:6px}:root .view-kunden .ka-card{padding:11px 12px;gap:8px}:root .view-kunden .ka-n{-webkit-line-clamp:1}'+
':root .view-kunden .ka-b{gap:5px}:root .view-kunden .ka-b .btn{flex:0 1 auto;padding-inline:9px;font-size:13px;white-space:nowrap}:root .view-kunden .ka-b .btn.primary{flex:1 1 auto}:root .view-kunden .ka-b:has(>:nth-child(3))>.btn{flex:1 1 auto}:root .view-kunden .ka-b:has(>:nth-child(3))>.btn.primary:is([data-act^="tkofferuse:"],[data-act^="tkdraftuse:"],[data-act^="leadoffer:"]){flex-basis:100%}'+
':root .view-kunden .ka-done{margin:0}:root .view-kunden .ku-offers{margin:4px 0 0}'+
/* Angebote: Knöpfe rechts neben dem Text, halbe Höhe */
'html:not(.app-bar):root .view-kunden .ka-b .btn{padding-inline:7px;font-size:12.5px}:root .dialog:has([data-act^="offsetstat:"]){width:min(660px,100%);max-width:660px}:root .ku-off{grid-template-columns:minmax(0,1fr) auto;align-items:center;padding:10px 12px;gap:10px 12px}:root .ku-oa{padding:0;justify-content:flex-end;flex-wrap:nowrap}:root .ku-oa .btn{padding-inline:10px;white-space:nowrap}:root .ku-oa:has(>:nth-child(5)){gap:4px}:root .ku-oa:has(>:nth-child(5)) .btn{padding-inline:8px;font-size:12.5px}:root .ku-od{-webkit-line-clamp:1}:root .ku-chips>button{height:42px}'+
/* Kundenakte: breiter und zweispaltig, Hauptaktionen in einer Zeile */
':root .drawer:has(.kua){width:min(820px,100%)}:root .kua{display:block;columns:2;column-gap:12px}:root .kua>*{margin:0 0 12px;break-inside:avoid}:root .kua>:is(.kua-h,.kua-pills,.kua-cta,.kua-next){column-span:all}:root .kua-pills{margin-top:-4px}'+
':root .kua-cta{grid-template-columns:minmax(0,1fr) minmax(0,2.2fr)}:root .kua-pri{height:auto}:root .kua-a{min-height:56px}:root .kua-x{width:44px;height:44px}:root .kua-stages button{min-height:42px;font-size:12px}:root .kua :is(.link,.kua-lost){min-height:40px}:root .kua-pdf{width:44px;height:44px}:root .kua-k{flex-basis:96px}'
);
})();
