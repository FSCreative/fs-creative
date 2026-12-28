/* Uploads: Links anlegen, über die Kunden ohne Anmeldung beliebig viele/große Dateien hochladen (www.fs-creative.at/upload/<token>), hier herunterladen.
   Daten: GET /admin/api/uploads (Links + Dateien + freier Speicher), POST {op:create|update|seen|deleteFile|deleteLink}, …/file (Download), …/zip (alle als ZIP) – Logik in uploads.js. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, de=F.de;
var ST=null, busy=false, CUR={};   // CUR[linkId] = geöffneter Ordner („Logos/Varianten“, "" = oberste Ebene)
function hb(n){ n=+n||0; return n>=1073741824?(n/1073741824).toFixed(1).replace(".",",")+" GB":n>=1048576?(n/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round(n/1024))+" KB"; }
function dt(iso){ return iso?de(String(iso).slice(0,10))+" "+String(iso).slice(11,16):""; }
var stSig="";   // nur bei Änderung neu zeichnen, außerhalb „Uploads“ nur die Leiste (Simon 16.11.2026)
function load(){ if(busy) return; busy=true; F.api("/admin/api/uploads").then(function(j){ busy=false; ST=j&&j.ok?j:{ok:false,error:(j&&j.error)||"Fehler",links:[]}; var sg=JSON.stringify(ST); if(sg!==stSig){ stSig=sg; F.renderFor("uploads"); } }).catch(function(){ busy=false; ST={ok:false,error:"Nicht erreichbar",links:[]}; F.render(); }); }
function isNew(l){ return l.lastAt&&(!l.seenAt||l.lastAt>l.seenAt); }
/* Aufbau wie die Kundenansicht (Wunsch Simon 05.11.2026): oben die Links als Karten, darunter je Link Kopf mit Link & Aktionen,
   dann drei Spalten – Ordnerbaum · Dateitabelle mit Pfad · Hochladen-Feld. Schmal (Handy) untereinander. */
F.css('.up-tabs{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin-bottom:14px}'+
  '.up-tab{display:grid;gap:3px;text-align:left;padding:12px 14px;border-radius:var(--r);border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer;font:inherit;min-width:0}'+
  '.up-tab b{font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.up-tab small{font-size:12.5px;color:var(--ink-3)}.up-tab[aria-current="true"]{border-color:var(--glow);box-shadow:0 0 0 1px var(--glow) inset}'+
  '.up-new{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--warn);margin-right:6px;vertical-align:1px}'+
  '.up-wrap{container-type:inline-size;display:grid;gap:12px}'+
  '.up-head{display:flex;gap:16px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;padding:16px 18px}.up-head>div{flex:1 1 300px;min-width:0}'+
  '.up-kick{font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--warn);margin:0 0 4px}.up-head h2{font-size:22px;margin:0 0 4px}.up-meta{font-size:13px;color:var(--ink-3)}'+
  '.up-url{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px}.up-url code{font-size:12.5px;background:var(--sunk);padding:5px 9px;border-radius:7px;overflow-wrap:anywhere}'+
  '.up-acts{display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start}.up-msg{font-size:13px;background:var(--sunk);border-radius:8px;padding:8px 10px;white-space:pre-line;margin-top:8px}'+
  '.up-grid{display:grid;grid-template-columns:200px minmax(0,1fr) 270px;gap:12px;align-items:start}'+
  '@container (max-width:980px){.up-grid{grid-template-columns:190px minmax(0,1fr)}.up-side{grid-column:1/-1}}@container (max-width:620px){.up-grid{grid-template-columns:minmax(0,1fr)}}'+
  '.up-card{padding:12px}.up-th{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px}.up-th b{font-size:14px}'+
  '.up-tree{display:grid;gap:2px}.up-tree button{display:flex;gap:7px;align-items:center;width:100%;text-align:left;background:none;border:0;padding:6px 8px;border-radius:8px;cursor:pointer;color:var(--ink);font:inherit;font-size:13.5px;min-width:0}'+
  '.up-tree button span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.up-tree button small{color:var(--ink-3);font-size:12px}.up-tree button:hover,.up-tree button.drop{background:var(--sunk)}.up-tree button[aria-current="true"]{background:var(--sunk);font-weight:700}'+
  '.up-bar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--line)}'+
  '.up-cr{display:flex;flex-wrap:wrap;gap:2px;align-items:center;font-size:13.5px}.up-cr button{background:none;border:0;padding:3px 6px;border-radius:6px;cursor:pointer;color:var(--ink);font:inherit}.up-cr button:hover,.up-cr button.drop{background:var(--sunk)}'+
  '.up-tbl{display:grid}.up-hd,.up-f,.up-d{display:grid;grid-template-columns:minmax(0,1fr) 120px 80px auto;gap:10px;align-items:center;font-size:13.5px;padding:8px 4px;border-bottom:1px solid var(--line)}'+
  '.up-hd{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);padding-top:10px}.up-f:hover,.up-d:hover,.up-d.drop{background:var(--sunk)}'+
  '.up-n{display:flex;gap:9px;align-items:center;min-width:0}.up-n span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.up-d .up-n{background:none;border:0;padding:0;cursor:pointer;color:var(--ink);font:inherit;font-weight:600;text-align:left}'+
  '.up-ext{flex:none;width:30px;height:22px;border-radius:5px;display:grid;place-items:center;font-size:9.5px;font-weight:800;letter-spacing:.02em;color:#fff;background:var(--ink-3)}'+
  '.up-ext.pdf{background:#e5484d}.up-ext.img{background:#30a46c}.up-ext.zip{background:#8e4ec6}.up-ext.doc{background:#0a84ff}.up-ext.vec{background:#f76b15}'+
  '.up-r{display:flex;gap:4px;justify-content:flex-end}.up-empty{padding:26px 10px;text-align:center;color:var(--ink-3);font-size:13.5px}'+
  '.up-drop{display:grid;justify-items:center;gap:6px;text-align:center;padding:22px 12px;border:2px dashed var(--line-2,var(--line));border-radius:12px;cursor:pointer;color:var(--ink-2)}.up-drop:hover{border-color:var(--glow);background:var(--sunk)}'+
  '.up-drop svg{width:26px;height:26px;color:var(--glow)}.up-drop b{color:var(--ink)}.up-drop small{font-size:12.5px;color:var(--ink-3)}.up-ub{display:grid;gap:6px;margin-top:10px}.up-ub .btn{justify-content:center}'+
  '.up-tgt{font-size:13px;color:var(--ink-3);margin:-4px 0 10px}.up-prog{font-size:13px;background:var(--sunk);border-radius:8px;padding:8px 10px;margin-top:10px}'+
  '.up-cv{display:grid;gap:8px;max-height:340px;overflow:auto;padding:2px 2px 10px}.up-b{max-width:88%;justify-self:start;background:var(--sunk);border-radius:14px 14px 14px 4px;padding:8px 11px;font-size:13.5px;white-space:pre-line;overflow-wrap:anywhere}.up-b.me{justify-self:end;background:color-mix(in srgb,var(--glow) 18%,var(--panel));border-radius:14px 14px 4px 14px}.up-b small{display:block;margin-top:3px;font-size:11.5px;color:var(--ink-3)}.up-cf{display:grid;gap:8px;border-top:1px solid var(--line);padding-top:10px;min-width:0}.up-cf textarea{resize:vertical;min-height:72px;width:100%;max-width:100%;min-width:0;box-sizing:border-box}.up-card,.up-side{min-width:0}.up-cfo{display:grid;gap:8px}.up-cfo label{align-items:flex-start;font-size:12.5px;line-height:1.35;overflow-wrap:anywhere}.up-cfo label input{flex:none;margin-top:1px}.up-cfo .btn{width:100%;justify-content:center}'+
  '@container (max-width:620px){.up-hd{display:none}.up-f,.up-d{grid-template-columns:minmax(0,1fr) auto}.up-f .muted,.up-d .muted{display:none}}');
var SEL="";
function hasNew(l){ return isNew(l); }
function handy(){ return (window.innerWidth<=900||!!(F.duo&&F.duo()))&&!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches); }   /* Finger statt Maus: nichts vom Ziehen erzählen */
/* Dateiname mit sinnvollen Umbruchstellen (nach _ und -), die Endung bleibt am letzten Wortstück */
function brk(n){ if(!handy()) return esc(n); var m=String(n).match(/^(.*?)([^_\-\s.]{0,8}\.[A-Za-z0-9]{1,8})$/), z=function(x){ return esc(x).replace(/([_-])/g,"$1<wbr>"); }; return m?z(m[1])+'<span class="up-end">'+esc(m[2])+'</span>':z(n); }
function cur(){ var L=(ST&&ST.links)||[]; return L.find(function(l){ return l.id===SEL; })||L.find(isNew)||L[0]||null; }
function extOf(n){ var e=(String(n).split(".").pop()||"").toLowerCase(); if(e===n.toLowerCase()) e="";
  var c=/^pdf$/.test(e)?"pdf":/^(jpe?g|png|gif|webp|heic|tiff?|bmp|svg)$/.test(e)?"img":/^(zip|rar|7z|gz|tar)$/.test(e)?"zip":/^(docx?|xlsx?|pptx?|txt|csv|odt)$/.test(e)?"doc":/^(ai|eps|psd|indd|cdr|afdesign|afphoto)$/.test(e)?"vec":"";
  return '<span class="up-ext '+c+'" aria-hidden="true">'+esc((e||"?").slice(0,4).toUpperCase())+'</span>'; }
/* Link-Karte (neues Design 03.12.2026): Symbol-Kachel, Titel, Dateien/Größe, Status-Pille „neu“ bzw. „geschlossen“ */
function tabHtml(l){ return '<button type="button" class="up-tab" data-act="upsel:'+esc(l.id)+'" aria-current="'+(cur()&&cur().id===l.id)+'">'+F.nk.ic(hasNew(l)?"upload":"cloud",hasNew(l)?"warn":l.active?"glow":"",true)+'<span class="up-tt"><b>'+(hasNew(l)?'<span class="up-new" title="Neue Dateien"></span>':'')+esc(l.title)+'</b>'+
  '<small>'+l.count+' Datei'+(l.count===1?'':'en')+(l.count?' · '+hb(l.bytes):'')+(l.active?'':'<span class="up-zu"> · geschlossen</span>')+'</small><small>'+(l.lastAt?'zuletzt '+dt(l.lastAt):'angelegt '+de(String(l.createdAt).slice(0,10)))+'</small></span>'+(hasNew(l)?F.nk.pill("neu","warn"):l.active?'':F.nk.pill("geschlossen",""))+'</button>'; }
/* Kennzahlen (Speicher als Haupt-Kachel mit Balken) und „Braucht dich“: neue Uploads, offene Korrekturen, unbeantwortete Kunden-Nachrichten */
function kpiHtml(L,tot){
  var files=L.reduce(function(a,l){ return a+(+l.count||0); },0), act=L.filter(function(l){ return l.active; }).length, mk=L.reduce(function(a,l){ return a+((l.marks&&+l.marks.open)||0); },0), cap=ST.free!=null?tot+(+ST.free||0):0;
  return F.nk.kpis([
    {lbl:"Speicher belegt",val:hb(tot),sub:ST.free!=null?"frei: "+hb(ST.free)+(cap?" · "+Math.round(tot/cap*100)+" % belegt":""):"freier Speicher unbekannt",prog:cap?tot/cap*100:null},
    {lbl:"Geteilte Ordner",val:String(L.length),sub:act+" offen"+(L.length-act?" · "+(L.length-act)+" geschlossen":"")},
    {lbl:"Dateien",val:String(files),sub:"in allen Ordnern"},
    {lbl:"Korrekturen offen",val:String(mk),sub:mk?"vom Kunden im Aktuellen Stand":"nichts offen",tone:mk?"warn":""}]); }
function needsHtml(L){ var it=[];
  L.filter(isNew).forEach(function(l){ it.push({tone:"warn",icon:"upload",t:"Neue Dateien: "+esc(l.title),sub:l.count+" Datei"+(l.count===1?"":"en")+(l.lastAt?" · zuletzt "+dt(l.lastAt):""),act:"upsel:"+l.id}); });
  L.forEach(function(l){ var ms=l.msgs||[], m=ms[ms.length-1]; if(m&&m.by!=="fs") it.push({tone:"glow",icon:"message",t:"Nachricht vom Kunden: "+esc(l.title),sub:esc(String(m.text||"").slice(0,90))+" · "+dt(m.at),act:"upsel:"+l.id}); });
  L.forEach(function(l){ var o=l.marks&&+l.marks.open; if(o) it.push({tone:"bad",icon:"edit",t:o+(o===1?" Korrektur":" Korrekturen")+" offen: "+esc(l.title),sub:"im Aktuellen Stand – abhaken oder antworten",act:"upsel:"+l.id}); });
  return F.nk.needs(it.slice(0,6)); }
function headHtml(l){ var part=(l.files||[]).filter(function(f){ return !f.done; });
  return '<section class="panel up-head"><div><p class="up-kick">Geteilter Ordner'+(l.active?'':' · geschlossen')+'</p><h2>'+esc(l.title)+'</h2>'+
    '<div class="up-meta">'+l.count+' Datei'+(l.count===1?'':'en')+(l.count?' · '+hb(l.bytes):'')+(part.length?' · '+part.length+' unvollständig':'')+(l.lastAt?' · zuletzt '+dt(l.lastAt):'')+' · angelegt '+de(String(l.createdAt).slice(0,10))+(l.expires?' · offen bis '+de(String(l.expires).slice(0,10)):'')+'</div>'+
    (l.note?'<div class="up-meta">Hinweis für den Kunden: '+esc(l.note)+'</div>':'')+
    '<div class="up-url"><code>'+esc(l.url)+'</code></div>'+
    '</div>'+
    standBox(l)+
    '<div class="up-acts"><button type="button" class="btn sm" data-act="upcopy:'+esc(l.id)+'">'+F.svg("link")+' Link kopieren</button><button type="button" class="btn sm" data-act="upmail:'+esc(l.id)+'">'+F.svg("send")+' Per Mail</button>'+
    '<a class="btn sm" href="'+esc(l.url)+'" target="_blank" rel="noopener">'+F.svg("external")+' Kundenansicht</a>'+
    '<button type="button" class="btn sm up-m" data-act="upmore:l|'+esc(l.id)+'" aria-label="Weitere Aktionen">'+F.svg("vdots")+'</button><button type="button" class="btn sm" data-act="uptoggle:'+esc(l.id)+'">'+F.svg("lock")+' '+(l.active?"Schließen":"Wieder öffnen")+'</button>'+
    '<button type="button" class="btn sm" data-act="updell:'+esc(l.id)+'" style="color:var(--bad)">'+F.svg("trash")+' Löschen</button></div></section>'; }
function treeHtml(l){ var d=CUR[l.id]||"", all=(l.files||[]).filter(function(f){ return f.done; });
  function cnt(x){ return all.filter(function(f){ return inDir(f.dir,x); }).length; }
  function item(x,depth){ return '<button type="button" data-act="updir:'+esc(l.id)+'|'+esc(x)+'" data-updrop="'+esc(l.id)+'|'+esc(x)+'" style="padding-left:'+(8+depth*14)+'px"'+(x===d?' aria-current="true"':'')+'>'+FOLDER+'<span>'+esc(x?x.split("/").pop():"Alle Dateien")+'</span><small>'+cnt(x)+'</small></button>'+
    (x===""?"":"")+kids(l,x).map(function(k){ return item(k,depth+1); }).join(""); }
  return '<aside class="panel up-card" data-upos="'+esc(l.id)+'"><div class="up-th"><b>Ordner</b><button type="button" class="btn sm" data-act="upmkdir:'+esc(l.id)+'">'+(handy()?"+ Unterordner":"+ Neuer Ordner")+'</button></div><nav class="up-tree" aria-label="Ordner">'+item("",0)+'</nav></aside>'; }
/* Sortierung (Simon 16.11.2026): Name oder Uploaddatum (Standard: neueste zuerst); Ordner zeigen, wann darin zuletzt eine Datei dazukam */
var SO="d-"; try{ SO=localStorage.getItem("fsc-up-sort-c")||"d-"; }catch(e){}
F.css('.up-srt{background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer;text-transform:inherit;letter-spacing:inherit}.up-srt:hover{color:var(--ink)}.up-srt.on{color:var(--ink);font-weight:700}.up-d .up-n>span{display:flex;flex-direction:column;min-width:0}.up-cnt{font-size:11.5px;color:var(--ink-3);font-weight:400}');
function fAt(f){ return f.doneAt||f.at||""; }
function srt(ka,kb,na,nb){ var r=SO[0]==="n"?na.localeCompare(nb,"de"):(ka<kb?-1:ka>kb?1:na.localeCompare(nb,"de")); return SO[1]==="-"?-r:r; }
function hdBtn(k,t){ var on=SO[0]===k; return '<button type="button" class="up-srt'+(on?' on':'')+'" data-act="upsort:'+k+'">'+t+(on?(SO[1]==="-"?" ↓":" ↑"):"")+'</button>'; }
F.action("upsort",function(k){ SO=SO[0]===k?k+(SO[1]==="-"?"+":"-"):k+(k==="d"?"-":"+"); try{ localStorage.setItem("fsc-up-sort-c",SO); }catch(e){} F.render(); });
function mainHtml(l){
  var d=CUR[l.id]||"", files=(l.files||[]).filter(function(f){ return (f.dir||"")===d; }), p=d?d.split("/"):[];
  if(d&&(l.dirs||[]).indexOf(d)<0){ CUR[l.id]=""; return mainHtml(l); }
  var cr='<div class="up-bar"><nav class="up-cr" aria-label="Pfad"><button type="button" data-act="updir:'+esc(l.id)+'|" data-updrop="'+esc(l.id)+'|">'+FOLDER+' Alle Dateien</button>'+
    p.map(function(x,i){ var q=p.slice(0,i+1).join("/"); return ' › <button type="button" data-act="updir:'+esc(l.id)+'|'+esc(q)+'" data-updrop="'+esc(l.id)+'|'+esc(q)+'"'+(i===p.length-1?' aria-current="true" style="font-weight:700"':'')+'>'+esc(x)+'</button>'; }).join("")+'</nav>'+
    (l.count?'<a class="btn sm" href="/admin/api/uploads/zip?link='+encodeURIComponent(l.id)+(d?'&dir='+encodeURIComponent(d):'')+'" download>'+F.svg("download")+' '+(d?'Ordner':'Alles')+' herunterladen</a>':'')+'</div>';
  var lastOf=function(x){ var m=""; (l.files||[]).forEach(function(f){ if(f.done&&inDir(f.dir,x)&&fAt(f)>m) m=fAt(f); }); return m; };
  files.sort(function(a,b){ return srt(fAt(a),fAt(b),a.name,b.name); });
  var ds=kids(l,d).slice().sort(function(a,b){ return srt(lastOf(a),lastOf(b),a.split("/").pop(),b.split("/").pop()); }).map(function(x){ var fs=(l.files||[]).filter(function(f){ return f.done&&inDir(f.dir,x); }), by=fs.reduce(function(a,f){ return a+f.size; },0), la=lastOf(x);
    return '<div class="up-d" data-updrop="'+esc(l.id)+'|'+esc(x)+'"><button type="button" class="up-n" data-act="updir:'+esc(l.id)+'|'+esc(x)+'">'+FOLDER+'<span>'+esc(x.split("/").pop())+'<small class="up-cnt">'+fs.length+' Datei'+(fs.length===1?'':'en')+'</small></span></button><span class="muted" title="Zuletzt geändert (neueste Datei im Ordner)">'+(la?dt(la):'–')+'</span><span class="muted">'+(by?hb(by):'–')+'</span>'+
      '<span class="up-r"><button type="button" class="btn sm up-m" data-act="upmore:d|'+esc(l.id)+'|'+esc(x)+'" aria-label="Aktionen für den Ordner">'+F.svg("vdots")+'</button><button type="button" class="btn sm" data-act="upren:'+esc(l.id)+'|'+esc(x)+'" title="Umbenennen / verschieben" aria-label="Ordner umbenennen">✎</button><button type="button" class="btn sm" data-act="uprmdir:'+esc(l.id)+'|'+esc(x)+'" title="Ordner löschen" aria-label="Ordner löschen">✕</button></span></div>'; }).join("");
  var fl=files.map(function(f){ return '<div class="up-f" draggable="true" data-updrag="'+esc(l.id)+'|'+esc(f.id)+'"><span class="up-n" title="'+esc(f.name)+'">'+extOf(f.name)+'<span class="up-fn">'+brk(f.name)+'<small class="up-fs">'+(f.fs?"von dir · ":"")+(f.done?hb(f.size):Math.floor(100*f.got/f.size)+" %")+' · '+dt(f.doneAt||f.at)+'</small></span>'+(f.fs?' <span class="tag grey">von dir</span>':'')+'</span>'+
      '<span class="muted">'+dt(f.doneAt||f.at)+'</span><span class="muted">'+(f.done?hb(f.size):Math.floor(100*f.got/f.size)+" %")+'</span><span class="up-r">'+
      (f.done?'<a class="btn sm" href="/admin/api/uploads/file?link='+encodeURIComponent(l.id)+'&f='+encodeURIComponent(f.id)+'" download title="Herunterladen" aria-label="Herunterladen">'+F.svg("download")+'</a>':'')+'<button type="button" class="btn sm up-m" data-act="upmore:f|'+esc(l.id)+'|'+esc(f.id)+'" aria-label="Aktionen für die Datei">'+F.svg("vdots")+'</button>'+
      ((l.dirs||[]).length?'<button type="button" class="btn sm" data-act="upmv:'+esc(l.id)+'|'+esc(f.id)+'" title="In anderen Ordner verschieben" aria-label="Verschieben">↪</button>':'')+
      '<button type="button" class="btn sm" data-act="updelf:'+esc(l.id)+'|'+esc(f.id)+'" title="Datei löschen" aria-label="Datei löschen">✕</button></span></div>'; }).join("");
  return '<section class="panel up-card" data-upos="'+esc(l.id)+'">'+cr+'<div class="up-tbl">'+((ds||fl)?'<div class="up-hd"><span>'+hdBtn("n","Name")+'</span><span>'+hdBtn("d","Hochgeladen")+'</span><span>Größe</span><span></span></div>'+ds+fl:'<div class="up-empty">'+(d?'Dieser Ordner ist leer.':'Noch keine Dateien.')+(handy()?'':'<br>Dateien einfach hierher ziehen.')+'</div>')+'</div></section>'; }
function sideHtml(l){ var d=CUR[l.id]||"", q=UPS[l.id];
  var UP='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M7.5 8.5 12 4l4.5 4.5"/><path d="M4.5 19.5h15"/></svg>';
  return '<aside class="panel up-card" data-upos="'+esc(l.id)+'"><div class="up-th"><b>Hochladen</b></div><p class="up-tgt">nach: <b>'+esc(d?d.split("/").pop():"Alle Dateien")+'</b> · beim Kunden „von FS Creative“</p>'+
    '<label class="up-drop">'+UP+''+(handy()?'<b>Dateien auswählen</b>':'<b>Dateien hierher ziehen</b><small>oder klicken zum Auswählen</small>')+'<input type="file" multiple hidden data-upin="'+esc(l.id)+'"></label>'+
    '<div class="up-ub"><label class="btn sm">Ordner auswählen<input type="file" multiple webkitdirectory hidden data-upin="'+esc(l.id)+'"></label></div>'+
    (q&&q.n?'<div class="up-prog" id="upprog-'+esc(l.id)+'">'+progTxt(q)+'</div>':'')+'</aside>'; }
/* Chat mit dem Kunden (Wunsch Simon 05.11.2026): Verlauf wie im Messenger, Antwort erscheint auf der Upload-Seite; auf Wunsch kurze Mail an den Kunden */
var DRAFT={};
function chatHtml(l){ var ms=l.msgs||[];
  return '<section class="panel up-card up-chat"><div class="up-th"><b>Nachrichten</b><span class="muted" style="font-size:12.5px">'+(ms.length?ms.length+' im Verlauf':'')+'</span></div>'+
    '<div class="up-cv" id="upcv-'+esc(l.id)+'">'+(ms.length?ms.map(function(m){ var me=m.by==="fs"; return '<div class="up-b'+(me?' me':'')+'"><div>'+esc(m.text)+'</div><small>'+(me?'Du':'Kunde')+' · '+dt(m.at)+(me&&m.mailed?' · per Mail benachrichtigt':'')+'</small></div>'; }).join(""):'<div class="up-empty" style="padding:14px 6px">Noch keine Nachrichten. Schreib dem Kunden – er sieht es auf seiner Upload-Seite.</div>')+'</div>'+
    '<form data-form="upreply" class="up-cf"><input type="hidden" name="id" value="'+esc(l.id)+'"><textarea class="f" name="text" rows="3" maxlength="4000" placeholder="Nachricht an '+esc(l.title)+' …" data-updraft="'+esc(l.id)+'">'+esc(DRAFT[l.id]||"")+'</textarea>'+
    '<div class="up-cfo">'+(l.email?'<label class="row small" style="gap:6px"><input type="checkbox" name="mail" checked style="width:16px;height:16px"> Per Mail an '+esc(l.email)+' benachrichtigen</label>':'<span class="muted small">Keine Mail-Adresse hinterlegt – der Kunde sieht es auf der Upload-Seite</span>')+
    '<button class="btn sm primary" type="submit">'+F.svg("send")+' Senden</button></div></form></section>'; }
function linkView(l){ return '<div class="up-wrap">'+headHtml(l)+'<div class="up-grid">'+treeHtml(l)+mainHtml(l)+'<div class="up-side" style="display:grid;gap:12px">'+sideHtml(l)+chatHtml(l)+'</div></div></div>'; }
document.addEventListener("input",function(e){ var t=e.target; if(t&&t.getAttribute&&t.getAttribute("data-updraft")) DRAFT[t.getAttribute("data-updraft")]=t.value; });
document.addEventListener("keydown",function(e){ var t=e.target; if(t&&t.getAttribute&&t.getAttribute("data-updraft")&&e.key==="Enter"&&(e.metaKey||e.ctrlKey)){ e.preventDefault(); var f=t.closest("form"); if(f) f.requestSubmit(); } });
F.forms.upreply=function(form){ var id=form.id.value, t=form.text.value.trim(); if(!t) return; var btn=form.querySelector("button[type=submit]"); if(btn) btn.disabled=true;
  F.api("/admin/api/uploads",{body:{op:"reply",id:id,text:t,mail:!!(form.mail&&form.mail.checked)}}).then(function(j){ if(btn) btn.disabled=false;
    if(!j||!j.ok){ F.toast((j&&j.error)||"Senden fehlgeschlagen",true); return; } DRAFT[id]="";
    F.toast(j.mailed?"Gesendet – Kunde per Mail benachrichtigt":j.mailError?"Gesendet – Mail fehlgeschlagen: "+j.mailError:"Gesendet",!!j.mailError); load(); }).catch(function(){ if(btn) btn.disabled=false; F.toast("Keine Verbindung",true); }); };
var FOLDER='<svg width="18" height="18" viewBox="0 0 24 24" fill="var(--warn)" aria-hidden="true" style="flex:none"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2h8.4A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>';
function inDir(fd,d){ fd=fd||""; return !d||fd===d||fd.indexOf(d+"/")===0; }
function kids(l,d){ var pre=d?d+"/":"", n=d?d.split("/").length+1:1; return (l.dirs||[]).filter(function(x){ return x.indexOf(pre)===0&&x.split("/").length===n; }); }
// Simon lädt selbst hoch (in Stücken wie beim Kunden, landet im offenen Ordner, beim Kunden „von FS Creative“)
var UPS={};
function progTxt(q){ return 'Lade hoch: '+q.done+' von '+q.n+' Datei'+(q.n===1?'':'en')+(q.cur?' · '+esc(q.cur)+' '+q.pct+' %':'')+(q.err?' · <span style="color:var(--bad)">'+esc(q.err)+'</span>':''); }
function progShow(id){ var e=document.getElementById("upprog-"+id); if(e) e.innerHTML=progTxt(UPS[id]); else F.render(); }
function upQueue(id,items){
  var q=UPS[id]||(UPS[id]={n:0,done:0,list:[],run:false}); q.n+=items.length; q.list=q.list.concat(items); q.err=""; progShow(id); if(!q.run) upNext(id);
}
function upNext(id){
  var q=UPS[id]; if(!q.list.length){ q.run=false; var ok=q.done, bad=q.n-q.done; delete UPS[id]; F.toast(ok+" Datei"+(ok===1?"":"en")+" hochgeladen"+(bad?" · "+bad+" fehlgeschlagen":""),!!bad); load(); return; }
  q.run=true; var x=q.list.shift(), f=x.f, tries=0; q.cur=f.name; q.pct=0; progShow(id);
  function fail(m){ q.err=f.name+": "+m; progShow(id); upNext(id); }
  function init(){ return F.api("/admin/api/uploads",{body:{op:"init",id:id,name:f.name,size:f.size,type:f.type,dir:x.dir}}); }
  init().then(function(j){ if(!j||!j.ok) return fail((j&&j.error)||"Fehler"); var fid=j.id, CH=j.chunk||16777216, g=j.got||0;
    (function put(){
      if(g>=f.size){ q.done++; q.cur=""; upNext(id); return; }
      fetch("/admin/api/uploads/chunk?link="+encodeURIComponent(id)+"&f="+encodeURIComponent(fid)+"&o="+g,{method:"PUT",credentials:"same-origin",headers:{"Content-Type":"application/octet-stream"},body:f.slice(g,Math.min(f.size,g+CH))})
        .then(function(r){ return r.json().catch(function(){ return {ok:false}; }).then(function(k){ k.status=r.status; return k; }); })
        .then(function(k){ if(k.ok){ tries=0; g=k.got; q.pct=Math.floor(100*g/f.size); progShow(id); put(); return; } if(k.status===404||k.status===507||k.status===401) return fail(k.error||"Fehler"); retry(); }).catch(retry);
      function retry(){ if(++tries>8) return fail("Verbindung unterbrochen"); setTimeout(function(){ init().then(function(k){ if(k&&k.ok){ fid=k.id; g=k.got; } put(); }).catch(put); },Math.min(30000,1500*tries*tries)); }
    })();
  }).catch(function(){ fail("Keine Verbindung"); });
}
function relDir(f){ var r=f.webkitRelativePath||""; return r.indexOf("/")>0?r.slice(0,r.lastIndexOf("/")):""; }
function joinD(a,b){ return [a,b].filter(Boolean).join("/"); }
document.addEventListener("change",function(e){ var t=e.target; if(!t.getAttribute||!t.getAttribute("data-upin")) return; var id=t.getAttribute("data-upin"), d=CUR[id]||"";
  var items=[].filter.call(t.files||[],function(f){ return f.size>0; }).map(function(f){ return {f:f,dir:joinD(d,relDir(f))}; }); t.value=""; if(items.length) upQueue(id,items); });
// Dateien vom Mac direkt in die geöffnete Dateiliste ziehen (ganze Ordner behalten ihre Struktur)
function walkE(en,dir,out){ return new Promise(function(res){
  if(en.isFile){ en.file(function(f){ out.push({f:f,dir:dir}); res(); },function(){ res(); }); return; }
  if(!en.isDirectory){ res(); return; }
  var d=joinD(dir,en.name), r=en.createReader(), all=[]; out.push({mk:d});
  (function more(){ r.readEntries(function(es){ if(!es.length){ Promise.all(all.map(function(x){ return walkE(x,d,out); })).then(res); return; } all=all.concat([].slice.call(es)); more(); },function(){ res(); }); })(); }); }
function osFiles(e){ return e.dataTransfer&&[].indexOf.call(e.dataTransfer.types||[],"Files")>=0; }
document.addEventListener("dragover",function(e){ if(!osFiles(e)) return; var t=e.target.closest&&e.target.closest("[data-upos]"); if(!t) return; e.preventDefault(); e.dataTransfer.dropEffect="copy"; });
document.addEventListener("drop",function(e){ if(!osFiles(e)) return; var t=e.target.closest&&e.target.closest("[data-upos]"); if(!t) return; e.preventDefault();
  var id=t.getAttribute("data-upos"), fo=e.target.closest("[data-updrop]"), d=fo?fo.getAttribute("data-updrop").split("|").slice(1).join("|"):(CUR[id]||""), dt=e.dataTransfer;
  var ens=dt.items&&dt.items.length&&dt.items[0].webkitGetAsEntry?[].map.call(dt.items,function(i){ return i.webkitGetAsEntry&&i.webkitGetAsEntry(); }).filter(Boolean):null;
  if(!ens||!ens.some(function(x){ return x.isDirectory; })){ var it=[].filter.call(dt.files||[],function(f){ return f.size>0; }).map(function(f){ return {f:f,dir:d}; }); if(it.length) upQueue(id,it); return; }
  var out=[]; Promise.all(ens.map(function(x){ return walkE(x,d,out); })).then(function(){
    out.filter(function(o){ return o.mk; }).forEach(function(o){ F.api("/admin/api/uploads",{body:{op:"mkdir",id:id,parent:"",name:o.mk}}); });
    var it=out.filter(function(o){ return o.f&&o.f.size>0; }); if(it.length) upQueue(id,it); }); });
function render(){
  if(!ST){ load(); return F.head("FS Cloud","Geteilte Ordner für Kunden-Dateien")+'<div class="muted" style="padding:20px">Lade …</div>'; }
  if(!ST.ok) return F.head("FS Cloud","")+'<div class="notice"><span>'+esc(ST.error)+'</span><button type="button" class="btn sm" data-act="upreload">Erneut</button></div>';
  var L=ST.links||[], tot=L.reduce(function(a,l){ return a+l.bytes; },0);
  return F.head("FS Cloud",handy()?"Kunden laden per Link hoch, ohne Anmeldung":'Kunden laden über einen Link Dateien hoch – ohne Anmeldung, beliebig viele und groß'+(ST.free!=null?' · Speicher frei: '+hb(ST.free):'')+(tot?' · belegt: '+hb(tot):''),'<button type="button" class="btn primary" data-act="upnew">'+F.svg("plus")+' Neuer geteilter Ordner</button>')+
    '<div class="up-l">'+kpiHtml(L,tot)+(L.length?needsHtml(L):'')+(L.length?F.nk.h2("Geteilte Ordner",L.length+(L.length===1?" Link":" Links"))+'<div class="up-tabs">'+L.map(tabHtml).join("")+'</div></div>'+linkView(cur()):'</div>'+F.nk.empty("cloud","Noch keine geteilten Ordner","Lege einen an und schick dem Kunden den Link.","glow",'<button type="button" class="btn primary" data-act="upnew">'+F.svg("plus")+' Neuer geteilter Ordner</button>'));
}
function link(id){ return ((ST&&ST.links)||[]).find(function(l){ return l.id===id; })||null; }
function post(body,msg){ return F.api("/admin/api/uploads",{body:body}).then(function(j){ if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return null; } if(msg) F.toast(msg); load(); return j; }); }
function copy(t){ try{ navigator.clipboard.writeText(t).then(function(){ F.toast("Link kopiert"); },function(){ F.toast("Kopieren nicht möglich – bitte markieren",true); }); }catch(e){ F.toast("Kopieren nicht möglich – bitte markieren",true); } }
F.action("updir",function(v){ var i=String(v).indexOf("|"); CUR[v.slice(0,i)]=v.slice(i+1); F.render(); });
function nameModal(title,label,val,fn){
  F.modal('<form data-form="upname" class="stackf"><div class="row-between"><h2 style="font-size:20px">'+esc(title)+'</h2>'+F.btnClose()+'</div><label class="fl">'+esc(label)+'<input class="f" name="n" required maxlength="300" value="'+esc(val||"")+'"></label>'+
    '<div class="foot"><span class="err" id="upNErr"></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">OK</button></span></div></form>',"narrow");
  NAMEFN=fn; setTimeout(function(){ var i=document.querySelector('[data-form="upname"] input'); if(i){ i.focus(); i.select(); } },30);
}
var NAMEFN=null;
F.forms.upname=function(form){ var v=form.n.value.trim().replace(/^\/+|\/+$/g,""); if(!v){ document.getElementById("upNErr").textContent="Bitte einen Namen eingeben."; return; } if(NAMEFN) NAMEFN(v); };
F.action("upmkdir",function(id){ var d=CUR[id]||"";
  nameModal("Neuer Ordner",d?"Name (in „"+d.split("/").pop()+"“)":"Name","",function(n){ post({op:"mkdir",id:id,parent:d,name:n.replace(/\//g,"-")}).then(function(j){ if(!j) return; F.closeModal(); CUR[id]=j.dir; }); }); });
F.action("upren",function(v){ var p=String(v).split("|"), id=p[0], d=p.slice(1).join("|");
  nameModal("Ordner umbenennen","Name bzw. Pfad (mit / in einen anderen Ordner verschieben)",d,function(n){ post({op:"renameDir",id:id,from:d,to:n},"Ordner geändert").then(function(j){ if(j) F.closeModal(); }); }); });
F.action("uprmdir",function(v){ var p=String(v).split("|"), id=p[0], d=p.slice(1).join("|"), l=link(id); if(!l) return;
  var n=(l.files||[]).filter(function(f){ return inDir(f.dir,d); }).length;
  if(!n) return void post({op:"rmdirEmpty",id:id,dir:d},"Ordner gelöscht");
  ask("Ordner löschen?","„"+d.split("/").pop()+"“ samt Unterordnern und "+n+" Datei(en) wird endgültig vom Server gelöscht.","Ordner und Dateien löschen",function(){ post({op:"deleteDir",id:id,dir:d,confirm:true},"Ordner gelöscht"); }); });
F.action("upmv",function(v){ var p=String(v).split("|"), l=link(p[0]), f=l&&(l.files||[]).find(function(x){ return x.id===p[1]; }); if(!f) return;
  var opts=[""].concat(l.dirs||[]).map(function(x){ return '<option value="'+esc(x)+'"'+(x===(f.dir||"")?" selected":"")+'>'+(x?esc(x.split("/").map(function(){ return ""; }).join("\u2003")+"📁 "+x.split("/").pop()):"Alle Dateien (oberste Ebene)")+'</option>'; }).join("");
  F.modal('<form data-form="upmv" class="stackf"><div class="row-between"><h2 style="font-size:20px">Verschieben</h2>'+F.btnClose()+'</div><p class="muted" style="margin:0">'+esc(f.name)+'</p><input type="hidden" name="id" value="'+esc(l.id)+'"><input type="hidden" name="f" value="'+esc(f.id)+'"><label class="fl">Nach<select class="f" name="dir">'+opts+'</select></label>'+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Verschieben</button></span></div></form>',"narrow"); });
F.forms.upmv=function(form){ post({op:"moveFiles",id:form.id.value,files:[form.f.value],dir:form.dir.value},"Verschoben").then(function(j){ if(j) F.closeModal(); }); };
// Ziehen & Ablegen: Datei auf einen Ordner oder in den Pfad oben ziehen
document.addEventListener("dragstart",function(e){ var r=e.target.closest&&e.target.closest("[data-updrag]"); if(!r) return; e.dataTransfer.setData("text/x-fsupload",r.getAttribute("data-updrag")); e.dataTransfer.effectAllowed="move"; });
function dropT(e){ return e.target.closest&&e.target.closest("[data-updrop]"); }
document.addEventListener("dragover",function(e){ var t=dropT(e); if(!t||[].indexOf.call(e.dataTransfer.types||[],"text/x-fsupload")<0) return; e.preventDefault(); t.classList.add("drop"); });
document.addEventListener("dragleave",function(e){ var t=dropT(e); if(t) t.classList.remove("drop"); });
document.addEventListener("drop",function(e){ var t=dropT(e); if(!t) return; var v=e.dataTransfer.getData("text/x-fsupload"); if(!v) return; e.preventDefault(); t.classList.remove("drop");
  var a=v.split("|"), b=t.getAttribute("data-updrop"), i=b.indexOf("|"); if(a[0]!==b.slice(0,i)) return; post({op:"moveFiles",id:a[0],files:[a[1]],dir:b.slice(i+1)},"Verschoben"); });
/* Aktueller Stand als Buch (Simon 18.11.2026, Gemeinde Gaschurn): PDF in „Aktueller Stand“ hochladen → Kunde sieht großen Knopf mit Uhrzeit, Buchvorschau, Druck-PDF */
F.css('.up-stand{flex:1 1 100%;display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:12px 14px;border-radius:12px;border:1px solid color-mix(in srgb,var(--warn) 45%,var(--line));background:color-mix(in srgb,var(--warn) 8%,var(--panel))}.up-stand .btn.big{font-size:16px;padding:12px 20px}.up-stand small{color:var(--ink-3)}');
function standBox(l){
  if(!l.book) return '<div class="up-meta" style="margin-top:8px"><button type="button" class="btn sm" data-act="upbook:'+esc(l.id)+'|1">📖 Buchansicht „Aktueller Stand“ einschalten</button></div>';
  var st=l.stand;
  return '<div class="up-stand">'+(st?'<a class="btn primary big" href="'+esc(l.url)+'#stand" target="_blank" rel="noopener">📖 Aktuellen Stand ansehen</a><span><b>Stand: '+dt(st.at)+'</b><br><small>'+esc(st.name)+' · '+hb(st.size)+'</small></span>':'<span><b>Noch kein Stand hochgeladen</b><br><small>PDF hochladen – der Kunde sieht dann oben einen großen Knopf zum Durchblättern und Drucken.</small></span>')+
    '<label class="btn sm">'+F.svg("upload")+' '+(st?'Neuen Stand hochladen (PDF)':'Stand hochladen (PDF)')+'<input type="file" accept="application/pdf,.pdf" hidden data-upstand="'+esc(l.id)+'"></label>'+
    '<button type="button" class="btn sm" data-act="upbook:'+esc(l.id)+'|0" title="Buchansicht für den Kunden ausblenden">Ausschalten</button></div>'+(st?marksBox(l):''); }
/* Korrekturen des Kunden im Aktuellen Stand (Simon 24.11.2026): Kommentare mit Seite/Nr., abhaken, PDF mit allen Einzeichnungen */
F.css('.up-mk{margin-top:10px;padding:12px 14px;border-radius:12px;border:1px solid color-mix(in srgb,var(--bad) 40%,var(--line));background:color-mix(in srgb,var(--bad) 6%,var(--panel))}.up-mk-h{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between}.up-mk-l{display:grid;gap:6px;margin-top:10px;max-height:340px;overflow:auto}.up-mk-i{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 10px;align-items:start;padding:7px 9px;border-radius:9px;background:var(--panel);border:1px solid var(--line)}.up-mk-i.done{opacity:.55}.up-mk-i .n{font-weight:700;color:var(--bad);white-space:nowrap}.up-mk-i.done .n{color:var(--ok)}.up-mk-i .t{white-space:pre-line;overflow-wrap:anywhere}.up-mk-i small{color:var(--ink-3);grid-column:2}');
function marksBox(l){ var m=l.marks||{}; if(!m.total&&!m.older) return '<div class="up-mk"><small>✏️ Korrekturen: Der Kunde kann im Aktuellen Stand Kommentare setzen und einzeichnen – noch nichts eingetragen.</small></div>';
  var pins=m.pins||[], no={}, base=esc(l.url);
  return '<div class="up-mk"><div class="up-mk-h"><b>✏️ Korrekturen: '+m.open+' offen'+(m.total-m.open?' · '+(m.total-m.open)+' erledigt':'')+(m.draw?' · davon '+m.draw+' Zeichnung'+(m.draw===1?'':'en'):'')+'</b><span style="display:flex;gap:6px;flex-wrap:wrap">'+
    '<a class="btn sm primary" href="/admin/api/uploads/markpdf?link='+encodeURIComponent(l.id)+'" target="_blank" rel="noopener">PDF mit Korrekturen</a><a class="btn sm" href="'+base+'#korrektur" target="_blank" rel="noopener">Ansehen wie der Kunde</a>'+(m.open?'<button type="button" class="btn sm" data-act="upmkall:'+esc(l.id)+'">Alle erledigt</button>':'')+'</span></div>'+
    (pins.length?'<div class="up-mk-l">'+pins.map(function(p){ no[p.page]=(no[p.page]||0)+1; return '<div class="up-mk-i'+(p.done?' done':'')+'"><span class="n">S. '+p.page+' · '+no[p.page]+'</span><span class="t">'+esc(p.text)+(p.reply?'<br><small>↳ '+esc(p.reply)+'</small>':'')+'</span><span style="display:flex;gap:4px"><a class="btn sm" href="'+base+'#korrektur-'+p.page+'" target="_blank" rel="noopener" title="Seite ansehen">↗<span class="up-tx"> Ansehen</span></a><button type="button" class="btn sm" data-act="upmkreply:'+esc(l.id)+'|'+esc(p.id)+'" title="Antwort an den Kunden">💬<span class="up-tx"> Antworten</span></button><button type="button" class="btn sm'+(p.done?'':' primary')+'" data-act="upmk:'+esc(l.id)+'|'+esc(p.id)+'|'+(p.done?0:1)+'">'+(p.done?'↺<span class="up-tx"> wieder offen</span>':'✓ erledigt')+'</button></span><small>'+esc(p.name||'Kunde')+' · '+dt(p.at)+'</small></div>'; }).join('')+'</div>':'')+
    (m.older?'<small style="display:block;margin-top:6px;color:var(--ink-3)">+ '+m.older+' Anmerkung'+(m.older===1?'':'en')+' zu früheren Ständen</small>':'')+'</div>'; }
F.action("upmk",function(v){ var p=String(v).split("|"); post({op:"markDone",id:p[0],mark:p[1],done:p[2]==="1"},p[2]==="1"?"Als erledigt markiert – der Kunde sieht ✓":"Wieder offen"); });
F.action("upmkall",function(id){ post({op:"marksDoneAll",id:id},"Alle Korrekturen als erledigt markiert"); });
F.action("upmkreply",function(v){ var p=String(v).split("|"); nameModal("Antwort zur Korrektur","Antwort (sieht der Kunde beim Kommentar)","",function(t){ post({op:"markReply",id:p[0],mark:p[1],text:t},"Antwort gespeichert"); }); });
F.action("upbook",function(v){ var p=String(v).split("|"); post({op:"update",id:p[0],book:p[1]==="1"},p[1]==="1"?"Buchansicht eingeschaltet – lade jetzt den Stand als PDF hoch":"Buchansicht ausgeschaltet"); });
document.addEventListener("change",function(e){ var t=e.target; if(!t.getAttribute||!t.getAttribute("data-upstand")) return; var id=t.getAttribute("data-upstand"), l=link(id), f=t.files&&t.files[0]; t.value=""; if(!l||!f) return;
  if(!/\.pdf$/i.test(f.name)){ F.toast("Bitte eine PDF auswählen",true); return; } upQueue(id,[{f:f,dir:l.standDir||"Aktueller Stand"}]); });
F.action("upreload",function(){ ST=null; F.render(); });
F.action("upnew",function(){
  F.modal('<form data-form="upnew" class="stackf"><div class="row-between"><h2 style="font-size:20px">Neuer geteilter Ordner</h2>'+F.btnClose()+'</div>'+
    '<label class="fl">Titel (Kunde / Projekt)<input class="f" name="title" required maxlength="120" placeholder="z. B. SV Gaschurn – Logos"></label>'+
    '<label class="fl"><span>E-Mail des Kunden <span class="muted small">(optional – zum Senden des Links)</span></span><input class="f" name="email" type="email" maxlength="160"></label>'+
    '<label class="fl"><span>Hinweis auf der Upload-Seite <span class="muted small">(optional)</span></span><textarea class="f" name="note" rows="2" maxlength="600" placeholder="z. B. Bitte Logo als PDF oder PNG und alle Fotos in Originalgröße"></textarea></label>'+
    '<label class="fl">Offen<select class="f" name="days"><option value="0">unbegrenzt</option><option value="7">7 Tage</option><option value="30">30 Tage</option><option value="90">90 Tage</option></select></label>'+
    '<div class="foot"><span class="err" id="upErr"></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Link anlegen</button></span></div></form>',"narrow");
});
F.forms.upnew=function(form){
  var b={op:"create",title:form.title.value.trim(),email:form.email.value.trim(),note:form.note.value.trim(),days:form.days.value};
  if(!b.title){ document.getElementById("upErr").textContent="Bitte einen Titel angeben."; return; }
  post(b).then(function(j){ if(!j) return; F.closeModal(); SEL=j.link.id; copy(j.link.url); F.toast("Geteilter Ordner angelegt – Link kopiert",false,j.link.email?"Per Mail senden":null,j.link.email?function(){ mail(j.link); }:null); });
};
function mail(l){
  if(!F.compose){ copy(l.url); return; }
  F.compose({title:"Upload-Link senden",to:l.email||"",subject:"Dateien hochladen · "+l.title+" · FS Creative",
    text:"Hallo,\n\nüber diesen Link kannst du mir die Dateien ganz einfach hochladen – ohne Anmeldung, beliebig viele und auch große Dateien (einfach hineinziehen oder auswählen):\n\n"+l.url+"\n\n"+(l.note?l.note+"\n\n":"")+"Danke und liebe Grüße\nSimon Felder\nFS Creative"});
}
F.action("upcopy",function(id){ var l=link(id); if(l) copy(l.url); });
F.action("upmail",function(id){ var l=link(id); if(l) mail(l); });
function markSeen(l){ if(l&&isNew(l)){ l.seenAt=new Date().toISOString(); F.api("/admin/api/uploads",{body:{op:"seen",id:l.id}}); } }
F.action("upsel",function(id){ SEL=id; markSeen(link(id)); F.render(); zeig(id); });
F.action("uptoggle",function(id){ var l=link(id); if(l) post({op:"update",id:id,active:!l.active},l.active?"Link geschlossen – keine Uploads mehr möglich":"Link wieder offen"); });
function ask(title,text,yes,fn){ F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:20px">'+esc(title)+'</h2>'+F.btnClose()+'</div><p>'+esc(text)+'</p><div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button type="button" class="btn danger" id="upYes">'+esc(yes)+'</button></span></div></div>',"narrow");
  setTimeout(function(){ var b=document.getElementById("upYes"); if(b) b.onclick=function(){ F.closeModal(); fn(); }; },0); }
F.action("updelf",function(v){ var p=String(v).split("|"), l=link(p[0]), f=l&&(l.files||[]).find(function(x){ return x.id===p[1]; }); if(!f) return;
  ask("Datei löschen?","„"+f.name+"“ wird endgültig vom Server gelöscht.","Endgültig löschen",function(){ post({op:"deleteFile",id:p[0],file:p[1],confirm:true},"Datei gelöscht"); }); });
F.action("updell",function(id){ var l=link(id); if(!l) return;
  ask("Geteilten Ordner löschen?","Der Link „"+l.title+"“ funktioniert danach nicht mehr und alle "+l.count+" Datei(en) werden endgültig vom Server gelöscht.","Link und Dateien löschen",function(){ post({op:"deleteLink",id:id,confirm:true},"Link gelöscht"); }); });
F.view({id:"uploads",label:"FS Cloud",short:"Cloud",icon:"upload",order:37,count:function(){ return ST&&ST.ok?(ST.links||[]).filter(isNew).length:0; },render:render,after:function(){ if(!ST) load(); else if(ST.ok&&!handy()) markSeen(cur()); /* Duo/Handy: „neu“ bleibt, bis du den Ordner antippst */ var c=document.querySelector(".up-cv"); if(c) c.scrollTop=c.scrollHeight; }});
if(F.whenIdle) F.whenIdle(function(){ if(!ST) load(); },F.current==="uploads"?0:20000); else setTimeout(load,4000);   // Zähler nachrangig (Simon 16.11.2026)
/* offen auf „FS Cloud“: alle 30 s (neue Nachrichten im Chat), sonst alle 10 Min. (vorher 2, Energie – Simon 16.11.2026); nie während du tippst (Eingabe bliebe zwar erhalten, aber der Fokus ginge verloren) */
var tick=0; setInterval(function(){ tick++; var a=document.activeElement; if(document.visibilityState!=="visible"||(a&&a.getAttribute&&a.getAttribute("data-updraft"))) return; if(F.current==="uploads"||tick%20===0) load(); },30000);
/* ── Neues Design FS Cloud (03.12.2026): Kennzahlen, „Braucht dich“, Links als Karten mit Symbol-Kachel und Pille, Flächen weich statt Rahmen ── */
F.css('.view-uploads .up-tabs{gap:10px;margin-bottom:20px}'+
  '.view-uploads .up-tab{grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:0 12px;padding:14px 16px;border:0;border-radius:20px;box-shadow:var(--card-sh);background:var(--panel-solid,var(--panel));transition:transform .12s,box-shadow .15s}'+
  '.view-uploads .up-tab:hover{box-shadow:var(--card-sh-hi)}.view-uploads .up-tab:active{transform:scale(.98)}.view-uploads .up-tab[aria-current="true"]{box-shadow:0 0 0 2px var(--glow),var(--card-sh)}'+
  '.view-uploads .up-tt{display:grid;gap:2px;min-width:0}.view-uploads .up-tt b{font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.view-uploads .up-tab .nk-pill{align-self:start}'+
  '.view-uploads .up-kick{color:var(--glow);letter-spacing:.02em;text-transform:none;font-size:12.5px}.view-uploads .up-head h2{font-weight:800;letter-spacing:-.01em}'+
  '.view-uploads .up-url code{border-radius:10px;padding:6px 10px}.view-uploads .up-acts .btn{border-radius:99px}'+
  '.view-uploads .up-tree button{border-radius:12px;padding:8px 10px}.view-uploads .up-tree button[aria-current="true"]{background:var(--glow-soft);color:var(--glow)}'+
  '.view-uploads .up-hd{text-transform:none;letter-spacing:0;font-size:12px}.view-uploads .up-f,.view-uploads .up-d{border-radius:12px;border-bottom-color:var(--line);padding:9px 8px}'+
  '.view-uploads .up-ext{width:34px;height:26px;border-radius:8px}'+
  '.view-uploads .up-drop{border-radius:18px;border-color:var(--line-2);background:var(--sunk);padding:26px 14px}.view-uploads .up-drop:hover{border-color:var(--glow);background:var(--glow-soft)}'+
  '.view-uploads .up-prog,.view-uploads .up-msg{border-radius:12px}'+
  '.view-uploads .up-stand{border:0;border-radius:16px;background:var(--warn-soft)}.view-uploads .up-mk{border:0;border-radius:16px;background:var(--bad-soft)}.view-uploads .up-mk-i{border:0;border-radius:12px;background:var(--panel-solid,var(--panel))}'+
  '.view-uploads .up-b{border-radius:18px 18px 18px 6px}.view-uploads .up-b.me{background:var(--glow-soft);border-radius:18px 18px 6px 18px}'+
  '@media(max-width:700px){.view-uploads .up-tabs{grid-template-columns:minmax(0,1fr)}.view-uploads .up-acts .btn,.view-uploads .up-r .btn{min-height:40px}.view-uploads .up-tree button{min-height:44px}}'+
  '@media (prefers-reduced-motion:reduce){.view-uploads .up-tab{transition:none}.view-uploads .up-tab:active{transform:none}}');
/* ── iPhone Duo (Simon 28.12.2026): aufgeklappt links „Braucht dich“ + Ordner, rechts der gewählte Ordner; zugeklappt springt die Seite nach dem Antippen zum Ordner.
   Seltenes je Zeile hinter „⋯“ mit beschrifteten Einträgen – dieselben Aktionen und Rückfragen wie am Mac. ── */
function zeig(id){ if(!handy()) return; var w=document.querySelector(".view-uploads .up-wrap"); if(!w) return;
  if(F.duo&&F.duo()){ if(window.scrollY>0) window.scrollTo(0,0); return; }
  w.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"}); }
F.action("upmore",function(v,el){ var p=String(v).split("|"), k=p[0], id=p[1], x=p.slice(2).join("|"), l=link(id), M=F.M; if(!l||!M||!M.ctx) return;
  function go(a,arg){ return function(){ F.actions[a](arg,el); }; }
  var it, t=l.title;
  if(k==="l") it=[{icon:"lock",label:l.active?"Link schließen":"Link wieder öffnen",act:go("uptoggle",id)},{sep:true},{icon:"trash",label:"Ordner löschen …",danger:true,act:go("updell",id)}];
  else if(k==="d"){ t=x.split("/").pop(); it=[{icon:"edit",label:"Umbenennen oder verschieben …",act:go("upren",id+"|"+x)},{sep:true},{icon:"trash",label:"Ordner löschen …",danger:true,act:go("uprmdir",id+"|"+x)}]; }
  else { var f=(l.files||[]).find(function(y){ return y.id===x; }); if(!f) return; t=f.name; it=[]; if((l.dirs||[]).length) it.push({icon:"folder",label:"In anderen Ordner verschieben …",act:go("upmv",id+"|"+x)},{sep:true}); it.push({icon:"trash",label:"Datei löschen …",danger:true,act:go("updelf",id+"|"+x)}); }
  var b=el.getBoundingClientRect(); M.ctx(Math.max(8,b.right-260),b.bottom+6,it,t); });
var U=":root .view-uploads ", UT=
  U+".up-m{display:inline-flex}"+U+".up-tx{display:inline}"+U+".up-r .btn:is([data-act^=upren],[data-act^=uprmdir],[data-act^=upmv],[data-act^=updelf]),"+U+".up-acts .btn:is([data-act^=uptoggle],[data-act^=updell]){display:none}"+
  U+".up-r .btn,"+U+".up-m{width:42px;height:42px;min-height:42px;padding:0;justify-content:center}"+U+".btn.sm{min-height:42px;font-size:14px}"+U+".up-r{gap:6px}"+
  U+".up-hd{display:flex;gap:18px;padding:4px 8px}"+U+".up-hd>span:nth-child(n+3){display:none}"+U+".up-srt{min-height:40px;font-size:13px}"+
  U+":is(.up-f,.up-d){grid-template-columns:minmax(0,1fr) auto;min-height:58px;padding:7px 8px}"+U+":is(.up-f,.up-d)>.muted{display:none}"+U+".up-n{font-size:15px;min-height:44px}"+U+".up-fs{display:block;font-size:12.5px;color:var(--ink-3)}"+U+".up-n .up-fn{white-space:normal;overflow-wrap:anywhere}"+U+".up-end{white-space:nowrap}"+U+":is(.up-n>.tag,.up-zu,.up-new){display:none}"+U+".up-tt b{white-space:normal;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;line-height:1.25}"+U+".up-cnt{font-size:12.5px}"+
  U+".up-tab{grid-template-columns:36px minmax(0,1fr) auto;padding:10px 12px;min-height:60px;border-radius:0;box-shadow:none;background:none;width:100%}"+U+".up-tab+.up-tab{border-top:1px solid var(--line)}"+U+".up-tab[aria-current=true]{background:var(--glow-soft);box-shadow:inset 3px 0 0 var(--glow)}"+U+".up-tab small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+U+".up-tab[aria-current] small~small{display:none}"+U+".up-tab .nk-pill{align-self:center}"+
  U+".up-tabs{display:block;margin:0;border-radius:20px;overflow:hidden;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh)}"+U+".up-l>*{margin-bottom:0}"+
  U+".up-tree{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}"+U+".up-tree button{flex:none;width:auto;min-height:42px;padding:0 12px!important;background:var(--sunk)}"+U+".up-cr button{min-height:40px;padding:3px 8px}"+
  U+".up-mk-i{grid-template-columns:auto minmax(0,1fr);padding:10px 12px}"+U+".up-mk-i>span:nth-child(3){grid-column:1/-1;order:3;flex-wrap:wrap}"+U+".up-mk-i>span:nth-child(3) .btn{flex:1 1 auto;justify-content:center}"+U+".up-mk-l{max-height:none}"+
  U+".up-kick{display:none}"+U+".up-head h2{font-size:20px}"+U+".up-cf textarea{min-height:56px;font-size:16px}"+U+".up-cfo label{align-items:center;min-height:40px;font-size:14px}"+U+".up-cfo label input{width:20px!important;height:20px!important}"+U+".up-b small{font-size:12px}"+
  U+".up-drop{padding:14px 12px}"+U+".up-stand{padding:12px;gap:8px 12px}"+U+".up-stand .btn.big{font-size:15px;padding:0 16px;min-height:46px}"+U+".up-side{grid-column:1/-1}"+U+".up-head>*{flex:1 1 100%;min-width:0}"+U+".up-head{display:flex;flex-wrap:wrap;gap:10px;padding:14px}"+U+".up-head>.up-acts{order:2}"+U+".up-head>:is(.up-stand,.up-mk){order:3;margin-top:0}"+U+".up-head .btn{max-width:100%}"+U+".up-head [data-act^=upbook]{white-space:normal}";
F.css("body:has(.view-uploads :is(textarea,input:not([type=checkbox])):focus) .mfabx{display:none}@media(max-width:900px){"+U+".mfabx span{font-size:0}"+U+".mfabx span::after{content:'Neuer Ordner';font-size:15px}}.up-l{display:contents}.up-m,.up-tx,.up-fs{display:none}@media(max-width:900px){"+UT+U+".up-l{display:flex;flex-direction:column;gap:14px;margin-bottom:22px}"+U+".up-l>.nk-kpis{order:9}"+U+".up-wrap{scroll-margin-top:calc(76px + env(safe-area-inset-top,0px))}"+U+".up-url code{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"+U+".nk-need-t b{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}}");
F.duoCss(UT+":root:root .view-uploads:has(.up-wrap){display:grid;grid-template-columns:292px minmax(0,1fr);gap:0 14px;align-items:start}:root:root .view-uploads>.head{grid-column:1/-1;flex-wrap:nowrap}"+U+">.head p{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"+U+">.head>div:first-child{min-width:0;flex:1 1 0}"+
  U+".up-l{display:flex;flex-direction:column;gap:12px;position:sticky;top:calc(var(--top-h) + 6px);max-height:calc(100dvh - var(--top-h) - 18px);overflow:auto;scrollbar-width:none;padding-bottom:8px}"+U+".up-l>*{flex:none}"+U+".up-l>.nk-kpis{order:9;grid-template-columns:1fr 1fr;gap:0}"+U+".up-l .nk-kpi{padding:12px}"+U+".up-l .nk-need{padding:10px 12px;gap:10px}"+U+".up-l .nk-need-t b{font-size:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}"+
  U+".up-wrap{min-width:0;margin:0}"+U+".up-grid{grid-template-columns:minmax(0,1fr)}"+U+".up-side{grid-template-columns:200px minmax(0,1fr);align-items:start}"+U+".up-url{display:none}"+U+".up-stand>.btn.big{flex:none}");
})();
