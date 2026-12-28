/* Druckshop, Marketing und SEO am iPhone Duo: auf- und zugeklappt, mit Tastatur. Nur Verhalten und Maße, keine Bildvergleiche. */
const X=require("./fix-druck.js");
module.exports=async(h)=>{
  await h.send("Page.addScriptToEvaluateOnNewDocument",{source:X.SEED});
  const act=async(a,ms)=>{ const ok=await h.ev("var a="+JSON.stringify(a)+",e=[].filter.call(document.querySelectorAll('[data-act]'),function(x){return x.getAttribute('data-act')===a})[0];if(e)e.click();return !!e"); h.assert(ok,"Knopf fehlt: "+a); await h.wait(ms||220); };
  const box=(s)=>h.ev("var e=[].filter.call(document.querySelectorAll("+JSON.stringify(s)+"),function(x){return x.getClientRects().length})[0];if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height,r:r.right,b:r.bottom}");
  const heil=async(n,min)=>{ const t=await h.ev("return document.getElementById('main').innerText.trim().length"); h.assert(t>(min||150),n+": Seite ist leer ("+t+")"); const u=await h.ev("return document.documentElement.scrollWidth-innerWidth"); h.assert(u<=1,n+": ragt "+u+" px hinaus"); };
  const gross=async(s,n)=>{ const k=await h.ev("return [].filter.call(document.querySelectorAll("+JSON.stringify(s)+"),function(b){var r=b.getBoundingClientRect();return r.width&&(r.height<39.5||r.width<39.5)}).map(function(b){return b.textContent.trim().slice(0,20)})"); h.assert(!k.length,n+" zu klein: "+k.join(", ")); };
  const FIL=["unpaid","active","late","done","all","review"], WZ=["anfragen","kunden","gutscheine","newsletter","marge","sortiment","pruefung","feedback","ratgeber"];

  await h.open("print",{wait:900});
  await h.t("Druckshop aufgeklappt: Auftragsliste beginnt oben, „Braucht dich“ daneben",async()=>{ await heil("Aufträge",400);
    const l=await box(".pr-list"), n=await box(".pr-needs"); h.assert(l&&l.y<200,"Liste beginnt bei "+(l&&l.y)); h.assert(n&&n.x>=l.r&&n.y<200,"Braucht dich: "+JSON.stringify(n));
    const s=await h.ev("var e=document.querySelector('.pr-ab');return [e.scrollHeight-e.clientHeight,getComputedStyle(e).overflowY]"); h.assert(s[0]<=1&&s[1]==="visible","rechte Spalte scrollt für sich: "+s);
    const p=await h.ev("var e=document.querySelector('#main .head p');return e.textContent+'|'+(e.scrollWidth-e.clientWidth)"); h.assert(/^Bestellt.*\|0$/.test(p),"Unterzeile: "+p); });
  await h.t("Druckshop aufgeklappt: alle Filter antippbar und ganz sichtbar",async()=>{ await gross(".pr-seg2 button","Filter");
    for(const f of FIL){ const b=await box('.pr-seg2 [data-act="prf:'+f+'"]'); h.assert(b&&b.r<=920,f+": Filter abgeschnitten"); await h.tap('.pr-seg2 [data-act="prf:'+f+'"]'); await h.wait(150); await heil(f); const y=await box(".pr-list,.pr-empty"); h.assert(y&&y.y<200,f+": Liste bei "+(y&&y.y)); } });
  await h.t("Auftrag öffnet per Tippen: volle Breite, Hauptknopf und Eckdaten ohne Scrollen",async()=>{ await h.tap('.pr-list [data-act="prord:d2"]'); await h.wait(600); h.assert(await h.ev("return /D-2026-1102/.test(document.body.innerText)"),"Auftrag fehlt");
    const g=await box(".pro-grid"), n=await box(".pro-next"), b=await box(".pro-next .btn.primary"), k=await box(".pro-sh"), e=await box(".pro-side"); h.assert(g&&g.w-n.w<=6&&g.w-e.w<=6,"nicht volle Breite"); h.assert(b&&b.b<300&&k.b<420,"Knopf "+JSON.stringify(b)+" Eckdaten "+JSON.stringify(k)); h.assert(await h.ev("return getComputedStyle(document.querySelector('.pro-side')).overflowY==='visible'"),"Seitenspalte scrollt für sich"); const u=await h.ev("return document.documentElement.scrollWidth-innerWidth"); h.assert(u<=1,"ragt hinaus"); await h.ev("FSC.closeDrawer&&FSC.closeDrawer();FSC.closeModal&&FSC.closeModal()"); await h.wait(250); });
  const werkzeuge=async()=>{ for(const w of WZ){ await h.ev("FSC.actions.prf("+JSON.stringify(w)+")"); await h.wait(230); await heil(w,80); } await h.ev("FSC.actions.prf('review')"); await h.wait(200); };
  await h.t("Werkzeuge aufgeklappt: jede Seite hat Inhalt, nichts ragt hinaus",werkzeuge);
  await h.t("Studio: Kopf einzeilig, Seite per Antippen statt Ziehen löschbar (mit Rückfrage)",async()=>{ await h.ev("FSC.actions.prord('d1')"); await h.wait(500); await h.ev("FSC.actions.prstudio('d1|0')"); await h.wait(700);
    const k=await box(".stu-top"); h.assert(k&&k.h<=70,"Kopf "+(k&&k.h)+" px hoch"); await gross(".stu-top button,.stu-top a","Studio-Knopf");
    await h.tap(".stu-ph[data-sdpgsrc]"); await h.wait(200); const m=await h.ev("var e=[].filter.call(document.querySelectorAll('.mctx button'),function(x){return x.getClientRects().length})[0];return e?e.textContent:''"); h.assert(/löschen/.test(m),"Menü fehlt"); h.assert(!h.writes.length,"hat schon geschrieben"); await h.wait(300);
    for(let i=h.errors.length-1;i>=0;i--) if(/pdf\.js|Unexpected token ':'/.test(h.errors[i])) h.errors.splice(i,1); });   /* pdf.js und Druckbausteine liefert der Testserver nicht aus */

  await h.open("mkt",{wait:800});
  await h.t("Marketing aufgeklappt: Braucht dich, Kennzahlen und Woche auf einer Seite",async()=>{ await heil("Planer",400); const k=await box(".mp-kpis"), c=await box(".mp-cal"); h.assert(k&&k.h<=90,"Kennzahlen "+(k&&k.h)+" px"); h.assert(c&&c.y<=520,"Woche beginnt bei "+(c&&c.y)); });
  const reiter=async()=>{ for(const t of ["posteingang","gewinnspiel","kanaele","marken","planer"]){ await act("mktab:"+t,320); await heil(t); const b=await box('.mk-tabs [aria-current="true"]'), W=await h.ev("return innerWidth"); h.assert(b&&b.x>=0&&b.r<=W+1,t+": Reiter nicht im Blick"); h.assert(b.h>=38,t+": Reiter "+b.h+" px hoch"); } };
  await h.t("Marketing aufgeklappt: alle Reiter",reiter);
  await h.t("Posteingang: Antwortfeld und Senden stehen über der Tastatur",async()=>{ await act("mktab:posteingang",300); await h.tap('.mi-row:not(.unread)'); await h.wait(400); await h.size("auf-tast"); await h.wait(350); const s=await box("#miRoot .mi-send"), t=await box("#miRoot textarea[data-mirep]"); h.assert(s&&s.b<=400&&t&&t.y>=50,"Senden "+JSON.stringify(s)); h.assert(s.h>=40,"Senden "+s.h+" px"); await h.size("auf"); await h.wait(300); const m=await box("#miRoot .mi-meta"); h.assert(m,"Filterzeile kommt nicht zurück"); });
  await h.t("Beitrag bearbeiten: Speichern bleibt über der Tastatur",async()=>{ await act("mktab:planer",300); await act("mped:q1",350); await h.size("auf-tast"); await h.wait(250); const b=await box('.dialog button[type="submit"]'); h.assert(b&&b.b<=400&&b.h>=40,JSON.stringify(b)); await h.ev("FSC.closeModal()"); await h.size("auf"); await h.wait(250); });

  await h.open("seo",{wait:800});
  const seo=async()=>{ for(const t of ["seiten","gsc","speed","gbp","ueb"]){ await act("seotab:"+t,280); await heil(t); const b=await box('.seo-tabs [aria-current="true"]'), W=await h.ev("return innerWidth"); h.assert(b&&b.x>=0&&b.r<=W+1&&b.h>=39.5,t+": Reiter "+JSON.stringify(b)); } };
  await h.t("SEO aufgeklappt: Websites ohne Scrollen, alle Reiter sichtbar",async()=>{ const l=await box(".seo-list"); h.assert(l&&l.y<240,"Liste bei "+(l&&l.y)); const n=await h.ev("var n=document.querySelector('.seo-tabs');return n.scrollWidth-n.clientWidth"); h.assert(n<=1,"Reiter laufen "+n+" px über"); await seo(); });
  await h.t("SEO: KI-Vorschlag je Seite ohne seitliches Schieben",async()=>{ await act("seotab:seiten",250); const b=await box('.seo-pgt [data-act^="seosug:"]'), p=await box("#seoMain"); h.assert(b&&b.r<=p.r&&b.h>=40,JSON.stringify(b)); });

  await h.open("print",{zu:true,wait:800});
  await h.t("Druckshop zugeklappt: Filter springt zur Liste",async()=>{ await heil("Aufträge",400); await act("prf:active",250); const l=await box(".pr-list"); h.assert(l&&l.y>0&&l.y<300,"Liste bei "+(l&&l.y)); const f=await box(".pr-seg2"); h.assert(f&&f.y>=64,"Filter unter der Kopfzeile: "+(f&&f.y)); await gross(".pr-seg2 button","Filter"); });
  await h.t("Werkzeuge zugeklappt: jede Seite hat Inhalt, nichts ragt hinaus",werkzeuge);
  await h.open("mkt",{zu:true,wait:800}); await h.t("Marketing zugeklappt: alle Reiter",reiter);
  for(const web of [true,false]) await h.t("Posteingang zugeklappt"+(web?" als Web-App":"")+": Senden frei, Marke lesbar, auch mit Tastatur",async()=>{ await h.open("mkt",{zu:true,web,wait:800}); await act("mktab:posteingang",300); await h.ev("document.querySelector('.mi-row:not(.unread)').click()"); await h.wait(400);
    const frei=()=>h.ev("var b=document.querySelector('#miRoot .mi-send'),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-4))"); h.assert(await frei(),"Senden verdeckt");
    const m=await h.ev("var s=document.querySelector('#miRoot .mi-tw>span'),x=[].filter.call(s.querySelectorAll('.mi-bn'),function(e){return e.offsetWidth}).pop();return x?[x.textContent,x.scrollWidth-x.clientWidth,s.scrollWidth-s.clientWidth]:null"); h.assert(m&&m[0]&&m[1]<=1&&m[2]<=1,"Marke: "+JSON.stringify(m));
    await h.ev("document.querySelector('#miRoot textarea[data-mirep]').focus()"); await h.size("zu-tast"); await h.wait(350); h.assert(await frei(),"Senden mit Tastatur verdeckt"); await h.size("zu"); await act("miback",400); h.assert(!web||await box(".tabbar"),"Menüleiste kommt nicht zurück"); });
  await h.open("print",{zu:true,wait:800}); await h.t("Marge zugeklappt: Werte überlappen nicht",async()=>{ await h.ev("FSC.actions.prf('marge')"); await h.wait(400); const k=await h.ev("return [].filter.call(document.querySelectorAll('.mg-t td'),function(e){return e.scrollWidth>e.clientWidth+1}).map(function(e){return e.textContent})"); h.assert(!k.length,k.join(", ")); await h.ev("FSC.actions.prf('review')"); });
  await h.open("print",{wait:800}); await h.t("Druckshop: Zuklappen macht aus der Tabelle Karten, Eingaben bleiben",async()=>{ await h.ev("FSC.actions.prf('marge')"); await h.wait(400); await h.size("zu"); await h.wait(300); h.assert(await h.ev("return !!document.querySelector('.mg-t.mcards')"),"Marge bleibt Tabelle"); await h.size("auf"); await h.wait(200);
    await h.ev("FSC.actions.prf('gutscheine')"); await h.wait(300); await h.ev("document.getElementById('prVoC').value='PROBE77'"); await h.size("zu"); await h.wait(300); h.assert.strictEqual(await h.ev("return document.getElementById('prVoC').value"),"PROBE77"); await h.ev("FSC.actions.prf('review')"); });
  await h.open("seo",{zu:true,wait:800}); await h.t("SEO zugeklappt: alle Reiter",seo);
  await h.t("Druckshop, Marketing, SEO: Ansehen speichert nichts",()=>{ h.assert(!h.writes.length,JSON.stringify(h.writes).slice(0,300));
    h.assert(!h.errors.length,h.errors.join("|").slice(0,300)); });
  await h.t("Werkzeugseite aufgeklappt: Zurück-Knopf und Titel verdecken nichts", async () => {
    await h.open("print"); await h.ev("FSC.actions.prf('gutscheine')"); await h.wait(500);
    h.assert.deepStrictEqual(await h.ev("var r=document.querySelector('.pr-back').getBoundingClientRect();return [].slice.call(document.querySelectorAll('.pr-top>*')).filter(function(e){var b=e.getBoundingClientRect();return b.width&&b.left<r.right&&b.top<r.bottom&&b.bottom>r.top}).map(function(e){return e.className})"), []);
  });
};
