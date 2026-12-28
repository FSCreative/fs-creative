/* Hinweise am PC: Popup (Mitteilung) + Ton bei neuer Mail im Posteingang oder neuer Website-Chat-Nachricht.
   Nur am Computer, solange das Cockpit offen ist – im Browser-Tab oder als installierte App (auch im Hintergrund). Einstellungen je Browser bzw. App (localStorage „fsc-dnotify“).
   Popups laufen über den Service Worker (registration.showNotification): nur so kommen sie auch in der installierten App (Chrome/Edge/Safari) zuverlässig an;
   gleicher tag wie beim Push („mail-<id>“) → dieselbe Mail meldet sich nur einmal.
   Öffnen: Glocke in der Kopfleiste bzw. data-act="dnotcfg". Eigene, sparsame Abfragen: Mails und Chat jede Minute (etag bzw. ?v=), Mails nicht während das Postfach offen ist. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
if(/iPhone|iPad|Android/.test(navigator.userAgent)) return;   // am Handy gibt es dafür Push
var K="fsc-dnotify", DEF={on:false,sound:true,mail:true,chat:true};
function cfg(){ try{ return Object.assign({},DEF,JSON.parse(localStorage.getItem(K)||"{}")); }catch(e){ return Object.assign({},DEF); } }
function save(c){ try{ localStorage.setItem(K,JSON.stringify(c)); }catch(e){} bell(); }
var hasN="Notification" in window;
var TCH=!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches), WO=TCH?"Hinweise auf diesem Gerät":"Hinweise am PC";
var standalone=(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;
/* Ton: kurzer Zweiklang per WebAudio (keine Datei); Browser erlauben Ton erst nach einem Klick im Cockpit → beim ersten Klick freischalten */
var AC=null; function ac(){ try{ AC=AC||new (window.AudioContext||window.webkitAudioContext)(); if(AC.state==="suspended") AC.resume(); }catch(e){} return AC; }
document.addEventListener("click",function(){ if(cfg().on&&cfg().sound) ac(); },{capture:true});
function beep(kind){ var a=ac(); if(!a) return; try{ var t=a.currentTime+0.02;
  (kind==="chat"?[[880,0],[1175,0.13],[1568,0.26]]:[[660,0],[990,0.15]]).forEach(function(n){ var o=a.createOscillator(), g=a.createGain(); o.type="sine"; o.frequency.value=n[0];
    g.gain.setValueAtTime(0.0001,t+n[1]); g.gain.exponentialRampToValueAtTime(0.22,t+n[1]+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t+n[1]+0.32); o.connect(g); g.connect(a.destination); o.start(t+n[1]); o.stop(t+n[1]+0.36); }); }catch(e){} }
function notify(title,body,go,tag){
  var o={body:String(body||"").slice(0,240),tag:tag,icon:"/logos/cockpit-icon-180.png",badge:"/logos/cockpit-favicon.png",data:{url:"/admin"+(go?"#"+go:"")}};
  var legacy=function(){ try{ var n=new Notification(title,{body:o.body,tag:tag,renotify:true,icon:o.icon}); n.onclick=function(){ try{ window.focus(); }catch(e){} if(go) F.go(go); n.close(); }; }catch(e){} };
  if(!F.swReg){ legacy(); return; }
  F.swReg().then(function(r){ return r.getNotifications({tag:tag}).then(function(l){ o.renotify=!l.length; return r.showNotification(title,o); }); }).catch(legacy);
}
function pop(kind,title,body,go,tag){
  var c=cfg(); if(!c.on||!c[kind]) return;
  if(c.sound) beep(kind);
  if(hasN&&Notification.permission==="granted") notify(title,body,go,tag||("fsc-"+kind));
  else if(!document.hidden&&F.toast) F.toast(title+(body?" – "+body:""));
}
/* neue Mails: ungelesene im Posteingang, die beim letzten Blick noch nicht da waren (erste Runde nur merken) */
var mailSeen=null, mailEtag="", mailQuiet=false;
/* Postfach offen und sichtbar: post.js fragt dort ohnehin alle 4 s ab → hier aussetzen; danach eine stille Runde (nur merken), damit Gesehenes nicht nachträglich meldet (Simon 16.11.2026) */
function pollMail(){ if(!cfg().on||!cfg().mail) return;
  if(F.current==="post"&&!document.hidden){ mailQuiet=true; return; }
  F.api("/admin/api/mail?etag="+encodeURIComponent(mailEtag)).then(function(md){
    if(md&&md.same) mailQuiet=false;   // nichts Neues seit dem letzten Stand → nächste Änderung ist echt neu
    if(!md||md.same||!Array.isArray(md.messages)) return; mailEtag=md.etag||"";
    var inbox=md.messages.filter(function(m){ return m&&m.id&&/^inbox$/i.test(m.folder||"INBOX")&&!m.deleted; });
    if(!mailSeen||mailQuiet){ mailQuiet=false; mailSeen=mailSeen||{}; inbox.forEach(function(m){ mailSeen[m.id]=1; }); return; }
    var fresh=inbox.filter(function(m){ return !mailSeen[m.id]&&!m.read; }); inbox.forEach(function(m){ mailSeen[m.id]=1; });
    if(fresh.length===1) pop("mail","Mail: "+(fresh[0].fromName||fresh[0].from||"unbekannt"),(fresh[0].subject||"(ohne Betreff)")+(F.M&&F.M.prevText&&F.M.prevText(fresh[0].preview)?"\n"+F.M.prevText(fresh[0].preview).slice(0,140):""),"post","mail-"+fresh[0].id);
    else if(fresh.length>1) pop("mail","Mail: "+fresh.length+" neue",fresh.slice(0,3).map(function(m){ return (m.fromName||m.from||"")+" – "+(m.subject||""); }).join("\n"),"post","mail");
  }).catch(function(){});
}
/* Chat: ungelesene Besucher-Nachrichten je Unterhaltung gestiegen → Hinweis */
var chatSeen=null, chatVer="";
function pollChat(){ if(!cfg().on||!cfg().chat) return;
  F.api("/admin/api/chat/state?v="+encodeURIComponent(chatVer)).then(function(j){
    if(!j||!j.ok||j.same||!Array.isArray(j.convs)) return; chatVer=j.ver||"";
    /* Die KI antwortet zuerst – Hinweis nur, wenn ein Besucher an dich übergeben wurde (human) bzw. dort weiterschreibt */
    var cur={}; j.convs.forEach(function(c){ cur[c.id]=(c.human?"h":"")+(c.unread||0); });
    if(!chatSeen){ chatSeen=cur; return; }
    var up=j.convs.filter(function(c){ var o=chatSeen[c.id]||""; return c.human&&(o.charAt(0)!=="h"||(c.unread||0)>parseInt(o.slice(1)||"0",10)); });
    var old=chatSeen; chatSeen=cur;
    if(up.length){ var c=up[0], nw=(old[c.id]||"").charAt(0)!=="h"; pop("chat",(nw?"Chat-Übergabe: ":"Website-Chat: ")+(c.name||("Besucher #"+c.no)),(nw?"Möchte mit dir sprechen – die KI hat übergeben\n":"Neue Nachricht\n")+((c.last&&c.last.text)||""),"chat","chat-"+c.id); }
  }).catch(function(){});
}
/* jede Minute (auch im Hintergrund – dafür sind die Hinweise da); vorher Mail 30 s / Chat 15 s (Energie, Simon 16.11.2026) */
setInterval(pollMail,60000); setInterval(pollChat,60000); setTimeout(function(){ pollMail(); pollChat(); },4000);
/* Glocke in der Kopfleiste + Einstellungen */
var ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
function bell(){ var host=document.querySelector(".topbar .tb-right"); if(!host) return; var b=document.getElementById("dnotBtn");
  if(!b){ b=document.createElement("button"); b.id="dnotBtn"; b.type="button"; b.className="tb-i"; b.setAttribute("data-act","dnotcfg"); var st=document.getElementById("stamp"); host.insertBefore(b,st?st.nextSibling:host.firstChild); }
  var on=cfg().on; b.innerHTML=ICON+(on?'<span class="dn-dot" aria-hidden="true"></span>':''); b.title=WO+(on?": an":": aus"); b.setAttribute("aria-label",b.title); }
F.css(".nt-form .nt-push{display:flex;align-items:center;justify-content:space-between;gap:10px}.nt-push .btn{flex:none;min-height:42px}.topbar #dnotBtn{position:relative}.topbar #dnotBtn .dn-dot{position:absolute;top:6px;right:6px;width:7px;height:7px;border-radius:50%;background:var(--ok)}");
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",bell); else bell();
F.action("dnotcfg",function(){
  var c=cfg(), perm=hasN?Notification.permission:"unsupported";
  /* Neues Design (03.12.2026): Schalter-Zeilen mit Symbol-Kachel in einer Karte, Status als Pillen (Stil in zpush.js, .nt-…) */
  var row=function(k,t,sub,ic){ return '<label class="nt-row"><span class="nk-ic sm '+(k==="on"?"ok":"glow")+'" aria-hidden="true">'+F.svg(ic)+'</span><span class="nt-t"><b>'+esc(t)+'</b>'+(sub?'<span>'+esc(sub)+'</span>':'')+'</span><input type="checkbox" class="nt-sw" name="'+k+'"'+(c[k]?" checked":"")+'></label>'; };
  F.modal('<form data-form="dnotcfg" class="stackf nt-form"><div class="row-between"><h2 class="nt-h">'+WO+'</h2>'+F.btnClose()+'</div>'+
    '<div class="nt-pills"><span class="nk-pill dot '+(c.on?"ok":"")+'">'+(c.on?"Eingeschaltet":"Ausgeschaltet")+'</span>'+(perm==="denied"?'<span class="nk-pill bad">Popups blockiert</span>':perm==="granted"?'<span class="nk-pill ok">Popups erlaubt</span>':'')+'<span class="nk-pill">'+(standalone?"Diese App":"Dieser Browser")+'</span></div>'+
    '<p class="muted" style="margin:0">Popup und Ton, solange das Cockpit offen ist ('+(standalone?'hier in der App':'in diesem Browser')+')'+(TCH?'':' – auch wenn du gerade in einem anderen Programm arbeitest')+'. Gilt nur für '+(standalone?'diese App':'diesen Browser')+'; App und Browser haben getrennte Einstellungen.'+
      (perm==="denied"?' <b>Mitteilungen sind für das Cockpit blockiert</b> – '+(standalone?(TCH?'in den Einstellungen des Geräts':'in den App-Einstellungen bzw. macOS'):'in den Website-Einstellungen (Schloss links neben der Adresse)')+' erlauben; der Ton funktioniert trotzdem.':'')+'</p>'+
    (TCH?'<div class="nt-help nt-push"><span class="muted small">Auch bei geschlossenem Cockpit benachrichtigt werden</span><button type="button" class="btn" data-act="pushcfg">Push einrichten</button></div>':'<p class="muted small nt-help">Kommt trotzdem nichts? Am Mac: <b>Systemeinstellungen → Mitteilungen</b> → „Cockpit“ bzw. „FS Cockpit“'+(standalone?'':' (oder deinen Browser)')+' → Mitteilungen erlauben. Auch bei geschlossenem Cockpit benachrichtigt werden: <button type="button" class="link" data-act="pushcfg">Push einrichten</button></p>')+
    '<div class="nt-list">'+row("on","Hinweise einschalten","Popup und Ton, solange das Cockpit offen ist","bell")+'</div>'+
    '<div class="nt-list">'+row("mail","Neue Mail im Posteingang","","inbox")+row("chat","Neue Nachricht im Website-Chat","nur wenn die KI an dich übergibt","chat")+row("sound","Ton abspielen","kurzer Zweiklang","zap")+'</div>'+
    '<div class="foot"><button type="button" class="btn" data-act="dnottest">Testen</button><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Speichern</button></span></div></form>');
});
F.form("dnotcfg",function(f){
  var c={on:f.on.checked,mail:f.mail.checked,chat:f.chat.checked,sound:f.sound.checked}; save(c); ac();
  var done=function(){ F.closeModal(); F.toast(WO+(c.on?" eingeschaltet":" ausgeschaltet")); };
  if(c.on&&hasN&&Notification.permission==="default"){ try{ var r=Notification.requestPermission(); if(r&&r.then) r.then(done,done); else done(); }catch(e){ done(); } } else done();
});
F.action("dnottest",function(){ var c=cfg(); ac(); beep("chat"); if(hasN&&Notification.permission==="default"){ try{ Notification.requestPermission(); }catch(e){} }
  if(hasN&&Notification.permission==="granted") notify("FS Cockpit","So sieht ein Hinweis aus.","","fsc-test"); else F.toast("Ton gespielt – Popups bitte "+(standalone?"für die App":"im Browser")+" erlauben"); });
/* Installierte App am PC: eigene Einstellungen/Berechtigung (z. B. Safari-App) → einmal fragen und dabei auch Push für die App einschalten (meldet sich dann auch bei geschlossener App) */
if(standalone&&hasN){ var saved=null, asked=null; try{ saved=localStorage.getItem(K); asked=localStorage.getItem("fsc-dnotify-app"); }catch(e){}
  if(!asked&&(!saved||Notification.permission==="default")) setTimeout(function(){ if(F.modalOpen&&F.modalOpen()) return; try{ localStorage.setItem("fsc-dnotify-app","1"); }catch(e){}
    F.confirm("Mitteilungen für die Cockpit-App einschalten? Popup und Ton bei neuer Mail und Chat-Nachricht – Anfragen und Finanz-Hinweise kommen per Push, auch wenn die App geschlossen ist.","Einschalten",function(){
      var go=function(p){ if(p!=="granted"){ F.toast("Mitteilungen nicht erlaubt – Glocke oben → Hinweise",true); return; } save(Object.assign(cfg(),{on:true})); ac();
        if(F.pushEnable) F.pushEnable(["mail","lead","fin"]).then(function(){ F.toast("Mitteilungen in der App aktiv"); },function(){ F.toast("Hinweise aktiv (Push nicht verfügbar)"); }); else F.toast("Hinweise aktiv"); };
      try{ var r=Notification.permission==="granted"?Promise.resolve("granted"):Notification.requestPermission(); if(r&&r.then) r.then(go,function(){ go("denied"); }); }catch(e){ go("denied"); } }); },3500); }
})();
