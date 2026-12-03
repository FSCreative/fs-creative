/* „+ Neu“ in der Kopfzeile: ein Menü für alles, was man neu anlegt – Mail, Termin, Aufgabe, Auftrag, Rechnung, Überweisung, Angebot, Kunde.
   Neues Design (Simon 03.12.2026): Raster aus Kacheln mit farbiger Symbol-Kachel, in zwei Gruppen; Pfeiltasten bewegen sich im Raster.
   Taste N öffnet das Menü (außer beim Tippen und im Kalender, dort ist N „Neuer Termin“), Esc oder ein Klick daneben schließt es. */
(function(){
"use strict";
var F=window.FSC;
F.icons.offer=F.icons.offer||'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>';
F.icons.plus=F.icons.plus||'<path d="M12 5v14M5 12h14"/>';
F.icons.pay=F.icons.pay||'<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>';
var ITEMS=[["post","Neue Mail","compose"],["kal","Neuer Termin","newevent:"],["check","Neue Aufgabe","tknew:"],["board","Neuer Auftrag","newproj"],"-",["euro","Neue Rechnung","newinvoice"],["pay","Neue Überweisung","paynew"],["offer","Neues Angebot","newoffer"],["kunden","Neuer Kunde / Lead","newlead"]];
var TONE={post:"glow",kal:"warn",check:"ok",board:"glow",euro:"ok",pay:"warn",offer:"glow",kunden:"glow"};
var GROUPS=["Planen & schreiben","Geld & Kunden"];
var menu=null, anc=null;
function close(){ if(menu){ menu.remove(); menu=null; document.removeEventListener("mousedown",outside,true); } if(anc){ anc.setAttribute("aria-expanded","false"); anc=null; } }
function outside(e){ if(menu&&!menu.contains(e.target)&&!e.target.closest(".tb-new")) close(); }
function tiles(){
  var g=0, sec=function(){ return '<div class="nm-sec" role="group" aria-label="'+F.esc(GROUPS[g]||"")+'"><span class="nm-st" aria-hidden="true">'+F.esc(GROUPS[g]||"")+'</span><div class="nm-tiles">'; }, h=sec();
  ITEMS.forEach(function(x){
    if(x==="-"){ g++; h+='</div></div>'+sec(); return; }
    if(!F.actions[x[2].split(":")[0]]) return;
    h+='<button type="button" role="menuitem" data-nmenu="'+F.esc(x[2])+'"><span class="nm-i '+(TONE[x[0]]||"glow")+'">'+F.svg(x[0])+'</span><span class="nm-l">'+F.esc(x[1])+'</span></button>'; });
  return h+'</div></div>'; }
function open(anchor){
  close(); menu=document.createElement("div"); menu.className="nmenu nm-grid"; menu.setAttribute("role","menu"); menu.setAttribute("aria-label","Neu anlegen");
  menu.innerHTML='<div class="nm-h">Neu anlegen</div>'+tiles()+(window.innerWidth>900?'<div class="nm-f">Tipp: Taste <kbd>N</kbd> öffnet dieses Menü</div>':'');
  [].slice.call(menu.querySelectorAll(".nm-sec")).forEach(function(s){ if(!s.querySelector("button")) s.remove(); });
  document.body.appendChild(menu);
  if(anchor&&anchor.setAttribute){ anc=anchor; anchor.setAttribute("aria-expanded","true"); }
  var r=anchor?anchor.getBoundingClientRect():{right:window.innerWidth-24,bottom:70};
  menu.style.top=Math.round(r.bottom+8)+"px"; menu.style.left=Math.max(12,Math.min(window.innerWidth-menu.offsetWidth-12,Math.round(r.right-menu.offsetWidth)))+"px";
  document.addEventListener("mousedown",outside,true);
  var first=menu.querySelector("button"); if(first) first.focus();
}
/* Pfeiltasten im Raster: links/rechts der Reihe nach, hoch/runter zur nächsten Kachel darüber bzw. darunter */
function move(key){
  var l=[].slice.call(menu.querySelectorAll("button")), cur=document.activeElement, i=l.indexOf(cur); if(!l.length) return;
  if(i<0){ l[0].focus(); return; }
  if(key==="ArrowLeft"||key==="ArrowRight"){ l[(i+(key==="ArrowRight"?1:-1)+l.length)%l.length].focus(); return; }
  var r=cur.getBoundingClientRect(), cx=r.left+r.width/2, down=key==="ArrowDown", best=null, bd=Infinity;
  l.forEach(function(b){ if(b===cur) return; var q=b.getBoundingClientRect(), dy=down?q.top-r.top:r.top-q.top; if(dy<=4) return; var d=dy*1000+Math.abs(q.left+q.width/2-cx); if(d<bd){ bd=d; best=b; } });
  (best||(down?l[0]:l[l.length-1])).focus();
}
F.action("newmenu",function(v,el){ if(menu){ close(); return; } open(el||document.querySelector(".tb-new")); });
F.action("newproj",function(){ if(F.current!=="auftraege") F.go("auftraege"); if(F.actions.tkprojnew) F.actions.tkprojnew(); });
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("[data-nmenu]"); if(!b) return; e.preventDefault(); var s=b.getAttribute("data-nmenu"), i=s.indexOf(":"), k=i>-1?s.slice(0,i):s, v=i>-1?s.slice(i+1):""; close(); if(F.actions[k]) F.actions[k](v,b,e); });
document.addEventListener("keydown",function(e){
  if(menu&&e.key==="Escape"){ close(); return; }
  if(menu&&/^Arrow(Down|Up|Left|Right)$/.test(e.key)){ e.preventDefault(); move(e.key); return; }
  var t=e.target, typing=t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.tagName==="SELECT"||t.isContentEditable);
  if(!typing&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&(e.key==="n"||e.key==="N")&&!(F.modalOpen&&F.modalOpen())&&window.innerWidth>900&&F.current!=="kal"){ e.preventDefault(); open(document.querySelector(".tb-new")); }
});
window.addEventListener("resize",close);
F.css(
  '.nmenu.nm-grid{width:min(420px,calc(100vw - 24px));min-width:0;padding:14px;gap:12px;border:0;border-radius:24px;background:var(--panel-solid,var(--panel));-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 0 0 1px var(--line),var(--shadow-pop);animation:nmIn .18s cubic-bezier(.2,.8,.2,1)}'+
  '.nm-grid .nm-h{font-size:17px;font-weight:800;letter-spacing:-.01em;color:var(--ink);padding:2px 4px 0}'+
  '.nm-grid .nm-st{display:block;font-size:12px;font-weight:700;color:var(--ink-3);padding:0 4px 6px}'+
  '.nm-grid .nm-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}'+
  '.nmenu.nm-grid button{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:8px;min-height:92px;padding:12px 4px 10px;border:0;border-radius:18px;background:var(--sunk);color:var(--ink);font:inherit;font-size:12.5px;font-weight:700;line-height:1.25;text-align:center;cursor:pointer;transition:transform .12s,box-shadow .15s}'+
  '.nmenu.nm-grid button:hover{background:var(--sunk);box-shadow:0 0 0 1px var(--line-2)}.nmenu.nm-grid button:focus-visible{background:var(--sunk);outline:2px solid var(--glow);outline-offset:2px}.nmenu.nm-grid button:active{transform:scale(.96)}'+
  '.nm-grid .nm-i{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;flex:none}.nmenu.nm-grid .nm-i svg{width:20px;height:20px;color:inherit}'+
  '.nm-grid .nm-i.glow{background:var(--glow-soft);color:var(--glow)}.nm-grid .nm-i.ok{background:var(--ok-soft);color:var(--ok)}.nm-grid .nm-i.warn{background:var(--warn-soft);color:var(--warn)}'+
  '.nm-grid .nm-l{max-width:100%;overflow-wrap:anywhere;hyphens:auto}'+
  '.nm-grid .nm-f{font-size:12px;color:var(--ink-3);padding:0 4px}.nm-grid .nm-f kbd{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;border-radius:6px;background:var(--sunk);font:700 11px var(--f-mono,inherit);color:var(--ink-2)}'+
  '@keyframes nmIn{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}'+
  '@media (max-width:420px){.nm-grid .nm-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.nmenu.nm-grid button{min-height:84px;font-size:13px}}'+
  '@media (prefers-reduced-motion:reduce){.nmenu.nm-grid{animation:none}.nmenu.nm-grid button{transition:none}.nmenu.nm-grid button:active{transform:none}}'
);
})();
