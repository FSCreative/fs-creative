"use strict";
/* Probedruck mit Gutschrift (Simon 22.12.2026): Der Kunde bestellt genau 1 Stück mit Wasserzeichen; der bezahlte Betrag wird bei der Auflage
   desselben Produkts wieder abgezogen – einmal, als eigene Rechnungszeile. Die Gutschrift liegt als Code in print_vouchers (credit statt pct). */
const r2 = n => Math.round((+n || 0) * 100) / 100;
const isSample = sel => /^sample_/.test(String((sel || {}).sample || ""));
// Kein Probedruck bei Leinwand und nie über 30 € inkl. USt = 25 € netto (Simon 22.12.2026: „nicht bei den großen Werbeartikeln“)
const MAX_NET = 25, noProbe = txt => /canvas|leinwand/i.test(String(txt || ""));
const tooDear = (sel, net) => isSample(sel) && net > MAX_NET + 0.004;
/* Druckprodukte ohne eigene Muster-Option (Simon 22.12.2026: „auch bei Printprodukten, die den Druck von 1 Stk erlauben“): ganz normaler Druck von 1 Stück ohne Wasserzeichen.
   „sample_single“ gibt es nur im Shop; sets: [] sorgt dafür, dass die Option nie an den Hersteller geht. */
const PRINT_MAINS = ["paper-print", "stickers-tapes"];
function singleProp(main, txt, printed, qty) {
  if (PRINT_MAINS.indexOf(main) < 0 || !printed || noProbe(txt) || /lookbook|muster/i.test(txt) || !(qty || []).some(q => (q.ranges || []).some(g => +g.min === 1))) return null;
  return { slug: "sample", title: "Probedruck", sets: [], options: [{ slug: "none", name: "Kein Probedruck", w: null, h: null }, { slug: "sample_single", name: "Probedruck", w: null, h: null, desc: "Genau 1 Stück in deiner Ausführung. Den bezahlten Betrag ziehen wir bei der Bestellung der Auflage wieder ab." }] };
}
const MIN_NET = 100;   // Gutschrift erst ab 100 € netto Auflage (Simon 22.12.2026: sonst zahlen wir bei kleinen Aufträgen drauf) – steht im Code selbst, ältere Codes ohne min gelten weiter
const FIRMS = "Einen Probedruck gibt es nur für Firmen – bitte „Firma“ oder „Kein Probedruck“ wählen.";   // Simon 22.12.2026
const svcOf = (p, k) => ["checkFee", "protectFee", "designFee"].reduce((a, f) => a + (p[f] ? +p[f][k] || 0 : 0), 0);   // Zusatzleistungen: weder gutgeschrieben noch angerechnet
const plusYear = d => (+d.slice(0, 4) + 1) + d.slice(4);
const refunded = o => { const P = o.payment || {}, l = (P.refunds || []).concat(P.refund ? [P.refund] : []).filter(x => x && ["failed", "canceled"].indexOf(x.status) < 0); return l.reduce((a, x) => a + (+x.amount || 0), 0) > 0.004 || (P.refund && ["failed", "canceled"].indexOf(P.refund.status) < 0); };
// Gutschrift zu einem bezahlten bzw. auf Rechnung bestellten Probedruck; null = keine
function creditOf(o, today, code) {
  if (!o || !isSample(o.sel) || o.probe || !o.price || (o.payment && o.payment.method === "intern")) return null;
  const net = r2(o.price.net - svcOf(o.price, "net")), gross = r2(o.price.gross - svcOf(o.price, "gross")); if (!(net > 0)) return null;
  return { code, credit: { net, gross, rate: +o.price.rate || 0, product: o.product.key, title: String(o.product.title || "").replace(/ \(Probedruck\)$/, ""), nr: o.nr, order: o.id, min: MIN_NET }, until: plusYear(today), active: true, maxUses: 1, used: 0, usedBy: [], perCustomer: false, banner: false, note: "Probedruck " + o.nr };
}
// Gilt die Gutschrift noch? src = Probedruck-Bestellung, used = Bestellung, in der sie schon steckt. "" = ja, sonst Grund
function creditErr(v, src, used, now) {
  if (!src || ["rejected", "payment_failed", "pending_payment"].indexOf(src.status) > -1 || refunded(src)) return "Diese Probedruck-Gutschrift ist nicht mehr gültig.";
  if (used && !(["rejected", "payment_failed"].indexOf(used.status) > -1 || (used.status === "pending_payment" && (now || Date.now()) - Date.parse(used.createdAt || 0) > 30 * 60e3))) return "Diese Probedruck-Gutschrift wurde schon eingelöst.";
  return "";
}
const matches = (c, key, sel, copies) => key === c.product && !isSample(sel) && +copies > 1;   // Auflage = ab 2 Stück (sonst gäbe es das zweite Einzelstück gratis)
const wrong = c => Object.assign(new Error(c.min ? "Die Probedruck-Gutschrift gilt für die Auflage desselben Produkts ab " + c.min + " € netto." : "Die Probedruck-Gutschrift gilt nur für die Auflage desselben Produkts ab 2 Stück."), { status: 400 });
// Betrag für eine Position (Produktpreis netto prodNet, Steuersatz rate): nie mehr als der Preis der Auflage, 1 € netto bleibt übrig
function amount(c, prodNet, rate) { const net = r2(Math.min(c.net, prodNet - 1)); if (!(net > 0)) return null; const gross = net === c.net && +rate === +c.rate ? c.gross : r2(net * (1 + (+rate || 0) / 100)); return { net, gross, vat: r2(gross - net) }; }
// zieht die Gutschrift von der ersten passenden Bestellung des Warenkorbs ab
function apply(orders, v) {
  const c = v.credit, o = orders.find(x => matches(c, x.product.key, x.sel, x.copies) && r2(x.price.net - svcOf(x.price, "net")) >= (+c.min || 0)); if (!o) throw wrong(c);
  const p = o.price, a = amount(c, r2(p.net - svcOf(p, "net")), p.rate); if (!a) throw wrong(c);
  p.credit = Object.assign({ code: v.code, nr: c.nr }, a); p.net = r2(p.net - a.net); p.gross = r2(p.gross - a.gross); p.vat = r2(p.gross - p.net); p.margin = r2((p.margin || 0) - a.net);
  return o;
}
const invLine = (p, pre) => (p.credit ? [{ name: (pre || "") + "Gutschrift Probedruck " + p.credit.nr, text: "Bereits bezahlter Probedruck, auf diese Bestellung angerechnet", qty: 1, priceGross: r2(-p.credit.gross), taxRate: p.rate }] : []);
const publicOf = v => (v && v.credit ? { code: v.code, credit: { net: v.credit.net, gross: v.credit.gross, rate: v.credit.rate, product: v.credit.product, title: v.credit.title, min: v.credit.min || 0 } } : null);
module.exports = { FIRMS, singleProp, isSample, noProbe, tooDear, creditOf, creditErr, apply, amount, invLine, publicOf, matches };
