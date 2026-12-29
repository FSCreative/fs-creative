"use strict";
// Bankanbindung: Fehlertext enthält den genauen Grund der Bank (erfundene Daten, kein Netz)
const assert = require("assert"), crypto = require("crypto");
process.env.EB_APP_ID = "probe"; process.env.EB_PRIVATE_KEY = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
(async () => {
  for (const [body, want] of [
    [{ message: "Error interacting with ASPSP", code: 400, error: "ASPSP_ERROR", detail: "Wartung bis 14 Uhr" }, "Bank 400: Error interacting with ASPSP – Wartung bis 14 Uhr"],
    [{ message: "Error interacting with ASPSP", detail: { tppMessages: [{ code: "PROBE" }] } }, 'Bank 400: Error interacting with ASPSP – {"tppMessages":[{"code":"PROBE"}]}'],
    [{ message: "Nur Text" }, "Bank 400: Nur Text"], [{ message: "Gleich", detail: "Gleich" }, "Bank 400: Gleich"], [{}, "Bank 400: Fehler"]]) {
    const E = require("../fin-ebank.js")({ L: {}, getMeta: async () => null, setMeta: async () => {}, fetch: async () => ({ ok: false, status: 400, json: async () => body }) });
    await assert.rejects(E.ping(), (e) => { assert.strictEqual(e.message, want); assert.strictEqual(e.status, 400); return true; });
  }
  console.log("fin-ebank: 5 ok, 0 Fehler");
})().catch((e) => { console.error(e); process.exit(1); });
