/* Prüfungen iPhone Duo: Plattformen, kochdu-, Blitzdings- und Kantineur-Verwaltung, Websites, Verbindungen, Rechtliches.
   Verhalten und Maße, keine Pixelvergleiche. Daten: fix-plat.js (erfunden). */
"use strict";
const FX = require("./fix-plat.js");
const K = ["k-start", "k-rest", "k-laeden", "k-abr", "k-glob", "k-mail", "k-codes", "k-fbglob", "k-gebiet", "k-serien", "k-nutzer", "k-game", "k-news", "k-druck"];
const B = ["b-ueber", "b-best", "b-karte", "b-extras", "b-menus", "b-lokal", "b-zonen", "b-umsatz", "b-zahl", "b-rabatte", "b-feedback", "b-team", "b-einst"];
const Z = ["start", "buchungen", "kalender", "verf", "pakete", "gutscheine", "spiel", "newsletter", "galerie", "nutzer", "statistik"];
/* reine Abfragen laufen bei Kantineur und Blitzdings über POST – alles andere wäre ein Schreibvorgang */
const liest = (w) => (w.p === "/admin/api/kantineur-admin" && /^(uebersicht|system|protokoll)$/.test(w.b.aktion)) || (w.p === "/admin/api/blitzdings/admin" && JSON.stringify(w.b).includes("booking.quote"));
module.exports = async (h) => {
  const a = h.assert, act = async (s, ms) => { await h.ev("var b=document.createElement('button');b.setAttribute('data-act'," + JSON.stringify(s) + ");b.hidden=true;document.querySelector('#main').appendChild(b);b.click();b.remove()"); await h.wait(ms || 130); };
  const geh = async (v) => { await h.ev("FSC.go('" + v + "')"); await h.wait(250); };
  const auf = async (v, zu) => { await h.open(v, { zu }); await h.ev("var s=document.getElementById('fsSplash');if(s)s.remove();FSC.D.skikaiser=" + JSON.stringify(FX.ski()) + ";FSC.render()"); await h.wait(250); };
  const seite = async (n) => {
    const m = await h.ev("var v=document.querySelector('#main .view')||document.querySelector('#main');return {over:document.documentElement.scrollWidth-innerWidth,text:v.innerText.trim().length,lade:/Lädt …|Lade /.test(v.innerText)}");
    a.ok(m.over <= 1, n + ": ragt " + m.over + " px hinaus"); a.ok(m.text > 60, n + ": kaum Inhalt (" + m.text + " Zeichen)"); a.ok(!m.lade, n + ": lädt noch");
  };
  const gross = async (css, min) => { const l = await h.ev("return [].map.call(document.querySelectorAll(" + JSON.stringify(css) + "),function(e){var b=e.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height),(e.getAttribute('data-act')||e.className)]}).filter(function(x){return x[0]&&x[1]})"); a.ok(l.length, "nicht da: " + css); l.forEach((x) => a.ok(x[1] >= (min || 40), x[2] + " nur " + x[1] + " px hoch")); };
  const offen = async () => (await h.ev("var m=document.querySelector('#modalHost .modal');return m?m.innerText:''"));
  const zu = () => h.ev("FSC.closeModal();FSC.closeDrawer()");
  const still = (von) => a.deepStrictEqual(h.writes.slice(von).filter((w) => !liest(w)).map((w) => w.p + " " + JSON.stringify(w.b).slice(0, 80)), [], "beim Ansehen geschrieben");

  for (const z of [false, true]) {
    const wo = z ? " (zugeklappt)" : " (aufgeklappt)", w0 = h.writes.length;
    await h.t("Plattformen: jeder Reiter mit Inhalt" + wo, async () => {
      await auf("plat", z);
      for (const t of ["ueb", "kochdu", "kantineur", "blitz", "valuero", "ski", "druck"]) { await act("pltab:" + t); await seite("plat " + t); }
      await gross(".pl-sub button", 38);
      await act("pltab:ski"); await gross(".sk-reiter button");
      if (z) a.ok(await h.ev("var s=document.querySelector('.sk-reiter');return s.scrollWidth<=s.clientWidth+1"), "Skikaiser-Reiter abgeschnitten");
      await act("pltab:kantineur"); await gross(".kaa-tabs button"); await gross(".kaa-chip");
      for (const t of ["gutscheine", "system", "protokoll", "kantinen"]) { await act("kaa:tab:" + t, 300); await seite("Kantineur " + t); }
    });
    await h.t("kochdu: alle Unterseiten" + wo, async () => {
      await geh("kochdu");
      for (const t of K) { await act("kdtab:" + t, 130); await seite(t); }
      for (const t of B) { await h.ev("FSC.KD.go('" + t + "','gasthaus-fiktiv')"); await h.wait(130); await seite(t); }
    });
    await h.t("Blitzdings: alle Unterseiten" + wo, async () => {
      await geh("blitzdings");
      for (const t of Z) { await act("bztab:" + t, 130); await seite(t); }
    });
    await h.t("Websites, Verbindungen, Rechtliches" + wo, async () => {
      await geh("web"); for (const t of ["bill", "rw", "cf"]) { await act("wtab:" + t, 250); await seite("web " + t); }
      await gross(".view-web .w-seg button"); await act("wtab:bill"); await gross(".view-web .w-list .nk-chips button");
      await geh("conn"); await seite("Verbindungen"); await gross('[data-act="connall"]');
      await geh("legal"); await seite("Rechtliches"); await gross(".lg-acts .btn");
    });
    await h.t("Ansehen schreibt nichts" + wo, async () => still(w0));

    await h.t("kochdu: Seiten wechseln per Tipp" + wo, async () => {
      await geh("kochdu"); await act("kdtab:k-start", 300);
      if (z) {   /* zugeklappt: Auswahlmenü statt langer Knopfreihe */
        await gross(".kdx-jump"); a.ok(!(await h.ev("return [].some.call(document.querySelectorAll('.kdx-nav [data-act^=\"kdtab:\"]'),function(e){return e.getClientRects().length})")), "Knopfreihe steht zusätzlich da");
        await h.ev("var s=document.querySelector('[data-kdjump]');s.value='k-rest';s.dispatchEvent(new Event('change',{bubbles:true}))"); await h.wait(300);
      } else {
        await gross('.kdx-nav [data-act^="kdtab:"]'); await h.tap('.kdx-nav [data-act="kdtab:k-rest"]');
        a.ok(await h.ev("return document.querySelector('.kdx-main').getBoundingClientRect().top<130"), "Inhalt beginnt nicht oben");
      }
      a.ok(/Restaurants/.test(await h.ev("return document.querySelector('.kdx-main').innerText")));
      if (!z) { await h.tap('[data-act="kdscope:betrieb"]'); a.ok(await h.ev("return !!document.querySelector('.kdx-nav [data-act=\"kdtab:b-karte\"]')"), "Restaurant-Seiten fehlen"); }
    });
    await h.t("Speisekarte: Produkt öffnen, Speichern bei Tastatur sichtbar" + wo, async () => {
      await h.ev("FSC.KD.go('b-karte','gasthaus-fiktiv')"); await h.wait(400); await h.tap('[data-act^="kdd:edit:"]'); a.ok(/Produkt bearbeiten/.test(await offen()));
      await h.size(z ? "zu-tast" : "auf-tast");
      a.ok(await h.ev("var b=document.querySelector('#modalHost .foot .btn.primary').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight"), "Speichern liegt hinter der Tastatur");
      await h.size(z ? "zu" : "auf"); await zu();
    });
    await h.t("Fotobox: Termin antippen, Tag antippen, erst nach Rückfrage verschieben" + wo, async () => {
      await geh("blitzdings"); await act("bztab:kalender", 400); await gross(".bzx-tm button", 38);
      const w1 = h.writes.length; await h.tap('[data-act="bztm:move"]'); await h.tap('[data-act^="bzpick:"]'); await h.tap('[data-act^="bzput:"]');
      a.ok(/verschieben/i.test(await offen()), "keine Rückfrage"); still(w1);
      await h.tap("#modalHost .btn.primary"); await h.wait(300); a.ok(h.writes.slice(w1).some((w) => JSON.stringify(w.b).includes("booking.move")), "nach der Bestätigung nicht verschoben");
      await act("bztm:open");
    });
    await h.t("Fotobox: Paket bearbeiten geht auf" + wo, async () => {
      await act("bztab:pakete", 300); await h.tap('[data-act^="bzpkedit:"]:not([data-act$=":new"])'); a.ok(/Paket bearbeiten/.test(await offen())); await zu();
    });
    await h.t("Website-Fenster und Verbindungsdetails" + wo, async () => {
      await geh("web"); await h.tap('.w-list [data-act^="wsite:"]'); a.ok(await h.ev("var d=document.querySelector('.drawer');return !!d&&/Was wird verrechnet/i.test(d.innerText)")); await zu();
      await geh("conn"); await h.tap('[data-act="cnopen:rw"]'); a.ok(/Jetzt prüfen/.test(await h.ev("return document.querySelector('.view-conn').innerText")));
    });
  }
  /* Website-Fenster: hier hängt die Rechnungsautomatik dran – echtes Tippen gegen einen langsamen Server, der die Werte zurückgibt */
  const SITE = '.w-list [data-act="wsite:rw:p0"]';
  const server = (ms) => h.ev("if(!window.__o){window.__o=window.fetch}window.__s={};window.__c=[];window.fetch=async function(u,i){u=String(u);if(/api\\/billing(\\?|$)/.test(u)){var post=i&&i.method&&i.method!=='GET',b=post?JSON.parse(i.body):null;if(post){window.__c.push(Object.keys(b.patch).filter(function(k){return k!=='contactId'}).map(function(k){return k+'='+b.patch[k]}).join());window.__s[b.key]=Object.assign(window.__s[b.key]||{},b.patch)}var st=JSON.stringify(window.__s);if(!window.__g){window.__g=await(await window.__o('/admin/api/billing')).json();window.__g.sites['rw:p0']={active:true,domain:true,hosting:true}}if(post)await new Promise(function(r){setTimeout(r," + ms + ")});var g=JSON.parse(JSON.stringify(window.__g)),x=JSON.parse(st);g.sites=g.sites||{};for(var k in x)g.sites[k]=Object.assign({},g.sites[k],x[k]);return new Response(JSON.stringify(post?{ok:true,billing:g}:g),{status:200,headers:{'Content-Type':'application/json'}})}return window.__o(u,i)}");
  const tippe = async (t, ms) => { for (const c of t) { await h.send("Input.insertText", { text: c }); await h.wait(ms || 60); } };
  const feld = (f) => h.ev("var e=document.querySelector('#drawer [data-wf=" + f + "]');return e?e.value:null"), posts = () => h.ev("return window.__c");
  const leeren = (f) => h.ev("var e=document.querySelector('#drawer [data-wf=" + f + "]');e.focus();e.select&&e.select()");
  for (const [ms, z] of [[150, true], [900, false]]) await h.t("Website-Fenster: weitertippen verliert nichts, speichert genau einmal (" + ms + " ms)", async () => {
    await auf("web", z); await server(ms); await act("wbillreload", 400); await h.tap(SITE); await h.wait(300);
    await leeren("customer"); await tippe("Erfunden GmbH", 20); await h.ev("window.__e=document.querySelector('#drawer [data-wf=toEmail]');__e.focus();__e.select()"); await tippe("rechnung@erfunden.test");
    a.strictEqual(await feld("toEmail"), "rechnung@erfunden.test"); a.ok(await h.ev("return __e.isConnected&&document.activeElement===__e"), "Fenster beim Tippen neu gezeichnet");
    await h.ev("var e=document.querySelector('#drawer [data-wf=fix]');e.focus();e.select()"); await tippe("150"); await h.wait(ms + 300);
    a.deepStrictEqual(await posts(), ["customer=Erfunden GmbH", "toEmail=rechnung@erfunden.test"]);
    await h.ev("document.activeElement.blur()"); await h.wait(ms + 400);
    a.deepStrictEqual([await feld("customer"), await feld("toEmail"), await feld("fix")], ["Erfunden GmbH", "rechnung@erfunden.test", "150"]);
    a.ok(!(await h.ev("return __e.isConnected")), "nach dem Verlassen nicht neu gezeichnet"); const su = await h.ev("return document.querySelector('#drawer .w-line.tot').innerText"); a.ok(/150/.test(su), "Summe nicht nachgezogen: " + su);
    a.deepStrictEqual((await posts()).slice(2), ["fix=150"]);
    /* Schließen mit offenem Feld: Knopf, Taste Esc, Seitenwechsel */
    const auf2 = async () => { if (!(await h.ev("return document.querySelector('#drawer').classList.contains('on')"))) { await h.tap(SITE); await h.wait(500); } };
    await leeren("extraLabel"); await tippe("Wartung"); await h.tap("#drawer [data-close]"); await h.wait(ms + 300); await auf2(); a.strictEqual(await feld("extraLabel"), "Wartung");
    await leeren("extra"); await tippe("45"); await h.ev("FSC.closeDrawer()"); await h.wait(ms + 300); await auf2(); a.strictEqual(await feld("extra"), "45");
    await leeren("customer"); await tippe("Muster KG"); await h.ev("FSC.go('conn')"); await h.wait(ms + 300);
    a.deepStrictEqual((await posts()).slice(3), ["extraLabel=Wartung", "extra=45", "customer=Muster KG"]);
  });
  await h.t("Website-Fenster: halbe Werte gehen nie an den Server", async () => {
    await auf("web"); await server(100); await h.tap(SITE); await h.wait(300);
    const key = async (k) => { for (const type of ["keyDown", "keyUp"]) await h.send("Input.dispatchKeyEvent", { type, key: k, text: type === "keyDown" && k.length === 1 ? k : undefined, windowsVirtualKeyCode: k.length === 1 ? k.charCodeAt(0) : 9 }); await h.wait(40); };
    await h.ev("document.querySelector('#drawer [data-wf=toEmail]').focus()"); await key("Tab"); a.strictEqual(await h.ev("return document.activeElement.getAttribute('data-wf')"), "billedUntil");
    const us = await h.ev("return new Date(2026,11,31).toLocaleDateString().indexOf('12')===0"); for (const c of us ? "12312026" : "31122026") await key(c);
    a.strictEqual(await feld("billedUntil"), "2026-12-31"); await h.ev("document.activeElement.blur()"); await h.wait(700);
    a.deepStrictEqual(await posts(), ["billedUntil=2026-12-31"]);
    await leeren("toEmail"); await tippe("rechnung@", 20); await h.ev("document.activeElement.blur()"); await h.wait(700); a.deepStrictEqual((await posts()).length, 1, "ungültige E-Mail gespeichert"); a.strictEqual(await feld("toEmail"), "rechnung@");
    /* Preis tippen und sofort „Verrechnen“: speichert zuerst, öffnet keine Rechnung mit altem Betrag */
    await leeren("fix"); await tippe("77", 20); await h.tap('#drawer [data-act^="wbill:"]'); a.strictEqual(await offen(), "", "Rechnung mit altem Betrag offen"); await h.wait(300); a.strictEqual((await posts()).pop(), "fix=77");
    await zu();
  });
  await h.t("Klebende Umschalter bleiben am Seitenende untereinander", async () => {
    await auf("kochdu"); for (const t of ["k-rest", "k-game", "k-glob"]) { await act("kdtab:" + t, 500); await h.ev("scrollTo(0,99999)"); await h.wait(200);
      const r = await h.ev("var q=function(s){return document.querySelector(s).getBoundingClientRect()};return [q('.view>.oa-seg').bottom,q('.kdx-sc').top]"); a.ok(r[1] >= r[0], t + ": " + r); }
  });
  await h.t("Web-App zugeklappt: Speichern liegt über der Menüleiste", async () => {
    await h.open("kochdu", { zu: true, web: true }); await h.ev("var s=document.getElementById('fsSplash');if(s)s.remove()");
    const frei = async (css) => a.ok(await h.ev("var b=document.querySelector('" + css + "').getBoundingClientRect(),x=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return !!x&&!!x.closest('" + css + "')"), css + " verdeckt");
    await h.ev("FSC.KD.go('b-einst','gasthaus-fiktiv')"); await h.wait(900); await frei(".kdf-savebar .btn.primary");
    await geh("blitzdings"); await act("bzedit:b1", 900); await frei(".bzx-fa .btn.primary");
  });
  await h.t("Blitzdings: keine Kennzahl allein in der letzten Reihe", async () => {
    for (const z of [false, true]) { await auf("blitzdings", z); for (const t of ["start", "spiel", "nutzer", "statistik"]) { await act("bztab:" + t, 400);
      const l = await h.ev("return [].map.call(document.querySelectorAll('.bzx-kpis'),function(k){var m={};[].forEach.call(k.children,function(e){var y=Math.round(e.getBoundingClientRect().top);m[y]=(m[y]||0)+1});return Object.values(m)})"); l.forEach((r) => a.ok(r.length === 1 || r[r.length - 1] > 1, t + ": " + r)); } }
  });
  await h.t("Verbindungen aufgeklappt zweispaltig", async () => { await auf("conn"); a.strictEqual(await h.ev("return new Set([].map.call(document.querySelectorAll('.view-conn .cn-sec:not([aria-label=\"Braucht dich\"])'),function(e){return Math.round(e.getBoundingClientRect().left)})).size"), 2); });
  await h.t("kochdu: Öffnungszeiten – kein Zeitfeld überdeckt ein anderes (Duo auf/zu und Mac)", async () => {
    for (const g of ["auf", "zu", [1440, 900]]) {
      await auf("kochdu", g === "zu"); if (Array.isArray(g)) { await h.size(g); await h.ev("FSC._forceRender=true;FSC.render()"); }
      await act("kdscope:betrieb", 300); await act("kdtab:b-lokal", 700);
      const r = await h.ev("var f=[].slice.call(document.querySelectorAll('.kdf-oh .kdf-t')).map(function(e){var b=e.getBoundingClientRect();return {l:b.left,r:b.right,t:b.top,b:b.bottom,n:e.name}}),x=[];f.forEach(function(p,i){f.slice(i+1).forEach(function(q){if(p.l<q.r-1&&q.l<p.r-1&&p.t<q.b-1&&q.t<p.b-1)x.push(p.n+' / '+q.n)})});return {n:f.length,x:x.slice(0,3),breit:Math.max.apply(null,f.map(function(p){return p.r}))-innerWidth,schmal:Math.min.apply(null,f.map(function(p){return p.r-p.l}))}");
      a.ok(r.n >= 56, "nur " + r.n + " Zeitfelder"); a.deepStrictEqual(r.x, [], JSON.stringify(g)); a.ok(r.schmal >= 88, "Feld nur " + r.schmal + " px"); if (!Array.isArray(g)) a.ok(r.breit <= 0, "ragt hinaus");
      await h.ev("document.querySelector('.kdf-oh').scrollIntoView()"); await h.shot("oh-" + g);
    }
  });
};
