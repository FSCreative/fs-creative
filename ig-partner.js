/* Instagram-Anmeldung für Kundenseiten über die Meta-App des Cockpits (z. B. Gewinnspiel auf flaesch.at).
   Der App-Geheimschlüssel bleibt im Cockpit; die Kundenseite bekommt nur den Zugang zum Konto, mit dem sich ihr Admin selbst anmeldet.
   Ablauf: Kundenseite → GET /partner/instagram/start?ziel&state&challenge → Instagram → Rückkehr auf die schon eingetragene Adresse
   /admin/api/mkt/oauth/callback (state beginnt mit „p1.“) → Kundenseite mit Einmal-Code → POST /partner/instagram/token {code, verifier} → Zugang.
   challenge = base64url(SHA-256(verifier)): Mit dem Einmal-Code allein kann niemand etwas anfangen. Hier wird kein Zugang dauerhaft gespeichert. */
"use strict";
const crypto = require("crypto");

// Nur diese Seiten dürfen die Anmeldung nutzen; zurück geht es immer an die feste Adresse.
const ZIELE = { lerch: { zurueck: "https://flaesch.at/api/admin/instagram/callback" } };
const SCOPE = "instagram_business_basic,instagram_business_manage_comments";
const LOGIN_MS = 15 * 60e3, CODE_MS = 2 * 60e3;

module.exports = function (D) {   // D: { send, secret, publisher (mkt-publish.js), appCfg(provider), ziele? }
  const ziele = D.ziele || ZIELE, KEY = crypto.createHash("sha256").update("ig-partner|" + String(D.secret || "")).digest();
  const sha = x => crypto.createHash("sha256").update(x).digest("base64url"), sign = x => crypto.createHmac("sha256", KEY).update(x).digest("base64url");
  const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const CODES = new Map();   // Einmal-Code (Hash) → { ziel, challenge, zugang, bis }
  const json = (res, code, o) => D.send(res, code, JSON.stringify(o), "application/json; charset=utf-8", { "Cache-Control": "no-store" });
  const go = (res, url) => D.send(res, 302, "", "text/plain", { Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  const ziel = k => Object.prototype.hasOwnProperty.call(ziele, k) ? ziele[k] : null;
  const bereit = () => { const c = D.appCfg("instagram"); return !!(D.secret && c.clientId && c.secret); };

  function pack(o) { const b = Buffer.from(JSON.stringify(o)).toString("base64url"); return "p1." + b + "." + sign(b); }
  function unpack(st) {
    const m = String(st || "").match(/^p1\.([\w-]+)\.([\w-]+)$/); if (!m || !same(m[2], sign(m[1]))) return null;
    try { const o = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8")); return o.bis > Date.now() && ziel(o.ziel) ? o : null; } catch (e) { return null; }
  }
  function body(req) {
    return new Promise((resolve, reject) => { const ch = []; let n = 0; req.on("data", c => { n += c.length; if (n > 4000) { reject(new Error("zu groß")); req.destroy(); } else ch.push(c); });
      req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(ch).toString("utf8")) || {}); } catch (e) { reject(e); } }); req.on("error", reject); });
  }

  const isCallback = u => /^p1\./.test(u.searchParams.get("state") || "");
  async function callback(res, u) {
    const o = unpack(u.searchParams.get("state")); if (!o) return D.send(res, 400, "Die Anmeldung ist abgelaufen. Bitte auf deiner Seite noch einmal starten.", "text/plain; charset=utf-8", { "Cache-Control": "no-store" });
    const back = q => go(res, ziel(o.ziel).zurueck + "?" + new URLSearchParams(Object.assign({ state: o.state }, q)));
    const code = u.searchParams.get("code"); if (!code) return back({ error: u.searchParams.get("error") === "access_denied" ? "abgebrochen" : "fehler" });
    try {
      const r = (await D.publisher.exchange("instagram", D.appCfg("instagram"), code))[0];
      const now = Date.now(); for (const [k, v] of CODES) if (v.bis < now) CODES.delete(k);
      const einmal = crypto.randomBytes(32).toString("base64url");
      CODES.set(sha(einmal), { ziel: o.ziel, challenge: o.challenge, bis: now + CODE_MS,
        zugang: { token: r.tok.access, username: String(r.account.handle || "").replace(/^@/, ""), ablauf: Date.parse(r.tok.expiresAt) } });
      return back({ code: einmal });
    } catch (e) { console.error("ig-partner:", o.ziel, String(e && e.message || e).slice(0, 200)); return back({ error: "fehler" }); }
  }

  async function handlePublic(req, res, u, p) {
    if (p === "/partner/instagram/status" && req.method === "GET") return json(res, 200, { bereit: !!ziel(u.searchParams.get("ziel")) && bereit() });
    if (p === "/partner/instagram/start" && req.method === "GET") {
      const k = u.searchParams.get("ziel") || "", state = u.searchParams.get("state") || "", challenge = u.searchParams.get("challenge") || "";
      if (!ziel(k) || !/^[\w-]{20,100}$/.test(state) || !/^[\w-]{43}$/.test(challenge)) return json(res, 400, { error: "Ungültige Anfrage" });
      if (!bereit()) return json(res, 503, { error: "Instagram ist nicht eingerichtet" });
      const c = D.appCfg("instagram");
      // Am iPhone fängt die Instagram-App /oauth/authorize ab („Das gesuchte Profil existiert nicht“). #weblink ist die von Instagram vorgesehene
      // Ausnahme (apple-app-site-association, dort ist auch nur die Adresse mit Schrägstrich am Ende ausgenommen) und bleibt bei allen Weiterleitungen erhalten; die Anmeldung läuft damit im Browser.
      return go(res, D.publisher.authUrl("instagram", { clientId: c.clientId, redirect: c.redirect, scope: SCOPE, state: pack({ ziel: k, state, challenge, bis: Date.now() + LOGIN_MS }) }).replace("/oauth/authorize?", "/oauth/authorize/?") + "#weblink");
    }
    if (p === "/partner/instagram/token" && req.method === "POST") {
      let b; try { b = await body(req); } catch (e) { return json(res, 400, { error: "Ungültige Anfrage" }); }
      const h = sha(String(b.code || "")), v = CODES.get(h); CODES.delete(h);   // jeder Code gilt genau einmal, auch bei falschem verifier
      if (!v || v.bis < Date.now() || !same(v.challenge, sha(String(b.verifier || "")))) return json(res, 400, { error: "Anmeldung abgelaufen" });
      return json(res, 200, v.zugang);
    }
    return json(res, 404, { error: "Nicht gefunden" });
  }
  return { handlePublic, isCallback, callback };
};
