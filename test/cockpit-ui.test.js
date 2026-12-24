/* Cockpit-Oberfläche im echten Browser (Simon 21.12.2026: „automatischer Test vor jedem Update“): öffnet jede Seite in Handy- und Mac-Größe mit
   erfundenen Daten und prüft: kein Skriptfehler, Seite hat Inhalt, nichts ragt seitlich hinaus, und beim bloßen Ansehen wird NICHTS geschrieben (kein POST/PUT/DELETE).
   Dazu gezielt: „Braucht dich“, Rechnungs-Knöpfe am Handy = Mac, Entwurf/Beleg löschen, Anfragen & Aufträge.
   Braucht nur Node ≥ 22 und Google Chrome (keine weiteren Pakete, keine Verbindung nach außen).
   Aufruf: node test/cockpit-ui.test.js            alles
           SHOTS=<ordner> node test/cockpit-ui.test.js   zusätzlich Bilder speichern
           THEME=light …                            helle Darstellung
           ONLY=heute,kunden …                      nur diese Seiten */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), cp = require("child_process"), assert = require("assert");
const ROOT = path.join(__dirname, ".."), FIX = require("./cockpit-ui-fixture.js");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (typeof WebSocket === "undefined" || !fs.existsSync(CHROME)) { console.log("cockpit-ui: Chrome oder Node ≥ 22 fehlt – übersprungen"); process.exit(0); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".html": "text/html" };

/* Kleiner Server: Seite wie am echten Server zusammengesetzt (core.js, shared.js, dann alphabetisch), Daten aus der Fixture */
const writes = [];
function page() {
  const all = fs.readdirSync(path.join(ROOT, "admin-cockpit")).filter((f) => f.endsWith(".js")).sort(), first = ["core.js", "shared.js"];
  const mods = first.concat(all.filter((f) => !first.includes(f))).map((f) => '<script src="/admin/neu/' + f + '"></script>').join("\n");
  return fs.readFileSync(path.join(ROOT, "admin-cockpit.html"), "utf8").replace("<!--MODULES-->", () => '<script>window.FSC_BUILD="test";</script>\n' + mods);
}
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x"), p = decodeURIComponent(u.pathname), json = (o, c) => { r.writeHead(c || 200, { "Content-Type": "application/json" }); r.end(JSON.stringify(o)); };
  if (p === "/admin" || p === "/admin/") { r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return r.end(page()); }
  if (p.startsWith("/admin/api/")) {
    let body = ""; q.on("data", (d) => (body += d)); q.on("end", () => { let b = {}; try { b = JSON.parse(body || "{}"); } catch (e) {} if (q.method !== "GET") writes.push({ m: q.method, p, b }); json(FIX.api(p, u.searchParams, q.method, b)); }); return;
  }
  const f = path.join(ROOT, p.startsWith("/admin/neu/") ? "admin-cockpit/" + path.basename(p) : p);
  if (/^\/(admin\/neu|fonts|logos)\//.test(p) && !p.includes("..") && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); return fs.createReadStream(f).pipe(r); }
  r.writeHead(404); r.end();
});

(async () => {
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + srv.address().port;
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-ui-"));
  const ch = cp.spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + prof, "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--hide-scrollbars", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const wsUrl = await new Promise((ok, no) => { let b = ""; ch.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error("Chrome startet nicht")), 20000); });
  const ws = new WebSocket(wsUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0, errors = []; const pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const p = pend[m.id]; delete pend[m.id]; if (p) m.error ? p[1](new Error(m.error.message)) : p[0](m.result); }
    else if (m.method === "Runtime.exceptionThrown") { const x = m.params.exceptionDetails; errors.push(((x.exception && x.exception.description) || x.text).split("\n").slice(0, 3).join(" | ")); }
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map((a) => a.description || a.value || "").join(" ").split("\n").slice(0, 3).join(" | ")); };
  let sid; const send = (method, params) => new Promise((a, b) => { const i = ++id; pend[i] = [a, b]; ws.send(JSON.stringify(Object.assign({ id: i, method, params: params || {} }, sid ? { sessionId: sid } : {}))); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }); sid = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Page.enable"); await send("Runtime.enable");
  const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: "(async()=>{" + x + "})()", awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || "Fehler im Browser"); return r.result.value; };
  const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
  const shot = async (n, full) => { if (!process.env.SHOTS) return; fs.mkdirSync(process.env.SHOTS, { recursive: true });
    const H = full ? Math.min(5000, await ev("return document.documentElement.scrollHeight")) : 0, m = await ev("return [innerWidth,innerHeight]"); if (H) { await size(m[0], Math.max(H, m[1])); await wait(250); }
    const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(process.env.SHOTS, n + ".png"), Buffer.from(r.data, "base64")); if (H) await size(m[0], m[1]); };
  let pass = 0; const fails = []; const t = async (n, f) => { const e0 = errors.length; try { await f(); assert.deepStrictEqual(errors.slice(e0), [], "Skriptfehler"); pass++; } catch (e) { fails.push(n + "\n    " + String(e.message || e).slice(0, 900)); } };
  const load = async (hash) => { await send("Page.navigate", { url: base + "/admin/?t=" + ++id + "#" + (hash || "heute") }); for (let i = 0; i < 100; i++) { await wait(100); if (await ev("return !!(window.FSC&&FSC.D&&document.querySelector('#main')&&!document.querySelector('#main .loading'))").catch(() => 0)) break; } await ev("var s=document.getElementById('fsSplash'); if(s) s.remove(); localStorage.setItem('fsc_hint','1')" + (process.env.THEME ? ";document.documentElement.setAttribute('data-theme','" + process.env.THEME + "')" : "")); await wait(300); };
  const only = (process.env.ONLY || "").split(",").filter(Boolean);
  try {
    for (const [w, h] of [[375, 812], [1024, 768], [1440, 900]]) {
      await size(w, h); await load("heute");
      if (w === 1024) await t("Schmales Menü: nur Symbole, mittig, Zähler sichtbar", async () => { const r = await ev("var R=document.querySelector('.rail').getBoundingClientRect();return [[...document.querySelectorAll('#nav .nav-btn svg')].every(function(x){var b=x.getBoundingClientRect();return Math.abs((b.left+b.right)/2-(R.left+R.right)/2)<6}),[...document.querySelectorAll('#nav .nav-g')].every(function(x){return parseFloat(getComputedStyle(x).fontSize)===0}),document.querySelectorAll('#nav .count').length>0]"); assert.deepStrictEqual(r, [true, true, true]); });
      const views = await ev("return FSC.views.map(v=>v.id)");
      for (const v of views) { if (only.length && !only.includes(v)) continue;
        await t(v + " @" + w, async () => {
          const w0 = writes.length; await ev("FSC.go(" + JSON.stringify(v) + ")"); await wait(700);
          const r = await ev("var m=document.getElementById('main'),vw=innerWidth,out=[];m.querySelectorAll('*').forEach(function(e){var b=e.getBoundingClientRect();if(b.width&&b.right>vw+2&&out.length<4){for(var p=e.parentElement;p&&p!==document.body;p=p.parentElement){var o=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(o.overflowX))return;}if(getComputedStyle(e).position!=='fixed')out.push((e.className&&e.className.baseVal===undefined?e.className:e.tagName)+' '+Math.round(b.right));}});return {len:m.innerText.trim().length,sw:document.documentElement.scrollWidth-vw,out:out}");
          await shot(v + "-" + w, true);
          assert.ok(r.len > 20, "Seite ist leer"); assert.ok(r.sw <= 2 && !r.out.length, "ragt hinaus: " + JSON.stringify(r));
          const wr = writes.slice(w0).filter((x) => !FIX.harmless(x)); assert.deepStrictEqual(wr, [], "Beim Ansehen wurde etwas geschrieben");
        }); }
    }
    if (!only.length || only.includes("dorf")) { await size(1440, 620); await load("heute");
      for (const [th, h, ic, tag] of [["dark", 22, "sun"], ["dark", 22, "cloud"], ["dark", 22, "snow"], ["dark", 13, "sun"], ["dark", 15.9, "cloudSun"], ["light", 13, "sun"], ["light", 22, "fog"], ["light", 13, "rain"], ["dark", 16.4, "sun"], ["light", 13, "sun", 200], ["dark", 20.6, "cloudSun", 200], ["dark", 23, "sun", 200], ["light", 12, "storm", 290]]) await t("Bergdorf " + [th, h, ic, tag || ""].join(" "), async () => {
        await ev("var d=new Date();d.setHours(0,0,0,0);var T=d.getTime()+" + (h * 3600e3 + (tag || 0) * 864e5) + ";window.__dn=window.__dn||Date.now;Date.now=function(){return T};document.documentElement.setAttribute('data-theme','" + th + "');FSC.D.weather.icon='" + ic + "';document.dispatchEvent(new Event('fsc-theme'))"); await wait(700);
        const n = await ev("return [document.querySelectorAll('.ag-alp .do-img').length,document.querySelectorAll('.ag-alp').length]"); await ev("Date.now=window.__dn"); assert.deepStrictEqual(n, [1, 1]); if (/snow|rain|storm/.test(ic)) assert.ok(await ev("return [...document.querySelectorAll('.ag-alp .do-fx i')].every(x=>/^url/.test(getComputedStyle(x).backgroundImage))&&document.querySelectorAll('.ag-alp .do-fx i').length>1"), "Niederschlag fehlt"); await shot("dorf-" + th + "-" + h + "-" + ic + (tag ? "-t" + tag : "")); }); }
    for (const w of [375, 1024, 1183, 1440]) { if (only.length && !only.includes("neu")) break; await size(w, 820); await load("heute");
      await t("Dorf: reines Bild ohne Knöpfe @" + w, async () => { const r = await ev("return [document.querySelectorAll('.ag-hero>.ag-alp .do-img').length,document.querySelectorAll('.ag-alp button,.do-go').length,document.querySelectorAll('.hx-fd svg').length>=4]"); assert.deepStrictEqual(r, [1, 0, true]); await shot("heute-" + w); });
      await t("Postfach: Leiste einzeilig, Lesebereich breit genug @" + w, async () => { await ev("FSC.go('post')"); await wait(600); await shot("start-" + w); await ev("FSC.actions.mrel('m3')"); await wait(700); await shot("mail-" + w);
        const r = await ev("var b=document.querySelector('.rtool'),v=[...b.children].filter(x=>x.offsetWidth&&!/rsp|rsep/.test(x.className)),R=document.querySelector('.mread').getBoundingClientRect();return {rows:new Set(v.map(x=>Math.round((x.getBoundingClientRect().top+x.getBoundingClientRect().bottom)/2))).size,over:v.some(x=>x.getBoundingClientRect().right>R.right+1),w:Math.round(R.width)}");
        assert.ok(r.rows === 1 && !r.over && (w < 900 || r.w >= 390), JSON.stringify(r)); }); }
    if (!only.length || only.includes("duo")) { await send("Emulation.setTouchEmulationEnabled", { enabled: true });   /* iPhone Duo aufgeklappt (24.12.2026): App 867 px → 920 px Desktop-Ansicht, Mails beginnen weit oben, kein doppeltes Suchfeld */
      for (const [w, h] of [[920, 710], [951, 585]]) { await size(w, h); await load("post");
        await t("Duo aufgeklappt: Postfach beginnt oben @" + w, async () => { const r = await ev("var v=function(s){return [...document.querySelectorAll(s)].filter(x=>x.offsetWidth).length},t=document.querySelector('.mrow2').getBoundingClientRect().top;var s=document.querySelector('#msearch').getBoundingClientRect(),b=[...document.querySelectorAll('.topbar>*')].map(x=>x.getBoundingClientRect()).filter(x=>x.width);return {t:t,rail:v('.rail'),tab:v('.tabbar'),such:v('#msearch')+v('#searchBtn'),frei:b.every(x=>x.left>=s.right-1),sh:document.documentElement.scrollHeight-innerHeight}");
          await shot("duo-post-" + w); assert.ok(r.t < 200 && r.rail && !r.tab && r.such === 1 && r.frei && r.sh <= 2, JSON.stringify(r)); });
        await t("Duo aufgeklappt: Leiste beschriftet, „Mehr“ ohne Doppeltes, Speichern sichtbar @" + w, async () => {
          const r = await ev("return {n:[...document.querySelectorAll('#duoNav button')].map(x=>x.querySelector('span').textContent),min:Math.min(...[...document.querySelectorAll('#duoNav button')].map(x=>{var b=x.getBoundingClientRect();return Math.min(b.width,b.height)})),alt:[...document.querySelectorAll('#navSc,.rail-user')].filter(x=>x.offsetWidth).length,cur:document.querySelector('#duoNav [aria-current]').dataset.go}");
          assert.deepStrictEqual([r.n.join(), r.alt, r.cur], ["Heute,Postfach,Aufträge,Kalender,Finanzen,Druckshop,Mehr", 0, "post"]); assert.ok(r.min >= 60, "Tippfläche " + r.min);
          await ev("document.querySelector('#duoNav [data-act=moresheet]').click()"); await wait(250); const m = await ev("return [...document.querySelectorAll('.mtile .mt-l')].map(x=>x.textContent)"); assert.ok(m.length > 5 && new Set(m).size === m.length && !m.some((x) => r.n.includes(x)), m.join()); await ev("FSC.closeModal()");
          await ev("FSC.actions.newinvoice('')"); await wait(400); const f = await ev("var b=document.querySelector('.modal .foot [type=submit]').getBoundingClientRect();return b.bottom<=innerHeight&&b.top>0"); await ev("FSC.closeModal()"); assert.ok(f, "Speichern nicht sichtbar"); });
        await t("Duo aufgeklappt: Mail wischen und herunterziehen @" + w, async () => { await ev("FSC.go('post')"); await wait(1200);
          const w0 = writes.length, b = await ev("var b=document.querySelector('.mrow2').getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2,w:b.width}"), zug = async (dx, dy) => { const T = (type, p) => send("Input.dispatchTouchEvent", { type, touchPoints: p }); const q = [T("touchStart", [{ x: b.x, y: b.y }])]; for (let i = 1; i <= 5; i++) q.push(T("touchMove", [{ x: b.x + dx * i / 5, y: b.y + dy * i / 5 }])); await Promise.all(q); const r = await ev("var g=document.querySelector('.msw-bg.go'),p=document.querySelector('.mptr');return {go:g&&g.textContent,ptr:p.classList.contains('ready')}"); await T("touchMove", [{ x: b.x, y: b.y }]); await T("touchEnd", []); await wait(400); return r; };
          const l = await zug(-b.w * 0.45, 0), re = await zug(b.w * 0.45, 0), u = await zug(0, 130);
          assert.deepStrictEqual([l.go, re.go, u.go, u.ptr], ["Löschen", "Gelesen", null, true]); assert.strictEqual(writes.length, w0, "zurückgezogen darf nichts auslösen"); });
        await t("Leiste gedrückt halten: Schnellaktionen, kein Seitenwechsel @" + w, async () => { await ev("FSC.go('post')"); await wait(600);
          const halt = async (sel, ms) => { const p = await ev("var b=document.querySelector(" + JSON.stringify(sel) + ").getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}"); await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] }); await wait(ms); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await wait(500); return ev("return {v:FSC.current,m:[...document.querySelectorAll('.mctx:not([hidden]) .mcl')].map(x=>x.textContent).join()}"); };
          const w0 = writes.length, r = await halt("#duoNav [data-go=heute]", 700); await shot("duo-halten-" + w); assert.deepStrictEqual(r, { v: "post", m: "Neue Mail,Neuer Termin,Neue Rechnung,Beleg erfassen" });
          await ev("[...document.querySelectorAll('.mctx button')].find(x=>/Rechnung/.test(x.textContent)).click()"); await wait(400); assert.ok(await ev("return !!document.querySelector('.modal .foot [type=submit]')"), "Rechnung öffnet nicht"); await ev("FSC.closeModal()"); await wait(300);
          assert.deepStrictEqual(await halt("#duoNav [data-go=kal]", 60), { v: "kal", m: "" }); assert.strictEqual(writes.length, w0);
          await size(390, 844); await ev("FSC.go('heute')"); await wait(700); const f = await halt(".tabbar [data-go=post]", 700); await shot("handy-halten-" + w); await size(w, h); await wait(300); assert.deepStrictEqual(f, { v: "heute", m: "Neue Mail" }); await ev("document.body.click()"); });
        await t("Duo aufgeklappt: jede Seite passt @" + w, async () => { for (const v of await ev("return FSC.views.map(v=>v.id)")) { await ev("FSC.go(" + JSON.stringify(v) + ")"); await wait(350); const x = await ev("return document.documentElement.scrollWidth-innerWidth"); await shot("duo-" + v + "-" + w); assert.ok(x <= 2, v + " ragt hinaus: " + x); } }); }
      await send("Emulation.setTouchEmulationEnabled", { enabled: false }); }
    for (const w of [375, 1440, 1720, 2200, 2560]) { if (only.length && !only.includes("ausschnitt")) break; await size(w, 1000); await load("heute");
      await t("Dorf: Kirche, Häuser und Brücke ganz im Ausschnitt @" + w, async () => { const r = await ev("var a=document.querySelector('.ag-hero>.ag-alp').getBoundingClientRect(),s=document.querySelector('.ag-alp .do-sc').getBoundingClientRect(),f=document.querySelector('.hx-fc').getBoundingClientRect();return {o:(a.top-s.top)/s.height,u:(a.bottom-s.top)/s.height,frei:f.top>=a.bottom-1||f.left>=a.right-1,voll:[...document.querySelectorAll('.hx-fd')].every(x=>x.scrollHeight<=x.clientHeight+1)}"); await shot("ausschnitt-" + w);
        assert.ok(r.o <= .22 && r.u >= .8 && r.frei && r.voll, JSON.stringify(r)); }); }
    for (const w of [375, 1440]) { if (only.length && !only.includes("extra")) break; await size(w, 900); await load("heute"); const mob = w < 900;
      await t("Braucht dich @" + w, async () => {
        const L = () => ev("return [...document.querySelectorAll('.hx-nl .feed>li')].map(l=>(l.querySelector('.t')||{}).textContent)");
        const a = await L(); assert.ok(a.some((x) => /4 Rechnungen überfällig/.test(x)), a.join(" / ")); assert.ok(!a.some((x) => /RE-9001/.test(x)), "Rechnungen einzeln statt zusammengefasst");
        assert.ok(/Antwort fertig/.test(a.slice(0, 3).join()), "fertige Antwort nicht oben: " + a.join(" / "));
        await ev("FSC.actions.hgrp('inv')"); const b = await ev("return [...document.querySelectorAll('.hx-sub .hx-need')].map(l=>[l.querySelector('.d').textContent,[...l.querySelectorAll('.acts [data-act]')].map(x=>x.dataset.act.split(':')[0])])");
        assert.strictEqual(b.length, 4); assert.ok(/480,00/.test(b[0][0]) && /9,60/.test(b[3][0]), "größte zuerst: " + JSON.stringify(b)); assert.deepStrictEqual(b[0][1].slice(0, 2), ["sdremind", "book"]); await shot("gruppe-" + w, true); });
      await t("Fertige Antwort öffnet nur den Entwurf @" + w, async () => { const w0 = writes.length; await ev("FSC.actions.tkofferuse('t1')"); await wait(400); assert.ok(await ev("return /Danke für deine Anfrage/.test(document.body.innerText+[...document.querySelectorAll('textarea,input')].map(x=>x.value).join())"), "Mailtext fehlt"); assert.ok(!writes.slice(w0).some((x) => /send/.test(x.p)), "darf nichts senden"); });
      await t("Kunden & Aufträge: jede Anfrage genau einmal, ein Hauptknopf je Karte @" + w, async () => { await ev("FSC.go('kunden')"); await wait(500);
        const c = await ev("return [...document.querySelectorAll('.ka-col')].map(k=>[k.id,[...k.querySelectorAll('.ka-card')].map(x=>[x.querySelector('.ka-t b').textContent,[...x.querySelectorAll('.ka-b .btn.primary')].map(b=>b.dataset.act)])])"), all = c.flatMap((k) => k[1]);
        assert.deepStrictEqual(c.map((k) => k[1].length), [3, 1, 1], JSON.stringify(c)); assert.ok(all.every((x) => x[1].length === 1), JSON.stringify(all)); assert.strictEqual(new Set(all.map((x) => x[0])).size, all.length, "doppelt");
        assert.ok(/^tkofferuse:t1/.test(c[0][1][0][1][0]), JSON.stringify(c[0])); assert.ok(/^leadnudge:/.test(c[1][1][0][1][0]), "liegen gebliebenes Angebot: " + JSON.stringify(c[1])); });
      await t("Ein Menüpunkt „Aufträge“ für Kunden und Aufgaben @" + w, async () => { await ev("FSC.go('auftraege')"); await wait(300); const r = await ev("var n=document.querySelector(innerWidth<900?'#tabItems':'#nav');return [n.querySelectorAll('[data-go=auftraege]').length,(n.querySelector('[data-go=kunden][aria-current]')||{}).innerText||'',document.querySelectorAll('.oa-seg button').length]"); assert.strictEqual(r[0], 0); assert.ok(/Aufträge/.test(r[1]), JSON.stringify(r)); assert.strictEqual(r[2], 2); await ev("FSC.go('kunden')"); await wait(300); });
      await t("Zusage schiebt den Kunden weiter @" + w, async () => { const w0 = writes.length; await ev("FSC.actions.leadstep('l2|auftrag')"); await wait(200); const x = writes.slice(w0); assert.strictEqual(x.length, 1); assert.deepStrictEqual([x[0].p, x[0].b.op, x[0].b.patch], ["/admin/api/leads", "update", { stage: "auftrag" }]); });
      await t("Aufgaben: nach Zeit, ohne Anfragen @" + w, async () => { await ev("FSC.go('auftraege')"); await wait(400); const h = await ev("return [...document.querySelectorAll('.tz>h2')].map(x=>x.firstChild.textContent)"), x = await ev("return document.getElementById('main').innerText"); assert.ok(h[0] === "Heute" && h[h.length - 1] === "Ohne Frist", h.join()); assert.ok(!/Anfrage:/.test(x), "Anfragen stehen noch bei den Aufgaben"); });
      await t("Plattformen: eine Zeile je Plattform, Unbezahltes oben, Zahlen/Verwalten verbunden @" + w, async () => { await load("plat"); await ev("FSC.actions.pltab('ueb')"); await wait(400);
        const n = await ev("return [...document.querySelectorAll('.pw-r .pw-t b')].map(x=>x.firstChild.textContent)"), x = await ev("return document.getElementById('main').innerText"); assert.strictEqual(n[0], "Blitzdings", n.join()); assert.strictEqual(new Set(n).size, n.length); assert.ok(/Hotel Fantasie hat noch nicht bezahlt/.test(x) && !/alles erledigt/.test(x), x.slice(0, 400)); await shot("plat-" + w, true);
        for (const p of ["kochdu", "blitz", "kantineur", "valuero"]) { await ev("FSC.actions.pltab('" + p + "')"); await wait(400); assert.ok(await ev("return document.documentElement.scrollWidth-innerWidth<=2"), p + " ragt hinaus"); }
        await ev("FSC.actions.pltab('kochdu')"); await wait(300); assert.strictEqual(await ev("return document.querySelectorAll('.oa-seg button').length"), 2); });
      await t("Plattformseiten: Kennzahlen einmal, Zeile öffnet Einzelheiten, ein Hauptknopf je Termin @" + w, async () => {
        for (const p of ["kochdu", "blitz", "kantineur", "valuero", "ski", "druck"]) { await ev("FSC.actions.pltab('" + p + "')"); await wait(500);
          const r = await ev("return {top:document.querySelectorAll('.pf-top').length,kpi:document.querySelectorAll('.view-plat .kpi').length,eng:[...document.querySelectorAll('.view-plat .panel,.view-plat .pf-top b')].filter(x=>x.scrollWidth-x.clientWidth>3).length,breit:document.documentElement.scrollWidth-innerWidth}");
          assert.deepStrictEqual([r.top, r.kpi, r.eng], [1, 0, 0], p + ": " + JSON.stringify(r)); assert.ok(r.breit <= 2, p + " ragt hinaus"); if (mob) assert.ok(await ev("var b=document.querySelector('.pl-sub [aria-current=true]').getBoundingClientRect();return b.left>=0&&b.right<=innerWidth"), p + ": Reiter nicht sichtbar"); await shot("pf-" + p + "-" + w, true); }
        const w0 = writes.length; await ev("FSC.actions.pltab('kochdu')"); await wait(300); await ev("document.querySelector('[data-act=\"plvtog:ko-r1\"]').click()"); await wait(300);
        assert.ok(/12 bar · 9 online/.test(await ev("return document.querySelector('.pf-d').innerText"))); assert.ok(/Noch ohne Bestellung: Stube Beispiel/.test(await ev("return document.getElementById('main').innerText"))); await shot("pf-kochdu-auf-" + w, true); await ev("FSC.actions.plvtog('ko-r1')");
        await ev("FSC.go('web')"); await wait(900); { const m = await ev("return document.querySelector('.w-au').innerText"); assert.ok(/ausgeschaltet/.test(m) && /1 Rechnung über/.test(m) && /Kunde fehlt/.test(m) && /schon bezahlt/.test(m), m); await shot("web-automatik-" + w, true);
          const w0 = writes.length; await ev("FSC.actions.wauto('on')"); await wait(200); assert.strictEqual(writes.length, w0, "Einschalten nur nach Rückfrage"); await ev("FSC.closeModal()"); await ev("FSC.actions.wsite('verein-probe')"); await wait(300); assert.ok(/Schon bezahlt bis/.test(await ev("return document.getElementById('drawer').innerText"))); await shot("web-panel-" + w, false); await ev("FSC.closeDrawer()"); await ev("FSC.go('plat')"); await wait(200); }
        await ev("FSC.actions.pltab('valuero')"); await wait(300); { const m = await ev("return [...document.querySelectorAll('.view-plat .panel')].find(s=>/Kommende Monate/.test(s.innerText)).innerText"); assert.ok(/210,50/.test(m) && /5 Buchungen/.test(m) && /noch keine Buchung/.test(m) && /läuft/.test(m), m); await shot("pf-valuero-vorschau-" + w, true); } await ev("FSC.actions.plvtog('o1')"); await wait(300); assert.ok(/August/.test(await ev("return document.querySelector('.pf-mo').innerText"))); await shot("pf-valuero-auf-" + w, true); await ev("FSC.actions.plvtog('o1')");
        await ev("FSC.actions.pltab('blitz')"); await wait(400); const b = await ev("return [...document.querySelectorAll('.pf-b')].map(x=>[...x.querySelectorAll('.pf-ba .btn.primary')].map(y=>y.dataset.act))");
        assert.strictEqual(b.length, 5); assert.deepStrictEqual(b[0], ["plbpay:b1"]); assert.ok(b.every((x) => x.length <= 1), JSON.stringify(b)); await ev("FSC.actions.plvtog('bzall')"); await wait(200); assert.strictEqual(await ev("return document.querySelectorAll('.pf-b').length"), 6); await ev("FSC.actions.plvtog('bzall')"); assert.strictEqual(writes.length, w0, "darf beim Ansehen nichts schreiben"); });
      await t("Zahlungslink öffnet fertige Mail, sendet nichts @" + w, async () => { const w0 = writes.length; await ev("FSC.actions.prholdml('o1')"); await wait(900); const m = await ev("var c=document.getElementById('mcompose');return (c?c.innerText:'')+' '+[...(c||document).querySelectorAll('input')].map(x=>x.value).join(' ')"); assert.ok(/kunde@example\.test/.test(m) && /zahlung\.example\/test/.test(m) && /84,84/.test(m) && /D-TEST-1/.test(m), m.slice(0, 500)); assert.ok(!writes.slice(w0).some((x) => /send/.test(x.p)), "darf nichts senden"); await shot("zahlmail-" + w); });
      await load("geld");
      const btns = async (inv) => { await ev("FSC.actions.fin('invd:" + inv + "')"); await wait(600); let a = await ev("return [...document.querySelectorAll('#main [data-act]')].map(x=>x.dataset.act).filter(x=>x.endsWith(':" + inv + "')).map(x=>x.split(':')[0])");
        if (!mob) { await ev("var m=document.querySelector('[data-act^=\"finmore:\"]'); if(m) m.click()"); await wait(200); a = a.concat(await ev("return [...document.querySelectorAll('.mctx button,.mctx [role=menuitem],[role=menu] button,[role=menuitem]')].map(x=>x.textContent.trim())")); await ev("document.body.click()"); } return a; };
      await t("Entwurf löschen erreichbar, offene Rechnung nicht löschbar @" + w, async () => { const d = await btns("i6"), o = await btns("i1"), k = mob ? "sdinvdel" : "Entwurf löschen"; await shot("rechnung-" + w); assert.ok(d.includes(k), "Entwurf: " + d.join()); assert.ok(!o.includes(k), "offen: " + o.join()); assert.ok(o.includes(mob ? "sdcancel" : "Stornieren"), "offen: " + o.join()); });
      await t("Löschen fragt zuerst nach @" + w, async () => { const w0 = writes.length; await ev("FSC.actions.sdinvdel('i6')"); await wait(300); assert.strictEqual(writes.length, w0, "schon vor der Rückfrage gelöscht"); assert.ok(/löschen\?/.test(await ev("return document.getElementById('modalHost').innerText"))); });
    }
  } finally { try { ws.close(); } catch (e) {} ch.kill(); srv.close(); await wait(300); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {} }
  console.log("cockpit-ui: " + pass + " ok, " + fails.length + " Fehler"); fails.forEach((f) => console.log("  ✗ " + f)); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
