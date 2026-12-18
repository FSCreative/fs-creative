"use strict";
/* Printful-Anbindung (Simon 07.12.2026: bestickte Flexfit-Caps) – Schlüssel nur aus der Umgebung (PRINTFUL_TOKEN, in Railway gesetzt), nie im Code.
   Store-Token (ein Shop „FS Creative Druckshop“, Typ API). Preise in EUR über die v2-Katalog-API, Versand über /shipping/rates. */
const BASE = process.env.PRINTFUL_BASE || "https://api.printful.com";   // PRINTFUL_BASE nur für Tests (Attrappe)
const on = () => !!process.env.PRINTFUL_TOKEN;
async function pf(method, path, body, opt) {
  const t = process.env.PRINTFUL_TOKEN; if (!t) throw Object.assign(new Error("Printful ist noch nicht verbunden (PRINTFUL_TOKEN fehlt)"), { status: 503 });
  const r = await fetch(BASE + path, { method, headers: Object.assign({ Authorization: "Bearer " + t, "Content-Type": "application/json" }, (opt && opt.headers) || {}), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout((opt && opt.timeout) || 25000) });
  const txt = await r.text(); let j = {}; try { j = JSON.parse(txt); } catch (e) { j = { raw: txt.slice(0, 500) }; }
  if (!r.ok) throw Object.assign(new Error("Printful: " + ((j.error && (j.error.message || j.error.reason)) || (typeof j.result === "string" ? j.result : "") || ("Fehler " + r.status))), { status: r.status, detail: j });
  return j.result !== undefined ? j.result : j.data !== undefined ? j : j;
}
// Nur lesende Abfragen bzw. Kostenschätzung für die Admin-Prüfung – keine Bestellung möglich
const PROBE_OK = [/^GET \/(stores|store)(\/|$|\?)/, /^GET \/webhooks(\?|$)/, /^GET \/orders(\?|$)/, /^POST \/shipping\/rates$/, /^POST \/v2\/shipping-rates$/, /^GET \/v2\/catalog-products\/\d+(\/prices|\/availability|\/catalog-variants)?(\?|$)/, /^GET \/v2\/catalog-variants\/\d+\/prices(\?|$)/, /^GET \/products\/\d+(\?|$)/,
  /^POST \/shipping\/rates$/, /^POST \/orders\/estimate-costs$/, /^GET \/orders(\?|$|\/@?[\w-]+$)/, /^GET \/v2\/stores(\?|$)/,
  /^GET \/v2\/catalog-products\/\d+\/(images|mockup-templates|mockup-styles)(\?|$)/, /^GET \/mockup-generator\/printfiles\/\d+(\?|$)/,
  /^GET \/v2\/catalog-products(\?|$)/, /^GET \/v2\/catalog-categories(\/\d+)?(\?|$)/];
const probeAllowed = (method, path) => PROBE_OK.some(rx => rx.test(String(method).toUpperCase() + " " + String(path)));
// Auftrag anlegen (Simon 07.12.2026: „An Printful senden“ im Cockpit = Freigabe). Erst als Entwurf (Printful prüft Varianten, Dateien, Optionen), dann bestätigen
// (Printful bucht den Einkauf über die hinterlegte Zahlungsart ab und produziert). external_id = Bestell-ID im Shop.
async function createOrder(body, confirm) {
  const r = await pf("POST", "/orders", body);
  if (!confirm) return r;
  try { return await pf("POST", "/orders/" + encodeURIComponent(r.id) + "/confirm", {}); }
  catch (e) { e.draft = r; throw e; }
}
const getOrder = id => pf("GET", "/orders/" + encodeURIComponent(id));
// Webhook für Versand/Probleme einrichten (überschreibt die bisherige Webhook-Konfiguration des Stores)
const setWebhook = (url, types) => pf("POST", "/webhooks", { url, types });
// Täglicher Abgleich der Caps (Simon 18.12.2026): nur lesende Katalog-Abfragen (Preise in EUR für Europa, Verfügbarkeit je Variante) – nie Aufträge oder Einstellungen
async function catalogPrices(id) {
  const p = "/v2/catalog-products/" + encodeURIComponent(+id) + "/prices";
  try { return await pf("GET", p + "?currency=EUR&selling_region_name=europe"); }
  catch (e) { if (e.status === 400 || e.status === 422) return pf("GET", p + "?currency=EUR"); throw e; }   // Region unbekannt → Standardregion des Stores
}
const catalogAvail = id => pf("GET", "/v2/catalog-products/" + encodeURIComponent(+id) + "/availability");
module.exports = { on, pf, probeAllowed, createOrder, getOrder, setWebhook, catalogPrices, catalogAvail };
