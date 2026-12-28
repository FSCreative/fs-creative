/* Einstellungen: Mail-Konten (Passwörter), privater iCloud-Kalender, Verbindungen (Kurzfassung → Seite „Verbindungen“, zconn.js), Darstellung, Beträge ausblenden.
   Öffnen: F.actions.settings() bzw. data-act="settings" – optional "settings:mail" / "settings:icloud" / "settings:int" (= "conn") / "settings:prefs" / "settings:ki" / "settings:<kontoKey>". */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;

F.css(
'.set{display:grid;gap:18px}'+
'.set-top h2{font-size:22px;font-weight:800;letter-spacing:-.02em;margin:0}'+
/* Abschnitte als Karten (neues Design 03.12.2026): Überschrift 17/800 mit Symbol-Kachel */
'.set-sec{display:grid;gap:12px;scroll-margin-top:64px;padding:16px 18px 18px;border-radius:20px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh)}'+
'.set-sec>h3{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:800;letter-spacing:-.01em;margin:0;text-wrap:balance}'+
'.set-ic{width:36px;height:36px;flex:none;border-radius:12px;display:grid;place-items:center;background:var(--glow-soft);color:var(--glow)}.set-ic svg{width:18px;height:18px}'+
'.set-p{margin:0;color:var(--ink-2);font-size:13.5px;line-height:1.5;text-wrap:pretty;hyphens:auto}'+
/* Sprung-Chips (bleiben oben haften) */
'.set-jump{position:sticky;top:-20px;z-index:2;display:flex;gap:8px;overflow-x:auto;margin:0 -4px;padding:6px 4px 8px;background:var(--panel-solid,var(--panel));scrollbar-width:none}.set-jump::-webkit-scrollbar{display:none}'+
'.set-jump button{flex:none;height:36px;padding:0 14px;border:0;border-radius:99px;background:var(--sunk);color:var(--ink-2);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;transition:background .15s,color .15s,transform .12s}'+
'.set-jump button:hover{background:var(--line);color:var(--ink)}.set-jump button:active{transform:scale(.96)}'+
'.set .set-needs{margin:0}.set .nk-needs-ok{margin:0;justify-self:start}.set .nk-needs-l{box-shadow:var(--card-sh)}'+
/* Karten liegen im Dialog → verschachtelte ruhige Fläche */
'.acard{border:0;border-radius:16px;padding:14px 16px;display:grid;gap:10px;background:var(--sunk)}'+
'.acard .ah{display:flex;align-items:center;gap:10px;flex-wrap:wrap}'+
'.acard .an{display:grid;min-width:0;flex:1}'+
'.acard .an b{font-size:15px;font-weight:700}'+
'.acard .an span{color:var(--ink-3);font-size:13px;overflow-wrap:anywhere}'+
'.acard .af{display:flex;gap:8px;flex-wrap:wrap;align-items:center}'+
'.acard .pw{display:flex;gap:6px;flex:1 1 240px;min-width:0;margin:0;border-radius:0;background:none;overflow:visible}'+   /* .pw heißt auch die Liste in plat.js: Rand und Fläche davon verschoben die Zeile */
'.acard .f{background:var(--panel-solid,var(--panel))}'+
'.acard .hint{font-size:12.5px;color:var(--ink-3);line-height:1.45}'+
'.acard .hint a{color:var(--info)}'+
'#setRoot .tag{border:0;border-radius:99px;padding:3px 10px;font-size:12px;font-weight:700}'+
'.amsg{font-size:13.5px;padding:10px 12px;border-radius:12px;line-height:1.45}'+
'.amsg.ok{background:var(--ok-soft);color:var(--ok)}'+
'.amsg.bad{background:var(--bad-soft);color:var(--bad)}'+
'.amsg.wait{background:var(--info-soft);color:var(--info)}'+
'.icl{display:grid;gap:2px;padding:4px;border-radius:14px;background:var(--panel-solid,var(--panel))}'+
'.icl label{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 10px;border-radius:10px;cursor:pointer;transition:background .15s}'+
'.icl label:hover{background:var(--sunk)}'+
'.icl label.ro{opacity:.55;cursor:default}'+
'.icl i{width:12px;height:12px;border-radius:50%;flex:none}'+
'.icl em{font-style:normal;font-size:11.5px;font-weight:700;color:var(--ink-3);margin-left:auto;padding:2px 8px;border-radius:99px;background:var(--sunk)}'+
/* Verbindungen: Kurzfassung mit Balken, Probleme antippbar */
'.set-cn{display:grid;gap:12px;padding:14px 16px;border-radius:16px;border:0;background:var(--sunk)}'+
'.set-cn-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:13.5px;color:var(--ink-2)}'+
'.set-cn-h b{font-size:16px;font-weight:800;color:var(--ink);font-variant-numeric:tabular-nums}'+
'.set-cn-h em{font-style:normal;font-weight:700;font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums;padding:2px 9px;border-radius:99px}'+
'.set-cn-h em.bad{color:var(--bad);background:var(--bad-soft)}.set-cn-h em.warn{color:var(--warn);background:var(--warn-soft)}'+
'.set-cn-bar{display:flex;gap:3px;height:8px;border-radius:99px;overflow:hidden;background:var(--line)}'+
'.set-cn-bar i{display:block;height:100%;min-width:4px;border-radius:99px}'+
'.set-cn-bar .ok{background:var(--ok)}.set-cn-bar .warn{background:var(--warn)}.set-cn-bar .bad{background:var(--bad)}'+
'.set-cn-l{display:grid;gap:0;border-radius:14px;background:var(--panel-solid,var(--panel));overflow:hidden}'+
'.set-cn-p{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:8px 12px;border:0;border-top:1px solid var(--line);border-radius:0;background:transparent;color:var(--ink);font:inherit;text-align:left;cursor:pointer;transition:background .15s}'+
'.set-cn-p:first-child{border-top:0}.set-cn-p:hover{background:var(--sunk)}'+
'.set-cn-p .dot{flex:none;margin:0}'+
'.set-cn-p>span:last-child{display:grid;min-width:0}'+
'.set-cn-p b{font-size:14px;font-weight:700}'+
'.set-cn-p small{font-size:12.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.set-cn .af .btn{min-height:44px}'+
'.set-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)}.set-row:first-of-type{border-top:0}'+
'.set .seg{max-width:460px;flex:1 1 280px}'+
'.set .seg button{min-height:40px}'+
'.set-foot{padding-top:4px}'+
'.set-tabs{position:sticky;top:-20px;background:var(--panel-solid,var(--panel));z-index:1;padding:4px 0}'+
'@media (max-width:900px){#setRoot .f{font-size:16px}#setRoot .acard .btn,#setRoot .acard .f{min-height:44px}.set .seg button{min-height:44px}.set-jump button{height:40px}.set-sec{padding:14px 14px 16px}.set-foot .btn{min-height:44px;flex:1 1 auto}}'+
'@media (prefers-reduced-motion:reduce){.set-jump button,.icl label,.set-cn-p{transition:none}.set-jump button:active{transform:none}}'
);

/* ---------- Zustand ---------- */
var S={data:null,err:"",msgs:{},poll:null};
var IC={step:"idle",user:"",pass:"",cals:[],sel:"",msg:"",ok:false,busy:false};
function icReset(){ IC={step:"idle",user:"",pass:"",cals:[],sel:"",msg:"",ok:false,busy:false}; }
function root(){ return document.getElementById("setRoot"); }

function accounts(){
  var d=S.data;
  if(d&&d.accounts&&d.accounts.length) return d.accounts;
  return ((F.D&&F.D.mail&&F.D.mail.accounts)||[]).map(function(a){ return Object.assign({},a,{ok:undefined}); });
}
function accStatus(a){
  var m=S.msgs[a.key]||{};
  if(m.restarting&&a.ok!==true) return '<span class="tag info">Wird verbunden …</span>';
  if(a.configured===false) return '<span class="tag warn">Passwort fehlt</span>';
  if(a.ok===true) return '<span class="tag ok">Verbunden</span>';
  if(a.ok===false) return '<span class="tag bad">Anmeldung fehlgeschlagen</span>';
  return '<span class="tag grey">'+(S.data?"Wird geprüft …":"Lade …")+'</span>';
}
function accCard(a,canSave){
  var m=S.msgs[a.key]||{}, k=esc(a.key), showLg=!a.primary&&(a.customLogin||m.showLogin);
  var hint=a.google?'Google-Konto: bitte ein <b>App-Passwort</b> verwenden, nicht das normale Passwort. Erstellen unter <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a> (als '+esc(a.user||"")+' angemeldet, die Bestätigung in zwei Schritten muss aktiv sein).'
    :(a.primary?'Das Passwort deines World4You-Postfachs.':'Passwort des Postfachs.');
  return '<div class="acard" data-akey="'+k+'">'+
    '<div class="ah"><span class="dot '+(a.ok===true?"ok":a.configured===false?"warn":a.ok===false?"bad":"")+'"></span><div class="an"><b>'+esc(a.label||a.key)+(a.primary?' <span class="tag grey">Hauptkonto</span>':'')+'</b><span>'+esc(a.user||"")+'</span></div>'+accStatus(a)+'</div>'+
    '<div class="af"><div class="pw"><input class="f" type="password" autocomplete="new-password" spellcheck="false" data-sk="pw:'+k+'" data-apw="'+k+'" aria-label="Passwort für '+esc(a.label||a.key)+'" placeholder="'+(a.configured===false?(a.google?"App-Passwort eintragen":"Passwort eintragen"):"Neues Passwort (leer = unverändert)")+'"><button type="button" class="btn" data-apweye="'+k+'" aria-label="Passwort anzeigen">Anzeigen</button></div>'+
    '<button type="button" class="btn primary" data-asave="'+k+'"'+(canSave===false?' disabled title="Railway-Token fehlt"':'')+(m.busy?' disabled':'')+'>'+(m.busy?"Wird geprüft …":"Prüfen &amp; speichern")+'</button></div>'+
    (a.primary?'':(showLg?'<label class="fl">Anmeldename, falls abweichend (z. B. Hauptadresse bei einem Alias)<input class="f" type="text" autocomplete="off" spellcheck="false" data-sk="lg:'+k+'" data-alogin="'+k+'" value="'+esc(a.customLogin||"")+'"></label>':'<div><button type="button" class="link" data-amore="'+k+'">Anmeldename weicht von der Adresse ab?</button></div>'))+
    '<div class="hint">'+hint+'</div>'+
    (m.text?'<div class="amsg '+(m.restarting?"wait":m.ok?"ok":"bad")+'" role="status">'+esc(m.text)+'</div>':'')+
  '</div>';
}

function icHtml(){
  var st=(S.data&&S.data.icloud)||{}, msg=IC.msg?'<div class="amsg '+(IC.ok?"ok":"bad")+'" role="status">'+esc(IC.msg)+'</div>':'';
  if(st.configured&&IC.step==="idle"){
    return '<div class="acard"><div class="ah"><span class="dot" style="background:'+esc(st.calColor||"var(--ok)")+'"></span><div class="an"><b>'+esc(st.calName||"Kalender")+'</b><span>'+esc(st.user||"")+'</span></div><span class="tag ok">Verbunden</span></div>'+
      '<div class="af"><button type="button" class="btn" data-ic="change">Anderen Kalender wählen</button><button type="button" class="btn" data-ic="disconnect">Trennen</button></div>'+msg+'</div>';
  }
  if(IC.step==="pick"){
    return '<div class="acard"><div class="ah"><div class="an"><b>Kalender auswählen</b><span>'+esc(IC.user)+'</span></div></div><div class="icl" role="radiogroup" aria-label="iCloud-Kalender">'+
      (IC.cals.length?IC.cals.map(function(c){ return '<label class="'+(c.writable?"":"ro")+'"><input type="radio" name="icl" value="'+esc(c.url)+'"'+(IC.sel===c.url?" checked":"")+(c.writable?"":" disabled")+'><i style="background:'+esc(c.color||"var(--info)")+'"></i><span>'+esc(c.name||"Kalender")+'</span>'+(c.shared?'<em>geteilt</em>':'')+(c.writable?'':'<em>nur lesen</em>')+'</label>'; }).join(""):'<div class="empty">Keine Termin-Kalender gefunden.</div>')+
      '</div><div class="af"><button type="button" class="btn" data-ic="back">Zurück</button><button type="button" class="btn primary" data-ic="save"'+(IC.busy||!IC.cals.length?" disabled":"")+'>'+(IC.busy?"Speichert …":"Speichern")+'</button></div>'+msg+'</div>';
  }
  return '<div class="acard">'+
    '<label class="fl">Apple-ID (E-Mail)<input class="f" type="email" autocomplete="off" spellcheck="false" id="icUser" data-sk="icuser" value="'+esc(IC.user||st.user||"")+'"></label>'+
    '<div class="af"><div class="pw"><input class="f" type="password" autocomplete="new-password" spellcheck="false" id="icPass" data-sk="icpass" aria-label="App-spezifisches Passwort" placeholder="App-spezifisches Passwort (xxxx-xxxx-xxxx-xxxx)"><button type="button" class="btn" data-ic="eye" aria-label="Passwort anzeigen">Anzeigen</button></div>'+
    '<button type="button" class="btn primary" data-ic="discover"'+(IC.busy?" disabled":"")+'>'+(IC.busy?"Verbinde …":"Verbinden")+'</button></div>'+
    '<div class="hint">Mit der Apple-ID anmelden, über die du den geteilten Kalender am iPhone siehst. Das <b>App-spezifische Passwort</b> erstellst du unter <a href="https://account.apple.com/account/manage" target="_blank" rel="noopener">account.apple.com</a> → Anmeldung und Sicherheit → App-spezifische Passwörter. Dein normales Apple-Passwort funktioniert hier nicht.</div>'+
    (st.configured?'<div><button type="button" class="link" data-ic="cancel">Abbrechen</button></div>':'')+msg+'</div>';
}

/* Verbindungen: nur die Kurzfassung (echte Prüfung am Server, hier nichts „verbunden“, nur weil eine Variable existiert) */
function intHtml(){
  var c=(S.data&&S.data.connections)||(F.D&&F.D.connections)||null;
  var btn='<div class="af"><button type="button" class="btn primary" data-act="conn">Verbindungen öffnen</button></div>';
  if(!c) return '<div class="set-cn"><p class="set-p">'+(S.err?esc(S.err):(S.data?"Noch nicht geprüft.":"Lade …"))+'</p>'+btn+'</div>';
  var act=c.total-c.off, prob=(c.problems||[]).slice(0,4), seg=function(n,k){ return n?'<i class="'+k+'" style="flex:'+n+'"></i>':""; };
  return '<div class="set-cn">'+
    '<div class="set-cn-h" role="status"><b>'+(act?esc(c.ok)+' von '+esc(act)+' laufen':'Noch nichts eingerichtet')+'</b>'+
      (c.error?'<em class="bad">'+esc(c.error)+(c.error===1?' Störung':' Störungen')+'</em>':'')+(c.warn?'<em class="warn">'+esc(c.warn)+(c.warn===1?' Hinweis':' Hinweise')+'</em>':'')+
      (c.checkedAt?'<span>geprüft '+esc(F.ago(c.checkedAt))+'</span>':'')+'</div>'+
    '<div class="set-cn-bar" aria-hidden="true">'+seg(c.error,"bad")+seg(c.warn,"warn")+seg(c.ok,"ok")+'</div>'+
    (prob.length?'<div class="set-cn-l">'+prob.map(function(p){ return '<button type="button" class="set-cn-p" data-act="conn:'+esc(p.key)+'"><span class="dot '+(p.state==="error"?"bad":"warn")+'"></span><span><b>'+esc(p.label)+'</b><small title="'+esc(p.detail||"")+'">'+esc(p.detail||"")+'</small></span></button>'; }).join("")+'</div>'
      :'<p class="set-p">Alle eingerichteten Verbindungen laufen.</p>')+
    btn+'</div>';
}
function skiHtml(){
  var sk=F.D&&F.D.skikaiser;
  if(!sk) return '<p class="set-p">Noch keine Daten geladen.</p>';
  if(!sk.configured) return '<div class="amsg wait">Nicht eingerichtet. Damit die App-Verkäufe erscheinen, am Server die Variablen <b>SKIKAISER_STATS_URL</b> und <b>SKIKAISER_STATS_TOKEN</b> setzen (Railway → Dienst der Website → Variables).</div>';
  if(sk.error) return '<div class="amsg bad">Eingerichtet, aber die Statistik antwortet nicht: '+esc(sk.error)+'. URL und Token prüfen.</div>';
  var t=sk.totals||{};
  return '<div class="amsg ok">Verbunden'+(t.count!=null?' · '+esc(t.count)+' Käufe '+esc(F.year)+' · <span class="money">'+F.eur((t.proceedsCents||0)/100)+'</span> Erlös nach Store-Gebühr':'')+'</div>';
}

function prefsHtml(){
  var t=F.theme(), p=!!F.ls("fsc_priv");
  return '<div class="set-row"><span>Darstellung</span><div class="seg" role="group" aria-label="Darstellung">'+[["auto","Automatisch"],["light","Hell"],["dark","Dunkel"]].map(function(o){ return '<button type="button" data-act="theme:'+o[0]+'" aria-pressed="'+(t===o[0])+'">'+o[1]+'</button>'; }).join("")+'</div></div>'+
    '<div class="set-row"><span>Beträge ausblenden<br><span class="muted" style="font-size:12.5px">Verdeckt alle Summen, z. B. beim Bildschirm teilen.</span></span><div class="seg" role="group" aria-label="Beträge" style="max-width:240px"><button type="button" data-setpriv="0" aria-pressed="'+!p+'">Sichtbar</button><button type="button" data-setpriv="1" aria-pressed="'+p+'">Ausgeblendet</button></div></div>';
}

/* ---------- Rendern (Eingaben bleiben beim Neuzeichnen erhalten) ---------- */
/* Neues Design (03.12.2026): Abschnitte mit Symbol-Kachel, Sprung-Chips oben, „Braucht dich“ aus echten Zuständen (Konten, Verbindungen) */
var SECS=[["set-mail","E-Mail-Konten","Konten","post"],["set-icloud","Privater Kalender (iCloud)","Kalender","kal"],["set-prefs","Ansicht","Ansicht","sun"],["set-ski","Skikaiser","Skikaiser","snow"],["set-ki","KI (Claude)","KI","sparkle"],["set-int","Verbindungen","Verbindungen","plug"]];
function secH(id){ var x=SECS.filter(function(s2){ return s2[0]===id; })[0]; return '<h3><span class="set-ic" aria-hidden="true">'+F.svg(x[3])+'</span>'+esc(x[1])+'</h3>'; }
function jumpChips(){
  return '<nav class="set-jump" aria-label="Bereiche">'+SECS.filter(function(x){ return x[0]!=="set-ki"||F.kiSettingsHtml; }).map(function(x){ return '<button type="button" data-setjump="'+x[0]+'">'+esc(x[2])+'</button>'; }).join("")+'</nav>';
}
function needsHtml(){
  var d=S.data; if(!d) return "";
  var it=[], add=function(tone,ic,t,sub,attr){ it.push('<button type="button" class="nk-need" '+attr+'><span class="nk-ic '+tone+'" aria-hidden="true">'+F.svg(ic)+'</span><span class="nk-need-t"><b>'+t+'</b>'+(sub?'<span>'+sub+'</span>':'')+'</span>'+F.svg("chevR")+'</button>'); };
  if(d.canSave===false) add("bad","lock","Speichern gerade nicht möglich","Der Railway-Token fehlt am Server",'data-setjump="set-mail"');
  accounts().forEach(function(a){ var m=S.msgs[a.key]||{}; if(m.restarting||m.busy) return;
    if(a.configured===false) add("warn","key","Passwort fehlt: "+esc(a.label||a.key),esc(a.user||""),'data-setjump="acc:'+esc(a.key)+'"');
    else if(a.ok===false) add("bad","alertCircle","Anmeldung fehlgeschlagen: "+esc(a.label||a.key),esc(a.user||"")+" · Passwort prüfen",'data-setjump="acc:'+esc(a.key)+'"'); });
  var c=d.connections||(F.D&&F.D.connections);
  if(c&&c.error){ var l=(c.problems||[]).filter(function(p){ return p&&p.state==="error"; }).map(function(p){ return p.label||p.key; }).slice(0,3);
    add("bad","plug",esc(c.error)+(c.error===1?" Verbindung gestört":" Verbindungen gestört"),esc(l.join(", "))||"Ursache und Behebung ansehen",'data-act="conn"'); }
  if(!it.length) return '<div class="nk-needs-ok">'+F.svg("checkCircle")+'<span>Nichts offen – alles eingerichtet</span></div>';
  return '<section class="nk-needs set-needs"><h3 class="nk-h2">Braucht dich</h3><div class="nk-needs-l">'+it.join("")+'</div></section>';
}
function body(){
  var d=S.data||{}, accs=accounts();
  return '<div class="set" id="setRoot">'+
    '<div class="row-between set-top"><h2>Einstellungen</h2>'+F.btnClose()+'</div>'+jumpChips()+needsHtml()+
    '<section class="set-sec" id="set-mail">'+secH("set-mail")+'<p class="set-p">Passwort eintragen und auf „Prüfen &amp; speichern“ klicken. Die Anmeldung wird zuerst getestet, dann wird das Passwort sicher beim Mail-Dienst hinterlegt (nicht im Browser gespeichert). Der Mail-Dienst startet danach kurz neu.</p>'+
      (d.canSave===false?'<div class="amsg bad">Speichern ist gerade nicht möglich: Der Railway-Token fehlt am Server.</div>':'')+
      (accs.length?accs.map(function(a){ return accCard(a,d.canSave); }).join(""):'<div class="muted">'+(S.err?esc(S.err):(S.data?"Der Mail-Dienst meldet keine Konten.":"Lade …"))+'</div>')+'</section>'+
    '<section class="set-sec" id="set-icloud">'+secH("set-icloud")+'<p class="set-p">Verbindet den Kalender im Cockpit mit einem iCloud-Kalender, z. B. dem mit deiner Lebensgefährtin geteilten. Private Termine landen dort und erscheinen auf allen iPhones; Änderungen am iPhone siehst du hier.</p>'+icHtml()+'</section>'+
    '<section class="set-sec" id="set-prefs">'+secH("set-prefs")+'<p class="set-p">Wird nur in diesem Browser gespeichert.</p>'+prefsHtml()+'</section>'+
    '<section class="set-sec" id="set-ski">'+secH("set-ski")+skiHtml()+'</section>'+
    (F.kiSettingsHtml?'<section class="set-sec" id="set-ki">'+secH("set-ki")+F.kiSettingsHtml()+'</section>':'')+
    '<section class="set-sec" id="set-int">'+secH("set-int")+'<p class="set-p">Alle Schnittstellen werden am Server regelmäßig geprüft – mit Grund, was davon abhängt und dem Weg zur Behebung.</p>'+intHtml()+'</section>'+
    '<div class="row set-foot" style="flex-wrap:wrap;gap:8px"><a class="btn" href="/admin/logout">Abmelden</a><button type="button" class="btn" data-act="revokeall" title="Meldet alle anderen Geräte und Browser ab – dieses Gerät bleibt angemeldet">Alle anderen Geräte abmelden</button><button type="button" class="btn primary" data-act="pkmanage">Passkey (Face ID) verwalten</button></div>'+
  '</div>';
}
function paint(){
  var r=root(); if(!r) return;
  var keep={}, ae=document.activeElement, fk=ae&&r.contains(ae)?(ae.getAttribute("data-sk")||(ae.getAttribute("data-asave")?"sv:"+ae.getAttribute("data-asave"):null)||(ae.getAttribute("data-ic")?"ic:"+ae.getAttribute("data-ic"):null)):null, sel=ae&&ae.selectionStart;
  r.querySelectorAll("[data-sk]").forEach(function(i){ keep[i.getAttribute("data-sk")]={v:i.value,t:i.type}; });
  var radio=r.querySelector("input[name=icl]:checked"); if(radio) IC.sel=radio.value;
  var dlg=r.closest(".dialog"), sc=dlg?dlg.scrollTop:0;
  r.outerHTML=body();
  r=root();
  Object.keys(keep).forEach(function(k){ var i=r.querySelector('[data-sk="'+k+'"]'); if(i){ i.value=keep[k].v; if(i.type==="password"||i.type==="text") i.type=keep[k].t; } });
  if(dlg) dlg.scrollTop=sc;
  if(fk){ var f=r.querySelector('[data-sk="'+fk+'"]')||(fk.indexOf("sv:")===0?r.querySelector('[data-asave="'+fk.slice(3)+'"]'):null)||(fk.indexOf("ic:")===0?r.querySelector('[data-ic="'+fk.slice(3)+'"]'):null); if(f&&!f.disabled){ f.focus(); try{ if(sel!=null) f.setSelectionRange(sel,sel); }catch(e){} } }
}

/* ---------- Laden + Abfragen alle 8 s, solange offen ---------- */
function load(){
  return F.api("/admin/api/settings").then(function(d){
    if(!d||d.ok===false){ S.err="Einstellungen konnten nicht geladen werden"+(d&&d.error?" ("+d.error+")":"")+"."; paint(); return; }
    S.data=d; S.err="";
    var reload=false;
    Object.keys(S.msgs).forEach(function(k){
      var m=S.msgs[k], a=(d.accounts||[]).find(function(x){ return x.key===k; });
      if(!m.restarting||!a) return;
      if(a.ok===true){ m.restarting=false; m.ok=true; m.text="Verbunden – die Mails werden jetzt geladen."; reload=true; }
      else if(a.ok===false&&a.configured!==false&&m.since&&Date.now()-m.since>60000){ m.restarting=false; m.ok=false; m.text="Anmeldung nach dem Neustart fehlgeschlagen – bitte das Passwort prüfen."; }
    });
    if(reload) F.load(true);
    paint();
  }).catch(function(){ S.err="Keine Verbindung zum Server."; paint(); });
}
function stopPoll(){ clearInterval(S.poll); S.poll=null; }
function startPoll(){ stopPoll(); S.poll=setInterval(function(){ if(!root()){ stopPoll(); return; } if(!document.hidden) load(); },8000); }

F.action("settings",function(where){
  if(!S.data) S.err="";
  if(IC.step!=="idle"&&!IC.busy) icReset();
  F.closeDrawer();
  F.modal(body(),"wide");
  load(); startPoll();
  var target=where==="icloud"?"set-icloud":where==="mail"||where==="konten"?"set-mail":where==="prefs"?"set-prefs":where==="int"||where==="conn"?"set-int":where==="ki"?"set-ki":where==="ski"?"set-ski":"";
  var acc=where&&!target?document.querySelector('#setRoot [data-akey="'+(window.CSS&&CSS.escape?CSS.escape(where):where)+'"]'):null;
  setTimeout(function(){
    var el=acc||(target&&document.getElementById(target));
    if(el){ el.scrollIntoView({block:"start"}); var i=el.querySelector("input")||(target==="set-int"&&el.querySelector("[data-act]")); if(i) i.focus(); }
    else { var c=document.querySelector("#setRoot [data-closemodal]"); if(c) c.focus(); }
  },40);
});

/* Passwort anzeigen, Anmeldename einblenden */
F.listen("click","#setRoot [data-apweye]",function(b){ var i=root().querySelector('[data-apw="'+b.getAttribute("data-apweye")+'"]'); if(!i) return; var show=i.type==="password"; i.type=show?"text":"password"; b.textContent=show?"Verbergen":"Anzeigen"; b.setAttribute("aria-label",show?"Passwort verbergen":"Passwort anzeigen"); i.focus(); });
F.listen("click","#setRoot [data-amore]",function(b){ var k=b.getAttribute("data-amore"); S.msgs[k]=Object.assign(S.msgs[k]||{},{showLogin:true}); paint(); var i=root().querySelector('[data-alogin="'+k+'"]'); if(i) i.focus(); });

/* Sprung zu einem Abschnitt/Konto im Dialog (Chips oben, „Braucht dich“) – bleibt im offenen Dialog */
F.listen("click","#setRoot [data-setjump]",function(b){ var k=b.getAttribute("data-setjump"), r=root(); if(!r) return;
  var el=k.indexOf("acc:")===0?r.querySelector('[data-akey="'+(window.CSS&&CSS.escape?CSS.escape(k.slice(4)):k.slice(4))+'"]'):document.getElementById(k); if(!el) return;
  var rm=window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches; el.scrollIntoView({block:"start",behavior:rm?"auto":"smooth"});
  if(k.indexOf("acc:")===0){ var i=el.querySelector("input"); if(i) setTimeout(function(){ try{ i.focus({preventScroll:true}); }catch(e){ i.focus(); } },rm?0:350); } });

/* Mail-Konto prüfen & speichern */
function saveAccount(key){
  var r=root(); if(!r) return;
  var pwEl=r.querySelector('[data-apw="'+key+'"]'), lgEl=r.querySelector('[data-alogin="'+key+'"]'), pw=(pwEl&&pwEl.value||"").trim();
  if(!pw){ S.msgs[key]=Object.assign(S.msgs[key]||{},{ok:false,restarting:false,text:"Bitte zuerst das Passwort eintragen."}); paint(); var p2=root().querySelector('[data-apw="'+key+'"]'); if(p2) p2.focus(); return; }
  var prev=S.msgs[key]||{};
  S.msgs[key]={busy:true,showLogin:prev.showLogin}; paint();
  F.api("/admin/api/settings/mail-account",{body:{key:key,pass:pw,login:lgEl?lgEl.value.trim():""}}).then(function(j){
    if(j&&j.ok){
      S.msgs[key]={ok:true,restarting:true,since:Date.now(),showLogin:prev.showLogin,text:(j.tested===false?"Gespeichert (Anmeldung nicht getestet).":"Anmeldung erfolgreich – gespeichert.")+" Der Mail-Dienst startet neu (ca. 1–2 Minuten), danach erscheinen die Mails im Postfach."};
      var i=root()&&root().querySelector('[data-apw="'+key+'"]'); if(i) i.value="";
      F.toast("Passwort gespeichert – Mail-Dienst startet neu");
    } else {
      var e=j&&j.error, t=e==="login_failed"?"Anmeldung abgelehnt – das Passwort stimmt nicht. Bei Google bitte ein App-Passwort verwenden."
        :e==="connect_failed"?"Mail-Server nicht erreichbar"+(j.detail?": "+j.detail:"")+"."
        :e==="railway_token_missing"?"Speichern nicht möglich: Der Railway-Token fehlt am Server."
        :e==="unknown_account"?"Dieses Konto kennt der Mail-Dienst nicht."
        :"Fehler: "+((j&&(j.detail||e))||"unbekannt");
      S.msgs[key]={ok:false,text:t,showLogin:prev.showLogin};
    }
    paint();
  }).catch(function(){ S.msgs[key]={ok:false,text:"Keine Verbindung zum Server.",showLogin:prev.showLogin}; paint(); });
}
F.listen("click","#setRoot [data-asave]",function(b){ if(!b.disabled) saveAccount(b.getAttribute("data-asave")); });
F.listen("keydown","#setRoot [data-apw],#setRoot [data-alogin]",function(el,e){ if(e.key!=="Enter") return; e.preventDefault(); saveAccount(el.getAttribute("data-apw")||el.getAttribute("data-alogin")); });

/* iCloud */
function icPost(b,cb){ IC.busy=true; paint(); F.api("/admin/api/settings/icloud",{body:b}).then(function(j){ IC.busy=false; cb(j||{ok:false}); paint(); }).catch(function(){ IC.busy=false; cb({ok:false,error:"Keine Verbindung zum Server."}); paint(); }); }
function icDiscover(){
  var r=root(), u=(r.querySelector("#icUser").value||"").trim(), p=(r.querySelector("#icPass").value||"").trim();
  if(!u||!p){ IC.msg="Bitte Apple-ID und App-spezifisches Passwort eintragen."; IC.ok=false; paint(); return; }
  IC.user=u; IC.pass=p; IC.msg="";
  icPost({action:"discover",user:u,pass:p},function(j){
    if(j.ok){ IC.step="pick"; IC.cals=j.calendars||[]; var w=IC.cals.filter(function(c){ return c.writable; }), sh=w.filter(function(c){ return c.shared; }); IC.sel=(sh[0]||w[0]||{}).url||""; IC.msg=""; }
    else { IC.pass=""; IC.ok=false; IC.msg=j.error==="login_failed"?"Anmeldung abgelehnt – bitte ein App-spezifisches Passwort verwenden (nicht das normale Apple-Passwort).":j.error==="missing"?"Bitte Apple-ID und Passwort eintragen.":"Verbindung fehlgeschlagen"+(j.detail?": "+j.detail:(j.error&&j.error!=="failed"?": "+j.error:""))+"."; var pi=root()&&root().querySelector("#icPass"); if(pi) pi.value=""; }
  });
}
F.listen("click","#setRoot [data-ic]",function(b){
  var a=b.getAttribute("data-ic"), r=root();
  if(a==="eye"){ var pi=r.querySelector("#icPass"); if(pi){ var show=pi.type==="password"; pi.type=show?"text":"password"; b.textContent=show?"Verbergen":"Anzeigen"; pi.focus(); } return; }
  if(a==="change"){ icReset(); IC.step="form"; IC.user=(S.data&&S.data.icloud&&S.data.icloud.user)||""; paint(); var pp=root().querySelector("#icPass"); if(pp) pp.focus(); return; }
  if(a==="cancel"){ icReset(); paint(); return; }
  if(a==="back"){ IC.step="form"; IC.msg=""; paint(); return; }
  if(a==="discover"){ icDiscover(); return; }
  if(a==="save"){
    var sel=r.querySelector("input[name=icl]:checked"); if(!sel){ IC.msg="Bitte einen Kalender wählen."; IC.ok=false; paint(); return; }
    IC.sel=sel.value;
    icPost({action:"save",user:IC.user,pass:IC.pass,calUrl:sel.value},function(j){
      if(j.ok){ icReset(); IC.msg="Verbunden mit „"+(j.calName||"Kalender")+"“ – private Termine erscheinen jetzt im Kalender."; IC.ok=true; load(); F.load(true); }
      else { IC.ok=false; IC.msg=j.error==="login_failed"?"Anmeldung abgelehnt – bitte erneut verbinden.":"Speichern fehlgeschlagen"+(j.detail?": "+j.detail:(j.error?" ("+j.error+")":""))+"."; }
    });
    return;
  }
  if(a==="disconnect"){
    /* Bestätigung inline statt Dialog-Wechsel, damit die Einstellungen offen bleiben */
    if(b.getAttribute("data-sure")!=="1"){ b.setAttribute("data-sure","1"); b.classList.add("danger"); b.textContent="Wirklich trennen?"; IC.msg="Die Termine bleiben in iCloud erhalten, erscheinen aber nicht mehr im Cockpit."; IC.ok=false;
      var m=r.querySelector("#set-icloud .amsg"); if(m) m.textContent=IC.msg; else b.closest(".acard").insertAdjacentHTML("beforeend",'<div class="amsg wait" role="status">'+esc(IC.msg)+'</div>'); IC.msg=""; return; }
    icPost({action:"disconnect"},function(j){ if(j.ok){ IC.msg="Getrennt."; IC.ok=true; load(); F.load(true); } else { IC.msg="Trennen fehlgeschlagen"+(j.error?" ("+j.error+")":"")+"."; IC.ok=false; } });
  }
});
F.listen("keydown","#setRoot #icUser,#setRoot #icPass",function(el,e){ if(e.key==="Enter"){ e.preventDefault(); icDiscover(); } });
F.listen("change","#setRoot input[name=icl]",function(el){ IC.sel=el.value; });

/* Beträge ausblenden (Schalter in den Einstellungen) */
F.listen("click","#setRoot [data-setpriv]",function(b){ var on=b.getAttribute("data-setpriv")==="1"; if(on!==!!F.ls("fsc_priv")) F.actions.priv(); });

/* Darstellung/Beträge auch von anderswo geändert → Schalter nachziehen */
var origTheme=F.theme; F.theme=function(t){ var r=origTheme.apply(this,arguments); if(t!==undefined) syncPrefs(); return r; };
var origPriv=F.priv; F.priv=function(on){ var r=origPriv.apply(this,arguments); if(on!==undefined) syncPrefs(); return r; };
function syncPrefs(){ var s=document.querySelector("#setRoot #set-prefs"); if(!s) return; s.innerHTML=secH("set-prefs")+'<p class="set-p">Wird nur in diesem Browser gespeichert.</p>'+prefsHtml(); }
F.onData(function(){ if(root()){ var s=document.querySelector("#setRoot #set-ski"); if(s) s.innerHTML=secH("set-ski")+skiHtml(); if(!(S.data&&S.data.connections)){ var c=document.querySelector("#setRoot #set-int .set-cn"); if(c) c.outerHTML=intHtml(); } } });

F.searcher(function(q){
  var hits=[["E-Mail-Konten & Passwörter","settings:mail","Einstellungen"],["Privater Kalender (iCloud) verbinden","settings:icloud","Einstellungen"],["Darstellung: Hell, Dunkel, Wie System","settings:prefs","Einstellungen"],["Skikaiser einrichten","settings:ski","Einstellungen"]];   /* „Verbindungen“ liefert zconn.js */
  return hits.filter(function(h){ return h[0].toLowerCase().indexOf(q)>-1; }).map(function(h){ return {group:"Einstellungen",label:h[0],sub:h[2],act:h[1]}; });
});

/* Sicherheitsprüfung 07.11.2026: alle anderen Sitzungen ungültig machen (z. B. Gerät verloren) */
F.action("revokeall",function(){ F.confirm("Alle anderen Geräte und Browser abmelden? Dieses Gerät bleibt angemeldet, überall sonst musst du dich neu anmelden (auch Handy und Cockpit-App).","Abmelden",function(){ F.api("/admin/api/session/revoke-all",{body:{}}).then(function(j){ F.toast(j&&j.ok?"Alle anderen Geräte sind abgemeldet":"Fehler",!(j&&j.ok)); }); }); });

/* Passkey als zweiter Faktor (Simon 07.11.2026): nach dem Passwort zusätzlich Face ID / Touch ID */
var PKB=function(s2){ s2=s2.replace(/-/g,"+").replace(/_/g,"/"); var b=atob(s2), a=new Uint8Array(b.length); for(var i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a.buffer; };
var PKE=function(buf){ var s2="", a=new Uint8Array(buf); for(var i=0;i<a.length;i++) s2+=String.fromCharCode(a[i]); return btoa(s2).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); };
function pkModal(j){ var L=(j&&j.list)||[];
  F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">Passkey · zweiter Faktor</h2>'+F.btnClose()+'</div>'+
    '<p class="muted" style="margin:0">'+(L.length?(j.off?'<b>Ausgeschaltet</b> über ADMIN_PASSKEY_OFF in Railway – es reicht das Passwort.':'<b>Aktiv:</b> Nach dem Passwort fragt das Cockpit nach Face ID / Touch ID.'):'Noch kein Passkey. Nach dem Hinzufügen fragt das Cockpit bei jeder Anmeldung zusätzlich nach Face ID / Touch ID.')+'</p>'+
    (L.length?'<div class="stackf" style="gap:6px">'+L.map(function(k){ return '<div class="row-between" style="padding:8px 10px;border:1px solid var(--line);border-radius:12px"><span><b>'+F.esc(k.name)+'</b><br><span class="muted small">hinzugefügt '+F.esc(String(k.created).slice(0,10).split("-").reverse().join("."))+(k.lastUsed?' · zuletzt '+F.esc(String(k.lastUsed).slice(0,10).split("-").reverse().join(".")):'')+'</span></span><button type="button" class="btn sm" data-act="pkdel:'+F.esc(k.id)+'">Entfernen</button></div>'; }).join("")+'</div>':'')+
    '<p class="muted small" style="margin:0">Tipp: auf Mac <b>und</b> iPhone je einen Passkey anlegen (über iCloud-Schlüsselbund sind sie ohnehin auf beiden). Notausgang, falls alle verloren: Railway-Variable <b>ADMIN_PASSKEY_OFF=1</b>.</p>'+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Schließen</button><button type="button" class="btn primary" data-act="pkadd">Passkey hinzufügen</button></span></div></div>',"narrow"); }
F.action("pkmanage",function(){ F.api("/admin/api/passkeys").then(function(j){ if(!j||!j.ok){ F.toast("Passkeys nicht ladbar",true); return; } pkModal(j); }); });
F.action("pkadd",function(){ if(!window.PublicKeyCredential){ F.toast("Dieser Browser unterstützt keine Passkeys",true); return; }
  var name=(/iPhone|iPad/.test(navigator.userAgent)?"iPhone":/Mac/.test(navigator.userAgent)?"Mac":"Gerät")+" · "+new Date().toLocaleDateString("de-AT");
  F.api("/admin/api/passkeys/options",{body:{}}).then(function(j){ if(!j||!j.ok) throw new Error((j&&j.error)||"Fehler"); var o=j.options; o.challenge=PKB(o.challenge); o.user.id=PKB(o.user.id); o.excludeCredentials=(o.excludeCredentials||[]).map(function(c){ return {type:c.type,id:PKB(c.id)}; }); return navigator.credentials.create({publicKey:o}); })
  .then(function(c){ return F.api("/admin/api/passkeys/register",{body:{name:name,clientDataJSON:PKE(c.response.clientDataJSON),attestationObject:PKE(c.response.attestationObject)}}); })
  .then(function(j){ if(!j||!j.ok) throw new Error((j&&j.error)||"Fehler"); F.toast("Passkey hinzugefügt – ab jetzt mit Face ID / Touch ID"); pkModal({list:j.list}); })
  .catch(function(e){ F.toast(e&&e.name==="NotAllowedError"?"Abgebrochen":((e&&e.message)||"Fehler"),true); }); });
F.action("pkdel",function(id){ F.confirm("Diesen Passkey entfernen? Ist es der letzte, reicht beim Anmelden wieder das Passwort allein.","Entfernen",function(){ F.api("/admin/api/passkeys/delete",{body:{id:id,confirm:true}}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; } F.toast("Passkey entfernt"); pkModal({list:j.list}); }); },true); });
})();

