/* KI (Claude) – Cockpit-Assistent: Chat-Fenster (Seitenleiste „KI-Assistent“ oder ⌘J / Strg+J).
   Antworten kommen gestreamt (Server-Sent Events). Der Assistent liest Cockpit-Daten über Werkzeuge am Server;
   To-Dos, Termine und Mail-Entwürfe kommen nur als Vorschlag und werden erst mit Klick angelegt. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
var K=F.KI=F.KI||{};
var LSK="fsc_ki_chat_v1";
var CH={sid:"",items:[],busy:false,ctrl:null};
(function(){ var s=F.ls(LSK); if(s&&s.sid&&Array.isArray(s.items)){ CH.sid=s.sid; CH.items=s.items.slice(-30); } if(!CH.sid) CH.sid="c"+Date.now().toString(36)+Math.random().toString(36).slice(2,8); })();
function save(){ F.ls(LSK,{sid:CH.sid,items:CH.items.slice(-30).map(function(it){ return {role:it.role,text:String(it.text||"").slice(0,6000),proposals:it.proposals||[],error:it.error||"",tools:it.tools||[]}; })}); }

/* ---------- Darstellung ---------- */
function md(t){
  var h=esc(t||"");
  h=h.replace(/\*\*([^*\n]+)\*\*/g,"<b>$1</b>").replace(/`([^`\n]+)`/g,"<code>$1</code>");
  var lines=h.split("\n"), out=[], inList=false;
  lines.forEach(function(l){ var m=l.match(/^\s*[-•*]\s+(.*)$/);
    if(m){ if(!inList){ out.push("<ul>"); inList=true; } out.push("<li>"+m[1]+"</li>"); return; }
    if(inList){ out.push("</ul>"); inList=false; }
    var hh=l.match(/^#{1,4}\s+(.*)$/); out.push(hh?"<p><b>"+hh[1]+"</b></p>":(l.trim()?"<p>"+l+"</p>":"")); });
  if(inList) out.push("</ul>");
  return out.join("");
}
function propHtml(p,i,j){
  var d=p.data||{}, done=p.done, body, btn;
  if(p.kind==="todo"){ body='<b>Aufgabe:</b> '+esc(d.text)+(d.due?' <span class="muted">fällig '+esc(F.de(d.due))+'</span>':''); btn="Anlegen"; }
  else if(p.kind==="event"){ body='<b>Termin:</b> '+esc(d.title)+' <span class="muted">'+esc(F.de(d.date))+(d.time?" "+esc(d.time)+(d.endTime?"–"+esc(d.endTime):""):"")+(d.location?" · "+esc(d.location):"")+'</span>'; btn="Anlegen"; }
  else if(p.kind==="invoice"){ body='<b>Rechnung:</b> '+esc(String(d.text||"aus Anfrage/Mail").slice(0,300)); btn="Rechnungsdialog öffnen"; }
  else { body='<b>Mail an '+esc(d.to||"?")+':</b> '+esc(d.subject||"")+'<div class="kich-mail">'+esc(String(d.text||"").slice(0,600))+(String(d.text||"").length>600?" …":"")+'</div>'; btn="Im Mail-Editor öffnen"; }
  return '<div class="kich-prop">'+body+'<div class="row">'+(done?'<span class="tag ok">'+esc(done)+'</span>':'<button type="button" class="btn primary" data-act="kiprop:'+i+'|'+j+'">'+btn+'</button><button type="button" class="btn" data-act="kipropx:'+i+'|'+j+'">Verwerfen</button>')+'</div></div>';
}
function itemHtml(it,i){
  if(it.role==="user") return '<div class="kich-u">'+esc(it.text)+'</div>';
  var tools=(it.tools||[]).length?'<div class="kich-tools">'+it.tools.map(function(t){ return '<span>'+F.svg("search")+esc(t)+'</span>'; }).join("")+'</div>':'';
  return '<div class="kich-a">'+tools+(it.text?md(it.text):(CH.busy&&i===CH.items.length-1&&!it.error?'<p class="muted kich-dots">Denke nach …</p>':''))+
    (it.notice?'<p class="muted">'+esc(it.notice)+'</p>':'')+(it.error?'<p class="bad-t">'+esc(it.error)+'</p>':'')+(it.proposals||[]).map(function(p,j){ return propHtml(p,i,j); }).join("")+'</div>';
}
var SUGG=["Was steht heute an?","Welche Rechnungen sind überfällig?","Wie sieht die UVA für dieses Quartal aus?","Gibt es neue Anfragen von Kunden?","Welche Termine habe ich diese Woche?"];
function logHtml(){
  if(!CH.items.length) return '<div class="kich-empty">'+F.svg("spark")+'<b>Frag dein Cockpit</b><span>Finanzen, UVA, Postfach, Termine, To-Dos, Plattformen, Websites. Änderungen schlägt der Assistent nur vor – anlegen tust du mit einem Klick.</span>'+
    (K.st&&!K.st.configured?'<span class="bad-t">'+esc(K.NOT_SET)+'</span>':'<div class="kich-sugg">'+SUGG.map(function(s){ return '<button type="button" class="btn" data-kisugg="'+esc(s)+'">'+esc(s)+'</button>'; }).join("")+'</div>')+'</div>';
  return CH.items.map(itemHtml).join("");
}
var TOUCH=!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches);   /* am Handy keine Tastenhinweise, Tastatur erst beim Antippen */
function host(){
  var h=document.getElementById("kiChat"); if(h) return h;
  h=document.createElement("section"); h.id="kiChat"; h.className="kichat"; h.hidden=true; h.setAttribute("aria-label","KI-Assistent");
  h.innerHTML='<div class="kich-h"><span class="kich-t">'+F.svg("spark")+'<b>KI-Assistent</b><span class="muted">Claude Opus 5.5</span></span><button type="button" class="btn icon" data-act="kichatnew" title="Neues Gespräch" aria-label="Neues Gespräch">↺</button><button type="button" class="btn icon" data-act="kichat" title="Schließen (Esc)" aria-label="Schließen">'+F.svg("close")+'</button></div>'+
    '<div class="kich-log" id="kiLog" aria-live="polite"></div><form class="kich-in" id="kiForm"><textarea id="kiIn" rows="2" placeholder="'+(TOUCH?"Frag etwas …":"Frag etwas … (Enter senden, Umschalt+Enter neue Zeile)")+'" aria-label="Nachricht an den Assistenten"></textarea><button type="submit" class="btn primary" id="kiSend">Senden</button></form>';
  document.body.appendChild(h);
  h.querySelector("#kiForm").addEventListener("submit",function(e){ e.preventDefault(); send(); });
  h.querySelector("#kiIn").addEventListener("keydown",function(e){ if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); send(); } if(e.key==="Escape"){ e.stopPropagation(); toggle(false); } });
  h.addEventListener("click",function(e){ var b=e.target.closest("[data-kisugg]"); if(b){ document.getElementById("kiIn").value=b.getAttribute("data-kisugg"); send(); } });
  return h;
}
function paint(scroll){
  var log=document.getElementById("kiLog"); if(!log) return;
  var near=log.scrollHeight-log.scrollTop-log.clientHeight<80;
  log.innerHTML=logHtml();
  if(scroll||near) log.scrollTop=log.scrollHeight;
  var b=document.getElementById("kiSend"); if(b){ b.textContent=CH.busy?"Stopp":"Senden"; b.classList.toggle("primary",!CH.busy); }
}
function toggle(on){
  var h=host(); if(on===undefined) on=h.hidden; h.hidden=!on; document.body.classList.toggle("kichat-on",on);
  if(on){ K.load(false).then(function(){ paint(true); }); paint(true); setTimeout(function(){ var i=document.getElementById("kiIn"); if(i&&!TOUCH) i.focus(); },30); }
}
K.chatSend=function(text){ toggle(true); var i=document.getElementById("kiIn"); if(i&&text){ i.value=text; send(); } };
K.chatOpen=function(text){ toggle(true); if(text){ var i=document.getElementById("kiIn"); if(i){ i.value=text; i.focus(); } } };
/* Frage von außen (z. B. „Frag dein Cockpit …“ auf Heute): öffnet den Chat und schickt sie ab.
   Leer → Chat nur öffnen. Läuft gerade eine Antwort, wird nichts abgebrochen – die Frage steht dann vorbereitet im Eingabefeld. */
F.kiAsk=K.ask=function(text){
  text=String(text||"").trim();
  if(!text){ toggle(true); return; }
  if(CH.busy){ K.chatOpen(text); F.toast("Der Assistent antwortet noch – deine Frage steht im Eingabefeld."); return; }
  K.chatSend(text);
};
F.action("kichat",function(){ toggle(); });
F.action("kichatnew",function(){ if(CH.ctrl) CH.ctrl.abort(); F.api("/admin/api/ki/chat-reset",{body:{sessionId:CH.sid}}).catch(function(){}); CH.sid="c"+Date.now().toString(36)+Math.random().toString(36).slice(2,8); CH.items=[]; CH.busy=false; save(); paint(true); var i=document.getElementById("kiIn"); if(i) i.focus(); });
document.addEventListener("keydown",function(e){
  if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&!e.altKey&&String(e.key).toLowerCase()==="j"){ e.preventDefault(); toggle(); }
  else if(e.key==="Escape"){ var h=document.getElementById("kiChat"); if(h&&!h.hidden&&!F.modalOpen()) toggle(false); }
});

/* ---------- Senden + Stream lesen ---------- */
function send(){
  if(CH.busy){ if(CH.ctrl) CH.ctrl.abort(); return; }
  var inp=document.getElementById("kiIn"), text=(inp.value||"").trim(); if(!text) return;
  inp.value="";
  var history=CH.items.filter(function(x){ return x.text; }).slice(-8).map(function(x){ return {role:x.role,text:x.text}; });
  CH.items.push({role:"user",text:text}); var a={role:"assistant",text:"",tools:[],proposals:[]}; CH.items.push(a);
  CH.busy=true; paint(true);
  var ctrl=window.AbortController?new AbortController():null; CH.ctrl=ctrl;
  var finish=function(){ CH.busy=false; CH.ctrl=null; save(); paint(); K.load(true); };
  fetch("/admin/api/ki/chat",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",cache:"no-store",body:JSON.stringify({sessionId:CH.sid,message:text,history:history}),signal:ctrl?ctrl.signal:undefined})
    .then(function(r){
      if(r.redirected&&/\/admin\/login/.test(r.url)){ location.href="/admin/login"; throw new Error("login"); }
      var ct=r.headers.get("content-type")||"";
      if(!/event-stream/.test(ct)) return r.json().then(function(j){ a.error=(j&&j.error)||("Fehler "+r.status); if(j&&j.code==="not_configured"&&K.st) K.st.configured=false; });
      var rd=r.body.getReader(), dec=new TextDecoder(), buf="";
      function handle(ev,data){
        var d; try{ d=JSON.parse(data); }catch(e){ return; }
        if(ev==="delta"){ if(d.t) a.text+=d.t; else if(a.text&&!/\n\n$/.test(a.text)) a.text+="\n\n"; }
        else if(ev==="tool"){ if(a.tools.indexOf(d.label)<0) a.tools.push(d.label); }
        else if(ev==="proposal") a.proposals.push({kind:d.kind,data:d.data});
        else if(ev==="notice") a.notice=d.t;
        else if(ev==="error") a.error=d.error;
        paint();
      }
      function pump(){ return rd.read().then(function(res){
        if(res.done) return;
        buf+=dec.decode(res.value,{stream:true});
        var parts=buf.split("\n\n"); buf=parts.pop();
        parts.forEach(function(chunk){ var ev="message", data=""; chunk.split("\n").forEach(function(l){ if(l.indexOf("event: ")===0) ev=l.slice(7); else if(l.indexOf("data: ")===0) data+=l.slice(6); }); if(data) handle(ev,data); });
        return pump(); }); }
      return pump();
    })
    .then(function(){ a.text=a.text.replace(/\s+$/,""); finish(); })
    .catch(function(e){ if(e&&e.name==="AbortError") a.notice="Abgebrochen."; else if(String(e&&e.message)!=="login") a.error="Keine Verbindung zum Server."; finish(); });
}

/* ---------- Vorschläge bestätigen ---------- */
function propOf(v){ var p=v.split("|"), it=CH.items[+p[0]]; return it&&it.proposals?it.proposals[+p[1]]:null; }
F.action("kipropx",function(v){ var p=propOf(v); if(!p) return; p.done="verworfen"; save(); paint(); });
F.action("kiprop",function(v){
  var p=propOf(v); if(!p||p.done) return; var d=p.data||{};
  var ok=function(t){ p.done=t; save(); paint(); };
  if(p.kind==="todo"){ if(!F.D){ F.toast("Daten noch nicht geladen.",true); return; } F.addTodo({text:d.text,due:d.due||""}).then(function(j){ if(j&&j.ok!==false) { ok("angelegt"); F.toast("Aufgabe angelegt (Aufträge)"); } }); return; }
  if(p.kind==="event"){
    var ev={id:"e"+Date.now().toString(36)+Math.random().toString(36).slice(2,5),title:d.title,date:d.date,time:d.time||"",endTime:d.endTime||"",location:d.location||"",notes:d.notes||"",source:"manual"};
    F.api("/admin/api/events").then(function(cur){ var base=(cur&&Array.isArray(cur.events))?cur.events:null; if(!base) throw new Error("load"); return F.api("/admin/api/events",{body:{events:base.concat([ev]),base:base}}); })
      .then(function(j){ if(j&&j.ok!==false&&Array.isArray(j.events)){ ok("angelegt"); F.toast("Termin angelegt",false,"Kalender",function(){ F.go("kal"); }); F.load(true); } else F.toast("Termin konnte nicht gespeichert werden.",true); })
      .catch(function(){ F.toast("Termine konnten nicht geladen werden.",true); });
    return;
  }
  if(p.kind==="invoice"){ if(!K.invoiceFromProposal) return; toggle(false); K.invoiceFromProposal(d); ok("Dialog geöffnet"); return; }
  if(p.kind==="mail"){
    var M=F.M||{}, m=d.mailId&&M.find?M.find(d.mailId):null;
    F.compose({title:m?"Antworten":"Neue Mail",to:d.to||(m&&(m.replyTo||m.from))||"",subject:d.subject||(m?"Re: "+String(m.subject||"").replace(/^(re|aw)\s*:\s*/i,""):""),text:d.text,inReplyTo:m&&m.messageId||undefined,account:m&&M.accOf?M.accOf(m):undefined});
    ok("im Editor geöffnet");
  }
});

/* ---------- Seitenleiste ---------- */
function rail(){
  var rf=document.querySelector(".rail-foot"); if(!rf||document.getElementById("rfKi")) return;
  var b=document.createElement("button"); b.type="button"; b.id="rfKi"; b.className="rf-ic"; b.setAttribute("data-act","kichat"); b.title="KI-Assistent (⌘J)"; b.innerHTML=F.svg("spark")+'<span>KI-Assistent</span><span class="muted" style="margin-left:auto">⌘J</span>';
  rf.insertBefore(b,rf.firstChild);
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",rail); else rail();

/* Neues Design (03.12.2026): schwebendes Fenster als solide Karte (Radius 24, weicher Schatten), Blasen, ruhiges Eingabefeld,
   Vorschläge als Chips; Handy: Blatt, das von unten hochfährt (mit Abstand zu Notch/Home-Balken). Glas-Regeln entfernt. */
F.css([
".kichat{position:fixed;right:16px;bottom:16px;top:16px;width:min(440px,calc(100vw - 32px));z-index:80;background:var(--panel-solid,var(--panel));border:0;border-radius:24px;box-shadow:var(--shadow-pop,0 20px 60px rgba(0,0,0,.25)),0 0 0 1px var(--line);display:flex;flex-direction:column;overflow:hidden;color:var(--ink)}",
".kichat[hidden]{display:none}",
".kich-h{display:flex;align-items:center;gap:6px;padding:14px 12px 12px 16px;border-bottom:1px solid var(--line)}",
".kich-t{display:flex;align-items:center;gap:10px;margin-right:auto;min-width:0}.kich-t svg{width:20px;height:20px;padding:8px;box-sizing:content-box;border-radius:12px;background:var(--glow-soft);color:var(--glow);flex:none}.kich-t b{font-size:16px;font-weight:800;letter-spacing:-.01em;white-space:nowrap}.kich-t .muted{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
".kich-h .btn.icon{border:0;box-shadow:none;background:var(--sunk);color:var(--ink-2);border-radius:50%;width:36px;min-width:36px;height:36px;min-height:36px;padding:0;justify-content:center}.kich-h .btn.icon:hover{background:var(--line);color:var(--ink)}.kich-h .btn.icon svg{width:17px;height:17px}",
".kich-log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:14px;background:var(--ground)}",
".kich-u{align-self:flex-end;max-width:85%;background:var(--glow);color:var(--on-glow,#fff);padding:9px 14px;border-radius:20px 20px 6px 20px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14.5px;line-height:1.45;box-shadow:0 4px 14px color-mix(in srgb,var(--glow) 22%,transparent)}",
".kich-a{align-self:flex-start;max-width:92%;overflow-wrap:anywhere;font-size:14.5px;line-height:1.55;color:var(--ink);background:var(--panel-solid,var(--panel));padding:11px 14px;border-radius:20px 20px 20px 6px;box-shadow:var(--card-sh)}.kich-a>:last-child{margin-bottom:0}.kich-a p{margin:0 0 8px;text-wrap:pretty;hyphens:auto}.kich-a ul{margin:0 0 8px;padding-left:20px}.kich-a li{margin:2px 0;text-wrap:pretty}.kich-a code{background:var(--sunk);padding:0 5px;border-radius:6px;font-size:.92em}",
".kich-tools{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}.kich-tools span{display:inline-flex;gap:4px;align-items:center;font-size:11.5px;font-weight:700;color:var(--glow);background:var(--glow-soft);border-radius:99px;padding:2px 9px}.kich-tools svg{width:11px;height:11px}",
".kich-prop{border:0;border-radius:16px;padding:12px 14px;display:grid;gap:10px;margin-top:8px;background:var(--sunk);text-wrap:pretty}.kich-prop .row{flex-wrap:wrap;gap:8px}.kich-prop .tag{border-radius:99px}",
".kich-mail{white-space:pre-wrap;font-size:13px;color:var(--ink-2);max-height:140px;overflow:auto;margin-top:6px;padding:8px 10px;border-radius:12px;background:var(--panel-solid,var(--panel))}",
".kich-in{display:flex;gap:8px;padding:10px 12px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--line);align-items:flex-end;background:var(--panel-solid,var(--panel))}",
".kich-in textarea{flex:1;resize:none;border:1px solid transparent;border-radius:16px;padding:10px 14px;background:var(--sunk);color:var(--ink);font:inherit;line-height:1.4;max-height:160px;transition:background .15s,box-shadow .15s,border-color .15s}",
".kich-in textarea::placeholder{color:var(--ink-3)}.kich-in textarea:focus{outline:none;background:var(--panel-solid,var(--panel));border-color:var(--glow);box-shadow:0 0 0 3px var(--glow-soft)}",
".kich-in .btn{min-height:44px;border-radius:14px;padding:0 16px}.kich-in .btn:active{transform:scale(.97)}",
".kich-empty{margin:auto;display:grid;gap:8px;text-align:center;justify-items:center;color:var(--ink-3);font-size:13.5px;max-width:340px;text-wrap:pretty}.kich-empty b{color:var(--ink);font-size:17px;font-weight:800}.kich-empty>svg{width:26px;height:26px;padding:13px;box-sizing:content-box;border-radius:50%;background:var(--glow-soft);color:var(--glow);margin-bottom:4px}",
".kich-sugg{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:8px}.kich-sugg .btn{white-space:normal;text-align:left;background:var(--panel-solid,var(--panel));border:0;box-shadow:var(--card-sh);border-radius:99px;min-height:38px;padding:7px 14px;font-weight:700;font-size:13.5px;color:var(--ink-2)}.kich-sugg .btn:hover{background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh-hi,var(--card-sh));color:var(--ink)}.kich-sugg .btn:active{transform:scale(.96)}",
"@media (prefers-reduced-motion:no-preference){.kichat:not([hidden]){animation:kiIn .22s cubic-bezier(.2,.8,.2,1)}.kich-dots{animation:kipulse 1.2s ease-in-out infinite}}",
"@keyframes kiIn{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}@keyframes kipulse{50%{opacity:.4}}@keyframes kiUp{from{transform:translateY(100%)}to{transform:none}}",
"@media (max-width:700px){.kichat{left:0;right:0;top:calc(10px + env(safe-area-inset-top,0px));bottom:0;width:auto;border-radius:28px 28px 0 0}.kichat::before{content:'';display:block;width:40px;height:5px;border-radius:99px;background:var(--line-2);margin:8px auto 0;flex:none}.kich-h{min-height:56px;padding-top:8px}.kich-h .btn.icon{width:44px;min-width:44px;height:44px;min-height:44px}.kich-in textarea{font-size:16px}}",
"@media (max-width:700px) and (prefers-reduced-motion:no-preference){.kichat:not([hidden]){animation:kiUp .3s cubic-bezier(.2,.8,.2,1)}}"
].join("\n"));
})();
