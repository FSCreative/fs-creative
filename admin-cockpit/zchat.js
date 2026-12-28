/* Website-Chat (Overlay auf www.fs-creative.at, Server chat.js): Unterhaltungen links, Verlauf rechts (Handy: Liste → Verlauf), oben Online/Offline.
   Online nur, solange das Cockpit offen ist (Herzschlag alle 45 s, 3 Min. ohne = offline → KI antwortet). Keine Push-Nachrichten für den Chat.
   KI je Unterhaltung: Auto (KI antwortet zuerst; will der Besucher einen Menschen oder kommt die KI nicht weiter, übergibt sie an dich, solange du online bist) · An (immer) · Aus. Schreibst du selbst, hört die KI auf.
   Daten: /admin/api/chat/state (?v= → {same}), …/conv?id=&read=1, …/send, …/status, …/op (ai, close, reopen, delete, lead).
   Anhänge: Büroklammer, Drag & Drop in den Verlauf oder Bild einfügen → POST /admin/api/chat/file?id= (roh, max. 15 MB, JPG/PNG/WebP/PDF); Bilder als Vorschau (groß per Klick), PDFs als Kachel.
   Umschalter oben „Website | WhatsApp“ (gemerkt in fsc_chat_mode): WhatsApp (nur lesen) zeichnet admin-cockpit/zwa.js über F.waChat. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
F.icons.chat='<path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/>';
F.icons.globe=F.icons.globe||'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 2.6 15.3 0 18M12 3c-2.6 2.7-2.6 15.3 0 18"/>';
F.icons.whatsapp=F.icons.whatsapp||'<path d="M20 11.6a8.1 8.1 0 0 1-12 7.1L4 20l1.4-3.9A8.1 8.1 0 1 1 20 11.6z"/><path d="M9.2 8.6c.2-.4.5-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c.6 1.1 1.4 1.9 2.5 2.5l.6-.5c.2-.1.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .2 0 .5-.4.7-.5.3-1.3.5-2.3.1-2-.8-3.6-2.4-4.4-4.4-.4-1-.2-1.8.1-2.3z"/>';
F.icons.chevL=F.icons.chevL||'<path d="m15 6-6 6 6 6"/>';
var ST=null, VER="", SEL=null, TH=null, DRAFT={}, busy=false, beatT=null, ticks=0, compFor=null, sending=false, UPQ=[], upBusy=false;
var CH_MORE=false, CH_INFO=false;   /* Handy-Ansicht: weitere Aktionen / ganze Infozeile */
F.css('.ch-hd .ch-x{display:contents}.ch-hd .ch-morebtn{display:none}'+
  '@media(max-width:700px){.ch-hd{gap:6px;padding:8px 10px}.ch-hd .t{flex:1 1 60%}.ch-hd .acts{width:100%;gap:6px}.ch-hd .acts>.muted{display:none}.ch-hd .ch-morebtn{display:inline-flex;margin-left:auto}'+
  '.ch-hd:not(.more) .ch-x>.btn:not([data-act=choffer]){display:none}.ch-hd .acts .btn{padding:6px 10px;font-size:13px}'+
  '.ch-info{cursor:pointer;max-height:2.9em;overflow:hidden;padding:6px 10px;font-size:12px;position:relative}.ch-info.full{max-height:none}'+
  '.ch-info:not(.full)::after{content:"▾";position:absolute;right:10px;bottom:4px;color:var(--ink-3)}}');
var FMAX=15*1024*1024, FTYPES={"image/jpeg":1,"image/png":1,"image/webp":1,"application/pdf":1};
var MODE=F.ls("fsc_chat_mode")==="wa"?"wa":"web";
F.chatSel=function(){ return SEL; };   /* Reklamationen (zclaims.js): gewählte Unterhaltung */
F.chatMode=function(){ return MODE; };
/* Suche im eigenen Handy-Kopf (die gemeinsame Kopfzeile aus mobile.js gibt es hier nicht) – Website und WhatsApp */
F.chatSearch=function(){ return '<button type="button" class="ch-such" data-act="search" aria-label="Suchen">'+F.svg("search")+'</button>'; };
F.css('.ch-such{display:none}');
F.css('.ch-top{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}.ch-top h1{font-size:26px}.ch-top p{margin:2px 0 0;color:var(--ink-3);font-size:13.5px}'+
  '.ch-st{display:inline-flex;align-items:center;gap:12px;padding:10px 18px 10px 12px;border-radius:99px;border:2px solid var(--line);background:var(--panel);font-weight:700;font-size:16px;color:var(--ink);cursor:pointer;min-height:52px}'+
  '.ch-st .sw{position:relative;width:52px;height:30px;border-radius:99px;background:var(--sunk);border:1px solid var(--line);transition:background .2s}.ch-st .sw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:var(--ink-3);transition:transform .2s,background .2s}'+
  '.ch-st.on{border-color:var(--ok);background:var(--ok-soft);color:var(--ok)}.ch-st.on .sw{background:var(--ok)}.ch-st.on .sw::after{transform:translateX(22px);background:#fff}.ch-st small{display:block;font-weight:500;font-size:11.5px;color:var(--ink-3)}'+
  '.ch-app{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);height:calc(100vh - 190px);height:calc(100dvh - 190px);min-height:440px;overflow:hidden;padding:0}'+
  '.ch-list{border-right:1px solid var(--line);overflow-y:auto;min-width:0}.ch-empty{padding:28px 18px;color:var(--ink-3);text-align:center;font-size:14px}'+
  '.ch-c{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;padding:11px 14px;border:0;border-bottom:1px solid var(--line);background:none;text-align:left;color:inherit;cursor:pointer}.ch-c:hover{background:var(--hover,var(--sunk))}.ch-c[aria-current=true]{background:var(--sel,var(--sunk))}'+
  '.ch-av{width:40px;height:40px;border-radius:50%;background:var(--sunk);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;color:var(--ink-2)}.ch-c .t{min-width:0}.ch-c .t b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14.5px}'+
  '.ch-c .t span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;color:var(--ink-2)}.ch-c .t em{display:block;font-style:normal;font-size:11.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ch-c .r{display:grid;justify-items:end;gap:4px;font-size:11.5px;color:var(--ink-3)}'+
  '.ch-badge{min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--ok);color:var(--on-glow);font-weight:700;font-size:11.5px;line-height:20px;text-align:center}.ch-c.closed{opacity:.6}'+
  '.ch-th{display:flex;flex-direction:column;min-width:0;min-height:0}.ch-hd{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line);flex-wrap:wrap}.ch-hd .t{flex:1 1 180px;min-width:0}.ch-hd .t b{display:block;font-size:15.5px}.ch-hd .t span{display:block;font-size:12.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.ch-hd .acts{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.ch-hd .seg{display:inline-flex}.ch-hd .seg button{padding:5px 10px;font-size:12.5px}.ch-back{display:none}'+
  '.ch-typing{display:flex;gap:4px;align-items:center;align-self:flex-start;margin:0 16px 8px;padding:10px 14px;border-radius:16px;background:var(--surface-2,rgba(127,127,127,.14));width:max-content}.ch-typing[hidden]{display:none}.ch-typing i{width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.35;animation:chTy 1.2s infinite ease-in-out}.ch-typing i:nth-child(2){animation-delay:.18s}.ch-typing i:nth-child(3){animation-delay:.36s}@keyframes chTy{0%,60%,100%{opacity:.25;transform:translateY(0)}30%{opacity:.9;transform:translateY(-3px)}}.ch-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:6px;background:var(--sunk)}.ch-m{max-width:76%;padding:8px 12px;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14.5px;line-height:1.45;background:var(--panel);border:1px solid var(--line)}'+
  '.ch-m small{display:block;font-size:11px;color:var(--ink-3);margin-top:2px}.ch-rd.ok{color:var(--info);font-weight:600}.ch-m.v{align-self:flex-start;border-bottom-left-radius:5px;font-family:var(--f-body);font-size:14.5px;font-weight:400;letter-spacing:normal;line-height:1.45;color:var(--ink)}.ch-m.me{align-self:flex-end;background:var(--ok-soft);border-color:transparent;border-bottom-right-radius:5px}'+
  '.ch-m.ki{align-self:flex-end;background:var(--info-soft);border-color:transparent;border-bottom-right-radius:5px}.ch-m .ki-t{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.04em;padding:0 6px;border-radius:6px;background:var(--info);color:var(--on-glow);margin-bottom:3px}'+
  '.ch-m.sys{align-self:center;background:none;border:0;color:var(--ink-3);font-size:12.5px;text-align:center}.ch-ty{align-self:flex-end;font-size:12.5px;color:var(--ink-3)}.ch-info{font-size:12.5px;color:var(--ink-2);padding:8px 14px;border-bottom:1px solid var(--line);display:flex;gap:12px;flex-wrap:wrap}'+
  '.ch-comp{display:flex;gap:8px;align-items:flex-end;padding:10px 12px;border-top:1px solid var(--line)}.ch-comp textarea{flex:1;resize:none;min-height:42px;max-height:160px;border-radius:14px}.ch-none{flex:1;display:flex;align-items:center;justify-content:center;color:var(--ink-3);padding:30px;text-align:center}'+
  '.ch-tr{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.ch-mode button{padding:8px 16px;font-size:14px;display:inline-flex;align-items:center;gap:6px}.ch-mode button svg{width:16px;height:16px;flex:none}.ch-back svg{width:18px;height:18px}.ch-mn:empty{display:none}.ch-mn{min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--ok);color:var(--on-glow);font-size:11px;font-weight:700;line-height:18px;text-align:center}'+
  '.ch-m.file{padding:4px;white-space:normal}.ch-m.file small{padding:0 8px 3px}.ch-m.file .ki-t{margin:4px 0 4px 6px}.ch-img{display:block;padding:0;border:0;background:none;cursor:zoom-in;border-radius:12px;overflow:hidden}.ch-img img{display:block;max-width:260px;max-height:260px;width:auto;height:auto;border-radius:12px}'+
  '.ch-pdf{display:flex;align-items:center;gap:10px;padding:8px 10px;min-width:220px}.ch-pdf .ic{flex:none;width:36px;height:44px;border-radius:6px;background:var(--bad,#e5484d);color:#fff;font-weight:800;font-size:11px;line-height:44px;text-align:center}.ch-pdf .nm{min-width:0;flex:1}.ch-pdf b{display:block;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ch-pdf .nm>span{display:block;font-size:12px;color:var(--ink-3)}.ch-pdf a{font-size:12.5px;font-weight:700;margin-right:12px}'+
  '.ch-th.drag{outline:2px dashed var(--ok);outline-offset:-6px}.ch-up{font-size:12.5px;color:var(--ink-3);padding:0 14px 8px}.ch-up:empty{display:none}.ch-up.bad{color:var(--bad,#e5484d)}.ch-clip svg{width:18px;height:18px}'+
  '.ch-lb{display:grid;gap:10px}.ch-lb img{display:block;max-width:100%;max-height:calc(100vh - 200px);margin:0 auto;border-radius:10px}'+
  '@media (prefers-reduced-motion:reduce){.ch-st .sw,.ch-st .sw::after{transition:none}}'+
  '@media(max-width:900px){.ch-app{grid-template-columns:1fr;height:calc(100dvh - 230px)}.ch-app .ch-th{display:none}.ch-app.sel .ch-list{display:none}.ch-app.sel .ch-th{display:flex}.ch-back{display:inline-flex}.ch-m{max-width:88%}.ch-st{font-size:15px}}');

/* Handy und aufgeklapptes Duo: Tastatur nicht von selbst öffnen (deckt den Verlauf zu), Zeilenschalter = neue Zeile, gesendet wird mit dem Knopf */
function handy(){ return window.innerWidth<=900||!!(F.duo&&F.duo()); }
/* … aber nur mit dem Finger: ein schmales Fenster am Mac sendet weiter mit Enter */
function finger(){ return handy()&&!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches); }
function api(path,body){ return F.api(path,body?{body:body}:undefined); }
function load(){
  if(busy) return; busy=true;
  api("/admin/api/chat/state?v="+encodeURIComponent(VER)).then(function(j){ busy=false;
    if(!j||j.ok===false){ if(!ST) ST={ok:false,error:(j&&j.error)||"Fehler",convs:[]}; paint(); return; }
    if(j.same) return;
    var prevOn=ST&&ST.online; ST=j; VER=j.ver; F.renderNav(); beat(j.online); paint();
    if(SEL&&F.current==="chat"&&MODE==="web") loadThread();
    if(prevOn===true&&j.online===false&&F.current==="chat") F.toast("Chat-Status: offline – die KI antwortet",true);
  }).catch(function(){ busy=false; });
}
function loadThread(){
  var id=SEL; if(!id) return;
  api("/admin/api/chat/conv?id="+encodeURIComponent(id)+"&read=1").then(function(j){ if(SEL!==id) return;
    if(!j||!j.ok){ if(j&&j.error==="not_found"){ SEL=null; TH=null; paint(); } return; }
    var same=TH&&TH.id===id&&JSON.stringify(TH.msgs)===JSON.stringify(j.msgs)&&JSON.stringify(TH.conv)===JSON.stringify(j.conv);
    TH={id:id,conv:j.conv,msgs:j.msgs,pages:j.pages||[]}; if(!same) paintThread(); tyShow(!!j.typing);
  });
}
/* Online/Offline nur von Hand über den Schalter – keine Automatik, kein Herzschlag (Wunsch Simon 06.11.2026) */
function beat(){}
/* Chat offen: alle 4 s; andere Seite: jede Minute (Zähler), im Hintergrund gar nicht – Hinweise macht znotify.js (Simon 16.11.2026) */
setInterval(function(){ ticks++; if(document.hidden) return; if(F.current==="chat") load(); else if(ticks%15===0) load(); },4000);
document.addEventListener("visibilitychange",function(){ if(!document.hidden&&F.current==="chat") load(); });
setTimeout(load,1500);

var fmtT=function(iso){ var t=new Date(iso); if(isNaN(t)) return ""; var td=new Date(); return t.toDateString()===td.toDateString()?t.toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}):t.toLocaleDateString("de-AT",{day:"2-digit",month:"2-digit"})+" "+t.toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}); };
function nameOf(c){ return c.name||("Besucher #"+c.no); }
function initials(c){ if(!c.name) return "#"; var p=c.name.trim().split(/\s+/); return (p[0][0]+(p.length>1?p[p.length-1][0]:"")).toUpperCase(); }
function aiTxt(c){ return c.ai==="on"?"KI an":c.ai==="off"?"KI aus":(c.human&&ST&&ST.online?"An dich übergeben – du antwortest":c.human?"Übergabe – du bist offline, KI nimmt die Anfrage auf":"KI antwortet zuerst"); }

function statusBtn(){ var on=ST&&ST.online; return '<button type="button" class="ch-st'+(on?" on":"")+'" data-act="chstatus" role="switch" aria-checked="'+(!!on)+'" aria-label="Chat-Status: '+(on?"Online":"Offline")+' – umschalten"><span class="sw" aria-hidden="true"></span><span>'+(on?"Online":"Offline")+'<small>'+(on?"Besucher sehen „Simon ist online“":"Die KI nimmt Anfragen an")+'</small></span></button>'; }
function listHtml(){
  var cs=(ST&&ST.convs)||[]; if(!cs.length) return chEmpty("chat","Noch keine Unterhaltungen","Sobald jemand auf der Website schreibt, erscheint er hier.","glow");
  return cs.map(function(c){ var l=c.last||{};
    return '<button type="button" class="ch-c'+(c.closed?" closed":"")+'" data-act="chopen:'+esc(c.id)+'" title="'+esc(nameOf(c)+(c.page?" · "+c.page:""))+'"'+(c.id===SEL?' aria-current="true"':'')+'><span class="ch-av" aria-hidden="true">'+esc(initials(c))+'</span><span class="t"><b>'+esc(nameOf(c))+'</b><span>'+(l.from==="me"?"Du: ":l.from==="ki"?"KI: ":"")+esc(l.text||"")+'</span><em>'+esc(c.page||"")+'</em>'+convFlags(c)+'</span>'+
      '<span class="r"><span>'+esc(fmtT(c.updated))+'</span>'+(c.unread?'<span class="ch-badge" aria-label="'+c.unread+' ungelesen">'+c.unread+'</span>':c.typing?'<span>schreibt …</span>':'')+'</span></button>'; }).join("");
}
/* Neues Design (03.12.2026): Status als Mini-Pillen auf der Karte, freundliche leere Zustände */
function convFlags(c){ var f=[];
  if(c.human&&!c.closed) f.push('<span class="nk-flag warn">An dich übergeben</span>');
  if(c.ai==="off") f.push('<span class="nk-flag">KI aus</span>'); else if(c.ai==="on") f.push('<span class="nk-flag glow">KI an</span>');
  if(c.leadId) f.push('<span class="nk-flag ok">Lead</span>');
  if(c.closed) f.push('<span class="nk-flag">beendet</span>');
  return f.length?'<span class="nk-flags">'+f.join("")+'</span>':''; }
function chEmpty(icon,title,text,tone){ return '<div class="nk-empty flat ch-empty2"><i class="'+(tone||"")+'">'+F.svg(icon)+'</i>'+(title?'<b>'+title+'</b>':'')+(text?'<span>'+text+'</span>':'')+'</div>'; }
/* Kennzahlen + „Braucht dich“ über dem Chat: nur echte offene Punkte (ungelesen, an dich übergeben und unbeantwortet) */
function sumHtml(){
  if(!ST||ST.ok===false||!F.nk) return "";
  var cs=ST.convs||[], td=new Date().toDateString(), open=cs.filter(function(c){ return !c.closed; });
  var unr=open.filter(function(c){ return c.unread; }), today=cs.filter(function(c){ var t=new Date(c.updated); return !isNaN(t)&&t.toDateString()===td; }).length;
  var wait=open.filter(function(c){ return !c.unread&&c.human&&c.last&&c.last.from==="v"; });
  var k=F.nk.kpis([
    {lbl:"Ungelesen",val:String(ST.unread||0),sub:unr.length?(unr.length===1?"in 1 Unterhaltung":"in "+unr.length+" Unterhaltungen"):"alles gelesen",act:unr.length?"chopen:"+unr[0].id:""},
    {lbl:"Offen",val:String(open.length),sub:open.length===1?"Unterhaltung":"Unterhaltungen"},
    {lbl:"Heute aktiv",val:String(today),sub:"Unterhaltungen mit Nachrichten"},
    {lbl:"KI-Antworten heute",val:ST.ki?esc(String(ST.aiToday||0)):"–",sub:ST.ki?"von "+esc(String(ST.aiDayMax||0))+" pro Tag":"KI nicht eingerichtet",tone:ST.ki&&ST.aiDayMax&&ST.aiToday>=ST.aiDayMax?"warn":""}
  ]);
  var it=[];
  unr.slice(0,4).forEach(function(c){ var l=c.last||{}; it.push({tone:c.human?"bad":"warn",icon:"chat",t:esc(nameOf(c))+" · "+c.unread+(c.unread===1?" neue Nachricht":" neue Nachrichten"),sub:(c.human?"An dich übergeben – ":"")+esc(l.text||c.page||""),act:"chopen:"+c.id}); });
  wait.slice(0,Math.max(0,4-it.length)).forEach(function(c){ it.push({tone:"warn",icon:"reply",t:esc(nameOf(c))+" wartet auf deine Antwort",sub:"An dich übergeben · "+esc((c.last&&c.last.text)||""),act:"chopen:"+c.id}); });
  return k+F.nk.needs(it,"Nichts offen – alle Chats beantwortet");
}
/* Druckanfrage im Chat → Antwortvorschlag mit Shop-Link (gleiche Logik wie im Postfach, /admin/api/print/mailsuggest) – kommt ins Antwortfeld, nie automatisch senden (Simon 26.11.2026) */
var OFFER_BUSY=false, CH_PR=/flyer|folder|visitenkarte|plakat|poster|banner|roll-?up|aufkleber|sticker|pickerl|etikett|karte|einladung|brosch|katalog|kalender|magazin|speisekarte|briefpapier|kuvert|block|schild|forex|dibond|beachflag|fahne|kundenstopper|aufsteller|druck|stück|stk\b|auflage/i;
function chVisText(){ return ((TH&&TH.id===SEL&&TH.msgs)||[]).filter(function(m){ return m.from==="v"&&!m.file; }).map(function(m){ return String(m.text||""); }).join("\n").slice(-3000); }
function chPrintish(){ return CH_PR.test(chVisText()); }
F.action("choffer",function(){
  var id=SEL, c=TH&&TH.conv||{}; if(!id||OFFER_BUSY) return; OFFER_BUSY=true; paintThread();
  F.api("/admin/api/print/mailsuggest",{body:{mail:{subject:"Website-Chat",from:c.email||"",fromName:c.name||"",text:chVisText()}}}).then(function(j){
    OFFER_BUSY=false; if(!j||!j.ok){ paintThread(); F.toast((j&&j.error)||"Vorschlag fehlgeschlagen",true); return; }
    if(!j.text){ paintThread(); F.toast(j.isPrint?"Kein passendes Shop-Produkt gefunden – eher ein eigenes Angebot":"Keine Druckanfrage für den Shop erkannt",true); return; }
    DRAFT[id]=j.text; if(SEL===id){ var ta=document.getElementById("chText"); if(ta){ ta.value=j.text; grow(ta); ta.focus(); } }
    paintThread(); F.toast("Antwort mit Shop-Link im Antwortfeld – prüfen und senden");
  }).catch(function(e){ OFFER_BUSY=false; paintThread(); F.toast(e.message,true); });
});
function threadHead(c){
  /* Handy (Simon 16.12.2026): Kopf kompakt – KI-Schalter + „Antwort mit Link“ sichtbar, Rest hinter „⋯“; Infozeile einzeilig, Tippen klappt sie auf */
  return '<div class="ch-hd'+(CH_MORE?" more":"")+'"><button type="button" class="btn icon ch-back" data-act="chback" aria-label="Zurück zur Liste">'+F.svg("chevL")+'</button><div class="t"><b>'+esc(nameOf(c))+'</b><span>'+esc([c.email,c.phone].filter(Boolean).join(" · ")||"keine Kontaktdaten")+(c.page?' · auf '+esc(c.page):'')+'</span></div>'+
    '<div class="acts"><span class="muted small">KI übernimmt</span><div class="seg" role="group" aria-label="KI übernimmt">'+[["auto","Auto"],["on","An"],["off","Aus"]].map(function(o){ return '<button type="button" data-act="chai:'+o[0]+'" aria-pressed="'+(c.ai===o[0])+'">'+o[1]+'</button>'; }).join("")+'</div>'+
    '<button type="button" class="btn icon ch-morebtn" data-act="chmore" aria-label="Weitere Aktionen" aria-expanded="'+CH_MORE+'">⋯</button><span class="ch-x">'+
    (c.leadId?'<button type="button" class="btn" data-act="lead:'+esc(c.leadId)+'" title="Kundenakte öffnen">Lead ✓</button>':'<button type="button" class="btn" data-act="chlead">Als Lead</button>')+
    (chPrintish()?'<button type="button" class="btn pri" data-act="choffer"'+(OFFER_BUSY?' disabled':'')+' title="Antwort mit fertig eingestelltem Shop-Link, Preis und Termin vorschlagen – landet im Antwortfeld, nichts wird gesendet">'+(OFFER_BUSY?'Stelle ein …':'Antwort mit Link')+'</button>':'')+
    (F.actions.rkfromchat?'<button type="button" class="btn" data-act="rkfromchat" title="Als Reklamation anlegen">'+(F.claimOfConv&&F.claimOfConv(c.id)?"Reklamation ✓":"Reklamation")+'</button>':'')+'<button type="button" class="btn" data-act="'+(c.closed?"chreopen":"chclose")+'">'+(c.closed?"Wieder öffnen":"Beenden")+'</button><button type="button" class="btn danger" data-act="chdel" aria-label="Unterhaltung löschen">Löschen</button></span></div></div>'+
    '<div class="ch-info'+(CH_INFO?" full":"")+'" data-act="chinfo"><span>'+esc(aiTxt(c))+'</span>'+(c.aiCount?'<span>KI-Antworten: '+c.aiCount+'/'+((ST&&ST.aiConvMax)||15)+'</span>':'')+(c.request?'<span>Anliegen: '+esc(c.request)+'</span>':'')+(TH&&TH.pages&&TH.pages.length>1?'<span>Seiten: '+esc(TH.pages.join(", "))+'</span>':'')+'</div>';
}
function msgsHtml(){
  var vs=(TH.conv&&TH.conv.vSeen)||0, out=(TH.msgs||[]).map(function(m){ var cls=["v","me","ki","sys"].indexOf(m.from)>-1?m.from:"sys";
    var fl=m.file&&cls!=="sys";
    return '<div class="ch-m '+cls+(fl?" file":"")+'">'+(cls==="ki"?'<span class="ki-t">KI</span><br>':'')+(fl?fileHtml(m.file):esc(m.text).replace(/\bhttps:\/\/(www\.)?fs-creative\.at\/[^\s<>"]*[^\s<>".,;:!?)]/g,function(u){ return '<a href="'+u+'" target="_blank" rel="noopener">'+u+'</a>'; }))+(cls!=="sys"?'<small>'+esc(fmtT(m.at))+(cls==="me"?' · <span class="ch-rd'+(m.id<=vs?" ok":"")+'">'+(m.id<=vs?"✓✓ Gelesen":"✓ Zugestellt")+'</span>':'')+'</small>':'')+'</div>'; }).join("");
  if(TH.conv&&TH.conv.typing) out+='<div class="ch-ty">KI schreibt …</div>';
  return out||'<div class="ch-m sys">Noch keine Nachrichten.</div>';
}
function furl(f,dl){ return "/admin/api/chat/file?id="+encodeURIComponent(SEL||"")+"&f="+encodeURIComponent(f.id)+(dl?"&dl=1":""); }
function fsize(n){ return n>=1048576?(n/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round(n/1024))+" KB"; }
function fileHtml(f){
  if(/^image\//.test(f.type)) return '<button type="button" class="ch-img" data-act="chimg:'+esc(f.id)+'" aria-label="Bild „'+esc(f.name)+'“ groß anzeigen"><img src="'+esc(furl(f))+'" alt="'+esc(f.name)+'" loading="lazy"></button>';
  return '<div class="ch-pdf"><span class="ic" aria-hidden="true">PDF</span><span class="nm"><b title="'+esc(f.name)+'">'+esc(f.name)+'</b><span>PDF · '+esc(fsize(f.size))+'</span><span><a href="'+esc(furl(f))+'" target="_blank" rel="noopener">Öffnen</a><a href="'+esc(furl(f,1))+'" download="'+esc(f.name)+'">Download</a></span></span></div>';
}
function paintThread(){
  var th=document.getElementById("chThread"); if(!th) return;
  if(!SEL){ compFor=null; th.innerHTML='<div class="ch-none">'+chEmpty("chat","Wähle eine Unterhaltung","Links siehst du alle Chats von der Website.","glow")+'</div>'; return; }
  var conv=(TH&&TH.id===SEL&&TH.conv)||((ST&&ST.convs)||[]).find(function(x){ return x.id===SEL; }); if(!conv){ th.innerHTML='<div class="ch-none">Lade …</div>'; compFor=null; return; }
  var hd=document.getElementById("chHd"), ms=document.getElementById("chMsgs");
  if(compFor!==SEL||!hd||!ms){
    compFor=SEL;
    th.innerHTML='<div id="chHd"></div><div class="ch-msgs" id="chMsgs" role="log" aria-live="polite" aria-label="Nachrichten"></div><div class="ch-typing" id="chTyping" hidden aria-label="Besucher schreibt"><i></i><i></i><i></i></div><div class="ch-up" id="chUp" role="status" aria-live="polite"></div><form class="ch-comp" data-form="chsend"><button type="button" class="btn icon ch-clip" data-act="chattach" title="Bild oder PDF anhängen (max. 15 MB)'+(finger()?"":" – auch per Drag & Drop oder Einfügen")+'" aria-label="Bild oder PDF anhängen">'+F.svg("clip")+'</button><input type="file" id="chFile" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" hidden><textarea class="f" id="chText" rows="1" maxlength="2000" placeholder="Antwort schreiben …'+(finger()?"":" (Enter = senden, Umschalt+Enter = neue Zeile)")+'" aria-label="Antwort"></textarea><button type="submit" class="btn primary">Senden</button></form>';
    hd=document.getElementById("chHd"); ms=document.getElementById("chMsgs");
    var ta=document.getElementById("chText"); ta.value=DRAFT[SEL]||""; grow(ta);
    if(!handy()) setTimeout(function(){ ta.focus({preventScroll:true}); },30);
  }
  hd.innerHTML=threadHead(conv);
  if(TH&&TH.id===SEL){ var end=ms.scrollHeight-ms.scrollTop-ms.clientHeight<80||!ms.childNodes.length; ms.innerHTML=msgsHtml(); if(end) ms.scrollTop=ms.scrollHeight; }
  else ms.innerHTML='<div class="ch-m sys">Lade …</div>';
}
function togN(){ var tn=document.getElementById("chTogN"); if(tn) tn.textContent=ST&&ST.unread?String(ST.unread):""; }   /* Zahl am Umschalter – auch in der WhatsApp-Ansicht */
function paint(){
  togN();
  var root=document.getElementById("chRoot"); if(!root) return;
  var stb=document.getElementById("chStatus"); if(stb) stb.innerHTML=statusBtn();
  var sum=document.getElementById("chSum"), sh=sumHtml(); if(sum&&sum._h!==sh){ sum.innerHTML=sh; sum._h=sh; } root.classList.toggle("ch-hassel",!!SEL);
  if(ST&&ST.ok===false){ document.getElementById("chList").innerHTML='<div class="ch-empty">'+esc(ST.error)+'</div>'; return; }
  var app=document.getElementById("chApp"); app.classList.toggle("sel",!!SEL);
  var ls=document.getElementById("chList"), y=ls.scrollTop; ls.innerHTML=ST?listHtml():'<div class="ch-empty">Lade …</div>'; ls.scrollTop=y;
  var note=document.getElementById("chNote"); if(note) note.textContent=ST?(ST.ki?"KI aktiv · heute "+ST.aiToday+"/"+ST.aiDayMax+" KI-Antworten":"KI nicht eingerichtet (ANTHROPIC_API_KEY) – offline gibt es eine feste Antwort")+(ST.db?"":" · Dateispeicher"):"";
  paintThread();
}
function grow(ta){ ta.style.height="auto"; ta.style.height=Math.min(160,ta.scrollHeight+2)+"px"; }
/* Umschalter Website | WhatsApp – Zahlen (ungelesen) trägt jede Seite selbst ein (chTogN hier, waTogN in zwa.js) */
function modeSeg(){ return '<div class="seg ch-mode" role="group" aria-label="Chat-Quelle"><button type="button" data-act="chmode:web" aria-pressed="'+(MODE==="web")+'">'+F.svg("globe")+'Website<span class="ch-mn" id="chTogN"></span></button><button type="button" data-act="chmode:wa" aria-pressed="'+(MODE==="wa")+'">'+F.svg("whatsapp")+'WhatsApp<span class="ch-mn" id="waTogN"></span></button></div>'; }
function render(){
  if(MODE==="wa"&&F.waChat) return F.waChat.render(modeSeg());
  if(!ST) load();
  return '<div id="chRoot" class="stackf"><div class="ch-top"><div><h1>Chat</h1><p>Website-Chat auf allen Seiten von fs-creative.at · <span id="chNote"></span></p></div><div class="ch-tr">'+modeSeg()+'<div id="chStatus"></div>'+F.chatSearch()+'</div></div><div id="chSum" class="ch-sum"></div>'+
    '<section class="panel ch-app" id="chApp"><aside class="ch-list" id="chList" aria-label="Unterhaltungen"></aside><section class="ch-th" id="chThread" aria-label="Verlauf"></section></section></div>';
}
function after(){ togN(); if(F.waChat) F.waChat.badge(); if(MODE==="wa"&&F.waChat) return F.waChat.after(); compFor=null; paint(); if(SEL) loadThread(); }
F.action("chmode",function(m){ m=m==="wa"?"wa":"web"; if(m===MODE) return; MODE=m; F.ls("fsc_chat_mode",MODE); F._forceRender=true; F.render(); });
function setConv(c){ if(!c||!ST) return; ST.convs=(ST.convs||[]).map(function(x){ return x.id===c.id?c:x; }); if(TH&&TH.id===c.id) TH.conv=c; VER=""; paint(); }
function op(body){ body.id=SEL; return api("/admin/api/chat/op",body).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return null; } if(j.conv) setConv(j.conv); VER=""; load(); loadThread(); return j; }); }

F.action("chstatus",function(){ var on=!(ST&&ST.online); api("/admin/api/chat/status",{online:on,manual:true}).then(function(j){ if(!j||!j.ok){ F.toast("Status konnte nicht gespeichert werden",true); return; } if(ST) ST.online=j.online; beat(j.online); VER=""; paint(); load(); F.toast(j.online?"Du bist online – bis du ausschaltest, spätestens bis 18:00 Uhr. Besucher sehen „Simon ist online“.":on?"Ab 18:00 Uhr ist der Chat immer offline – die KI nimmt Anfragen an":"Offline, bis du wieder einschaltest – die KI nimmt Anfragen an",on&&!j.online); }); });
F.action("chopen",function(id){ if(SEL===id&&TH) return; SEL=id; TH=null; compFor=null; paint(); loadThread(); });
F.action("chback",function(){ SEL=null; TH=null; paint(); });
F.action("chmore",function(){ CH_MORE=!CH_MORE; paintThread(); });
F.action("chinfo",function(){ CH_INFO=!CH_INFO; paintThread(); });
F.action("chai",function(m){ op({op:"ai",mode:m}).then(function(j){ if(j) F.toast(m==="on"?"KI übernimmt diese Unterhaltung":m==="off"?"KI aus für diese Unterhaltung":"KI antwortet zuerst und übergibt bei Bedarf an dich"); }); });
F.action("chclose",function(){ op({op:"close"}).then(function(j){ if(j) F.toast("Unterhaltung beendet"); }); });
F.action("chreopen",function(){ op({op:"reopen"}); });
F.action("chdel",function(){ var id=SEL; F.confirm("Diese Unterhaltung endgültig löschen?","Löschen",function(){ api("/admin/api/chat/op",{op:"delete",id:id}).then(function(j){ if(!j||!j.ok){ F.toast("Löschen fehlgeschlagen",true); return; } SEL=null; TH=null; if(ST) ST.convs=ST.convs.filter(function(x){ return x.id!==id; }); VER=""; paint(); load(); F.toast("Unterhaltung gelöscht"); }); },true); });
F.action("chlead",function(){
  var c=TH&&TH.conv; if(!c) return; var tp=(ST&&ST.topics)||["Website"];
  var msg=c.request||(TH.msgs||[]).filter(function(m){ return m.from==="v"; }).map(function(m){ return m.text; }).join("\n").slice(0,1500);
  F.modal('<form data-form="chlead" class="stackf"><div class="row-between"><h2 style="font-size:19px">Als Lead übernehmen</h2>'+F.btnClose()+'</div><div class="grid2"><label class="fl">Name<input class="f" name="name" value="'+esc(c.name||"")+'" required autofocus></label><label class="fl">Firma / Verein<input class="f" name="company"></label><label class="fl">E-Mail<input class="f" name="email" type="email" value="'+esc(c.email||"")+'"></label><label class="fl">Telefon<input class="f" name="phone" type="tel" value="'+esc(c.phone||"")+'"></label></div>'+
    '<label class="fl">Thema<select class="f" name="topic">'+tp.map(function(t){ return '<option'+(t===(c.topic||"Website")?" selected":"")+'>'+esc(t)+'</option>'; }).join("")+'</select></label><label class="fl">Anliegen<textarea class="f" name="message" rows="4">'+esc(msg)+'</textarea></label>'+
    '<p class="muted small" style="margin:0">Landet unter „Aufträge“ (Quelle „Website-Chat“).</p><div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Lead anlegen</button></span></div><div class="err" id="chLeadErr"></div></form>',"narrow");
});
F.form("chlead",function(f){ api("/admin/api/chat/op",{op:"lead",id:SEL,name:f.name.value,company:f.company.value,email:f.email.value,phone:f.phone.value,topic:f.topic.value,message:f.message.value}).then(function(j){
  if(!j||!j.ok){ var e=document.getElementById("chLeadErr"); if(e) e.textContent=(j&&j.error)||"Fehler"; return; }
  F.closeModal(); setConv(j.conv); var lid=j.conv&&j.conv.leadId;
  if(lid&&F.actions.lead) F.toast("Lead angelegt",false,"Kundenakte",function(){ F.actions.lead(lid); }); else F.toast("Lead angelegt");
  if(F.load) F.load(true); }); });
F.form("chsend",function(f){
  var ta=document.getElementById("chText"), text=ta.value.trim(), id=SEL; if(!text||sending||!id) return; sending=true;
  api("/admin/api/chat/send",{id:id,text:text}).then(function(j){ sending=false;
    if(!j||!j.ok){ F.toast(j&&j.error==="too_long"?"Höchstens 2000 Zeichen":"Senden fehlgeschlagen",true); return; }
    DRAFT[id]=""; if(SEL===id){ ta.value=""; grow(ta); if(TH&&TH.id===id){ TH.msgs=TH.msgs.concat([j.msg]); TH.conv=j.conv; } paintThread(); } setConv(j.conv); load();
  }).catch(function(){ sending=false; F.toast("Keine Verbindung",true); });
});
F.listen("input","#chText",function(el){ if(SEL) DRAFT[SEL]=el.value; grow(el); if(SEL&&el.value.trim()&&Date.now()-TYS>3000){ TYS=Date.now(); api("/admin/api/chat/typing",{id:SEL}); } });
/* „schreibt …“ (Wunsch Simon 04.11.2026): Besucher tippt → drei Punkte unter dem Verlauf; du tippst → der Besucher sieht sie im Chat */
var TYS=0;
function tyShow(on){ var t=document.getElementById("chTyping"); if(t) t.hidden=!on; }
setInterval(function(){ if(!SEL||F.current!=="chat"||document.hidden) return; var id=SEL; api("/admin/api/chat/typing?id="+encodeURIComponent(id)).then(function(j){ if(SEL===id&&j&&j.ok) tyShow(!!j.typing); }); },2000);
F.listen("keydown","#chText",function(el,e){ if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&!finger()){ e.preventDefault(); var f=el.closest("form"); if(f&&F.forms.chsend) F.forms.chsend(f,e); } });

/* ── Anhänge senden: nacheinander, mit Fortschritt; Fehler verständlich auf Deutsch ── */
function upMsg(t,bad){ var e=document.getElementById("chUp"); if(e){ e.textContent=t||""; e.classList.toggle("bad",!!bad); } }
function chQueue(list,id){
  var bad=[]; if(!id) return; Array.prototype.forEach.call(list||[],function(f){
    if(!FTYPES[f.type]&&!/\.(jpe?g|png|webp|pdf)$/i.test(f.name||"")) bad.push("„"+(f.name||"Datei")+"“: nur Bilder (JPG, PNG, WebP) und PDFs.");
    else if(f.size>FMAX) bad.push("„"+(f.name||"Datei")+"“ ist zu groß ("+fsize(f.size)+") – höchstens 15 MB.");
    else if(!f.size) bad.push("„"+(f.name||"Datei")+"“ ist leer.");
    else UPQ.push({f:f,id:id}); });
  if(bad.length){ F.toast(bad.join(" "),true); upMsg(bad.join(" "),true); }
  upNext();
}
function upErr(j,f){ var e=j&&j.error, n="„"+(f.name||"Datei")+"“";
  return e==="too_large"?n+" ist zu groß – höchstens 15 MB.":e==="bad_type"?n+" ist kein gültiges Bild (JPG, PNG, WebP) oder PDF.":e==="too_many_files"?"Höchstens "+((j&&j.max)||40)+" Dateien pro Unterhaltung.":e==="not_found"?"Unterhaltung nicht mehr vorhanden.":n+" konnte nicht hochgeladen werden."; }
function upNext(){
  if(upBusy) return; var q=UPQ.shift(); if(!q) return;
  upBusy=true; var f=q.f, rest=UPQ.length, x=new XMLHttpRequest();
  var lbl=function(pc){ if(SEL===q.id) upMsg("Lade „"+f.name+"“ hoch … "+pc+" %"+(rest?" (noch "+rest+" weitere)":"")); }; lbl(0);
  x.open("POST","/admin/api/chat/file?id="+encodeURIComponent(q.id)); x.setRequestHeader("Content-Type","application/octet-stream"); x.setRequestHeader("X-File-Name",encodeURIComponent(f.name||"datei"));
  x.upload.onprogress=function(e){ if(e.lengthComputable) lbl(Math.min(99,Math.round(e.loaded/e.total*100))); };
  var done=function(j){ upBusy=false;
    if(j&&j.ok){ upMsg(""); if(SEL===q.id&&TH&&TH.id===q.id){ TH.msgs=TH.msgs.concat([j.msg]); TH.conv=j.conv; paintThread(); } setConv(j.conv); load(); }
    else { var t=upErr(j,f); upMsg(t,true); F.toast(t,true); }
    upNext(); };
  x.onload=function(){ if(x.responseURL&&/\/admin\/login/.test(x.responseURL)){ location.href="/admin/login"; return; } var j=null; try{ j=JSON.parse(x.responseText); }catch(e){ j={ok:false,error:x.status===413?"too_large":"http"}; } done(j); };
  x.onerror=function(){ done({ok:false,error:"net"}); };
  x.send(f);
}
F.action("chattach",function(){ var i=document.getElementById("chFile"); if(i) i.click(); });
F.listen("change","#chFile",function(el){ chQueue(el.files,SEL); el.value=""; });
F.action("chimg",function(fid){ var m=TH&&(TH.msgs||[]).find(function(x){ return x.file&&x.file.id===fid; }); if(!m) return; var f=m.file;
  F.modal('<div class="ch-lb"><div class="row-between"><h2 style="font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(f.name)+'</h2>'+F.btnClose()+'</div><img src="'+esc(furl(f))+'" alt="'+esc(f.name)+'"><div class="foot"><span class="muted small">'+esc(fsize(f.size))+'</span><span class="row"><a class="btn" href="'+esc(furl(f))+'" target="_blank" rel="noopener">'+F.svg("external")+'Öffnen</a><a class="btn primary" href="'+esc(furl(f,1))+'" download="'+esc(f.name)+'">'+F.svg("download")+'Download</a></span></div></div>',"wide"); });
var hasFiles=function(e){ var t=e.dataTransfer&&e.dataTransfer.types; return !!t&&Array.prototype.indexOf.call(t,"Files")>-1; };
F.listen("dragover","#chThread",function(el,e){ if(!SEL||!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect="copy"; el.classList.add("drag"); });
F.listen("drop","#chThread",function(el,e){ if(!SEL||!hasFiles(e)) return; e.preventDefault(); el.classList.remove("drag"); chQueue(e.dataTransfer.files,SEL); });
document.addEventListener("dragleave",function(e){ var th=document.getElementById("chThread"); if(th&&(!e.relatedTarget||!th.contains(e.relatedTarget))) th.classList.remove("drag"); });
document.addEventListener("paste",function(e){ var t=e.target; if(!t||t.id!=="chText"||!SEL) return; var fl=e.clipboardData&&e.clipboardData.files; if(fl&&fl.length){ e.preventDefault(); chQueue(fl,SEL); } });

F.feed(function(){ var cs=((ST&&ST.convs)||[]).filter(function(c){ return c.unread&&!c.closed; }); if(!cs.length) return []; var n=cs.reduce(function(a,c){ return a+c.unread; },0);
  return [{id:"chat-unread-"+n+"-"+cs[0].id,rank:1,sev:"warn",icon:"chat",tag:["warn","Chat"],t:n+(n===1?" ungelesene Chat-Nachricht":" ungelesene Chat-Nachrichten"),d:cs.slice(0,3).map(nameOf).join(", ")+" – auf der Website.",acts:[["Antworten","go:chat","primary"]]}]; });
F.view({id:"chat",label:"Chat",short:"Chat",icon:"chat",order:15,count:function(){ return ST&&ST.ok!==false?(ST.unread||0):0; },render:render,after:after});
/* ── Neues Design Chat (Simon 03.12.2026: „alles im Stil vom Druckshop“) ──
   Kopf mit Segment „Website | WhatsApp“ und Status-Pille, Kennzahlen + „Braucht dich“ (#chSum), Unterhaltungen als Karten mit Avatar-Kachel und Pillen,
   Verlauf mit weichen Blasen, Eingabe als ruhige Fläche. Gilt auch für WhatsApp (zwa.js nutzt dieselben ch-…-Klassen in .view-chat). */
var V='.view-chat ';
F.css(V+'.ch-top{margin:0 0 16px;align-items:flex-end}'+V+'.ch-top h1{font-size:28px;font-weight:800;letter-spacing:-.025em;margin:0}'+V+'.ch-top p{font-size:13.5px}'+
  V+'.ch-tr{gap:10px}'+
  V+'.ch-mode{display:inline-grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:4px;border:0;border-radius:14px;background:var(--sunk)}'+
  V+'.ch-mode button{height:38px;padding:0 14px;border:0;border-radius:10px;background:none;font-weight:700;color:var(--ink-3);justify-content:center;transition:background .15s,color .15s,box-shadow .15s}'+
  V+'.ch-mode button[aria-pressed="true"]{background:var(--panel-solid,var(--panel));color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06),0 4px 12px rgba(0,0,0,.06)}'+
  V+'.ch-mn{background:var(--bad);color:#fff}'+
  V+'.ch-st{min-height:46px;padding:6px 16px 6px 8px;border:0;border-radius:99px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);font-size:14.5px;transition:transform .12s,background .15s}'+
  V+'.ch-st:active{transform:scale(.97)}'+V+'.ch-st .sw{width:46px;height:28px;border:0;background:var(--line-2)}'+V+'.ch-st .sw::after{width:22px;height:22px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2)}'+
  V+'.ch-st.on{background:var(--ok-soft);color:var(--ok)}'+V+'.ch-st.on .sw{background:var(--ok)}'+V+'.ch-st.on .sw::after{transform:translateX(18px)}'+V+'.ch-st small{font-size:11.5px}'+
  V+'.ch-sum:empty{display:none}'+
  V+'.ch-app{border:0;border-radius:22px;box-shadow:var(--card-sh);background:var(--panel-solid,var(--panel))}'+
  V+'.ch-list{border-right:1px solid var(--line);padding:8px;display:block}'+
  V+'.ch-c{grid-template-columns:42px minmax(0,1fr) auto;gap:4px 12px;padding:11px 12px;border:0;border-radius:16px;margin:0 0 4px;transition:background .15s,transform .12s}'+
  V+'.ch-c:hover{background:var(--sunk)}'+V+'.ch-c:active{transform:scale(.985)}'+V+'.ch-c[aria-current=true]{background:var(--glow-soft);box-shadow:inset 3px 0 0 var(--glow)}'+
  V+'.ch-av{width:42px;height:42px;border-radius:14px;background:var(--glow-soft);color:var(--glow);font-weight:800;font-size:14px}'+
  V+'.ch-c .t b{font-size:15px;font-weight:700}'+V+'.ch-c .t>span{color:var(--ink-3)}'+V+'.ch-c .t em:empty{display:none}'+V+'.ch-c .nk-flags{margin-top:5px}'+
  V+'.ch-c .r{align-self:start;padding-top:2px;font-variant-numeric:tabular-nums}'+
  V+'.ch-badge{min-width:22px;height:22px;line-height:22px;border-radius:99px;background:var(--bad);color:#fff;font-weight:800}'+
  V+'.ch-c.closed{opacity:.7}'+
  V+'.ch-empty2{padding:36px 16px}'+V+'.ch-none{background:none}'+V+'.ch-none .nk-empty{background:none;box-shadow:none}'+
  V+'.ch-hd{gap:10px 12px;padding:12px 16px;border-bottom:1px solid var(--line)}'+V+'.ch-hd .t b{font-size:16px;font-weight:800}'+
  V+'.ch-hd .seg{gap:3px;padding:3px;border:0;border-radius:12px;background:var(--sunk)}'+V+'.ch-hd .seg button{border:0;border-radius:9px;background:none;font-weight:700;color:var(--ink-3)}'+
  V+'.ch-hd .seg button[aria-pressed="true"]{background:var(--panel-solid,var(--panel));color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06),0 3px 8px rgba(0,0,0,.06)}'+
  V+'.ch-hd .ch-av{flex:none}'+
  V+'.ch-info{gap:6px;padding:8px 16px;border-bottom:1px solid var(--line)}'+V+'.ch-info>span{padding:3px 10px;border-radius:99px;background:var(--sunk);font-weight:600;font-size:12px;color:var(--ink-2)}'+
  V+'.ch-msgs{padding:16px;gap:8px;background:var(--sunk)}'+
  V+'.ch-m{padding:9px 14px;border:0;border-radius:20px;background:var(--panel-solid,var(--panel));box-shadow:0 1px 2px rgba(17,20,27,.06)}'+
  V+'.ch-m.v{border-bottom-left-radius:6px}'+V+'.ch-m.me{background:var(--glow-soft);border-bottom-right-radius:6px;box-shadow:none}'+
  V+'.ch-m.ki{background:var(--info-soft);border-bottom-right-radius:6px;box-shadow:none}'+V+'.ch-m .ki-t{border-radius:99px;padding:1px 8px}'+
  V+'.ch-m.sys{box-shadow:none;background:none;font-weight:600}'+V+'.ch-m small{font-variant-numeric:tabular-nums}'+
  V+'.ch-m.file{padding:4px}'+V+'.ch-img,'+V+'.ch-img img{border-radius:16px}'+V+'.ch-pdf .ic{border-radius:10px}'+
  V+'.ch-typing{background:var(--panel-solid,var(--panel));box-shadow:0 1px 2px rgba(17,20,27,.06);border-radius:18px}'+
  V+'.ch-comp{gap:8px;align-items:flex-end;padding:10px 12px;border-top:1px solid var(--line)}'+V+'.ch-comp textarea{border-radius:22px;padding:10px 16px}'+
  V+'.ch-comp .btn.primary{border-radius:99px;min-height:44px;padding:0 18px}'+V+'.ch-clip{border-radius:50%;min-width:44px;min-height:44px}'+
  V+'.ch-th.drag{outline-color:var(--glow)}'+
  '@media(max-width:900px){'+V+'.ch-top{margin-bottom:12px}'+V+'.ch-tr{width:100%}'+V+'.ch-mode{flex:1 1 100%}'+V+'.ch-st{width:100%;justify-content:flex-start}'+
    V+'.ch-hassel .ch-sum{display:none}'+V+'.ch-c{min-height:64px}'+V+'.ch-m{max-width:86%}'+V+'.ch-hd .acts{width:100%}}'+
  '@media (prefers-reduced-motion:reduce){'+V+'.ch-c,'+V+'.ch-st,'+V+'.ch-mode button{transition:none}'+V+'.ch-c:active,'+V+'.ch-st:active{transform:none}}');
/* ── iPhone Duo (Simon 28.12.2026): der Chat füllt den Bildschirm – Liste links, rechts Kennzahlen und „Braucht dich“, bis eine Unterhaltung offen ist.
   Zugeklappt: Liste direkt unter „Braucht dich“, die offene Unterhaltung nimmt den ganzen Bildschirm (auch WhatsApp). ── */
var R=':root .view-chat ';
var TOUCH=R+'.ch-top p{display:none}'+R+'.ch-top{margin:0;align-items:center}'+R+'.ch-st small{display:none}'+R+'.ch-st{min-height:44px;font-size:14px}'+
  R+'.ch-hd .acts>.muted{display:inline;font-size:0}'+R+'.ch-hd .acts>.muted::before{content:"KI";font-size:13px;font-weight:700}'+
  R+'.ch-hd .seg button{min-height:38px;min-width:42px;font-size:13px}'+R+'.ch-hd .acts .btn{min-height:40px;padding:0 12px}'+R+'.ch-hd .ch-morebtn{display:inline-flex;width:42px;padding:0;justify-content:center;font-size:18px}'+
  R+'.ch-hd:not(.more) .ch-x>.btn:not([data-act=choffer]){display:none}'+R+'.ch-hd .t b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  R+'.ch-hd .btn.danger{background:var(--bad-soft);color:var(--bad);border-color:transparent;box-shadow:none}'+
  R+'.ch-c .nk-flags{display:flex;flex-wrap:wrap;gap:4px}'+R+'.ch-c .nk-flag{width:max-content}'+R+'.ch-clip{padding:0;justify-content:center}'+R+'.ch-m small,'+R+'.ch-c em,'+R+'.ch-c .r{font-size:12px}'+
  R+'.ch-m a{display:inline-block;min-height:24px}'+R+'.ch-pdf a{padding:9px 0;margin-right:18px;font-size:14px}';
F.duoCss(TOUCH+':root main:has(>.view-chat){padding-bottom:10px}'+R+'.ch-top{flex-wrap:nowrap}'+R+'.ch-top h1{font-size:22px}'+
  R+'#chRoot,'+R+'#waRoot{gap:10px}'+R+'.ch-app{height:calc(100vh - var(--top-h) - 18px);height:calc(100dvh - var(--top-h) - 18px);min-height:0;grid-template-columns:300px minmax(0,1fr)}'+
  R+'#chRoot{display:grid;grid-template-columns:300px minmax(0,1fr)}'+R+'#chRoot>.ch-top{grid-column:1/-1}'+R+'#chRoot>.ch-app{grid-area:2/1/3/3}'+
  R+'#chRoot>.ch-sum{grid-area:2/2;z-index:1;align-self:start;min-width:0;max-height:calc(100dvh - var(--top-h) - 18px);overflow:auto;padding:14px 16px}'+R+'.ch-hassel>.ch-sum{display:none!important}'+
  R+'#chRoot:not(.ch-hassel):has(.nk-needs) .ch-none{display:none}'+R+'.ch-sum .nk-kpis{background:var(--sunk);box-shadow:none;margin:0 0 16px;grid-template-columns:repeat(4,minmax(0,1fr))}'+R+'.ch-sum .nk-kpi{min-width:0;padding:12px}'+
  R+'.ch-sum .nk-needs{margin:0}'+R+'.ch-sum .nk-needs-l{background:var(--sunk);box-shadow:none}'+
  R+'.ch-hd{flex-wrap:nowrap;padding:9px 12px 9px 16px}'+R+'.ch-hd .t{flex:1 1 0}'+R+'.ch-hd .acts{flex-wrap:nowrap}'+R+'.ch-hd.more{flex-wrap:wrap}'+R+'.ch-hd.more .t{flex:1 1 100%}'+R+'.ch-hd.more .acts{width:100%;flex-wrap:wrap}'+R+'.ch-hd.more .ch-morebtn{margin-left:auto}'+R+'.ch-hd.more .ch-x{display:flex;flex-wrap:wrap;gap:6px;width:100%}'+
  R+'.ch-info{flex-wrap:nowrap;overflow:hidden;padding:6px 12px;cursor:pointer}'+R+'.ch-info>span{flex:none}'+R+'.ch-info:not(.full)>span:nth-child(n+3){flex:0 1 auto;min-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+R+'.ch-info.full{flex-wrap:wrap}'+R+'.ch-info.full>span{flex:0 1 auto}'+
  'html.app-bar'+R+'.ch-app{border-bottom-left-radius:48px}html.app-bar'+R+'.ch-list{padding-bottom:28px}');
/* Tastatur offen: nur noch Name, Verlauf und Eingabe */
F.css('@media (min-width:901px) and (max-width:1000px) and (max-height:480px) and (pointer:coarse){'+R+'#chRoot:has(#chText:focus) .ch-top{display:none}'+R+'#chRoot:has(#chText:focus)>.ch-app{grid-row:1;height:calc(100dvh - 14px)}:root .app:has(#chText:focus) .topbar{display:none}:root:root main:has(>.view-chat #chText:focus){margin-top:0;padding-top:4px}'+R+'#chRoot:has(#chText:focus) .ch-info{display:none}}'+
  '@media(max-width:900px){'+TOUCH+R+'.ch-top{padding-top:8px}'+
  R+'.ch-top{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:12px 10px}'+R+'.ch-such{display:grid;place-items:center;grid-column:3;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:var(--sunk);color:var(--ink)}'+R+'.ch-such svg{width:20px;height:20px}'+R+'.ch-top .ch-tr{display:contents}'+R+'.ch-top .ch-mode{grid-column:1/-1;order:3}'+R+'.ch-top .ch-st{width:auto}'+
  R+'#chRoot,'+R+'#waRoot{display:flex;flex-direction:column;gap:14px}'+R+'.ch-sum{display:contents}'+R+'.ch-sum>*{margin-bottom:0;order:2;min-width:0;max-width:calc(100% + 32px)}'+R+'.ch-app{order:3}'+R+'.ch-sum .nk-kpis{order:4}'+R+'.ch-hassel .ch-sum>*{display:none}'+
  R+'.ch-app:not(.sel){height:auto;min-height:0}'+R+'.ch-app:not(.sel) .ch-list{overflow:visible;border:0}'+
  R+'.ch-app.sel{position:fixed;inset:0 0 calc(62px + env(safe-area-inset-bottom,0px));z-index:28;height:auto;min-height:0;border-radius:0;padding-top:env(safe-area-inset-top,0px);box-shadow:none}html.app-bar'+R+'.ch-app.sel{bottom:0}html.app-bar'+R+'.ch-app.sel .ch-comp{padding-bottom:calc(10px + env(safe-area-inset-bottom,0px))}'+
  R+'.ch-hd .t{flex:1 1 0}'+R+'.ch-hd .ch-back{min-width:44px;min-height:44px}'+R+'.ch-hd.more .ch-x{display:flex;flex-wrap:wrap;gap:6px;width:100%}}'+
  '@media (max-width:900px) and (max-height:480px){'+R+'.ch-app.sel:has(#chText:focus) :is(.acts,.ch-info){display:none}'+R+'.ch-app.sel:has(#chText:focus){bottom:0}:root body:has(.ch-app.sel #chText:focus) .tabbar{display:none}}');
})();
