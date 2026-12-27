"use strict";
const test = require("node:test"), assert = require("assert"), crypto = require("crypto"), A = require("../push-apns.js");
const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const env = { APNS_KEY: privateKey.export({ type: "pkcs8", format: "pem" }).replace(/\n/g, "\\n"), APNS_KEY_ID: "TESTKEY123" };
const E = "https://api.sandbox.push.apple.com/3/device/" + "ab".repeat(32), M = { title: "Mail: Muster", body: "Hallo", url: "/admin#post", tag: "mail-" + "x".repeat(200) };
test("nur echte Apple-Adressen", () => { assert.ok(A.parse(E)); for (const x of ["https://evil.test/3/device/" + "ab".repeat(32), E + "/../x", "", null, "http" + E.slice(5)]) assert.equal(A.parse(x), null); });
test("Anmeldung ist gültig signiert", () => { const [h, p, s] = A.jwt(env).split("."); assert.ok(crypto.verify("sha256", Buffer.from(h + "." + p), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"))); assert.equal(JSON.parse(Buffer.from(p, "base64url")).iss, "UXKAX637DD"); });
test("ohne Schlüssel klare Meldung, nichts gesendet", async () => { let n = 0; const r = await A.send(E, "mail", M, {}, async () => { n++; }); assert.match(r.error, /Schlüssel fehlt/); assert.equal(n, 0); });
test("sendet Titel, Text und Ziel", async () => { let c; const r = await A.send(E, "mail", M, env, async (o, t, h, b) => { c = { o, h, b: JSON.parse(b) }; return { status: 200 }; }); assert.ok(r.ok && !r.endpoint); assert.equal(c.b.url, "/admin#post"); assert.equal(c.b.aps.alert.title, M.title); assert.ok(c.h["apns-collapse-id"].length <= 64); });
test("falscher Apple-Dienst: wechselt und merkt es sich", async () => { const r = await A.send(E, "mail", M, env, async o => (/sandbox/.test(o) ? { status: 400, reason: "BadDeviceToken" } : { status: 200 })); assert.ok(r.ok); assert.ok(!/sandbox/.test(r.endpoint)); });
test("abgemeldet = entfernen, anderer Fehler = behalten", async () => { assert.ok((await A.send(E, "mail", M, env, async () => ({ status: 410, reason: "Unregistered" }))).dead); const r = await A.send(E, "mail", M, env, async () => ({ status: 403, reason: "InvalidProviderToken" })); assert.ok(!r.dead && /403/.test(r.error)); });
test("push.js: App-Gerät anmelden, Thema beachten, abgemeldetes entfernen", async () => {
  let st = null; const P = require("../push.js")({ getMeta: async () => st, setMeta: async (k, v) => { st = v; } });
  await P.subscribe({ endpoint: E, keys: {} }, "iPhone (Cockpit-App)", ["mail"]); assert.deepEqual((await P.status(E)).mine.topics, ["mail"]);
  const orig = A.send; let calls = 0; A.send = async () => { calls++; return { dead: true }; };
  try { assert.equal(await P.send("fin", M), 0); assert.equal(calls, 0); assert.equal(await P.send("mail", M), 0); assert.equal(calls, 1); assert.equal((await P.status(E)).mine, null); } finally { A.send = orig; }
  await assert.rejects(P.subscribe({ endpoint: "https://evil.test/x" }, "x", ["mail"]));
});
