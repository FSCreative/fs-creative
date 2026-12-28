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
/* Klapphandy (Simon 28.12.2026): zugeklappt ein Menü statt 27 Chips zum Wischen, aufgeklappt „Plattform | Restaurant“ statt einer Liste über drei Bildschirme.
   Gemeinsam für kochdu und Blitzdings; am Mac unsichtbar. groups = [[Überschrift, [[id, Name], …]], …] */
KD.jump=function(act,cur,groups){
  var grp=function(g){ return g[1].map(function(x){ return '<option value="'+esc(x[0])+'"'+(x[0]===cur?' selected':'')+'>'+esc(x[1])+'</option>'; }).join(""); };
  return '<label class="kdx-pick kdx-jump">'+F.svg("list")+'<select data-kdjump="'+esc(act)+'" aria-label="Unterseite wählen">'+(groups.length>1?groups.map(function(g){ return '<optgroup label="'+esc(g[0])+'">'+grp(g)+'</optgroup>'; }).join(""):grp(groups[0]))+'</select>'+F.svg("chevD")+'</label>'; };
F.listen("change","[data-kdjump]",function(el){ var a=F.actions[el.getAttribute("data-kdjump")]; if(a&&el.value) a(el.value); });
/* aktive Seite in der eigenen Bildlaufleiste sichtbar halten */
/* erst nach dem Neuzeichnen: core.js stellt die alte Rollposition der Liste danach wieder her */
KD.navFit=function(){ setTimeout(navFit,0); };
function navFit(){ var n=document.querySelector("#main .kdx-nav"), a=n&&n.querySelector(".kdx-nb.on"); if(!a||n.scrollHeight<=n.clientHeight+2) return; var x=a.getBoundingClientRect(), y=n.getBoundingClientRect(); if(x.top<y.top+56||x.bottom>y.bottom-8) n.scrollTop+=x.top-y.top-n.clientHeight/2; }
var LAST={};
F.action("kdscope",function(sc){ var t=KD.tabs.find(function(x){ return x.id===LAST[sc]&&ok(x); }); KD.go(t?t.id:sc==="betrieb"?KD.firstBetrieb():"k-start"); });
function nav(r){
  var plat=KD.tabs.filter(function(t){ return t.scope==="plattform"; }), bet=KD.tabs.filter(function(t){ return t.scope==="betrieb"&&ok(t); });
  var b=function(t){ return '<button type="button" class="kdx-nb'+(S.tab===t.id?' on':'')+'" data-act="kdtab:'+t.id+'" title="'+esc(t.hint||"")+'">'+F.svg(t.icon||"box")+'<span>'+esc(t.label)+'</span>'+(t.count&&t.count()?'<b>'+t.count()+'</b>':'')+'</button>'; };
  var sc=(KD.tabs.find(function(x){ return x.id===S.tab; })||{}).scope||"plattform", nm=KD.isShop()?"Laden":"Restaurant", o=function(t){ return [t.id,t.label]; }; LAST[sc]=S.tab;
  return '<nav class="kdx-nav" aria-label="kochdu" data-sc="'+sc+'">'+
    '<div class="kdx-sc" role="group" aria-label="Bereich">'+[["plattform","Plattform"],["betrieb",nm]].map(function(x){ return '<button type="button" data-act="kdscope:'+x[0]+'" aria-pressed="'+(x[0]===sc)+'">'+x[1]+'</button>'; }).join("")+'</div>'+
    KD.jump("kdtab",S.tab,[["Plattform",plat.map(o)],[nm+(r?" · "+r.name:""),bet.map(o)]])+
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
  after:function(){ var t=KD.tabs.find(function(x){ return x.id===S.tab; }); if(t&&t.after) try{ t.after({r:KD.cur(),shop:KD.isShop()}); }catch(e){ console.error(e); } KD.navFit(); }});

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
/* ---------- Klapphandy ---------- */
F.css('.kdx-sc,.kdx-jump{display:none}'+
  /* zugeklappt: eine Zeile „Seite wählen“, beim Betrieb links daneben das Lokal */
  '@media (max-width:900px){:root .kdx-nav{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:0;overflow:visible}:root .kdx-nav[data-sc=betrieb]{grid-template-columns:repeat(2,minmax(0,1fr))}:root .kdx-nav .kdx-jump{display:flex}:root .kdx-nav .kdx-ng{display:none}:root .kdx-nav[data-sc=betrieb] .kdx-ng-b{display:block;order:-1;min-width:0}.kdx-nav .kdx-ng-b>.kdx-nb{display:none}'+
    ':root .kdx-pick{margin:0;min-width:0;padding:0 12px;height:46px;box-sizing:border-box;border-radius:14px}.kdx-pick select{height:44px;font-size:16px;text-overflow:ellipsis}'+
    ':is(.view-kochdu,.view-blitzdings) .oa-seg{margin-bottom:0}:is(.view-kochdu,.view-blitzdings).view{gap:12px}.kdx-wrap{gap:12px}.kdx-main{gap:12px}.kdx-cb{padding:12px 14px 14px}}');
/* aufgeklappt: Menü schmal links ab ganz oben, Inhalt beginnt gleich unter der Kopfzeile */
F.duoCss(':root .view:is(.view-kochdu,.view-blitzdings){grid-template-columns:184px minmax(0,1fr);grid-template-rows:auto auto 1fr;gap:8px 14px;align-items:start}:is(.view-kochdu,.view-blitzdings)>*{grid-column:1/-1}'+
  ':is(.view-kochdu,.view-blitzdings)>.oa-seg{grid-column:1;grid-row:2;margin:0;gap:0;padding:4px;border:0;border-radius:14px;background:var(--sunk);position:sticky;top:calc(var(--top-h) + 4px);z-index:2}'+
  ':is(.view-kochdu,.view-blitzdings)>.oa-seg button,.kdx-sc button{flex:1;justify-content:center;min-height:38px;margin:0;padding:0 4px;border:0;border-radius:10px;font:700 13.5px/1 var(--f-body)}:is(.view-kochdu,.view-blitzdings)>.oa-seg button[aria-selected=true],.kdx-sc button[aria-pressed=true]{background:var(--panel-solid,var(--panel));color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.14)}'+
  ':is(.view-kochdu,.view-blitzdings)>.kdx-wrap{display:contents}:is(.view-kochdu,.view-blitzdings) .kdx-main{grid-column:2;grid-row:2/span 2;gap:12px}'+
  ':root .kdx-nav{grid-column:1;grid-row:3;top:calc(var(--top-h) + 58px);max-height:calc(100dvh - var(--top-h) - 66px);gap:8px;padding:0 0 8px;scrollbar-width:none}'+
  '.kdx-sc{display:flex;position:sticky;top:0;z-index:2;padding:4px;border-radius:14px;background:color-mix(in srgb,var(--ink) 7%,var(--ground))}.kdx-sc button{background:none;color:var(--ink-3);cursor:pointer}'+
  '.kdx-nav[data-sc=plattform] .kdx-ng-b,.kdx-nav[data-sc=betrieb] .kdx-ng:not(.kdx-ng-b),.kdx-ng>p{display:none}:root .kdx-nb{min-height:42px;padding:0 10px;font-size:14px;border-radius:12px}:root .kdx-pick{min-height:44px;padding:0 10px;box-sizing:border-box}'+
  /* „Abrechnung“ oben führt zum selben Ort wie „Zahlen“ */
  ':is(.view-kochdu,.view-blitzdings)>.head [data-act^="pltab:"]{display:none}.kdx-cb{padding:12px 16px 16px}');
/* beide Haltungen: Tippflächen mindestens 40 px, nichts nur beim Darüberfahren, Beschriftung über statt neben dem Feld verzerrt nichts mehr */
var TOUCH="@media (max-width:900px),(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){";
F.css(TOUCH+':root .kdx-main .btn,:root .view-kochdu .kdx-main .btn.sm{min-height:42px}:root .kdx-main .btn.icon,:root .kdx-main .btn.icon.sm{min-width:42px;min-height:42px;justify-content:center}'+
  ':root .kdx-seg{gap:4px}:root .kdx-seg button{min-height:40px;padding:0 13px;font-size:13.5px}.kdx-check{min-height:40px;align-items:center;margin:0}.kdx-check input{width:22px;height:22px;margin:0;flex:none;accent-color:var(--glow)}'+
  ':root .kdx-main .nk-kpis,:root .kdx-main .nk-needs{margin-bottom:0}.kdx-hint{font-size:12.5px}.kdx-main .panel-h a{min-height:40px}'+
  '.kdx-main form .fl{align-content:start}.kdx-main :is(input:not([type=checkbox]):not([type=radio]):not([type=range]),select).f{height:44px;min-height:44px}}');
/* Tabellen: 7–9 Spalten passen aufgeklappt nicht nebeneinander → Name links, Werte beschriftet daneben (alles sichtbar, nichts seitlich zu schieben) */
F.duoCss('.kdx-main .kdx-tbl,.kdx-main .kdx-tbl tbody,.kdx-main .kdx-tbl tfoot{display:block}.kdx-main .kdx-tbl thead{display:none}'+
  ':root .kdx-main .kdx-tbl tr{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:8px 14px;align-items:start;padding:12px 2px;border-bottom:1px solid var(--line)}:root .kdx-main .kdx-tbl tbody tr:last-child{border-bottom:0}'+
  ':root .kdx-main .kdx-tbl td{display:block;border:0;padding:0;text-align:left;min-width:0;hyphens:manual;overflow-wrap:anywhere}:root .kdx-main .kdx-tbl td:first-child{grid-row:1/span 3;font-size:15px}'+
  '.kdx-main .kdx-tbl td[data-l]:not(:first-child)::before{content:attr(data-l);display:block;font:500 12px/1.4 var(--f-body);color:var(--ink-3);letter-spacing:0;text-transform:none}.kdx-main .kdx-tbl td[data-l=""]::before,.kdx-main .kdx-tbl td:empty{display:none!important}');
/* einzelne Seiten */
F.duoCss(':root .kdx-nav{grid-template-columns:minmax(0,1fr)}:root .kdx-nb{padding:0 8px;gap:8px}'+
  /* Auswahlfelder in Werkzeugzeilen nehmen nicht mehr die ganze Zeile, damit alles daneben passt */
  ':root .kdx-main :is(.kdx-tools,.kdd-bar) :is(select.f,input[type=date].f){width:auto;flex:0 1 auto;min-width:0;max-width:300px}'+
  ':root .kdx-main .kdx-tbl tr{grid-template-columns:minmax(0,1.35fr) repeat(4,minmax(0,1fr));gap:8px 12px}:root .kdx-main .kdx-tbl td:is([data-l="E-Mail"],[data-l="Verschickt"],[data-l="Ginge jetzt an"]){grid-column:span 2}:root .kdx-main .kdx-tbl td:has(.kdb-acts){grid-column:2/-1}.kdx-main .kdb-acts{justify-content:flex-start}'+
  ':root .kdx-main .kdc-u{grid-template-columns:minmax(0,1fr)}.kdc-u-a{justify-content:flex-start}.kdc-u-a>.btn.danger{margin-left:auto}'+
  '.kdc-nl-prev{height:calc(100dvh - var(--top-h) - 90px);min-height:280px}.kdc-nl>:last-child{position:sticky;top:calc(var(--top-h) + 4px)}.kdc-map{height:calc(100dvh - var(--top-h) - 40px);min-height:260px}.kdb-prev{top:calc(var(--top-h) + 4px)}');
F.css(TOUCH+':root .kdx-main .kdf-role{min-height:40px;min-width:58px;font-size:13px}.kdf-roles>span{font-size:12px}:root .kdx-main .kdd-tg{min-height:40px;font-size:12.5px}:root .kdx-main .kdd-xrow .kdd-avail{min-height:42px;font-size:13px}:root .kdx-main .kdb-chip{min-height:40px;padding:0 14px}:root .kdx-main .kdd-pill,.dialog .kdd-pill{min-height:38px;font-size:13px;padding:0 12px}.dialog .kdd-chip button{min-width:36px;min-height:36px}:is(.dialog,.kdx-main) .kde-chip span{padding:9px 14px}.kdx-main .kdd-price input{height:42px;font-size:16px}'+
  '.kdd-alg,.kdd-cnt,.kdd-type,.kdd-off,.kdd-stk,.kde-bar,.kde-plat em,.kda-sc,.kdd-pi em{font-size:12px}.kde-bars{gap:4px}.kde-bar{min-width:0}.kde-fbtop,.kde-fbl{min-width:0}.kde-disc>.row,.kde-disc>.kdx-row{flex-wrap:nowrap}.kdx-tbl .btn{min-height:42px}}'+
  '@media (max-width:640px){.kde-fbtop{grid-template-columns:minmax(0,1fr)}.kde-fbl{grid-template-columns:minmax(0,1fr)}}');
/* Beide klebenden Umschalter bleiben am Seitenende stehen: die Spalte darf in den unteren Seitenrand ragen, statt hochgeschoben zu werden */
F.duoCss(':root .kdx-nav{margin-bottom:-120px}:root .kdx-nav .kdx-ng{grid-template-columns:minmax(0,1fr)}:root .kdx-nb{font-size:13.5px;gap:7px}'+
  /* Rabattcodes: eine kompakte Zeile, Aktionen rechts. Rangliste: ein Spieler je Zeile */
  ':root .kdx-main .kdx-tbl tr:has(.kdb-acts){grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) minmax(0,.8fr) auto;gap:4px 12px;align-items:center;padding:10px 2px}'+
  ':root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:nth-child(1){grid-area:1/1}:root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:nth-child(2){grid-area:1/2}:root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:nth-child(4){grid-area:1/3}:root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:nth-child(5){grid-area:1/4}:root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:nth-child(6){grid-area:2/1}:root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:nth-child(3){grid-area:2/2/auto/5;font-size:13px}:root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:nth-child(7){grid-area:1/5/3/6}'+
  ':root .kdx-main .kdx-tbl tr:has(.kdb-acts)>td:is(:nth-child(3),:nth-child(6))::before{display:none}.kdx-main .kdx-tbl tr:has(.kdb-acts) td:nth-child(3) .sub{display:inline;margin-left:6px}.kdx-main .kdb-acts{gap:6px}:root .kdx-main .kdb-acts [data-act^="kdbcact:edit"]{width:42px;padding:0;gap:0;font-size:0;justify-content:center}'+
  ':root .kdx-main .kdx-tbl tr:has([data-act^="kdcgm:del"]){grid-template-columns:22px minmax(0,1fr) 46px 58px 38px 38px 56px 42px;gap:0 10px;align-items:center;padding:8px 2px}:root .kdx-main .kdx-tbl tr:has([data-act^="kdcgm:del"])>td{grid-row:1/3}:root .kdx-main .kdx-tbl tr:has([data-act^="kdcgm:del"])>td:nth-child(2){grid-area:1/2;align-self:end}:root .kdx-main .kdx-tbl tr:has([data-act^="kdcgm:del"])>td:nth-child(3){grid-area:2/2;align-self:start;font-size:13px}:root .kdx-main .kdx-tbl tr:has([data-act^="kdcgm:del"])>td:is(:nth-child(2),:nth-child(3))::before{display:none}');
/* zugeklappt dieselben Zeilen in drei kurzen Reihen */
F.css('@media (max-width:900px){:root .kdx-tbl.mcards tr:has(.kdb-acts){grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 12px}.kdx-tbl.mcards tr:has(.kdb-acts)>td:nth-child(1){grid-area:1/1/auto/3}.kdx-tbl.mcards tr:has(.kdb-acts)>td:nth-child(6){grid-area:1/3;justify-self:end;width:auto}.kdx-tbl.mcards tr:has(.kdb-acts)>td:nth-child(3){grid-area:3/1/auto/4;font-size:13px}.kdx-tbl.mcards tr:has(.kdb-acts)>td:is(:nth-child(3),:nth-child(6))::before{display:none!important}.kdx-tbl.mcards tr:has(.kdb-acts)>td:nth-child(3) .sub{display:inline;margin-left:6px}'+
  ':root .kdx-tbl.mcards tr:has([data-act^="kdcgm:del"]){grid-template-columns:20px minmax(0,1fr) minmax(0,1.3fr) minmax(0,.8fr) minmax(0,.8fr) minmax(0,1.4fr) 42px;gap:0 8px;align-items:center;padding:10px 0}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(1){grid-area:1/1/3/2}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(2){grid-area:1/2/auto/7}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(3){grid-area:2/2/auto/7;font-size:13px}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:is(:nth-child(2),:nth-child(3))::before{display:none!important}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(n+4){grid-row:3;margin-top:6px;white-space:nowrap}:root .kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:last-child{grid-area:1/7/4/8;margin:0}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(4){grid-column:2}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(5){grid-column:3}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(6){grid-column:4}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(7){grid-column:5}.kdx-tbl.mcards tr:has([data-act^="kdcgm:del"])>td:nth-child(8){grid-column:6}}');
})();
