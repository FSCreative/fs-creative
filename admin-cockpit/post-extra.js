/* Postfach – Extras: Kontextmenü (Rechtsklick), Tastenkürzel + Hilfe, Wischen am Handy, Drucken,
   „Als To-Do“, „Als Termin“, Beleg aus einem Mail-Anhang (auch über „Beleg erfassen“ in Geld). */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, UI=F.UI;
var M=F.M=F.M||{};

/* ---------- Kontextmenü ---------- */
var ctxEl=null, ctxItems=[];
function ctxHost(){ if(!ctxEl){ ctxEl=document.createElement("div"); ctxEl.className="mctx"; ctxEl.setAttribute("role","menu"); ctxEl.hidden=true; document.body.appendChild(ctxEl);
  ctxEl.addEventListener("click",function(e){ var b=e.target.closest("[data-ci]"); if(!b) return; e.stopPropagation(); var it=ctxItems[+b.getAttribute("data-ci")]; hideCtx(); if(it&&it.act) it.act(); });
  ctxEl.addEventListener("keydown",function(e){ var bs=Array.prototype.slice.call(ctxEl.querySelectorAll("button")), i=bs.indexOf(document.activeElement);
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); var n=bs[(i+(e.key==="ArrowDown"?1:-1)+bs.length)%bs.length]; if(n) n.focus(); }
    else if(e.key==="Escape"||e.key==="Tab"){ e.preventDefault(); e.stopPropagation(); hideCtx(); } });
} return ctxEl; }
function hideCtx(){ if(ctxEl&&!ctxEl.hidden){ ctxEl.hidden=true; ctxEl.innerHTML=""; ctxItems=[]; if(ctxEl._ret&&ctxEl._ret.focus) try{ ctxEl._ret.focus(); }catch(e){} } }
M.ctx=function(x,y,items,title,fest){
  var h=ctxHost(); ctxItems=items; h._ret=document.activeElement; h._fest=!!fest;   /* fest: hängt an einer festen Leiste, Rollen der Seite schließt nicht */
  var withIc=items.some(function(it){ return it&&it.icon; });
  h.innerHTML=(title?'<div class="mctx-t">'+esc(title)+'</div>':'')+items.map(function(it,i){ return it.sep?'<hr>':'<button type="button" role="menuitem" data-ci="'+i+'"'+(it.danger?' class="dg"':'')+'>'+(withIc?'<span class="mci">'+(it.icon&&M.ic?M.ic(it.icon):'')+'</span>':'')+'<span class="mcl">'+esc(it.label)+'</span></button>'; }).join("");
  h.hidden=false;
  var w=h.offsetWidth||200, hh=h.offsetHeight||10;
  h.style.left=Math.max(6,Math.min(x,window.innerWidth-w-6))+"px";
  h.style.top=Math.max(6,Math.min(y,window.innerHeight-hh-6))+"px";
  var f=h.querySelector("button"); if(f) f.focus();
};
document.addEventListener("click",function(e){ if(ctxEl&&!ctxEl.hidden&&!ctxEl.contains(e.target)) hideCtx(); },true);
window.addEventListener("blur",hideCtx);
document.addEventListener("scroll",function(e){ if(ctxEl&&!ctxEl._fest&&!ctxEl.contains(e.target)) hideCtx(); },true);
window.addEventListener("resize",hideCtx);
M.ctxOpen=function(){ return ctxEl&&!ctxEl.hidden; };

/* Eine Regel überall (Rechtsklick wie Tastatur): gehört die Zeile zur Auswahl, gilt die Aktion für die ganze Auswahl, sonst nur für diese Mail */
function rowTargets(id){ var sel=M.selectedIds(); return UI.mpick[id]&&sel.indexOf(id)>-1?sel:[id]; }
function rowMenu(m,x,y){
  var id=m.id, tr=M.isTrashed(m), sp=M.isSpam(m), tg=rowTargets(id), many=tg.length>1, ms=tg.map(M.find).filter(Boolean);
  var anyUnread=ms.some(function(z){ return !z.read; }), allStar=ms.length&&ms.every(function(z){ return z.starred; }), sfx=many?" ("+tg.length+")":"";
  /* Kunde zur Mail (post.js): Kundenakte bzw. „Als Lead übernehmen“, „Zahlungseingang erfassen …“ nur bei offenen Rechnungen */
  var ci=!tr&&!m.local&&M.custItems?M.custItems(m):{};
  var items=[
    {label:"Öffnen",act:function(){ M.open(id,{fromOutside:F.current!=="post"}); }},
    {label:(anyUnread?"Als gelesen markieren":"Als ungelesen markieren")+sfx,act:function(){ M.readIds(tg,anyUnread); }},
    {label:(allStar?"★ Markierung entfernen":"☆ Markieren")+sfx,act:function(){ M.starIds(tg); }},
    {sep:true},
    {label:"Antworten",act:function(){ M.reply(m,"reply"); }},
    {label:"Allen antworten",act:function(){ M.reply(m,"all"); }},
    {label:"Weiterleiten",act:function(){ M.reply(m,"fwd"); }},
    {sep:true},
    ci.cust?{label:ci.cust.label,act:ci.cust.act}:{hide:true},
    {label:"Als Aufgabe",act:function(){ M.todoFromMail(m); }},
    {label:"Rechnung erstellen",act:function(){ if(F.invoiceFromMail) F.invoiceFromMail(m,""); }},
    {label:"Angebot erstellen",act:function(){ if(F.invoiceFromMail) F.invoiceFromMail(m,"offer"); }},
    ci.pay?{label:ci.pay.label,act:ci.pay.act}:{hide:true},
    {label:"Überweisung anlegen",act:function(){ if(F.payFromMail) F.payFromMail(m,null); }},
    {label:"Als Termin",act:function(){ M.eventFromMail(m); }},
    {sep:true},
    {label:"Archivieren"+sfx,act:function(){ M.archive(tg); },hide:tr||!(M.canArchive&&M.canArchive(m))},
    {label:"Verschieben …"+sfx,act:function(){ M.showMoveMenu(x,y,tg); }},
    {label:(sp?"Kein Spam":"Als Spam")+sfx,act:function(){ if(sp) M.moveMessages(tg,"INBOX","move"); else M.moveMessages(tg,null,"spam"); },hide:tr},
    {label:UI.mpick[id]?"Abwählen":"Auswählen",act:function(){ M.togglePick(id); }},
    tr?{label:"Wiederherstellen"+sfx,act:function(){ M.restore(tg); }}:{hide:true},
    {label:(tr?"Endgültig löschen":"In den Papierkorb")+sfx,danger:true,act:function(){ if(tr) M.purge(tg); else M.trash(tg); }}
  ];
  /* Absender: alle auswählen / verschieben / löschen, Regel daraus */
  var si=!tr&&M.senderItems?M.senderItems(m):[]; if(si.length){ items.push({sep:true}); si.forEach(function(it){ items.push(it); }); }
  items=items.filter(function(it){ return !it.hide; });
  if(m.local) items=items.filter(function(it){ return /Öffnen|Antworten|Weiterleiten|To-Do|Termin/.test(it.label||""); });
  M.ctx(x,y,items);
}
F.listen("contextmenu",".mrow2",function(el,e){ var id=el.getAttribute("data-mid"), m=M.find(id); if(!m) return; e.preventDefault(); rowMenu(m,e.clientX,e.clientY); });
/* Tastatur-Alternative zum Rechtsklick: Kontextmenü-Taste oder Umschalt+F10 auf einer Zeile */
F.listen("keydown",".mrow2",function(el,e){ if(e.target!==el) return; if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){ var m=M.find(el.getAttribute("data-mid")); if(!m) return; e.preventDefault(); var r=el.getBoundingClientRect(); rowMenu(m,r.left+40,r.top+r.height/2); } });

/* ---------- Tastenkürzel ---------- */
var KEYS=[["Nächste / vorherige Mail",["J","K"],["↓","↑"]],["Auswahl nach unten / oben erweitern",["⇧","J"],["⇧","K"]],["Auswählen (Zeile)",["X"]],["Alle auswählen",["⌘","A"]],["Auswahl aufheben / schließen",["Esc"]],
  ["Neue Mail",["C"]],["Antworten",["R"]],["Allen antworten",["A"]],["Weiterleiten",["F"]],["Archivieren",["E"]],["Verschieben",["V"]],["Löschen (im Papierkorb: endgültig)",["#"],["Entf"]],["Als Spam",["!"]],
  ["Markieren (Stern)",["S"]],["Gelesen / ungelesen",["U"]],["Als gelesen / ungelesen",["⇧","I"],["⇧","U"]],["Rückgängig",["Z"]],["Als Aufgabe",["T"]],
  ["Zum Posteingang",["G","I"]],["Zu Gesendet",["G","S"]],["Zum Papierkorb",["G","T"]],["Suchen",["/"]],["Diese Hilfe",["?"]],["Senden (im Editor)",["⌘","↵"]],["Entwurf speichern (im Editor)",["⌘","S"]],["Kontextmenü auf einer Zeile",["⇧","F10"]]];
M.showKeys=function(){
  F.modal('<div class="row-between"><h2 style="font-size:19px">Tastenkürzel im Postfach</h2>'+F.btnClose()+'</div><div class="mkeys">'+KEYS.map(function(k){ return '<div><span>'+esc(k[0])+'</span><span>'+k[1].map(function(x){ return '<span class="kbd">'+esc(x)+'</span>'; }).join(" ")+(k[2]?' <span class="muted">oder</span> '+k[2].map(function(x){ return '<span class="kbd">'+esc(x)+'</span>'; }).join(" "):'')+'</span></div>'; }).join("")+'</div><div class="foot"><span class="muted">Aktionen gelten für die Auswahl, sonst für die offene bzw. markierte Mail. Rechtsklick auf eine Mail öffnet weitere Aktionen. Am Handy: wischen (anpassbar unter „Wischgesten“), lange drücken zeigt Aktionen.</span><button type="button" class="btn primary" data-closemodal>Alles klar</button></div>',"narrow");
};
F.action("mkeys",M.showKeys);
/* Ziel einer Taste: Auswahl, sonst offene Mail, sonst Zeile mit Fokus bzw. Tastatur-Markierung */
function focusRowId(){ var a=document.activeElement, r=a&&a.closest&&a.closest(".mrow2"); if(r) return r.getAttribute("data-mid"); return UI.mcur&&M.find(UI.mcur)?UI.mcur:null; }
function keyTargets(){ var sel=M.selectedIds(); if(sel.length) return sel; var id=UI.msel&&M.find(UI.msel)?UI.msel:focusRowId(); return id&&M.find(id)&&!/^(dr_|ob_)/.test(id)?[id]:[]; }
function keyMoveAnchor(){ var b=document.querySelector('.rb[data-act="mx:move"]'); return b&&b.offsetWidth?b:null; }
var gKey=0;
document.addEventListener("keydown",function(e){
  if(F.current!=="post"||!F.D) return;
  if(M.composeOpen&&M.composeOpen()) return;
  if(M.mvOpen&&M.mvOpen()) return;   /* Verschieben-Menü offen: es bedient die Tasten selbst */
  if(M.ctxOpen()){ if(e.key==="Escape"){ e.preventDefault(); hideCtx(); } return; }
  if(F.modalOpen()) { if(e.key==="?"&&document.querySelector("#modalHost .mkeys")){ e.preventDefault(); F.closeModal(); } return; }
  if(document.getElementById("drawer").classList.contains("on")) return;
  var t=e.target;
  if(t&&t.id==="mqr"&&(e.metaKey||e.ctrlKey)&&e.key==="Enter"){ e.preventDefault(); M.quickReply(M.cur()); return; }
  if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))){ if(e.key==="Escape"&&t.id!=="msearch") t.blur(); return; }
  var k=e.key;
  if((e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&(k==="a"||k==="A")){ e.preventDefault(); if(M.selectAll) M.selectAll(); return; }
  if(e.metaKey||e.ctrlKey||e.altKey) return;
  var m=M.cur(), list=M.viewIds(), i=list.indexOf(UI.msel);
  if(i<0&&UI.mcur) i=list.indexOf(UI.mcur);
  /* g i / g s / g t: Ordner wechseln */
  if(gKey&&Date.now()-gKey<1500){ gKey=0; var to={i:"inbox",s:"sent",t:"trash"}[String(k).toLowerCase()]; if(to){ e.preventDefault(); F.actions.mfolder(to); return; } }
  gKey=0;
  if(k==="g"){ gKey=Date.now(); return; }
  function go(d){ if(!list.length) return; var n=i<0?0:Math.max(0,Math.min(list.length-1,i+d)), id=list[n]; if(id.indexOf("dr_")===0||id.indexOf("ob_")===0){ UI.msel=id; UI.mscrollTo=id; F.render(); return; } M.open(id); }
  /* ⇧J / ⇧K: Auswahl erweitern, ohne zu öffnen */
  function ext(d){ if(!list.length) return; var cur=i<0?-1:i, n=Math.max(0,Math.min(list.length-1,cur+d)); if(cur>-1&&!/^(dr_|ob_)/.test(list[cur])) UI.mpick[list[cur]]=true; var id=list[n]; if(!/^(dr_|ob_)/.test(id)) UI.mpick[id]=true; UI.mcur=id; UI.mlast=id; UI.msel=null; UI.mscrollTo=id; F.render(); }
  var tg=keyTargets(), inTrash=UI.mf==="trash";
  if(k==="J"&&e.shiftKey){ e.preventDefault(); ext(1); }
  else if(k==="K"&&e.shiftKey){ e.preventDefault(); ext(-1); }
  else if(k==="j"||k==="ArrowDown"){ e.preventDefault(); go(1); }
  else if(k==="k"||k==="ArrowUp"){ e.preventDefault(); go(-1); }
  else if(k==="c"){ e.preventDefault(); F.compose({}); }
  else if(k==="/"){ e.preventDefault(); var s=document.getElementById("msearch"); if(s){ s.focus(); s.select(); } }
  else if(k==="?"){ e.preventDefault(); M.showKeys(); }
  else if(k==="Escape"){ if(M.selectedIds().length||Object.keys(UI.mpick).length){ UI.mpick={}; UI.mcur=null; F.render(); } else if(UI.msel){ UI.msel=null; F.render(); } else if(UI.mcur){ UI.mcur=null; F.render(); } }
  else if(k==="Enter"&&UI.msel&&UI.msel.indexOf("dr_")===0){ e.preventDefault(); M.openDraft(UI.msel.slice(3)); }
  else if(k==="Enter"&&!UI.msel&&UI.mcur){ e.preventDefault(); M.open(UI.mcur); }
  else if(k==="z"||k==="Z"){ e.preventDefault(); if(M.undoLast) M.undoLast(); }
  else if(k==="x"){ e.preventDefault(); var fid=focusRowId()||UI.msel; if(fid&&M.find(fid)) M.togglePick(fid); }
  else if(k==="#"||k==="Delete"||k==="Backspace"){ if(!tg.length) return; e.preventDefault(); if(inTrash||tg.every(function(id){ return M.isTrashed(M.find(id)); })) M.purge(tg); else M.trash(tg); }
  else if(k==="e"){ if(!tg.length) return; e.preventDefault(); if(!inTrash&&M.archive) M.archive(tg); }
  else if(k==="v"){ if(!tg.length) return; e.preventDefault(); var ab=keyMoveAnchor(), p=M.menuPos(ab); M.showMoveMenu(ab?p[0]:0,ab?p[1]:0,tg,{el:ab}); }
  else if(k==="!"){ if(!tg.length||inTrash) return; e.preventDefault(); var f0=M.find(tg[0]); if(f0&&M.isSpam(f0)) M.moveMessages(tg,"INBOX","move"); else M.moveMessages(tg,null,"spam"); }
  else if(k==="I"&&e.shiftKey){ if(!tg.length) return; e.preventDefault(); M.readIds(tg,true); }
  else if(k==="U"&&e.shiftKey){ if(!tg.length) return; e.preventDefault(); M.readIds(tg,false); }
  else if(k==="u"){ if(!tg.length) return; e.preventDefault(); M.readIds(tg,null); }
  else if(k==="s"){ if(!tg.length) return; e.preventDefault(); M.starIds(tg); }
  else if(!m) return;
  else if(k==="r"){ e.preventDefault(); M.reply(m,"reply"); }
  else if(k==="a"){ e.preventDefault(); M.reply(m,"all"); }
  else if(k==="f"){ e.preventDefault(); M.reply(m,"fwd"); }
  else if(k==="t"){ e.preventDefault(); M.todoFromMail(m); }
});

/* ---------- Handy-Gesten (wie Outlook): wischen links/rechts = einstellbar (Standard: löschen / gelesen), lange drücken = Aktionen
   (bei laufender Auswahl: auswählen); oben herunterziehen = aktualisieren; in der Lese-Ansicht vom linken Rand wischen = zurück ---------- */
var SW=null, TH=0.38;
function mob(){ return window.innerWidth<=900; }
function vib(){ try{ if(navigator.vibrate) navigator.vibrate(8); }catch(e){} }
/* Liste ganz oben? Am Handy scrollt die Seite, aufgeklappt die Liste selbst */
function atTop(ls){ if(mob()) return window.scrollY<=0&&!F.UI.msel; var s=ls.querySelector(".mscroll"); return !s||s.scrollTop<=0; }
function holdRender(){ F._scrollAt=Date.now(); }
/* Wischgesten einstellbar (Wunsch Simon 13.11.2026): je Richtung Löschen, Archivieren, Verschieben oder Gelesen/Ungelesen */
var SWOPT=[["trash","Löschen"],["archive","Archivieren"],["move","Verschieben"],["read","Gelesen / Ungelesen"]];
function swCfg(){ var c=F.ls("fsc_mswipe")||{}, ok=function(v){ return SWOPT.some(function(o){ return o[0]===v; }); }; return {l:ok(c.l)?c.l:"trash",r:ok(c.r)?c.r:"read"}; }
function swLabel(a,m){ var tr=M.isTrashed(m);
  if(a==="read") return [m.read?"Ungelesen":"Gelesen",m.read?"mail":"mailopen"]; if(a==="trash") return tr?["Wiederherstellen","restore"]:["Löschen","trash"];
  if(a==="archive") return ["Archivieren","archive"]; return ["Verschieben","folder"]; }
M.swipeDesc=function(){ var c=swCfg(), n=function(a){ return {trash:"löscht",archive:"archiviert",move:"verschiebt",read:"ändert gelesen/ungelesen"}[a]; }; return "Mail nach links wischen "+n(c.l)+", nach rechts "+n(c.r)+"."; };
F.action("mswipecfg",function(){ var c=swCfg(), sel=function(k){ return '<label class="fl">Nach '+(k==="l"?"links":"rechts")+' wischen<select class="f" data-mswcfg="'+k+'">'+SWOPT.map(function(o){ return '<option value="'+o[0]+'"'+(c[k]===o[0]?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select></label>'; };
  F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">Wischgesten</h2>'+F.btnClose()+'</div><p class="muted" style="margin:0">Was passiert, wenn du eine Mail in der Liste zur Seite wischst. Gespeichert auf diesem Gerät.</p>'+sel("l")+sel("r")+'<div class="foot"><span></span><button type="button" class="btn primary" data-closemodal>Fertig</button></div></div>',"narrow"); });
F.listen("change","[data-mswcfg]",function(el){ var c=swCfg(); c[el.getAttribute("data-mswcfg")]=el.value; F.ls("fsc_mswipe",c); F.toast("Wischgeste gespeichert"); });
function swWrap(row,m){
  var w=document.createElement("div"); w.className="msw";
  var c=swCfg(), L=swLabel(c.l,m), R=swLabel(c.r,m);
  w.innerHTML='<div class="msw-bg r a-'+c.r+'">'+M.ic(R[1])+'<span>'+esc(R[0])+'</span></div><div class="msw-bg l a-'+(c.l==="trash"&&M.isTrashed(m)?"restore":c.l)+'"><span>'+esc(L[0])+'</span>'+M.ic(L[1])+'</div>';
  row.parentNode.insertBefore(w,row); w.appendChild(row); return w;
}
/* Langes Drücken auf eine Zeile: Aktionen als Blatt von unten */
function rowSheet(m,x,y){ var id=m.id, tr=M.isTrashed(m);
  var its=[{label:"Auswählen",icon:"check",act:function(){ M.togglePick(id); }},
    {label:"Verschieben …",icon:"folder",act:function(){ M.showMoveMenu(x,y,[id]); }}];
  if(!tr&&M.canArchive&&M.canArchive(m)) its.push({label:"Archivieren",icon:"archive",act:function(){ M.archive([id]); }});
  its.push(tr?{label:"Wiederherstellen",icon:"restore",act:function(){ M.restore([id]); }}:{label:"Löschen",icon:"trash",danger:true,act:function(){ M.trash([id]); }},
    {label:m.read?"Als ungelesen markieren":"Als gelesen markieren",icon:m.read?"mail":"mailopen",act:function(){ M.setRead([m],!m.read); }});
  if(!tr&&M.selectSender&&!M.isSent(m)&&m.from) its.push({sep:true},{label:"Alle vom Absender auswählen",icon:"check",act:function(){ M.selectSender(m); }});
  M.ctx(x,y,its,(m.fromName||m.from||m.subject||"Mail").slice(0,60)); }
function swUnwrap(s){ if(!s.wrap||!s.wrap.parentNode) return; s.wrap.parentNode.insertBefore(s.row,s.wrap); s.wrap.remove(); s.wrap=null; }
document.addEventListener("touchstart",function(e){
  if(!(mob()||F.duo&&F.duo())||e.touches.length!==1) { SW=null; return; }
  var t=e.touches[0], row=e.target.closest&&e.target.closest(".mrow2");
  var rd=e.target.closest&&e.target.closest(".mread");
  if(rd&&t.clientX<28&&F.UI.msel){ SW={kind:"back",el:rd,x:t.clientX,y:t.clientY,dx:0,lock:null}; return; }
  if(!row){ var ls=e.target.closest&&e.target.closest(".mlistp"); SW=ls&&atTop(ls)?{kind:"ptr",x:t.clientX,y:t.clientY,dy:0,lock:null}:null; return; }
  if(e.target.closest(".star")){ SW=null; return; }
  var id=row.getAttribute("data-mid"), m=M.find(id);
  SW={kind:"row",row:row,id:id,m:m,x:t.clientX,y:t.clientY,dx:0,lock:null,top:!mob()&&atTop(row.closest(".mlistp")||document),w:row.offsetWidth,t0:Date.now(),go:false};
  if(m&&!m.outbox&&!m.draftLocal) SW.hold=setTimeout(function(){ if(SW&&SW.row===row&&SW.lock===null){ SW.held=true; F._swHeldAt=Date.now(); vib();
    if(M.selectedIds().length||m.local){ F._forceRender=true; M.togglePick(id); } else rowSheet(m,SW.x,SW.y); } },430);
},{passive:true});
document.addEventListener("touchmove",function(e){
  if(!SW) return; var t=e.touches[0], dx=t.clientX-SW.x, dy=t.clientY-SW.y;
  if(SW.lock===null&&(Math.abs(dx)>8||Math.abs(dy)>8)){ SW.lock=Math.abs(dx)>Math.abs(dy)*1.2?"x":"y"; clearTimeout(SW.hold); if(SW.kind==="row"&&SW.lock==="y"&&dy>0&&SW.top) SW.kind="ptr"; }
  if(SW.kind==="ptr"){
    if(SW.lock!=="y"||dy<=0||window.scrollY>0) return; SW.dy=dy; holdRender();
    var p=document.querySelector(".mptr"); if(!p) return; var h=Math.min(70,dy*0.5); p.style.transition="none"; p.style.height=h+"px"; p.classList.toggle("ready",h>=56); return;
  }
  if(SW.kind==="back"){ if(SW.lock!=="x"||dx<0) return; SW.dx=dx; holdRender(); SW.el.style.transition="none"; SW.el.style.transform="translateX("+dx+"px)"; SW.el.style.opacity=String(Math.max(.4,1-dx/600)); return; }
  if(SW.lock!=="x"||!SW.m||SW.m.outbox||SW.m.draftLocal||M.selectedIds().length) return;
  holdRender();
  if(!SW.wrap) SW.wrap=swWrap(SW.row,SW.m);
  SW.dx=dx; var r=SW.row; r.style.transition="none"; r.style.transform="translateX("+dx+"px)";
  var go=Math.abs(dx)>SW.w*TH, bg=SW.wrap.querySelector(dx<0?".msw-bg.l":".msw-bg.r"), other=SW.wrap.querySelector(dx<0?".msw-bg.r":".msw-bg.l");
  bg.style.visibility="visible"; other.style.visibility="hidden"; bg.classList.toggle("go",go);
  if(go!==SW.go){ SW.go=go; if(go) vib(); }
},{passive:true});
function swEnd(){
  if(!SW) return; var s=SW; SW=null; clearTimeout(s.hold);
  if(s.kind==="ptr"){ var p=document.querySelector(".mptr"); if(!p) return; p.style.transition=""; if(p.classList.contains("ready")){ p.classList.remove("ready"); p.classList.add("spin"); p.style.height="48px"; M.loadFull().then(function(){ var q=document.querySelector(".mptr"); if(q){ q.classList.remove("spin"); q.style.height="0"; } }); } else p.style.height="0"; return; }
  if(s.kind==="back"){ s.el.style.transition="transform .2s ease,opacity .2s ease"; if(s.dx>90){ s.el.style.transform="translateX(100%)"; s.el.style.opacity="0"; setTimeout(function(){ F.actions.mback(); },180); } else { s.el.style.transform=""; s.el.style.opacity=""; } return; }
  if(s.held){ swUnwrap(s); return; }
  if(!s.wrap){ return; }
  var r=s.row, m=s.m, w=s.wrap;
  r.style.transition="transform .25s cubic-bezier(.2,.8,.2,1)";
  if(Math.abs(s.dx)<=s.w*TH||!m){ r.style.transform=""; setTimeout(function(){ swUnwrap(s); },260); return; }
  var a=s.dx<0?swCfg().l:swCfg().r;
  if(a==="archive"&&!(M.canArchive&&M.canArchive(m))) a="none";
  if(a==="read"||a==="move"||a==="none"){   /* zurückfedern, dann umschalten bzw. Verschieben-Menü */
    r.style.transform=""; setTimeout(function(){ swUnwrap(s); F._forceRender=true; if(a==="read") M.setRead([m],!m.read); else if(a==="move") M.showMoveMenu(s.x,s.y,[m.id]); else F.toast("Diese Mail lässt sich nicht archivieren"); },230); return;
  }
  /* löschen/archivieren: rausfliegen, Zeile zuklappen, dann ausführen (mit Rückgängig) */
  r.style.transform="translateX("+(s.dx<0?"-":"")+"110%)";
  setTimeout(function(){ w.style.height=w.offsetHeight+"px"; void w.offsetHeight; w.classList.add("out"); w.style.height="0"; w.style.opacity="0"; },200);
  setTimeout(function(){ F._forceRender=true; if(a==="archive") M.archive([m.id]); else if(M.isTrashed(m)) M.restore([m.id]); else M.trash([m.id]); },430);
}
document.addEventListener("touchend",swEnd,{passive:true});
document.addEventListener("touchcancel",function(){ if(!SW) return; if(SW.kind==="row"){ SW.lock=null; SW.dx=0; } swEnd(); },{passive:true});
/* nach langem Drücken keinen Klick (Öffnen) auslösen – und das eben geöffnete Aktionsblatt nicht gleich wieder schließen */
document.addEventListener("touchend",function(e){ if(F._swHeldAt&&Date.now()-F._swHeldAt<900&&e.cancelable&&e.target&&e.target.closest&&e.target.closest(".mrow2")) e.preventDefault(); },{passive:false});
document.addEventListener("click",function(e){ if(F._swHeldAt&&Date.now()-F._swHeldAt<600){ e.stopPropagation(); e.preventDefault(); } },true);

/* ---------- Drucken: druckbare Ansicht in neuem Tab (Mail-HTML gesäubert, Skripte per CSP gesperrt) ---------- */
M.print=function(m){
  var w=window.open("","_blank");
  if(!w){ F.toast("Pop-up blockiert – bitte Pop-ups für diese Seite erlauben",true); return; }
  var body=m.bodyHtml?M.sanitize(m.body||""):('<div style="white-space:pre-wrap">'+esc(m.body||m.preview||"")+'</div>');
  var tos=(m.toList&&m.toList.length?m.toList.map(function(x){ return (x.name?x.name+" ":"")+"<"+x.address+">"; }).join(", "):(m.to||""));
  var cc=(m.ccList||[]).map(function(x){ return (x.name?x.name+" ":"")+"<"+x.address+">"; }).join(", ");
  var atts=(m.attachments||[]).map(function(a){ return a.filename; }).join(", ");
  w.document.open();
  w.document.write('<!doctype html><html lang="de"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https: data:; style-src \'unsafe-inline\'"><title>'+esc(m.subject||"Mail")+'</title><style>body{font:14px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;color:#111;max-width:760px;margin:30px auto;padding:0 20px}h1{font-size:20px;margin:0 0 8px}.meta{color:#555;font-size:12.5px;border-bottom:1px solid #ddd;padding-bottom:10px;margin-bottom:16px}.bar{margin:0 0 18px;font-size:13px;color:#555}img{max-width:100%;height:auto}blockquote{margin:6px 0 6px 4px;padding-left:10px;border-left:3px solid #ddd;color:#555}@media print{.bar{display:none}}</style></head><body>'+
    '<p class="bar">Druckansicht – mit ⌘P / Strg+P drucken oder als PDF sichern.</p><h1>'+esc(m.subject||"(kein Betreff)")+'</h1><div class="meta">Von: '+esc((m.fromName?m.fromName+" ":"")+"<"+(m.from||"")+">")+'<br>An: '+esc(tos)+(cc?'<br>Cc: '+esc(cc):'')+'<br>Datum: '+esc(m.date?new Date(m.date).toLocaleString("de-AT"):"")+(atts?'<br>Anhänge: '+esc(atts):'')+'</div>'+body+'</body></html>');
  w.document.close();
  setTimeout(function(){ try{ w.focus(); w.print(); }catch(e){} },400);
};

/* ---------- Notiz aus einer Mail ---------- */
function mailNotes(m){
  var who=m.fromName||m.from||"", when=m.date?new Date(m.date).toLocaleString("de-AT"):"";
  var txt=m.bodyHtml?M.htmlToText(m.body||""):String(m.body||m.preview||"").trim();
  if(txt.length>1500) txt=txt.slice(0,1500)+" …";
  return "Aus E-Mail\nVon: "+who+(m.from?" <"+m.from+">":"")+(when?"\nDatum: "+when:"")+"\nBetreff: "+(m.subject||"")+(txt?"\n\n"+txt:"");
}
M.mailNotes=mailNotes;

/* ---------- Als To-Do ---------- */
M.todoFromMail=function(m){
  if(!m) return;
  if(F.tkFromMail){ F.tkFromMail(m); return; }   /* seit 20.10.2026: Aufgabe in „Aufträge“ (Mail verknüpft, Kunde/Auftrag vorausgewählt) */
  F.modal('<form data-form="mtodo" class="stackf"><div class="row-between"><h2 style="font-size:19px">Als To-Do anlegen</h2>'+F.btnClose()+'</div>'+
    '<label class="fl">Aufgabe<input class="f" name="text" required value="'+esc(m.subject||"(kein Betreff)")+'"></label>'+
    '<label class="fl">Fällig am (optional)<input class="f" name="due" type="date"></label>'+
    '<label class="fl">Notiz<textarea class="f" name="notes" rows="7">'+esc(mailNotes(m))+'</textarea></label>'+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">To-Do anlegen</button></span></div></form>',"narrow");
};
F.form("mtodo",function(f){ var txt=f.text.value.trim(); if(!txt) return; var btn=f.querySelector("[type=submit]"); btn.disabled=true;
  F.addTodo({text:txt,due:f.due.value||"",notes:f.notes.value.trim()}).then(function(j){ F.closeModal(); if(j&&Array.isArray(j.todos)) F.toast("To-Do angelegt",false,"Ansehen",function(){ F.go("kal"); }); }).catch(function(){ btn.disabled=false; F.toast("To-Do konnte nicht gespeichert werden",true); }); });

/* ---------- Als Termin ---------- */
var SPARTEN=[["fsc","FS Creative"],["kochdu","kochdu"],["kantineur","Kantineur"],["blitzdings","Blitzdings"],["valuero","VALUERO"],["privat","Privat (iCloud)"]];
M.eventFromMail=function(m){
  if(!m) return;
  var d=m.date?new Date(m.date):new Date(); if(isNaN(d)) d=new Date();
  var iv=m.invite&&m.invite.start?m.invite:null, ivD=iv?iv.start.slice(0,10):"", ivT=iv&&!iv.allDay?iv.start.slice(11,16):"", ivE=iv&&!iv.allDay&&iv.end?iv.end.slice(11,16):"";   /* Einladung aus der Mail (text/calendar) vorausfüllen */
  F.modal('<form data-form="mevent" class="stackf"><div class="row-between"><h2 style="font-size:19px">Als Termin anlegen</h2>'+F.btnClose()+'</div>'+
    '<label class="fl">Titel<input class="f" name="title" required value="'+esc((iv&&iv.summary)||m.subject||"(kein Betreff)")+'"></label>'+
    '<div class="grid2"><label class="fl">Datum<input class="f" name="date" type="date" required value="'+(ivD||F.ymd(d))+'"></label><label class="fl">Bereich<select class="f" name="sparte">'+SPARTEN.map(function(s){ return '<option value="'+s[0]+'">'+esc(s[1])+'</option>'; }).join("")+'</select></label>'+
    '<label class="fl">Von (optional)<input class="f" name="time" type="time" value="'+esc(ivT)+'"></label><label class="fl">Bis (optional)<input class="f" name="endTime" type="time" value="'+esc(ivE)+'"></label></div>'+
    '<label class="fl">Ort (optional)<input class="f" name="location" value="'+esc(iv?(iv.location||(iv.online?"Online (Teams)":"")):"")+'"></label>'+
    '<label class="fl">Notiz<textarea class="f" name="notes" rows="6">'+esc(mailNotes(m))+'</textarea></label>'+
    '<div class="err" id="mevErr"></div><div class="foot"><span class="muted">„Privat“ landet im iCloud-Kalender, alles andere im Dashboard-Kalender.</span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit">Termin anlegen</button></span></div></form>',"narrow");
};
function calErr(e){ e=String(e||""); return /not_configured/.test(e)?"Der private iCloud-Kalender ist nicht verbunden (Einstellungen).":(/403|forbidden/i.test(e)?"Keine Schreibrechte für diesen Kalender.":"Speichern im iCloud-Kalender fehlgeschlagen ("+e+")"); }
F.form("mevent",function(f){
  var err=document.getElementById("mevErr"), btn=f.querySelector("[type=submit]");
  var ev={title:f.title.value.trim(),date:f.date.value,time:f.time.value||"",endTime:f.endTime.value||"",location:f.location.value.trim(),notes:f.notes.value.trim(),sparte:f.sparte.value,source:"manual"};
  if(!ev.title){ err.textContent="Bitte einen Titel eingeben."; return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(ev.date)){ err.textContent="Bitte ein gültiges Datum wählen."; return; }
  btn.disabled=true; err.textContent="Speichere …";
  var done=function(msg){ F.closeModal(); F.toast(msg,false,"Kalender",function(){ F.go("kal"); }); F.load(true); };
  var fail=function(msg){ btn.disabled=false; err.textContent=msg; };
  if(ev.sparte==="privat"){
    F.api("/admin/api/private-cal",{body:{op:"create",event:ev}}).then(function(j){ if(j&&j.ok&&F.kalMarkSeen) F.kalMarkSeen(ev); if(j&&j.ok) done("Privater Termin angelegt – erscheint auch am iPhone"); else fail(calErr(j&&j.error)); }).catch(function(){ fail("Keine Verbindung zum Server."); });
    return;
  }
  ev.id="e"+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
  F.api("/admin/api/events").then(function(cur){
    var base=(cur&&Array.isArray(cur.events))?cur.events:null;
    if(!base) throw new Error("load");
    return F.api("/admin/api/events",{body:{events:base.concat([ev]),base:base}});
  }).then(function(j){ if(j&&j.ok!==false&&Array.isArray(j.events)) done("Termin angelegt"); else fail("Speichern fehlgeschlagen."); }).catch(function(){ fail("Termine konnten nicht geladen werden – bitte erneut versuchen."); });
});

/* ---------- Beleg erfassen ---------- */
function guessAmount(m){
  var txt=String((m&&(m.bodyHtml?String(m.body||"").replace(/<[^>]+>/g," "):m.body))||(m&&m.preview)||"").replace(/&nbsp;/g," ");
  var re=/(gesamt(?:betrag|summe)?|rechnungsbetrag|endbetrag|summe|total|zu zahlen|betrag|amount paid|amount due|paid)[^0-9€$]{0,40}(?:€|eur|\$|usd)?\s*([0-9]{1,3}(?:[.\s][0-9]{3})*,[0-9]{2}|[0-9]+[.,][0-9]{2})/gi, mm, best=null;
  while((mm=re.exec(txt))){ var v=parseFloat(mm[2].replace(/[.\s](?=[0-9]{3}(?:[,.]|$))/g,"").replace(",",".")); if(v>0) best=v; }
  return best;
}
M.guessAmount=guessAmount;
var VOU=null;
/* pre (optional, z. B. von der KI): supplier, date, gross, taxRate, desc, cat, title, html (Zusatzinfo), extra (weitere Felder an den Server), onDone(j) */
/* ---------- Vorschau des Belegs neben dem Formular (zoombar) ---------- */
var MVZ={z:1,kind:""};
function prevKind(a){ var ct=String(a.contentType||"").toLowerCase(), fn=String(a.filename||"").toLowerCase();
  if(/pdf/.test(ct)||/\.pdf$/.test(fn)) return "pdf";
  if((/^image\/(png|jpe?g|gif|webp|bmp)/.test(ct))||/\.(png|jpe?g|gif|webp|bmp)$/.test(fn)) return "img";
  return ""; }
function prevHtml(kind,href){
  var tb='<div class="mvtb"><button type="button" class="btn icon" data-act="mvz:out" title="Verkleinern" aria-label="Verkleinern">−</button><span class="num muted" id="mvZl">'+(kind==="img"?"Einpassen":"")+'</span><button type="button" class="btn icon" data-act="mvz:in" title="Vergrößern" aria-label="Vergrößern">+</button><button type="button" class="btn" data-act="mvz:fit">Einpassen</button><span style="flex:1"></span><button type="button" class="btn" data-docview="'+esc(href)+'" data-doctitle="Beleg-Vorschau">Vollbild</button><a class="btn" href="'+esc(href)+'" target="_blank" rel="noopener">In neuem Tab ↗</a></div>';
  if(kind==="pdf"&&window.innerWidth<=900) return '<div class="mvprev">'+F.docCard(href,"Beleg-Vorschau","Beleg ansehen","PDF – antippen zum Öffnen")+'</div>'; /* iPhone: iframe zeigt nur Seite 1 */
  if(kind==="pdf") return '<div class="mvprev">'+tb+'<div class="mvscroll"><iframe id="mvPdf" title="Beleg-Vorschau" src="'+esc(href)+'#zoom=page-width&amp;toolbar=1"></iframe></div></div>';
  return '<div class="mvprev">'+tb+'<div class="mvscroll" id="mvScroll"><img id="mvImg" alt="Beleg-Vorschau" src="'+esc(href)+'" draggable="false"></div><div class="muted small">Strg/⌘ + Mausrad zum Zoomen, ziehen zum Verschieben, Doppelklick = 100 %.</div></div>';
}
function mvZoom(z){
  MVZ.z=Math.max(0.25,Math.min(6,z));
  var lbl=document.getElementById("mvZl");
  if(MVZ.kind==="img"){ var im=document.getElementById("mvImg"); if(!im) return; if(MVZ.z===1){ im.style.width="100%"; im.style.maxWidth="100%"; if(lbl) lbl.textContent="Einpassen"; } else { im.style.maxWidth="none"; im.style.width=Math.round(MVZ.z*100)+"%"; if(lbl) lbl.textContent=Math.round(MVZ.z*100)+" %"; } }
  else if(MVZ.kind==="pdf"){ var fr=document.getElementById("mvPdf"); if(!fr) return; var base=fr.getAttribute("src").split("#")[0].replace(/&pz=\d+$/,""); /* eigener Parameter erzwingt Neuladen – nur den #zoom zu ändern ignorieren manche PDF-Viewer */
    fr.setAttribute("src",base+"&pz="+Math.round(MVZ.z*100)+"#zoom="+(MVZ.z===1?"page-width":Math.round(MVZ.z*100))+"&toolbar=1"); if(lbl) lbl.textContent=MVZ.z===1?"":Math.round(MVZ.z*100)+" %"; }
}
F.action("mvz",function(v){ if(v==="in") mvZoom(MVZ.z*1.25); else if(v==="out") mvZoom(MVZ.z/1.25); else mvZoom(1); });
function wirePreview(){
  var sc=document.getElementById("mvScroll"), im=document.getElementById("mvImg"); if(!sc||!im) return;
  sc.addEventListener("wheel",function(e){ if(!(e.ctrlKey||e.metaKey)) return; e.preventDefault(); mvZoom(MVZ.z*(e.deltaY<0?1.12:1/1.12)); },{passive:false});
  im.addEventListener("dblclick",function(){ mvZoom(MVZ.z===1?2:1); });
  var drag=null;
  sc.addEventListener("pointerdown",function(e){ if(MVZ.z===1) return; drag={x:e.clientX,y:e.clientY,l:sc.scrollLeft,t:sc.scrollTop}; sc.setPointerCapture(e.pointerId); sc.classList.add("grab"); });
  sc.addEventListener("pointermove",function(e){ if(!drag) return; sc.scrollLeft=drag.l-(e.clientX-drag.x); sc.scrollTop=drag.t-(e.clientY-drag.y); });
  var up=function(){ drag=null; sc.classList.remove("grab"); }; sc.addEventListener("pointerup",up); sc.addEventListener("pointercancel",up);
}
M.openVoucher=function(m,a,pre){
  if(!m||!a) return; pre=pre||{}; VOU={m:m,a:a,pre:pre};
  var pvHref=pre.href||(M.attHref(m,a)+"&inline=1"), pvKind=prevKind(a); MVZ={z:1,kind:pvKind};
  var g=pre.gross!=null?pre.gross:guessAmount(m), day=pre.date||(m.date&&!isNaN(new Date(m.date))?F.ymd(new Date(m.date)):F.ymd()), vs=M.voucherSent(m,a), tr=pre.taxRate!=null?+pre.taxRate:20;
  F.modal((pvKind?'<div class="mvwrap">'+prevHtml(pvKind,pvHref):'')+'<form data-form="mvoucher" class="stackf"><div class="row-between"><h2 style="font-size:19px">'+esc(pre.title||"Beleg erfassen")+'</h2>'+F.btnClose()+'</div>'+
    '<p class="muted" style="margin:0">Wird als <b>offener Beleg</b> in deiner Buchhaltung angelegt – inkl. Datei. Unter Finanzen → Belege kannst du ihn prüfen und abschließen.</p>'+
    '<div class="att" style="justify-self:start"><a href="'+esc(pre.href||(M.attHref(m,a)+"&inline=1"))+'" target="_blank" rel="noopener" title="Anhang ansehen"'+(pvKind?' data-docview data-doctitle="'+esc(a.filename||"Anhang")+'"':'')+'><span class="ak">'+esc(M.attIconTxt(a))+'</span><span class="nm">'+esc(a.filename||"Anhang")+'</span><span class="sz">'+esc(M.fmtBytes(a.size))+'</span></a></div>'+
    (vs?'<div class="notice">Dieser Anhang wurde am '+esc(new Date(vs.at).toLocaleDateString("de-AT"))+' schon als Beleg gesendet. Nochmal senden legt einen zweiten Beleg an.</div>':'')+
    '<label class="fl">Art<select class="f" name="kind"><option value="inv">Rechnung (wir zahlen)</option><option value="cn"'+(pre.credit?" selected":"")+'>Gutschrift vom Lieferanten (Geld zurück, mindert Aufwand und Vorsteuer)</option></select></label>'+
    '<div class="grid2"><label class="fl">Lieferant<input class="f" name="supplier" list="mvContacts" value="'+esc(pre.supplier||m.fromName||m.from||"")+'"></label><label class="fl">Belegdatum<input class="f" name="date" type="date" required value="'+day+'"></label>'+
    '<label class="fl">Betrag brutto (€)<input class="f num" name="gross" type="number" step="0.01" min="0.01" inputmode="decimal" value="'+(g?g.toFixed(2):"")+'"'+(g?'':' autofocus')+'></label><label class="fl">USt-Satz<select class="f" name="tax">'+[20,13,10,0].map(function(r){ return '<option value="'+r+'"'+(r===tr?" selected":"")+'>'+r+' %</option>'; }).join("")+'</select></label></div>'+
    F.taxRuleSelect('name="rule" data-rate="[name=tax]"',pre.taxRule)+
    '<label class="fl">Kategorie<select class="f" name="cat" required><option value="">Kategorien werden geladen …</option></select></label>'+
    '<label class="fl">Beschreibung<input class="f" name="desc" maxlength="200" value="'+esc(String(pre.desc||m.subject||"").slice(0,200))+'"></label>'+(pre.html||"")+
    '<div class="fl"><span>Passende Buchung</span><select class="f" name="tx" id="mvTx"><option value="">Suche passende Buchung …</option></select>'+
      '<label class="row small" style="gap:8px;margin-top:6px"><input type="checkbox" name="trash"'+(mvTrashPref()?" checked":"")+' style="width:18px;height:18px"> Mail nach dem Verbinden in den Papierkorb</label></div>'+
    '<div class="err" id="mvMsg">'+(g&&!pre.html?'<span class="muted">Betrag aus der Mail übernommen – bitte kurz prüfen.</span>':'')+'</div>'+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn primary" type="submit" id="mvSave">Beleg speichern</button></span></div><datalist id="mvContacts"></datalist></form>'+(pvKind?'</div>':''),pvKind?"xwide":"narrow");
  if(pvKind==="img") wirePreview();
  var rs=document.querySelector('[data-form="mvoucher"] [name=rule]'); if(rs) F.taxRuleSync(rs);
  mvWireSug();
  F.loadMeta(function(meta){
    var sel=document.querySelector('[data-form="mvoucher"] [name=cat]'); if(!sel) return;
    if(meta&&meta.error){ sel.innerHTML='<option value="">Kategorien nicht verfügbar</option>'; document.getElementById("mvMsg").textContent="Buchhaltung: "+meta.error; return; }
    var ts=(meta&&meta.accountingTypes)||[], last="";
    try{ last=String(localStorage.getItem("fsc_sev_cat")||"").replace(/^"|"$/g,""); }catch(e){} /* wie im klassischen Dashboard als Klartext */
    var used=ts.filter(function(t){ return t.used>0; }), rest=ts.filter(function(t){ return !(t.used>0); }), opt=function(t){ return '<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>'; };
    sel.innerHTML='<option value="">Kategorie wählen …</option>'+(used.length?'<optgroup label="Häufig verwendet">'+used.map(opt).join("")+'</optgroup>':'')+'<optgroup label="Alle Kategorien">'+rest.map(opt).join("")+'</optgroup>';
    if(pre.cat&&ts.some(function(t){ return t.id===pre.cat; })) sel.value=pre.cat; else if(last&&ts.some(function(t){ return t.id===last; })) sel.value=last;
    var dl=document.getElementById("mvContacts"); if(dl) dl.innerHTML=(meta.contacts||[]).map(function(c){ return '<option value="'+esc(c.name)+'"></option>'; }).join("");
  });
};
/* Passende Bankbuchung zum Mail-Beleg (wie beim Scannen): beste Übereinstimmung vorausgewählt, verbunden wird beim Speichern */
function mvTrashPref(){ try{ return localStorage.getItem("fsc_mv_trash")!=="0"; }catch(e){ return true; } }
var mvSugT=null, mvSugQ="";
function mvLoadSug(){ var f=document.querySelector('[data-form="mvoucher"]'); if(!f) return; var sel=f.tx, g=parseFloat(String(f.gross.value).replace(",","."));
  var fx=VOU&&VOU.pre&&VOU.pre.fx;
  if(!(g>0)&&!String(f.supplier.value||"").trim()&&!fx){ sel.innerHTML='<option value="">Betrag oder Lieferant eingeben, dann wird gesucht</option>'; return; }
  var q="amount="+encodeURIComponent(g>0?g.toFixed(2):"")+"&date="+encodeURIComponent(f.date.value||"")+"&name="+encodeURIComponent(f.supplier.value||"")+"&desc="+encodeURIComponent(String(f.desc.value||"").slice(0,120))+"&cd="+(f.kind&&f.kind.value==="cn"?"D":"C")+(fx?"&fx="+encodeURIComponent(fx.amount)+"&cur="+encodeURIComponent(fx.cur||""):""), my=mvSugQ=q;
  F.api("/admin/api/fin/suggest?"+q).then(function(j){ if(my!==mvSugQ||!document.body.contains(sel)) return;
    var cs=(j&&j.ok?(j.candidates||[]):[]).filter(function(c){ return c.type==="tx"; }).slice(0,6), top=cs[0], pick=top&&top.score>=60?top.id:"";
    sel.innerHTML='<option value="">Nicht verbinden (nur Beleg speichern)</option>'+cs.map(function(c){ return '<option value="'+esc(c.id)+'"'+(c.id===pick?" selected":"")+'>'+esc(F.de(c.date)+" · "+(c.name||c.purpose||"Umsatz").slice(0,40)+" · "+F.eur(c.amount)+((c.reasons||[]).indexOf("Betrag weicht ab")>-1?" (anderer Betrag)":""))+'</option>'; }).join("");
    if(!cs.length) sel.innerHTML='<option value="">Keine passende offene Buchung gefunden</option>';
  }).catch(function(){}); }
function mvWireSug(){ var f=document.querySelector('[data-form="mvoucher"]'); if(!f) return; ["gross","date","supplier","kind"].forEach(function(n){ f[n].addEventListener("change",function(){ clearTimeout(mvSugT); mvSugT=setTimeout(mvLoadSug,250); }); }); mvLoadSug(); }
F.form("mvoucher",function(f){
  if(!VOU) return; var m=VOU.m, a=VOU.a, msg=document.getElementById("mvMsg"), btn=document.getElementById("mvSave");
  var body={mail:{folder:m.folder||"INBOX",uid:m.uid,index:a.index||0,account:M.accOf(m),filename:a.filename},supplierName:f.supplier.value.trim(),date:f.date.value,description:f.desc.value.trim(),gross:parseFloat(String(f.gross.value).replace(",",".")),taxRate:parseFloat(f.tax.value),accountingTypeId:f.cat.value,taxRule:f.rule?f.rule.value:undefined};
  if(f.kind&&f.kind.value==="cn") body.credit=true;   /* Lieferantengutschrift: Server legt den Ausgabe-Beleg mit Minusbetrag an */
  var pre=VOU.pre||{}; if(pre.extra) Object.keys(pre.extra).forEach(function(k){ if(!(k in body)) body[k]=pre.extra[k]; });
  if(body.positions){ var ps=0; body.positions.forEach(function(x){ ps+=+x.gross||0; }); if(Math.abs(ps-body.gross)>0.02) delete body.positions; }  /* Betrag geändert → eine Position mit dem gewählten Satz */
  if(!(body.gross>0)){ msg.textContent="Bitte den Rechnungsbetrag (brutto) eingeben."; f.gross.focus(); return; }
  if(!body.accountingTypeId){ msg.textContent="Bitte eine Kategorie wählen."; f.cat.focus(); return; }
  try{ localStorage.setItem("fsc_sev_cat",body.accountingTypeId); }catch(e){}
  var txSel=f.tx&&f.tx.value, trash=!!(f.trash&&f.trash.checked); try{ localStorage.setItem("fsc_mv_trash",trash?"1":"0"); }catch(e){}
  if(txSel){ body.txId=txSel; body.confirm=true; }
  btn.disabled=true; msg.textContent="Speichere Beleg …";
  F.api("/admin/api/sevdesk/voucher",{body:body}).then(function(j){
    if(!j||!j.ok){ btn.disabled=false; msg.textContent="Nicht gespeichert: "+((j&&j.error)||"unbekannter Fehler"); return; }
    var sk=F.ls("fsc_sev_sent")||{}; sk[m.id+"#"+(a.index||0)]={id:j.id,at:Date.now()}; F.ls("fsc_sev_sent",sk);
    var done=VOU.pre&&VOU.pre.onDone; VOU=null; F.closeModal(); if(done) try{ done(j); }catch(e){}
    if(j.booked&&trash&&M.items){ var its=M.items([m]); if(its.length) F.api("/admin/api/mail-action",{body:{op:"trash",items:its}}).then(function(){ if(M.scheduleReload) M.scheduleReload(1500); }).catch(function(){}); }
    if(txSel&&!j.booked) F.toast("Beleg gespeichert – Buchung nicht verbunden: "+(j.bookError||j.openError||"unbekannter Fehler"),true);
    else F.toast(j.booked?(body.credit?"Gutschrift":"Beleg")+" gespeichert und mit Buchung verbunden"+(trash?" – Mail im Papierkorb":""):"Beleg gespeichert (offen)",false,"Belege öffnen",function(){ F.UI.fin="vou:open"; F.go("geld"); });
    if(F.current==="post") F.render(); F.load(true);
  }).catch(function(){ btn.disabled=false; msg.textContent="Keine Verbindung zum Server."; });
});

/* „Beleg erfassen“ (Geld): Mails mit PDF/Bild-Anhängen zur Auswahl */
var PICK={q:""};
function pickList(){
  var q=PICK.q.toLowerCase();
  var rows=M.store.messages.filter(function(m){ return !m.deleted&&!m.local&&!M.isSent(m)&&!M.isSpam(m)&&m.uid!=null&&(m.attachments||[]).some(M.isVoucherAtt); })
    .filter(function(m){ return !q||((m.subject||"")+" "+(m.fromName||"")+" "+(m.from||"")+" "+(m.attachments||[]).map(function(a){return a.filename;}).join(" ")).toLowerCase().indexOf(q)>-1; })
    .sort(function(a,b){ return new Date(b.date)-new Date(a.date); }).slice(0,40);
  if(!rows.length) return '<div class="empty">'+(M.store.loading||!M.store.full?"Postfach wird geladen …":(q?"Keine passenden Mails.":"Keine Mails mit PDF- oder Bild-Anhängen."))+'</div>';
  return rows.map(function(m){ return '<div class="vpick"><div class="vm"><b>'+esc(m.fromName||m.from||"—")+'</b><span class="muted">'+esc(M.fmtMailDate(m.date))+'</span></div><div class="vs">'+esc(m.subject||"(kein Betreff)")+'</div><div class="attl">'+(m.attachments||[]).filter(M.isVoucherAtt).map(function(a){ var vs=M.voucherSent(m,a); return '<button type="button" class="btn'+(vs?"":" primary")+'" data-act="mvpick:'+esc(m.id)+'|'+esc(a.index||0)+'" title="'+(vs?"Schon als Beleg erfasst":"Als Beleg erfassen")+'">'+(vs?M.ic("check")+" ":"")+esc(a.filename||"Anhang")+'</button>'; }).join("")+'</div></div>'; }).join("");
}
function renderPick(){ var l=document.getElementById("mvList"); if(l) l.innerHTML=pickList(); }
(M.refreshHooks=M.refreshHooks||[]).push(renderPick);
F.action("voucher",function(){
  PICK.q="";
  F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:19px">Beleg erfassen</h2>'+F.btnClose()+'</div>'+
    '<p class="muted" style="margin:0">Wähle einen Anhang aus deinem Postfach. Er wird mit Betrag und Kategorie als offener Beleg gespeichert.</p>'+
    '<input class="f" id="mvQ" type="search" placeholder="Absender, Betreff oder Dateiname …" aria-label="Mails durchsuchen" autocomplete="off">'+
    '<div id="mvList" class="vlist">'+pickList()+'</div>'+
    '<div class="foot"><span class="row wrap">'+(F.KI&&F.KI.openUpload?'<button type="button" class="btn primary" data-act="kiupload">Datei/Foto hochladen (KI)</button>':'')+'</span><button type="button" class="btn" data-closemodal>Schließen</button></div></div>',"wide");
  if(!M.store.full) M.loadFull();
});
F.listen("input","#mvQ",function(el){ PICK.q=el.value; renderPick(); });
F.action("mvpick",function(v){ var i=v.indexOf("|"), m=M.find(v.slice(0,i)), idx=String(v.slice(i+1)); if(!m) return; var a=(m.attachments||[]).filter(function(x){ return String(x.index||0)===idx; })[0]; if(a) M.openVoucher(m,a); });

F.css([
'.dialog.xwide{width:min(1240px,100%)}',
'.mvwrap{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(330px,1fr);gap:20px;align-items:start}',
'.mvprev{display:flex;flex-direction:column;gap:8px;min-width:0}',
'.mvtb{display:flex;align-items:center;gap:6px}',
'.mvtb .num{min-width:72px;text-align:center}',
'.mvscroll{height:min(74vh,880px);overflow:auto;border:0;border-radius:18px;background:var(--sunk);box-shadow:0 0 0 1px var(--line);touch-action:pan-x pan-y pinch-zoom}',
'.mvscroll.grab{cursor:grabbing}',
'.mvscroll img{display:block;width:100%;max-width:100%;height:auto;margin:0 auto;user-select:none;cursor:zoom-in}',
'.mvscroll iframe{width:100%;height:100%;border:0;display:block;background:#fff}',
'@media (max-width:860px){.mvwrap{grid-template-columns:1fr}.mvscroll{height:46vh}}',
/* Kontextmenü schwebt über allem: deckende Karte mit großem Radius und weichem Schatten (neues Cockpit-Design, ohne Glas) */
".mctx{position:fixed;z-index:85;min-width:220px;width:max-content;max-width:min(360px,calc(100vw - 12px));max-height:calc(100vh - 12px);overflow-y:auto;background:var(--panel-solid,var(--panel));border:0;border-radius:18px;box-shadow:0 0 0 1px var(--line),var(--shadow-pop);padding:6px;display:grid}",
".mctx[hidden]{display:none}",
".mctx button{display:flex;align-items:center;gap:10px;border:0;background:none;text-align:left;padding:8px 12px;min-height:38px;border-radius:12px;font-size:13.5px;font-weight:600;color:var(--ink);transition:background .12s}",
".mctx button:hover,.mctx button:focus{background:var(--sunk);outline:none}",
".mctx .mci{width:20px;height:20px;flex:none;color:var(--ink-3);display:grid;place-items:center}.mctx .mci svg{width:17px;height:17px}",
".mctx .mcl{min-width:0;overflow-wrap:anywhere}",
".mctx .dg,.mctx .dg .mci{color:var(--bad)}",
".mctx hr{border:0;border-top:1px solid var(--line);margin:5px 8px}",
".mctx-t{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-3);font-weight:800;padding:8px 12px 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
".mkeys{display:grid;gap:2px}",
".mkeys>div{display:flex;justify-content:space-between;gap:12px;padding:8px 4px;border-bottom:1px solid var(--line);font-size:14px;align-items:center}",
".mkeys>div:last-child{border-bottom:0}",
".mrow2.sw-l{box-shadow:inset -6px 0 0 var(--bad)}",
".mrow2.sw-r{box-shadow:inset 6px 0 0 var(--info)}",
"@media (prefers-reduced-motion:reduce){.mctx button{transition:none}}",
".vlist{display:grid;gap:8px;max-height:56vh;overflow-y:auto}",
".vpick{border:0;border-radius:16px;padding:12px 14px;display:grid;gap:8px;background:var(--sunk)}",
".vpick .vm{min-width:0}.vpick .vm b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}",
".vpick .vm{display:flex;justify-content:space-between;gap:10px}",
".vpick .vs{font-size:13.5px;color:var(--ink-2);overflow-wrap:anywhere}",
".vpick .btn{white-space:normal;text-align:left;overflow-wrap:anywhere}",
".vpick .btn svg{width:14px;height:14px}"
].join("\n"));
})();
