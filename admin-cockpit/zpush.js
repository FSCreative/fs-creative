/* Mitteilungen per Web Push (Handy und installierte App am PC): Service Worker registrieren, Abo anlegen, Themen wählen, Test senden.
   iPhone: nur in der „Zum Home-Bildschirm“-App (ab iOS 16.4) und nach Antippen erlaubt. Öffnen: data-act="pushcfg".
   Für andere Module: F.swReg() (aktiver Service Worker, z. B. für Hinweise am PC), F.pushEnable(themen); Antippen einer Mitteilung → Ansicht wechseln ohne Neuladen. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
if(F.icons&&!F.icons.bell) F.icons.bell='<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>';
var ok=("serviceWorker" in navigator)&&("PushManager" in window)&&("Notification" in window);
var standalone=(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;
var TOP=[["mail","Neue Mails im Posteingang"],["lead","Neue Anfragen (Website)"],["fin","Finanzen (Mahnungen, Zahllast, Belege)"],["mkt","Marketing (gepostet oder Fehler beim Posten)"],["wa","WhatsApp (neue Nachrichten)"]];
var TIC={mail:"inbox",lead:"user",fin:"wallet",mkt:"send",wa:"whatsapp"};
/* ── Neues Design (03.12.2026) für die Mitteilungs-Dialoge (hier und znotify.js „Hinweise am PC“): Schalter-Zeilen in Karten, Status-Pillen ──
   Liegt hier, weil znotify.js am Handy gar nicht lädt. Nur Klassen .nt-… im Dialog, sonst nichts. */
F.css('.nt-form{gap:14px}.nt-form .nt-h{font-size:20px;font-weight:800;letter-spacing:-.01em;margin:0}'+
  '.nt-pills{display:flex;flex-wrap:wrap;gap:6px}'+
  '.nt-list{border-radius:18px;background:var(--sunk);overflow:hidden}'+
  '.nt-row{display:flex;align-items:center;gap:12px;min-height:56px;padding:10px 14px;border-top:1px solid var(--line);cursor:pointer;transition:background .15s}.nt-row:first-child{border-top:0}.nt-row:hover{background:color-mix(in srgb,var(--panel) 50%,transparent)}'+
  '.nt-t{flex:1;min-width:0;display:grid;gap:1px}.nt-t b{font-size:14.5px;font-weight:700}.nt-t span{font-size:12.5px;color:var(--ink-3)}'+
  '.nt-sw{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:46px;height:28px;margin:0;border-radius:99px;background:var(--line-2);cursor:pointer;transition:background .2s}'+
  '.nt-sw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s}'+
  '.nt-sw:checked{background:var(--ok)}.nt-sw:checked::after{transform:translateX(18px)}.nt-sw:focus-visible{outline:none;box-shadow:0 0 0 3px var(--glow-soft)}'+
  '.nt-help{margin:0;padding:12px 14px;border-radius:16px;background:var(--sunk)}'+
  '.nt-devs{display:flex;flex-wrap:wrap;gap:6px;align-items:center}'+
  '.nt-form .fsd-btns .btn.primary{border-radius:99px}'+
  '@media (prefers-reduced-motion:reduce){.nt-sw,.nt-sw::after,.nt-row{transition:none}}');
function b64u(s){ var p="=".repeat((4-s.length%4)%4), b=atob((s+p).replace(/-/g,"+").replace(/_/g,"/")), a=new Uint8Array(b.length); for(var i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a; }
var REG=null;
function reg(){ if(!REG) REG=navigator.serviceWorker.register("/admin/sw.js",{scope:"/admin/"}).catch(function(e){ REG=null; throw e; }); return REG; }
/* showNotification braucht einen aktiven Worker – nach der ersten Registrierung kurz warten (navigator.serviceWorker.ready greift hier nicht: /admin liegt außerhalb von /admin/) */
function activeReg(r){ if(r.active) return r; var w=r.installing||r.waiting; if(!w) return r;
  return new Promise(function(res){ var t=setTimeout(function(){ res(r); },5000); w.addEventListener("statechange",function(){ if(w.state==="activated"){ clearTimeout(t); res(r); } }); }); }
F.swReg=function(){ return "serviceWorker" in navigator?reg().then(activeReg):Promise.reject(new Error("Kein Service Worker")); };
var mobile=/iPhone|iPad|Android/.test(navigator.userAgent);
function device(){ var u=navigator.userAgent; return (/iPhone/.test(u)?"iPhone":/iPad/.test(u)?"iPad":/Android/.test(u)?"Android":/Mac/.test(u)?"Mac":"Browser")+(standalone?" (App)":""); }
function current(){ return ok?reg().then(function(r){ return r.pushManager.getSubscription(); }):Promise.resolve(null); }
function ask(){ try{ var r=Notification.requestPermission(); return r&&r.then?r:new Promise(function(res){ Notification.requestPermission(res); }); }catch(e){ return Promise.reject(e); } }
function enable(topics,perm){
  return (perm||ask()).then(function(p){
    if(p!=="granted") throw new Error(p==="denied"?"Das iPhone hat Mitteilungen für das Cockpit abgelehnt. Falls „Cockpit“ unter Einstellungen → Mitteilungen fehlt: Symbol vom Home-Bildschirm löschen, in Safari neu „Zum Home-Bildschirm“ hinzufügen, von dort öffnen und hier erneut einschalten.":"Nicht erlaubt");
    return Promise.all([reg(),F.api("/admin/api/push")]); })
  .then(function(x){ var r=x[0], j=x[1]; if(!j||!j.ok) throw new Error((j&&j.error)||"Server nicht bereit");
    return r.pushManager.getSubscription().then(function(s){ return s||r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(j.publicKey)}); }); })
  .then(function(sub){ return F.api("/admin/api/push",{body:{op:"subscribe",subscription:sub.toJSON(),device:device(),topics:topics}}); });
}
/* Eigene iPhone-App (ios-cockpit): Web Push gibt es dort nicht, die App liefert die Gerätekennung und der Server sendet direkt über Apple */
var app=window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.mitteilung, inApp=!!(window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.leiste), appWait=[];
F.appPush=function(m){ var l=appWait; appWait=[]; l.forEach(function(f){ f(m||{}); }); };
function appAsk(op){ return new Promise(function(res,rej){ var t=op==="an"?0:setTimeout(function(){ rej(new Error("Die App antwortet nicht")); },15000);
  appWait.push(function(m){ clearTimeout(t); res(m); }); app.postMessage({op:op}); }); }
function appEnd(m){ return m.t?"https://api.sandbox.push.apple.com/3/device/"+m.t:""; }
function appMine(m){ return m&&m.t?F.api("/admin/api/push?endpoint="+encodeURIComponent(appEnd(m))).then(function(j){ return j&&j.mine?j:F.api("/admin/api/push?endpoint="+encodeURIComponent(appEnd(m).replace(".sandbox",""))); }):F.api("/admin/api/push"); }
function appSave(topics,m){ if(!m.t) return Promise.reject(new Error(m.s==="fehler"?"Apple-Anmeldung fehlgeschlagen: "+(m.e||""):"Mitteilungen sind für das Cockpit abgelehnt. Bitte unter Einstellungen → Apps → Cockpit → Mitteilungen erlauben."));
  return appMine(m).then(function(j){ if(j&&j.mine&&JSON.stringify(j.mine.topics)===JSON.stringify(topics)) return {ok:true};
    return F.api("/admin/api/push",{body:{op:"subscribe",subscription:{endpoint:appEnd(m),keys:{}},device:"iPhone (Cockpit-App)",topics:topics}}); })
  .then(function(j){ if(!j||j.ok===false) throw new Error((j&&j.error)||"Fehler"); appLs(topics.join(",")); return j; }); }
function appLs(v){ try{ if(v===undefined) return localStorage.getItem("fsc_app_push"); localStorage.setItem("fsc_app_push",v); }catch(e){ return null; } }
function sheet(){
  if(app){ appAsk("stand").then(function(m){ return appMine(m).then(function(j){ form(j||{},!!(j&&j.mine)); }); }).catch(function(e){ F.toast(e.message||String(e),true); }); return; }
  if(inApp){ F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">Mitteilungen</h2>'+F.btnClose()+'</div><p class="muted">Diese App-Version kann noch keine Mitteilungen. Bitte die neue Version per USB installieren.</p></div>',"narrow"); return; }
  if(!ok){ F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">Mitteilungen</h2>'+F.btnClose()+'</div><p class="muted">Dieser Browser kann keine Mitteilungen empfangen.'+(/iPhone|iPad/.test(navigator.userAgent)?' Am iPhone: in Safari auf <b>Teilen → Zum Home-Bildschirm</b> tippen und das Cockpit von dort öffnen (ab iOS 16.4).':'')+'</p></div>',"narrow"); return; }
  current().then(function(sub){ return F.api("/admin/api/push"+(sub?"?endpoint="+encodeURIComponent(sub.endpoint):"")).then(function(j){ form(j||{},!!(sub&&j&&j.mine)&&Notification.permission==="granted"); }); });
}
function form(j,on){
    var o={j:j}, tp=j.mine?j.mine.topics:["mail","lead","fin"], standalone_=standalone||!!app;
    F.modal('<form data-form="pushcfg" class="stackf nt-form"><div class="row-between"><h2 class="nt-h">Mitteilungen (Push)</h2>'+F.btnClose()+'</div>'+
      '<div class="nt-pills"><span class="nk-pill dot '+(on?"ok":"")+'">'+(on?"Auf diesem Gerät aktiv":"Auf diesem Gerät aus")+'</span><span class="nk-pill">'+esc(app?"iPhone (Cockpit-App)":device())+'</span></div>'+
      '<p class="muted" style="margin:0">'+(on?'Auf diesem Gerät aktiv.':'Auf diesem Gerät noch aus.')+(!mobile?' Push meldet sich auch, wenn das Cockpit geschlossen ist'+(standalone?' (App und Browser zählen als eigene Geräte).':' – in der installierten App bitte dort extra einschalten.'):'')+(/iPhone|iPad/.test(navigator.userAgent)&&!standalone_?' Am iPhone gehen Mitteilungen nur, wenn das Cockpit vom Home-Bildschirm geöffnet ist.':'')+'</p>'+
      '<div class="nt-list">'+TOP.map(function(t){ return '<label class="nt-row"><span class="nk-ic sm glow" aria-hidden="true">'+F.svg(TIC[t[0]]||"bell")+'</span><span class="nt-t"><b>'+esc(t[1])+'</b></span><input type="checkbox" class="nt-sw" name="t_'+t[0]+'"'+(tp.indexOf(t[0])>-1?" checked":"")+'></label>'; }).join("")+'</div>'+
      ((o.j.devices||[]).length?'<div class="nt-devs"><span class="muted small">Aktive Geräte:</span>'+o.j.devices.map(function(d){ return '<span class="nk-pill">'+esc(d.device)+'</span>'; }).join("")+'</div>':'')+
      '<div class="fsd-btns" style="justify-content:flex-end;flex-wrap:wrap">'+(on?'<button type="button" class="btn" data-act="pushtest">Test senden</button><button type="button" class="btn" data-act="pushoff">Ausschalten</button>':'')+'<button type="submit" class="btn primary">'+(on?"Speichern":"Mitteilungen einschalten")+'</button></div><div class="err" id="pushErr"></div></form>',"narrow");
}
F.action("pushcfg",sheet);
F.pushEnable=function(topics){ return ok?enable(topics,Promise.resolve(Notification.permission)):Promise.reject(new Error("Push nicht verfügbar")); };
/* Mitteilung angetippt → der Service Worker holt dieses Fenster nach vorne und sagt, welche Ansicht.
   Deep-Links „#ansicht/aktion:arg“ (z. B. „#kunden/lead:<id>“) öffnen danach direkt das Objekt (F.openHash, core.js) */
if("serviceWorker" in navigator){ navigator.serviceWorker.addEventListener("message",function(e){ var d=e.data||{}; if(d.type!=="fsc-go") return;
  var h=String(d.url||"").split("#")[1]||""; if(!h) return;
  if(F.openHash){ F.openHash(h); return; }
  if(F.views&&F.views.some(function(v){ return v.id===h; })&&F.current!==h) F.go(h); });
  try{ navigator.serviceWorker.startMessages(); }catch(e){} }
F.form("pushcfg",function(f){ var tp=TOP.map(function(t){ return t[0]; }).filter(function(k){ return f["t_"+k].checked; }), err=document.getElementById("pushErr");
  if(app){ appAsk("an").then(function(m){ return appSave(tp,m); }).then(function(){ F.closeModal(); F.toast("Mitteilungen gespeichert"); }).catch(function(e){ if(err) err.textContent=e.message||String(e); }); return; }
  var perm=Notification.permission==="granted"?null:ask();   // sofort im Antippen fragen – sonst lehnt das iPhone ohne Nachfrage ab
  current().then(function(sub){ if(sub&&!perm) return F.api("/admin/api/push",{body:{op:"topics",endpoint:sub.endpoint,topics:tp}}); return enable(tp,perm); })
  .then(function(j){ if(!j||j.ok===false) throw new Error((j&&j.error)||"Fehler"); F.closeModal(); F.toast("Mitteilungen gespeichert"); try{ localStorage.setItem("fsc_push_ask","done"); }catch(e){} })
  .catch(function(e){ if(err) err.textContent=e.message||String(e); }); });
F.action("pushtest",function(){ F.api("/admin/api/push",{body:{op:"test"}}).then(function(j){ F.toast(j&&j.sent?"Test gesendet":"Kein Gerät erreicht",!(j&&j.sent)); }); });
F.action("pushoff",function(){ if(app){ appAsk("stand").then(function(m){ return Promise.resolve().then(function(){ var e=appEnd(m); return Promise.all([e,e.replace(".sandbox","")].filter(Boolean).map(function(x){ return F.api("/admin/api/push",{body:{op:"unsubscribe",endpoint:x}}); })); }); }).then(function(){ appLs("off"); F.closeModal(); F.toast("Mitteilungen aus"); }).catch(function(e){ F.toast(e.message||String(e),true); }); return; }
  current().then(function(sub){ if(!sub) return; return F.api("/admin/api/push",{body:{op:"unsubscribe",endpoint:sub.endpoint}}).then(function(){ return sub.unsubscribe(); }); }).then(function(){ F.closeModal(); F.toast("Mitteilungen aus"); }); });
/* App-Start: Kennung auffrischen (Apple kann sie wechseln); beim ersten Mal fragen, nach „Ausschalten“ nie von selbst wieder an */
if(app) setTimeout(function(){ var v=appLs(); if(v==="off"||v==="spaeter") return;
  if(v) return appAsk("stand").then(function(m){ if(m.t) return appSave(v.split(","),m); }).catch(function(){});
  if(F.modalOpen&&F.modalOpen()) return; appLs("spaeter");
  F.confirm("Mitteilungen in der Cockpit-App einschalten? Du bekommst eine Meldung bei neuen Mails, Anfragen und Finanzen.","Einschalten",function(){ appAsk("an").then(function(m){ return appSave(["mail","lead","fin"],m); }).then(function(){ F.toast("Mitteilungen aktiv"); }).catch(function(e){ F.toast(e.message||String(e),true); }); }); },4000);
/* Einmal nachfragen: in der Home-Bildschirm-App am Handy, wenn noch nicht entschieden (App am PC: fragt znotify.js) */
if(ok&&standalone&&mobile&&Notification.permission==="default"){ var asked=null; try{ asked=localStorage.getItem("fsc_push_ask"); }catch(e){}
  if(!asked) setTimeout(function(){ try{ localStorage.setItem("fsc_push_ask","1"); }catch(e){} F.toast&&F.confirm&&F.confirm("Mitteilungen aufs Handy einschalten? Du bekommst eine Meldung bei neuen Mails, Anfragen und Chats.","Einschalten",function(){ enable(["mail","lead","fin"],ask()).then(function(){ F.toast("Mitteilungen aktiv"); }).catch(function(e){ F.toast(e.message||String(e),true); }); }); },4000); }
if(ok&&Notification.permission==="granted") reg().catch(function(){});
})();
