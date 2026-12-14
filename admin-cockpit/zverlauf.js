/* Postfach „Kunden-Verlauf“ (Simon 14.12.2026: Variante B gewählt).
   Links Gespräche je Kunde (Adresse), Mitte der Verlauf wie im Chat (Mails + Druckaufträge), rechts Kunde, Druckaufträge, Geld, Aufträge.
   Hängt sich an die Postfach-Ansicht (post.js) und nutzt deren Daten/Aktionen über FSC.M; „Klassisch“ zeigt die bisherige Ansicht.
   Lädt alphabetisch nach post*.js, vor zz-*.js. */
(function(){
"use strict";
var F=window.FSC; if(!F||!F.M) return;
var M=F.M, UI=F.UI, esc=F.esc;
var LSK="fsc_mview";
function mode(){ if(UI.mview) return UI.mview; var v=F.ls(LSK); UI.mview=v==="klassisch"?"klassisch":"verlauf"; return UI.mview; }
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
    c.state=c.auto?"auto":(!c.answered?"offen":"wartet");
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
    if(f==="offen") return c.state==="offen";
    if(f==="wartet") return c.state==="wartet";
    return true;
  });
}

/* ---------- Druckaufträge (eigener, seltener Abruf) ---------- */
var PS={at:0,busy:false,orders:[]};
function prWarm(){ if(PS.busy||Date.now()-PS.at<180000) return; PS.busy=true;
  F.api("/admin/api/print/state").then(function(j){ PS.busy=false; PS.at=Date.now(); PS.orders=(j&&j.orders)||[]; if(F.current==="post"&&mode()==="verlauf") F.render(); }).catch(function(){ PS.busy=false; PS.at=Date.now(); }); }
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
      m._loading=false; if(F.current==="post"&&mode()==="verlauf") F.render(); }).catch(function(){ LOADQ--; m._loading=false; m._err="nicht geladen"; }); });
}

/* ---------- Darstellung ---------- */
function stPill(c){ if(c.unread) return '<span class="vl-p glow">'+c.unread+' neu</span>'; if(c.state==="offen") return '<span class="vl-p warn">offen</span>'; if(c.state==="wartet") return '<span class="vl-p ok">beantwortet</span>'; return ''; }
function convRow(c,sel){
  var last=c.last, prev=(c.mine?"Du: ":"")+(last.subject?last.subject:"")+(last.preview?" · "+String(last.preview).slice(0,80):"");
  return '<button type="button" class="vl-c'+(sel?" on":"")+(c.unread?" un":"")+'" data-act="vsel:'+esc(c.key)+'"'+(sel?' aria-current="true"':'')+'>'+M.av(c.name,c.key)+
    '<span class="vl-cw"><span class="vl-cn">'+esc(c.name)+'</span><span class="vl-cl">'+esc(prev)+'</span></span>'+
    '<span class="vl-cr"><span>'+esc(M.fmtMailDate(last.date))+'</span>'+stPill(c)+'</span></button>';
}
function bubble(m){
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
function sideHtml(c){
  var w=F.who?F.who({email:c.key}):null, ld=w&&w.lead, ct=w&&w.contact, out=[];
  var nm=(ld&&(ld.company||ld.name))||(ct&&ct.name)||c.name;
  out.push('<div class="vl-s"><h4>Kunde</h4><b>'+esc(nm)+'</b>'+(ld&&ld.company&&ld.name?'<div class="vl-mu">'+esc(ld.name)+'</div>':'')+'<div class="vl-mu">'+esc(c.key)+'</div>'+
    (ld&&ld.phone?'<div class="vl-mu">'+esc(ld.phone)+'</div>':'')+
    '<div class="vl-sa">'+(ld?'<button type="button" class="btn sm" data-act="lead:'+esc(ld.id)+'">Kundenakte</button>':(c.lastIn&&!c.auto?'<button type="button" class="btn sm" data-act="mlead:'+esc(c.lastIn.id)+'">Als Lead übernehmen</button>':''))+
    (ct&&ct.id?'<button type="button" class="btn sm" data-act="mct:'+esc(ct.id)+'">Kontakt</button>':'')+'</div></div>');
  var os=ordersOf(c.key);
  if(os.length) out.push('<div class="vl-s"><h4>Druckaufträge</h4>'+os.slice(0,5).map(function(o){
    return '<button type="button" class="vl-sr" data-act="vprord:'+esc(o.id)+'"><span><b>'+esc(o.nr||"")+'</b><small>'+esc(o.product||"")+(o.gross?" · "+esc(F.eur(o.gross)):"")+'</small></span><span class="vl-p '+pTone(o)+'">'+esc(pStat(o))+'</span></button>'; }).join("")+(os.length>5?'<div class="vl-mu">+ '+(os.length-5)+' weitere</div>':'')+'</div>');
  else if(PS.busy) out.push('<div class="vl-s"><h4>Druckaufträge</h4><div class="vl-mu">wird geladen …</div></div>');
  var inv=M.openInv?M.openInv(w):[];
  if(inv.length){ var sum=inv.reduce(function(s,i){ return s+(+i.open||0); },0);
    out.push('<div class="vl-s"><h4>Geld</h4>'+inv.slice(0,4).map(function(i){ return '<button type="button" class="vl-sr" data-act="fin:invd:'+esc(i.id)+'"><span><b>'+esc(i.nr||"Rechnung")+'</b><small>'+(i.overdue?"überfällig":"offen")+'</small></span><span class="money'+(i.overdue?" bad":"")+'">'+esc(F.eur(+i.open||0))+'</span></button>'; }).join("")+
      (inv.length>1?'<div class="vl-row"><span>Offen gesamt</span><b>'+esc(F.eur(sum))+'</b></div>':'')+
      (c.lastIn?'<div class="vl-sa"><button type="button" class="btn sm" data-act="vpay:'+esc(c.lastIn.id)+'">Zahlung erfassen</button></div>':'')+'</div>'); }
  var pj=((w&&w.projects)||[]).filter(function(p){ return p&&p.status!=="abgeschlossen"&&p.id!=="pdruckshop"; });
  if(pj.length) out.push('<div class="vl-s"><h4>Aufträge</h4>'+pj.slice(0,4).map(function(p){ return '<button type="button" class="vl-sr" data-act="tkprojopen:'+esc(p.id)+'"><span><b>'+esc(p.name||"Auftrag")+'</b><small>'+esc(p.status||"")+'</small></span>'+ic("chev")+'</button>'; }).join("")+'</div>');
  if(c.lastIn) out.push('<div class="vl-s"><h4>Aus der letzten Mail</h4><div class="vl-sa wrap">'+
    '<button type="button" class="btn sm" data-act="vmx:todo">Aufgabe</button><button type="button" class="btn sm" data-act="vmx:termin">Termin</button>'+
    (F.invoiceFromMail?'<button type="button" class="btn sm" data-act="vmx:angebot">Angebot</button><button type="button" class="btn sm" data-act="vmx:rechnung">Rechnung</button>':'')+'</div></div>');
  return out.join("");
}
function chip(k,l,n){ return '<button type="button" class="chip" data-act="vfilt:'+k+'" aria-pressed="'+(UI.vfilt===k)+'">'+l+(n?' <span class="cn">'+n+'</span>':'')+'</button>'; }
function modeSwitch(){ var v=mode(); return '<div class="vl-mode" role="group" aria-label="Ansicht"><button type="button" data-act="vmode:verlauf" aria-pressed="'+(v==="verlauf")+'">'+ic("people")+'<span>Kunden-Verlauf</span></button><button type="button" data-act="vmode:klassisch" aria-pressed="'+(v==="klassisch")+'">'+ic("inbox")+'<span>Klassisch</span></button></div>'; }

function vVerlauf(){
  var all=convs().list, list=filtered(), sel=UI.vsel&&convs().by[UI.vsel]?convs().by[UI.vsel]:null;
  if(!sel&&window.innerWidth>900&&list.length){ sel=list[0]; UI.vsel=sel.key; }
  var n=function(f){ return all.filter(function(c){ return f==="auto"?c.auto:!c.auto&&c.state===f; }).length; };
  var unread=M.inboxUnread?M.inboxUnread():0, S=M.store;
  if(sel){ UI.msel=(sel.lastIn||sel.last).id; loadBodies(sel); markRead(sel); }
  prWarm();
  var sub=esc(all.filter(function(c){ return !c.auto; }).length+" Gespräche · "+(M.multiAcc&&M.multiAcc()?M.accounts().length+" Konten · ":"")+(S.loading?"lädt …":S.fetchedAt?"aktualisiert "+new Date(S.fetchedAt).toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}):""));
  var head=F.head("Postfach"+(unread?' <span class="tag glow hnew">'+unread+' neu</span>':''),sub,
    '<button type="button" class="btn icon" data-act="mrefresh" title="Aktualisieren" aria-label="Postfach aktualisieren">'+ic("refresh")+'</button><button type="button" class="btn primary" data-act="compose">'+ic("edit")+' Neue Mail</button>');
  var left='<div class="vl-l"><div class="msearch">'+F.svg("search")+'<input class="f" id="vq" data-keepfocus="vq" type="search" placeholder="Kunde oder Betreff suchen" aria-label="Gespräche durchsuchen" autocomplete="off" value="'+esc(UI.vq)+'"></div>'+
    '<div class="vl-cs">'+(list.length?list.slice(0,UI.vshow||80).map(function(c){ return convRow(c,sel&&c.key===sel.key); }).join("")+(list.length>(UI.vshow||80)?'<button type="button" class="btn sm vl-more" data-act="vmore">Weitere '+(list.length-(UI.vshow||80))+' anzeigen</button>':''):
      '<div class="vl-empty">'+(S.messages.length?"Keine Gespräche in dieser Auswahl.":"Postfach wird geladen …")+'</div>')+'</div></div>';
  var mid, right="";
  if(sel){
    var lin=sel.lastIn;
    mid='<div class="vl-t"><div class="vl-th"><button type="button" class="btn icon vl-back" data-act="vback" aria-label="Zurück">'+ic("back")+'</button>'+M.av(sel.name,sel.key,"lg")+
      '<div class="vl-tw"><b>'+esc(sel.name)+'</b><span>'+esc(sel.key)+' · '+sel.msgs.length+(sel.msgs.length===1?" Mail":" Mails")+'</span></div>'+
      '<button type="button" class="btn sm" data-act="vall">Alle Mails</button>'+(F.actions.kimsum&&lin?'<button type="button" class="btn sm" data-act="mxki" title="KI: zusammenfassen oder Antwort vorschlagen">'+ic("spark")+' KI</button>':'')+
      '<button type="button" class="rb rmore mk" data-act="mxmore" title="Weitere Aktionen" aria-label="Weitere Aktionen" aria-haspopup="menu">'+F.svg("more")+'</button></div>'+
      '<div class="vl-ts" id="vlS">'+threadHtml(sel)+'</div>'+
      (lin&&M.kiBar?'<div class="vl-ki">'+M.kiBar(lin)+'</div>':'')+
      (lin?'<div class="vl-comp"><textarea id="mqr" data-keepfocus="mqr" rows="3" aria-label="Antwort" placeholder="Antwort an '+esc(sel.name)+' … (⌘↵ senden)">'+esc(UI.vdraftFor===sel.key?UI.vdraft:"")+'</textarea>'+
        '<div class="vl-cb"><span class="vl-mu">Antwort auf „'+esc(lin.subject||"(kein Betreff)")+'“ · Signatur und Zitat werden angehängt</span><button type="button" class="btn sm" data-act="vreply">Erweitert</button><button type="button" class="btn sm primary" data-act="vsend">Senden</button></div></div>':
        '<div class="vl-comp"><div class="vl-cb"><span class="vl-mu">Noch keine Mail von '+esc(sel.name)+' – nur gesendete.</span><button type="button" class="btn sm primary" data-act="mmailto:'+esc(sel.key)+'">Neue Mail</button></div></div>')+
      '</div>';
    right='<aside class="vl-r">'+sideHtml(sel)+'</aside>';
  } else mid='<div class="vl-t vl-none"><div class="vl-empty">'+ic("people")+'<b>Wähle links ein Gespräch</b><span>Alle Mails eines Kunden als Verlauf – mit Druckaufträgen und offenen Rechnungen.</span></div></div>';
  return head+'<div class="vl-top">'+modeSwitch()+'<div class="mchips" role="group" aria-label="Filter">'+chip("offen","Offen",n("offen"))+chip("wartet","Beantwortet",n("wartet"))+chip("alle","Alle",0)+chip("auto","Automatisch",n("auto"))+'</div></div>'+
    '<div class="vl'+(sel?" sel":"")+'">'+left+mid+right+'</div>';
}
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
    var h=orig.apply(this,arguments), i=h.indexOf('<div class="mtools">');
    return i>-1?h.slice(0,i)+'<div class="vl-top">'+modeSwitch()+'</div>'+h.slice(i):h;
  };
  v.after=function(){
    if(mode()!=="verlauf"){ document.body.classList.remove("vl-read"); return origAfter&&origAfter.apply(this,arguments); }
    var S=M.store; if(!S.full&&!S.loading&&!S.err) M.loadFull(); else if(S.full&&!S.loading&&Date.now()-S.fullAt>60000) M.loadFull();
    /* nach dem Kern (scrollRestore setzt innere Bereiche zurück): neues Gespräch → ans Ende (neueste Mail), sonst Position halten */
    var fresh=UI.vscrollFor!==UI.vsel; UI.vscrollFor=UI.vsel;
    setTimeout(function(){ var s=document.getElementById("vlS"); if(!s) return; if(fresh||UI.vscrollTop==null||UI.vstick!==false){ s.scrollTop=s.scrollHeight; UI.vstick=true; } else s.scrollTop=UI.vscrollTop; },0);
    document.body.classList.toggle("vl-read",window.innerWidth<=900&&!!UI.vsel);
  };
  return true;
}
if(!hook()) setTimeout(hook,0);
document.addEventListener("scroll",function(e){ var s=e.target; if(s&&s.id==="vlS"){ UI.vscrollTop=s.scrollTop; UI.vstick=s.scrollTop+s.clientHeight>=s.scrollHeight-40; } },true);

F.action("vmode",function(v){ UI.mview=v==="klassisch"?"klassisch":"verlauf"; F.ls(LSK,UI.mview); if(UI.mview==="verlauf") UI.msel=null; F._forceRender=true; F.render(); });
F.action("vsel",function(k){ UI.vsel=k; UI.vscrollTop=null; F._forceRender=true; F.render(); });
F.action("vback",function(){ UI.vsel=null; UI.msel=null; F.render(); });
F.action("vfilt",function(k){ UI.vfilt=k; UI.vq=""; UI.vshow=80; F.render(); });
F.action("vmore",function(){ UI.vshow=(UI.vshow||80)+80; F.render(); });
F.action("vexp",function(id){ UI.vexp=UI.vexp||{}; UI.vexp[id]=!UI.vexp[id]; F.render(); });
F.action("vopen",function(id){ UI.mview="klassisch"; F.ls(LSK,"klassisch"); F._forceRender=true; M.open(id); });
F.action("vall",function(){ var c=convs().by[UI.vsel]; if(!c) return; UI.mview="klassisch"; F.ls(LSK,"klassisch"); UI.mq="von:"+c.key; UI.mfilt="all"; UI.mscope="all"; UI.msel=null; if(M.serverSearch) M.serverSearch(); F._forceRender=true; F.render(); });
F.action("vprord",function(id){ F.go("print"); setTimeout(function(){ if(F.actions.prord) F.actions.prord(id); },60); });
F.action("vpay",function(id){ var m=M.find(id); if(m) M.payIn(m,false); });
F.action("vmx",function(op){ var c=convs().by[UI.vsel], m=c&&c.lastIn; if(!m) return; UI.msel=m.id; F.actions.mx(op); });
F.action("vreply",function(){ var c=convs().by[UI.vsel], m=c&&c.lastIn; if(!m) return; var t=(document.getElementById("mqr")||{}).value||""; M.reply(m,"reply",t.trim()?t:null); });
F.action("vsend",function(){ var c=convs().by[UI.vsel], m=c&&c.lastIn; if(!m) return; M.quickReply(m); UI.vdraft=""; F.toast("Antwort an "+c.name+" wird gesendet"); setTimeout(function(){ F.render(); },400); });
F.listen("input","#vq",function(el){ UI.vq=el.value; UI.vshow=80; F.render(); });
F.listen("input",".vl-comp #mqr",function(el){ UI.vdraft=el.value; UI.vdraftFor=UI.vsel; UI.mqr=el.value; UI.mqrFor=UI.msel; });
F.listen("keydown",".vl-comp #mqr",function(el,e){ if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)){ e.preventDefault(); F.actions.vsend(); } });

F.css([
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
'.vl-cw{display:flex;flex-direction:column;min-width:0;flex:1}',
'.vl-cn{font-weight:650;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-c.un .vl-cn{font-weight:800}',
'.vl-cl{font-size:12.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.vl-cr{display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:11.5px;color:var(--ink-3);flex:none}',
'.vl-p{font-size:10.5px;font-weight:700;border-radius:999px;padding:1px 7px;white-space:nowrap}',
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
'.vl-empty{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;color:var(--ink-3);padding:40px 16px;font-size:13px}.vl-empty b{color:var(--ink);font-size:15px}.vl-empty svg{width:28px;height:28px}',
'.vl-none{align-items:center;justify-content:center}',
'@media (max-width:1250px){.vl{grid-template-columns:minmax(220px,280px) minmax(0,1fr)}.vl-r{display:none}}',
'@media (max-width:900px){.vl{grid-template-columns:minmax(0,1fr);grid-template-rows:auto;height:auto;min-height:0}.vl-l{height:auto}.vl-cs{overflow:visible}.vl.sel .vl-l{display:none}.vl:not(.sel) .vl-t{display:none}',
'  .vl-t{height:calc(100vh - 150px)}.vl-th .vl-back{display:inline-flex}.vl-b{max-width:88%}.vl-cb .vl-mu{display:none}',
'  body.vl-read .vl-top{display:none}}'
].join("\n"));
})();
