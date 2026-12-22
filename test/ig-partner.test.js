/* Instagram-Anmeldung für Kundenseiten (ig-partner.js) gegen die Plattform-Attrappe und über den echten Server-Weg der Rückkehr-Adresse. */
"use strict";
const assert = require("assert"), http = require("http"), crypto = require("crypto"), path = require("path");
const ROOT = path.join(__dirname, "..");
let pass = 0, fail = 0; async function t(n, f) { try { await f(); pass++; } catch (e) { fail++; console.log("FEHLER " + n + "\n    " + (e && e.stack || e)); } }
const listen = s => new Promise(r => s.listen(0, "127.0.0.1", () => r("http://127.0.0.1:" + s.address().port)));
(async () => {
  const mock = require("./social-mock.js")(), MB = await listen(mock.server);
  const pub = require(path.join(ROOT, "mkt-publish.js"))({ base: { igAuth: MB + "/igauth", igToken: MB + "/igapi/oauth/access_token", ig: MB + "/ig" } });
  let app = { clientId: "ig-app-1", secret: "ig-geheim", redirect: "https://cockpit.example/admin/api/mkt/oauth/callback" };
  const send = (r, c, b, ty, h) => { r.writeHead(c, Object.assign({ "Content-Type": ty }, h || {})); r.end(b); };
  const IGP = require(path.join(ROOT, "ig-partner.js"))({ send, secret: "s", publisher: pub, appCfg: () => app });
  const srv = http.createServer((q, s) => { const u = new URL(q.url, "http://x"); return u.pathname === "/admin/api/mkt/oauth/callback" ? (IGP.isCallback(u) ? IGP.callback(s, u) : send(s, 302, "", "text/plain", { Location: "/admin/login" })) : IGP.handlePublic(q, s, u, u.pathname); }), B = await listen(srv);
  const get = p => fetch(B + p, { redirect: "manual" }), verifier = "v".repeat(50), challenge = crypto.createHash("sha256").update(verifier).digest("base64url"), state = "a".repeat(48);
  const start = (o) => get("/partner/instagram/start?" + new URLSearchParams(Object.assign({ ziel: "lerch", state, challenge }, o)));
  const login = async (code) => { const a = new URL((await start()).headers.get("location")); return get("/admin/api/mkt/oauth/callback?" + new URLSearchParams(Object.assign({ state: a.searchParams.get("state") }, code || { code: "code-ig" }))); };
  const token = b => fetch(B + "/partner/instagram/token", { method: "POST", body: JSON.stringify(b) });

  await t("Bereit nur für bekannte Seiten und mit App-Zugang", async () => {
    assert.strictEqual((await (await get("/partner/instagram/status?ziel=lerch")).json()).bereit, true);
    assert.strictEqual((await (await get("/partner/instagram/status?ziel=fremd")).json()).bereit, false);
    assert.strictEqual((await (await get("/partner/instagram/status?ziel=constructor")).json()).bereit, false);
    const a = app; app = { clientId: "", secret: "" }; assert.strictEqual((await (await get("/partner/instagram/status?ziel=lerch")).json()).bereit, false); assert.strictEqual((await start()).status, 503); app = a;
  });
  await t("Start: nur lesende Rechte, kein Geheimnis in der Adresse, falsche Angaben abgelehnt", async () => {
    const r = await start(), l = r.headers.get("location"), a = new URL(l); assert.strictEqual(r.status, 302);
    assert.strictEqual(a.searchParams.get("scope"), "instagram_business_basic,instagram_business_manage_comments"); assert.strictEqual(a.searchParams.get("redirect_uri"), app.redirect); assert.ok(l.indexOf("ig-geheim") < 0); assert.strictEqual(a.hash, "#weblink", "öffnet am iPhone nicht die App");
    for (const o of [{ ziel: "fremd" }, { state: "x" }, { challenge: "kurz" }]) assert.strictEqual((await start(o)).status, 400);
  });
  await t("Ganzer Weg: zurück nur zu flaesch.at, Zugang nur mit verifier und nur einmal", async () => {
    const l = new URL((await login()).headers.get("location")); assert.strictEqual(l.origin + l.pathname, "https://flaesch.at/api/admin/instagram/callback");
    assert.strictEqual(l.searchParams.get("state"), state); assert.ok(l.href.indexOf("ig-long") < 0, "kein Zugang in der Adresse");
    const code = l.searchParams.get("code"), r = await token({ code, verifier }), j = await r.json();
    assert.strictEqual(r.status, 200); assert.ok(/^ig-long/.test(j.token)); assert.strictEqual(j.username, "kochdu.at"); assert.ok(j.ablauf > Date.now() + 30 * 864e5);
    assert.strictEqual((await token({ code, verifier })).status, 400);
  });
  await t("Falscher verifier: abgelehnt und Code verbraucht", async () => {
    const code = new URL((await login()).headers.get("location")).searchParams.get("code");
    assert.strictEqual((await token({ code, verifier: "falsch" })).status, 400); assert.strictEqual((await token({ code, verifier })).status, 400); assert.strictEqual((await token({})).status, 400);
  });
  await t("Abbruch und Fehler kommen als Meldung zurück", async () => {
    assert.strictEqual(new URL((await login({ error: "access_denied" })).headers.get("location")).searchParams.get("error"), "abgebrochen");
    assert.strictEqual(new URL((await login({ code: "falsch" })).headers.get("location")).searchParams.get("error"), "fehler");
  });
  await t("Gefälschter state abgelehnt, normale Cockpit-Rückkehr unberührt", async () => {
    const a = new URL((await start()).headers.get("location")).searchParams.get("state").split(".");
    const f = Buffer.from(JSON.stringify({ ziel: "lerch", state, challenge, bis: Date.now() + 1e9 })).toString("base64url");
    assert.strictEqual((await get("/admin/api/mkt/oauth/callback?code=code-ig&state=p1." + f + "." + a[2])).status, 400);
    assert.strictEqual((await get("/admin/api/mkt/oauth/callback?code=code-ig&state=abc")).headers.get("location"), "/admin/login");
  });
  console.log("ig-partner: " + pass + " ok, " + fail + " Fehler"); process.exit(fail ? 1 : 0);
})();
