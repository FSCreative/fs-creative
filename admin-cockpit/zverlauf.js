/* Postfach „Kunden-Verlauf“ (Simon 14.12.2026: Variante B gewählt).
   Links Gespräche je Kunde (Adresse), Mitte der Verlauf wie im Chat (Mails + Druckaufträge), rechts Kunde, Druckaufträge, Geld, Aufträge.
   Hängt sich an die Postfach-Ansicht (post.js) und nutzt deren Daten/Aktionen über FSC.M; „Klassisch“ zeigt die bisherige Ansicht.
   Lädt alphabetisch nach post*.js, vor zz-*.js. */
(function(){
"use strict";
var F=window.FSC; if(!F||!F.M) return;
var M=F.M, UI=F.UI, esc=F.esc;
var LSK="fsc_mview";
/* Simon 15.12.2026: „nicht schön zum Arbeiten – wir bleiben beim Klassischen“ → Verlauf aus; die Kundenakte steckt jetzt als Karte oben in der Mailvorschau (M.custHead) */
function mode(){ return "klassisch"; }
UI.vfilt=UI.vfilt||"offen"; UI.vq=UI.vq||""; UI.vdraft=UI.vdraft||"";

/* ---------- Hilfen ---------- */
var AUTO=/(^|[._+-])(no-?reply|do-?not-?reply|donotreply|mailer-daemon|postmaster|bounces?|newsletters?|news|notifications?|notification|info-?mail|service|support|billing|rechnung|invoice|mailing|marketing|team|hello)([._+-]|@)|@(.*\.)?(print\.com|google\.com|facebook(mail)?\.com|instagram\.com|linkedin\.com|paypal\.[a-z.]+|mollie\.com|amazon\.[a-z.]+|stripe\.com|apple\.com|microsoft\.com|canva\.com|railway\.app|github\.com|sevdesk\.[a-z.]+|printful\.com|shopify\.com|tiktok\.com|zernio\.[a-z.]+|flyeralarm\.[a-z.]+|gls-[a-z]+\.[a-z.]+|gls-group\.[a-z.]+|hermes[a-z-]*\.[a-z.]+|dpd\.[a-z.]+|post\.at|saxoprint\.[a-z.]+|druck\.at)$/i;
var AUTO_SUBJ=/(automatische antwort|out of office|abwesenheitsnotiz|auto-?reply|ihr beleg zur bestellung|ticket \(\d+\))/i;
function addr(s){ return (String(s||"").toLowerCase().match(/[^\s<>,;"]+@[^\s<>,;"]+/)||[""])[0]; }
function own(a){ if(!a) return true; var my=M.myAddrs?M.myAddrs():{}; if(my[a]) return true; var d=a.split("@")[1]||""; return Object.keys(my).some(function(x){ return x.split("@")[1]===d&&!/^(gmail|gmx|outlook|hotmail|icloud|yahoo|web|aon)\./i.test(d); }); }
function partner(m){
  if(M.isSent(m)){ var l=(m.toList||[]).map(function(x){ return addr(x&&x.address); }).concat([addr(m.to)]); for(var i=0;i<l.length;i++) if(l[i]&&!own(l[i])) return l[i]; return ""; }
  var f=addr(m.from); if(f&&!own(f)) return f; var r=addr(m.replyTo); return r&&!own(r)?r:"";   /* Formular-Mails: Kunde steht in „Antwort an“ */
}
/* Automatische Mails an Druckshop-/kochdu-Kunden und Systemmeldungen der eigenen Seiten (Blitzdings-Buchung, Druckshop-Bestellung)
   erscheinen im Verlauf nicht (Simon 14.12.2026: „will ich nicht sehen“). Antworten (Re:/In-Reply-To) und Zahlungserinnerungen bleiben. */
var AUTO_OUT=/(Deine Drucksachen sind unterwegs|Wie gefallen dir deine Drucksachen|Rechnung zu deiner Druckbestellung|Bestellbestätigung|Weihnachten mit deinem Design|dein Code für den FS Creative Druckshop|Willkommen beim .*Newsletter|Dein Warenkorb .*wartet|Hast du was vergessen|Wie war dein Essen|Bitte neue Druckdaten hochladen|Druckshop: neue Bestellung|Deine Bestellung|Dein Gutschein|Bewerte|Jetzt bewerten|Newsletter|Vergiss mich nicht|dein Warenkorb|Neue Nachricht zu|Dein Tisch|Deine Reservierung|Deine Buchung|Buchungsbestätigung|Lieferung|Abholung)/i;
function sysMail(m){
  if(M.isSent(m)) return !m.inReplyTo&&!/^\s*(re|aw|wg|fw|fwd)\s*:/i.test(m.subject||"")&&AUTO_OUT.test(m.subject||"");
  var f=addr(m.from); return !!f&&own(f)&&!m.inReplyTo;   /* von der eigenen Seite verschickt (Formular, Buchung, Bestellung) */
}
function pname(m,a){ var n=M.isSent(m)?(m.toName||""):(addr(m.from)===a?(m.fromName||""):""); n=String(n||"").replace(/["']/g,"").trim(); return n&&n.indexOf("@")<0?n:""; }
function nice(a){ return String(a||"").split("@")[0].replace(/[0-9]+/g," ").replace(/[._+-]+/g," ").trim().replace(/\b\w/g,function(c){ return c.toUpperCase(); })||a; }
function ts(m){ var t=Date.parse(m&&m.date); return isNaN(t)?0:t; }
function txtOf(m){
  var t=m.lite?"":(m.bodyHtml&&M.htmlToText?M.htmlToText(m.body||""):String(m.body||""));
  if(!t) t=String(m.preview||"");
  t=t.replace(/\r/g,"");
  /* Zitate/alte Verläufe abschneiden */
  var cut=t.search(/\n\s*(>|-{2,}\s*(Original|Ursprüngliche)|Am .{4,80}(schrieb|wrote)|On .{4,80}wrote|Von:\s.+\n\s*(Gesendet|Datum|An):|From:\s.+\n\s*(Sent|Date|To):|_{8,})/i);
  if(cut>40) t=t.slice(0,cut);
  /* Signaturen: Standard-Trenner „-- “ und die eigene Signatur bei gesendeten Mails (Gruß bleibt stehen) */
  t=t.replace(/\n-- ?\n[\s\S]*$/,"");
  if(M.isSent(m)) t=t.replace(/\n\s*Simon Felder\s*\n\s*FS Creative[\s\S]*$/i,"\nSimon");
  t=t.replace(/[ \t ]+/g," ").replace(/\n{3,}/g,"\n\n").trim();
  return t;
}
function dayLbl(t){ var d=new Date(t), n=new Date(); n.setHours(0,0,0,0); var x=new Date(d); x.setHours(0,0,0,0); var df=Math.round((n-x)/864e5);
  return df===0?"Heute":df===1?"Gestern":d.toLocaleDateString("de-AT",{weekday:"long",day:"numeric",month:"long",year:d.getFullYear()===n.getFullYear()?undefined:"numeric"}); }
function hm(t){ return new Date(t).toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}); }
function ic(n){ return M.ic?M.ic(n):""; }

/* ---------- Erledigt: alles vor November 2026 (Simon 14.12.2026) und von Hand markierte Gespräche (bis eine neue Mail kommt) ---------- */
var DONE_BEFORE=Date.parse("2026-11-01T00:00:00+01:00"), DKEY="fsc_vdone";
function doneMap(){ var o=F.ls(DKEY); return o&&typeof o==="object"?o:{}; }
/* ---------- Gespräche ---------- */
var CV={v:-1,list:[],by:{}};
function convs(){
  var S=M.store; if(CV.v===S.ver&&CV.n===S.messages.length) return CV;
  var by={}, list=[];
  S.messages.forEach(function(m){
    if(!m||m.local||m.outbox||m.draftLocal||M.isTrashed(m)||M.isSpam(m)||M.isDraftBox(m)||sysMail(m)) return;
    var a=partner(m); if(!a) return;
    var c=by[a]; if(!c){ c=by[a]={key:a,msgs:[],name:"",seen:{}}; list.push(c); }
    var k=(m.messageId||"")+"|"+(m.subject||"")+"|"+(m.date||"");   /* gleiche Mail in mehreren Ordnern (Gmail „Wichtig“ usw.) nur einmal */
    if(c.seen[k]){ var o=c.seen[k]; if((o.folder||"")!=="INBOX"&&(m.folder||"INBOX")==="INBOX"){ c.msgs[c.msgs.indexOf(o)]=m; c.seen[k]=m; } return; }
    c.seen[k]=m; c.msgs.push(m);
    if(!c.name){ var n=pname(m,a); if(n) c.name=n; }
  });
  list.forEach(function(c){
    c.msgs.sort(function(x,y){ return ts(x)-ts(y); });
    var last=c.msgs[c.msgs.length-1], lin=null;
    for(var i=c.msgs.length-1;i>=0;i--) if(!M.isSent(c.msgs[i])){ lin=c.msgs[i]; break; }
    c.last=last; c.lastIn=lin; c.at=ts(last); c.mine=M.isSent(last);
    c.unread=c.msgs.filter(function(m){ return !M.isSent(m)&&!m.read; }).length;
    var rs=lin&&M.replyState?M.replyState(lin):null;
    c.answered=c.mine||!!(rs&&rs.ans);
    var ins=c.msgs.filter(function(m){ return !M.isSent(m); });
    c.auto=AUTO.test(c.key)||(ins.length>0&&ins.every(function(m){ return AUTO_SUBJ.test(m.subject||""); }));
    c.name=c.name||nice(c.key);
    var dn=doneMap()[c.key];
    c.done=!c.auto&&(c.at<DONE_BEFORE||(!!dn&&!c.msgs.some(function(m){ return !M.isSent(m)&&ts(m)>dn; })));
    c.state=c.auto?"auto":c.done?"erledigt":(!c.answered?"offen":"wartet");
    delete c.seen;
  });
  list.sort(function(a,b){ return b.at-a.at; });
  CV={v:S.ver,n:S.messages.length,list:list,by:by};
  return CV;
}
function filtered(){
  var C=convs().list, q=String(UI.vq||"").toLowerCase().trim(), f=UI.vfilt;
  return C.filter(function(c){
    if(q) return (c.name+" "+c.key+" "+c.msgs.map(function(m){ return m.subject||""; }).join(" ")).toLowerCase().indexOf(q)>-1;
    if(f==="alle") return true;
    if(f==="auto") return c.auto;
    if(c.auto) return false;
    if(f==="offen") return c.state==="offen"||c.state==="wartet"||c.key===UI.vsel;   /* Simon 15.12.2026: bis „Erledigen“ bleibt alles unter Offen (auch beantwortet) */
    if(f==="wartet") return c.state==="wartet"||c.key===UI.vsel;   /* geöffnetes Gespräch nach dem Senden nicht verlieren */
    if(f==="erledigt") return c.state==="erledigt";
    return true;
  });
}

/* ---------- Druckaufträge (eigener, seltener Abruf) ---------- */
var PS={at:0,busy:false,orders:[]};
function prWarm(){ if(PS.busy||Date.now()-PS.at<180000) return; PS.busy=true;
  F.api("/admin/api/print/state").then(function(j){ PS.busy=false; PS.at=Date.now(); PS.orders=(j&&j.orders)||[]; if(F.current==="post") F.render(); }).catch(function(){ PS.busy=false; PS.at=Date.now(); }); }
function ordersOf(a){ return PS.orders.filter(function(o){ return String(o.email||"").toLowerCase().trim()===a; }).sort(function(x,y){ return String(y.createdAt||"").localeCompare(String(x.createdAt||"")); }); }
var PST={paid:"bezahlt",ordered:"bestellt",in_production:"in Produktion",shipped:"versendet",delivered:"zugestellt",rejected:"storniert",review:"in Prüfung",pending:"offen",open:"offen",problem:"Problem",cancelled:"storniert",done:"erledigt"};
function pStat(o){ return o.statusText||PST[o.status]||o.status||""; }
function pTone(o){ return /rejected|cancel|problem/.test(o.status)?"bad":/shipped|delivered|done/.test(o.status)?"ok":/review|pending|open/.test(o.status)?"warn":"info"; }

/* ---------- Inhalte nachladen (nur für das offene Gespräch) ---------- */
var LOADQ=0;
function loadBodies(c){
  var need=c.msgs.slice(-12).filter(function(m){ return m.lite&&!m._loading&&!m._err&&m.uid!=null; });
  need.slice(0,Math.max(0,3-LOADQ)).forEach(function(m){ m._loading=true; LOADQ++;
    F.api("/admin/api/mail-message?account="+encodeURIComponent(M.accOf(m))+"&folder="+encodeURIComponent(m.folder||"INBOX")+"&uid="+encodeURIComponent(m.uid)).then(function(j){
      LOADQ--; if(j&&j.ok&&j.message){ var keep={read:m.read,starred:m.starred}; Object.assign(m,j.message,keep); m.lite=false; } else m._err=(j&&j.error)||"nicht geladen";
      m._loading=false; if(F.current==="post") F.render(); }).catch(function(){ LOADQ--; m._loading=false; m._err="nicht geladen"; }); });
}

/* ---------- Darstellung ---------- */
function stPill(c){ if(c.unread) return '<span class="vl-p glow">'+c.unread+' neu</span>'; if(c.state==="offen") return '<span class="vl-p warn">offen</span>'; if(c.state==="wartet") return '<span class="vl-p ok">beantwortet</span>'; if(c.state==="erledigt") return '<span class="vl-p done">erledigt</span>'; return ''; }
function convRow(c,sel){
  var last=c.last, prev=(c.mine?"Du: ":"")+(last.subject?last.subject:"")+(last.preview?" · "+String(last.preview).slice(0,80):"");
  var pk=!!(UI.vpick&&UI.vpick[c.key]);
  return '<button type="button" class="vl-c'+(sel?" on":"")+(c.unread?" un":"")+(pk?" pk":"")+'" data-act="vsel:'+esc(c.key)+'"'+(sel?' aria-current="true"':'')+'>'+
    '<span class="vl-ck" role="checkbox" aria-checked="'+pk+'" aria-label="'+esc(c.name)+' auswählen" title="Auswählen" data-act="vpick:'+esc(c.key)+'">'+(pk?F.svg("check"):"")+'</span>'+M.av(c.name,c.key)+
    '<span class="vl-cw"><span class="vl-cn">'+esc(c.name)+'</span><span class="vl-cl">'+esc(prev)+'</span></span>'+
    '<span class="vl-cr"><span>'+esc(M.fmtMailDate(last.date))+'</span>'+stPill(c)+'</span></button>';
}
/* HTML-Mails (Bilder, Newsletter, Buttons, Formatierung – Simon 15.12.2026) im Verlauf wie im Original: eigener Rahmen (M.frame, ohne Skripte) statt Text */
function richOf(m){
  /* Simon 15.12.2026: „auch Buttons und Formatierungen werden nicht geladen“ → jede HTML-Mail wie im Original; reine Textmails bleiben Sprechblasen */
  if(!m||m.lite||!m.bodyHtml||!M.frame) return false;
  return /<(img|table|a|b|strong|i|em|u|font|span|h[1-6]|ul|ol|li|button|style|hr|blockquote)\b|style\s*=/i.test(String(m.body||""));
}
function fitRich(f){ var d; try{ d=f.contentDocument; }catch(x){ return; } if(!d||!d.body) return;
  var b=d.body; b.style.zoom=""; var w=d.documentElement.scrollWidth, cw=d.documentElement.clientWidth||f.clientWidth;
  if(w>cw+4) b.style.zoom=String(Math.max(.35,cw/w));
  var hh=Math.max(80,Math.ceil(d.documentElement.scrollHeight*(parseFloat(b.style.zoom)||1))+4); f.style.height=hh+"px";
  var w2=f.closest(".vl-rf"); if(w2) w2.classList.toggle("short",hh<=RF_MAX+40); }
function fitAll(){ document.querySelectorAll(".vl-rf iframe").forEach(function(f){ try{ if(f.contentDocument&&f.contentDocument.readyState!=="loading"&&f.contentDocument.body) fitRich(f); }catch(x){} }); }
var RF_MAX=300;   /* eingeklappte Höhe (Simon 15.12.2026: „Mails sehr lang – mit Einklappen arbeiten“) */
document.addEventListener("load",function(e){ var f=e.target; if(f&&f.closest&&f.closest(".vl-rf")){ fitRich(f); setTimeout(function(){ fitRich(f); },500); setTimeout(function(){ fitRich(f); },2000); } },true);
function bubble(m){
  if(richOf(m)&&!(UI.vtxt&&UI.vtxt[m.id])) return richBubble(m);
  var out=M.isSent(m), t=m.lite?(m._err?String(m.preview||""):(m.preview||"")):txtOf(m), long=t.length>900, open=!!(UI.vexp&&UI.vexp[m.id]);
  if(long&&!open) t=t.slice(0,900).replace(/\s+\S*$/,"")+" …";
  var att=(m.attachments||[]).filter(function(a){ return !/delivery-status/i.test(a.contentType||""); }).map(function(a){
    return '<a class="vl-att" href="'+esc(M.attHref(m,a)+"&inline=1")+'" target="_blank" rel="noopener"><span class="vl-ai">'+esc(M.attIconTxt?M.attIconTxt(a):"Datei")+'</span><span>'+esc(a.filename||"Anhang")+'<small>'+esc(M.fmtBytes?M.fmtBytes(a.size):"")+'</small></span></a>'; }).join("");
  return '<div class="vl-b '+(out?"out":"in")+'">'+
    (m.subject?'<div class="vl-bs">'+esc(m.subject)+'</div>':'')+
    '<div class="vl-bt">'+(m.lite&&!m._err?'<span class="vl-mu">'+esc(t||"Inhalt wird geladen …")+'</span>':F.esc(t).replace(/\n/g,"<br>"))+'</div>'+
    (att?'<div class="vl-atts">'+att+'</div>':'')+
    '<div class="vl-bm">'+esc(hm(ts(m)))+(out?" · Du":"")+(M.multiAcc&&M.multiAcc()&&M.accOf(m)!==M.primaryAcct()?" · "+esc(M.accInfo(M.accOf(m)).label):"")+
      (long?' · <button type="button" class="link" data-act="vexp:'+esc(m.id)+'">'+(open?"weniger":"ganz lesen")+'</button>':'')+
      (richOf(m)?' · <button type="button" class="link" data-act="vtxt:'+esc(m.id)+'">mit Bildern</button>':'')+
      ' · <button type="button" class="link" data-act="vopen:'+esc(m.id)+'">Original</button></div></div>';
}
function richBubble(m){
  var open=!!(UI.vexp&&UI.vexp[m.id]), out=M.isSent(m), html=M.quoteHtml?M.quoteHtml(m.body||"",m):(m.body||"");
  var att=(m.attachments||[]).filter(function(a){ return !/delivery-status/i.test(a.contentType||"")&&!a.cid&&!a.inline; }).map(function(a){
    return '<a class="vl-att" href="'+esc(M.attHref(m,a)+"&inline=1")+'" target="_blank" rel="noopener"><span class="vl-ai">'+esc(M.attIconTxt?M.attIconTxt(a):"Datei")+'</span><span>'+esc(a.filename||"Anhang")+'<small>'+esc(M.fmtBytes?M.fmtBytes(a.size):"")+'</small></span></a>'; }).join("");
  return '<div class="vl-b rich '+(out?"out":"in")+'">'+
    (m.subject?'<div class="vl-bs">'+esc(m.subject)+'</div>':'')+
    '<div class="vl-rf'+(open?"":" cl")+'">'+M.frame(html,m.subject)+(open?'':'<button type="button" class="vl-rfm" data-act="vexp:'+esc(m.id)+'">Ganze Mail anzeigen</button>')+'</div>'+
    (att?'<div class="vl-atts">'+att+'</div>':'')+
    '<div class="vl-bm">'+esc(hm(ts(m)))+(out?" · Du":"")+(M.multiAcc&&M.multiAcc()&&M.accOf(m)!==M.primaryAcct()?" · "+esc(M.accInfo(M.accOf(m)).label):"")+
      (open?' · <button type="button" class="link" data-act="vexp:'+esc(m.id)+'">einklappen</button>':'')+
      ' · <button type="button" class="link" data-act="vtxt:'+esc(m.id)+'">als Text</button>'+
      ' · <button type="button" class="link" data-act="vopen:'+esc(m.id)+'">Original</button></div></div>';
}
function threadHtml(c){
  var items=c.msgs.slice(-40).map(function(m){ return {t:ts(m),h:bubble(m)}; });
  ordersOf(c.key).forEach(function(o){ var t=Date.parse(o.createdAt||""); if(isNaN(t)) return;
    items.push({t:t,h:'<button type="button" class="vl-ev '+pTone(o)+'" data-act="vprord:'+esc(o.id)+'">'+ic("print")+'<span>Druckauftrag '+esc(o.nr||"")+' · '+esc(o.product||"")+' · '+esc(pStat(o))+'</span></button>'}); });
  items.sort(function(a,b){ return a.t-b.t; });
  var h="", lastDay="";
  items.forEach(function(x){ var d=dayLbl(x.t); if(d!==lastDay){ h+='<div class="vl-day"><span>'+esc(d)+'</span></div>'; lastDay=d; } h+=x.h; });
  if(c.msgs.length>40) h='<div class="vl-day"><span>'+(c.msgs.length-40)+' ältere Mails – „Alle Mails“ zeigt sie</span></div>'+h;
  return h;
}
/* ---------- Kundenakte (rechte Spalte) ---------- */
/* volle Kontakte der Cockpit-Buchhaltung (mit Telefon/Adresse) einmal im Hintergrund holen – Schnittstelle heißt historisch /sev/ */
var CT={at:0,busy:false,list:null};
function ctWarm(force){ if(CT.busy||(!force&&CT.list&&Date.now()-CT.at<600000)) return; CT.busy=true;
  F.api("/admin/api/sev/contacts"+(force?"?force=1":"")).then(function(j){ CT.busy=false; CT.at=Date.now(); if(j&&j.ok) CT.list=j.contacts||[]; if(F.current==="post") F.render(); }).catch(function(){ CT.busy=false; CT.at=Date.now(); }); }
function norm(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim(); }
function akte(c){
  var w=F.who?F.who({email:c.key}):null, ld=w&&w.lead||null, cid=w&&w.contactId?String(w.contactId):"";
  var ct=null;
  if(CT.list){ if(cid) ct=CT.list.filter(function(x){ return String(x.id)===cid; })[0]||null;
    if(!ct) ct=CT.list.filter(function(x){ return x.email&&String(x.email.value||"").toLowerCase().trim()===c.key; })[0]||null; }
  var os=ordersOf(c.key), o0=os[0]||null;
  var name=(ct&&ct.name)||(ld&&(ld.company||ld.name))||(o0&&o0.customer)||c.name;
  var inv=(F.D&&F.D.sev&&F.D.sev.invoices)||[], id=ct?String(ct.id):cid, nn=norm(name);
  var invs=inv.filter(function(i){ return id?String(i.contactId||"")===id:(nn&&norm(i.contact)===nn); }).sort(function(a,b){ return String(b.date||"").localeCompare(String(a.date||"")); });
  var a=(ct&&ct.address)||{};
  return {w:w,lead:ld,ct:ct,cid:id,orders:os,name:name,invs:invs,
    person:(ld&&ld.company&&ld.name&&norm(ld.name)!==nn)?ld.name:"",
    email:(ct&&ct.email&&ct.email.value)||(ld&&ld.email)||c.key,
    phone:(ct&&ct.phone&&ct.phone.value)||(ld&&ld.phone)||"",
    street:a.street||"", zip:a.zip||(o0&&!ct?o0.zip:"")||"", city:a.city||(o0&&!ct?o0.city:"")||"", country:a.country||"",
    vat:(ct&&ct.vat)||"", note:(ct&&ct.note)||"", nr:(ct&&ct.nr)||"",
    revenue:ct&&ct.revenue!=null?+ct.revenue:invs.filter(function(i){ return i.status===1000; }).reduce(function(s,i){ return s+(+i.gross||0); },0)};
}
function invKind(i){ return i.cancelled?"storno":i.status===100?"entwurf":i.status===1000||(+i.open||0)<0.005&&i.status>=200&&+i.paid>0?"bezahlt":"offen"; }
var IK={offen:["Offen","warn"],entwurf:["Entwurf","info"],bezahlt:["Bezahlt","ok"],storno:["Storniert","bad"]};
function sec(id,title,count,body,openDef){
  var st=UI.vsec&&id in UI.vsec?UI.vsec[id]:openDef!==false;
  return '<section class="vl-s'+(st?" open":"")+'"><button type="button" class="vl-sh" data-act="vsec:'+id+'" aria-expanded="'+st+'"><h4>'+title+(count!=null?' <span class="vl-cnt">'+count+'</span>':'')+'</h4>'+ic("chev")+'</button><div class="vl-sb"><div>'+body+'</div></div></section>';
}
function row(icn,label,val,copy,href){
  if(!val) return '';
  var v=esc(val).replace(/\n/g,"<br>");
  return '<div class="vl-kv"><span class="vl-ki2">'+icn+'</span><span class="vl-kl">'+esc(label)+'</span>'+(href?'<a class="vl-kvv" href="'+esc(href)+'">'+v+'</a>':'<span class="vl-kvv">'+v+'</span>')+
    (copy?'<button type="button" class="vl-cp" data-act="vcopy:'+esc(val)+'" title="Kopieren" aria-label="'+esc(label)+' kopieren">'+F.svg("copy")+'</button>':'')+'</div>';
}
function sideHtml(c){
  ctWarm();
  var k=akte(c), ld=k.lead, out=[], edit=UI.vedit===c.key;
  var addrTxt=[k.street,[k.zip,k.city].filter(Boolean).join(" "),k.country&&!/^\d+$/.test(String(k.country))&&!/^(AT|Österreich|Austria)$/i.test(k.country)?k.country:""].filter(Boolean).join("\n");
  var stage=ld&&ld.stage?'<span class="vl-p info">'+esc(ld.stage)+'</span>':'';
  var head='<div class="vl-ah">'+M.av(k.name,c.key,"lg")+'<div class="vl-aw"><b>'+esc(k.name)+'</b><span>'+esc([k.person,k.nr?"Kd.-Nr. "+k.nr:""].filter(Boolean).join(" · ")||(k.ct?"Kontakt in der Buchhaltung":ld?"Lead":"Noch kein Kunde angelegt"))+'</span>'+stage+'</div>'+
    '<button type="button" class="btn icon vl-pen'+(edit?" on":"")+'" data-act="vedit:'+esc(c.key)+'" title="'+(edit?"Bearbeiten abbrechen":"Kundendaten bearbeiten")+'" aria-label="Kundendaten bearbeiten">'+(edit?F.svg("close"):F.svg("edit"))+'</button></div>';
  var quick='<div class="vl-q">'+(k.phone?'<a class="vl-qb" href="tel:'+esc(k.phone.replace(/[^\d+]/g,""))+'">'+F.svg("phone")+'<span>Anrufen</span></a>':'')+
    '<button type="button" class="vl-qb" data-act="mmailto:'+esc(k.email)+'">'+ic("mail")+'<span>Mail</span></button>'+
    (F.openInvoice?'<button type="button" class="vl-qb" data-act="vnewinv:invoice">'+ic("inv")+'<span>Rechnung</span></button><button type="button" class="vl-qb" data-act="vnewinv:offer">'+ic("receipt")+'<span>Angebot</span></button>':'')+
    (ld?'<button type="button" class="vl-qb" data-act="lead:'+esc(ld.id)+'">'+ic("people")+'<span>Akte</span></button>':'')+'</div>';
  var data;
  if(edit&&!CT.list){ data='<div class="vl-mu">Kontaktdaten werden geladen …</div>'; }
  else if(edit){
    var dv=function(n,v){ return UI.vform&&UI.vformKey===c.key&&n in UI.vform?UI.vform[n]:v; };
    var f=function(n,l,v,t,ph){ return '<label class="vl-fl"><span>'+l+'</span><input class="f" data-vf="'+n+'" data-keepfocus="vf-'+n+'" type="'+(t||"text")+'" value="'+esc(dv(n,v)||"")+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+'></label>'; };
    data='<div class="vl-form">'+f("name","Firma / Name",k.name)+(ld?f("person","Ansprechperson",ld.name):"")+f("email","E-Mail",k.email,"email")+f("phone","Telefon",k.phone,"tel","+43 …")+
      f("street","Straße",k.street)+'<div class="vl-f2">'+f("zip","PLZ",k.zip)+f("city","Ort",k.city)+'</div>'+f("vat","UID",k.vat,"text","ATU…")+
      '<label class="vl-fl"><span>Notiz</span><textarea class="f" data-vf="note" data-keepfocus="vf-note" rows="2">'+esc(dv("note",k.note)||"")+'</textarea></label>'+
      '<div class="vl-fa"><span class="vl-mu">'+(k.ct?"Speichert im Kontakt (Buchhaltung)"+(ld?" und in der Kundenakte":""):ld?"Speichert in der Kundenakte":"Legt einen Kontakt in der Buchhaltung an")+'</span><button type="button" class="btn sm" data-act="vedit:'+esc(c.key)+'">Abbrechen</button><button type="button" class="btn sm primary" data-act="vsave:'+esc(c.key)+'">Speichern</button></div></div>';
  } else {
    data=row(ic("mail"),"E-Mail",k.email,true,"")+row(F.svg("phone"),"Telefon",k.phone,true,k.phone?"tel:"+k.phone.replace(/[^\d+]/g,""):"")+
      row(F.svg("pin"),"Adresse",addrTxt,true,addrTxt?"https://maps.google.com/?q="+encodeURIComponent(addrTxt.replace(/\n/g,", ")):"")+row(ic("receipt"),"UID",k.vat,true,"")+
      (k.note?'<div class="vl-note">'+esc(k.note)+'</div>':'')+
      (!k.phone||!addrTxt?'<button type="button" class="vl-add" data-act="vedit:'+esc(c.key)+'">'+ic("plus")+' '+(!k.phone&&!addrTxt?"Telefon und Adresse":!k.phone?"Telefonnummer":"Adresse")+' ergänzen</button>':'')+
      (CT.busy&&!CT.list?'<div class="vl-mu">Kontaktdaten werden geladen …</div>':'');
  }
  out.push('<section class="vl-s vl-card">'+head+quick+'<div class="vl-data">'+data+'</div></section>');
  /* Kennzahlen */
  var open=k.invs.filter(function(i){ return invKind(i)==="offen"; }), sumOpen=open.reduce(function(s,i){ return s+(+i.open||+i.gross||0); },0), od=open.some(function(i){ return i.overdue; });
  out.push('<div class="vl-kpi"><div><small>Umsatz</small><b>'+esc(F.eur(k.revenue||0))+'</b></div><div class="'+(sumOpen>0.005?(od?"bad":"warn"):"")+'"><small>Offen</small><b>'+esc(F.eur(sumOpen))+'</b></div><div><small>Rechnungen</small><b>'+k.invs.filter(function(i){ return invKind(i)!=="storno"; }).length+'</b></div></div>');
  /* Rechnungen mit Reitern */
  var tab=UI.vitab||"alle", cnt={offen:0,entwurf:0,bezahlt:0,storno:0}; k.invs.forEach(function(i){ cnt[invKind(i)]++; });
  var shown=k.invs.filter(function(i){ return tab==="alle"?invKind(i)!=="storno":invKind(i)===tab; });
  var tb=function(t,l){ return '<button type="button" class="vl-tab" data-act="vitab:'+t+'" aria-pressed="'+(tab===t)+'">'+l+(t!=="alle"&&cnt[t]?' <i>'+cnt[t]+'</i>':'')+'</button>'; };
  var invHtml=k.invs.length?'<div class="vl-tabs">'+tb("alle","Alle")+tb("offen","Offen")+tb("entwurf","Entwürfe")+tb("bezahlt","Bezahlt")+'</div>'+
    (shown.length?shown.slice(0,UI.vimore?50:6).map(function(i){ var kd=invKind(i), lab=IK[kd];
      return '<button type="button" class="vl-sr vl-inv" data-act="fin:invd:'+esc(i.id)+'"><span><b>'+esc(i.nr||"Entwurf")+'</b><small>'+esc(i.date?new Date(i.date).toLocaleDateString("de-AT"):"")+(i.header?" · "+esc(String(i.header).slice(0,40)):"")+'</small></span><span class="vl-ir"><span class="money">'+esc(F.eur(+i.gross||0))+'</span><span class="vl-p '+(kd==="offen"&&i.overdue?"bad":lab[1])+'">'+(kd==="offen"&&i.overdue?"Überfällig":lab[0])+'</span></span></button>'; }).join("")+
      (shown.length>6&&!UI.vimore?'<button type="button" class="vl-add" data-act="vimore">Alle '+shown.length+' anzeigen</button>':''):'<div class="vl-mu">Keine Rechnungen in dieser Auswahl.</div>'):
    '<div class="vl-mu">Noch keine Rechnungen'+(k.ct||k.lead?"":" – zuerst Kundendaten speichern")+'.</div>';
  out.push(sec("inv","Rechnungen",k.invs.length||null,invHtml));
  if(k.orders.length) out.push(sec("druck","Druckaufträge",k.orders.length,k.orders.slice(0,UI.vomore?40:5).map(function(o){
    return '<button type="button" class="vl-sr" data-act="vprord:'+esc(o.id)+'"><span><b>'+esc(o.nr||"")+'</b><small>'+esc(o.product||"")+(o.createdAt?" · "+esc(new Date(o.createdAt).toLocaleDateString("de-AT")):"")+'</small></span><span class="vl-ir">'+(o.gross?'<span class="money">'+esc(F.eur(o.gross))+'</span>':'')+'<span class="vl-p '+pTone(o)+'">'+esc(pStat(o))+'</span></span></button>'; }).join("")+
    (k.orders.length>5&&!UI.vomore?'<button type="button" class="vl-add" data-act="vomore">Alle '+k.orders.length+' anzeigen</button>':'')));
  var pj=((k.w&&k.w.projects)||[]).filter(function(p){ return p&&p.id!=="pdruckshop"; });
  if(pj.length) out.push(sec("proj","Aufträge",pj.length,pj.slice(0,6).map(function(p){ return '<button type="button" class="vl-sr" data-act="tkprojopen:'+esc(p.id)+'"><span><b>'+esc(p.name||"Auftrag")+'</b><small>'+esc(p.status||"")+'</small></span>'+ic("chev")+'</button>'; }).join("")));
  if(c.lastIn) out.push(sec("mail","Aus der letzten Mail",null,'<div class="vl-sa wrap"><button type="button" class="btn sm" data-act="vmx:todo">Aufgabe</button><button type="button" class="btn sm" data-act="vmx:termin">Termin</button>'+
    (!ld&&!c.auto?'<button type="button" class="btn sm" data-act="mlead:'+esc(c.lastIn.id)+'">Als Lead übernehmen</button>':'')+(open.length?'<button type="button" class="btn sm" data-act="vpay:'+esc(c.lastIn.id)+'">Zahlung erfassen</button>':'')+'</div>',false));
  return out.join("");
}
function chip(k,l,n){ return '<button type="button" class="chip" data-act="vfilt:'+k+'" aria-pressed="'+(UI.vfilt===k)+'">'+l+(n?' <span class="cn">'+n+'</span>':'')+'</button>'; }
function modeSwitch(){ var v=mode(); return '<div class="vl-mode" role="group" aria-label="Ansicht"><button type="button" data-act="vmode:verlauf" aria-pressed="'+(v==="verlauf")+'">'+ic("people")+'<span>Kunden-Verlauf</span></button><button type="button" data-act="vmode:klassisch" aria-pressed="'+(v==="klassisch")+'">'+ic("inbox")+'<span>Klassisch</span></button></div>'; }

function vVerlauf(){
  var all=convs().list, list=filtered(), sel=UI.vsel&&convs().by[UI.vsel]?convs().by[UI.vsel]:null;
  if(!sel&&window.innerWidth>900&&list.length){ sel=list[0]; UI.vsel=sel.key; }
  var n=function(f){ return all.filter(function(c){ return f==="auto"?c.auto:!c.auto&&(c.state===f||f==="offen"&&c.state==="wartet"); }).length; };
  var unread=M.inboxUnread?M.inboxUnread():0, S=M.store;
  if(sel){ UI.msel=(sel.lastIn||sel.last).id; loadBodies(sel); markRead(sel); }
  prWarm();
  var sub=esc(all.filter(function(c){ return !c.auto; }).length+" Gespräche · "+(M.multiAcc&&M.multiAcc()?M.accounts().length+" Konten · ":"")+(S.loading?"lädt …":S.fetchedAt?"aktualisiert "+new Date(S.fetchedAt).toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}):""));
  var head=F.head("Postfach"+(unread?' <span class="tag glow hnew">'+unread+' neu</span>':''),sub,
    '<button type="button" class="btn icon" data-act="mrefresh" title="Aktualisieren" aria-label="Postfach aktualisieren">'+ic("refresh")+'</button><button type="button" class="btn primary" data-act="compose">'+ic("edit")+' Neue Mail</button>');
  var left='<div class="vl-l"><div class="msearch">'+F.svg("search")+'<input class="f" id="vq" data-keepfocus="vq" type="search" placeholder="Kunde oder Betreff suchen" aria-label="Gespräche durchsuchen" autocomplete="off" value="'+esc(UI.vq)+'"></div>'+
    bulkBar(list)+
    '<div class="vl-cs'+(pickN()?" picking":"")+'">'+(list.length?list.slice(0,UI.vshow||80).map(function(c){ return convRow(c,sel&&c.key===sel.key); }).join("")+(list.length>(UI.vshow||80)?'<button type="button" class="btn sm vl-more" data-act="vmore">Weitere '+(list.length-(UI.vshow||80))+' anzeigen</button>':''):
      '<div class="vl-empty">'+(S.messages.length?"Keine Gespräche in dieser Auswahl.":"Postfach wird geladen …")+'</div>')+'</div></div>';
  var mid, right="";
  if(sel){
    var lin=sel.lastIn;
    mid='<div class="vl-t"><div class="vl-th"><button type="button" class="btn icon vl-back" data-act="vback" aria-label="Zurück">'+ic("back")+'</button>'+M.av(sel.name,sel.key,"lg")+
      '<div class="vl-tw"><b>'+esc(sel.name)+'</b><span>'+esc(sel.key)+' · '+sel.msgs.length+(sel.msgs.length===1?" Mail":" Mails")+'</span></div>'+
      '<button type="button" class="btn sm vl-done'+(sel.done?" on":"")+'" data-act="vdone:'+esc(sel.key)+'" title="'+(sel.done?"Wieder öffnen":"Als erledigt markieren – neue Mails öffnen das Gespräch wieder")+'">'+ic("check")+' '+(sel.done?"Erledigt":"Erledigen")+'</button><button type="button" class="btn sm" data-act="vall">Alle Mails</button>'+(F.actions.kimsum&&lin?'<button type="button" class="btn sm" data-act="mxki" title="KI: zusammenfassen oder Antwort vorschlagen">'+ic("spark")+' KI</button>':'')+
      '<button type="button" class="rb rmore mk" data-act="mxmore" title="Weitere Aktionen" aria-label="Weitere Aktionen" aria-haspopup="menu">'+F.svg("more")+'</button></div>'+
      '<div class="vl-ts" id="vlS">'+threadHtml(sel)+'</div>'+
      (lin&&M.kiBar?'<div class="vl-ki">'+M.kiBar(lin)+'</div>':'')+
      (lin?'<div class="vl-comp"><textarea id="mqr" data-keepfocus="mqr" rows="3" aria-label="Antwort" placeholder="Antwort an '+esc(sel.name)+' … (⌘↵ senden)">'+esc(UI.vdraftFor===sel.key?UI.vdraft:"")+'</textarea>'+
        '<div class="vl-cb"><span class="vl-mu">Antwort auf „'+esc(lin.subject||"(kein Betreff)")+'“ · Signatur und Zitat werden angehängt</span><button type="button" class="btn sm" data-act="vreply">Erweitert</button><button type="button" class="btn sm primary" data-act="vsend">Senden</button></div></div>':
        '<div class="vl-comp"><div class="vl-cb"><span class="vl-mu">Noch keine Mail von '+esc(sel.name)+' – nur gesendete.</span><button type="button" class="btn sm primary" data-act="mmailto:'+esc(sel.key)+'">Neue Mail</button></div></div>')+
      '</div>';
    right='<aside class="vl-r">'+sideHtml(sel)+'</aside>';
  } else mid='<div class="vl-t vl-none"><div class="vl-empty">'+ic("people")+'<b>Wähle links ein Gespräch</b><span>Alle Mails eines Kunden als Verlauf – mit Druckaufträgen und offenen Rechnungen.</span></div></div>';
  return head+'<div class="vl-top">'+modeSwitch()+'<div class="mchips" role="group" aria-label="Filter">'+chip("offen","Offen",n("offen"))+chip("wartet","Beantwortet",n("wartet"))+chip("erledigt","Erledigt",0)+chip("alle","Alle",0)+chip("auto","Automatisch",n("auto"))+'</div></div>'+
    '<div class="vl'+(sel?" sel":"")+'">'+left+mid+right+'</div>';
}
function cOf(key){ return convs().by[key]||{key:key,name:nice(key),msgs:[]}; }
/* ---------- Kundenkarte oben in der Mailvorschau ---------- */
var CHK="fsc_chopen";
function chOpen(){ var v=F.ls(CHK); return v!==false&&v!=="0"; }
M.custHead=function(m,inHero){
  if(!m||!M.custOf) return ""; var cu=M.custOf(m); if(!cu||!cu.addr) return "";
  var key=String(cu.addr).toLowerCase().trim(); if(AUTO.test(key)||own(key)) return "";
  ctWarm(); prWarm();
  var c=cOf(key); if(!c.name||c.name===nice(key)){ var n=M.isSent(m)?m.toName:m.fromName; if(n&&String(n).indexOf("@")<0) c.name=String(n).replace(/["']/g,"").trim()||c.name; }
  var k=akte(c), ld=k.lead, known=!!(cu.who||k.ct||k.orders.length||k.invs.length);
  if(!known&&UI.vedit!==key) return "";
  var edit=UI.vedit===key, op=inHero?heroOpen():chOpen();
  var addrTxt=[k.street,[k.zip,k.city].filter(Boolean).join(" "),k.country&&!/^\d+$/.test(String(k.country))&&!/^(AT|Österreich|Austria)$/i.test(k.country)?k.country:""].filter(Boolean).join(", ");
  var open=k.invs.filter(function(i){ return invKind(i)==="offen"; }), sumOpen=open.reduce(function(s,i){ return s+(+i.open||+i.gross||0); },0), od=open.some(function(i){ return i.overdue; });
  var nInv=k.invs.filter(function(i){ return invKind(i)!=="storno"; }).length, nDr=k.invs.filter(function(i){ return invKind(i)==="entwurf"; }).length;
  var pers=k.w&&k.w.person;   /* Absender ist eine weitere Ansprechperson dieser Firma */
  var sub=[pers?"Ansprechperson: "+(pers.name||key):k.person,k.nr?"Kd.-Nr. "+k.nr:"",k.ct?"":ld?"Lead":""].filter(Boolean).join(" · ");
  var act=function(a,icn,l,cls){ return '<button type="button" class="ch-ab'+(cls?" "+cls:"")+'" data-act="'+esc(a)+'" title="'+esc(l)+'" aria-label="'+esc(l)+'">'+icn+'<span>'+esc(l)+'</span></button>'; };
  var top='<div class="ch-top">'+M.av(k.name,key,"lg")+
    '<div class="ch-id"><b>'+esc(k.name)+'</b><span>'+esc(sub||"Kunde")+(ld&&ld.stage?' <i class="vl-p info">'+esc(ld.stage)+'</i>':'')+
      (pers&&ld?' <button type="button" class="link ch-un" data-act="chunas:'+esc(ld.id)+'|'+esc(key)+'" title="'+esc(key)+' wieder von dieser Kundenakte lösen">Zuordnung lösen</button>':'')+'</span></div>'+
    '<div class="ch-kpi"><div><small>Umsatz</small><b>'+esc(F.eur(k.revenue||0))+'</b></div>'+
      '<div class="'+(sumOpen>0.005?(od?"bad":"warn"):"")+'"><small>'+(od?"Überfällig":"Offen")+'</small><b>'+esc(F.eur(sumOpen))+'</b></div>'+
      '<div><small>Rechnungen</small><b>'+nInv+(nDr?' <em>+'+nDr+' Entw.</em>':'')+'</b></div></div>'+
    '<div class="ch-acts">'+(k.phone?'<a class="ch-ab" href="tel:'+esc(k.phone.replace(/[^\d+]/g,""))+'" title="Anrufen">'+F.svg("phone")+'<span>Anrufen</span></a>':'')+
      (F.openInvoice?act("chinv:invoice|"+key,ic("inv"),"Rechnung")+act("chinv:offer|"+key,ic("receipt"),"Angebot"):'')+
      (ld?act("lead:"+ld.id,ic("people"),"Akte"):'')+
      act("chas:"+m.id,F.svg("link"),"Einer anderen Kundenakte zuordnen","ic")+
      act("vedit:"+key,edit?F.svg("close"):F.svg("edit"),edit?"Abbrechen":"Bearbeiten","ic"+(edit?" on":""))+
      act("chtog",'<span class="ch-chev'+(op?" up":"")+'">'+ic("chev")+'</span>',op?"Weniger":"Rechnungen & mehr","ic")+'</div></div>';
  var chip=function(icn,val,href,copy,label){ if(!val) return ""; return '<span class="ch-d">'+icn+(href?'<a href="'+esc(href)+'"'+(/^https/.test(href)?' target="_blank" rel="noopener"':'')+'>'+esc(val)+'</a>':'<span>'+esc(val)+'</span>')+
    (copy?'<button type="button" class="ch-cp" data-act="vcopy:'+esc(val)+'" title="'+esc(label)+' kopieren" aria-label="'+esc(label)+' kopieren">'+F.svg("copy")+'</button>':'')+'</span>'; };
  var data;
  if(edit&&!CT.list) data='<div class="ch-data"><span class="vl-mu">Kontaktdaten werden geladen …</span></div>';
  else if(edit){
    var dv=function(n,v){ return UI.vform&&UI.vformKey===key&&n in UI.vform?UI.vform[n]:v; };
    var f=function(n,l,v,t,ph,cls){ return '<label class="vl-fl'+(cls?" "+cls:"")+'"><span>'+l+'</span><input class="f" data-vf="'+n+'" data-keepfocus="vf-'+n+'" type="'+(t||"text")+'" value="'+esc(dv(n,v)||"")+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+'></label>'; };
    data='<div class="vl-form ch-form">'+f("name","Firma / Name",k.name)+(ld?f("person","Ansprechperson",ld.name):"")+f("email","E-Mail",k.email,"email")+f("phone","Telefon",k.phone,"tel","+43 …")+
      f("street","Straße",k.street,"","","w2")+f("zip","PLZ",k.zip)+f("city","Ort",k.city)+f("vat","UID",k.vat,"text","ATU…")+
      '<label class="vl-fl w3"><span>Notiz</span><textarea class="f" data-vf="note" data-keepfocus="vf-note" rows="2">'+esc(dv("note",k.note)||"")+'</textarea></label>'+
      '<div class="vl-fa w3"><span class="vl-mu">'+(k.ct?"Speichert im Kontakt (Buchhaltung)"+(ld?" und in der Kundenakte":""):ld?"Speichert in der Kundenakte":"Legt einen Kontakt in der Buchhaltung an")+'</span><button type="button" class="btn sm" data-act="vedit:'+esc(key)+'">Abbrechen</button><button type="button" class="btn sm primary" data-act="vsave:'+esc(key)+'">Speichern</button></div></div>';
  } else {
    data='<div class="ch-data">'+(pers&&String(k.email).toLowerCase()!==key?chip(F.svg("user")||ic("people"),(pers.name?pers.name+" · ":"")+key,"mailto:"+key,true,"Ansprechperson"):"")+chip(ic("mail"),k.email,"mailto:"+k.email,true,"E-Mail")+chip(F.svg("phone"),k.phone,k.phone?"tel:"+k.phone.replace(/[^\d+]/g,""):"",true,"Telefon")+
      chip(F.svg("pin"),addrTxt,addrTxt?"https://maps.google.com/?q="+encodeURIComponent(addrTxt):"",true,"Adresse")+chip(ic("receipt"),k.vat?"UID "+k.vat:"","",false,"UID")+
      (!k.phone||!addrTxt?'<button type="button" class="ch-add" data-act="vedit:'+esc(key)+'">'+ic("plus")+' '+(!k.phone&&!addrTxt?"Telefon & Adresse":!k.phone?"Telefon":"Adresse")+' ergänzen</button>':'')+
      (k.note?'<span class="ch-note">'+esc(k.note)+'</span>':'')+'</div>';
  }
  var more="";
  if(op){
    var tab=UI.vitab||"alle", cnt={offen:0,entwurf:0,bezahlt:0,storno:0}; k.invs.forEach(function(i){ cnt[invKind(i)]++; });
    var shown=k.invs.filter(function(i){ return tab==="alle"?invKind(i)!=="storno":invKind(i)===tab; });
    var tb=function(t,l){ return '<button type="button" class="vl-tab" data-act="vitab:'+t+'" aria-pressed="'+(tab===t)+'">'+l+(t!=="alle"&&cnt[t]?' <i>'+cnt[t]+'</i>':'')+'</button>'; };
    var invHtml='<div class="ch-col"><div class="ch-h">Rechnungen</div>'+(k.invs.length?'<div class="vl-tabs">'+tb("alle","Alle")+tb("offen","Offen")+tb("entwurf","Entwürfe")+tb("bezahlt","Bezahlt")+'</div>'+
      (shown.length?shown.slice(0,UI.vimore?50:4).map(function(i){ var kd=invKind(i), lab=IK[kd];
        return '<button type="button" class="vl-sr vl-inv" data-act="fin:invd:'+esc(i.id)+'"><span><b>'+esc(i.nr||"Entwurf")+'</b><small>'+esc(i.date?new Date(i.date).toLocaleDateString("de-AT"):"")+(i.header?" · "+esc(String(i.header).slice(0,40)):"")+'</small></span><span class="vl-ir"><span class="money">'+esc(F.eur(+i.gross||0))+'</span><span class="vl-p '+(kd==="offen"&&i.overdue?"bad":lab[1])+'">'+(kd==="offen"&&i.overdue?"Überfällig":lab[0])+'</span></span></button>'; }).join("")+
        (shown.length>4&&!UI.vimore?'<button type="button" class="vl-add" data-act="vimore">Alle '+shown.length+' anzeigen</button>':''):'<div class="vl-mu">Keine Rechnungen in dieser Auswahl.</div>'):
      '<div class="vl-mu">Noch keine Rechnungen.</div>')+'</div>';
    var pj=((k.w&&k.w.projects)||[]).filter(function(p){ return p&&p.id!=="pdruckshop"; });
    var side=(k.orders.length?'<div class="ch-h">Druckaufträge <span class="vl-cnt">'+k.orders.length+'</span></div>'+k.orders.slice(0,UI.vomore?40:3).map(function(o){
        return '<button type="button" class="vl-sr" data-act="vprord:'+esc(o.id)+'"><span><b>'+esc(o.nr||"")+'</b><small>'+esc(o.product||"")+(o.createdAt?" · "+esc(new Date(o.createdAt).toLocaleDateString("de-AT")):"")+'</small></span><span class="vl-ir">'+(o.gross?'<span class="money">'+esc(F.eur(o.gross))+'</span>':'')+'<span class="vl-p '+pTone(o)+'">'+esc(pStat(o))+'</span></span></button>'; }).join("")+
        (k.orders.length>3&&!UI.vomore?'<button type="button" class="vl-add" data-act="vomore">Alle '+k.orders.length+' anzeigen</button>':''):'')+
      (pj.length?'<div class="ch-h">Aufträge <span class="vl-cnt">'+pj.length+'</span></div>'+pj.slice(0,4).map(function(p){ return '<button type="button" class="vl-sr" data-act="tkprojopen:'+esc(p.id)+'"><span><b>'+esc(p.name||"Auftrag")+'</b><small>'+esc(p.status||"")+'</small></span>'+ic("chev")+'</button>'; }).join(""):'');
    more='<div class="ch-more'+(side?"":" one")+'">'+invHtml+(side?'<div class="ch-col">'+side+'</div>':'')+'</div>';
  }
  if(inHero) return edit||op?'<div class="ch ch-in">'+data+more+'</div>':'';
  return '<section class="ch" aria-label="Kunde">'+top+data+more+'</section>';
};
/* ---------- Mail-Hero (Simon 15.12.2026: Entwurf A „Farb-Hero“ + KI-Kurzfassung aus B) ---------- */
var HOK="fsc_mhopen";
function heroOpen(){ var v=F.ls(HOK); return v===true||v==="1"; }
var KS={}, KSK="fsc_kisum";   /* KI-Kurzfassungen je Mail (Message-ID), im Browser gemerkt */
function ksGet(m){ var k=m.messageId||m.id; if(KS[k]) return KS[k]; var all=F.ls(KSK)||{}; return all[k]||null; }
function ksSet(m,v){ var k=m.messageId||m.id; KS[k]=v; if(!v||v.busy||v.err) return; var all=F.ls(KSK)||{}; all[k]={s:v.s,d:v.d||"",a:!!v.a,t:Date.now()};
  var ks=Object.keys(all); if(ks.length>400) ks.sort(function(a,b){ return (all[a].t||0)-(all[b].t||0); }).slice(0,ks.length-400).forEach(function(x){ delete all[x]; }); F.ls(KSK,all); }
function ksWant(m,cu){ if(!m||m.lite||M.isSent(m)||!F.KI||!F.KI.api) return false; var a=String((cu&&cu.addr)||addr(m.from)||"").toLowerCase(); if(!a||AUTO.test(a)||own(a)) return false;
  return !(m.bodyHtml&&String(m.body||"").length>60000&&/unsubscribe|abmelden|newsletter/i.test(String(m.body).slice(-6000))); }
function ksRun(m){ var cur=ksGet(m); if(cur) return; ksSet(m,{busy:true});
  var body=String(m.body||m.preview||""), pl={from:m.from||"",fromName:m.fromName||"",to:m.to||"",date:m.date||"",subject:m.subject||"",text:m.bodyHtml?"":body.slice(0,60000),html:m.bodyHtml?body.slice(0,120000):""};
  F.KI.api("mail",{op:"summary",mail:pl}).then(function(j){ ksSet(m,{s:String((j&&j.summary)||"").trim(),d:(j&&j.deadline)||"",a:!!(j&&j.actionNeeded)}); if(F.current==="post") F.render(); })
    .catch(function(e){ KS[m.messageId||m.id]={err:String(e&&e.message||e)}; if(F.current==="post") F.render(); }); }
F.action("mhsum",function(id){ var m=M.find&&M.find(id); if(!m) return; delete KS[m.messageId||m.id]; var all=F.ls(KSK)||{}; delete all[m.messageId||m.id]; F.ls(KSK,all); ksRun(m); F.render(); });
F.action("mhtog",function(){ F.ls(HOK,heroOpen()?"0":"1"); F._forceRender=true; F.render(); });
M.mailHero=function(m,o){
  if(!m||m.outbox||m.draftLocal) return "";
  o=o||{}; var cu=o.cust&&M.custOf?M.custOf(m):null, key=cu&&cu.addr?String(cu.addr).toLowerCase().trim():"", tone=M.avTone?M.avTone(o.who||o.addr):"glow";
  var k=null, ld=null, pers=null, known=false;
  if(key&&!AUTO.test(key)&&!own(key)){ ctWarm(); prWarm(); var c=cOf(key); k=akte(c); ld=k.lead; pers=k.w&&k.w.person; known=!!(cu.who||k.ct||k.orders.length||k.invs.length); }
  /* „Posteingang“ und „N Anhänge“ weg – Ordner sieht man links, Anhänge stehen unten im Hero (Simon 15.12.2026) */
  var chips=String(o.tags||"").replace(/<span class="tag grey">Posteingang<\/span>/,"").replace(/<span class="tag grey">\d+ Anh(ä|a)nge?<\/span>/,"");
  if(known){
    chips='<span class="tag mh-k">'+(ld?(ld.stage&&!/^(kunde|erledigt|gewonnen)$/i.test(ld.stage)?"● "+esc(ld.stage):"● Kunde"):"● Kunde")+'</span>'+chips;
    var open=k.invs.filter(function(i){ return invKind(i)==="offen"; }), sumO=open.reduce(function(a,i){ return a+(+i.open||+i.gross||0); },0), od=open.some(function(i){ return i.overdue; });
    if(open.length) chips+='<button type="button" class="tag '+(od?"bad":"warn")+' tagbtn" data-act="'+(open.length===1?"fin:invd:"+esc(open[0].id):"mhtog")+'">'+open.length+(open.length===1?" Rechnung":" Rechnungen")+(od?" überfällig":" offen")+' · '+esc(F.eur(sumO))+'</button>';
    var o0=k.orders[0]; if(o0) chips+='<button type="button" class="tag '+pTone(o0)+' tagbtn" data-act="vprord:'+esc(o0.id)+'">Druckauftrag '+esc(o0.nr||"")+' · '+esc(pStat(o0))+'</button>';
  }
  var comp=known&&k.name&&norm(k.name)!==norm(o.who)?k.name:"";
  var snd='<div class="mh-snd">'+M.av(o.sent?m.toName:m.fromName,o.sent?m.to:m.from,"lg")+
    '<div class="mh-w"><b>'+(o.sent?"An: ":"")+esc(o.who||"—")+(comp?' <span class="mh-co">· '+esc(comp)+'</span>':'')+'</b>'+
      '<span>'+(o.addr&&o.addr!==o.who?'<button type="button" class="raddr" data-act="mmailto:'+esc(o.addr)+'" title="Neue Mail an '+esc(o.addr)+'">'+esc(o.addr)+'</button>':'')+(pers?' · Ansprechperson':'')+(o.toLine?' · '+o.toLine:'')+'</span></div>'+
    '<div class="mh-d"><b>'+esc(o.date||"")+'</b><span>'+esc(M.relTime?M.relTime(m.date):"")+'</span></div></div>';
  var ai="";
  if(ksWant(m,cu)){ var ks=ksGet(m); if(!ks) { setTimeout(function(){ ksRun(m); },0); ks={busy:true}; }
    ai='<div class="mh-ai">'+F.svg(F.icons.sparkle?"sparkle":"spark")+(ks.busy?'<span class="mh-mu">KI fasst die Mail zusammen …</span>':ks.err?'<span class="mh-mu">Kurzfassung nicht möglich</span> <button type="button" class="link" data-act="mhsum:'+esc(m.id)+'">nochmal</button>':
      '<span><b>Kurz gesagt:</b> '+esc(ks.s||"–")+(ks.d?' <i class="mh-dl">bis '+esc(F.de?F.de(ks.d):ks.d)+'</i>':'')+'</span>')+'</div>'; }
  var strip="";
  if(known){
    var nAuf=k.orders.length+((k.w&&k.w.projects)||[]).filter(function(p){ return p&&p.id!=="pdruckshop"; }).length, lastO=k.orders[0], lastI=k.invs[0];
    var last=lastO?(lastO.nr||"")+(lastO.createdAt?" · "+new Date(lastO.createdAt).toLocaleDateString("de-AT",{month:"short",year:"2-digit"}):""):lastI?(lastI.nr||"Entwurf")+(lastI.date?" · "+new Date(lastI.date).toLocaleDateString("de-AT",{month:"short",year:"2-digit"}):""):"–";
    var openS=k.invs.filter(function(i){ return invKind(i)==="offen"; }).reduce(function(a,i){ return a+(+i.open||+i.gross||0); },0), odS=k.invs.some(function(i){ return invKind(i)==="offen"&&i.overdue; });
    var ab=function(a,icn,l,cls){ return '<button type="button" class="ch-ab'+(cls?" "+cls:"")+'" data-act="'+esc(a)+'" title="'+esc(l)+'" aria-label="'+esc(l)+'">'+icn+'<span>'+esc(l)+'</span></button>'; }, hop=heroOpen(), ed=UI.vedit===key;
    strip='<div class="mh-strip"><div class="mh-kpi"><small>Umsatz</small><b>'+esc(F.eur(k.revenue||0))+'</b></div>'+
      (openS>0.005?'<div class="mh-kpi'+(odS?" bad":" warn")+'"><small>'+(odS?"Überfällig":"Offen")+'</small><b>'+esc(F.eur(openS))+'</b></div>':'')+
      (function(){ var dr=k.invs.filter(function(i){ return invKind(i)==="entwurf"; }), ds=dr.reduce(function(a,i){ return a+(+i.gross||0); },0);   /* Rechnungsentwürfe summiert (Simon 15.12.2026) */
        return ds<=0.005?'':'<div class="mh-kpi info" title="'+dr.length+(dr.length===1?" Rechnungsentwurf":" Rechnungsentwürfe")+'"><small>Entwurf</small><b>'+esc(F.eur(ds))+'</b></div>'; })()+
      (nAuf?'<div class="mh-kpi"><small>Aufträge</small><b>'+nAuf+'</b></div>':'')+(last!=="–"?'<div class="mh-kpi mh-last"><small>'+(lastO?"Letzte Bestellung":"Letzte Rechnung")+'</small><b>'+esc(last)+'</b></div>':'')+'<span class="mh-sp"></span>'+
      '<div class="mh-acts">'+(k.phone?'<a class="ch-ab" href="tel:'+esc(k.phone.replace(/[^\d+]/g,""))+'" title="'+esc(k.phone)+'">'+F.svg("phone")+'<span>Anrufen</span></a>':'')+
        (F.openInvoice?ab("chinv:invoice|"+key,ic("inv"),"Rechnung")+ab("chinv:offer|"+key,ic("receipt"),"Angebot","ic"):'')+
        ab("chas:"+m.id,F.svg("link"),"Einer anderen Kundenakte zuordnen","ic")+ab("vedit:"+key,ed?F.svg("close"):F.svg("edit"),ed?"Abbrechen":"Kundendaten bearbeiten","ic"+(ed?" on":""))+
        ab("mhtog",'<span class="ch-chev'+(hop?" up":"")+'">'+ic("chev")+'</span>',hop?"Weniger":"Kontakt, Rechnungen & Aufträge","ic")+
        (ld?ab("lead:"+ld.id,"","Kundenakte →","pri"):'')+'</div></div>'+M.custHead(m,true);
  } else if(o.custRow&&!(key&&(AUTO.test(key)||own(key)))) strip='<div class="mh-unk">'+o.custRow+'</div>';   /* Lieferanten/Systemmails: kein „Als Lead übernehmen“ */
  var tools=o.tools?'<div class="mh-tools">'+o.tools+'</div>':'';
  return '<section class="mhero" style="--mh:var(--'+tone+')"><div class="mh-chips">'+chips+'</div><h2 class="mh-subj">'+esc(m.subject||"(kein Betreff)")+'</h2>'+snd+ai+strip+tools+'</section>';
};
/* ---------- Absender einer Kundenakte zuordnen (weitere Ansprechperson, Simon 15.12.2026) ---------- */
var AS={key:"",name:"",q:""};
function asItems(){ var q=norm(AS.q), out=[], L=(F.D&&F.D.leads)||[], used={};
  L.forEach(function(l){ var t=[l.company,l.name,l.email].concat((l.persons||[]).map(function(p){ return p.name+" "+p.email; })).join(" ");
    if(l.contactId) used[String(l.contactId)]=1; if(q&&norm(t).indexOf(q)<0) return;
    out.push({k:"lead:"+l.id,t:l.company||l.name||l.email,s:[l.company&&l.name?l.name:"",l.email,(l.persons||[]).length?(l.persons.length+" weitere Person"+(l.persons.length>1?"en":"")):""].filter(Boolean).join(" · "),tag:"Kundenakte",at:l.updated||l.created||""}); });
  (CT.list||[]).forEach(function(c){ if(used[String(c.id)]) return; var em=c.email&&c.email.value||""; if(q&&norm(c.name+" "+em+" "+(c.nr||"")).indexOf(q)<0) return;
    out.push({k:"ct:"+c.id,t:c.name||em,s:[c.nr?"Kd.-Nr. "+c.nr:"",em].filter(Boolean).join(" · "),tag:"Kontakt",at:""}); });
  if(!q) out.sort(function(a,b){ return String(b.at).localeCompare(String(a.at)); });
  return out.slice(0,40); }
function asList(){ var it=asItems(); return it.length?it.map(function(x){ return '<button type="button" class="as-i" data-act="chpick:'+esc(x.k)+'"><span><b>'+esc(x.t)+'</b><small>'+esc(x.s)+'</small></span><i class="vl-p '+(x.tag==="Kundenakte"?"info":"done")+'">'+x.tag+'</i></button>'; }).join(""):'<div class="vl-mu" style="padding:10px">Nichts gefunden.</div>'; }
F.action("chas",function(mid){ var m=M.find?M.find(mid):null; if(!m) return; var cu=M.custOf(m)||{}, key=String(cu.addr||"").toLowerCase().trim(); if(!key){ F.toast("Keine Absender-Adresse",true); return; }
  var n=M.isSent(m)?m.toName:(addr(m.from)===key?m.fromName:"")||""; n=String(n).replace(/["']/g,"").trim(); if(n.indexOf("@")>-1) n="";
  AS={key:key,name:n,q:""}; ctWarm();
  F.modal('<h2 style="font-size:19px;margin:0 0 4px">Kundenakte zuordnen</h2><p class="muted small" style="margin:0 0 10px"><b>'+esc(n||key)+'</b>'+(n?' · '+esc(key):'')+' wird als weitere Ansprechperson gespeichert – Mails, Rechnungen und Aufträge der Firma erscheinen dann bei jeder Mail dieser Person.</p>'+
    '<label class="vl-fl"><span>Name der Person</span><input class="f" id="asName" value="'+esc(n)+'" placeholder="Vor- und Nachname"></label>'+
    '<div class="msearch" style="margin:10px 0 6px;max-width:none">'+F.svg("search")+'<input class="f" id="asQ" type="search" placeholder="Firma, Name oder E-Mail suchen" autocomplete="off"></div>'+
    '<div class="as-l" id="asL">'+asList()+'</div><div class="foot"><span></span><button type="button" class="btn" data-closemodal>Abbrechen</button></div>');
  setTimeout(function(){ var i=document.getElementById("asQ"); if(i) i.focus(); },30); });
F.listen("input","#asQ",function(el){ AS.q=el.value; var l=document.getElementById("asL"); if(l) l.innerHTML=asList(); });
function asDone(lead){ F.closeModal(); F.toast((AS.name||AS.key)+" gehört jetzt zu "+(lead.company||lead.name||"der Kundenakte")); CV.v=-1; F._forceRender=true; F.render(); }
function asAdd(lead){ var nm=(document.getElementById("asName")||{}).value; AS.name=String(nm||AS.name||"").trim();
  var ps=(lead.persons||[]).filter(function(p){ return String(p.email||"").toLowerCase()!==AS.key; }).concat([{name:AS.name,email:AS.key}]);
  return F.api("/admin/api/leads",{body:{op:"update",id:lead.id,patch:{persons:ps}}}).then(function(j){ if(!j||!j.ok){ F.toast("Zuordnen fehlgeschlagen: "+((j&&j.error)||""),true); return; } F.D.leads=j.leads; asDone(lead); }); }
F.action("chpick",function(arg){ var p=String(arg).split(":"), kind=p[0], id=p.slice(1).join(":"); if(!AS.key) return;
  if(kind==="lead"){ var l=((F.D&&F.D.leads)||[]).filter(function(x){ return x.id===id; })[0]; if(l) asAdd(l); return; }
  var c=(CT.list||[]).filter(function(x){ return String(x.id)===id; })[0]; if(!c) return;
  F.confirm("„"+(c.name||"Kontakt")+"“ hat noch keine Kundenakte. Jetzt eine anlegen und "+(AS.name||AS.key)+" als Ansprechperson eintragen?","Anlegen & zuordnen",function(){
    var before={}; ((F.D&&F.D.leads)||[]).forEach(function(l){ before[l.id]=1; });
    F.api("/admin/api/leads",{body:{op:"create",company:c.name||"",name:"",email:(c.email&&c.email.value)||"",phone:(c.phone&&c.phone.value)||"",topic:"Kunde",message:"",source:"Postfach"}}).then(function(j){
      if(!j||!j.ok){ F.toast("Anlegen fehlgeschlagen: "+((j&&j.error)||""),true); return; } F.D.leads=j.leads; var nl=(j.leads||[]).filter(function(l){ return !before[l.id]; })[0]; if(!nl) return;
      return F.api("/admin/api/leads",{body:{op:"update",id:nl.id,patch:{contactId:String(c.id)}}}).then(function(j2){ if(j2&&j2.ok) F.D.leads=j2.leads; var l2=(F.D.leads||[]).filter(function(l){ return l.id===nl.id; })[0]||nl; return asAdd(l2); }); }); }); });
F.action("chunas",function(arg){ var p=String(arg).split("|"), id=p[0], em=p.slice(1).join("|"), l=((F.D&&F.D.leads)||[]).filter(function(x){ return x.id===id; })[0]; if(!l) return;
  F.confirm(em+" von „"+(l.company||l.name)+"“ lösen?","Lösen",function(){ var ps=(l.persons||[]).filter(function(x){ return String(x.email||"").toLowerCase()!==em; });
    F.api("/admin/api/leads",{body:{op:"update",id:l.id,patch:{persons:ps}}}).then(function(j){ if(!j||!j.ok){ F.toast("Fehler: "+((j&&j.error)||""),true); return; } F.D.leads=j.leads; F.toast("Zuordnung gelöst"); CV.v=-1; F._forceRender=true; F.render(); }); }); });
F.action("chtog",function(){ F.ls(CHK,chOpen()?"0":"1"); F._forceRender=true; F.render(); });
F.action("chinv",function(arg){ var p=String(arg||"").split("|"), kind=p[0], key=p.slice(1).join("|"); if(!F.openInvoice) return; var k=akte(cOf(key));
  var pre={contactId:k.cid||undefined,contactName:k.name,email:k.email,address:[k.name,k.person?"z. Hd. "+k.person:"",k.street,[k.zip,k.city].filter(Boolean).join(" ")].filter(Boolean).join("\n"),uid:k.vat||undefined};
  if(kind==="offer") pre.kind="offer"; F.openInvoice(pre); });
var READ={};
function markRead(c){ if(READ[c.key+"|"+c.unread]||!c.unread) return; READ[c.key+"|"+c.unread]=1;
  var l=c.msgs.filter(function(m){ return !M.isSent(m)&&!m.read&&!m.local; });
  setTimeout(function(){ if(M.setRead) M.setRead(l,true); },1200); }

/* ---------- In die Postfach-Ansicht einhängen ---------- */
function hook(){
  var v=(F.views||[]).filter(function(x){ return x.id==="post"; })[0]; if(!v||v._vl) return !!v;
  var orig=v.render, origAfter=v.after; v._vl=true;
  v.render=function(){
    if(mode()==="verlauf") return vVerlauf();
    return orig.apply(this,arguments);
  };
  v.after=function(){
    if(mode()!=="verlauf"){ document.body.classList.remove("vl-read"); return origAfter&&origAfter.apply(this,arguments); }
    var S=M.store; if(!S.full&&!S.loading&&!S.err) M.loadFull(); else if(S.full&&!S.loading&&Date.now()-S.fullAt>60000) M.loadFull();
    /* nach dem Kern (scrollRestore setzt innere Bereiche zurück): neues Gespräch → ans Ende (neueste Mail), sonst Position halten */
    var fresh=UI.vscrollFor!==UI.vsel; UI.vscrollFor=UI.vsel;
    fitAll(); [60,400,1500,4000].forEach(function(ms){ setTimeout(fitAll,ms); });   /* Newsletter laden Bilder lange nach („interactive“) */   /* neu gezeichnete Rahmen (Auf-/Einklappen) behalten sonst die Starthöhe */
    setTimeout(function(){ var s=document.getElementById("vlS"); if(!s) return; if(fresh||UI.vscrollTop==null||UI.vstick!==false){ s.scrollTop=s.scrollHeight; UI.vstick=true; } else s.scrollTop=UI.vscrollTop; },0);
    document.body.classList.toggle("vl-read",window.innerWidth<=900&&!!UI.vsel);
  };
  return true;
}
if(!hook()) setTimeout(hook,0);
document.addEventListener("scroll",function(e){ var s=e.target; if(s&&s.id==="vlS"){ UI.vscrollTop=s.scrollTop; UI.vstick=s.scrollTop+s.clientHeight>=s.scrollHeight-40; } },true);

F.action("vmode",function(v){ UI.mview=v==="klassisch"?"klassisch":"verlauf"; F.ls(LSK,UI.mview); if(UI.mview==="verlauf") UI.msel=null; F._forceRender=true; F.render(); });
/* ---------- Mehrfachauswahl: erledigen / löschen (Simon 15.12.2026) ---------- */
function pickKeys(){ var by=convs().by; return Object.keys(UI.vpick||{}).filter(function(k){ return UI.vpick[k]&&by[k]; }); }
function pickN(){ return pickKeys().length; }
function bulkBar(list){ var n=pickN(); if(!n) return "";
  var all=list.slice(0,UI.vshow||80).every(function(c){ return UI.vpick[c.key]; });
  return '<div class="vl-bulk"><div class="vl-b1"><b>'+n+' ausgewählt</b><button type="button" class="link" data-act="vpickall">'+(all?"Keine auswählen":"Alle auswählen")+'</button><span class="vl-bsp"></span>'+
    '<button type="button" class="btn icon sm" data-act="vpickx" title="Auswahl aufheben" aria-label="Auswahl aufheben">'+F.svg("close")+'</button></div>'+
    '<div class="vl-b2"><button type="button" class="btn sm" data-act="vbdone">'+ic("check")+' Erledigen</button>'+
    '<button type="button" class="btn sm danger" data-act="vbdel">'+ic("trash")+' Löschen</button></div></div>'; }
F.action("vpick",function(k){ UI.vpick=UI.vpick||{}; if(UI.vpick[k]) delete UI.vpick[k]; else UI.vpick[k]=true; F.render(); });
F.action("vpickx",function(){ UI.vpick={}; F.render(); });
F.action("vpickall",function(){ var l=filtered().slice(0,UI.vshow||80), all=l.every(function(c){ return UI.vpick&&UI.vpick[c.key]; });
  UI.vpick={}; if(!all) l.forEach(function(c){ UI.vpick[c.key]=true; }); F.render(); });
F.action("vbdone",function(){ var ks=pickKeys(); if(!ks.length) return; var o=doneMap(), prev={}, now=Date.now();
  ks.forEach(function(k){ prev[k]=o[k]; o[k]=now; }); F.ls(DKEY,o); CV.v=-1; UI.vpick={};
  if(ks.indexOf(UI.vsel)>-1&&(UI.vfilt==="offen"||UI.vfilt==="wartet")) UI.vsel=null;
  F.toast(ks.length+(ks.length===1?" Gespräch":" Gespräche")+" erledigt",false,"Rückgängig",function(){ var p=doneMap(); ks.forEach(function(k){ if(prev[k]) p[k]=prev[k]; else delete p[k]; }); F.ls(DKEY,p); CV.v=-1; F.render(); });
  F._forceRender=true; F.render(); });
F.action("vbdel",function(){ var ks=pickKeys(); if(!ks.length||!M.trash) return; var by=convs().by, ids=[];
  ks.forEach(function(k){ by[k].msgs.forEach(function(m){ if(m&&m.id&&!m.local) ids.push(m.id); }); });
  F.confirm(ks.length+(ks.length===1?" Gespräch":" Gespräche")+" ("+ids.length+(ids.length===1?" Mail":" Mails")+", auch deine gesendeten) in den Papierkorb verschieben?","Löschen",function(){
    UI.vpick={}; if(ks.indexOf(UI.vsel)>-1) UI.vsel=null; M.trash(ids,{single:true}); CV.v=-1; F._forceRender=true; F.render(); },true); });
F.action("vsel",function(k){ UI.vsel=k; UI.vscrollTop=null; F._forceRender=true; F.render(); });
F.action("vdone",function(k){ var o=doneMap(), c=convs().by[k];
  if(c&&c.done&&c.at>=DONE_BEFORE){ delete o[k]; F.ls(DKEY,o); CV.v=-1; F.toast("Wieder offen"); F.render(); return; }
  if(c&&c.done){ F.toast("Gespräche vor November gelten automatisch als erledigt"); return; }
  o[k]=Date.now(); F.ls(DKEY,o); CV.v=-1;
  var nx=filtered().filter(function(x){ return x.key!==k; })[0]; if(UI.vfilt==="offen"||UI.vfilt==="wartet") UI.vsel=nx?nx.key:null;
  F.toast("Erledigt",false,"Rückgängig",function(){ var p=doneMap(); delete p[k]; F.ls(DKEY,p); CV.v=-1; UI.vsel=k; F.render(); }); F._forceRender=true; F.render(); });
F.action("vback",function(){ UI.vsel=null; UI.msel=null; F.render(); });
F.action("vfilt",function(k){ UI.vfilt=k; UI.vq=""; UI.vshow=80; F.render(); });
F.action("vmore",function(){ UI.vshow=(UI.vshow||80)+80; F.render(); });
F.action("vtxt",function(id){ UI.vtxt=UI.vtxt||{}; UI.vtxt[id]=!UI.vtxt[id]; F.render(); });
F.action("vexp",function(id){ var sc=document.getElementById("vlS"); if(sc){ UI.vscrollTop=sc.scrollTop; UI.vstick=false; } UI.vexp=UI.vexp||{}; UI.vexp[id]=!UI.vexp[id]; F.render(); });
F.action("vopen",function(id){ UI.mview="klassisch"; F.ls(LSK,"klassisch"); F._forceRender=true; M.open(id); });
F.action("vall",function(){ var c=convs().by[UI.vsel]; if(!c) return; UI.mview="klassisch"; F.ls(LSK,"klassisch"); UI.mq="von:"+c.key; UI.mfilt="all"; UI.mscope="all"; UI.msel=null; if(M.serverSearch) M.serverSearch(); F._forceRender=true; F.render(); });
F.action("vprord",function(id){ F.go("print"); setTimeout(function(){ if(F.actions.prord) F.actions.prord(id); },60); });
F.action("vpay",function(id){ var m=M.find(id); if(m) M.payIn(m,false); });
F.action("vmx",function(op){ var c=convs().by[UI.vsel], m=c&&c.lastIn; if(!m) return; UI.msel=m.id; F.actions.mx(op); });
F.action("vreply",function(){ var c=convs().by[UI.vsel], m=c&&c.lastIn; if(!m) return; var t=(document.getElementById("mqr")||{}).value||""; M.reply(m,"reply",t.trim()?t:null); });
F.action("vsend",function(){ var c=convs().by[UI.vsel], m=c&&c.lastIn; if(!m) return; M.quickReply(m); UI.vdraft=""; F.toast("Antwort an "+c.name+" wird gesendet"); setTimeout(function(){ F.render(); },400); });
/* Kundenakte: Bereiche auf/zu, Reiter, Kopieren, Bearbeiten + Speichern */
F.action("vsec",function(id){ UI.vsec=UI.vsec||{}; var el=document.querySelector('[data-act="vsec:'+id+'"]'), cur=el?el.getAttribute("aria-expanded")==="true":true; UI.vsec[id]=!cur; F.render(); });
F.action("vitab",function(t){ UI.vitab=t; UI.vimore=false; F.render(); });
F.action("vimore",function(){ UI.vimore=true; F.render(); });
F.action("vomore",function(){ UI.vomore=true; F.render(); });
F.action("vcopy",function(v){ var done=function(){ F.toast("Kopiert: "+String(v).replace(/\n/g,", ")); };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done,function(){ F.toast("Kopieren nicht möglich",true); }); });
F.action("vedit",function(k){ UI.vedit=UI.vedit===k?null:k; UI.vform={}; UI.vformKey=k; if(UI.vedit) ctWarm(); F._forceRender=true; F.render(); if(CT.list) setTimeout(function(){ var i=document.querySelector('.vl-form [data-vf]'); if(i) i.focus(); },30); });
F.action("vnewinv",function(kind){ var c=convs().by[UI.vsel]; if(!c||!F.openInvoice) return; var k=akte(c);
  var pre={contactId:k.cid||undefined,contactName:k.name,email:k.email,address:[k.name,k.person?"z. Hd. "+k.person:"",k.street,[k.zip,k.city].filter(Boolean).join(" ")].filter(Boolean).join("\n"),uid:k.vat||undefined};
  if(kind==="offer") pre.kind="offer"; F.openInvoice(pre); });
F.action("vsave",function(key,btn){
  var c=cOf(key), k=akte(c), v={};
  document.querySelectorAll(".vl-form [data-vf]").forEach(function(i){ v[i.getAttribute("data-vf")]=String(i.value||"").trim(); });
  if(!v.name){ F.toast("Bitte einen Namen eintragen",true); return; }
  if(btn) btn.disabled=true;
  var jobs=[], ct=k.ct;
  if(ct||!k.lead){
    jobs.push(F.api("/admin/api/sev/contact",{body:{confirm:true,id:ct?ct.id:"",person:!!(ct&&ct.person),name:v.name,cat:ct?ct.cat:"3",timeToPay:ct?ct.timeToPay:"",email:v.email,emailCur:ct?ct.email:null,phone:v.phone,phoneCur:ct?ct.phone:null,vat:v.vat,note:v.note,
      address:{id:ct&&ct.address&&ct.address.id,street:v.street,zip:v.zip,city:v.city,country:ct&&ct.address&&ct.address.country}}}).then(function(j){ return j&&j.ok?"Kontakt":Promise.reject((j&&j.error)||"Kontakt"); }));
  }
  if(k.lead){ var patch={company:k.lead.company?v.name:(k.lead.company||""),email:v.email,phone:v.phone};
    if("person" in v) patch.name=v.person||k.lead.name; else if(!k.lead.company) patch.name=v.name;
    jobs.push(F.api("/admin/api/leads",{body:{op:"update",id:k.lead.id,patch:patch}}).then(function(j){ if(j&&j.ok){ F.D.leads=j.leads; return "Kundenakte"; } return Promise.reject((j&&j.error)||"Kundenakte"); })); }
  Promise.all(jobs).then(function(r){ UI.vedit=null; UI.vform={}; F.toast("Gespeichert ("+r.join(" + ")+")"); CT.list=null; ctWarm(true); if(F.loadMeta) try{ F.loadMeta(function(){ F.render(); },true); }catch(e){} F._forceRender=true; F.render(); })
    .catch(function(e){ if(btn) btn.disabled=false; F.toast("Speichern fehlgeschlagen: "+e,true); });
});
F.listen("input",".vl-form [data-vf]",function(el){ UI.vform=UI.vform||{}; UI.vform[el.getAttribute("data-vf")]=el.value; });
F.listen("keydown",".vl-form [data-vf]",function(el,e){ if(e.key==="Enter"&&el.tagName==="INPUT"){ e.preventDefault(); var b=document.querySelector('[data-act^="vsave:"]'); if(b) b.click(); } else if(e.key==="Escape"){ UI.vedit=null; F.render(); } });
F.listen("input","#vq",function(el){ UI.vq=el.value; UI.vshow=80; F.render(); });
F.listen("input",".vl-comp #mqr",function(el){ UI.vdraft=el.value; UI.vdraftFor=UI.vsel; UI.mqr=el.value; UI.mqrFor=UI.msel; });
F.listen("keydown",".vl-comp #mqr",function(el,e){ if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)){ e.preventDefault(); F.actions.vsend(); } });

F.css([
'.mhero{flex:none;height:max-content;min-height:max-content;position:relative;margin:4px 0 14px;padding:20px 22px 18px;border-radius:22px;overflow:hidden;background:radial-gradient(120% 150% at 0% 0%,color-mix(in srgb,var(--mh) 26%,transparent),transparent 58%),radial-gradient(90% 130% at 100% 0%,color-mix(in srgb,var(--glow) 22%,transparent),transparent 62%),var(--panel);box-shadow:var(--card-sh);display:flex;flex-direction:column;gap:12px}',
'.mh-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.mh-chips:empty{display:none}.mh-k{background:color-mix(in srgb,var(--glow) 18%,transparent);color:var(--glow)}',
'.mh-subj{margin:0;font-size:24px;line-height:1.22;font-weight:800;letter-spacing:-.02em;overflow-wrap:anywhere;text-wrap:balance}',
'.mh-snd{display:flex;align-items:center;gap:14px}.mh-snd .mav.lg{width:52px;height:52px;border-radius:17px;font-size:19px}',
'.mh-w{display:flex;flex-direction:column;min-width:0;flex:1}.mh-w b{font-size:15.5px;overflow-wrap:anywhere}.mh-co{font-weight:600;color:var(--ink-2)}.mh-w>span{font-size:12.5px;color:var(--ink-3);overflow-wrap:anywhere}.mh-w .raddr{font-size:12.5px}',
'.mh-d{text-align:right;font-size:12px;color:var(--ink-3);flex:none}.mh-d b{display:block;color:var(--ink);font-size:13px;font-weight:700}',
'.mh-ai{display:flex;gap:10px;align-items:flex-start;border-left:3px solid var(--glow);padding:8px 12px;background:color-mix(in srgb,var(--glow) 9%,transparent);border-radius:0 12px 12px 0;font-size:13.5px;line-height:1.45;color:var(--ink-2)}',
'.mh-ai>svg{width:16px;height:16px;flex:none;margin-top:2px;color:var(--glow)}.mh-ai b{color:var(--glow)}.mh-mu{color:var(--ink-3)}.mh-dl{font-style:normal;font-weight:700;color:var(--bad);margin-left:4px}',
'.mh-strip{display:flex;align-items:center;gap:20px;flex-wrap:wrap;padding:11px 14px;border-radius:16px;background:color-mix(in srgb,var(--sunk) 75%,transparent);backdrop-filter:blur(6px)}',
'.mh-kpi{display:flex;flex-direction:column}.mh-kpi small{font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ink-3)}.mh-kpi b{font-size:16px;font-variant-numeric:tabular-nums;white-space:nowrap}',
'.mh-kpi.warn b{color:var(--warn)}.mh-kpi.bad b{color:var(--bad)}.mh-kpi.info b{color:var(--glow)}.mh-sp{flex:1}',
'.mh-acts{display:flex;gap:5px;align-items:center;flex-wrap:wrap}.mh-acts .ch-ab{background:var(--panel)}.mh-acts .ch-ab.pri{background:var(--glow);color:var(--on-glow,#fff)}',
'.ch.ch-in{margin:0;box-shadow:none;background:transparent;padding:2px 0 0}',
'.mh-unk .rcust{margin:0}',
'.mh-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding-top:10px;border-top:1px solid color-mix(in srgb,var(--ink) 9%,transparent)}',
'.mh-tools .attbox,.mh-tools .attl,.mh-tools .atth,.mh-tools .kibar{display:contents}.mh-tools .atth>span:first-child{display:none}',
'.mh-tools .atta{display:inline-flex;gap:10px;font-size:12px;order:5}.mh-tools .atta .link{font-size:12px}',
'.mh-tools .att{height:32px;border-radius:99px;font-size:12.5px;align-items:center;background:var(--panel);box-shadow:0 0 0 1px var(--line)}',
'.mh-tools .att>a:first-child{padding:0 10px!important;gap:6px;display:inline-flex;align-items:center;height:100%}.mh-tools .att .nm{max-width:190px}',
'.mh-tools .att>:not(:first-child){display:none}.mh-tools .att:hover>:not(:first-child),.mh-tools .att:focus-within>:not(:first-child){display:inline-flex}',
'.mh-tools .kibar-t,.mh-tools .kibar>.btn{display:none}',   /* KI-Knöpfe sind oben in der Werkzeugleiste („KI“) */
'.mh-tools:not(:has(.att,.kisum,.bad-t,.atta)){display:none}',
'.rin>.mhero:first-child{margin:-22px -26px 2px;border-radius:0 0 24px 24px;box-shadow:0 10px 24px -18px rgba(0,0,0,.45)}',
'.rtool:has(+.rin>.mhero){border-bottom-color:transparent;background:color-mix(in srgb,var(--glow) 6%,var(--panel))}',
'@media (max-width:900px){.rin>.mhero:first-child{margin:-18px -16px 2px;border-radius:0 0 20px 20px}}',
'.mh-tools .kisum,.mh-tools .kioffer,.mh-tools .bad-t{flex-basis:100%}',
'.mh-tools .rk-mb{margin:0;padding:3px 4px 3px 10px;border-radius:99px;font-size:12.5px;gap:8px;min-height:32px}.mh-tools .rk-mb .rk-btn{min-height:26px}',
'@media (hover:none){.mh-tools .att>:not(:first-child){display:inline-flex}}',
'@media (max-width:1100px){.mh-last{display:none}.mh-acts .ch-ab:not(.ic):not(.pri) span{display:none}.mh-acts .ch-ab:not(.ic):not(.pri){width:34px;padding:0;justify-content:center}}',
'@media (max-width:700px){.mhero{padding:16px}.mh-subj{font-size:20px}.mh-d{display:none}.mh-strip{gap:12px}}',
'.as-l{display:flex;flex-direction:column;gap:4px;max-height:min(52vh,460px);overflow:auto;margin:0 -4px;padding:0 4px}',
'.as-i{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;border:0;background:var(--sunk);color:var(--ink);font:inherit;border-radius:12px;padding:9px 12px;cursor:pointer}',
'.as-i:hover{background:var(--hover,var(--line))}.as-i>span{display:flex;flex-direction:column;min-width:0}.as-i b{font-size:13.5px}.as-i small{font-size:12px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.ch-un{font-size:12px;margin-left:6px}',
'.ch{background:var(--panel);border-radius:18px;box-shadow:var(--card-sh);padding:14px 16px;margin:12px 0 14px;display:flex;flex-direction:column;gap:12px}',
'.ch-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}',
'.ch-id{display:flex;flex-direction:column;gap:2px;min-width:140px;flex:1}.ch-id b{font-size:16px;line-height:1.25}.ch-id>span{font-size:12.5px;color:var(--ink-3)}.ch-id i{font-style:normal;margin-left:4px}',
'.ch-kpi{display:flex;gap:6px}.ch-kpi>div{background:var(--sunk);border-radius:12px;padding:6px 10px;min-width:78px}.ch-kpi small{display:block;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-3)}.ch-kpi b{font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}.ch-kpi em{font-style:normal;font-size:11px;font-weight:600;color:var(--ink-3)}',
'.ch-kpi .warn{background:var(--warn-soft)}.ch-kpi .warn b{color:var(--warn)}.ch-kpi .bad{background:var(--bad-soft)}.ch-kpi .bad b{color:var(--bad)}',
'.ch-acts{display:flex;gap:4px;align-items:center}',
'.ch-ab{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border-radius:999px;border:0;background:var(--sunk);color:var(--ink);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;text-decoration:none;white-space:nowrap}',
'.ch-ab:hover{background:var(--hover,var(--line))}.ch-ab svg{width:15px;height:15px}.ch-ab.ic{width:34px;padding:0;justify-content:center}.ch-ab.ic span:not(.ch-chev){display:none}.ch-ab.on{background:var(--glow);color:var(--on-glow,#fff)}',
'.ch-chev{display:inline-flex;transition:transform .15s}.ch-chev.up{transform:rotate(180deg)}',
'.ch-data{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
'.ch-d{display:inline-flex;align-items:center;gap:6px;max-width:100%;background:var(--sunk);border-radius:999px;padding:5px 6px 5px 11px;font-size:13px}',
'.ch-d>svg{width:14px;height:14px;flex:none;color:var(--ink-3)}.ch-d a,.ch-d>span{color:var(--ink);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ch-d a:hover{text-decoration:underline}',
'.ch-cp{border:0;background:transparent;color:var(--ink-3);width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;opacity:.55}.ch-cp:hover{opacity:1;background:var(--panel)}.ch-cp svg{width:13px;height:13px}',
'.ch-add{display:inline-flex;align-items:center;gap:5px;border:1px dashed var(--line,#cfd3db);background:transparent;color:var(--ink-2);border-radius:999px;padding:5px 11px;font:inherit;font-size:12.5px;cursor:pointer}.ch-add svg{width:13px;height:13px}',
'.ch-note{flex-basis:100%;font-size:12.5px;color:var(--ink-2);background:var(--warn-soft);border-radius:10px;padding:6px 10px}',
'.vl-form.ch-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 10px}.ch-form .w2{grid-column:span 2}.ch-form .w3{grid-column:1/-1}',
'.ch-more{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:14px;border-top:1px solid var(--line,rgba(0,0,0,.06));padding-top:12px}.ch-more.one{grid-template-columns:minmax(0,1fr)}',
'.ch-col{min-width:0;display:flex;flex-direction:column}.ch-h{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--ink-3);margin:2px 0 4px}.ch-col .ch-h~.ch-h{margin-top:12px}',
'@media (max-width:1100px){.ch-more{grid-template-columns:minmax(0,1fr)}.ch-ab:not(.ic) span{display:none}.ch-ab:not(.ic){width:34px;padding:0;justify-content:center}}',
'@media (max-width:700px){.ch-kpi{order:5;width:100%}.ch-kpi>div{flex:1}.vl-form.ch-form{grid-template-columns:minmax(0,1fr)}.ch-form .w2,.ch-form .w3{grid-column:auto}}',
'.vl-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 12px}',
'.vl-top .mchips{margin:0;padding:0}',
'.vl-mode{display:inline-flex;background:var(--sunk);border-radius:999px;padding:3px;gap:2px}',
'.vl-mode button{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--ink-2);font:inherit;font-size:13px;font-weight:600;padding:6px 12px;border-radius:999px;cursor:pointer}',
'.vl-mode button svg{width:15px;height:15px}',
'.vl-mode button[aria-pressed="true"]{background:var(--panel-solid,var(--panel));color:var(--ink);box-shadow:var(--card-sh)}',
'.vl{display:grid;grid-template-columns:minmax(240px,300px) minmax(0,1fr) minmax(220px,280px);grid-template-rows:minmax(0,1fr);gap:16px;align-items:stretch;height:calc(100vh - 230px);min-height:520px}',
'.vl-l,.vl-t,.vl-r{min-width:0;min-height:0}',
'.vl-cs,.vl-ts,.vl-r{overscroll-behavior:contain}',
'.vl-l{display:flex;flex-direction:column;gap:10px}',
'.vl-l .msearch{flex:none}',
'.vl-cs{overflow:auto;display:flex;flex-direction:column;gap:4px;padding:2px 4px 12px 2px;flex:1}',
'.vl-c{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:transparent;color:var(--ink);font:inherit;padding:10px;border-radius:16px;cursor:pointer}',
'.vl-c:hover{background:var(--hover,var(--sunk))}',
'.vl-c.on{background:var(--panel);box-shadow:var(--card-sh),0 0 0 2px var(--glow)}',
'.vl-c .mav{flex:none}',
'.vl-ck{flex:none;width:20px;height:20px;border-radius:6px;border:1.5px solid var(--line,#c9cdd6);display:inline-flex;align-items:center;justify-content:center;margin-right:-2px;opacity:0;transition:opacity .12s;background:var(--panel)}',
'.vl-ck svg{width:14px;height:14px}',
'.vl-c:hover .vl-ck,.vl-cs.picking .vl-ck,.vl-c.pk .vl-ck{opacity:1}',
'.vl-c.pk .vl-ck{background:var(--glow);border-color:var(--glow);color:var(--on-glow,#fff)}',
'.vl-c.pk{background:var(--sunk)}',
'.vl-bulk{display:flex;flex-direction:column;gap:8px;padding:8px 10px;border-radius:14px;background:var(--panel);box-shadow:var(--card-sh);font-size:13px}',
'.vl-b1{display:flex;align-items:center;gap:10px;white-space:nowrap}.vl-b1 .vl-bsp{flex:1}',
'.vl-b2{display:flex;gap:8px}.vl-b2 .btn{flex:1;justify-content:center}.vl-bulk .btn svg{width:15px;height:15px}',
'@media (hover:none){.vl-ck{opacity:1}}',
'.vl-cw{display:flex;flex-direction:column;min-width:0;flex:1}',
'.vl-cn{font-weight:650;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-c.un .vl-cn{font-weight:800}',
'.vl-cl{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-cr{display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:11.5px;color:var(--ink-3);flex:none}',
'.vl-p{font-size:10.5px;font-weight:700;border-radius:999px;padding:1px 7px;white-space:nowrap}',
'.vl-p.done{background:var(--sunk);color:var(--ink-3)}.vl-done.on{background:var(--ok-soft);color:var(--ok)}.vl-done svg{width:14px;height:14px}',
'.vl-p.glow{background:var(--glow);color:var(--on-glow,#fff)}.vl-p.warn{background:var(--warn-soft);color:var(--warn)}.vl-p.ok{background:var(--ok-soft);color:var(--ok)}.vl-p.bad{background:var(--bad-soft);color:var(--bad)}.vl-p.info{background:var(--glow-soft);color:var(--glow)}',
'.vl-more{margin:6px auto}',
'.vl-t{background:var(--panel);border-radius:var(--r-card,22px);box-shadow:var(--card-sh);display:flex;flex-direction:column;overflow:hidden}',
'.vl-th{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}',
'.vl-th .vl-back{display:none}',
'.vl-tw{display:flex;flex-direction:column;min-width:0;flex:1}.vl-tw b{font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vl-tw span{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-ts{flex:1;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px}',
'.vl-day{text-align:center;margin:6px 0}.vl-day span{font-size:11.5px;font-weight:600;color:var(--ink-3);background:var(--sunk);border-radius:999px;padding:4px 12px}',
'.vl-b{max-width:min(78%,640px);border-radius:18px;padding:10px 14px;font-size:14px;line-height:1.5;overflow-wrap:anywhere}',
'.vl-b.in{background:var(--sunk);border-bottom-left-radius:6px;align-self:flex-start}',
'.vl-b.out{background:var(--glow);color:var(--on-glow,#fff);border-bottom-right-radius:6px;align-self:flex-end}',
'.vl-b.rich{width:min(100%,760px);max-width:min(100%,760px);padding:10px 10px 8px}',
'.vl-rf{background:#fff;border-radius:12px;overflow:hidden;margin:4px 0 2px}.vl-rf iframe.mframe{display:block;width:100%;height:260px;border:0;background:#fff}',
'.vl-b.rich.out .vl-rf{box-shadow:0 0 0 1px rgba(255,255,255,.25)}',
'.vl-rf{position:relative}.vl-rf.cl{max-height:300px}.vl-rf.cl.short{max-height:none}',
'.vl-rf.cl:not(.short)::after{content:"";position:absolute;left:0;right:0;bottom:0;height:90px;background:linear-gradient(rgba(255,255,255,0),#fff 85%);pointer-events:none}',
'.vl-rfm{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);z-index:1;border:1px solid #d9dde6;background:#fff;color:#1b2420;border-radius:99px;padding:6px 14px;font:600 12.5px/1.2 inherit;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12)}',
'.vl-rfm:hover{background:#f3f5f9}.vl-rf.short .vl-rfm,.vl-rf:not(.cl) .vl-rfm{display:none}',
'.vl-bs{font-size:12px;font-weight:700;opacity:.75;margin-bottom:3px}',
'.vl-bm{font-size:11px;opacity:.7;margin-top:6px}.vl-bm .link{font-size:11px;color:inherit;text-decoration:underline;background:none;border:0;padding:0;cursor:pointer;font-weight:600}',
'.vl-atts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
'.vl-att{display:inline-flex;align-items:center;gap:8px;background:var(--panel);color:var(--ink);text-decoration:none;border-radius:12px;padding:6px 10px 6px 6px;font-size:12.5px;max-width:100%}',
'.vl-att span:last-child{display:flex;flex-direction:column;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.vl-att small{color:var(--ink-3);font-size:11px}',
'.vl-ai{background:var(--bad);color:#fff;font-size:9.5px;font-weight:800;border-radius:6px;padding:5px 5px;flex:none}',
'.vl-ev{align-self:center;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12.5px;border-radius:999px;padding:6px 12px;border:1px solid var(--line);background:transparent;color:var(--ink-2);cursor:pointer;max-width:100%}',
'.vl-ev svg{width:14px;height:14px;flex:none}.vl-ev span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-ev.ok{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 35%,transparent)}.vl-ev.bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 35%,transparent)}.vl-ev.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 35%,transparent)}',
'.vl-ki{padding:0 16px}',
'.vl-comp{border-top:1px solid var(--line);padding:12px 14px;display:flex;flex-direction:column;gap:8px}',
'.vl-comp textarea{width:100%;resize:vertical;min-height:64px;border:0;border-radius:14px;background:var(--sunk);color:var(--ink);font:inherit;font-size:14px;padding:10px 12px}',
'.vl-cb{display:flex;align-items:center;gap:8px}.vl-cb .vl-mu{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-mu{color:var(--ink-3);font-size:12.5px}',
'.vl-r{overflow:auto;display:flex;flex-direction:column;gap:12px;padding-bottom:12px}',
'.vl-s{background:var(--panel);border-radius:20px;box-shadow:var(--card-sh);padding:14px 16px;display:flex;flex-direction:column;gap:4px}',
'.vl-s h4{margin:0 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);font-weight:700}',
'.vl-s b{font-size:14.5px}',
'.vl-sa{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}',
'.vl-sr{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;border:0;background:var(--sunk);color:var(--ink);font:inherit;border-radius:12px;padding:8px 10px;cursor:pointer;margin-top:4px}',
'.vl-sr>span:first-child{display:flex;flex-direction:column;min-width:0}.vl-sr b{font-size:13px}.vl-sr small{font-size:11.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-sr .money.bad{color:var(--bad)}.vl-sr svg{width:14px;height:14px;transform:rotate(-90deg);color:var(--ink-3)}',
'.vl-row{display:flex;justify-content:space-between;font-size:13px;margin-top:8px}.vl-row span{color:var(--ink-3)}',
/* Kundenakte */
'.vl-r{gap:10px}',
'.vl-s{padding:0;gap:0;transition:box-shadow .2s}',
'.vl-s:hover{box-shadow:var(--card-sh-hi,var(--card-sh))}',
'.vl-sh{display:flex;align-items:center;justify-content:space-between;width:100%;background:none;border:0;color:inherit;font:inherit;padding:13px 16px;cursor:pointer;text-align:left}',
'.vl-sh h4{margin:0;display:flex;align-items:center;gap:6px}',
'.vl-sh svg{width:15px;height:15px;color:var(--ink-3);transition:transform .25s}',
'.vl-s:not(.open) .vl-sh svg{transform:rotate(-90deg)}',
'.vl-sb{display:grid;grid-template-rows:0fr;transition:grid-template-rows .25s ease}.vl-s.open .vl-sb{grid-template-rows:1fr}',
'.vl-sb>div{overflow:hidden;min-height:0;padding:0 16px}.vl-s.open .vl-sb>div{padding-bottom:14px}',
'.vl-cnt{font-size:10.5px;font-weight:700;background:var(--sunk);color:var(--ink-2);border-radius:999px;padding:1px 7px;letter-spacing:0;text-transform:none}',
'.vl-card{padding:16px}',
'.vl-ah{display:flex;align-items:center;gap:12px}',
'.vl-aw{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}.vl-aw b{font-size:16px;line-height:1.25}.vl-aw>span{font-size:12px;color:var(--ink-3)}.vl-aw .vl-p{align-self:flex-start;margin-top:2px}',
'.vl-pen{flex:none;transition:transform .15s,background .15s}.vl-pen:hover{transform:rotate(-8deg) scale(1.06)}.vl-pen.on{background:var(--glow-soft);color:var(--glow)}',
'.vl-q{display:grid;grid-template-columns:repeat(auto-fit,minmax(54px,1fr));gap:6px;margin:14px 0 4px}',
'.vl-qb{display:flex;flex-direction:column;align-items:center;gap:4px;border:0;background:var(--sunk);color:var(--ink);font:inherit;font-size:11px;font-weight:600;border-radius:14px;padding:9px 4px;cursor:pointer;text-decoration:none;transition:transform .12s,background .15s,color .15s}',
'.vl-qb svg{width:17px;height:17px}.vl-qb:hover{background:var(--glow-soft);color:var(--glow);transform:translateY(-2px)}.vl-qb:active{transform:scale(.96)}',
'.vl-data{margin-top:10px;display:flex;flex-direction:column;gap:2px}',
'.vl-kv{display:grid;grid-template-columns:22px minmax(0,1fr) auto;grid-template-areas:"i l c" "i v c";column-gap:8px;align-items:center;padding:7px 6px;border-radius:12px;transition:background .15s}',
'.vl-kv:hover{background:var(--sunk)}',
'.vl-ki2{grid-area:i;color:var(--ink-3);display:flex}.vl-ki2 svg{width:16px;height:16px}',
'.vl-kl{grid-area:l;font-size:10.5px;color:var(--ink-3);text-transform:uppercase;letter-spacing:.06em;font-weight:700}',
'.vl-kvv{grid-area:v;font-size:13.5px;color:var(--ink);text-decoration:none;overflow-wrap:anywhere;line-height:1.4}a.vl-kvv:hover{color:var(--glow);text-decoration:underline}',
'.vl-cp{grid-area:c;border:0;background:none;color:var(--ink-3);cursor:pointer;padding:4px;border-radius:8px;opacity:0;transition:opacity .15s}.vl-kv:hover .vl-cp{opacity:1}.vl-cp:hover{color:var(--glow);background:var(--glow-soft)}.vl-cp svg{width:14px;height:14px}',
'@media (hover:none){.vl-cp{opacity:1}}',
'.vl-note{font-size:12.5px;color:var(--ink-2);background:var(--warn-soft);border-radius:12px;padding:8px 10px;margin-top:4px;white-space:pre-wrap}',
'.vl-add{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin-top:8px;border:1px dashed var(--line-2,var(--line));background:none;color:var(--ink-2);font:inherit;font-size:12.5px;border-radius:12px;padding:8px;cursor:pointer}.vl-add:hover{border-color:var(--glow);color:var(--glow)}.vl-add svg{width:14px;height:14px}',
'.vl-form{display:flex;flex-direction:column;gap:8px;animation:vlIn .2s ease}',
'@keyframes vlIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}',
'.vl-fl{display:flex;flex-direction:column;gap:3px}.vl-fl>span{font-size:10.5px;color:var(--ink-3);text-transform:uppercase;letter-spacing:.06em;font-weight:700}',
'.vl-fl .f{height:36px;border-radius:10px;font-size:13.5px}.vl-fl textarea.f{height:auto;min-height:56px;padding-top:8px}',
'.vl-f2{display:grid;grid-template-columns:90px minmax(0,1fr);gap:8px}',
'.vl-fa{display:flex;align-items:center;gap:6px;margin-top:4px}.vl-fa .vl-mu{flex:1;font-size:11.5px}',
'.vl-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}',
'.vl-kpi>div{background:var(--panel);box-shadow:var(--card-sh);border-radius:16px;padding:9px 10px;display:flex;flex-direction:column;gap:2px;min-width:0}',
'.vl-kpi>div:first-child{background:var(--glow);color:var(--on-glow,#fff)}.vl-kpi>div:first-child small{color:inherit;opacity:.8}',
'.vl-kpi small{font-size:10.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vl-kpi b{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-kpi .warn b{color:var(--warn)}.vl-kpi .bad b{color:var(--bad)}',
'.vl-tabs{display:flex;gap:4px;background:var(--sunk);border-radius:999px;padding:3px;margin-bottom:6px}',
'.vl-tab{flex:1;border:0;background:none;color:var(--ink-2);font:inherit;font-size:11.5px;font-weight:600;padding:5px 4px;border-radius:999px;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s}',
'.vl-tab i{font-style:normal;font-size:10px;opacity:.7}.vl-tab[aria-pressed="true"]{background:var(--panel-solid,var(--panel));color:var(--ink);box-shadow:var(--card-sh)}',
'.vl-sr{transition:transform .12s,background .15s}.vl-sr:hover{background:var(--hover,var(--sunk));transform:translateX(2px)}',
'.vl-ir{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex:none}.vl-ir .money{font-size:13px;font-weight:700}',
'.vl-inv b{font-size:13px}',
'.vl-empty{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;color:var(--ink-3);padding:40px 16px;font-size:13px}.vl-empty b{color:var(--ink);font-size:15px}.vl-empty svg{width:28px;height:28px}',
'.vl-none{align-items:center;justify-content:center}',
'@media (max-width:1250px){.vl{grid-template-columns:minmax(220px,280px) minmax(0,1fr)}.vl-r{display:none}}',
'@media (max-width:900px){.vl{grid-template-columns:minmax(0,1fr);grid-template-rows:auto;height:auto;min-height:0}.vl-l{height:auto}.vl-cs{overflow:visible}.vl.sel .vl-l{display:none}.vl:not(.sel) .vl-t{display:none}',
'  .vl-t{height:calc(100vh - 150px)}.vl-th .vl-back{display:inline-flex}.vl-b{max-width:88%}.vl-cb .vl-mu{display:none}',
'  body.vl-read .vl-top{display:none}}'
].join("\n"));
})();
