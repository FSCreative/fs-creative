/* Bergdorf auf „Heute“ (Simon 22.12.2026: „muss noch realistischer werden, die Berge gefallen mir nicht, deutlich detaillierter und mehr zu entdecken“).
   Fotorealistisches Montafoner Talort-Bild statt der früheren Zeichnung. Dasselbe Dorf, pixelgenau gleich aufgenommen, in mehreren Stimmungen
   (logos/dorf/*.webp): ws Winter Sonne, wc Winter bedeckt, wd Winter Dämmerung, wn Winter Nacht, sd/sk/sn grüne Jahreszeit bei Tag/Dämmerung/Nacht.
   Der Himmel ist in den Bildern durchsichtig – Himmel, Sonne, Mond, Sterne und Wolken liegen HINTER den Bergen und folgen dem echten Wetter
   (F.D.weather) und dem echten Sonnenstand über Gaschurn. Davor: Schneefall, Regen, Nebel, Rauch aus den Kaminen, Lichter.
   „Entdecken“ öffnet das Dorf bildschirmfüllend: ziehen, zoomen, Punkte antippen, versteckte Tiere suchen (täglich andere Plätze).
   Hängt sich an .ag-hero (heute.js). „Bewegung reduzieren“ → Standbild. Nur Anzeige, schreibt nichts an den Server. */
(function(){
"use strict";
var F=window.FSC, IMG="/logos/dorf/", AR=2800/1412;
function esc(s){ return F.esc?F.esc(s):String(s==null?"":s).replace(/[&<>"']/g,function(c){ return "&#"+c.charCodeAt(0)+";"; }); }
function rng(seed){ var s=seed>>>0||1; return function(){ s=(Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296; }; }
function tile(svg){ return "url('data:image/svg+xml,"+encodeURIComponent(svg).replace(/'/g,"%27")+"')"; }

/* ---------- Tageszeit nach dem echten Sonnenstand über Gaschurn (Simon 29.10.2026) ---------- */
var LAT=47.006, LON=10.03, HZ=2;   // HZ: ab 2° steht die Sonne über den Bergen
function sunElev(ms){ var r=Math.PI/180, n=ms/864e5+2440587.5-2451545, L=(280.46+.9856474*n)%360, g=((357.528+.9856003*n)%360)*r,
  lam=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*r, eps=(23.439-4e-7*n)*r, ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam)), dec=Math.asin(Math.sin(eps)*Math.sin(lam)),
  gmst=((18.697374558+24.06570982441908*n)%24+24)%24, ha=(gmst*15+LON)*r-ra;
  return Math.asin(Math.sin(LAT*r)*Math.sin(dec)+Math.cos(LAT*r)*Math.cos(dec)*Math.cos(ha))/r; }
/* Auf-/Untergang (Uhrzeit in ms) für die Sonnenhöhe h; Raster 5 Minuten */
function cross(now,h){ var d0=now-now%864e5, up=null, dn=null, pv=sunElev(d0); for(var m=5;m<=1440;m+=5){ var x=sunElev(d0+m*6e4); if(pv<h&&x>=h&&up===null) up=d0+m*6e4; if(pv>=h&&x<h) dn=d0+m*6e4; pv=x; } return [up,dn]; }
function month(now){ try{ return +new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Vienna",month:"numeric"}).format(new Date(now))-1; }catch(e){ return new Date(now).getMonth(); } }
/* Mondphase 0–1 (0 = Neumond, .5 = Vollmond) */
function moon(now){ var p=((now/864e5+2440587.5-2451550.1)/29.530588853)%1; return p<0?p+1:p; }
var MQ=null; try{ MQ=window.matchMedia("(prefers-reduced-motion: reduce)"); }catch(e){}
function state(){ var w=F.D&&F.D.weather||{}, now=Date.now(), ic=/^(sun|cloudSun|cloud|rain|snow|fog|storm)$/.test(w.icon)?w.icon:"cloud", e=sunElev(now), ph=e<-4?"night":e<HZ?"dusk":"day", c=cross(now,HZ), mo=month(now);
  var sl=+w.snowLine; sl=isFinite(sl)&&sl>0?sl:0; var today=((w.days||[])[0])||{};
  /* Winterbild: Dezember–März immer, sonst wenn es bis ins Tal schneit */
  var snow=[11,0,1,2].indexOf(mo)>-1||(ic==="snow"&&(!sl||sl<=1050));
  return {ic:ic,ph:ph,e:e,t:c[0]&&c[1]?Math.max(0,Math.min(1,(now-c[0])/(c[1]-c[0]))):.5,warm:ph==="day"&&e<9?1:0,snow:snow,month:mo,moon:moon(now),rm:!!(MQ&&MQ.matches),sl:sl,today:today,
    clear:/^(sun|cloudSun)$/.test(ic)}; }
function pic(st){ if(!st.snow) return st.ph==="night"?"sn":st.ph==="dusk"?"sk":"sd"; return st.ph==="night"?"wn":st.ph==="dusk"?(st.clear?"wd":"wc"):(st.clear?"ws":"wc"); }
function look(st){ return "do-"+pic(st)+" ph-"+st.ph+" wx-"+st.ic+(st.clear?" clear":" dull")+(st.warm?" warm":"")+(st.rm?" rm":""); }

/* ---------- Bild zusammensetzen (Koordinaten in % des Dorfbilds) ---------- */
function snowTile(w,n,a,b,seed){ var r=rng(seed), s='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+w+'"><g fill="#fff">'; for(var i=0;i<n;i++){ var q=a+r()*(b-a); s+='<circle cx="'+(q+r()*(w-2*q)).toFixed(1)+'" cy="'+(q+r()*(w-2*q)).toFixed(1)+'" r="'+q.toFixed(1)+'" opacity="'+(.55+r()*.45).toFixed(2)+'"/>'; } return tile(s+"</g></svg>"); }
function rainTile(w,h,n,seed){ var r=rng(seed), s='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><g stroke="#dce8f5" stroke-linecap="round">'; for(var i=0;i<n;i++){ var l=h*(.1+r()*.12), y=r()*(h-l), x=r()*w; s+='<path d="M'+x.toFixed(1)+" "+y.toFixed(1)+"l-1.5 "+l.toFixed(1)+'" stroke-opacity="'+(.25+r()*.4).toFixed(2)+'"/>'; } return tile(s+"</g></svg>"); }
var SMOKE=[[33.5,66,1.3],[96.7,72.2,1.6],[45.4,62.2,.7],[59.2,63.2,.6]];   // Kamine
var LAMPS=[[75.5,71.2,1],[78.3,76,.9],[89.9,80.6,1],[72,68.4,.6]];
function skyHtml(st){ var h='<div class="do-sky"></div>', r=rng(99), i;
  if(st.ph==="night"&&!/rain|snow|storm|fog/.test(st.ic)){ for(var g=0;g<3;g++){ h+='<div class="do-stars" style="animation-delay:-'+(g*1.7)+'s">'; for(i=0;i<(st.clear?46:10);i++){ var m=r(); h+='<i style="left:'+(r()*99).toFixed(1)+"%;top:"+(r()*30).toFixed(1)+"%;--z:"+(.8+m*m*m*1.9).toFixed(1)+"px;opacity:"+(.35+m*.65).toFixed(2)+'"></i>'; } h+="</div>"; }
    /* Mond mit echter Phase; bei Neumond keiner */
    var ill=(1-Math.cos(2*Math.PI*st.moon))/2; if(ill>.04){ var wax=st.moon<.5, k=Math.cos(2*Math.PI*st.moon), rx=(Math.abs(k)*10).toFixed(2), a=wax?1:0, b=k>0?(wax?0:1):(wax?1:0);
      h+='<svg class="do-moon" viewBox="-14 -14 28 28" style="--il:'+ill.toFixed(2)+'"><circle r="10" fill="#8fa3c4" opacity=".16"/><path fill="#fff8e4" d="M0 -10A10 10 0 0 '+a+" 0 10A"+rx+" 10 0 0 "+b+' 0 -10Z"/></svg>'; }
    if(st.clear&&!st.rm) h+='<i class="do-shoot"></i>'; }
  if(st.clear&&st.ph==="day") h+='<i class="do-sun" style="left:'+(12+76*st.t).toFixed(1)+"%;top:"+(16-Math.min(14,Math.max(0,st.e-HZ)*.7)).toFixed(1)+'%"></i>';
  if(st.ic!=="sun") h+='<div class="do-cl '+(st.ic==="cloudSun"?"lt":"dk")+'"><i></i></div>';
  return h; }
function sceneHtml(st,w,big){ var u="url("+IMG+pic(st)+"-"+w+".webp)", h=skyHtml(st);
  h+='<div class="do-img" style="background-image:'+u+'"></div><div class="do-tint" style="-webkit-mask-image:'+u+";mask-image:"+u+'"></div>';
  if(/cloud$|rain|snow|fog|storm/.test(st.ic)&&!big) h+='<div class="do-band"><i></i></div>';
  if(/rain|snow|fog|storm/.test(st.ic)&&big) h+='<div class="do-band"><i></i></div>';
  if(st.ph!=="day"){ h+=LAMPS.map(function(l){ return '<i class="do-lamp" style="left:'+l[0]+"%;top:"+l[1]+"%;--s:"+l[2]+'"></i>'; }).join("");
    if(st.snow&&!st.rm) h+='<i class="do-cat"></i>'; }
  if(st.snow&&!st.rm){ var r=rng(7), tw=""; for(var i=0;i<16;i++){ var y=r(), hw=(.3+y*1.5); tw+='<i style="left:'+(47.8+(r()*2-1)*hw).toFixed(2)+"%;top:"+(64+y*8.4).toFixed(2)+"%;animation-delay:-"+(r()*4).toFixed(1)+'s"></i>'; } h+='<div class="do-tw">'+tw+"</div>"; }
  if(st.snow&&st.ph==="day"&&!st.rm&&st.ic!=="fog") h+='<i class="do-ski"></i><i class="do-ski b"></i>';
  if(st.ph==="day"&&st.clear&&!st.rm) h+='<svg class="do-birds" viewBox="0 0 60 20" fill="none" stroke="#2a3644" stroke-width="1.3" stroke-linecap="round"><path d="M4 9q4-4 6 0q2-4 6 0M26 5q3-3 5 0q2-3 5 0M42 13q3-3 5 0q2-3 5 0"/></svg>';
  h+=SMOKE.map(function(c,i){ return '<span class="do-smoke" style="left:'+c[0]+"%;top:"+c[1]+"%;--s:"+c[2]+'"><i style="animation-delay:-'+(i*1.7)+'s"></i><i style="animation-delay:-'+(i*1.7+2.4)+'s"></i><i style="animation-delay:-'+(i*1.7+4.8)+'s"></i></span>'; }).join("");
  return h; }
function fxHtml(st){ if(st.rm) return ""; var S=function(c,w,n,a,b,sd,t){ return '<i class="'+c+'" style="background-image:'+snowTile(w,n,a,b,sd)+";--t:"+w+"px;animation-duration:"+t+'s"></i>'; };
  if(st.ic==="snow") return '<div class="do-fx">'+S("",160,11,.6,1.2,4,11)+S("",210,8,1.2,2,8,8)+S("",260,5,2,3,12,6)+"</div>";
  if(/rain|storm/.test(st.ic)) return '<div class="do-fx rn"><i style="background-image:'+rainTile(110,180,12,3)+';--t:180px;animation-duration:.6s"></i><i style="background-image:'+rainTile(80,130,8,7)+';--t:130px;animation-duration:.8s;opacity:.6"></i></div>'+(st.ic==="storm"?'<div class="do-flash"></div>':"");
  if(st.ic==="fog") return '<div class="do-fog"><i></i><i></i></div>';
  return ""; }

/* ---------- Kopfbild auf „Heute“ ---------- */
var CUR={key:"",el:null}, RO=null, OB=null;
function keyOf(st){ return [look(st),Math.round(st.t*12),Math.round(st.moon*28)].join("|"); }
function wFor(w){ return w*(window.devicePixelRatio||1)>1500?2800:1400; }
function mount(){ if(F.current!=="heute") return; var hero=document.querySelector("#main .ag-hero"); if(!hero) return;
  var st=state(), k=keyOf(st), W=wFor(Math.max(hero.clientWidth,200*AR)); k+="|"+W;
  if(CUR.key!==k||!CUR.el){ var el=document.createElement("div"); el.className="ag-alp "+look(st); el.innerHTML='<div class="do-sc">'+sceneHtml(st,W,false)+"</div>"+fxHtml(st)+'<div class="do-scrim"></div>'; el.setAttribute("aria-hidden","true"); CUR.el=el; CUR.key=k; }
  hero.querySelectorAll(":scope>.ag-alp").forEach(function(x){ if(x!==CUR.el) x.remove(); });
  if(CUR.el.parentNode!==hero) hero.insertBefore(CUR.el,hero.firstChild);
  hero.classList.add("has-alp");
  if(!hero.querySelector(":scope>.do-go")){ var b=document.createElement("button"); b.type="button"; b.className="do-go"; b.setAttribute("data-act","dorf"); b.title="Dorf groß ansehen"; b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg><span>Entdecken</span>'; hero.appendChild(b); }
  if(OB!==hero&&window.ResizeObserver){ if(RO) RO.disconnect(); RO=new ResizeObserver(fit); RO.observe(hero); OB=hero; } fit(); }
/* Dorf deckt das Feld ganz; überschüssige Höhe fällt überwiegend unten weg (Wiese), am Handy bleibt der Ortskern mit Kirche im Bild */
function fit(){ var el=CUR.el; if(!el||!el.isConnected) return; var W=el.clientWidth, H=el.clientHeight; if(!W||!H) return; var w=Math.max(W,H*AR), h=w/AR, sc=el.firstChild;
  sc.style.width=w.toFixed(1)+"px"; sc.style.height=h.toFixed(1)+"px"; sc.style.left=(-(w-W)*.72).toFixed(1)+"px"; sc.style.top=(-(h-H)*.2).toFixed(1)+"px"; el.style.setProperty("--u",(w/2000).toFixed(4)); }

/* ---------- Dorf entdecken (bildschirmfüllend) ---------- */
function hm(ms){ return ms?new Date(ms).toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"}):"–"; }
function num(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,"."); }
function moonName(p){ return p<.03||p>.97?"Neumond":p<.22?"zunehmende Sichel":p<.28?"Halbmond, zunehmend":p<.47?"zunehmender Mond":p<.53?"Vollmond":p<.72?"abnehmender Mond":p<.78?"Halbmond, abnehmend":"abnehmende Sichel"; }
function spots(st){ var now=Date.now(), s=cross(now,-.8), d=new Date(now), xm=Math.round((new Date(d.getFullYear(),11,24)-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/864e5), t=st.today, w=F.D&&F.D.weather||{}, un=(F.D&&F.D.mail&&F.D.mail.messages||[]).filter(function(m){ return !m.read&&!m.deleted&&(m.folder||"INBOX")==="INBOX"; }).length;
  var sl=st.sl||(+t.snowLine||0);
  return [
    ["gipfel",78,7.5,"Gipfel",sl?"Schneefallgrenze heute bei "+num(sl)+" m":"Heute kein Niederschlag mit Schnee gemeldet",""],
    ["bahn",19.3,64.5,"Talstation",+t.snow>0?num(t.snow)+" cm Neuschnee für heute gemeldet"+(+t.snowDepth>0?", Schneehöhe rund "+num(t.snowDepth)+" cm":""):(st.ph==="night"?"Die Gondeln hängen still, nur das Pistengerät ist noch unterwegs":"Freie Fahrt nach oben"),""],
    ["kirche",79.8,54,"Kirche","Sonnenaufgang rund "+hm(s[0])+", Untergang rund "+hm(s[1])+". Heute Nacht: "+moonName(st.moon)+".",""],
    st.snow&&xm>=0&&d.getMonth()===11?["baum",47.8,66.5,"Christbaum",xm===0?"Heute ist Heiligabend. Frohe Weihnachten!":xm===1?"Morgen ist Heiligabend":"Noch "+xm+" Tage bis Heiligabend",""]:["baum",47.8,66.5,"Dorfplatz","Treffpunkt im Ort",""],
    ["bus",69.8,77,"Postbus",un?un+(un===1?" ungelesene Mail":" ungelesene Mails")+" an Bord":"Alle Mails sind zugestellt","post"],
    ["huette",40.2,50,"Hütte am Waldrand",w.min!=null&&w.max!=null?"Im Tal heute "+Math.round(w.min)+"° bis "+Math.round(w.max)+"°":"Von hier sieht man das ganze Dorf",""]]; }
/* Suchspiel: je Tier drei Plätze (x, y = Füße, Breite in %), täglich wechselnd */
var TIERE={steinbock:["Steinbock",[[44.6,20.4,.75],[84.6,14.6,.75],[66.9,24.2,.7]]],fuchs:["Fuchs",[[7.4,77.6,1.7],[27.4,90.5,2.2],[92.2,50.6,.9]]],reh:["Reh",[[34.4,51.3,.6],[23.2,71.6,1.1],[96.5,47.6,.7]]],
  schneemann:["Schneemann",[[15.2,74.4,1.5],[75.4,75.2,1.1],[52.4,93.5,2.4]]],murmeltier:["Murmeltier",[[12.4,72.4,.8],[88.7,51.3,.55],[38.5,92.5,1.3]]],eule:["Eule",[[33.7,66.2,.55],[42.3,85.6,.8],[80.8,79.1,.6]]]};
function dayNo(){ var d=new Date(); return Math.floor((d.getTime()-d.getTimezoneOffset()*6e4)/864e5); }
function finds(st){ var n=dayNo(), i=0; return Object.keys(TIERE).filter(function(k){ return k!==(st.snow?"murmeltier":"schneemann"); }).map(function(k){ var p=TIERE[k][1][(n*7+(i++)*5)%3]; return {k:k,n:TIERE[k][0],p:p}; }); }
function got(v){ var s=F.ls("fsc_dorf")||{}; if(s.d!==dayNo()) s={d:dayNo(),f:[]}; if(v&&s.f.indexOf(v)<0){ s.f.push(v); F.ls("fsc_dorf",s); } return s.f; }
var V=null;
function open(){ if(V) return; var st=state(), el=document.createElement("div"), fs=finds(st), back=document.activeElement; el.className="dv"; el.tabIndex=-1; el.setAttribute("role","dialog"); el.setAttribute("aria-modal","true"); el.setAttribute("aria-label","Dorf entdecken");
  el.innerHTML='<div class="dv-pan ag-alp '+look(st)+'"><div class="do-sc">'+sceneHtml(st,2800,true)+
      fs.map(function(f){ return '<button type="button" class="dv-t" data-t="'+f.k+'" aria-label="Versteckt: '+f.n+'" style="left:'+f.p[0]+"%;top:"+f.p[1]+"%;width:"+f.p[2]+'%"><img src="'+IMG+"t-"+f.k+'.webp" alt="" draggable="false"></button>'; }).join("")+
      spots(st).map(function(s){ return '<button type="button" class="dv-s" data-s="'+s[0]+'" style="left:'+s[1]+"%;top:"+s[2]+'%" aria-label="'+esc(s[3])+'"><i></i></button>'; }).join("")+'</div>'+fxHtml(st)+"</div>"+
    '<div class="dv-top"><b>Dorf entdecken</b><span class="dv-n"></span></div><div class="dv-ctl"><button type="button" data-z="1.5" aria-label="Vergrößern">+</button><button type="button" data-z=".667" aria-label="Verkleinern">–</button><button type="button" data-x aria-label="Schließen">✕</button></div><div class="dv-card" role="status" hidden></div>';
  document.body.appendChild(el); document.documentElement.classList.add("dv-on");
  var pan=el.querySelector(".dv-pan"), sc=pan.firstChild, card=el.querySelector(".dv-card"), z=1, x=0, y=0, bw=0, bh=0, P={}, moved=0, pd=0;
  function base(){ var W=innerWidth, H=innerHeight; bw=Math.max(W,H*AR); bh=bw/AR; sc.style.width=bw+"px"; sc.style.height=bh+"px"; pan.style.setProperty("--u",(bw/2000).toFixed(4)); }
  function put(){ var W=innerWidth, H=innerHeight; x=Math.min(0,Math.max(W-bw*z,x)); y=Math.min(0,Math.max(H-bh*z,y)); sc.style.transform="translate("+x.toFixed(1)+"px,"+y.toFixed(1)+"px) scale("+z.toFixed(3)+")"; sc.style.setProperty("--iz",(1/z).toFixed(3)); }
  function zoom(f,cx,cy){ var n=Math.max(1,Math.min(5,z*f)); x=cx-(cx-x)*n/z; y=cy-(cy-y)*n/z; z=n; put(); }
  function say(t,d,go){ card.innerHTML="<b>"+esc(t)+"</b><span>"+esc(d)+"</span>"+(go?'<button type="button" class="btn sm" data-goto="'+go+'">Zum Postfach</button>':""); card.hidden=false; }
  function count(){ var g=got(), n=fs.filter(function(f){ return g.indexOf(f.k)>-1; }).length; el.querySelector(".dv-n").textContent=n===fs.length?"Alle "+n+" gefunden":n+" von "+fs.length+" gefunden"; el.querySelectorAll(".dv-t").forEach(function(b){ b.classList.toggle("ok",g.indexOf(b.getAttribute("data-t"))>-1); }); return n; }
  function close(){ removeEventListener("keydown",key,true); removeEventListener("resize",rs); el.remove(); document.documentElement.classList.remove("dv-on"); V=null; if(back&&back.isConnected&&back.focus) back.focus(); }
  function key(e){ if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); close(); } else if(e.key==="+") zoom(1.4,innerWidth/2,innerHeight/2); else if(e.key==="-") zoom(1/1.4,innerWidth/2,innerHeight/2); else if(/^Arrow/.test(e.key)){ x+=e.key==="ArrowLeft"?90:e.key==="ArrowRight"?-90:0; y+=e.key==="ArrowUp"?90:e.key==="ArrowDown"?-90:0; put(); e.preventDefault(); } }
  function rs(){ base(); put(); }
  pan.addEventListener("wheel",function(e){ e.preventDefault(); if(e.ctrlKey||!e.deltaX) zoom(Math.exp(-e.deltaY*(e.ctrlKey?.012:.0022)),e.clientX,e.clientY); else { x-=e.deltaX; y-=e.deltaY; put(); } },{passive:false});
  function ids(){ return Object.keys(P); } function dist(){ var k=ids(); return Math.hypot(P[k[0]].x-P[k[1]].x,P[k[0]].y-P[k[1]].y); }
  pan.addEventListener("pointerdown",function(e){ P[e.pointerId]={x:e.clientX,y:e.clientY}; if(ids().length===1) moved=0; if(ids().length===2) pd=dist(); });
  addEventListener("pointermove",mv); addEventListener("pointerup",up); addEventListener("pointercancel",up);
  function mv(e){ var p=P[e.pointerId]; if(!p||!V) return; var dx=e.clientX-p.x, dy=e.clientY-p.y, k=ids(); p.x=e.clientX; p.y=e.clientY; moved+=Math.abs(dx)+Math.abs(dy);
    if(k.length===2){ var d=dist(); if(pd) zoom(d/pd,(P[k[0]].x+P[k[1]].x)/2,(P[k[0]].y+P[k[1]].y)/2); pd=d; } x+=dx/k.length; y+=dy/k.length; put(); }
  function up(e){ delete P[e.pointerId]; pd=0; if(!V){ removeEventListener("pointermove",mv); removeEventListener("pointerup",up); removeEventListener("pointercancel",up); } }
  el.addEventListener("click",function(e){ var b=e.target.closest("button"); if(b&&b.hasAttribute("data-x")) return close(); if(b&&b.dataset.z) return zoom(+b.dataset.z,innerWidth/2,innerHeight/2);
    if(b&&b.dataset.goto){ var g=b.dataset.goto; close(); F.go(g); return; }
    if(moved>8) return;
    if(b&&b.dataset.t){ var was=got().indexOf(b.dataset.t)>-1; got(b.dataset.t); var n=count(), f=TIERE[b.dataset.t][0]; b.classList.remove("hop"); void b.offsetWidth; b.classList.add("hop"); say(f+(was?"":" gefunden"),n===fs.length?"Das waren alle für heute. Morgen sitzen sie woanders.":"Noch "+(fs.length-n)+" versteckt."); return; }
    if(b&&b.dataset.s){ var s=spots(state()).filter(function(q){ return q[0]===b.dataset.s; })[0]; if(s) say(s[3],s[4],s[5]); return; }
    card.hidden=true; });
  addEventListener("keydown",key,true); addEventListener("resize",rs); V={close:close}; base(); x=-(bw-innerWidth)*.6; y=-(bh-innerHeight)*.5; put(); count(); el.focus({preventScroll:true}); }
F.action("dorf",open);
F.dorf={state:state,open:open,close:function(){ if(V) V.close(); }};
/* Standbild für andere Seiten (Postfach): dasselbe Dorf in der Stimmung von jetzt */
F.dorfMini=function(){ var st=state(); st.rm=true; return '<div class="ag-alp do-mini '+look(st)+'" aria-hidden="true"><div class="do-sc">'+skyHtml(st)+'<div class="do-img" style="background-image:url('+IMG+pic(st)+'-1400.webp)"></div></div></div>'; };

var main=document.getElementById("main");
if(main&&window.MutationObserver) new MutationObserver(mount).observe(main,{childList:true,subtree:false});
if(F.onData) F.onData(function(){ setTimeout(mount,0); });
document.addEventListener("fsc-theme",function(){ setTimeout(mount,0); });
document.addEventListener("click",function(e){ var h=e.target.closest&&e.target.closest(".ag-hero.has-alp"); if(h&&!V&&!e.target.closest("button,a,.hx-fc,.hx-chips")) open(); });
setInterval(mount,5*60*1000);
if(MQ&&MQ.addEventListener) MQ.addEventListener("change",function(){ setTimeout(mount,0); });
setTimeout(mount,600);

F.css([
/* Feld auf „Heute“: oben das Bild mit Uhr im Himmel, darunter die Vorschau als ruhige Zeile */
".view-heute .hx-strip.has-alp{--ph:clamp(300px,34cqw,470px);position:relative;display:block;height:auto;min-height:0;padding:var(--ph) 0 0;overflow:hidden;cursor:pointer}",
".has-alp .hx-glass{display:contents}",
".view-heute .has-alp .hx-now{position:absolute;z-index:2;left:22px;top:18px;right:150px;display:flex;flex-direction:column;align-items:flex-start;gap:4px;color:#fff;text-shadow:0 1px 14px rgba(6,16,32,.55),0 1px 3px rgba(6,16,32,.5);pointer-events:none}",
".view-heute .has-alp .hx-clock{font-size:52px;font-weight:700;letter-spacing:-.035em;color:#fff}.view-heute .has-alp .hx-wx{color:#fff;font-size:14.5px;font-weight:600}.view-heute .has-alp .hx-wx svg{color:#fff}.view-heute .has-alp .hx-wx span{white-space:normal}",
".view-heute .has-alp .hx-fc{position:relative;z-index:2;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;cursor:default;background:var(--panel)}",
".view-heute .hx-strip.has-alp .hx-fd{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto auto;column-gap:12px;row-gap:1px;align-items:center;align-content:start;padding:12px 16px 13px;border-radius:0;background:none;box-shadow:none;white-space:normal;-webkit-backdrop-filter:none;backdrop-filter:none;border-left:1px solid var(--line)}.view-heute .has-alp .hx-fd:first-child{border-left:0}",
".view-heute .has-alp .hx-fh{display:contents}.view-heute .has-alp .hx-fh b{grid-column:2;grid-row:1;font-size:13px}.view-heute .has-alp .hx-fh svg{grid-column:1;grid-row:1/3;width:28px;height:28px;color:var(--glow)}",
".view-heute .has-alp .hx-ft{grid-column:2;grid-row:1;justify-self:end;font-size:15px;font-weight:800}.view-heute .has-alp .hx-fp{grid-column:2;grid-row:2;display:flex;flex-wrap:wrap;gap:0 8px;font-size:12.5px;min-width:0}.view-heute .has-alp .hx-pop{order:1}.view-heute .has-alp .hx-fx{order:2;display:block;width:100%;font-size:12px;line-height:1.35;color:var(--ink-3)}",
".view-heute .has-alp>.hx-chips{position:relative;z-index:2;padding:0 16px 14px;background:var(--panel);cursor:default}",
".do-go{position:absolute;z-index:3;right:16px;top:16px;display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 15px 0 12px;border:0;border-radius:99px;background:rgba(10,24,42,.46);color:#fff;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}.do-go svg{width:17px;height:17px}.do-go:hover{background:rgba(10,24,42,.68)}.do-go:focus-visible{outline:3px solid #fff;outline-offset:2px}",
/* Bild */
".ag-alp{position:absolute;overflow:hidden;contain:strict;--u:.6;--fg:234 240 247}.ag-alp.ph-dusk{--fg:142 152 184}.ag-alp.ph-night{--fg:44 64 104}.ag-hero>.ag-alp{left:0;right:0;top:0;height:var(--ph)}",
".do-sc{position:absolute;left:0;top:0;width:100%;aspect-ratio:2800/1412;transform-origin:0 0}.do-sc>*{position:absolute}",
".do-img,.do-tint{inset:0;background-size:100% 100%;-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}.do-tint{pointer-events:none;opacity:0}",
".do-sky{inset:-20% 0 55%;background:linear-gradient(180deg,#2f79c4 20%,#7db3e4 62%,#c9e0f3)}",
".dull .do-sky{background:linear-gradient(180deg,#8f9db0 20%,#b9c3d0 60%,#dbe0e6)}.warm.clear .do-sky{background:linear-gradient(180deg,#4c86c2 20%,#a9c6df 60%,#f7dcb6)}",
".ph-dusk.clear .do-sky{background:linear-gradient(180deg,#26306b 20%,#6b5b97 52%,#f0a184 78%,#ffcf9a)}.ph-dusk.dull .do-sky{background:linear-gradient(180deg,#39435f 20%,#626c86 65%,#8d92a4)}",
".ph-night .do-sky{background:linear-gradient(180deg,#040b1d 20%,#0a1a3c 60%,#173058)}.ph-night.dull .do-sky{background:linear-gradient(180deg,#0a1222 20%,#17233b 60%,#25344f)}",
/* Lichtstimmung auf dem Dorf */
".warm.clear .do-tint{opacity:.3;background:linear-gradient(180deg,#ff9a4d,#ffbf80 40%,rgba(255,190,130,.3));mix-blend-mode:soft-light}",
".do-wc.ph-dusk .do-img{filter:brightness(.6) saturate(.9)}.do-wc.ph-dusk .do-tint{opacity:.42;background:#2c3f78;mix-blend-mode:multiply}.do-wc.wx-storm .do-img,.do-sd.wx-storm .do-img{filter:brightness(.72)}.do-wn.dull .do-img{filter:brightness(.88)}",
".do-sd.dull .do-img{filter:saturate(.72) brightness(.88)}.do-sk.dull .do-img{filter:saturate(.6) brightness(.85)}.do-sn.dull .do-img{filter:brightness(.88)}",
/* Himmel */
".do-stars{inset:0 0 60%;animation:doTw 5s ease-in-out infinite alternate}.do-stars i{position:absolute;width:var(--z);height:var(--z);border-radius:50%;background:#fff}@keyframes doTw{from{opacity:.55}to{opacity:1}}",
".do-moon{left:26%;top:3%;width:3.6%;overflow:visible;filter:drop-shadow(0 0 calc(18px*var(--il)) rgba(220,232,255,.9))}",
".do-sun{width:0;height:0}.do-sun::before{content:'';position:absolute;width:calc(620px*var(--u));height:calc(620px*var(--u));transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,#fff 0 6%,rgba(255,250,228,.95) 8%,rgba(255,240,200,.42) 16%,rgba(255,232,180,.14) 36%,transparent 62%)}.warm .do-sun::before{background:radial-gradient(circle,#fffbe9 0 7%,rgba(255,225,160,.95) 9%,rgba(255,196,120,.45) 19%,rgba(255,170,100,.16) 40%,transparent 64%)}",
".do-cl{left:0;right:0;top:-3%;height:25%;overflow:hidden}.do-cl i{position:absolute;left:0;top:0;height:100%;width:400%;background:url(/logos/dorf/wolken.webp) 0 0/50% 100% repeat-x;animation:doDrift 420s linear infinite}.do-cl.lt i{background-image:url(/logos/dorf/wolken-licht.webp);opacity:.85;animation-duration:300s}@keyframes doDrift{to{transform:translateX(-50%)}}",
".ph-dusk .do-cl i{filter:brightness(.5) saturate(1.6)}.ph-dusk.clear .do-cl i{filter:brightness(.82) sepia(.8) saturate(2.4) hue-rotate(-32deg);opacity:.6}.ph-night .do-cl i{filter:brightness(.24) sepia(1) hue-rotate(185deg) saturate(2)}.ph-night .do-cl.lt i{opacity:.4}.wx-rain .do-cl i,.wx-storm .do-cl i{filter:brightness(.8)}.ph-night:is(.wx-rain,.wx-storm) .do-cl i{filter:brightness(.18) sepia(1) hue-rotate(185deg) saturate(2)}",
".do-shoot{left:58%;top:3%;width:7%;height:1.5px;background:linear-gradient(90deg,transparent,#fff);transform:rotate(14deg);opacity:0;animation:doShoot 47s 9s linear infinite}@keyframes doShoot{0%{opacity:0;translate:0 0}.4%{opacity:1}1.6%{opacity:0;translate:220% 90%}100%{opacity:0;translate:220% 90%}}",
/* Wolkenfetzen an den Hängen */
".do-band{left:0;right:0;top:12%;height:20%;overflow:hidden;opacity:.5}.do-band i{position:absolute;left:-20%;top:0;width:140%;height:100%;background:radial-gradient(30% 34% at 22% 52%,rgb(var(--fg)/.95),transparent),radial-gradient(24% 26% at 58% 40%,rgb(var(--fg)/.8),transparent),radial-gradient(28% 30% at 86% 60%,rgb(var(--fg)/.85),transparent);animation:doBand 90s ease-in-out infinite alternate}@keyframes doBand{from{transform:translateX(-7%)}to{transform:translateX(7%)}}",
".wx-cloud .do-band{opacity:.28}.wx-rain .do-band,.wx-snow .do-band,.wx-storm .do-band{opacity:.75;height:27%;top:8%}.ph-night .do-band{opacity:.55}",
/* Leben im Dorf */
".do-smoke{width:0;height:0}.do-smoke i{position:absolute;left:0;bottom:0;width:calc(26px*var(--u)*var(--s));height:calc(26px*var(--u)*var(--s));margin-left:calc(-13px*var(--u)*var(--s));border-radius:50%;background:radial-gradient(circle,rgba(238,241,246,.62),rgba(238,241,246,.22) 50%,transparent 70%);animation:doSmoke 7.2s linear infinite;opacity:0}.ph-night .do-smoke i{filter:brightness(.62)}@keyframes doSmoke{0%{opacity:0;transform:scale(.5)}12%{opacity:.85}100%{opacity:0;transform:translate(130%,-330%) scale(3.4)}}.rm .do-smoke{display:none}",
".do-tw i{position:absolute;width:calc(5px*var(--u));height:calc(5px*var(--u));border-radius:50%;background:#fff3c4;box-shadow:0 0 calc(9px*var(--u)) calc(2px*var(--u)) rgba(255,205,110,.85);animation:doBlink 3.2s ease-in-out infinite alternate}.do-tw{inset:0;pointer-events:none}.do-ws .do-tw{opacity:.35}@keyframes doBlink{0%,35%{opacity:.1}100%{opacity:1}}",
".do-lamp{width:0;height:0}.do-lamp::before{content:'';position:absolute;width:calc(64px*var(--u)*var(--s));height:calc(64px*var(--u)*var(--s));transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,rgba(255,226,160,.7),rgba(255,190,100,.2) 40%,transparent 68%)}",
/* Pistengerät (nachts) und Skifahrer (tags) auf der Piste */
".do-cat{left:0;top:0;width:calc(5px*var(--u));height:calc(4px*var(--u));border-radius:2px;background:#fff6d6;box-shadow:0 0 calc(14px*var(--u)) calc(6px*var(--u)) rgba(255,236,180,.75);offset-path:none;animation:doCat 80s ease-in-out infinite alternate}@keyframes doCat{0%{left:12.6%;top:30%}22%{left:13.4%;top:38%}45%{left:12.4%;top:46%}70%{left:13.6%;top:54%}100%{left:14.4%;top:60%}}",
".do-ski{width:calc(4px*var(--u));height:calc(9px*var(--u));border-radius:40% 40% 20% 20%;background:linear-gradient(#e2483d 55%,#1c2734 55%);animation:doSki 26s linear infinite}.do-ski.b{background:linear-gradient(#2d6fd0 55%,#1c2734 55%);animation-duration:33s;animation-delay:-14s}@keyframes doSki{0%{left:12%;top:29%;opacity:0;scale:.5}3%{opacity:1}14%{left:13.6%;top:34%}27%{left:12%;top:39.5%;scale:.65}40%{left:14%;top:45%}53%{left:12.4%;top:50.5%;scale:.85}64%{left:15%;top:56%}72%{left:13.4%;top:61%;scale:1;opacity:1}76%,100%{left:14.4%;top:64%;scale:1;opacity:0}}",
".do-birds{left:0;top:9%;width:3%;opacity:.7;animation:doFly 70s linear infinite}@keyframes doFly{0%{transform:translate(0,0)}100%{transform:translate(3400%,-120%)}}",
/* Niederschlag, Nebel, Gewitter vor dem Bild */
".do-fx,.do-fog,.do-flash,.do-scrim{position:absolute;inset:0;pointer-events:none;overflow:hidden}.do-fx i{position:absolute;inset:calc(-1*var(--t)) -20px 0;animation:doFall 8s linear infinite}.do-fx:not(.rn) i{filter:drop-shadow(0 0 1px rgba(30,50,90,.35))}@keyframes doFall{to{transform:translate(18px,var(--t))}}.do-fx.rn i{animation-name:doRain}@keyframes doRain{to{transform:translateY(var(--t))}}",
".do-fog i{position:absolute;left:-30%;width:160%;top:18%;height:60%;background:radial-gradient(34% 42% at 28% 50%,rgb(var(--fg)/.9),transparent),radial-gradient(38% 46% at 70% 55%,rgb(var(--fg)/.85),transparent);animation:doBand 70s ease-in-out infinite alternate}.do-fog i+i{top:44%;animation-duration:48s;animation-direction:alternate-reverse}.do-fog{opacity:.82}.dv .do-fog{opacity:.55}.wx-fog .do-img{filter:contrast(.82) brightness(1.04)}",
".do-flash{background:#e9f1ff;opacity:0;animation:doFlash 11s linear infinite}@keyframes doFlash{0%,91%,94%,100%{opacity:0}92%{opacity:.5}93%{opacity:.1}93.4%{opacity:.38}}",
".do-scrim{background:radial-gradient(90% 80% at 0% 0%,rgba(8,20,38,.52),rgba(8,20,38,.22) 45%,transparent 70%)}",
/* Mini-Bild (Postfach) */
".do-mini{inset:0}.do-mini .do-sc{width:auto;height:100%;left:auto;right:0;min-width:100%}",
/* Entdecken */
".dv{outline:none;position:fixed;inset:0;z-index:400;background:#0a1628;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}.dv-on,.dv-on body{overflow:hidden}.dv-pan{inset:0;cursor:grab}.dv-pan:active{cursor:grabbing}.dv .do-sc{will-change:transform}",
".dv-s{width:0;height:0;padding:0;border:0;background:none}.dv-s i{position:absolute;width:44px;height:44px;left:-22px;top:-22px;transform:scale(var(--iz,1));cursor:pointer}.dv-s i::before,.dv-s i::after{content:'';position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(10,24,42,.35),0 2px 8px rgba(0,0,0,.35)}.dv-s i::after{background:none;box-shadow:0 0 0 2px rgba(255,255,255,.9);animation:dvPulse 2.8s ease-out infinite}@keyframes dvPulse{0%{transform:scale(1);opacity:.9}70%,100%{transform:scale(2.4);opacity:0}}.dv-s:focus-visible i::before{background:var(--lamp,#ffc36b)}",
".dv-t{padding:0;border:0;background:none;transform:translateY(-100%);cursor:inherit;line-height:0}.dv-t img{width:100%;display:block;pointer-events:none}.do-wd .dv-t img,.do-wc.ph-dusk .dv-t img{filter:brightness(.6) saturate(.8)}.ph-night .dv-t img{filter:brightness(.42) saturate(.6) hue-rotate(10deg)}.dv-t::before{content:'';position:absolute;inset:-60%;border-radius:50%}.dv-t.ok::before{border:2px solid #ffc36b}.dv-t.ok img{filter:none}.dv-t.hop img{animation:dvHop .6s cubic-bezier(.3,1.6,.5,1)}@keyframes dvHop{40%{transform:translateY(-28%)}}.dv-t:focus-visible{outline:2px solid #ffc36b;outline-offset:4px}",
".dv-top{position:absolute;left:max(18px,env(safe-area-inset-left));top:calc(16px + env(safe-area-inset-top,0px));display:grid;gap:1px;padding:10px 16px;border-radius:16px;background:rgba(10,24,42,.6);color:#fff;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);pointer-events:none}.dv-top b{font-size:16px}.dv-n{font-size:13px;color:#d5e2ef}",
".dv-ctl{position:absolute;right:max(16px,env(safe-area-inset-right));top:calc(16px + env(safe-area-inset-top,0px));display:flex;gap:8px}.dv-ctl button{width:46px;height:46px;border:0;border-radius:50%;background:rgba(10,24,42,.6);color:#fff;font:600 20px/1 var(--f-body);cursor:pointer;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}.dv-ctl button:hover{background:rgba(10,24,42,.85)}.dv-ctl button:focus-visible{outline:3px solid #fff}",
".dv-card{position:absolute;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:max-content;max-width:min(460px,calc(100vw - 32px));display:grid;gap:4px;padding:14px 18px 15px;border-radius:18px;background:var(--panel);color:var(--ink);box-shadow:0 14px 40px rgba(0,0,0,.35);font-size:14.5px;line-height:1.5;text-wrap:pretty}.dv-card[hidden]{display:none}.dv-card b{font-size:16px}.dv-card span{color:var(--ink-2)}.dv-card .btn{justify-self:start;margin-top:6px}",
".rm *{animation:none!important}",
"@media (max-width:900px){.view-heute .hx-strip.has-alp{--ph:240px}.view-heute .has-alp .hx-now{left:16px;top:13px;right:64px}.view-heute .has-alp .hx-clock{font-size:40px}.view-heute .has-alp .hx-wx{font-size:13.5px}.do-go{right:12px;top:12px;width:42px;height:42px;padding:0;justify-content:center}.do-go span{display:none}",
"  .view-heute .hx-strip.has-alp .hx-fd{display:flex;flex-direction:column;align-items:center;text-align:center;gap:3px;padding:10px 3px 11px}.view-heute .has-alp .hx-fh{display:grid;justify-items:center;gap:3px}.view-heute .has-alp .hx-fh :is(b,svg){grid-column:1;grid-row:auto}.view-heute .has-alp .hx-fh svg{width:22px;height:22px}.view-heute .has-alp .hx-ft{justify-self:center;font-size:14px}.view-heute .has-alp .hx-fp{flex-direction:column;align-items:center;font-size:11.5px}.view-heute .has-alp .hx-fx{display:none}}",
"@media (prefers-reduced-motion:reduce){.ag-alp *,.dv *{animation:none!important}}"
].join("\n"));
})();
