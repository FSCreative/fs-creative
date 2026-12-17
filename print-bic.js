"use strict";
/* BIC Graphic Europe API „Chameleon“ v2.4 (Simon 17.12.2026: Händlerkonto + API-Zugang) – Werbefeuerzeuge J26/J23 direkt beim Hersteller.
   Zugang nur aus der Umgebung (in Railway von Simon gesetzt, nie im Code): BIC_API_CLIENT_ID, BIC_API_CLIENT_SECRET, BIC_API_USER, BIC_API_PASSWORD
   (OAuth 2.0 Password Grant laut Integration Guide), optional BIC_API_BASE (Test-/Produktionshost, Standard api.bicgraphic.com).
   Endpunkte: POST /oauth/v2/token | /oauth/v2/refresh, GET /api/products[/{id}?preconfigured=true&include=prices&pricingMethod=standard],
   GET /api/stocks[/{SkuID}], POST/GET /api/order_integrations[/{id}], GET /api/orders[/{id}], PATCH …/artwork/{artworkId}/approve|refuse. */
const BASE = () => String(process.env.BIC_API_BASE || "https://api.bicgraphic.com").replace(/\/+$/, "");
const KEYS = ["BIC_API_CLIENT_ID", "BIC_API_CLIENT_SECRET", "BIC_API_USER", "BIC_API_PASSWORD"];
const missing = () => KEYS.filter(k => !process.env[k]);
const on = () => !missing().length;
let TOK = null;   // { access, refresh, until }

async function call(method, path, opt) {
  opt = opt || {};
  const r = await fetch(BASE() + path, { method, headers: Object.assign({ Accept: "application/json" }, opt.headers || {}), body: opt.body, signal: AbortSignal.timeout(opt.timeout || 30000) });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { j = { raw: txt.slice(0, 500) }; }
  if (!r.ok) {
    const msg = (j && (j.detail || j.error_description || j.message || j.title || j.error)) || ("Fehler " + r.status);
    throw Object.assign(new Error("BIC: " + String(msg).slice(0, 300)), { status: r.status, detail: j });
  }
  return j;
}
async function token() {
  if (TOK && TOK.until > Date.now() + 30000) return TOK.access;
  if (!on()) throw Object.assign(new Error("BIC-API ist noch nicht verbunden (fehlt in Railway: " + missing().join(", ") + ")"), { status: 503 });
  const form = (o) => ({ headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
  let j = null;
  if (TOK && TOK.refresh) {   // abgelaufen: zuerst mit dem Refresh-Token erneuern
    try { j = await call("POST", "/oauth/v2/refresh", form({ grant_type: "refresh_token", client_id: process.env.BIC_API_CLIENT_ID, client_secret: process.env.BIC_API_CLIENT_SECRET, refresh_token: TOK.refresh })); }
    catch (e) { j = null; }
  }
  if (!j || !j.access_token) j = await call("POST", "/oauth/v2/token", form({ grant_type: "password", client_id: process.env.BIC_API_CLIENT_ID, client_secret: process.env.BIC_API_CLIENT_SECRET, username: process.env.BIC_API_USER, password: process.env.BIC_API_PASSWORD }));
  if (!j || !j.access_token) throw new Error("BIC: kein Zugriffsschlüssel erhalten");
  TOK = { access: j.access_token, refresh: j.refresh_token || null, until: Date.now() + Math.max(60, +j.expires_in || 3600) * 1000 };
  return TOK.access;
}
async function api(method, path, body, opt) {
  opt = opt || {};
  const go = async () => call(method, path, { timeout: opt.timeout, headers: Object.assign({ Authorization: "Bearer " + await token() }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined });
  try { return await go(); }
  catch (e) { if (e.status === 401) { TOK = null; return go(); } throw e; }
}
// Nur lesende Abfragen für die Prüfung im Cockpit – Bestellungen/Freigaben laufen nie über diesen Weg
const PROBE_OK = [/^GET \/api\/products(\?|$)/, /^GET \/api\/products\/[\w-]+(\?|$)/, /^GET \/api\/stocks(\?|$|\/[\w-]+(\?|$))/, /^GET \/api\/orders(\?|$|\/[\w-]+(\?|$))/, /^GET \/api\/order_integrations(\?|$|\/[\w-]+(\?|$))/];
const probeAllowed = (method, path) => PROBE_OK.some(rx => rx.test(String(method).toUpperCase() + " " + String(path)));
// Produktdetail mit Händler-Einkaufspreisen und fertig konfigurierten Varianten (Gehäusefarben)
const product = id => api("GET", "/api/products/" + encodeURIComponent(id) + "?preconfigured=true&include=prices&pricingMethod=standard");
const products = code => api("GET", "/api/products" + (code ? "?productCode=" + encodeURIComponent(code) : ""));
const integration = id => api("GET", "/api/order_integrations/" + encodeURIComponent(id));
const order = id => api("GET", "/api/orders/" + encodeURIComponent(id));
module.exports = { on, missing, api, probeAllowed, product, products, integration, order };
