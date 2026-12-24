/* Diktieren in Mails: Mikrofon in der Werkzeugleiste des Mailfensters und in der Schnellantwort.
   Eigene iPhone-App: Spracherkennung der App (webkit.messageHandlers.diktat → FSC.diktat).
   Browser: SpeechRecognition. Web-App am iPhone kann das nicht – dort Hinweis auf das Mikrofon der Tastatur. */
(function(){
"use strict";
var F=window.FSC; if(!F) return;
var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
var app=null; try{ app=window.webkit.messageHandlers.diktat||null; }catch(e){}
var S={id:"",rec:null,mail:null,inter:"",range:null,last:0,t:0,n:0};
var root=document.documentElement;
function el(){ return document.getElementById(S.id); }
function mail(){ return S.id==="mqr"&&F.UI?F.UI.msel:null; }

/* gesprochene Zeichen → Satzzeichen, Leerzeichen und Großschreibung passend zum Text davor */
F.diktatText=function(t,vor){
  t=String(t||"").replace(/\s+/g," ").trim(); if(!t) return "";
  t=t.replace(/(^|\s)neuer absatz(?=[\s.,!?]|$)[.,]?/gi,"\n\n").replace(/(^|\s)neue zeile(?=[\s.,!?]|$)[.,]?/gi,"\n")
    .replace(/\s+komma(?=\s|$)/gi,",").replace(/\s+fragezeichen(?=\s|$)/gi,"?").replace(/\s+(ausrufezeichen|rufzeichen)(?=\s|$)/gi,"!").replace(/\s+doppelpunkt(?=\s|$)/gi,":")
    .replace(/(\S+)\s+punkt(?=\s*(\n|$))/gi,function(m,w){ return /^(der|den|dem|des|ein|einen|einem|kein|keinen|dieser|diesen|diesem|jeder|jeden|mein|meinen|pro|am|zum|im)$/i.test(w)?m:w+"."; })
    .replace(/[ \t]*\n[ \t]*/g,"\n").replace(/([.!?]\s+|\n)([a-zäöü])/g,function(m,a,b){ return a+b.toUpperCase(); });
  vor=String(vor||"").replace(/\u00a0/g," ");
  if(!vor.trim()||/[.!?]\s*$|\n\s*$/.test(vor)) t=t.replace(/^[a-zäöü]/,function(b){ return b.toUpperCase(); });
  if(vor&&!/\s$/.test(vor)&&!/^[\n.,!?:;]/.test(t)) t=" "+t;
  return t;
};
function esc(s){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }

/* Schreibstelle im Mailfenster: Cursor, sonst Ende des eigenen Textes (vor Signatur und Zitat) */
function stelle(b){
  var s=window.getSelection(), r=s.rangeCount?s.getRangeAt(0):null;
  if(r&&b.contains(r.commonAncestorContainer)) return r.cloneRange();
  if(S.range&&b.contains(S.range.startContainer)) return S.range.cloneRange();
  r=document.createRange(); r.selectNodeContents(b); var g=b.querySelector(".fsig,.qh,blockquote"); if(g) r.setEndBefore(g); r.collapse(false); return r;
}
function vorText(b,r){ var v=document.createRange(); v.selectNodeContents(b); v.setEnd(r.startContainer,r.startOffset); var d=document.createElement("div"); d.appendChild(v.cloneContents());
  d.querySelectorAll("br").forEach(function(x){ x.replaceWith("\n"); }); d.querySelectorAll("div,p,li").forEach(function(x){ x.prepend("\n"); }); return d.textContent; }
function schreibe(t){
  var b=el(); if(!b) return;
  if(b.value!==undefined){ var a=b.selectionStart, x=F.diktatText(t,b.value.slice(0,a)); if(!x) return; b.setRangeText(x,a,b.selectionEnd,"end"); b.dispatchEvent(new Event("input",{bubbles:true})); return; }
  var r=stelle(b), y=F.diktatText(t,vorText(b,r)); if(!y) return; var h=esc(y).replace(/\n/g,"<br>"), s=window.getSelection();
  if(document.activeElement===b){ s.removeAllRanges(); s.addRange(r); if(y.split("\n").every(function(z,i){ return (!i||document.execCommand("insertLineBreak"))&&(!z||document.execCommand("insertText",false,z)); })){ if(s.rangeCount) S.range=s.getRangeAt(0).cloneRange(); return; } }
  r.deleteContents(); var f=r.createContextualFragment(h), l=f.lastChild; r.insertNode(f); if(l){ r.setStartAfter(l); r.collapse(true); } S.range=r; b.dispatchEvent(new Event("input",{bubbles:true}));
}

function leiste(){
  var p=document.getElementById("diktP");
  if(!S.id){ if(p) p.remove(); root.removeAttribute("data-dikt"); return; }
  root.setAttribute("data-dikt",S.id);
  if(!p){ p=document.createElement("div"); p.id="diktP"; p.setAttribute("role","status"); p.innerHTML='<i aria-hidden="true"></i><span></span><button type="button" data-dikt-stop>Fertig</button>'; document.body.appendChild(p); }
  var v=window.visualViewport; p.style.setProperty("--kb",(v?Math.max(0,Math.round(innerHeight-v.height-v.offsetTop)):0)+"px"); /* über der Bildschirmtastatur */
  p.querySelector("span").textContent=S.inter||"Ich höre zu …";
}
function kommt(t,fertig){
  if(!S.id) return; S.last=Date.now();
  if(!el()||mail()!==S.mail){ stopp(false); return; }
  if(fertig){ S.inter=""; schreibe(t); } else S.inter=t; leiste();
}
/* nimm: noch nicht abgeschlossenen Satz übernehmen; spätere Ergebnisse zählen nicht mehr (nichts doppelt) */
function stopp(nimm){
  if(!S.id) return; S.n++; clearInterval(S.t); var r=S.rec; S.rec=null;
  if(nimm&&S.inter&&el()&&mail()===S.mail) schreibe(S.inter);
  S.inter=""; S.id=""; leiste();
  if(app) try{ app.postMessage({an:false}); }catch(e){}
  if(r) try{ r.abort(); }catch(e){}
}
F.diktatStopp=function(){ stopp(true); };
function tastatur(){ var b=el(); S.inter=""; stopp(false); if(b) b.focus(); F.toast("Hier bitte das Mikrofon auf der Tastatur antippen"); }
function fehler(c){
  if(c==="no-speech"||c==="aborted") return;
  if(c==="service-not-allowed"||c==="language-not-supported"){ tastatur(); return; }
  stopp(true); F.toast(c==="not-allowed"?"Mikrofon ist nicht erlaubt – bitte in den Einstellungen freigeben":c==="audio-capture"?"Kein Mikrofon gefunden":c==="network"?"Spracherkennung nicht erreichbar":"Diktieren hat nicht geklappt");
}
/* Meldungen der eigenen App: {t:Text, f:fertig} oder {e:Fehler} */
F.diktat=function(m){ if(!m) return; if(m.e) fehler(m.e); else kommt(String(m.t||""),!!m.f); };

function browser(n){
  var r=new SR(); S.rec=r; r.lang="de-DE"; r.continuous=true; r.interimResults=true; var ab=0;
  r.onresult=function(e){ if(n!==S.n) return; var z=""; for(var i=Math.max(ab,e.resultIndex);i<e.results.length;i++){ var x=e.results[i]; if(x.isFinal){ ab=i+1; kommt(x[0].transcript,true); if(n!==S.n) return; } else z+=x[0].transcript; } if(z) kommt(z,false); };
  r.onerror=function(e){ if(n===S.n) fehler(e.error); };
  r.onend=function(){ if(n!==S.n) return; if(S.inter){ var t=S.inter; kommt(t,true); } if(n===S.n&&S.rec===r) setTimeout(function(){ if(n===S.n) try{ browser(n); }catch(x){ stopp(true); } },250); };
  r.start();
}
function start(id){
  stopp(true); S.id=id; S.mail=mail(); S.inter=""; S.range=null; S.last=Date.now(); var n=++S.n;
  if(!el()){ S.id=""; return; }
  if(!app&&!SR){ tastatur(); return; }
  leiste();
  S.t=setInterval(function(){ if(!el()||mail()!==S.mail) stopp(false); else if(Date.now()-S.last>60000){ stopp(true); F.toast("Diktat beendet – eine Minute nichts gehört"); } },700);
  try{ if(app) app.postMessage({an:true}); else browser(n); }catch(e){ fehler("start"); }
}
document.addEventListener("mousedown",function(e){ if(e.target.closest&&e.target.closest("[data-dikt-an],[data-dikt-stop]")) e.preventDefault(); },true);
document.addEventListener("click",function(e){
  var t=e.target.closest?e.target:null; if(!t) return;
  var b=t.closest("[data-dikt-an]"); if(b){ e.preventDefault(); e.stopPropagation(); var id=b.getAttribute("data-dikt-an"); if(S.id===id) stopp(true); else start(id); return; }
  if(t.closest("[data-dikt-stop]")){ e.preventDefault(); e.stopPropagation(); stopp(true); return; }
  if(S.id&&t.closest('[data-act="mcsend"],[data-act="mcdraft"],[data-act="mcclose"],[data-act="mcmin"],[data-act="mcdiscard"],[data-act^="mx:"]')) stopp(true);
},true);
window.addEventListener("keydown",function(e){ if(S.id&&((e.key==="Enter"&&(e.metaKey||e.ctrlKey))||e.key==="Escape")){ stopp(true); if(e.key==="Escape"){ e.preventDefault(); e.stopImmediatePropagation(); } } },true);
if(window.visualViewport) window.visualViewport.addEventListener("resize",function(){ if(S.id) leiste(); });
document.addEventListener("visibilitychange",function(){ if(document.hidden) stopp(true); });
F.diktatKnopf=function(id){ return '<button type="button" class="diktb'+(id==="mqr"?" btn icon":"")+'" data-dikt-an="'+id+'" title="Diktieren" aria-label="Diktieren"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg></button>'; };

var st=document.createElement("style"); st.textContent=
'#diktP{position:fixed;left:50%;bottom:calc(var(--ab,20px) + var(--kb,0px) + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:400;display:flex;align-items:center;gap:12px;width:max-content;max-width:min(640px,calc(100vw - 24px));padding:8px 8px 8px 18px;border-radius:18px;background:var(--panel-solid,var(--panel));color:var(--ink);border:1px solid var(--line);box-shadow:var(--shadow-pop)}'+
'html[data-dikt=mcBody] #diktP{--ab:96px}@media (max-width:700px){html[data-dikt=mcBody] #diktP{--ab:132px}}'+
'#diktP span{flex:1;min-width:0;max-height:4.2em;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;line-height:1.4}'+
'#diktP i{flex:none;width:10px;height:10px;border-radius:50%;background:#ff6b5e;animation:diktp 1.2s ease-in-out infinite}@keyframes diktp{50%{opacity:.3}}'+
'#diktP button{flex:none;min-height:44px;padding:0 18px;border:0;border-radius:12px;background:var(--glow-soft);color:var(--glow-ink);font:inherit;font-weight:650;cursor:pointer}'+
'html[data-dikt=mcBody] [data-dikt-an=mcBody],html[data-dikt=mqr] [data-dikt-an=mqr]{background:#ff6b5e!important;color:#1b0f0e!important}'+
'@media (prefers-reduced-motion:reduce){#diktP i{animation:none}}';
document.head.appendChild(st);
})();
