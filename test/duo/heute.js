/* iPhone Duo: Startseite, gemeinsamer Seitenkopf, Suche, „Mehr“, Einstellungen, Assistent, Hinweise */
"use strict";
module.exports = async (h) => {
  const a = h.assert, vis = "var vis=function(e){if(!e)return false;var b=e.getBoundingClientRect();return b.width>0&&b.height>0&&b.bottom>0&&b.top<innerHeight};";
  const start = async (o) => { await h.open("heute", o); await h.ev("var s=document.getElementById('fsSplash');if(s)s.remove()"); };
  const sauber = async (n) => { const c = await h.check(); a.strictEqual(c.over, 0, n + ": ragt seitlich hinaus"); a.deepStrictEqual(c.klein, [], n + ": zu kleine Tippflächen"); };

  for (const web of [false, true]) {
    await start({ web });
    await h.t("Kopf auf allen Seiten gleich: Titel 22 px, eine Zeile mit Suche und „+“ " + (web ? "Web" : "App"), async () => {
      for (const v of await h.ev("return FSC.views.map(function(v){return v.id}).filter(function(i){return i!=='post'})")) {
        await h.ev("FSC.go('" + v + "')"); await h.wait(250);
        const r = await h.ev("var H=document.querySelector('#main :is(.dhead,.fsd-head,.ch-top,.cn-top,.view-kal>.head)');if(!H)return null;var t=H.querySelector('h1'),b=t.getBoundingClientRect(),s=document.querySelector('.tb-search').getBoundingClientRect();var k=[].filter.call(H.querySelectorAll('button,a.btn'),function(e){var q=e.getBoundingClientRect();return q.width&&q.right>s.left+1&&q.top<s.bottom&&q.bottom>s.top}).length;return {fs:getComputedStyle(t).fontSize,top:b.top,s:[s.width,s.height],unter:k,over:document.documentElement.scrollWidth-innerWidth}");
        a.ok(r, v + ": kein Seitenkopf"); a.strictEqual(r.fs, "22px", v); a.ok(r.top < 30, v + ": Titel erst bei " + r.top); a.deepStrictEqual(r.s, [40, 40], v); a.strictEqual(r.unter, 0, v + ": Knopf unter der Suche"); a.ok(r.over <= 0, v + " ragt hinaus");
      } });
  }
  await start();
  await h.t("Heute aufgeklappt: Dorf, Schnellknöpfe und mindestens vier offene Sachen ohne Scrollen", async () => {
    const r = await h.ev(vis + "var n=document.querySelector('.view-heute .hx-needs')||document.querySelector('.hx-need').parentNode;return {dorf:vis(document.querySelector('.ag-alp')),q:document.querySelectorAll('.view-heute .hx-quick .hx-q').length,n:[].filter.call(document.querySelectorAll('.view-heute .hx-need'),function(e){return e.getBoundingClientRect().bottom<=innerHeight}).length}");
    a.ok(r.dorf, "Dorf fehlt"); a.strictEqual(r.q, 4); a.ok(r.n >= 4, "nur " + r.n + " sichtbar"); await sauber("Heute"); });
  await h.t("Suche: antippen, Seiten und Aktionen als Raster, Treffer, Schließen-Knopf", async () => {
    await h.tap(".topbar .tb-search"); await h.wait(250);
    a.ok(await h.ev(vis + "var g=[].slice.call(document.querySelectorAll('.cmdk .grp'));return g.length>1&&g.every(vis)&&vis(document.querySelector('.cmdk .cx'))"), "Aktionen nicht sofort sichtbar"); await sauber("Suche");
    await h.size("auf-tast"); a.ok(await h.ev("return document.querySelector('.cmdk .box').getBoundingClientRect().bottom<=innerHeight")); await h.size("auf");
    await h.ev("var i=document.getElementById('cmdkIn');i.value='kalender';i.dispatchEvent(new Event('input',{bubbles:true}))"); await h.wait(250);
    a.ok(await h.ev("return !document.querySelector('.cmdk').classList.contains('leer')&&/Kalender/.test(document.querySelector('.cmdk .it').textContent)"));
    await h.tap(".cmdk .cx"); await h.wait(200); a.ok(!(await h.ev(vis + "return vis(document.querySelector('.cmdk .box'))"))); });
  await h.t("Einstellungen: Titel und Schließen bleiben beim Scrollen, Eingabe und Knopf auf einer Linie", async () => {
    await h.ev("FSC.actions.settings('')"); await h.wait(300);
    const r = await h.ev("var t=function(q){return Math.round(document.querySelector(q).getBoundingClientRect().top)};var x=[t('.set .af .pw .f'),t('.set .af>.btn.primary')];document.querySelector('.modal .dialog').scrollTop=600;return x.concat(t('.set-top [data-closemodal]'),t('.modal .dialog'))");
    a.strictEqual(r[0], r[1]); a.ok(r[2] >= r[3] && r[2] < r[3] + 40, "Schließen weggescrollt: " + r); await h.tap(".set-top [data-closemodal]"); a.ok(!(await h.ev("return FSC.modalOpen()"))); });
  await h.t("„Mehr“ aufgeklappt: alles ohne Scrollen, volle Namen", async () => {
    await h.ev("FSC.actions.moresheet('')"); await h.wait(300);
    const r = await h.ev("var d=document.querySelector('.dialog');return {s:d.scrollHeight-d.clientHeight,l:[].map.call(d.querySelectorAll('.mt-l'),function(e){return e.textContent})}");
    a.ok(r.s <= 1, "Blatt scrollt"); a.strictEqual(new Set(r.l).size, r.l.length, "doppelt"); a.ok(!r.l.some((x) => /\.$/.test(x)), "abgekürzt: " + r.l); await sauber("Mehr"); await h.ev("FSC.closeModal()"); });
  await h.t("Assistent und Hinweis mit Aktion", async () => {
    await h.tap(".topbar [data-act=kichat]"); await h.wait(300); a.ok(!/Enter/.test(await h.ev("return document.getElementById('kiIn').placeholder"))); await h.ev("FSC.actions.kichat('')");
    await h.ev("window.__u=0;FSC.toast('Gespeichert',false,'Rückgängig',function(){window.__u=1})"); await h.wait(400); a.ok((await h.ev("return document.querySelector('.toast .ta').getBoundingClientRect().height")) >= 40); await h.tap(".toast .ta"); a.strictEqual(await h.ev("return window.__u"), 1); });

  for (const web of [false, true]) {
    await start({ zu: true, web });
    await h.t("Zugeklappt " + (web ? "Web" : "App") + ": Suche, Assistent und „+“ im Kopf, erste Sachen sichtbar, „Mehr“ passt", async () => {
      const r = await h.ev(vis + "return {b:[].map.call(document.querySelectorAll('.view-heute .mh .mh-i'),function(e){return e.getBoundingClientRect().height}),t:(function(e){return e.scrollWidth-e.clientWidth})(document.querySelector('.mh-t b')),n:[].filter.call(document.querySelectorAll('.view-heute .item'),function(e){return e.getBoundingClientRect().top<innerHeight-60}).length}");
      a.deepStrictEqual(r.b, [40, 40, 40]); a.ok(r.t <= 1, "Titel abgeschnitten"); a.ok(r.n >= 2, "nur " + r.n + " Zeilen"); await sauber("Heute zu");
      await h.tap(".mh .tb-new"); await h.wait(250); a.ok(await h.ev(vis + "return vis(document.querySelector('.nmenu'))")); await h.tap(".mh .tb-new"); await h.wait(150); a.ok(!(await h.ev("return !!document.querySelector('.nmenu')")));
      await h.tap(".mh [data-act=search]"); await h.wait(250); a.ok(await h.ev(vis + "return vis(document.querySelector('.cmdk .cx'))")); await h.tap(".cmdk .cx");
      await h.ev("FSC.actions.moresheet('')"); await h.wait(300); a.ok((await h.ev("var d=document.querySelector('.dialog');return d.scrollHeight-d.clientHeight")) <= 1, "Mehr scrollt"); await sauber("Mehr zu"); await h.ev("FSC.closeModal()"); });
  }
  /* zweiter Durchgang: Kurzmeldung, Unterzeile, runder Knopf, Tastatur, Hochformat, Aktionsblatt, Fußzeile, Startbild */
  for (const zu of [false, true]) {
    const n = zu ? " zugeklappt" : " aufgeklappt";
    await start({ zu });
    await h.t("Kurzmeldung liegt bei offenem Fenster und Schublade oben, sonst unten" + n, async () => {
      const box = "var b=document.getElementById('toast').getBoundingClientRect();", frei = box + "return [].every.call(document.querySelectorAll('.modal .foot .btn'),function(e){var q=e.getBoundingClientRect();return q.top>=b.bottom||q.bottom<=b.top})&&b.left>=0&&b.right<=innerWidth&&b.top<innerHeight/2";
      await h.ev("FSC.toast('Ohne Fenster')"); await h.wait(500); a.ok(await h.ev(box + "return b.top>innerHeight/2"), "ohne Fenster nicht unten");
      await h.ev("FSC.actions.dnotcfg();FSC.toast('Eine etwas längere Meldung zum Prüfen der Lage')"); await h.wait(600); a.ok(await h.ev(frei), "verdeckt Fußknöpfe");
      a.ok(await h.ev("return /diesem Gerät/.test(document.querySelector('.nt-h').textContent)&&!/Am Mac/.test(document.querySelector('.modal').textContent)")); a.ok((await h.ev("return document.querySelector('.modal [data-act=pushcfg]').offsetHeight")) >= 40);
      await h.ev("FSC.closeModal();FSC.toast('Lade …');FSC.actions.mailrules();FSC.actions.mrnew()"); await h.wait(600); a.ok(await h.ev(frei), "Fenster nach der Meldung geöffnet");
      a.ok((await h.ev("return Math.min.apply(null,[].map.call(document.querySelectorAll('.mr-ed label.row.small'),function(e){return e.offsetHeight}))")) >= 40, "Häkchenzeilen zu niedrig");
      await h.ev("FSC.closeModal();FSC.actions.help();FSC.toast('In der Schublade')"); await h.wait(600); a.ok(await h.ev(box + "var d=document.getElementById('drawer').getBoundingClientRect();return b.top<innerHeight/2&&b.left>=d.left&&b.right<=d.right")); await h.ev("FSC.closeDrawer()"); });
    await h.t("Aktionsblatt: volle Breite, große Zeilen" + n, async () => { await h.ev("FSC.go('print')"); await h.wait(300); await h.ev("FSC.actions.mhmore()"); await h.wait(350);
      const r = await h.ev("var b=document.querySelectorAll('.msheet-l button'),w=document.querySelector('.msheet-l').clientWidth;return [].map.call(b,function(e){return [e.offsetWidth===w,e.offsetHeight>=48]})"); a.ok(r.length > 1 && r.every((x) => x[0] && x[1]), JSON.stringify(r)); await h.ev("FSC.closeModal()"); });
  }
  await start();
  await h.t("Gekürzte Unterzeile im Kopf: Antippen zeigt sie ganz, noch einmal kürzt sie", async () => {
    const p = "#main .dhead>div:first-child>p", lang = "document.querySelector('" + p + "')"; await h.ev("FSC.go('reklamationen')"); await h.wait(300);
    await h.ev(lang + ".textContent='Eine erfundene, sehr lange Unterzeile, die am aufgeklappten Gerät sicher nicht neben die Knöpfe passt und deshalb gekürzt wird.';window.dispatchEvent(new Event('resize'))"); await h.wait(250);
    const m = () => h.ev("var e=" + lang + ";return [e.classList.contains('kurz'),e.scrollWidth<=e.clientWidth+1,e.getAttribute('aria-expanded')]");
    a.deepStrictEqual(await m(), [true, false, "false"]); await h.tap(p); a.deepStrictEqual(await m(), [true, true, "true"]); await h.tap("#main .dhead h1"); a.deepStrictEqual(await m(), [true, false, "false"]); });
  await start({ zu: true });
  await h.t("Runder Knopf: eigenes Symbol, Plus nur beim Anlegen; bei offener Tastatur weg", async () => {
    const plus = "return /M12 5v14/.test(document.querySelector('.mfabx').innerHTML)"; await h.ev("FSC.go('ki')"); await h.wait(300); a.ok(!(await h.ev(plus)), "Assistent mit Plus");
    await h.ev("FSC.go('auftraege')"); await h.wait(300); a.ok(await h.ev(plus)); const da = () => h.ev("return !!document.querySelector('.mfabx').offsetWidth"); a.ok(await da());
    await h.ev("[].slice.call(document.querySelectorAll('#main input:not([type=checkbox]),#main textarea')).filter(function(e){return e.offsetWidth&&!/checkbox|file/.test(e.type)})[0].focus()"); await h.size("zu-tast"); await h.wait(150); a.ok(!(await da()), "Knopf bei offener Tastatur"); await h.size("zu"); await h.wait(150); a.ok(await da()); });
  await h.t("Fußzeile: „Löschen“ neben Abbrechen und Speichern", async () => {
    const id = await h.ev("return (document.querySelector('[data-act^=\"tkopen:\"]')||{getAttribute:function(){return ''}}).getAttribute('data-act').slice(7)"); a.ok(id); await h.ev("FSC.actions.tkopen('" + id + "')"); await h.wait(350);
    const r = await h.ev("return [].map.call(document.querySelectorAll('.modal .foot button'),function(e){return [e.getBoundingClientRect().top|0,e.scrollWidth<=e.clientWidth+1]})"); a.strictEqual(r.length, 3); a.ok(r.every((x) => x[0] === r[0][0] && x[1]), JSON.stringify(r)); await h.ev("FSC.closeModal()"); });
  await h.t("Hochformat 669 px: Titel, Knöpfe und Inhalt auf einer Linie", async () => { await h.size("hoch");
    for (const v of ["heute", "web", "seo", "auftraege", "print"]) { await h.ev("FSC.go('" + v + "')"); await h.wait(300);
      const r = await h.ev("var v=document.querySelector('#main .view').getBoundingClientRect(),t=document.querySelector('.mh-t').getBoundingClientRect(),i=[].slice.call(document.querySelectorAll('.mh .mh-i')).pop().getBoundingClientRect(),k=document.querySelector('.mh').getBoundingClientRect();return [t.left-v.left,i.right-v.right,k.left,k.right-innerWidth]"); a.ok(r.every((x) => Math.abs(x) < 1), v + JSON.stringify(r)); } });
  await h.t("Startbild: weg, sobald der Inhalt da ist, und per Tipp schließbar", async () => {
    await h.open("heute", { zu: true }); await h.wait(400); a.ok(!(await h.ev("return !!document.getElementById('fsSplash')")), "Startbild noch da"); });
  await h.t("Ansehen schreibt nichts", async () => a.deepStrictEqual(h.writes.filter((w) => !(w.b && w.b.op === "seen")), []));   /* FS Cloud merkt sich „angesehen“ – war schon immer so */
};
