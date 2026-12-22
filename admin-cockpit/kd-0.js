/* kochdu im Cockpit – Grundgerüst (Simon 14.12.2026: kompletter kochdu-Global-Admin ins Cockpit).
   Eigene Ansicht „kochdu“ mit zwei Ebenen:
     • Plattform  – alles, was für ganz kochdu gilt (Restaurants, Abrechnung, globale Einstellungen, Nutzer …)
     • Betrieb    – Verwaltung des oben gewählten Restaurants/Ladens (Bestellungen, Speisekarte, Zeiten, Zonen …)
   Alle Aufrufe gehen an /admin/api/kochdu/<pfad>; der Cockpit-Server leitet sie mit einer Global-Admin-Sitzung an
   kochdu /api/<pfad> weiter (server.js, KOCHDU_ADMIN_TOKEN). Es gelten dieselben Schnittstellen wie auf kochdu.at/admin.

   Für Unterseiten (Dateien kd-*.js):
     F.KD.tab({ id, scope:"plattform"|"betrieb", label, hint, icon, order, render(ctx) → html, after(ctx)?, shopOk?:bool, restOk?:bool })
       ctx = { r: gewähltes Restaurant {id,slug,name,businessType,isOnline…} | null, shop: bool }
     F.KD.api(pfad, {method, body})  → Promise<json>   (pfad ohne „/api/“, z. B. "admin/products?slug=x")
     F.KD.upload(pfad, FormData)     → Promise<json>
     F.KD.get(key, pfad, maxAgeMs?)  → Daten aus dem Zwischenspeicher oder null (lädt dann im Hintergrund und rendert neu)
     F.KD.drop(prefix)               → Zwischenspeicher leeren (nach Änderungen)
     F.KD.run(promise, okText)       → Toast + Fehleranzeige; gibt json weiter
     F.KD.ui.*                       → gemeinsame Bausteine (Schalter, Felder, Karten, Tabellen)
*/
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
var KD=F.KD={ tabs:[], cache:{}, pending:{}, rests:null, restErr:"", me:null };
F.icons.receipt=F.icons.receipt||'<path d="M7 3h10a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1z"/><path d="M9 8h6M9 12h6"/>';
var S={ tab:"k-start", slug:"", q:"" };
try{ var sv=F.ls("fsc_kd"); if(sv){ S.tab=sv.tab||S.tab; S.slug=sv.slug||""; } }catch(e){}
function keep(){ F.ls("fsc_kd",{tab:S.tab,slug:S.slug}); }

/* ---------- Schnittstelle ---------- */
var BASE="/admin/api/kochdu/";
KD.api=function(path,opts){ return F.api(BASE+String(path).replace(/^\/+/,"").replace(/^api\//,""),opts||{}); };
KD.upload=function(path,fd,method){
  return fetch(BASE+String(path).replace(/^\/+/,"").replace(/^api\//,""),{method:method||"POST",body:fd,credentials:"same-origin",cache:"no-store"})
    .then(function(r){ return r.json().catch(function(){ return {ok:r.ok,error:r.ok?"":"HTTP "+r.status}; }).then(function(j){ if(j&&typeof j==="object"&&!r.ok&&j.ok===undefined) j.ok=false; return j; }); });
};
/* kochdu antwortet uneinheitlich: {error}, {ok:false}, Arrays … – Fehlertext herausziehen */
KD.err=function(j){ if(!j) return "Keine Antwort von kochdu"; if(Array.isArray(j)) return ""; if(j.ok===false||j.error) return String(j.error||j.message||"Fehler"); return ""; };
KD.get=function(key,path,maxAge){
  var c=KD.cache[key];
  if(c&&(!maxAge||Date.now()-c.at<maxAge)) return c.data;
  if(!KD.pending[key]){
    KD.pending[key]=KD.api(path||key).then(function(j){ delete KD.pending[key]; var e=KD.err(j); KD.cache[key]={at:Date.now(),data:e?{__err:e}:j}; if(F.current==="kochdu") F.renderSoon(); })
      .catch(function(){ delete KD.pending[key]; KD.cache[key]={at:Date.now(),data:{__err:"Keine Verbindung zum Cockpit-Server"}}; if(F.current==="kochdu") F.renderSoon(); });
  }
  return c?c.data:null;
};
KD.drop=function(prefix){ Object.keys(KD.cache).forEach(function(k){ if(!prefix||k.indexOf(prefix)===0) delete KD.cache[k]; }); };
KD.run=function(p,okText,opts){ opts=opts||{};
  return Promise.resolve(p).then(function(j){ var e=KD.err(j); if(e){ F.toast(e,true); return Promise.reject(j); } if(okText) F.toast(okText); if(opts.drop!==undefined) KD.drop(opts.drop); if(opts.reloadRests) KD.loadRests(true); F.renderSoon(); return j; },
    function(x){ if(x&&x.message!=="login") F.toast("Keine Verbindung zum Server",true); return Promise.reject(x); });
};

/* ---------- Restaurants & Läden ---------- */
KD.loadRests=function(force){
  if(KD._rl&&!force) return KD._rl;
  KD._rl=Promise.all([KD.api("restaurants?all=true"),KD.api("restaurants?type=shop&all=true")]).then(function(a){
    var e=KD.err(a[0]); if(e&&!Array.isArray(a[0])){ KD.restErr=e; KD.rests=[]; F.renderSoon(); return; }
    var shops=Array.isArray(a[1])?a[1]:[], ids={};
    shops.forEach(function(s){ s.businessType=s.businessType||"SHOP"; ids[s.id]=1; });
    var list=(Array.isArray(a[0])?a[0]:[]).filter(function(r){ return !ids[r.id]; }).concat(shops);
    list.sort(function(x,y){ return String(x.name||"").localeCompare(String(y.name||""),"de"); });
    KD.rests=list; KD.restErr="";
    if(!S.slug||!list.some(function(r){ return r.slug===S.slug; })) S.slug=(list[0]||{}).slug||"";
    F.renderSoon();
  }).catch(function(){ KD.restErr="Keine Verbindung zum Cockpit-Server"; KD.rests=[]; F.renderSoon(); });
  return KD._rl;
};
KD.cur=function(){ return (KD.rests||[]).find(function(r){ return r.slug===S.slug; })||null; };
KD.isShop=function(r){ r=r||KD.cur(); return !!r&&String(r.businessType||"").toUpperCase()==="SHOP"; };
KD.pick=function(slug){ S.slug=slug; keep(); var t=KD.tabs.find(function(x){ return x.id===S.tab; }); if(!t||t.scope!=="betrieb") S.tab=KD.firstBetrieb(); F.render(); window.scrollTo(0,0); };
KD.go=function(tab,slug){ if(slug) S.slug=slug; S.tab=tab; keep(); if(F.current!=="kochdu") F.go("kochdu"); else { F.render(); window.scrollTo(0,0); } };
KD.state=S;

/* ---------- Unterseiten ---------- */
KD.tab=function(t){ KD.tabs=KD.tabs.filter(function(x){ return x.id!==t.id; }); KD.tabs.push(t); KD.tabs.sort(function(a,b){ return (a.order||50)-(b.order||50); }); };
KD.firstBetrieb=function(){ var t=KD.tabs.filter(function(x){ return x.scope==="betrieb"&&ok(x); })[0]; return t?t.id:"k-start"; };
function ok(t){ var shop=KD.isShop(); if(t.scope!=="betrieb") return true; if(shop&&t.restOnly) return false; if(!shop&&t.shopOnly) return false; return true; }

/* ---------- gemeinsame Bausteine ---------- */
var ui=KD.ui={
  money:function(v){ return '<span class="money">'+F.eur(v)+'</span>'; },
  cents:function(c){ return ui.money((+c||0)/100); },
  sw:function(act,on,label,sub,dis){ return '<button type="button" class="kdx-sw'+(on?' on':'')+'" role="switch" aria-checked="'+(!!on)+'" data-act="'+esc(act)+'"'+(dis?' disabled':'')+'><i aria-hidden="true"></i><span><b>'+esc(label)+'</b>'+(sub?'<em>'+esc(sub)+'</em>':'')+'</span></button>'; },
  fld:function(label,name,val,o){ o=o||{}; var t=o.type||"text";
    var inp=t==="textarea"?'<textarea class="f" name="'+name+'" rows="'+(o.rows||4)+'"'+(o.ph?' placeholder="'+esc(o.ph)+'"':'')+'>'+esc(val==null?"":val)+'</textarea>':
      t==="select"?'<select class="f" name="'+name+'">'+(o.opts||[]).map(function(x){ var v=Array.isArray(x)?x[0]:x, l=Array.isArray(x)?x[1]:x; return '<option value="'+esc(v)+'"'+(String(v)===String(val==null?"":val)?' selected':'')+'>'+esc(l)+'</option>'; }).join("")+'</select>':
      t==="check"?'<input type="checkbox" name="'+name+'"'+(val?' checked':'')+'>':
      '<input class="f'+(t==="number"?' num':'')+'" name="'+name+'" type="'+t+'"'+(o.step?' step="'+o.step+'"':'')+(o.min!=null?' min="'+o.min+'"':'')+(o.max!=null?' max="'+o.max+'"':'')+(o.ph?' placeholder="'+esc(o.ph)+'"':'')+' value="'+esc(val==null?"":val)+'"'+(o.auto?' autofocus':'')+'>';
    if(t==="check") return '<label class="kdx-check">'+inp+'<span>'+esc(label)+(o.hint?'<em>'+esc(o.hint)+'</em>':'')+'</span></label>';
    return '<label class="fl'+(o.wide?' kdx-wide':'')+'">'+esc(label)+inp+(o.hint?'<span class="kdx-hint">'+esc(o.hint)+'</span>':'')+'</label>'; },
  card:function(title,right,body,o){ o=o||{}; return '<section class="panel kdx-card'+(o.cls?' '+o.cls:'')+'"'+(o.id?' id="'+o.id+'"':'')+'>'+(title?'<div class="panel-h"><div><h2>'+title+'</h2>'+(o.sub?'<span class="muted">'+o.sub+'</span>':'')+'</div>'+(right?'<div class="row wrap">'+right+'</div>':'')+'</div>':'')+'<div class="kdx-cb">'+body+'</div></section>'; },
  table:function(head,rows,empty){ if(!rows.length) return F.nk.empty("box",empty||"Noch nichts da","");
    return '<div class="scroll"><table class="pl-tbl kdx-tbl"><thead><tr>'+head.map(function(h){ var r=/^>/.test(h); return '<th'+(r?' class="r"':'')+'>'+esc(h.replace(/^>/,""))+'</th>'; }).join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>'; },
  td:function(label,html,right){ return '<td data-l="'+esc(label)+'"'+(right?' class="r"':'')+'>'+html+'</td>'; },
  loading:function(t){ return '<div class="kdx-load"><span class="kdx-spin"></span>'+esc(t||"Lädt …")+'</div>'; },
  error:function(e,retry){ return F.nk.empty("alertCircle","Hat nicht geklappt",esc(e),"bad",retry?'<button class="btn" data-act="'+esc(retry)+'">Erneut laden</button>':''); },
  /* gibt [html,data] zurück: data null = lädt/Fehler (html zeigt das) */
  wait:function(data,retryKey){ if(data===null) return [ui.loading(),null]; if(data&&data.__err) return [ui.error(data.__err,retryKey?"kdre:"+retryKey:""),null]; return ["",data]; },
  search:function(id,val,ph){ return '<label class="kdx-search">'+F.svg("search")+'<input class="f" id="'+id+'" data-keepfocus="'+id+'" value="'+esc(val||"")+'" placeholder="'+esc(ph||"Suchen …")+'" autocomplete="off"></label>'; },
  seg:function(act,cur,opts){ return '<div class="kdx-seg" role="tablist">'+opts.map(function(o){ return '<button type="button" role="tab" aria-selected="'+(cur===o[0])+'" class="'+(cur===o[0]?'on':'')+'" data-act="'+esc(act+":"+o[0])+'">'+esc(o[1])+(o[2]!=null&&o[2]!==""?' <span>'+o[2]+'</span>':'')+'</button>'; }).join("")+'</div>'; },
  formModal:function(title,body,kind,o){ o=o||{}; F.modal('<form data-form="'+kind+'"><div class="kdx-mh"><h2>'+title+'</h2>'+F.btnClose()+'</div><div class="kdx-mb">'+body+'</div><div class="foot">'+(o.left||'<span></span>')+'<span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn '+(o.danger?'danger':'primary')+'">'+esc(o.ok||"Speichern")+'</button></span></div></form>',o.wide?"wide":""); },
  fv:function(f,n){ var e=f.elements[n]; if(!e) return ""; if(e.type==="checkbox") return !!e.checked; return String(e.value||"").trim(); },
  num:function(f,n){ var v=ui.fv(f,n); if(v==="") return null; var x=parseFloat(String(v).replace(",",".")); return isNaN(x)?null:x; },
  date:function(iso){ return iso?F.de(String(iso).slice(0,10)):"—"; },
  dt:function(iso){ if(!iso) return "—"; var d=new Date(iso); return isNaN(d)?"—":d.toLocaleString("de-AT",{dateStyle:"short",timeStyle:"short"}); },
  img:function(src,alt){ return src?'<img class="kdx-img" src="'+esc(src)+'" alt="'+esc(alt||"")+'" loading="lazy">':'<span class="kdx-img kdx-noimg">'+F.svg("box")+'</span>'; }
};
F.action("kdre",function(k){ KD.drop(k); F.render(); });

/* ---------- Ansicht ---------- */
function picker(r){
  var rs=KD.rests||[];
  if(!rs.length) return '';
  var grp=function(shop){ return rs.filter(function(x){ return KD.isShop(x)===shop; }).map(function(x){ return '<option value="'+esc(x.slug)+'"'+(x.slug===S.slug?' selected':'')+'>'+esc(x.name)+(x.isOnline===false?" · offline":"")+'</option>'; }).join(""); };
  return '<label class="kdx-pick">'+F.svg("building")+'<select id="kdPick" aria-label="Betrieb wählen"><optgroup label="Restaurants">'+grp(false)+'</optgroup>'+(rs.some(function(x){ return KD.isShop(x); })?'<optgroup label="Läden">'+grp(true)+'</optgroup>':'')+'</select>'+F.svg("chevD")+'</label>';
}
function nav(r){
  var plat=KD.tabs.filter(function(t){ return t.scope==="plattform"; }), bet=KD.tabs.filter(function(t){ return t.scope==="betrieb"&&ok(t); });
  var b=function(t){ return '<button type="button" class="kdx-nb'+(S.tab===t.id?' on':'')+'" data-act="kdtab:'+t.id+'" title="'+esc(t.hint||"")+'">'+F.svg(t.icon||"box")+'<span>'+esc(t.label)+'</span>'+(t.count&&t.count()?'<b>'+t.count()+'</b>':'')+'</button>'; };
  return '<nav class="kdx-nav" aria-label="kochdu">'+
    '<div class="kdx-ng"><p>Plattform</p>'+plat.map(b).join("")+'</div>'+
    '<div class="kdx-ng kdx-ng-b"><p>'+(KD.isShop()?"Laden":"Restaurant")+'</p>'+picker(r)+bet.map(b).join("")+'</div></nav>';
}
function vKochdu(){
  if(!KD.rests) KD.loadRests();
  var r=KD.cur(), t=KD.tabs.find(function(x){ return x.id===S.tab; })||KD.tabs[0];
  if(t&&t.scope==="betrieb"&&!ok(t)){ t=KD.tabs.find(function(x){ return x.id===KD.firstBetrieb(); })||KD.tabs[0]; S.tab=t.id; }
  var body;
  if(!t) body=F.nk.empty("box","Keine kochdu-Module geladen","");
  else if(KD.restErr&&/KOCHDU_ADMIN_TOKEN|Nicht eingerichtet|Anmeldung/.test(KD.restErr)) body=F.nk.empty("plug","kochdu ist noch nicht verbunden",esc(KD.restErr),"warn");
  else if(t.scope==="betrieb"&&!r) body=KD.rests?F.nk.empty("building","Kein Betrieb gewählt",KD.restErr?esc(KD.restErr):"Oben links einen Betrieb auswählen."):ui.loading("Betriebe werden geladen …");
  else { try{ body=t.render({r:r,shop:KD.isShop(r)}); }catch(e){ console.error(e); body=ui.error("Fehler beim Anzeigen: "+e.message); } }
  var sub=t&&t.scope==="betrieb"&&r?esc(r.name)+' · <a href="https://kochdu.at/'+esc(r.slug)+'" target="_blank" rel="noopener">kochdu.at/'+esc(r.slug)+'</a>':(t&&t.hint?esc(t.hint):"Bestellplattform");
  var right='<button type="button" class="btn" data-act="pltab:kochdu" title="Bar-Gebühren, Provisionen und Rechnungen">'+F.svg("euro")+'Abrechnung</button>'+'<a class="btn" href="https://kochdu.at/admin" target="_blank" rel="noopener">'+F.svg("external")+'kochdu.at/admin</a><button type="button" class="btn icon" data-act="kdreload" title="Alles neu laden" aria-label="Neu laden">'+F.svg("refresh")+'</button>';
  return F.head("kochdu"+(t?' <span class="kdx-ht">· '+esc(t.label)+'</span>':''),sub,right)+(F.plSeg?F.plSeg("kochdu","verwalten"):"")+'<div class="kdx-wrap">'+nav(r)+'<div class="kdx-main">'+body+'</div></div>';
}
F.action("kdtab",function(id){ S.tab=id; keep(); F.render(); window.scrollTo(0,0); });
F.action("kdreload",function(){ KD.drop(); KD.loadRests(true); F.toast("Lädt neu …"); });
F.action("kdgo",function(arg){ var x=String(arg).split("~"); KD.go(x[0],x[1]); });
F.listen("change","#kdPick",function(el){ KD.pick(el.value); });

F.view({id:"kochdu",label:"kochdu",short:"kochdu",icon:"truck",order:71,render:vKochdu,
  after:function(){ var t=KD.tabs.find(function(x){ return x.id===S.tab; }); if(t&&t.after) try{ t.after({r:KD.cur(),shop:KD.isShop()}); }catch(e){ console.error(e); } }});

/* Schnellsuche: Betriebe direkt öffnen */
F.searcher(function(q){ q=String(q||"").toLowerCase(); if(!q||!KD.rests) return [];
  return KD.rests.filter(function(r){ return (r.name+" "+r.slug).toLowerCase().indexOf(q)>-1; }).slice(0,6).map(function(r){ return {group:"kochdu",label:r.name,sub:(KD.isShop(r)?"Laden":"Restaurant")+" verwalten",act:"kdgo:"+KD.firstBetrieb()+"~"+r.slug}; }); });

F.css(
  '.kdx-ht{font-weight:500;color:var(--ink-3)}'+
  '.kdx-wrap{display:grid;grid-template-columns:232px minmax(0,1fr);gap:18px;align-items:start}'+
  '.kdx-nav{position:sticky;top:12px;display:grid;gap:14px;max-height:calc(100vh - 24px);overflow:auto;padding-bottom:12px}'+
  '.kdx-ng{display:grid;gap:2px}.kdx-ng p{margin:0 0 4px;padding:0 10px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3)}'+
  '.kdx-nb{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:none;color:var(--ink-2,inherit);font:500 14px var(--f-body,inherit);padding:8px 10px;border-radius:10px;cursor:pointer}'+
  '.kdx-nb svg{width:17px;height:17px;flex:none;opacity:.8}.kdx-nb span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.kdx-nb b{font-size:11px;background:var(--lamp,var(--warn));color:var(--on-lamp,#fff);border-radius:99px;padding:1px 7px}'+
  '.kdx-nb:hover{background:var(--sunk)}.kdx-nb.on{background:var(--sunk);color:var(--ink);font-weight:700}.kdx-nb.on svg{color:var(--glow)}.kdx-nb.on svg{opacity:1}'+
  '.kdx-pick{position:relative;display:flex;align-items:center;gap:8px;margin:0 0 6px;padding:8px 10px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}'+
  '.kdx-pick svg{width:16px;height:16px;flex:none;color:var(--ink-3)}.kdx-pick select{appearance:none;-webkit-appearance:none;border:0;background:none;color:var(--ink);font:600 14px var(--f-body,inherit);flex:1;min-width:0;padding:0;cursor:pointer;outline:none}'+
  '.kdx-main{min-width:0;display:grid;gap:16px}@media (min-width:901px){.kdx-main .nk-kpis{grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}.kdx-main .nk-kpi{padding:15px 14px}.kdx-main .nk-kpi>b,:root .kdx-main .nk-kpi.hero>b{font-size:23px}}.kdx-card{margin:0}.kdx-cb{padding:14px 18px 18px}'+
  '.kdx-sw{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:1px solid var(--line);background:var(--sunk);color:inherit;font:inherit;padding:11px 14px;border-radius:12px;cursor:pointer}'+
  '.kdx-sw i{flex:none;width:38px;height:22px;border-radius:99px;background:var(--line);position:relative;transition:background .18s}.kdx-sw i:after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .18s;box-shadow:0 1px 2px rgba(0,0,0,.3)}'+
  '.kdx-sw.on i{background:var(--ok,#16a34a)}.kdx-sw.on i:after{transform:translateX(16px)}.kdx-sw span{display:grid;gap:2px}.kdx-sw em{font-style:normal;font-size:12.5px;color:var(--ink-3)}.kdx-sw[disabled]{opacity:.5;cursor:default}'+
  '.kdx-check{display:flex;gap:10px;align-items:flex-start;font-size:14px;margin:6px 0;cursor:pointer}.kdx-check input{margin-top:3px}.kdx-check em{display:block;font-style:normal;font-size:12.5px;color:var(--ink-3)}'+
  '.kdx-hint{display:block;font-size:12px;color:var(--ink-3);margin-top:3px;font-weight:400}.kdx-wide{grid-column:1/-1}'+
  '.kdx-load{display:flex;align-items:center;gap:10px;padding:28px;color:var(--ink-3)}.kdx-spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--glow);animation:kdspin .8s linear infinite}@keyframes kdspin{to{transform:rotate(360deg)}}'+
  '.kdx-search{position:relative;display:flex;align-items:center;min-width:200px;flex:1}.kdx-search svg{position:absolute;left:10px;width:16px;height:16px;color:var(--ink-3)}.kdx-search input{padding-left:34px;width:100%}'+
  '.kdx-seg{display:inline-flex;flex-wrap:wrap;gap:3px;padding:3px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}.kdx-seg button{border:0;background:none;color:var(--ink-2,inherit);font:600 13px var(--f-body,inherit);padding:6px 11px;border-radius:9px;cursor:pointer}.kdx-seg button span{opacity:.6;font-weight:500}.kdx-seg button.on{background:var(--panel);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.18)}'+
  '.kdx-mh{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}.kdx-mh h2{margin:0;font-size:19px}.kdx-mb{display:grid;gap:10px}.kdx-mb .grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}'+
  '.kdx-img{width:44px;height:44px;border-radius:10px;object-fit:cover;background:var(--sunk);flex:none;display:inline-grid;place-items:center}.kdx-noimg svg{width:18px;height:18px;opacity:.4}'+
  '.kdx-tbl td{vertical-align:middle}.kdx-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.kdx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}'+
  '.kdx-tile{display:grid;gap:6px;text-align:left;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--sunk);color:inherit;font:inherit;cursor:pointer;transition:border-color .15s,transform .15s}.kdx-tile:hover{border-color:var(--glow)}'+
  '.kdx-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}'+
  '@media (max-width:900px){.kdx-wrap{grid-template-columns:1fr}.kdx-nav{position:static;max-height:none;display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none}.kdx-ng{display:flex;gap:4px;align-items:center}.kdx-ng p{display:none}.kdx-nb{width:auto;white-space:nowrap;padding:7px 11px;border:1px solid var(--line)}.kdx-pick{margin:0;min-width:170px}.kdx-mb .grid2{grid-template-columns:1fr}}'
);
})();
