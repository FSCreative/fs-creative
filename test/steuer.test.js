/* Steuer-Rechenkern: Prüfung gegen handgerechnete Kennzahlen (UStG/EStG, Formulare U30 2026, E1a/E2 2025).
   Aufruf: node test/steuer.test.js   (keine Abhängigkeiten; XML-Prüfung mit xmllint, falls vorhanden)
   Die Rohdaten haben die Form, die server.js steuerRaw() liefert (invoices/vouchers/creditNotes mit lines[]).
   Erwartungswerte sind aus dem Gesetz bzw. den Formularen gerechnet, nicht aus dem Code übernommen. */
"use strict";
const assert = require("assert");
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const S = require("../admin-cockpit/steuer-calc.js");

let pass = 0, fail = 0; const fails = [];
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; fails.push(name + "\n    " + (e && e.message || e)); } }
const near = (a, b, msg, eps) => assert.ok(Math.abs((+a || 0) - b) <= (eps || 0.005), (msg || "") + ": ist " + a + ", erwartet " + b);
const kz = (r, z, f) => ((r.K[z] || {})[f || "base"]) || 0;

// ---------- Bausteine (Form wie steuerRaw) ----------
let n = 0;
function inv(o) {
  const net = o.net, tax = o.tax == null ? Math.round(net * 20) / 100 : o.tax;
  return Object.assign({ id: "i" + (++n), nr: "RE-" + n, type: "RE", status: 200, date: "2026-07-01", delivery: null, payDate: null, taxType: "default", taxRule: "1", contact: "Kunde " + n, uid: "", country: "AT",
    net, tax, gross: Math.round((net + tax) * 100) / 100, paid: 0, enshrined: false, pays: undefined, lines: [{ rate: o.rate == null ? 20 : o.rate, net, tax, cat: "", catId: "", catType: "" }] }, o);
}
function vou(o) {
  const net = o.net, tax = o.tax || 0;
  return Object.assign({ id: "v" + (++n), date: "2026-07-01", delivery: null, payDate: null, status: 100, cd: "C", taxType: "default", taxRule: "9", supplier: "Lieferant " + n, supplierUid: "", supplierCountry: "AT", desc: "", net, tax, gross: Math.round((net + tax) * 100) / 100, paid: 0, enshrined: false, pays: undefined,
    lines: [{ rate: o.rate == null ? (net ? Math.round(tax / net * 1000) / 10 : 0) : o.rate, net, tax, cat: o.cat || "Software", catId: "", catType: o.catType || "" }] }, o);
}
// today fest: kein Voranmeldungszeitraum 2026 ist abgeschlossen (Nachhol-/Bereits-gemeldet-Logik nur in eigenen Tests)
const st0 = () => ({ docs: {}, uvaManual: {}, mapping: {}, jabInput: {}, uva: {}, trips: {}, settings: {}, today: "2026-01-01" });
const Q = (y, q) => ({ key: y + "-Q" + q, from: y + "-" + String(q * 3 - 2).padStart(2, "0") + "-01", to: y + "-" + String(q * 3).padStart(2, "0") + "-" + (q === 1 || q === 4 ? "31" : "30") });

/* ===================== (a)–(d) UVA Q3 2026 ===================== */
const I = {
  at20: inv({ net: 1000, tax: 200, date: "2026-07-10", delivery: "2026-07-05" }),
  multi: inv({ net: 800, tax: 133, date: "2026-08-01", delivery: "2026-08-01", lines: [{ rate: 20, net: 500, tax: 100 }, { rate: 10, net: 200, tax: 20 }, { rate: 13, net: 100, tax: 13 }] }),
  brutto: inv({ net: 100, tax: 20, date: "2026-08-05", lines: [{ rate: 20, net: 83.33, tax: 16.67 }, { rate: 20, net: 16.75, tax: 3.35 }] }),   // Bruttorechnung: Positionen aus Bruttopreisen mit Rundungsdifferenz → Kopf maßgeblich
  q2: inv({ net: 300, tax: 60, date: "2026-06-15", delivery: "2026-06-10" }),
  srNeg: inv({ type: "SR", net: -300, tax: -60, date: "2026-08-20", lines: [{ rate: 20, net: -300, tax: -60 }] }),   // sevDesk liefert Storno negativ
  srPos: inv({ type: "SR", net: 50, tax: 10, date: "2026-09-01" }),                                                 // Storno mit positiver Summe
  ar: inv({ type: "AR", net: 2000, tax: 400, date: "2026-06-20", status: 1000, paid: 2400, payDate: "2026-07-15" }),  // Anzahlung: Zufluss Q3
  wkr: inv({ type: "WKR", net: 999, tax: 199.8, date: "2026-07-01" }),
  draft: inv({ status: 100, net: 777, tax: 155.4, date: "2026-07-02" }),
  q4: inv({ net: 1500, tax: 300, date: "2026-10-02", delivery: "2026-09-30" }),   // § 19 Abs 2 Z 1 lit a: Rechnung im Folgemonat → Okt.
  lateJ: inv({ net: 400, tax: 80, date: "2026-07-03", delivery: "2026-06-30" }),   // Leistung Juni, Rechnung Juli → Juli (Q3)
  lateMax: inv({ net: 250, tax: 50, date: "2026-08-01", delivery: "2026-05-15" }), // höchstens ein Monat Verschiebung → Juni (Q2)
  skonto: inv({ net: 1000, tax: 200, date: "2026-07-01", delivery: "2026-07-01", status: 1000, paid: 1176, payDate: "2026-07-20" }),
  teil: inv({ net: 500, tax: 100, date: "2026-09-10", delivery: "2026-09-10", status: 750, paid: 300, payDate: "2026-09-20" }),
  euB2B: inv({ net: 3000, tax: 0, rate: 0, taxRule: "17", uid: "DE123456789", country: "DE", date: "2026-08-12", delivery: "2026-08-10" }),
  euB2Bfr: inv({ net: 200, tax: 0, rate: 0, taxRule: "1", uid: "FR12345678901", country: "FR", date: "2026-07-20", delivery: "2026-07-20" }),
  euLate: inv({ net: 700, tax: 0, rate: 0, taxRule: "17", uid: "DE123456789", country: "DE", date: "2026-10-02", delivery: "2026-09-30" }),  // ZM: Monat der Leistung (Q3)
  ch: inv({ net: 800, tax: 0, rate: 0, taxRule: "17", country: "CH", date: "2026-08-01", delivery: "2026-08-01" }),
};
const V = {
  at: vou({ net: 500, tax: 100, date: "2026-07-05", supplier: "A1 Telekom Austria AG" }),
  atPaid: vou({ net: 50, tax: 10, date: "2026-09-29", status: 1000, paid: 60, payDate: "2026-10-03", supplier: "Bürobedarf GmbH" }),
  atQ4: vou({ net: 70, tax: 14, date: "2026-10-01", delivery: "2026-09-20", supplier: "Bürobedarf GmbH" }),   // Beleg erst im Oktober → VSt Q4
  de19: vou({ net: 100, tax: 19, date: "2026-08-01", supplier: "Druckerei Muster GmbH", supplierUid: "DE987654321", supplierCountry: "DE" }),
  google: vou({ net: 300, taxRule: "14", date: "2026-07-31", supplier: "Google Ireland Ltd", cat: "Werbung" }),
  railway: vou({ net: 20.5, taxRule: "9", date: "2026-08-02", supplier: "Railway Corporation", supplierCountry: "" }),   // Heuristik (Name)
  anthropic: vou({ net: 100, taxRule: "12", date: "2026-09-01", supplier: "Anthropic, PBC" }),
  hetzner: vou({ net: 40, taxRule: "9", date: "2026-09-05", supplier: "Hetzner Online GmbH", supplierUid: "DE812871812" }),   // Heuristik (UID)
  cfNv: vou({ net: 10, taxRule: "13", date: "2026-09-06", supplier: "Cloudflare, Inc." }),
  meta: vou({ net: 100, taxRule: "14", date: "2026-10-02", delivery: "2026-09-30", supplier: "Meta Platforms Ireland Ltd" }),  // RC: Monat der Leistung
  ige: vou({ net: 1000, rate: 0, taxRule: "8", date: "2026-08-15", supplier: "Papier GmbH", supplierUid: "DE111111111", cat: "Wareneinkauf" }),
  nv: vou({ net: 200, tax: 40, taxRule: "10", date: "2026-08-20", supplier: "Autohaus Bludenz", cat: "Kfz" }),
  privat: vou({ net: 500, date: "2026-07-07", cat: "Privatentnahme" }),
  fa: vou({ net: 951, date: "2026-08-14", supplier: "Finanzamt Österreich", cat: "Umsatzsteuer-Vorauszahlung", catType: "VATPAY" }),
  svs: vou({ net: 1200, date: "2026-08-28", supplier: "SVS", cat: "Sozialversicherung" }),
  rv: vou({ net: 99, tax: 19.8, date: "2026-07-01", type: "RV" }),   // Vorlage wiederkehrender Beleg
  vDraft: vou({ net: 88, tax: 17.6, date: "2026-07-01", status: 50 }),
};
const GU = { id: "cn1", sevId: "1", nr: "GU-1", type: "GU", status: 200, date: "2026-09-15", delivery: null, taxType: "default", taxRule: "1", contact: "Kunde X", uid: "", net: 100, tax: 20, gross: 120, lines: [{ rate: 20, net: 100, tax: 20 }] };
const RAW = { invoices: Object.values(I), vouchers: Object.values(V), creditNotes: [GU], taxRules: [] };
const st = st0();
const r = S.computeUva(RAW, st, Q(2026, 3));

/* Hand-Rechnung Q3 2026 (netto):
   022: 1000 + 500 + 100 − 300 − 50 + 2000 (AR) + 400 (Juni-Leistung, Juli-Rechnung) + 1000 − 20 (Skonto 2 %) + 500 − 100 (GU) = 5.030 → USt 1.006,00
   029: 200 → 20,00 · 006: 100 → 13,00 · 000 = 5.030 + 200 + 100 = 5.330 (EU-B2B, Drittland, ZM nicht in 000)
   057: 300 + 20,50 + 100 + 40 + 10 + 100 = 570,50 → 114,10 · 066: 114,10 − 2,00 (RC ohne VSt) = 112,10
   070/072: 1.000 → 200 · 065: 200 · 060: 100 + 10 = 110
   USt 1.006 + 20 + 13 + 114,10 + 200 = 1.353,10 · VSt 110 + 112,10 + 200 = 422,10 · Zahllast 931,00 */
t("Q3: KZ 000 = 5.330 (nur steuerbare Inlandsumsätze, Soll nach Leistung)", () => near(kz(r, "000"), 5330, "000"));
t("Q3: KZ 022 Bemessungsgrundlage 5.030 / USt 1.006", () => { near(kz(r, "022"), 5030, "022 BMG"); near(kz(r, "022", "tax"), 1006, "022 USt"); });
t("Q3: Mehrsatz-Rechnung 10 % → KZ 029, 13 % → KZ 006", () => { near(kz(r, "029"), 200); near(kz(r, "029", "tax"), 20); near(kz(r, "006"), 100); near(kz(r, "006", "tax"), 13); });
t("Q3: Rechnung 02.10. für Leistung 30.09. gehört nicht in Q3", () => assert.ok(!(r.docs["022"] || []).some(x => x.doc === I.q4)));
t("Q3: Leistung 30.06., Rechnung 03.07. → Juli (Verschiebung § 19 Abs 2 Z 1 lit a)", () => assert.ok((r.docs["022"] || []).some(x => x.doc === I.lateJ)));
t("Q3: Leistung Mai, Rechnung August → max. 1 Monat → Juni, nicht Q3", () => assert.ok(!(r.docs["022"] || []).some(x => x.doc === I.lateMax)));
t("Q3: WKR-Vorlage, Entwurf, RV-Vorlage, Belegentwurf ausgeschlossen", () => { const all = [].concat.apply([], Object.values(r.docs)).map(x => x.doc); [I.wkr, I.draft, V.rv, V.vDraft].forEach(d => assert.ok(all.indexOf(d) < 0, d.id)); });
t("Q3: Skonto 2 % → Entgeltsminderung −20/−4 im Zahlungsmonat", () => { assert.strictEqual(r.minder.length, 1); near(r.minder[0].share * 1200, 24); });
t("Q3: Teilzahlung (Status 750) ist keine Entgeltsminderung", () => assert.ok(!r.minder.some(m => m.doc === I.teil)));
t("Q3: KZ 057 = 114,10 (RC 20 % von 570,50)", () => near(kz(r, "057", "tax"), 114.10));
t("Q3: KZ 066 = 112,10 (RC ohne Vorsteuer nur 057)", () => near(kz(r, "066", "tax"), 112.10));
t("Q3: ig. Erwerb → 070 1.000, 072 1.000/200, 065 200", () => { near(kz(r, "070"), 1000); near(kz(r, "072"), 1000); near(kz(r, "072", "tax"), 200); near(kz(r, "065", "tax"), 200); });
t("Q3: KZ 060 = 110 (offen und bezahlt nach Belegdatum; DE-19 % und nicht abziehbar ohne VSt)", () => near(kz(r, "060", "tax"), 110));
t("Q3: DE 19 % als ausländische USt markiert", () => assert.ok(r.other.fx.some(x => x.doc === V.de19)));
t("Q3: Privat/Finanzamt/SVS nicht in der UVA", () => { const all = [].concat.apply([], Object.values(r.docs)).map(x => x.doc); [V.privat, V.fa, V.svs].forEach(d => assert.ok(all.indexOf(d) < 0, d.id)); });
t("Q3: Heuristik Railway (Name) und Hetzner (DE-UID) → Reverse Charge", () => { const d = (r.docs["057"] || []).map(x => x.doc); assert.ok(d.indexOf(V.railway) > -1 && d.indexOf(V.hetzner) > -1); });
t("Q3: RC Meta (Leistung 30.09., Beleg 02.10.) in Q3", () => assert.ok((r.docs["057"] || []).some(x => x.doc === V.meta)));
t("Q3: ZM nur EU-B2B (DE 3.000 + 700, FR 200), Drittland nicht", () => {
  const z = S.zmRows(r), de = z.find(x => x.uid === "DE123456789"), fr = z.find(x => x.uid === "FR12345678901");
  assert.strictEqual(z.length, 2); near(de.net, 3700); near(fr.net, 200); assert.strictEqual(de.kind, "S"); assert.ok(r.other.ns.some(x => x.doc === I.ch)); });
t("Q3: USt 1.353,10, VSt 422,10, Zahllast 931,00 (RC neutral)", () => { near(r.ust, 1353.10, "USt"); near(r.vst, 422.10, "VSt"); near(r.zahllast, 931.00, "Zahllast"); });
t("Q3: keine offenen Einordnungen", () => assert.strictEqual(r.review.length, 0, JSON.stringify(r.review.map(x => x.why))));
t("Q3: Kennzahlen-Map für FinanzOnline", () => {
  const m = S.uvaKzMap(r);
  const exp = { "000": 5330, "022": 5030, "029": 200, "006": 100, "057": 114.10, "070": 1000, "072": 1000, "060": 110, "065": 200, "066": 112.10 };
  Object.keys(exp).forEach(k => near(m[k], exp[k], "KZ " + k)); assert.deepStrictEqual(Object.keys(m).sort(), Object.keys(exp).sort()); });
const r4 = S.computeUva(RAW, st, Q(2026, 4));
t("Q4: Leistung 30.09./Rechnung 02.10. → Q4; VSt Beleg 01.10. → Q4", () => { assert.ok((r4.docs["022"] || []).some(x => x.doc === I.q4)); near(kz(r4, "060", "tax"), 14); });
t("Q4: Anzahlung nicht doppelt, ZM-Leistung 30.09. nicht in Q4", () => { assert.ok(!(r4.docs["022"] || []).some(x => x.doc === I.ar)); assert.strictEqual(S.zmRows(r4).length, 0); });
const r2q = S.computeUva(RAW, st, Q(2026, 2));
t("Q2: Anzahlung ohne Zahlung in Q2 nicht versteuert; Mai-Leistung mit Aug.-Rechnung in Q2", () => {
  assert.ok(!(r2q.docs["022"] || []).some(x => x.doc === I.ar)); assert.ok((r2q.docs["022"] || []).some(x => x.doc === I.lateMax)); near(kz(r2q, "022"), 300 + 250); });

// (d) negative Zeiträume
const rNeg = S.computeUva({ invoices: [inv({ type: "SR", net: -1000, tax: -200, date: "2026-02-10", lines: [{ rate: 20, net: -1000, tax: -200 }] })],
  vouchers: [vou({ net: 500, tax: 100, date: "2026-02-11" }), vou({ net: -50, tax: -10, date: "2026-02-12", lines: [{ rate: 20, net: -50, tax: -10, cat: "Software" }] })] }, st0(), Q(2026, 1));
t("Gutschrift-Quartal: negative USt → KZ 090 −200, 022 nicht negativ, Überschuss −290", () => {
  const m = S.uvaKzMap(rNeg); near(m["090"], -200); assert.ok(!m["022"]); near(m["000"], 0); near(m["060"], 90); near(rNeg.zahllast, -200 - 90); });
t("Gutschrift-Quartal: Vorsteuer-Saldo positiv bleibt in 060 (Lieferantengutschrift saldiert)", () => near(kz(rNeg, "060", "tax"), 90));
const rNegV = S.computeUva({ invoices: [], vouchers: [vou({ net: -50, tax: -10, date: "2026-02-12", lines: [{ rate: 20, net: -50, tax: -10, cat: "Software" }] })] }, st0(), Q(2026, 1));
t("Nur Lieferantengutschrift: negative VSt → KZ 067 −10, Zahllast +10", () => { near(S.uvaKzMap(rNegV)["067"], -10); near(rNegV.zahllast, 10); });

/* ===================== (e) E1a 2026 ===================== */
const E = {
  r1: inv({ net: 1000, date: "2026-02-01", status: 1000, paid: 1200, payDate: "2026-03-01" }),
  r2: inv({ net: 2000, date: "2025-12-20", status: 1000, paid: 2400, payDate: "2026-01-10" }),   // Zufluss 2026
  r3: inv({ net: 500, date: "2026-12-15", status: 1000, paid: 600, payDate: "2027-01-05" }),     // Zufluss 2027
  r4: inv({ net: 1000, date: "2026-10-01", status: 1000, paid: 1200, pays: [{ date: "2026-11-01", amount: 600 }, { date: "2027-01-15", amount: 600 }] }),
  r5: inv({ net: 1000, date: "2026-04-01", status: 1000, paid: 1176, payDate: "2026-04-20" }),
  sr: inv({ type: "SR", net: -100, tax: -20, date: "2026-05-01", status: 1000, paid: -120, payDate: "2026-05-01", lines: [{ rate: 20, net: -100, tax: -20 }] }),
  r6: inv({ net: 50000, date: "2026-06-01", status: 1000, paid: 60000, payDate: "2026-06-30" }),
};
const EV = {
  sw: vou({ net: 100, tax: 20, date: "2026-02-01", status: 1000, paid: 120, payDate: "2026-02-01", cat: "Software" }),
  old: vou({ net: 300, tax: 60, date: "2026-01-02", status: 1000, paid: 360, payDate: "2025-12-30", cat: "Software" }),
  svs: vou({ net: 4000, date: "2026-03-31", status: 1000, paid: 4000, payDate: "2026-03-31", supplier: "SVS", cat: "SVS Beiträge" }),
  ads: vou({ net: 1000, taxRule: "14", date: "2026-05-01", status: 1000, paid: 1000, payDate: "2026-05-02", supplier: "Google Ireland Ltd", cat: "Werbung" }),
  de: vou({ net: 100, tax: 19, date: "2026-06-01", status: 1000, paid: 119, payDate: "2026-06-01", supplierUid: "DE987654321", cat: "Software" }),
  fa: vou({ net: 951, date: "2026-08-14", status: 1000, paid: 951, payDate: "2026-08-14", cat: "Umsatzsteuer-Vorauszahlung", catType: "VATPAY" }),
  pr: vou({ net: 700, date: "2026-08-15", status: 1000, paid: 700, payDate: "2026-08-15", cat: "Privatentnahme" }),
  fl: vou({ net: 2000, tax: 400, date: "2026-09-01", status: 1000, paid: 2400, payDate: "2026-09-05", cat: "Fremdleistungen" }),
  laptop: vou({ net: 2400, tax: 480, date: "2026-08-10", status: 1000, paid: 2880, payDate: "2026-08-10", cat: "Hardware" }),
  server: vou({ net: 10000, tax: 2000, date: "2026-03-01", status: 1000, paid: 12000, payDate: "2026-03-01", cat: "Hardware" }),
  chair: vou({ net: 800, tax: 160, date: "2026-05-01", status: 1000, paid: 960, payDate: "2026-05-01", cat: "Büromöbel" }),
};
const stE = st0();
stE.docs[EV.laptop.id] = { asset: true, nd: 3 };
stE.docs[EV.server.id] = { asset: true, nd: 5, method: "deg", benefit: "ifb10" };
stE.docs[EV.chair.id] = { asset: true, nd: 5 };
stE.trips = { "2026": [{ date: "2026-05-05", km: 1000, hours: 0, nights: 0 }] };
stE.jabInput = { "2026": { avab: true, partnerEinkommen: 20000 } };
const RAWE = { invoices: Object.values(E), vouchers: Object.values(EV), creditNotes: [] };
const j = S.computeJab(RAWE, stE, 2026);
/* Hand-Rechnung E1a 2026 (Zufluss/Abfluss, netto):
   9040: 1000 + 2000 + 500 (Teilzahlung 2026) + 980 (Skonto) − 100 (Storno) + 50.000 = 54.380
   9230: 100 + 119 (DE-USt nicht abziehbar → Aufwand) = 219 · 9225: 4.000 · 9200: 1.000 · 9110: 2.000 · 9160: 1.000 km × 0,50 = 500
   9130: Laptop 2.400/3 × ½ (Halbjahr) = 400 + GWG Sessel 800 sofort (§ 13) = 1.200 · 9134: 10.000 × 30 % = 3.000
   Summe 11.919 → Gewinn 42.461 · IFB 20 % (Anschaffung 03/2026, § 124b Z 466 EStG) 2.000 (KZ 9344) → 40.461
   GFB: Grund 15 % × 33.000 = 4.950 (inv.-bedingt 13 % × 7.461 = 969,93 möglich, aber keine Investition) → 35.511
   ESt 2026: 0,2 × (21.992 − 13.539) + 0,3 × (35.511 − 21.992) = 1.690,60 + 4.055,70 = 5.746,30 */
t("E1a: KZ 9040 = 54.380 (Zufluss, Jahresgrenze, Teilzahlung, Skonto, Storno)", () => near(j.ertr["9040"], 54380));
t("E1a: 9230 = 219 (ausl. USt als Aufwand; Abfluss 2025 nicht)", () => near(j.E["9230"], 219));
t("E1a: SVS 9225 = 4.000, Werbung RC 9200 = 1.000, Fremdleistung 9110 = 2.000, Fahrten 9160 = 500", () => { near(j.E["9225"], 4000); near(j.E["9200"], 1000); near(j.E["9110"], 2000); near(j.E["9160"], 500); });
t("E1a: Finanzamt/Privat keine Betriebsausgabe", () => { const tot = Object.keys(j.E).reduce((a, k) => a + j.E[k], 0); near(tot, 11919, "Summe Aufwand"); });
t("E1a: AfA linear Halbjahr 400 + GWG 800 sofort → 9130 = 1.200", () => near(j.E["9130"], 1200));
t("E1a: degressive AfA 30 % → 9134 = 3.000", () => near(j.E["9134"], 3000));
t("E1a: Gewinn 42.461, IFB 20 % −2.000 (KZ 9344)", () => { near(j.gewinn, 42461); near(j.K5["9344"], -2000); near(j.nachKorr, 40461); });
t("E1a: Grundfreibetrag 4.950, inv.-bedingt max. 969,93, steuerl. Gewinn 35.511", () => { near(j.grund, 4950); near(j.invMax, 969.93); near(j.g9227, 0); near(j.steuerGewinn, 35511); });
t("ESt 2026: 5.746,30, Familienbonus 0 (Partnerin 100 %/Ex 50:50), kein AVAB", () => { near(j.est.tarif, 5746.30); near(j.est.fabo, 0); near(j.est.avab, 0); near(j.est.tax, 5746.30); assert.ok(j.est.notes.some(x => /Alleinverdiener/.test(x))); });
t("Basispauschalierung 2026: 15 % = 8.157, daneben nur 9100/9110/9120/9165/9215/9217/9225 (9160 nur bei Kostenersatz)", () => {
  near(j.pausch.rate, 15); near(j.pausch.pausch, 8157); near(j.pausch.extra, 6000); near(j.pausch.gewinn, 54380 - 8157 - 6000); near(j.pausch.gfb, 4950); assert.ok(j.pausch.erlaubt); });

t("AfA-Plan degressiv 30 % mit Wechsel auf linear", () => { const a = S.assetInfo(EV.server, stE); assert.deepStrictEqual(a.plan.map(x => x.afa), [3000, 2100, 1633.33, 1633.33, 1633.34]); });
t("AfA-Plan linear Halbjahresregel (Anschaffung August)", () => assert.deepStrictEqual(S.assetInfo(EV.laptop, stE).plan.map(x => x.afa), [400, 800, 800, 400]));
t("AfA: Anschaffung 01.07. → halbe AfA, 30.06. → volle AfA (§ 7 Abs 2: mehr als 6 Monate)", () => {
  const a = vou({ net: 3000, date: "2026-07-01" }), b = vou({ net: 3000, date: "2026-06-30" }), s = st0(); s.docs[a.id] = { asset: true, nd: 3 }; s.docs[b.id] = { asset: true, nd: 3 };
  near(S.assetInfo(a, s).plan[0].afa, 500); near(S.assetInfo(b, s).plan[0].afa, 1000); });
t("Beleg mit Handy, Hülle und Versicherung: nur das Handy ist Anlage, der Rest bleibt Ausgabe", () => {
  const v = vou({ net: 2300, date: "2026-12-24", status: 1000, payDate: "2026-12-24" }); const L = (net, rate, cat) => ({ rate, net, tax: Math.round(net * rate) / 100, cat, catId: "1", catType: "IC", catNo: "", isAsset: false });
  v.lines = [L(300, 0, "Firmenversicherung"), L(80, 20, "Geräte inkl. Zubehör"), L(1920, 20, "Betriebs- und Geschäftsausstattung")]; v.net = 2300; v.tax = 400; v.gross = 2700; v.paid = 2700;
  const s = st0(); s.docs[v.id] = { asset: true, nd: 3, ahk: 1920 }; const a = S.assetInfo(v, s), r = S.computeJab({ invoices: [], vouchers: [v] }, s, 2026);
  near(a.ahk, 1920); assert.deepStrictEqual(a.plan.map(x => x.afa), [320, 640, 640, 320]); near(r.E["9130"], 320); near(r.E["9230"], 380); });
t("IFB-Fenster: 31.10.2025 → 10 % (9276), 01.11.2025 → 20 % (9344), Öko 22 % (9345), 01.01.2027 → 10 %", () => {
  const mk = (d, b) => { const v = vou({ net: 10000, date: d, status: 1000, paid: 12000, payDate: d }); const s = st0(); s.docs[v.id] = { asset: true, nd: 5, benefit: b }; return S.computeJab({ invoices: [inv({ net: 100000, status: 1000, paid: 120000, payDate: d, date: d })], vouchers: [v] }, s, +d.slice(0, 4)).K5; };
  near(mk("2025-10-31", "ifb10")["9276"], -1000); near(mk("2025-11-01", "ifb10")["9344"], -2000); near(mk("2026-12-31", "ifb15")["9345"], -2200); near(mk("2027-01-01", "ifb10")["9276"], -1000); });
t("GFB: Staffel 13/7/4,5 % und Deckel 46.400 €", () => {
  const v = vou({ net: 100000, date: "2026-01-15", status: 1000, paid: 120000, payDate: "2026-01-15" }), s = st0(); s.docs[v.id] = { asset: true, nd: 10, benefit: "gfb" };
  const jj = S.computeJab({ invoices: [inv({ net: 600000, status: 1000, paid: 720000, payDate: "2026-02-01", date: "2026-02-01" })], vouchers: [v] }, s, 2026);
  near(jj.nachKorr, 590000); near(jj.invMax, 41450); near(jj.g9227, 41450); near(jj.gfb, 46400); });

/* ===================== (f) ESt-Tarife ===================== */
t("Tarif 2025: 50.000 € → 11.593,10", () => near(S.tarif(50000, 2025), 1661.8 + 4265.7 + 5665.6));
t("Tarif 2026: 50.000 € → 11.447,20", () => near(S.tarif(50000, 2026), 11447.2));
t("Tarif 2026: 120.000 € → 43.720,82", () => near(S.tarif(120000, 2026), 43720.82));
t("Tarif 2026: 13.539 € → 0", () => near(S.tarif(13539, 2026), 0));
t("Familienbonus: Standard-Kinder → 0 € für Simon", () => { const e = S.estimateESt(40000, {}, 2026); near(e.fabo, 0); near(e.faboMax, 0); });
t("Familienbonus bei 50 % je Kind = 1.000,08", () => { const e = S.estimateESt(40000, { kids: [{ name: "K", share: 50, fb: "partnerin", rel: "gemeinsam" }] }, 2026); near(e.fabo, 1000.08); });
t("AVAB 2026 zwei Kinder 828 € nur wenn Partnerin ≤ 7.411 €", () => { near(S.estimateESt(40000, { avab: true, partnerEinkommen: 7411 }, 2026).avab, 828); near(S.estimateESt(40000, { avab: true, partnerEinkommen: 7412 }, 2026).avab, 0); });

/* ===================== (h) Dauerleistungen, Mindest-Istbesteuerung, AR/TR/ER (§ 19 Abs 2 Z 1 lit a UStG, UStR Rz 2601 ff.) ===================== */
{
  const host = (o) => inv(Object.assign({ net: 1200, tax: 240, date: "2026-01-05", delivery: "2026-01-01", deliveryUntil: "2026-12-31" }, o));
  const h1 = host(), h2 = host({ status: 1000, paid: 1440, payDate: "2026-02-10" }), h3 = host();
  const s = st0(); s.docs[h3.id] = { teil: true }; s.today = "2026-01-02";   // keine Vorperiode abgeschlossen
  const U = (raw, q) => S.computeUva(raw, s, Q(2026, q));
  t("Jahres-Hosting 01–12/2026, unbezahlt: Steuerschuld erst mit Ende des Zeitraums (Q4), nicht Q1", () => { near(kz(U({ invoices: [h1], vouchers: [] }, 1), "022"), 0); near(kz(U({ invoices: [h1], vouchers: [] }, 4), "022"), 1200); near(kz(U({ invoices: [h1], vouchers: [] }, 4), "022", "tax"), 240); });
  t("Jahres-Hosting im Februar bezahlt: Mindest-Istbesteuerung Q1 1.200/240, Q4 nichts mehr", () => { near(kz(U({ invoices: [h2], vouchers: [] }, 1), "022"), 1200); near(kz(U({ invoices: [h2], vouchers: [] }, 4), "022"), 0); });
  // 365 Tage: Q1 = 90 Tage → 1.200 × 90/365 = 295,89; Q3 = 92 Tage → 302,47
  t("Teilleistungen vereinbart: monatlich anteilig nach Tagen (Q1 295,89 / Q3 302,47)", () => { near(kz(U({ invoices: [h3], vouchers: [] }, 1), "022"), 295.89, "Q1", 0.01); near(kz(U({ invoices: [h3], vouchers: [] }, 3), "022"), 302.47, "Q3", 0.01); });
  const fb = inv({ net: 500, tax: 100, date: "2026-05-10", delivery: "2026-08-15", status: 750, paid: 120, pays: [{ date: "2026-05-12", amount: 120 }] });
  t("Fotobox-Buchung: Anzahlung 120 brutto im Mai → Q2 100 netto; Rest 400 im Monat der Veranstaltung (Q3)", () => { near(kz(U({ invoices: [fb], vouchers: [] }, 2), "022"), 100); near(kz(U({ invoices: [fb], vouchers: [] }, 3), "022"), 400); });

  const AR = (o) => inv(Object.assign({ type: "AR", net: 1000, tax: 200, date: "2026-03-01", contactId: "77", contact: "Hotel Muster" }, o));
  const ER = (o) => inv(Object.assign({ type: "ER", date: "2026-07-20", delivery: "2026-07-15", contactId: "77", contact: "Hotel Muster" }, o));
  // (1) Kopfsumme = Restbetrag (Positionen 3.000 − Anzahlung 1.000 = 2.000)
  const a1 = AR({ status: 1000, paid: 1200, payDate: "2026-03-10" }), e1 = ER({ net: 2000, tax: 400, lines: [{ rate: 20, net: 3000, tax: 600 }] });
  t("ER Restbetrag: Anzahlung Q1 1.000, Endrechnung Q3 2.000 → gesamt 3.000, keine Doppelversteuerung", () => {
    const raw = { invoices: [a1, e1], vouchers: [] }; near(kz(U(raw, 1), "022"), 1000); near(kz(U(raw, 3), "022"), 2000); assert.strictEqual(S.partials(raw, s).er[e1.id].mode, "rest"); });
  // (2) Kopfsumme = Gesamtentgelt 3.000, Anzahlung bezahlt → ER nur 2.000
  const a2 = AR({ status: 1000, paid: 1200, payDate: "2026-03-10" }), e2 = ER({ net: 3000, tax: 600 });
  t("ER Gesamtentgelt: Q3 nur 3.000 − 1.000 versteuerte Anzahlung = 2.000 (USt 400)", () => { const raw = { invoices: [a2, e2], vouchers: [] }; near(kz(U(raw, 3), "022"), 2000); near(kz(U(raw, 3), "022", "tax"), 400); });
  // (3) Anzahlung erst nach der Endrechnung bezahlt → ER versteuert alles, die Zahlung im Oktober nicht nochmal
  const a3 = AR({ status: 1000, paid: 1200, payDate: "2026-10-05" }), e3 = ER({ net: 3000, tax: 600 });
  t("ER Gesamtentgelt, Anzahlung unbezahlt bis zur ER: Q3 3.000, Q4 0 (Zahlung nach ER nicht erneut)", () => { const raw = { invoices: [a3, e3], vouchers: [] }; near(kz(U(raw, 3), "022"), 3000); near(kz(U(raw, 4), "022"), 0); assert.ok(U(raw, 4).info.length === 1); });
  // (4) Restbetrag-ER, Anzahlung nie bezahlt → ER muss auch den Anzahlungsteil versteuern (Soll): 2.000 + 1.000
  const a4 = AR({}), e4 = ER({ net: 2000, tax: 400, lines: [{ rate: 20, net: 3000, tax: 600 }, { rate: 20, net: -1000, tax: -200 }] });
  t("ER Restbetrag (Abzugsposition), Anzahlung unbezahlt: Q3 3.000", () => { const raw = { invoices: [a4, e4], vouchers: [] }; near(kz(U(raw, 3), "022"), 3000); });
  // (5) Teilrechnung (Q2 nach Soll) + ER mit Gesamtentgelt
  const tr = inv({ type: "TR", net: 1000, tax: 200, date: "2026-04-10", delivery: "2026-04-10", contactId: "77", contact: "Hotel Muster" }), e5 = ER({ net: 3000, tax: 600 });
  t("Teilrechnung Q2 1.000 + Endrechnung (Gesamtentgelt 3.000) Q3 2.000", () => { const raw = { invoices: [tr, e5], vouchers: [] }; near(kz(U(raw, 2), "022"), 1000); near(kz(U(raw, 3), "022"), 2000); });
  t("Kontrollrechnung wie sevDesk (Rechnungsdatum): Q3 USt 600, Abweichung zur U30 (400) als Endrechnung erklärt", () => { const c = S.controlCheck({ invoices: [a2, e2], vouchers: [] }, s, Q(2026, 3)); near(c.ust, 600); assert.ok(c.diffs.some(d => d.doc === e2 && /Endrechnung/.test(d.why))); });
  t("ER über Cockpit auf 'voll' gestellt überschreibt die Erkennung", () => { const s2 = st0(); s2.docs[e1.id] = { erMode: "voll" }; near(kz(S.computeUva({ invoices: [a1, e1], vouchers: [] }, s2, Q(2026, 3)), "022"), 1000); });

  // Vorsteuer: Leistung + Rechnung (§ 12 Abs 1 Z 1)
  const vo = vou({ net: 100, tax: 20, date: "2026-09-25", delivery: "2026-10-01", deliveryUntil: "2026-10-31" }), vp = vou({ net: 100, tax: 20, date: "2026-09-25", delivery: "2026-10-01", deliveryUntil: "2026-10-31", status: 1000, paid: 120, payDate: "2026-09-28" });
  t("Vorsteuer Oktober-Abo, Rechnung 25.09., unbezahlt → Q4; im September bezahlt → Q3 (Anzahlung)", () => { near(kz(U({ invoices: [], vouchers: [vo] }, 3), "060", "tax"), 0); near(kz(U({ invoices: [], vouchers: [vo] }, 4), "060", "tax"), 20); near(kz(U({ invoices: [], vouchers: [vp] }, 3), "060", "tax"), 20); });
}

/* ===================== (i) sevDesk Update 2.0: Konto statt Kategorie, Lieferant als Rückfall ===================== */
{
  const fa1 = vou({ net: 900, date: "2026-08-14", status: 1000, paid: 900, payDate: "2026-08-14", cat: "", catNo: "3520", supplier: "Abgabenkonto" });
  fa1.lines[0].catNo = "3520"; fa1.lines[0].cat = "";
  const fa2 = vou({ net: 1500, date: "2026-08-14", status: 1000, paid: 1500, payDate: "2026-08-14", cat: "", supplier: "Finanzamt Österreich" }); fa2.lines[0].cat = "";
  const sv = vou({ net: 1100, date: "2026-08-31", status: 1000, paid: 1100, payDate: "2026-08-31", cat: "", supplier: "SVS Sozialversicherung der Selbständigen" }); sv.lines[0].cat = "";
  const sw = vou({ net: 50, tax: 10, date: "2026-08-02", status: 1000, paid: 60, payDate: "2026-08-02", cat: "Software" }); sw.lines[0].catNo = "3520";   // Name hat Vorrang vor Nummer
  const raw = { invoices: [inv({ net: 10000, date: "2026-02-01", status: 1000, paid: 12000, payDate: "2026-02-10" })], vouchers: [fa1, fa2, sv, sw], creditNotes: [] };
  const jj = S.computeJab(raw, st0(), 2026);
  t("ohne Kategorie: EKR-Konto 3520 und Lieferant Finanzamt → keine Betriebsausgabe; SVS (Lieferant) → 9225 = 1.100", () => { near(jj.E["9225"], 1100); near(jj.E["9230"], 50); near(Object.keys(jj.E).reduce((a, k) => a + jj.E[k], 0), 1150); });
  t("Finanzamt-Zahlung ohne Kategorie nicht in der UVA (keine Vorsteuer)", () => near(kz(S.computeUva(raw, st0(), Q(2026, 3)), "060", "tax"), 10));
}

/* ===================== (j) E1a: Gutschriften, 15-Tage-Regel, Verlustvortrag ===================== */
{
  const gu = { id: "cn9", nr: "GU-9", type: "GU", status: 1000, date: "2026-06-01", taxRule: "1", contact: "Kunde Y", net: 100, tax: 20, gross: 120, lines: [{ rate: 20, net: 100, tax: 20 }] };
  t("Gutschrift an Kunden (bezahlt) mindert die Einnahmen: 1.000 − 100 = 900", () => near(S.computeJab({ invoices: [inv({ net: 1000, date: "2026-03-01", status: 1000, paid: 1200, payDate: "2026-03-05" })], vouchers: [], creditNotes: [gu] }, st0(), 2026).ertr["9040"], 900));
  const svsDez = vou({ net: 1000, date: "2026-12-31", status: 1000, paid: 1000, payDate: "2027-01-10", supplier: "SVS", cat: "SVS Beiträge" });
  const miete = vou({ net: 500, date: "2027-01-01", delivery: "2027-01-01", deliveryUntil: "2027-01-31", status: 1000, paid: 500, payDate: "2026-12-28", cat: "Miete Büro" });
  const abo = vou({ net: 30, tax: 6, date: "2026-12-31", status: 1000, paid: 36, payDate: "2027-01-05", cat: "Software" });
  const abo2 = vou({ net: 30, tax: 6, date: "2026-12-31", status: 1000, paid: 36, payDate: "2027-01-05", cat: "Software" });
  const s = st0(); s.docs[abo2.id] = { wk: "ja" };
  const raw = { invoices: [], vouchers: [svsDez, miete, abo, abo2], creditNotes: [] };
  const j26 = S.computeJab(raw, s, 2026), j27 = S.computeJab(raw, s, 2027);
  t("15-Tage-Regel: SVS Dez. 2026, bezahlt 10.01.2027 → 2026; Jänner-Miete bezahlt 28.12.2026 → 2027", () => { near(j26.E["9225"], 1000); near(j27.E["9225"] || 0, 0); near(j26.E["9180"] || 0, 0); near(j27.E["9180"], 500); });
  t("15-Tage-Regel: Software nur mit Kennzeichen 'wiederkehrend' (30 → 2026), sonst Abfluss 2027", () => { near(j26.E["9230"], 30); near(j27.E["9230"], 30); });
  t("Verlustvortrag max. 75 % des Gesamtbetrags (§ 2 Abs 2b): 40.000 / VV 50.000 → 30.000 verrechnet, 20.000 Rest", () => { const e = S.estimateESt(40000, { verlustvortrag: 50000 }, 2026); near(e.vvUsed, 30000); near(e.vvRest, 20000); near(e.eink, 10000); near(e.tax, 0); });
  t("Verlustvortrag kleiner als 75 %-Grenze voll: VV 10.000 bei 40.000 → 30.000 Einkommen", () => near(S.estimateESt(40000, { verlustvortrag: 10000 }, 2026).eink, 30000));
}

/* ===================== (k) Pkw: Vorsteuer und Luxustangente ===================== */
{
  const s = st0();
  const ep = vou({ net: 40000, tax: 8000, date: "2026-03-01", status: 1000, paid: 48000, payDate: "2026-03-01", cat: "Fahrzeug" }); s.docs[ep.id] = { asset: true, pkw: true, epkw: true, nd: 8, benefit: "ifb15" };
  const vb = vou({ net: 30000, tax: 6000, date: "2026-03-01", status: 1000, paid: 36000, payDate: "2026-03-01", cat: "Fahrzeug" }); s.docs[vb.id] = { asset: true, pkw: true, nd: 8, benefit: "gfb" };
  const lux = vou({ net: 50000, tax: 10000, date: "2026-03-01", status: 1000, paid: 60000, payDate: "2026-03-01", cat: "Fahrzeug" }); s.docs[lux.id] = { asset: true, pkw: true, nd: 8 };
  const us = vou({ net: 6000, tax: 1200, date: "2026-03-01", cat: "Hardware" }); s.docs[us.id] = { asset: true, nd: 5, method: "deg", used: true };
  t("E-Pkw 48.000 brutto: Vorsteuer 8.000 abziehbar (≤ 80.000), Hinweis Eigenverbrauch über 40.000", () => { near(kz(S.computeUva({ invoices: [], vouchers: [ep] }, s, Q(2026, 1)), "060", "tax"), 8000); assert.ok(/Eigenverbrauch/.test(S.assetInfo(ep, s).note)); });
  t("E-Pkw: Luxustangente netto 33.333,33 → AfA 5.000, davon 833,33 nicht abzugsfähig (KZ 9260)", () => { const a = S.assetInfo(ep, s); near(a.plan[0].afa, 5000); near(a.plan[0].afaLux, 833.33); });
  t("Verbrenner-Pkw: keine Vorsteuer, AHK brutto 36.000, AfA 4.500 ohne Luxustangente", () => { near(kz(S.computeUva({ invoices: [], vouchers: [vb] }, s, Q(2026, 1)), "060", "tax"), 0); const a = S.assetInfo(vb, s); near(a.ahk, 36000); near(a.plan[0].afa, 4500); near(a.plan[0].afaLux, 0); });
  t("Pkw 60.000 brutto: AfA 7.500, Luxustangente-Anteil 2.500", () => { const a = S.assetInfo(lux, s); near(a.plan[0].afa, 7500); near(a.plan[0].afaLux, 2500); });
  t("Gebrauchtes Wirtschaftsgut: keine degressive AfA (§ 7 Abs 1a) → linear 1.200", () => { const a = S.assetInfo(us, s); assert.strictEqual(a.method, "lin"); near(a.plan[0].afa, 1200); });
  t("Gewinnfreibetrag nicht für Pkw (§ 10 Abs 4); Öko-IFB E-Pkw 22 % von 33.333,33 = 7.333,33", () => {
    const jj = S.computeJab({ invoices: [inv({ net: 200000, date: "2026-02-01", status: 1000, paid: 240000, payDate: "2026-02-10" })], vouchers: [ep, vb], creditNotes: [] }, s, 2026);
    near(jj.gfbInvest, 0); near(jj.K5["9345"], -7333.33); });
}

/* ===================== (l) EU-Ausgangsrechnungen: ig. Lieferung, ig. Leistung, Dreieck, Override ===================== */
{
  const RULES_AT = [
    { id: "3", name: "INNERGEM_LIEF", description: "Steuerfreie innergemeinschaftliche Lieferungen", side: "REVENUE" },
    { id: "40", name: "IG_SONST_LEIST", description: "Innergemeinschaftliche sonstige Leistung (Übergang der Steuerschuld)", side: "REVENUE" },
    { id: "104", name: "USTPFL_UMS", description: "Umsatzsteuerpflichtige Umsätze", side: "REVENUE" },
    { id: "106", name: "SONDER_X", description: "Zauberregel Muster", side: "REVENUE" } ];
  const s = st0();
  const igl = inv({ net: 2000, tax: 0, rate: 0, taxRule: "3", uid: "DE123456789", country: "DE", date: "2026-08-03", delivery: "2026-08-03" });
  const txt = inv({ net: 800, tax: 0, rate: 0, taxRule: "104", uid: "", country: "AT", date: "2026-08-05", delivery: "2026-08-05",
    addrText: "Muster GmbH\nHauptstraße 1\n80331 München\nDeutschland", texts: "Steuerfreie innergemeinschaftliche Lieferung gem. Art. 7 UStG. USt-IdNr. Kunde: DE 987 654 321 – unsere UID ATU12345678" });
  const leer = inv({ net: 300, tax: 0, rate: 0, taxRule: "104", uid: "", country: "AT", date: "2026-08-07", delivery: "2026-08-07" });
  const leist = inv({ net: 1500, tax: 0, rate: 0, taxRule: "40", uid: "FR12345678901", country: "FR", date: "2026-09-01", delivery: "2026-09-01" });
  const drei = inv({ net: 400, tax: 0, rate: 0, taxRule: "104", uid: "IT12345678901", country: "IT", date: "2026-09-02", delivery: "2026-09-02" });
  const unk = inv({ net: 90, tax: 0, rate: 0, taxRule: "106", country: "AT", date: "2026-09-03", delivery: "2026-09-03" });
  s.docs[drei.id] = { kz: "zmd" };
  const RAWEU = { invoices: [igl, txt, leer, leist, drei, unk], vouchers: [], creditNotes: [], taxRules: RULES_AT };
  const r = S.computeUva(RAWEU, s, Q(2026, 3)), z = S.zmRows(r);
  t("ig. Lieferung über Regeltext (Regel 3) → KZ 000/017 2.000 + ZM Lieferung", () => { assert.ok((r.docs["017"] || []).some(x => x.doc === igl)); assert.ok(z.some(x => x.uid === "DE123456789" && x.kind === "L" && Math.abs(x.net - 2000) < 0.01)); });
  t("ohne Regel/UID: Land aus Rechnungsadresse, UID aus Text (eigene ATU ignoriert), Hinweis 'ig. Lieferung' → 017, aber unsicher", () => {
    const oi = S.outInfo(txt, s); assert.strictEqual(oi.uid, "DE987654321"); assert.strictEqual(oi.cc, "DE"); assert.ok((r.docs["017"] || []).some(x => x.doc === txt));
    const zr = S.zeroRated(RAWEU, s, Q(2026, 3)); assert.ok(zr.some(x => x.doc === txt && !x.sure && x.klasse === "017")); });
  t("KZ 017 = 2.800, KZ 000 = 2.800 (ig. Leistung/Dreieck nicht in 000)", () => { near(kz(r, "017"), 2800); near(kz(r, "000"), 2800); });
  t("ig. sonstige Leistung (Regel 40 per Text) → nur ZM 'S' 1.500, nicht in 000", () => assert.ok(z.some(x => x.uid === "FR12345678901" && x.kind === "S" && Math.abs(x.net - 1500) < 0.01)));
  t("Dreiecksgeschäft (Override) → ZM mit Kennzeichen", () => assert.ok(z.some(x => x.uid === "IT12345678901" && x.dreieck)));
  t("0 % ohne Land/UID → in 'bitte zuordnen' und in review; nach Override 017 + UID/Land → KZ 017 + ZM", () => {
    assert.ok(r.review.some(x => x.doc === leer)); assert.ok(S.zeroRated(RAWEU, s, Q(2026, 3)).some(x => x.doc === leer && !x.sure));
    const s2 = JSON.parse(JSON.stringify(s)); s2.docs[leer.id] = { kz: "017", uid: "NL123456789B01", land: "NL" };
    const r2 = S.computeUva(RAWEU, s2, Q(2026, 3)); near(kz(r2, "017"), 3100); assert.ok(S.zmRows(r2).some(x => x.uid === "NL123456789B01" && x.kind === "L"));
    assert.ok(S.zeroRated(RAWEU, s2, Q(2026, 3)).some(x => x.doc === leer && x.sure && x.manual)); });
  t("unbekannte Regel → Diagnose warnt; Zuordnung Regel→Klasse (nsout) gilt für alle Belege der Regel", () => {
    const d = S.ruleDiagnosis(RAWEU, s, 2026), u = d.find(x => x.id === "106"); assert.ok(u.unknown); assert.strictEqual(u.nOut, 1);
    assert.strictEqual(d.find(x => x.id === "3").out, "igl"); assert.strictEqual(d.find(x => x.id === "104").out, "inl");
    const s3 = JSON.parse(JSON.stringify(s)); s3.ruleMap = { "106": { out: "nsout" } }; const r3 = S.computeUva(RAWEU, s3, Q(2026, 3));
    assert.ok(r3.other.ns.some(x => x.doc === unk)); assert.ok(!S.ruleDiagnosis(RAWEU, s3, 2026).find(x => x.id === "106").unknown); });
  t("Adress-/Länder-Erkennung: Schweiz, Liechtenstein (FL-PLZ), D-PLZ", () => { assert.strictEqual(S.addrCountry("X AG\nBahnhofstr. 1\n8001 Zürich\nSchweiz"), "CH"); assert.strictEqual(S.addrCountry("Y Anstalt\nFL-9490 Vaduz"), "LI"); assert.strictEqual(S.addrCountry("Z GmbH\nD-88131 Lindau"), "DE"); });
}

/* ===================== (m) Eingangsseite: Regeln mit österreichischen Namen/abweichenden IDs, ig. Erwerb vs. Dienstleistung ===================== */
{
  const RULES_IN = [
    { id: "201", name: "VORST_ABZ", description: "Vorsteuerabziehbare Aufwendungen", side: "EXPENSE" },
    { id: "202", name: "RC_LEIST", description: "Reverse Charge – Steuerschuld des Leistungsempfängers (§ 19 Abs. 1 UStG)", side: "EXPENSE" },
    { id: "203", name: "IG_ERWERB", description: "Innergemeinschaftlicher Erwerb", side: "EXPENSE" },
    { id: "204", name: "KEIN_VST", description: "Nicht vorsteuerabziehbare Aufwendungen", side: "EXPENSE" } ];
  const s = st0();
  const at = vou({ net: 100, tax: 20, taxRule: "201", date: "2026-07-02" }), rc = vou({ net: 50, taxRule: "202", date: "2026-07-03", supplier: "Some Cloud Inc", supplierCountry: "US" });
  const goog = vou({ net: 300, taxRule: "203", date: "2026-07-04", supplier: "Google Ireland Ltd", cat: "Werbung" }), hw = vou({ net: 1000, taxRule: "203", date: "2026-07-05", supplier: "Technik Händler GmbH", supplierUid: "DE111111111", cat: "Hardware" });
  const unk = vou({ net: 200, taxRule: "203", date: "2026-07-06", supplier: "Muster BV", supplierUid: "NL123456789B01", cat: "Sonstiges" }), nv = vou({ net: 40, taxRule: "204", date: "2026-07-07", cat: "Versicherung" });
  const RAWIN = { invoices: [], vouchers: [at, rc, goog, hw, unk, nv], creditNotes: [], taxRules: RULES_IN };
  const r = S.computeUva(RAWIN, s, Q(2026, 3));
  // 057: 50 + 300 (Google als RC) = 350 → 70 · 070/072: 1.000 + 200 (unklar → Ware) = 1.200 → 240 · 060: 20
  t("Regeln mit abweichenden IDs per Text: 201→060, 202→RC, 204→keine VSt", () => { near(kz(r, "060", "tax"), 20); assert.ok((r.docs["057"] || []).some(x => x.doc === rc)); assert.ok(!(r.docs["060"] || []).some(x => x.doc === nv)); });
  t("als ig. Erwerb gebuchte Google-Werbung → Reverse Charge 057/066 (nicht 070); Hardware → ig. Erwerb", () => { near(kz(r, "057"), 350); near(kz(r, "066", "tax"), 70); near(kz(r, "070"), 1200); near(kz(r, "072", "tax"), 240); near(kz(r, "065", "tax"), 240); });
  t("unklarer ig. Erwerb in der Zuordnungsliste; Zuordnung je Lieferant (supMap rc) verschiebt nach 057", () => {
    const rv = S.igeReview(RAWIN, s, Q(2026, 3)); assert.ok(rv.some(x => x.supplier === "Muster BV" && !x.sure));
    const s2 = st0(); s2.supMap = { "muster bv": "rc" }; const r2 = S.computeUva(RAWIN, s2, Q(2026, 3)); near(kz(r2, "057"), 550); near(kz(r2, "070"), 1000); });
}

/* ===================== (n) Kalibrierung: sevDesk-USt-Auswertung des Inhabers (ein Quartal) ===================== */
{
  const s = st0();
  const inv20a = inv({ net: 10000, tax: 2000, date: "2026-07-10", delivery: "2026-07-10" }), inv20b = inv({ net: 9897.10, tax: 1979.41, date: "2026-08-10", delivery: "2026-08-10" });
  const inv10 = inv({ net: 1813, tax: 181.30, rate: 10, date: "2026-08-20", delivery: "2026-08-20" });
  const inv0de = inv({ net: 600, tax: 0, rate: 0, taxRule: "1", uid: "DE123456789", country: "DE", date: "2026-09-01", delivery: "2026-09-01" });
  const inv0ch = inv({ net: 235.07, tax: 0, rate: 0, taxRule: "1", country: "CH", date: "2026-09-02", delivery: "2026-09-02" });
  const einNs = vou({ cd: "D", net: -38.80, tax: 0, rate: 0, taxRule: "17", date: "2026-09-03", cat: "Erlöse nicht steuerbar" });
  const v20 = vou({ net: 3413.06, tax: 682.60, date: "2026-07-15" }), v0 = vou({ net: 565.48, taxRule: "10", date: "2026-07-16" });
  const g = vou({ net: 2000, taxRule: "8", date: "2026-07-20", supplier: "Google Ireland Ltd", cat: "Werbung" }), ad = vou({ net: 913.50, taxRule: "8", date: "2026-08-20", supplier: "Adobe Systems Software Ireland Ltd", cat: "Software" });
  const hw = vou({ net: 1000, taxRule: "8", date: "2026-08-21", supplier: "Technik Händler GmbH", supplierUid: "DE111111111", cat: "Hardware" });
  const rw = vou({ net: 1473.18, taxRule: "12", date: "2026-09-10", supplier: "Railway Corporation" });
  const vers = vou({ net: 496.05, taxRule: "10", date: "2026-09-11", cat: "Versicherungen" }), nicht = vou({ net: 11.63, taxRule: "10", date: "2026-09-12", cat: "Bankspesen" });
  const RAWK = { invoices: [inv20a, inv20b, inv10, inv0de, inv0ch], vouchers: [einNs, v20, v0, g, ad, hw, rw, vers, nicht], creditNotes: [] };
  const r = S.computeUva(RAWK, s, Q(2026, 3)), c = S.controlCheck(RAWK, s, Q(2026, 3));
  /* sevDesk: USt 3.979,41 + 181,30 = 4.160,71 − VSt 682,60 = 3.478,11.
     U30: 000 = 19.897,10 + 1.813 = 21.710,10 (0 %-ZM 600 und CH 235,07 sowie nicht steuerbar −38,80 nicht in 000)
     022 = 19.897,10 → 3.979,42 (FA rechnet aus der BMG) · 029 = 1.813 → 181,30
     057 = 2.000 + 913,50 + 1.473,18 = 4.386,68 → 877,34 = 066 · 070/072 = 1.000 → 200 = 065 · 060 = 682,60
     Zahllast = 3.979,42 + 181,30 + 877,34 + 200 − 682,60 − 877,34 − 200 = 3.478,12 (sevDesk 3.478,11; 1 Cent Rundung) */
  t("Kalibrierung: KZ 000 21.710,10, 022 19.897,10/3.979,42, 029 1.813/181,30", () => { near(kz(r, "000"), 21710.10); near(kz(r, "022"), 19897.10); near(kz(r, "022", "tax"), 3979.42); near(kz(r, "029"), 1813); near(kz(r, "029", "tax"), 181.30); });
  t("Kalibrierung: 057 4.386,68/877,34 = 066; ig. Erwerb nur Hardware 070/072 1.000 → 200 = 065; 060 682,60", () => { near(kz(r, "057"), 4386.68); near(kz(r, "057", "tax"), 877.34); near(kz(r, "066", "tax"), 877.34); near(kz(r, "070"), 1000); near(kz(r, "072", "tax"), 200); near(kz(r, "065", "tax"), 200); near(kz(r, "060", "tax"), 682.60); });
  t("Kalibrierung: Zahllast U30 3.478,12 ≈ sevDesk 3.478,11 (±0,01); Kontrollrechnung exakt 4.160,71 − 682,60 = 3.478,11", () => { near(r.zahllast, 3478.11, "U30", 0.011); near(c.ust, 4160.71); near(c.vst, 682.60); near(c.zahllast, 3478.11); });
  // U1 2026 aus denselben Belegen; Q3-UVA mit 3.478,11 eingereicht → Restschuld 0,01 (Rundung FA vs. sevDesk)
  const sU = st0(); sU.uva = { "2026-Q3": { doneAt: "2026-11-10", summary: { zahllast: 3478.11 }, fon: { paket: 7 } } };
  const u1 = S.computeU1(RAWK, sU, 2026);
  t("U1 2026: Jahres-Zahllast 3.478,12, Vorauszahlungen (KZ 095-Abzug) 3.478,11, Restschuld 0,01, Abweichung Q3 +0,01", () => { near(u1.zahllast, 3478.12); near(u1.voraus, 3478.11); near(u1.rest, 0.01); assert.strictEqual(u1.perioden.length, 1); near(u1.perioden[0].diff, 0.01); });
  t("U1: Pflicht für Regelbesteuerte (§ 21 Abs 4), Fristen 30.04./30.06. des Folgejahres (§ 134 BAO)", () => { assert.ok(u1.pflicht); assert.strictEqual(u1.frist.papier, "2027-04-30"); assert.strictEqual(u1.frist.fon, "2027-06-30"); near(u1.kz["022"], 19897.10); near(u1.kz["017"] || 0, 0); });
  t("U1: Kleinunternehmer ≤ 55.000 € ohne Steuer → keine Pflicht (§ 21 Abs 6)", () => { const sk = st0(); const k = inv({ net: 30000, tax: 0, rate: 0, taxRule: "11", date: "2026-03-01", delivery: "2026-03-01" }); assert.ok(!S.computeU1({ invoices: [k], vouchers: [] }, sk, 2026).pflicht); });
  t("periodOfKey: Monat Februar und Quartal", () => { assert.strictEqual(S.periodOfKey("2026-M02").to, "2026-02-28"); assert.strictEqual(S.periodOfKey("2026-Q4").from, "2026-10-01"); });
  t("Kalibrierung: 0 %-Umsätze → ZM DE 600, CH nicht steuerbar", () => { assert.ok(S.zmRows(r).some(x => x.uid === "DE123456789" && Math.abs(x.net - 600) < 0.01)); assert.ok(r.other.ns.some(x => x.doc === inv0ch)); });
}

/* ===================== (o) Live-Konstellation Q3 2026: TaxSets statt taxRules, 30-Tage-Abos, Status 100, Anzahlung vor Rechnung, AT-Kunde 0 % ===================== */
{
  const TS = [{ id: "126031", name: "Reversed Charge" }, { id: "126032", name: "Innergemeinschaftlicher Erwerb" }, { id: "126033", name: "Versicherungen" }, { id: "126034", name: "" }];
  const cv = o => vou(Object.assign({ taxRule: "", taxType: "custom", status: 100 }, o));
  const adobe = cv({ net: 59.99, taxSet: "126031", date: "2026-09-17", delivery: "2026-09-17", deliveryUntil: "2026-10-16", supplier: "Adobe Systems Software Ireland Ltd" });
  const anth = cv({ net: 180, taxSet: "126031", date: "2026-08-05", delivery: "2026-08-05", deliveryUntil: "2026-09-04", supplier: "Anthropic, PBC" });
  const wix = cv({ net: 20, taxSet: "126032", date: "2026-07-10", supplier: "Wix.com Ltd", cat: "Software" });
  const vers = cv({ net: 100, taxSet: "126033", date: "2026-07-12", cat: "Versicherung" }), unk = cv({ net: 10, taxSet: "126034", date: "2026-07-13", supplier: "Unbekannt GmbH" });
  const a1 = vou({ taxRule: "", taxType: "default", status: 100, net: 100, tax: 20, date: "2026-09-28", delivery: "2026-09-28", deliveryUntil: "2026-10-27", supplier: "A1 Telekom Austria AG" });
  const re1203 = inv({ nr: "RE-1203", taxRule: "", net: 1000, tax: 200, date: "2026-07-08", delivery: "2026-07-08", status: 1000, paid: 1200, pays: [{ date: "2026-06-25", amount: 1200 }] });
  const re1200 = inv({ nr: "RE-1200b", taxRule: "", net: 500, tax: 100, date: "2026-08-20", delivery: "2026-08-20", status: 1000, paid: 600, pays: [{ date: "2026-06-24", amount: 600 }] });
  const tav = inv({ nr: "RE-1210", taxRule: "", contact: "La Taverna VIII", uid: "ATU61300844", country: "AT", net: 835.07, tax: 0, rate: 0, date: "2026-08-02", delivery: "2026-08-02" });
  const RAWL = { invoices: [re1203, re1200, tav], vouchers: [adobe, anth, wix, vers, unk, a1], creditNotes: [], taxRules: [], taxSets: TS };
  const s = st0(); s.today = "2026-10-01"; s.uva = { "2026-Q2": { doneAt: "2026-07-20", summary: { zahllast: 500 } } };
  const r = S.computeUva(RAWL, s, Q(2026, 3)), r2 = S.computeUva(RAWL, s, Q(2026, 2));
  /* Hand-Rechnung Q3: RC 59,99 + 180 + 20 (Wix: als ig. Erwerb gebucht, Software → RC) = 259,99 → 12,00 + 36,00 + 4,00 = 52,00 (057 = 066)
     060: A1 20 (Abo 28.09.–27.10. = Teilleistung ab Beginn, unbezahlt laut sevDesk egal) · 022: 1.000 (RE-1203, Vorauszahlung 13 Tage → mit Rechnung)
     + 500 (RE-1200b, Vorauszahlung 24.06., Q2 bereits abgegeben → Nachholung Q3) = 1.500 → 300 · Zahllast 300 + 52 − 52 − 20 = 280 */
  t("Live: TaxSets per Name klassifiziert (Reversed Charge → RC, ig. Erwerb, Versicherungen → keine VSt), unbenanntes TaxSet → bitte zuordnen", () => {
    const d = S.ruleDiagnosis(RAWL, s, 2026), f = id => d.find(x => x.id === id);
    assert.strictEqual(f("ts126031").in, "rc"); assert.strictEqual(f("ts126032").in, "ige"); assert.strictEqual(f("ts126033").in, "none"); assert.ok(f("ts126034").unknown); assert.strictEqual(f("ts126031").nIn, 2); });
  t("Live: 30-Tage-Abos mit Status 100 → RC in Q3: 057 259,99 / 52,00 = 066", () => { near(kz(r, "057"), 259.99); near(kz(r, "057", "tax"), 52); near(kz(r, "066", "tax"), 52); });
  t("Live: A1-Rechnung 28.09. (Periode bis 27.10., unbezahlt) → Vorsteuer Q3 = 20", () => near(kz(r, "060", "tax"), 20));
  t("Live: Anzahlung vor Rechnung, Q2 abgegeben → RE-1203 und RE-1200b in Q3 (022 = 1.500), nichts in Q2", () => { near(kz(r, "022"), 1500); near(kz(r2, "022"), 0); assert.ok((r.docs["022"] || []).some(x => x.doc === re1200 && /Nachholung/.test(x.why))); });
  t("Live: Einstellung 'kleine Vorauszahlungen im Zahlungsmonat' → RE-1203 ebenfalls als Nachholung in Q3", () => { const s2 = JSON.parse(JSON.stringify(s)); s2.settings = { kleineAnz: false }; const rr = S.computeUva(RAWL, s2, Q(2026, 3)); near(kz(rr, "022"), 1500); assert.ok((rr.docs["022"] || []).some(x => x.doc === re1203 && /Nachholung/.test(x.why))); });
  t("Live: Q2 noch offen, Bagatell-Einstellung bewusst an → RE-1200b in Q2", () => { const s3 = st0(); s3.today = "2026-07-01"; s3.settings = Object.assign({}, s3.settings, { kleineAnz: true }); near(kz(S.computeUva(RAWL, s3, Q(2026, 2)), "022"), 500); });
  t("Live: La Taverna (AT-UID, 0 %) → keine ig. Lieferung, 'bitte zuordnen' mit Inlandshinweis; Q3 ohne KZ 017/ZM", () => {
    const z = S.zeroRated(RAWL, s, Q(2026, 3)).find(x => x.doc === tav); assert.ok(z && z.at && !z.sure && /österreichischen Unternehmer/.test(z.why)); near(kz(r, "017"), 0); assert.strictEqual(r.zm.length, 0); });
  t("Live: Zahllast Q3 = 280; '0 % war falsch' → 835,07 brutto = 695,89 netto + 139,18 USt in 022", () => {
    near(r.zahllast, 280); const s4 = JSON.parse(JSON.stringify(s)); s4.docs[tav.id] = { kz: "nach20" }; const r4 = S.computeUva(RAWL, s4, Q(2026, 3)); near(kz(r4, "022"), 2195.89); near(r4.zahllast, 280 + 139.18); });
}

/* ===================== (p) Live-Runde 2: RC-Zeitpunkt, bereits gemeldet, Ausbuchung, Gutschriften ignorieren ===================== */
{
  const TS = [{ id: "126029", name: "Innergemeinschaftlicher Erwerb" }, { id: "126030", name: "Reversed Charge" }, { id: "126031", name: "Versicherungen" }, { id: "126032", name: "Steuer nicht ausgewiesen" }, { id: "126039", name: "Auswertige Steuern - nicht Absetzbar" }];
  const cv = o => vou(Object.assign({ taxRule: "", taxType: "custom", status: 100 }, o));
  const adobeJahr = cv({ net: 65.54, taxSet: "126030", date: "2026-07-15", delivery: "2026-07-15", deliveryUntil: "2027-07-14", supplier: "Adobe Systems Software Ireland Ltd" });   // Jahresabo, monatlich abgerechnet
  const meta = cv({ net: 105, taxSet: "126030", date: "2026-07-17", delivery: "2026-07-03", deliveryUntil: "2026-07-16", supplier: "Meta Platforms Ireland Ltd" });
  const nachLeistung = cv({ net: 50, taxSet: "126030", date: "2026-10-02", delivery: "2026-09-30", supplier: "WeTransfer B.V." });                 // Leistung Sept., Beleg Okt. → Sept.
  const fremd = cv({ net: 100, tax: 21, rate: 21, taxSet: "126039", date: "2026-08-03", supplier: "Hotel Brüssel" });
  const jahrVst = vou({ taxRule: "", net: 100, tax: 20, status: 100, date: "2026-08-01", delivery: "2026-08-01", deliveryUntil: "2027-07-31", supplier: "Software GmbH" });
  const re1146 = inv({ nr: "RE-1146", taxRule: "", net: 266.67, tax: 53.33, date: "2026-04-01", delivery: "2026-04-01", deliveryUntil: "2028-03-31", status: 1000, paid: 320, pays: [{ date: "2026-04-10", amount: 320 }], texts: "USt. befreit gem. § 6 Abs 1 Z 27 UStG" });
  const re1199 = inv({ nr: "RE-1199", taxRule: "", net: 400, tax: 80, date: "2026-12-31", delivery: "2026-12-31", status: 1000, paid: 480, pays: [{ date: "2026-06-24", amount: 480 }] });
  const tav = inv({ nr: "RE-1210", taxRule: "", contact: "La Taverna VIII", uid: "ATU61300844", country: "AT", net: 835.07, tax: 0, rate: 0, date: "2026-08-02", delivery: "2026-08-02", status: 1000, paid: 0, payDate: "2026-09-30" });
  const ausg20 = inv({ nr: "RE-1220", taxRule: "", net: 100, tax: 20, date: "2026-07-05", delivery: "2026-07-05", status: 1000, paid: 0, payDate: "2026-08-10" });
  const gu = { id: "cn7", nr: "GU-7", type: "GU", status: 200, date: "2026-08-15", taxRule: "", contact: "Kunde Z", net: 100, tax: 20, gross: 120, lines: [{ rate: 20, net: 100, tax: 20 }] };
  const RAW2 = { invoices: [re1146, re1199, tav, ausg20], vouchers: [adobeJahr, meta, nachLeistung, fremd, jahrVst], creditNotes: [gu], taxRules: [], taxSets: TS };
  const s = st0(); s.today = "2026-10-01"; s.uva = { "2026-Q2": { doneAt: "2026-08-10", summary: { zahllast: 1000 } } };
  const r = S.computeUva(RAW2, s, Q(2026, 3)), r2 = S.computeUva(RAW2, s, Q(2026, 2));
  /* Q3 RC (Belegmonat bzw. früherer Leistungsmonat): 65,54 + 105 + 50 (Leistung 30.09.) = 220,54 → 13,11 + 21,00 + 10,00 = 44,11
     060: Jahreslizenz 20 (Belegdatum, nicht Ende 2027) · fremde 21 % „nicht absetzbar“ → keine Vorsteuer
     022: RE-1199 (Vorauszahlung 24.06., Q2 abgegeben, dort nicht gemeldet) 400 + RE-1220 100 − 100 (ausgebucht 10.08.) − GU 100 = 300; RE-1146 bleibt in Q2 */
  t("Runde 2: RC nach Belegmonat (Jahresabo, Werbe-Abrechnung) bzw. Leistungsmonat davor → 057 220,54 / 44,11 = 066", () => { near(kz(r, "057"), 220.54); near(kz(r, "057", "tax"), 44.11); near(kz(r, "066", "tax"), 44.11); });
  t("Runde 2: Jahreslizenz unbezahlt → Vorsteuer im Belegmonat (Q3 060 = 20); 'Auswertige Steuern – nicht Absetzbar' ohne Vorsteuer", () => { near(kz(r, "060", "tax"), 20); assert.ok(r.other.none.some(x => x.doc === fremd)); });
  t("Runde 2: RE-1146 (Rechnung 01.04., Q2 nach sevDesk-Datum gemeldet) nicht in Q3 nachgeholt, sondern in Q2", () => { assert.ok(!(r.docs["022"] || []).some(x => x.doc === re1146)); assert.ok((r2.docs["022"] || []).some(x => x.doc === re1146 && /bereits mit der UVA/.test(x.why))); });
  t("Runde 2: RE-1199 (Rechnung 31.12., bezahlt 24.06.) als Nachholung in Q3", () => assert.ok((r.docs["022"] || []).some(x => x.doc === re1199 && /Nachholung/.test(x.why))));
  t("Runde 2: KZ 022 Q3 = 300 (inkl. Ausbuchung RE-1220 und Gutschrift)", () => near(kz(r, "022"), 300));
  t("Runde 2: Q2 über das Cockpit mit Belegliste abgegeben → was nicht in der Liste war, wird nachgeholt", () => {
    const z = inv({ nr: "RE-Z", taxRule: "", net: 200, tax: 40, date: "2026-06-28", delivery: "2026-07-03" }), s3 = st0(); s3.today = "2026-10-01"; s3.uva = { "2026-Q2": { doneAt: "2026-08-10", summary: { zahllast: 0, docIds: ["xyz"] } } };
    assert.ok((S.computeUva({ invoices: [z], vouchers: [] }, s3, Q(2026, 3)).docs["022"] || []).some(x => x.doc === z));
    const s4 = JSON.parse(JSON.stringify(s3)); delete s4.uva["2026-Q2"].summary.docIds; near(kz(S.computeUva({ invoices: [z], vouchers: [] }, s4, Q(2026, 2)), "022"), 200); });
  t("Runde 2: Warnung Kleinunternehmer-Text mit ausgewiesener USt (§ 11 Abs 12)", () => assert.ok(S.mismatches(RAW2, s, "2026-04-01", "2026-04-30").some(m => m.doc === re1146 && m.type === "ku")));
  t("Runde 2: ausgebuchte 0-%-Rechnung (bezahlt ohne Zahlung) bleibt gemeldet bzw. zu prüfen (§ 16 Abs. 3 berichtigt nur die Steuer)", () => { assert.ok(S.ausgebucht(tav, s).auto); assert.ok(!(r.other.sonst || []).some(x => x.doc === tav)); assert.ok(r.minder.some(m => m.doc === ausg20 && m.auto)); });
  t("Runde 2: Gutschrift ignorieren → keine Wirkung in UVA (022 400) und E1a", () => { const s5 = JSON.parse(JSON.stringify(s)); s5.docs[gu.id] = { kz: "ignore" }; near(kz(S.computeUva(RAW2, s5, Q(2026, 3)), "022"), 400);
    const gp = Object.assign({}, gu, { status: 1000 }), raw = { invoices: [], vouchers: [], creditNotes: [gp] }; near(S.computeJab(raw, st0(), 2026).ertr["9040"], -100); const s6 = st0(); s6.docs[gp.id] = { kz: "ignore" }; near(S.computeJab(raw, s6, 2026).ertr["9040"], 0); });
}

/* ===================== (g) XML gegen BMF-XSD ===================== */
const ROOT = path.join(__dirname, "..");
const SCHEMA = [path.join(ROOT, "..", "buchhaltung", "tests", "schema"), path.join(ROOT, "test", "schema")].find(d => fs.existsSync(path.join(d, "U30.xsd")));
const JE_XSD = [path.join(ROOT, "..", "bmf", "JE2025.xsd"), path.join(ROOT, "test", "schema", "JE2025.xsd")].find(f => fs.existsSync(f));
function fonModule() {
  const src = fs.readFileSync(path.join(ROOT, "server.js"), "utf8");
  const a = src.indexOf("const FON = {"), b = src.indexOf("async function fonRuf");
  return new Function("STEUER_CALC", "process", src.slice(a, b) + "\nreturn { fonU30Xml, fonZmXml, fonJahrXml, fonU1Xml, fonPruefeU30, fonPruefeZm, fonPruefeJahr, fonPruefeU1 };")(S, { env: {} });
}
let xmllint = true; try { cp.execFileSync("xmllint", ["--version"], { stdio: "ignore" }); } catch (e) { xmllint = false; }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "steuer-xsd-"));
function validate(xml, xsd) { const f = path.join(tmp, "x" + (++n) + ".xml"); fs.writeFileSync(f, xml); try { cp.execFileSync("xmllint", ["--noout", "--schema", xsd, f], { stdio: "pipe" }); return ""; } catch (e) { return String(e.stderr || e.message); } }
const FON = fonModule(), erst = new Date("2026-10-01T10:00:00Z");
if (!xmllint || !SCHEMA) console.log("HINWEIS: XSD-Prüfung übersprungen (" + (!xmllint ? "xmllint fehlt" : "Schema-Verzeichnis fehlt") + ")");
else {
  t("U30-XML Q3 2026 gültig gegen U30.xsd (ab 07/2026)", () => { const e = validate(FON.fonU30Xml("981234567", 1, { von: "2026-07", bis: "2026-09", kundeninfo: "Test Q3", kennzahlen: S.uvaKzMap(r), erstellt: erst }), path.join(SCHEMA, "U30.xsd")); assert.strictEqual(e, ""); });
  t("U30-XML Gutschrift mit KZ 090/067 gültig", () => { const e = validate(FON.fonU30Xml("981234567", 2, { von: "2026-01", bis: "2026-03", kennzahlen: Object.assign(S.uvaKzMap(rNeg), { "067": -10 }), erstellt: erst }), path.join(SCHEMA, "U30.xsd")); assert.strictEqual(e, ""); });
  t("U30-XML mit KZ 020 + VST gültig", () => { const e = validate(FON.fonU30Xml("981234567", 3, { von: "2026-07", bis: "2026-09", kennzahlen: { "000": 100, "020": 100 }, vst: "9a", erstellt: erst }), path.join(SCHEMA, "U30.xsd")); assert.strictEqual(e, ""); });
  t("U13-XML (ZM) gültig gegen U13.xsd", () => { const z = S.zmRows(r).map(x => ({ uid: x.uid, betrag: x.net, sonstigeLeistung: x.kind === "S", dreieck: false })); const e = validate(FON.fonZmXml("981234567", 4, { von: "2026-07", bis: "2026-09", kundeninfo: "ZM", zeilen: z, erstellt: erst }), path.join(SCHEMA, "U13.xsd")); assert.strictEqual(e, ""); });
  if (JE_XSD) t("JAHR_ERKL 2025 (E1/E1a/U1) gültig gegen JE2025.xsd", () => {
    const s = st0(); s.docs = stE.docs; s.jabInput = { "2025": { avab: false } };
    const RAW25 = { invoices: [inv({ net: 30000, date: "2025-05-01", delivery: "2025-05-01", status: 1000, paid: 36000, payDate: "2025-05-20" }), inv({ net: 1000, rate: 0, tax: 0, taxRule: "17", uid: "DE123456789", country: "DE", date: "2025-06-01", status: 1000, paid: 1000, payDate: "2025-06-10" })],
      vouchers: [vou({ net: 300, taxRule: "14", date: "2025-03-01", status: 1000, paid: 300, payDate: "2025-03-01", supplier: "Google Ireland Ltd", cat: "Werbung" }), vou({ net: 4000, date: "2025-03-31", status: 1000, paid: 4000, payDate: "2025-03-31", cat: "SVS Beiträge" })] };
    const jj = S.computeJab(RAW25, s, 2025);
    const settings = { steuernummer: "98 123/4567", betriebAdr: "Dorfstraße 1", betriebPlz: "6793", betriebOrt: "Gaschurn", brkz: "731", einkunftsart: "GW" };
    const xml = FON.fonJahrXml("981234567", 5, { year: "2025", jab: jj, u1: S.uvaKzMap(jj.u1), settings, erstellt: erst });
    const e = validate(xml, JE_XSD); assert.strictEqual(e, ""); });
  else console.log("HINWEIS: JE2025.xsd nicht gefunden – JAHR_ERKL-Prüfung übersprungen");
  if (JE_XSD) {
    const RAWU = { invoices: [inv({ net: 30000, date: "2025-05-01", delivery: "2025-05-01" }), inv({ net: 2000, tax: 0, rate: 0, taxRule: "3", uid: "DE123456789", country: "DE", date: "2025-06-01", delivery: "2025-06-01" })],
      vouchers: [vou({ net: 300, taxRule: "14", date: "2025-03-01", supplier: "Google Ireland Ltd", cat: "Werbung" }), vou({ net: 100, tax: 20, date: "2025-04-01" })] };
    const uu = S.computeU1(RAWU, st0(), 2025), settings = { steuernummer: "98 123/4567", vst: "" };
    t("U1 allein (JAHR_ERKL mit einer ERKLAERUNG art=U1) gültig gegen JE2025.xsd; KZ 017 2.000", () => { near(uu.kz["017"], 2000); const e = validate(FON.fonU1Xml("981234567", 6, { year: "2025", u1: uu.kz, settings, erstellt: erst }), JE_XSD); assert.strictEqual(e, ""); });
    t("E1/E1a ohne U1 (U1 separat eingereicht) gültig gegen JE2025.xsd", () => {
      const s = st0(); s.jabInput = { "2025": {} }; const jj = S.computeJab(RAWU, s, 2025);
      const xml = FON.fonJahrXml("981234567", 8, { year: "2025", jab: jj, u1: S.uvaKzMap(jj.u1), settings: { steuernummer: "98 123/4567", betriebAdr: "Dorfstraße 1", betriebPlz: "6793", betriebOrt: "Gaschurn", brkz: "731", einkunftsart: "GW" }, ohneU1: true, erstellt: erst });
      assert.ok(!/art="U1"/.test(xml)); assert.strictEqual(validate(xml, JE_XSD), ""); });
  }
  t("U1 2026: ohne BMF-Schema → Hinweis 'Übermittlung ab Veröffentlichung des BMF-Schemas 2026'", () => { const b = FON.fonPruefeU1({ year: "2026", u1: {}, settings: { steuernummer: "98 123/4567" }, schema: false, heute: new Date("2027-02-01") }); assert.ok(b.some(x => x.art === "fehler" && /Veröffentlichung des BMF-Schemas 2026/.test(x.text))); });
}
// Live Q3 2026: Rechnung + Stornorechnung (sevDesk: Rechnung "bezahlt" ohne Zahlungsbetrag) – heben sich auf, kein Ausfall, kein KZ 090
{
  const P3 = S.periodOfKey("2026-Q3");
  const re = inv({ net: 1250, status: 1000, paid: 0, date: "2026-08-28", delivery: "2026-08-28", contactId: "c9", contact: "Vorarlberger Illwerke" });
  const sr = inv({ net: -1250, tax: -250, type: "SR", status: 1000, paid: 0, date: "2026-08-31", delivery: "2026-08-28", contactId: "c9", contact: "Vorarlberger Illwerke" });
  const other = inv({ net: 1000, status: 1000, paid: 1200, payDate: "2026-08-10", date: "2026-08-01", delivery: "2026-08-01" });
  const r = S.computeUva({ invoices: [re, sr, other], vouchers: [], creditNotes: [] }, st0(), P3), m = S.uvaKzMap(r);
  t("Storno-Paar: KZ 022 nur die andere Rechnung (1.000), kein KZ 090", () => { near(m["022"] && m["022"].base != null ? m["022"].base : m["022"], 1000); assert.ok(!m["090"], "090 gesetzt: " + JSON.stringify(m["090"])); });
  t("Storno-Paar: stornierte Rechnung gilt nicht als ausgebucht", () => { S.setRules({ invoices: [re, sr] }, st0()); assert.strictEqual(S.ausgebucht(re, st0()), null); });
}
// Live: RE-1199 (Rechnung 31.12., bezahlt 24.06.) – sevDesk hat sie in der abgegebenen Q2-UVA gezählt → in Q3 NICHT nachholen
{
  const P3 = S.periodOfKey("2026-Q3"), s = st0(); s.today = "2026-10-02"; s.uva = { "2026-Q2": { done: true, doneAt: "2026-08-10" } };
  const re = inv({ net: 246.66, tax: 49.34, status: 1000, paid: 296, payDate: "2026-06-24", date: "2026-12-31", delivery: "2026-12-31" });
  const r = S.computeUva({ invoices: [re], vouchers: [], creditNotes: [] }, s, P3), m = S.uvaKzMap(r);
  t("Anzahlung vor Rechnung, in sevDesk-Q2 gemeldet → nicht in Q3", () => { assert.ok(!m["022"] || Math.abs(+(m["022"].base != null ? m["022"].base : m["022"])) < 0.01, JSON.stringify(m)); });
}
// Bankregel mit Reverse Charge (fin-bankrules.js act.rc): Beleg 0 % mit Steuerregel 12 (Drittland) bzw. 14 (EU) – Lieferant ohne UID/Land,
// Name aus dem Kartenumsatz unbekannt. § 19 Abs. 1 UStG: 20 % von 100 → KZ 057 100/20 und dieselbe Vorsteuer KZ 066 20, Zahllast unverändert.
{
  const P3 = Q(2026, 3), base = inv({ net: 1000, tax: 200, date: "2026-07-10", delivery: "2026-07-10" });
  const rcUs = vou({ net: 100, tax: 0, rate: 0, date: "2026-08-03", taxRule: "12", supplier: "Kartenzahlung XY Ltd", supplierCountry: "", cat: "Software", fromRule: "b1" });
  const rcEu = vou({ net: 100, tax: 0, rate: 0, date: "2026-08-04", taxRule: "14", supplier: "Kartenzahlung XY Ltd", supplierCountry: "", cat: "Software" });
  const ohne = vou({ net: 100, tax: 0, rate: 0, date: "2026-08-03", taxRule: "", taxType: "default", supplier: "Kartenzahlung XY Ltd", supplierCountry: "", cat: "Software" });
  const U0 = S.computeUva({ invoices: [base], vouchers: [], creditNotes: [] }, st0(), P3);
  const U1 = S.computeUva({ invoices: [base], vouchers: [rcUs], creditNotes: [] }, st0(), P3);
  const U2 = S.computeUva({ invoices: [base], vouchers: [rcEu], creditNotes: [] }, st0(), P3);
  const U3 = S.computeUva({ invoices: [base], vouchers: [ohne], creditNotes: [] }, st0(), P3);
  t("RC-Bankregel (US-Leistung, Regel 12): KZ 057 100/20, KZ 066 20", () => { near(kz(U1, "057"), 100); near(kz(U1, "057", "tax"), 20); near(kz(U1, "066", "tax"), 20); });
  t("RC-Bankregel: Zahllast unverändert (RC neutral)", () => { near(U1.zahllast, U0.zahllast, "Zahllast"); near(U1.ust - U0.ust, 20, "USt +20"); near(U1.vst - U0.vst, 20, "VSt +20"); });
  t("RC-Bankregel (EU-Leistung, Regel 14): KZ 057/066, nicht 070/072 (kein ig. Erwerb)", () => { near(kz(U2, "057"), 100); near(kz(U2, "066", "tax"), 20); near(kz(U2, "070"), 0); near(kz(U2, "072", "tax"), 0); });
  t("RC-Bankregel: Kennzahlen-Map 057/066", () => { const m = S.uvaKzMap(U1); near(m["057"], 20); near(m["066"], 20); });
  t("ohne RC-Kennzeichen: 0 %-Beleg eines unbekannten Lieferanten ist kein Reverse Charge", () => { near(kz(U3, "057"), 0); near(kz(U3, "066", "tax"), 0); });
}
/* ===================== Istbesteuerung (§ 17 UStG) ab 2026 ===================== */
{
  const stI = () => Object.assign(st0(), { settings: { besteuerung: "ist", istAb: "2026-01-01" } });
  const pay = (d, a) => ({ date: d, amount: a });
  const r1 = inv({ net: 1000, tax: 200, date: "2026-06-20", delivery: "2026-06-15", status: 1000, paid: 1200, pays: [pay("2026-07-10", 1200)] });   // Leistung Q2, bezahlt Q3
  const r2 = inv({ net: 500, tax: 100, date: "2026-08-01", delivery: "2026-08-01", status: 200, paid: 0 });                                     // offen → nichts
  const r3 = inv({ net: 2000, tax: 400, date: "2026-07-01", delivery: "2026-07-01", status: 750, paid: 1200, pays: [pay("2026-09-15", 1200)] }); // halb bezahlt
  const old = inv({ net: 300, tax: 60, date: "2025-12-10", delivery: "2025-12-10", status: 1000, paid: 360, pays: [pay("2026-01-20", 360)] });   // 2025 nach Soll versteuert
  const sr = inv({ type: "SR", net: -500, tax: -100, date: "2026-08-20", lines: [{ rate: 20, net: -500, tax: -100 }], status: 1000, paid: 0 });   // Storno ohne Rückzahlung
  const eu = inv({ net: 800, tax: 0, rate: 0, taxRule: "17", uid: "DE123456789", country: "DE", date: "2026-08-12", delivery: "2026-08-10", status: 200 });   // ZM nach Leistung
  const v1 = vou({ net: 100, tax: 20, date: "2026-06-25", status: 1000, paid: 120, payDate: "2026-07-02", supplier: "Bürobedarf GmbH" });   // VSt erst bei Zahlung (Q3)
  const v2 = vou({ net: 50, tax: 10, date: "2026-08-05", status: 100, paid: 0, supplier: "Druck GmbH" });                                      // unbezahlt → keine VSt
  const g = vou({ net: 300, taxRule: "14", date: "2026-07-31", status: 100, paid: 0, supplier: "Google Ireland Ltd", cat: "Werbung" });         // RC unabhängig von Zahlung
  const raw = { invoices: [r1, r2, r3, old, sr, eu], vouchers: [v1, v2, g], creditNotes: [] };
  const Q3 = S.computeUva(raw, stI(), Q(2026, 3)), Q2 = S.computeUva(raw, stI(), Q(2026, 2)), Q1 = S.computeUva(raw, stI(), Q(2026, 1));
  t("Ist: Umsatzsteuer im Monat der Zahlung (Leistung Q2, bezahlt Q3 → Q3), Teilzahlung anteilig, offene Rechnung nicht", () => { near(kz(Q3, "022"), 1000 + 1000); near(kz(Q3, "022", "tax"), 400); near(kz(Q2, "022"), 0); });
  t("Ist: Rechnung aus 2025 (dort nach Soll versteuert) beim Zahlungseingang 2026 nicht nochmal", () => { near(kz(Q1, "022"), 0); });
  t("Ist: Storno ohne Rückzahlung mindert nichts", () => { assert.ok(!(Q3.K["090"] && Q3.K["090"].tax)); near(kz(Q3, "022"), 2000); });
  t("Ist: Vorsteuer erst bei Zahlung, unbezahlte Rechnung ohne Vorsteuer", () => { near(kz(Q3, "060", "tax"), 20); near(kz(Q2, "060", "tax"), 0); });
  t("Ist: Reverse Charge und ZM weiter nach Leistung (unabhängig von der Zahlung)", () => { near(kz(Q3, "057"), 300); near(kz(Q3, "066", "tax"), 60); assert.ok(S.zmRows(Q3).some(z => z.net === 800)); });
  t("Ist: Zahllast = USt der Zahlungen − bezahlte Vorsteuer (RC neutral)", () => { near(Q3.zahllast, 400 - 20); });
  t("Soll bleibt Standard, wenn nichts eingestellt ist (Leistung Q2 → Q2)", () => { near(kz(S.computeUva(raw, st0(), Q(2026, 2)), "022"), 1000); });
  t("Ist ab 2026: Jahre davor weiter nach Soll", () => { const o2 = inv({ net: 100, tax: 20, date: "2025-08-01", delivery: "2025-08-01", status: 200 }); near(kz(S.computeUva({ invoices: [o2], vouchers: [] }, stI(), Q(2025, 3)), "022"), 100); });
  t("Besteuerungsart je Jahr für die Anzeige", () => { assert.strictEqual(S.besteuerungTxt(stI(), "2026"), "Istbesteuerung"); assert.strictEqual(S.besteuerungTxt(stI(), "2025"), "Sollbesteuerung"); assert.strictEqual(S.besteuerungTxt(st0(), "2026"), "Sollbesteuerung"); });
}
/* ===================== Gleiche Nummer: Beleg und Rechnung der eigenen Buchhaltung (IDs ab 900000000 je Belegart) ===================== */
{
  const ri = inv({ id: "900000005", net: 500, date: "2026-08-10", delivery: "2026-08-10" }), rv = vou({ id: "900000005", net: 300, tax: 60, date: "2026-08-12", cat: "Software" });
  const raw = { invoices: [ri], vouchers: [rv], creditNotes: [] }, s = st0(); s.docs["v900000005"] = { kz: "ignore" };
  const r = S.computeUva(raw, s, Q(2026, 3));
  t("Gleiche Nummer: Einordnung des Belegs („v…“) trifft nicht die Rechnung", () => { near(kz(r, "022"), 500); near(kz(r, "060", "tax"), 0); });
  t("Gleiche Nummer: docKey trennt Beleg und Rechnung, sevDesk-IDs bleiben", () => { assert.strictEqual(S.docKey(rv), "v900000005"); assert.strictEqual(S.docKey(ri), "900000005"); assert.strictEqual(S.docKey({ id: "153873134", cd: "C" }), "153873134"); });
  t("Gleiche Nummer: explainDoc mit Art bzw. „v…“ erklärt den Beleg, nicht die Rechnung", () => {
    assert.strictEqual(S.explainDoc(raw, st0(), "900000005", "voucher").art, "Eingang"); assert.strictEqual(S.explainDoc(raw, st0(), "v900000005").art, "Eingang");
    assert.strictEqual(S.explainDoc(raw, st0(), "900000005", "invoice").art, "Ausgang"); assert.strictEqual(S.explainDoc(raw, st0(), "v900000005").key, "v900000005"); });
}

/* ===================== USt-Prüfung (mismatches → type "check"): Belege ohne/mit unpassender Regel ===================== */
{
  const z = (o) => vou(Object.assign({ tax: 0, rate: 0, taxRule: "", date: "2026-08-10", supplierCountry: "" }, o));
  const geiger = z({ net: 353.18, supplier: "Geiger GmbH & Co. KG", desc: "Folien Oracal, ig. Erwerb 08/2026", cat: "Wareneinkauf" });
  const pcom = z({ net: 842.81, supplier: "Print.com B.V.", desc: "Week 35", cat: "Wareneinkauf" });
  const cn = z({ net: 48.3, supplier: "Zhengzhouhanzhouboyangjinchukou Maoyi Youxiangongsi", taxRule: "8", cat: "Betriebs- und Geschäftsausstattung" });
  const cnOk = z({ net: 7.48, supplier: "Shenzhenshi Shengkai Zhinengkeji Youxiangongsi", taxRule: "8", cat: "Wareneinkauf" });
  const apple = vou({ net: 17.91, tax: 3.58, supplier: "Apple Distribution International Ltd.", date: "2026-09-05", cat: "Software-Miete" });
  const warerc = z({ net: 24, supplier: "Creativ Collection Verlag GmbH", taxRule: "14", cat: "Wareneinkauf" });
  const sev1 = z({ net: 34.9, supplier: "Buchhaltung XY GmbH", desc: "Abo Oktober · Reverse Charge", cat: "Buchführungskosten" });
  const ok = z({ net: 12, supplier: "Geiger GmbH & Co. KG", desc: "ig. Erwerb", cat: "Wareneinkauf" });
  const raw = { local: true, invoices: [], vouchers: [geiger, pcom, cn, cnOk, apple, warerc, sev1, ok], creditNotes: [] };
  const s = st0(); s.supMap = { "shenzhenshi shengkai zhinengkeji youxiangongsi": "ige" }; s.docs[ok.id] = { checkOk: true };
  const mm = S.mismatches(raw, s, "2026-07-01", "2026-09-30"), of = v => mm.filter(m => m.doc === v);
  t("USt-Prüfung: Beleg ohne Regel mit „ig. Erwerb“ im Text → Regel 8 vorgeschlagen und korrigierbar", () => { const m = of(geiger)[0]; assert.ok(m && m.sub === "ige", JSON.stringify(of(geiger))); assert.strictEqual(m.rule, "8"); assert.ok(m.fixable); assert.strictEqual(m.kz, "ige"); });
  t("USt-Prüfung: Print.com ohne Regel zählt jetzt als ig. Erwerb (NL) und die fehlende Regel 8 wird angezeigt", () => { const r = S.computeUva({ invoices: [], vouchers: [pcom], creditNotes: [] }, st0(), Q(2026, 3)); near(kz(r, "070"), 842.81); near(kz(r, "065", "tax"), 168.56);
    const m = of(pcom)[0]; assert.ok(m && m.rule === "8" && m.fixable, JSON.stringify(of(pcom).map(x => [x.type, x.rule, x.fixable]))); });
  t("USt-Prüfung: Händler aus China als ig. Erwerb → Hinweis Drittland (Regel 10 / keine Kennzahl, „EU-Lager“ möglich)", () => { const m = of(cn)[0]; assert.ok(m && m.sub === "dritt"); assert.strictEqual(m.kz, "none"); assert.ok(m.supOk); });
  t("USt-Prüfung: Lieferant per Zuordnung als ig. Erwerb bestätigt → kein Hinweis", () => { assert.strictEqual(of(cnOk).length, 0); });
  t("USt-Prüfung: ausländischer Anbieter mit österr. USt → OSS-Hinweis ohne Regeländerung", () => { const m = of(apple)[0]; assert.ok(m && m.sub === "oss" && m.hint && !m.fixable); });
  t("USt-Prüfung: Ware als Reverse Charge gebucht → ig. Erwerb (Regel 8)", () => { const m = of(warerc)[0]; assert.ok(m && m.sub === "warerc" && m.rule === "8"); });
  t("USt-Prüfung: „Reverse Charge“ im Belegtext ohne Regel → Regel 14", () => { const m = of(sev1)[0]; assert.ok(m && m.sub === "rc" && m.rule === "14", JSON.stringify(of(sev1))); });
  t("USt-Prüfung: „Passt so“ (checkOk) blendet den Hinweis aus", () => { assert.strictEqual(of(ok).length, 0); });
}

// ---------- Druckshop Frankreich (02.12.2026): Autoliquidation (Ausgang) und TVA von Print.com (Eingang) ----------
{
  const frInv = inv({ net: 500, tax: 0, rate: 0, date: "2026-12-10", country: "FR", uid: "FR12345678901", contact: "Beispiel SARL", footText: "Autoliquidation – art. 283-1 du CGI." });
  const frIgl = inv({ net: 300, tax: 0, rate: 0, date: "2026-12-11", country: "FR", uid: "FR12345678901", contact: "Muster SAS" });
  const pcFr = vou({ net: 400, tax: 80, date: "2026-12-12", supplier: "Print.com B.V.", supplierCountry: "NL", taxRule: "" });
  const pcOld = vou({ net: 100, tax: 20, date: "2026-11-12", supplier: "Print.com B.V.", supplierCountry: "NL", taxRule: "9" });
  const rr = S.computeUva({ invoices: [frInv, frIgl], vouchers: [pcFr, pcOld], creditNotes: [] }, st0(), Q(2026, 4));
  t("Frankreich: Autoliquidation-Rechnung ist nicht steuerbar – nicht in KZ 000/017, nicht in der ZM", () => {
    assert.ok(rr.other.ns.some(x => x.doc === frInv), "in „nicht steuerbar“");
    assert.ok(!rr.zm.some(x => x.doc === frInv), "nicht in der ZM"); near(kz(rr, "017"), 0, "nicht in KZ 017"); assert.ok(rr.zm.some(x => x.doc === frIgl), "0-%-Rechnung ohne Hinweis bleibt wie bisher ZM"); });
  t("Frankreich: TVA auf Print.com-Rechnung ab 12/2026 = ausländische USt (Erstattung), keine KZ-060-Vorsteuer", () => {
    assert.ok(rr.other.fx.some(x => x.doc === pcFr), "in fx"); assert.ok(!rr.other.fx.some(x => x.doc === pcOld), "alte Belege bleiben wie gebucht"); });
  t("Frankreich: Vorsteuer-Erstattung der DGFiP (Einnahme 0 %) ist kein Umsatz – nicht in KZ 000, nicht zu prüfen", () => {
    const ref = vou({ net: 80, tax: 0, rate: 0, cd: "D", date: "2027-03-10", supplier: "DGFiP – Service des impôts des entreprises étrangères", desc: "Vorsteuer-Erstattung Frankreich – Remboursement TVA", taxRule: "" });
    const r3 = S.computeUva({ invoices: [], vouchers: [ref], creditNotes: [] }, st0(), Q(2027, 1));
    near(kz(r3, "000"), 0, "nicht in KZ 000"); assert.ok(!r3.review.some(x => x.doc === ref), "nicht in „bitte prüfen“"); });
}

// ---------- Druckshop Ausland (17.12.2026): Dreiecksgeschäft Print.com NL → FS Creative AT → Firma im Lieferland, alle Länder ----------
{
  const stI = () => Object.assign(st0(), { settings: { besteuerung: "ist", istAb: "2026-01-01" }, today: "2026-12-17" });
  const NOTE = "Innergemeinschaftliches Dreiecksgeschäft gemäß Art. 25 UStG (Art. 141 MwSt-Richtlinie) – die Steuerschuld geht auf den Leistungsempfänger über.";
  const UIDS = { CZ: "CZ12345678", FR: "FR12345678901", EE: "EE123456789", IT: "IT12345678901", ES: "ESB12345678", PL: "PL1234567890", PT: "PT123456789", SE: "SE123456789001", DK: "DK12345678", GR: "EL123456789", BE: "BE0123456789", FI: "FI12345678", IE: "IE1234567T", LU: "LU12345678" };
  const d3 = (cc, o) => inv(Object.assign({ net: 500, tax: 0, rate: 0, taxRule: "3", uid: UIDS[cc], country: cc, contact: "Firma " + cc, footText: NOTE + " UID Leistungsempfänger: " + UIDS[cc] + ".", date: "2026-12-10", delivery: "2026-12-14", status: 1000, paid: 500, pays: [{ date: "2026-12-08", amount: 500 }] }, o));
  const all = Object.keys(UIDS).map(cc => d3(cc));
  const pc16 = vou({ net: 300, tax: 0, rate: 0, taxRule: "16", date: "2026-12-11", supplier: "Print.com B.V.", supplierCountry: "NL", cat: "Wareneinkauf", desc: "Dreiecksgeschäft ES" });
  const r = S.computeUva({ invoices: all, vouchers: [pc16], creditNotes: [] }, stI(), Q(2026, 4)), z = S.zmRows(r);
  t("Dreieck alle Länder (inkl. GR mit EL-UID): je Empfänger-UID eine ZM-Zeile mit Kennzeichen, nicht in KZ 000/017", () => {
    Object.keys(UIDS).forEach(cc => assert.ok(z.some(x => x.uid === UIDS[cc] && x.dreieck && x.kind === "L" && Math.abs(x.net - 500) < 0.01 && x.valid.ok), cc));
    near(kz(r, "000"), 0); near(kz(r, "017"), 0); });
  t("Print.com Regel 16 (ig. Erwerb im Dreiecksgeschäft) → nur KZ 077, kein 070/072/065", () => { near(kz(r, "077"), 300); near(kz(r, "070"), 0); near(kz(r, "072"), 0); near(kz(r, "065", "tax"), 0); });
  t("Dreieck bei Istbesteuerung: ZM nach Rechnungsdatum, nicht nach Vorkasse-Zahlung (bezahlt 30.12., Rechnung 04.01.)", () => {
    const x = d3("PL", { date: "2027-01-04", delivery: "2027-01-08", pays: [{ date: "2026-12-30", amount: 500 }] }), raw = { invoices: [x], vouchers: [], creditNotes: [] };
    assert.ok(!S.computeUva(raw, stI(), Q(2026, 4)).zm.length, "nicht in Q4 2026"); assert.ok(S.zmRows(S.computeUva(raw, stI(), Q(2027, 1))).some(y => y.uid === UIDS.PL && y.dreieck)); });
  t("Gutschrift zu Dreieck-Rechnung (mit übernommenem Hinweis) mindert die ZM-Dreieckszeile im Monat der Gutschrift, nicht KZ 017", () => {
    const cn = { id: "cnD", nr: "GU-D", type: "GU", status: 200, date: "2026-12-15", taxRule: "3", contact: "Firma ES", uid: UIDS.ES, country: "ES", footText: "Der Betrag wird Ihnen erstattet. \n" + NOTE, net: 100, tax: 0, gross: 100, paid: 0, lines: [{ rate: 0, net: 100, tax: 0 }] };
    const rr = S.computeUva({ invoices: [d3("ES")], vouchers: [], creditNotes: [cn] }, stI(), Q(2026, 4));
    near(kz(rr, "017"), 0); assert.ok(S.zmRows(rr).some(x => x.uid === UIDS.ES && x.dreieck && Math.abs(x.net - 400) < 0.01), JSON.stringify(S.zmRows(rr).map(x => [x.uid, x.net, x.dreieck]))); });
  t("Prüfung: Dreieck-Rechnung ohne Leistungsdatum wird gemeldet", () => { const x = d3("SE", { delivery: null }); assert.ok(S.mismatches({ invoices: [x], vouchers: [], creditNotes: [] }, stI(), "2026-12-01", "2026-12-31").some(m => m.doc === x && m.type === "delivery")); });
}
{
  t("U13-XML: Dreieck-Zeile (GR, UID mit EL) trägt das Dreiecks-Kennzeichen", () => {
    const x = FON.fonZmXml("981234567", 9, { von: "2026-10", bis: "2026-12", kundeninfo: "ZM", zeilen: [{ uid: "EL123456789", betrag: 500, sonstigeLeistung: false, dreieck: true }], erstellt: erst });
    assert.ok(/EL123456789/.test(x), "UID mit EL"); assert.ok(/<DREIECK>\s*(1|J|true)\s*<\/DREIECK>/i.test(x), "Kennzeichen Dreieck"); });
}

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}

console.log((fail ? "FEHLER" : "OK") + ": " + pass + " bestanden, " + fail + " fehlgeschlagen");
fails.forEach(f => console.log(" ✗ " + f));
process.exit(fail ? 1 : 0);
