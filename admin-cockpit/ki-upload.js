/* KI (Claude) – Beleg scannen/hochladen ohne Mail: Handykamera, Drag & Drop oder Dateiauswahl.
   Ein Fenster, ein Klick: nach dem Foto läuft „Scanne … · Lese Beleg …“ direkt im Fenster, danach zeigt jede Datei ein kompaktes
   Prüfblatt (Vorschaubild, Lieferant, Datum, Betrag, Steuer, Kategorie, Beschreibung – bei hoher KI-Sicherheit eingeklappt) und
   gleich die passende offene Bankbuchung (/admin/api/fin/suggest?amount=…). Die Buchung ist nur vorausgewählt – verbunden wird erst
   mit „Speichern & verbinden“ (nie automatisch). Gespeichert wird als offener Beleg (fertig erfasst) mit Datei; „Als Entwurf
   speichern“ legt wie früher nur einen Entwurf an. Liest die KI nicht (nicht eingerichtet, Limit, Fehler), bleibt das Blatt mit
   leeren Feldern und Bild – dann selbst ausfüllen. Einstieg: Finanzen → „Beleg scannen“/„Beleg erfassen“ und Ansicht „KI“. */
(function(){
"use strict";
var F=window.FSC, esc=F.esc;
var K=F.KI=F.KI||{};
var UQ=[], scanning=false, reading=0, seq=0, MODE="upload", CATS=null, TAKEN={}, SUGT={};
var MAXB=15*1024*1024, RATES=[20,13,10,0], HIGH=0.85, MATCH=60;   /* Vorauswahl nur ab 60 – setzt seit fin-proposals.js einen passenden Namen im Buchungstext voraus (ohne Namen max. 55) */

function readAsDataURL(file){ return new Promise(function(res,rej){ var r=new FileReader(); r.onload=function(){ res(String(r.result)); }; r.onerror=function(){ rej(new Error("Datei konnte nicht gelesen werden.")); }; r.readAsDataURL(file); }); }
/* Bilder: HEIC (falls der Browser es anzeigen kann) und große Fotos als JPEG (max. 2400 px, KI-Limit 5 MB) */
function prepImage(file){
  var heic=/\.(heic|heif)$/i.test(file.name)||/hei[cf]/i.test(file.type);
  if(!heic&&file.size<=3.5*1024*1024) return readAsDataURL(file).then(function(d){ return {name:file.name,mime:file.type,data:d}; });
  return new Promise(function(res,rej){
    var url=URL.createObjectURL(file), img=new Image();
    img.onload=function(){
      var s=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight)), c=document.createElement("canvas");
      c.width=Math.round(img.naturalWidth*s); c.height=Math.round(img.naturalHeight*s); c.getContext("2d").drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(url);
      res({name:file.name.replace(/\.[^.]+$/,"")+".jpg",mime:"image/jpeg",data:c.toDataURL("image/jpeg",0.85)});
    };
    img.onerror=function(){ URL.revokeObjectURL(url); rej(new Error(heic?"HEIC-Fotos kann dieser Browser nicht umwandeln – bitte als JPG oder PDF hochladen (iPhone: Einstellungen → Kamera → Formate → „Maximale Kompatibilität“).":"Bild konnte nicht gelesen werden.")); };
    img.src=url;
  });
}
function prep(file){
  if(file.size>MAXB) return Promise.reject(new Error("Größer als 15 MB."));
  if(/^image\//.test(file.type)||/\.(heic|heif|jpe?g|png|webp|gif)$/i.test(file.name)) return prepImage(file);
  if(/pdf|xml/.test(file.type)||/\.(pdf|xml)$/i.test(file.name)) return readAsDataURL(file).then(function(d){ return {name:file.name,mime:file.type||"application/pdf",data:d}; });
  return Promise.reject(new Error("Dateityp nicht unterstützt (PDF, JPG, PNG, HEIC oder XML-Rechnung)."));
}

/* ---------- Warteschlange: nacheinander scannen → hochladen → KI liest ---------- */
function find(k){ return UQ.filter(function(x){ return x.key===k; })[0]; }
function pending(){ return UQ.some(function(x){ return x.status==="warte"||x.status==="scanne"||x.status==="lese"; }); }
function addFiles(list,scan){
  var fs=Array.prototype.slice.call(list||[]).slice(0,30); if(!fs.length) return;
  fs.forEach(function(f){ UQ.push({key:"u"+(++seq),file:f,name:f.name,size:f.size,status:"warte",scan:!!scan&&/^image\//.test(f.type||"image/")&&!/\.pdf$/i.test(f.name||""),f:{},cands:null,sel:""}); });
  if(!document.getElementById("kiUp")) K.openUpload(MODE); else paint();
  next();
}
/* Zwei Spuren (28.12.2026): Fotos nacheinander aufbereiten (ein Worker), bis zu 3 Belege gleichzeitig lesen */
function next(){
  var it;
  if(!scanning&&(it=UQ.filter(function(x){ return x.status==="warte"&&x.scan; })[0])) scanOne(it);
  while(reading<3&&(it=UQ.filter(function(x){ return x.status==="warte"&&!x.scan; })[0])) readOne(it);
}
function scanOne(it){
  scanning=true; it.status="scanne"; paintItem(it);
  (F.scanDoc?F.scanDoc(it.file):Promise.reject(new Error("kein Scanner"))).then(function(p){ it.cropped=p.cropped; it.ready=p; it.clean=true; }).catch(function(){})   /* ohne Scan-Filter das Originalfoto lesen */
    .then(function(){ scanning=false; it.scan=false; it.status="warte"; next(); });
}
function readOne(it){
  reading++; it.status="lese"; paintItem(it);
  var old=it.old||[];
  (it.join?pdfOf(it.pages).then(function(d){ return {name:"beleg-"+it.pages.length+"-seiten.pdf",mime:"application/pdf",data:d}; }):it.ready?Promise.resolve(it.ready):prep(it.file)).then(function(p){
      if(/^image\//.test(p.mime||"")){ it.thumb=p.data; it.pages=[{d:p.data,ok:!!it.clean}]; paintItem(it); }
      var b={filename:p.name,mime:p.mime,data:p.data,keep:true}; if(old.length) b.replaces=old;
      return K.api("beleg-upload",b);
    })
    .then(function(j){ it.res=j; it.x=j.beleg||null; it.file=it.ready=it.old=null; initForm(it); it.status="bereit"; it.open=!high(it); it.showAll=it.selManual=false; it.sel=""; loadSug(it);
      if(!document.getElementById("kiUp")) F.toast("Beleg gelesen"+(it.x&&it.x.supplier?": "+it.x.supplier:""),false,"Prüfen",function(){ K.openUpload(MODE); }); })
    .catch(function(e){ it.status="fehler"; it.err=(e&&e.message)||"Fehler"; it.file=it.ready=null; })
    .then(function(){ reading--; paint(); K.load(true); if(F.current==="ki") F.render(); next(); });
}

/* ---------- Mehrere Seiten = ein Beleg (28.12.2026): Seiten als ein PDF zusammenfassen ---------- */
/* nicht selbst erzeugte Bilder neu zeichnen: ein PDF beachtet die Drehung aus der Kamera nicht */
function toJpeg(p){ if(p.ok&&/^data:image\/jpeg/.test(p.d)) return Promise.resolve(p.d);
  return new Promise(function(res,rej){ var i=new Image(); i.onload=function(){ var s=Math.min(1,2600/Math.max(i.naturalWidth,i.naturalHeight)), c=document.createElement("canvas"), x=c.getContext("2d"); c.width=Math.round(i.naturalWidth*s); c.height=Math.round(i.naturalHeight*s); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(i,0,0,c.width,c.height); res(c.toDataURL("image/jpeg",0.85)); };
    i.onerror=function(){ rej(new Error("Seite konnte nicht gelesen werden.")); }; i.src=p.d; }); }
function bytesOf(d){ var b=atob(d.slice(d.indexOf(",")+1)), u=new Uint8Array(b.length); for(var i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; }
function jpegInfo(u){ for(var i=2;i+9<u.length;){ if(u[i]!==255){ i++; continue; } var m=u[i+1]; if(m===255){ i++; continue; } if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC) return {h:u[i+5]<<8|u[i+6],w:u[i+7]<<8|u[i+8],n:u[i+9]}; i+=2+(u[i+2]<<8|u[i+3]); } throw new Error("Seite konnte nicht gelesen werden."); }
function pdfOf(pages){ return Promise.all(pages.map(toJpeg)).then(function(ds){
  var parts=[], pos=0, off=[], n=ds.length, enc=new TextEncoder();
  function put(x){ var b=typeof x==="string"?enc.encode(x):x; parts.push(b); pos+=b.length; }
  function obj(k,x){ off[k]=pos; put(k+" 0 obj\n"+x+"\nendobj\n"); }
  put("%PDF-1.4\n"); obj(1,"<</Type/Catalog/Pages 2 0 R>>");
  obj(2,"<</Type/Pages/Count "+n+"/Kids["+ds.map(function(d,i){ return (3+i*3)+" 0 R"; }).join(" ")+"]>>");
  ds.forEach(function(d,i){ var u=bytesOf(d), j=jpegInfo(u), k=3+i*3, W=j.h/j.w>2?227:j.w>j.h?842:595, H=Math.round(W*j.h/j.w), c="q "+W+" 0 0 "+H+" 0 0 cm /B Do Q";   /* Kassenbon 80 mm, sonst A4-Breite */
    obj(k,"<</Type/Page/Parent 2 0 R/MediaBox[0 0 "+W+" "+H+"]/Resources<</XObject<</B "+(k+2)+" 0 R>>>>/Contents "+(k+1)+" 0 R>>");
    obj(k+1,"<</Length "+c.length+">>\nstream\n"+c+"\nendstream");
    off[k+2]=pos; put((k+2)+" 0 obj\n<</Type/XObject/Subtype/Image/Width "+j.w+"/Height "+j.h+"/ColorSpace/"+(j.n===1?"DeviceGray":"DeviceRGB")+"/BitsPerComponent 8/Filter/DCTDecode/Length "+u.length+">>\nstream\n"); put(u); put("\nendstream\nendobj\n"); });
  var x=pos, N=3+n*3; put("xref\n0 "+N+"\n0000000000 65535 f \n"); for(var k=1;k<N;k++) put(("0000000000"+off[k]).slice(-10)+" 00000 n \n");
  put("trailer\n<</Size "+N+"/Root 1 0 R>>\nstartxref\n"+x+"\n%%EOF");
  if(pos>MAXB) throw new Error("Zu viele Seiten für einen Beleg (mehr als 15 MB).");
  return readAsDataURL(new Blob(parts,{type:"application/pdf"}));
}); }
function pageItem(d,nr){ return {key:"u"+(++seq),name:"Scan "+nr,size:d.length*0.75,status:"warte",clean:true,ready:{name:"scan-"+nr+".jpg",mime:"image/jpeg",data:d},f:{},cands:null,sel:""}; }
/* voriger, noch nicht gespeicherter Beleg, an den dieser als weitere Seite passt */
function prevOf(it){ var i=UQ.indexOf(it), p=UQ[i-1]; return i>0&&p.status==="bereit"&&it.status==="bereit"&&!p.saving&&!it.saving&&p.pages&&it.pages?p:null; }
F.action("kqjoin",function(k){ var it=find(k), p=it&&prevOf(it); if(!p) return;
  p.pages=p.pages.concat(it.pages); p.join=true; p.old=[p.res.uploadId,it.res.uploadId]; p.name=p.pages.length+" Seiten"; p.status="warte"; p.msg="";
  UQ=UQ.filter(function(x){ return x!==it; }); paint(); next(); });
F.action("kqpg",function(v){ var a=String(v).split("~"), it=find(a[0]); if(!it||it.status!=="seiten") return;
  if(a[1]==="one"){ it.join=true; it.name=it.pages.length+" Seiten"; it.status="warte"; }
  else { var i=UQ.indexOf(it); UQ.splice.apply(UQ,[i,1].concat(it.pages.map(function(p,n){ return pageItem(p.d,n+1); }))); }
  paint(); next(); });

/* ---------- Dokumentenscanner der eigenen iPhone-App (28.12.2026): Rand live erkannt, löst selbst aus, mehrere Seiten.
   Die App meldet {n} Seitenzahl, je Seite {d} und am Schluss {fertig} – oder {ab} (abgebrochen) bzw. {e} (Fehler). ---------- */
var AS=null;
function native(){ try{ return window.FSC_SCAN&&webkit.messageHandlers.scanner||null; }catch(e){ return null; } }
function pick(){ var i=document.createElement("input"); i.type="file"; i.className="fsd-scan"; i.accept="image/*,application/pdf"; i.multiple=true; i.hidden=true; i.setAttribute("data-pick","1"); document.querySelectorAll("body>.fsd-scan").forEach(function(o){ o.remove(); }); document.body.appendChild(i); i.click(); }
document.addEventListener("click",function(e){ var i=e.target, n; if(!i||!i.matches||!i.matches("input.fsd-scan,input#kiCam")||i.hasAttribute("data-pick")||!(n=native())) return;
  e.preventDefault(); e.stopPropagation(); n.postMessage({op:"start"}); },true);
F.action("kqfile",pick);
F.appScan=function(m){
  if(m.ab||m.e){ if(AS){ var a=AS; AS=null; UQ=UQ.filter(function(x){ return x!==a; }); paint(); }
    F.toast(m.e?"Scannen hat nicht geklappt: "+m.e:"Nichts gescannt",!!m.e,"Datei wählen",pick); return; }
  if(m.n){ MODE="scan"; AS={key:"u"+(++seq),name:m.n===1?"Scan":m.n+" Seiten",size:0,status:"scanne",pages:[],f:{},cands:null,sel:""}; UQ.push(AS); if(!document.getElementById("kiUp")) K.openUpload("scan"); else paint(); }
  if(m.d&&AS){ AS.pages.push({d:"data:image/jpeg;base64,"+m.d,ok:true}); AS.size+=m.d.length*0.75; if(!AS.thumb){ AS.thumb=AS.pages[0].d; paintItem(AS); } }
  if(m.fertig&&AS){ var it=AS; AS=null;
    if(it.pages.length===1){ UQ[UQ.indexOf(it)]=pageItem(it.pages[0].d,1); paint(); next(); }
    else if(it.pages.length){ it.status="seiten"; paint(); }
    else { UQ=UQ.filter(function(x){ return x!==it; }); paint(); } }
};

/* ---------- Formular-Zustand je Beleg ---------- */
function lastCat(){ try{ return String(localStorage.getItem("fsc_sev_cat")||"").replace(/^"|"$/g,""); }catch(e){ return ""; } }
function eurOk(x){ return !x||!x.currency||x.currency==="EUR"; }
function linesOf(x){ return ((x&&x.lines)||[]).filter(function(l){ return l.gross>0; }); }
function initForm(it){
  var x=it.x||{}, eur=eurOk(x), lines=linesOf(x), r=lines.length===1?lines[0].rate:(x.tax>0?20:0);
  it.f={kind:x.isCreditNote?"cn":"inv",supplier:x.supplier||"",date:x.invoiceDate||F.ymd(),gross:eur&&x.gross>0?(+x.gross).toFixed(2):"",
    rate:lines.length>1&&eur?"mix":String(RATES.indexOf(r)>-1?r:20),cat:x.accountingTypeId||lastCat()||"",
    desc:String((x.description||"")+(x.invoiceNumber&&String(x.description||"").indexOf(x.invoiceNumber)<0?" · Nr. "+x.invoiceNumber:"")).replace(/^ · /,"").slice(0,200)};
  if(!it.f.desc) it.f.desc=String(it.name||"").replace(/\.[^.]+$/,"").slice(0,200);
  it.f.rule=F.taxRuleOk(x.taxRule)?String(x.taxRule):"9"; if(F.taxRuleZero(it.f.rule)) it.f.rate="0";   /* Steuerliche Regel: KI-Vorschlag, sonst Vorsteuer abziehbar */
}
function num(v){ var n=parseFloat(String(v==null?"":v).replace(",",".")); return isFinite(n)?Math.round(n*100)/100:0; }
function catName(id){ var c=(CATS||[]).filter(function(t){ return t.id===id; })[0]; return c?c.name:""; }
function catOk(id){ return !!id&&(!CATS||CATS.some(function(t){ return t.id===id; })); }
function mixOk(it){ if(it.f.rate!=="mix") return true; var s=0; linesOf(it.x).forEach(function(l){ s+=+l.gross||0; }); return Math.abs(s-num(it.f.gross))<=0.02; }
function valid(it){ return num(it.f.gross)>0&&catOk(it.f.cat)&&mixOk(it); }
/* hohe KI-Sicherheit: Details eingeklappt, „Alle speichern“ erlaubt */
function high(it){ var x=it.x; return !!x&&(+x.confidence||0)>=HIGH&&x.isInvoice!==false&&eurOk(x)&&!(it.res&&it.res.dupes&&it.res.dupes.length)&&valid(it); }
function taxTxt(it){
  var g=num(it.f.gross); if(!(g>0)) return "";
  if(F.taxRuleZero(it.f.rule)) return F.taxRuleName(it.f.rule)+" · 0 % (die UVA rechnet 20 %)";
  if(it.f.rule==="10") return "Keine Vorsteuer"+(+it.f.rate?" · "+it.f.rate+" % USt":"");
  if(it.f.rate==="mix") return linesOf(it.x).map(function(l){ return l.rate+" %: "+F.eur(l.gross); }).join(" · ");
  var r=+it.f.rate; return r?r+" % · VSt "+F.eur(g-g/(1+r/100)):"0 % · ohne VSt";
}

/* ---------- Passende Buchung (nur Vorschlag; verbunden wird erst mit Klick) ---------- */
function loadSug(it){
  var g=num(it.f.gross); if(!(g>0)){ it.cands=[]; it.sel=""; paintMatch(it); return; }
  var q="amount="+encodeURIComponent(g.toFixed(2))+"&date="+encodeURIComponent(it.f.date||"")+"&name="+encodeURIComponent(it.f.supplier||"")+"&desc="+encodeURIComponent(String(it.f.desc||"").slice(0,120))+"&cd="+(it.f.kind==="cn"?"D":"C"), my=it.sugQ=q;
  it.cands=null; paintMatch(it);
  F.api("/admin/api/fin/suggest?"+q).then(function(j){
    if(it.sugQ!==my) return;
    it.cands=(j&&j.ok?(j.candidates||[]):[]).filter(function(c){ return c.type==="tx"&&!TAKEN[c.id]; });
    if(it.sel&&!it.cands.some(function(c){ return c.id===it.sel; })) it.sel="";
    if(!it.selManual){ var top=it.cands[0], used=UQ.some(function(y){ return y!==it&&y.status!=="erledigt"&&y.sel&&top&&y.sel===top.id; });
      it.sel=top&&top.score>=MATCH&&!used?top.id:""; }
    paintMatch(it); paintFoot(it);
  }).catch(function(){ if(it.sugQ!==my) return; it.cands=[]; paintMatch(it); });
}
function candOf(it,id){ return (it.cands||[]).filter(function(c){ return c.id===id; })[0]; }
function candTxt(c){ return '<b>'+esc(c.name||"Umsatz")+'</b> · <span class="money">'+F.eur(c.amount)+'</span> · '+esc(F.de(c.date))+(c.account?' · '+esc(c.account):''); }
function matchHtml(it){
  if(it.cands===null) return '<span class="muted small">'+spin()+' Suche passende Buchung …</span>';
  if(!it.cands.length) return '<span class="muted small">Keine offene Bankbuchung mit diesem Betrag – zuordnen geht auch später unter Finanzen.</span>';
  var c=it.sel&&candOf(it,it.sel);
  if(c&&!it.showAll) return '<div class="kq-hit"><span class="kq-ok">✓</span><div class="kq-hl"><div>Passende Buchung: '+candTxt(c)+'</div><span class="muted small">'+esc((c.reasons||[]).join(" · "))+'</span></div>'+
    '<button type="button" class="kq-link" data-act="kqm:'+it.key+'~list">ändern</button></div>';
  return '<div class="kq-cl"><span class="muted small">'+(c?'Buchung wählen':'Mögliche Buchung – zum Verbinden antippen')+'</span>'+
    it.cands.map(function(x){ var on=x.id===it.sel; return '<button type="button" class="kq-c'+(on?' on':'')+'" aria-pressed="'+on+'" data-act="kqm:'+it.key+'~pick~'+esc(x.id)+'"><span class="kq-r">'+(on?'✓':'')+'</span><span class="kq-hl"><span>'+candTxt(x)+'</span><span class="muted small">'+esc(x.sub||"")+'</span><span class="muted small">'+esc((x.reasons||[]).join(" · "))+'</span></span></button>'; }).join("")+
    '<button type="button" class="kq-c'+(!it.sel?' on':'')+'" aria-pressed="'+(!it.sel)+'" data-act="kqm:'+it.key+'~none"><span class="kq-r">'+(!it.sel?'✓':'')+'</span><span class="kq-hl"><span>Keine Buchung verbinden</span></span></button></div>';
}

/* ---------- Darstellung ---------- */
function spin(){ return '<span class="kq-spin" aria-hidden="true"></span>'; }
function thumbHtml(it){
  var inner=it.thumb?'<img src="'+esc(it.thumb)+'" alt="">':'<span class="kq-pdf">'+esc((String(it.name||"").split(".").pop()||"PDF").toUpperCase().slice(0,4))+'</span>';
  return it.res&&it.res.uploadId?'<button type="button" class="kq-thumb" data-act="kqview:'+it.key+'" title="Beleg ansehen" aria-label="Beleg ansehen">'+inner+'</button>':'<span class="kq-thumb">'+inner+'</span>';
}
function catOpts(sel){
  if(!CATS) return '<option value="'+esc(sel||"")+'">Kategorien werden geladen …</option>';
  var used=CATS.filter(function(t){ return t.used>0; }), rest=CATS.filter(function(t){ return !(t.used>0); }), o=function(t){ return '<option value="'+esc(t.id)+'"'+(t.id===sel?' selected':'')+'>'+esc(t.name)+'</option>'; };
  return '<option value="">Kategorie wählen …</option>'+(used.length?'<optgroup label="Häufig verwendet">'+used.map(o).join("")+'</optgroup>':'')+'<optgroup label="Alle Kategorien">'+rest.map(o).join("")+'</optgroup>';
}
function fieldsHtml(it){
  var f=it.f, k=it.key, a=' data-kq="'+k+'" data-k=';
  var rateOpts=(it.x&&linesOf(it.x).length>1&&eurOk(it.x)?'<option value="mix"'+(f.rate==="mix"?' selected':'')+'>Mehrere ('+linesOf(it.x).map(function(l){ return l.rate+" %"; }).join(" / ")+')</option>':'')+
    RATES.map(function(r){ return '<option value="'+r+'"'+(String(r)===f.rate?' selected':'')+'>'+r+' %</option>'; }).join("");
  return '<div class="kq-f">'+
    '<label class="fl kq-w">Art<select class="f"'+a+'"kind"><option value="inv">Rechnung (wir zahlen)</option><option value="cn"'+(f.kind==="cn"?' selected':'')+'>Gutschrift vom Lieferanten (Geld zurück)</option></select></label>'+
    '<label class="fl kq-w">Lieferant<input class="f"'+a+'"supplier" list="mvContacts" value="'+esc(f.supplier)+'" autocomplete="off"></label>'+
    '<label class="fl">Datum<input class="f"'+a+'"date" type="date" value="'+esc(f.date)+'"></label>'+
    '<label class="fl">Betrag brutto (€)<input class="f num"'+a+'"gross" type="number" step="0.01" min="0.01" inputmode="decimal" value="'+esc(f.gross)+'"></label>'+
    '<label class="fl">Steuersatz<select class="f"'+a+'"rate"'+(F.taxRuleZero(f.rule)?' disabled title="Bei dieser Regel steht keine österr. USt auf der Rechnung"':'')+'>'+rateOpts+'</select></label>'+
    F.taxRuleSelect('data-kq="'+k+'" data-k="rule" data-rate="[data-k=rate]"',f.rule).replace('class="fl trl"','class="fl trl kq-w"')+
    '<label class="fl">Kategorie<select class="f kq-cat"'+a+'"cat">'+catOpts(f.cat)+'</select></label>'+
    '<label class="fl kq-w">Beschreibung<input class="f"'+a+'"desc" maxlength="200" value="'+esc(f.desc)+'"></label></div>';
}
function sumHtml(it){
  var f=it.f, x=it.x, g=num(f.gross), cn=catName(f.cat)||(x&&x.accountingTypeId===f.cat?x.accountingTypeName:"");
  return '<b class="kq-sup">'+esc(f.supplier||"Lieferant fehlt")+'</b><span class="kq-amt money">'+(g>0?F.eur(g):'<span class="bad-t">Betrag fehlt</span>')+'</span>'+
    '<span class="muted small">'+esc(F.de(f.date)||"ohne Datum")+(taxTxt(it)?' · '+esc(taxTxt(it)):'')+'</span>'+
    '<span class="muted small">'+(cn?esc(cn):'<span class="bad-t">Kategorie fehlt</span>')+(f.desc?' · '+esc(f.desc):'')+'</span>'+
    '<span class="kitags">'+(x?K.conf(x.confidence):'<span class="tag grey">ohne KI</span>')+(x&&x.invoiceNumber?'<span class="tag grey">Nr. '+esc(x.invoiceNumber)+'</span>':'')+'</span>';
}
function notesHtml(it){
  var x=it.x, r=it.res||{}, out="";
  if(!x) out+='<div class="kq-warn">'+esc(r.kiError?"KI konnte den Beleg nicht lesen: "+r.kiError:"Keine KI-Daten")+' – bitte die Felder selbst ausfüllen.</div>';
  else {
    if(!eurOk(x)) out+='<div class="kq-warn">Rechnung in '+esc(x.currency)+' ('+esc(String(x.gross))+' '+esc(x.currency)+') – bitte den Euro-Betrag laut Kontoauszug eintragen.</div>';
    if(x.isInvoice===false) out+='<div class="kq-warn">Laut KI ist das vermutlich keine Rechnung.</div>';
    if(x.notes&&it.open) out+='<div class="muted small">'+esc(x.notes)+'</div>';
  }
  return out+(K.dupesHtml?K.dupesHtml(r.dupes):"");
}
function footHtml(it){
  var c=it.sel&&candOf(it,it.sel), dis=it.saving?' disabled':'';
  return '<button type="button" class="kq-link" data-act="kqsave:'+it.key+'~draft"'+dis+'>Als Entwurf speichern</button>'+
    '<button type="button" class="btn primary kq-go" data-act="kqsave:'+it.key+'"'+dis+'>'+(it.saving?spin()+' Speichere …':c?'Speichern &amp; verbinden':'Speichern')+'</button>';
}
function itemHtml(it){
  var k=it.key, st=it.status;
  if(st==="warte"||st==="scanne"||st==="lese") return '<div class="kq kq-busy" id="kq-'+k+'">'+thumbHtml(it)+'<div class="kq-hl"><b>'+spin()+' '+(st==="scanne"?"Scanne …":st==="lese"?"Lese Beleg …":"Wartet …")+'</b><span class="muted small">'+esc(it.name)+' · '+Math.max(1,Math.round(it.size/1024))+' KB</span></div></div>';
  if(st==="seiten") return '<div class="kq" id="kq-'+k+'"><b>'+it.pages.length+' Seiten gescannt – gehören sie zusammen?</b><div class="kq-pgs">'+it.pages.map(function(p,i){ return '<span class="kq-thumb"><img src="'+esc(p.d)+'" alt="Seite '+(i+1)+'"></span>'; }).join("")+'</div>'+
    '<div class="kq-pgb"><button type="button" class="btn primary" data-act="kqpg:'+k+'~one">Ja, ein Beleg</button><button type="button" class="btn" data-act="kqpg:'+k+'~each">Nein, '+it.pages.length+' Belege</button></div></div>';
  if(st==="fehler") return '<div class="kq kq-busy" id="kq-'+k+'">'+thumbHtml(it)+'<div class="kq-hl"><b>'+esc(it.name)+'</b><span class="bad-t small">'+esc(it.err)+'</span></div><button type="button" class="btn icon" data-act="kiupdrop:'+k+'" title="Entfernen" aria-label="Entfernen">'+F.svg("close")+'</button></div>';
  if(st==="erledigt") return '<div class="kq kq-busy kq-done" id="kq-'+k+'">'+thumbHtml(it)+'<div class="kq-hl"><b><span class="kq-ok">✓</span> '+esc(it.f.supplier||it.name)+' · <span class="money">'+F.eur(num(it.f.gross))+'</span></b><span class="muted small">'+esc(it.doneTxt||"gespeichert")+'</span></div>'+(it.vid?'<button type="button" class="btn" data-act="sdvou:'+esc(it.vid)+'">Ansehen</button>':'')+'</div>';
  return '<div class="kq" id="kq-'+k+'"><div class="kq-top">'+thumbHtml(it)+'<div class="kq-sum" id="kqs-'+k+'">'+sumHtml(it)+'</div></div>'+notesHtml(it)+
    (prevOf(it)?'<button type="button" class="kq-link kq-more" data-act="kqjoin:'+k+'">Weitere Seite vom Beleg darüber? Zusammenlegen</button>':'')+
    (it.open?fieldsHtml(it):'<button type="button" class="kq-link kq-more" data-act="kqopen:'+k+'">Details ändern</button>')+
    '<div class="kq-match" id="kqm-'+k+'">'+matchHtml(it)+'</div>'+
    '<div class="err small" id="kqe-'+k+'">'+esc(it.msg||"")+'</div><div class="kq-foot" id="kqf-'+k+'">'+footHtml(it)+'</div></div>';
}
function allOk(){ var r=UQ.filter(function(x){ return x.status==="bereit"; }); return r.length>=2&&!pending()&&r.every(high); }
function headHtml(){
  var r=UQ.filter(function(x){ return x.status==="bereit"; }).length, n=UQ.filter(function(x){ return x.status!=="fehler"; }).length, d=UQ.filter(function(x){ return x.status==="erledigt"; }).length;
  return (n>1?'<span class="muted small">'+d+' von '+n+' gespeichert</span>':'<span></span>')+(allOk()?'<button type="button" class="btn primary" data-act="kqall"'+(UQ.some(function(x){ return x.saving; })?' disabled':'')+'>Alle '+r+' speichern</button>':'');
}
function dropHtml(){
  return '<div class="kidrop" id="kiDrop" tabindex="0" role="button" aria-label="Dateien hier ablegen oder auswählen">'+F.svg("spark")+'<b>'+(window.matchMedia&&matchMedia("(pointer:coarse)").matches?'Belege fotografieren oder auswählen':'Belege hierher ziehen')+'</b><span class="muted">PDF, JPG, PNG, HEIC oder XML-Rechnung · bis 15 MB · mehrere auf einmal</span>'+
    '<span class="row wrap" style="justify-content:center"><label class="btn primary">'+F.svg("upload")+'Dateien wählen<input type="file" id="kiFiles" multiple accept="application/pdf,image/*,.pdf,.xml,.heic,.heif" hidden></label>'+
    '<label class="btn">'+F.svg("camera")+'Foto aufnehmen<input type="file" id="kiCam" accept="image/*,application/pdf" capture="environment" multiple hidden></label></span></div>';
}
function bodyHtml(){
  var scan=MODE==="scan";
  return '<div class="stackf" id="kiUp"><div class="row-between"><h2 style="font-size:19px">'+(scan?"Beleg scannen":"Beleg hochladen (KI)")+'</h2>'+F.btnClose("data-closemodal autofocus")+'</div>'+
    (scan?'':'<p class="muted" style="margin:0">Claude liest Lieferant, Datum, Beträge und Steuer aus und sucht die passende Bankbuchung. Ein Klick speichert den Beleg (mit Datei) und verbindet ihn.</p>'+(K.st&&!K.st.configured?K.notSetHtml():'')+dropHtml())+
    '<div class="kq-head" id="kqHead">'+headHtml()+'</div>'+
    '<div class="kq-list" id="kqList">'+UQ.map(itemHtml).join("")+'</div>'+
    (scan?'<label class="kq-link kq-addcam">+ Weiterer Beleg<input type="file" id="kiCam" accept="image/*,application/pdf" capture="environment" multiple hidden></label>'+(native()?'<button type="button" class="kq-link kq-addcam" data-act="kqfile">Datei oder Foto wählen</button>':''):'')+
    '<datalist id="mvContacts"></datalist></div>';
}
function repl(id,html){ var n=document.getElementById(id); if(n) n.outerHTML=html; return !!n; }
function paint(){ var r=document.getElementById("kiUp"); if(r){ var l=document.getElementById("kqList"); if(l) l.innerHTML=UQ.map(itemHtml).join(""); paintHead(); } if(F.current==="ki") F.render(); }
function paintItem(it){ if(!document.getElementById("kiUp")) return; if(!repl("kq-"+it.key,itemHtml(it))) paint(); }
function paintHead(){ var h=document.getElementById("kqHead"); if(h) h.innerHTML=headHtml(); }
function paintMatch(it){ var n=document.getElementById("kqm-"+it.key); if(n) n.innerHTML=matchHtml(it); paintFoot(it); }
function paintFoot(it){ var n=document.getElementById("kqf-"+it.key); if(n) n.innerHTML=footHtml(it); var e=document.getElementById("kqe-"+it.key); if(e) e.textContent=it.msg||""; }
function paintSum(it){ var n=document.getElementById("kqs-"+it.key); if(n) n.innerHTML=sumHtml(it); paintHead(); }
function loadCats(){
  F.loadMeta(function(meta){
    if(meta&&meta.accountingTypes) CATS=meta.accountingTypes;
    else if(!CATS) CATS=[];
    Array.prototype.forEach.call(document.querySelectorAll("#kiUp .kq-cat"),function(s){ var it=find(s.getAttribute("data-kq")); if(it) s.innerHTML=catOpts(it.f.cat); });
    UQ.forEach(function(it){ if(it.status==="bereit"){ if(!it.open&&!high(it)){ it.open=true; paintItem(it); } else paintSum(it); } });
    var dl=document.getElementById("mvContacts"); if(dl&&meta&&meta.contacts) dl.innerHTML=meta.contacts.map(function(c){ return '<option value="'+esc(c.name)+'"></option>'; }).join("");
  });
}

/* ---------- Speichern: offener Beleg mit Datei + (falls gewählt) Buchung verbinden ---------- */
function save(it,draft){
  if(!it||it.status!=="bereit"||it.saving) return Promise.resolve(false);
  var f=it.f, x=it.x||{}, g=num(f.gross);
  it.msg="";
  if(!(g>0)) it.msg="Bitte den Rechnungsbetrag (brutto) eingeben.";
  else if(!catOk(f.cat)) it.msg="Bitte eine Kategorie wählen.";
  else if(!mixOk(it)) it.msg="Der Betrag passt nicht mehr zu den Steuersätzen – bitte einen Steuersatz wählen.";
  if(it.msg){ if(!it.open){ it.open=true; paintItem(it); } else paintFoot(it); return Promise.resolve(false); }
  var c=!draft&&it.sel&&candOf(it,it.sel);
  var body={uploadId:it.res.uploadId,mail:{filename:it.res.filename||x.filename||it.name},supplierName:String(f.supplier||"").trim(),date:f.date,description:String(f.desc||"").trim(),gross:g,
    taxRate:f.rate==="mix"?20:+f.rate,accountingTypeId:f.cat,open:!draft,confirm:true};
  if(f.rate==="mix") body.positions=linesOf(x).map(function(l){ return {gross:l.gross,taxRate:l.rate}; });
  if(f.kind==="cn") body.credit=true;   /* Lieferantengutschrift: Ausgabe-Beleg mit Minusbetrag (Server) */
  if(x.deliveryFrom){ body.deliveryDate=x.deliveryFrom; if(x.deliveryTo) body.deliveryDateUntil=x.deliveryTo; }
  if(c) body.txId=c.id;
  try{ localStorage.setItem("fsc_sev_cat",f.cat); }catch(e){}
  it.saving=true; paintFoot(it); paintHead();
  return (K.sevVersion?K.sevVersion():Promise.resolve("")).then(function(ver){
    if(F.taxRuleOk(f.rule)) body.taxRule=f.rule;   /* gewählte steuerliche Regel (Server prüft, ob die Buchhaltung Regeln kennt) */
    return F.api("/admin/api/sevdesk/voucher",{body:body});
  }).then(function(j){
    it.saving=false;
    if(!j||!j.ok){ it.msg="Nicht gespeichert: "+((j&&j.error)||"unbekannter Fehler"); paintFoot(it); paintHead(); return false; }
    it.status="erledigt"; it.vid=j.id; it.pages=null;
    if(j.booked){ TAKEN[c.id]=1; it.doneTxt="mit Buchung verbunden: "+(c.name||"Umsatz")+" · "+F.de(c.date);
      var S=F.sevState; if(S&&S.bank&&S.bank.transactions) S.bank.transactions=S.bank.transactions.filter(function(t){ return t.id!==c.id; });
      UQ.forEach(function(y){ if(y!==it&&y.status==="bereit"&&y.cands){ y.cands=y.cands.filter(function(z){ return z.id!==c.id; }); if(y.sel===c.id){ y.sel=""; y.selManual=false; } paintMatch(y); } }); }
    else it.doneTxt=draft?"als Entwurf gespeichert":j.opened?"gespeichert (offen)":"gespeichert";
    var msg=j.booked?"Beleg gespeichert und mit Buchung verbunden":draft?"Beleg als Entwurf gespeichert":"Beleg gespeichert";
    if(c&&!j.booked) F.toast("Beleg gespeichert – Buchung nicht verbunden: "+(j.bookError||j.openError||"unbekannter Fehler"),true);
    else if(!draft&&j.openError) F.toast("Beleg als Entwurf gespeichert – „fertig erfasst“ fehlgeschlagen: "+j.openError,true);
    else F.toast(msg);
    paintItem(it); paintHead(); afterSave();
    return true;
  }).catch(function(){ it.saving=false; it.msg="Keine Verbindung zum Server."; paintFoot(it); paintHead(); return false; });
}
var finT=null;
function afterSave(){
  clearTimeout(finT); finT=setTimeout(function(){ if(F.finAfterBook) F.finAfterBook(); if(F.finTxReset) F.finTxReset(); F.load(true); },300);
  if(!pending()&&!UQ.some(function(y){ return y.status==="bereit"||y.status==="fehler"||y.status==="seiten"; })) setTimeout(function(){ if(document.getElementById("kiUp")&&!pending()&&!UQ.some(function(y){ return y.status==="bereit"||y.status==="seiten"; })){ F.closeModal(); UQ=UQ.filter(function(y){ return y.status!=="erledigt"; }); if(F.current==="ki") F.render(); } },900);
}

/* ---------- Einstieg ---------- */
/* Handy-Scan: Kamera-Foto(s) direkt einlesen – Fortschritt und Prüfblatt im selben Fenster */
K.scan=function(files){ MODE="scan"; if(!document.getElementById("kiUp")) K.openUpload("scan"); addFiles(files,true); };
K.openUpload=function(mode){
  if(mode==="scan"||mode==="upload") MODE=mode; else MODE="upload";
  if(!document.getElementById("kiUp")) UQ=UQ.filter(function(y){ return y.status!=="erledigt"; });
  K.load(false); F.modal(bodyHtml(),"wide kqdlg"); loadCats();
};
/* Ansicht „KI“: Ablage + kurze Liste; geprüft wird im Fenster */
K.uploadPanelHtml=function(){
  var open=UQ.filter(function(x){ return x.status!=="erledigt"; });
  return K.panel("ki-upload","Beleg hochladen","Ohne Mail: Datei ablegen oder am Handy fotografieren","",dropHtml()+(open.length?'<div class="kilist">'+open.map(function(it){
    var st={warte:["grey","wartet"],scanne:["info","Scanne …"],lese:["info","Lese Beleg …"],seiten:["info","Seiten prüfen"],bereit:["ok","bereit"],fehler:["bad","Fehler"]}[it.status]||["grey",it.status];
    return '<div class="kirow"><div class="kimain"><b>'+esc(it.f.supplier||it.name)+'</b> <span class="muted">'+esc(it.name)+'</span>'+(it.err?'<div class="bad-t" style="font-size:13px">'+esc(it.err)+'</div>':'')+'</div><div class="kiamt num money">'+(num(it.f.gross)?F.eur(num(it.f.gross)):'')+'</div>'+
      '<div class="row wrap"><span class="tag '+st[0]+'">'+st[1]+'</span>'+(it.status==="bereit"||it.status==="seiten"?'<button type="button" class="btn primary" data-act="kiupload">Prüfen &amp; speichern</button>':'')+'</div></div>'; }).join("")+'</div>':''));
};
/* Zähler für die KI-Ansicht (Kennzahlen, „Braucht dich“): offene bzw. fertig ausgelesene Uploads */
K.uploadOpenCount=function(){ return UQ.filter(function(x){ return x.status!=="erledigt"; }).length; };
K.uploadReadyCount=function(){ return UQ.filter(function(x){ return x.status==="bereit"; }).length; };
F.action("kiupload",function(){ K.openUpload("upload"); });
F.listen("change","#kiFiles,#kiCam",function(el){ var fs=el.files; addFiles(fs,el.id==="kiCam"); el.value=""; });
F.listen("dragover","#kiDrop",function(el,e){ e.preventDefault(); el.classList.add("on"); });
F.listen("drop","#kiDrop",function(el,e){ e.preventDefault(); el.classList.remove("on"); if(e.dataTransfer&&e.dataTransfer.files) addFiles(e.dataTransfer.files,false); });
F.listen("keydown","#kiDrop",function(el,e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); var i=el.querySelector("#kiFiles"); if(i) i.click(); } });
F.action("kiupdrop",function(k){ UQ=UQ.filter(function(x){ return x.key!==k; }); paint(); });
/* alte Aktion (Links aus früheren Ansichten): öffnet das Fenster */
F.action("kiupopen",function(){ K.openUpload(MODE); });
F.action("kqview",function(k){ var it=find(k); if(!it||!it.res||!it.res.uploadId) return; var u="/admin/api/ki/beleg-upload?id="+encodeURIComponent(it.res.uploadId);
  if(F.viewDoc) F.viewDoc(u,it.f.supplier||it.name||"Beleg"); else window.open(u,"_blank","noopener"); });
F.action("kqopen",function(k){ var it=find(k); if(!it) return; it.open=true; paintItem(it); });
F.action("kqm",function(v){ var p=String(v).split("~"), it=find(p[0]); if(!it) return;
  if(p[1]==="list") it.showAll=true;
  else if(p[1]==="none"){ it.sel=""; it.selManual=true; it.showAll=true; }
  else if(p[1]==="pick"){ it.sel=p[2]; it.selManual=true; it.showAll=false; }
  paintMatch(it); });
F.action("kqsave",function(v){ var p=String(v).split("~"); save(find(p[0]),p[1]==="draft"); });
F.action("kqall",function(){
  var list=UQ.filter(function(x){ return x.status==="bereit"; }), i=0, ok=0;
  (function step(){ if(i>=list.length){ if(list.length>1) F.toast(ok+" von "+list.length+" Belegen gespeichert",ok<list.length); return; } save(list[i++],false).then(function(r){ if(r) ok++; step(); }); })();
});
F.listen("input","[data-kq]",function(el){ var it=find(el.getAttribute("data-kq")), k=el.getAttribute("data-k"); if(!it||!it.f) return; it.f[k]=el.value; it.msg=""; paintSum(it);
  if(k==="gross"||k==="date"||k==="supplier"){ clearTimeout(SUGT[it.key]); SUGT[it.key]=setTimeout(function(){ loadSug(it); },600); } });
F.listen("change","[data-kq]",function(el){ var it=find(el.getAttribute("data-kq")), k=el.getAttribute("data-k"); if(!it||!it.f) return; it.f[k]=el.value; paintSum(it); paintFoot(it); if(k==="kind") loadSug(it); });

/* Neues Design (03.12.2026): Ablage als ruhige Fläche, Prüfblätter als Karten (Radius 18, kein Rahmen), Felder/Kandidaten als Flächen, Pillen */
F.css([
".kidrop{border:2px dashed var(--line-2);border-radius:20px;padding:24px 16px;display:grid;gap:8px;justify-items:center;text-align:center;cursor:pointer;background:var(--sunk);transition:background .15s,border-color .15s}",
".kidrop.on,.kidrop:hover{border-color:var(--glow);background:var(--glow-soft)}",
".kidrop>svg{width:24px;height:24px;padding:12px;box-sizing:content-box;border-radius:50%;background:var(--glow-soft);color:var(--glow)}.kidrop>b{font-size:15px;font-weight:800}.kidrop .btn svg{width:16px;height:16px;color:currentColor}",
".dialog.kqdlg{gap:14px}",
".kq-list{display:grid;gap:12px}",
".kq-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.kq-head:empty{display:none}",
".kq{border:0;border-radius:20px;padding:14px;display:grid;gap:12px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh)}",
".dialog .kq{background:var(--sunk);box-shadow:none}",
".kq-pgs{display:flex;gap:8px;overflow-x:auto;padding:1px}.kq-pgb{display:grid;grid-template-columns:1fr 1fr;gap:8px}.kq-pgb .btn{min-height:46px}",
".kq-busy{grid-template-columns:auto minmax(0,1fr) auto;align-items:center}",
".kq-done,.dialog .kq-done{background:var(--ok-soft);border-color:transparent}",
".kq-top{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:start}",
".kq-thumb{width:64px;height:84px;border-radius:12px;overflow:hidden;border:0;box-shadow:0 0 0 1px var(--line);background:var(--panel-solid,var(--panel));display:grid;place-items:center;padding:0;flex:none}",
"button.kq-thumb{cursor:zoom-in}",
".kq-thumb img{width:100%;height:100%;object-fit:cover;display:block}",
".kq-pdf{font-size:11px;font-weight:800;color:var(--ink-2)}",
".kq-sum,.kq-hl{display:grid;gap:2px;min-width:0}",
".kq-sum .kitags{margin-top:3px}.kq .kitags .tag{border-radius:99px}",
".kq-sup{font-size:16px;font-weight:800;overflow-wrap:anywhere;text-wrap:balance}",
".kq-amt{font-size:24px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.2}",
".kq .small,.kq-head .small{font-size:12.5px}",
".kq-f{display:grid;grid-template-columns:1fr 1fr;gap:8px 10px}.kq-f .kq-w{grid-column:1/-1}",
".dialog .kq input.f,.dialog .kq select.f,.dialog .kq textarea.f{background:var(--panel-solid,var(--panel))}",
".kq-warn{border-left:0;background:var(--warn-soft);color:var(--ink);border-radius:12px;padding:8px 12px;font-size:13px}",
".kq-match{border-top:1px solid var(--line);padding-top:10px}",
".kq-hit{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px;align-items:start;background:var(--ok-soft);border-radius:14px;padding:10px 12px}",
".kq-ok{color:var(--ok);font-weight:800}",
".kq-cl{display:grid;gap:6px}",
".kq-c{display:grid;grid-template-columns:20px minmax(0,1fr);gap:6px;text-align:left;border:0;box-shadow:0 0 0 1px var(--line);border-radius:14px;padding:10px 12px;background:var(--panel-solid,var(--panel));color:inherit;font:inherit;cursor:pointer;min-height:44px;transition:background .15s,box-shadow .15s,transform .12s}",
".kq-c:hover{background:var(--sunk)}.kq-c:active{transform:scale(.985)}",
".kq-hl>span,.kq-hl>div{overflow-wrap:anywhere}",
".kq-c.on{box-shadow:0 0 0 2px var(--ok);background:var(--ok-soft)}.kq-r{color:var(--ok);font-weight:800}",
".kq-foot{display:flex;justify-content:space-between;align-items:center;gap:10px}",
".kq-go{flex:1 1 auto;max-width:280px;min-height:46px;font-size:15px;border-radius:14px}",
".kq-link{background:none;border:0;padding:6px 0;color:var(--glow);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:2px}",
".kq-link[disabled]{opacity:.5}",
".kq-more{justify-self:start;padding:0}",
".kq-addcam{justify-self:center}",
".kq-spin{display:inline-block;width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;vertical-align:-2px;animation:kqspin .8s linear infinite}",
"@keyframes kqspin{to{transform:rotate(360deg)}}",
"@media (prefers-reduced-motion:reduce){.kq-spin{animation-duration:2.4s}.kq-c,.kidrop{transition:none}.kq-c:active{transform:none}}",
"@media (max-width:600px){.dialog.kqdlg{padding:14px}.kq-go{max-width:none}.kq-f{grid-template-columns:1fr 1fr}}"
].join("\n"));
if(F.duoCss) F.duoCss(":root .kidrop{padding:14px 16px;gap:6px}:root .kidrop>svg{padding:9px}");
})();
