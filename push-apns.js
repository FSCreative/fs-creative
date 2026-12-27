"use strict";
// Mitteilungen an die eigene iPhone-App (Simon 26.12.2026): direkt an Apple (APNs), weil Web Push in einer App-Hülle nicht geht.
// Railway: APNS_KEY (Inhalt der .p8-Datei), APNS_KEY_ID; APNS_TEAM_ID nur bei anderem Team. Ohne Schlüssel wird nichts gesendet.
const http2 = require("http2"), crypto = require("crypto");
const TOPIC = "at.fscreative.cockpit";
const RX = /^https:\/\/(api(?:\.sandbox)?\.push\.apple\.com)\/3\/device\/([0-9a-f]{64,200})$/;
const parse = e => { const m = RX.exec(String(e || "")); return m ? { host: m[1], token: m[2] } : null; };
const other = h => (h === "api.push.apple.com" ? "api.sandbox.push.apple.com" : "api.push.apple.com");
const configured = env => !!(env.APNS_KEY && env.APNS_KEY_ID);
let JWT = null;   // Apple: höchstens alle 20 min neu, spätestens nach 60 min
function jwt(env, now) {
  const t = Math.floor((now || Date.now()) / 1000);
  if (JWT && JWT.kid === env.APNS_KEY_ID && t - JWT.at < 3000) return JWT.v;
  const b = o => Buffer.from(JSON.stringify(o)).toString("base64url");
  const h = b({ alg: "ES256", kid: env.APNS_KEY_ID }) + "." + b({ iss: env.APNS_TEAM_ID || "UXKAX637DD", iat: t });
  const v = h + "." + crypto.sign("sha256", Buffer.from(h), { key: String(env.APNS_KEY).replace(/\\n/g, "\n"), dsaEncoding: "ieee-p1363" }).toString("base64url");
  JWT = { v, at: t, kid: env.APNS_KEY_ID }; return v;
}
const payload = (topic, m) => JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: "default", "thread-id": topic }, url: m.url });
function post(origin, token, headers, body) {
  return new Promise((res, rej) => {
    const c = http2.connect(origin); let done = false;
    const end = (f, v) => { if (done) return; done = true; clearTimeout(t); c.destroy(); f(v); };
    const t = setTimeout(() => end(rej, new Error("Apple antwortet nicht")), 10000);
    c.on("error", e => end(rej, e));
    const r = c.request(Object.assign({ ":method": "POST", ":path": "/3/device/" + token }, headers)); let s = 0, d = "";
    r.setEncoding("utf8"); r.on("response", h => { s = h[":status"]; }); r.on("data", x => { d += x; }); r.on("error", e => end(rej, e));
    r.on("end", () => { let reason = ""; try { reason = JSON.parse(d).reason || ""; } catch (e) { } end(res, { status: s, reason }); });
    r.end(body);
  });
}
// → { ok, dead, error, endpoint } – endpoint nur, wenn das Gerät zum anderen Apple-Dienst gehört (USB-Installation = Sandbox)
async function send(endpoint, topic, m, env, _post) {
  env = env || process.env; const p = parse(endpoint);
  if (!p) return { error: "Ungültiges Gerät" };
  if (!configured(env)) return { error: "Apple-Schlüssel fehlt (APNS_KEY und APNS_KEY_ID in Railway)" };
  const headers = { authorization: "bearer " + jwt(env), "apns-topic": TOPIC, "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 3600),
    "apns-collapse-id": crypto.createHash("sha256").update(String(m.tag)).digest("hex").slice(0, 32) };
  const go = h => (_post || post)("https://" + h, p.token, headers, payload(topic, m));
  let host = p.host, r = await go(host);
  if (r.status === 400 && r.reason === "BadDeviceToken") { host = other(host); r = await go(host); }
  if (r.status === 200) return { ok: true, endpoint: host === p.host ? null : "https://" + host + "/3/device/" + p.token };
  if (r.status === 410 || r.reason === "BadDeviceToken") return { dead: true };
  return { error: "Apple meldet " + r.status + (r.reason ? " " + r.reason : "") };
}
module.exports = { parse, configured, jwt, payload, send };
