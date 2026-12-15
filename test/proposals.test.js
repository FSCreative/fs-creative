"use strict";
// „Zur Prüfung“ (fin-proposals.js): automatische Läufe buchen nichts mehr, sie legen Vorschläge ab; accept() bucht genau wie früher.
// Ausnahme seit 28.10.2026 (Simon: „brauche keine Prüfung“): Zahlungseingänge (Bank + Mollie) exakt und eindeutig → automatisch verbucht,
// sichtbar unter „Automatisch verbucht“ und rückgängig machbar. Die Tests laufen wie der Server mit eingeschaltetem autoPay, festem Stichtag
// und gemeldeten Quartalen Q1/Q2 2026 (wie readSteuer nach der Übernahme).
// Läuft ohne Datenbank: fin-local.js mit einem Speicher-Fake für fin.js.
const assert = require("assert");
const path = require("path");
const ROOT = path.join(__dirname, "..");
let pass = 0, fail = 0; const fails = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; fails.push(name + ": " + (e && e.message)); } }

function memFin(seed) {
  const meta = {};
  return {
    meta,
    init: async () => true,
    db: () => ({ query: async (sql) => /^select type, id, data from fin_obj/.test(sql) ? { rows: seed.map(([type, data]) => ({ type, id: String(data.id), data })) } : { rows: [], rowCount: 0 } }),
    getMeta: async k => (k in meta ? JSON.parse(JSON.stringify(meta[k])) : null),
    setMeta: async (k, v) => { meta[k] = JSON.parse(JSON.stringify(v)); },
    putFileRaw: async () => {}, getFile: async () => null,
  };
}
const acc = (id, name) => ["CheckAccount", { id, name, status: "100", type: "online" }];
const tx = (id, accId, amount, date, name, purpose) => ["CheckAccountTransaction", { id, checkAccount: { id: accId, objectName: "CheckAccount" }, amount: amount.toFixed(2), valueDate: date + "T00:00:00+02:00", entryDate: date + "T00:00:00+02:00", payeePayerName: name, paymtPurpose: purpose, status: "100" }];

const TODAY = "2026-10-28", REPORTED = [{ from: "2026-01-01", to: "2026-03-31" }, { from: "2026-04-01", to: "2026-06-30" }];
function setup(seed) {
  const fin = memFin(seed || [
    acc("1", "George"), acc("2", "PayPal"),
    ["AccountingType", { id: "27", name: "Software", status: "100" }],
    tx("101", "1", -23.5, "2026-10-01", "WORLD4YOU INTERNET SERVICES", "Webhosting Oktober"),
    tx("102", "1", -9.9, "2026-10-02", "Spotify AB", "Abo"),
    tx("103", "1", -40, "2026-10-03", "Max Mustermann", "Miete Garage"),
    ["Invoice", { id: "700", invoiceType: "RE", status: "200", invoiceNumber: "RE-1001", sumGross: "50.00", paidAmount: "0", headText: "Mollie tr_abc123", invoiceDate: "2026-10-01T00:00:00+02:00" }],
    ["CheckAccountTransaction", { id: "104", checkAccount: { id: "2", objectName: "CheckAccount" }, amount: "48.50", mollieGross: "50.00", mollieFeeAmt: "1.50", molliePayment: "tr_abc123", mollieType: "payment", mollieId: "mtx1", valueDate: "2026-10-04T00:00:00+02:00", payeePayerName: "Kunde", paymtPurpose: "Zahlung tr_abc123", status: "100" }],
    ["Voucher", { id: "500", voucherType: "VOU", status: "100", creditDebit: "C", supplierName: "Spotify AB", description: "Abo Oktober", voucherDate: "2026-10-01T00:00:00+02:00", sumGross: "9.90", paidAmount: "0" }],
  ]);
  const L = require(path.join(ROOT, "fin-local.js"))({ fin, renderPdf: async () => ({}), mailSend: async () => ({}) });
  // wie server.js: autoPay an (eigene Buchhaltung + Datenbank), Stichtag, gemeldete Zeiträume
  const P = require(path.join(ROOT, "fin-proposals.js"))({ L, getMeta: fin.getMeta, setMeta: fin.setMeta, rules: () => R, autoPay: () => true, today: () => TODAY, reportedPeriods: () => REPORTED });
  const R = require(path.join(ROOT, "fin-bankrules.js"))({ L, P: () => P, getMeta: fin.getMeta, setMeta: fin.setMeta });
  L.setProposer(P);
  P.register("rule", { exec: it => R.acceptProposal(it.payload) });
  const M = require(path.join(ROOT, "fin-mollie.js"))({ L, P: () => P, today: () => TODAY });
  ["mollie-match", "mollie-fee", "mollie-payout", "mollie-income", "mollie-credit", "mollie-txfee"].forEach(k => P.register(k, { exec: it => M.accept(k, it.payload) }));
  P.register("transfer", { exec: it => L.pairApply(it.payload.aId, it.payload.bId) });
  return { fin, L, P, R, M };
}
const logsOf = (L, txId) => L.all("CheckAccountTransactionLog").filter(l => l.checkAccountTransaction && String(l.checkAccountTransaction.id) === String(txId));

(async () => {
  const { fin, L, P, R, M } = setup();
  await L.load();
  await R.handle({ op: "save", rule: { id: "r1", name: "World4You", cond: { name: "world4you" }, act: { type: "beleg", category: "27", rate: 20 } } });
  const vouBefore = L.all("Voucher").length;

  await t("Regel-Lauf (automatisch) bucht nichts, legt einen Vorschlag an", async () => {
    const r = await R.run();
    assert.strictEqual(r.done, 0); assert.strictEqual(r.proposed, 1);
    assert.strictEqual(L.get("CheckAccountTransaction", "101").status, "100");
    assert.strictEqual(L.all("Voucher").length, vouBefore);
    const v = await P.view(); assert.strictEqual(v.count, 1); assert.strictEqual(v.items[0].kind, "rule"); assert.strictEqual(v.items[0].txId, "101");
    assert.ok(fin.meta.proposals && fin.meta.proposals.items.length === 1, "in fin_meta „proposals“ gespeichert");
  });
  await t("zweiter Lauf: kein doppelter Vorschlag (gleicher Schlüssel)", async () => { const r = await R.run(); assert.strictEqual(r.proposed, 0); assert.strictEqual((await P.list()).length, 1); });
  await t("accept() bucht genau wie früher: Beleg angelegt und mit dem Umsatz verknüpft", async () => {
    const id = (await P.list())[0].id; await P.accept(id);
    const t101 = L.get("CheckAccountTransaction", "101"); assert.strictEqual(t101.status, "200");
    assert.strictEqual(L.all("Voucher").length, vouBefore + 1);
    const lg = logsOf(L, "101"); assert.strictEqual(lg.length, 1); const v = L.get("Voucher", lg[0].object.id);
    assert.strictEqual(v.fromRule, "r1"); assert.strictEqual(+v.sumGross, 23.5);
    assert.strictEqual((await P.list()).length, 0, "Vorschlag ist weg"); assert.strictEqual(fin.meta.proposals.log[0].kind, "rule");
  });
  await t("abgelehnte Vorschläge kommen nicht wieder", async () => {
    await R.handle({ op: "save", rule: { id: "r2", name: "Garage privat", cond: { name: "mustermann" }, act: { type: "privat" } } });
    assert.strictEqual((await R.run()).proposed, 1);
    const id = (await P.list())[0].id; await P.reject(id);
    assert.strictEqual((await R.run()).proposed, 0); assert.strictEqual((await P.list()).length, 0);
    assert.strictEqual(L.get("CheckAccountTransaction", "103").status, "100");
  });
  await t("„Jetzt anwenden“ (Klick im Regel-Dialog) wendet sofort an", async () => {
    const r = await R.handle({ op: "apply", id: "r2" }); assert.strictEqual(r.done, 1);
    assert.strictEqual(L.get("CheckAccountTransaction", "103").status, "300");
  });
  await t("Geldtransit beim Import: eindeutig → automatisch gebucht, mehrdeutig → nur Vorschlag", async () => {
    const h = (a, x) => a + ":" + x.date + ":" + x.amount + ":" + x.purpose;
    await L.importBank("2", [{ date: "2026-10-05", amount: -150, name: "PayPal", purpose: "Abbuchung auf Bankkonto" }], h);
    const r = await L.importBank("1", [{ date: "2026-10-06", amount: 150, name: "PayPal Europe", purpose: "Übertrag PayPal" }], h);
    assert.strictEqual(r.paired, 1);
    assert.strictEqual((await P.list()).filter(x => x.kind === "transfer").length, 0);   // eindeutig → schon gebucht
    const pair = L.all("CheckAccountTransaction").filter(x => Math.abs(Math.abs(+x.amount) - 150) < 0.01);
    pair.forEach(x => { assert.strictEqual(x.status, "400"); assert.ok(x.transitWith); });
    // zwei gleich hohe Gegenbuchungen → nicht eindeutig → Vorschlag, erst accept bucht
    await L.importBank("2", [{ date: "2026-10-10", amount: -80, name: "PayPal", purpose: "Abbuchung auf Bankkonto" }], h);
    await L.importBank("1", [{ date: "2026-10-11", amount: 80, name: "PayPal Europe", purpose: "Übertrag PayPal A" }, { date: "2026-10-12", amount: 80, name: "PayPal Europe", purpose: "Übertrag PayPal B" }], h);
    const tr = (await P.list()).filter(x => x.kind === "transfer"); assert.strictEqual(tr.length, 1);
    tr[0].txIds.forEach(id => assert.strictEqual(L.get("CheckAccountTransaction", id).status, "100"));
    await P.accept(tr[0].id);
    tr[0].txIds.forEach(id => { const x = L.get("CheckAccountTransaction", id); assert.strictEqual(x.status, "400"); assert.ok(x.transitWith); });
  });
  await t("veraltete Vorschläge fallen beim Auflisten weg", async () => {
    await P.add({ kind: "rule", key: "test:stale", txId: "102", title: "x", payload: {} });
    assert.strictEqual((await P.list()).length, 1);
    const x = L.get("CheckAccountTransaction", "102"); x.status = "300"; await L.save("CheckAccountTransaction", x);
    assert.strictEqual((await P.list()).length, 0);
    x.status = "100"; await L.save("CheckAccountTransaction", x);
  });
  await t("Mollie: eindeutige Zahlung (Mollie-ID in der Rechnung) → automatisch verbucht inkl. Gebühr, sichtbar, rückgängig machbar – danach nur Vorschlag, accept bucht", async () => {
    assert.strictEqual(await M.autoMatch(L.get("CheckAccountTransaction", "104")), true);
    assert.strictEqual(String(L.get("Invoice", "700").status), "1000"); assert.strictEqual(L.get("CheckAccountTransaction", "104").status, "200");
    assert.ok(L.all("Voucher").some(v => v.creditDebit === "C" && /Mollie/.test(v.supplierName) && Math.abs(+v.sumGross - 1.5) < 0.005), "Gebühr als Zahlungsgebühr gebucht");
    const v = await P.view(), a = v.auto.find(x => x.txId === "104"); assert.ok(a && a.nr === "RE-1001" && a.source === "Mollie", "Eintrag „Automatisch verbucht“");
    assert.ok(v.log.some(l => l.auto && /^Automatisch verbucht: Mollie-Zahlung → Rechnung RE-1001/.test(l.title)), "Zur Prüfung → zuletzt erledigt");
    assert.ok(!v.items.some(x => x.txId === "104"), "kein offener Vorschlag mehr");
    assert.strictEqual(await M.autoVouchers(), 0, "kein Einnahme-Beleg-Vorschlag, wenn eine Rechnung passt");
    await P.autoUndo(a.id);
    assert.strictEqual(String(L.get("Invoice", "700").status), "200"); assert.strictEqual(L.get("CheckAccountTransaction", "104").status, "100");
    assert.ok(!L.all("Voucher").some(x => x.origin && String(x.origin.id) === "700"), "Gebührenbeleg mit gelöst");
    assert.strictEqual(await M.autoMatch(L.get("CheckAccountTransaction", "104")), true);
    const m = (await P.list()).find(x => x.kind === "mollie-match" && x.txId === "104"); assert.ok(m, "nach „Rückgängig“ nur noch Vorschlag");
    assert.strictEqual(L.get("CheckAccountTransaction", "104").status, "100", "nicht wieder automatisch");
    await P.accept(m.id);
    assert.strictEqual(String(L.get("Invoice", "700").status), "1000"); assert.strictEqual(L.get("CheckAccountTransaction", "104").status, "200");
  });
  await t("Vorschlag beim Öffnen eines Belegs: passender offener Umsatz", async () => {
    const s = await P.suggestVoucher("500"); assert.ok(s.candidates.length >= 1); assert.strictEqual(s.candidates[0].type, "tx"); assert.strictEqual(s.candidates[0].id, "102");
    assert.deepStrictEqual(s.candidates[0].do.body, { txId: "102", op: "voucher", voucherId: "500", confirm: true });
  });
  await t("Vorschlag beim Scannen (suggestFor, noch ohne Beleg-ID): passender offener Umsatz, nichts gebucht", async () => {
    const s = await P.suggestFor({ amount: "9,90", date: "2026-10-01", name: "Spotify AB", credit: true });
    assert.ok(s.candidates.length >= 1, JSON.stringify(s)); const c = s.candidates[0];
    assert.strictEqual(c.type, "tx"); assert.strictEqual(c.id, "102"); assert.ok(c.score >= 60, "hoher Score → im Dialog vorausgewählt: " + c.score);
    assert.strictEqual(c.name, "Spotify AB"); assert.strictEqual(c.date, "2026-10-02");
    assert.deepStrictEqual(c.do.body, { txId: "102", op: "voucher", voucherId: null, confirm: true });
    assert.strictEqual(L.get("CheckAccountTransaction", "102").status, "100", "nur Vorschlag – Umsatz bleibt offen");
    const sv = await P.suggestVoucher("500"), cv = s.candidates[0], vv = sv.candidates.find(x => x.id === "102");
    assert.strictEqual(vv.score, cv.score, "gleiche Bewertung wie suggestVoucher");
    const ab = (await P.suggestFor({ amount: 12.34, date: "2026-10-01", name: "Spotify AB" })).candidates;   // anderer Betrag, gleiches Unternehmen → gezeigt, aber nie vorausgewählt
    assert.ok(ab.length >= 1 && ab.every(x => x.score < 60 && x.reasons.indexOf("Betrag weicht ab") > -1), "anderer Betrag: nur nach Name, unter 60");
    assert.strictEqual((await P.suggestFor({ amount: 12.34, date: "2026-10-01", name: "Unbekannt GmbH" })).candidates.length, 0, "anderer Betrag und anderer Name");
    assert.ok((await P.suggestFor({ amount: "", date: "2026-10-01", name: "Spotify AB" })).candidates.length >= 1, "ohne Betrag nach Name");
    assert.strictEqual((await P.suggestFor({ amount: 9.9, date: "2026-12-20", name: "Spotify AB" })).candidates.length, 0, "Datum zu weit weg");
    assert.strictEqual((await P.suggestFor({ amount: 9.9, date: "2026-10-01", cd: "D" })).candidates.length, 0, "Einnahme statt Ausgabe");
    assert.strictEqual((await P.suggestFor({ amount: 9.9, date: "2026-10-01", name: "Unbekannt" })).candidates.length, 0, "anderer Name im Buchungstext → kein Kandidat");
    const ns = await P.suggestFor({ amount: 9.9, date: "2026-10-01", name: "" }); assert.strictEqual(ns.candidates[0].id, "102"); assert.ok(ns.candidates[0].score <= 55, "ohne Lieferant höchstens 55: " + ns.candidates[0].score);
  });
  await t("Vorschlag beim Öffnen eines Umsatzes: offener Beleg + „wie zuletzt“", async () => {
    const s = await P.suggestTx("102"); assert.ok(s.candidates.some(c => c.type === "voucher" && c.id === "500"), JSON.stringify(s.candidates));
    const h = await L.importBank("1", [{ date: "2026-11-01", amount: -23.5, name: "WORLD4YOU INTERNET SERVICES", purpose: "Webhosting November" }], (a, x) => a + x.date);
    const nid = L.all("CheckAccountTransaction").find(x => /November/.test(x.paymtPurpose)).id; assert.ok(h.added === 1);
    const s2 = await P.suggestTx(nid), like = s2.candidates.find(c => c.type === "like");
    assert.ok(like, JSON.stringify(s2.candidates)); assert.strictEqual(like.do.body.act.category, "27"); assert.strictEqual(+like.do.body.act.rate, 20);
  });
  // Buchungstext statt nur Betrag+Datum (Beispiel aus dem Alltag: A1-Beleg wurde einer WORLD4YOU-Kartenzahlung vorgeschlagen)
  const mkTx = (id, amount, date, name, purpose) => L.save("CheckAccountTransaction", { id, checkAccount: { id: "1", objectName: "CheckAccount" }, amount: amount.toFixed(2), valueDate: date + "T00:00:00+02:00", entryDate: date + "T00:00:00+02:00", payeePayerName: name, paymtPurpose: purpose, status: "100" });
  const mkVou = (id, sup, gross, date, extra) => L.save("Voucher", Object.assign({ id, voucherType: "VOU", status: "100", creditDebit: "C", supplierName: sup, description: "", voucherDate: date + "T00:00:00+02:00", sumGross: gross.toFixed(2), paidAmount: "0" }, extra || {}));
  await mkTx("201", -24, "2026-10-01", "", "E-COMM 24,00 AT K1 01.10. 08:35 WORLD4YOU INTERNET SER LINZ");
  await mkTx("202", -11.99, "2026-10-02", "", "E-COMM 11,99 IE K1 02.10. 10:12 APPLE.COM/BILL HOLLYHILL 372");
  await mkTx("203", -37.5, "2026-10-03", "", "Umsatz");
  await mkTx("204", -61.2, "2026-10-04", "VORARLBERGER LANDES-VERSICHERUNG", "Praemie 4. Quartal");
  await mkVou("601", "A1 Telekom Austria AG", 24, "2026-10-01");
  await mkVou("602", "Apple", 11.99, "2026-10-01");
  await mkVou("603", "Hausverwaltung Muster", 37.5, "2026-10-01");
  await mkVou("604", "Landes-Versicherung", 61.2, "2026-10-01");
  await mkVou("605", "Apple", 11.99, "2026-10-01", { voucherType: "RV" });
  await t("A1-Beleg ↔ Kartenzahlung WORLD4YOU: anderer Händler → kein Kandidat (auch nicht umgekehrt)", async () => {
    assert.ok(!(await P.suggestVoucher("601")).candidates.some(c => c.id === "201"));
    assert.ok(!(await P.suggestTx("201")).candidates.some(c => c.type === "voucher" && c.id === "601"));
    assert.ok(!(await P.suggestFor({ amount: 24, date: "2026-10-01", name: "A1 Telekom Austria AG" })).candidates.some(c => c.id === "201"));
  });
  await t("Apple-Beleg ↔ „APPLE.COM/BILL“: Kandidat mit Score ≥ 60", async () => {
    const c = (await P.suggestVoucher("602")).candidates.find(x => x.id === "202"); assert.ok(c && c.score >= 60, JSON.stringify(c));
    const f = (await P.suggestFor({ amount: 11.99, date: "2026-10-01", name: "Apple" })).candidates[0]; assert.ok(f && f.id === "202" && f.score >= 60);
  });
  await t("Alias: Landes-Versicherung ↔ VORARLBERGER LANDES-VERSICHERUNG", async () => {
    const c = (await P.suggestVoucher("604")).candidates.find(x => x.id === "204"); assert.ok(c && c.score >= 60, JSON.stringify(c));
  });
  await t("Umsatz ohne Namen: nur Betrag+Datum → höchstens 55 (nie vorausgewählt / nie „Zur Prüfung“)", async () => {
    const c = (await P.suggestVoucher("603")).candidates.find(x => x.id === "203"); assert.ok(c && c.score <= 55, JSON.stringify(c));
    const v = (await P.suggestTx("203")).candidates.find(x => x.type === "voucher" && x.id === "603"); assert.ok(v && v.score <= 55, JSON.stringify(v));
  });
  await t("wiederkehrende Vorlage (RV) ist nie ein Kandidat", async () => {
    assert.strictEqual((await P.suggestVoucher("605")).candidates.length, 0);
    assert.ok(!(await P.suggestTx("202")).candidates.some(c => c.id === "605"));
  });
  // Ratenzahlungen: Beleg teilweise bezahlt, Signatur aus den bisher verbundenen Umsätzen
  const mkPaid = async (vid, n, amt, startDate, name, purp) => { for (let i = 0; i < n; i++) { const d = new Date(Date.parse(startDate + "T12:00:00Z")); d.setUTCMonth(d.getUTCMonth() + i); const ds = d.toISOString().slice(0, 10), tid = vid + "-r" + i;
      await L.save("CheckAccountTransaction", { id: tid, checkAccount: { id: "1", objectName: "CheckAccount" }, amount: (-amt).toFixed(2), valueDate: ds + "T00:00:00+02:00", entryDate: ds + "T00:00:00+02:00", payeePayerName: name, paymtPurpose: purp(i), status: "200" });
      await L.save("CheckAccountTransactionLog", { id: "log-" + tid, object: { id: vid, objectName: "Voucher" }, checkAccountTransaction: { id: tid, objectName: "CheckAccountTransaction" }, amountPaid: amt.toFixed(2), bookingDate: ds + "T00:00:00+02:00", fromStatus: "100", toStatus: "750" }); } };
  const AMZ = "AMAZON EU S.A R.L., NIEDERLASSUNG DEUTSCHLAND";
  await mkVou("701", "Amazon", 1158.66, "2025-10-07", { status: "750", paidAmount: (11 * 96.56).toFixed(2) });
  await mkPaid("701", 11, 96.56, "2025-10-04", AMZ, i => "302-1174562-4811534 AMZN-Ratenzahlung " + (i + 1) + "/12");
  await mkTx("711", -96.5, "2026-09-04", AMZ, "302-1174562-4811534 AMZN-Ratenzahlung 12/12");
  await mkTx("712", -96.5, "2026-09-05", AMZ, "305-9999999-1111111 AMZN Mktp DE");   // andere Bestellung
  await mkVou("702", "asgoodasnew", 1921.86, "2025-04-07", { status: "750", paidAmount: (16 * 80.17).toFixed(2), description: "MacBook" });
  await mkPaid("702", 16, 80.17, "2025-05-01", "Simon Leonhard Felder", () => "MacBook Rate");
  await mkTx("721", -80.17, "2026-09-01", "Simon Leonhard Felder", "MacBook Rate");
  await mkTx("722", -80.17, "2026-10-01", "Simon Leonhard Felder", "MacBook Rate");
  await mkTx("723", -80.17, "2026-10-02", "Simon Leonhard Felder", "Sparen");
  await t("Ratenzahlung Amazon: letzte Rate (= Restbetrag 96,50) wird vorgeschlagen, andere Bestellung nicht", async () => {
    const s = await P.suggestVoucher("701"), c = s.candidates.find(x => x.id === "711");
    assert.ok(c && c.score >= 70, JSON.stringify(s.candidates)); assert.ok(/Rate wie bisher \(12\. Rate\)/.test(c.reasons.join(" ")), c.reasons.join(" "));
    assert.ok(!s.candidates.some(x => x.id === "712"), "andere Bestellnummer");
    assert.ok((await P.suggestTx("711")).candidates.some(x => x.type === "voucher" && x.id === "701" && x.score >= 70));
  });
  await t("Ratenzahlung MacBook (eigener Name als Empfänger): beide offenen Raten vorgeschlagen, Teilzahlung bucht nur die Rate", async () => {
    const s = await P.suggestVoucher("702"), ids = s.candidates.filter(x => x.score >= 70).map(x => x.id);
    assert.ok(ids.indexOf("721") > -1 && ids.indexOf("722") > -1, JSON.stringify(s.candidates)); assert.ok(!s.candidates.some(x => x.id === "723"), "anderer Zweck");
    const c = s.candidates.find(x => x.id === "721"); assert.ok(/17\. Rate/.test(c.reasons.join(" ")));
    const v0 = +L.get("Voucher", "702").paidAmount;
    await L.request("PUT", "/Voucher/702/bookAmount", { body: { amount: 80.17, date: "2026-09-01", type: "N", checkAccount: { id: "1" }, checkAccountTransaction: { id: "721" } } });   // wie bank-op „voucher“: bucht den Umsatzbetrag als Teilzahlung
    const v = L.get("Voucher", "702"); assert.strictEqual(+v.paidAmount, Math.round((v0 + 80.17) * 100) / 100); assert.strictEqual(String(v.status), "750", "Teilzahlung → weiter teilbezahlt");
    const s2 = await P.suggestVoucher("702"); assert.ok(s2.candidates.some(x => x.id === "722" && x.score >= 70 && /18\. Rate/.test(x.reasons.join(" "))), JSON.stringify(s2.candidates));
  });
  // Mollie Connect ab 10/2026: Sammelrechnung „kochdu Online-Provisionen MM/JJJJ (Mollie Connect)“ aus fs-order (Entwurf, Bruttopreise)
  // → nach Monatsende fertigstellen und jede Provision des Monats automatisch zuordnen; Differenz als Hinweis auf der Mollie-Karte
  const feeTx = (id, amount, date) => L.save("CheckAccountTransaction", { id, checkAccount: { id: "2", objectName: "CheckAccount" }, amount: amount.toFixed(2), valueDate: date + "T00:00:00+02:00", entryDate: date + "T00:00:00+02:00", payeePayerName: "Mollie B.V.", paymtPurpose: "Provision (Mollie Connect) kochdu tr_x" + id, mollieId: "fee" + id, mollieType: "application-fee", mollieProfile: "kochdu", status: "100" });
  await feeTx("801", 5.00, "2026-10-03"); await feeTx("802", 4.03, "2026-10-14"); await feeTx("803", 6.63, "2026-10-20"); await feeTx("804", 1.00, "2026-10-31");   // 804: nicht auf der Rechnung (z. B. Mitternacht/Rückerstattung)
  await feeTx("805", 2.50, "2099-01-10");   // Monat noch offen
  await L.save("Invoice", { id: "880", invoiceType: "RE", status: "200", invoiceNumber: "RE-1260", header: "kochdu Provisionen 10/2026", sumGross: "50.00", paidAmount: "0", invoiceDate: "2026-10-01T00:00:00+02:00" });   // alte Sammelrechnung (alte Form, darf nichts abbekommen)
  await t("Online-Provisionen: Bruttopreis-Positionen ergeben cent-genau die Mollie-Summe", async () => {
    const r = await L.request("POST", "/Invoice/Factory/saveInvoice", { body: { invoice: { header: "kochdu Online-Provisionen 10/2026 (Mollie Connect)", status: "100", invoiceType: "RE", contact: { id: "1", objectName: "Contact" } },
      invoicePosSave: [{ name: "Online-Provisionen A – 10/2026", quantity: 1, price: 7.53, priceGross: 9.03, grossPricing: true, taxRate: 20 }, { name: "Online-Provisionen B – 10/2026", quantity: 1, price: 5.53, priceGross: 6.63, grossPricing: true, taxRate: 20 }] } });
    const inv = r.objects.invoice; assert.strictEqual(inv.sumGross, "15.66"); assert.strictEqual(Math.round((+inv.sumNet + +inv.sumTax) * 100), 1566, inv.sumNet + " + " + inv.sumTax);
    assert.strictEqual(String(inv.status), "100");
  });
  const M2 = require(path.join(ROOT, "fin-mollie.js"))({ L, P: () => P, today: () => "2026-11-03" });   // Stichtag nach Monatsende
  await t("Online-Provisionen: nach Monatsende fertiggestellt, alle Provisionen zugeordnet (auch über die Rechnungssumme), alte RE-1260 bleibt unberührt", async () => {
    const M0 = require(path.join(ROOT, "fin-mollie.js"))({ L, P: () => P, today: () => "2026-10-31" });   // Monat noch offen
    await M0.autoVouchers();
    assert.strictEqual(String(L.all("Invoice").find(i => /kochdu Online-Provisionen 10\/2026/.test(i.header)).status), "100", "vor Monatsende bleibt der Entwurf");
    assert.strictEqual(L.get("CheckAccountTransaction", "801").status, "100");
    await M2.autoVouchers();
    const inv = L.all("Invoice").find(i => /kochdu Online-Provisionen 10\/2026/.test(i.header));
    assert.ok(inv.invoiceNumber, "Nummer vergeben"); assert.strictEqual(String(inv.status), "1000");
    ["801", "802", "803", "804"].forEach(id => { assert.strictEqual(L.get("CheckAccountTransaction", id).status, "200", "Provision " + id + " zugeordnet"); assert.strictEqual(logsOf(L, id)[0].object.id, String(inv.id)); });
    assert.strictEqual(+inv.paidAmount, 16.66);
    assert.strictEqual(L.get("CheckAccountTransaction", "805").status, "100", "laufender Monat bleibt offen");
    assert.strictEqual(+L.get("Invoice", "880").paidAmount, 0, "alte Sammelrechnung bekommt keine 10/2026-Provisionen");
    const n = M2.onlineNotices(); assert.strictEqual(n.length, 1, JSON.stringify(n)); assert.ok(/^Differenz Online-Provisionen 10\/2026: 1,00 €/.test(n[0]), n[0]);
    assert.ok(!(await P.list()).some(x => x.kind === "mollie-match" && /Connect-Provision/.test(x.title)), "keine offenen Vorschläge übrig");
    const a2 = L.get("CheckAccount", "2"); a2.mollieBalance = "bal_test"; await L.save("CheckAccount", a2);
    assert.strictEqual((M2.summary().find(a => String(a.id) === "2") || { notices: [] }).notices.length, 1, "Hinweis auf der Mollie-Karte");
  });
  // Fremdgeld: Betrieb vor Mollie Connect (z. B. La Taverna) – einmal per Klick markiert, nachgelieferte Zahlungen/Erstattungen werden automatisch mitmarkiert
  await t("Fremdgeld: nachgelieferte Zahlungen und Erstattungen eines schon markierten Betriebs automatisch markiert, andere Betriebe und Provisionen nicht", async () => {
    const mtx = (id, amount, type, desc, extra) => L.save("CheckAccountTransaction", Object.assign({ id, checkAccount: { id: "2", objectName: "CheckAccount" }, amount: amount.toFixed(2), valueDate: "2026-10-12T00:00:00+02:00", entryDate: "2026-10-12T00:00:00+02:00", payeePayerName: "Gast", paymtPurpose: desc, status: "100", mollieType: type, mollieId: "m" + id }, extra || {}));
    await mtx("901", 20, "payment", "kochdu: La Taverna #10 · tr_a", { mollieDesc: "La Taverna #10", mollieGross: "20.50" });
    await mtx("902", 30, "payment", "kochdu: La Taverna #11 · tr_b", { mollieDesc: "La Taverna #11", mollieGross: "30.80" });
    assert.strictEqual(await M.autoPassthrough(), 0, "ohne Klick nichts automatisch");
    const r = await M.passthrough("La Taverna", "2"); assert.strictEqual(r.count, 2);
    await mtx("903", 40, "payment", "kochdu: La Taverna #90 · tr_c", { mollieDesc: "La Taverna #90", mollieGross: "41.00", valueDate: "2026-10-16T00:00:00+02:00" });
    await mtx("904", -32.6, "refund", "Rückerstattung kochdu: La Taverna #85 tr_d");
    await mtx("905", 25, "payment", "kochdu: AGO #5 · tr_e", { mollieDesc: "AGO #5" });
    await mtx("906", 1.2, "application-fee", "Provision (Mollie Connect) kochdu: La Taverna #91 tr_f", { mollieDesc: "La Taverna #91" });
    await P.add({ kind: "mollie-income", key: "minc:903", txId: "903", amount: 41, date: "2026-10-16", title: "Einnahme-Beleg 20 % anlegen", payload: { txId: "903" } });
    assert.strictEqual(await M.autoPassthrough(), 2);
    assert.strictEqual(L.get("CheckAccountTransaction", "903").passthroughFor, "La Taverna"); assert.strictEqual(String(L.get("CheckAccountTransaction", "903").status), "400");
    assert.strictEqual(L.get("CheckAccountTransaction", "904").passthroughFor, "La Taverna", "Erstattung (ohne mollieDesc) erkannt");
    assert.strictEqual(String(L.get("CheckAccountTransaction", "905").status), "100", "anderer Betrieb bleibt offen");
    assert.strictEqual(String(L.get("CheckAccountTransaction", "906").status), "100", "Provision nicht angefasst");
    assert.ok(!(await P.list()).some(x => x.key === "minc:903"), "Einnahme-Vorschlag fällt weg");
    const g = (M.summary().find(a => String(a.id) === "2").passthrough || []).find(x => x.party === "La Taverna");
    assert.strictEqual(g.count, 4); assert.strictEqual(g.late.count, 2); assert.strictEqual(g.late.net, 7.4);
    assert.strictEqual(await M.autoPassthrough(), 0, "nichts doppelt");
  });
  await t("Mollie-Gebührengutschrift (Monatsrechnung verrechnet, Betrag positiv): automatisch Einnahme-Beleg 0 % und mit dem Umsatz verbunden", async () => {
    await L.save("CheckAccountTransaction", { id: "951", checkAccount: { id: "2", objectName: "CheckAccount" }, amount: "0.13", valueDate: "2026-10-01T00:00:00+02:00", entryDate: "2026-10-01T00:00:00+02:00", payeePayerName: "Mollie B.V.", paymtPurpose: "Mollie-Rechnung verrechnet", status: "100", mollieType: "invoice-compensation", mollieFee: true, mollieId: "m951" });
    await L.save("CheckAccountTransaction", { id: "952", checkAccount: { id: "2", objectName: "CheckAccount" }, amount: "-0.40", valueDate: "2026-10-01T00:00:00+02:00", entryDate: "2026-10-01T00:00:00+02:00", payeePayerName: "Mollie B.V.", paymtPurpose: "Mollie-Rechnung verrechnet", status: "100", mollieType: "invoice-compensation", mollieFee: true, mollieId: "m952" });
    await M.autoVouchers();
    const v = L.all("Voucher").find(x => x.fromMollie === "951"); assert.ok(v, "Beleg angelegt"); assert.strictEqual(String(v.creditDebit), "D"); assert.ok(/Gebührengutschrift/.test(v.description) && /09\/2026/.test(v.description), v.description);
    assert.strictEqual(+v.sumGross, 0.13); assert.strictEqual(+v.sumTax, 0); assert.notStrictEqual(String(L.get("CheckAccountTransaction", "951").status), "100", "Umsatz verbunden");
    assert.strictEqual(String(L.get("CheckAccountTransaction", "952").status), "100", "Abzug (negativ) bleibt für die Gebühren-Zuordnung");
    assert.ok(!(await P.list()).some(x => x.key === "mcred:951"), "nichts mehr offen");
  });
  await t("Bankregel mit Steuerregel ig. Erwerb (8): Beleg 0 % mit Regel 8, Vorschlagstext nennt die Regel", async () => {
    await L.save("CheckAccountTransaction", { id: "961", checkAccount: { id: "1", objectName: "CheckAccount" }, amount: "-353.18", valueDate: "2026-09-08T00:00:00+02:00", entryDate: "2026-09-08T00:00:00+02:00", payeePayerName: "Geiger GmbH", paymtPurpose: "61055596", status: "100" });
    const saved = (await R.handle({ op: "save", rule: { id: "rg", name: "Geiger", cond: { name: "geiger" }, act: { type: "beleg", category: "27", rate: 20, taxRule: "8", supplier: "Geiger GmbH & Co. KG" } } })).rule; assert.strictEqual(saved.act.taxRule, "8"); assert.strictEqual(saved.act.rc, false);
    const r = await R.handle({ op: "apply", id: "rg" }); assert.strictEqual(r.done, 1);
    const v = L.all("Voucher").find(x => x.fromRule === "rg"); assert.ok(v, "Beleg angelegt");
    assert.strictEqual(String(v.taxRule && v.taxRule.id), "8"); assert.strictEqual(+v.sumTax, 0); assert.strictEqual(+v.sumGross, 353.18);
    assert.ok(!v.reverseCharge, "ig. Erwerb ist kein Reverse Charge");
  });
  await t("„wie zuletzt“ übernimmt die Steuerregel des letzten Belegs (nicht nur RC ja/nein)", async () => {
    await L.save("CheckAccountTransaction", { id: "962", checkAccount: { id: "1", objectName: "CheckAccount" }, amount: "-120.00", valueDate: "2026-10-08T00:00:00+02:00", entryDate: "2026-10-08T00:00:00+02:00", payeePayerName: "Geiger GmbH", paymtPurpose: "61055999", status: "100" });
    const like = R.likeLast(L.get("CheckAccountTransaction", "962")); assert.ok(like && like.prev, "Vorgänger gefunden"); assert.strictEqual(like.prev.taxRule, "8");
    const sug = await P.suggestTx("962").catch(() => null);
    const c = sug && (sug.candidates || []).find(x => x.type === "like");
    assert.ok(c, "Vorschlag „wie zuletzt“"); assert.ok(/ig\. Erwerb/.test(c.label), c.label); assert.strictEqual(c.do.body.act.taxRule, "8");
    await R.likeApply("962", { type: "beleg", category: like.prev.category, rate: like.prev.rate, rc: like.prev.rc, taxRule: like.prev.taxRule, supplier: like.prev.supplier });
    const v = L.all("Voucher").filter(x => String(x.supplierName) === "Geiger GmbH & Co. KG").sort((a, b) => +b.id - +a.id)[0];
    assert.strictEqual(String(v.taxRule && v.taxRule.id), "8"); assert.strictEqual(+v.sumTax, 0);
  });
  // Druckshop + Mollie (Istbesteuerung!): Die Rechnung bleibt ENTWURF, bis bei Print.com bestellt wird – die bezahlte Mollie-Zahlung
  // darf dann keinen Vorschlag „Einnahme-Beleg 20 %“ bekommen (doppelter Umsatz, doppelte USt). Erst nach dem Fertigstellen: Zuordnung als Vorschlag.
  {
    const pid = "tr_Druck7kQ2m", acc2 = ["CheckAccount", { id: "2", name: "Mollie – Druckshop", status: "100", type: "online", mollieBalance: "bal_print" }];
    const pay = (id, p, gross, net, date) => ["CheckAccountTransaction", { id, checkAccount: { id: "2", objectName: "CheckAccount" }, amount: net.toFixed(2), mollieGross: gross.toFixed(2), mollieFeeAmt: (gross - net).toFixed(2), molliePayment: p, mollieType: "payment", mollieId: "m" + id, valueDate: date + "T00:00:00+02:00", entryDate: date + "T00:00:00+02:00", payeePayerName: "Maria Muster", paymtPurpose: "Druckshop " + p, mollieDesc: "Druckbestellung", status: "100" }];
    const E = setup([acc("1", "George"), acc2, pay("1201", pid, 38.4, 37.46, "2026-09-20"), pay("1202", "tr_Fremd5551x", 20, 19.39, "2026-09-20"), pay("1203", "tr_Druck7kQ2mX", 12, 11.5, "2026-09-20")]);
    await E.L.load();
    const r = await E.L.request("POST", "/Invoice/Factory/saveInvoice", { body: { invoice: { header: "Rechnung Druckauftrag D-260919-AB12", headText: "Vielen Dank für Ihre Bestellung im FS Creative Druckshop (Bestellung D-260919-AB12). Bezahlt online – Mollie " + pid + ".", status: "100", invoiceType: "RE", timeToPay: 0, contact: { id: "1", objectName: "Contact" } },
      invoicePosSave: [{ name: "Visitenkarten – 250 Stück", quantity: 1, price: 32, priceGross: 38.4, grossPricing: true, taxRate: 20 }] } });
    const invId = String(r.objects.invoice.id);
    const keys = async () => (await E.P.list()).map(x => x.key);
    await t("Druckshop-Entwurf mit „Mollie tr_…“: Mollie-Zahlung (älter als 3 Tage) bekommt KEINEN Einnahme-Beleg-Vorschlag", async () => {
      assert.strictEqual(String(E.L.get("Invoice", invId).status), "100");
      assert.strictEqual(E.M.draftHit(E.L.get("CheckAccountTransaction", "1201")), true);
      assert.strictEqual(E.M.draftHit(E.L.get("CheckAccountTransaction", "1203")), false, "längere ID mit gleichem Anfang ist eine andere Zahlung");
      await E.M.autoVouchers();
      const k = await keys();
      assert.ok(!k.some(x => x === "minc:1201"), "kein minc-Vorschlag zur Druckshop-Zahlung: " + k.join(","));
      assert.ok(!k.some(x => /^mmatch:1201:/.test(x)), "Entwurf wird noch nicht zugeordnet");
      assert.ok(k.indexOf("minc:1202") > -1, "Gegenprobe: Zahlung ohne Rechnung bekommt den Vorschlag weiterhin");
      assert.ok(k.indexOf("minc:1203") > -1, "längere Mollie-ID (gleicher Anfang) zählt nicht als Treffer");
      assert.strictEqual(String(E.L.get("CheckAccountTransaction", "1201").status), "100", "nichts gebucht");
      assert.strictEqual(E.L.all("Voucher").length, 0, "kein Beleg angelegt");
    });
    await t("alter offener minc-Vorschlag zur Druckshop-Zahlung: Annehmen bucht nichts (Fehler mit Hinweis), Vorschlag wird nicht selbst abgelehnt", async () => {
      await E.P.add({ kind: "mollie-income", key: "minc:1201", txId: "1201", amount: 38.4, date: "2026-09-20", title: "Einnahme-Beleg 20 % anlegen (keine Rechnung gefunden)", payload: { txId: "1201" } });
      const it = (await E.P.list()).find(x => x.key === "minc:1201"); assert.ok(it, "Vorschlag bleibt sichtbar");
      await assert.rejects(() => E.P.accept(it.id), /Rechnungsentwurf/);
      assert.strictEqual(E.L.all("Voucher").length, 0, "kein Einnahme-Beleg"); assert.strictEqual(String(E.L.get("CheckAccountTransaction", "1201").status), "100");
      const res = await E.P.acceptAll("mollie-income"); assert.ok(res.some(x => x.id === it.id && !x.ok), "„Alle annehmen“ bucht ihn ebenfalls nicht");
      assert.strictEqual(E.L.all("Voucher").filter(v => v.fromMollie === "1201").length, 0);
      await E.P.reject(it.id);
    });
    await t("Rechnung fertiggestellt (Status 200) → rematch verbucht die Mollie-Zahlung automatisch (Mollie-ID im Rechnungstext), Umsatz nur einmal", async () => {
      await E.L.request("PUT", "/Invoice/" + invId + "/sendBy", { body: { sendType: "VPDF" } });
      assert.strictEqual(String(E.L.get("Invoice", invId).status), "200");
      assert.strictEqual(await E.M.rematch(), 1);
      assert.strictEqual(String(E.L.get("Invoice", invId).status), "1000"); assert.strictEqual(String(E.L.get("CheckAccountTransaction", "1201").status), "200");
      assert.ok((await E.P.autoRecent(7)).some(a => a.txId === "1201" && a.invoiceId === invId), "unter „Automatisch verbucht“");
      await E.M.autoVouchers(); assert.ok(!(await keys()).some(x => x === "minc:1201"), "auch jetzt kein Einnahme-Beleg");
      assert.strictEqual(E.L.all("Voucher").filter(v => v.fromMollie === "1201").length, 0, "Umsatz nur einmal (Rechnung)");
    });
  }
  // Bank: automatisch nur exakt und eindeutig; mehrdeutig, alt (gemeldetes Quartal / > 60 Tage) oder unbekannter Zahler → bleibt zur Prüfung
  {
    const ct = (id, name) => ["Contact", { id, name }];
    const inv = (id, nr, cid, gross, date) => ["Invoice", { id, invoiceType: "RE", status: "200", invoiceNumber: nr, contact: { id: cid, objectName: "Contact" }, sumGross: gross.toFixed(2), paidAmount: "0", invoiceDate: (date || "2026-10-01") + "T00:00:00+02:00" }];
    const E = setup([acc("1", "George"), ct("c1", "Huber KG"), ct("c2", "Maier OG"),
      inv("7001", "RE-2001", "c1", 99), inv("7002", "RE-2002", "c2", 150), inv("7003", "RE-2003", "c1", 150), inv("7004", "RE-2004", "c2", 80, "2026-05-01"), inv("7005", "RE-2005", "c1", 45),
      tx("3001", "1", 99, "2026-10-20", "Huber KG", "Danke"), tx("3002", "1", 150, "2026-10-20", "Irgendwer", "Zahlung"), tx("3003", "1", 80, "2026-06-10", "Maier OG", "RE-2004"),
      tx("3005", "1", 45, "2026-10-21", "Max Muster", "Rechnung")]);
    await E.L.load();
    await t("Bank eindeutig (einziger Betrag + Name des Kunden) → automatisch verbucht, sichtbar, rückgängig; danach nie wieder automatisch", async () => {
      const d = await E.P.autoBookIncoming(); assert.deepStrictEqual(d.map(x => x.nr), ["RE-2001"]);
      assert.strictEqual(String(E.L.get("Invoice", "7001").status), "1000"); assert.ok(E.L.get("CheckAccountTransaction", "3001").autoBooked);
      const v = await E.P.view(), a = v.auto.find(x => x.nr === "RE-2001"); assert.ok(a, "Eintrag „Automatisch verbucht“"); assert.ok(v.log.some(l => l.auto && /RE-2001/.test(l.title)));
      await E.P.autoUndo(a.id);
      assert.strictEqual(String(E.L.get("Invoice", "7001").status), "200"); assert.strictEqual(E.L.get("CheckAccountTransaction", "3001").status, "100");
      assert.strictEqual((await E.P.autoBookIncoming()).length, 0, "nach „Rückgängig“ bleibt er zur Prüfung");
    });
    await t("Bank mehrdeutig (zwei Rechnungen 150 €), alt (Q2 gemeldet) bzw. unbekannter Zahler → nichts gebucht, Rechnung bleibt Kandidat zur Prüfung", async () => {
      ["3002", "3003", "3005"].forEach(id => assert.strictEqual(E.L.get("CheckAccountTransaction", id).status, "100", "Umsatz " + id + " offen"));
      ["7002", "7003", "7004", "7005"].forEach(id => assert.strictEqual(String(E.L.get("Invoice", id).status), "200", "Rechnung " + id + " offen"));
      assert.ok((await E.P.suggestTx("3003")).candidates.some(c => c.type === "invoice" && c.id === "7004"), "alte Zahlung: Rechnung als Kandidat");
      assert.ok((await E.P.suggestTx("3005")).candidates.some(c => c.type === "invoice" && c.id === "7005"), "unbekannter Zahler: Rechnung als Kandidat");
    });
  }
  // Druckshop über PayPal (via Mollie): PayPal-Eingang netto + Bestellnummer/Mollie-ID → Rechnung automatisch (Gebühr als Zahlungsgebühr),
  // die Mollie-Gebühr (Umsatz „payment“ mit −0,10 €) als Zahlungsgebühr derselben Rechnung (Simon 01.11.2026)
  {
    const pid = "tr_TestPayPal123456";
    const inv = (id, nr, ord, gross, p) => ["Invoice", { id, invoiceType: "RE", status: "200", invoiceNumber: nr, contact: { id: "c9", objectName: "Contact" }, sumGross: gross.toFixed(2), paidAmount: "0", invoiceDate: "2026-10-26T00:00:00+02:00",
      header: "Rechnung Druckauftrag " + ord, headText: "Vielen Dank für Ihre Bestellung im FS Creative Druckshop (Bestellung " + ord + "). Bezahlt online – Mollie " + p + "." }];
    const ppTx = (id, net, fee, ord, p, date) => ["CheckAccountTransaction", { id, checkAccount: { id: "2", objectName: "CheckAccount" }, amount: net.toFixed(2), feeAmt: fee.toFixed(2), grossAmt: (net + fee).toFixed(2), feeBy: "PayPal",
      valueDate: (date || "2026-10-26") + "T00:00:00+02:00", entryDate: (date || "2026-10-26") + "T00:00:00+02:00", payeePayerName: "Julia Beispiel", paymtPurpose: "FS Creative Druck " + ord + " · FS Creative Druck " + ord + " · " + p + " · 9XX00000TEST0001", status: "100" }];
    const molFee = (id, p, ord) => ["CheckAccountTransaction", { id, checkAccount: { id: "3", objectName: "CheckAccount" }, amount: "-0.10", mollieGross: "-0.10", mollieFeeAmt: "0.10", molliePayment: p, mollieType: "payment", mollieId: "m" + id,
      valueDate: "2026-10-26T00:00:00+02:00", entryDate: "2026-10-26T00:00:00+02:00", payeePayerName: "Julia Beispiel", paymtPurpose: "FS Creative Print: FS Creative Druck " + ord + " · " + p, status: "100" }];
    const E = setup([acc("1", "George"), acc("2", "PayPal"), acc("3", "Mollie – FS Creative Print"), ["Contact", { id: "c9", name: "Julia Maria Beispiel" }],
      ["AccountingType", { id: "61", name: "Nebenkosten des Geldverkehrs", status: "100" }],
      inv("8001", "RE-9277", "D-261026-TE51", 31.5, pid), inv("8002", "RE-9278", "D-261026-TE52", 52, "tr_Zweite12345"), inv("8003", "RE-9279", "D-261026-XX11", 34.6, "tr_Dritte12345"),
      ppTx("4001", 30.1, 1.4, "D-261026-TE51", pid), ppTx("4002", 48.0, 1.4, "D-261026-TE52", "tr_Zweite12345"), ppTx("4003", 33.0, 1.6, "D-261026-ZZ99", "tr_Unbekannt9999"),
      molFee("4101", pid, "D-261026-TE51"), molFee("4102", "tr_Niemand12345", "D-261026-QQ00")]);
    await E.L.load();
    await t("PayPal-Eingang mit Bestellnummer + Mollie-ID: brutto (Umsatz + PayPal-Gebühr) = offen → automatisch verbucht, Gebühr als Zahlungsgebühr; falscher Betrag/unbekannte Nummer bleibt offen", async () => {
      const d = await E.P.autoBookIncoming(); assert.deepStrictEqual(d.map(x => x.nr), ["RE-9277"], JSON.stringify(d));
      const i = E.L.get("Invoice", "8001"); assert.strictEqual(String(i.status), "1000"); assert.strictEqual(String(E.L.get("CheckAccountTransaction", "4001").status), "200");
      const cost = E.L.all("Voucher").filter(v => String(v.creditDebit) === "C" && /PayPal/i.test(String(v.supplierName || "") + String(v.description || "")));
      assert.ok(cost.length === 1 && Math.abs(+cost[0].sumGross - 1.4) < 0.001, "PayPal-Gebühr 1,40 € als Zahlungsgebühr: " + JSON.stringify(cost));
      assert.strictEqual(String(E.L.get("Invoice", "8002").status), "200", "48,00 + 1,40 ≠ 52,00 → bleibt offen"); assert.strictEqual(String(E.L.get("CheckAccountTransaction", "4002").status), "100");
      assert.strictEqual(String(E.L.get("CheckAccountTransaction", "4003").status), "100", "unbekannte Bestellnummer → nichts");
      assert.ok((await E.P.view()).auto.some(a => a.nr === "RE-9277"), "unter „Automatisch verbucht“ (rückgängig möglich)");
    });
    await t("Mollie-Gebühr der PayPal-Zahlung (−0,10 €) → automatisch Zahlungsgebühr zu genau dieser Rechnung; ohne Rechnung bleibt sie offen", async () => {
      assert.strictEqual(await E.M.paypalFees(), 1);
      assert.strictEqual(String(E.L.get("CheckAccountTransaction", "4101").status), "200");
      const v = E.L.all("Voucher").find(x => x.fromMollie === "4101"); assert.ok(v && Math.abs(+v.sumGross - 0.1) < 0.001 && String(v.creditDebit) === "C" && String(v.status) === "1000" && /RE-9277/.test(v.description), JSON.stringify(v));
      assert.strictEqual(String(E.L.get("CheckAccountTransaction", "4102").status), "100", "keine Rechnung zur Mollie-ID → offen");
      assert.strictEqual(await E.M.paypalFees(), 0, "nur einmal");
    });
  }
  {   // Warenkorb (12.11.2026): eine Mollie-Zahlung für zwei Druckshop-Rechnungen desselben Kunden → automatisch aufgeteilt, Gebühr als Zahlungsgebühr
    const pid = "tr_Korb12345678", ci = { id: "77", objectName: "Contact" };
    const ri = (id, nr, g, st) => ["Invoice", { id, invoiceType: "RE", status: st || "200", invoiceNumber: nr, sumGross: g.toFixed(2), paidAmount: "0", contact: ci, customerInternalNote: "Druckshop · Mollie " + pid, invoiceDate: "2026-10-20T00:00:00+02:00" }];
    const mtx = (id, net, gross, fee, p) => ["CheckAccountTransaction", { id, checkAccount: { id: "2", objectName: "CheckAccount" }, amount: net.toFixed(2), mollieGross: gross.toFixed(2), mollieFeeAmt: fee.toFixed(2), molliePayment: p, mollieType: "payment", mollieId: "b" + id, valueDate: "2026-10-27T00:00:00+02:00", payeePayerName: "Testkunde Muster", paymtPurpose: "FS Creative Druck", status: "100" }];
    const W = setup([acc("1", "George"), acc("2", "Mollie"), ["Contact", { id: "77", name: "Testkunde Muster GmbH" }],
      ri("9101", "RE-9901", 41.4), ri("9102", "RE-9902", 41.28), mtx("5001", 80.03, 82.68, 2.65, pid),
      ri("9201", "RE-9911", 20), ri("9202", "RE-9912", 30, "100"), mtx("5002", 48.5, 50, 1.5, "tr_KorbEntwurf99")]);
    await W.L.load();
    W.L.get("Invoice", "9201").customerInternalNote = "Mollie tr_KorbEntwurf99"; W.L.get("Invoice", "9202").customerInternalNote = "Mollie tr_KorbEntwurf99";
    await t("Warenkorb: eine Mollie-Zahlung, zwei Rechnungen (Summe = Brutto) → automatisch aufgeteilt, beide bezahlt, Gebühr gebucht; mit Entwurf dabei nichts", async () => {
      assert.strictEqual(await W.M.rematch(), 1);
      assert.strictEqual(String(W.L.get("Invoice", "9101").status), "1000"); assert.strictEqual(String(W.L.get("Invoice", "9102").status), "1000");
      assert.strictEqual(String(W.L.get("CheckAccountTransaction", "5001").status), "200");
      const fee = W.L.all("Voucher").filter(v => String(v.creditDebit) === "C" && Math.abs(+v.sumGross - 2.65) < 0.001); assert.strictEqual(fee.length, 1, "Gebühr 2,65 € einmal als Zahlungsgebühr");
      assert.strictEqual(String(W.L.get("CheckAccountTransaction", "5002").status), "100", "Entwurf im Warenkorb → bleibt offen");
      assert.strictEqual(String(W.L.get("Invoice", "9201").status), "200");
    });
  }
  {   // Print.com-Zahlungen (Simon 15.12.2026): Kartenzahlung über Print.coms Mollie-Seite ↔ offene Print.com-Belege, auch Sammelzahlung
    const vou = (id, nr, gross, date) => ["Voucher", { id, voucherType: "VOU", status: "100", creditDebit: "C", supplierName: "Print.com B.V.", description: "Print.com Druckerzeugnisse · Nr. " + nr, voucherDate: date + "T00:00:00+02:00", sumGross: gross.toFixed(2), paidAmount: "0" }];
    const PC = setup([acc("1", "George"),
      vou("8101", "26070000001", 431.5, "2026-10-05"), vou("8102", "26070000002", 1165.68, "2026-10-12"), vou("8103", "26070000003", 50.42, "2026-10-12"), vou("8104", "26070000004", 473.87, "2026-10-12"),
      vou("8105", "26070000005", 20, "2026-10-19"), vou("8106", "26070000006", 20, "2026-10-19"), vou("8107", "26070000007", 99, "2026-10-26"),
      tx("6001", "1", -1597.18, "2026-10-20", "Mol Print Com B V", "E-COMM 1597,18 NL K1 20.10. 07:13 MOL*PRINT COM B V 31887511111 7418AM 528"),
      tx("6002", "1", -20, "2026-10-21", "Mol Print Com B V", "E-COMM 20,00 NL K1 21.10. MOL*PRINT COM B V"),
      tx("6003", "1", -99, "2026-10-21", "Mol Print Com B V", "E-COMM 99,00 NL K1 21.10. MOL*PRINT COM B V"),
      tx("6004", "1", -50.42, "2026-10-22", "Spotify AB", "Abo")]);
    await PC.L.load();
    await t("Print.com: Sammelzahlung = genau eine Kombination offener Belege → automatisch beide bezahlt; mehrdeutig, Beleg nach der Zahlung bzw. fremder Händler → offen", async () => {
      const d = await PC.P.autoBookIncoming();
      assert.deepStrictEqual(d.map(x => x.txId), ["6001"], JSON.stringify(d));
      assert.deepStrictEqual(d[0].vouchers.slice().sort(), ["8101", "8102"]);
      ["8101", "8102"].forEach(id => assert.strictEqual(String(PC.L.get("Voucher", id).status), "1000", "Beleg " + id + " bezahlt"));
      assert.strictEqual(String(PC.L.get("CheckAccountTransaction", "6001").status), "200");
      ["6002", "6003", "6004"].forEach(id => assert.strictEqual(String(PC.L.get("CheckAccountTransaction", id).status), "100", "Umsatz " + id + " offen"));
      ["8103", "8104", "8105", "8106", "8107"].forEach(id => assert.strictEqual(String(PC.L.get("Voucher", id).status), "100", "Beleg " + id + " offen"));
      assert.ok((await PC.P.view()).log.some(l => l.auto && /Print\.com-Zahlung/.test(l.title)), "Eintrag im Verlauf");
      assert.strictEqual((await PC.P.autoBookIncoming()).length, 0, "kein zweiter Lauf");
    });
  }
  console.log((fail ? "FEHLER" : "OK") + ": " + pass + " bestanden, " + fail + " fehlgeschlagen");
  fails.forEach(f => console.log(" ✗ " + f));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
