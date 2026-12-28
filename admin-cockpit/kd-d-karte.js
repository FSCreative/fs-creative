/* kochdu im Cockpit – Speisekarte, Sortiment, Extras, Menüs (Simon 14.12.2026).
   Portiert aus kochdu components/admin: AdminProducts, AdminShopProducts, AdminExtrasManager, AdminExtrasGroups, AdminMenus.
   Gleiche Schnittstellen wie kochdu.at/admin (über F.KD.api → /admin/api/kochdu/…):
     admin/products(?slug) GET/POST · admin/products/<id> PATCH/DELETE · admin/categories?slug GET/POST/PATCH/DELETE
     admin/variants GET/POST/DELETE · admin/extras GET/POST/DELETE · admin/settings?slug (Gewichts-Vorlage)
     admin/extras-templates?slug GET/POST/DELETE · admin/extras-groups GET/PATCH/DELETE · admin/menus?slug GET/POST/DELETE
     admin/import-menu POST (Speisekarte aus JSON, nur Global-Admin)
   Tabs: b-karte (Restaurant), b-artikel (Laden), b-extras (beide), b-menus (Restaurant). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, KD=F.KD; if(!KD) return;
var ui=KD.ui;

/* ---------- Konstanten ---------- */
var ALG=[["A","Glutenhaltiges Getreide"],["B","Krebstiere"],["C","Eier"],["D","Fisch"],["E","Erdnüsse"],["F","Sojabohnen"],["G","Milch/Laktose"],["H","Schalenfrüchte"],["L","Sellerie"],["M","Senf"],["N","Sesam"],["O","Sulfite"],["P","Lupinen"],["R","Weichtiere"]];
var PROPS=[["vegetarian","Vegetarisch"],["vegan","Vegan"],["spicy","Scharf"],["glutenfree","Glutenfrei"]];
var EMO={vegan:"🌱",vegetarian:"🥗",spicy:"🌶️"};
var PLBL={vegetarian:"Vegetarisch",vegan:"Vegan",spicy:"Scharf",glutenfree:"Glutenfrei"};

/* Allergene/Eigenschaften aus Name + Beschreibung erraten (wie kochdu kdDetect) */
function detect(text){
  var t=String(text||"").toLowerCase(), has=function(a){ return a.some(function(w){ return t.indexOf(w)>-1; }); }, al=[], pr=[];
  var add=function(c){ if(al.indexOf(c)<0) al.push(c); }, addp=function(c){ if(pr.indexOf(c)<0) pr.push(c); };
  if(has(["mehl","weizen","brot","semmel","nudel","pasta","teig","panier","pizza","burger","gerste","roggen","dinkel","grieß","knödel","spätzle","toast","weckerl","couscous","spaghetti","tagliatelle","penne","tortellini","gnocchi","lasagne","cannelloni","calzone","schnitzel","piccata","scaloppina","saltimbocca","wiener"])) add("A");
  if(has(["garnele","shrimp","krebs","hummer","scampi","languste","krevette","crevette","gambero","gamberetti","meeresfrücht"])) add("B");
  if(has(["eier","mayo","omelett","eierspeise","baiser"])) add("C");
  if(has(["fisch","lachs","thunfisch","forelle","sardelle","anchovis","hering","kabeljau","sushi"])) add("D");
  if(has(["erdnuss","erdnüsse","peanut"])) add("E");
  if(has(["soja","tofu","edamame","miso"])) add("F");
  if(has(["käse","milch","sahne","rahm","butter","joghurt","mozzarella","parmesan","feta","topfen","obers","ricotta","mascarpone","gorgonzola","cremig"])) add("G");
  if(has(["nuss","nüsse","mandel","walnuss","haselnuss","cashew","pistazie","pecan","marzipan","pesto","nutella"])) add("H");
  if(has(["sellerie"])) add("L");
  if(has(["senf"])) add("M");
  if(has(["sesam","tahini","hummus"])) add("N");
  if(has(["rosinen","balsamico","trockenfrüchte"])) add("O");
  if(has(["lupine"])) add("P");
  if(has(["muschel","tintenfisch","calamari","oktopus","auster","vongole","meeresfrücht","frutti di mare"])) add("R");
  if(has(["vegan"])){ addp("vegan"); addp("vegetarian"); }
  if(has(["vegetarisch","veggie"])) addp("vegetarian");
  if(has(["scharf","spicy","chili","peperoni","jalapeno","diavolo","arrabbiata"])) addp("spicy");
  if(has(["glutenfrei","gluten-frei","gluten frei"])) addp("glutenfree");
  return {allergens:al.join(","),properties:pr.join(",")};
}

/* ---------- Helfer ---------- */
var S={ sl:"", q:"", cat:"all", type:"all", open:{}, bulk:false, bsel:{}, bkind:"percent", bdir:"increase", bval:"", busy:"",
  ed:null, sq:"", sOpen:"", xsel:{}, xcat:"all", xadd:false, xbusy:"", gEdit:"", tpl:null, msel:{} };
function enc(s){ return encodeURIComponent(s); }
function n(v){ var x=Number(v); return isNaN(x)?0:x; }
function f2(v){ return n(v).toFixed(2).replace(".",","); }
function eur(v){ return "€ "+f2(v); }
function arr(d){ return Array.isArray(d)?d:[]; }
function list(s){ return String(s||"").split(",").filter(Boolean); }
function kP(sl){ return "dd:p:"+sl; } function pP(sl){ return "admin/products?slug="+enc(sl); }
function kC(sl){ return "dd:c:"+sl; } function pC(sl){ return "admin/categories?slug="+enc(sl); }
function kT(sl){ return "dd:t:"+sl; } function pT(sl){ return "admin/extras-templates?slug="+enc(sl); }
function kG(sl){ return "dd:g:"+sl; } function pG(sl){ return "admin/extras-groups?slug="+enc(sl); }
function kM(sl){ return "dd:m:"+sl; } function pM(sl){ return "admin/menus?slug="+enc(sl); }
function fetchInto(key,path){ return KD.api(path).then(function(j){ var e=KD.err(j); KD.cache[key]={at:Date.now(),data:e?{__err:e}:j}; F.renderSoon(); return j; }); }
/* alles dieses Betriebs neu laden (Produkte stecken auch in Menüs/Extras) */
function dropSlug(sl){ Object.keys(KD.cache).forEach(function(k){ if(k.indexOf("dd:")===0&&k.slice(-(sl.length+1))===":"+sl) delete KD.cache[k]; }); }
function reload(sl){ dropSlug(sl); return Promise.all([fetchInto(kP(sl),pP(sl)),fetchInto(kC(sl),pC(sl))]); }
function slugCheck(sl){ if(S.sl===sl) return; S.sl=sl; S.cat="all"; S.open={}; S.bsel={}; S.bulk=false; S.bval=""; S.sOpen=""; S.xsel={}; S.xcat="all"; S.gEdit=""; S.msel={}; S.q=""; S.sq=""; }
function cur(){ return KD.cur(); }
function prodById(sl,id){ var d=KD.cache[kP(sl)]; return arr(d&&d.data).find(function(p){ return p.id===id; })||null; }
function sortCats(c){ return arr(c).slice().sort(function(a,b){ return n(a.sortOrder)-n(b.sortOrder); }); }
function fail(j){ F.toast(KD.err(j)||"Hat nicht geklappt",true); }
function call(path,method,body){ return KD.api(path,{method:method,body:body||undefined}).then(function(j){ var e=KD.err(j); if(e) throw {kd:e}; return j; }); }
function catchMsg(x){ F.toast((x&&x.kd)||"Keine Verbindung zum Server",true); }
function pBody(p,over){ var b={name:p.name,description:p.description,basePrice:n(p.basePrice),isActive:p.isActive!==false,categoryId:p.categoryId,vatRate:p.vatRate!=null?n(p.vatRate):undefined}; Object.keys(over||{}).forEach(function(k){ b[k]=over[k]; }); return b; }
function typePill(t){ return t?'<span class="kdd-type '+(t==="Getränke"?"drink":"food")+'">'+esc(t)+'</span>':''; }
function emoji(pr){ var a=list(pr), out=a.filter(function(k){ return EMO[k]; }).map(function(k){ return '<span title="'+esc(PLBL[k]||k)+'">'+EMO[k]+'</span>'; }).join("");
  if(a.indexOf("glutenfree")>-1) out+='<span class="kdd-gf" title="Glutenfrei">GF</span>'; return out?'<span class="kdd-emo">'+out+'</span>':''; }
function algLine(al){ var a=list(al); if(!a.length) return ''; var full=a.map(function(k){ var x=ALG.find(function(y){ return y[0]===k; }); return k+" = "+(x?x[1]:""); }).join(", ");
  return '<span class="kdd-alg" title="'+esc(full)+'">Allergene: '+esc(a.join(", "))+'</span>'; }
function scrollKeep(fn){ var d=document.querySelector("#modalHost .dialog"), m=document.querySelector("#modalHost .modal"), a=d?d.scrollTop:0, b=m?m.scrollTop:0; fn();
  var d2=document.querySelector("#modalHost .dialog"), m2=document.querySelector("#modalHost .modal"); if(d2) d2.scrollTop=a; if(m2) m2.scrollTop=b; if(document.activeElement&&document.activeElement.blur&&(a||b)) document.activeElement.blur(); }

/* Eigenschaften & Allergene als Pillen; Werte in versteckten Feldern allergens/properties des Formulars */
function tagEd(al,pr){
  var A=list(al), P=list(pr);
  return '<div class="kdd-tags"><div class="kdd-th"><b>Eigenschaften & Allergene</b><button type="button" class="btn sm" data-act="kdd:tagauto">'+F.svg("sparkle")+'Auto-Befüllen</button></div>'+
    '<input type="hidden" name="allergens" value="'+esc(A.join(","))+'"><input type="hidden" name="properties" value="'+esc(P.join(","))+'">'+
    '<div class="kdd-pills">'+PROPS.map(function(x){ return '<button type="button" class="kdd-pill prop'+(P.indexOf(x[0])>-1?' on':'')+'" data-tag="properties" data-code="'+x[0]+'" data-act="kdd:tag:properties:'+x[0]+'">'+esc(x[1])+'</button>'; }).join("")+'</div>'+
    '<div class="kdd-pills">'+ALG.map(function(x){ return '<button type="button" class="kdd-pill alg'+(A.indexOf(x[0])>-1?' on':'')+'" data-tag="allergens" data-code="'+x[0]+'" title="'+esc(x[1])+'" data-act="kdd:tag:allergens:'+x[0]+'"><b>'+x[0]+'</b> '+esc(x[1])+'</button>'; }).join("")+'</div></div>';
}
function tagSet(form,field,vals){ var h=form.elements[field]; if(!h) return; h.value=vals.join(","); [].forEach.call(form.querySelectorAll('.kdd-pill[data-tag="'+field+'"]'),function(b){ b.classList.toggle("on",vals.indexOf(b.getAttribute("data-code"))>-1); }); if(S.ed&&form.getAttribute("data-form")==="kddEdit") S.ed[field]=vals.join(","); }

/* =====================================================================
   Speisekarte (Restaurant)
   ===================================================================== */
function round5(v){ return Math.round(v*20)/20; }
function newPrice(base){ var val=parseFloat(String(S.bval||"").replace(",",".")); if(isNaN(val)||val<=0) return n(base); var sg=S.bdir==="increase"?1:-1;
  var np=S.bkind==="percent"?n(base)*(1+sg*val/100):n(base)+sg*val; if(np<0) np=0; return round5(np); }
function filtered(products){ var q=S.q.toLowerCase();
  return products.filter(function(p){ return (!q||String(p.name||"").toLowerCase().indexOf(q)>-1)&&(S.cat==="all"||(p.categoryName||"—")===S.cat)&&(S.type==="all"||p.categoryType===S.type); }); }
function groups(fl,categories){ var map={}, out=[];
  fl.forEach(function(p){ var key=p.categoryName||"-"; if(!map[key]){ var c=categories.find(function(x){ return x.name===key; }); map[key]={key:key,name:key,type:p.categoryType||(c&&c.type)||null,catId:c?c.id:null,ord:c?n(c.sortOrder):999,items:[]}; out.push(map[key]); } map[key].items.push(p); });
  return out.sort(function(a,b){ return a.ord-b.ord; }); }
function isOpen(k){ return S.q?true:S.open[k]!==false; }

function vKarte(ctx){
  var sl=ctx.r.slug; slugCheck(sl);
  var w=ui.wait(KD.get(kP(sl),pP(sl)),kP(sl)); if(!w[1]) return w[0];
  var w2=ui.wait(KD.get(kC(sl),pC(sl)),kC(sl)); if(!w2[1]) return w2[0];
  var products=arr(w[1]), categories=sortCats(w2[1]), fl=filtered(products), gs=groups(fl,categories);
  var tf=products.filter(function(p){ return S.type==="all"||p.categoryType===S.type; });
  var uc=[]; tf.forEach(function(p){ var c=p.categoryName||"—"; if(uc.indexOf(c)<0) uc.push(c); }); uc.sort();
  var inactive=products.filter(function(p){ return p.isActive===false; }).length, allOpen=gs.every(function(g){ return isOpen(g.key); });
  var kpis=F.nk.kpis([{lbl:"Produkte",val:products.length,sub:inactive?inactive+" offline":"alle online"},{lbl:"Kategorien",val:categories.length},{lbl:"Gefiltert",val:fl.length,hero:false}]);
  var bar='<div class="kdd-bar">'+ui.search("kddQ",S.q,"Produkt suchen …")+
    '<select class="f kdd-sel" id="kddCat" aria-label="Kategorie"><option value="all">Alle Kategorien ('+tf.length+')</option>'+uc.map(function(c){ return '<option value="'+esc(c)+'"'+(S.cat===c?' selected':'')+'>'+esc(c)+'</option>'; }).join("")+'</select>'+
    '<button type="button" class="btn" data-act="kdd:cats">'+F.svg("sliders")+'Kategorien</button><button type="button" class="btn primary" data-act="kdd:new">'+F.svg("plus")+'Produkt</button></div>'+
    '<div class="kdd-bar">'+ui.seg("kdd:type",S.type,[["all","Alle"],["Speisen","Speisen"],["Getränke","Getränke"]])+'<span class="kdd-sp"></span>'+
    '<button type="button" class="btn'+(S.bulk?' kdd-on':'')+'" data-act="kdd:bulk">'+F.svg("euro")+'Preise & Auswahl</button>'+
    '<button type="button" class="btn" data-act="kdd:auto" title="Allergene und Eigenschaften für alle Produkte ohne Angaben automatisch befüllen">'+F.svg("sparkle")+'Allergene auto</button>'+
    '<button type="button" class="btn" data-act="kdd:import">'+F.svg("upload")+'Import</button>'+
    (gs.length>1?'<button type="button" class="btn" data-act="kdd:allopen">'+(allOpen?"Alle zuklappen":"Alle aufklappen")+'</button>':'')+'</div>';
  var bsel=Object.keys(S.bsel).filter(function(k){ return S.bsel[k]; }).length;
  var bulk=!S.bulk?'':'<div class="kdd-bulk"><b>Preise mehrerer Produkte anpassen</b><p class="muted">Wert eingeben, Produkte unten anhaken und anwenden. Gerundet auf 0,05 €.</p>'+
    '<div class="kdd-bar">'+ui.seg("kdd:bdir",S.bdir,[["increase","+ Erhöhen"],["decrease","− Senken"]])+
    '<input class="f num kdd-bv" id="kddBv" data-keepfocus="kddBv" type="number" step="0.01" min="0" placeholder="Wert" value="'+esc(S.bval)+'">'+
    ui.seg("kdd:bkind",S.bkind,[["percent","%"],["amount","€"]])+'</div>'+
    '<div class="kdd-bar"><button type="button" class="btn sm" data-act="kdd:bselall">Alle '+fl.length+' auswählen</button><button type="button" class="btn sm" data-act="kdd:bclear">Auswahl leeren</button>'+
    '<span class="muted">'+bsel+' ausgewählt</span><span class="kdd-sp"></span>'+
    '<button type="button" class="btn danger" data-act="kdd:bdel"'+(S.busy||!bsel?' disabled':'')+'>Ausgewählte löschen</button>'+
    '<button type="button" class="btn primary" data-act="kdd:bapply"'+(S.busy||!bsel||!S.bval?' disabled':'')+'>'+(S.busy?esc(S.busy):"Auf Auswahl anwenden")+'</button></div></div>';
  var body=!gs.length?F.nk.empty("box",products.length?"Nichts gefunden":"Noch keine Produkte",products.length?"Suche oder Filter ändern.":"Lege zuerst eine Kategorie und dann Produkte an."):
    gs.map(function(g){ var op=isOpen(g.key);
      return '<section class="kdd-grp"><div class="kdd-gh" data-act="kdd:tog:'+esc(g.key)+'" role="button" tabindex="0" aria-expanded="'+op+'">'+
        '<span class="kdd-chev'+(op?' on':'')+'">'+F.svg("chevR")+'</span><b>'+esc(g.name)+'</b><span class="kdd-cnt">'+g.items.length+'</span>'+typePill(g.type)+
        (g.catId&&!S.q?'<span class="kdd-mv"><button type="button" class="btn icon sm" title="Kategorie nach oben" data-act="kdd:mv:-1:'+g.catId+'">▲</button><button type="button" class="btn icon sm" title="Kategorie nach unten" data-act="kdd:mv:1:'+g.catId+'">▼</button></span>':'')+'</div>'+
        (op?'<div class="kdd-rows">'+g.items.map(row).join("")+'</div>':'')+'</section>'; }).join("");
  return kpis+ui.card("","",bar+bulk)+'<div class="kdd-list">'+body+'</div>';
}
function row(p){
  var on=p.isActive!==false, ck=!!S.bsel[p.id], pv=S.bulk&&S.bval&&ck?newPrice(p.basePrice):null;
  var info='<div class="kdd-ri"'+(S.bulk?'':' data-act="kdd:edit:'+p.id+'" role="button" tabindex="0"')+'><div class="kdd-rn"><b>'+esc(p.name)+'</b>'+emoji(p.properties)+(on?'':'<span class="kdd-off">Offline</span>')+
    (p.stockQty!=null&&p.stockQty!==""?'<span class="kdd-stk'+(n(p.stockQty)<=0?' zero':'')+'">'+n(p.stockQty)+' Stk</span>':'')+(p.pickupDate?'<span class="kdd-stk">Abholung '+esc(F.deShort(String(p.pickupDate).slice(0,10)))+'</span>':'')+'</div>'+
    (p.description?'<span class="kdd-rd">'+esc(p.description)+'</span>':'')+algLine(p.allergens)+'</div>';
  if(S.bulk) return '<div class="kdd-row sel-mode'+(ck?' sel':'')+(on?'':' off')+'" data-act="kdd:sel:'+p.id+'"><input type="checkbox" tabindex="-1"'+(ck?' checked':'')+' aria-label="Auswählen">'+info+
    '<div class="kdd-rp">'+(pv!==null?'<s>'+eur(p.basePrice)+'</s> <b class="kdd-new">'+eur(pv)+'</b>':'<b>'+eur(p.basePrice)+'</b>')+'</div></div>';
  return '<div class="kdd-row'+(on?'':' off')+'">'+info+'<div class="kdd-rp">'+
    '<label class="kdd-price"><span>€</span><input class="f num" type="number" step="0.10" min="0" data-kdd-price="'+p.id+'" value="'+n(p.basePrice).toFixed(2)+'" aria-label="Preis"></label>'+
    '<button type="button" class="kdd-tg'+(on?' on':'')+'" role="switch" aria-checked="'+on+'" data-act="kdd:act:'+p.id+'" title="'+(on?"Auf offline schalten":"Auf online schalten")+'"><i></i><span>'+(on?"Online":"Offline")+'</span></button>'+
    '<button type="button" class="btn icon" data-act="kdd:edit:'+p.id+'" title="Bearbeiten" aria-label="Bearbeiten">'+F.svg("edit")+'</button></div></div>';
}

/* ---------- Kategorien ---------- */
function catsModal(){
  var r=cur(); if(!r) return; var sl=r.slug, c=KD.cache[kC(sl)], p=KD.cache[kP(sl)], cats=sortCats(c&&c.data), prods=arr(p&&p.data);
  var nc=S.nc||{name:"",type:"Speisen"};
  var rows=cats.map(function(cat,i){ var anz=prods.filter(function(x){ return x.categoryId===cat.id||x.categoryName===cat.name; }).length;
    return '<div class="kdd-cat"><b>'+esc(cat.name)+'</b><span class="muted">'+anz+' Artikel</span>'+
      '<select class="f kdd-ctype" data-kdd-ctype="'+cat.id+'" aria-label="Typ"><option'+((cat.type||"Speisen")==="Speisen"?' selected':'')+'>Speisen</option><option'+(cat.type==="Getränke"?' selected':'')+'>Getränke</option></select>'+
      '<button type="button" class="btn icon sm" title="Umbenennen" data-act="kdd:cren:'+cat.id+'">'+F.svg("edit")+'</button>'+
      '<button type="button" class="btn icon sm" title="nach oben" data-act="kdd:mv:-1:'+cat.id+'"'+(i===0?' disabled':'')+'>▲</button>'+
      '<button type="button" class="btn icon sm" title="nach unten" data-act="kdd:mv:1:'+cat.id+'"'+(i===cats.length-1?' disabled':'')+'>▼</button>'+
      '<button type="button" class="btn sm danger" data-act="kdd:cdel:'+cat.id+'"'+(anz>0?' disabled title="Nur leere Kategorien können gelöscht werden"':' title="Kategorie löschen"')+'>Löschen</button></div>'; }).join("");
  scrollKeep(function(){ F.modal('<div class="kdx-mh"><h2>Kategorien verwalten</h2>'+F.btnClose()+'</div>'+
    '<form data-form="kddNewCat" class="kdd-bar"><input class="f" name="name" placeholder="Name der neuen Kategorie" value="'+esc(nc.name)+'" style="flex:1;min-width:180px">'+
    '<select class="f kdd-sel" name="type"><option'+(nc.type==="Speisen"?' selected':'')+'>Speisen</option><option'+(nc.type==="Getränke"?' selected':'')+'>Getränke</option></select><button class="btn primary">'+F.svg("plus")+'Anlegen</button></form>'+
    '<p class="muted">Die Reihenfolge gilt auch für die Speisekarte der Gäste. Löschen geht nur bei leeren Kategorien.</p>'+
    '<div class="kdd-cats">'+(rows||F.nk.empty("box","Noch keine Kategorien",""))+'</div>',"wide"); });
}
function catsRefresh(){ var r=cur(); if(!r) return Promise.resolve(); return reload(r.slug).then(function(){ if(document.querySelector("#modalHost .kdd-cats")) catsModal(); }); }
function moveCat(sl,id,dir){
  var cats=sortCats((KD.cache[kC(sl)]||{}).data), i=cats.findIndex(function(c){ return c.id===id; }); if(i<0||i+dir<0||i+dir>=cats.length) return;
  var a=cats[i], b=cats[i+dir], so=n(a.sortOrder), sb=n(b.sortOrder); if(so===sb){ so=i; sb=i+dir; }
  Promise.all([call(pC(sl),"PATCH",{id:a.id,name:a.name,sortOrder:sb}),call(pC(sl),"PATCH",{id:b.id,name:b.name,sortOrder:so})]).then(catsRefresh,function(x){ catchMsg(x); catsRefresh(); });
}

/* ---------- Produkt anlegen ---------- */
function newModal(){
  var r=cur(); if(!r) return; var cats=sortCats((KD.cache[kC(r.slug)]||{}).data);
  if(!cats.length){ F.toast("Lege zuerst eine Kategorie an",true); catsModal(); return; }
  ui.formModal("Neues Produkt",'<div class="grid2">'+ui.fld("Name *","name","",{wide:true,auto:true})+ui.fld("Beschreibung","description","",{type:"textarea",rows:3,wide:true})+
    ui.fld("Preis (€)","basePrice","0",{type:"number",step:"0.10",min:0})+ui.fld("MwSt (%)","vatRate","10",{type:"number",step:"1",min:0})+
    ui.fld("Kategorie *","categoryId",S.cat!=="all"?((cats.find(function(c){ return c.name===S.cat; })||{}).id||""):"",{type:"select",wide:true,opts:[["","— Bitte wählen —"]].concat(cats.map(function(c){ return [c.id,c.name+" ("+(c.type||"Speisen")+")"]; }))})+'</div>'+
    ui.fld("Sofort online","isActive",true,{type:"check"})+tagEd("",""),"kddNew",{ok:"Anlegen",wide:true});
}

/* ---------- Produkt bearbeiten ---------- */
function wcOf(raw){ var o={}; try{ o=!raw?{}:(typeof raw==="string"?JSON.parse(raw):raw)||{}; }catch(e){ o={}; }
  return {enabled:!!o.enabled,pricePerKg:n(o.pricePerKg),tol:n(o.tol),steps:Array.isArray(o.steps)?o.steps.map(function(s){ return {g:n(s.g),sur:n(s.sur)}; }):[],piece:o.piece&&typeof o.piece==="object"?{enabled:!!o.piece.enabled,from:n(o.piece.from),to:n(o.piece.to)}:{enabled:false,from:0,to:0},_rest:o}; }
function wcJson(w){ var o={}; Object.keys(w._rest||{}).forEach(function(k){ o[k]=w._rest[k]; }); o.enabled=w.enabled; o.pricePerKg=w.pricePerKg; o.tol=w.tol; o.steps=w.steps; o.piece=w.piece; return JSON.stringify(o); }
function ogOf(raw){ try{ if(!raw) return []; var o=typeof raw==="string"?JSON.parse(raw):raw; return Array.isArray(o)?o.map(function(g){ return {name:String(g.name||""),required:g.required!==false,options:Array.isArray(g.options)?g.options.map(function(x){ return {label:String(x.label||""),price:n(x.price)}; }):[]}; }):[]; }catch(e){ return []; } }
function editOpen(id){
  var r=cur(); if(!r) return; var p=prodById(r.slug,id); if(!p) return;
  var cats=sortCats((KD.cache[kC(r.slug)]||{}).data), cat=cats.find(function(c){ return c.id===p.categoryId; });
  var wc=wcOf(p.weightConfig), og=ogOf(p.optionGroups);
  S.ed={id:p.id,p:p,name:p.name||"",description:p.description||"",allergens:p.allergens||"",properties:p.properties||"",basePrice:n(p.basePrice).toFixed(2),vatRate:p.vatRate!=null?n(p.vatRate):10,
    stockQty:p.stockQty==null?"":String(p.stockQty),pickupDate:String(p.pickupDate||"").slice(0,10),categoryId:p.categoryId||"",categoryType:(cat&&cat.type)||p.categoryType||"Speisen",isActive:p.isActive!==false,
    wc:wc,wc0:wcJson(wc),og:og,og0:JSON.stringify(og),variants:null,extras:null,wv:null,nv:["","0.00"],ne:["","0.50"],busy:false};
  var e=S.ed;
  KD.api("admin/variants?productId="+enc(id)).then(function(v){ if(S.ed!==e) return; e.variants=arr(v); edRefresh(); });
  KD.api("admin/extras?productId="+enc(id)).then(function(x){ if(S.ed!==e) return; e.extras=arr(x); edRefresh(); });
  KD.api("admin/settings?slug="+enc(r.slug)).then(function(st){ if(S.ed!==e) return; var v=st&&st.weightStepsDefault, a=[]; try{ a=!v?[]:(typeof v==="string"?JSON.parse(v):v); }catch(er){ a=[]; } e.wv=Array.isArray(a)?a:[]; if(e.wc.enabled) edRefresh(); }).catch(function(){});
  edOpen();
}
function edForm(){ return document.querySelector('#modalHost form[data-form="kddEdit"]'); }
function edRefresh(){ if(!S.ed||!edForm()) return; edSync(); edOpen(); }
function edSync(){
  var f=edForm(), e=S.ed; if(!f||!e) return; var v=function(k){ return ui.fv(f,k); }, has=function(k){ return !!f.elements[k]; };
  ["name","description","allergens","properties","basePrice","vatRate","stockQty","pickupDate","categoryId","categoryType"].forEach(function(k){ if(has(k)) e[k]=v(k); });
  if(has("isActive")) e.isActive=v("isActive");
  if(has("w_en")){ e.wc.enabled=v("w_en");
    if(has("w_ppk")){ e.wc.pricePerKg=n(v("w_ppk")); e.wc.tol=n(v("w_tol"));
      e.wc.steps=e.wc.steps.map(function(s,i){ return has("ws_g_"+i)?{g:n(v("ws_g_"+i)),sur:n(v("ws_sur_"+i))}:s; });
      if(has("wp_en")) e.wc.piece.enabled=v("wp_en"); if(has("wp_from")){ e.wc.piece.from=n(v("wp_from")); e.wc.piece.to=n(v("wp_to")); } } }
  e.og=e.og.map(function(g,gi){ if(!has("og_n_"+gi)) return g; return {name:v("og_n_"+gi),required:v("og_r_"+gi),options:g.options.map(function(o,oi){ return has("oo_l_"+gi+"_"+oi)?{label:v("oo_l_"+gi+"_"+oi),price:n(v("oo_p_"+gi+"_"+oi))}:o; })}; });
  if(has("nv_n")) e.nv=[v("nv_n"),v("nv_p")]; if(has("ne_n")) e.ne=[v("ne_n"),v("ne_p")];
}
function stufe(w,s){ return n(w.pricePerKg)*n(s.g)/1000+n(s.sur); }
function edOpen(){
  var e=S.ed; if(!e) return; var r=cur(); if(!r) return;
  var cats=sortCats((KD.cache[kC(r.slug)]||{}).data), w=e.wc;
  var weight='<fieldset class="kdd-box"><legend>Verkauf nach Gewicht (Frischfleisch)</legend>'+
    '<label class="kdx-check"><input type="checkbox" name="w_en" data-kdd-rr'+(w.enabled?' checked':'')+'><span>Nach Kilopreis verkaufen</span></label>'+
    (!w.enabled?'':'<div class="grid2">'+
      '<label class="fl">Preis pro kg (€)<input class="f num" name="w_ppk" type="number" step="0.10" min="0" value="'+esc(w.pricePerKg)+'" data-kdd-rr></label>'+
      '<label class="fl">Toleranz-Hinweis (± Gramm)<input class="f num" name="w_tol" type="number" step="10" min="0" value="'+esc(w.tol)+'"></label></div>'+
      '<div class="kdd-sh"><b>Abstufungen</b>'+(e.wv&&e.wv.length?'<button type="button" class="btn sm" data-act="kdd:wsvorl">Vorlage des Ladens übernehmen</button>':'')+'</div>'+
      w.steps.map(function(s,i){ return '<div class="kdd-step"><input class="f num" name="ws_g_'+i+'" type="number" step="50" min="0" placeholder="Gramm" value="'+esc(s.g)+'" data-kdd-rr aria-label="Gramm">'+
        '<input class="f num" name="ws_sur_'+i+'" type="number" step="0.10" placeholder="Aufschlag €" value="'+esc(s.sur)+'" data-kdd-rr aria-label="Aufschlag €">'+
        '<b class="kdd-sp-price">'+eur(stufe(w,s))+'</b><button type="button" class="btn icon sm danger" data-act="kdd:wsdel:'+i+'" aria-label="Abstufung entfernen">'+F.svg("close")+'</button></div>'; }).join("")+
      '<button type="button" class="btn sm" data-act="kdd:wsadd">'+F.svg("plus")+'Abstufung</button>'+
      '<div class="kdd-piece"><label class="kdx-check"><input type="checkbox" name="wp_en" data-kdd-rr'+(w.piece.enabled?' checked':'')+'><span>Auch am Stück anbieten</span></label>'+
      (!w.piece.enabled?'':'<div class="grid2"><label class="fl">Gewicht von (g)<input class="f num" name="wp_from" type="number" step="50" min="0" value="'+esc(w.piece.from||0)+'" data-kdd-rr></label>'+
        '<label class="fl">bis (g)<input class="f num" name="wp_to" type="number" step="50" min="0" value="'+esc(w.piece.to||0)+'" data-kdd-rr></label></div>'+
        '<p class="muted">Kunde sieht ca. '+eur(n(w.pricePerKg)*n(w.piece.from)/1000)+' – '+eur(n(w.pricePerKg)*n(w.piece.to)/1000)+'. Der Endpreis wird nach dem Wiegen im Admin eingetragen.</p>')+'</div>')+'</fieldset>';
  var og='<fieldset class="kdd-box"><legend>Pflicht-Auswahl (z. B. Fleisch, Beilage)</legend>'+
    e.og.map(function(g,gi){ return '<div class="kdd-og"><div class="kdd-ogh"><input class="f" name="og_n_'+gi+'" placeholder="Name der Gruppe (z. B. Beilage)" value="'+esc(g.name)+'">'+
      '<label class="kdx-check"><input type="checkbox" name="og_r_'+gi+'"'+(g.required!==false?' checked':'')+'><span>Pflicht</span></label>'+
      '<button type="button" class="btn icon sm danger" data-act="kdd:ogdel:'+gi+'" aria-label="Gruppe entfernen">'+F.svg("close")+'</button></div>'+
      g.options.map(function(o,oi){ return '<div class="kdd-opt"><input class="f" name="oo_l_'+gi+'_'+oi+'" placeholder="Bezeichnung" value="'+esc(o.label)+'"><input class="f num" name="oo_p_'+gi+'_'+oi+'" type="number" step="0.10" placeholder="Aufpreis €" value="'+esc(o.price)+'">'+
        '<button type="button" class="btn icon sm danger" data-act="kdd:oodel:'+gi+':'+oi+'" aria-label="Option entfernen">'+F.svg("close")+'</button></div>'; }).join("")+
      '<button type="button" class="btn sm" data-act="kdd:ooadd:'+gi+'">'+F.svg("plus")+'Option</button></div>'; }).join("")+
    '<button type="button" class="btn sm" data-act="kdd:ogadd">'+F.svg("plus")+'Auswahlgruppe</button>'+
    '<p class="muted">Der Gast muss aus jeder Pflicht-Gruppe genau eine Option wählen. Der Aufpreis wird zum Grundpreis addiert.</p></fieldset>';
  var sub=function(title,hint,items,isV){ var nn=isV?e.nv:e.ne;
    return '<fieldset class="kdd-box"><legend>'+title+'</legend><p class="muted">'+hint+'</p>'+
      (items===null?ui.loading():(items.length?'<div class="kdd-chips">'+items.map(function(x){ return '<span class="kdd-chip">'+esc(x.name)+' <b>'+(isV?"":"+")+eur(x.price)+'</b><button type="button" data-act="kdd:'+(isV?"vdel":"xdel")+':'+x.id+'" aria-label="Entfernen">×</button></span>'; }).join("")+'</div>':'<p class="muted">Noch keine.</p>'))+
      '<div class="kdd-add"><input class="f" name="'+(isV?"nv_n":"ne_n")+'" data-kdd-enter="'+(isV?"vadd":"xadd")+'" placeholder="'+(isV?"Variante (z. B. Groß 32 cm)":"Extra (z. B. Extra Käse)")+'" value="'+esc(nn[0])+'">'+
      '<input class="f num" name="'+(isV?"nv_p":"ne_p")+'" data-kdd-enter="'+(isV?"vadd":"xadd")+'" type="number" step="'+(isV?"0.10":"0.50")+'" min="0" value="'+esc(nn[1])+'" aria-label="Preis">'+
      '<button type="button" class="btn" data-act="kdd:'+(isV?"vadd":"xadd")+'">'+F.svg("plus")+'Hinzufügen</button></div></fieldset>'; };
  var body='<div class="grid2">'+ui.fld("Name","name",e.name,{wide:true})+ui.fld("Beschreibung","description",e.description,{type:"textarea",rows:3,wide:true})+'</div>'+
    tagEd(e.allergens,e.properties)+
    '<div class="grid2">'+ui.fld("Preis (€)","basePrice",e.basePrice,{type:"number",step:"0.10",min:0})+ui.fld("MwSt (%)","vatRate",e.vatRate,{type:"number",step:"1",min:0})+
    ui.fld("Bestand (Stück)","stockQty",e.stockQty,{type:"number",min:0,step:"1",hint:"Leer lassen, wenn der Artikel nicht gezählt wird. Bei 0 ist er nicht mehr bestellbar."})+
    ui.fld("Abholdatum (optional)","pickupDate",e.pickupDate,{type:"date",hint:"Nur für Vorbestell-Produkte mit festem Abholtag (Sushi-Boxen). Wird ans Esszimmer übermittelt."})+
    ui.fld("Kategorie","categoryId",e.categoryId,{type:"select",opts:[["","— Keine —"]].concat(cats.map(function(c){ return [c.id,c.name]; }))})+
    ui.fld("Kategorie-Typ","categoryType",e.categoryType,{type:"select",opts:[["Speisen","Speisen"],["Getränke","Getränke"]],hint:"Gilt für die ganze Kategorie"})+'</div>'+
    sub("Varianten","z. B. Klein / Groß – der Preis der Variante ersetzt den Grundpreis. Wird sofort gespeichert.",e.variants,true)+
    sub("Extras","z. B. Zutaten, Toppings – Aufpreis zum Grundpreis. Wird sofort gespeichert.",e.extras,false)+
    og+weight+ui.fld("Produkt online (für Gäste sichtbar)","isActive",e.isActive,{type:"check"});
  scrollKeep(function(){ ui.formModal("Produkt bearbeiten",body,"kddEdit",{wide:true,ok:e.busy?"Speichert …":"Speichern",left:'<button type="button" class="btn danger" data-act="kdd:pdel:'+e.id+'">'+F.svg("trash")+'Löschen</button>'}); });
}
function edSave(){
  var e=S.ed, r=cur(); if(!e||!r) return; edSync(); var sl=r.slug;
  if(!String(e.name).trim()) return F.toast("Name fehlt",true);
  var wj=wcJson(e.wc), oj=JSON.stringify(e.og), sq=String(e.stockQty).trim();
  var body={name:String(e.name).trim(),description:String(e.description||"")||null,basePrice:n(String(e.basePrice).replace(",",".")),isActive:!!e.isActive,categoryId:e.categoryId||undefined,vatRate:n(e.vatRate),
    allergens:e.allergens,properties:e.properties,pickupDate:e.pickupDate||null,stockQty:sq===""?null:Math.max(0,Math.round(n(sq))),
    weightConfig:wj!==e.wc0?wj:(e.p.weightConfig==null?null:e.p.weightConfig),optionGroups:oj!==e.og0?oj:(e.p.optionGroups==null?null:e.p.optionGroups)};
  var cats=sortCats((KD.cache[kC(sl)]||{}).data), cat=cats.find(function(c){ return c.id===e.categoryId; });
  e.busy=true;
  call("admin/products/"+enc(e.id),"PATCH",body).then(function(){
    if(cat&&e.categoryType&&(cat.type||"Speisen")!==e.categoryType) return call(pC(sl),"PATCH",{id:cat.id,type:e.categoryType,name:cat.name});
  }).then(function(){ S.ed=null; F.closeModal(); F.toast("Gespeichert"); reload(sl); },function(x){ e.busy=false; catchMsg(x); });
}

/* ---------- Massenänderungen ---------- */
function bulkApply(sl){
  var val=parseFloat(String(S.bval||"").replace(",",".")); if(isNaN(val)||val<=0) return F.toast("Bitte einen Wert größer 0 eingeben",true);
  var ps=arr((KD.cache[kP(sl)]||{}).data).filter(function(p){ return S.bsel[p.id]; }); if(!ps.length) return F.toast("Bitte mindestens ein Produkt auswählen",true);
  F.confirm(ps.length+" Produkt(e) werden "+(S.bdir==="increase"?"um ":"um ")+String(S.bval).replace(".",",")+(S.bkind==="percent"?" %":" €")+(S.bdir==="increase"?" teurer":" billiger")+". Fortfahren?","Anwenden",function(){
    var i=0, bad=0; S.busy="Wird angewendet … 0/"+ps.length; F.render();
    (function next(){ if(i>=ps.length){ S.busy=""; S.bsel={}; S.bval=""; F.toast((ps.length-bad)+" Preise angepasst"+(bad?" · "+bad+" fehlgeschlagen":""),!!bad); reload(sl); return; }
      var p=ps[i++]; call("admin/products/"+enc(p.id),"PATCH",pBody(p,{basePrice:newPrice(p.basePrice)})).catch(function(){ bad++; }).then(function(){ S.busy="Wird angewendet … "+i+"/"+ps.length; F.renderSoon(); next(); }); })();
  });
}
function bulkDelete(sl){
  var ids=Object.keys(S.bsel).filter(function(k){ return S.bsel[k]; }); if(!ids.length) return F.toast("Bitte mindestens ein Produkt auswählen",true);
  F.confirm(ids.length+" Produkt(e) unwiderruflich löschen?","Löschen",function(){
    var i=0, bad=0; S.busy="Löscht … 0/"+ids.length; F.render();
    (function next(){ if(i>=ids.length){ S.busy=""; S.bsel={}; F.toast((ids.length-bad)+" Produkt(e) gelöscht"+(bad?" · "+bad+" fehlgeschlagen":""),!!bad); reload(sl); return; }
      var id=ids[i++]; call("admin/products/"+enc(id),"DELETE").catch(function(){ bad++; }).then(function(){ S.busy="Löscht … "+i+"/"+ids.length; F.renderSoon(); next(); }); })();
  },true);
}
function autofillAll(sl){
  F.confirm("Allergene und Eigenschaften für alle Produkte ohne Angaben automatisch befüllen?","Befüllen",function(){
    var ps=arr((KD.cache[kP(sl)]||{}).data).filter(function(p){ return !(p.allergens&&p.allergens.length)&&!(p.properties&&p.properties.length); });
    var todo=ps.map(function(p){ return {p:p,d:detect((p.name||"")+" "+(p.description||"")+" "+(p.categoryName||""))}; }).filter(function(x){ return x.d.allergens||x.d.properties; });
    var i=0; F.toast("Befüllt "+todo.length+" Produkte …");
    (function next(){ if(i>=todo.length){ F.toast(todo.length+" Produkte automatisch befüllt"); reload(sl); return; }
      var x=todo[i++]; call("admin/products/"+enc(x.p.id),"PATCH",{allergens:x.d.allergens,properties:x.d.properties}).catch(function(){}).then(next); })();
  });
}
function importModal(){
  var r=cur(); if(!r) return;
  ui.formModal("Speisekarte importieren – "+esc(r.name),
    '<p class="muted">JSON mit Kategorien und Produkten einfügen. Format:</p><pre class="kdd-pre">{ "categories": [ { "name": "Pizza", "products": [ { "name": "Margherita", "description": "Tomate, Mozzarella", "basePrice": 9.5, "vatRate": 10, "allergens": "A,G" } ] } ] }</pre>'+
    ui.fld("JSON","json","",{type:"textarea",rows:10,ph:'{ "categories": [ … ] }'})+
    ui.fld("Bestehende Speisekarte ersetzen","replace",false,{type:"check",hint:"Löscht vorher ALLE Produkte und Kategorien dieses Restaurants. Ohne Haken werden die Kategorien angehängt."}),"kddImport",{ok:"Importieren",wide:true});
}

/* ---------- Aktionen ---------- */
F.action("kdd",function(arg,el,ev){
  var s=String(arg), i=s.indexOf(":"), cmd=i<0?s:s.slice(0,i), x=i<0?"":s.slice(i+1), r=cur(); if(!r) return; var sl=r.slug;
  switch(cmd){
    case "type": S.type=x; S.cat="all"; F.render(); return;
    case "tog": S.open[x]=!isOpen(x); F.render(); return;
    case "allopen": var P=arr((KD.cache[kP(sl)]||{}).data), gs=groups(filtered(P),sortCats((KD.cache[kC(sl)]||{}).data)), all=gs.every(function(g){ return isOpen(g.key); }); gs.forEach(function(g){ S.open[g.key]=!all; }); F.render(); return;
    case "bulk": S.bulk=!S.bulk; S.bsel={}; F.render(); return;
    case "bdir": S.bdir=x; F.render(); return;
    case "bkind": S.bkind=x; F.render(); return;
    case "bselall": filtered(arr((KD.cache[kP(sl)]||{}).data)).forEach(function(p){ S.bsel[p.id]=true; }); F.render(); return;
    case "bclear": S.bsel={}; F.render(); return;
    case "sel": if(ev&&ev.target&&ev.target.closest&&ev.target.closest("a")) return; S.bsel[x]=!S.bsel[x]; F.render(); return;
    case "bapply": if(!S.busy) bulkApply(sl); return;
    case "bdel": if(!S.busy) bulkDelete(sl); return;
    case "auto": autofillAll(sl); return;
    case "import": importModal(); return;
    case "cats": S.nc={name:"",type:"Speisen"}; catsModal(); return;
    case "new": newModal(); return;
    case "edit": editOpen(x); return;
    case "act": var p=prodById(sl,x); if(!p) return; var nx=!(p.isActive!==false); p.isActive=nx; F.render();
      call("admin/products/"+enc(p.id),"PATCH",pBody(p,{isActive:nx})).then(function(){ F.toast(nx?"„"+p.name+"“ ist online":"„"+p.name+"“ ist offline"); },function(e2){ p.isActive=!nx; F.render(); catchMsg(e2); }); return;
    case "mv": var k=x.indexOf(":"); moveCat(sl,x.slice(k+1),+x.slice(0,k)); return;
    case "cdel": var c=sortCats((KD.cache[kC(sl)]||{}).data).find(function(y){ return y.id===x; }); if(!c) return;
      F.confirm("Kategorie „"+c.name+"“ wirklich löschen?","Löschen",function(){ call(pC(sl),"DELETE",{id:c.id}).then(function(){ F.toast("Kategorie gelöscht"); return reload(sl); },catchMsg).then(function(){ S.nc={name:"",type:"Speisen"}; catsModal(); }); },true); return;
    case "cren": var c2=sortCats((KD.cache[kC(sl)]||{}).data).find(function(y){ return y.id===x; }); if(!c2) return; S.cren=c2.id;
      ui.formModal("Kategorie umbenennen",ui.fld("Name","name",c2.name,{auto:true}),"kddCren",{ok:"Speichern"}); return;
    case "tag": var f=el.closest("form"); if(!f) return; var k2=x.indexOf(":"), field=x.slice(0,k2), code=x.slice(k2+1), vals=list(f.elements[field]&&f.elements[field].value);
      vals=vals.indexOf(code)>-1?vals.filter(function(v){ return v!==code; }):vals.concat([code]); tagSet(f,field,vals); return;
    case "tagauto": var f2=el.closest("form"); if(!f2) return; var cs=sortCats((KD.cache[kC(sl)]||{}).data), cid=f2.elements.categoryId&&f2.elements.categoryId.value, cc=cs.find(function(y){ return y.id===cid; });
      var d=detect((ui.fv(f2,"name")||"")+" "+(ui.fv(f2,"description")||"")+" "+(cc?cc.name:"")); tagSet(f2,"allergens",list(d.allergens)); tagSet(f2,"properties",list(d.properties)); F.toast(d.allergens||d.properties?"Vorschlag übernommen – bitte prüfen":"Nichts erkannt"); return;
    case "pdel": var p2=prodById(sl,x); if(!p2) return; F.confirm("„"+p2.name+"“ unwiderruflich löschen?","Löschen",function(){ S.ed=null; call("admin/products/"+enc(x),"DELETE").then(function(){ F.toast("Produkt gelöscht"); reload(sl); },catchMsg); },true); return;
    /* Bearbeiten-Dialog: Listen */
    case "wsadd": edSync(); S.ed.wc.steps.push({g:500,sur:0}); edOpen(); return;
    case "wsdel": edSync(); S.ed.wc.steps.splice(+x,1); edOpen(); return;
    case "wsvorl": edSync(); S.ed.wc.steps=(S.ed.wv||[]).map(function(y){ return {g:n(y.g),sur:n(y.sur)}; }); edOpen(); return;
    case "ogadd": edSync(); S.ed.og.push({name:"",required:true,options:[{label:"",price:0}]}); edOpen(); return;
    case "ogdel": edSync(); S.ed.og.splice(+x,1); edOpen(); return;
    case "ooadd": edSync(); S.ed.og[+x].options.push({label:"",price:0}); edOpen(); return;
    case "oodel": edSync(); var q=x.split(":"); S.ed.og[+q[0]].options.splice(+q[1],1); edOpen(); return;
    case "vadd": case "xadd": edSync(); var isV=cmd==="vadd", e=S.ed, nn=isV?e.nv:e.ne; if(!String(nn[0]).trim()) return F.toast("Bitte einen Namen eingeben",true);
      call(isV?"admin/variants":"admin/extras","POST",{productId:e.id,name:String(nn[0]).trim(),price:n(String(nn[1]).replace(",","."))||0}).then(function(dd){ if(S.ed!==e) return; if(dd&&dd.id){ (isV?e.variants:e.extras).push(dd); if(isV) e.nv=["","0.00"]; else e.ne=["","0.50"]; } edOpen(); KD.drop(kG(sl)); },catchMsg); return;
    case "vdel": case "xdel": edSync(); var isV2=cmd==="vdel", e2=S.ed;
      call(isV2?"admin/variants":"admin/extras","DELETE",{id:x}).then(function(){ if(S.ed!==e2) return; if(isV2) e2.variants=e2.variants.filter(function(y){ return y.id!==x; }); else e2.extras=e2.extras.filter(function(y){ return y.id!==x; }); edOpen(); KD.drop(kG(sl)); },catchMsg); return;
  }
});
F.listen("input","#kddQ",function(el){ S.q=el.value; clearTimeout(S._qt); S._qt=setTimeout(F.render,200); });
F.listen("change","#kddCat",function(el){ S.cat=el.value; F.render(); });
F.listen("input","#kddBv",function(el){ S.bval=el.value; clearTimeout(S._bt); S._bt=setTimeout(F.render,250); });
F.listen("keydown",".kdd-gh,.kdd-ri",function(el,e){ if((e.key==="Enter"||e.key===" ")&&e.target===el){ e.preventDefault(); el.click(); } });
F.listen("change","[data-kdd-price]",function(el){ var r=cur(); if(!r) return; var p=prodById(r.slug,el.getAttribute("data-kdd-price")); if(!p) return; var v=n(String(el.value).replace(",","."));
  if(v<0||String(el.value).trim()==="") { el.value=n(p.basePrice).toFixed(2); return; } if(Math.abs(v-n(p.basePrice))<0.001) return; var old=p.basePrice; p.basePrice=v;
  call("admin/products/"+enc(p.id),"PATCH",pBody(p,{basePrice:v})).then(function(){ F.toast("„"+p.name+"“: "+eur(v)); },function(x){ p.basePrice=old; F.render(); catchMsg(x); }); });
F.listen("change","[data-kdd-rr]",function(){ edRefresh(); });
F.listen("change",'form[data-form="kddEdit"] select[name="categoryId"]',function(el){ var r=cur(); if(!r) return; var c=sortCats((KD.cache[kC(r.slug)]||{}).data).find(function(y){ return y.id===el.value; }); var t=el.form.elements.categoryType; if(t) t.value=(c&&c.type)||"Speisen"; });
F.listen("keydown","[data-kdd-enter]",function(el,e){ if(e.key==="Enter"){ e.preventDefault(); var b=el.form&&el.form.querySelector('[data-act="kdd:'+el.getAttribute("data-kdd-enter")+'"]'); if(b) b.click(); } });
F.listen("change","[data-kdd-ctype]",function(el){ var r=cur(); if(!r) return; var c=sortCats((KD.cache[kC(r.slug)]||{}).data).find(function(y){ return y.id===el.getAttribute("data-kdd-ctype"); }); if(!c) return;
  call(pC(r.slug),"PATCH",{id:c.id,type:el.value,name:c.name}).then(function(){ F.toast("„"+c.name+"“ ist jetzt "+el.value); catsRefresh(); },catchMsg); });

F.form("kddEdit",function(){ edSave(); });
F.form("kddNew",function(f){ var r=cur(); if(!r) return; var sl=r.slug, name=ui.fv(f,"name"), cid=ui.fv(f,"categoryId");
  if(!name||!cid) return F.toast("Name und Kategorie sind Pflicht",true);
  var b={name:name,description:ui.fv(f,"description"),basePrice:n(String(ui.fv(f,"basePrice")).replace(",",".")),categoryId:cid,isActive:ui.fv(f,"isActive"),vatRate:n(ui.fv(f,"vatRate")),allergens:ui.fv(f,"allergens"),properties:ui.fv(f,"properties"),slug:sl};
  call(pP(sl),"POST",b).then(function(){ F.closeModal(); F.toast("„"+name+"“ angelegt"); reload(sl); },catchMsg); });
F.form("kddNewCat",function(f){ var r=cur(); if(!r) return; var sl=r.slug, nm=ui.fv(f,"name"), ty=ui.fv(f,"type"); if(!nm) return F.toast("Name fehlt",true);
  var cats=sortCats((KD.cache[kC(sl)]||{}).data), mx=cats.reduce(function(m,c){ return Math.max(m,n(c.sortOrder)); },0); S.nc={name:"",type:ty};
  call(pC(sl),"POST",{name:nm,type:ty,sortOrder:mx+1}).then(function(){ F.toast("Kategorie „"+nm+"“ angelegt"); return catsRefresh(); },function(x){ S.nc={name:nm,type:ty}; catchMsg(x); }); });
F.form("kddCren",function(f){ var r=cur(); if(!r) return; var sl=r.slug, nm=ui.fv(f,"name"), c=sortCats((KD.cache[kC(sl)]||{}).data).find(function(y){ return y.id===S.cren; }); if(!nm||!c) return;
  call(pC(sl),"PATCH",{id:c.id,name:nm}).then(function(){ F.toast("Umbenannt"); S.nc={name:"",type:"Speisen"}; return reload(sl); },catchMsg).then(function(){ catsModal(); }); });
F.form("kddImport",function(f){ var r=cur(); if(!r) return; var sl=r.slug, raw=ui.fv(f,"json"), rep=ui.fv(f,"replace"), j;
  try{ j=JSON.parse(raw); }catch(e){ return F.toast("Das ist kein gültiges JSON",true); }
  var cats=Array.isArray(j)?j:(j&&Array.isArray(j.categories)?j.categories:null); if(!cats||!cats.length) return F.toast("Keine Kategorien im JSON gefunden",true);
  var np=cats.reduce(function(s2,c){ return s2+(Array.isArray(c.products)?c.products.length:0); },0);
  var go=function(){ call("admin/import-menu","POST",{restaurant:{slug:sl,name:r.name},categories:cats,replace:!!rep,force:!rep}).then(function(d){ F.closeModal(); F.toast((d.categories||0)+" Kategorien, "+(d.products||0)+" Produkte importiert"); reload(sl); },catchMsg); };
  if(rep) F.confirm("Alle Produkte und Kategorien von „"+r.name+"“ löschen und durch "+cats.length+" Kategorien mit "+np+" Produkten ersetzen?","Ersetzen",go,true); else go(); });

KD.tab({id:"b-karte",scope:"betrieb",label:"Speisekarte",hint:"Kategorien, Produkte, Preise, Varianten, Extras",icon:"box",order:110,restOnly:true,render:vKarte});

/* =====================================================================
   Sortiment (Laden)
   ===================================================================== */
function leseVerkauf(p){
  try{ var w=p.weightConfig?JSON.parse(String(p.weightConfig)):null;
    if(w&&w.enabled){ var st=Array.isArray(w.steps)&&w.steps.length?w.steps.map(function(s){ return n(s.g); }).filter(function(g){ return g>0; }):[];
      var min=n(w.min)||(st.length?st[0]:500), sch=n(w.step)||(st.length>1?Math.max(1,st[1]-st[0]):min); return {einheit:w.unit==="g"?"g":"kg",schritt:sch,min:min}; }
    if(w&&w.unit==="stk") return {einheit:"stk",schritt:1,min:n(w.min)||1};
  }catch(e){}
  return {einheit:"stk",schritt:1,min:1};
}
function baueConfig(v,preis){
  if(v.einheit==="stk") return JSON.stringify({enabled:false,unit:"stk",min:Math.max(1,Math.round(v.min||1))});
  var min=Math.max(1,Math.round(v.min||500)), sch=Math.max(1,Math.round(v.schritt||500)), steps=[]; for(var i=0;i<6;i++) steps.push({g:min+i*sch,sur:0});
  return JSON.stringify({enabled:true,unit:v.einheit,step:sch,min:min,pricePerKg:n(preis),tol:20,steps:steps,piece:{enabled:false,from:800,to:1200}});
}
function menge(g){ return g>=1000?String(g/1000).replace(".",",")+" kg":g+" g"; }
function vorschau(v){ return v.einheit!=="stk"?[0,1,2,3].map(function(i){ return menge(v.min+i*v.schritt); }).join(" · "):"Stückweise, mindestens "+v.min+" Stk"; }
function shopSave(sl,p,patch,msg){
  if(patch.basePrice!==undefined&&p.weightConfig){ try{ var w=JSON.parse(String(p.weightConfig)); if(w&&w.enabled){ w.pricePerKg=n(patch.basePrice); patch.weightConfig=JSON.stringify(w); p.weightConfig=patch.weightConfig; } }catch(e){} }
  return call("admin/products/"+enc(p.id),"PATCH",patch).then(function(){ F.toast(msg||"Gespeichert"); },catchMsg);
}
function verkaufSetzen(sl,p,v){ var cfg=baueConfig(v,p.basePrice); p.weightConfig=cfg; F.render(); shopSave(sl,p,{weightConfig:cfg},"Verkaufseinheit gespeichert"); }
function vArtikel(ctx){
  var sl=ctx.r.slug; slugCheck(sl);
  var w=ui.wait(KD.get(kP(sl),pP(sl)),kP(sl)); if(!w[1]) return w[0];
  var items=arr(w[1]), q=S.sq.trim().toLowerCase(), fl=q?items.filter(function(p){ return String(p.name||"").toLowerCase().indexOf(q)>-1; }):items;
  var gs=[]; fl.forEach(function(p){ var k=String(p.categoryName||"Ohne Rubrik"), g=gs.find(function(x){ return x.name===k; }); if(!g){ g={name:k,liste:[]}; gs.push(g); } g.liste.push(p); });
  var aus=items.filter(function(p){ return p.soldOut===true||p.isActive===false; }).length;
  var head=F.nk.kpis([{lbl:"Artikel",val:items.length,sub:aus?aus+" ausverkauft":"alle verfügbar"},{lbl:"Rubriken",val:gs.length,hero:false}])+
    ui.card("","",'<div class="kdd-bar">'+ui.search("kddSq",S.sq,"Artikel suchen …")+'</div><p class="muted kdd-note">Bestand leer lassen = unbegrenzt. „Ausverkauft“ nimmt einen Artikel sofort aus dem Verkauf – er bleibt im Shop sichtbar, grau. Alle Änderungen werden beim Verlassen des Felds gespeichert.</p>');
  var body=!gs.length?F.nk.empty("box",items.length?"Keine Artikel gefunden":"Noch keine Artikel",""):gs.map(function(g){
    return '<section class="kdd-grp"><div class="kdd-gh static"><b>'+esc(g.name)+'</b><span class="kdd-cnt">'+g.liste.length+'</span></div><div class="kdd-rows">'+g.liste.map(function(p){
      var v=leseVerkauf(p), gw=v.einheit!=="stk", ok=p.soldOut!==true&&p.isActive!==false, auf=S.sOpen===p.id;
      return '<div class="kdd-shop'+(ok?'':' off')+'"><div class="kdd-shop-t"><div class="kdd-shop-n"><input class="f kdd-ghost b" data-kdda="name" data-id="'+p.id+'" value="'+esc(p.name||"")+'" aria-label="Name">'+
        '<input class="f kdd-ghost" data-kdda="description" data-id="'+p.id+'" value="'+esc(p.description||"")+'" placeholder="Beschreibung (optional)" aria-label="Beschreibung"></div>'+
        '<div class="kdd-shop-v"><label class="fl">'+(gw?"€ / kg":"Preis €")+'<input class="f num" type="number" step="0.01" data-kdda="basePrice" data-id="'+p.id+'" value="'+esc(p.basePrice==null?"":n(p.basePrice))+'"></label>'+
        '<label class="fl">Bestand<input class="f num" type="number" min="0" data-kdda="stockLimit" data-id="'+p.id+'" placeholder="offen" value="'+esc(p.stockLimit==null?"":p.stockLimit)+'"></label>'+
        '<button type="button" class="kdd-avail'+(ok?' ok':'')+'" data-act="kdda:sold:'+p.id+'">'+(ok?"✓ Verfügbar":"Ausverkauft")+'</button></div></div>'+
        '<div class="kdd-shop-u"><button type="button" class="kdd-link" data-act="kdda:open:'+p.id+'">'+F.svg(auf?"chevD":"chevR")+'Verkaufseinheit</button><span class="muted">'+esc(vorschau(v))+'</span></div>'+
        (!auf?'':'<div class="kdd-shop-x"><div><span class="kdd-lbl">Verkauft nach</span><div class="kdd-chips">'+
          [["stk","Stück",1,1],["g","Gramm",100,100],["kg","Kilo",500,500]].map(function(o){ return '<button type="button" class="kdd-ch'+(v.einheit===o[0]?' on':'')+'" data-act="kdda:unit:'+p.id+':'+o[0]+'">'+o[1]+'</button>'; }).join("")+'</div></div>'+
          (gw?'<div><span class="kdd-lbl">Schritte</span><div class="kdd-chips">'+[50,100,250,500,1000].map(function(s2){ return '<button type="button" class="kdd-ch'+(v.schritt===s2?' on':'')+'" data-act="kdda:step:'+p.id+':'+s2+'">'+menge(s2)+'</button>'; }).join("")+
              '<input class="f num kdd-small" type="number" min="1" data-kdda-v="schritt" data-id="'+p.id+'" value="'+esc(v.schritt)+'" aria-label="Schritt in Gramm"><span class="muted">g</span></div></div>'+
            '<div><span class="kdd-lbl">Mindestmenge</span><div class="kdd-chips"><input class="f num kdd-small" type="number" min="1" data-kdda-v="min" data-id="'+p.id+'" value="'+esc(v.min)+'" aria-label="Mindestmenge"><span class="muted">g – kleinste wählbare Menge</span></div></div>':
            '<div><span class="kdd-lbl">Mindestmenge</span><div class="kdd-chips"><input class="f num kdd-small" type="number" min="1" data-kdda-v="min" data-id="'+p.id+'" value="'+esc(v.min)+'" aria-label="Mindestmenge"><span class="muted">Stück – Stücke werden immer einzeln gezählt</span></div></div>')+
          '<p class="muted">Im Shop wählbar: <b>'+esc(vorschau(v))+'</b>'+(gw?" …":"")+'</p></div>')+'</div>'; }).join("")+'</div></section>'; }).join("");
  return head+'<div class="kdd-list">'+body+'</div>';
}
F.action("kdda",function(arg){
  var r=cur(); if(!r) return; var sl=r.slug, a=String(arg).split(":"), p=prodById(sl,a[1]); if(!p) return;
  if(a[0]==="open"){ S.sOpen=S.sOpen===p.id?"":p.id; F.render(); return; }
  if(a[0]==="sold"){ var ok=p.soldOut!==true&&p.isActive!==false, neu=!ok; p.soldOut=!neu; p.isActive=true; F.render(); shopSave(sl,p,{soldOut:!neu,isActive:true},neu?"„"+p.name+"“ ist wieder verfügbar":"„"+p.name+"“ ist ausverkauft"); return; }
  var v=leseVerkauf(p);
  if(a[0]==="unit"){ verkaufSetzen(sl,p,a[2]==="stk"?{einheit:"stk",schritt:1,min:1}:a[2]==="g"?{einheit:"g",schritt:100,min:100}:{einheit:"kg",schritt:500,min:500}); return; }
  if(a[0]==="step"){ v.schritt=+a[2]; verkaufSetzen(sl,p,v); return; }
});
F.listen("change","[data-kdda]",function(el){ var r=cur(); if(!r) return; var sl=r.slug, p=prodById(sl,el.getAttribute("data-id")); if(!p) return; var f=el.getAttribute("data-kdda"), v=el.value, patch={};
  if(f==="name"){ if(!String(v).trim()){ el.value=p.name; return F.toast("Name darf nicht leer sein",true); } p.name=v; patch.name=v; }
  else if(f==="description"){ p.description=v||null; patch.description=v||null; }
  else if(f==="basePrice"){ p.basePrice=n(String(v).replace(",",".")); patch.basePrice=p.basePrice; }
  else if(f==="stockLimit"){ p.stockLimit=v===""?null:n(v); patch.stockLimit=v===""?0:n(v); }
  shopSave(sl,p,patch); });
F.listen("change","[data-kdda-v]",function(el){ var r=cur(); if(!r) return; var sl=r.slug, p=prodById(sl,el.getAttribute("data-id")); if(!p) return; var v=leseVerkauf(p), k=el.getAttribute("data-kdda-v"); v[k]=Math.max(1,n(el.value)||v[k]); verkaufSetzen(sl,p,v); });
F.listen("input","#kddSq",function(el){ S.sq=el.value; clearTimeout(S._st); S._st=setTimeout(F.render,200); });
KD.tab({id:"b-artikel",scope:"betrieb",label:"Sortiment",hint:"Artikel, Preise, Bestand, Verkaufseinheit",icon:"box",order:110,shopOnly:true,render:vArtikel});

/* =====================================================================
   Extras: alle Extras (Gruppen) + Vorlagen auf Produkte anwenden
   ===================================================================== */
function vExtras(ctx){
  var sl=ctx.r.slug; slugCheck(sl);
  var G=KD.get(kG(sl),pG(sl)), T=KD.get(kT(sl),pT(sl)), P=KD.get(kP(sl),pP(sl));
  /* 1) Alle Extras */
  var wg=ui.wait(G,kG(sl)), gHtml;
  if(!wg[1]) gHtml=wg[0];
  else { var gs=arr(wg[1]);
    gHtml=!gs.length?F.nk.empty("plus","Noch keine Extras angelegt","Extras entstehen über Vorlagen (unten) oder direkt am Produkt."):'<div class="kdd-xg">'+gs.map(function(g){
      var price=n(g.minPrice)===n(g.maxPrice)?eur(g.minPrice):eur(g.minPrice)+" – "+f2(g.maxPrice);
      if(S.gEdit===g.name) return '<form class="kdd-xrow edit" data-form="kddGsave"><input class="f" name="name" value="'+esc(g.name)+'" aria-label="Name" autofocus><input class="f num" name="price" type="number" step="0.10" min="0" placeholder="Preis (leer = unverändert)" value="'+(n(g.minPrice)===n(g.maxPrice)?n(g.minPrice).toFixed(2):"")+'" aria-label="Preis">'+
        '<button class="btn primary"'+(S.xbusy===g.name?' disabled':'')+'>Speichern</button><button type="button" class="btn" data-act="kddx:gcancel">Abbrechen</button></form>';
      return '<div class="kdd-xrow'+(g.soldOut?' sold':'')+'"><b>'+esc(g.name)+'</b><span class="kdd-xp">'+price+'</span><span class="muted">'+n(g.productCount)+' Gerichte</span>'+
        '<button type="button" class="btn sm" data-act="kddx:gedit:'+esc(g.name)+'">'+F.svg("edit")+'Bearbeiten</button>'+
        '<button type="button" class="kdd-avail'+(g.soldOut?'':' ok')+'" data-act="kddx:gsold:'+esc(g.name)+'"'+(S.xbusy===g.name?' disabled':'')+'>'+(g.soldOut?"Ausverkauft":"✓ Verfügbar")+'</button>'+
        '<button type="button" class="btn sm danger" data-act="kddx:gdel:'+esc(g.name)+'">Löschen</button></div>'; }).join("")+'</div>'; }
  var card1=ui.card("Alle Extras","",'<p class="muted kdd-note">Jede Zeile ist ein Extra, das auf mehreren Gerichten liegt. Änderungen gelten sofort für alle Gerichte.</p>'+gHtml,{sub:"Name, Preis und Verfügbarkeit für alle Gerichte auf einmal"});
  /* 2) Vorlagen */
  var wt=ui.wait(T,kT(sl)), wp=ui.wait(P,kP(sl)), card2;
  if(!wt[1]||!wp[1]) card2=ui.card("Vorlagen","",wt[0]||wp[0]);
  else { var ts=arr(wt[1]), ps=arr(wp[1]), uc=[]; ps.forEach(function(p){ var c=p.categoryName||"—"; if(uc.indexOf(c)<0) uc.push(c); }); uc.sort();
    var fp=S.xcat==="all"?ps:ps.filter(function(p){ return (p.categoryName||"—")===S.xcat; });
    var selN=ps.filter(function(p){ return S.xsel[p.id]; }).length, allSel=fp.length>0&&fp.every(function(p){ return S.xsel[p.id]; });
    var left='<div class="kdd-col"><div class="kdd-sh"><b>Extras-Vorlagen</b><button type="button" class="btn primary sm" data-act="kddx:tnew">'+F.svg("plus")+'Neue Vorlage</button></div>'+
      (!ts.length?F.nk.empty("tag","Noch keine Vorlagen","Erstelle deine erste – z. B. „Pizza-Toppings“."):ts.map(function(t,ti){ var ex=arr(t.extras);
        return '<div class="kdd-tpl"><div class="kdd-tpl-h"><div><b>'+esc(t.name)+'</b><span class="muted">'+ex.length+' Extras</span></div><span class="kdx-row"><button type="button" class="btn icon sm" title="Bearbeiten" data-act="kddx:tedit:'+ti+'">'+F.svg("edit")+'</button><button type="button" class="btn icon sm danger" title="Vorlage löschen" data-act="kddx:tdel:'+ti+'">'+F.svg("trash")+'</button></span></div>'+
          '<div class="kdd-chips">'+ex.map(function(e){ return '<span class="kdd-chip">'+esc(e.name)+' <b>+'+eur(e.price)+'</b></span>'; }).join("")+'</div>'+
          '<button type="button" class="btn '+(selN?'primary':'')+' kdd-full" data-act="kddx:tapply:'+ti+'"'+(!selN||S.xbusy?' disabled':'')+'>'+(S.xbusy==="t"+ti?"Wird angewendet …":!selN?"Erst rechts Produkte auswählen":"Auf "+selN+" Produkt(e) anwenden")+'</button></div>'; }).join(""))+'</div>';
    var right='<div class="kdd-col"><div class="kdd-sh"><b>Produkte auswählen <span class="muted">('+selN+' gewählt)</span></b><button type="button" class="btn sm" data-act="kddx:selall">'+(allSel?"Alle ab":"Alle wählen")+'</button></div>'+
      '<select class="f" id="kddXcat" aria-label="Kategorie"><option value="all">Alle Kategorien ('+ps.length+')</option>'+uc.map(function(c){ return '<option value="'+esc(c)+'"'+(S.xcat===c?' selected':'')+'>'+esc(c)+' ('+ps.filter(function(p){ return (p.categoryName||"—")===c; }).length+')</option>'; }).join("")+'</select>'+
      '<label class="kdx-check"><input type="checkbox" id="kddXadd"'+(S.xadd?' checked':'')+'><span>Zu bestehenden Extras hinzufügen<em>Ohne Haken ersetzt die Vorlage die vorhandenen Extras der gewählten Produkte.</em></span></label>'+
      '<button type="button" class="btn danger kdd-full" data-act="kddx:clear"'+(!selN||S.xbusy?' disabled':'')+'>'+F.svg("trash")+'Extras von '+selN+' Produkt(en) entfernen</button>'+
      '<div class="kdd-pick">'+(fp.length?fp.map(function(p){ var on=!!S.xsel[p.id]; return '<label class="kdd-pi'+(on?' on':'')+'"><input type="checkbox" data-kddx-p="'+p.id+'"'+(on?' checked':'')+'><span>'+esc(p.name)+'</span>'+(p.categoryName?'<em>'+esc(p.categoryName)+'</em>':'')+'</label>'; }).join(""):'<p class="muted">Keine Produkte.</p>')+'</div></div>';
    card2=ui.card("Vorlagen auf Produkte anwenden","",'<div class="kdd-2col">'+left+right+'</div>',{sub:"Extras-Pakete einmal anlegen und auf viele Produkte verteilen"}); }
  return card1+card2;
}
function tplModal(){
  var t=S.tpl; if(!t) return;
  var body=ui.fld("Vorlagen-Name","tname",t.name,{ph:"z. B. Pizza-Toppings",auto:!t.name})+
    '<div class="kdd-sh"><b>Extras ('+t.extras.length+')</b></div>'+
    (t.extras.length?'<div class="kdd-chips">'+t.extras.map(function(e,i){ return '<span class="kdd-chip">'+esc(e.name)+' <b>+'+eur(e.price)+'</b><button type="button" data-act="kddx:tex-del:'+i+'" aria-label="Entfernen">×</button></span>'; }).join("")+'</div>':'<p class="muted">Noch keine Extras – unten hinzufügen.</p>')+
    '<div class="kdd-add"><input class="f" name="xn" data-kdd-ns="kddx" placeholder="Extra-Name" value=""><input class="f num" name="xp" data-kdd-ns="kddx" type="number" step="0.50" min="0" value="0.50" aria-label="Preis"><button type="button" class="btn" data-act="kddx:tex-add">'+F.svg("plus")+'Hinzufügen</button></div>'+
    (t.orig&&t.orig!==t.name?'<p class="muted">Hinweis: Mit neuem Namen wird eine neue Vorlage gespeichert; die alte bleibt bestehen.</p>':'');
  scrollKeep(function(){ ui.formModal(t.orig?"Vorlage bearbeiten":"Neue Vorlage",body,"kddTpl",{ok:"Vorlage speichern"}); });
  var f=document.querySelector('#modalHost form[data-form="kddTpl"]'); if(f&&t.name&&f.elements.xn) f.elements.xn.focus();
}
function tplSync(){ var f=document.querySelector('#modalHost form[data-form="kddTpl"]'); if(f&&S.tpl) S.tpl.name=ui.fv(f,"tname"); return f; }
F.action("kddx",function(arg){
  var r=cur(); if(!r) return; var sl=r.slug, s=String(arg), i=s.indexOf(":"), cmd=i<0?s:s.slice(0,i), x=i<0?"":s.slice(i+1);
  var ts=arr((KD.cache[kT(sl)]||{}).data), ps=arr((KD.cache[kP(sl)]||{}).data), sel=ps.filter(function(p){ return S.xsel[p.id]; }).map(function(p){ return p.id; });
  var gs=arr((KD.cache[kG(sl)]||{}).data), g=gs.find(function(y){ return y.name===x; });
  switch(cmd){
    case "gedit": S.gEdit=x; F.render(); return;
    case "gcancel": S.gEdit=""; F.render(); return;
    case "gsold": if(!g) return; S.xbusy=g.name; var so=!g.soldOut; g.soldOut=so; F.render();
      call("admin/extras-groups","PATCH",{slug:sl,name:g.name,soldOut:so}).then(function(){ S.xbusy=""; F.toast("„"+g.name+"“ "+(so?"ausverkauft":"wieder verfügbar")); F.render(); },function(e){ S.xbusy=""; g.soldOut=!so; F.render(); catchMsg(e); }); return;
    case "gdel": if(!g) return; F.confirm("Extra „"+g.name+"“ von allen "+n(g.productCount)+" Gerichten entfernen?","Entfernen",function(){
      call("admin/extras-groups","DELETE",{slug:sl,name:g.name}).then(function(){ F.toast("Entfernt"); KD.drop(kG(sl)); F.render(); },catchMsg); },true); return;
    case "tnew": S.tpl={orig:"",name:"",extras:[]}; tplModal(); return;
    case "tedit": var t=ts[+x]; if(!t) return; S.tpl={orig:t.name,name:t.name,extras:arr(t.extras).map(function(e){ return {name:e.name,price:n(e.price)}; })}; tplModal(); return;
    case "tdel": var t2=ts[+x]; if(!t2) return; F.confirm("Vorlage „"+t2.name+"“ löschen? Die Extras an den Produkten bleiben.","Löschen",function(){
      call(pT(sl),"DELETE",{name:t2.name}).then(function(){ F.toast("Vorlage gelöscht"); KD.drop(kT(sl)); F.render(); },catchMsg); },true); return;
    case "tex-add": var f=tplSync(); if(!f) return; var nm=ui.fv(f,"xn"); if(!nm) return F.toast("Bitte einen Namen eingeben",true); S.tpl.extras.push({name:nm,price:n(String(ui.fv(f,"xp")).replace(",","."))||0}); tplModal(); return;
    case "tex-del": tplSync(); S.tpl.extras.splice(+x,1); tplModal(); return;
    case "tapply": var t3=ts[+x]; if(!t3) return; if(!sel.length) return F.toast("Bitte zuerst Produkte auswählen",true); S.xbusy="t"+x; F.render();
      call(pT(sl),"POST",{action:"apply",productIds:sel,extras:t3.extras,replace:!S.xadd}).then(function(d){ S.xbusy=""; S.xsel={}; F.toast((d&&d.count!=null?d.count:"")+" Extras auf "+sel.length+" Produkt(e) angewendet"); KD.drop(kG(sl)); F.render(); },function(e){ S.xbusy=""; F.render(); catchMsg(e); }); return;
    case "clear": if(!sel.length) return F.toast("Bitte zuerst Produkte auswählen",true);
      F.confirm("Alle Extras von "+sel.length+" Produkt(en) entfernen? Die Vorlagen bleiben erhalten.","Entfernen",function(){ S.xbusy="clear"; F.render();
        call(pT(sl),"POST",{action:"clear",productIds:sel}).then(function(d){ S.xbusy=""; S.xsel={}; F.toast(((d&&d.count)||0)+" Extras von "+sel.length+" Produkt(en) entfernt"); KD.drop(kG(sl)); F.render(); },function(e){ S.xbusy=""; F.render(); catchMsg(e); }); },true); return;
    case "selall": var fp=S.xcat==="all"?ps:ps.filter(function(p){ return (p.categoryName||"—")===S.xcat; }), all=fp.length>0&&fp.every(function(p){ return S.xsel[p.id]; });
      fp.forEach(function(p){ S.xsel[p.id]=!all; }); F.render(); return;
  }
});
F.listen("change","[data-kddx-p]",function(el){ S.xsel[el.getAttribute("data-kddx-p")]=el.checked; F.render(); });
F.listen("change","#kddXcat",function(el){ S.xcat=el.value; F.render(); });
F.listen("change","#kddXadd",function(el){ S.xadd=el.checked; });
F.listen("keydown",'[data-kdd-ns="kddx"]',function(el,e){ if(e.key==="Enter"){ e.preventDefault(); F.actions.kddx("tex-add"); } });
F.form("kddTpl",function(f){ var r=cur(); if(!r||!S.tpl) return; var sl=r.slug; tplSync(); var t=S.tpl, pend=ui.fv(f,"xn");
  if(pend) t.extras.push({name:pend,price:n(String(ui.fv(f,"xp")).replace(",","."))||0});
  if(!String(t.name).trim()) return F.toast("Vorlagen-Name fehlt",true); if(!t.extras.length) return F.toast("Mindestens ein Extra hinzufügen",true);
  call(pT(sl),"POST",{action:"save",name:String(t.name).trim(),extras:t.extras}).then(function(){ S.tpl=null; F.closeModal(); F.toast("Vorlage gespeichert"); KD.drop(kT(sl)); F.render(); },catchMsg); });
F.form("kddGsave",function(f){ var r=cur(); if(!r) return; var sl=r.slug, old=S.gEdit, nm=ui.fv(f,"name"), pr=ui.fv(f,"price"), g=arr((KD.cache[kG(sl)]||{}).data).find(function(y){ return y.name===old; });
  if(!nm) return F.toast("Name fehlt",true); S.xbusy=old; F.render();
  call("admin/extras-groups","PATCH",{slug:sl,name:old,newName:nm,price:pr===""?undefined:n(String(pr).replace(",","."))}).then(function(){ S.xbusy=""; S.gEdit=""; F.toast("Gespeichert – gilt für alle "+(g?n(g.productCount):"")+" Gerichte"); KD.drop(kG(sl)); F.render(); },function(e){ S.xbusy=""; F.render(); catchMsg(e); }); });
KD.tab({id:"b-extras",scope:"betrieb",label:"Extras",hint:"Extras, Vorlagen, Verfügbarkeit",icon:"plus",order:111,render:vExtras});

/* =====================================================================
   Menüs (Fixpreis-Kombis aus bestehenden Produkten)
   ===================================================================== */
function vMenus(ctx){
  var sl=ctx.r.slug; slugCheck(sl);
  var w=ui.wait(KD.get(kM(sl),pM(sl)),kM(sl)); if(!w[1]) return w[0];
  var menus=arr(w[1].menus), prods=arr(w[1].products), gs=[];
  prods.forEach(function(p){ var g=gs.find(function(x){ return x.cat===p.categoryName; }); if(!g){ g={cat:p.categoryName,items:[]}; gs.push(g); } g.items.push(p); });
  var selN=prods.filter(function(p){ return S.msel[p.id]; }).length;
  var list1=!menus.length?F.nk.empty("tag","Noch keine Menüs","Sobald ein Menü existiert, erscheint es auf der Restaurantseite ganz oben als Kategorie „Menüs“."):
    '<div class="kdd-xg">'+menus.map(function(m){ return '<div class="kdd-xrow"><div class="kdd-mi"><b>'+esc(m.name)+'</b>'+(m.description?'<span class="muted">'+esc(m.description)+'</span>':'')+'</div><span class="kdd-xp">'+eur(m.basePrice)+'</span>'+
      '<button type="button" class="btn sm danger" data-act="kddm:del:'+m.id+'">'+F.svg("trash")+'Löschen</button></div>'; }).join("")+'</div>';
  var form='<form data-form="kddMenu" class="kdd-mform"><div class="kdd-mrow">'+ui.fld("Menüname","name",S.mname||"",{ph:"z. B. Mittagsmenü"})+ui.fld("Menüpreis (€)","price",S.mprice||"",{ph:"z. B. 14.90"})+'</div>'+
    '<div class="kdd-sh"><b>Produkte im Menü <span class="muted" id="kddMcnt">('+selN+' gewählt)</span></b></div>'+
    '<div class="kdd-pick tall">'+(!prods.length?'<p class="muted">Noch keine Produkte vorhanden.</p>':gs.map(function(g){ return '<p class="kdd-pc">'+esc(g.cat||"—")+'</p>'+g.items.map(function(p){ var on=!!S.msel[p.id];
      return '<label class="kdd-pi'+(on?' on':'')+'"><input type="checkbox" data-kddm-p="'+p.id+'"'+(on?' checked':'')+'><span>'+esc(p.name)+'</span><em>'+eur(p.basePrice)+'</em></label>'; }).join(""); }).join(""))+'</div>'+
    '<div class="kdx-row"><button class="btn primary">'+F.svg("check")+'Menü speichern</button></div></form>';
  return ui.card("Menüs","",'<p class="muted kdd-note">Stelle aus bestehenden Produkten ein Menü mit Fixpreis zusammen. Es erscheint auf der Restaurantseite ganz oben als Kategorie „Menüs“.</p>'+list1,{sub:menus.length+" Menü"+(menus.length===1?"":"s")})+
    ui.card("Neues Menü","",form);
}
F.action("kddm",function(arg){ var r=cur(); if(!r) return; var sl=r.slug, a=String(arg).split(":");
  if(a[0]==="del"){ var m=arr(((KD.cache[kM(sl)]||{}).data||{}).menus).find(function(y){ return y.id===a[1]; });
    F.confirm("Menü „"+(m?m.name:"")+"“ löschen?","Löschen",function(){ call(pM(sl)+"&id="+enc(a[1]),"DELETE").then(function(){ F.toast("Menü gelöscht"); KD.drop(kM(sl)); F.render(); },catchMsg); },true); } });
F.listen("change","[data-kddm-p]",function(el){ S.msel[el.getAttribute("data-kddm-p")]=el.checked; var l=el.closest(".kdd-pi"); if(l) l.classList.toggle("on",el.checked);
  var r=cur(), c=document.getElementById("kddMcnt"); if(r&&c){ var ps=arr(((KD.cache[kM(r.slug)]||{}).data||{}).products); c.textContent="("+ps.filter(function(p){ return S.msel[p.id]; }).length+" gewählt)"; } });
F.listen("input",'form[data-form="kddMenu"] input[name="name"],form[data-form="kddMenu"] input[name="price"]',function(el){ if(el.name==="name") S.mname=el.value; else S.mprice=el.value; });
F.form("kddMenu",function(f){ var r=cur(); if(!r) return; var sl=r.slug, ps=arr(((KD.cache[kM(sl)]||{}).data||{}).products), names=ps.filter(function(p){ return S.msel[p.id]; }).map(function(p){ return p.name; });
  var nm=ui.fv(f,"name"), pr=parseFloat(String(ui.fv(f,"price")).replace(",","."));
  if(!nm) return F.toast("Bitte einen Menünamen eingeben",true); if(!(pr>0)) return F.toast("Bitte einen gültigen Menüpreis eingeben",true); if(!names.length) return F.toast("Bitte mindestens ein Produkt auswählen",true);
  call(pM(sl),"POST",{name:nm,price:pr,productNames:names}).then(function(d){ if(d&&d.ok===false) return fail(d); S.mname=""; S.mprice=""; S.msel={}; F.toast("Menü „"+nm+"“ gespeichert"); KD.drop(kM(sl)); F.render(); },catchMsg); });
KD.tab({id:"b-menus",scope:"betrieb",label:"Menüs",hint:"Fixpreis-Kombis",icon:"tag",order:112,restOnly:true,render:vMenus});

/* ---------- Aussehen ---------- */
F.css(
  '.kdd-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.kdd-bar+.kdd-bar{margin-top:10px}.kdd-sp{flex:1}.kdd-sel{width:auto;min-width:160px}'+
  '.btn.kdd-on{border-color:var(--ok,#16a34a);color:var(--ok,#16a34a)}.btn.sm{padding:5px 10px;font-size:12.5px}.btn.icon.sm{padding:5px 7px}'+
  '.kdd-bulk{margin-top:12px;padding:14px;border:1.5px solid var(--ok,#16a34a);border-radius:14px;background:var(--sunk)}.kdd-bulk p{margin:2px 0 10px}.kdd-bv{width:110px}'+
  '.kdd-list{display:grid;gap:12px}.kdd-grp{display:grid;gap:6px}'+
  '.kdd-gh{display:flex;align-items:center;gap:10px;padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--panel);cursor:pointer;user-select:none}.kdd-gh.static{cursor:default}'+
  '.kdd-gh b{font-size:14.5px}.kdd-chev svg{width:14px;height:14px;transition:transform .15s;color:var(--glow)}.kdd-chev.on svg{transform:rotate(90deg)}'+
  '.kdd-cnt{font-size:11.5px;font-weight:700;color:var(--ink-3);background:var(--sunk);border-radius:99px;padding:2px 9px}.kdd-mv{margin-left:auto;display:flex;gap:4px}'+
  '.kdd-type{font-size:11px;font-weight:700;border-radius:99px;padding:2px 9px}.kdd-type.food{color:#16a34a;background:rgba(22,163,74,.14)}.kdd-type.drink{color:#2563eb;background:rgba(37,99,235,.14)}'+
  '.kdd-rows{display:grid;gap:6px;padding-left:6px}'+
  '.kdd-row{display:flex;align-items:center;gap:12px;padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}.kdd-row.off{opacity:.6}'+
  '.kdd-row.sel-mode{cursor:pointer}.kdd-row.sel{border:2px solid var(--ok,#16a34a)}.kdd-row input[type=checkbox]{width:18px;height:18px;flex:none;accent-color:var(--ok,#16a34a);pointer-events:none}'+
  '.kdd-ri{flex:1;min-width:0;display:grid;gap:2px;cursor:pointer}.kdd-row.sel-mode .kdd-ri{cursor:inherit}.kdd-rn{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.kdd-rn b{font-size:14.5px}'+
  '.kdd-rd{font-size:12.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}'+
  '.kdd-alg{font-size:11.5px;font-weight:700;color:var(--glow);cursor:help}.kdd-emo{font-size:13px;white-space:nowrap}.kdd-gf{font-size:9px;font-weight:800;color:#16a34a;border:1px solid #16a34a;border-radius:4px;padding:0 3px;margin-left:2px}'+
  '.kdd-off{font-size:11px;font-weight:700;color:var(--bad,#dc2626);background:rgba(220,38,38,.12);border-radius:99px;padding:1px 8px}.kdd-stk{font-size:11px;font-weight:700;color:var(--ink-3);border:1px solid var(--line);border-radius:99px;padding:1px 7px}.kdd-stk.zero{color:var(--bad,#dc2626);border-color:var(--bad,#dc2626)}'+
  '.kdd-rp{display:flex;align-items:center;gap:10px;flex:none}.kdd-rp s{color:var(--ink-3);font-size:13px}.kdd-new{color:var(--ok,#16a34a);font-size:15px}'+
  '.kdd-price{display:flex;align-items:center;gap:4px;font-weight:700}.kdd-price input{width:86px;text-align:right;font-weight:700;padding:6px 8px}'+
  '.kdd-tg{display:inline-flex;align-items:center;gap:7px;border:0;background:none;color:var(--ink-3);font:700 11.5px var(--f-body,inherit);cursor:pointer;padding:4px}'+
  '.kdd-tg i{width:38px;height:22px;border-radius:99px;background:var(--line);position:relative;transition:background .18s;flex:none}.kdd-tg i:after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .18s;box-shadow:0 1px 2px rgba(0,0,0,.3)}'+
  '.kdd-tg.on{color:var(--ok,#16a34a)}.kdd-tg.on i{background:var(--ok,#16a34a)}.kdd-tg.on i:after{transform:translateX(16px)}.kdd-tg span{min-width:40px;text-align:left}'+
  '.kdd-cats{display:grid;gap:6px;margin-top:6px}.kdd-cat{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}.kdd-cat b{flex:1;min-width:120px}.kdd-ctype{width:auto;padding:5px 8px}'+
  '.kdd-tags{padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--sunk);display:grid;gap:8px}.kdd-th{display:flex;justify-content:space-between;align-items:center;gap:8px}.kdd-th b{font-size:13px}'+
  '.kdd-pills{display:flex;flex-wrap:wrap;gap:6px}.kdd-pill{font:600 12px var(--f-body,inherit);padding:5px 10px;border-radius:99px;border:1px solid var(--line);background:var(--panel);color:var(--ink-2,inherit);cursor:pointer}'+
  '.kdd-pill.alg{border-radius:8px;font-size:11.5px;padding:4px 8px}.kdd-pill.prop.on{background:var(--ok,#16a34a);border-color:var(--ok,#16a34a);color:#fff}.kdd-pill.alg.on{background:var(--glow);border-color:var(--glow);color:var(--on-glow)}'+
  '.kdd-box{border:1px solid var(--line);border-radius:12px;padding:10px 14px 14px;margin:0;display:grid;gap:8px;min-width:0}.kdd-box legend{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3);padding:0 6px}.kdd-box p{margin:0}'+
  '.kdd-sh{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.kdd-sh b{font-size:13.5px}'+
  '.kdd-step{display:grid;grid-template-columns:1fr 1fr auto auto;gap:8px;align-items:center}.kdd-sp-price{color:var(--glow);white-space:nowrap;font-size:13px}.kdd-piece{border-top:1px solid var(--line);padding-top:10px;display:grid;gap:8px}'+
  '.kdd-og{border:1px solid var(--line);border-radius:10px;padding:10px;display:grid;gap:6px;background:var(--sunk)}.kdd-ogh{display:flex;gap:8px;align-items:center}.kdd-ogh .f{flex:1}.kdd-ogh .kdx-check{margin:0;white-space:nowrap}'+
  '.kdd-opt{display:grid;grid-template-columns:1fr 110px auto;gap:8px;align-items:center}'+
  '.kdd-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.kdd-chip{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;padding:4px 6px 4px 10px;border-radius:99px;background:var(--sunk);border:1px solid var(--line)}.kdd-chip b{color:var(--glow);font-weight:700}'+
  '.kdd-chip button{border:0;background:none;color:var(--bad,#dc2626);font-size:16px;line-height:1;cursor:pointer;padding:0 4px}'+
  '.kdd-add{display:grid;grid-template-columns:2fr 100px auto;gap:6px}.kdd-pre{font-size:11.5px;white-space:pre-wrap;word-break:break-word;background:var(--sunk);border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin:0}'+
  '.kdd-note{margin:0 0 12px}'+
  '.kdd-shop{border:1px solid var(--line);border-radius:14px;padding:10px 14px;background:var(--panel);display:grid;gap:6px}.kdd-shop.off{opacity:.62}.kdd-shop:hover{border-color:var(--glow)}'+
  '.kdd-shop-t{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap}.kdd-shop-n{flex:1 1 220px;min-width:0;display:grid}.kdd-ghost{border-color:transparent!important;background:transparent!important;padding:4px 6px}.kdd-ghost.b{font-weight:700;font-size:15px}.kdd-ghost:focus{border-color:var(--line)!important;background:var(--sunk)!important}'+
  '.kdd-shop-v{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}.kdd-shop-v .fl{font-size:11px}.kdd-shop-v input{width:96px;text-align:right}'+
  '.kdd-avail{border:0;border-radius:99px;padding:9px 14px;font:800 13px var(--f-body,inherit);white-space:nowrap;cursor:pointer;background:rgba(220,38,38,.14);color:var(--bad,#dc2626)}.kdd-avail.ok{background:rgba(22,163,74,.14);color:var(--ok,#16a34a)}.kdd-avail[disabled]{opacity:.5}'+
  '.kdd-shop-u{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12.5px}.kdd-link{display:inline-flex;align-items:center;gap:4px;border:0;background:none;color:var(--glow);font:700 12.5px var(--f-body,inherit);cursor:pointer;padding:2px 0}.kdd-link svg{width:13px;height:13px}'+
  '.kdd-shop-x{padding:12px;border-radius:12px;background:var(--sunk);display:grid;gap:12px}.kdd-shop-x p{margin:0;font-size:12.5px}.kdd-lbl{display:block;font-size:10.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--ink-3);margin-bottom:6px}'+
  '.kdd-ch{border:0;border-radius:99px;padding:7px 13px;font:700 13px var(--f-body,inherit);cursor:pointer;background:var(--panel);color:var(--ink)}.kdd-ch.on{background:var(--glow);color:var(--on-glow)}.kdd-small{width:96px;text-align:right}'+
  '.kdd-xg{display:grid;gap:6px}.kdd-xrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 12px;border:1px solid var(--line);border-radius:12px;background:var(--sunk)}.kdd-xrow.sold{border-color:rgba(220,38,38,.4);background:rgba(220,38,38,.06)}'+
  '.kdd-xrow>b{flex:1 1 150px;font-size:14.5px}.kdd-xp{font-weight:700;color:var(--glow);font-size:13px}.kdd-xrow.edit .f{flex:1 1 160px}.kdd-xrow.edit .num{flex:0 0 150px}.kdd-xrow .kdd-avail{padding:6px 12px;font-size:12.5px}'+
  '.kdd-mi{flex:1 1 200px;display:grid;gap:2px}'+
  '.kdd-2col{display:grid;grid-template-columns:1fr 1fr;gap:16px}.kdd-col{display:grid;gap:10px;align-content:start;min-width:0}.kdd-full{width:100%;justify-content:center}'+
  '.kdd-tpl{border:1px solid var(--line);border-radius:12px;padding:12px;display:grid;gap:8px;background:var(--sunk)}.kdd-tpl-h{display:flex;justify-content:space-between;gap:8px}.kdd-tpl-h div{display:grid}.kdd-tpl-h .muted{font-size:12px}'+
  '.kdd-pick{display:grid;gap:4px;max-height:460px;overflow:auto;padding-right:2px}.kdd-pick.tall{max-height:360px;border:1px solid var(--line);border-radius:12px;padding:8px}'+
  '.kdd-pi{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;border:1.5px solid var(--line);cursor:pointer;font-size:13.5px}.kdd-pi.on{border-color:var(--glow);background:var(--glow-soft)}'+
  '.kdd-pi input{width:16px;height:16px;flex:none;accent-color:var(--glow)}.kdd-pi span{flex:1;min-width:0}.kdd-pi em{font-style:normal;font-size:11.5px;color:var(--ink-3)}.kdd-pc{margin:8px 4px 2px;font-size:11px;font-weight:700;color:var(--glow)}'+
  '.kdd-mform{display:grid;gap:12px}.kdd-mrow{display:grid;grid-template-columns:1fr 160px;gap:10px}'+
  '@media (max-width:760px){.kdd-row{flex-wrap:wrap}.kdd-rp{width:100%;justify-content:flex-end}.kdd-2col,.kdd-mrow{grid-template-columns:1fr}.kdd-step{grid-template-columns:1fr 1fr auto}.kdd-step .kdd-sp-price{display:none}.kdd-add{grid-template-columns:1fr 90px}.kdd-add .btn{grid-column:1/-1}.kdd-opt{grid-template-columns:1fr 90px auto}.kdd-sel{flex:1}}'
);
/* Klapphandy: neue Kategorie in zwei Zeilen (Name, dann Typ + Anlegen); je Kategorie Typ und Tasten in einer Zeile */
F.css('@media (max-width:900px),(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){.modal .kdd-bar[data-form="kddNewCat"]{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}.kdd-bar[data-form="kddNewCat"]>input{grid-column:1/-1}.modal .kdd-cats .btn.sm,.modal .kdd-th .btn.sm{min-height:42px}.modal .kdd-cats .btn.icon.sm{min-width:42px}}');
F.duoCss('.modal .kdd-bar[data-form="kddNewCat"]{grid-template-columns:minmax(0,1fr) 170px auto}.kdd-bar[data-form="kddNewCat"]>input{grid-column:auto}:root .modal .kdd-cat{display:grid;grid-template-columns:minmax(0,1fr) auto 150px repeat(4,auto);align-items:center;gap:8px}');
})();
