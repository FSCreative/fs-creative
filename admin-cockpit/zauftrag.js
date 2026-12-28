/* Auftragsmanagement (Wunsch Simon 19.10.2026): Aufträge (Projekte) mit Aufgaben – Board (Zu erledigen / In Arbeit / In Prüfung / Erledigt)
   oder Liste, Kennzahlen, Filter, Aufgaben-Dialog mit Checkliste und Kommentaren, Drag & Drop zwischen den Spalten.
   Daten: F.D.auftraege {projects, tasks} über /admin/api/auftraege (op: task.save|task.move|task.check|task.comment|task.delete|project.save|project.delete).
   Öffentlich: F.tkDeadlines(n) für die Statusleiste, Aktion tkopen:id. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc, UI=F.UI;
F.icons.board=F.icons.board||'<rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="16.5" y="4" width="4" height="7" rx="1.5"/>';
F.icons.tklist=F.icons.tklist||'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>';
F.icons.flag=F.icons.flag||'<path d="M5 21V4"/><path d="M5 4h11.5l-2 4 2 4H5"/>';
F.icons.message=F.icons.message||'<path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5z"/>';
F.icons.user=F.icons.user||'<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5"/>';
F.icons.trash=F.icons.trash||'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>';
var COLS=[["offen","Zu erledigen","var(--ink-3)"],["arbeit","In Arbeit","var(--glow)"],["pruefung","In Prüfung","#a78bfa"],["erledigt","Erledigt","var(--ok)"]];
var PRIO={normal:["Normal",""],hoch:["Hoch","warn"],dringend:["Dringend","bad"]};
var PCOL=["#7b8bff","#3ecf8e","#a78bfa","#e879f9","#f5a524","#2dd4bf","#f87171","#94a3b8","#d4a24c","#8b5cf6","#38bdf8","#84cc16"];   /* Montafon-Palette (hell wie dunkel lesbar) */
F.tkPCOL=PCOL;
UI.tkView=UI.tkView||F.ls("fsc_tk_view2")||"list"; UI.tkProj=UI.tkProj||""; UI.tkPrio=UI.tkPrio||""; UI.tkQ=UI.tkQ||""; UI.tkDoneAll=!!UI.tkDoneAll;

function A(){ var a=F.D&&F.D.auftraege; return a&&a.tasks?a:{projects:[],tasks:[],trash:[]}; }
/* Automatische „Anfrage: …“-Aufgabe (vom Server zu jedem Website-/Chat-Lead angelegt): solange der Lead existiert, steht die Anfrage nur unter
   „Kunden & Leads“ – nicht zusätzlich im Board, in „Meine Aufgaben“, Fristen und Zählern (Cockpit-Durchsicht 19.11.2026: keine doppelten Infos).
   Ohne Lead (gelöscht) bleibt sie sichtbar; in der Kundenakte und in der Suche ist sie immer da. */
function hasLead(x){ return !!x.leadId&&leads().some(function(y){ return y.id===x.leadId; }); }
/* seit 21.12.2026 stehen alle offenen Anfragen unter „Aufträge“ – mit Lead als Kunden-Karte, ohne Lead (Druck) als eigene Karte (F.tkInquiries) */
function isLeadInq(x){ if(!x||x.print||!/^Anfrage: /.test(x.title||"")) return false; return hasLead(x)||x.status!=="erledigt"; }
F.tkInquiries=function(){ return A().tasks.filter(function(x){ return x.status!=="erledigt"&&isLeadInq(x)&&!hasLead(x); }).sort(function(a,b){ return String(a.due||"9999").localeCompare(String(b.due||"9999")); }); };
F.tkReplyAct=function(t){ return t.offer&&t.offer.ok&&t.offer.text?"tkofferuse:"+t.id:draftText(t)?"tkdraftuse:"+t.id:""; };
F.tkIsLeadInq=isLeadInq;
function TV(){ return A().tasks.filter(function(x){ return !isLeadInq(x); }); }
function proj(id){ return A().projects.find(function(p){ return p.id===id; })||null; }
function today(){ return (F.D&&F.D.today)||F.ymd(); }
function addDays(iso,n){ var d=new Date(iso+"T12:00:00"); d.setDate(d.getDate()+n); return F.ymd(d); }
function weekEnd(){ var d=new Date(today()+"T12:00:00"), w=(d.getDay()+6)%7; d.setDate(d.getDate()+(6-w)); return F.ymd(d); }
function weekStart(){ var d=new Date(today()+"T12:00:00"), w=(d.getDay()+6)%7; d.setDate(d.getDate()-w); d.setHours(0,0,0,0); return d.getTime(); }
function dueLabel(due){ if(!due) return ""; var t=today(); if(due===t) return "Heute"; if(due===addDays(t,1)) return "Morgen"; if(due===addDays(t,-1)) return "Gestern";
  var d=new Date(due+"T12:00:00"), diff=Math.round((d-new Date(t+"T12:00:00"))/864e5);
  if(diff>0&&diff<7) return d.toLocaleDateString("de-AT",{weekday:"short"}).replace(".","");
  return d.toLocaleDateString("de-AT",{day:"numeric",month:"short"}); }
function dueCls(t){ if(!t.due||t.status==="erledigt") return ""; var d=today(); return t.due<d?"over":t.due===d?"today":t.due<=addDays(d,2)?"soon":""; }
function api(op,payload){ return F.api("/admin/api/auftraege",{body:Object.assign({op:op},payload||{})}).then(function(j){
  if(j&&j.ok&&j.data){ F.D.auftraege=j.data; F.render(); } else F.toast((j&&j.error)||"Speichern fehlgeschlagen",true); return j; }); }
F.tkApi=api;
F.tkReload=function(){ return F.api("/admin/api/auftraege").then(function(j){ if(j&&j.ok&&F.D){ F.D.auftraege={projects:j.projects,tasks:j.tasks,rev:j.rev,trash:j.trash||[]}; F.render(); if(DR&&DR.print&&document.querySelector(".tk-dlg")) openTask(DR.id); } }); };
F.tkByPrint=function(oid){ return A().tasks.find(function(t){ return t.print&&t.print.id===oid; })||null; };

/* ---------- Druckaufträge: Status kommt von der Druck-Seite; Spalte wechseln = Aktion dort (mit Rückfrage) ---------- */
var PTAG={paid:"warn",invoice_requested:"warn",ordered:"info",in_production:"info",shipped:"ok",delivered:"ok",rejected:"grey",problem:"bad"};
function pInfo(t){ var o=t.print||{}; return {nr:o.nr,product:o.product,purchase:o.purchase,gross:o.gross,paymentStatus:o.paymentStatus}; }
function pCan(t){ var o=t.print||{}, st=o.status; return {place:st==="paid"||st==="invoice_requested"||(st==="problem"&&!o.pcOrder), reject:["ordered","in_production","shipped","delivered","rejected"].indexOf(st)<0, complete:["ordered","in_production","shipped"].indexOf(st)>-1||(st==="problem"&&!!o.pcOrder)}; }
function printMove(t,st){ var c=pCan(t), id=t.print.id; F.render();
  if(st===t.status) return;
  if(st==="arbeit"&&c.place) return F.prPlace(id,pInfo(t),true);
  if(st==="erledigt"&&c.complete) return F.prComplete(id,pInfo(t),true);
  if(st==="erledigt"&&c.place) return F.modal('<div class="tk-dh"><h2>Druckauftrag '+esc(t.print.nr||"")+'</h2>'+F.btnClose()+'</div><p>Der Auftrag wartet noch auf deine Prüfung. Was soll passieren?</p><div class="foot"><button type="button" class="btn" data-closemodal>Abbrechen</button><div class="btns"><button type="button" class="btn danger" data-act="tkprreject:'+esc(t.id)+'">Ablehnen …</button><button type="button" class="btn primary" data-act="tkprplace:'+esc(t.id)+'">Freigeben &amp; bestellen</button></div></div>',"narrow");
  F.toast("Druckaufträge folgen der Druck-Seite („"+(t.print.statusText||t.print.status)+"“) – dorthin geht es nur über Freigeben, Ablehnen oder Abschließen",true); }
function tkByIdP(id){ var t=A().tasks.find(function(x){ return x.id===id; }); return t&&t.print?t:null; }
F.action("tkprplace",function(id){ var t=tkByIdP(id); if(!t) return; F.closeModal(); F.prPlace(t.print.id,pInfo(t),true); });
F.action("tkprreject",function(id){ var t=tkByIdP(id); if(!t) return; F.closeModal(); F.prReject(t.print.id,pInfo(t),true); });
F.action("tkprcomplete",function(id){ var t=tkByIdP(id); if(!t) return; F.closeModal(); F.prComplete(t.print.id,pInfo(t),true); });
F.action("tkprorder",function(id){ var t=tkByIdP(id); if(!t) return; F.closeModal(); F.go("print"); setTimeout(function(){ F.actions.prord(t.print.id); },0); });
function printBlock(t){ var o=t.print, c=pCan(t), eur=F.eur;
  return '<div class="tk-print"><div class="tk-print-h">'+F.svg("print")+'<b>Druckauftrag '+esc(o.nr||"")+'</b><span class="tag '+(PTAG[o.status]||"grey")+'">'+esc(o.statusText||o.status)+'</span></div>'+
    '<div class="tk-print-d">'+esc([o.copies?o.copies+" Stk.":"",o.product,o.customer].filter(Boolean).join(" · "))+(o.gross!=null?' · <b>'+eur(o.gross)+'</b>':'')+(o.margin!=null?' · Marge '+eur(o.margin):'')+(o.pcOrder?' · Print.com '+esc(o.pcOrder):'')+(o.payment==="invoice"?' · auf Rechnung':'')+'</div>'+
    '<div class="tk-links">'+(c.place?'<button type="button" class="btn primary sm" data-act="tkprplace:'+esc(t.id)+'">'+(o.status==="invoice_requested"?"Freigeben &amp; bei Print.com bestellen":"Bei Print.com bestellen")+'</button>':'')+
      (c.reject?'<button type="button" class="btn danger sm" data-act="tkprreject:'+esc(t.id)+'">Ablehnen'+(o.paymentStatus==="paid"?" / Erstatten":"")+'</button>':'')+
      (c.complete?'<button type="button" class="btn sm" data-act="tkprcomplete:'+esc(t.id)+'">Abschließen</button>':'')+
      '<button type="button" class="btn sm" data-act="tkprorder:'+esc(t.id)+'">Druckdaten &amp; Details öffnen</button></div>'+
    '<small class="mu">Der Status kommt von der Druck-Seite: Freigeben → In Arbeit, Versendet/Abschließen/Ablehnen → Erledigt.</small></div>'; }

/* ---------- Kennzahlen, Filter ---------- */
function stats(){ var T=TV(), t=today(), we=weekEnd(), ws=weekStart();
  var open=T.filter(function(x){ return x.status!=="erledigt"; });
  return {open:open.length, week:open.filter(function(x){ return x.due&&x.due>=t&&x.due<=we; }).length, over:open.filter(function(x){ return x.due&&x.due<t; }).length,
    done:T.filter(function(x){ return x.status==="erledigt"&&x.doneAt&&x.doneAt>=ws; }).length, projects:A().projects.filter(function(p){ return p.status!=="abgeschlossen"; }).length}; }
function filtered(){ var q=UI.tkQ.trim().toLowerCase();
  return TV().filter(function(x){ if(UI.tkProj&&x.projectId!==UI.tkProj) return false;
    if(UI.tkPrio==="hoch"&&x.prio==="normal") return false; if(UI.tkPrio==="dringend"&&x.prio!=="dringend") return false;
    if(q){ var p=proj(x.projectId); if((x.title+" "+(x.notes||"")+" "+(p?p.name+" "+(p.customer||""):"")).toLowerCase().indexOf(q)<0) return false; }
    return true; }); }
function sortCol(st,l){ return l.sort(function(a,b){ if(st==="erledigt") return (b.doneAt||0)-(a.doneAt||0);
  var pa=a.prio==="dringend"?0:a.prio==="hoch"?1:2, pb=b.prio==="dringend"?0:b.prio==="hoch"?1:2;
  return (a.due||"9999").localeCompare(b.due||"9999")||pa-pb||(a.order||0)-(b.order||0); }); }

/* ---------- Karte ---------- */
function projTag(p){ return p?'<span class="tk-pj" style="--pc:'+PCOL[p.color||0]+'" title="'+esc(p.name)+'"><i></i><span>'+esc(p.name)+'</span></span>':'<span class="tk-pj none"><i></i><span>Ohne Auftrag</span></span>'; }
function prioTag(t){ var p=PRIO[t.prio]; return p&&p[1]?'<span class="tag tk-pr-t '+p[1]+'">'+(t.prio==="dringend"?F.svg("flag"):"")+p[0]+'</span>':''; }
function checkInfo(t){ var c=t.checklist||[]; if(!c.length) return null; var d=c.filter(function(x){ return x.done; }).length; return {d:d,n:c.length,pct:Math.round(d/c.length*100)}; }
function card(t){ var p=proj(t.projectId), ci=checkInfo(t), dc=dueCls(t), nc=(t.comments||[]).length;
  return '<div class="tk-card'+(t.status==="erledigt"?" done":"")+'" draggable="true" data-tk="'+esc(t.id)+'" tabindex="0" role="button" aria-label="'+esc(t.title)+'" title="'+esc(t.title)+'">'+
    '<div class="tk-top">'+projTag(p)+prioTag(t)+'</div>'+
    '<div class="tk-t">'+(t.status==="erledigt"?'<span class="tk-ok">'+F.svg("check")+'</span>':'')+'<span class="tk-tt">'+esc(t.title)+'</span></div>'+
    (t.print?'<div class="tk-pst">'+F.svg("print")+'<span class="tag '+(PTAG[t.print.status]||"grey")+'">'+esc(t.print.statusText||t.print.status)+'</span></div>':'')+
    (ci?'<div class="tk-bar"><span style="width:'+ci.pct+'%;background:'+(p?PCOL[p.color||0]:"var(--glow)")+'"></span></div>':'')+
    '<div class="tk-meta">'+(t.due?'<span class="tk-due '+dc+'">'+F.svg("kal")+esc(dueLabel(t.due))+'</span>':'<span class="tk-due none">ohne Frist</span>')+
      (nc?'<span class="tk-mi" title="'+nc+' Kommentar'+(nc===1?"":"e")+'">'+F.svg("message")+nc+'</span>':'')+(ci?'<span class="tk-mi num">'+ci.d+'/'+ci.n+'</span>':'')+'</div></div>'; }

/* ---------- „Aufgaben“ (Simon 21.12.2026): nur noch deine To-dos, nach Zeit geordnet. Kennzahlen und „Braucht dich“ sind entfallen – die Gruppen zeigen dasselbe ohne Doppelung.
   Anfragen und Aufträge von Kunden stehen unter „Aufträge“. ---------- */
function zeitListe(l){ var t=today(), we=weekEnd(), open=l.filter(function(x){ return x.status!=="erledigt"; }), done=sortCol("erledigt",l.filter(function(x){ return x.status==="erledigt"; }));
  var G=[["over","Überfällig",function(x){ return x.due&&x.due<t; }],["today","Heute",function(x){ return x.due===t; }],["week","Diese Woche",function(x){ return x.due>t&&x.due<=we; }],["later","Später",function(x){ return x.due>we; }],["none","Ohne Frist",function(x){ return !x.due; }]];
  var row=function(x){ var p=proj(x.projectId), ci=checkInfo(x), dn=x.status==="erledigt", c=COLS.find(function(k){ return k[0]===x.status; })||COLS[0], ld=!p&&x.leadId?leads().find(function(y){ return y.id===x.leadId; }):null;
    return '<li class="tz-r'+(dn?" done":"")+'"><input type="checkbox" data-tkdone="'+esc(x.id)+'"'+(dn?" checked disabled":"")+' aria-label="'+esc(x.title)+' erledigt"><button type="button" data-act="tkopen:'+esc(x.id)+'"><b>'+esc(x.title)+'</b>'+
      '<span>'+(p?projTag(p):ld?'<i>'+esc(ld.company||ld.name)+'</i>':'')+prioTag(x)+(x.status==="arbeit"||x.status==="pruefung"?'<i style="color:'+c[2]+'">'+c[1]+'</i>':'')+(ci?'<i>'+ci.d+' von '+ci.n+' Punkten</i>':'')+'</span></button>'+(x.due&&!dn?'<em class="tk-due '+dueCls(x)+'">'+esc(dueLabel(x.due))+'</em>':'')+'</li>'; };
  /* zwei Hälften: am aufgeklappten iPhone Duo stehen sie nebeneinander (sonst ohne Wirkung) */
  var grp=function(a){ var x=a.map(sec).join(""); return x?'<div class="tz-c">'+x+'</div>':""; };
  var sec=function(g){ var r=sortCol("offen",open.filter(g[2])); return r.length?'<section class="tz '+g[0]+'"><h2>'+g[1]+'<span class="num">'+r.length+'</span></h2><ul>'+r.map(row).join("")+'</ul></section>':''; };
  var h=grp(G.slice(0,2))+grp(G.slice(2));
  if(!open.length) h='<div class="tk-needs-ok">'+F.svg("checkCircle")+'<span>'+(UI.tkQ||UI.tkProj||UI.tkPrio?"Kein Treffer mit diesem Filter":"Nichts offen – alles erledigt")+'</span></div>';
  if(done.length) h+='<section class="tz fin"><button type="button" class="tz-dh" data-act="tkdonetog" aria-expanded="'+!!UI.tkDone+'"><h2>Erledigt<span class="num">'+done.length+'</span></h2>'+F.svg("chevD")+'</button>'+(UI.tkDone?'<ul>'+done.slice(0,UI.tkDoneAll?999:15).map(row).join("")+'</ul>'+(done.length>15&&!UI.tkDoneAll?'<button type="button" class="tk-lmore" data-act="tkdoneall">Alle '+done.length+' anzeigen</button>':''):'')+'</section>';
  return '<div class="tz-w">'+h+'</div>'; }
F.action("tkdonetog",function(){ UI.tkDone=!UI.tkDone; F._forceRender=true; F.render(); });
F.css('.tz-w{display:grid;gap:18px;max-width:980px}.tz>h2,.tz-dh h2{display:flex;align-items:center;gap:8px;margin:0 0 8px;font:800 16px/1.2 var(--f-body);letter-spacing:-.01em;color:var(--ink)}.tz h2 span{font-size:12.5px;font-weight:700;color:var(--ink-3)}.tz.over>h2{color:var(--bad)}.tz.today>h2{color:var(--warn)}'+
  '.tz ul{list-style:none;margin:0;padding:0;border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);overflow:hidden}.tz-r{display:flex;align-items:center;gap:14px;padding:0 16px;border-top:1px solid var(--line);transition:background .15s}.tz-r:first-child{border-top:0}.tz-r:hover{background:var(--sunk)}'+
  '.tz-r>input{flex:none;width:20px;height:20px;margin:0;accent-color:var(--ok);cursor:pointer}.tz-r>button{flex:1;min-width:0;display:grid;gap:4px;padding:13px 0;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}.tz-r>button b{font-size:15px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}.tz-r>button>span{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}.tz-r>button>span:empty{display:none}.tz-r i{font-style:normal;font-size:12.5px;color:var(--ink-3)}.tz-r>em{flex:none;font-style:normal;font-size:13px;font-weight:700}.tz-r.done b{color:var(--ink-3);text-decoration:line-through;font-weight:500}'+
  '.tz-dh{display:flex;align-items:center;gap:8px;padding:4px 0;border:0;background:none;color:var(--ink-3);cursor:pointer}.tz-dh h2{margin:0}.tz-dh svg{width:18px;height:18px}.tz-dh[aria-expanded=true] svg{transform:rotate(180deg)}.tz.fin ul{margin-top:8px}.tk-new{max-width:980px;margin:0 0 18px}.tk-new .todo-add{display:flex;gap:8px;padding:0;border:0}.tk-new .todo-add input[name=text]{flex:1;min-width:0}'+
  '.tk-wrap .tk-bar2{max-width:980px}@media (max-width:900px){.tz-r>input{width:26px;height:26px}.tk-new{display:none}}');
function vAuftraege(){
  var s=stats(), l=filtered(), act=A().projects.filter(function(p){ return p.status!=="abgeschlossen"; }), any=A().projects.length;
  var head=F.head("Aufträge",s.open+" offen"+(s.over?" · "+s.over+" überfällig":""),
    '<div class="seg"><button type="button" data-act="tkview:list" aria-pressed="'+(UI.tkView!=="board")+'">'+F.svg("tklist")+' Liste</button><button type="button" data-act="tkview:board" aria-pressed="'+(UI.tkView==="board")+'">'+F.svg("board")+' Board</button></div>'+
    '<button type="button" class="btn" data-act="tktrash" title="Gelöschte Aufgaben der letzten 30 Tage">'+F.svg("trash")+'Papierkorb'+((A().trash||[]).length?' ('+A().trash.length+')':'')+'</button>'+'<button type="button" class="btn" data-act="tkprojects">Projekte</button><button type="button" class="btn primary" data-act="tknew:">+ Neue Aufgabe</button>')+(F.oaSeg?F.oaSeg("auftraege"):"");
  var bar='<div class="tk-bar2">'+(!any?'':'<select class="f" data-tkf="proj" aria-label="Projekt"><option value="">Alle Projekte</option>'+act.concat(A().projects.filter(function(p){ return p.status==="abgeschlossen"; })).map(function(p){ return '<option value="'+esc(p.id)+'"'+(UI.tkProj===p.id?" selected":"")+'>'+esc(p.name)+(p.status==="abgeschlossen"?" (abgeschlossen)":"")+'</option>'; }).join("")+'</select>')+
    '<select class="f" data-tkf="prio" aria-label="Priorität"><option value="">Jede Priorität</option><option value="hoch"'+(UI.tkPrio==="hoch"?" selected":"")+'>Hoch und dringend</option><option value="dringend"'+(UI.tkPrio==="dringend"?" selected":"")+'>Nur dringend</option></select>'+
    '<input class="f tk-q" type="search" data-tkf="q" data-keepfocus="tkq" placeholder="Aufgabe suchen …" value="'+esc(UI.tkQ)+'" aria-label="Aufgaben filtern"></div>';
  var fp=UI.tkProj&&proj(UI.tkProj);
  if(fp) bar+=projBar(fp);
  var add='<div class="tk-new">'+F.taskAdd()+'</div>';
  if(UI.tkView!=="board") return head+'<div class="tk-wrap">'+add+bar+zeitListe(l)+'</div>';
  if(window.innerWidth<=900) return head+'<div class="tk-wrap">'+add+mobileBoard(l,s,bar)+'</div>';
  return head+'<div class="tk-wrap">'+add+bar+board(l)+'</div>';
}
/* Ausgewählter Auftrag: Kunde, Belege und direkt Angebot/Rechnung schreiben (egal in welcher Spalte die Aufgaben stehen) */
function projBar(p){ var ld=leadOf(p), nd=docsOf(p).length;
  return '<div class="tk-pbar" style="--pc:'+PCOL[p.color||0]+'"><span class="sw"></span><div class="tk-pbi"><b>'+esc(p.name)+'</b><small>'+esc([p.customer||(ld&&(ld.company||ld.name))||"ohne Kunde",p.status!=="aktiv"?p.status:"",nd?nd+" Beleg"+(nd===1?"":"e"):""].filter(Boolean).join(" · "))+'</small></div>'+
    '<div class="tk-pbb"><button type="button" class="btn sm" data-act="tkoffer:'+esc(p.id)+'">'+F.svg("offer")+'Angebot schreiben</button><button type="button" class="btn sm" data-act="tkinvoice:'+esc(p.id)+'">'+F.svg("euro")+'Rechnung schreiben</button><button type="button" class="btn sm" data-act="tkprojedit:'+esc(p.id)+'">Auftrag öffnen</button></div></div>'; }
/* Handy: Status als Chips, darunter die Karten in voller Breite (statt seitlich wischbarem Board) */
function mobileBoard(l,s,bar){
  var cur=UI.tkMCol||"offen", cnt={}; COLS.forEach(function(c){ cnt[c[0]]=l.filter(function(t){ return t.status===c[0]; }).length; });
  var all=sortCol(cur,l.filter(function(t){ return t.status===cur; })), shown=cur==="erledigt"&&!UI.tkDoneAll?all.slice(0,15):all;
  return bar+
    '<div class="tk-chips" role="toolbar" aria-label="Status">'+COLS.map(function(c){ return '<button type="button" data-act="tkmcol:'+c[0]+'"'+(cur===c[0]?' aria-current="true"':'')+'><span class="dot" style="background:'+c[2]+'"></span>'+c[1]+(cnt[c[0]]?'<em class="num">'+cnt[c[0]]+'</em>':'')+'</button>'; }).join("")+'</div>'+
    '<div class="tk-cards tkm-cards" data-tkcol="'+cur+'">'+(shown.map(card).join("")||'<div class="tk-none">'+F.svg("checkCircle")+'<span>Keine Aufgaben in „'+esc((COLS.find(function(c){ return c[0]===cur; })||[0,""])[1])+'“</span></div>')+(all.length>shown.length?'<button type="button" class="link" data-act="tkdoneall">Alle '+all.length+' anzeigen</button>':'')+'</div>';
}
F.action("tkmcol",function(c){ UI.tkMCol=c; F._forceRender=true; F.render(); });
function board(l){
  return '<div class="tk-board">'+COLS.map(function(c){ var all=sortCol(c[0],l.filter(function(t){ return t.status===c[0]; })), shown=c[0]==="erledigt"&&!UI.tkDoneAll?all.slice(0,15):all;
    return '<section class="tk-col" data-tkcol="'+c[0]+'"><div class="tk-ch"><span class="dot" style="background:'+c[2]+'"></span><b>'+c[1]+'</b><span class="cnt num">'+all.length+'</span><button type="button" class="tk-add" data-act="tknew:'+c[0]+'" aria-label="Aufgabe in „'+c[1]+'“ anlegen" title="Neue Aufgabe">+</button></div>'+
      '<div class="tk-cards">'+(shown.map(card).join("")||'<div class="tk-none">Keine Aufgaben</div>')+(all.length>shown.length?'<button type="button" class="link" data-act="tkdoneall">Alle '+all.length+' anzeigen</button>':'')+'</div></section>'; }).join("")+'</div>';
}
/* ---------- Aufgaben-Dialog ---------- */
var DR=null, OFB=false;
/* Druckanfrage (Kontaktformular/Druckshop) → Antwortvorschlag mit Shop-Link, vom Server beim Eingang erstellt (t.offer) – Klick öffnet die Antwort-Mail, nichts wird gesendet (Simon 26.11.2026) */
function th(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g,"."); }
function offerBlock(t){
  var o=t.offer, re='<button type="button" class="btn sm" data-act="tkofgen:'+esc(t.id)+'"'+(OFB?' disabled':'')+'>'+(OFB?"Erstelle …":o?"Neu erstellen":"Vorschlag erstellen")+'</button>';
  if(!o) return '<div class="tk-of"><div class="tk-ofh"><b>Antwort mit Shop-Link</b>'+re+'</div><span class="mu">'+(OFB?"Die KI stellt die Ausführung ein …":"Noch kein Vorschlag erstellt.")+'</span></div>';
  if(!o.ok) return '<div class="tk-of bad"><div class="tk-ofh"><b>Kein Shop-Angebot möglich</b>'+re+'</div><span>'+esc((o.reasons||[]).join(" ")||"Keine Druckanfrage für den Shop erkannt.")+'</span></div>';
  return '<div class="tk-of"><div class="tk-ofh"><b>Antwort mit Shop-Link</b><span class="mu">'+(o.company?"Firma · netto + 20 % USt":"Privat · inkl. 20 % USt")+'</span></div>'+
    (o.items||[]).map(function(i){ return '<div class="tk-ofi"><b>'+esc(i.title)+'</b>'+(i.variants||[]).map(function(v){ return '<div class="tk-ofv"><span>'+(v.label?esc(v.label)+' · ':'')+(v.sep>1?v.sep+' × ':'')+th(v.copies)+' Stk.'+(v.motifs>1?' · '+v.motifs+' Motive':'')+'</span><b>'+(o.company?F.eur(v.net)+' netto':F.eur(v.gross))+'</b><a href="'+esc(v.link)+'" target="_blank" rel="noopener">Link</a></div>'; }).join("")+((i.notes||[]).length?'<small class="mu">'+i.notes.map(esc).join(" ")+'</small>':'')+'</div>'; }).join("")+
    ((o.reasons||[]).length?'<small class="mu">'+o.reasons.map(esc).join(" ")+'</small>':'')+
    '<div class="tk-ofh"><button type="button" class="btn primary sm" data-act="tkofferuse:'+esc(t.id)+'">Antwort mit Link</button>'+re+'</div></div>';
}
F.action("tkofgen",function(id){ OFB=true; var el=document.getElementById("tkOffer"), t0=A().tasks.find(function(x){ return x.id===id; }); if(el&&t0) el.innerHTML=offerBlock(t0);
  F.api("/admin/api/auftraege/offer",{body:{id:id}}).then(function(j){ OFB=false; var t=A().tasks.find(function(x){ return x.id===id; }); if(j&&j.ok&&t){ t.offer=j.offer; if(DR&&DR.id===id) DR.offer=j.offer; } else F.toast((j&&j.error)||"Vorschlag fehlgeschlagen",true); var e2=document.getElementById("tkOffer"); if(e2&&t) e2.innerHTML=offerBlock(t); }).catch(function(e){ OFB=false; F.toast(e.message,true); }); });
/* Vorbereitete Antwort zu einer Anfrage: fertiger Shop-Vorschlag des Servers oder der letzte Kommentar „Antwortvorschlag: …“ (schreibt die geplante Claude-Aufgabe) */
var DRAFT_RX=/^Antwortvorschlag:\s*/;
function draftText(t){ if(t.offer&&t.offer.ok&&t.offer.text) return ""; var c=(t.comments||[]).filter(function(x){ return DRAFT_RX.test(x.text||""); }).pop(); return c?c.text.replace(DRAFT_RX,""):""; }
function taskMail(t){ return (t.offerSrc&&t.offerSrc.email)||((String(t.notes||"").match(/[^\s·<>@]+@[^\s·<>@]+\.[a-z]{2,}/i)||[""])[0]); }
F.action("tkdraftuse",function(id){ var t=A().tasks.find(function(x){ return x.id===id; }), x=t&&draftText(t); if(!x) return;
  F.closeModal(); F.compose({title:"Antworten",to:taskMail(t),subject:"AW: Ihre Anfrage"+(t.offerSrc&&t.offerSrc.topic?" – "+t.offerSrc.topic:""),text:x}); F.toast("Antwort vorbereitet – prüfen und senden"); });
F.action("tkdone1",function(id){ F.actions.tkmove1(id+"|erledigt"); });
F.action("tkmove1",function(v){ var a=String(v).split("|"), id=a[0], x=A().tasks.find(function(y){ return y.id===id; }); if(!x||x.print) return; var prev=x.status;
  api("task.move",{id:id,status:a[1]}).then(function(j){ if(j&&j.ok) F.toast(a[1]==="erledigt"?"Erledigt ✓":"Als beantwortet markiert",false,"Rückgängig",function(){ api("task.move",{id:id,status:prev}); }); }); });
F.action("tkofferuse",function(id){ var t=A().tasks.find(function(x){ return x.id===id; }), o=t&&t.offer, s=(t&&t.offerSrc)||{}; if(!o||!o.text) return;
  var to=s.email||((String(t.notes||"").match(/[^\s·<>@]+@[^\s·<>@]+\.[a-z]{2,}/i)||[""])[0]);
  F.closeModal(); F.compose({title:"Antworten",to:to,subject:"AW: Ihre Anfrage"+(s.topic?" – "+s.topic:""),text:o.text}); F.toast("Antwort mit Shop-Link vorbereitet – prüfen und senden"); });
F.css(".tk-of{border:0;border-radius:16px;padding:12px 14px;display:grid;gap:6px;background:var(--glow-soft);font-size:13.5px;margin-bottom:10px;min-width:0;overflow-wrap:anywhere}.tk-of.bad{background:var(--warn-soft)}.tk-of .tk-ofh b{font-weight:800}"+
  ".tk-ofh{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}.tk-ofi{display:grid;gap:3px;border-top:1px solid color-mix(in srgb,var(--line) 70%,transparent);padding-top:8px}.tk-ofv{display:flex;gap:10px;flex-wrap:wrap;align-items:baseline}.tk-ofv b{font-weight:600}");
function openTask(id,status,pre){
  var t=id?A().tasks.find(function(x){ return x.id===id; }):null; if(id&&!t){ F.toast("Aufgabe nicht gefunden",true); return; }
  DR=t?JSON.parse(JSON.stringify(t)):Object.assign({id:"",title:"",projectId:UI.tkProj||"",status:status||"offen",prio:"normal",due:"",notes:"",checklist:[],comments:[]},pre||{});
  var P0=proj(DR.projectId), lead0=(DR.leadId&&leads().find(function(l){ return l.id===DR.leadId; }))||(P0&&leadOf(P0));
  var projs=A().projects.filter(function(p){ return p.status!=="abgeschlossen"||p.id===DR.projectId; });
  F.modal('<form class="tk-dlg" data-form="tksave"><div class="tk-dh"><h2>'+(t?"Aufgabe bearbeiten":"Neue Aufgabe")+'</h2>'+F.btnClose()+'</div>'+
    (t&&t.print?printBlock(t):'')+(t&&!t.print&&(t.offer||t.offerSrc||/^Anfrage:/.test(t.title||""))?'<div id="tkOffer">'+offerBlock(t)+'</div>':'')+
    '<label class="fl">Titel<input class="f" name="title" required maxlength="200" value="'+esc(DR.title)+'"'+(t?"":" autofocus")+' placeholder="z. B. Startseite Entwurf an Kunden schicken"></label>'+
    '<div class="tk-g3"><label class="fl">Auftrag<select class="f" name="projectId"><option value="">— ohne Auftrag —</option>'+projs.map(function(p){ return '<option value="'+esc(p.id)+'"'+(DR.projectId===p.id?" selected":"")+'>'+esc(p.name)+'</option>'; }).join("")+'</select></label>'+
    (DR.print?'<div class="fl">Status<input type="hidden" name="status" value="'+esc(DR.status)+'"><span class="tk-ro">'+esc((COLS.find(function(c){ return c[0]===DR.status; })||[,""])[1])+' <small class="mu">(von der Druck-Seite)</small></span></div>':
    '<div class="fl">Status<div class="tk-seg" role="radiogroup" aria-label="Status">'+COLS.map(function(c){ return '<label><input type="radio" name="status" value="'+c[0]+'"'+(DR.status===c[0]?" checked":"")+'><span><i style="background:'+c[2]+'"></i>'+c[1]+'</span></label>'; }).join("")+'</div></div>')+
    '<div class="fl">Priorität<div class="tk-seg" role="radiogroup" aria-label="Priorität">'+Object.keys(PRIO).map(function(k){ return '<label class="'+PRIO[k][1]+'"><input type="radio" name="prio" value="'+k+'"'+(DR.prio===k?" checked":"")+'><span>'+PRIO[k][0]+'</span></label>'; }).join("")+'</div></div></div>'+
    '<div class="tk-g3"><label class="fl">Frist<input class="f" type="date" name="due" value="'+esc(DR.due||"")+'"></label><div class="fl tk-quick"><span>Schnell</span><div><button type="button" class="btn sm" data-act="tkdue:0">Heute</button><button type="button" class="btn sm" data-act="tkdue:1">Morgen</button><button type="button" class="btn sm" data-act="tkdue:7">+1 Woche</button><button type="button" class="btn sm" data-act="tkdue:x">Keine</button></div></div></div>'+
    '<div class="fl">Checkliste<div id="tkCl">'+clHtml()+'</div><div class="tk-cladd"><input class="f" id="tkClNew" placeholder="Punkt hinzufügen …" maxlength="200"><button type="button" class="btn" data-act="tkcladd">Hinzufügen</button></div></div>'+
    '<label class="fl">Notizen<textarea class="f" name="notes" rows="3" maxlength="4000" placeholder="Details, Links, Zugangsinfos …">'+esc(DR.notes||"")+'</textarea></label>'+
    (DR.mailRef||lead0||t?'<div class="tk-links">'+(DR.mailRef?'<button type="button" class="btn sm tk-lk" data-act="tkmail" title="'+esc(DR.mailRef.subject||"Mail öffnen")+'">'+F.svg("post")+'<span>Mail: '+esc(String(DR.mailRef.subject||"öffnen").slice(0,60))+'</span></button>':'')+(lead0?'<button type="button" class="btn sm tk-lk" data-act="tklead:'+esc(lead0.id)+'">'+F.svg("user")+'<span>Kundenakte: '+esc(lead0.company||lead0.name)+'</span></button>':'')+(t?'<button type="button" class="btn sm tk-lk" data-act="tktermin">'+F.svg("kal")+'<span>Als Termin eintragen</span></button>':'')+
      (t&&!t.print?'<button type="button" class="btn sm tk-lk" data-act="tktaskbill:offer">'+F.svg("offer")+'<span>Angebot schreiben</span></button><button type="button" class="btn sm tk-lk" data-act="tktaskbill:invoice">'+F.svg("euro")+'<span>Rechnung schreiben</span></button>':'')+'</div>':'')+
    (t?'<div class="fl">Kommentare<div class="tk-cm">'+((t.comments||[]).slice().reverse().map(function(c){ return '<div><small>'+esc(new Date(c.at).toLocaleString("de-AT",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}))+'</small><p>'+esc(c.text)+'</p></div>'; }).join("")||'<span class="mu">Noch keine Kommentare.</span>')+'</div><div class="tk-cladd"><input class="f" id="tkCmNew" placeholder="Kommentar schreiben …" maxlength="2000"><button type="button" class="btn" data-act="tkcomment">Senden</button></div></div>':'')+
    '<div class="foot">'+(t?'<button type="button" class="btn bad-t" data-act="tkdel:'+esc(t.id)+'">Löschen</button>':'<span></span>')+'<div class="btns"><button type="button" class="btn" data-closemodal>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></div></div></form>',"wide");
}
function clHtml(){ return (DR.checklist||[]).map(function(c,i){ return '<div class="tk-cli'+(c.done?" on":"")+'"><input type="checkbox" data-tkcl="'+i+'"'+(c.done?" checked":"")+' aria-label="Erledigt"><span>'+esc(c.t)+'</span><button type="button" class="x" data-act="tkcldel:'+i+'" aria-label="Punkt entfernen">×</button></div>'; }).join("")||'<div class="mu tk-none2">Noch keine Punkte – Teilschritte machen den Fortschritt auf der Karte sichtbar.</div>'; }
function clRefresh(){ var el=document.getElementById("tkCl"); if(el) el.innerHTML=clHtml(); }
function clAdd(){ var i=document.getElementById("tkClNew"); if(!i||!i.value.trim()) return; DR.checklist.push({t:i.value.trim().slice(0,200),done:false}); i.value=""; clRefresh(); i.focus(); }
F.action("tkcladd",clAdd);
F.action("tkcldel",function(i){ DR.checklist.splice(+i,1); clRefresh(); });
F.listen("change","[data-tkcl]",function(el){ var i=+el.getAttribute("data-tkcl"); if(DR&&DR.checklist[i]){ DR.checklist[i].done=el.checked; el.parentNode.classList.toggle("on",el.checked); } });
F.listen("keydown","#tkClNew",function(el,e){ if(e.key==="Enter"){ e.preventDefault(); clAdd(); } });
F.listen("keydown","#tkCmNew",function(el,e){ if(e.key==="Enter"){ e.preventDefault(); F.actions.tkcomment(); } });
F.action("tkdue",function(v){ var f=document.querySelector(".tk-dlg"); if(!f) return; f.due.value=v==="x"?"":addDays(today(),+v); });
F.form("tksave",function(f){
  var x={id:DR.id||undefined,title:f.title.value,projectId:f.projectId.value,status:f.status.value,prio:f.prio.value,due:f.due.value,notes:f.notes.value,checklist:DR.checklist,mailRef:DR.mailRef||undefined,leadId:DR.leadId||undefined};   /* leadId: Aufgabe erscheint in der Kundenakte */
  var pending=document.getElementById("tkClNew"); if(pending&&pending.value.trim()) x.checklist=x.checklist.concat([{t:pending.value.trim(),done:false}]);
  var isNew=!DR.id, lid=DR.leadId||"";
  api("task.save",{task:x}).then(function(j){ if(j&&j.ok){ F.closeModal(); var ld=isNew&&lid&&leads().find(function(l){ return l.id===lid; });
    if(ld&&F.openLead) F.toast("Aufgabe angelegt",false,"Kundenakte",function(){ F.actions.tklead(ld.id); }); else F.toast(isNew?"Aufgabe angelegt":"Gespeichert"); } });
});
F.action("tkcomment",function(){ var i=document.getElementById("tkCmNew"); if(!i||!i.value.trim()||!DR||!DR.id) return; var id=DR.id;
  api("task.comment",{id:id,text:i.value}).then(function(j){ if(j&&j.ok){ var keep={title:document.querySelector(".tk-dlg").title.value}; openTask(id); var f=document.querySelector(".tk-dlg"); if(f) f.title.value=keep.title; } }); });
F.action("tkdel",function(id){ F.confirm("Diese Aufgabe wirklich löschen?","Löschen",function(){ api("task.delete",{id:id}).then(function(j){ if(j&&j.ok){ F.closeModal(); F.toast("Aufgabe gelöscht – 30 Tage im Papierkorb",false,"Rückgängig",function(){ api("task.restore",{id:id}).then(function(r){ if(r&&r.ok) F.toast("Wiederhergestellt"); }); }); } }); },true); });
/* Papierkorb: gelöschte Aufgaben der letzten 30 Tage wiederherstellen */
F.action("tktrash",function(){ var tr=(F.D.auftraege&&F.D.auftraege.trash)||[];
  F.modal('<div class="stackf"><div class="row-between"><h2 style="font-size:20px">Papierkorb</h2>'+F.btnClose()+'</div>'+(tr.length?'<p class="muted" style="margin:0">Gelöschte Aufgaben bleiben 30 Tage hier.</p>'+tr.map(function(x){ return '<div class="row-between" style="gap:10px;border-top:1px solid var(--line);padding-top:8px"><span style="min-width:0"><b>'+esc(x.task.title)+'</b><br><small class="muted">gelöscht am '+esc(new Date(x.at).toLocaleString("de-AT",{day:"numeric",month:"numeric",hour:"2-digit",minute:"2-digit"}))+'</small></span><button type="button" class="btn sm" data-act="tkrestore:'+esc(x.task.id)+'">Wiederherstellen</button></div>'; }).join(""):'<p class="muted">Der Papierkorb ist leer.</p>')+'</div>',"narrow"); });
F.action("tkrestore",function(id){ api("task.restore",{id:id}).then(function(r){ if(r&&r.ok){ F.closeModal(); F.toast("Wiederhergestellt"); } }); });
F.action("tknew",function(st){ if(F.current!=="auftraege") F.go("auftraege"); openTask("",st||"offen"); });
F.action("tkopen",function(id){ if(F.current!=="auftraege") F.go("auftraege"); openTask(id); });
F.action("tkview",function(v){ UI.tkView=v==="board"?"board":"list"; F.ls("fsc_tk_view2",UI.tkView); F.render(); });
F.action("tkdoneall",function(){ UI.tkDoneAll=true; F.render(); });
F.listen("click",".tk-card",function(el,e){ if(e.target.closest("[data-act]")) return; openTask(el.getAttribute("data-tk")); });
F.listen("keydown",".tk-card",function(el,e){ if(e.target===el&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); openTask(el.getAttribute("data-tk")); } });
F.listen("click",".tk-lrow",function(el,e){ if(e.target.closest("select")) return; openTask(el.getAttribute("data-tk")); });
F.listen("keydown",".tk-lrow",function(el,e){ if(e.target===el&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); openTask(el.getAttribute("data-tk")); } });
F.listen("change","[data-tkst]",function(el){ var id=el.getAttribute("data-tkst"), t=A().tasks.find(function(x){ return x.id===id; }); if(t&&t.print) return printMove(t,el.value); api("task.move",{id:id,status:el.value}); });
F.listen("change","[data-tkf]",function(el){ var k=el.getAttribute("data-tkf"); if(k==="proj") UI.tkProj=el.value; else if(k==="prio") UI.tkPrio=el.value; F.render(); });
F.listen("input","[data-tkf=q]",function(el){ UI.tkQ=el.value; F.render(); });

/* ---------- Drag & Drop zwischen den Spalten ---------- */
var dragId=null;
F.listen("dragstart",".tk-card",function(el,e){ dragId=el.getAttribute("data-tk"); el.classList.add("dragging"); try{ e.dataTransfer.effectAllowed="move"; e.dataTransfer.setData("text/plain",dragId); }catch(x){} });
F.listen("dragover",".tk-col",function(el,e){ if(!dragId) return; e.preventDefault(); document.querySelectorAll(".tk-col.over").forEach(function(c){ if(c!==el) c.classList.remove("over"); }); el.classList.add("over"); });
F.listen("drop",".tk-col",function(el,e){ if(!dragId) return; e.preventDefault(); var st=el.getAttribute("data-tkcol"), id=dragId, t=A().tasks.find(function(x){ return x.id===id; }); dragId=null; el.classList.remove("over");
  if(t&&t.print&&t.status!==st) return printMove(t,st);
  if(t&&t.status!==st){ t.status=st; F.render(); api("task.move",{id:id,status:st}).then(function(j){ if(j&&j.ok&&st==="erledigt") F.toast("Erledigt ✓"); }); } });
document.addEventListener("dragend",function(){ dragId=null; document.querySelectorAll(".tk-col.over,.tk-card.dragging").forEach(function(c){ c.classList.remove("over"); c.classList.remove("dragging"); }); });

/* ---------- Aufträge verwalten ---------- */
function projModal(){ var P=A().projects.slice().sort(function(a,b){ return (a.status==="abgeschlossen")-(b.status==="abgeschlossen")||String(a.name).localeCompare(String(b.name),"de"); });
  F.modal('<div class="tk-dh"><h2>Aufträge</h2>'+F.btnClose()+'</div><div class="tk-pl">'+(P.map(function(p){ var n=A().tasks.filter(function(t){ return t.projectId===p.id; }), o=n.filter(function(t){ return t.status!=="erledigt"; }).length;
      return '<div class="tk-pr'+(p.status==="abgeschlossen"?" off":"")+'"><span class="sw" style="background:'+PCOL[p.color||0]+'"></span><div><b>'+esc(p.name)+'</b><small>'+esc([p.customer,p.status==="aktiv"?"":p.status==="pausiert"?"pausiert":"abgeschlossen",o+" offen / "+n.length+" Aufgaben",p.due?"bis "+F.de(p.due):""].filter(Boolean).join(" · "))+'</small></div><button type="button" class="btn sm" data-act="tkprojedit:'+esc(p.id)+'">Bearbeiten</button></div>'; }).join("")||'<p class="mu">Noch keine Aufträge.</p>')+'</div>'+
    '<div class="foot"><span></span><button type="button" class="btn primary" data-act="tkprojnew">+ Neuer Auftrag</button></div>',"narrow"); }
function projEdit(id,pre){ var p=id?proj(id):null, x=p||Object.assign({name:"",customer:"",color:A().projects.length%PCOL.length,status:"aktiv",due:"",note:"",leadId:""},pre||{}), ld=leadOf(x);
  var leads=((F.D&&F.D.leads)||[]).map(function(l){ return l.company||l.name; }).filter(Boolean).filter(function(v,i,a){ return a.indexOf(v)===i; }).slice(0,300);
  F.modal('<form class="tk-dlg" data-form="tkprojsave"><input type="hidden" name="id" value="'+esc(x.id||"")+'"><input type="hidden" name="leadId" value="'+esc(x.leadId||(ld?ld.id:""))+'"><div class="tk-dh"><h2>'+(p?"Auftrag bearbeiten":"Neuer Auftrag")+'</h2>'+F.btnClose()+'</div>'+
    (p?'<div class="tk-links">'+(ld?'<button type="button" class="btn sm tk-lk" data-act="tklead:'+esc(ld.id)+'">'+F.svg("user")+'<span>Kundenakte</span></button>':'')+'<button type="button" class="btn sm" data-act="tkoffer:'+esc(p.id)+'">Angebot schreiben</button><button type="button" class="btn sm" data-act="tkinvoice:'+esc(p.id)+'">Rechnung schreiben</button><button type="button" class="btn sm" data-act="tknewin:'+esc(p.id)+'">+ Aufgabe</button></div>':'')+
    '<label class="fl">Name<input class="f" name="name" required maxlength="120" autofocus value="'+esc(x.name)+'" placeholder="z. B. Website Relaunch Muster GmbH"></label>'+
    '<label class="fl">Kunde<input class="f" name="customer" maxlength="160" list="tkLeads" value="'+esc(x.customer||"")+'" placeholder="Firma oder Name"><datalist id="tkLeads">'+leads.map(function(v){ return '<option value="'+esc(v)+'">'; }).join("")+'</datalist></label>'+
    '<div class="tk-g3"><label class="fl">Status<select class="f" name="status"><option value="aktiv"'+(x.status==="aktiv"?" selected":"")+'>Aktiv</option><option value="pausiert"'+(x.status==="pausiert"?" selected":"")+'>Pausiert</option><option value="abgeschlossen"'+(x.status==="abgeschlossen"?" selected":"")+'>Abgeschlossen</option></select></label>'+
    '<label class="fl">Abgabe (optional)<input class="f" type="date" name="due" value="'+esc(x.due||"")+'"></label><div class="fl">Farbe<div class="tk-cols">'+PCOL.map(function(c,i){ return '<label><input type="radio" name="color" value="'+i+'"'+((x.color||0)===i?" checked":"")+'><span style="background:'+c+'"></span></label>'; }).join("")+'</div></div></div>'+
    '<label class="fl">Notiz<textarea class="f" name="note" rows="2" maxlength="2000">'+esc(x.note||"")+'</textarea></label>'+
    (p?'<div class="fl">Angebote &amp; Rechnungen<div id="tkDocs" class="tk-docs">'+projDocsHtml(p)+'</div></div>':'')+
    '<div class="foot">'+(p?'<button type="button" class="btn bad-t" data-act="tkprojdel:'+esc(p.id)+'">Löschen</button>':'<button type="button" class="btn" data-act="tkprojects">Zurück</button>')+'<div class="btns"><button type="button" class="btn" data-closemodal>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></div></div></form>',"narrow");
  /* Angebote noch nicht geladen → Status nachtragen, ohne den Dialog neu aufzubauen */
  if(p&&docsOf(p).some(function(d){ return d.kind==="offer"; })&&F.OFF&&!F.OFF.list&&F.offersLoad) F.offersLoad(false).then(function(){ var el=document.getElementById("tkDocs"), pp=proj(p.id); if(el&&pp) el.innerHTML=projDocsHtml(pp); }); }
/* ---------- Angebote & Rechnungen am Auftrag (project.docs; fehlt das Feld → alter Server, nur Hinweis) ---------- */
function docsOf(p){ return p&&Array.isArray(p.docs)?p.docs:[]; }
function docKey(d){ return String((d&&(d.docId||d.id))||""); }
/* Aufträge, die einen Beleg enthalten; kind "invoice" (Standard) oder "offer" – Angebots- und Rechnungsnummern können gleich sein */
F.projectsOfDoc=function(id,kind){ id=String(id||""); kind=kind||"invoice"; if(!id) return [];
  return A().projects.filter(function(p){ return docsOf(p).some(function(d){ return docKey(d)===id&&(d.kind||"invoice")===kind; }); }); };
function docRow(pid,kind,id,label,tag,sub){ var isO=kind==="offer";
  return '<div class="tk-dr"><button type="button" class="tk-lr" data-act="'+(isO?"offpdf:":"fin:invd:")+esc(id)+'"><span class="sw" style="background:'+(isO?"var(--info)":"var(--ok)")+'"></span><span><b>'+label+' '+tag+'</b>'+(sub?'<small>'+sub+'</small>':'')+'</span></button>'+
    '<button type="button" class="btn icon sm" data-act="tkdocunlink:'+esc(pid)+'|'+kind+'|'+esc(id)+'" aria-label="Verknüpfung lösen" title="Verknüpfung mit dem Auftrag lösen">×</button></div>'; }
function projDocsHtml(p){ var D=docsOf(p), inv=(F.D&&F.D.sev&&F.D.sev.invoices)||[], offs=F.OFF&&F.OFF.list, eur=F.eur, sum={off:0,inv:0,paid:0}, miss=0;
  if(!D.length) return '<span class="mu">Noch keine. „Angebot schreiben“ und „Rechnung schreiben“ hier im Auftrag merken sich den Beleg automatisch.</span>';
  var rows=D.slice().sort(function(a,b){ return (+b.at||0)-(+a.at||0); }).map(function(d){ var id=docKey(d);
    if(d.kind==="offer"){ var o=offs&&offs.find(function(x){ return x.id===id; }); if(o&&o.status!==100&&o.status!==300) sum.off+=+o.net||0; if(!o&&offs) miss++;
      return docRow(p.id,"offer",id,"Angebot "+esc((o&&o.nr)||d.nr||""),o&&F.offTag?F.offTag(o):'<span class="tag grey">'+(offs?"nicht gefunden":F.OFF&&F.OFF.err?"nicht geladen":"lädt …")+'</span>',o?F.de(o.date)+' · netto <span class="num money">'+eur(o.net)+'</span>':''); }
    var i=inv.find(function(x){ return x.id===id; }), s=i&&F.invState?F.invState(i):null; if(!i) miss++;
    if(i&&!i.cancelled&&i.type!=="SR"&&i.status!==100){ var net=+i.net||0; sum.inv+=net; sum.paid+=i.status===1000?net:(+i.gross>0?net*Math.min(1,(+i.paid||0)/(+i.gross)):0); }   /* nur Anzeige */
    return docRow(p.id,"invoice",id,"Rechnung "+esc((i&&i.nr)||d.nr||"Entwurf"),s?'<span class="tag '+s[0]+'">'+s[1]+'</span>':'<span class="tag grey">Status unbekannt</span>',i?F.de(i.date)+' · netto <span class="num money">'+eur(i.net)+'</span>':''); }).join("");
  return rows+'<div class="tk-dsum">Netto: angeboten <span class="num money">'+eur(sum.off)+'</span> · verrechnet <span class="num money">'+eur(sum.inv)+'</span> · bezahlt <span class="num money">'+eur(Math.round(sum.paid*100)/100)+'</span>'+(miss?' <span class="mu">('+miss+' nicht in den aktuellen Listen)</span>':'')+'</div>'; }
F.action("tkdocunlink",function(v){ var a=String(v||"").split("|"); if(a.length<3) return;
  F.confirm("Verknüpfung mit dem Auftrag lösen? Der Beleg selbst bleibt unverändert.","Lösen",function(){ api("project.unlink",{id:a[0],kind:a[1],docId:a[2]}).then(function(){ if(proj(a[0])) projEdit(a[0]); }); }); });
F.action("tkprojects",projModal);
F.action("tkprojnew",function(){ projEdit(""); });
F.action("tkprojedit",projEdit);
F.form("tkprojsave",function(f){ var c=f.querySelector('input[name=color]:checked');
  var ld=leadOf({customer:f.customer.value,leadId:f.leadId.value}), old=f.id.value?proj(f.id.value):null;
  /* Buchhaltungs-Kontakt behalten, solange der Kunde gleich bleibt; sonst den des Leads (ältere Server ignorieren das Feld) */
  var cid=(old&&old.contactId&&F.normName(old.customer)===F.normName(f.customer.value)?String(old.contactId):"")||(ld&&ld.contactId?String(ld.contactId):"");
  api("project.save",{project:{id:f.id.value||undefined,name:f.name.value,customer:f.customer.value,status:f.status.value,due:f.due.value,note:f.note.value,color:c?c.value:0,leadId:ld?ld.id:"",contactId:cid}}).then(function(j){ if(j&&j.ok){ F.toast("Auftrag gespeichert"); if(!f.id.value) UI.tkProj=j.id; projModal(); } }); });
F.action("tkprojdel",function(id){ F.confirm("Diesen Auftrag löschen?","Löschen",function(){ api("project.delete",{id:id}).then(function(j){ if(j&&j.ok){ if(UI.tkProj===id) UI.tkProj=""; projModal(); } else projEdit(id); }); },true); });

/* ---------- Verbindungen: Kunden, Mails, Kalender, Rechnungen ---------- */
function leads(){ return (F.D&&F.D.leads)||[]; }
function leadOf(p){ if(!p) return null; var L=leads(); if(p.leadId){ var a=L.find(function(l){ return l.id===p.leadId; }); if(a) return a; }
  var c=String(p.customer||"").trim().toLowerCase(); return c?L.find(function(l){ return String(l.company||"").trim().toLowerCase()===c||String(l.name||"").trim().toLowerCase()===c; })||null:null; }
function leadProjects(id){ var l=leads().find(function(x){ return x.id===id; }); return l?A().projects.filter(function(p){ var ld=leadOf(p); return ld&&ld.id===l.id; }):[]; }
F.tkLeadProjects=leadProjects;
/* offene Aufgaben, die direkt an einem Lead hängen (Anfrage, „nächster Schritt“, aus Mail) */
F.tkLeadTasks=function(lid){ return lid?A().tasks.filter(function(t){ return t.leadId===lid&&t.status!=="erledigt"; }).sort(function(a,b){ return (a.due||"9999").localeCompare(b.due||"9999"); }):[]; };
F.tkLeadHtml=function(l){ var P=leadProjects(l.id), T=F.tkLeadTasks(l.id); if(!P.length&&!T.length) return '';
  return (P.length?'<div><div class="sec-t">Aufträge</div>'+P.map(function(p){ var T=A().tasks.filter(function(t){ return t.projectId===p.id; }), o=T.filter(function(t){ return t.status!=="erledigt"; }), nx=o.filter(function(t){ return t.due; }).sort(function(a,b){ return a.due.localeCompare(b.due); })[0], nd=docsOf(p).length;
    return '<button type="button" class="tk-lr" data-act="tkprojopen:'+esc(p.id)+'"><span class="sw" style="background:'+PCOL[p.color||0]+'"></span><span><b>'+esc(p.name)+'</b><small>'+(o.length?o.length+" offen":"alles erledigt")+(nx?" · nächste Frist "+esc(dueLabel(nx.due)):"")+(nd?" · "+nd+" Beleg"+(nd===1?"":"e"):"")+(p.status!=="aktiv"?" · "+esc(p.status):"")+'</small></span></button>'; }).join("")+'</div>':'')+
    (T.length?'<div><div class="sec-t">Offene Aufgaben</div>'+T.slice(0,6).map(function(t){ var p=proj(t.projectId);
      return '<button type="button" class="tk-lr" data-act="tkopen:'+esc(t.id)+'"><span class="sw" style="background:'+(p?PCOL[p.color||0]:"var(--ink-3)")+'"></span><span><b>'+esc(t.title)+'</b><small>'+(t.due?'<span class="tk-due '+dueCls(t)+'">'+esc(dueLabel(t.due))+'</span>':'ohne Frist')+(p?' · '+esc(p.name):'')+'</small></span></button>'; }).join("")+
      (T.length>6?'<span class="mu">+ '+(T.length-6)+' weitere</span>':'')+'</div>':''); };
F.action("tkprojfromlead",function(id){ var l=leads().find(function(x){ return x.id===id; }); if(!l) return; F.closeDrawer&&F.closeDrawer(); if(F.current!=="auftraege") F.go("auftraege");
  projEdit("",{name:(l.topic&&l.topic!=="Etwas anderes"?l.topic+" – ":"")+(l.company||l.name),customer:l.company||l.name,leadId:l.id}); });
F.action("tkprojopen",function(id){ F.closeDrawer&&F.closeDrawer(); UI.tkProj=id; F.go("auftraege"); });
F.action("tklead",function(id){ F.closeModal(); if(F.openLead){ if(F.current!=="kunden") F.go("kunden"); F.openLead(id); } });
F.action("tknewin",function(pid){ UI.tkProj=pid; F.closeModal(); openTask("","offen",{projectId:pid}); });
F.action("tkmail",function(){ var r=DR&&DR.mailRef; if(!r) return; F.closeModal(); UI.msel=r.id; UI.mq=r.subject||""; if(F.M&&F.M.serverSearch) F.M.serverSearch(); F.go("post"); });
F.action("tktermin",function(){ if(!DR) return; var t=DR, p=proj(t.projectId); F.closeModal(); if(F.openEventEdit) F.openEventEdit({title:t.title+(p?" · "+p.name:""),notes:t.notes||""},t.due||today()); });
/* Angebot/Rechnung aus dem Auftrag: Kontakt (Auftrag, sonst Lead), Lead-Phase und Auftrag merken sich den Beleg (after), Referenz = Auftragsname (änderbar) */
function bill(pid,kind){ var p=proj(pid); if(!p||!F.openInvoice) return; var ld=leadOf(p), cid=String(p.contactId||(ld&&ld.contactId)||""); F.closeModal();
  var go=function(){ var m=F.metaCached&&F.metaCached(), c=cid&&m?m.contacts.find(function(x){ return String(x.id)===cid; })||null:null;
    var nm=c?c.name:(p.customer||(ld&&(ld.company||ld.name))||""), person=ld&&ld.name&&F.normName(ld.name)!==F.normName(nm)?ld.name:"";
    var pre={title:(kind==="offer"?"Angebot · ":"Rechnung · ")+p.name,contactName:nm,email:(ld&&ld.email)||(c&&c.email)||"",after:{project:{id:p.id}}};
    if(person) pre.address=[nm,person].join("\n");
    if(ld) pre.after.leadId=ld.id;
    if(cid) pre.contactId=cid;   /* greift im Dialog nur, solange der Name unverändert bleibt */
    if(kind==="offer") pre.kind="offer"; else pre.reference=String(p.name||"").slice(0,60);
    F.openInvoice(pre); };
  if(cid&&!(F.metaCached&&F.metaCached())&&F.loadMeta) F.loadMeta(go); else go(); }
F.action("tkoffer",function(pid){ bill(pid,"offer"); });
F.action("tktaskbill",function(kind){ if(!DR) return; var offer=kind==="offer", f=document.querySelector(".tk-dlg"), pid=(f&&f.projectId&&f.projectId.value)||DR.projectId||"";
  if(pid&&proj(pid)) return bill(pid,offer?"offer":"");
  var ld=DR.leadId&&leads().find(function(l){ return l.id===DR.leadId; }); F.closeModal();
  if(ld&&F.actions[offer?"leadoffer":"leadinvoice"]) return F.actions[offer?"leadoffer":"leadinvoice"](ld.id);
  if(offer&&F.openOffer) F.openOffer({title:"Angebot · "+DR.title}); else F.openInvoice(offer?{kind:"offer",title:"Angebot · "+DR.title}:{title:"Rechnung · "+DR.title,reference:String(DR.title||"").slice(0,60)}); });
F.action("tkinvoice",function(pid){ bill(pid,""); });
/* Mail → Aufgabe: Betreff als Titel, Absender als Notiz, Mail verknüpft, Auftrag des Kunden vorausgewählt */
F.tkFromMail=function(m){ if(!m) return;
  var subj=String(m.subject||"").replace(/^\s*((re|aw|wg|fw|fwd)\s*:\s*)+/i,"").trim(), ld=null;
  [m.replyTo,m.from].map(F.normMail).filter(Boolean).some(function(a){   /* Formular-Mails: Kunde steht in „Antwort an“ */
    var hit=leads().filter(function(l){ return F.normMail(l.email)===a; }).sort(function(x,y){ return (x.stage==="verloren")-(y.stage==="verloren")||String(y.updated||y.created||"").localeCompare(String(x.updated||x.created||"")); });
    ld=hit[0]||null; return !!ld; });
  var pr=ld?A().projects.filter(function(p){ var x=leadOf(p); return x&&x.id===ld.id&&p.status!=="abgeschlossen"; })[0]:null;
  if(F.current!=="auftraege") F.go("auftraege");
  openTask("","offen",{title:subj.slice(0,200)||"Mail beantworten",projectId:pr?pr.id:"",leadId:ld?ld.id:"",notes:"Aus Mail von "+(m.fromName?m.fromName+" ":"")+"<"+(m.from||"")+"> vom "+new Date(m.date).toLocaleDateString("de-AT"),
    mailRef:F.mailRef?F.mailRef(m):{id:m.id,account:m.account||"",folder:m.folder||"INBOX",uid:m.uid||0,subject:m.subject||"",from:m.from||""}}); };

/* ---------- für Statusleiste & Suche ---------- */
F.tkOpenDue=function(){ return TV().filter(function(t){ return t.status!=="erledigt"&&t.due; }).map(function(t){ var p=proj(t.projectId); return {id:t.id,title:t.title,due:t.due,project:p?p.name:""}; }); };
F.tkDeadlines=function(n){ return TV().filter(function(t){ return t.status!=="erledigt"&&t.due; }).sort(function(a,b){ return a.due.localeCompare(b.due)||(a.prio==="dringend"?-1:0); }).slice(0,n||6).map(function(t){ var p=proj(t.projectId); return {id:t.id,title:t.title,due:t.due,label:dueLabel(t.due),cls:dueCls(t),color:p?PCOL[p.color||0]:"var(--ink-3)",project:p?p.name:"",prio:t.prio}; }); };
F.tkDueDays=function(){ var o={}; TV().forEach(function(t){ if(t.status!=="erledigt"&&t.due) o[t.due]=(o[t.due]||0)+1; }); return o; };
/* Suche: Aufgaben auch über Auftragsname und Kunde, dazu die Aufträge selbst */
F.searcher(function(q){ q=q.toLowerCase(); return A().tasks.filter(function(t){ var p=proj(t.projectId); return (t.title+" "+(p?p.name+" "+(p.customer||""):"")).toLowerCase().indexOf(q)>-1; }).slice(0,6).map(function(t){ var p=proj(t.projectId); return {group:"Aufgaben",label:t.title,sub:(p?p.name+" · ":"")+(t.due?"fällig "+dueLabel(t.due):"ohne Frist"),act:"tkopen:"+t.id}; }); });
F.searcher(function(q){ q=q.toLowerCase(); return A().projects.filter(function(p){ return (p.name+" "+(p.customer||"")).toLowerCase().indexOf(q)>-1; }).sort(function(a,b){ return (a.status==="abgeschlossen")-(b.status==="abgeschlossen"); }).slice(0,4).map(function(p){
  var o=A().tasks.filter(function(t){ return t.projectId===p.id&&t.status!=="erledigt"; }).length; return {group:"Projekte",label:p.name,sub:[p.customer,o?o+" offen":"",p.status!=="aktiv"?p.status:""].filter(Boolean).join(" · "),act:"tkprojopen:"+p.id}; }); });
/* Heute: fällige Aufgaben – auch Kunden-Aufgaben; nur die automatische „Anfrage: …“-Aufgabe bleibt weg, solange der Lead noch in „Anfrage“ ist (steht dort schon als „Neue Anfrage“) */
function anfrageHidden(x,L){ if(!x.leadId||!/^Anfrage: /.test(x.title||"")) return false; var l=L.find(function(y){ return y.id===x.leadId; }); return !l||(l.stage||"anfrage")==="anfrage"; }
F.feed(function(){ var t=today(), L=leads(); return A().tasks.filter(function(x){ return x.status!=="erledigt"&&x.due&&x.due<=t&&!x.print&&!anfrageHidden(x,L); }).map(function(x){ var p=proj(x.projectId), over=x.due<t, ld=x.leadId?L.find(function(y){ return y.id===x.leadId; }):null;
  /* Anfrage mit fertiger Antwort: ganz oben, ein Klick öffnet die Mail zum Prüfen (gesendet wird nur von Hand) */
  var of=x.status==="offen"&&x.offer&&x.offer.ok&&x.offer.text?x.offer:null, dr=of||x.status!=="offen"?"":draftText(x); if(of||dr){ var it=of&&(of.items||[])[0], v=it&&(it.variants||[])[0];
    return {id:"tk:"+x.id,rank:1.5,sev:over?"warn":"glow",icon:"message",tag:["glow","Antwort fertig"],t:x.title,d:(it?it.title+(v?" · "+(of.company?F.eur(v.net)+" netto":F.eur(v.gross)):"")+" · ":"")+(over?"wartet seit "+F.de(x.due):"heute fällig"),
      acts:[["Antwort ansehen",(of?"tkofferuse:":"tkdraftuse:")+x.id,"primary"],["Aufgabe","tkopen:"+x.id],["Erledigt","tkdone1:"+x.id]]}; }
  return {id:"tk:"+x.id,rank:over?2:3,sev:over?"bad":"ok",icon:"check",tag:[over?"bad":"ok",over?"Frist überschritten":"Heute fällig"],t:x.title,d:(p?p.name+" · ":ld?(ld.company||ld.name)+" · ":"")+(over?"fällig "+F.de(x.due):"heute fällig"),acts:[["Öffnen","tkopen:"+x.id,"primary"],["Erledigt","tkdone1:"+x.id]].concat(ld?[["Kundenakte","lead:"+ld.id]]:[])}; }); });

/* Neues Design (Simon 03.12.2026): Karten ohne Rahmen mit weichem Schatten, Kennzahlen mit Haupt-Kachel, „Braucht dich“, Chips, Board-Spalten als ruhige Flächen */
F.css(
'.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--panel)}.seg button{border:0;background:none;padding:6px 12px;font-size:13px;font-weight:600;color:var(--ink-2);display:flex;align-items:center;gap:6px}.seg button svg{width:15px;height:15px}.seg button[aria-pressed="true"]{background:var(--sunk);color:var(--ink)}'+
'.tk-wrap{--tk-g:clamp(16px,2.6vw,36px);display:grid;min-width:0}'+
'.tk-h2{font-size:17px;font-weight:800;letter-spacing:-.01em;margin:0 0 10px;color:var(--ink)}'+
/* Kennzahlen */
'.tk-kpis{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));gap:12px;margin:6px 0 20px}'+
'.tk-kpi{display:grid;align-content:start;gap:4px;min-width:0;text-align:left;padding:16px 18px;border:0;border-radius:22px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink)}'+
'.tk-kpi>span{font-size:13px;font-weight:600;color:var(--ink-3)}.tk-kpi>b{font-size:28px;font-weight:800;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums}.tk-kpi>i{font-style:normal;font-size:12.5px;color:var(--ink-3)}'+
'.tk-kpi.bad{background:var(--bad-soft)}.tk-kpi.bad>b{color:var(--bad)}.tk-kpi.ok>b{color:var(--ok)}'+
'.tk-kpi.hero{background:#1d5068;color:#fff}.tk-kpi.hero>span,.tk-kpi.hero>i{color:inherit;opacity:.88}'+
'.tk-kpi.hero u{display:block;height:6px;margin:8px 0 2px;border-radius:99px;background:rgba(255,255,255,.25);overflow:hidden}.tk-kpi.hero s{display:block;height:100%;border-radius:99px;background:#fff}'+
/* Braucht dich */
'.tk-needs{margin:0 0 22px}.tk-nl{border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);overflow:hidden}'+
'.tk-need{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:12px 16px;border:0;border-top:1px solid var(--line);background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background .15s}'+
'.tk-need:first-child{border-top:0}.tk-need:hover,.tk-need:active{background:var(--sunk)}.tk-need>svg:last-child{width:18px;height:18px;flex:none;color:var(--ink-3)}'+
'.tk-ni{width:40px;height:40px;flex:none;border-radius:12px;display:grid;place-items:center;background:var(--sunk);color:var(--ink-2)}.tk-ni svg{width:20px;height:20px}'+
'.tk-ni.bad{background:var(--bad-soft);color:var(--bad)}.tk-ni.warn{background:var(--warn-soft);color:var(--warn)}.tk-ni.glow{background:var(--glow-soft);color:var(--glow)}.tk-ni.ok{background:var(--ok-soft);color:var(--ok)}'+
'.tk-nt{flex:1;min-width:0;display:grid;gap:1px}.tk-nt b{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tk-nt>span{font-size:13px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
'.tk-needs-ok{display:inline-flex;align-items:center;gap:8px;justify-self:start;margin:0 0 20px;padding:9px 14px;border-radius:99px;background:var(--ok-soft);color:var(--ok);font-weight:700;font-size:13.5px}.tk-needs-ok svg{width:18px;height:18px}'+
/* Auftrag gewählt */
'.tk-pbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0 0;padding:12px 16px 12px 20px;border-radius:20px;background:var(--panel);box-shadow:inset 5px 0 0 var(--pc),var(--card-sh)}.tk-pbar .sw{display:none}'+
'.tk-pbi{flex:1 1 200px;min-width:0;display:grid}.tk-pbi b{font-size:15px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tk-pbi small{font-size:13px;color:var(--ink-3)}.tk-pbb{display:flex;flex-wrap:wrap;gap:6px}.tk-pbb .btn svg{width:15px;height:15px}'+
/* Filter */
'.tk-bar2{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 14px}.tk-bar2 select.f{width:auto;min-width:170px}.tk-bar2 .tk-q{flex:1;min-width:220px}.tk-bar2+.tk-pbar{margin:-2px 0 14px}'+
/* Board */
'.tk-board{display:grid;grid-template-columns:repeat(4,minmax(200px,1fr));gap:12px;overflow-x:auto;padding-bottom:6px;align-items:start}'+
'.tk-col{min-width:0;background:var(--sunk);border:0;border-radius:20px;padding:10px;min-height:120px;transition:outline-color .15s,background .15s;outline:2px dashed transparent;outline-offset:-4px}.tk-col.over{outline-color:var(--glow);background:var(--glow-soft)}'+
'.tk-ch{display:flex;align-items:center;gap:7px;padding:4px 4px 10px;min-width:0}.tk-ch .dot{width:9px;height:9px;border-radius:50%;flex:none}.tk-ch b{font-size:14px;font-weight:800;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}'+
'.tk-ch .cnt{min-width:22px;height:20px;padding:0 6px;border-radius:99px;display:inline-grid;place-items:center;background:var(--panel);font-size:11.5px;font-weight:800;color:var(--ink-2)}'+
'.tk-add{margin-left:auto;flex:none;border:0;background:var(--panel);font-size:18px;line-height:1;color:var(--ink-2);width:30px;height:30px;border-radius:10px;padding:0;cursor:pointer;transition:transform .12s,background .15s}.tk-add:hover{color:var(--glow)}.tk-add:active{transform:scale(.94)}'+
'.tk-cards{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.tk-card,.tk-top,.tk-meta{min-width:0}.tk-top>*{min-width:0}.tk-t{overflow-wrap:anywhere}'+
'.tk-none{display:grid;justify-items:center;gap:6px;font-size:13px;color:var(--ink-3);text-align:center;padding:16px 0}.tk-none svg{width:40px;height:40px;padding:9px;border-radius:50%;background:var(--ok-soft);color:var(--ok)}'+
'.tk-card{background:var(--panel);border:0;border-radius:16px;box-shadow:var(--card-sh);padding:13px 14px 12px;display:grid;gap:9px;cursor:pointer;transition:transform .12s,box-shadow .15s}.tk-card:hover{box-shadow:var(--card-sh-hi);transform:translateY(-1px)}.tk-card:active{transform:scale(.985)}.tk-card.dragging{opacity:.45}.tk-card.done .tk-t{color:var(--ink-3)}'+
'.tk-card:focus-visible,.tk-lrow:focus-visible{outline:2px solid var(--glow);outline-offset:2px}'+
'.tk-top{display:flex;flex-wrap:wrap;gap:6px;align-items:center}'+
'.tk-pj{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:99px;background:color-mix(in srgb,var(--pc) 16%,transparent);color:var(--ink);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tk-pj i{width:7px;height:7px;border-radius:50%;background:var(--pc);flex:none}.tk-pj>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tk-pj.none{--pc:var(--ink-3);color:var(--ink-3)}'+
'.tk-t{font-weight:700;font-size:14.5px;line-height:1.38;display:flex;gap:6px;align-items:flex-start}.tk-tt{min-width:0;hyphens:auto;text-wrap:pretty;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.tk-ok{color:var(--ok);flex:none}.tk-ok svg{width:16px;height:16px;display:block;margin-top:1px}'+
'.tk-pr-t svg{width:11px;height:11px;vertical-align:-1px;margin-right:3px}'+
'.tk-bar{height:5px;border-radius:99px;background:var(--sunk);overflow:hidden}.tk-bar span{display:block;height:100%;border-radius:99px}'+
'.tk-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;font-size:12px;color:var(--ink-3)}.tk-meta .tk-mi{margin-left:auto}.tk-meta .tk-mi+.tk-mi{margin-left:0}.tk-mi{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums}.tk-mi svg{width:13px;height:13px}'+
'.tk-due{display:inline-flex;align-items:center;gap:5px;font-weight:700;color:var(--ink-2)}.tk-due svg{width:13px;height:13px}.tk-due.over{color:var(--bad)}.tk-due.today{color:var(--glow)}.tk-due.soon{color:var(--warn)}.tk-due.none{font-weight:500;color:var(--ink-3)}'+
/* Liste */
'.tk-list{border-radius:20px;background:var(--panel);box-shadow:var(--card-sh);overflow:hidden}'+
'.tk-lrow{display:grid;grid-template-columns:10px minmax(0,1fr) auto 150px;gap:12px;align-items:center;padding:12px 16px;border-top:1px solid var(--line);cursor:pointer;transition:background .15s}.tk-lrow:first-child{border-top:0}.tk-lrow:hover{background:var(--sunk)}'+
'.tk-ldot{width:10px;height:10px;border-radius:50%}.tk-lt{display:grid;gap:4px;min-width:0}.tk-lt>b{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tk-lm{display:flex;flex-wrap:wrap;gap:5px 8px;align-items:center;font-size:12px;color:var(--ink-3);min-width:0}'+
'.tk-lrow.done .tk-lt>b{color:var(--ink-3);text-decoration:line-through}.tk-lrow .tk-due{font-size:13px;white-space:nowrap}.tk-lrow select.f.sm{width:100%;min-height:36px;padding:4px 10px;font-size:13px}'+
'.tk-lmore{display:block;width:100%;min-height:46px;border:0;border-top:1px solid var(--line);background:none;font:inherit;font-weight:700;font-size:14px;color:var(--glow);cursor:pointer}'+
/* leer */
'.tk-empty{display:grid;justify-items:center;gap:8px;text-align:center;padding:30px 22px;margin:0 0 20px;border-radius:22px;background:var(--panel);box-shadow:var(--card-sh)}.tk-empty>svg{width:46px;height:46px;padding:11px;border-radius:50%;background:var(--glow-soft);color:var(--glow)}.tk-empty b{font-size:16px}.tk-empty p{color:var(--ink-2);max-width:520px;margin:0;font-size:14px}.tk-empty .btns,.tk-dlg .btns{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}'+
/* Dialoge */
'.tk-dlg{display:grid;gap:14px}.tk-dh{display:flex;justify-content:space-between;align-items:center}.tk-dh h2{font-weight:800;letter-spacing:-.015em}.tk-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.tk-g3:has(.tk-cols){grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}.tk-g3>.fl:has(.tk-cols){grid-column:1/-1}.tk-dlg .btns{justify-content:flex-end}'+
'.tk-quick span{font-size:13px;color:var(--ink-2)}.tk-quick div{display:flex;flex-wrap:wrap;gap:6px}.btn.sm{padding:3px 10px;font-size:12px;min-height:28px}'+
'#tkCl{display:grid;gap:4px}.tk-cli{display:flex;align-items:center;gap:9px;padding:7px 10px;border-radius:12px;background:var(--sunk)}.tk-cli input{accent-color:var(--glow)}.tk-cli span{flex:1;font-size:14px;color:var(--ink)}.tk-cli.on span{text-decoration:line-through;color:var(--ink-3)}.tk-cli .x{border:0;background:none;color:var(--ink-3);font-size:18px;line-height:1;cursor:pointer}'+
'.tk-cladd{display:flex;gap:8px;margin-top:6px}.tk-none2{font-size:12.5px}'+
'.tk-cm{display:grid;gap:8px;max-height:220px;overflow:auto}.tk-cm div{background:var(--sunk);border-radius:12px;padding:8px 12px}.tk-cm small{color:var(--ink-3)}.tk-cm p{margin:2px 0 0;color:var(--ink);white-space:pre-wrap}'+
'.tk-links{display:flex;flex-wrap:wrap;gap:6px}.tk-lk{max-width:100%;min-width:0}.tk-lk span{min-width:0;overflow:hidden;text-overflow:ellipsis}'+
'.tk-pst{display:flex;align-items:center;gap:6px;min-width:0}.tk-pst svg{width:14px;height:14px;color:var(--ink-3);flex:none}.tk-pst .tag{font-size:11px}'+
'.tk-print{display:grid;gap:8px;padding:12px 14px;border:0;border-radius:16px;background:var(--sunk)}.tk-print-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.tk-print-h svg{width:17px;height:17px}.tk-print-d{font-size:13px;color:var(--ink-2)}.tk-print small{font-size:12px}'+
'.tk-ro{display:flex;align-items:center;gap:6px;min-height:38px;font-size:14px;color:var(--ink)}'+
'.tk-lr{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:var(--sunk);color:var(--ink);font:inherit;border-radius:12px;padding:9px 12px;margin-top:6px;cursor:pointer;transition:background .15s,transform .12s}.tk-lr:hover{background:var(--hover,var(--line))}.tk-lr:active{transform:scale(.99)}.tk-lr .sw{width:10px;height:10px;border-radius:3px;flex:none}.tk-lr span:last-child{display:grid;min-width:0}.tk-lr b{font-weight:700}.tk-lr small{color:var(--ink-3)}'+
'.tk-pl{display:grid;gap:6px}.tk-pr{display:flex;align-items:center;gap:10px;padding:10px 12px;border:0;border-radius:14px;background:var(--sunk)}.tk-pr.off{opacity:.6}.tk-pr .sw{width:12px;height:12px;border-radius:4px;flex:none}.tk-pr div{flex:1;min-width:0;display:grid}.tk-pr b{font-weight:700}.tk-pr small{color:var(--ink-3)}'+
'.tk-cols{display:flex;flex-wrap:wrap;gap:6px;padding-top:4px}.tk-cols input{position:absolute;opacity:0;pointer-events:none}.tk-cols span{display:block;width:24px;height:24px;border-radius:8px;cursor:pointer;border:2px solid transparent}.tk-cols input:checked+span{border-color:var(--ink);box-shadow:0 0 0 2px var(--panel-solid,var(--panel)) inset}.tk-cols input:focus-visible+span{outline:2px solid var(--glow);outline-offset:2px}'+
'.tk-g3:has(.tk-seg){grid-template-columns:1fr}.tk-seg{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.tk-seg label{position:relative;cursor:pointer}.tk-seg input{position:absolute;opacity:0;pointer-events:none}'+
'.tk-seg span{display:inline-flex;align-items:center;gap:6px;border:0;background:var(--sunk);border-radius:99px;padding:7px 13px;font-size:13.5px;font-weight:700;color:var(--ink-2);white-space:nowrap;transition:background .15s,color .15s}.tk-seg i{width:8px;height:8px;border-radius:50%}'+
'.tk-seg input:checked+span{background:var(--glow);color:var(--on-glow)}.tk-seg .warn input:checked+span{background:var(--warn)}.tk-seg .bad input:checked+span{background:var(--bad);color:var(--on-glow)}.tk-seg input:focus-visible+span{outline:2px solid var(--glow);outline-offset:2px}'+
/* PC mittel */
'@media (max-width:1180px){.tk-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.tk-kpi.hero{grid-column:1/-1}}'+
/* Handy */
'@media (max-width:900px){'+
  '.tk-seg span{padding:10px 14px;font-size:14.5px}'+
  '.tk-kpis{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 calc(-1*var(--tk-g)) 18px;padding:2px var(--tk-g) 8px;scroll-padding:var(--tk-g);scrollbar-width:none}.tk-kpis::-webkit-scrollbar{display:none}.tk-kpi{flex:0 0 62%;scroll-snap-align:start}.tk-kpi.hero{flex-basis:84%}'+
  '.tk-need{min-height:62px}'+
  '.view-auftraege .tk-bar2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.view-auftraege .tk-bar2 .tk-q{grid-column:1/-1;order:-1}.view-auftraege .tk-bar2 select.f{min-width:0;width:100%}'+
  '.tk-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 calc(-1*var(--tk-g)) 10px;padding:2px var(--tk-g) 6px}.tk-chips::-webkit-scrollbar{display:none}'+
  '.tk-chips button{flex:none;display:inline-flex;align-items:center;gap:7px;height:40px;padding:0 14px;border:0;border-radius:99px;background:var(--panel);box-shadow:var(--card-sh);color:var(--ink-2);font:inherit;font-size:14px;font-weight:700;cursor:pointer;transition:background .15s,color .15s,transform .12s}.tk-chips button:active{transform:scale(.97)}'+
  '.tk-chips button[aria-current]{background:var(--ink);color:var(--ground);box-shadow:none}.tk-chips .dot{width:8px;height:8px;border-radius:50%}'+
  '.tk-chips em{font-style:normal;min-width:20px;height:20px;padding:0 6px;border-radius:99px;display:inline-grid;place-items:center;background:var(--sunk);color:var(--ink-2);font-size:11.5px;font-weight:800}.tk-chips button[aria-current] em{background:color-mix(in srgb,var(--ground) 22%,transparent);color:inherit}'+
  '.tkm-cards{display:grid;gap:10px;padding-bottom:90px}.tkm-cards .tk-card{border-radius:20px;padding:14px 16px}'+
  '.tk-board{grid-template-columns:repeat(4,minmax(260px,82vw));scroll-snap-type:x mandatory}.tk-col{scroll-snap-align:start}.tk-g3{grid-template-columns:1fr}'+
  '.tk-lrow{grid-template-columns:10px minmax(0,1fr);row-gap:6px}.tk-lrow .tk-due,.tk-lrow select.f.sm{grid-column:2}'+
'}'+
'@media (prefers-reduced-motion:reduce){.tk-card,.tk-lr,.tk-need,.tk-add,.tk-chips button{transition:none}.tk-card:hover,.tk-card:active,.tk-lr:active,.tk-add:active,.tk-chips button:active{transform:none}}'
);

/* Angebote & Rechnungen im Auftrag-Dialog, Aufgaben in der Kundenakte */
F.css('.tk-docs{display:grid;gap:0}.tk-dr{display:flex;gap:6px;align-items:center;min-width:0}.tk-dr .tk-lr{flex:1;min-width:0}.tk-dr>.btn{flex:none;margin-top:6px}'+
  '.tk-lr b{overflow-wrap:anywhere}.tk-lr b>.tag{display:inline-flex;margin-left:6px;font-size:11px;vertical-align:1px}.tk-lr small>.tk-due{display:inline-flex;font-size:inherit}.tk-lr small>.num{display:inline}.tk-dsum{font-size:12.5px;color:var(--ink-2);margin-top:8px;text-wrap:pretty}');
F.tkDueCount=function(){ var t=today(); return TV().filter(function(x){ return x.status!=="erledigt"&&x.due&&x.due<=t; }).length; };
F.tkOpenCount=function(){ return TV().filter(function(x){ return x.status!=="erledigt"; }).length; };
F.view({id:"auftraege",label:"Aufgaben",short:"Aufgaben",icon:"board",order:22,mobile:false,hidden:true,parent:"kunden",count:F.tkDueCount,
  render:vAuftraege});
F.css('.tz-c{display:contents}'+
  /* Falt-Handy auf- und zugeklappt: Abhaken mit dem Daumen (44 px Tippfläche) */
  '@media (max-width:900px),(min-width:901px) and (max-width:1000px) and (max-height:760px) and (pointer:coarse){.tz-r{gap:4px;padding-left:4px}.tz-r>input[type=checkbox]{appearance:none;-webkit-appearance:none;display:grid;place-items:center;width:44px;height:44px;border:0;background:none;box-shadow:none}.tz-r>input[type=checkbox]:before{content:"";width:24px;height:24px;box-sizing:border-box;border:2px solid var(--ink-3);border-radius:50%}.tk-cli input[type=checkbox]{appearance:none;-webkit-appearance:none;border:2px solid var(--ink-3);border-radius:50%;background:none}.tk-cli input[type=checkbox]:checked{border-color:var(--ok);background:var(--ok)}.tz-r>input[type=checkbox]:checked:before{border-color:var(--ok);background:var(--ok)}'+
  '.tk-cli{padding:0 0 0 12px;min-height:44px}.tk-cli input{width:24px;height:24px;flex:none}.tk-cli .x{width:44px;height:44px;font-size:22px}.tk-quick .btn.sm{min-height:42px}}'+
  '@media (max-width:900px){.tk-g3:has(.tk-cols){grid-template-columns:repeat(2,minmax(0,1fr))}.tk-cols{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:2px}.tk-cols label{display:grid;place-items:center;min-height:42px}.tk-cols span{width:32px;height:32px}.tk-quick div{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.tk-quick .btn.sm{padding-inline:4px;justify-content:center}}');
/* iPhone Duo aufgeklappt: Filter neben den Reitern, Zeitgruppen nebeneinander, Board ohne seitliches Schieben */
F.duoCss(
':root .view-auftraege .seg button{min-height:38px}:root .view-auftraege .tk-wrap{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start;margin-top:-56px}:root .view-auftraege .tk-wrap>*{flex:1 1 100%;min-width:0;margin:0;max-width:none}'+
':root .view-auftraege .tk-wrap>.tk-bar2{order:-1;flex:0 0 calc(100% - 204px);margin-left:204px;flex-wrap:nowrap;gap:8px}:root .tk-new .todo-add{gap:6px}:root .tk-new .todo-add input[type=date]{width:150px}:root .tk-new .todo-add .btn{width:42px;padding:0;justify-content:center}'+
':root .tk-bar2 select.f{min-width:0;flex:0 1 170px;width:auto}:root .tk-bar2 .tk-q{flex:1 1 150px;min-width:0}:root .tk-bar2 .f,:root .tk-new .f{height:42px;min-height:42px}'+
':root .tz-w{gap:14px}:root .tz-w:has(>.tz-c+.tz-c){grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}:root .tz-w:has(>.tz-c+.tz-c)>.tz-c{display:grid;gap:14px;min-width:0}:root .tz-w>.fin{grid-column:1/-1}:root .tz-r>button{padding:10px 0;min-height:48px;align-content:center}:root .tz-dh{min-height:42px}'+
':root .tk-board{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}:root .tk-col{padding:8px}:root .tk-ch{padding:0 0 6px 4px}:root .tk-ch b{font-size:13.5px}:root .tk-add{width:42px;height:42px;font-size:20px}:root .tk-card{padding:11px 11px 10px;gap:7px}'+
/* Aufgabe: breiter, Status und Priorität in einer Zeile */
':root .dialog:has(>.tk-dlg[data-form=tksave]){width:min(760px,100%);max-width:760px}:root .tk-dlg[data-form=tksave]{gap:10px}:root .tk-dlg[data-form=tksave] .tk-g3:has(.tk-seg){display:flex;flex-wrap:wrap;gap:10px 16px}:root .tk-dlg[data-form=tksave] .tk-g3:has(.tk-seg)>label{flex:1 1 100%}:root .tk-seg span{min-height:40px;padding:0 12px;font-size:13.5px}'+
':root .tk-dlg .tk-g3:has(.tk-quick){grid-template-columns:200px minmax(0,1fr);align-items:end}:root .tk-quick div{flex-wrap:nowrap}:root .tk-dlg #tkCl{display:grid;gap:6px}:root .tk-cols{gap:4px}:root .tk-cols label{display:grid;place-items:center;min-width:42px;min-height:40px}:root .tk-cols span{width:30px;height:30px}:root .dialog:has(>.tk-dlg[data-form=tkprojsave]){width:min(620px,100%);max-width:620px}:root .tk-dlg[data-form=tkprojsave]{gap:10px}'
);
})();
