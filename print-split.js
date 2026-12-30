"use strict";
/* Lieferung auf mehrere Adressen aufteilen (Simon 29.12.2026): eine Position, eine Zahlung, eine Rechnung – je Adresse eine eigene Sendung mit Stückzahl.
   Reine Funktionen ohne Netz und Datenbank; Adressprüfung und Adressumwandlung werden vom Shop-Server hereingereicht. */
const MAX = 10;
const FEE = 19;   // € netto je zusätzlicher Lieferadresse und Position – gleicher Wert in der Kasse (SPLIT_NET)
const bad = (msg, fields) => Object.assign(new Error(msg), { status: 400, fields: fields || ["Aufteilung"] });
const active = o => !!(o && Array.isArray(o.shipSplit) && o.shipSplit.length > 1);

// raw: [{ copies, company, firstName, lastName, street, zip, city, country, phone }] – liefert die geprüfte Liste oder null (nicht aufgeteilt)
// min = 1: Warenkorb mit mehreren Artikeln, bei dem ein Artikel ganz an eine der Adressen geht
function validate(raw, copies, validAddr, min) {
  const least = min === 1 ? 1 : 2;
  if (raw == null || (Array.isArray(raw) && !raw.length)) return null;
  if (!Array.isArray(raw)) throw bad("Die Aufteilung auf mehrere Adressen ist ungültig");
  if (raw.length < least) throw bad("Bitte mindestens zwei Lieferadressen angeben");
  if (raw.length > MAX) throw bad("Höchstens " + MAX + " Lieferadressen je Position möglich");
  const list = raw.map((r, i) => {
    const n = r && typeof r === "object" ? Number(r.copies) : NaN;
    if (!Number.isInteger(n) || n < 1) throw bad("Adresse " + (i + 1) + ": Bitte eine Stückzahl angeben");
    let a;
    try { a = validAddr(r); } catch (e) { throw Object.assign(new Error("Adresse " + (i + 1) + ": " + e.message), { status: 400, fields: e.fields || ["Aufteilung"] }); }
    if (!a) throw bad("Adresse " + (i + 1) + ": Bitte ausfüllen");
    return Object.assign({}, a, { copies: n });
  });
  const sum = list.reduce((s, x) => s + x.copies, 0);
  if (sum !== Number(copies)) throw bad("Die Stückzahlen ergeben zusammen " + sum + ", bestellt sind " + copies);
  if (list.some(x => x.country !== list[0].country)) throw bad("Alle Lieferadressen müssen im selben Land liegen");   // sonst verschiedene Steuerfälle auf einer Rechnung
  const key = x => ["company", "firstName", "lastName", "street", "zip", "city"].map(k => String(x[k] || "").trim().toLowerCase()).join("|");
  if (new Set(list.map(key)).size < list.length) throw bad("Eine Lieferadresse kommt doppelt vor – bitte die Stückzahlen zusammenlegen");
  return list;
}

// Was (noch) nicht aufgeteilt werden kann, bekommt eine klare Meldung statt einer falschen Lieferung
function blocked(o) {
  if (!o) return "";
  if (o.own) return "Dieses Produkt kann nur an eine Adresse geliefert werden";
  if (Array.isArray(o.motifs) && o.motifs.length > 1) return "Bei mehreren Motiven ist die Aufteilung auf mehrere Adressen nicht möglich";
  if (Array.isArray(o.variants) && o.variants.length) return "Bei verschiedenen Größen ist die Aufteilung auf mehrere Adressen nicht möglich";
  if (o.envelope && o.envelope.options) return "Mit Umschlägen ist die Aufteilung auf mehrere Adressen nicht möglich";
  return "";
}

// shipments[] für den Auftrag; ohne Aufteilung genau wie bisher eine Sendung mit der ganzen Menge
function shipments(o, addrOf, fallbackAddr) {
  if (!active(o)) return [{ address: fallbackAddr, copies: o.copies }];
  const sum = o.shipSplit.reduce((s, x) => s + (+x.copies || 0), 0);
  if (sum !== +o.copies) throw new Error((o.nr ? o.nr + ": " : "") + "Aufteilung (" + sum + ") passt nicht zur Menge (" + o.copies + ") – nicht gesendet");
  return o.shipSplit.map(x => ({ address: addrOf(x), copies: x.copies }));
}
// Lieferadressen im Warenkorb-Link (Simon 30.12.2026): [{ Adresse, n: [Stück je Position] }] – nur gekürzt, nicht geprüft, denn der Kunde kann ergänzen; geprüft wird beim Bestellen (validate)
function linkRows(raw, count) {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  return raw.slice(0, MAX).map(r => { r = r && typeof r === "object" ? r : {}; const a = {};
    ["company", "firstName", "lastName", "street", "zip", "city", "phone"].forEach(k => { a[k] = String(r[k] == null ? "" : r[k]).trim().slice(0, 100); });
    a.n = Array.from({ length: count }, (_, i) => { const v = Number((Array.isArray(r.n) ? r.n : [])[i]); return Number.isInteger(v) && v > 0 ? v : 0; });
    return a; });
}
const setWish = (items, wish) => { if (wish) items.forEach(it => (it.shipments || []).forEach(s => Object.assign(s, wish))); };
const clearWish = items => items.forEach(it => (it.shipments || []).forEach(s => { delete s.deliveryDate; delete s.method; }));

module.exports = { MAX, FEE, active, validate, blocked, shipments, linkRows, setWish, clearWish };
