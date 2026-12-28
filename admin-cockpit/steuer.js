/* Finanzen → UVA (U30 + ZM) und JAB (E1a + U1 + E1) nach österreichischem Steuerrecht.
   Rechenkern: admin-cockpit/steuer-calc.js (FSC_STEUER) – derselbe Code rechnet auf dem Server die Kennzahlen für FinanzOnline.
   USt: Ist- oder Sollbesteuerung laut Einstellung (Ist ab einem Stichtag, davor wie abgegeben). E1a: Einnahmen-Ausgaben-Rechnung nach Zahlungsdatum. Jede Zahl ist bis zum Beleg aufklappbar. */
(function(){
"use strict";
var F=window.FSC, S=window.FSC_STEUER, esc=F.esc, eur=F.eur, de=F.de, deShort=F.deShort;
var ST=null, loading=false, loadErr="";
/* Besteuerungsart eines Zeitraums/Jahres für die Texte */
function istAt(d){ var a=S.istFrom?S.istFrom(ST):null; return !!a&&String(d||"")>=a; }
function bstShort(d){ return istAt(d)?"Istbesteuerung (Umsatzsteuer bei Zahlungseingang, Vorsteuer bei Zahlung)":"Sollbesteuerung (nach Leistungsdatum, Vorsteuer nach Belegdatum)"; }
F.UI.uvaKey=F.UI.uvaKey||null; F.UI.jabYear=F.UI.jabYear||null; F.UI.stOpen=F.UI.stOpen||{}; F.UI.jabOpen=F.UI.jabOpen||{};

var loadP=null;
function load(force){
  if(loading) return loadP; loading=true;
  loadP=F.api("/admin/api/steuer"+(force?"?force=1":"")).then(function(j){ loading=false; if(j&&j.ok){ ST=j; loadErr=""; } else { loadErr=(j&&j.error)||"Fehler"; if(j&&j.settings){ ST=ST||j; } } F.renderFor("geld","heute","finanzamt"); return ST; })
    .catch(function(){ loading=false; loadErr="Keine Verbindung."; if(F.current==="geld") F.render(); });
  return loadP;
}
F.steuerData=function(){ return ST&&ST.data?ST.data:null; };
F.steuerLoad=function(){ if(!ST&&!loading) load(false); };
/* Abschreibung je Monat und IDs der Anlage-Belege (für Übersicht/Diagramm: Kauf nicht als Aufwand, dafür AfA) */
F.afaByMonth=function(year){ return ST&&ST.data?S.afaByMonth(ST.data,ST,year):null; };
F.assetDocIds=function(){ var o={}; if(ST&&ST.docs) Object.keys(ST.docs).forEach(function(k){ var c=ST.docs[k]; if(c&&c.asset) o[k]=c.ahk>0?+c.ahk:true; /* Schlüssel wie FSC_STEUER.docKey (Belege der eigenen Buchhaltung: „v“ + ID) */ }); return o; };
var KEYS=["settings","mapping","uva","jab","docs","uvaManual","jabInput","trips","fon","vies","ruleMap","supMap","hintOk","u1","vst"];
function apply(j){ if(j) KEYS.forEach(function(k){ if(j[k]!==undefined) ST[k]=j[k]; }); }
function post(body,msg){ return F.api("/admin/api/steuer",{body:body}).then(function(j){ if(j&&j.ok){ apply(j); if(msg) F.toast(msg); F.render(); } else F.toast("Speichern fehlgeschlagen: "+((j&&j.error)||""),true); return j; }); }
var r2=S.r2;
function money(n){ return '<span class="num money">'+eur(n)+'</span>'; }
function num(v){ var n=parseFloat(String(v==null?"":v).replace(",",".")); return isFinite(n)?n:0; }

/* ---------- Zeiträume ---------- */
function periodsOf(year,mode){ var out=[]; if(mode==="monat"){ for(var m=1;m<=12;m++) out.push({key:year+"-M"+String(m).padStart(2,"0"),label:new Date(year,m-1,1).toLocaleDateString("de-AT",{month:"long"})+" "+year,from:year+"-"+String(m).padStart(2,"0")+"-01",to:F.ymd(new Date(year,m,0)),endMonth:m,year:year}); } else { for(var q=1;q<=4;q++) out.push({key:year+"-Q"+q,label:q+". Quartal "+year,from:year+"-"+String(q*3-2).padStart(2,"0")+"-01",to:F.ymd(new Date(year,q*3,0)),endMonth:q*3,year:year}); } return out; }
function dueOf(p){ return F.ymd(new Date(p.year,p.endMonth+1,15)); }       // 15. des zweitfolgenden Monats
/* Abgegebene UVA mit Zahllast, die noch nicht bezahlt ist (offener Posten bis zur Zahlung) */
function uvaZl(d){ var z=d&&d.summary&&d.summary.zahllast!=null?d.summary.zahllast:(d&&d.filed?d.filed.zahllast:null); return z==null?null:+z; }
F.uvaOpen=function(){ if(!ST||!ST.uva) return []; return Object.keys(ST.uva).sort().map(function(k){ var d=ST.uva[k], z=uvaZl(d), p=periodByKey(k); if(!p||!d||!d.doneAt||d.paid||!(z>0.005)) return null;
  return {key:k,label:p.label,short:(k.indexOf("-Q")>0?"Q"+k.slice(-1):k.slice(-2))+"/"+k.slice(0,4),amount:z,due:dueOf(p)}; }).filter(Boolean); };
function periodByKey(k){ return periodsOf(+k.slice(0,4),k.indexOf("-M")>0?"monat":"quartal").find(function(x){ return x.key===k; }); }

/* ---------- Andockpunkt für KI-Vorschläge ----------
   Ist F.steuerAiSuggest(info) definiert (info = FSC_STEUER.explainDoc(...)), erscheint bei unklaren Belegen ein Button „KI-Vorschlag“.
   Erwartete Antwort (Promise): {klasse:"rc"|"060"|… (Schlüssel aus FSC_STEUER.IN_OPTS/OUT_OPTS), begruendung:"…", taxRule?:"14"}.
   Übernommen wird nur nach Klick des Inhabers (Cockpit-Einordnung); der Beleg selbst wird dabei nicht geändert. */
function aiBtn(id){ return typeof F.steuerAiSuggest==="function"?' <button class="btn" data-act="staisug:'+esc(id)+'">KI-Vorschlag</button>':""; }
F.action("staisug",function(id){
  var info=S.explainDoc(ST.data,ST,id); if(!info||typeof F.steuerAiSuggest!=="function") return;
  F.toast("Frage KI …");
  Promise.resolve(F.steuerAiSuggest(info)).then(function(sug){
    if(!sug||!sug.klasse){ F.toast("Kein Vorschlag",true); return; }
    var opts=info.art==="Ausgang"?S.OUT_OPTS:S.IN_OPTS, lbl=(opts.find(function(o){ return o[0]===sug.klasse; })||[,sug.klasse])[1];
    F.modal('<div class="row-between"><h2 style="font-size:19px">KI-Vorschlag</h2>'+F.btnClose()+'</div><p><b>'+esc(info.partner)+'</b> · '+eur(info.netto)+'</p><p>Aktuell: '+esc(info.positionen.map(function(x){ return x.klasse+" – "+x.begruendung; }).join("; "))+'</p><p>Vorschlag: <b>'+esc(lbl)+'</b></p><p class="muted">'+esc(sug.begruendung||"")+'</p><div class="foot"><span></span><span class="row"><button class="btn" data-closemodal>Verwerfen</button><button class="btn primary" data-act="stkz:'+esc(id)+':'+esc(sug.klasse)+'">Übernehmen</button></span></div>',"narrow");
  }).catch(function(e){ F.toast("KI-Vorschlag fehlgeschlagen: "+(e&&e.message||""),true); });
});

/* ---------- Belegliste (Herleitung je Kennzahl) ---------- */
function docCfg(d){ return (ST.docs&&ST.docs[S.docKey(d)])||{}; }   // d: Beleg/Rechnung (oder Schlüssel) – Belege der eigenen Buchhaltung mit „v“ (siehe FSC_STEUER.docKey)
function docName(d,kind){ return kind==="out"?((d.nr?d.nr+" · ":"")+(d.contact||"")):(d.supplier||d.contact||"Beleg"); }
function docsList(arr,opts){
  opts=opts||{};
  if(!arr.length) return '<div class="empty">Keine Belege.</div>';
  var sb=0, stx=0; arr.forEach(function(x){ sb+=x.base||0; stx+=x.tax||0; });
  return '<div class="scroll"><table class="st-docs"><tbody>'+arr.map(function(x){ var d=x.doc, kind=x.kind, out=kind==="out"||kind==="vin", manual=kind==="manual", opt=out?S.OUT_OPTS:S.IN_OPTS, cur=docCfg(d).kz||"auto";
    return '<tr><td class="nowrap num">'+deShort(x.date||d.date)+'</td><td><b>'+esc(docName(d,out?"out":"in"))+'</b><div class="sub">'+esc([x.why,S.ruleKey(d)?("Steuerregel: "+S.ruleTxt(S.ruleKey(d))):"",x.info||""].filter(Boolean).join(" · "))+'</div></td>'+
      '<td class="r">'+(x.base!=null?money(x.base):'')+(x.tax?'<div class="sub">Steuer '+eur(x.tax)+'</div>':'')+'</td>'+
      (manual||opts.noSelect?'<td></td>':'<td><select class="f" data-stdoc="'+esc(S.docKey(d))+'" aria-label="Einordnung">'+opt.map(function(o){ return '<option value="'+o[0]+'"'+(cur===o[0]?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select></td>')+
      (kind==="out"&&!/^cn/.test(d.id)?'<td class="r"><a class="btn icon" href="/admin/api/sevdesk/pdf?id='+encodeURIComponent(d.id)+'" target="_blank" rel="noopener" aria-label="PDF" data-docview data-doctitle="Rechnung '+esc(d.nr||"")+'">↗</a></td>':'<td></td>')+'</tr>'; }).join("")+
    '<tr class="grp"><td></td><td>Summe ('+arr.length+' Position'+(arr.length===1?"":"en")+')</td><td class="r">'+money(sb)+(stx?'<div class="sub">Steuer '+eur(stx)+'</div>':'')+'</td><td></td><td></td></tr></tbody></table></div>';
}
F.action("stdocs",function(kz){ F.UI.stOpen[kz]=!F.UI.stOpen[kz]; F.render(); });
F.listen("change","[data-stdoc]",function(el){ post({op:"doc",id:el.getAttribute("data-stdoc"),patch:{kz:el.value==="auto"?"":el.value}},"Einordnung gespeichert"); });

/* ---------- UVA ---------- */
function kzTable(r,showAll,form){
  var rows=S.UVA_ROWS.filter(function(x){ return showAll||r.K[x[0]]||x[0]==="000"; });
  return '<div class="scroll"><table class="kz"><thead><tr><th>KZ</th><th>Bezeichnung (Formular '+(form||"U30")+')</th><th class="r">Bemessungsgrundlage</th><th class="r">Steuer</th><th></th></tr></thead><tbody>'+
    rows.map(function(x){ var k=r.K[x[0]]||{base:0,tax:0}, n=(r.docs[x[0]]||[]).length;
      return '<tr><td><span class="kzb">'+x[0]+'</span></td><td>'+esc(x[1])+'</td><td class="r">'+(x[2]!=="tax"||(x[0]==="057"&&k.base)?money(k.base):'<span class="muted">—</span>')+'</td><td class="r">'+(x[2]!=="base"?money(k.tax):'<span class="muted">—</span>')+'</td><td class="r">'+(n?'<button class="link" data-act="stdocs:'+x[0]+'" aria-expanded="'+!!F.UI.stOpen[x[0]]+'">'+n+' Beleg'+(n===1?"":"e")+'</button>':'')+'</td></tr>'+
        (F.UI.stOpen[x[0]]&&n?'<tr class="sub-row"><td colspan="5">'+docsList(r.docs[x[0]])+'</td></tr>':''); }).join("")+
    '<tr class="grp"><td><span class="kzb">095</span></td><td>'+(r.zahllast>=0?"Vorauszahlung (Zahllast)":"Überschuss (Gutschrift)")+' = USt '+eur(r.ust)+' − Vorsteuer '+eur(r.vst)+((r.K["090"]||{}).tax?' ± KZ 090':'')+'</td><td></td><td class="r">'+money(r.zahllast)+'</td><td></td></tr></tbody></table></div>';
}
function renderUva(){
  if(!ST||!ST.data) return loadingBox();
  var yr=+F.D.year, set=ST.settings, ps=periodsOf(yr,set.zeitraum), today=F.D.today;
  var cur=ps.find(function(p){return p.key===F.UI.uvaKey;})||ps.filter(function(p){ return p.to<today; }).pop()||ps[0];
  F.UI.uvaKey=cur.key;
  var r=S.computeUva(ST.data,ST,cur), ctl=S.controlCheck(ST.data,ST,cur), done=ST.uva[cur.key], due=dueOf(cur), zmr=S.zmRows(r);
  var prevGross=S.revenueGross(ST.data,ST,yr-1), prevNet=S.revenueNet(ST.data,ST,yr-1);
  var duty=prevNet>100000?"Vorjahresumsatz über 100.000 € → monatliche UVA ist Pflicht.":(prevNet>55000?"Vorjahresumsatz zwischen 55.000 € und 100.000 € → vierteljährliche UVA.":"Vorjahresumsatz bis 55.000 € → keine Abgabepflicht, außer die Zahllast wird nicht rechtzeitig bezahlt oder du willst eine Gutschrift.");
  var chkN=function(list){ return list.filter(function(m){ return m.kind==="in"&&!m.hint&&(m.type==="check"||m.type==="rule"); }).length; };   /* USt-Prüfung: Belege mit vermutlich falscher Steuerregel */
  var chips=ps.map(function(p){ var d=ST.uva[p.key], st=d&&d.doneAt?"ok":(p.to>=today?"grey":(dueOf(p)<today?"bad":"warn")); var lbl=set.zeitraum==="monat"?new Date(p.year,p.endMonth-1,1).toLocaleDateString("de-AT",{month:"short"}):("Q"+p.key.slice(-1));
    var n=p.from<=today?chkN(S.mismatches(ST.data,ST,p.from,p.to)):0;
    return '<button class="chip pchip '+st+'" data-act="uvap:'+p.key+'" aria-pressed="'+(p.key===cur.key)+'"'+(n?' title="'+n+' Beleg'+(n===1?"":"e")+' in der USt-Prüfung"':'')+'>'+lbl+(d&&d.doneAt?" ✓":"")+(n?' <span class="st-chk'+(d&&d.doneAt?' done':'')+'">'+n+'</span>':'')+'</button>'; }).join("");
  var dz=r2(r.zahllast-ctl.zahllast);
  var mm=S.mismatches(ST.data,ST,cur.from,cur.to);
  var more=settingsBar()+rulesPanel(cur)+euPanel(cur,zmr)+zeroPanel(cur)+cnPanel(cur)+igePanel(cur)+recvPanel(cur,r)+dauerPanel(cur,r)+otherPanel(r)+manualPanel(cur)+syncPanel(cur,r,mm)+zmPanel(cur,r,zmr);
  return '<section class="panel"><div class="panel-h"><div><h2>UVA '+esc(cur.label)+'</h2><div class="muted">Zeitraum '+de(cur.from)+' – '+de(cur.to)+' · '+esc(bstShort(cur.to))+'</div></div><div class="chips">'+chips+'</div></div>'+
    '<div class="panel-b uva-top"><div><div class="k">'+(r.zahllast>=0?"Zahllast (KZ 095)":"Gutschrift (KZ 095)")+'</div><div class="v num money">'+eur(Math.abs(r.zahllast))+'</div><div class="s">Kontrolle aus den Belegsummen: '+eur(ctl.zahllast)+(Math.abs(dz)>0.01?' · <b class="'+(Math.abs(dz)>5?"bad-t":"")+'">Abweichung '+eur(dz)+'</b> <button class="link" data-act="stctl">Warum?</button>':' · stimmt überein')+'</div></div>'+
      '<div><div class="k">Fällig</div><div class="v num">'+de(due)+'</div><div class="s">Abgabe und Zahlung'+(due<today&&!(done&&done.doneAt)?' · <b class="bad-t">überfällig</b>':'')+'</div></div>'+
      '<div class="uva-done"><button class="btn glow" data-act="uvaprep:'+cur.key+'"'+(cur.to>=today?' disabled title="Zeitraum läuft noch"':'')+'>UVA vorbereiten</button>'+(done&&done.doneAt?'<span class="tag ok">'+(done.fon?'Eingereicht (Paket '+done.fon.paket+')':'Erledigt')+' am '+de(done.doneAt)+'</span><button class="btn" data-act="uvaundo:'+cur.key+'">Zurücksetzen</button>':'<button class="btn primary" data-act="uvaclose:'+cur.key+'"'+(cur.to>=today?' disabled':'')+'>UVA abgegeben – Quartal abschließen</button><button class="link" data-act="uvadone:'+cur.key+'">nur als erledigt markieren</button>')+'</div></div>'+
    closeBar(cur,done,r,due)+
    (chkN(mm)?'<div class="notice" style="margin:0 18px 14px"><span><b>USt-Prüfung: '+chkN(mm)+' Beleg'+(chkN(mm)===1?"":"e")+'</b> mit vermutlich falscher Steuerregel (z. B. ig. Erwerb oder Reverse Charge fehlt).</span><button class="btn" data-act="stsyncgo">Ansehen</button></div>':'')+
    (r.review.length?'<div class="notice" style="margin:0 18px 14px"><span><b>'+r.review.length+' Beleg'+(r.review.length===1?"":"e")+'</b> konnte'+(r.review.length===1?"":"n")+' nicht eindeutig eingeordnet werden und fehlen in den Kennzahlen.</span><button class="btn" data-act="stdocs:review">Einordnen</button></div>':'')+
    (F.UI.stOpen.review&&r.review.length?'<div class="panel-b">'+docsList(r.review.map(function(x){ return {doc:x.doc,kind:x.kind,info:x.why}; }))+(typeof F.steuerAiSuggest==="function"?'<div class="row wrap">'+r.review.map(function(x){ return aiBtn(S.docKey(x.doc)).replace("KI-Vorschlag","KI: "+esc(docName(x.doc,x.kind==="out"?"out":"in").slice(0,24))); }).join("")+'</div>':'')+'</div>':'')+
    kzTable(r,F.UI.stOpen.allkz)+
    '<div class="panel-b row wrap"><button class="link" data-act="stdocs:allkz">'+(F.UI.stOpen.allkz?"Nur befüllte Kennzahlen":"Alle Kennzahlen des Formulars zeigen")+'</button>'+
      (r.corr.length?'<span class="muted small">Negative Werte umgebucht: '+r.corr.map(function(c){ return "KZ "+c.kz+" "+eur(c.amount)+(c.to!=="0"?" → KZ "+c.to:" → 0"); }).join(", ")+' (nur 063, 067 und 090 dürfen negativ sein).</span>':'')+'</div>'+
    ((r.K["029"]||{}).base?'<div class="panel-b muted small">KZ 029 (10 %): z. B. Zeitschriften und Bücher (Anlage 1 Z 33 UStG). Druckwerke, die überwiegend Werbezwecken dienen, sind ausgenommen (20 %).</div>':'')+'</section>'+
    fonPanel(cur,r,zmr,done)+fonDbCard()+
    '<section class="panel st-more"><button type="button" class="panel-b st-more-h" data-act="stmore" aria-expanded="'+(!!F.UI.stMore)+'"><b>'+F.svg(F.UI.stMore?"chevD":"chevR")+'Details & Sonderfälle</b><span class="muted small">EU & Ausland, 0-%-Umsätze, Gutschriften, Daueraufträge, manuelle Werte, Einstellungen'+(zmr&&zmr.length?' · ZM':'')+'</span></button></section>'+
    (F.UI.stMore?more:'')+
    '<section class="panel"><div class="panel-b muted small"><b>Hinweise:</b> '+esc(duty)+(istAt(cur.to)?' Istbesteuerung (§ 17 UStG): die Umsatzsteuer entsteht mit Ablauf des Monats, in dem der Kunde bezahlt hat; Vorsteuer erst, wenn die Eingangsrechnung bezahlt ist (§ 12 Abs. 1 Z 1 lit. a UStG). Reverse Charge, ig. Erwerb und die ZM bleiben beim Monat der Leistung bzw. Rechnung.':' Sollbesteuerung: die Umsatzsteuer entsteht mit Ablauf des Monats, in dem die Leistung erbracht wurde (Leistungsdatum, sonst Rechnungsdatum; § 19 Abs. 2 Z 1 lit. a UStG – wird die Rechnung erst später gelegt, verschiebt sich das um höchstens einen Monat). Anzahlungen werden bei Zahlungseingang versteuert (Mindest-Istbesteuerung).')+' Stornos und Gutschriften mindern im Monat ihrer Ausstellung; Skonti (aus dem Zahlbetrag) und als uneinbringlich markierte Forderungen werden im Monat der Zahlung bzw. des Ausfalls automatisch berichtigt (§ 16 UStG) – nicht zusätzlich manuell erfassen. Reverse Charge (Google, Meta, Railway, Cloudflare …) zählt im Monat der Leistung: KZ 057 und gleich hohe Vorsteuer KZ 066. Ausländische Umsatzsteuer (z. B. 19 % DE) ist keine österreichische Vorsteuer. '+
      (prevGross&&prevGross<=S.C.kleinunternehmer?'Vorjahresumsatz brutto '+eur(prevGross)+' – unter der Kleinunternehmergrenze von 55.000 € brutto: Befreiung wäre möglich (Verzicht/Regelbesteuerung bindet 5 Jahre).':'Kleinunternehmergrenze: 55.000 € brutto (ab 2025) – du bist regelbesteuert.')+'</div></section>';
}
/* ---------- EU & Ausland ---------- */
var EU_ROWS=[
  ["igLieferung","Innergemeinschaftliche Lieferungen (Ware an EU-Unternehmer)","KZ 000 + 017 · ZM Lieferung","017"],
  ["igLeistung","Innergemeinschaftliche sonstige Leistungen (B2B, Reverse Charge beim Kunden)","nur ZM (nicht in KZ 000)",""],
  ["dreieck","Dreiecksgeschäfte (als Mittelunternehmer)","nur ZM mit Kennzeichen",""],
  ["igErwerb","Innergemeinschaftliche Erwerbe (Waren aus der EU)","KZ 070 / 072 · Vorsteuer KZ 065","070"],
  ["rcEU","Leistungen von EU-Unternehmern (Google, Meta, Adobe, Hetzner …)","KZ 057 / 066 (Reverse Charge)","057"],
  ["rcDritt","Leistungen aus dem Drittland (Railway, Cloudflare, Anthropic …)","KZ 057 / 066 (Reverse Charge)","057"],
  ["ausfuhr","Ausfuhrlieferungen (Ware ins Drittland)","KZ 000 + 011","011"],
  ["drittland","Leistungen an Kunden im Drittland (z. B. CH, LI)","nicht steuerbar – keine KZ",""],
  ["b2cEU","Leistungen an Privatkunden in anderen EU-Staaten","österr. USt in KZ 022 (OSS-Schwelle beachten)",""],
  ["oss","One-Stop-Shop","OSS-Erklärung, nicht U30",""],
  ["fxEU","Ausländische EU-USt auf Eingangsrechnungen (Steuerbetrag)","keine Vorsteuer – Erstattungsverfahren",""]];
function euPanel(cur,zmr){
  var e=S.euSummary(ST.data,ST,cur), uids=e.zmRows.filter(function(z){ return z.uid; }), y=cur.from.slice(0,4);
  return '<section class="panel"><div class="panel-h"><h2>EU & Ausland</h2><span class="muted">ZM '+esc(cur.label)+': <b class="num">'+eur(e.zmSum)+'</b> · erkannt über Steuerregel, UID, Rechnungsadresse/-text und bekannte Anbieter</span></div>'+
    '<div class="scroll"><table class="kz"><thead><tr><th>Bereich</th><th>U30 / ZM</th><th class="r">Bemessungsgrundlage</th><th></th></tr></thead><tbody>'+EU_ROWS.map(function(x){ var k="eu_"+x[0], n=(e.docs[x[0]]||[]).length, v=e[x[0]]||0;
      return '<tr'+(v?'':' class="muted"')+'><td>'+esc(x[1])+'</td><td class="small">'+esc(x[2])+'</td><td class="r">'+money(v)+'</td><td class="r">'+(n?'<button class="link" data-act="stdocs:'+k+'">'+n+' Beleg'+(n===1?"":"e")+'</button>':'')+'</td></tr>'+(F.UI.stOpen[k]&&n?'<tr class="sub-row"><td colspan="4">'+docsList((e.docs[x[0]]||[]).map(function(d){ return {doc:d.doc,kind:/^(igErwerb|rcEU|rcDritt|fxEU)$/.test(x[0])?"in":"out",base:d.base}; }))+'</td></tr>':''); }).join("")+
    '<tr class="grp"><td>Summe Zusammenfassende Meldung</td><td class="small">'+e.zmRows.length+' Zeile'+(e.zmRows.length===1?"":"n")+'</td><td class="r">'+money(e.zmSum)+'</td><td></td></tr></tbody></table></div>'+
    (e.ossWarn?'<div class="notice" style="margin:0 18px 14px"><span><b>OSS-Schwelle überschritten:</b> Leistungen an Privatkunden in anderen EU-Staaten '+esc(y)+' gesamt '+eur(e.b2cEUJahr)+' (Schwelle 10.000 €, zählt nur elektronische Leistungen und Fernverkäufe). Ab Überschreiten gilt dafür die USt des Kundenlandes – Abrechnung über den One-Stop-Shop.</span></div>':(e.b2cEUJahr?'<div class="panel-b muted small">B2C-Umsätze in andere EU-Staaten '+esc(y)+': '+eur(e.b2cEUJahr)+' von 10.000 € OSS-Schwelle.</div>':''))+
    (uids.length?'<div class="panel-b"><div class="sec-t">UID-Nummern der EU-Kunden</div><div class="row wrap">'+uids.map(function(z){ var vs=(ST.vies||{})[z.uid];
      return '<span class="tag '+(!z.valid.ok?"bad":(vs?(vs.valid?"ok":"bad"):"grey"))+'" title="'+esc(z.valid.ok?(vs?(vs.valid?"gültig laut VIES"+(vs.name?": "+vs.name:""):"laut VIES ungültig"):"Format korrekt – noch nicht bei VIES geprüft"):z.valid.why)+'">'+esc(z.uid)+'</span>'+(z.valid.ok?'<button class="link small" data-act="vies:'+esc(z.uid)+'">'+(vs?"neu prüfen":"VIES prüfen")+'</button>':''); }).join(" ")+'</div><div class="muted small">Die UID-Prüfung (Stufe 2 mit Name) gehört bei steuerfreien Leistungen an EU-Unternehmer zur Sorgfaltspflicht.</div></div>':'')+
    '</section>';
}
/* ---------- Ausgangsrechnungen ohne USt: zuordnen (Override je Rechnung, inkl. UID/Land) ---------- */
var ZERO_OPTS=[["auto","automatisch"],["017","ig. Lieferung (Ware) – KZ 017 + ZM"],["zm","ig. sonstige Leistung (B2B) – nur ZM"],["zmd","Dreiecksgeschäft – ZM mit Kennzeichen"],["011","Ausfuhr (Ware ins Drittland) – KZ 011"],["ns","nicht steuerbar (Leistungsort Ausland, z. B. CH/LI)"],["020","steuerfrei im Inland – KZ 020 (Grund angeben)"],["016","Kleinunternehmer – KZ 016"],["dlp","durchlaufender Posten (nicht steuerbar)"],["nach20","0 % war falsch – 20 % herausrechnen (KZ 022)"],["sonst","Kleinbetrag/sonstiges – nicht in UVA/ZM"],["ignore","ignorieren – ausgebucht/gelöscht (keine Steuerwirkung)"]];
function zeroPanel(cur){
  var z=S.zeroRated(ST.data,ST,cur), open=z.filter(function(x){ return !x.sure; }), show=F.UI.stOpen.zeroAll?z:open;
  if(!z.length) return "";
  return '<section class="panel"><div class="panel-h"><h2>Ausgangsrechnungen ohne USt – bitte zuordnen</h2><span class="muted">'+(open.length?'<b class="bad-t">'+open.length+' nicht eindeutig</b>':'alle eindeutig')+' · '+z.length+' Rechnung'+(z.length===1?"":"en")+' mit 0 % · <button class="link" data-act="stdocs:zeroAll">'+(F.UI.stOpen.zeroAll?"nur unklare":"alle zeigen")+'</button></span></div>'+
    (show.length?'<div class="scroll"><table><tbody>'+show.map(function(x){ var d=x.doc, c=docCfg(d), cur0=c.kz||"auto";
      return '<tr><td class="nowrap num">'+deShort(d.delivery||d.date)+'</td><td><b>'+esc(docName(d,"out"))+'</b> '+money(x.net)+'<div class="sub">'+esc(x.why)+(x.rule?' · Steuerregel: '+esc(x.rule):'')+'</div></td>'+
        '<td class="st-acfg"><select class="f" data-stdoc="'+esc(S.docKey(d))+'" aria-label="Einordnung">'+ZERO_OPTS.map(function(o){ return '<option value="'+o[0]+'"'+(cur0===o[0]?" selected":"")+'>'+esc(o[0]==="auto"?"automatisch: "+x.klasse:o[1])+'</option>'; }).join("")+'</select>'+
        '<input class="f" style="width:150px" placeholder="UID" data-stap="'+esc(S.docKey(d))+':uid" value="'+esc(c.uid||x.uid||"")+'" aria-label="UID des Kunden">'+
        '<input class="f" style="width:56px" placeholder="Land" maxlength="2" data-stap="'+esc(S.docKey(d))+':land" value="'+esc(c.land||x.land||"")+'" aria-label="Land (ISO)">'+
        (cur0==="020"?'<input class="f" style="width:200px" placeholder="Grund der Steuerbefreiung" data-stap="'+esc(S.docKey(d))+':grund" value="'+esc(c.grund||"")+'">':'')+
        '<label class="small">ausgebucht am <input class="f" type="date" style="width:140px" data-stausfall="'+esc(S.docKey(d))+'" value="'+esc(c.ausfall||"")+'"></label>'+(S.ausgebucht(d,ST)&&!c.ausfall?' <span class="tag warn" title="Status bezahlt ohne Zahlungsbetrag – Ausbuchungen aus den übernommenen Daten sind nicht eigens gekennzeichnet">vermutlich ausgebucht</span> <label class="row small"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':noAusfall"> doch nicht</label>':'')+'</td></tr>'; }).join("")+'</tbody></table></div>':'<div class="panel-b muted">Alle Rechnungen ohne USt sind eindeutig zugeordnet.</div>')+
    '<div class="panel-b muted small">Die Zuordnung wird im Cockpit gespeichert und in UVA, ZM und U1 übernommen. Für die ZM braucht jede ig. Lieferung/Leistung die UID des Kunden; ig. Lieferung = Ware (KZ 017), Webdesign/Grafik/Hosting an EU-Firmen = sonstige Leistung (nur ZM).</div></section>';
}
/* ---------- Gutschriften (CreditNotes) und ignorierte Belege ---------- */
function cnPanel(cur){
  var y=cur.from.slice(0,4), cns=(ST.data.creditNotes||[]).filter(function(c){ return c.status>=200&&String(c.date||"").slice(0,4)===y; });
  var ign=[].concat((ST.data.invoices||[]).map(function(d){ return {d:d,k:"out"}; }),(ST.data.creditNotes||[]).map(function(d){ return {d:d,k:"out"}; }),(ST.data.vouchers||[]).map(function(d){ return {d:d,k:d.cd==="D"?"out":"in"}; })).filter(function(x){ var c=docCfg(x.d); return c.kz==="ignore"||c.ignore; });
  if(!cns.length&&!ign.length) return "";
  var open=cns.filter(function(c){ var x=docCfg(c); return !(x.kz==="ignore"||x.ignore); });
  return '<section class="panel"><div class="panel-h"><h2>Gutschriften und ignorierte Belege</h2><span class="muted">Ignorieren wirkt nur auf UVA, ZM, U1 und E1a – gelöscht wird nichts</span></div>'+
    (cns.length?'<div class="scroll"><table><tbody>'+cns.map(function(c){ var x=docCfg(c), ig=x.kz==="ignore"||x.ignore; return '<tr><td class="nowrap num">'+deShort(c.date)+'</td><td><b>'+esc(docName(c,"out"))+'</b> '+money(-Math.abs(c.net))+'<div class="sub">Gutschrift '+esc(y)+(ig?' · ignoriert':' · mindert USt im Monat der Ausstellung und die Einnahmen beim Abfluss')+'</div></td><td><select class="f" data-stdoc="'+esc(c.id)+'" aria-label="Gutschrift"><option value="auto"'+(ig?"":" selected")+'>berücksichtigen</option><option value="ignore"'+(ig?" selected":"")+'>ignorieren – ausgebucht/gelöscht (keine Steuerwirkung)</option></select></td></tr>'; }).join("")+'</tbody></table></div>'+
      (open.length?'<div class="panel-b"><button class="btn" data-act="cnignall:'+esc(y)+'">Alle Gutschriften '+esc(y)+' ignorieren ('+open.length+')</button></div>':''):'')+
    (ign.length?'<div class="panel-b"><button class="link" data-act="stdocs:ignlist">Ignoriert ('+ign.length+')</button>'+(F.UI.stOpen.ignlist?'<table><tbody>'+ign.map(function(x){ return '<tr><td class="nowrap num">'+deShort(x.d.date)+'</td><td>'+esc(docName(x.d,x.k))+'</td><td class="r">'+money(x.d.net)+'</td><td><button class="link" data-act="stunign:'+esc(S.docKey(x.d))+'">wieder berücksichtigen</button></td></tr>'; }).join("")+'</tbody></table>':'')+'</div>':'')+'</section>';
}
F.action("cnignall",function(y){ var ids=(ST.data.creditNotes||[]).filter(function(c){ return c.status>=200&&String(c.date||"").slice(0,4)===y; }).map(function(c){ return c.id; });
  F.confirm("Alle "+ids.length+" Gutschriften "+y+" im Cockpit ignorieren? Sie wirken dann weder in UVA/ZM/U1 noch in der E1a. Gelöscht wird nichts.","Ignorieren",function(){ post({op:"docsBulk",ids:ids,kz:"ignore"},"Gutschriften ignoriert"); }); });
F.action("stunign",function(id){ post({op:"doc",id:id,patch:{kz:"",ignore:false}},"Wird wieder berücksichtigt"); });
/* ---------- als ig. Erwerb gebucht: Ware oder Dienstleistung? (je Lieferant) ---------- */
function igePanel(cur){
  var g=S.igeReview(ST.data,ST,cur); if(!g.length) return "";
  return '<section class="panel"><div class="panel-h"><h2>Als „Innergemeinschaftlicher Erwerb“ gebucht</h2><span class="muted">ig. Erwerb gibt es nur für Waren – EU-Dienstleistungen sind Reverse Charge (KZ 057/066)</span></div><div class="scroll"><table><tbody>'+
    g.map(function(x){ var m=(ST.supMap||{})[x.key]||""; return '<tr><td><b>'+esc(x.supplier||"Lieferant")+'</b> '+money(x.net)+'<div class="sub">'+esc(x.why)+' · '+x.docs.length+' Beleg'+(x.docs.length===1?"":"e")+'</div></td><td>'+(x.sure?'':'<span class="tag warn">unklar</span> ')+'<select class="f" data-stsup="'+esc(x.key)+'" aria-label="Ware oder Dienstleistung"><option value="">automatisch ('+(x.klasse==="rc"?"Dienstleistung":"Ware")+')</option><option value="rc"'+(m==="rc"?" selected":"")+'>Dienstleistung → KZ 057/066</option><option value="ige"'+(m==="ige"?" selected":"")+'>Ware → KZ 070/072/065</option></select></td></tr>'; }).join("")+'</tbody></table></div>'+
    '<div class="panel-b muted small">Die Zuordnung gilt für alle Belege dieses Lieferanten. Die Zahllast ändert sich dadurch nicht (beides 20 % Steuer und Vorsteuer), die Kennzahlen aber schon.</div></section>';
}
F.listen("change","[data-stsup]",function(el){ post({op:"supMap",key:el.getAttribute("data-stsup"),cls:el.value},"Für diesen Lieferanten gespeichert"); });
/* ---------- Steuerregeln: erkannte Bedeutung, Anzahl, Zuordnung Regel → Klasse ---------- */
var CLS_TXT={inl:"steuerpflichtig (Inland)",igl:"ig. Lieferung (017 + ZM)",zm:"ig. sonstige Leistung (ZM)",zmd:"Dreiecksgeschäft (ZM)","011":"Ausfuhr (011)",nsout:"nicht steuerbar",rcout:"Reverse Charge (Leistender)","020":"steuerfrei (020)","016":"Kleinunternehmer (016)",oss:"OSS",
  "060":"Vorsteuer (060)",rc:"Reverse Charge mit VSt (057/066)",rcnv:"Reverse Charge ohne VSt (057)",ige:"ig. Erwerb (070/072/065)",ige3:"ig. Erwerb Dreieck (077)",ige0:"steuerfreier ig. Erwerb (071)",eust:"Einfuhr-USt (061)",none:"keine Vorsteuer"};
function rulesPanel(cur){
  var d=S.ruleDiagnosis(ST.data,ST,cur.from.slice(0,4)), unk=d.filter(function(x){ return x.unknown&&(x.used||!x.fromDocs); }), used=d.filter(function(x){ return x.used; }).length;
  if(!d.length) return '<section class="panel"><div class="panel-b muted small">Steuerregeln konnten nicht abgerufen werden – es gilt die Standard-Zuordnung.</div></section>';
  var sel=function(x,side){ var list=side==="in"?S.RULE_IN_CLASSES:S.RULE_OUT_CLASSES, cur0=x.map&&x.map[side]||""; return '<select class="f" data-strule="'+esc(x.id)+':'+side+'" aria-label="Klasse"><option value="">'+esc(x[side]?"automatisch: "+(CLS_TXT[x[side]]||x[side]):"– zuordnen –")+'</option>'+list.map(function(c){ return '<option value="'+c+'"'+(cur0===c?" selected":"")+'>'+esc(CLS_TXT[c]||c)+'</option>'; }).join("")+'</select>'; };
  return '<section class="panel"><div class="panel-b"><button class="link" data-act="stdocs:rules" aria-expanded="'+!!F.UI.stOpen.rules+'">'+(unk.length?'<span class="tag bad">⚠ '+unk.length+' unbekannt</span> ':'<span class="tag ok">✓</span> ')+'Steuerregeln ('+d.length+', davon '+used+' in '+esc(cur.from.slice(0,4))+' verwendet)</button>'+
    (F.UI.stOpen.rules?'<div class="scroll"><table><thead><tr><th>ID</th><th>Regel</th><th class="r">Belege '+esc(cur.from.slice(0,4))+'</th><th>Ausgangsrechnungen</th><th>Eingangsbelege</th></tr></thead><tbody>'+d.map(function(x){ var rev=/REVENUE/.test(x.side), exp=/EXPENSE/.test(x.side), both=!rev&&!exp;
      return '<tr'+(x.unknown?' class="bad-row"':'')+'><td class="num">'+esc(x.id)+'</td><td>'+esc(x.description||x.name||(x.fromDocs?"(nur in Belegen, nicht im Konto gefunden)":""))+(x.taxSet?' <span class="tag grey">TaxSet</span>':'')+(x.unknown?' <span class="tag bad">unbekannt – bitte zuordnen</span>':'')+'<div class="sub">'+esc([x.name,x.side,(x.rates||[]).join(", "),x.outSrc!=="unbekannt"?x.outSrc:x.inSrc].filter(Boolean).join(" · "))+'</div></td><td class="r num">'+(x.nOut+x.nIn||"")+'</td>'+
        '<td>'+(rev||both||x.nOut?sel(x,"out"):'')+'</td><td>'+(exp||both||x.nIn?sel(x,"in"):'')+'</td></tr>'; }).join("")+'</tbody></table></div><div class="muted small">Die Bedeutung kommt aus dem Text der Regel in deinem Konto; eine Zuordnung hier gilt für alle Belege mit dieser Regel.</div>':'')+'</div></section>';
}
F.listen("change","[data-strule]",function(el){ var a=el.getAttribute("data-strule").split(":"); post({op:"ruleMap",id:a[0],side:a[1],cls:el.value},"Regel zugeordnet – gilt für alle Belege"); });
F.action("vies",function(uid){ F.toast("Frage VIES …"); F.api("/admin/api/steuer/vies?uid="+encodeURIComponent(uid)).then(function(j){ if(j&&j.ok){ ST.vies=ST.vies||{}; ST.vies[j.uid]=j; F.toast(j.valid?"UID gültig"+(j.name?": "+j.name:""):"UID laut VIES ungültig"+(j.why?" ("+j.why+")":""),!j.valid); F.render(); } else F.toast((j&&j.error)||"VIES-Fehler",true); }); });
/* ---------- Forderungen: Skonto/Kürzungen und Ausfälle (Sollbesteuerung, § 16 UStG) ---------- */
function recvPanel(cur,r){
  if(istAt(cur.to)) return "";   // Istbesteuerung: versteuert wird nur, was bezahlt ist – keine Berichtigung nach § 16 nötig
  var rc=S.receivables(ST.data,ST,F.D.today), mi=rc.minder.filter(function(x){ var d=x.doc.payDate||""; return d>=cur.from.slice(0,4)+"-01-01"; }), alt=rc.alt;
  if(!mi.length&&!alt.length&&!r.minder.length) return "";
  return '<section class="panel"><div class="panel-h"><h2>Entgeltsminderungen und Forderungsausfälle</h2><span class="muted">Sollbesteuerung: die USt wird im Monat der Zahlung bzw. des Ausfalls berichtigt</span></div>'+
    (mi.length?'<div class="scroll"><table><tbody>'+mi.map(function(x){ var d=x.doc; return '<tr><td class="nowrap num">'+deShort(d.payDate)+'</td><td><b>'+esc(docName(d,"out"))+'</b><div class="sub">bezahlt '+eur(d.paid)+' von '+eur(d.gross)+' – Differenz '+eur(x.diff)+' ('+String(x.pct).replace(".",",")+' %)'+(x.pct>50?' · über 50 %: nicht automatisch':'')+'</div></td><td class="nowrap"><label class="row small"><input type="checkbox" data-stmind="'+esc(S.docKey(d))+'"'+(x.aktiv?" checked":"")+(x.pct>50?" disabled":"")+'> als Skonto/Kürzung berichtigen</label></td></tr>'; }).join("")+'</tbody></table></div>':'')+
    (alt.length?'<div class="panel-b"><div class="sec-t">Offene Rechnungen älter als 6 Monate</div><table><tbody>'+alt.map(function(x){ var d=x.doc; return '<tr><td class="nowrap num">'+deShort(d.date)+'</td><td><b>'+esc(docName(d,"out"))+'</b><div class="sub">offen '+eur(x.open)+'</div></td><td class="nowrap"><label class="small">uneinbringlich seit <input class="f" type="date" style="width:150px" data-stausfall="'+esc(S.docKey(d))+'" value="'+esc(x.ausfall)+'"></label></td></tr>'; }).join("")+'</tbody></table><div class="muted small">Erst ausbuchen, wenn die Forderung tatsächlich uneinbringlich ist (z. B. Insolvenz, erfolglose Exekution). Wird später doch bezahlt, ist die USt wieder abzuführen – Datum dann löschen.</div></div>':'')+'</section>';
}
F.listen("change","[data-stmind]",function(el){ post({op:"doc",id:el.getAttribute("data-stmind"),patch:{noMinderung:!el.checked}},el.checked?"Wird als Entgeltsminderung berichtigt":"Keine Berichtigung"); });
F.listen("change","[data-stausfall]",function(el){ post({op:"doc",id:el.getAttribute("data-stausfall"),patch:{ausfall:el.value||""}},el.value?"Als uneinbringlich erfasst":"Ausfall entfernt"); });
/* ---------- Dauerleistungen (Leistungszeitraum) und Endrechnungen ---------- */
function dauerPanel(cur,r){
  var y=cur.from.slice(0,4), pt=r.partials||{er:{}}, inv=(ST.data.invoices||[]).filter(function(d){ return d.status>=200&&d.type!=="WKR"&&d.type!=="MA"; });
  var dl=inv.filter(function(d){ return d.deliveryUntil&&d.delivery&&d.deliveryUntil>d.delivery&&!S.isShortPeriod(d)&&(d.delivery.slice(0,4)<=y&&d.deliveryUntil.slice(0,4)>=y); });
  var er=inv.filter(function(d){ return d.type==="ER"&&pt.er[d.id]&&String(d.date||"").slice(0,4)===y; });
  if(!dl.length&&!er.length&&!(r.info||[]).length) return "";
  if(istAt(cur.to)) return "";   // Istbesteuerung: Leistungszeitraum/Anzahlung/Endrechnung spielen für die USt keine Rolle
  return '<section class="panel"><div class="panel-h"><h2>Leistungszeiträume, Anzahlungen und Endrechnungen</h2><span class="muted">§ 19 Abs. 2 Z 1 lit. a UStG</span></div>'+
    (dl.length?'<div class="scroll"><table><tbody>'+dl.map(function(d){ var c=docCfg(d); return '<tr><td><b>'+esc(docName(d,"out"))+'</b><div class="sub">Leistung '+deShort(d.delivery)+' – '+deShort(d.deliveryUntil)+' · netto '+eur(d.net)+' · Steuerschuld '+(c.teil?'monatlich anteilig':'mit Ende des Zeitraums (bzw. bei früherer Zahlung im Zahlungsmonat)')+'</div></td><td class="nowrap"><label class="row small"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':teil"'+(c.teil?" checked":"")+'> monatliche Teilleistungen vereinbart</label></td></tr>'; }).join("")+'</tbody></table></div>'+
      '<div class="panel-b muted small">Ein Jahres-Hosting oder Wartungsvertrag mit einem Gesamtpreis ist erst mit Ablauf des Zeitraums ausgeführt; vorher bezahlte Beträge sind im Monat der Zahlung zu versteuern (Mindest-Istbesteuerung). „Teilleistungen“ nur ankreuzen, wenn je Monat ein eigenes Entgelt vereinbart ist (UStR Rz 2610).</div>':'')+
    (er.length?'<div class="panel-b"><div class="sec-t">Endrechnungen</div><table><tbody>'+er.map(function(d){ var e=pt.er[d.id], c=docCfg(d); return '<tr><td><b>'+esc(docName(d,"out"))+'</b><div class="sub">Gesamtentgelt '+eur(e.F)+' − versteuerte Anzahlungen/Teilrechnungen '+eur(e.D)+' = jetzt '+eur(e.rest)+' netto'+(e.list.length?' · zugeordnet: '+esc(e.list.map(function(x){ return x.nr||x.id; }).join(", ")):' · keine Anzahlung gefunden')+'</div></td><td class="nowrap"><select class="f" data-stap="'+esc(S.docKey(d))+':erMode" aria-label="Summe der Endrechnung"><option value="">automatisch ('+(e.mode==="rest"?"Restbetrag":"Gesamtentgelt")+')</option><option value="rest"'+(c.erMode==="rest"?" selected":"")+'>Summe = Restbetrag</option><option value="voll"'+(c.erMode==="voll"?" selected":"")+'>Summe = Gesamtentgelt</option></select></td></tr>'; }).join("")+'</tbody></table></div>':'')+
    ((r.info||[]).length?'<div class="panel-b muted small">'+r.info.map(function(x){ return esc(docName(x.doc,"out")+": "+x.why); }).join("<br>")+'</div>':'')+'</section>';
}
function otherPanel(r){
  var o=r.other, parts=[];
  if(o.fx.length) parts.push(['fx','Ausländische Umsatzsteuer – nicht als Vorsteuer abziehbar',o.fx,'Diese Steuer holst du nur über das Erstattungsverfahren des jeweiligen Landes zurück (FinanzOnline → Vorsteuererstattung, bis 30.09. des Folgejahres) – besser: Anbieter bitten, mit deiner UID ohne USt (Reverse Charge) abzurechnen.']);
  if(o.ns.length) parts.push(['ns','Nicht steuerbar (Leistungsort Ausland) – weder in KZ 000 noch in der ZM',o.ns,'']);
  if(o.oss.length) parts.push(['oss','One-Stop-Shop – gehört in die OSS-Erklärung, nicht in die UVA',o.oss,'']);
  if(o.sonst&&o.sonst.length) parts.push(['sonst','Kleinbeträge/sonstiges – bewusst nicht in UVA und ZM',o.sonst,'']);
  if(o.none.length) parts.push(['none','Belege mit Steuer, aber ohne Vorsteuerabzug',o.none,'z. B. Pkw, privat oder als „nicht vorsteuerabziehbar“ gebucht.']);
  if(!parts.length) return "";
  return '<section class="panel"><div class="panel-h"><h2>Nicht in den Kennzahlen</h2><span class="muted">bewusst ausgeklammert – zum Nachprüfen</span></div>'+parts.map(function(p){ var k="o_"+p[0];
    return '<div class="panel-b"><button class="link" data-act="stdocs:'+k+'">'+esc(p[1])+' ('+p[2].length+')</button>'+(p[3]?'<div class="muted small">'+esc(p[3])+'</div>':'')+(F.UI.stOpen[k]?docsList(p[2]):'')+'</div>'; }).join("")+'</section>';
}
function manualPanel(cur){
  var m=(ST.uvaManual&&ST.uvaManual[cur.key])||{}, ks=Object.keys(m);
  var lbl=function(kz){ var x=S.UVA_ROWS.find(function(r){ return r[0]===kz; }); return x?x[1]:""; };
  return '<section class="panel"><div class="panel-h"><h2>Manuelle Kennzahlen</h2><span class="muted">Eigenverbrauch, Einfuhrumsatzsteuer, Berichtigungen (Forderungsausfall, Skonto) …</span></div><div class="panel-b">'+
    (ks.length?'<table class="kz"><tbody>'+ks.map(function(kz){ return '<tr><td><span class="kzb">'+kz+'</span></td><td>'+esc(lbl(kz))+(m[kz].note?'<div class="sub">'+esc(m[kz].note)+'</div>':'')+'</td><td class="r">'+(m[kz].base?money(m[kz].base):'')+'</td><td class="r">'+(m[kz].tax?money(m[kz].tax):'')+'</td><td><button class="btn icon" data-act="stmandel:'+kz+'" aria-label="Entfernen">✕</button></td></tr>'; }).join("")+'</tbody></table>':'')+
    '<form class="row wrap st-man" data-form="stman"><select class="f" name="kz" aria-label="Kennzahl">'+S.MANUAL_KZ.map(function(kz){ return '<option value="'+kz+'">'+kz+' – '+esc(lbl(kz).slice(0,60))+'</option>'; }).join("")+'</select>'+
    '<input class="f num" name="base" placeholder="Bemessungsgrundlage" inputmode="decimal"><input class="f num" name="tax" placeholder="Steuer (negativ = Minderung)" inputmode="decimal"><input class="f" name="note" placeholder="Notiz"><button class="btn">Hinzufügen</button></form>'+
    '<div class="muted small">Bei KZ 001 (Eigenverbrauch) die Steuer zusätzlich über die Satz-Kennzahl erfassen. Forderungsausfall/Skonto: in KZ 090 die USt-Minderung mit Minus eintragen.</div></div></section>';
}
F.form("stman",function(f){ post({op:"manual",key:F.UI.uvaKey,kz:f.kz.value,base:f.base.value,tax:f.tax.value,note:f.note.value},"Kennzahl gespeichert"); });
F.action("stmandel",function(kz){ post({op:"manual",key:F.UI.uvaKey,kz:kz,base:0,tax:0},"Entfernt"); });
F.action("stctl",function(){
  var cur=periodByKey(F.UI.uvaKey), r=S.computeUva(ST.data,ST,cur), c=S.controlCheck(ST.data,ST,cur);
  F.modal('<div class="row-between"><h2 style="font-size:19px">Kontrollrechnung '+esc(cur.label)+'</h2>'+F.btnClose()+'</div><dl class="facts">'+
    '<dt>USt laut Rechnungen (Rechnungsdatum, '+c.nOut+' Rechnungen)</dt><dd class="num money">'+eur(c.ust)+'</dd><dt>− abziehbare Vorsteuer laut Steuerregel (Belegdatum, '+c.nIn+')</dt><dd class="num money">'+eur(c.vst)+'</dd><dt><b>= erwartete Zahllast</b></dt><dd class="num money"><b>'+eur(c.zahllast)+'</b></dd>'+
    '<dt>Berechnete Zahllast (KZ 095)</dt><dd class="num money">'+eur(r.zahllast)+'</dd>'+(r.minder.length?'<dt>davon Entgeltsminderungen/Ausfälle (in beiden Rechnungen berücksichtigt)</dt><dd class="num money">'+eur(-r.minder.reduce(function(a,m){ return a+m.amount; },0))+' brutto</dd>':'')+'</dl>'+
    (c.diffs.length?'<div class="sec-t">Zeitliche/inhaltliche Abweichungen ('+c.diffs.length+')</div><div class="scroll" style="max-height:40vh"><table><tbody>'+c.diffs.map(function(x){ return '<tr><td><b>'+esc(docName(x.doc,x.kind))+'</b><div class="sub">'+esc(x.why)+' · Kontrolle '+deShort(x.sev)+' / U30 '+esc(String(x.uva||"").split(", ").map(deShort).join(", "))+'</div></td><td class="r">'+money(x.tax)+'</td></tr>'; }).join("")+'</tbody></table></div>':'')+
    '<p class="muted small">So rechnet die Kontrollrechnung: Reverse Charge und ig. Erwerb sind dort steuerneutral und nicht ausgewiesen (in der U30 heben sich 057/066 bzw. 072/065 auf). Weitere Unterschiede entstehen durch: Reverse Charge (057/066 heben sich auf), manuelle Kennzahlen, Rundung (das Finanzamt rechnet 20 % der Bemessungsgrundlage'+(r.roundDiff.length?': '+r.roundDiff.map(function(x){ return "KZ "+x.kz+" Belege "+eur(x.doc)+" / berechnet "+eur(x.calc); }).join(", "):'')+'), ausländische USt, Cockpit-Einordnungen oder nicht eingeordnete Belege ('+r.review.length+').</p>',"narrow");
});
F.action("uvap",function(k){ F.UI.uvaKey=k; F.render(); });
F.action("stmore",function(){ F.UI.stMore=!F.UI.stMore; F.render(); });
// „UVA vorbereiten“: Daten frisch laden, Einordnung/Abgleich/Kontrolle prüfen und den Datenstrom serverseitig erzeugen – in einem Schritt
F.action("uvaprep",function(k){
  F.toast("Lade Daten neu und prüfe …");
  Promise.resolve(load(true)).then(function(){
    var p=periodByKey(k), r=S.computeUva(ST.data,ST,p), ctl=S.controlCheck(ST.data,ST,p), mm=S.mismatches(ST.data,ST,p.from,p.to), zmr=S.zmRows(r);
    var reqs=[F.api("/admin/api/fon/xml",{body:{art:"U30",key:k}})]; if(zmr.length) reqs.push(F.api("/admin/api/fon/xml",{body:{art:"U13",key:k}}));
    return Promise.all(reqs).then(function(x){
      var u=x[0]||{}, z=x[1], fixable=mm.filter(function(m){ return m.fixable; }).length, dz=r2(r.zahllast-ctl.zahllast);
      var item=function(ok,t,sub){ return '<li><span class="tag '+(ok===true?"ok":ok===false?"bad":"warn")+'">'+(ok===true?"ok":ok===false?"Fehler":"prüfen")+'</span> '+t+(sub?'<div class="muted small">'+sub+'</div>':'')+'</li>'; };
      var errs=(u.befunde||[]).filter(function(b){ return b.art==="fehler"; }).length+((z&&z.befunde)||[]).filter(function(b){ return b.art==="fehler"; }).length;
      F.modal('<div class="row-between"><h2 style="font-size:19px">UVA '+esc(p.label)+' – vorbereitet</h2>'+F.btnClose()+'</div><ul class="plain">'+
        item(true,"Daten neu geladen ("+ST.data.invoices.length+" Rechnungen, "+ST.data.vouchers.length+" Belege)")+
        item(!r.review.length,r.review.length?r.review.length+" Beleg(e) nicht eingeordnet":"alle Belege eingeordnet")+
        item(mm.length?"warn":true,mm.length?mm.length+" Abweichung(en) Steuerregel ↔ Einordnung"+(fixable?", davon "+fixable+" per Klick korrigierbar":""):"keine Abweichungen Steuerregel ↔ Einordnung")+
        item(Math.abs(dz)<=5?true:"warn","Kontrollrechnung: "+eur(ctl.zahllast)+" vs. berechnet "+eur(r.zahllast)+(Math.abs(dz)>0.01?" (Δ "+eur(dz)+")":""))+
        item(u.ok&&!(u.befunde||[]).some(function(b){ return b.art==="fehler"; }),"Datenstrom U30 erzeugt (Zahllast "+eur(u.zahllast)+")",(u.befunde||[]).map(function(b){ return esc(b.text); }).join("<br>")||(u.error?esc(u.error):""))+
        (z?item(z.ok&&!(z.befunde||[]).some(function(b){ return b.art==="fehler"; }),"Datenstrom ZM erzeugt ("+zmr.length+" Meldezeile(n))",(z.befunde||[]).map(function(b){ return esc(b.text); }).join("<br>")):"")+'</ul>'+
        '<div class="foot"><span class="muted small">'+(errs?"Erst die Fehler beheben, dann prüfen.":"Bereit zur Testübermittlung.")+'</span><span class="row"><button class="btn" data-act="fonxml:U30">XML ansehen</button><button class="btn primary" data-act="fonsend:U30:T"'+(errs||!(ST.fonCfg||{}).ready?" disabled":"")+'>Prüfen (Test)</button></span></div>',"wide");
      F.render();
    });
  });
});
/* UVA-Abschluss: Abgabe vermerken + Zeitraum festschreiben + Zahllast als offener Posten bis zur Zahlung */
function closeBar(cur,done,r,due){ if(!done||(!done.doneAt&&!done.locked)) return '';
  var z=uvaZl(done); if(z==null) z=r.zahllast; var out=[], kurz=!!(F.duo&&F.duo());   /* Duo: alles in einer Reihe, was passiert, steht in der Rückfrage */
  out.push(done.locked?'<span class="tag grey">festgeschrieben am '+de(done.locked.at)+'</span>':'<span class="tag warn">'+(kurz?"nicht festgeschrieben":"Quartal noch nicht festgeschrieben")+'</span><button class="btn" data-act="uvaclose:'+cur.key+'">Quartal abschließen'+(kurz?"":" (festschreiben)")+'</button>');
  /* nachträgliche Änderungen in einem schon gemeldeten Zeitraum: keine berichtigte UVA – die U1 rechnet das ganze Jahr und zieht nur die gemeldeten Vorauszahlungen ab */
  var dz=done.doneAt&&uvaZl(done)!=null?Math.round((r.zahllast-uvaZl(done))*100)/100:0;
  if(Math.abs(dz)>=0.01) out.push('<span class="tag info">Seit der Abgabe '+(dz>0?"+":"−")+eur(Math.abs(dz))+' '+(dz>0?"mehr Zahllast":"weniger Zahllast")+' – wird mit der Jahreserklärung (U1 '+esc(cur.key.slice(0,4))+') ausgeglichen</span><button class="link" data-act="sdtab:u1">Zur U1</button>');
  if(done.doneAt&&z>0.005) out.push(done.paid?'<span class="tag ok">Zahllast bezahlt'+(done.paid.date?' am '+de(done.paid.date):' (bestätigt)')+'</span>':'<span class="tag '+(due<F.D.today?"bad":"warn")+'">Zahllast '+eur(z)+' offen – fällig '+de(due)+'</span><button class="btn" data-act="uvapaid:'+cur.key+'">Als bezahlt markieren</button>');
  return '<div class="panel-b row wrap uva-close" style="padding-top:0">'+out.join("")+'</div>'; }
F.action("uvaclose",function(k){ var p=periodByKey(k), r=S.computeUva(ST.data,ST,p), d=ST.uva[k]||{}, sum={zahllast:r.zahllast,kz:S.uvaKzMap(r),docIds:S.uvaDocIds(r)}, z=d.doneAt&&uvaZl(d)!=null?uvaZl(d):r.zahllast;
  F.confirm((d.doneAt?"":"UVA "+p.label+" als abgegeben vermerken ("+(z>=0?"Zahllast ":"Gutschrift ")+eur(Math.abs(z))+") und ")+"alle Rechnungen, Belege, Gutschriften und Zahlungen vom "+de(p.from)+" bis "+de(p.to)+" festschreiben? Das lässt sich nicht rückgängig machen – danach sind Korrekturen nur noch per Storno, Gutschrift oder Gegenbuchung möglich."+(z>0.005?" Die Zahllast bleibt als offener Posten (fällig "+de(dueOf(p))+"), bis die Zahlung ans Finanzamt erkannt oder als bezahlt markiert ist.":""),"Quartal abschließen",function(){
    F.api("/admin/api/steuer/close",{body:{confirm:true,key:k,summary:sum}}).then(function(j){ if(j&&j.ok){ apply(j.steuer); var c=(j.locked&&j.locked.counts)||{}, n=Object.keys(c).reduce(function(a,x){ return a+c[x]; },0); F.toast(p.label+" abgeschlossen – "+n+" Dokumente festgeschrieben"); F.load&&F.load(true); F.render(); } else F.toast((j&&j.error)||"Fehler",true); }); },true); });
F.action("uvapaid",function(k){ var p=periodByKey(k); F.confirm("USt-Zahllast "+p.label+" als bezahlt markieren? (Ohne Bankzuordnung – besser: Zahlung unter „Abgleich“ als USt-Vorauszahlung buchen.)","Bezahlt",function(){ post({op:"uvapaid",key:k,date:F.D.today},"Als bezahlt markiert"); }); });
F.action("uvadone",function(k){ var p=periodByKey(k); var r=S.computeUva(ST.data,ST,p); var sum={zahllast:r.zahllast,kz:S.uvaKzMap(r),docIds:S.uvaDocIds(r)};
  F.confirm("UVA "+p.label+" als erledigt markieren? ("+(r.zahllast>=0?"Zahllast ":"Gutschrift ")+eur(Math.abs(r.zahllast))+")","Erledigt",function(){ post({op:"done",kind:"uva",key:k,summary:sum},"UVA als erledigt gespeichert"); }); });
F.action("uvaundo",function(k){ F.confirm("Erledigt-Markierung für diese UVA entfernen? (In FinanzOnline Eingereichtes bleibt eingereicht.)","Zurücksetzen",function(){ post({op:"undone",kind:"uva",key:k},"Zurückgesetzt"); }); });

/* ---------- Abgleich Steuerregel ↔ Einordnung ---------- */
function syncPanel(cur,r,mm){
  var done=ST.uva[cur.key]||{}, tx=(ST.data.transactions||[]).filter(function(t){ return t.date>cur.to&&t.date<=F.ymd(new Date(cur.year,cur.endMonth+2,31)); });
  var match=tx.filter(function(t){ return r.zahllast>0&&Math.abs(Math.abs(t.amount)-r.zahllast)<0.02; }), other=tx.filter(function(t){ return match.indexOf(t)<0; });
  var KZL={ige:"ig. Erwerb",rc:"Reverse Charge",none:"keine Kennzahl"}, nfix=mm.filter(function(m){ return m.fixable; }).length, filed=!!(done.filed||done.doneAt);
  var row=function(m,i){ var d=m.doc, out=m.kind==="out", k=S.docKey(d), chk=m.type==="check";
    return '<tr'+(m.hint?' class="muted"':'')+'><td class="nowrap num">'+deShort(d.date)+'</td><td><b>'+esc(docName(d,out?"out":"in"))+'</b>'+(chk?' <span class="tag '+(m.hint?"grey":"warn")+'">'+(m.hint?"Hinweis":"USt-Prüfung")+'</span>':'')+'<div class="sub">'+esc(m.t)+'</div>'+(m.fix?'<div class="sub">'+esc(m.fix)+'</div>':'')+'</td><td class="r">'+money(d.net)+'</td><td class="st-mmb">'+
      (m.type==="rule"&&!out&&/Reverse Charge/.test(m.t)?'<button class="btn" data-act="stkz:'+esc(k)+':rc">Als RC übernehmen</button> <button class="btn" data-act="stkz:'+esc(k)+':none">Kein RC</button> ':'')+
      (chk?'':aiBtn(k))+(m.fixable?' <button class="btn primary" data-act="sevfix:'+i+'">Steuerregel korrigieren ('+esc(S.TAXRULE_TXT[m.rule]||m.rule)+')</button>':(m.enshrined?'<span class="tag grey" title="Gemeldet und festgeschrieben – Ausgleich mit der Jahreserklärung (U1)">festgeschrieben</span>':''))+
      (chk&&m.kz&&(!m.fixable||m.hint)?' <button class="btn" data-act="stkz:'+esc(k)+':'+m.kz+'" title="Ändert nur die Einordnung im Cockpit (UVA/U1), nicht den Beleg">'+(m.hint?"Ohne Vorsteuer einordnen":"In der UVA als „"+esc(KZL[m.kz]||m.kz)+"“ zählen")+'</button>':'')+
      (m.supOk?' <button class="btn" data-act="stsupok:'+esc(String(d.supplier||"").trim().toLowerCase().replace(/\s+/g," "))+'">Passt – Versand aus EU-Lager</button>':'')+
      (chk?' <button class="link" data-act="stchkok:'+esc(k)+'">Passt so</button>':'')+(m.hint?' <button class="link" data-act="sthintok:'+esc(String(d.supplier||"").trim().toLowerCase().replace(/\s+/g," "))+'">für „'+esc(d.supplier||"")+'“ ausblenden</button>':'')+'</td></tr>'; };
  var main=[], hints=[]; mm.forEach(function(m,i){ (m.hint?hints:main).push(row(m,i)); });
  var rows=main.join("")+(hints.length?'<tr><td colspan="4"><button class="link" data-act="stdocs:hints">'+(F.UI.stOpen.hints?"▾":"▸")+' '+hints.length+' Hinweis'+(hints.length===1?"":"e")+' zu ausländischer USt (OSS)</button></td></tr>'+(F.UI.stOpen.hints?hints.join(""):""):"");
  return '<section class="panel" id="stSync"><div class="panel-h"><h2>Abgleich Steuerregel ↔ Einordnung</h2><span class="muted">Was in der UVA gerechnet wird, soll auch beim Beleg so gebucht sein – und umgekehrt. Dazu die USt-Prüfung: fehlender ig. Erwerb / Reverse Charge, Drittland, ausländische USt.</span></div>'+
    (nfix>1?'<div class="panel-b row wrap"><button class="btn primary" data-act="sevfixall">Alle '+nfix+' Steuerregeln korrigieren</button><span class="muted small">'+(filed?'Zeitraum ist schon gemeldet – Änderungen gleicht die U1 aus.':'Danach rechnet die UVA neu.')+'</span></div>':'')+
    (mm.length?'<div class="scroll"><table><tbody>'+rows+'</tbody></table></div>':'<div class="panel-b muted">Keine Abweichungen bei Steuerregeln, UIDs und Leistungsdaten in diesem Zeitraum.</div>')+
    '<div class="panel-b row wrap">'+(done.tagged?'<span class="tag ok">Getaggt: '+esc(done.tagged.name)+' ('+done.tagged.ok+')</span>':'<button class="btn" data-act="sevtag:'+cur.key+'"'+(done.doneAt?'':' disabled title="Erst nach Abgabe"')+'>Belege taggen (UVA-'+cur.year+'-'+cur.key.slice(5)+')</button>')+
      (done.paid?'<span class="tag ok">'+(done.paid.manual?'USt-Zahlung als bezahlt bestätigt'+(done.paid.date?' am '+de(done.paid.date):''):'USt-Zahlung '+eur(done.paid.amount)+' am '+de(done.paid.date)+(done.paid.booked?' verbucht':' angelegt (Zuordnung offen)'))+'</span>':
        match.map(function(t){ return '<button class="btn primary" data-act="ustpay:'+t.id+'">Zahlung '+eur(t.amount)+' vom '+de(t.date)+' als USt-Vorauszahlung buchen</button>'; }).join("")+
        (!match.length&&other.length?'<span class="muted small">Finanzamt-Buchungen nach Zeitraumende: '+other.map(function(t){ return eur(t.amount)+' am '+deShort(t.date)+' <button class="link" data-act="ustpay:'+t.id+'">buchen</button>'; }).join(" · ")+'</span>':'')+
        (!tx.length?'<span class="muted small">Noch keine Zahlung an das Finanzamt gefunden.</span>':''))+'</div>'+
    '<div class="panel-b muted small">Änderungen an Belegen passieren nur nach deiner Bestätigung und nie bei festgeschriebenen Belegen. „Als RC übernehmen“ ändert nur die Einordnung.</div></section>';
}
F.action("stkz",function(v){ var a=v.split(":"); post({op:"doc",id:a[0],patch:{kz:a[1]}},a[1]==="rc"?"Als Reverse Charge übernommen":"Gespeichert"); });
F.action("stsyncgo",function(){ if(!F.UI.stMore){ F.UI.stMore=true; F.render(); } setTimeout(function(){ var el=document.getElementById("stSync"); if(el) el.scrollIntoView({behavior:"smooth",block:"start"}); },60); });   /* Abgleich liegt unter „Details & Sonderfälle“ */
F.action("sthintok",function(k){ post({op:"hintOk",key:k},"Hinweis für diesen Anbieter ausgeblendet"); });
F.action("stchkok",function(k){ post({op:"doc",id:k,patch:{checkOk:true}},"Hinweis ausgeblendet"); });
F.action("stsupok",function(k){ post({op:"supMap",key:k,cls:"ige"},"Lieferant als ig. Erwerb (EU-Lager) bestätigt"); });
/* alle korrigierbaren Steuerregeln des Zeitraums nacheinander (je Beleg dieselbe Prüfung wie einzeln, festgeschriebene nie) */
F.action("sevfixall",function(){ var cur=periodByKey(F.UI.uvaKey), list=S.mismatches(ST.data,ST,cur.from,cur.to).filter(function(m){ return m.fixable; }); if(!list.length) return;
  F.confirm(list.length+" Steuerregeln korrigieren?\n\n"+list.map(function(m){ return "• "+docName(m.doc,"in")+" ("+eur(m.doc.gross)+") → "+(S.TAXRULE_TXT[m.rule]||m.rule); }).join("\n"),"Alle korrigieren",function(){
    var ok=0, bad=[], i=0; F.toast("Korrigiere …");
    (function next(){ if(i>=list.length){ F.toast(ok+" geändert"+(bad.length?", "+bad.length+" nicht: "+bad[0]:""),!!bad.length); load(true); return; } var m=list[i++];
      F.api("/admin/api/steuer/sevfix",{body:{id:m.doc.id,taxRule:m.rule,confirm:true}}).then(function(j){ if(j&&j.ok) ok++; else bad.push(docName(m.doc,"in")+": "+((j&&j.error)||"Fehler")); next(); }).catch(function(){ bad.push(docName(m.doc,"in")+": keine Verbindung"); next(); }); })(); }); });
F.action("sevfix",function(i){ var cur=periodByKey(F.UI.uvaKey), m=S.mismatches(ST.data,ST,cur.from,cur.to)[+i]; if(!m) return;
  F.confirm("Steuerregel von „"+docName(m.doc,"in")+"“ ("+eur(m.doc.gross)+") auf „"+(S.TAXRULE_TXT[m.rule]||m.rule)+"“ ändern?","Steuerregel ändern",function(){
    F.api("/admin/api/steuer/sevfix",{body:{id:m.doc.id,taxRule:m.rule,confirm:true}}).then(function(j){ if(j&&j.ok){ F.toast("Steuerregel geändert"); load(true); } else F.toast((j&&j.error)||"Fehler",true); }); }); });
F.action("sevtag",function(k){ var p=periodByKey(k); F.confirm("Alle Belege der UVA "+p.label+" mit dem Tag „UVA-"+p.year+"-"+k.slice(5)+"“ versehen?","Taggen",function(){
  F.toast("Tagge Belege …"); F.api("/admin/api/steuer/sevtag",{body:{key:k,confirm:true}}).then(function(j){ if(j&&j.ok){ apply(j.steuer); F.toast(j.tagged+" von "+j.total+" Belegen getaggt"+(j.fail?" ("+j.fail+" fehlgeschlagen)":"")); F.render(); } else F.toast((j&&j.error)||"Fehler",true); }); }); });
F.action("ustpay",function(id){ var p=periodByKey(F.UI.uvaKey), t=(ST.data.transactions||[]).find(function(x){ return x.id===id; }); if(!t) return;
  F.confirm("Einen Beleg „USt-Vorauszahlung "+p.label+"“ über "+eur(Math.abs(t.amount))+" anlegen und mit der Bankbuchung vom "+de(t.date)+" verknüpfen?","Beleg anlegen",function(){
    F.api("/admin/api/steuer/ustpay",{body:{key:p.key,transactionId:id,confirm:true}}).then(function(j){ if(j&&j.ok){ apply(j.steuer); F.toast(j.booked?"Beleg angelegt und verbucht":"Beleg angelegt – Zuordnung bitte unter Bank prüfen ("+j.bookErr+")",!j.booked); F.render(); } else F.toast((j&&j.error)||"Fehler",true); }); }); });

/* ---------- FinanzOnline ---------- */
/* FinanzOnline lesen (Simon 07.11.2026): Verbindungstest + Databox (Bescheide, Buchungsmitteilungen, Ergänzungsersuchen) */
var FDB=null, FDB_BUSY=false;
function fdbLoad(){ if(FDB_BUSY) return; FDB_BUSY=true; F.api("/admin/api/fon/databox").then(function(j){ FDB_BUSY=false; FDB=j&&j.ok?j:{ok:false}; F.render(); }); }
function fdbPin(cb){ if(FDB&&FDB.pinEnv) return cb(""); var p=prompt("PIN des FinanzOnline-Webservice-Benutzers (wird nicht gespeichert)"); if(p) cb(p); }
function fonDbCard(){
  if(!ST||!ST.fonCfg||!ST.fonCfg.ready) return "";
  if(!FDB){ fdbLoad(); return ""; }
  var d=FDB.databox, L=(d&&d.entries)||[], de2=function(t){ var m=String(t||"").match(/^(\d{4})-(\d{2})-(\d{2})/); return m?m[3]+"."+m[2]+"."+m[1]:esc(t||""); };
  var rows=L.slice(0,25).map(function(e){ return '<div class="fdb-r"><span class="tag '+(/Bescheid/.test(e.art)?"info":/Ergänzung|Vorhalt/.test(e.art)?"warn":"")+'">'+esc(e.art)+'</span><span class="fdb-t"><b>'+esc(e.anbringen||e.filebez||"Dokument")+'</b><small>'+(e.zrvon?de2(e.zrvon)+(e.zrbis?" – "+de2(e.zrbis):"")+" · ":"")+"zugestellt "+de2(e.ts)+'</small></span><button type="button" class="btn sm" data-act="fdbopen:'+esc(e.applkey)+'">Öffnen</button></div>'; }).join("");
  return '<section class="panel"><div class="panel-h"><h2>FinanzOnline · Databox</h2><span class="muted small">'+(d&&d.at?"abgerufen "+de2(d.at)+" "+d.at.slice(11,16):"noch nicht abgerufen")+'</span></div><div class="panel-b">'+
    '<div class="row wrap" style="gap:8px;margin:0 0 10px"><button type="button" class="btn primary" data-act="fdbsync">'+F.svg("refresh")+'Databox abrufen</button><button type="button" class="btn" data-act="fontest">Verbindung testen</button>'+(d&&d.error?'<span class="tag warn">'+esc(d.error)+'</span>':'')+'</div>'+
    (rows?'<div class="fdb-l">'+rows+'</div>':'<div class="muted small">'+(d?"Keine Einträge in den letzten "+d.tage+" Tagen.":"Bescheide, Buchungsmitteilungen und Ergänzungsersuchen erscheinen hier nach dem ersten Abruf.")+'</div>')+'</div></section>';
}
F.action("fontest",function(){ fdbPin(function(pin){ F.toast("Teste FinanzOnline …"); F.api("/admin/api/fon/test",{body:{pin:pin}}).then(function(j){ F.toast(j&&j.ok?j.msg:"FinanzOnline: "+((j&&j.error)||"Fehler"),!(j&&j.ok)); }); }); });
F.action("fdbsync",function(){ fdbPin(function(pin){ F.toast("Rufe Databox ab …"); F.api("/admin/api/fon/databox",{body:{pin:pin,tage:180}}).then(function(j){ if(!j||!j.ok){ F.toast("Databox: "+((j&&j.error)||"Fehler"),true); return; } FDB=j; F.toast((j.databox.entries||[]).length+" Einträge"+(j.databox.neu?" · "+j.databox.neu+" neu":"")); F.render(); }); }); });
F.action("fdbopen",function(key){ var w=window.open("about:blank","_blank");
  var go=function(pin){ fetch("/admin/api/fon/databox/file",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({applkey:key,pin:pin})}).then(function(r){ var ct=r.headers.get("content-type")||""; if(/json/.test(ct)) return r.json().then(function(j){ if(w) w.close(); F.toast("Databox: "+((j&&j.error)||"Fehler"),true); }); return r.blob().then(function(b){ var u=URL.createObjectURL(b); if(w) w.location.href=u; else location.href=u; }); }); };
  if(FDB&&FDB.pinEnv) go(""); else { var p=prompt("PIN des FinanzOnline-Webservice-Benutzers (wird nicht gespeichert)"); if(p) go(p); else if(w) w.close(); } });
F.css('.fdb-l{display:grid;gap:6px}.fdb-r{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:12px}.fdb-t{display:grid;min-width:0}.fdb-t b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fdb-t small{color:var(--ink-3);font-size:12px}');
/* neue Databox-Einträge als Hinweis auf „Heute“ */
if(F.feed) F.feed(function(){ var d=FDB&&FDB.databox; if(!d||!d.neu) return []; return [{id:"fdb-"+d.at,rank:3,sev:"info",icon:"building",tag:["info","FinanzOnline"],t:d.neu+(d.neu===1?" neuer Eintrag":" neue Einträge")+" in der Databox",d:(d.entries||[]).slice(0,d.neu).map(function(e){ return e.art+": "+(e.anbringen||e.filebez||""); }).slice(0,3).join(" · "),acts:[["Ansehen","sdtab:uva","primary"]]}]; });
function fonPanel(cur,r,zmr,done){
  var cfg=ST.fonCfg||{}, arch=((ST.fon&&ST.fon.archive)||[]).map(function(a,i){ a._i=i; return a; }).filter(function(a){ return a.key===cur.key; }), running=cur.to>=F.D.today;
  return '<section class="panel"><div class="panel-h"><h2>FinanzOnline</h2><span class="muted">Direkt übermitteln – „Prüfen“ testet nur, „Abgeben“ reicht verbindlich ein</span></div><div class="panel-b">'+
    (!cfg.ready?'<div class="notice"><span>'+esc(cfg.fehlt||"FinanzOnline-Zugang ist nicht eingerichtet.")+'</span></div>':'')+
    (!ST.settings.steuernummer?'<div class="notice"><span>Für die Abgabe fehlt die Steuernummer (9 Ziffern inkl. Finanzamtsnummer, z. B. 98 123/4567):</span> <input class="f" style="width:140px" data-stset="steuernummer" placeholder="98 123/4567"> <span class="muted small">wird beim Verlassen des Felds gespeichert</span></div>':'')+
    '<div class="row wrap"><b style="min-width:50px">UVA</b><button class="btn" data-act="fonxml:U30">XML ansehen</button><button class="btn" data-act="fonsend:U30:T"'+(cfg.ready&&!running?'':' disabled')+'>Prüfen (Test)</button><button class="btn glow" data-act="fonsend:U30:P"'+(cfg.ready&&!running?'':' disabled')+'>Abgeben</button>'+(running?'<span class="muted small">Zeitraum läuft noch</span>':'')+'</div>'+
    (zmr.length?'<div class="row wrap" style="margin-top:8px"><b style="min-width:50px">ZM</b><button class="btn" data-act="fonxml:U13">XML ansehen</button><button class="btn" data-act="fonsend:U13:T"'+(cfg.ready&&!running?'':' disabled')+'>Prüfen (Test)</button><button class="btn glow" data-act="fonsend:U13:P"'+(cfg.ready&&!running?'':' disabled')+'>Abgeben</button></div>':'')+
    (arch.length?'<div class="sec-t" style="margin-top:14px">Übermittlungen</div><table><tbody>'+arch.map(function(a){ return '<tr><td class="nowrap">'+de(a.at)+' '+new Date(a.at).toLocaleTimeString("de-AT",{hour:"2-digit",minute:"2-digit"})+'</td><td>'+a.art+' · '+(a.modus==="P"?"Abgabe":"Prüfung")+' · Paket '+a.paket+'</td><td><span class="tag '+(a.rc===0?"ok":"bad")+'">'+esc(a.status)+'</span> <span class="muted small">rc '+a.rc+' · '+esc(a.msg||"")+'</span></td><td><a class="link" href="/admin/api/fon/archiv?i='+a._i+'">XML</a></td></tr>'; }).join("")+'</tbody></table>':'')+
    '<div class="muted small" style="margin-top:8px">Das Webservice-PIN wird nur für diese eine Übermittlung verwendet und nirgends gespeichert. Das Übermittlungsprotokoll steht danach in deiner FinanzOnline-Databox.</div></div></section>';
}
function fonKey(art){ return art==="JAHR_ERKL"?F.UI.jabYear:(art==="U1"?F.UI.u1Year:F.UI.uvaKey); }
var ART_TXT={U30:"UVA (U30)",U13:"ZM (U13)",JAHR_ERKL:"Jahreserklärung (E1 + E1a + U1)",U1:"Umsatzsteuererklärung (U1)"};
F.action("fonxml",function(art){
  F.api("/admin/api/fon/xml",{body:{art:art,key:fonKey(art)}}).then(function(j){
    if(!j||!j.ok){ F.toast((j&&j.error)||"Fehler",true); return; }
    F.modal('<div class="row-between"><h2 style="font-size:19px">'+ART_TXT[art]+' – Datenstrom</h2>'+F.btnClose()+'</div>'+befundeHtml(j.befunde)+
      (j.xml?'<pre class="xmlpre">'+esc(j.xml)+'</pre><div class="foot"><span class="muted small">Paketnummer 999999999 = Vorschau; beim Senden wird eine echte Nummer vergeben.</span><button class="btn" data-act="fondl">Herunterladen</button></div>':'<p>Ohne Steuernummer kann kein Datenstrom erzeugt werden.</p>'),"wide");
    F.UI.fonXml={art:art,xml:j.xml};
  });
});
F.action("fondl",function(){ var x=F.UI.fonXml; if(!x) return; var a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([x.xml],{type:"application/xml"})); a.download=x.art+"_"+fonKey(x.art)+".xml"; document.body.appendChild(a); a.click(); a.remove(); });
function befundeHtml(b){ if(!b||!b.length) return '<div class="tag ok" style="margin-bottom:10px">Keine Beanstandungen</div>'; return '<ul class="plain" style="margin-bottom:10px">'+b.map(function(x){ return '<li><span class="tag '+(x.art==="fehler"?"bad":"warn")+'">'+(x.art==="fehler"?"Fehler":"Hinweis")+'</span> '+esc(x.text)+'</li>'; }).join("")+'</ul>'; }
F.action("fonsend",function(v){
  var a=v.split(":"), art=a[0], modus=a[1], cfg=ST.fonCfg||{}, what, r={zahllast:0};
  if(art==="U1"){ var uu=S.computeU1(ST.data,ST,F.UI.u1Year); what="Umsatzsteuererklärung "+F.UI.u1Year+" (U1) – Jahres-"+(uu.zahllast>=0?"Zahllast ":"Gutschrift ")+eur(Math.abs(uu.zahllast))+", "+(uu.rest>=0?"Restschuld ":"Gutschrift ")+eur(Math.abs(uu.rest)); }
  else if(art==="JAHR_ERKL"){ var jj=S.computeJab(ST.data,ST,F.UI.jabYear); what="Jahreserklärung "+F.UI.jabYear+" (E1 + E1a + U1) – steuerlicher Gewinn "+eur(jj.steuerGewinn)+", U1-Zahllast "+eur(jj.u1.zahllast); }
  else { var p=periodByKey(F.UI.uvaKey); r=S.computeUva(ST.data,ST,p); what=(art==="U30"?"UVA ":"ZM ")+p.label+(art==="U30"?" – "+(r.zahllast>=0?"Zahllast ":"Gutschrift ")+eur(Math.abs(r.zahllast)):""); }
  F.modal('<form data-form="fonsend" class="stackf"><input type="hidden" name="art" value="'+art+'"><input type="hidden" name="modus" value="'+modus+'"><input type="hidden" name="zl" value="'+r.zahllast+'">'+
    '<h2 style="font-size:19px">'+(modus==="P"?"Verbindlich abgeben":"Bei FinanzOnline prüfen (Test)")+'</h2><p>'+esc(what)+'</p>'+
    (modus==="P"?'<p class="muted">Die Erklärung gilt damit als eingereicht. Die Kennzahlen werden vor dem Senden aus den aktuellen Daten neu berechnet; weichen sie ab, wird nichts gesendet.</p>':'<p class="muted">Der Datenstrom wird geprüft und verworfen – eingereicht wird nichts.</p>')+
    '<label class="fl">PIN des Webservice-Benutzers'+(cfg.pinEnv?' (leer lassen = PIN aus Railway)':'')+'<input class="f" type="password" name="pin" autocomplete="off"'+(cfg.pinEnv?'':' required')+'></label>'+
    (modus==="P"?'<label class="fl">Zum Bestätigen „abgeben“ eintippen<input class="f" name="best" autocomplete="off" required pattern="[Aa]bgeben"></label>':'')+
    '<div class="foot"><span></span><span class="row"><button type="button" class="btn" data-closemodal>Abbrechen</button><button class="btn '+(modus==="P"?"glow":"primary")+'">'+(modus==="P"?"Jetzt abgeben":"Prüfen")+'</button></span></div></form>',"narrow");
});
F.form("fonsend",function(f){
  var body={art:f.art.value,key:fonKey(f.art.value),pin:f.pin.value,expectZahllast:f.art.value==="U30"?num(f.zl.value):undefined}, P=f.modus.value==="P"; if(P) body.bestaetigung=f.best.value;
  f.pin.value=""; F.closeModal(); F.toast(P?"Übermittle an FinanzOnline …":"Prüfe bei FinanzOnline …");
  F.api(P?"/admin/api/fon/submit":"/admin/api/fon/check",{body:body}).then(function(j){ body.pin=null;
    if(j&&j.steuer) apply(j.steuer);
    if(j&&j.ok) F.toast(P?"Eingereicht (Paket "+j.paket+"): "+j.msg:"Prüfung bestanden: "+j.msg); else F.toast((j&&(j.error||j.msg))||"Fehler bei der Übermittlung",true);
    F.render(); });
});

/* ---------- ZM ---------- */
function zmPanel(cur,r,zmr){
  if(!zmr.length) return "";
  var by={}; zmr.forEach(function(z){ var k=z.uid||("?"+z.kunde); var x=by[k]=by[k]||{uid:z.uid,kunde:z.kunde,valid:z.valid,L:0,S:0,D:0,docs:[]}; x[z.dreieck?"D":z.kind]+=z.net; x.docs=x.docs.concat(z.docs); });
  var rows=Object.keys(by).map(function(k){ return by[k]; }), miss=rows.filter(function(x){ return !x.uid||!x.valid.ok; }).length;
  return '<section class="panel"><div class="panel-h"><h2>Zusammenfassende Meldung (ZM)</h2><span class="muted">nach Leistungszeitraum, Abgabe bis '+de(F.ymd(new Date(cur.year,cur.endMonth+1,0)))+'</span></div>'+
    (miss?'<div class="notice" style="margin:0 18px 14px"><span><b>'+miss+' Kunde'+(miss===1?"":"n")+' ohne gültige UID</b> – ohne UID ist keine ZM-Meldung möglich und die Steuerfreiheit gefährdet. UID beim Kontakt oder oben in der Zuordnung eintragen.</span></div>':'')+
    '<div class="scroll"><table><thead><tr><th>Kunde</th><th>UID</th><th class="r">Lieferungen</th><th class="r">sonstige Leistungen</th><th class="r">Dreieck</th></tr></thead><tbody>'+
    rows.map(function(z){ return '<tr><td>'+esc(z.kunde)+'<div class="sub">'+esc(z.docs.map(function(d){ return d.nr; }).filter(Boolean).join(", "))+'</div></td><td>'+(z.uid?esc(z.uid)+(z.valid.ok?'':' <span class="tag bad">'+esc(z.valid.why)+'</span>'):'<span class="tag bad">UID fehlt</span>')+'</td><td class="r">'+(z.L?money(z.L):'')+'</td><td class="r">'+(z.S?money(z.S):'')+'</td><td class="r">'+(z.D?money(z.D):'')+'</td></tr>'; }).join("")+
    '<tr class="grp"><td>Summe</td><td></td><td class="r">'+money(rows.reduce(function(a,z){ return a+z.L; },0))+'</td><td class="r">'+money(rows.reduce(function(a,z){ return a+z.S; },0))+'</td><td class="r">'+money(rows.reduce(function(a,z){ return a+z.D; },0))+'</td></tr></tbody></table></div>'+
    '<div class="panel-b muted small">Die ZM kennt nur ganze Euro. Abgabe bis Ende des Folgemonats nach dem Meldezeitraum (Art. 21 Abs. 3 UStG).</div></section>';
}

/* ---------- Einstellungen ---------- */
function settingsBar(){
  var s=ST.settings;
  var bst=s.besteuerung==="ist"?"ist":"soll", ab=String(s.istAb||"").slice(0,7);
  /* Ist ab: Jahresbeginn oder Quartalsbeginn (Umstellung mitten im Jahr, z. B. 2026-04 – Simon 07.11.2026) */
  var abOpts=[]; [+F.D.today.slice(0,4)-1,+F.D.today.slice(0,4)].forEach(function(y){ ["01","04","07","10"].forEach(function(m){ abOpts.push([y+"-"+m,(m==="01"?"":({"04":"April ","07":"Juli ","10":"Oktober "})[m])+y]); }); }); if(ab&&!abOpts.some(function(o){ return o[0]===ab; })) abOpts.push([ab,ab]);
  return '<div class="row wrap st-set"><label class="fl inline" title="Istbesteuerung (§ 17 UStG): Umsatzsteuer bei Zahlungseingang, Vorsteuer bei Zahlung – Normalfall für Einzelunternehmer bis 110.000 € Umsatz ohne Buchführungspflicht. Sollbesteuerung: nach Leistung bzw. Rechnung (Antrag beim Finanzamt).">Besteuerung <select class="f" data-stset="besteuerung"><option value="ist"'+(bst==="ist"?" selected":"")+'>Ist (nach Zahlung)</option><option value="soll"'+(bst==="soll"?" selected":"")+'>Soll (nach Leistung)</option></select></label>'+
    (bst==="ist"?'<label class="fl inline" title="Zeiträume davor bleiben nach Soll, wie abgegeben">ab <select class="f" data-stset="istAb">'+abOpts.map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===ab?" selected":"")+'>'+o[1]+'</option>'; }).join("")+'</select></label>':'')+
    '<label class="fl inline">UVA-Zeitraum <select class="f" data-stset="zeitraum"><option value="quartal"'+(s.zeitraum==="quartal"?" selected":"")+'>Quartal</option><option value="monat"'+(s.zeitraum==="monat"?" selected":"")+'>Monat</option></select></label>'+
    (bst==="ist"?'':'<label class="fl inline" title="Gesetz (§ 19 Abs. 2 Z 1 lit. a UStG): vor der Leistung erhaltene Zahlungen sind im Zahlungsmonat zu versteuern – ohne Bagatellgrenze.">Anzahlungen vor der Leistung <select class="f" data-stset="kleineAnz"><option value="0"'+(s.kleineAnz!==true?" selected":"")+'>im Zahlungsmonat (Gesetz)</option><option value="1"'+(s.kleineAnz===true?" selected":"")+'>unter 1 Monat: mit der Rechnung</option></select></label>')+
    '<label class="fl inline" title="§ 12 Abs. 2 Z 2 lit. b UStG: für Pkw/Kombi keine Vorsteuer – auch nicht aus Treibstoff, Service, Versicherung. Ausnahmen: Fiskal-Lkw (Kleinbus, Klein-Lkw laut BMF-Liste) und E-Autos.">Vorsteuer aus Kfz-Kosten <select class="f" data-stset="kfzVst"><option value="0"'+(!s.kfzVst?" selected":"")+'>nein – Pkw/Kombi</option><option value="1"'+(s.kfzVst?" selected":"")+'>ja – Fiskal-Lkw oder E-Auto</option></select></label>'+
    '<label class="fl inline">Steuernummer <input class="f" style="width:130px" data-stset="steuernummer" value="'+esc(s.steuernummer||"")+'" placeholder="98 123/4567"></label>'+
    '<button class="btn" data-act="streload">Neu laden</button><span class="muted small">'+(ST.data?"Stand "+F.ago(ST.data.fetchedAt):"")+(loadErr?' · <span class="bad-t">'+esc(loadErr)+'</span>':'')+'</span></div>';
}
F.listen("change","[data-stset]",function(el){ var o={}; o[el.getAttribute("data-stset")]=el.value; post({op:"settings",settings:o},"Gespeichert"); if(el.getAttribute("data-stset")==="zeitraum") F.UI.uvaKey=null; });
F.action("streload",function(){ load(true); F.toast("Lade Rechnungen und Belege …"); });
function loadingBox(){ if(!ST&&!loading) load(false); return '<section class="panel"><div class="empty">'+(loadErr?'Daten konnten nicht geladen werden: '+esc(loadErr)+' <button class="btn" data-act="streload">Erneut versuchen</button>':'Lade alle Rechnungen und Belege …')+'</div></section>'; }

/* ---------- JAB: E1a + U1 + E1 ---------- */
var E1A_ERTR=[["9040","Erträge/Betriebseinnahmen (Waren-/Leistungserlöse), netto, nach Zahlungseingang"],["9050","Erträge, die in einer Mitteilung gemäß § 109a erfasst sind"],["9060","Anlagenerträge/Entnahmewerte von Anlagevermögen"],["9090","Übrige Erträge (z. B. Zinsen)"]];
var K5_TXT={"9276":"Investitionsfreibetrag (10 %)","9277":"Öko-Investitionsfreibetrag (15 %)","9344":"Befristet erhöhter Investitionsfreibetrag (20 %)","9345":"Befristet erhöhter Öko-Investitionsfreibetrag (22 %)","9280":"Korrektur Werbe-/Repräsentationsaufwand (50 % Bewirtung)","9260":"Korrekturen zu Kfz-Kosten (Privatanteil, Luxustangente)","9290":"Sonstige Änderungen – Saldo"};
function e1aLabel(kz){ var x=S.E1A.find(function(e){ return e[0]===kz; }); return x?x[1]:kz; }
function jin(key,label,val,hint){ return '<label class="fl">'+esc(label)+'<input class="f num" inputmode="decimal" data-jin="'+key+'" value="'+(val?String(val).replace(".",","):"")+'">'+(hint?'<span class="muted small">'+esc(hint)+'</span>':'')+'</label>'; }
function jchk(key,label,val){ return '<label class="row small"><input type="checkbox" data-jin="'+key+'"'+(val?" checked":"")+'> '+esc(label)+'</label>'; }
function renderJab(){
  if(!ST||!ST.data) return loadingBox();
  var years={}; ST.data.invoices.concat(ST.data.vouchers).forEach(function(d){ var y=String(d.payDate||d.date||"").slice(0,4); if(y) years[y]=1; });
  var ys=Object.keys(years).sort().reverse(), cy=String(new Date().getFullYear());
  var y=F.UI.jabYear||String(+cy-1); if(ys.indexOf(y)<0&&ys.length) y=ys.find(function(x){return x<cy;})||ys[0];
  F.UI.jabYear=y;
  var j=S.computeJab(ST.data,ST,y), done=ST.jab[y], due=(+y+1)+"-06-30", running=y>=cy, inp=j.inp, Y=j.Y;
  var row=function(kz,label,val,strong,openKey){ return '<tr'+(strong?' class="grp"':'')+'><td>'+(kz?'<span class="kzb">'+kz+'</span>':'')+'</td><td>'+label+(openKey?' <button class="link" data-act="jabopen:'+openKey+'">Herleitung</button>':'')+'</td><td class="r">'+money(val)+'</td></tr>'+(openKey&&F.UI.jabOpen[openKey]?'<tr class="sub-row"><td colspan="3">'+jabDerivation(j,openKey)+'</td></tr>':''); };
  var aufwKz=Object.keys(j.E).sort();
  var e1a='<table class="kz"><thead><tr><th>KZ</th><th>E1a – Bezeichnung</th><th class="r">Betrag</th></tr></thead><tbody>'+
    E1A_ERTR.map(function(e){ return (e[0]==="9040"||e[0]==="9050"||j.ertr[e[0]])?row(e[0],esc(e[1]),j.ertr[e[0]],false,e[0]==="9040"?"9040":""):""; }).join("")+
    row("","Summe Erträge",j.ertrSum,true)+
    aufwKz.map(function(kz){ return row(kz,esc(e1aLabel(kz)),j.E[kz],false,kz); }).join("")+
    row("","Summe Aufwendungen/Betriebsausgaben",j.aufw,true)+row("","Gewinn/Verlust (Punkt 55)",j.gewinn,true)+
    Object.keys(j.K5).map(function(kz){ return row(kz,esc(K5_TXT[kz]||kz),j.K5[kz]); }).join("")+
    (Object.keys(j.K5).length?row("","Gewinn nach Korrekturen",j.nachKorr,true):"")+
    row("9221","Grundfreibetrag (15 % bis 33.000 €, max. 4.950 €)",j.grund)+
    (j.g9227||j.invMax?row("9227","Investitionsbedingter Gewinnfreibetrag (körperliche WG) – möglich bis "+eur(j.invMax)+", gedeckt durch Investitionen "+eur(j.gfbInvest),j.g9227):"")+
    (j.g9229?row("9229","Investitionsbedingter Gewinnfreibetrag (Wertpapiere)",j.g9229):"")+
    row("","Steuerlicher Gewinn → E1 (Einkünfte aus Gewerbebetrieb KZ 330 bzw. selbständiger Arbeit KZ 320)",j.steuerGewinn,true)+'</tbody></table>';
  var plaus=S.plausibility(ST.data,ST,y);
  return '<div class="row wrap st-set"><label class="fl inline">Jahr <select class="f" data-jaby>'+(ys.length?ys:[y]).map(function(x){ return '<option'+(x===y?" selected":"")+'>'+x+'</option>'; }).join("")+'</select></label><button class="btn" data-act="streload">Neu laden</button>'+
    '<span class="muted small">Einnahmen-Ausgaben-Rechnung (§ 4 Abs. 3 EStG), Nettosystem, nach Zahlungsdatum'+(Y.verified?'':' · <b class="bad-t">Werte für '+esc(y)+' nicht geprüft</b>')+'</span></div>'+
    '<section class="panel"><div class="panel-h"><div><h2>Jahresabschluss '+esc(y)+'</h2><div class="muted">Abgabe über FinanzOnline bis '+de(due)+' (Papier bis 30.04.)'+(running?' · Jahr läuft noch – Zahlungen bis 31.12. fehlen':'')+'</div></div>'+
      '<div class="row">'+(done?'<span class="tag ok">Erledigt am '+de(done.doneAt)+'</span><button class="btn" data-act="jabundo:'+y+'">Zurücksetzen</button>':'<button class="btn" data-act="jabdone:'+y+'"'+(running?' disabled title="Erst nach Jahresende"':'')+'>Als erledigt markieren</button>')+'<button class="btn" data-act="jabexport:'+y+'">Kennzahlen kopieren</button></div></div>'+
    '<div class="kpis" style="padding:14px 18px"><div class="kpi panel"><span class="k">Einnahmen netto</span><span class="v num money">'+F.eur0(j.ertrSum)+'</span></div><div class="kpi panel"><span class="k">Ausgaben netto</span><span class="v num money">'+F.eur0(j.aufw)+'</span></div><div class="kpi panel"><span class="k">Steuerlicher Gewinn</span><span class="v num money'+(j.steuerGewinn<0?" bad-t":"")+'">'+F.eur0(j.steuerGewinn)+'</span><span class="s">nach Freibeträgen</span></div><div class="kpi panel"><span class="k">ESt geschätzt</span><span class="v num money">'+F.eur0(j.est.tax)+'</span><span class="s">'+(j.est.rest>=0?"Nachzahlung ":"Gutschrift ")+F.eur0(Math.abs(j.est.rest))+'</span></div></div></section>'+
    plausPanel(plaus)+
    '<section class="panel"><div class="panel-h"><h2>E1a – Beilage für Einzelunternehmer</h2><span class="muted">vollständige Einnahmen-Ausgaben-Rechnung · USt-Nettosystem ankreuzen</span></div><div class="scroll">'+e1a+'</div></section>'+
    inputsPanel(j,y)+catsPanel(j)+(j.notes&&j.notes.length?'<section class="panel"><div class="panel-h"><h2>Jahreswechsel: 15-Tage-Regel</h2><span class="muted">§ 19 Abs. 1 und 2 EStG – regelmäßig wiederkehrende Zahlungen</span></div><div class="panel-b small">'+j.notes.map(function(x){ return esc((x.doc.supplier||x.doc.contact||"Beleg")+": "+x.why); }).join("<br>")+'</div></section>':'')+assetsPanel(j,y)+tripsPanel(j,y)+pauschPanel(j)+kidsPanel(j,y)+estPanel(j,y)+
    '<section class="panel"><div class="panel-h"><h2>U1 – Umsatzsteuererklärung '+esc(y)+'</h2><span class="muted">'+esc(S.besteuerungTxt(ST,y))+' · <button class="link" data-act="u1open:'+esc(y)+'">Reiter „U1 · Jahr“ mit Abgleich und Abgabe →</button></span></div>'+kzTable(j.u1,false,"U1")+
      '<div class="panel-b"><dl class="facts"><dt>Zahllast laut U1 (KZ 095)</dt><dd class="num money">'+eur(j.u1.zahllast)+'</dd><dt>Davon über '+j.doneUva+' erledigte UVA'+(j.doneUva===1?"":"s")+' bereits gemeldet</dt><dd class="num money">'+eur(j.paidUva)+'</dd><dt><b>'+(j.u1.zahllast-j.paidUva>=0?"Restschuld":"Gutschrift")+'</b></dt><dd class="num money"><b>'+eur(Math.abs(j.u1.zahllast-j.paidUva))+'</b></dd></dl></div></section>'+
    jahrFonPanel(j,y)+
    '<section class="panel"><div class="panel-b muted small"><b>So wird gerechnet:</b> Einnahmen und Ausgaben zählen im Jahr der Zahlung, jeweils netto. Nicht abziehbare Vorsteuer (Pkw, ausländische USt) ist Aufwand. Privates, Steuerzahlungen (USt, ESt), Umbuchungen und Kredittilgungen zählen nicht. Kirchenbeitrag und Spenden an begünstigte Einrichtungen werden von den Empfängern automatisch an das Finanzamt gemeldet – nicht noch einmal eintragen. Kontrollrechnung aus deinen Buchhaltungsdaten – vor dem Einreichen prüfen.</div></section>';
}
function plausPanel(pl){
  var bad=pl.filter(function(x){ return !x.ok; }).length;
  return '<section class="panel"><div class="panel-h"><h2>Plausibilität</h2><span class="muted">'+(bad?bad+" Punkt"+(bad===1?"":"e")+" prüfen":"alles stimmig")+'</span></div><div class="scroll"><table class="st-pl"><tbody>'+pl.map(function(x){
    return '<tr><td><span class="tag '+(x.ok?"ok":"warn")+'">'+(x.ok?"ok":"prüfen")+'</span></td><td><b>'+esc(x.t)+'</b><div class="sub">'+esc(x.hint||"")+'</div>'+(x.docs&&x.docs.length&&!x.ok?'<div class="sub">'+esc(x.docs.slice(0,8).map(function(d){ return (d.nr||d.supplier||d.id)+" ("+eur(d.net)+")"; }).join(", "))+'</div>':'')+'</td><td class="r nowrap">'+(typeof x.a==="number"&&x.b!=null?money(x.a)+'<div class="sub">Rechnungen '+eur(x.b)+(x.d?' · Δ '+eur(x.d):'')+'</div>':esc(String(x.a==null?"":x.a)))+'</td></tr>'; }).join("")+'</tbody></table></div></section>';
}
function jabDerivation(j,kz){
  if(kz==="9040") return docsList(j.revDocs.map(function(x){ return {doc:x.doc,kind:"out",base:x.net,date:x.date,why:x.src==="bank"?"Zahlung laut Bank":"Zahlungsdatum"}; }),{noSelect:true});
  var cats=j.cats.filter(function(c){ return c.kz===kz||(kz==="9200"&&c.kz==="9200B"); }), parts=[];
  if(cats.length) parts.push('<table><tbody>'+cats.map(function(c){ return '<tr><td>'+esc(c.cat)+'<div class="sub">'+c.docs.slice(0,6).map(function(d){ return esc(d.supplier||"Beleg")+" "+deShort(d.payDate||d.date); }).join(", ")+(c.docs.length>6?" …":"")+'</div></td><td class="r">'+money(c.sum)+'</td></tr>'; }).join("")+'</tbody></table>');
  if(kz==="9130"||kz==="9134"||kz==="9210") j.assets.forEach(function(x){ if(x.cur&&(x.cur.kz===kz||kz==="9210"&&x.cur.abgang)) parts.push('<div class="sub">'+esc(x.a.doc.supplier||"Anlagegut")+': '+(kz==="9210"?"Restbuchwert "+eur(x.cur.abgang):"AfA "+eur(x.cur.afa))+'</div>'); });
  if(kz==="9160"&&j.trips.n) parts.push('<div class="sub">Fahrtenbuch: '+j.trips.kmAbs+' km × '+eur(j.Y.km)+' = '+eur(j.trips.kmGeld)+' · Tagesgeld '+eur(j.trips.tag)+' · Nächtigung '+eur(j.trips.naecht)+'</div>');
  if(/^(9215|9217|9216|9165)$/.test(kz)) parts.push('<div class="sub">aus deinen Eingaben unten</div>');
  return parts.join("")||'<div class="empty">Keine Einzelposten.</div>';
}
F.action("jabopen",function(k){ F.UI.jabOpen[k]=!F.UI.jabOpen[k]; F.render(); });
function inputsPanel(j,y){
  var i=j.inp;
  return '<section class="panel"><div class="panel-h"><h2>Pauschalen, Freibeträge und Korrekturen '+esc(y)+'</h2><span class="muted">Beträge, die nicht aus den Belegen kommen</span></div><div class="panel-b st-grid">'+
    '<label class="fl">Arbeitsplatzpauschale<select class="f" data-jin="ap"><option value="">keine</option><option value="klein"'+(i.ap==="klein"?" selected":"")+'>klein – 300 € (KZ 9215)</option><option value="gross"'+(i.ap==="gross"?" selected":"")+'>groß – 1.200 € (KZ 9217, keine anderen Einkünfte über 11.000 €)</option></select></label>'+
    jin("mobiliar","Ergonomisches Mobiliar (KZ 9216, max. 300 €)",i.mobiliar)+jin("oeffi","Kosten Öffi-Wochen-/Monats-/Jahreskarte (50 % → KZ 9165)",i.oeffi)+
    jin("svs","SVS-Beiträge, falls nicht als Beleg erfasst (KZ 9225)",i.svs)+jin("sonstAufw","Sonstige Ausgaben ohne Beleg (KZ 9230)",i.sonstAufw)+
    jin("e9050","Erlöse laut § 109a-Mitteilung (KZ 9050)",i.e9050)+jin("e9060","Verkaufserlös Anlagevermögen (KZ 9060)",i.e9060)+jin("e9090","Übrige Erträge, z. B. Zinsen (KZ 9090)",i.e9090)+
    jin("kfzPrivat","Kfz-Privatanteil (Korrektur KZ 9260, positiv)",i.kfzPrivat)+jin("k9290","Sonstige Änderungen (KZ 9290, ± )",i.k9290)+
    jin("wertpapiere","Wertpapiere für den Gewinnfreibetrag (KZ 9229)",i.wertpapiere,"Anschaffung im Jahr, mind. 4 Jahre im Betrieb")+
    '<div class="stackf">'+jchk("gfbVerzicht","Auf den Grundfreibetrag verzichten",i.gfbVerzicht)+'</div></div></section>';
}
F.listen("change","[data-jin]",function(el){ var o={}, k=el.getAttribute("data-jin"); o[k]=el.type==="checkbox"?el.checked:el.value; post({op:"jabinput",year:F.UI.jabYear,patch:o},"Gespeichert"); });
function catsPanel(j){
  return '<section class="panel"><div class="panel-h"><h2>Buchungskategorien → E1a-Kennzahlen</h2><span class="muted">Zuordnung wird gespeichert und gilt für alle Jahre</span></div><div class="scroll"><table><thead><tr><th>Kategorie</th><th class="r">Betrag</th><th>Kennzahl</th></tr></thead><tbody>'+
    j.cats.map(function(c){ var cur=(ST.mapping&&ST.mapping[c.cat])||""; return '<tr><td><b>'+esc(c.cat)+'</b><div class="sub">'+c.n+' Position'+(c.n===1?"":"en")+(cur?"":" · automatisch zugeordnet")+'</div></td><td class="r">'+money(c.sum)+'</td><td><select class="f" data-stmap="'+esc(c.cat)+'" aria-label="Kennzahl">'+S.E1A.map(function(x){ return '<option value="'+x[0]+'"'+(c.kz===x[0]?" selected":"")+'>'+(x[0]==="none"?"":x[0].replace("B","")+" – ")+esc(x[1])+'</option>'; }).join("")+'</select></td></tr>'; }).join("")+'</tbody></table></div></section>';
}
F.listen("change","[data-stmap]",function(el){ var m={}; m[el.getAttribute("data-stmap")]=el.value; post({op:"mapping",mapping:m},"Zuordnung gespeichert"); });
function assetsPanel(j,y){
  var list=j.assets.map(function(x){ return {doc:x.a.doc,a:x.a,cur:x.cur,ifb:x.ifb}; });
  j.checks.forEach(function(c){ if(!list.some(function(x){ return x.doc===c.doc; })) list.push({doc:c.doc,check:true}); });
  if(!list.length) return "";
  return '<section class="panel"><div class="panel-h"><h2>Anlagevermögen</h2><span class="muted">über 1.000 € netto: AfA über die Nutzungsdauer statt Sofortaufwand · IFB/Gewinnfreibetrag</span></div><div class="scroll"><table class="st-assets"><tbody>'+
    list.map(function(x){ var d=x.doc, c=docCfg(d), a=x.a;
      return '<tr><td class="num">'+deShort(d.date)+'<div class="sub">'+esc(String(d.date||"").slice(0,4))+'</div></td><td><b>'+esc(d.supplier||"Beleg")+'</b><div class="sub">'+esc(d.desc||"")+'</div>'+
        (a?'<div class="sub">AHK '+eur(a.ahk)+' · '+(x.cur?(x.cur.kz==="9134"?"degressive ":"")+'AfA '+esc(y)+': '+eur(x.cur.afa)+' · Buchwert Jahresbeginn '+eur(x.cur.bvStart):'keine AfA in '+esc(y))+(x.ifb?' · '+x.ifb.kz+': '+eur(x.ifb.amount):'')+(a.note?' · <b class="bad-t">'+esc(a.note)+'</b>':'')+(a.benefit&&/^ifb/.test(a.benefit)&&!a.ifbOk?' · <b class="bad-t">IFB nicht zulässig (ND < 4 J., GWG, gebraucht oder Pkw)</b>':'')+'</div>':'<div class="sub"><span class="tag warn">als Sofortaufwand gebucht</span></div>')+'</td><td class="r">'+money(d.net)+'</td>'+
        '<td class="st-acfg"><label class="row small"><input type="checkbox" data-stasset="'+esc(S.docKey(d))+'"'+(c.asset?" checked":"")+'> Anlagegut</label>'+
        (c.asset?'<label class="small">ND <input class="f num" style="width:56px" type="number" min="1" max="50" data-stap="'+esc(S.docKey(d))+':nd" value="'+(a?a.nd:3)+'"> J.</label>'+
          '<select class="f" data-stap="'+esc(S.docKey(d))+':method"><option value="">linear</option><option value="deg"'+(c.method==="deg"?" selected":"")+'>degressiv (max. 30 %)</option></select>'+
          (c.method==="deg"?'<label class="small"><input class="f num" style="width:56px" data-stap="'+esc(S.docKey(d))+':degRate" value="'+(c.degRate||30)+'"> %</label>':'')+
          '<label class="row small"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':pkw"'+(c.pkw?" checked":"")+'> Pkw</label>'+(c.pkw?'<label class="row small"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':epkw"'+(c.epkw?" checked":"")+'> Elektro</label>':'')+
          '<label class="row small"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':used"'+(c.used?" checked":"")+'> gebraucht</label>'+
          '<select class="f" data-stap="'+esc(S.docKey(d))+':benefit" aria-label="Begünstigung"><option value="">keine Begünstigung</option><option value="gfb"'+(c.benefit==="gfb"?" selected":"")+'>für Gewinnfreibetrag (KZ 9227)</option><option value="ifb10"'+(c.benefit==="ifb10"?" selected":"")+'>Investitionsfreibetrag 10 % / 20 %*</option><option value="ifb15"'+(c.benefit==="ifb15"?" selected":"")+'>Öko-IFB 15 % / 22 %*</option></select>'+
          '<label class="small">Abgang <input class="f" type="date" style="width:140px" data-stap="'+esc(S.docKey(d))+':abgang" value="'+esc(c.abgang||"")+'"></label>':'')+'</td></tr>'; }).join("")+'</tbody></table></div>'+
    '<div class="panel-b muted small">Halbjahres-AfA: Anschaffung im 2. Halbjahr → im ersten Jahr halbe AfA. GWG bis 1.000 € netto sofort (KZ 9130). Pkw: mind. 8 Jahre, kein Vorsteuerabzug, Luxustangente 40.000 € brutto (E-Pkw mit Vorsteuerabzug: 33.333,33 € netto; Rest über KZ 9260), degressiv nur Elektro und nur neue Wirtschaftsgüter; Gewinnfreibetrag nicht für Pkw/GWG. * Erhöhter IFB 20 %/22 % für Anschaffungen 1.11.2025–31.12.2026 (KZ 9344/9345), sonst 10 %/15 % (KZ 9276/9277); max. 1 Mio € AHK, mind. 4 Jahre Nutzungsdauer, nicht gebraucht, kein GWG. Ein Wirtschaftsgut kann nur für IFB oder Gewinnfreibetrag verwendet werden.</div></section>';
}
F.listen("change","[data-stasset]",function(el){ post({op:"doc",id:el.getAttribute("data-stasset"),patch:{asset:el.checked,nd:3}},el.checked?"Als Anlagegut markiert":"Wieder Sofortaufwand"); });
F.listen("change","[data-stap]",function(el){ var a=el.getAttribute("data-stap").split(":"), o={}; o[a[1]]=el.value; post({op:"doc",id:a[0],patch:o},"Gespeichert"); });
F.listen("change","[data-stapc]",function(el){ var a=el.getAttribute("data-stapc").split(":"), o={}; o[a[1]]=el.checked; post({op:"doc",id:a[0],patch:o},"Gespeichert"); });
function tripsPanel(j,y){
  var t=(ST.trips&&ST.trips[y])||[];
  return '<section class="panel"><div class="panel-h"><h2>Fahrten und Reisen '+esc(y)+'</h2><span class="muted">Kilometergeld '+eur(j.Y.km)+'/km (Privat-Pkw, max. 30.000 km) · Tagesgeld '+eur(j.Y.tag)+' (über 12 h, sonst '+eur(j.Y.tag/12)+' je angefangener Stunde ab 3 h) · Nächtigung '+eur(j.Y.naechtigung)+'</span></div>'+
    (t.length?'<div class="scroll"><table><thead><tr><th>Datum</th><th>Strecke · Zweck</th><th class="r">km</th><th class="r">Stunden</th><th class="r">Nächte</th><th></th></tr></thead><tbody>'+t.map(function(x,i){ return '<tr><td class="num">'+de(x.date)+'</td><td>'+esc(x.route)+'<div class="sub">'+esc(x.purpose)+'</div></td><td class="r num">'+x.km+'</td><td class="r num">'+x.hours+'</td><td class="r num">'+x.nights+'</td><td><button class="btn icon" data-act="tripdel:'+i+'" aria-label="Entfernen">✕</button></td></tr>'; }).join("")+
      '<tr class="grp"><td></td><td>Summe → KZ 9160</td><td class="r num">'+j.trips.km+'</td><td colspan="2" class="r">'+money(j.trips.kmGeld+j.trips.tag+j.trips.naecht)+'</td><td></td></tr></tbody></table></div>':'')+
    '<form class="panel-b row wrap" data-form="trip"><input class="f" type="date" name="date" required style="width:150px"><input class="f" name="route" placeholder="Strecke (von – nach)" required><input class="f" name="purpose" placeholder="Zweck (Kunde, Termin)"><input class="f num" name="km" placeholder="km" inputmode="decimal" style="width:80px"><input class="f num" name="hours" placeholder="Std." inputmode="decimal" style="width:70px"><input class="f num" name="nights" placeholder="Nächte" inputmode="numeric" style="width:80px"><button class="btn">Hinzufügen</button></form>'+
    '<div class="panel-b muted small">Nur hier erfasst – dafür gibt es keinen Beleg. Das Fahrtenbuch muss Datum, Strecke, Zweck und km enthalten. Kilometergeld nur für Fahrzeuge im Privatvermögen; für ein betriebliches Fahrzeug stattdessen die tatsächlichen Kosten (KZ 9170).</div></section>';
}
F.form("trip",function(f){ var y=F.UI.jabYear, t=((ST.trips&&ST.trips[y])||[]).slice(); t.push({date:f.date.value,route:f.route.value,purpose:f.purpose.value,km:num(f.km.value),hours:num(f.hours.value),nights:parseInt(f.nights.value,10)||0}); t.sort(function(a,b){ return String(a.date).localeCompare(b.date); }); post({op:"trips",year:y,trips:t},"Fahrt gespeichert"); });
F.action("tripdel",function(i){ var y=F.UI.jabYear, t=((ST.trips&&ST.trips[y])||[]).slice(); t.splice(+i,1); post({op:"trips",year:y,trips:t},"Entfernt"); });
function pauschPanel(j){
  var p=j.pausch;
  return '<section class="panel"><div class="panel-h"><h2>Vergleich Basispauschalierung</h2><span class="muted">§ 17 EStG: '+String(p.rate).replace(".",",")+' % vom Umsatz, Vorjahresumsatz max. '+F.eur0(p.limit)+'</span></div><div class="panel-b"><dl class="facts">'+
    '<dt>Pauschale Betriebsausgaben</dt><dd class="num money">'+eur(p.pausch)+'</dd><dt>zusätzlich absetzbar (Waren, Fremdlöhne, Personal, Öffi-Karte 50 %, Arbeitsplatz, SVS; Reisekosten nur bei Kostenersatz)</dt><dd class="num money">'+eur(p.extra)+'</dd>'+
    '<dt>Gewinn pauschaliert, nach Grundfreibetrag</dt><dd class="num money">'+eur(p.steuerGewinn)+'</dd><dt>Gewinn tatsächlich (oben)</dt><dd class="num money">'+eur(j.steuerGewinn)+'</dd>'+
    '<dt><b>'+(p.vorteil>0?"Pauschalierung wäre günstiger um":"Tatsächliche Rechnung ist günstiger um")+'</b></dt><dd class="num money"><b>'+eur(Math.abs(p.vorteil))+'</b> Gewinn · ESt ca. '+eur(Math.abs(p.estDiff))+'</dd></dl>'+
    jchk("pausch6","6 %-Satz (kaufmännische/technische Beratung, § 22 Z 2, schriftstellerisch, vortragend …)",j.inp.pausch6)+
    '<div class="muted small">'+(p.erlaubt?'Voraussetzung erfüllt (Vorjahresumsatz '+eur(p.prevRev)+').':'<b class="bad-t">Nicht zulässig: Vorjahresumsatz '+eur(p.prevRev)+' über der Grenze.</b>')+' Zusätzlich möglich: Vorsteuerpauschale 1,8 % vom Umsatz (max. '+F.eur0(j.Y.pausch.vstMax)+'). Mit Pauschalierung kein investitionsbedingter Gewinnfreibetrag und kein IFB; nach einem Wechsel zurück zur Einnahmen-Ausgaben-Rechnung ist die Pauschalierung 5 Jahre gesperrt.</div></div></section>';
}
var REL_TXT={gemeinsam:"gemeinsames Kind",partnerin:"Kind der Partnerin",eigen:"eigenes Kind (nicht im Haushalt)"}, FB_TXT={partnerin:"Partnerin",simon:"Simon",ex:"anderer Elternteil (Ex)",andere:"andere Person"};
function kidsPanel(j,y){
  var e=j.est, ks=e.kids;
  return '<section class="panel"><div class="panel-h"><h2>Kinder '+esc(y)+'</h2><span class="muted">Familienbonus Plus (Beilage L 1k), Alleinverdiener-, Kindermehr-, Unterhaltsabsetzbetrag</span></div>'+
    (ks.length&&ks[0].kid.isDefault?'<div class="notice" style="margin:0 18px 10px"><span>Voreinstellung nach deinen Angaben: Kind 1 = Kind deiner Partnerin (Partnerin und Ex teilen 50/50), Kind 2 = gemeinsames Kind (Partnerin beansprucht 100 %) → für dich 0 €. Änderungen werden gespeichert.</span></div>':'')+
    '<div class="scroll"><table class="st-kids"><thead><tr><th>Kind</th><th>Beziehung</th><th>Familienbeihilfe bezieht</th><th>Dein Anteil Familienbonus</th><th>Geburtsdatum</th><th>Monate</th><th class="r">Bonus voll / für dich</th><th></th></tr></thead><tbody>'+
    ks.map(function(x,i){ var k=x.kid, sel=function(f,opts){ return '<select class="f" data-stkid="'+i+':'+f+'">'+Object.keys(opts).map(function(o){ return '<option value="'+o+'"'+(String(k[f])===o?" selected":"")+'>'+esc(opts[o])+'</option>'; }).join("")+'</select>'; };
      return '<tr><td><input class="f" style="width:110px" data-stkid="'+i+':name" value="'+esc(k.name)+'">'+(k.note?'<div class="sub">'+esc(k.note)+'</div>':'')+'</td><td>'+sel("rel",REL_TXT)+(k.rel==="eigen"?'<label class="row small"><input type="checkbox" data-stkidc="'+i+':unterhalt"'+(k.unterhalt?" checked":"")+'> ich zahle Unterhalt</label>':'')+'</td><td>'+sel("fb",FB_TXT)+'</td><td>'+sel("share",{"0":"0 %","50":"50 %","100":"100 %"})+'</td>'+
        '<td><input class="f" type="date" style="width:145px" data-stkid="'+i+':birth" value="'+esc(k.birth)+'"></td><td><input class="f num" style="width:56px" type="number" min="0" max="12" data-stkid="'+i+':months" value="'+k.months+'"></td>'+
        '<td class="r">'+money(x.full)+'<div class="sub">dir: '+eur(x.simon)+(x.monthsOver18?' · '+x.monthsOver18+' Mon. ab 18':'')+'</div>'+(x.warn.length?'<div class="sub bad-t">'+esc(x.warn.join(" · "))+'</div>':'')+'</td><td><button class="btn icon" data-act="kiddel:'+i+'" aria-label="Entfernen">✕</button></td></tr>'; }).join("")+'</tbody></table></div>'+
    '<div class="panel-b row wrap"><button class="btn" data-act="kidadd">Kind hinzufügen</button></div>'+
    '<div class="panel-b muted small"><b>Regeln:</b> Den Familienbonus erhält die Person, die Familienbeihilfe bezieht, oder deren (Ehe-)Partner*in, sowie der unterhaltspflichtige Elternteil. Je Kind wird er zu 100 % oder 50/50 aufgeteilt; beansprucht der unterhaltspflichtige Ex-Partner seine Hälfte, bleibt im Haushalt höchstens die andere Hälfte. Ab dem Monat nach dem 18. Geburtstag beträgt er '+eur(j.Y.fabo18)+' statt '+eur(j.Y.fabo)+' jährlich. '+
      '<b>Zur Aufteilung:</b> Der Familienbonus ist nicht erstattungsfähig – er kürzt nur Einkommensteuer, die tatsächlich anfällt (Ausnahme: Kindermehrbetrag bis '+eur(j.Y.kmb)+' je Kind bei geringer Steuer). Schöpft die Steuer der Partnerin den vollen Bonus für das gemeinsame Kind nicht aus, kann eine Aufteilung 50/50 zwischen euch die genutzte Summe erhöhen; umgekehrt bringt dir ein Anteil nur so viel, wie deine eigene Steuer hergibt.</div></section>';
}
function kidsArr(){ var y=F.UI.jabYear; return S.kids(S.jabInp(ST,y)).map(function(k){ return {name:k.name,rel:k.rel,fb:k.fb,share:k.share,birth:k.birth,months:k.months,unterhalt:k.unterhalt,note:k.note}; }); }
function saveKids(ks,msg){ post({op:"jabinput",year:F.UI.jabYear,patch:{kids:ks}},msg||"Gespeichert"); }
F.listen("change","[data-stkid]",function(el){ var a=el.getAttribute("data-stkid").split(":"), ks=kidsArr(); ks[+a[0]][a[1]]=a[1]==="share"||a[1]==="months"?+el.value:el.value; if(a[1]!=="name") ks[+a[0]].note=""; saveKids(ks); });
F.listen("change","[data-stkidc]",function(el){ var a=el.getAttribute("data-stkidc").split(":"), ks=kidsArr(); ks[+a[0]][a[1]]=el.checked; saveKids(ks); });
F.action("kidadd",function(){ var ks=kidsArr(); ks.push({name:"Kind "+(ks.length+1),rel:"gemeinsam",fb:"partnerin",share:0,birth:"",months:12}); saveKids(ks,"Kind hinzugefügt"); });
F.action("kiddel",function(i){ var ks=kidsArr(); ks.splice(+i,1); saveKids(ks,"Entfernt"); });
function estPanel(j,y){
  var e=j.est, i=j.inp;
  return '<section class="panel"><div class="panel-h"><h2>Einkommensteuer '+esc(y)+' – Schätzung (E1)</h2><span class="muted">Tarif '+esc(y)+', Familienbonus Plus, Absetzbeträge – Richtwert</span></div><div class="panel-b st-grid">'+
    jin("verlustvortrag","Offene Verluste aus Vorjahren (E1 KZ 462)",i.verlustvortrag)+jin("andereEinkuenfte","Andere Einkünfte (z. B. Dienstverhältnis, Vermietung)",i.andereEinkuenfte)+
    jin("partnerEinkommen","Einkünfte der Partnerin (für AVAB, Grenze "+F.eur0(e.avabGrenze)+")",i.partnerEinkommen,"Partnerin arbeitet → Alleinverdienerabsetzbetrag meist nicht möglich")+
    '<div class="stackf">'+jchk("avab","Alleinverdienerabsetzbetrag beantragen",i.avab)+jchk("aeab","Alleinerzieherabsetzbetrag (ohne Partner*in)",i.aeab)+jchk("kmbBeide","Kindermehrbetrag: beide Partner mit Einkünften und je < 700 € Steuer",i.kmbBeide)+'</div>'+
    jin("kirchenbeitrag","Kirchenbeitrag (max. 600 €)",i.kirchenbeitrag,"wird automatisch gemeldet – nur für die Schätzung")+jin("spenden","Private Spenden",i.spenden,"wird automatisch gemeldet – nur für die Schätzung")+
    jin("vorauszahlungen","ESt-Vorauszahlungen "+esc(y),i.vorauszahlungen)+'</div>'+
    (e.notes.length?'<div class="notice" style="margin:0 18px 10px"><span>'+esc(e.notes.join(" "))+'</span></div>':'')+
    '<div class="panel-b"><dl class="facts"><dt>Steuerlicher Gewinn'+(e.vvUsed?' − Verlustvortrag '+eur(e.vvUsed):'')+(e.kirche||e.spenden?' − Sonderausgaben':'')+' = Einkommen</dt><dd class="num money">'+eur(e.eink)+'</dd>'+
    '<dt>Einkommensteuer laut Tarif (Grenzsteuersatz '+e.grenz+' %)</dt><dd class="num money">'+eur(e.tarif)+'</dd><dt>− Familienbonus Plus für dich'+(e.fabo<e.faboMax?' (max. bis zur Steuer – zustehend '+eur(e.faboMax)+')':'')+'</dt><dd class="num money">'+eur(e.fabo)+'</dd>'+(e.avab?'<dt>− Alleinverdiener-/Alleinerzieherabsetzbetrag</dt><dd class="num money">'+eur(e.avab)+'</dd>':'')+(e.kmb?'<dt>− Kindermehrbetrag</dt><dd class="num money">'+eur(e.kmb)+'</dd>':'')+(e.uab?'<dt>− Unterhaltsabsetzbetrag</dt><dd class="num money">'+eur(e.uab)+'</dd>':'')+
    '<dt><b>Einkommensteuer geschätzt</b></dt><dd class="num money"><b>'+eur(e.tax)+'</b></dd>'+(e.voraus?'<dt>− Vorauszahlungen</dt><dd class="num money">'+eur(e.voraus)+'</dd>':'')+'<dt><b>'+(e.rest>=0?"Nachzahlung":"Gutschrift")+'</b></dt><dd class="num money"><b>'+eur(Math.abs(e.rest))+'</b></dd>'+(e.vvRest?'<dt>Verbleibender Verlustvortrag</dt><dd class="num money">'+eur(e.vvRest)+'</dd>':'')+'</dl>'+
    '<div class="muted small" style="margin-top:8px">SVS-Beiträge sind als Betriebsausgabe (KZ 9225) schon im Gewinn berücksichtigt; die SVS-Nachbemessung folgt dem Bescheid. Ohne Gewähr – Absetzbeträge hängen von weiteren Voraussetzungen ab.</div></div></section>';
}
function jahrFonPanel(j,y){
  var s=ST.settings, cfg=ST.fonCfg||{}, arch=((ST.fon&&ST.fon.archive)||[]).map(function(a,i){ a._i=i; return a; }).filter(function(a){ return a.art==="JAHR_ERKL"&&a.key===y; }), running=y>=String(new Date().getFullYear());
  return '<section class="panel"><div class="panel-h"><h2>FinanzOnline – Jahreserklärung '+esc(y)+'</h2><span class="muted">E1 + E1a + U1 als ein Datenstrom (Anbringen JAHR_ERKL, BMF-Schema 2025)</span></div><div class="panel-b st-grid">'+
    '<label class="fl">Einkunftsart<select class="f" data-stset="einkunftsart"><option value="GW"'+(s.einkunftsart!=="SA"?" selected":"")+'>Gewerbebetrieb</option><option value="SA"'+(s.einkunftsart==="SA"?" selected":"")+'>selbständige Arbeit</option></select></label>'+
    '<label class="fl">Betriebsanschrift (Straße, Nr.)<input class="f" data-stset="betriebAdr" value="'+esc(s.betriebAdr||"")+'"></label><label class="fl">PLZ<input class="f" data-stset="betriebPlz" value="'+esc(s.betriebPlz||"")+'"></label><label class="fl">Ort<input class="f" data-stset="betriebOrt" value="'+esc(s.betriebOrt||"")+'"></label>'+
    '<label class="fl">Branchenkennzahl (E2)<input class="f" data-stset="brkz" value="'+esc(s.brkz||"")+'" placeholder="741"><span class="muted small">741 Grafik-Design · 731 Werbung · 621 Programmierung</span></label>'+
    '<label class="fl">Steuernummer<input class="f" data-stset="steuernummer" value="'+esc(s.steuernummer||"")+'"></label></div>'+
    '<div class="panel-b row wrap"><button class="btn" data-act="fonxml:JAHR_ERKL">XML ansehen</button><button class="btn" data-act="fonsend:JAHR_ERKL:T"'+(cfg.ready&&!running?'':' disabled')+'>Prüfen (Test)</button><button class="btn glow" data-act="fonsend:JAHR_ERKL:P"'+(cfg.ready&&!running?'':' disabled')+'>Abgeben</button>'+(running?'<span class="muted small">erst nach Jahresende</span>':'')+(!cfg.ready?'<span class="muted small">'+esc(cfg.fehlt||"")+'</span>':'')+'</div>'+
    (arch.length?'<div class="panel-b"><table><tbody>'+arch.map(function(a){ return '<tr><td class="nowrap">'+de(a.at)+'</td><td>'+(a.modus==="P"?"Abgabe":"Prüfung")+' · Paket '+a.paket+'</td><td><span class="tag '+(a.rc===0?"ok":"bad")+'">'+esc(a.status)+'</span> <span class="muted small">'+esc(a.msg||"")+'</span></td><td><a class="link" href="/admin/api/fon/archiv?i='+a._i+'">XML</a></td></tr>'; }).join("")+'</tbody></table></div>':'')+
    '<div class="panel-b muted small">Für '+esc(y)+(+y===2025?' ist der Datenstrom gegen das veröffentlichte BMF-Schema geprüft.':' gibt es noch kein BMF-Schema – „Prüfen“ meldet das; bis dahin „Kennzahlen kopieren“.')+' Nicht mitgeschickt werden die Beilage L 1k (Familienbonus – bei 0 % für dich nicht nötig) sowie Sonderausgaben, die automatisch übermittelt werden.</div></section>';
}
F.listen("change","[data-jaby]",function(el){ F.UI.jabYear=el.value; F.render(); });
F.action("jabdone",function(y){ var j=S.computeJab(ST.data,ST,y); F.confirm("Jahresabschluss "+y+" als erledigt markieren?","Erledigt",function(){ post({op:"done",kind:"jab",key:y,summary:{ertr:j.ertr,aufw:j.aufw,gewinn:j.gewinn,K5:j.K5,gfb:j.gfb,steuerGewinn:j.steuerGewinn,E:j.E,u1Zahllast:j.u1.zahllast,est:j.est.tax}},"Jahresabschluss als erledigt gespeichert"); }); });
F.action("jabundo",function(y){ F.confirm("Erledigt-Markierung für den Jahresabschluss "+y+" entfernen?","Zurücksetzen",function(){ post({op:"undone",kind:"jab",key:y},"Zurückgesetzt"); }); });
// Alle Kennzahlen als Text zum Übertragen in FinanzOnline
F.action("jabexport",function(y){
  var j=S.computeJab(ST.data,ST,y), L=[], f=function(n){ return (Math.round(n*100)/100).toLocaleString("de-AT",{minimumFractionDigits:2,maximumFractionDigits:2}); };
  L.push("E1a "+y+" – Gewinnermittlung (vollständige Einnahmen-Ausgaben-Rechnung, USt-Nettosystem)");
  ["9040","9050","9060","9090"].forEach(function(k){ if(j.ertr[k]||k==="9040"||k==="9050") L.push("KZ "+k+"\t"+f(j.ertr[k])); });
  Object.keys(j.E).sort().forEach(function(k){ L.push("KZ "+k+"\t"+f(j.E[k])); });
  L.push("Gewinn/Verlust\t"+f(j.gewinn));
  Object.keys(j.K5).forEach(function(k){ L.push("KZ "+k+"\t"+f(j.K5[k])); });
  L.push("KZ 9221\t"+f(j.grund)); if(j.g9227) L.push("KZ 9227\t"+f(j.g9227)); if(j.g9229) L.push("KZ 9229\t"+f(j.g9229));
  L.push("Steuerlicher Gewinn\t"+f(j.steuerGewinn)); L.push("");
  L.push("U1 "+y); var m=S.uvaKzMap(j.u1); Object.keys(m).sort().forEach(function(k){ L.push("KZ "+k+"\t"+f(m[k])); }); L.push("Zahllast/Gutschrift\t"+f(j.u1.zahllast)); L.push("");
  L.push("E1 "+y); L.push("Einkünfte aus Gewerbebetrieb (bzw. selbständiger Arbeit)\t"+f(j.steuerGewinn)); if(j.inp.verlustvortrag) L.push("KZ 462 Offene Verlustabzüge\t"+f(j.inp.verlustvortrag));
  if(j.est.faboMax) L.push("Familienbonus Plus für dich "+f(j.est.faboMax)+": Beilage L 1k je Kind ausfüllen"); if(j.inp.avab) L.push("Punkt 4.1.1 Alleinverdienerabsetzbetrag beantragen"); if(j.inp.aeab) L.push("Punkt 4.1.2 Alleinerzieherabsetzbetrag beantragen");
  var txt=L.join("\n");
  try{ navigator.clipboard.writeText(txt).catch(function(){}); }catch(e){}
  F.modal('<div class="row-between"><h2 style="font-size:19px">Kennzahlen '+esc(y)+'</h2>'+F.btnClose()+'</div><p class="muted small">In die Zwischenablage kopiert. Direkt übermitteln: unten „FinanzOnline – Jahreserklärung“.</p><pre class="xmlpre">'+esc(txt)+'</pre>',"wide");
});

/* ---------- Steuer-Übersicht: was steht an, was ist bezahlt, was kommt noch – in Alltagssprache ---------- */
function renderOverview(){
  if(!ST||!ST.data) return loadingBox();
  var y=String(F.D.year), cy=F.D.today.slice(0,4), today=F.D.today, set=ST.settings, ps=periodsOf(+y,set.zeitraum), monthly=set.zeitraum==="monat";
  var go=function(act,label,cls){ return '<button class="btn'+(cls?" "+cls:"")+'" data-act="'+act+'">'+label+'</button>'; };
  // 1) UVA-Zeiträume als Zeitleiste
  var uvaRows=ps.map(function(p){
    var d=ST.uva[p.key], due=dueOf(p), done=d&&d.doneAt, running=p.to>=today, started=p.from<=today, r=started?S.computeUva(ST.data,ST,p):null;
    var st=done?["ok","abgegeben am "+de(d.doneAt)]:running?(started?["grey","läuft noch – Stand heute"]:["grey","noch nicht begonnen"]):(due<today?["bad","überfällig seit "+de(due)]:["warn","abgeben & zahlen bis "+de(due)]);
    var lbl=monthly?new Date(p.year,p.endMonth-1,1).toLocaleDateString("de-AT",{month:"long"}):p.key.slice(-1)+". Quartal";
    var amt=r?(r.zahllast>=0?'<b>'+eur(r.zahllast)+'</b><div class="sub">zu zahlen</div>':'<b class="ok-t">'+eur(-r.zahllast)+'</b><div class="sub">Gutschrift</div>'):'<span class="muted">–</span>';
    var todo=r&&!done&&r.review.length?' <span class="tag warn">'+r.review.length+' Beleg'+(r.review.length===1?"":"e")+' unklar</span>':'', zl=done?uvaZl(d):null;
    if(done){ if(zl==null&&r) zl=r.zahllast; todo+=zl>0.005?(d.paid?' <span class="tag ok">bezahlt</span>':' <span class="tag '+(due<today?"bad":"warn")+'">Zahllast offen bis '+deShort(due)+'</span>'):''; todo+=d.locked?'':' <span class="tag grey">nicht festgeschrieben</span>'; }
    return '<tr><td><b>'+esc(lbl)+'</b><div class="sub">'+deShort(p.from)+' – '+deShort(p.to)+'</div></td><td><span class="tag '+st[0]+'">'+esc(st[1])+'</span>'+todo+'</td><td class="r">'+amt+'</td><td class="r">'+(started?go("stgo:uva:"+p.key,done?(d.locked?"Ansehen":"Abschließen"):(running?"Ansehen":"Prüfen & abgeben"),!done&&!running?"primary":""):"")+'</td></tr>';
  }).join("");
  var opn=F.uvaOpen(), openBox=opn.length?'<div class="panel-b">'+opn.map(function(o){ return '<div class="notice" style="margin:0 0 8px"><span><b>USt-Zahllast '+esc(o.short)+': '+eur(o.amount)+'</b> – '+(o.due<today?'<b class="bad-t">überfällig seit '+de(o.due)+'</b>':'fällig '+de(o.due))+'. Bleibt offen, bis die Zahlung ans Finanzamt erkannt wird.</span>'+go("stgo:uva:"+o.key,"Ansehen")+'</div>'; }).join("")+'</div>':'';
  // 2) Jahr auf einen Blick
  var u=S.computeU1(ST.data,ST,y), j=S.computeJab(ST.data,ST,y), est=j.est||{};
  var tile=function(title,big,lines,act,hint){ return '<section class="panel st-tile"><div class="panel-b"><div class="k">'+title+'</div><div class="v num money">'+big+'</div>'+lines.map(function(l){ return '<div class="row-between small"><span class="muted">'+l[0]+'</span><b class="num">'+l[1]+'</b></div>'; }).join("")+(hint?'<p class="muted small" style="margin:8px 0 0">'+hint+'</p>':'')+(act?'<div style="margin-top:10px">'+act+'</div>':'')+'</div></section>'; };
  var ustT=tile("Umsatzsteuer "+y+(y===cy?" (bisher)":""),eur(u.zahllast),[["Umsatzsteuer aus deinen Rechnungen",eur(u.r.ust)],["− Vorsteuer aus deinen Belegen",eur(u.r.vst)],["schon per UVA gemeldet ("+u.perioden.length+(u.perioden.length===1?" Zeitraum":" Zeiträume")+")",eur(u.voraus)],[u.rest>=0?"noch offen":"zu viel bezahlt",eur(Math.abs(u.rest))]],go("stgo:u1:"+y,"Umsatzsteuer-Jahr"),"Die Umsatzsteuer zahlst du nur durch – sie gehört dem Finanzamt.");
  var gewT=tile("Gewinn "+y+(y===cy?" (bisher)":""),eur(j.gewinn),[["Einnahmen (bezahlt)",eur(j.ertrSum!=null?j.ertrSum:j.rev)],["− Ausgaben inkl. Abschreibung",eur(j.aufw)],["− Gewinnfreibetrag",eur(j.gfb||0)],["= steuerpflichtiger Gewinn",eur(j.steuerGewinn)]],go("stgo:jab:"+y,"Einnahmen-Ausgaben-Rechnung")+" "+go("fin:anlagen","Abschreibungen"),"Gerechnet nach Zahlungseingang/-ausgang (E/A-Rechnung).");
  var estT=tile("Einkommensteuer "+y+" (Schätzung)",eur(est.tax||0),[["schon vorausbezahlt",eur(est.voraus||0)],[(est.rest||0)>=0?"voraussichtlich Nachzahlung":"voraussichtlich Gutschrift",eur(Math.abs(est.rest||0))]],go("fin:prognose","Prognose fürs ganze Jahr"),"Richtwert auf Basis des bisherigen Gewinns – Vorauszahlungen und Daten unter Gewinn & Jahreserklärung pflegen.");
  // 3) Jahreserklärung Vorjahr
  var py=String(+cy-1), pd=(ST.jab||{})[py], pu=(ST.u1||{})[py], jdue=cy+"-06-30", jdone=(pd&&pd.doneAt)||(pu&&pu.doneAt);
  var pj=S.computeJab(ST.data,ST,py), checks=(pj.checks||[]).filter(function(c){ return c&&c.doc; });
  var jahr='<section class="panel"><div class="panel-h"><div><h2>Jahreserklärung '+py+'</h2><div class="muted">Umsatzsteuer (U1), Einnahmen-Ausgaben-Rechnung (E1a) und Einkommensteuer (E1) – über FinanzOnline bis '+de(jdue)+(F.D.today>jdue&&!jdone?' · <b class="bad-t">Frist vorbei</b>':'')+'</div></div><div class="row">'+(jdone?'<span class="tag ok">erledigt</span>':'<span class="tag '+(F.D.today>jdue?"bad":"warn")+'">offen</span>')+'</div></div>'+
    '<div class="panel-b st-steps">'+[["1","Umsatzsteuer-Jahr prüfen","stgo:u1:"+py,pu&&pu.doneAt],["2","Gewinn (E/A-Rechnung) prüfen","stgo:jab:"+py,pd&&pd.doneAt],["3","Erklärungen an FinanzOnline senden","stgo:jab:"+py,jdone]].map(function(x){ return '<button type="button" class="st-step'+(x[3]?" done":"")+'" data-act="'+x[2]+'"><span class="n">'+(x[3]?"✓":x[0])+'</span><span>'+x[1]+'</span></button>'; }).join("")+'</div>'+
    (checks.length&&!jdone?'<div class="panel-b"><div class="notice"><span>'+checks.length+' größere Anschaffung'+(checks.length===1?"":"en")+' prüfen (Anlage mit Abschreibung oder sofort Aufwand?), z. B. '+esc((checks[0].doc.supplier||"Beleg")+" "+eur(checks[0].net))+'</span>'+go("stgo:jab:"+py,"Ansehen")+'</div></div>':'')+'</section>';
  var glossar='<section class="panel"><details><summary class="panel-b" style="cursor:pointer"><b>So rechnet das Cockpit – kurz erklärt</b></summary><div class="panel-b small" style="display:grid;gap:8px">'+
    '<div><b>UVA (Umsatzsteuer-Voranmeldung):</b> '+(monthly?"jeden Monat":"jedes Quartal")+' meldest du ans Finanzamt, wie viel Umsatzsteuer du kassiert und wie viel Vorsteuer du bezahlt hast. Die Differenz (Zahllast) ist am 15. des zweitfolgenden Monats fällig.</div>'+
    (istAt(F.D.today)?'<div><b>Istbesteuerung:</b> Umsatzsteuer zählt erst, wenn der Kunde bezahlt hat; Vorsteuer erst, wenn du die Rechnung bezahlt hast. Ausnahmen: Reverse Charge und EU-Wareneinkauf zählen im Monat der Leistung.</div>':'<div><b>Sollbesteuerung:</b> Umsatzsteuer zählt im Monat der Leistung – egal, wann der Kunde zahlt. Ausnahme: Anzahlungen erst bei Zahlungseingang.</div>')+
    '<div><b>Vorsteuer:</b> die Umsatzsteuer auf deinen Einkäufen – bekommst du vom Finanzamt zurück bzw. wird abgezogen. Bei EU-/Auslandsrechnungen ohne USt (Google, Meta …) rechnet das Cockpit die Steuer selbst dazu und zieht sie gleich wieder ab (Reverse Charge, Ergebnis 0).</div>'+
    '<div><b>Gewinn (E/A-Rechnung):</b> Einnahmen minus Ausgaben nach Zahlungsdatum. Größere Anschaffungen (über 1.000 €) werden über die Nutzungsdauer abgeschrieben (Halbjahresregel).</div>'+
    '<div><b>Einkommensteuer:</b> auf den Gewinn nach dem Steuertarif; Vorauszahlungen werden angerechnet. Alles hier ist ein Richtwert – maßgeblich ist der Bescheid.</div></div></details></section>';
  return '<div class="st-ov">'+
    '<section class="panel"><div class="panel-h"><div><h2>Umsatzsteuer-Voranmeldungen '+esc(y)+'</h2><div class="muted">'+(monthly?"monatlich":"vierteljährlich")+' · Abgabe und Zahlung jeweils bis zum 15. des zweitfolgenden Monats</div></div>'+go("stgo:uva:","Einstellungen & Details")+'</div>'+openBox+'<div class="scroll"><table class="st-qt"><tbody>'+uvaRows+'</tbody></table></div></section>'+
    '<div class="st-tiles">'+ustT+gewT+estT+'</div>'+jahr+glossar+'</div>';
}
F.steuerOverview=renderOverview;
/* ---------- Finanzamt (eigener Menüpunkt, Simon 07.11.2026): Fristen, UVA-Zeitleiste, Zahlungen, Databox, Jahresausgleich ---------- */
function faDe(d){ var m=String(d||"").match(/^(\d{4})-(\d{2})-(\d{2})/); return m?m[3]+"."+m[2]+"."+m[1]:""; }
function faDays(d){ return Math.round((new Date(d+"T12:00:00")-new Date(F.D.today+"T12:00:00"))/864e5); }
function faRows(){
  var y=String(F.D.year), today=F.D.today, ps=periodsOf(+y,ST.settings.zeitraum);
  return ps.map(function(p){ var d=ST.uva[p.key], due=dueOf(p), done=!!(d&&d.doneAt), started=p.from<=today, r=started?S.computeUva(ST.data,ST,p):null, filed=uvaZl(d), now=r?r.zahllast:null;
    var st=done?(d.paid?"paid":"filed"):p.to>=today?(started?"run":"future"):(due<today?"late":"due");
    return {p:p,d:d,due:due,done:done,filed:filed,now:now,st:st,diff:done&&now!=null&&filed!=null?Math.round((now-filed)*100)/100:0}; });
}
function faShort(p){ return p.label.replace(/ \d{4}$/,""); }
function faSec(title,sub,body,right){ return '<section class="fx-card"><div class="fx-h"><div><h2>'+title+'</h2>'+(sub?'<span>'+sub+'</span>':'')+'</div>'+(right||"")+'</div>'+body+'</section>'; }
/* Übersicht: Frist im Fokus, Kennzahlen, Quartale, Post, Übermittlungen, Fristen, Zahlungen */
function faStart(){
  var y=String(F.D.year), today=F.D.today, rows=faRows();
  var next=rows.filter(function(x){ return x.st==="due"||x.st==="late"; })[0]||rows.filter(function(x){ return x.st==="run"; })[0];
  var open=rows.filter(function(x){ return x.st==="filed"&&x.filed>0.005; }), openSum=open.reduce(function(a,x){ return a+x.filed; },0);
  var paid=rows.filter(function(x){ return x.st==="paid"; }), paidSum=paid.reduce(function(a,x){ return a+(x.filed||0); },0);
  var yr=S.computeUva(ST.data,ST,{key:"",from:y+"-01-01",to:y+"-12-31"}), filedSum=rows.filter(function(x){ return x.done; }).reduce(function(a,x){ return a+(x.filed||0); },0);
  var notFiled=rows.filter(function(x){ return !x.done&&x.now!=null; }).reduce(function(a,x){ return a+x.now; },0), u1=Math.round((yr.zahllast-filedSum-notFiled)*100)/100;
  /* Fokus-Karte */
  var hero="";
  if(next){ var nd=faDays(next.due), runP=Math.max(0,Math.min(1,(new Date(today)-new Date(next.p.to))/(new Date(next.due)-new Date(next.p.to)))), ready=next.st!=="run";
    hero='<section class="fx-hero'+(nd<=7&&ready?" urgent":"")+'"><div class="fx-hl"><span class="fx-kick">'+(ready?"Jetzt fällig":"Läuft gerade")+'</span><h2>UVA '+esc(faShort(next.p))+' '+esc(y)+'</h2>'+
      '<b class="num fx-big">'+eur(next.now||0)+'</b><span class="fx-sub">'+(ready?"Zahllast · melden und zahlen bis "+faDe(next.due):"bisher, wird bis Quartalsende mehr")+'</span>'+
      '<div class="fx-act"><button type="button" class="fx-btn" data-act="stgo:uva:'+next.p.key+'">Voranmeldung öffnen</button>'+(ready&&ST.fonCfg&&ST.fonCfg.ready?'<button type="button" class="fx-btn ghost" data-act="stgo:uva:'+next.p.key+'">Prüfen & an FinanzOnline</button>':'')+'</div></div>'+
      '<div class="fx-ring" style="--p:'+(ready?Math.round(runP*100):0)+'"><b>'+(nd<0?-nd:nd)+'</b><span>'+(nd<0?"Tage drüber":nd===1?"Tag":"Tage")+'</span><i>'+faDe(next.due)+'</i></div></section>'; }
  var tile=function(lbl,val,sub,cls,act){ return '<button type="button" class="fx-k'+(cls?" "+cls:"")+'"'+(act?' data-act="'+act+'"':' tabindex="-1"')+'><span>'+lbl+'</span><b class="num">'+val+'</b><i>'+sub+'</i></button>'; };
  var tiles='<div class="fx-ks">'+tile("Offen ans Finanzamt",eur(openSum),open.length?open.map(function(x){ return faShort(x.p); }).join(", ")+" gemeldet":"nichts offen",openSum>0.005?"warn":"ok")+
    tile("Bezahlt "+y,eur(paidSum),paid.length+(paid.length===1?" Voranmeldung":" Voranmeldungen"),"")+
    tile("Ausgleich mit der U1",(u1>0?"+ ":"")+eur(u1),Math.abs(u1)<0.5?"passt genau":u1<0?"bekommst du zurück":"wird nachgezahlt",u1<-0.5?"ok":u1>0.5?"warn":"","fatab:u1")+'</div>';
  var stTxt={paid:"Bezahlt",filed:"Gemeldet",run:"Läuft",future:"Kommt",late:"Überfällig",due:"Jetzt melden"};
  var q='<div class="fx-qs">'+rows.map(function(x){ return '<button type="button" class="fx-q '+x.st+'" data-act="stgo:uva:'+x.p.key+'"><span class="fx-qt"><b>'+esc(faShort(x.p))+'</b><em>'+stTxt[x.st]+'</em></span><b class="num fx-qz">'+(x.done?eur(x.filed||0):x.now!=null?eur(x.now):"–")+'</b>'+
      '<span class="fx-qm">'+(x.done?(x.d.paid?"bezahlt am "+faDe(x.d.paid.date||""):"zahlen bis "+faDe(x.due)):x.now!=null?"bisher · Frist "+faDe(x.due):"ab "+faDe(x.p.from))+'</span>'+(Math.abs(x.diff)>=0.5?'<span class="fx-qd" title="Unterschied zur Meldung – wird mit der U1 ausgeglichen">U1-Ausgleich '+(x.diff>0?"+":"")+eur(x.diff)+'</span>':'')+'</button>'; }).join("")+'</div>';
  var left=faSec("Post vom Finanzamt","Databox · Bescheide und Mitteilungen",faDbList(5),'<button type="button" class="fx-link" data-act="fatab:post">Alle</button>')+faSec("Übermittlungen","an FinanzOnline gesendet",faArchive(4),'<button type="button" class="fx-link" data-act="fatab:post">Verlauf</button>');
  var right=faSec("Fristen","",faFristen(rows))+vstSec()+faSec("Zahlungen","ans Finanzamt laut Bank",faPays(6));
  return faNeeds(rows)+(hero||"")+tiles+faSec("Umsatzsteuer "+esc(y),esc(S.besteuerungTxt(ST,y))+(ST.settings.istAb&&ST.settings.istAb.slice(5)!=="01-01"?" ab "+faDe(ST.settings.istAb):""),q)+'<div class="fx-g"><div>'+left+'</div><div>'+right+'</div></div>';
}
/* „Braucht dich“ (neues Design 03.12.2026): nur echte offene Punkte aus den vorhandenen Daten – UVA melden/zahlen, neue Post.
   Gleiche Zustände wie die Quartalskarten (faRows), nichts wird neu berechnet. Klassen .fz-* kommen aus zfin.js */
function faNeeds(rows){
  var it=[], add=function(tone,ic,t,sub,act){ it.push('<button type="button" class="fz-need" data-act="'+act+'"><span class="fz-need-i '+tone+'">'+F.svg(ic)+'</span><span class="fz-need-t"><b>'+esc(t)+'</b><span>'+esc(sub)+'</span></span>'+F.svg("chevR")+'</button>'); };
  rows.forEach(function(x){ var nm="UVA "+faShort(x.p)+" "+x.p.year;
    if(x.st==="late") add("bad","alertCircle",nm+" überfällig","melden und zahlen – Frist war der "+faDe(x.due)+(x.now!=null?" · Zahllast "+eur(x.now):""),"stgo:uva:"+x.p.key);
    else if(x.st==="due") add("warn","building",nm+" jetzt melden","melden und zahlen bis "+faDe(x.due)+(x.now!=null?" · Zahllast "+eur(x.now):""),"stgo:uva:"+x.p.key);
    else if(x.st==="filed"&&x.filed>0.005) add("warn","euro",nm+" zahlen",eur(x.filed)+" gemeldet, Zahlung offen · fällig "+faDe(x.due),"stgo:uva:"+x.p.key); });
  var neu=FDB&&FDB.databox&&FDB.databox.neu; if(neu) add("glow","inbox",neu+(neu===1?" neue Nachricht":" neue Nachrichten")+" vom Finanzamt","Databox · Bescheide und Mitteilungen","fatab:post");
  if(!it.length) return '<div class="fz-needs-ok">'+F.svg("checkCircle")+'<span>Nichts offen – alles erledigt</span></div>';
  return '<section class="fz-needs"><h2 class="fz-h2">Braucht dich</h2><div class="fz-needs-l">'+it.join("")+'</div></section>';
}
function faDbList(n){ if(!ST.fonCfg||!ST.fonCfg.ready) return '<div class="fx-empty">'+esc((ST.fonCfg&&ST.fonCfg.fehlt)||"FinanzOnline ist nicht eingerichtet.")+'</div>';
  if(!FDB){ fdbLoad(); return '<div class="fx-empty">Wird geladen …</div>'; }
  var L=((FDB.databox&&FDB.databox.entries)||[]).slice(0,n||999);
  if(!L.length) return '<div class="fx-empty">Keine neue Post. Das Cockpit schaut täglich in der Databox nach.</div>';
  return '<div class="fx-list">'+L.map(function(e){ var b=/Bescheid/.test(e.art); return '<button type="button" class="fx-row" data-act="fdbopen:'+esc(e.applkey)+'"><span class="fx-ic'+(b?" b":"")+'">'+F.svg(b?"mailOpen":"inbox")+'</span><span class="fx-rt"><b>'+esc(e.betreff||e.anbringen||e.filebez||e.art)+'</b><small>'+esc(e.art)+(e.zrvon?" · "+faDe(e.zrvon)+(e.zrbis?" – "+faDe(e.zrbis):""):"")+'</small></span><span class="fx-rr">'+faDe(e.ts)+(e.status?'':'<em>neu</em>')+'</span></button>'; }).join("")+'</div>'; }
function faArchive(n){ var A=((ST.fon&&ST.fon.archive)||[]).slice(0,n||999); if(!A.length) return '<div class="fx-empty">Noch nichts übermittelt.</div>';
  var lab={eingereicht:["ok","Eingereicht"],"geprüft":["info","Test bestanden"],abgewiesen:["bad","Abgewiesen"],fehler:["bad","Fehler"]};
  return '<div class="fx-list">'+A.map(function(a){ var l=lab[a.status]||["",a.status]; return '<div class="fx-row"><span class="fx-ic '+l[0]+'">'+F.svg(l[0]==="ok"?"check":l[0]==="bad"?"alert":"clock")+'</span><span class="fx-rt"><b>'+esc((a.art==="U30"?"UVA":a.art==="U13"?"ZM":a.art==="U1"?"U1":"Jahreserklärung")+" "+(a.label||a.key||""))+'</b><small title="'+esc(a.msg||"")+'">'+esc(l[1])+(a.paket?" · Paket "+a.paket:"")+(a.msg&&l[0]==="bad"?" · "+String(a.msg).slice(0,90):"")+'</small></span><span class="fx-rr">'+faDe(String(a.at).slice(0,10))+(a.zahllast!=null?'<b class="num">'+eur(a.zahllast)+'</b>':'')+'</span></div>'; }).join("")+'</div>'; }
function faFristen(rows){ var y=String(F.D.year), today=F.D.today, fr=[]; rows.forEach(function(x){ if(!x.done) fr.push([x.due,"UVA "+faShort(x.p),"melden und zahlen"]); });
  fr.push([String(+y+1)+"-06-30","Jahreserklärung "+y,"U1, E1 und E1a über FinanzOnline"]);
  vstFristen().forEach(function(f){ fr.push(f); });
  fr=fr.filter(function(f){ return f[0]>=today; }).sort(function(a,b){ return a[0].localeCompare(b[0]); }).slice(0,4);
  return '<div class="fx-list">'+fr.map(function(f){ var dd=faDays(f[0]); return '<div class="fx-row'+(dd<=2?" soon now":dd<=7?" soon":"")+'"><span class="fx-date"><b>'+f[0].slice(8,10)+'</b><i>'+new Date(f[0]+"T12:00:00").toLocaleDateString("de-AT",{month:"short"})+'</i></span><span class="fx-rt"><b>'+esc(f[1])+'</b><small>'+esc(f[2])+'</small></span><span class="fx-rr"><em class="fx-in">'+(dd===0?"heute":dd===1?"morgen":"in "+dd+" T.")+'</em></span></div>'; }).join("")+'</div>'; }
function faPays(n){ var pays=(ST.data.transactions||[]).filter(function(t){ return /finanzamt|\bFA [ÖO]sterreich|abgabenkonto|\bBMF\b|bundesministerium f(ü|ue)r finanzen/i.test((t.name||"")+" "+(t.purpose||"")); }).sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); }).slice(0,n||999);
  if(!pays.length) return '<div class="fx-empty">Keine Zahlung ans Finanzamt in den Bankumsätzen.</div>';
  return '<div class="fx-list">'+pays.map(function(t){ return '<div class="fx-row"><span class="fx-ic">'+F.svg("bank")+'</span><span class="fx-rt"><b>'+esc(t.name||"Finanzamt")+'</b><small>'+esc(String(t.purpose||"").slice(0,60)||"Überweisung")+'</small></span><span class="fx-rr">'+faDe(t.date)+'<b class="num '+(t.amount<0?"":"ok-t")+'">'+eur(t.amount)+'</b></span></div>'; }).join("")+'</div>'; }
/* ---------- Vorsteuer-Erstattung Ausland (Simon 02.12.2026): Frankreich-Lieferungen über Print.com – TVA ist keine österr. Vorsteuer ----------
   Quelle: Belege der Klasse „fx“ (steuer-calc) je Quartal; Print.com-Belege zählen als FR. Status je „FR-2026-Q4“ in steuer.json (op vst).
   Antrag: FinanzOnline → Vorsteuererstattung (EU-Erstattungsverfahren), Quartal ab 400 €, Jahr/letztes Quartal ab 50 €, Frist 30.09. des Folgejahres. */
var VST_FROM="2026-10-01", VST_TAX=/dgfip|drfip|finances publiques|tr[ée]sor public|non[- ]r[ée]sidents|impots\.gouv/i;
function vstCc(d){ return /print\.?com/i.test(String(d.supplier||""))?"FR":(String(d.supplierCountry||"").toUpperCase()||"??"); }
var VST_C=null;
function vstData(){
  if(!ST||!ST.data) return [];
  var sig=(ST.data.fetchedAt||"")+"|"+JSON.stringify(ST.vst||{})+"|"+F.D.today; if(VST_C&&VST_C.sig===sig) return VST_C.rows;
  var today=F.D.today, out={}, y1=+String(today).slice(0,4);
  for(var y=2026;y<=y1;y++) for(var q=1;q<=4;q++){
    var p={key:y+"-Q"+q,from:y+"-"+String(q*3-2).padStart(2,"0")+"-01",to:y+"-"+String(q*3).padStart(2,"0")+"-"+(q===1||q===4?"31":"30"),label:"Q"+q+" "+y};
    if(p.to<VST_FROM||p.from>today) continue;
    var r; try{ r=S.computeUva(ST.data,ST,p); }catch(e){ continue; }
    ((r.other&&r.other.fx)||[]).forEach(function(x){ var cc=vstCc(x.doc), k=cc+"-"+p.key, o=out[k]=out[k]||{key:k,cc:cc,y:y,q:q,p:p,tax:0,base:0,docs:[]}; o.tax+=x.tax||0; o.base+=x.base||0; o.docs.push(x); });
  }
  var rows=Object.keys(out).sort().map(function(k){ var o=out[k]; o.tax=Math.round(o.tax*100)/100; o.base=Math.round(o.base*100)/100; o.st=(ST.vst||{})[k]||{}; o.deadline=(o.y+1)+"-09-30"; o.ended=o.p.to<today; return o; });
  VST_C={sig:sig,rows:rows}; return rows;
}
var VST_LAND={FR:"Frankreich"};
function vstFristen(){
  var today=F.D.today, fr=[], byY={};
  vstData().forEach(function(o){ if(o.st.filed||o.st.paid||!(o.tax>0)) return;
    var b=byY[o.cc+o.y]=byY[o.cc+o.y]||{cc:o.cc,y:o.y,tax:0,dl:o.deadline}; b.tax+=o.tax;
    if(o.ended&&o.tax>=400){ var m=+o.p.to.slice(5,7)+1, yy=+o.p.to.slice(0,4); if(m>12){ m=1; yy++; } var d=yy+"-"+String(m).padStart(2,"0")+"-10"; if(d<today) d=today;
      fr.push([d,"Erstattungsantrag "+(VST_LAND[o.cc]||o.cc)+" "+o.p.label,eur(o.tax)+" ausländische USt – Quartalsantrag in FinanzOnline (ab 400 €)"]); } });
  Object.keys(byY).forEach(function(k){ var b=byY[k]; if(b.tax>=50) fr.push([b.dl,"Vorsteuer-Erstattung "+(VST_LAND[b.cc]||b.cc)+" "+b.y,"letzte Frist · noch offen "+eur(Math.round(b.tax*100)/100)+" – FinanzOnline → Vorsteuererstattung"]); });
  return fr;
}
function vstIn(){ return (ST&&ST.data&&ST.data.transactions||[]).filter(function(t){ return t.amount>0&&String(t.date||"")>=VST_FROM&&VST_TAX.test((t.name||"")+" "+(t.purpose||"")); }); }
function vstSec(){
  var rows=vstData(), ins=vstIn();
  if(F.UI.vstRule===undefined){ F.UI.vstRule=null; F.api("/admin/api/fin/bankrules").then(function(j){ F.UI.vstRule=!!(j&&(j.rules||[]).some(function(r){ return /Vorsteuer-Erstattung Frankreich/.test(r.name||""); })); if(F.current==="finanzamt") F.render(); }).catch(function(){}); }
  var body;
  if(!rows.length) body='<div class="fx-empty">Noch keine ausländische Umsatzsteuer. Sobald Print.com für Frankreich-Lieferungen TVA verrechnet, erscheinen die Beträge hier je Quartal – mit Frist und Antragsliste.</div>';
  else body='<div class="fx-list">'+rows.map(function(o){ var st=o.st, s2=st.paid?"erstattet am "+faDe(st.paid)+(st.paidAmount?" ("+eur(st.paidAmount)+")":""):st.filed?"beantragt am "+faDe(st.filed)+(st.ref?" · "+st.ref:"")+" · Erstattung offen":!o.ended?"Quartal läuft":o.tax>=400?"Quartalsantrag möglich · Frist "+faDe(o.deadline):"kommt in den Jahresantrag (ab 50 €) · Frist "+faDe(o.deadline);
      var k=esc(o.key);
      return '<div class="fx-row'+(!st.filed&&!st.paid&&o.ended&&faDays(o.deadline)<=60?" soon":"")+'"><span class="fx-ic'+(st.paid?" ok":"")+'">'+F.svg(st.paid?"check":st.filed?"clock":"alert")+'</span><span class="fx-rt"><b>'+esc((VST_LAND[o.cc]||o.cc)+" · "+o.p.label)+'</b><small>'+esc(s2)+' · '+o.docs.length+' Beleg'+(o.docs.length===1?"":"e")+'</small>'+
        '<small><button type="button" class="fx-link" data-act="vstcsv:'+k+'">Liste (CSV)</button> · <button type="button" class="fx-link" data-act="stdocs:vst_'+k+'">Belege</button>'+
        (st.paid?' · <button type="button" class="fx-link" data-act="vstset:'+k+':paid:0">zurücksetzen</button>':st.filed?' · <button type="button" class="fx-link" data-act="vstset:'+k+':paid:1">erstattet</button> · <button type="button" class="fx-link" data-act="vstset:'+k+':filed:0">nicht beantragt</button>':o.ended?' · <button type="button" class="fx-link" data-act="vstset:'+k+':filed:1">als beantragt markieren</button>':'')+'</small>'+
        (F.UI.stOpen["vst_"+o.key]?docsList(o.docs,{noSelect:true}):'')+'</span><span class="fx-rr"><b class="num">'+eur(o.tax)+'</b></span></div>'; }).join("")+'</div>';
  if(ins.length) body+='<div class="fx-list">'+ins.map(function(t){ return '<div class="fx-row"><span class="fx-ic ok">'+F.svg("bank")+'</span><span class="fx-rt"><b>Eingang vom französischen Fiskus</b><small>'+esc(String(t.purpose||t.name||"").slice(0,70))+'</small></span><span class="fx-rr">'+faDe(t.date)+'<b class="num ok-t">'+eur(t.amount)+'</b></span></div>'; }).join("")+'</div>';
  if(F.UI.vstRule===false) body+='<div class="fx-empty">Bankregel fehlt: Erstattungen der DGFiP werden dann automatisch zur Prüfung vorgeschlagen (Beleg „Sonstige Erträge“, 0 %, kein Umsatz). <button type="button" class="fx-link" data-act="vstrule">Bankregel anlegen</button></div>';
  return faSec("Vorsteuer-Erstattung Ausland","TVA Frankreich (Print.com) · Antrag über FinanzOnline, Frist 30.09. Folgejahr",body);
}
F.action("vstset",function(arg){ var a=String(arg).split(":"), key=a[0], f=a[1], on=a[2]==="1", patch={};
  if(f==="filed"){ if(on){ var ref=window.prompt("Geschäftszahl/Referenz des Erstattungsantrags (optional):",""); if(ref===null) return; patch.filed=F.D.today; patch.ref=ref; } else patch.filed=false; }
  if(f==="paid"){ if(on){ var o=vstData().find(function(x){ return x.key===key; }), am=window.prompt("Erstatteter Betrag in € (laut Bank):",o?String(o.tax).replace(".",","):""); if(am===null) return; patch.paid=F.D.today; patch.amount=num(am); } else patch.paid=false; }
  VST_C=null; post({op:"vst",key:key,patch:patch},"Erstattung gespeichert"); });
F.action("vstcsv",function(key){ var o=vstData().find(function(x){ return x.key===key; }); if(!o) return;
  var dz=function(n){ return (Math.round((+n||0)*100)/100).toFixed(2).replace(".",","); }, q=function(v){ v=String(v==null?"":v); return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
  var L=[["Lfd. Nr.","Lieferant","UID Lieferant","Rechnungsdatum","Rechnungsnummer / Beschreibung","Bemessungsgrundlage (EUR)","Steuerbetrag (EUR)","Steuersatz","Art der Gegenstände"]];
  o.docs.forEach(function(x,i){ var d=x.doc; L.push([i+1,d.supplier||"",d.supplierUid||"",faDe(d.date),d.nr||d.desc||"",dz(x.base),dz(x.tax),(x.rate||20)+" %","Drucksachen (Waren)"]); });
  L.push(["","","","","Summe",dz(o.base),dz(o.tax),"",""]);
  var csv="﻿"+L.map(function(r){ return r.map(q).join(";"); }).join("\r\n"), b=new Blob([csv],{type:"text/csv;charset=utf-8"}), a=document.createElement("a");
  a.href=URL.createObjectURL(b); a.download="Vorsteuer-Erstattung_"+o.cc+"_"+o.y+"-Q"+o.q+".csv"; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },2000); });
F.action("vstrule",function(){ F.api("/admin/api/fin/bankrules",{body:{op:"save",rule:{name:"Vorsteuer-Erstattung Frankreich (DGFiP)",active:true,cond:{dir:"in",name:"dgfip; drfip; finances publiques; tresor public; trésor public; non residents; non-résidents",purpose:"",min:"",max:"",account:""},act:{type:"beleg",category:"1",rate:0,desc:"Vorsteuer-Erstattung Frankreich",supplier:"DGFiP – Service des impôts des entreprises étrangères"}}}})
  .then(function(j){ if(j&&j.ok){ F.UI.vstRule=true; F.toast("Bankregel angelegt – Erstattungen erscheinen künftig unter „Zur Prüfung“"); F.render(); } else F.toast("Bankregel: "+((j&&j.error)||"Fehler"),true); }); });
/* ---------- Eigener Hauptmenüpunkt „Finanzamt“ (Simon 07.11.2026) ---------- */
var FATABS=[["start","Übersicht"],["uva","Voranmeldung"],["u1","U1 · Jahr"],["jab","Jahreserklärung"],["anlagen","Anlagen"],["prognose","Prognose"],["post","Post & Verlauf"],["details","Steuer-Details"]];
F.UI.faTab=F.UI.faTab||(F.ls&&F.ls("fsc_fa_tab"))||"start";
F.action("fatab",function(k){ F.UI.faTab=k; if(F.ls) F.ls("fsc_fa_tab",k); if(F.current!=="finanzamt"){ F.go("finanzamt"); return; } F._forceRender=true; F.render(); window.scrollTo(0,0); });
function faLegacy(id){ var t=(F.geldTabs||[]).find(function(x){ return x.id===id; }); if(!t) return '<div class="fx-empty">Nicht verfügbar.</div>'; var prev=F.UI.geldTab; F.UI.geldTab=id; try{ return '<div class="fx-legacy">'+t.render()+'</div>'; } finally { F.UI.geldTab=prev; } }
/* gewählten Reiter in der wischbaren Leiste zeigen */
function faTabShow(){ var n=document.querySelector(".fx-tabs"), a=n&&n.querySelector('[aria-current="true"]'); if(a&&n.scrollWidth>n.clientWidth+1) n.scrollLeft=Math.max(0,a.offsetLeft-n.offsetLeft-(n.clientWidth-a.offsetWidth)/2); }
/* Neues Design (03.12.2026): Seitentitel über F.head (Handy-Kopfzeile + „⋯“-Menü aus mobile.js), Reiter als Chips; noHead = eingebettet ohne eigenen Kopf */
function renderFinanzamtView(noHead){
  setTimeout(faTabShow,0);
  if(!ST&&!loading) load();
  var k=F.UI.faTab, fon=ST&&ST.fonCfg||{}, sub=ST&&ST.settings?S.besteuerungTxt(ST,String(F.D.year))+(ST.settings.steuernummer?" · St.-Nr. "+ST.settings.steuernummer:""):"";
  var pill='<span class="fx-pill '+(fon.ready?"ok":"warn")+'"><i></i>FinanzOnline '+(fon.ready?"verbunden":"nicht eingerichtet")+'</span>';
  var top=noHead?'':F.head("Finanzamt",esc(sub||"Umsatzsteuer, Jahreserklärung und Post vom Finanzamt"),pill+(fon.ready?'<button type="button" class="btn" data-act="fdbsync">'+F.svg("refresh")+'Post abrufen</button>':''));
  var head='<div class="fx-mstat">'+pill+'</div>'+
    '<nav class="fx-tabs" aria-label="Finanzamt">'+FATABS.map(function(t){ return '<button type="button" data-act="fatab:'+t[0]+'" aria-current="'+(k===t[0])+'">'+esc(t[1])+(t[0]==="post"&&FDB&&FDB.databox&&FDB.databox.neu?' <em>'+FDB.databox.neu+'</em>':'')+'</button>'; }).join("")+'</nav>';
  var body;
  if(!ST||!ST.data) body=loadingBox();
  else if(k==="start") body=faStart();
  else if(k==="post") body=faSec("Post vom Finanzamt","Databox · die letzten 31 Tage, ältere bleiben hier gespeichert",faDbList(),'<button type="button" class="fx-btn2" data-act="fdbsync">'+F.svg("refresh")+'Abrufen</button><button type="button" class="fx-btn2" data-act="fontest">Verbindung testen</button>')+faSec("Übermittlungen","alle Sendungen an FinanzOnline",faArchive());
  else if(k==="prognose") body='<div class="fx-legacy">'+(F.renderPrognose?F.renderPrognose():"")+'</div>';
  else if(k==="details") body='<div class="fx-legacy">'+renderOverview()+'</div>';
  else body=faLegacy(k);
  return top+'<div class="fx">'+head+body+'</div>';
}
F.view({id:"finanzamt",label:"Finanzamt",short:"Finanzamt",icon:"building",order:31,count:function(){ var n=0; try{ if(ST&&ST.uva) n=faRows().filter(function(x){ return x.st==="due"||x.st==="late"; }).length; if(FDB&&FDB.databox) n+=FDB.databox.neu||0; }catch(e){} return n; },render:renderFinanzamtView,after:function(){ if(!ST&&!loading) load(); if(!FDB&&ST&&ST.fonCfg&&ST.fonCfg.ready) fdbLoad(); }});
/* Sprünge aus dem ganzen Cockpit (UVA, U1, Jahreserklärung …) landen im Finanzamt */
F.action("stgo",function(v){ var p=v.split(":"), k=p[0], x=p.slice(1).join(":"); if(k==="uva"&&x) F.UI.uvaKey=x; if(k==="u1"&&x) F.UI.u1Year=x; if(k==="jab"&&x) F.UI.jabYear=x; F.actions.fatab(["uva","u1","jab","anlagen","prognose"].indexOf(k)>-1?k:"start"); });
F.finanzamtPage=function(){ return renderFinanzamtView(true); };
/* Nach einer Übermittlung: Hinweis auf „Heute“, bis er weggeklickt wird */
if(F.feed) F.feed(function(){ var A=(ST&&ST.fon&&ST.fon.archive)||[], seen=(F.ls&&F.ls("fsc_fon_seen"))||{}; return A.slice(0,3).filter(function(a){ return a.modus==="P"&&!seen[a.at]&&Date.now()-Date.parse(a.at)<14*864e5; }).map(function(a){ var ok=a.status==="eingereicht";
  return {id:"fon-"+a.at,rank:ok?5:1,sev:ok?"ok":"bad",icon:"building",tag:[ok?"ok":"bad","FinanzOnline"],t:(a.art==="U30"?"UVA ":a.art==="U13"?"ZM ":"")+(a.label||"")+(ok?" eingereicht":" abgewiesen"),d:ok?("Paket "+(a.paket||"")+(a.zahllast!=null?" · Zahllast "+F.eur(a.zahllast):"")):String(a.msg||"").slice(0,140),acts:[["Ansehen","fatab:post","primary"],["Gesehen","fonseen:"+a.at]]}; }); });
F.action("fonseen",function(at){ var s2=(F.ls&&F.ls("fsc_fon_seen"))||{}; s2[at]=1; if(F.ls) F.ls("fsc_fon_seen",s2); F.render(); });
/* Finanzamt im neuen Design (03.12.2026): Karten ohne Rahmen mit weichem Schatten, Frist-Karte in Indigo, Reiter als Chips, Fristen farbig hervorgehoben */
F.css('.fx{display:grid;gap:18px;max-width:1240px}.fx-mstat{display:none}.view-finanzamt .head-r{align-items:center}'+
  '.fx-pill{display:inline-flex;align-items:center;gap:7px;padding:6px 12px;border-radius:99px;font-size:12.5px;font-weight:600;background:var(--sunk)}.fx-pill i{width:8px;height:8px;border-radius:50%;background:var(--ink-3)}.fx-pill.ok{background:var(--ok-soft);color:var(--ok)}.fx-pill.ok i{background:var(--ok)}.fx-pill.warn{background:var(--warn-soft);color:var(--warn)}.fx-pill.warn i{background:var(--warn)}'+
  '.fx-btn2{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 14px;border-radius:12px;border:0;box-shadow:0 0 0 1px var(--line);background:var(--panel);color:var(--ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:transform .12s,background .15s}.fx-btn2:hover{background:var(--sunk)}.fx-btn2:active{transform:scale(.97)}.fx-btn2 svg{width:15px;height:15px}'+
  '.fx-tabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:2px 2px 6px}.fx-tabs::-webkit-scrollbar{display:none}'+
  '.fx-tabs button{flex:none;display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 14px;border:0;border-radius:99px;background:var(--panel-solid,var(--panel));box-shadow:var(--card-sh);font:inherit;font-size:14px;font-weight:700;color:var(--ink-2);cursor:pointer;white-space:nowrap;transition:background .15s,color .15s,transform .12s}'+
  '.fx-tabs button:hover{color:var(--ink)}.fx-tabs button:active{transform:scale(.97)}.fx-tabs button[aria-current=true]{background:var(--ink);color:var(--ground);box-shadow:none}'+
  '.fx-tabs em{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 6px;border-radius:99px;font-style:normal;background:var(--bad);color:#fff;font-size:11px;font-weight:800}'+
  '.fx-hero{display:grid;grid-template-columns:1fr auto;gap:20px;align-items:center;padding:22px 24px;border-radius:22px;color:#fff;background:#1d5068;box-shadow:0 10px 28px color-mix(in srgb,#1d5068 30%,transparent)}'+
  '.fx-hero.urgent .fx-kick{display:inline-block;justify-self:start;width:max-content;padding:3px 10px;border-radius:99px;background:#fff;color:var(--bad);opacity:1}'+
  '.fx-hl{display:grid;min-width:0}.fx-kick{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;opacity:.9}.fx-hero h2{margin:6px 0 6px;font-size:19px;font-weight:800}.fx-big{display:block;font-size:40px;font-weight:800;letter-spacing:-1px;line-height:1.1;font-variant-numeric:tabular-nums}.fx-sub{display:block;font-size:13.5px;opacity:.85;margin-top:4px}.fx-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}'+
  '.fx-btn{border:0;border-radius:12px;min-height:42px;padding:0 18px;background:#fff;color:#1d5068;font:inherit;font-size:14px;font-weight:800;cursor:pointer;transition:transform .12s}.fx-btn.ghost{background:rgba(255,255,255,.18);color:#fff}.fx-btn:hover{filter:brightness(.96)}.fx-btn:active{transform:scale(.97)}'+
  '.fx-ring{--p:0;position:relative;width:132px;height:132px;border-radius:50%;display:grid;place-items:center;align-content:center;background:conic-gradient(#fff calc(var(--p)*1%),rgba(255,255,255,.25) 0);text-align:center;isolation:isolate}.fx-ring:before{content:"";position:absolute;inset:9px;border-radius:50%;background:#1d5068;z-index:-1}.fx-ring>*{position:relative}.fx-ring b{font-size:34px;font-weight:800;line-height:1}.fx-ring span{font-size:12px;opacity:.85}.fx-ring i{font-style:normal;font-size:11px;opacity:.75;margin-top:2px}'+
  '.fx-ks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.fx-k{display:grid;gap:4px;text-align:left;border:0;background:var(--panel-solid,var(--panel));border-radius:22px;padding:16px 18px;color:var(--ink);font:inherit;cursor:pointer;box-shadow:var(--card-sh);transition:transform .12s,box-shadow .15s}'+
  '.fx-k[tabindex="-1"]{cursor:default}.fx-k:not([tabindex="-1"]):hover{transform:translateY(-1px);box-shadow:var(--card-sh-hi,var(--card-sh))}.fx-k:not([tabindex="-1"]):active{transform:scale(.97)}'+
  '.fx-k span{font-size:13px;font-weight:600;color:var(--ink-3)}.fx-k b{font-size:28px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.fx-k i{font-style:normal;font-size:12.5px;color:var(--ink-3)}.fx-k.warn{background:var(--warn-soft)}.fx-k.warn span,.fx-k.warn i{color:var(--ink-2)}.fx-k.warn b{color:var(--warn)}.fx-k.ok b{color:var(--ok)}'+
  '.fx-card{background:var(--panel);border:0;border-radius:20px;padding:18px 20px;box-shadow:var(--card-sh);min-width:0}.fx-h{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin:0 0 12px;flex-wrap:wrap}.fx-h h2{margin:0;font-size:17px;font-weight:800;letter-spacing:-.01em}.fx-h span{display:block;font-size:12.5px;color:var(--ink-3);margin-top:2px}.fx-h>div:last-child:not(:first-child){display:flex;gap:6px}'+
  '.fx-link{border:0;background:none;color:var(--glow-ink,var(--glow));font:inherit;font-size:13px;font-weight:700;cursor:pointer}'+
  '.fx-qs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.fx-q{display:grid;gap:5px;text-align:left;border:0;box-shadow:0 0 0 1px var(--line);border-radius:18px;padding:14px;background:var(--panel-solid,var(--panel));color:var(--ink);font:inherit;cursor:pointer;transition:transform .12s,box-shadow .15s}.fx-q:hover{transform:translateY(-1px);box-shadow:0 0 0 1px var(--line-2),var(--card-sh)}.fx-q:active{transform:scale(.97)}.fx-qt{display:flex;justify-content:space-between;align-items:center;gap:6px}.fx-qt b{font-size:14px;font-weight:800}'+
  '.fx-qt em{font-style:normal;font-size:11px;font-weight:700;padding:3px 9px;border-radius:99px;background:var(--sunk);color:var(--ink-2)}.fx-q.paid .fx-qt em{background:var(--ok-soft);color:var(--ok)}.fx-q.filed .fx-qt em{background:var(--warn-soft);color:var(--warn)}.fx-q.run .fx-qt em{background:color-mix(in srgb,var(--glow) 14%,transparent);color:var(--glow)}.fx-q.due .fx-qt em,.fx-q.late .fx-qt em{background:var(--bad);color:#fff}.fx-q.due,.fx-q.late{background:var(--bad-soft);box-shadow:0 0 0 2px var(--bad)}.fx-q.run{box-shadow:0 0 0 1px color-mix(in srgb,var(--glow) 45%,transparent)}'+
  '.fx-qz{font-size:21px;font-weight:800;font-variant-numeric:tabular-nums}.fx-qm{font-size:12px;color:var(--ink-3)}.fx-qd{font-size:11.5px;font-weight:600;color:var(--warn)}'+
  '.fx-g{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px;align-items:start}.fx-g>div{display:grid;gap:16px;min-width:0}'+
  '.fx-list{display:grid;gap:2px}.fx-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 8px;border:0;border-radius:12px;background:none;color:var(--ink);font:inherit;text-align:left;width:100%}button.fx-row{cursor:pointer;transition:background .15s}button.fx-row:hover{background:var(--sunk)}.fx-row.soon{background:var(--warn-soft)}.fx-row.now{background:var(--bad-soft)}'+
  '.fx-ic{display:grid;place-items:center;width:42px;height:42px;border-radius:14px;background:var(--sunk);color:var(--ink-2)}.fx-ic svg{width:19px;height:19px}.fx-ic.b,.fx-ic.info{background:var(--glow-soft);color:var(--glow)}.fx-ic.ok{background:var(--ok-soft);color:var(--ok)}.fx-ic.bad{background:var(--bad-soft);color:var(--bad)}'+
  '.fx-rt{display:grid;min-width:0}.fx-rt b{font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fx-rt small{font-size:12px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fx-rr{display:grid;justify-items:end;font-size:12px;color:var(--ink-3);white-space:nowrap}.fx-rr b{font-size:14px;color:var(--ink)}.fx-rr em{font-style:normal;font-size:10.5px;font-weight:700;color:#fff;background:var(--glow);border-radius:99px;padding:1px 7px;margin-top:2px}'+
  '.fx-date{display:grid;place-items:center;align-content:center;gap:2px;width:44px;height:44px;border-radius:14px;background:var(--sunk);line-height:1}.fx-date b{font-size:17px;font-weight:800}.fx-date i{font-style:normal;font-size:11px;color:var(--ink-3)}'+
  '.fx-row.soon .fx-date{background:var(--warn);color:#fff}.fx-row.now .fx-date{background:var(--bad)}.fx-row.soon .fx-date i{color:inherit;opacity:.9}'+
  '.fx-rr em.fx-in{font-style:normal;font-size:12px;font-weight:700;margin:0;padding:3px 9px;border-radius:99px;background:var(--sunk);color:var(--ink-2)}.fx-row.soon .fx-rr em.fx-in{background:var(--panel-solid,var(--panel));color:var(--warn)}.fx-row.now .fx-rr em.fx-in{color:var(--bad)}'+
  '.fx-empty{padding:14px 8px;color:var(--ink-3);font-size:13px}'+
  /* ältere Steuer-Seiten im gleichen Look */
  '.fx-legacy{display:grid;gap:16px;min-width:0}.fx-legacy .panel{border:0;border-radius:20px;box-shadow:var(--card-sh);overflow:hidden;margin:0}.fx-legacy .panel-h{padding:16px 20px 8px}.fx-legacy .panel-h h2{font-size:17px;font-weight:800}.fx-legacy .panel-b{padding:12px 20px}'+
  '.fx-legacy table{width:100%;border-collapse:collapse}.fx-legacy th{font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-3);text-align:left;padding:10px 12px;border-bottom:1px solid var(--line)}.fx-legacy td{padding:10px 12px;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}.fx-legacy tr:hover td{background:var(--sunk)}.fx-legacy .kpis{gap:12px}.fx-legacy .kpi{border-radius:20px}.fx-legacy .btn{border-radius:12px}.fx-legacy .subnav{margin:0}'+
  '@media(max-width:1000px){.fx-qs{grid-template-columns:repeat(2,minmax(0,1fr))}.fx-g{grid-template-columns:minmax(0,1fr)}}'+
  '@media(max-width:900px){.fx-mstat{display:flex}.fx>.fx-tabs{margin:0 calc(-1*clamp(16px,4vw,44px));padding:2px clamp(16px,4vw,44px) 6px;max-width:none}.fx-tabs button{height:40px}}'+
  '@media (prefers-reduced-motion:reduce){.fx-tabs button,.fx-k,.fx-q,.fx-btn,.fx-btn2,button.fx-row{transition:none}.fx-tabs button:active,.fx-k:hover,.fx-k:active,.fx-q:hover,.fx-q:active,.fx-btn:active,.fx-btn2:active{transform:none}}'+
  '@media(max-width:640px){.fx-hero{grid-template-columns:1fr;padding:20px}.fx-ring{width:96px;height:96px;justify-self:start}.fx-ring b{font-size:26px}.fx-big{font-size:34px}.fx-ks{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 calc(-1*clamp(16px,4vw,44px));padding:2px clamp(16px,4vw,44px) 8px;scroll-padding:clamp(16px,4vw,44px);scrollbar-width:none}.fx-ks::-webkit-scrollbar{display:none}.fx-k{flex:0 0 72%;scroll-snap-align:start}.fx-card{padding:16px}.fx,.fx>*{min-width:0;max-width:100%}.fx>.fx-ks,.fx>.fx-tabs{max-width:none}.fx-legacy{overflow-x:auto}}');
F.css('.fa,.fa>*,.fa-g>div{min-width:0;max-width:100%}.fa .tag{white-space:normal}.fa-ks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 14px}.fa-k{display:grid;gap:2px;text-align:left;border:1px solid var(--line);background:var(--panel);border-radius:18px;padding:14px 16px;color:var(--ink);font:inherit;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.04),0 6px 18px rgba(0,0,0,.05);transition:transform .15s}.fa-k[tabindex="-1"]{cursor:default}.fa-k:hover{transform:translateY(-1px)}.fa-k span{font-size:12.5px;color:var(--ink-2)}.fa-k b{font-size:24px;font-weight:700;letter-spacing:-.02em}.fa-k i{font-style:normal;font-size:12px;color:var(--ink-3)}.fa-k.warn{border-color:var(--warn);background:var(--warn-soft)}.fa-k.ok b{color:var(--ok)}'+
  '.fa-tl{border-radius:18px}.fa-tlb{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:0 16px 16px}.fa-q{display:grid;gap:4px;text-align:left;border:1px solid var(--line);border-radius:14px;padding:12px 14px;background:var(--panel);color:var(--ink);font:inherit;cursor:pointer;position:relative;overflow:hidden}.fa-q:before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--line)}.fa-q.paid:before{background:var(--ok)}.fa-q.filed:before{background:var(--warn)}.fa-q.run:before{background:var(--glow)}.fa-q.late:before,.fa-q.due:before{background:var(--bad)}.fa-q:hover{background:var(--hover,var(--sunk))}'+
  '.fa-qh{display:flex;justify-content:space-between;align-items:center;gap:6px}.fa-qh b{font-size:13px}.fa-qh em{font-style:normal;font-size:11px;font-weight:600;padding:2px 8px;border-radius:99px;background:var(--sunk);color:var(--ink-2)}.fa-q.paid em{background:var(--ok-soft);color:var(--ok)}.fa-q.late em,.fa-q.due em{background:var(--bad-soft,rgba(198,40,40,.1));color:var(--bad)}.fa-q.run em{color:var(--glow)}.fa-qz{font-size:20px;font-weight:700}.fa-qs{font-size:12px;color:var(--ink-3)}.fa-qd{font-size:11.5px;color:var(--warn);font-weight:600}'+
  '.fa-g{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:14px;align-items:start}.fa-g .panel{border-radius:18px}.fa-pl,.fa-fl{display:grid;gap:8px}.fa-p{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center}.fa-pt{display:grid;min-width:0}.fa-pt b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fa-pt small{font-size:12px;color:var(--ink-3)}'+
  '.fa-f{display:grid;grid-template-columns:auto 1fr;gap:12px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:12px}.fa-f.soon{border-color:var(--warn);background:var(--warn-soft)}.fa-fd{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--sunk);line-height:1}.fa-fd b{font-size:17px}.fa-fd i{font-style:normal;font-size:11px;color:var(--ink-3)}'+
  '.k-av{flex:none;display:inline-grid;place-items:center;width:34px;height:34px;border-radius:50%;background:hsl(var(--h) 55% 92%);color:hsl(var(--h) 55% 32%);font-size:12px;font-weight:700}'+
  '@media(max-width:1000px){.fa-ks,.fa-tlb{grid-template-columns:repeat(2,minmax(0,1fr))}.fa-g{grid-template-columns:minmax(0,1fr)}}@media(max-width:560px){.fa-ks{display:flex;overflow-x:auto;scrollbar-width:none;margin:0 -12px 12px;padding:2px 12px 6px}.fa-k{flex:0 0 72%}}');
F.css('.st-chk{display:inline-block;min-width:16px;padding:0 5px;margin-left:4px;border-radius:8px;background:var(--warn);color:var(--ground);font-size:10.5px;line-height:16px;font-weight:700;text-align:center;font-variant-numeric:tabular-nums}.st-chk.done{background:var(--ink-3)}.st-mmb{white-space:normal;min-width:200px}.st-mmb .btn{margin:2px 0}');
F.css('.st-ov{display:grid;gap:16px}.st-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px}.st-tile{margin:0}.st-tile .k{font-size:13px;color:var(--ink-2);font-weight:600;text-wrap:balance}.st-tile .v{font-size:26px;font-weight:650;margin:4px 0 10px;font-variant-numeric:tabular-nums;white-space:nowrap}.st-tile .row-between{padding:4px 0;border-top:1px solid var(--line);flex-wrap:nowrap;align-items:baseline}.st-tile .row-between>span{min-width:0;text-wrap:pretty}.st-tile .row-between>b{flex:none;white-space:nowrap;text-align:right}'+
  '.st-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.st-step{display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;background:var(--sunk);padding:12px;text-align:left;cursor:pointer;font:inherit;color:var(--ink);text-wrap:balance}.st-step .n{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--sunk);font-weight:700;flex:none}.st-step.done .n{background:var(--ok-soft);color:var(--ok)}.st-step:hover{border-color:var(--glow)}'+
  '@media (max-width:1100px){.st-tiles,.st-steps{grid-template-columns:minmax(0,1fr)}}');
F.geldTab({id:"steuer",label:"Steuer-Übersicht",order:29,sub:"Was steht an, was ist bezahlt, was kommt noch",render:renderOverview});
/* ---------- Anlagen & Abschreibungen: Anlagenverzeichnis mit AfA-Plan, Anschaffungen zum Prüfen ---------- */
var RX_NOANL=/waren|material|miete|pacht|leasing|versicherung|lohn|gehalt|honorar|fremdleist|provision|werbung|marketing|software|lizenz|steuer|sozialvers|beitr(ä|ae)ge|kredit|zins|geldtransit|privat|telefon|internet|hosting|reise|benzin|treibstoff|bewirtung|porto|b(ü|ue)robedarf/i;
var RX_ANL=/anlage|ausstattung|ger(ä|ae)te|maschine|fahrzeug|pkw|kfz-kauf|edv|hardware|computer|laptop|kamera|drucker|einrichtung|m(ö|oe)bel/i;
function renderAnlagen(){
  if(!ST||!ST.data) return loadingBox();
  var y=+(F.UI.anlYear||F.D.year), C0=S.C||{gwg:1000}, gwg=C0.gwg||1000, ym=F.D.today.slice(0,7);
  var AM=S.afaByMonth(ST.data,ST,y), MN=["Jän","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"], mx=Math.max.apply(null,[1].concat(Object.keys(AM.months).map(function(k){ return AM.months[k]; })));
  var monthsHtml='<section class="panel"><div class="panel-h"><div><h2>Abschreibung je Monat '+y+'</h2><div class="muted">So verteilt sich die Jahres-Abschreibung auf die Monate – vergangene Monate dunkel, kommende hell.</div></div><div class="row"><button class="btn" data-act="anly:'+(y-1)+'">‹ '+(y-1)+'</button><button class="btn" data-act="anly:'+(y+1)+'">'+(y+1)+' ›</button></div></div>'+
    '<div class="panel-b"><div class="st-mon">'+MN.map(function(n,i){ var k=y+"-"+String(i+1).padStart(2,"0"), v=AM.months[k]||0, fut=k>ym; return '<div class="st-m'+(fut?" fut":"")+'" title="'+n+' '+y+': '+eur(v)+'"><div class="st-mb"><i style="height:'+(v/mx*100)+'%"></i></div><b class="num">'+(v?eur(v).replace(/,\d\d$/,""):"–")+'</b><span>'+n+'</span></div>'; }).join("")+'</div>'+
    '<div class="row-between small" style="margin-top:10px"><span class="muted">bis heute '+eur(Object.keys(AM.months).filter(function(k){ return k<=ym; }).reduce(function(a,k){ return a+AM.months[k]; },0))+' · noch kommend '+eur(Object.keys(AM.months).filter(function(k){ return k>ym; }).reduce(function(a,k){ return a+AM.months[k]; },0))+'</span><b>Summe '+y+': '+eur(AM.total)+'</b></div></div>'+
    '<div class="scroll"><table class="st-plan"><thead><tr><th>Anlage</th>'+MN.map(function(n){ return '<th class="r">'+n+'</th>'; }).join("")+'<th class="r">'+y+'</th></tr></thead><tbody>'+AM.assets.map(function(x){ var c=docCfg(x.doc); var tot=0; return '<tr><td>'+esc(c.label||x.doc.desc||x.doc.supplier||"Anlage")+'</td>'+MN.map(function(n,i){ var v=x.months[y+"-"+String(i+1).padStart(2,"0")]||0; tot+=v; return '<td class="r num small">'+(v?eur(v).replace(/^€\s?/,""):"")+'</td>'; }).join("")+'<td class="r num"><b>'+eur(tot)+'</b></td></tr>'; }).join("")+'</tbody></table></div></section>';
  var vs=(ST.data.vouchers||[]).filter(function(v){ return v.status>=100&&v.cd!=="D"; });
  var assets=vs.map(function(v){ var a=S.assetInfo(v,ST); return a?{v:v,a:a,cur:a.plan.find(function(p){ return p.year===y; })||null,bvEnd:r2(a.plan.filter(function(p){ return p.year<=y; }).reduce(function(b,p){ return b-p.afa-(p.abgang||0); },a.ahk))}:null; }).filter(Boolean)
    .sort(function(a,b){ return String(b.a.start).localeCompare(String(a.a.start)); });
  var active=assets.filter(function(x){ return x.bvEnd>0.004||x.cur; });
  var cand=vs.filter(function(v){ var c=docCfg(v); if(c.asset||c.assetChecked) return false; var n=Math.abs(v.net||0), cs=(v.lines||[]).map(function(l){ return l.cat||""; }).join(" ");
      if(String(v.date||"").slice(0,4)<String(y-1)) return false;                       // ältere Jahre sind abgeschlossen
      if(!(v.lines||[]).some(function(l){ return l.isAsset; })&&RX_NOANL.test(cs)) return false;   // Ware, Miete, Werbung … sind nie Anlagen
      return n>gwg; })   // bis 1.000 € (GWG) ist Anlage oder Sofortaufwand steuerlich gleich – nicht nachfragen
    .sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); }).slice(0,60);
  var afaY=r2(assets.reduce(function(a,x){ return a+(x.cur?x.cur.afa:0); },0)), bvSum=r2(active.reduce(function(a,x){ return a+Math.max(0,x.bvEnd); },0)), buyY=r2(assets.filter(function(x){ return x.a.sy===y; }).reduce(function(a,x){ return a+x.a.ahk; },0));
  var kpi=function(l,v,s){ return '<section class="panel st-tile"><div class="panel-b"><div class="k">'+l+'</div><div class="v num money">'+v+'</div><div class="muted small">'+s+'</div></div></section>'; };
  var open=F.UI.anlOpen||{};
  var rows=active.concat(assets.filter(function(x){ return active.indexOf(x)<0; })).map(function(x){
    var a=x.a, d=x.v, c=docCfg(d), pct=a.ahk?Math.max(0,Math.min(100,100-x.bvEnd/a.ahk*100)):100, done=x.bvEnd<=0.004;
    var plan=open[S.docKey(d)]?'<tr class="sub-row"><td colspan="7"><div class="st-anl-det"><table class="st-plan"><thead><tr><th>Jahr</th><th class="r">Buchwert 1.1.</th><th class="r">Abschreibung</th><th class="r">Buchwert 31.12.</th></tr></thead><tbody>'+a.plan.map(function(p){ return '<tr'+(p.year===y?' class="cur"':'')+'><td>'+p.year+(p.kz==="9134"?' <span class="muted small">degressiv</span>':'')+'</td><td class="r num">'+eur(p.bvStart)+'</td><td class="r num">'+eur(p.afa)+'<div class="sub">'+(function(){ var m=S.afaMonths(a), ks=Object.keys(m).filter(function(k){ return k.slice(0,4)===String(p.year); }); return ks.length?ks.length+" Mon. à "+eur(m[ks[0]]):""; })()+'</div>'+(p.abgang?'<div class="sub">Abgang '+eur(p.abgang)+'</div>':'')+'</td><td class="r num">'+eur(Math.max(0,p.bvStart-p.afa-(p.abgang||0)))+'</td></tr>'; }).join("")+'</tbody></table>'+
      '<div class="st-acfg2"><label class="fl">Nutzungsdauer (Jahre)<input class="f num" type="number" min="1" max="50" data-stap="'+esc(S.docKey(d))+':nd" value="'+a.nd+'"></label>'+
      '<label class="fl">Methode<select class="f" data-stap="'+esc(S.docKey(d))+':method"><option value="">linear</option><option value="deg"'+(c.method==="deg"?" selected":"")+'>degressiv (max. 30 %)</option></select></label>'+
      '<label class="fl">Begünstigung<select class="f" data-stap="'+esc(S.docKey(d))+':benefit"><option value="">keine</option><option value="gfb"'+(c.benefit==="gfb"?" selected":"")+'>Gewinnfreibetrag</option><option value="ifb10"'+(c.benefit==="ifb10"?" selected":"")+'>Investitionsfreibetrag</option><option value="ifb15"'+(c.benefit==="ifb15"?" selected":"")+'>Öko-Investitionsfreibetrag</option></select></label>'+
      '<label class="fl">Anschaffungswert netto (leer = ganzer Beleg)<input class="f num" type="number" step="0.01" data-stap="'+esc(S.docKey(d))+':ahk" value="'+esc(c.ahk||"")+'"></label>'+
      '<label class="fl">Inbetriebnahme / AfA-Beginn<input class="f" type="date" data-stap="'+esc(S.docKey(d))+':start" value="'+esc(c.start||"")+'"></label>'+
      '<label class="fl">Bezeichnung<input class="f" data-stap="'+esc(S.docKey(d))+':label" value="'+esc(c.label||"")+'" placeholder="z. B. MacBook"></label>'+
      '<label class="fl">Verkauft/ausgeschieden am<input class="f" type="date" data-stap="'+esc(S.docKey(d))+':abgang" value="'+esc(c.abgang||"")+'"></label>'+
      '<div class="row wrap small" style="align-self:end;gap:12px"><label class="row"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':pkw"'+(c.pkw?" checked":"")+'> Pkw</label>'+(c.pkw?'<label class="row"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':epkw"'+(c.epkw?" checked":"")+'> Elektro</label>':'')+'<label class="row"><input type="checkbox" data-stapc="'+esc(S.docKey(d))+':used"'+(c.used?" checked":"")+'> gebraucht</label><button class="link" data-act="anlno:'+esc(S.docKey(d))+'">doch keine Anlage (Sofortaufwand)</button></div></div>'+
      (a.pkw&&c.used?'<div class="muted small" style="margin-top:8px">Gebrauchter Pkw: Nutzungsdauer = 8 Jahre minus Zeit seit der Erstzulassung (z. B. 4 Jahre alt → 4 Jahre). Keine Vorsteuer; Privatanteil (Fahrtenbuch) unter Gewinn & Jahreserklärung berücksichtigen.</div>':(a.pkw?'<div class="muted small" style="margin-top:8px">Neuer Pkw: mindestens 8 Jahre Nutzungsdauer, keine Vorsteuer (außer Elektro).</div>':''))+
      (a.note?'<div class="notice" style="margin-top:8px">'+esc(a.note)+'</div>':'')+(a.benefit&&/^ifb/.test(a.benefit)&&!a.ifbOk?'<div class="notice" style="margin-top:8px">Investitionsfreibetrag hier nicht zulässig (Nutzungsdauer unter 4 Jahren, GWG, gebraucht oder Pkw).</div>':'')+'</div></td></tr>':'';
    return '<tr class="st-anl'+(done?" done":"")+'" data-act="anlopen:'+esc(S.docKey(d))+'"><td><b>'+esc(c.label||d.desc||d.supplier||"Anlage")+'</b><div class="sub">'+esc(d.supplier||"")+' · '+deShort(a.start)+(a.gwg?' · GWG':'')+'</div></td><td class="r num">'+eur(a.ahk)+'</td><td>'+a.nd+' J.'+(a.method==="deg"?' deg.':'')+(a.half?'<div class="sub">½ im 1. Jahr</div>':'')+'</td><td class="r num">'+(x.cur?eur(x.cur.afa):'–')+'</td><td class="r num">'+eur(Math.max(0,x.bvEnd))+'</td><td style="width:140px"><div class="st-prog"><i style="width:'+pct+'%"></i></div><div class="sub">'+(done?"abgeschrieben":Math.round(pct)+" % abgeschrieben")+'</div></td><td class="r">'+(open[S.docKey(d)]?"▴":"▾")+'</td></tr>'+plan; }).join("");
  var candRows=cand.map(function(v){ var g=guessNd(v); return '<tr><td>'+deShort(v.date)+'</td><td><b>'+esc(v.supplier||"Beleg")+'</b><div class="sub">'+esc(v.desc||"")+((v.lines||[])[0]&&v.lines[0].cat?' · '+esc(v.lines[0].cat):'')+'</div></td><td class="r num">'+eur(v.net)+'</td><td class="r"><span class="row" style="justify-content:flex-end;gap:6px"><button class="btn primary" data-act="anlyes:'+esc(S.docKey(v))+'|'+g.nd+'|'+(g.pkw?1:0)+'" title="'+esc(g.why)+'">Als Anlage ('+g.nd+' Jahre)</button><button class="btn" data-act="anlnochk:'+esc(S.docKey(v))+'">Sofortaufwand</button></span></td></tr>'; }).join("");
  return '<div class="st-ov">'+
    '<div class="st-tiles">'+kpi("Abschreibung "+y,eur(afaY),"mindert deinen Gewinn "+y)+kpi("Restbuchwert Ende "+y,eur(bvSum),active.length+" Anlage"+(active.length===1?"":"n")+" im Einsatz")+kpi("Angeschafft "+y,eur(buyY),"als Anlage erfasst")+'</div>'+
    (cand.length?'<section class="panel"><div class="panel-h"><div><h2>Zu prüfen: '+cand.length+' größere Anschaffung'+(cand.length===1?"":"en")+'</h2><div class="muted">Über 1.000 € netto (oder typische Anlagen) – Anlage mit Abschreibung über mehrere Jahre oder sofort als Ausgabe?</div></div></div><div class="scroll"><table><tbody>'+candRows+'</tbody></table></div></section>':'')+
    monthsHtml+'<section class="panel"><div class="panel-h"><div><h2>Anlagenverzeichnis</h2><div class="muted">Klick auf eine Zeile zeigt den Abschreibungsplan und die Einstellungen.</div></div></div><div class="scroll"><table class="st-anlt"><thead><tr><th>Anlage</th><th class="r">Anschaffung (netto)</th><th>Dauer</th><th class="r">AfA '+y+'</th><th class="r">Buchwert 31.12.</th><th>Fortschritt</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="7" class="empty">Noch keine Anlagen erfasst.</td></tr>')+'</tbody></table></div></section>'+
    '<section class="panel"><details><summary class="panel-b" style="cursor:pointer"><b>Abschreibung – kurz erklärt</b></summary><div class="panel-b small" style="display:grid;gap:8px">'+
      '<div><b>Wann Anlage?</b> Dinge, die du länger als ein Jahr nutzt und die mehr als 1.000 € netto kosten (Computer, Kamera, Möbel, Fahrzeug …). Sie werden über die Nutzungsdauer verteilt als Ausgabe abgesetzt.</div>'+
      '<div><b>Bis 1.000 € (GWG):</b> sofort im Jahr der Anschaffung voll absetzbar.</div>'+
      '<div><b>Halbjahresregel:</b> Kaufst du im 2. Halbjahr (ab 1. Juli), zählt im ersten Jahr nur die halbe Jahres-Abschreibung.</div>'+
      '<div><b>Typische Nutzungsdauer:</b> Computer/Laptop 3 Jahre, Handy 2–3, Kamera/Technik 3–5, Büromöbel 5–10, Pkw mindestens 8 Jahre.</div>'+
      '<div><b>Degressiv:</b> bis 30 % vom Restwert pro Jahr – mehr Abschreibung am Anfang. Nicht für gebrauchte Güter und Pkw (außer Elektro).</div>'+
      '<div><b>Verkauf/Ausscheiden:</b> Datum eintragen – der Restbuchwert wird dann als Ausgabe (Abgang) berücksichtigt.</div></div></details></section></div>';
}
F.action("anly",function(y){ F.UI.anlYear=+y; F.render(); });
F.action("anlopen",function(id){ F.UI.anlOpen=F.UI.anlOpen||{}; F.UI.anlOpen[id]=!F.UI.anlOpen[id]; F.render(); });
F.action("anlyes",function(v){ var p=v.split("|"), id=p[0], nd=+p[1]||5, pkw=p[2]==="1"; F.UI.anlOpen=F.UI.anlOpen||{}; F.UI.anlOpen[id]=true; post({op:"doc",id:id,patch:{asset:true,nd:nd,pkw:pkw,assetChecked:true}},"Als Anlage erfasst ("+nd+" Jahre) – Plan unten im Verzeichnis"); });
/* Vorschlag Nutzungsdauer nach Art (AfA-Praxis Österreich): Pkw mind. 8, Möbel 10, EDV 3, sonst 5 Jahre */
function guessNd(v){ var t=((v.lines||[]).map(function(l){ return l.cat||""; }).join(" ")+" "+(v.supplier||"")+" "+(v.desc||"")).toLowerCase();
  if(/automobil|kfz|pkw|fahrzeug|auto|kaufvertrag/.test(t)) return {nd:8,pkw:/automobil|pkw|auto/.test(t),why:"Fahrzeug: Pkw mindestens 8 Jahre"};
  if(/m(ö|oe)bel|einricht|inhofer|ikea|b(ü|ue)rostuhl/.test(t)) return {nd:10,why:"Möbel/Einrichtung: üblich 10 Jahre"};
  if(/computer|laptop|notebook|macbook|apple|hardware|edv|server|monitor|ico innovative/.test(t)) return {nd:3,why:"EDV/Computer: üblich 3 Jahre"};
  if(/handy|smartphone|iphone/.test(t)) return {nd:3,why:"Handy: 2–3 Jahre"};
  return {nd:5,why:"Technik/Ausstattung: üblich 5 Jahre"}; }
F.action("anlnochk",function(id){ post({op:"doc",id:id,patch:{asset:false,assetChecked:true}},"Bleibt Sofortaufwand"); });
F.action("anlno",function(id){ post({op:"doc",id:id,patch:{asset:false,assetChecked:true}},"Wieder Sofortaufwand"); });
F.geldTab({id:"anlagen",label:"Anlagen & Abschreibungen",order:42,sub:"Anlagenverzeichnis mit Abschreibungsplan nach österreichischem Recht",render:renderAnlagen});
F.css('.st-mon{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px}.st-m{display:grid;gap:3px;justify-items:center;font-size:11px}.st-mb{height:90px;width:100%;max-width:34px;background:var(--sunk);border-radius:5px;display:flex;align-items:flex-end;overflow:hidden}.st-mb i{display:block;width:100%;background:var(--warn)}.st-m.fut .st-mb i{opacity:.4}.st-m b{font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}.st-m span{color:var(--ink-3)}'+
  '.st-more-h{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;width:100%;border:0;background:none;text-align:left;cursor:pointer;font:inherit;color:var(--ink)}.st-more-h b{display:inline-flex;align-items:center;gap:6px}.st-more-h b svg{width:16px;height:16px;flex:none}.st-more-h:hover b{color:var(--glow)}'+
  '.st-anl{cursor:pointer}.st-anl:hover td{background:var(--hover,var(--sunk))}.st-anl.done{opacity:.6}.st-prog{height:6px;border-radius:3px;background:var(--sunk);overflow:hidden}.st-prog i{display:block;height:100%;background:var(--ok)}'+
  '.st-anl-det{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:18px;padding:6px 4px}.st-plan{width:100%}.st-plan td,.st-plan th{padding:5px 8px}.st-plan tr.cur td{background:var(--glow-soft);font-weight:600}'+
  '.st-acfg2{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start}@media (max-width:1100px){.st-anl-det,.st-acfg2{grid-template-columns:minmax(0,1fr)}}');
F.geldTab({id:"uva",label:"Umsatzsteuer-Voranmeldung (UVA)",order:30,sub:"Umsatzsteuervoranmeldung (U30) und ZM – berechnen, prüfen und direkt an FinanzOnline übermitteln",render:renderUva});
/* ---------- U1: Umsatzsteuer-Jahreserklärung (eigener Tab) ---------- */
function renderU1(){
  if(!ST||!ST.data) return loadingBox();
  var cy=+F.D.today.slice(0,4), ys=[cy,cy-1,cy-2].map(String), prev=String(cy-1), prevOpen=!((((ST.u1||{})[prev])||{}).doneAt||(((ST.jab||{})[prev])||{}).doneAt), y=F.UI.u1Year||(F.D.today<=cy+"-06-30"&&prevOpen?prev:String(cy));
  if(ys.indexOf(y)<0) ys.push(y); F.UI.u1Year=y;
  var u=S.computeU1(ST.data,ST,y), r=u.r, done=(ST.u1||{})[y], jd=(ST.jab||{})[y], running=+y>=cy, cfg=ST.fonCfg||{}, schema=(cfg.jahrSchema||["2025"]).indexOf(y)>-1, today=F.D.today;
  var exp=ST.settings.zeitraum==="monat"?12:4, dn=u.perioden.length, arch=((ST.fon&&ST.fon.archive)||[]).map(function(a,i){ a._i=i; return a; }).filter(function(a){ return (a.art==="U1"||a.art==="JAHR_ERKL")&&a.key===y; });
  var chips=ys.sort().map(function(x){ return '<button class="chip pchip '+(((ST.u1||{})[x]||{}).doneAt||((ST.jab||{})[x]||{}).doneAt?"ok":(+x<cy&&today>(+x+1)+"-06-30"?"bad":"grey"))+'" data-act="u1y:'+x+'" aria-pressed="'+(x===y)+'">'+x+'</button>'; }).join("");
  return '<section class="panel"><div class="panel-h"><div><h2>Umsatzsteuererklärung (U1) '+esc(y)+'</h2><div class="muted">Kalenderjahr '+esc(y)+' · '+esc(S.besteuerungTxt(ST,y))+' · '+(istAt(y+"-12-31")?'alle Zahlungen des Jahres':'alle Umsätze nach Leistungszeitpunkt')+', nicht nur die Summe der UVAs</div></div><div class="chips">'+chips+'</div></div>'+
    '<div class="panel-b uva-top"><div><div class="k">'+(u.zahllast>=0?"Jahres-Zahllast":"Jahres-Gutschrift")+' (KZ 095)</div><div class="v num money">'+eur(Math.abs(u.zahllast))+'</div><div class="s">− entrichtete Vorauszahlungen '+eur(u.voraus)+' ('+dn+' von '+exp+' UVAs erledigt)</div></div>'+
      '<div><div class="k">'+(u.rest>=0?"Restschuld":"Gutschrift")+'</div><div class="v num money">'+eur(Math.abs(u.rest))+'</div><div class="s">'+(running?'vorläufig – Jahr läuft noch':'fällig mit dem Bescheid')+'</div></div>'+
      '<div><div class="k">Frist</div><div class="v num">'+de(u.frist.fon)+'</div><div class="s">FinanzOnline (Papier bis '+de(u.frist.papier)+')</div></div></div>'+
    '<div class="panel-b"><span class="tag '+(u.pflicht?"warn":"ok")+'">'+(u.pflicht?"abgabepflichtig":"keine Pflicht")+'</span> <span class="small">'+esc(u.pflichtWhy)+' Die U1 umfasst das ganze Jahr; Abweichungen zu den UVAs (z. B. später gebuchte Belege, Korrekturen) werden hier ausgeglichen.</span>'+(done&&done.doneAt?' <span class="tag ok">Eingereicht am '+de(done.doneAt)+(done.fon?' (Paket '+done.fon.paket+')':'')+'</span>':(jd&&jd.doneAt?' <span class="tag ok">mit der Jahreserklärung erledigt</span>':''))+'</div>'+
    (r.review.length?'<div class="notice" style="margin:0 18px 14px"><span><b>'+r.review.length+' Beleg'+(r.review.length===1?"":"e")+'</b> des Jahres '+(r.review.length===1?"ist":"sind")+' nicht eingeordnet und fehl'+(r.review.length===1?"t":"en")+' in den Kennzahlen – bitte in der UVA des jeweiligen Zeitraums einordnen.</span></div>':'')+
    kzTable(r,F.UI.stOpen.u1all,"U1")+'<div class="panel-b"><button class="link" data-act="stdocs:u1all">'+(F.UI.stOpen.u1all?"Nur befüllte Kennzahlen":"Alle Kennzahlen des Formulars zeigen")+'</button></div></section>'+
    '<section class="panel"><div class="panel-h"><h2>Abgleich mit den UVAs '+esc(y)+'</h2><span class="muted">gemeldet (als erledigt markiert/eingereicht) vs. heute berechnet</span></div>'+
    (dn?'<div class="scroll"><table><thead><tr><th>Zeitraum</th><th class="r">gemeldet</th><th class="r">heute</th><th class="r">Abweichung</th></tr></thead><tbody>'+u.perioden.map(function(x){ return '<tr><td>'+esc(x.key)+(x.fon?' <span class="tag ok">FinanzOnline</span>':'')+'</td><td class="r">'+money(x.gemeldet)+'</td><td class="r">'+(x.jetzt==null?'':money(x.jetzt))+'</td><td class="r">'+(x.diff?'<b class="'+(Math.abs(x.diff)>1?"bad-t":"")+'">'+eur(x.diff)+'</b>':'<span class="muted">–</span>')+'</td></tr>'; }).join("")+
      '<tr class="grp"><td>Summe Vorauszahlungen</td><td class="r">'+money(u.voraus)+'</td><td class="r"></td><td class="r">'+(u.diffSum?eur(u.diffSum):'')+'</td></tr></tbody></table></div>':'<div class="panel-b muted">Noch keine UVA für '+esc(y)+' als erledigt markiert.</div>')+
    (dn<exp&&!running?'<div class="panel-b muted small">'+(exp-dn)+' UVA-Zeiträume sind nicht als erledigt markiert – deren Vorauszahlungen fehlen oben. Die Restschuld ist dann zu hoch.</div>':'')+'</section>'+
    '<section class="panel"><div class="panel-b row wrap">'+((ST.data.creditNotes||[]).some(function(c){ var x=docCfg(c); return c.status>=200&&String(c.date||"").slice(0,4)===y&&!(x.kz==="ignore"||x.ignore); })?'<button class="btn" data-act="cnignall:'+esc(y)+'">Alle Gutschriften '+esc(y)+' ignorieren</button><span class="muted small">Gutschriften '+esc(y)+' wirken derzeit auf die U1 (Details im UVA-Tab).</span>':'<span class="muted small">Keine wirksamen Gutschriften '+esc(y)+'.</span>')+'</div></section>'+
    '<section class="panel"><div class="panel-h"><h2>FinanzOnline – U1 '+esc(y)+'</h2><span class="muted">eigenständig (Anbringen JAHR_ERKL mit nur der U1) oder zusammen mit E1/E1a unter „Jahreserklärung“</span></div>'+
    (!schema?'<div class="notice" style="margin:0 18px 14px"><span><b>Übermittlung ab Veröffentlichung des BMF-Schemas '+esc(y)+'</b> (üblicherweise Ende des Jahres) – bis dahin Kennzahlen-Export.</span></div>':'')+
    '<div class="panel-b row wrap"><button class="btn" data-act="u1copy:'+esc(y)+'">Kennzahlen kopieren</button><button class="btn" data-act="fonxml:U1">XML ansehen</button><button class="btn" data-act="fonsend:U1:T"'+(cfg.ready&&!running&&schema?'':' disabled')+'>Prüfen (Test)</button><button class="btn glow" data-act="fonsend:U1:P"'+(cfg.ready&&!running&&schema?'':' disabled')+'>Abgeben</button>'+
      (running?'<span class="muted small">erst nach Jahresende</span>':'')+(!cfg.ready?'<span class="muted small">'+esc(cfg.fehlt||"")+'</span>':'')+
      (done&&done.doneAt?'<button class="btn" data-act="u1undo:'+esc(y)+'">Zurücksetzen</button>':'<button class="btn" data-act="u1done:'+esc(y)+'"'+(running?' disabled':'')+'>Als erledigt markieren</button>')+'</div>'+
    (arch.length?'<div class="panel-b"><table><tbody>'+arch.map(function(a){ return '<tr><td class="nowrap">'+de(a.at)+'</td><td>'+esc(ART_TXT[a.art]||a.art)+' · '+(a.modus==="P"?"Abgabe":"Prüfung")+' · Paket '+a.paket+'</td><td><span class="tag '+(a.rc===0?"ok":"bad")+'">'+esc(a.status)+'</span> <span class="muted small">'+esc(a.msg||"")+'</span></td><td><a class="link" href="/admin/api/fon/archiv?i='+a._i+'">XML</a></td></tr>'; }).join("")+'</tbody></table></div>':'')+
    '<div class="panel-b muted small">Wird die U1 hier eingereicht, schickt die „Jahreserklärung“ danach nur noch E1 und E1a. Der Datenstrom folgt dem BMF-Schema „Jahreserklärungen“ (geprüft: '+esc((cfg.jahrSchema||["2025"]).join(", "))+').</div></section>';
}
F.action("u1y",function(y){ F.UI.u1Year=y; F.render(); });
F.action("u1open",function(y){ F.UI.geldTab="u1"; F.UI.u1Year=y; F.go("geld"); });
F.action("u1done",function(y){ var u=S.computeU1(ST.data,ST,y); F.confirm("U1 "+y+" als erledigt markieren?","Erledigt",function(){ post({op:"done",kind:"u1",key:y,summary:{zahllast:u.zahllast,voraus:u.voraus,rest:u.rest,kz:u.kz}},"U1 als erledigt gespeichert"); }); });
F.action("u1undo",function(y){ post({op:"undone",kind:"u1",key:y},"Zurückgesetzt"); });
F.action("u1copy",function(y){ var u=S.computeU1(ST.data,ST,y), f=function(n){ return (Math.round(n*100)/100).toFixed(2).replace(".",","); }, L=["U1 "+y];
  Object.keys(u.kz).sort().forEach(function(k){ L.push("KZ "+k+"\t"+f(u.kz[k])); }); L.push("KZ 095 Zahllast/Gutschrift\t"+f(u.zahllast)); L.push("Entrichtete Vorauszahlungen\t"+f(u.voraus)); L.push((u.rest>=0?"Restschuld":"Gutschrift")+"\t"+f(Math.abs(u.rest)));
  var txt=L.join("\n"); try{ navigator.clipboard.writeText(txt).catch(function(){}); }catch(e){}
  F.modal('<div class="row-between"><h2 style="font-size:19px">U1 '+esc(y)+' – Kennzahlen</h2>'+F.btnClose()+'</div><p class="muted small">In die Zwischenablage kopiert – für FinanzOnline (Formular U1).</p><pre class="xmlpre">'+esc(txt)+'</pre>',"wide"); });
F.geldTab({id:"u1",label:"Umsatzsteuer-Jahreserklärung (U1)",order:35,sub:"Umsatzsteuer-Jahreserklärung: Jahreswerte, Abgleich mit den UVAs, Restschuld und Abgabe",render:renderU1});
F.geldTab({id:"jab",label:"Gewinn & Jahreserklärung",order:40,sub:"Jahresabschluss: Einnahmen-Ausgaben-Rechnung (E1a), Umsatzsteuererklärung (U1) und Einkommensteuer (E1)",render:renderJab});

/* "Heute": fällige UVA, die noch nicht erledigt ist */
F.feed(function(){
  if(!ST||!ST.data) return [];
  var out=[], today=F.D.today, cy=+today.slice(0,4);
  [cy-1,cy].forEach(function(y){ periodsOf(y,ST.settings.zeitraum).forEach(function(p){ var due=dueOf(p); if((ST.uva[p.key]&&ST.uva[p.key].doneAt)||p.to>=today) return; var days=(Date.parse(due)-Date.parse(today))/864e5; if(days>30||days<-45) return;
    out.push({id:"uva:"+p.key,rank:days<0?2:3,sev:days<0?"bad":"warn",icon:"euro",tag:[days<0?"bad":"warn","UVA"],t:"UVA "+p.label+(days<0?" ist überfällig":" fällig am "+F.de(due)),d:"Kennzahlen prüfen und unter Finanzen → UVA direkt abgeben",acts:[["Öffnen","uvaopen:"+p.key,"primary"]]}); }); });
  // ZM: Abgabe bis Ende des Folgemonats nach dem Meldezeitraum
  [cy-1,cy].forEach(function(y){ periodsOf(y,ST.settings.zeitraum).forEach(function(p){ if(p.to>=today) return; var due=F.ymd(new Date(p.year,p.endMonth+1,0)), days=(Date.parse(due)-Date.parse(today))/864e5; if(days>20||days<-45) return;
    var r=S.computeUva(ST.data,ST,p); if(!r.zm.length) return; var sent=((ST.fon&&ST.fon.archive)||[]).some(function(a){ return a.art==="U13"&&a.key===p.key&&a.modus==="P"&&a.rc===0; }); if(sent) return;
    out.push({id:"zm:"+p.key,rank:days<0?2:3,sev:days<0?"bad":"warn",icon:"euro",tag:[days<0?"bad":"warn","ZM"],t:"Zusammenfassende Meldung "+p.label+(days<0?" ist überfällig":" fällig am "+F.de(due)),d:r.zm.length+" Leistung(en) an EU-Unternehmer",acts:[["Öffnen","uvaopen:"+p.key,"primary"]]}); }); });
  // Jahreserklärung: 30.06. des Folgejahres (FinanzOnline)
  var jy=String(cy-1), jdue=cy+"-06-30", jd=(Date.parse(jdue)-Date.parse(today))/864e5;
  if(!ST.jab[jy]&&jd<=60&&jd>=-90) out.push({id:"jab:"+jy,rank:jd<0?2:4,sev:jd<0?"bad":"warn",icon:"euro",tag:[jd<0?"bad":"warn","JAB"],t:"Jahreserklärung "+jy+(jd<0?" ist überfällig":" fällig am "+F.de(jdue)),d:"E1, E1a und U1 unter Finanzen → JAB",acts:[["Öffnen","jabopenv:"+jy,"primary"]]});
  // U1: 30.06. des Folgejahres (FinanzOnline), sofern weder separat noch mit der Jahreserklärung erledigt
  var ud=(ST.u1||{})[jy], udays=jd;
  if(!(ud&&ud.doneAt)&&!(ST.jab[jy]&&ST.jab[jy].doneAt)&&udays<=75&&udays>=-120) out.push({id:"u1:"+jy,rank:udays<0?2:4,sev:udays<0?"bad":"warn",icon:"euro",tag:[udays<0?"bad":"warn","U1"],t:"Umsatzsteuererklärung (U1) "+jy+(udays<0?" ist überfällig":" fällig am "+F.de(jdue)),d:"Jahreswerte und Restschuld unter Finanzen → U1 (USt-Jahr)",acts:[["Öffnen","u1open:"+jy,"primary"]]});
  // Offene Steuer-Abweichungen im letzten abgeschlossenen Zeitraum
  var lp=periodsOf(cy,ST.settings.zeitraum).concat(periodsOf(cy-1,ST.settings.zeitraum)).filter(function(p){ return p.to<today; }).sort(function(a,b){ return a.to<b.to?1:-1; })[0];
  if(lp&&!(ST.uva[lp.key]&&ST.uva[lp.key].doneAt)){ var rr=S.computeUva(ST.data,ST,lp), mmn=S.mismatches(ST.data,ST,lp.from,lp.to).length; if(rr.review.length||mmn) out.push({id:"stcheck:"+lp.key,rank:4,sev:"warn",icon:"alert",tag:["warn","Steuer"],t:(rr.review.length?rr.review.length+" Beleg(e) nicht eingeordnet":"")+(rr.review.length&&mmn?", ":"")+(mmn?mmn+" Abweichung(en) Steuerregel ↔ Einordnung":""),d:"UVA "+lp.label+" – vor der Abgabe klären",acts:[["Öffnen","uvaopen:"+lp.key,"primary"]]}); }
  return out;
});
F.action("jabopenv",function(y){ F.UI.geldTab="jab"; F.UI.jabYear=y; F.go("geld"); });
F.action("uvaopen",function(k){ F.UI.geldTab="uva"; F.UI.uvaKey=k; F.go("geld"); });
// Daten im Hintergrund laden, damit "Heute" die UVA-Fälligkeit zeigen kann.
// Schwerer Abruf: sofort nur auf Heute/Finanzen/Finanzamt, sonst erst nach 60 s in einer ruhigen Minute (requestIdleCallback) – Simon 16.11.2026
setTimeout(function(){ if(ST||loading) return; var c=F.current; if(c==="heute"||c==="geld"||c==="finanzamt") return load(false);
  setTimeout(function(){ if(ST||loading) return; var go=function(){ if(!ST&&!loading) load(false); }; if(window.requestIdleCallback) requestIdleCallback(go,{timeout:30000}); else go(); },56000); },4000);

F.css(".kzb{display:inline-block;min-width:44px;text-align:center;font-family:var(--f-mono);font-weight:700;font-size:13px;padding:3px 7px;border-radius:7px;background:var(--glow-soft);color:var(--glow-ink)}"+
  "table.kz td{vertical-align:middle}.uva-top{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:center}.uva-top .k{font-size:12px;color:var(--ink-3);text-transform:uppercase;letter-spacing:.06em;font-weight:600}.uva-top .v{font-family:var(--f-display);font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}.uva-top .s{font-size:12.5px;color:var(--ink-2)}.uva-done{display:flex;align-items:center;gap:8px;justify-content:flex-end;flex-wrap:wrap}"+
  ".st-set{gap:14px}.fl.inline{display:flex;align-items:center;gap:8px}.fl.inline .f{width:auto}.pchip.ok{border-color:var(--ok);color:var(--ok)}.pchip.bad{border-color:var(--bad);color:var(--bad)}.pchip.warn{border-color:var(--warn);color:var(--warn)}.pchip[aria-pressed=true]{background:var(--glow-soft);color:var(--glow-ink);border-color:color-mix(in srgb,var(--glow) 45%,transparent)}"+
  "tr.sub-row>td{background:var(--sunk);padding:6px 10px}.st-docs select.f{max-width:260px}.st-man .f{width:auto;min-width:120px}.st-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px 16px}"+
  ".st-kids .f{width:auto;min-width:0}.st-acfg{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;max-width:520px}.st-acfg .f{width:auto}.xmlpre{max-height:55vh;overflow:auto;font-size:12px;background:var(--sunk);padding:10px;border-radius:8px;white-space:pre-wrap;word-break:break-all}"+
  "@media(max-width:900px){.uva-top{grid-template-columns:minmax(0,1fr)}.uva-done{justify-content:flex-start}.st-docs select.f{max-width:150px}}");
/* Zugeklapptes iPhone: Quartale und Prüfpunkte als lesbare Zeilen (statt „Quar-tal“), Tippflächen ab 40 px */
F.css("@media (max-width:900px){.view-finanzamt .pchip{min-height:40px;padding-inline:14px}.fx-legacy .panel-h .row{flex-wrap:wrap}:root .view-finanzamt .fx-legacy .panel>.kpis{margin:0;scroll-padding:0 18px}"+
  ":root .fx-legacy :is(.st-qt,.st-pl){display:block}:root .fx-legacy :is(.st-qt,.st-pl) tbody{display:block}:root .fx-legacy :is(.st-qt,.st-pl) tr{display:grid;gap:6px 12px;align-items:start;padding:12px 16px;border-top:1px solid var(--line)}:root .fx-legacy :is(.st-qt,.st-pl) td{display:block;width:auto;padding:0;border:0}"+
  ":root .fx-legacy .st-qt tr{grid-template-columns:minmax(0,1fr) auto}:root .fx-legacy .st-qt td:nth-child(3){grid-column:2;grid-row:1}:root .fx-legacy .st-qt td:nth-child(2){grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}:root .fx-legacy .st-qt td:nth-child(4){grid-column:1/-1}"+
  ":root .fx-legacy .st-pl tr{grid-template-columns:auto minmax(0,1fr)}:root .fx-legacy .st-pl td:nth-child(3){grid-column:2;text-align:left;white-space:normal}}");
/* Aufgeklapptes iPhone Duo: alle Reiter in einer Zeile, Kennzahlen nebeneinander */
if(F.duoCss) F.duoCss(":root .uva-top:has(.uva-done){grid-template-columns:repeat(2,minmax(0,1fr))}:root .uva-top .uva-done{grid-column:1/-1;justify-content:flex-start}:root .uva-close{gap:6px}:root .uva-close .btn{padding-inline:10px;font-size:13px}:root .fx-tabs{gap:2px;margin-block:0}:root .fx-tabs button{height:40px;padding:0 8px;gap:4px;font-size:13.5px;letter-spacing:-.02em}html.app-bar:root .fx-tabs button{padding:0 10px}:root .fx-tabs em{margin-left:1px}"+
  ":root .fx-legacy .st-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}:root .fx-legacy .st-tiles .panel{margin:0}:root .fx-legacy .pchip{min-height:40px;padding-inline:14px}:root .fx-legacy td:last-child>.link{white-space:nowrap}");
})();
