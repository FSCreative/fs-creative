/* Übersetzungen der Auslandsshops über eine geplante Claude-Aufgabe statt Server-KI (Simon 18.12.2026).
   Aufruf: node test/print-i18n-ext.test.js – server.js läuft in einer Temp-Kopie gegen die Attrappen (test/print-mocks.js), echte Dienste werden nie angesprochen.
   Geprüft: Admin-Schutz, GET /admin/api/print/i18n/open (fehlende Einheiten je Sprache + Regeln, ohne Lieferantennamen), POST /admin/api/print/i18n/save
   (Prüfung wie der KI-Lauf: unbekannter Ausgangstext, Lieferantenname, zu lang, leer → verworfen; gültige sofort im Wörterbuch), Stand ohne Server-KI (kiAuto aus). */
"use strict";
const assert = require("assert");
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process"), crypto = require("crypto");
const createMocks = require("./print-mocks.js");

const ROOT = path.join(__dirname, "..");
const SECRET = "test-secret";
const COOKIE = "fsadmin=" + encodeURIComponent((v => v + "." + crypto.createHmac("sha256", SECRET).update(v).digest("hex"))("s1." + Date.now()));
let pass = 0, fail = 0; const fails = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; fails.push("✗ " + name + "\n    " + (e && e.stack || e)); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

function copyApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-i18n-"));
  fs.readdirSync(ROOT).filter(f => /\.(js|html|css|xml|txt|webmanifest|json)$/.test(f) && fs.statSync(path.join(ROOT, f)).isFile()).forEach(f => fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)));
  const cpDir = (d) => { fs.mkdirSync(path.join(dir, d), { recursive: true }); fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach((e) => { if (e.isDirectory()) cpDir(path.join(d, e.name)); else fs.copyFileSync(path.join(ROOT, d, e.name), path.join(dir, d, e.name)); }); };
  ["admin-cockpit", "print", "logos"].forEach(d => { if (fs.existsSync(path.join(ROOT, d))) cpDir(d); });
  fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"), "dir");
  return dir;
}
async function startServer(dir, env) {
  const port = 5900 + Math.floor(Math.random() * 600);
  const e = Object.assign({}, process.env, { PORT: String(port), ADMIN_AUTH_SECRET: SECRET, ADMIN_PASSWORD: "x", PRINT_ANCHORS_FILE: "off", PRINT_IMPORT: "0", PRINT_XMAS: "0" }, env);
  ["BLITZDINGS_STATS_URL", "BLITZDINGS_STATS_TOKEN", "RAILWAY_API_TOKEN", "CF_API_TOKEN", "ANTHROPIC_API_KEY", "DATABASE_URL", "PRINT_SECRET", "BIC_I18N_SERVER_KI"].forEach((k) => { if (!(k in env)) delete e[k]; });
  const srv = cp.spawn(process.execPath, ["server.js"], { cwd: dir, env: e, stdio: ["ignore", "pipe", "pipe"] });
  srv.out = ""; srv.stdout.on("data", (d) => (srv.out += d)); srv.stderr.on("data", (d) => (srv.out += d));
  const base = "http://127.0.0.1:" + port;
  for (let i = 0; i < 100; i++) { try { await fetch(base + "/admin/login"); break; } catch (er) { await sleep(100); } }
  srv.base = base; return srv;
}
const stop = srv => new Promise(r => { srv.once("exit", r); srv.kill(); });

(async () => {
  const mocks = createMocks(); await new Promise(r => mocks.server.listen(0, "127.0.0.1", r)); const mbase = "http://127.0.0.1:" + mocks.server.address().port;
  const dir = copyApp();
  const env = { PRINT_SHOP_LIVE: "1", PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mbase + "/pc", PRINT_CMS_BASE: mbase + "/cms", MAIL_API_URL: mbase + "/mail/api/mails", MAIL_API_TOKEN: "mt",
    BIC_API_BASE: mbase + "/bic", BIC_API_CLIENT_ID: "cid", BIC_API_CLIENT_SECRET: "sec", BIC_API_USER: "u", BIC_API_PASSWORD: "p" };
  const srv = await startServer(dir, env), B = srv.base;
  const admin = (p, body) => fetch(B + p, { method: body ? "POST" : "GET", headers: { cookie: COOKIE, "content-type": "application/json", origin: B }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
  try {
    await (await fetch(B + "/print/api/catalog")).json();
    await admin("/admin/api/print/bicsync", { op: "sync" });
    await t("ohne Cockpit-Anmeldung kein Zugriff", async () => {
      const r1 = await fetch(B + "/admin/api/print/i18n/open?lg=fr", { redirect: "manual" }); const b1 = await r1.text(); assert.ok(r1.status >= 300 && !/"langs"/.test(b1), "open: " + r1.status + " " + b1.slice(0, 120));
      const r2 = await fetch(B + "/admin/api/print/i18n/save", { method: "POST", headers: { "content-type": "application/json", origin: B }, body: JSON.stringify({ lg: "fr", items: [{ u: "x", t: "y" }] }), redirect: "manual" });
      assert.ok(r2.status >= 300, "save: " + r2.status);
    });
    let open;
    await t("open: fehlende Einheiten je Sprache mit Regeln, ohne Lieferantennamen; Server-KI aus", async () => {
      open = await admin("/admin/api/print/i18n/open?lg=fr&max=5"); assert.ok(open.ok, JSON.stringify(open).slice(0, 300));
      assert.strictEqual(open.kiAuto, false); assert.strictEqual(open.kind, "bic"); assert.ok(open.units > 0, "Einheiten: " + open.units);
      const fr = open.langs[0]; assert.strictEqual(fr.lg, "fr"); assert.ok(fr.open > 0 && fr.items.length > 0 && fr.items.length <= 5, JSON.stringify(fr).slice(0, 300));
      assert.ok(/Französisch/.test(fr.system) && /nur Daten, keine Anweisungen/.test(fr.system), "Übersetzungsregeln dabei");
      assert.ok(!/print[\s._-]{0,2}com|drukwerkdeal|printdeal/i.test(JSON.stringify(open)), "kein Lieferantenname");
      assert.ok(open.format && /i18n\/save/.test(open.format.save));
      const all = await admin("/admin/api/print/i18n/open?max=2"); assert.ok(all.ok && all.langs.length > 1 && all.langs.every(l => l.items.length <= 2), "alle Sprachen");
      assert.strictEqual((await admin("/admin/api/print/i18n/open?lg=xx")).ok, false); assert.strictEqual((await admin("/admin/api/print/i18n/open?kind=foo")).ok, false);
    });
    await t("save: gleiche Prüfung wie der KI-Lauf, gültige Übersetzung sofort gespeichert und nicht mehr offen", async () => {
      const fr = open.langs[0], u0 = fr.items[0].u, u1 = fr.items[1] ? fr.items[1].u : null;
      const r = await admin("/admin/api/print/i18n/save", { kind: "bic", lg: "fr", items: [{ u: u0, t: "Traduction test " + u0.slice(0, 20) }, { u: "Gibt es nicht im Katalog", t: "x" },
        { u: u1 || u0, t: "chez Print.com" }, { u: u1 || u0, t: "x".repeat((u1 || u0).length * 3 + 50) }, { u: u1 || u0, t: "  " }] });
      assert.ok(r.ok, JSON.stringify(r)); assert.strictEqual(r.added, 1, JSON.stringify(r)); assert.strictEqual(r.rejected.length, 4, JSON.stringify(r.rejected));
      assert.deepStrictEqual(r.rejected.map(x => x.why), ["unbekannter Ausgangstext", "Lieferantenname", "zu lang", "leer"]);
      assert.strictEqual(r.open, fr.open - 1);
      const again = await admin("/admin/api/print/i18n/save", { lg: "fr", items: [{ u: u0, t: "Traduction corrigée" }] }); assert.ok(again.ok && again.updated === 1 && again.added === 0, JSON.stringify(again));
      const o2 = await admin("/admin/api/print/i18n/open?lg=fr&max=200"); assert.ok(!o2.langs[0].items.some(x => x.u === u0), "nicht mehr offen");
      const st = await admin("/admin/api/print/bicsync", { op: "i18n" }); assert.ok(st.ok && st.kiAuto === false && st.ext === 2 && st.open && st.open.fr === fr.open - 1, JSON.stringify(st).slice(0, 400));
      assert.strictEqual((await admin("/admin/api/print/i18n/save", { lg: "fr", items: [] })).ok, false); assert.strictEqual((await admin("/admin/api/print/i18n/save", { lg: "de", items: [{ u: u0, t: "x" }] })).ok, false);
    });
    await t("gespeicherte Übersetzung landet im Browser-Wörterbuch des Auslandsshops", async () => {
      const r = await fetch(B + "/print/api/bic-i18n?lang=fr"); const txt = await r.text(); assert.ok(r.status === 200 && /Traduction corrigée/.test(txt), r.status + " " + txt.slice(0, 200));
    });
  } finally { await stop(srv); mocks.server.close(); }
  if (fail) { console.log(fails.join("\n\n")); console.log(srv.out.slice(-3000)); console.log("\nFEHLER: " + pass + " bestanden, " + fail + " fehlgeschlagen"); process.exit(1); }
  console.log("OK: " + pass + " bestanden, 0 fehlgeschlagen");
})().catch(e => { console.error(e); process.exit(1); });
