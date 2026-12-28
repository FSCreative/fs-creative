/* Postfach – Verfassen: Von-Konto, An/Cc/Bcc mit Kontaktvorschlägen, Formatierung, Signatur je Konto, Anhänge, Entwürfe (lokal),
   Antworten/Allen antworten/Weiterleiten (inkl. Original-Anhänge), Schnellantwort, Postausgang mit Wiederholen.
   Der Postausgang wird im Browser gespeichert, damit fehlgeschlagene Mails nach einem Neuladen nicht verloren gehen. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, UI=F.UI;
var M=F.M=F.M||{};

/* ---------- HTML säubern (für alles, was in den Editor kommt) ---------- */
var DROP_TAGS=/^(script|style|iframe|frame|frameset|object|embed|applet|link|meta|base|form|input|button|textarea|select|option|svg|math|template|noscript|audio|video|source|track|portal|title|head)$/i;
function sanitize(html){
  var doc;
  try{ doc=new DOMParser().parseFromString('<!doctype html><body>'+String(html||"")+'</body>',"text/html"); }catch(e){ return esc(String(html||"")); }
  (function walk(node){
    Array.prototype.slice.call(node.childNodes).forEach(function(n){
      if(n.nodeType===8){ n.remove(); return; }
      if(n.nodeType!==1) return;
      if(DROP_TAGS.test(n.tagName)){ n.remove(); return; }
      Array.prototype.slice.call(n.attributes).forEach(function(a){
        var k=a.name.toLowerCase(), v=String(a.value||"");
        if(/^on/.test(k)||k==="srcdoc"||k==="formaction"||k==="srcset"||/^xmlns|^xlink/.test(k)) n.removeAttribute(a.name);
        else if((k==="href"||k==="src"||k==="action"||k==="background"||k==="poster")&&/^\s*(javascript|vbscript|data)\s*:/i.test(v)&&!(k==="src"&&/^\s*data:image\/(png|jpe?g|gif|webp);/i.test(v))) n.removeAttribute(a.name);
        else if(k==="style"&&/expression\s*\(|javascript:|url\s*\(\s*['"]?\s*javascript/i.test(v)) n.removeAttribute(a.name);
      });
      if(n.tagName==="A"){ n.setAttribute("target","_blank"); n.setAttribute("rel","noopener noreferrer"); }
      walk(n);
    });
  })(doc.body);
  return doc.body.innerHTML;
}
M.sanitize=sanitize;
/* Einfügen aus Word, Pages, Google Docs, Webseiten …: nur Text, Fett, Aufzählungen, Absätze und Links übernehmen –
   Schriftart, Größe, Farbe, Abstände kommen immer aus der Standardschrift der Mail (Simon 14.11.2026) */
function pasteClean(html){
  var doc; try{ doc=new DOMParser().parseFromString('<!doctype html><body>'+String(html||"")+'</body>',"text/html"); }catch(e){ return null; }
  var out=document.createElement("div");
  function wt(n){ var st=(n.getAttribute&&n.getAttribute("style"))||"", m=/font-weight\s*:\s*([a-z0-9]+)/i.exec(st); if(m) return /^(bold|bolder|[6-9]00)$/i.test(m[1])?1:-1; return 0; }
  function walk(src,dst,bold){
    Array.prototype.slice.call(src.childNodes).forEach(function(n){
      if(n.nodeType===3){ var t=n.nodeValue.replace(/[\r\n\t]+/g," "); if(!t) return;
        if(bold&&!(dst.tagName==="B")){ var b=document.createElement("b"); b.textContent=t; dst.appendChild(b); } else dst.appendChild(document.createTextNode(t)); return; }
      if(n.nodeType!==1) return;
      var tg=n.tagName; if(DROP_TAGS.test(tg)||/^(STYLE|SCRIPT|META|LINK|TITLE|HEAD|O:P)$/.test(tg)) return;
      var w=wt(n), nb=w===1?true:w===-1?false:(/^(B|STRONG|H[1-6]|TH)$/.test(tg)?true:bold);
      if(tg==="BR"){ dst.appendChild(document.createElement("br")); return; }
      if(tg==="UL"||tg==="OL"){ var l=document.createElement(tg); walk(n,l,nb); if(l.childNodes.length){ dst.appendChild(l); if(dst.tagName!=="LI"){ var sp2=document.createElement("div"); sp2.className="__sp"; sp2.appendChild(document.createElement("br")); dst.appendChild(sp2); } } return; }
      if(tg==="LI"){ var li=document.createElement("li"); walk(n,li,nb); while(li.lastChild&&li.lastChild.nodeName==="BR") li.removeChild(li.lastChild); if(dst.tagName==="UL"||dst.tagName==="OL") dst.appendChild(li); else { var ul=document.createElement("ul"); ul.appendChild(li); dst.appendChild(ul); } return; }
      if(tg==="A"&&/^\s*(https?:|mailto:|tel:)/i.test(n.getAttribute("href")||"")){ var a=document.createElement("a"); a.setAttribute("href",n.getAttribute("href").trim()); walk(n,a,nb); if(nb){ var ab=document.createElement("b"); ab.appendChild(a); dst.appendChild(ab); } else dst.appendChild(a); return; }
      /* Tabellen (z. B. Preisstaffeln) bleiben Tabellen – immer im einheitlichen Mail-Stil, Fremd-Formatierung fällt weg (Simon 17.11.2026) */
      if(tg==="TABLE"&&n.querySelector("td,th")){
        var tb=document.createElement("table"); tb.setAttribute("cellpadding","0"); tb.setAttribute("cellspacing","0"); tb.setAttribute("border","0");
        tb.setAttribute("style","border-collapse:collapse;margin:4px 0");
        var rows=Array.prototype.filter.call(n.querySelectorAll("tr"),function(r){ return r.closest("table")===n; }), first=true, isNum=function(x){ x=String(x||"").trim(); return /\d/.test(x)&&/^[\d.,\s]+\s*(€|%|ct|Stk\.?)?$/.test(x); }, numCol={};
        rows.slice(1).forEach(function(r){ Array.prototype.filter.call(r.children,function(c){ return /^(TD|TH)$/.test(c.tagName); }).forEach(function(c,ci){ var t=c.textContent.trim(); if(!t) return; if(numCol[ci]===undefined) numCol[ci]=true; if(!isNum(t)) numCol[ci]=false; }); });
        rows.forEach(function(r){ var cells=Array.prototype.filter.call(r.children,function(c){ return /^(TD|TH)$/.test(c.tagName); }); if(!cells.length) return;
          var head=first&&(cells.every(function(c){ return c.tagName==="TH"; })||!!(r.parentNode&&r.parentNode.tagName==="THEAD")), tr=document.createElement("tr");
          cells.forEach(function(c,ci){ var td=document.createElement(head?"th":"td"), num=ci>0&&numCol[ci]===true;
            if(c.getAttribute("colspan")) td.setAttribute("colspan",c.getAttribute("colspan"));
            td.setAttribute("style","padding:6px 12px;border-bottom:1px solid #e3e3e3;text-align:"+(num&&ci>0?"right":"left")+";white-space:nowrap"+(head?";background:#f3f4f6;font-weight:bold;border-bottom:2px solid #c9ccd1":""));
            walk(c,td,head?false:nb); while(td.lastChild&&td.lastChild.nodeName==="BR") td.removeChild(td.lastChild); tr.appendChild(td); });
          tb.appendChild(tr); first=false; });
        if(tb.childNodes.length){ dst.appendChild(tb); var sp3=document.createElement("div"); sp3.className="__sp"; sp3.appendChild(document.createElement("br")); dst.appendChild(sp3); }
        return; }
      if(/^(P|DIV|H[1-6]|BLOCKQUOTE|TR|PRE|SECTION|ARTICLE|HEADER|FOOTER|TABLE|TBODY)$/.test(tg)){ var d=document.createElement("div"); walk(n,d,nb); if(!d.textContent.trim()&&!d.querySelector("br,ul,ol")) d.appendChild(document.createElement("br")); dst.appendChild(d);
        if(/^(P|H[1-6]|BLOCKQUOTE|PRE|UL|OL)$/.test(tg)&&dst.tagName!=="LI"&&d.textContent.trim()){ var sp=document.createElement("div"); sp.className="__sp"; sp.appendChild(document.createElement("br")); dst.appendChild(sp); } return; }
      if(tg==="TD"||tg==="TH"){ walk(n,dst,nb); dst.appendChild(document.createTextNode(" ")); return; }
      if(tg==="IMG") return;
      walk(n,dst,nb);
    });
  }
  walk(doc.body,out,false);
  /* Absatz-Abstand (Leerzeile) statt Fremd-Abständen: doppelte und am Ende weg */
  Array.prototype.slice.call(out.querySelectorAll("div.__sp")).forEach(function(d){ var nx=d.nextSibling; while(nx&&nx.nodeType===3&&!nx.nodeValue.trim()) nx=nx.nextSibling; var emp=function(x){ return x&&x.nodeType===1&&x.tagName==="DIV"&&!x.textContent.trim()&&!x.querySelector("ul,ol"); };
    if(!nx||emp(nx)) d.remove(); else d.removeAttribute("class"); });
  while(out.firstChild&&out.firstChild.nodeType===1&&out.firstChild.tagName==="DIV"&&!out.firstChild.textContent.trim()&&!out.firstChild.querySelector("ul,ol")) out.removeChild(out.firstChild);
  /* benachbarte <b> zusammenführen */
  Array.prototype.slice.call(out.querySelectorAll("b+b")).forEach(function(b){ var p=b.previousSibling; if(p&&p.nodeName==="B"){ while(b.firstChild) p.appendChild(b.firstChild); b.remove(); } });
  return sanitize(out.innerHTML);
}
M.pasteClean=pasteClean;
function textToHtml(t){ return esc(String(t||"")).replace(/\bhttps?:\/\/[^\s<>"]*[^\s<>".,;:!?)]/g,function(u){ return '<a href="'+u+'">'+u+'</a>'; }).replace(/\r?\n/g,"<br>"); }   /* URLs als klickbare Links (Simon 26.11.2026: „Links auch als Links“) */
function htmlToText(html){ try{ var d=new DOMParser().parseFromString('<body>'+String(html||"").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|div|li|tr|h\d|blockquote)>/gi,"$&\n")+'</body>',"text/html"); return (d.body.textContent||"").replace(/\n{3,}/g,"\n\n").trim(); }catch(e){ return String(html||"").replace(/<[^>]+>/g," "); } }
M.htmlToText=htmlToText;

/* ---------- Entwürfe & Signatur (gleiche Schlüssel wie im klassischen Dashboard) ---------- */
var DRAFTK="fsc_mail_drafts_v1", SIGK="fsc_mail_sig_v1", OBK="fsc_mail_outbox_v1";
function loadDrafts(){ try{ var a=JSON.parse(localStorage.getItem(DRAFTK)); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function saveDrafts(a){ try{ localStorage.setItem(DRAFTK,JSON.stringify(a.slice(0,60))); return true; }catch(e){ F.toast("Entwurf konnte nicht gespeichert werden (Speicher voll)",true); return false; } }
M.draftItems=function(){ return loadDrafts().map(function(d){ return {id:"dr_"+d.id,draftLocal:true,dr:d,account:d.account||"",to:d.to,toName:"",subject:d.subject,preview:String(d.text||"").replace(/\s+/g," ").trim().slice(0,160),date:d.date,read:true,starred:false,attachments:[]}; }); };
var SIG_DEFAULT='Liebe Grüße<br><br><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="460" style="border-collapse:collapse;width:460px;font-family:Arial,Helvetica,sans-serif"><tr><td width="72" valign="middle" style="width:72px;padding:0;vertical-align:middle;border:0"><a href="https://www.fs-creative.at" style="text-decoration:none"><img src="https://www.fs-creative.at/logos/signatur.png" width="72" height="72" alt="FS Creative" border="0" style="display:block;width:72px;height:72px;border:0"></a></td><td width="18" style="width:18px;padding:0;border:0;font-size:0;line-height:0">&nbsp;</td><td width="2" bgcolor="#2f6bff" style="width:2px;padding:0;border:0;background-color:#2f6bff;font-size:0;line-height:0">&nbsp;</td><td width="16" style="width:16px;padding:0;border:0;font-size:0;line-height:0">&nbsp;</td><td valign="middle" style="padding:0;vertical-align:middle;border:0"><p style="margin:0;font-size:16px;line-height:21px;font-weight:bold;color:#0f172a">Simon Felder</p><p style="margin:0 0 7px 0;font-size:13px;line-height:18px;color:#2f6bff">FS Creative · Webdesign &amp; Digitalagentur</p><p style="margin:0;font-size:12px;line-height:18px;color:#475569"><a href="tel:+436641430620" style="color:#475569;text-decoration:none">+43 664 1430620</a></p><p style="margin:0;font-size:12px;line-height:18px;color:#475569"><a href="mailto:simon@fs-creative.at" style="color:#475569;text-decoration:none">simon@fs-creative.at</a></p><p style="margin:0;font-size:12px;line-height:18px"><a href="https://www.fs-creative.at" style="color:#2f6bff;text-decoration:none;font-weight:bold">www.fs-creative.at</a></p></td></tr><tr><td colspan="5" style="padding:12px 0 0 0;border:0;font-size:11px;line-height:16px;color:#94a3b8">Dorfstraße 3/1 · 6793 Gaschurn · Montafon</td></tr></table>';
function sigKey(acc){ return (!acc||acc===M.primaryAcct())?SIGK:(SIGK+"_"+acc); }
/* Alle Konten tragen die FS-Creative-Signatur des Hauptkontos (Wunsch Simon 05.11.2026). Ein anderes Konto weicht nur ab, wenn dort ab jetzt
   bewusst eine eigene Signatur gespeichert wird (own:true) – ältere Konto-Signaturen ohne diese Markierung zählen nicht mehr. Ein/Aus bleibt je Konto. */
function primSig(){ try{ var o=JSON.parse(localStorage.getItem(SIGK)); if(o&&typeof o.html==="string") return o; }catch(e){} return {on:true,html:SIG_DEFAULT}; }
function getSig(acc){ var prim=(!acc||acc===M.primaryAcct()), p=primSig(); if(prim) return p;
  try{ var o=JSON.parse(localStorage.getItem(sigKey(acc))); if(o&&typeof o.html==="string") return o.own?o:{on:o.on!==false,html:p.html}; }catch(e){}
  return {on:true,html:p.html}; }
function setSig(o,acc){ var prim=(!acc||acc===M.primaryAcct()), x=Object.assign({},o); if(!prim){ x.own=x.html!==primSig().html; if(!x.own) delete x.own; }
  try{ localStorage.setItem(sigKey(acc),JSON.stringify(x)); }catch(e){} }
function sigBlock(acc){ return '<div class="fsig"><br>'+sanitize(getSig(acc).html)+'</div>'; }
M.getSig=getSig; M.sigBlock=sigBlock;
/* Signatur des Hauptkontos auch am Server ablegen – Rechnungs- und Mahnungsmails tragen sie dann ebenfalls.
   Eine selbst bearbeitete Signatur gewinnt (je Gerät nur einmal je Fassung); die Standard-Signatur kommt nur hin, wenn am Server noch keine liegt –
   so überschreibt ein anderes Gerät/Browser ohne eigene Signatur nie die richtige. */
function sigHash(s){ var h=0; for(var i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))|0; } return String(h)+":"+s.length; }
function syncSig(force){
  var raw=null; try{ raw=localStorage.getItem(SIGK); }catch(e){}
  var sg=getSig(""), h=sigHash(String(sg.html||"")); if(!force&&F.ls("fsc_sig_synced")===h) return;
  var push=function(){ F.api("/admin/api/mail-signature",{body:{html:sg.html||""}}).then(function(j){ if(j&&j.ok) F.ls("fsc_sig_synced",h); }).catch(function(){}); };
  if(force||raw) return push();
  F.api("/admin/api/mail-signature").then(function(j){ if(!j||!j.ok) return; if(!j.html) push(); else F.ls("fsc_sig_synced",h); }).catch(function(){});
}
F.whenIdle(function(){ syncSig(); },20000);   // Signatur-Abgleich nachrangig (vorher 5 s nach Start, Simon 16.11.2026)

/* ---------- Kontakte (aus gesendeten und empfangenen Mails gewichtet) ---------- */
var CT=null, CT_V=-1;
function contacts(){
  if(CT&&CT_V===M.store.ver) return CT;
  var map={}, mine=M.myAddrs();
  function add(addr,name,w){ if(!addr||addr.indexOf("@")<0) return; var k=addr.toLowerCase(); if(mine[k]) return; if(/no-?reply|mailer-daemon|notification/i.test(k)) return; var e=map[k]||(map[k]={a:addr,n:"",c:0}); if(name&&!e.n&&name!==addr) e.n=name; e.c+=w; }
  M.store.messages.forEach(function(m){ if(M.isSent(m)){ add(m.to,m.toName,3); (m.toList||[]).forEach(function(x){ add(x.address,x.name,3); }); (m.ccList||[]).forEach(function(x){ add(x.address,x.name,2); }); } else { add(m.replyTo||m.from,m.fromName,1); (m.ccList||[]).forEach(function(x){ add(x.address,x.name,1); }); } });
  CT=Object.keys(map).map(function(k){ return map[k]; }).sort(function(a,b){ return b.c-a.c; }).slice(0,400); CT_V=M.store.ver; return CT;
}
M.contacts=contacts;

/* ---------- Postausgang (im Browser gesichert) ---------- */
var OB=[];
(function(){ try{ var a=JSON.parse(localStorage.getItem(OBK)); if(Array.isArray(a)) OB=a; }catch(e){}
  OB.forEach(function(o){ if(o.status==="sending"){ o.status="failed"; o.error="Senden wurde unterbrochen (Seite geschlossen). Bitte unter „Gesendet“ prüfen, ob die Mail angekommen ist – sonst erneut senden."; }
    else if(o.status==="waiting"){ o.status="failed"; o.error="Nicht gesendet – die Seite wurde während „Rückgängig“ geschlossen. Bitte erneut senden."; } }); })();
function saveOutbox(){
  try{ if(!OB.length){ localStorage.removeItem(OBK); return; } localStorage.setItem(OBK,JSON.stringify(OB)); }
  catch(e){ try{ localStorage.setItem(OBK,JSON.stringify(OB.map(function(o){ if(!o.attachments.length) return o; return Object.assign({},o,{attachments:o.attachments.map(function(a){ return {filename:a.filename,contentType:a.contentType,size:a.size}; }),attsDropped:true}); }))); }catch(e2){} }
}
saveOutbox();
M.outbox=function(){ return OB; };
M.findOb=function(id){ return OB.filter(function(o){ return "ob_"+o.oid===id; })[0]||null; };
M.obItems=function(){ return OB.map(function(o){ return {id:"ob_"+o.oid,outbox:true,ob:o,account:o.account,to:o.to,toName:"",subject:o.subject,preview:o.preview,date:o.date,read:true,starred:false,attachments:[]}; }); };
function outboxSend(o){
  if(o.attsDropped&&o.attachments.some(function(a){ return !a.content; })){ o.status="failed"; o.error="Anhänge fehlen (zu groß zum Zwischenspeichern) – bitte über „Bearbeiten“ neu anhängen."; saveOutbox(); M.refresh(); return; }
  o.status="sending"; o.error=""; saveOutbox(); M.refresh();
  F.api("/admin/api/mail-send",{body:{account:o.account||undefined,to:o.to,cc:o.cc||undefined,bcc:o.bcc||undefined,inReplyTo:o.inReplyTo||undefined,source:o.source||undefined,subject:o.subject,html:o.html,text:o.text,attachments:o.attachments}})
    .then(function(j){
      if(!j||j.ok===false||j.error) throw new Error((j&&(j.detail||j.error))||"Unbekannter Fehler");
      OB=OB.filter(function(x){ return x!==o; }); saveOutbox();
      var acc=o.account||M.primaryAcct();
      var loc={id:"local_"+o.oid,local:true,localAt:Date.now(),account:acc,folder:M.sentPath(acc),uid:null,fromName:"",from:M.accInfo(acc).user||"",toName:"",to:o.to,subject:o.subject,preview:o.preview,body:o.html,bodyHtml:true,date:new Date().toISOString(),read:true,starred:false,deleted:false,attachments:[],toList:[],ccList:[],inReplyTo:o.inReplyTo||""};
      M.local.push(loc); M.store.messages.push(loc);
      markReplied(o.source);
      if(UI.msel==="ob_"+o.oid) UI.msel=loc.id;
      M.changed(); F.toast("✓ Gesendet an "+o.to); M.refresh(); M.scheduleReload(8000);
      runAfter(o);
    })
    .catch(function(err){ if(String(err&&err.message)==="login") return; o.status="failed"; o.error=String(err&&err.message||err||"Keine Verbindung"); saveOutbox(); F.toast("Senden fehlgeschlagen – die Mail liegt im Postausgang",true,"Ansehen",function(){ UI.mf="outbox"; UI.msel="ob_"+o.oid; F.go("post"); }); M.refresh(); });
}
/* Folgeschritt erst nach erfolgreichem Versand, z. B. Angebot als versendet markieren (zangebot.js): o.after={kind,…} ist reines JSON und
   übersteht so auch den Postausgang im Browser (Wiederholen nach Neuladen); ausgeführt wird F.mailAfter[kind](after,{to,subject,files}) – files = tatsächlich mitgeschickte Anhänge. */
F.mailAfter=F.mailAfter||{};
function runAfter(o){ var a=o&&o.after, fn=a&&a.kind&&F.mailAfter[a.kind]; if(typeof fn!=="function") return; try{ fn(a,{to:o.to,subject:o.subject,files:(o.attachments||[]).filter(function(x){ return x&&x.content; }).map(function(x){ return x.filename; })}); }catch(e){ console.error(e); } }
var obSeq=0;
/* Senden mit „Rückgängig“ (wie Apple Mail/Gmail): die Mail wartet undoMs im Postausgang (status "waiting") und geht dann raus.
   Wird die Seite/App in der Zeit verlassen (iPhone: App weggewischt, Tab zu), geht sie SOFORT raus (flushWaiting) – sie bleibt also nie still liegen. */
var WAIT={};
function queueMail(d,undoMs){
  var o={oid:(++obSeq)+"_"+Date.now().toString(36),account:d.account||"",cc:d.cc||"",bcc:d.bcc||"",inReplyTo:d.inReplyTo||"",source:d.source||null,after:d.after||null,title:d.title||"",to:d.to,subject:d.subject,html:d.html,text:d.text,attachments:d.attachments||[],preview:String(d.text||"").replace(/\s+/g," ").trim().slice(0,180),date:new Date().toISOString(),status:"sending",error:""};
  OB.push(o);
  if(undoMs>0){ o.status="waiting"; saveOutbox(); M.refresh(); WAIT[o.oid]=setTimeout(function(){ delete WAIT[o.oid]; if(o.status==="waiting"&&OB.indexOf(o)>-1) outboxSend(o); },undoMs);
    F.toast("Mail wird gesendet …",false,"Rückgängig",function(){ undoSend(o); }); return o; }
  F.toast("Wird gesendet …"); outboxSend(o); return o;
}
M.queueMail=queueMail;
function unwait(o){ if(WAIT[o.oid]){ clearTimeout(WAIT[o.oid]); delete WAIT[o.oid]; } }
function undoSend(o){
  if(!o||o.status!=="waiting"||OB.indexOf(o)<0){ F.toast("Die Mail ist schon unterwegs.",true); return; }
  unwait(o); OB=OB.filter(function(x){ return x!==o; }); saveOutbox(); M.refresh();
  openCompose(o.title||"Neue Nachricht",o.to,o.subject,o.html,{raw:true,cc:o.cc,bcc:o.bcc,inReplyTo:o.inReplyTo,source:o.source,account:o.account,after:o.after,atts:o.attachments});
  F.toast("Nicht gesendet – du kannst weiterschreiben");
}
function flushWaiting(){ OB.forEach(function(o){ if(o.status==="waiting"){ unwait(o); outboxSend(o); } }); }
document.addEventListener("visibilitychange",function(){ if(document.hidden) flushWaiting(); });
window.addEventListener("pagehide",flushWaiting);
window.addEventListener("beforeunload",function(e){ flushWaiting(); if(OB.some(function(o){ return o.status==="sending"; })){ e.preventDefault(); e.returnValue="Es wird noch eine Mail gesendet."; return e.returnValue; } });
F.action("mob",function(v){
  var i=v.indexOf("|"), op=v.slice(0,i), o=M.findOb("ob_"+v.slice(i+1)); if(!o) return;
  if(op==="retry"){ unwait(o); outboxSend(o); }
  else if(op==="discard"){ F.confirm(o.status==="sending"?"Die Mail wird gerade gesendet. Trotzdem aus dem Postausgang entfernen?":"Diese Mail verwerfen? Sie wird nicht gesendet.","Verwerfen",function(){ unwait(o); OB=OB.filter(function(x){ return x!==o; }); saveOutbox(); UI.msel=null; M.refresh(); },true); }
  else if(op==="edit"){ if(o.status==="sending"){ F.toast("Die Mail wird gerade gesendet – bitte kurz warten.",true); return; } unwait(o); OB=OB.filter(function(x){ return x!==o; }); saveOutbox(); UI.msel=null; M.refresh();
    openCompose(o.title||"Neue Nachricht",o.to,o.subject,o.html,{raw:true,cc:o.cc,bcc:o.bcc,inReplyTo:o.inReplyTo,source:o.source,account:o.account,after:o.attsDropped?null:o.after,atts:o.attachments.filter(function(a){ return a.content; })}); }   /* Anhang verloren → kein Folgeschritt (z. B. Angebot ohne PDF nicht als versendet markieren) */
});
F.action("mobshow",function(oid){ UI.mf="outbox"; UI.msel="ob_"+oid; F.go("post"); });
F.action("mobretry",function(oid){ var o=M.findOb("ob_"+oid); if(o){ unwait(o); outboxSend(o); } });
/* Heute: nicht gesendete Mails nicht übersehen (ungelesene Mails zeigt heute.js selbst) */
F.feed(function(){ return OB.filter(function(o){ return o.status==="failed"; }).map(function(o){ return {id:"outbox:"+o.oid,rank:2,sev:"bad",icon:"post",tag:["bad","Postausgang"],t:"Mail an "+o.to+" wurde nicht gesendet",d:"„"+(o.subject||"(kein Betreff)")+"“ · "+(o.error||"Fehler"),acts:[["Ansehen","mobshow:"+o.oid],["Erneut senden","mobretry:"+o.oid,"primary"]]}; }); });

/* ---------- Beantwortet / Weitergeleitet ---------- */
function srcOf(m,kind){ return m&&m.uid!=null&&!m.local?{folder:m.folder||"INBOX",uid:m.uid,account:M.accOf(m),kind:kind||"reply",id:m.id}:(m?{id:m.id,kind:kind||"reply"}:null); }
function markReplied(src){ if(!src) return; var m=M.find(src.id); if(!m) return; if(src.kind==="fwd") M.setOv(m,{forwarded:true}); else M.setOv(m,{answered:true,answeredAt:new Date().toISOString()}); M.changed(); }
function stripRe(s){ return String(s||"").replace(/^\s*((re|aw|fwd?|wg)\s*:\s*)+/i,""); }
function quoteHtml(m,kind){
  var when=m.date?new Date(m.date).toLocaleString("de-AT"):"", who=esc(m.fromName||m.from||"");
  var orig=m.bodyHtml?sanitize(m.body||""):('<div style="white-space:pre-wrap">'+esc(m.body||m.preview||"")+'</div>');
  var head=kind==="fwd"?'<div class="qh">----- Weitergeleitete Nachricht -----<br>Von: '+who+(m.from?' &lt;'+esc(m.from)+'&gt;':'')+'<br>Betreff: '+esc(m.subject||"")+(when?'<br>Datum: '+esc(when):'')+'</div>'
    :'<div class="qh">Am '+esc(when)+' schrieb '+who+':</div>';
  return '<div><br></div>'+head+'<blockquote type="cite">'+orig+'</blockquote>';
}
function uniq(a){ var seen={}; return a.filter(function(x){ var k=String(x).toLowerCase(); if(!x||seen[k]) return false; seen[k]=1; return true; }); }
M.reply=function(m,kind,lead,subjPre,toOverride){   /* lead: vorbefüllter Text (z. B. Antwortvorschlag mit Shop-Link), subjPre: „AW: “ statt „Re: “ */
  if(!m) return;
  if(kind==="fwd"){ openCompose("Weiterleiten","","Fwd: "+stripRe(m.subject),quoteHtml(m,"fwd"),{account:M.accOf(m),source:srcOf(m,"fwd"),fwdFrom:m}); return; }
  /* angefangener Text aus „Schnell antworten“ zieht ins Antwort-Fenster um (zugeklappt ist das Feld nicht zu sehen, Simon 28.12.2026) – er steht danach nur noch dort. Nur am Handy/Duo, am Mac bleibt es wie gehabt */
  var qt=!lead&&UI.mqrFor===m.id&&(window.innerWidth<=900||F.duo&&F.duo())&&matchMedia("(pointer:coarse)").matches?String(UI.mqr||"").trim():"";
  if(qt){ UI.mqr=""; var qf=document.getElementById("mqr"); if(qf) qf.value=""; }
  var mine=M.myAddrs(), to=toOverride||(M.isSent(m)?(m.to||""):(m.replyTo||m.from||"")), cc="";
  if(kind==="all"){ cc=uniq([].concat(m.toList||[],m.ccList||[]).map(function(a){ return a.address; }).filter(function(a){ return a&&!mine[a.toLowerCase()]&&a.toLowerCase()!==to.toLowerCase(); })).join(", "); }
  openCompose(kind==="all"?"Allen antworten":"Antworten",to,(subjPre||"Re: ")+stripRe(m.subject),quoteHtml(m,"reply"),{cc:cc,inReplyTo:m.messageId||"",account:M.accOf(m),source:srcOf(m,"reply"),lead:lead||qt||null,moved:!!qt});
};
M.quickReply=function(m){
  var ta=document.getElementById("mqr"); if(!ta||!m) return; var txt=(ta.value||"").trim(); if(!txt){ ta.focus(); return; }
  var acc=M.accOf(m), html='<div>'+textToHtml(txt)+'</div>'+(getSig(acc).on?sigBlock(acc):'')+quoteHtml(m,"reply");
  queueMail({account:acc,to:m.replyTo||m.from,subject:"Re: "+stripRe(m.subject),html:html,text:txt,attachments:[],inReplyTo:m.messageId||"",source:srcOf(m,"reply")});
  UI.mqr=""; ta.value="";
};
M.editServerDraft=function(m){ openCompose("Entwurf",m.to||"",m.subject||"",m.bodyHtml?(m.body||""):textToHtml(m.body||""),{raw:true,account:M.accOf(m),sigOn:false}); };
M.openDraft=function(id){ var d=loadDrafts().filter(function(x){ return x.id===id; })[0]; if(!d) return; openCompose(d.title||"Entwurf",d.to,d.subject,d.html,{raw:true,cc:d.cc,bcc:d.bcc,inReplyTo:d.inReplyTo,source:d.source||null,draftId:d.id,account:d.account}); };

/* ---------- Verfassen-Fenster ---------- */
var C={open:false,atts:[],initial:"",autoT:null};
function host(){ var h=document.getElementById("mcompose"); if(!h){ h=document.createElement("div"); h.id="mcompose"; h.className="modal mcmp"; h.setAttribute("role","dialog"); h.setAttribute("aria-modal","true"); h.setAttribute("aria-labelledby","mcTitle"); h.hidden=true; document.body.appendChild(h); bindHost(h); } return h; }
function $(id){ return document.getElementById(id); }
function composeAcct(){ var s=$("mcFrom"); return (s&&s.value)||C.account||M.primaryAcct(); }
function accList(){ var a=M.accounts().filter(function(x){ return x.configured!==false; }); return a.length?a:M.accounts(); }
function tbi(d){ return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>'; }
var TBI={ul:'<circle cx="4.5" cy="6.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4.5" cy="17.5" r="1.3" fill="currentColor" stroke="none"/><path d="M9 6.5h11M9 12h11M9 17.5h11"/>',
  ol:'<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M3.5 5l1.5-1v5M3.2 14.2c.3-.8 2.6-1 2.6.4 0 1.2-2.6 2-2.6 3.4h2.8" stroke-width="1.6"/>',
  q:'<path d="M5 6v12M9 8h11M9 12h11M9 16h7"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
  clr:'<path d="M5 6h11M10.5 6l-3 12M14 14l6 6M20 14l-6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>', up:'<path d="m6 15 6-6 6 6"/>', ok:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  dots:'<circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  up2:'<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>'};
/* Handy: Fenster an den sichtbaren Bereich über der Tastatur anpassen (iOS verkleinert sonst nichts) */
/* In der eigenen App schrumpft mit der Tastatur die ganze Seite (innerHeight = visualViewport) – darum zählt die größte Höhe, die es bei dieser Breite schon gab (Simon 28.12.2026: Textfeld war beim Tippen weg) */
var VH={};
function fullH(){ var w=window.innerWidth; return (VH[w]=Math.max(VH[w]||0,window.innerHeight)); }
fullH(); window.addEventListener("resize",function(){ fullH(); vvFit(); });
function vvFit(){ var h=document.getElementById("mcompose"), vv=window.visualViewport; if(!h) return;
  if(!C.open||C.min||!vv||!(window.matchMedia&&matchMedia("(max-width:900px)").matches||F.duo&&F.duo())){ h.style.height=""; h.style.top=""; h.classList.remove("kb","kbs"); return; }
  h.style.height=Math.round(vv.height)+"px"; h.style.top=Math.round(vv.offsetTop)+"px"; var kb=vv.height<fullH()-140&&(vv.height<window.innerHeight-140||matchMedia("(pointer:coarse)").matches); h.classList.toggle("kb",kb); h.classList.toggle("kbs",kb&&vv.height<440); }
if(window.visualViewport){ visualViewport.addEventListener("resize",vvFit); visualViewport.addEventListener("scroll",vvFit); }
/* Formatleiste zeigt an, was am Cursor aktiv ist */
document.addEventListener("selectionchange",function(){ if(!C.open) return; var b=document.getElementById("mcBody"); if(!b||!b.contains(document.activeElement)&&document.activeElement!==b) return;
  document.querySelectorAll("#mcompose .mctb [data-cmd]").forEach(function(x){ var c=x.getAttribute("data-cmd"); if(!/^(bold|italic|underline|insertUnorderedList|insertOrderedList)$/.test(c)) return; var on=false; try{ on=document.queryCommandState(c); }catch(e){} x.classList.toggle("on",on); x.setAttribute("aria-pressed",on?"true":"false"); }); });
function openCompose(title,to,subj,bodyHtml,opts){
  opts=opts||{};
  if(C.open){ saveIfMeaningful(true); }
  miniOff(); HSEQ++;
  var accs=accList(), want=opts.account||(UI.macct&&UI.macct!=="all"?UI.macct:M.primaryAcct());
  if(!accs.some(function(a){ return a.key===want; })) want=accs[0].key;
  C={open:true,atts:(opts.atts||[]).slice(),title:title==="Verfassen"?"Neue Nachricht":(title||"Neue Nachricht"),inReplyTo:opts.inReplyTo||"",source:opts.source||null,draftId:opts.draftId||null,account:want,autoT:null,
    after:opts.after||null,   /* Folgeschritt nach dem Senden (runAfter) – nicht im Entwurf gespeichert, Entwürfe haben keine Anhänge */
    rc:{mcTo:splitAddr(to),mcCc:splitAddr(opts.cc),mcBcc:splitAddr(opts.bcc)}};
  var sig=getSig(want), raw=!!opts.raw;
  var sigOn=raw?(opts.sigOn!==false&&/class="fsig"/.test(bodyHtml||"")):sig.on;
  var html=raw?sanitize(bodyHtml||""):('<div><br></div>'+(sigOn?sigBlock(want):'')+(bodyHtml||""));
  if(opts.lead!=null&&!raw) html='<div>'+textToHtml(opts.lead)+'</div>'+(sigOn?sigBlock(want):'')+(bodyHtml||"");
  var h=host(), showCc=!!(opts.cc||opts.bcc); h.classList.remove("mc-out","bf","kb","kbs");
  /* Empfänger als Chips: fertige Adressen stehen in C.rc, im Eingabefeld steht nur die gerade getippte */
  var rcf=function(id,ph){ return '<span class="mcin" data-rcf="'+id+'"><span class="mcchips" id="'+id+'C"></span><input class="f" id="'+id+'" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="email" enterkeyhint="next"'+(ph?' placeholder="'+esc(ph)+'"':'')+'></span>'; };
  h.innerHTML='<div class="dialog mcd" id="mcDlg">'+
    /* Handy: Griffleiste wie bei iOS Mail – antippen oder nach unten ziehen verkleinert das Fenster zu einer Leiste unten */
    '<button type="button" class="mcgrip" data-act="mcmin" aria-label="Verkleinern – Entwurf bleibt erhalten"><span></span></button>'+
    '<div class="mchead"><button type="button" class="btn icon mcminb" data-act="mcmin" title="Verkleinern – kurz im Cockpit nachschauen, Entwurf bleibt" aria-label="Verkleinern">'+tbi(TBI.down)+'</button>'+
      '<div class="mctt"><h2 id="mcTitle">'+esc(C.title)+'</h2><span id="mcSaved" aria-live="polite">'+(opts.draftId?"Entwurf":"")+'</span></div>'+
      '<button type="button" class="btn icon mcx" data-act="mcclose" title="Schließen – wird als Entwurf gespeichert (Esc)" aria-label="Schließen">'+F.svg("close")+'</button>'+
      '<button type="button" class="btn primary mcsend-top" data-act="mcsend">'+M.ic("send")+' Senden</button></div>'+
    '<button type="button" class="mcsum" data-act="mcsumx" aria-label="Empfänger und Betreff anzeigen"><span class="mcsum-t" id="mcSumT"></span>'+tbi(TBI.down)+'</button>'+
    '<div class="mcfields">'+
      (accs.length>1?'<div class="mcf"><label for="mcFrom">Von</label><select class="f" id="mcFrom">'+accs.map(function(a){ return '<option value="'+esc(a.key)+'"'+(a.key===want?" selected":"")+'>'+esc(a.label||a.key)+(a.user?' &lt;'+esc(a.user)+'&gt;':'')+'</option>'; }).join("")+'</select></div>':'')+
      '<div class="mcf"><label for="mcTo">An</label>'+rcf("mcTo","Name oder Adresse")+(showCc?'':'<button type="button" class="link" data-act="mccc" id="mcCcT">Cc/Bcc</button>')+'</div>'+
      '<div class="mcf mccc"'+(showCc?'':' hidden')+'><label for="mcCc">Cc</label>'+rcf("mcCc","")+'</div>'+
      '<div class="mcf mccc"'+(showCc?'':' hidden')+'><label for="mcBcc">Bcc</label>'+rcf("mcBcc","")+'</div>'+
      '<div class="mcf"><label for="mcSubj">Betreff</label><input class="f" id="mcSubj" autocomplete="off" value="'+esc(subj||"")+'"></div>'+
    '</div>'+
    '<div class="mced-wrap"><div class="mctb" role="toolbar" aria-label="Formatierung">'+(F.diktatKnopf?F.diktatKnopf("mcBody")+'<span class="tsep"></span>':'')+
      '<button type="button" data-cmd="bold" title="Fett (⌘B)" aria-label="Fett"><b class="tg">B</b></button><button type="button" data-cmd="italic" title="Kursiv (⌘I)" aria-label="Kursiv"><i class="tg">I</i></button><button type="button" data-cmd="underline" title="Unterstrichen (⌘U)" aria-label="Unterstrichen"><u class="tg">U</u></button><span class="tsep"></span>'+
      '<button type="button" data-cmd="insertUnorderedList" title="Aufzählung" aria-label="Aufzählung">'+tbi(TBI.ul)+'<span class="tl">Liste</span></button><button type="button" data-cmd="insertOrderedList" title="Nummerierung" aria-label="Nummerierung">'+tbi(TBI.ol)+'<span class="tl">Nummern</span></button><button type="button" data-cmd="formatBlock" data-arg="blockquote" title="Zitat" aria-label="Zitat">'+tbi(TBI.q)+'<span class="tl">Zitat</span></button><button type="button" data-cmd="createLink" title="Link einfügen" aria-label="Link einfügen">'+tbi(TBI.link)+'<span class="tl">Link</span></button><span class="tsep"></span>'+
      '<button type="button" data-cmd="removeFormat" title="Formatierung entfernen" aria-label="Formatierung entfernen">'+tbi(TBI.clr)+'<span class="tl">Format entfernen</span></button></div>'+
      '<div class="mclink" id="mcLink" hidden><input class="f" id="mcLinkUrl" placeholder="https://…" aria-label="Link-Adresse"><button type="button" class="btn primary" data-act="mclinkok">Einfügen</button><button type="button" class="btn" data-act="mclinkx">Abbrechen</button></div>'+
      '<div id="mcBody" class="mced" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Nachricht"></div>'+
      '<button type="button" class="mcqt" id="mcQt" data-act="mcqt" hidden></button></div>'+
    '<input type="file" id="mcFile" multiple hidden>'+
    '<div id="mcAtts" class="attl"></div>'+
    '<div class="mcsig" id="mcSig" hidden><div class="sec-t">Signatur für dieses Konto – wird in diesem Browser gespeichert</div><div id="mcSigBody" class="mced small" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Signatur"></div><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="mcsigx">Abbrechen</button><button type="button" class="btn primary" data-act="mcsigsave">Signatur speichern</button></div></div>'+
    '<div class="mcdrop"><span>'+M.ic("clip")+'<b>Loslassen zum Anhängen</b><small>max. 15 MB pro Datei</small></span></div>'+
    '<div class="err" id="mcErr" role="alert"></div>'+
    '<div class="foot"><span class="row wrap"><button type="button" class="btn icon" data-act="mcdiscard" title="Entwurf verwerfen" aria-label="Entwurf verwerfen">'+M.ic("trash")+'</button><label class="row small mcsigt"><input type="checkbox" id="mcSigOn" role="switch"'+(sigOn?" checked":"")+'> Signatur</label><button type="button" class="link" data-act="mcsigedit">bearbeiten</button></span>'+
    '<span class="row wrap"><button type="button" class="btn" data-act="mcdraft">Entwurf</button><button type="button" class="btn" data-act="mcattach">'+M.ic("clip")+' Anhang</button><button type="button" class="btn primary mcsend-bot" data-act="mcsend">'+M.ic("send")+' Senden <span class="kbd hide-m">⌘↵</span></button></span></div>'+
    '<div class="mcac" id="mcAc" role="listbox" hidden></div>'+
  '</div>';
  $("mcBody").innerHTML=html;
  qtInit();
  ["mcTo","mcCc","mcBcc"].forEach(rcPaint);
  h.hidden=false; document.body.classList.add("mc-open"); vvFit();
  renderAtts();
  if(opts.fwdFrom) loadFwdAtts(opts.fwdFrom);
  C.initial=opts.moved?"":sigNow();   /* umgezogener Text zählt als geändert: beim Schließen wird er Entwurf statt zu verschwinden */
  setTimeout(function(){ var t=$("mcTo"), b=$("mcBody"); if(!t) return; if(!C.rc.mcTo.length&&!t.value&&!raw){ t.focus(); return; } if(b){ b.focus(); try{ var r=document.createRange(); r.selectNodeContents(opts.moved&&b.firstChild||b); r.collapse(!opts.moved); var s=window.getSelection(); s.removeAllRanges(); s.addRange(r); }catch(e){} } },40);
}
M.openCompose=openCompose;
/* ---------- Empfänger-Chips ---------- */
function splitAddr(v){ return String(v||"").split(/[,;]/).map(function(x){ return x.trim(); }).filter(Boolean); }
function validAddr(x){ return /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(String(x||"").replace(/^.*<([^>]+)>.*$/,"$1")); }
function rcList(id){ return (C.rc&&C.rc[id])||[]; }
/* Kleiner Avatar mit Initialen (Farbe wie in der Mailliste: M.avTone) */
function inits(n,a){ var s=String(n||a||"?").trim(); if(!n||n.indexOf("@")>-1) return s.charAt(0).toUpperCase(); var p=s.replace(/[",<>()]/g,"").split(/\s+/).filter(Boolean); return (((p[0]||"?").charAt(0))+((p[1]||"").charAt(0))).toUpperCase(); }
function miniAv(n,a){ var t=M.avTone?M.avTone(n||a):"glow"; return '<span class="mcav" style="background:var(--'+t+'-soft);color:var(--'+t+')" aria-hidden="true">'+esc(inits(n,a))+'</span>'; }
function rcPaint(id){
  var h=$(id+"C"); if(!h) return; var names={};
  contacts().forEach(function(c){ if(c.n) names[c.a.toLowerCase()]=c.n; });
  var sel=C.rcSel&&C.rcSel.id===id?C.rcSel.i:-1;
  h.innerHTML=rcList(id).map(function(a,i){ var ok=validAddr(a), m=a.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/), adr=m?m[2]:a, nm=m&&m[1]?m[1]:(names[adr.toLowerCase()]||""), lbl=nm||adr;
    return '<span class="mcchip'+(ok?"":" bad")+(i===sel?" sel":"")+'" data-rc="'+id+'|'+i+'" title="'+esc((nm?nm+" <"+adr+">":adr)+(ok?" – doppelklicken zum Bearbeiten":" – Adresse prüfen"))+'">'+(ok?miniAv(nm,adr):'<span class="mcav bad" aria-hidden="true">!</span>')+'<span class="mcchip-t">'+esc(lbl)+'</span><button type="button" data-act="mcrm:'+id+'|'+i+'" aria-label="'+esc(adr)+' entfernen">'+F.svg("close")+'</button></span>'; }).join("");
}
function rcSelect(id,i){ C.rcSel=i==null?null:{id:id,i:i}; ["mcTo","mcCc","mcBcc"].forEach(rcPaint); }
/* Getippte Adressen zu Chips machen: bei Komma/Strichpunkt sofort, sonst (all) auch den letzten Teil – beim Verlassen nur, wenn er wie eine Adresse aussieht */
function rcCommit(inp,all){
  if(!inp||!C.rc||!C.rc[inp.id]) return false;
  var parts=String(inp.value||"").split(/[,;]/), last=parts.pop();
  if(all==="valid"){ if(validAddr(last)){ parts.push(last); last=""; } } else if(all){ parts.push(last); last=""; }
  var add=parts.map(function(x){ return x.trim(); }).filter(Boolean); if(!add.length) return false;
  var have=C.rc[inp.id].map(function(x){ return x.toLowerCase(); });
  add.forEach(function(a){ if(have.indexOf(a.toLowerCase())<0){ C.rc[inp.id].push(a); have.push(a.toLowerCase()); } });
  inp.value=String(last||"").replace(/^\s+/,""); rcPaint(inp.id); return true;
}
F.action("mcrm",function(v){ var i=v.lastIndexOf("|"), id=v.slice(0,i), n=+v.slice(i+1); if(!C.rc||!C.rc[id]) return; C.rc[id].splice(n,1); C.rcSel=null; rcPaint(id); var inp=$(id); if(inp) inp.focus(); });
function addrs(id){ var el=$(id); return rcList(id).concat(splitAddr(el&&el.value)).join(", "); }
/* eingeklappter Verlauf ist unsichtbar → innerText ließe ihn weg; dann den Text aus dem HTML bilden (Verlauf geht immer mit) */
function data(){ var b=$("mcBody"); return {account:composeAcct(),to:addrs("mcTo"),cc:addrs("mcCc"),bcc:addrs("mcBcc"),subject:($("mcSubj").value||"").trim(),html:b.innerHTML,text:(b.classList.contains("qcol")?htmlToText(b.innerHTML):(b.innerText||"")).trim()}; }
function sigNow(){ var d=data(); return d.to+"|"+d.cc+"|"+d.bcc+"|"+d.subject+"|"+d.html+"|"+C.atts.length; }
function dirty(){ return C.open&&sigNow()!==C.initial; }
function saveDraft(silent){
  var d=data(), a=loadDrafts(), id=C.draftId||("d"+Date.now().toString(36)); C.draftId=id;
  d.id=id; d.date=new Date().toISOString(); d.inReplyTo=C.inReplyTo||""; d.source=C.source||null; d.title=C.title;
  a=a.filter(function(x){ return x.id!==id; }); a.unshift(d); if(!saveDrafts(a)) return;
  C.initial=sigNow();
  var sv=$("mcSaved"); if(sv){ sv.innerHTML=tbi(TBI.ok)+"Entwurf gespeichert · "+new Date().toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}); sv.classList.remove("on"); void sv.offsetWidth; sv.classList.add("on"); }
  if(!silent) F.toast("Als Entwurf gespeichert");
  M.store.ver++; if(F.current==="post"&&!C.open) F.render(); else F.renderNav();
}
function deleteDraft(id){ if(!id) return; saveDrafts(loadDrafts().filter(function(x){ return x.id!==id; })); }
function saveIfMeaningful(silent){
  if(!C.open) return;
  var d=data(), sigLen=htmlToText(getSig(composeAcct()).html).replace(/\s+/g,"").length;
  if(dirty()&&(d.to||d.subject||d.text.replace(/\s+/g,"").length>sigLen+2)) saveDraft(silent);
}
/* anim: kurzer Abflug beim Senden. Der Endzustand (versteckt) kommt per Timer, nicht per Animationsende – so bleibt nichts hängen, auch nicht im Ruhemodus */
var HSEQ=0;
function reduced(){ return !!(window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches); }
function hide(anim){ clearTimeout(C.autoT); C.open=false; C.min=false; miniOff(); acHide(); (C.atts||[]).forEach(function(a){ if(a.thumb&&a.thumb.indexOf("blob:")===0){ try{ URL.revokeObjectURL(a.thumb); }catch(e){} } });
  var h=host(), seq=++HSEQ, dl=$("mcDlg");
  var fin=function(){ if(seq!==HSEQ) return; vvFit(); h.hidden=true; h.innerHTML=""; h.classList.remove("mc-out","kb","bf"); document.body.classList.remove("mc-open"); if(F.current==="post"||F._mcDeferred){ F._mcDeferred=false; F.render(); } };
  if(anim&&dl&&!reduced()){ var a0=document.activeElement; if(a0&&a0.blur&&h.contains(a0)) a0.blur(); h.classList.add("mc-out"); setTimeout(fin,200); } else fin(); }
function closeCompose(){ if(!C.open) return; saveIfMeaningful(false); hide(); }
M.closeCompose=closeCompose;
M.composeOpen=function(){ return C.open&&!C.min; };   /* verkleinert: Postfach-Tasten & Co. wieder frei */

/* ---------- Verkleinern (Handy): Fenster wird zur Leiste unten, Entwurf bleibt komplett im Speicher – antippen/hochziehen öffnet wieder ---------- */
function isMob(){ return !!(window.matchMedia&&matchMedia("(max-width:900px)").matches); }
function miniOff(){ var m=document.getElementById("mcMini"); if(m) m.remove(); document.body.classList.remove("mc-min"); }
function miniPaint(){
  var m=document.getElementById("mcMini"); if(!m){ m=document.createElement("div"); m.id="mcMini"; m.className="mcmini"; document.body.appendChild(m); bindMini(m); }
  var d=data(), to=rcList("mcTo").map(rcName).join(", ")||splitAddr($("mcTo")&&$("mcTo").value).join(", ");
  m.innerHTML='<button type="button" class="mcm-o" data-act="mcmax" aria-label="Mail weiterschreiben"><span class="mcm-i">'+tbi(TBI.up)+'</span><span class="mcm-t"><b>'+esc(d.subject||C.title||"Neue Nachricht")+'</b><span>'+esc(to?"An "+to:"Noch kein Empfänger")+'</span></span></button>'+
    '<button type="button" class="mcm-x" data-act="mcclose" title="Schließen – wird als Entwurf gespeichert" aria-label="Schließen">'+F.svg("close")+'</button>';
}
function minimize(){
  if(!C.open||C.min) return;
  acHide(); var a=document.activeElement; if(a&&a.blur&&host().contains(a)) a.blur();
  saveIfMeaningful(true);
  C.min=true; var h=host(), dl=$("mcDlg"); if(dl){ dl.style.transition=""; dl.style.transform=""; }
  h.hidden=true; document.body.classList.remove("mc-open"); document.body.classList.add("mc-min"); vvFit(); miniPaint();
  if(F._mcDeferred||F.current==="post"){ F._mcDeferred=false; F.render(); }   /* während des Schreibens aufgeschobene Ansicht nachholen */
}
function restore(){
  if(!C.open||!C.min) return;
  C.min=false; miniOff(); var h=host(); h.hidden=false; document.body.classList.add("mc-open"); vvFit();
}
M.minimizeCompose=minimize; M.restoreCompose=restore;
F.action("mcmin",minimize);
F.action("mcmax",restore);
/* Leiste nach oben ziehen öffnet ebenfalls */
function bindMini(m){
  var y0=null;
  m.addEventListener("touchstart",function(e){ y0=e.touches.length===1?e.touches[0].clientY:null; },{passive:true});
  m.addEventListener("touchmove",function(e){ if(y0==null) return; var dy=e.touches[0].clientY-y0; m.style.transform=dy<0?"translateY("+Math.max(dy,-60)+"px)":""; },{passive:true});
  m.addEventListener("touchend",function(e){ if(y0==null) return; var t=e.changedTouches&&e.changedTouches[0], dy=t?t.clientY-y0:0; y0=null; m.style.transform=""; if(dy<-40) restore(); },{passive:true});
}
/* Fenster an Griffleiste/Kopfzeile nach unten ziehen → verkleinern (nicht im Text, der scrollt ungestört) */
var SD=null;
document.addEventListener("touchstart",function(e){
  SD=null; if(!C.open||C.min||!isMob()||e.touches.length!==1) return; var t=e.target; if(!t.closest) return;
  var g=t.closest("#mcompose .mcgrip,#mcompose .mchead"); if(!g) return;
  if(t.closest(".mchead button:not(.mcgrip),.mchead input,.mchead select")) return;
  SD={y:e.touches[0].clientY,x:e.touches[0].clientX,t:Date.now(),d:0,el:$("mcDlg")};
},{passive:true});
document.addEventListener("touchmove",function(e){
  if(!SD||!SD.el) return; var tt=e.touches[0], dy=tt.clientY-SD.y;
  if(dy<=0||Math.abs(tt.clientX-SD.x)>dy){ SD.d=0; SD.el.style.transform=""; return; }
  if(e.cancelable) e.preventDefault();
  SD.d=dy; SD.el.style.transition="none"; SD.el.style.transform="translateY("+dy+"px)";
},{passive:false});
function sdEnd(){
  if(!SD||!SD.el) { SD=null; return; } var s=SD; SD=null; var el=s.el, fast=s.d>40&&(Date.now()-s.t)<250;
  el.style.transition="transform .2s cubic-bezier(.2,.8,.2,1)";
  if(s.d>90||fast){ el.style.transform="translateY(100%)"; setTimeout(function(){ el.style.transition=""; el.style.transform=""; minimize(); },190); }
  else { el.style.transform=""; setTimeout(function(){ el.style.transition=""; },220); }
}
/* Handy: Scrollen im Mail-Fenster darf nie den Hintergrund (Postfach) mitbewegen bzw. das Fenster gegenläufig verschieben (Simon 18.12.2026).
   Nur ein Bereich IM Fenster, der in diese Richtung noch scrollen kann, bekommt die Geste – sonst wird sie geschluckt (kein Durchreichen an iOS/Seite). */
var SL=null;
function scrollerIn(el,root,vert){ for(;el&&el!==root.parentNode;el=el.parentNode){ if(el.nodeType!==1) continue; var cs=getComputedStyle(el), ov=vert?cs.overflowY:cs.overflowX;
  if((ov==="auto"||ov==="scroll")&&(vert?el.scrollHeight>el.clientHeight+1:el.scrollWidth>el.clientWidth+1)) return el; if(el===root) break; } return null; }
document.addEventListener("touchstart",function(e){ SL=null; if(!C.open||C.min||!isMob()||e.touches.length!==1) return; SL={x:e.touches[0].clientX,y:e.touches[0].clientY}; },{passive:true});
document.addEventListener("touchmove",function(e){
  if(!C.open||C.min||!isMob()||SD||!e.cancelable) return; if(e.touches.length!==1){ return; }
  var h=host(), t=e.target, tt=e.touches[0]; if(!SL) SL={x:tt.clientX,y:tt.clientY};
  var dx=tt.clientX-SL.x, dy=tt.clientY-SL.y; if(Math.abs(dx)<2&&Math.abs(dy)<2) return;
  if(!h||!h.contains(t)){ e.preventDefault(); return; }   /* Geste außerhalb (Hintergrund) während das Fenster offen ist */
  var vert=Math.abs(dy)>=Math.abs(dx), sc=scrollerIn(t,h,vert);
  if(!sc){ e.preventDefault(); return; }
  if(vert){ var top=sc.scrollTop<=0, bot=sc.scrollTop+sc.clientHeight>=sc.scrollHeight-1; if((top&&dy>0)||(bot&&dy<0)) e.preventDefault(); }
  else { var l=sc.scrollLeft<=0, r=sc.scrollLeft+sc.clientWidth>=sc.scrollWidth-1; if((l&&dx>0)||(r&&dx<0)) e.preventDefault(); }
  SL={x:tt.clientX,y:tt.clientY};
},{passive:false});
document.addEventListener("touchend",sdEnd,{passive:true});
document.addEventListener("touchcancel",sdEnd,{passive:true});
/* Kopfzeilen kompakt, solange die Tastatur im Text offen ist: Empfänger/Betreff als eine Kurzzeile (antippen zeigt alles) */
/* Anzeigename eines Empfängers: „Name <adr>“ → Name, sonst Name aus den Kontakten, sonst Adresse */
function rcName(a){ var x=String(a||"").match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/); if(x&&x[1]) return x[1]; var adr=(x?x[2]:String(a||"")).trim().toLowerCase(), c=contacts().filter(function(c){ return c.a.toLowerCase()===adr; })[0]; return c&&c.n?c.n:String(a||"").trim(); }
function sumPaint(){ var el=$("mcSumT"); if(!el) return; var d=data(), to=rcList("mcTo").map(rcName);
  el.innerHTML='<b>'+esc(to.length?to.join(", "):"Kein Empfänger")+'</b>'+(d.subject?' · '+esc(d.subject):''); }
F.action("mcsumx",function(){ var h=host(); h.classList.remove("bf"); var t=$("mcTo"); if(t) t.focus(); });

/* Anhänge als Kacheln: Bilder mit Vorschau, sonst farbiges Kürzel (PDF, DOC …), Name, Größe; ab 2 Dateien die Summe */
var ATT_TONE={PDF:"bad",Bild:"info",ZIP:"warn",DOC:"glow",XLS:"ok"};
function isImg(a){ return /^image\/(png|jpe?g|gif|webp)$/i.test(a.contentType||""); }
function attThumb(a){ if(a.thumb) return a.thumb; if(isImg(a)&&a.content&&a.content.length<2000000) a.thumb="data:"+a.contentType+";base64,"+a.content; return a.thumb||""; }
function renderAtts(){
  var h=$("mcAtts"); if(!h) return;
  var tot=C.atts.reduce(function(s,a){ return s+(+a.size||0); },0);
  h.innerHTML=C.atts.map(function(a,i){ var k=M.attIconTxt(a), t=ATT_TONE[k]||"glow", th=a.failed?"":attThumb(a);
    return '<div class="mcat'+(a.failed?" bad":"")+(a.loading?" ld":"")+(th?" img":"")+'"'+(a.failed?' title="Anhang konnte nicht geladen werden"':' title="'+esc(a.filename)+'"')+'>'+
      '<span class="mcat-p" style="background:var(--'+t+'-soft);color:var(--'+t+')"><b>'+esc(a.failed?"!":k)+'</b>'+(th?'<i style="background-image:url(&quot;'+esc(th)+'&quot;)"></i>':'')+'</span>'+
      '<span class="mcat-t"><span class="nm">'+esc(a.filename)+'</span><span class="sz">'+(a.loading?"wird geladen …":(a.failed?"Fehler beim Laden":esc(M.fmtBytes(a.size))))+'</span></span>'+
      '<button type="button" data-act="mcattdel:'+i+'" title="Entfernen" aria-label="'+esc(a.filename)+' entfernen">'+F.svg("close")+'</button></div>'; }).join("")+
    (C.atts.length>1?'<span class="mcat-sum">'+C.atts.length+' Anhänge · '+esc(M.fmtBytes(tot))+'</span>':'');
}
function readFile(f){ return new Promise(function(res,rej){ var r=new FileReader(); r.onload=function(){ var s=String(r.result||""); res(s.indexOf(",")>-1?s.slice(s.indexOf(",")+1):s); }; r.onerror=rej; r.readAsDataURL(f); }); }
function addFiles(files){
  Array.prototype.forEach.call(files||[],function(f){
    if(f.size>15000000){ F.toast("„"+f.name+"“ ist zu groß (max. 15 MB pro Datei).",true); return; }
    var ph={filename:f.name||"anhang",contentType:f.type||"application/octet-stream",size:f.size,content:null,loading:true}; C.atts.push(ph);
    if(isImg(ph)&&window.URL&&URL.createObjectURL){ try{ ph.thumb=URL.createObjectURL(f); }catch(e){} }
    renderAtts();
    readFile(f).then(function(b64){ ph.content=b64; ph.loading=false; renderAtts(); }).catch(function(){ ph.loading=false; ph.failed=true; renderAtts(); });
  });
}
function loadFwdAtts(m){
  (m.attachments||[]).forEach(function(a){
    var ph={filename:a.filename||"anhang",contentType:a.contentType||"application/octet-stream",size:a.size||0,content:null,loading:true}; C.atts.push(ph);
    fetch(M.attHref(m,a)+"&dl=1",{credentials:"same-origin"}).then(function(r){ if(!r.ok) throw new Error("http"); return r.blob(); })
      .then(function(b){ return readFile(b).then(function(x){ ph.content=x; ph.size=ph.size||b.size; }); })
      .then(function(){ ph.loading=false; renderAtts(); }).catch(function(){ ph.loading=false; ph.failed=true; renderAtts(); });
  });
  renderAtts(); C.initial=sigNow();
}

/* ---------- Zitierter Verlauf bei Antworten: eingeklappt („··· Verlauf anzeigen“), wird aber immer mitgeschickt ---------- */
function qtInit(){
  var b=$("mcBody"), k=$("mcQt"); if(!b||!k) return; var q=b.querySelector(".qh");
  if(!q||!/^\s*Am\s/.test(q.textContent||"")){ b.classList.remove("qcol"); k.hidden=true; return; }   /* nur Antwort-Zitat; Weitergeleitetes bleibt sichtbar */
  var qm=/^\s*Am\s+(.+?),\s*[\d:]+\s+schrieb\s+(.+?):?\s*$/.exec(q.textContent||""), who=qm?qm[2]+" · "+qm[1]:"";
  b.classList.add("qcol"); k.hidden=false; k.setAttribute("aria-expanded","false");
  k.innerHTML='<span class="mcqt-d">'+tbi(TBI.dots)+'</span><span class="mcqt-t">Verlauf anzeigen</span><span class="mcqt-w">'+esc(who)+'</span>';
}
F.action("mcqt",function(){ var b=$("mcBody"), k=$("mcQt"); if(!b||!k) return; var col=!b.classList.contains("qcol"); b.classList.toggle("qcol",col); k.setAttribute("aria-expanded",col?"false":"true");
  var t=k.querySelector(".mcqt-t"); if(t) t.textContent=col?"Verlauf anzeigen":"Verlauf ausblenden";
  if(!col){ var q=b.querySelector(".qh"); if(q&&q.scrollIntoView) try{ q.scrollIntoView({block:"nearest",behavior:reduced()?"auto":"smooth"}); }catch(e){} } });

/* Nacheinander nachfragen (Bestätigungen erscheinen über dem Verfassen-Fenster) */
function askChain(list,done){ var i=0; (function next(){ while(i<list.length&&!list[i].when) i++; if(i>=list.length) return done(); var q=list[i++]; F.confirm(q.text,q.ok||"Trotzdem senden",next); })(); }
function doSend(){
  var d=data(), err=$("mcErr"); err.textContent="";
  if(!d.to){ err.textContent="Bitte eine Empfängeradresse eingeben."; $("mcTo").focus(); return; }
  if(C.atts.some(function(a){ return a.loading; })){ err.textContent="Die Anhänge werden noch geladen – bitte einen Moment warten."; return; }
  var all=[d.to,d.cc,d.bcc].join(","), bad=all.split(/[,;]/).map(function(x){ return x.trim(); }).filter(function(x){ return x&&!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(x.replace(/^.*<([^>]+)>.*$/,"$1")); });
  var before=d.text.split(/Am .* schrieb|----- Weitergeleitete Nachricht/)[0];
  askChain([
    {when:bad.length,text:"Diese Adresse sieht ungültig aus: "+bad.join(", ")+". Trotzdem senden?"},
    {when:!d.subject,text:"Ohne Betreff senden?"},
    {when:/anhang|anbei|attach/i.test(before)&&!C.atts.length,text:"Im Text steht „Anhang“ oder „anbei“, aber es ist keine Datei angehängt. Trotzdem senden?"},
    {when:C.atts.some(function(a){ return a.failed; }),text:"Ein Anhang konnte nicht geladen werden und wird nicht mitgeschickt. Trotzdem senden?"}
  ],function(){
    if(!C.open) return;
    d=data();
    var sb=document.querySelectorAll("#mcompose [data-act=mcsend]"); Array.prototype.forEach.call(sb,function(x){ x.classList.add("sending"); x.disabled=true; });
    queueMail({account:d.account,to:d.to,cc:d.cc,bcc:d.bcc,subject:d.subject,html:d.html,text:d.text,title:C.title,inReplyTo:C.inReplyTo,source:C.source,after:C.after,attachments:C.atts.filter(function(a){ return a.content; }).map(function(a){ return {filename:a.filename,contentType:a.contentType,size:a.size,content:a.content}; })},5000);
    deleteDraft(C.draftId); hide(true);
  });
}

/* ---------- Kontaktvorschläge für An/Cc/Bcc ---------- */
var AC={input:null,items:[],i:0};
function acTok(v){ var p=v.lastIndexOf(","), q=v.lastIndexOf(";"), k=Math.max(p,q); return {pre:k>-1?v.slice(0,k+1)+" ":"",tok:(k>-1?v.slice(k+1):v).trim()}; }
/* Vorschläge: ab dem 1. Buchstaben (Name oder Adresse, Wortanfänge zuerst); leeres Feld ohne Empfänger → die häufigsten Kontakte */
function hl(txt,t){ txt=String(txt||""); if(!t) return esc(txt); var i=txt.toLowerCase().indexOf(t); if(i<0) return esc(txt); return esc(txt.slice(0,i))+'<mark>'+esc(txt.slice(i,i+t.length))+'</mark>'+esc(txt.slice(i+t.length)); }
function acShow(input){
  var box=$("mcAc"), dl=$("mcDlg"); if(!box||!dl) return; var t=acTok(input.value).tok.toLowerCase();
  var have=[].concat(rcList("mcTo"),rcList("mcCc"),rcList("mcBcc")).map(function(x){ return x.replace(/^.*<([^>]+)>.*$/,"$1").trim().toLowerCase(); });
  var top=!t;
  if(top&&rcList(input.id).length){ acHide(); return; }
  var sc=function(c){ var a=c.a.toLowerCase(), n=(c.n||"").toLowerCase(); if(!t) return 1; if(a.indexOf(t)===0||n.indexOf(t)===0) return 3; if((" "+n).indexOf(" "+t)>-1||a.indexOf("."+t)>-1||a.indexOf("@"+t)>-1) return 2; return (a.indexOf(t)>-1||n.indexOf(t)>-1)?1:0; };
  AC.items=contacts().map(function(c,i){ return {c:c,s:sc(c),i:i}; }).filter(function(x){ return x.s>0&&have.indexOf(x.c.a.toLowerCase())<0; })
    .sort(function(a,b){ return b.s-a.s||a.i-b.i; }).slice(0,top?5:6).map(function(x){ return x.c; });
  if(!AC.items.length){ acHide(); return; }
  AC.input=input; AC.i=top?-1:0;
  var f=input.closest(".mcin")||input, r=f.getBoundingClientRect(), dr=dl.getBoundingClientRect();
  box.style.left=Math.max(8,r.left-dr.left)+"px"; box.style.top=(r.bottom-dr.top+dl.scrollTop+6)+"px"; box.style.width=Math.min(r.width,dr.width-16)+"px";
  box.innerHTML=(top?'<div class="mcac-h">Häufige Kontakte</div>':'')+AC.items.map(function(c,i){ return '<button type="button" role="option" data-act="mcac:'+i+'"'+(i===AC.i?' aria-selected="true"':'')+'>'+miniAv(c.n,c.a)+'<span class="mcac-t"><b>'+hl(c.n||c.a,t)+'</b>'+(c.n?'<span>'+hl(c.a,t)+'</span>':'')+'</span></button>'; }).join("")+
    (top?'':'<div class="mcac-f hide-m"><kbd>↑</kbd><kbd>↓</kbd> wählen · <kbd>↵</kbd> übernehmen</div>');
  box.hidden=false;
}
function acMark(){ var b=$("mcAc"); if(!b) return; b.querySelectorAll("button").forEach(function(x,i){ x.setAttribute("aria-selected",String(i===AC.i)); if(i===AC.i&&x.scrollIntoView) try{ x.scrollIntoView({block:"nearest"}); }catch(e){} }); }
function acHide(){ var b=$("mcAc"); if(b){ b.hidden=true; b.innerHTML=""; } AC.items=[]; }
function acPick(i){ var c=AC.items[i], inp=AC.input; if(!c||!inp) return; var t=acTok(inp.value); inp.value=t.pre+c.a+", "; rcCommit(inp,false); acHide(); inp.focus(); }
F.action("mcac",function(i){ acPick(+i); });

/* ---------- Ereignisse im Verfassen-Fenster ---------- */
function bindHost(h){
  h.addEventListener("input",function(e){
    var t=e.target;
    if(t.id==="mcTo"||t.id==="mcCc"||t.id==="mcBcc"){ if(/[,;]/.test(t.value)) rcCommit(t,false); acShow(t); }
    clearTimeout(C.autoT); C.autoT=setTimeout(function(){ if(C.open&&dirty()){ var d=data(); if(d.to||d.subject||d.text.length>40) saveDraft(true); } },2500);
  });
  h.addEventListener("keydown",function(e){
    var t=e.target;
    if(AC.items.length&&AC.input===t){
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); AC.i=(AC.i+(e.key==="ArrowDown"?1:-1)+AC.items.length)%AC.items.length; if(AC.i<0) AC.i=AC.items.length-1; acMark(); return; }
      if((e.key==="Enter"||e.key==="Tab")&&AC.i>-1){ e.preventDefault(); acPick(AC.i); return; }
      if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); acHide(); return; }
    }
    if(t.id==="mcLinkUrl"&&e.key==="Enter"){ e.preventDefault(); F.actions.mclinkok(); }
    if(/^mc(To|Cc|Bcc)$/.test(t.id)){
      var selHere=C.rcSel&&C.rcSel.id===t.id;
      if(e.key==="Enter"&&String(t.value||"").trim()){ e.preventDefault(); rcCommit(t,true); acShow(t); }
      /* Backspace im leeren Feld: 1. Mal markiert den letzten Empfänger, 2. Mal entfernt ihn (wie Apple Mail) */
      else if((e.key==="Backspace"||e.key==="Delete")&&!t.value&&rcList(t.id).length){ e.preventDefault();
        if(selHere){ C.rc[t.id].splice(C.rcSel.i,1); rcSelect(null); } else rcSelect(t.id,rcList(t.id).length-1); }
      else if(selHere&&e.key==="ArrowLeft"&&!t.value){ e.preventDefault(); rcSelect(t.id,Math.max(0,C.rcSel.i-1)); }
      else if(selHere&&e.key==="ArrowRight"&&!t.value){ e.preventDefault(); if(C.rcSel.i<rcList(t.id).length-1) rcSelect(t.id,C.rcSel.i+1); else rcSelect(null); }
      else if(selHere&&e.key!=="Shift"&&e.key!=="Meta"&&e.key!=="Control"&&e.key!=="Alt") rcSelect(null);
    }
  });
  /* Text hat den Fokus → Klasse bf (mit Tastatur: Kopfzeilen kompakt) */
  h.addEventListener("focusin",function(e){ if(e.target.id==="mcBody"){ sumPaint(); h.classList.add("bf"); } else if(!(e.target.closest&&e.target.closest(".mctb,.mclink"))) h.classList.remove("bf"); });
  h.addEventListener("focusout",function(e){ if(e.target.id==="mcBody") setTimeout(function(){ var a=document.activeElement; if(!a||a===document.body||!h.contains(a)) h.classList.remove("bf"); },120); });
  /* iOS schiebt beim Tippen auch Behälter mit overflow:hidden – das Fenster selbst darf nie scrollen, nur der Text darin */
  h.addEventListener("scroll",function(e){ var t=e.target; if(t&&t.id==="mcDlg"&&t.scrollTop&&isMob()) t.scrollTop=0; },true);
  h.addEventListener("focusout",function(e){ var t=e.target; if(/^mc(To|Cc|Bcc)$/.test(t.id)) setTimeout(function(){ var a=document.activeElement; if(!a||!a.closest||!a.closest("#mcAc")){ acHide(); if(C.open&&document.body.contains(t)) rcCommit(t,"valid"); } },150); });
  /* Klick ins Empfängerfeld (neben die Chips) setzt den Cursor ins Eingabefeld */
  h.addEventListener("click",function(e){ var f=e.target.closest&&e.target.closest(".mcin"); if(!f||e.target.closest("button,input")) return; var i=f.querySelector("input");
    var ch=e.target.closest(".mcchip[data-rc]"); if(ch){ var v=ch.getAttribute("data-rc"), k=v.lastIndexOf("|"); rcSelect(v.slice(0,k),+v.slice(k+1)); } else if(C.rcSel) rcSelect(null);
    if(i) i.focus(); });
  h.addEventListener("dblclick",function(e){ var ch=e.target.closest&&e.target.closest(".mcchip[data-rc]"); if(!ch||e.target.closest("button")) return; var v=ch.getAttribute("data-rc"), k=v.lastIndexOf("|"), id=v.slice(0,k), n=+v.slice(k+1), inp=$(id); if(!inp||!C.rc[id]) return;
    rcCommit(inp,"valid"); var a=C.rc[id].splice(n,1)[0]; C.rcSel=null; rcPaint(id); inp.value=a||""; inp.focus(); try{ inp.select(); }catch(x){} });
  h.addEventListener("mousedown",function(e){ if(e.target.closest&&e.target.closest("#mcAc")) e.preventDefault(); });
  h.addEventListener("mouseover",function(e){ var b=e.target.closest&&e.target.closest("#mcAc button[data-act]"); if(!b) return; var i=+String(b.getAttribute("data-act")).split(":")[1]; if(i!==AC.i){ AC.i=i; acMark(); } });
  h.addEventListener("focusin",function(e){ var t=e.target; if(AC.items.length&&AC.input!==t&&!(t.closest&&t.closest("#mcAc"))) acHide(); if(C.rcSel&&!/^mc(To|Cc|Bcc)$/.test(t.id)) rcSelect(null); if(/^mc(To|Cc|Bcc)$/.test(t.id)&&!t.value) setTimeout(function(){ if(document.activeElement===t&&!t.value) acShow(t); },60); });
  h.addEventListener("change",function(e){
    var t=e.target;
    if(t.id==="mcFile"){ addFiles(t.files); t.value=""; }
    else if(t.id==="mcFrom"){ var b=$("mcBody"), ex=b.querySelector(".fsig"), sg=getSig(t.value);
      if(ex){ if(sg.on) ex.innerHTML="<br>"+sanitize(sg.html); else ex.remove(); }
      else if(sg.on&&$("mcSigOn").checked){ var tmp=document.createElement("div"); tmp.innerHTML=sigBlock(t.value); var q=b.querySelector(".qh"); if(q) b.insertBefore(tmp.firstChild,q); else b.appendChild(tmp.firstChild); }
      C.account=t.value; }
    else if(t.id==="mcSigOn"){ var b2=$("mcBody"), ex2=b2.querySelector(".fsig"), sg2=getSig(composeAcct());
      if(t.checked&&!ex2){ var tmp2=document.createElement("div"); tmp2.innerHTML=sigBlock(composeAcct()); var q2=b2.querySelector(".qh"); if(q2) b2.insertBefore(tmp2.firstChild,q2); else b2.appendChild(tmp2.firstChild); }
      else if(!t.checked&&ex2) ex2.remove();
      sg2.on=t.checked; setSig(sg2,composeAcct()); }
  });
  h.addEventListener("mousedown",function(e){
    var b=e.target.closest("[data-cmd]"); if(!b) return; e.preventDefault();
    var cmd=b.getAttribute("data-cmd"); $("mcBody").focus();
    if(cmd==="createLink"){ var s=window.getSelection(); C.linkRange=s.rangeCount?s.getRangeAt(0).cloneRange():null; $("mcLink").hidden=false; var u=$("mcLinkUrl"); u.value="https://"; setTimeout(function(){ u.focus(); u.select(); },10); return; }
    try{ document.execCommand(cmd,false,b.getAttribute("data-arg")||null); }catch(x){}
  });
  h.addEventListener("paste",function(e){
    if(e.target.closest&&e.target.closest("#mcBody")){
      var files=(e.clipboardData&&e.clipboardData.files)||[]; if(files.length){ e.preventDefault(); addFiles(files); return; }
      var htm=e.clipboardData&&e.clipboardData.getData("text/html");
      if(htm){ e.preventDefault(); var cl=pasteClean(htm); try{ if(cl!=null) document.execCommand("insertHTML",false,cl); else document.execCommand("insertText",false,e.clipboardData.getData("text/plain")||""); }catch(x){} }
      else { var tx=e.clipboardData&&e.clipboardData.getData("text/plain"); if(tx){ e.preventDefault(); try{ document.execCommand("insertText",false,tx); }catch(x){} } }
    }
  });
  var dragN=0;
  h.addEventListener("dragenter",function(e){ if(e.dataTransfer&&Array.prototype.indexOf.call(e.dataTransfer.types||[],"Files")>-1){ e.preventDefault(); dragN++; h.classList.add("dragover"); } });
  h.addEventListener("dragover",function(e){ if(h.classList.contains("dragover")) e.preventDefault(); });
  h.addEventListener("dragleave",function(){ dragN=Math.max(0,dragN-1); if(!dragN) h.classList.remove("dragover"); });
  h.addEventListener("drop",function(e){ if(!h.classList.contains("dragover")) return; e.preventDefault(); dragN=0; h.classList.remove("dragover"); addFiles(e.dataTransfer.files); });
}
F.action("mcclose",closeCompose);
F.action("mccc",function(){ document.querySelectorAll(".mccc").forEach(function(r){ r.hidden=false; }); var t=$("mcCcT"); if(t) t.remove(); $("mcCc").focus(); });
F.action("mcattach",function(){ $("mcFile").click(); });
F.action("mcattdel",function(i){ var a=C.atts.splice(+i,1)[0]; if(a&&a.thumb&&a.thumb.indexOf("blob:")===0){ try{ URL.revokeObjectURL(a.thumb); }catch(e){} } renderAtts(); });
F.action("mcdraft",function(){ saveDraft(false); });
F.action("mcsend",doSend);
F.action("mcdiscard",function(){ var d=data(); var go=function(){ deleteDraft(C.draftId); C.initial=sigNow(); hide(); F.toast("Verworfen"); };
  if(d.to||d.subject||dirty()||C.draftId) F.confirm("Diese Mail verwerfen?","Verwerfen",go,true); else go(); });
F.action("mcsigedit",function(){ var s=$("mcSig"); if(!s.hidden){ s.hidden=true; return; } $("mcSigBody").innerHTML=sanitize(getSig(composeAcct()).html); s.hidden=false; $("mcSigBody").focus(); });
F.action("mcsigx",function(){ $("mcSig").hidden=true; });
F.action("mcsigsave",function(){ var sg=getSig(composeAcct()); sg.html=sanitize($("mcSigBody").innerHTML); setSig(sg,composeAcct()); var ex=$("mcBody").querySelector(".fsig"); if(ex) ex.innerHTML="<br>"+sg.html; $("mcSig").hidden=true; F.toast("Signatur gespeichert"); if(!composeAcct()||composeAcct()===M.primaryAcct()) syncSig(true); });
F.action("mclinkok",function(){ var u=($("mcLinkUrl").value||"").trim(); $("mcLink").hidden=true; if(!u||/^\s*(javascript|data|vbscript):/i.test(u)||u==="https://") return; if(!/^[a-z]+:/i.test(u)) u="https://"+u;
  var b=$("mcBody"); b.focus(); if(C.linkRange){ var s=window.getSelection(); s.removeAllRanges(); s.addRange(C.linkRange); }
  try{ if(window.getSelection().isCollapsed) document.execCommand("insertHTML",false,'<a href="'+esc(u)+'">'+esc(u)+'</a>'); else document.execCommand("createLink",false,u); }catch(x){} });
F.action("mclinkx",function(){ $("mcLink").hidden=true; $("mcBody").focus(); });

/* Tastatur: vor dem Kern abfangen, damit Esc das Fenster mit Entwurf schließt (statt es zu verwerfen) */
window.addEventListener("keydown",function(e){
  if(!C.open||C.min) return;
  if(F.modalOpen()) return; // Bestätigung darüber: der Kern schließt sie
  if((e.metaKey||e.ctrlKey)&&e.key==="Enter"){ e.preventDefault(); e.stopPropagation(); doSend(); }
  else if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); if(!$("mcLink").hidden){ $("mcLink").hidden=true; return; } if(AC.items.length){ acHide(); return; } closeCompose(); }
  else if((e.metaKey||e.ctrlKey)&&(e.key==="s"||e.key==="S")){ e.preventDefault(); e.stopPropagation(); saveDraft(false); }
  else if((e.metaKey||e.ctrlKey)&&(e.key==="k"||e.key==="K")){ e.stopPropagation(); }
},true);
/* Klick daneben schließt nicht mehr (Simon 23.11.2026: Text markieren und mit gedrückter Maus über den Rand hinaus ziehen landete als Klick auf dem Hintergrund → Mail zu, im Entwurf). Schließen nur über X oder Esc. */
window.addEventListener("click",function(e){ if(C.open&&!C.min&&e.target===host()) e.stopPropagation(); },true);
window.addEventListener("pagehide",function(){ if(C.open) saveIfMeaningful(true); });

/* ---------- F.compose für alle Module: {title,to,cc,bcc,subject,text,html,inReplyTo,account,atts,after} ----------
   after: {kind,…} (JSON) → nach erfolgreichem Versand F.mailAfter[kind] (siehe runAfter); gesendet wird immer erst mit „Senden“ */
F.compose=function(pre){
  pre=pre||{};
  var body=pre.html!=null?sanitize(pre.html):"";
  openCompose(pre.title||"Neue Nachricht",pre.to||"",pre.subject||"",body,{lead:pre.text!=null&&pre.text!==""?pre.text:null,cc:pre.cc,bcc:pre.bcc,inReplyTo:pre.inReplyTo,account:pre.account,atts:pre.atts,source:pre.source||null,after:pre.after||null});
};
F.action("compose",function(){ F.compose({}); });

/* Verfassen (neues Cockpit-Design 03.12.2026): deckendes Fenster mit großem Radius, Felder als ruhige Flächen, Empfänger als Chips,
   Editor als weißes „Papier“ (so sieht es die Empfängerin), Senden als einzige gefüllte Hauptaktion */
F.css([
"#mcompose{z-index:65}",
"body.mc-open{overflow:hidden;overscroll-behavior:none}","html:has(body.mc-open){overflow:hidden;overscroll-behavior:none}","#mcompose{overscroll-behavior:contain;touch-action:pan-x pan-y}",
/* Beim Schreiben keine Unschärfe/Brechung hinter dem Fenster: jede Eingabe ließ die Grafik den ganzen Hintergrund neu filtern – das Cockpit fror ein (Simon 26.11.2026) */
"body.mc-open #mcompose,body.mc-open *:not(#mcompose *){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}",
"body.mc-open #mcompose{background:rgba(5,7,12,.62)}",
".mcd{width:min(880px,100%);position:relative;gap:12px}",
"#mcompose .mcd{border:0;border-radius:24px;box-shadow:0 0 0 1px var(--line),var(--shadow-pop)}",
".mchead{display:flex;align-items:center;gap:10px;min-width:0}",
".mctt{flex:1;min-width:0;display:flex;align-items:baseline;gap:10px}",
".mchead h2{font-size:18px;font-weight:750;letter-spacing:-.01em;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
".mcgrip,.mcsum{display:none}",
/* Desktop: Verkleinern auch hier (Leiste unten rechts) – kurz etwas im Cockpit nachschauen, die Mail bleibt offen */
".mchead .mcminb{color:var(--ink-3)}.mchead .mcminb svg{width:18px;height:18px}",
/* Verkleinert: Leiste unten (Handy über der Reiterleiste) – antippen öffnet die Mail wieder */
".mcmini{position:fixed;z-index:64;left:12px;right:12px;bottom:calc(72px + env(safe-area-inset-bottom,0px));max-width:520px;margin:0 auto;display:flex;align-items:center;gap:4px;padding:6px 6px 6px 8px;border-radius:18px;background:var(--panel-solid,var(--panel));box-shadow:0 0 0 1px var(--line),var(--shadow-pop,0 10px 30px rgba(0,0,0,.25))}",   /* bewusst ohne Einblend-Animation: im Ruhemodus (.fsc-idle) pausiert sie und die Leiste bliebe unsichtbar */
"@media (min-width:901px){.mcmini{bottom:20px;right:20px;left:auto;width:380px}}",
".mcm-o{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0;background:none;color:var(--ink);font:inherit;text-align:left;padding:4px;min-height:48px;border-radius:12px}",
".mcm-i{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--glow-soft);color:var(--glow-ink)}.mcm-i svg{width:20px;height:20px}",
".mcm-t{min-width:0;display:grid;line-height:1.25}.mcm-t b,.mcm-t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mcm-t b{font-size:15px}.mcm-t span{font-size:12.5px;color:var(--ink-3)}",
".mcm-x{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:var(--sunk);color:var(--ink-2);display:grid;place-items:center}.mcm-x svg{width:18px;height:18px}",
"body.mc-min .mfabx,body.mc-min .mfab{transform:translateY(-66px)}",
"@media (max-width:900px){body.mc-min .toast{bottom:calc(152px + env(safe-area-inset-bottom,0px))}}",
"#mcSaved{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;color:var(--ink-3);white-space:nowrap}#mcSaved svg{width:13px;height:13px;flex:none;color:var(--ok)}",
"#mcSaved.on{animation:mcsv 1.6s ease-out}@keyframes mcsv{0%{color:var(--ok)}100%{color:var(--ink-3)}}",
".mcsend-top{display:none}",
".mcd .btn svg{width:16px;height:16px}",
".mcfields{display:grid;gap:8px}",
".mcf{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:8px;align-items:center}",
".mcf>label{font-size:13px;color:var(--ink-3);font-weight:700}",
".mcf>.mcin,.mcf>select,.mcf>#mcSubj{grid-column:2/3}",
".mcf>#mcSubj,.mcf>select{grid-column:2/4}",
".mcf .link{white-space:nowrap;font-weight:700}",
".mcin{position:relative;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:4px 6px;min-height:42px;border:1px solid transparent;border-radius:12px;background:var(--sunk);cursor:text;transition:background .15s,box-shadow .15s,border-color .15s}",
".mcin:focus-within{background:var(--panel-solid,var(--panel));border-color:var(--glow);box-shadow:0 0 0 3px var(--glow-soft)}",
".mcin .mcchips{display:contents}",
".mcin input.f{flex:1 1 140px;width:auto;min-width:120px;min-height:30px;padding:4px;border:0!important;background:none!important;box-shadow:none!important;border-radius:6px}",
".mcchip{display:inline-flex;align-items:center;gap:6px;max-width:100%;min-height:30px;padding:3px 2px 3px 3px;border-radius:99px;background:var(--panel-solid,var(--panel));box-shadow:0 0 0 1px var(--line);color:var(--ink);font-size:13.5px;font-weight:650;cursor:default;user-select:none;-webkit-user-select:none;transition:background .15s,box-shadow .15s,color .15s}",
".mcchip-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}",
".mcchip.sel{background:var(--glow);color:#fff;box-shadow:0 0 0 1px var(--glow)}.mcchip.sel .mcav{background:rgba(255,255,255,.25)!important;color:#fff!important}",
".mcav{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:10.5px;font-weight:800;letter-spacing:-.02em;line-height:1}",
".mcav.bad{background:var(--bad);color:#fff}",
".mcchip button{border:0;background:none;color:inherit;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;flex:none;opacity:.7;padding:0}",
".mcchip button:hover{opacity:1;background:var(--hover,var(--sunk))}.mcchip svg{width:12px;height:12px}",
".mcchip.bad{background:var(--bad-soft);color:var(--bad);box-shadow:0 0 0 1px var(--bad)}",
".mced-wrap{display:grid;border:1px solid transparent;border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 0 0 1px var(--line)}",
".mced-wrap:focus-within{border-color:var(--glow);box-shadow:0 0 0 3px var(--glow-soft)}",
".mctb{display:flex;flex-wrap:wrap;gap:2px;padding:6px;background:var(--panel-solid,var(--sunk));border-bottom:1px solid var(--line)}",
".mctb button{border:0;background:none;border-radius:10px;padding:4px 10px;min-height:34px;font-size:13px;font-weight:600;color:var(--ink-2);white-space:nowrap;display:inline-flex;align-items:center;gap:6px;transition:background .12s,color .12s}",
".mctb button svg{width:17px;height:17px;flex:none}.mctb .tg{font-size:15px;font-family:Georgia,serif;min-width:12px;text-align:center}",
".mctb button.on{background:var(--glow-soft);color:var(--glow-ink)}",
/* Formatleiste dezent: nur Symbole (Bezeichnung als Tooltip) */
".mctb{gap:1px;padding:5px 6px}.mctb .tl{display:none}.mctb button{width:34px;padding:0;justify-content:center;color:var(--ink-3)}",
".mctb button:hover{background:var(--sunk);color:var(--ink)}",
".mctb .tsep{width:1px;background:var(--line);margin:4px 4px;flex:none}",
".mclink{display:flex;gap:6px;padding:8px;background:var(--panel-solid,var(--sunk));border-bottom:1px solid var(--line)}",
".mced{min-height:260px;max-height:48vh;overflow-y:auto;padding:16px 18px;background:#fff;color:#1b2420;outline:none;overflow-wrap:anywhere;font-size:14.5px;line-height:1.55}",
".mced{overflow-x:auto}",
".mced.small{min-height:110px;border:1px solid var(--line);border-radius:12px}",
".mced.small:focus{border-color:var(--glow)}",
".mced blockquote{margin:6px 0 6px 4px;padding-left:10px;border-left:3px solid #dcdfd8;color:#56605a}",
".mced img{max-width:100%;height:auto}",
".mced table{width:auto;font-size:inherit}",
".mced td,.mced th{padding:revert;border-bottom:0;vertical-align:revert}",
".mced a{color:#2c6e8f}",
".mced .qh{color:#56605a;font-size:13px}",
".mcsig{border:0;border-radius:18px;padding:12px;display:grid;gap:8px;background:var(--sunk)}",
".mcd .foot .mcsend-bot{min-height:42px;padding:0 20px;font-size:14px}",
".mcsend-bot .kbd{background:transparent;border-color:currentColor;color:inherit;opacity:.55;margin-left:2px}",
".mcdrop{display:none}",
"#mcompose.dragover .mcdrop{display:grid;place-items:center;position:absolute;inset:8px;border:2px dashed var(--glow);border-radius:20px;background:color-mix(in srgb,var(--panel-solid,var(--panel)) 82%,transparent);color:var(--glow-ink);z-index:5;pointer-events:none}",
".mcdrop>span{display:grid;justify-items:center;gap:6px;text-align:center}.mcdrop svg{width:34px;height:34px;color:var(--glow)}.mcdrop b{font-size:18px;font-weight:800}.mcdrop small{font-size:12.5px;color:var(--ink-3)}",
".mcac{position:absolute;z-index:6;background:var(--panel-solid,var(--panel));border:0;border-radius:16px;box-shadow:0 0 0 1px var(--line),var(--shadow-pop);padding:5px;display:grid;gap:1px;max-width:calc(100% - 16px);max-height:min(340px,50vh);overflow-y:auto;transition:opacity .14s,transform .16s cubic-bezier(.2,.8,.2,1)}",
".mcac[hidden]{display:none}",
".mcac button{display:flex;align-items:center;gap:10px;border:0;background:none;text-align:left;padding:6px 10px;min-height:46px;border-radius:11px;color:var(--ink);min-width:0;cursor:pointer}",
".mcac .mcav{width:30px;height:30px;font-size:11.5px}",
".mcac-t{display:grid;min-width:0;line-height:1.3}.mcac-t b,.mcac-t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mcac-t b{font-size:14px;font-weight:650}.mcac-t span{font-size:12.5px;color:var(--ink-3)}",
".mcac mark{background:none;color:var(--glow-ink);font-weight:800;padding:0}",
".mcac button[aria-selected=true]{background:var(--sunk)}",
".mcac-h{padding:6px 10px 2px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}",
".mcac-f{padding:6px 10px 3px;font-size:11.5px;color:var(--ink-3);border-top:1px solid var(--line);margin-top:3px}.mcac-f kbd{font:inherit;font-size:10.5px;padding:0 4px;border-radius:4px;box-shadow:0 0 0 1px var(--line);margin-right:2px}",
/* Anhänge als Kacheln */
"#mcAtts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#mcAtts:empty{display:none}",
".mcat{position:relative;display:flex;align-items:center;gap:10px;min-width:0;max-width:260px;padding:6px 6px 6px 6px;border-radius:14px;background:var(--panel-solid,var(--panel));box-shadow:0 0 0 1px var(--line);transition:box-shadow .15s,opacity .2s}",
".mcat:hover{box-shadow:0 0 0 1px var(--line-2,var(--line)),0 4px 14px rgba(0,0,0,.12)}",
".mcat-p{position:relative;flex:none;width:44px;height:44px;border-radius:10px;display:grid;place-items:center;overflow:hidden}",
".mcat-p b{font-size:10.5px;font-weight:800;letter-spacing:.04em}",
".mcat-p i{position:absolute;inset:0;background-size:cover;background-position:center}",
".mcat-t{display:grid;min-width:0;line-height:1.3}.mcat-t .nm{font-size:13px;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mcat-t .sz{font-size:12px;color:var(--ink-3)}",
".mcat>button{flex:none;width:28px;height:28px;border:0;border-radius:50%;background:none;color:var(--ink-3);display:grid;place-items:center;padding:0;cursor:pointer}.mcat>button:hover{background:var(--sunk);color:var(--ink)}.mcat>button svg{width:13px;height:13px}",
".mcat.ld{opacity:.7}.mcat.ld .mcat-p:after{content:'';position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--glow);animation:mcld 1s ease-in-out infinite;transform-origin:left}",
"@keyframes mcld{0%{transform:scaleX(.1)}50%{transform:scaleX(.8)}100%{transform:scaleX(.1)}}",
".mcat.bad{box-shadow:0 0 0 1px var(--bad)}.mcat.bad .sz{color:var(--bad)}",
".mcat-sum{font-size:12px;color:var(--ink-3);padding:0 4px}",
/* Verlauf eingeklappt – bleibt im Text und wird mitgesendet */
"#mcBody.qcol .qh,#mcBody.qcol .qh~*{display:none!important}",
".mcqt{display:flex;align-items:center;gap:8px;width:calc(100% - 24px);margin:0 12px 12px;padding:7px 10px;border:0;border-radius:10px;background:#f2f3f5;color:#56605a;font:inherit;font-size:13px;text-align:left;cursor:pointer;min-height:36px}",
".mcqt[hidden]{display:none}.mcqt:hover{background:#e8eaee;color:#1b2420}",
".mcqt-d{display:grid;place-items:center;width:26px;height:18px;border-radius:99px;background:#e1e4e8;flex:none}.mcqt-d svg{width:16px;height:16px}",
".mcqt-t{font-weight:650;flex:none}.mcqt-w{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#8a938d}",
".mcqt[aria-expanded=true] .mcqt-w{display:none}",
/* Signatur als Schalter */
".mcsigt{gap:8px!important;cursor:pointer;color:var(--ink-2)}",
"#mcSigOn{-webkit-appearance:none;appearance:none;position:relative;flex:none;width:32px;height:20px;margin:0;border-radius:99px;background:var(--line-2,var(--line));cursor:pointer;transition:background .18s}",
"#mcSigOn:before{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .18s cubic-bezier(.2,.8,.2,1)}",
"#mcSigOn:checked{background:var(--glow)}#mcSigOn:checked:before{transform:translateX(12px)}",
"#mcSigOn:focus-visible{outline:2px solid var(--glow);outline-offset:2px}",
/* Übergänge: nur Transitions + @starting-style – der Ruhemodus (.fsc-idle) hält nur Animationen an, der Endzustand stimmt also immer */
"#mcompose .mcd{transition:opacity .18s ease,transform .24s cubic-bezier(.2,.8,.2,1)}",
"#mcompose{transition:background-color .2s}",
"@starting-style{#mcompose .mcd{opacity:0;transform:translateY(14px) scale(.985)}body.mc-open #mcompose{background-color:rgba(5,7,12,0)}.mcmini{opacity:0;transform:translateY(16px)}.mcac{opacity:0;transform:translateY(-4px)}}",
".mcmini{transition:transform .2s cubic-bezier(.2,.8,.2,1),opacity .18s}",
"#mcompose.mc-out .mcd{opacity:0;transform:translateY(-18px) scale(.97);transition:opacity .18s ease-in,transform .2s ease-in;pointer-events:none}",
"#mcompose.mc-out{background-color:rgba(5,7,12,0)!important;transition:background-color .2s}",
"[data-act=mcsend].sending{opacity:.75;pointer-events:none}",
".att.bad{border-color:var(--bad);color:var(--bad)}",
"@media (max-width:900px){",
/* Handy (Simon 14.11.2026): Vollbild wie eine Mail-App – Felder als Zeilen mit Haarlinien, Text randlos, Formatleiste mit Symbolen direkt über der Tastatur */
"  #mcompose{padding:0;place-items:stretch;align-items:stretch;inset:0 0 auto 0;height:100dvh}",
"  #mcompose .mcd{width:100%;max-width:none;max-height:none;height:100%;border-radius:0;border:0;padding:0;gap:0;display:flex;flex-direction:column;overflow:hidden;animation:none;background:var(--panel-solid,var(--panel))}",
"  #mcompose .mcd:before{display:none}",
"  #mcompose .mcd>*{flex:none}",
"  .mcgrip{display:block;flex:none;width:100%;height:calc(18px + env(safe-area-inset-top,0px));padding:env(safe-area-inset-top,0px) 0 0;border:0;background:none;touch-action:none;cursor:grab}",
"  .mcgrip span{display:block;width:40px;height:5px;border-radius:99px;background:var(--line-2,var(--line));margin:6px auto 0}",
"  .mchead{padding:2px 12px 8px;gap:8px;border-bottom:1px solid var(--line);touch-action:none}",
"  .mchead .mcx,.mchead .mcminb{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:50%;background:var(--sunk);border:0;padding:0}",
"  .mchead .mcminb svg{width:22px;height:22px}",
"  .mctt{flex-direction:column;align-items:flex-start;gap:0}",
"  .mchead h2{font-size:17px;font-weight:700;max-width:100%}",
"  #mcSaved{display:block;font-size:11.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis}#mcSaved:empty{display:none}",
"  .mcsend-top{display:inline-flex;min-height:40px;padding:0 16px;border-radius:99px;font-size:15px;font-weight:700}",
"  .mcfields{gap:0;padding:0 16px}",
"  .mcf{grid-template-columns:54px minmax(0,1fr) auto;gap:6px;min-height:50px;border-bottom:1px solid var(--line)}",
"  .mcf>label{font-weight:500;color:var(--ink-3);font-size:14.5px}",
"  .mcin,.mcf>select.f,.mcf>#mcSubj{border:0!important;background:none!important;box-shadow:none!important;padding-left:0;min-height:46px;font-size:16px}",
"  .mcin input.f{font-size:16px}",
"  .mcchip{min-height:34px;font-size:15px}.mcchip button{width:30px;height:30px}.mcchip .mcav{width:26px;height:26px;font-size:11px}",
"  .mcac{left:8px!important;width:calc(100% - 16px)!important;max-width:none;border-radius:18px}.mcac button{min-height:52px}.mcac .mcav{width:34px;height:34px;font-size:12.5px}.mcac-t b{font-size:15.5px}.mcac-t span{font-size:13px}",
"  #mcAtts{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:10px 16px 2px}#mcAtts::-webkit-scrollbar{display:none}.mcat{flex:none;max-width:72vw}.mcat-sum{flex:none}",
"  .mcqt{flex:none;width:calc(100% - 32px);margin:0 16px 10px;min-height:40px;font-size:14px}",
"  #mcompose .mcd{transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s}",
"  @starting-style{#mcompose .mcd{opacity:1;transform:translateY(40%)}}",
"  #mcompose.mc-out .mcd{transform:translateY(-8%);opacity:0}",
"  .mced-wrap{flex:1 1 auto!important;min-height:0;display:flex;flex-direction:column;border:0;border-radius:0;box-shadow:none!important;background:#fff}",
"  .mced{flex:1 1 auto;min-height:0;max-height:none;padding:16px;font-size:16px;line-height:1.55;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}",
"  .mctb{order:3;flex:none;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;gap:4px;padding:6px 10px;min-height:52px;align-items:center;border-top:1px solid var(--line);border-bottom:0;background:var(--panel-solid,var(--sunk))}",
"  .mctb::-webkit-scrollbar{display:none}",
"  .mctb button{flex:none;width:44px;height:40px;min-height:40px;padding:0;justify-content:center;border-radius:10px;color:var(--ink)}",
"  .mctb button:active,.mctb button.on{background:var(--sel,var(--sunk))}",
"  .mctb button svg{width:21px;height:21px}.mctb .tg{font-size:18px}.mctb .tl{display:none}",
"  .mctb .tsep{height:24px;align-self:center;margin:0 2px}",
"  .mclink{order:2;border-top:1px solid var(--line);border-bottom:0}.mclink .f{font-size:16px}",

"  #mcErr:empty{display:none}#mcErr{padding:8px 16px}",
"  .mcsig{margin:8px 12px}",
"  #mcompose .foot{display:flex;flex-wrap:nowrap;justify-content:space-between;gap:8px;padding:8px 12px calc(8px + env(safe-area-inset-bottom,0px));margin:0;border-top:1px solid var(--line);background:var(--panel-solid,var(--panel))}",
"  #mcompose .foot>.row{flex-wrap:nowrap;gap:8px;align-items:center}",
"  #mcompose .foot .btn{min-height:42px;border-radius:99px;padding:0 14px}",
"  #mcompose .foot .btn.icon{flex:none;width:42px;padding:0;justify-content:center}",
"  .mcd .foot .mcsend-bot{display:none}",
"  #mcompose .foot [data-act=mcattach]{font-size:0;width:42px;padding:0;justify-content:center;flex:none}#mcompose .foot [data-act=mcattach] svg{width:19px;height:19px}",
"  #mcompose .foot label.small{font-size:14px}",
"  .mctb{gap:2px;padding:6px 8px}.mctb button{width:38px}",
/* Tastatur offen: Fußleiste weg, damit Text und Formatleiste Platz haben */
"  #mcompose.kb .foot,#mcompose.kb #mcAtts{display:none}",
/* … und beim Schreiben im Text: Griff weg, Empfänger/Betreff nur als eine Kurzzeile – der Text bekommt den Platz und scrollt für sich */
"  #mcompose.kb .mcgrip{height:calc(6px + env(safe-area-inset-top,0px))}#mcompose.kb .mcgrip span{display:none}",
"  #mcompose.kbs .mcfields{flex:0 1 auto;min-height:0;overflow:auto;align-content:start}#mcompose.kbs:not(.bf) .mced-wrap{min-height:96px}",
"  #mcompose.kb.bf .mcfields{display:none}",
"  #mcompose.kb.bf .mcsum{display:flex;align-items:center;gap:8px;flex:none;width:100%;min-height:40px;padding:0 16px;border:0;border-bottom:1px solid var(--line);background:var(--panel-solid,var(--panel));color:var(--ink-3);font:inherit;font-size:14px;text-align:left}",
/* sehr wenig Höhe (Duo zugeklappt): Empfänger und Betreff stehen statt „Antworten“ in der Kopfzeile, die Zeile darunter entfällt */
"  #mcompose.kbs.bf .mchead{padding:0 12px 6px}#mcompose.kbs.bf .mctt{visibility:hidden}#mcompose.kbs.bf :is(.mchead .mcx,.mcqt){display:none}",
"  #mcompose.kbs.bf .mcsum{position:absolute;z-index:2;left:58px;right:140px;top:calc(6px + env(safe-area-inset-top,0px));width:auto;min-height:40px;padding:0;border:0;background:none}",
"  #mcompose.kbs.bf .mctb{min-height:46px;padding-block:3px}#mcompose.kbs.bf .mced{padding:12px 16px}",
"  .mcsum-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mcsum-t b{color:var(--ink);font-weight:600}.mcsum svg{width:18px;height:18px;flex:none}",
"}",
"@media (prefers-reduced-motion:reduce){.mcin,.mctb button,#mcompose,#mcompose .mcd,.mcmini,.mcac,.mcat,.mcchip,#mcSigOn,#mcSigOn:before{transition:none!important}#mcSaved.on,.mcat.ld .mcat-p:after{animation:none}}"
].join("\n"));
/* iPhone Duo aufgeklappt (Simon 28.12.2026): mit offener Tastatur bleiben Kopf (Empfänger · Betreff, Senden), Formatleiste und Text – vorher waren vom Text nur zwei Zeilen zu sehen */
var K="#mcompose#mcompose.kb ";
F.duoCss("#mcompose .kbd,#mcompose .mcac-f{display:none}#mcompose .mctb button{min-width:42px;height:42px}#mcompose .mcat>button{width:40px;height:40px}#mcompose .foot .btn{min-height:42px}#mcompose .foot .link{min-height:40px}"+
  "#mcompose#mcompose.kb{padding:4px 10px;align-items:stretch;place-items:stretch}"+K+".mcd{display:flex;flex-direction:column;gap:0;height:100%;max-height:none;width:100%;max-width:none;padding:0;overflow:hidden}"+K+".mcd>*{flex:none}"+
  K+".mchead{padding:5px 12px 5px 16px;margin:0;gap:8px;min-height:50px}"+K+".mchead .btn{min-height:40px;height:40px}"+K+".mcsend-top{display:inline-flex}"+K+":is(.foot,#mcAtts,.mcsig,.mcgrip){display:none}"+
  K+".mcfields{flex:0 1 auto;align-content:start;overflow:auto;min-height:0;gap:4px;padding:0 18px 6px}"+K+".mcf{min-height:0}"+K+".mced-wrap{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;border-radius:0;margin:0}"+K+".mced{flex:1 1 auto;min-height:60px;max-height:none;padding:10px 18px}"+K+".mctb{flex:none;padding:3px 10px}"+
  "#mcompose#mcompose.kb:not(.bf) .mced-wrap{flex:1 1 120px;min-height:120px}#mcompose#mcompose.kb.bf :is(.mcfields,.mcqt){display:none}#mcompose#mcompose.kb.bf .mctt{visibility:hidden}#mcompose#mcompose.kb.bf .mcsum{display:flex;align-items:center;gap:8px;position:absolute;z-index:2;left:76px;right:220px;top:9px;min-height:40px;padding:0;border:0;background:none;color:var(--ink-3);font:inherit;font-size:14px;text-align:left}"+
  "#mcompose .mcsum-t{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mcompose .mcsum-t b{color:var(--ink)}#mcompose .mcsum svg{width:18px;height:18px;flex:none}");
})();
