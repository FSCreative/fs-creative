/* Prüfwerkzeug iPhone Duo (Simon 28.12.2026: „alle Seiten und Funktionen, schöner und intuitiver fürs Duo“).
   Öffnet das Cockpit wie in Simons eigener App (Menüstreifen zeichnet die App, F.setAppBar(true)) oder als Web-App, mit Touch und erfundenen Daten.
   Maße laut Apple-Geräteprofil: aufgeklappt 920×710, zugeklappt 382×678, mit Tastatur 920×400 bzw. 382×360.
   node test/cockpit-duo.js                       alle Prüfungen in test/duo/<bereich>.js
   ONLY=post,geld node test/cockpit-duo.js        nur diese Bereiche
   SHOTS=<ordner> …                               Bilder speichern
   node test/cockpit-duo.js probe <schritte.js>   freies Ausprobieren: Datei exportiert async (h) => {…}
   Prüfdatei:  module.exports = async (h) => { await h.t("Name", async () => {…}); }
   h: open(ansicht,{zu,web,theme}) lädt neu (zu = zugeklappt, web = ohne App-Streifen) · size("auf"|"zu"|"auf-tast"|"zu-tast") · ev(js) (im Browser, mit return)
      go(ansicht) · tap(css) echtes Antippen in der Mitte des Elements · wait(ms) · shot(name) sichtbarer Bildschirm · full(name) ganze Seite
      check() → {over,klein,abgeschnitten} Messwerte · writes (alle schreibenden Aufrufe) · assert · t(name,fn) */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), cp = require("child_process"), assert = require("assert");
const ROOT = path.join(__dirname, ".."), FIX = require("./cockpit-ui-fixture.js"), DIR = path.join(__dirname, "duo");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (typeof WebSocket === "undefined" || !fs.existsSync(CHROME)) { console.log("cockpit-duo: Chrome oder Node ≥ 22 fehlt – übersprungen"); process.exit(0); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const SIZE = { auf: [920, 710], zu: [382, 678], "auf-tast": [920, 400], "zu-tast": [382, 360], hoch: [669, 890] };
function page() {
  const all = fs.readdirSync(path.join(ROOT, "admin-cockpit")).filter((f) => f.endsWith(".js")).sort(), first = ["core.js", "shared.js"];
  return fs.readFileSync(path.join(ROOT, "admin-cockpit.html"), "utf8").replace("<!--MODULES-->", () => '<script>window.FSC_BUILD="test";</script>\n' + first.concat(all.filter((f) => !first.includes(f))).map((f) => '<script src="/admin/neu/' + f + '"></script>').join("\n"));
}
/* eigener kleiner Server je Bereich – sonst zählt „Ansehen schreibt nichts“ die Aufrufe der gleichzeitig laufenden Bereiche mit */
const server = (writes) => http.createServer((q, r) => {
  const u = new URL(q.url, "http://x"), p = decodeURIComponent(u.pathname);
  if (p === "/admin" || p === "/admin/") { r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return r.end(page()); }
  if (p.startsWith("/admin/api/")) { let s = ""; q.on("data", (d) => (s += d)); q.on("end", () => { let b = {}; try { b = JSON.parse(s || "{}"); } catch (e) {} if (q.method !== "GET") writes.push({ m: q.method, p, b }); r.writeHead(200, { "Content-Type": "application/json" }); r.end(JSON.stringify(FIX.api(p, u.searchParams, q.method, b))); }); return; }
  const f = path.join(ROOT, p.startsWith("/admin/neu/") ? "admin-cockpit/" + path.basename(p) : p);
  if (/^\/(admin\/neu|fonts|logos)\//.test(p) && !p.includes("..") && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); return fs.createReadStream(f).pipe(r); }
  r.writeHead(404); r.end();
});
async function start(fails, stat, tag) {
  const writes = [], srv = server(writes); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-duo-"));
  const ch = cp.spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + prof, "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--hide-scrollbars", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, no) => { let b = ""; ch.stderr.on("data", (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error("Chrome startet nicht")), 25000); });
  const ws = new WebSocket(url); await new Promise((r) => (ws.onopen = r));
  let id = 0, sid; const errors = [], pend = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const p = pend[m.id]; delete pend[m.id]; if (p) m.error ? p[1](new Error(m.error.message)) : p[0](m.result); }
    else if (m.method === "Runtime.exceptionThrown") { const x = m.params.exceptionDetails; errors.push(((x.exception && x.exception.description) || x.text).split("\n").slice(0, 3).join(" | ")); }
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map((a) => a.description || a.value || "").join(" ").slice(0, 300)); };
  const send = (method, params) => new Promise((a, b) => { const i = ++id; pend[i] = [a, b]; ws.send(JSON.stringify(Object.assign({ id: i, method, params: params || {} }, sid ? { sessionId: sid } : {}))); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }); sid = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "if(/[?&]app=1/.test(location.search)){window.__post=[];window.webkit={messageHandlers:{leiste:{postMessage:function(m){window.__post.push(m)}}}}}" });
  const base = "http://127.0.0.1:" + srv.address().port, h = { assert, wait, writes, errors, send, SIZE };
  h.ev = async (x) => { const r = await send("Runtime.evaluate", { expression: "(async()=>{" + x + "})()", awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || "Fehler im Browser"); return r.result.value; };
  h.size = async (s) => { const [w, y] = Array.isArray(s) ? s : SIZE[s]; await send("Emulation.setDeviceMetricsOverride", { width: w, height: y, deviceScaleFactor: +process.env.DPR || 1.5, mobile: w < 768 }); await wait(150); };
  h.open = async (v, o) => { o = o || {}; await h.size(o.zu ? "zu" : "auf"); await send("Page.navigate", { url: base + "/admin/?t=" + ++id + (o.web ? "" : "&app=1") + "#" + (v || "heute") });
    for (let i = 0; i < 100; i++) { await wait(100); if (await h.ev("return !!(window.FSC&&FSC.D&&document.querySelector('#main')&&!document.querySelector('#main .loading'))").catch(() => 0)) break; }
    await h.ev("document.documentElement.setAttribute('data-theme','" + (o.theme || "dark") + "');document.dispatchEvent(new Event('fsc-theme'));" + (o.web ? "" : "FSC.setAppBar(true);") + "FSC.renderNav()"); await wait(o.wait || 600); };
  h.go = async (v) => { await h.ev("FSC.go(" + JSON.stringify(v) + ")"); await wait(600); };
  h.tap = async (css) => { const p = await h.ev("var e=document.querySelector(" + JSON.stringify(css) + ");if(!e)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});var b=e.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2,w:b.width}"); assert.ok(p && p.w, "nicht sichtbar: " + css); await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] }); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await wait(350); };
  const save = async (n) => { if (!process.env.SHOTS) return; fs.mkdirSync(process.env.SHOTS, { recursive: true }); const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(process.env.SHOTS, n + ".png"), Buffer.from(r.data, "base64")); };
  h.shot = save;
  h.full = async (n) => { const m = await h.ev("return [innerWidth,innerHeight,Math.min(6000,document.documentElement.scrollHeight)]"); if (m[2] > m[1]) await h.size([m[0], m[2]]); await wait(200); await save(n); if (m[2] > m[1]) await h.size([m[0], m[1]]); };
  /* over = Seite ragt seitlich hinaus (px); klein = sichtbare Tippflächen unter 36 px; abgeschnitten = Knöpfe, deren Text nicht hineinpasst */
  h.check = () => h.ev("var W=innerWidth,H=innerHeight,k=[],a=[];document.querySelectorAll('button,a[href],[data-act],[data-go],select,input:not([type=hidden])').forEach(function(e){var b=e.getBoundingClientRect(),s=getComputedStyle(e);if(!b.width||!b.height||s.visibility==='hidden'||b.right<0||b.left>W||b.bottom<0||b.top>H)return;var n=(e.getAttribute('data-act')||e.getAttribute('data-go')||e.id||e.className||e.tagName)+' '+(e.textContent||'').trim().slice(0,24)+' '+Math.round(b.width)+'×'+Math.round(b.height);if(e.type!=='checkbox'&&e.type!=='radio'&&Math.min(b.width,b.height)<36)k.push(n);if(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+2)a.push(n)});return {over:document.documentElement.scrollWidth-W,klein:k,abgeschnitten:a}");
  h.t = async (n, f) => { const e0 = errors.length; try { await f(); assert.deepStrictEqual(errors.slice(e0), [], "Skriptfehler"); stat.ok++; } catch (e) { fails.push("[" + tag + "] " + n + "\n    " + String(e.message || e).slice(0, 900)); } };
  h.close = async () => { try { ws.close(); } catch (e) {} ch.kill(); srv.close(); await wait(300); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {} };
  return h;
}
(async () => {
  const fails = [], stat = { ok: 0 }, probe = process.argv[2] === "probe" && process.argv[3], only = (process.env.ONLY || "").split(",").filter(Boolean);
  const list = probe ? [path.resolve(process.argv[3])] : fs.readdirSync(DIR).filter((f) => /^[a-z]+\.js$/.test(f) && (!only.length || only.includes(f.slice(0, -3)))).map((f) => path.join(DIR, f));
  /* höchstens drei Bereiche gleichzeitig */
  await Promise.all([0, 1, 2].map(async () => { while (list.length) { const f = list.shift(), tag = path.basename(f, ".js"); let h; try { h = await start(fails, stat, tag); await require(f)(h); } catch (e) { fails.push("[" + tag + "] " + (e.stack || e)); } if (h) await h.close(); } }));
  fails.forEach((f) => console.log("FEHLER " + f)); console.log("cockpit-duo: " + stat.ok + " ok, " + fails.length + " Fehler"); process.exit(fails.length ? 1 : 0);
})();
