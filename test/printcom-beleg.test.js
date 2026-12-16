"use strict";
// Print.com-Wochenrechnung (UBL-XML + PDF aus der Mail) → Beleg automatisch (fin-docmatch.js printcomRun), danach Zahlung automatisch (fin-proposals.js).
// Beispieldaten erfunden. Läuft ohne Datenbank (fin-local.js mit Speicher-Fake).
const assert = require("assert");
const path = require("path");
const ROOT = path.join(__dirname, "..");
let pass = 0, fail = 0; const fails = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; fails.push(name + ": " + (e && e.message)); } }
function memFin(seed) {
  const meta = {}, files = {};
  return { meta, files, init: async () => true,
    db: () => ({ query: async (sql) => /^select type, id, data from fin_obj/.test(sql) ? { rows: seed.map(([type, data]) => ({ type, id: String(data.id), data })) } : { rows: [], rowCount: 0 } }),
    getMeta: async k => (k in meta ? JSON.parse(JSON.stringify(meta[k])) : null), setMeta: async (k, v) => { meta[k] = JSON.parse(JSON.stringify(v)); },
    putFileRaw: async (a, b, id, f) => { files[b + ":" + id] = f; }, getFile: async () => null };
}
const ubl = (nr, date, pay, tax, lines) => '<?xml version="1.0" encoding="UTF-8"?>\n<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="x" xmlns:cbc="y">\n<cbc:UBLVersionID>2.1</cbc:UBLVersionID>\n<cbc:ID>' + nr + '</cbc:ID>\n<cbc:IssueDate>' + date + '</cbc:IssueDate>\n<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>\n' +
  '<cac:TaxTotal>\n<cbc:TaxAmount currencyID="EUR">' + tax + '</cbc:TaxAmount>\n</cac:TaxTotal>\n<cac:LegalMonetaryTotal>\n<cbc:TaxInclusiveAmount currencyID="EUR">' + pay + '</cbc:TaxInclusiveAmount>\n<cbc:PayableAmount currencyID="EUR">' + pay + '</cbc:PayableAmount>\n</cac:LegalMonetaryTotal>\n' +
  lines.map((l, i) => '<cac:InvoiceLine>\n<cbc:ID>' + (i + 1) + '</cbc:ID>\n<cbc:Note>600000000' + i + '-1,D-261201-TEST,1 ' + l + '</cbc:Note>\n<cac:TaxTotal>\n<cbc:TaxAmount currencyID="EUR">0</cbc:TaxAmount>\n</cac:TaxTotal>\n</cac:InvoiceLine>').join("\n") + '\n</Invoice>';
(async () => {
  const fin = memFin([["CheckAccount", { id: "1", name: "George", status: "100", type: "online" }], ["AccountingType", { id: "19", name: "Wareneinkauf", status: "100" }],
    ["CheckAccountTransaction", { id: "7001", checkAccount: { id: "1", objectName: "CheckAccount" }, amount: "-1712.40", valueDate: "2026-12-15T00:00:00+01:00", entryDate: "2026-12-15T00:00:00+01:00", payeePayerName: "Mol Print Com B V", paymtPurpose: "E-COMM 1712,40 NL K1 15.12. MOL*PRINT COM B V", status: "100" }]]);
  const L = require(path.join(ROOT, "fin-local.js"))({ fin, renderPdf: async () => ({}), mailSend: async () => ({}) });
  await L.load();
  const now = new Date().toISOString();
  const XML = { "a|INBOX|11|1": ubl("26070399001", "2026-12-07", "1200.00", "0", ["Visitenkarten - 85 x 55 mm, 4/4", "Flyer - A5", "Visitenkarten - 85 x 55 mm"]),
    "a|INBOX|12|1": ubl("26070399002", "2026-12-14", "512.40", "0", ["Banner - 300 x 100 cm"]), "a|INBOX|13|1": ubl("26070399003", "2026-12-14", "99.00", "19.80", ["Plakate - A1"]) };
  const fetchAtt = async mail => { const k = [mail.account, mail.folder, mail.uid, mail.index].join("|"); return /\.xml$/.test(mail.filename) ? { buf: Buffer.from(XML[k] || "", "utf8"), fname: mail.filename, ctype: "application/xml" } : { buf: Buffer.from("%PDF-1.4 test"), fname: mail.filename, ctype: "application/pdf" }; };
  const mail = (uid, nr) => ({ id: "m" + uid, account: "a", folder: "INBOX", uid, date: now, from: "finance@print.com", fromName: "Finance Print.com", subject: "Deine Rechnung " + nr,
    attachments: [{ index: 0, filename: nr + ".pdf", contentType: "application/pdf", size: 250000 }, { index: 1, filename: nr + ".xml", contentType: "application/xml", size: 500000 }] });
  const msgs = [mail(11, "26070399001"), mail(12, "26070399002"), mail(13, "26070399003"), Object.assign(mail(14, "26070399004"), { from: "betrug@example.com" })];
  const DM = require(path.join(ROOT, "fin-docmatch.js"))({ L, getMeta: fin.getMeta, setMeta: fin.setMeta, snapshot: async () => ({ messages: msgs }), fetchAtt, kiReady: () => false, kiExtract: async () => { throw new Error("aus"); }, onChange: null, P: () => null });
  await t("UBL lesen: Nummer, Datum, Betrag, Produktarten; Rechnung mit USt bzw. falscher Nummer → Fehler", async () => {
    const p = DM._test.parsePrintcomXml(XML["a|INBOX|11|1"], "26070399001");
    assert.strictEqual(p.gross, 1200); assert.strictEqual(p.date, "2026-12-07"); assert.deepStrictEqual(p.kinds, ["Visitenkarten", "Flyer"]);
    assert.ok(DM._test.parsePrintcomXml(XML["a|INBOX|13|1"], "26070399003").err); assert.ok(DM._test.parsePrintcomXml(XML["a|INBOX|11|1"], "123").err);
  });
  await t("Lauf: zwei Belege (ig. Erwerb, Wareneinkauf, 0 %, PDF dran), USt-Rechnung und fremder Absender nicht; zweiter Lauf legt nichts doppelt an", async () => {
    const r = await DM.run(true); assert.strictEqual(r.printcom, 2, JSON.stringify(r));
    const vs = L.all("Voucher").filter(v => /Print\.com/.test(v.supplierName || ""));
    assert.strictEqual(vs.length, 2);
    const v1 = vs.find(v => /26070399001/.test(v.description)); assert.ok(v1); assert.strictEqual(+v1.sumGross, 1200); assert.strictEqual(String(v1.status), "100");
    assert.ok(/Visitenkarten, Flyer/.test(v1.description), v1.description); assert.strictEqual(String((v1.taxRule && v1.taxRule.id) || v1.taxRule), "8");
    assert.ok(v1.document && v1.document.id, "PDF angehängt");
    const pos = L.all("VoucherPos").filter(p => String(p.voucher.id) === String(v1.id)); assert.strictEqual(pos.length, 1); assert.strictEqual(+pos[0].taxRate, 0); assert.strictEqual(String(pos[0].accountingType.id), "19");
    const r2 = await DM.run(true); assert.strictEqual(r2.printcom, 0);
    assert.strictEqual(L.all("Voucher").filter(v => /Print\.com/.test(v.supplierName || "")).length, 2);
  });
  await t("Danach: Sammelzahlung 1.712,40 € → automatisch beiden neuen Belegen zugeordnet", async () => {
    const P = require(path.join(ROOT, "fin-proposals.js"))({ L, getMeta: fin.getMeta, setMeta: fin.setMeta, autoPay: () => true, today: () => "2026-12-15", reportedPeriods: () => [] });
    L.setProposer(P);
    const d = await P.autoBookIncoming(); assert.strictEqual(d.length, 1, JSON.stringify(d)); assert.strictEqual(d[0].vouchers.length, 2);
    assert.strictEqual(String(L.get("CheckAccountTransaction", "7001").status), "200");
    L.all("Voucher").filter(v => /Print\.com/.test(v.supplierName || "")).forEach(v => assert.strictEqual(String(v.status), "1000"));
  });
  await t("Dreiecksgeschäft: Zeile einer CZ-Bestellung → eigener Beleg Regel 16 (KZ 077), Rest ig. Erwerb 8; Summe bleibt gleich", async () => {
    const fin2 = memFin([["AccountingType", { id: "19", name: "Wareneinkauf", status: "100" }]]);
    const L2 = require(path.join(ROOT, "fin-local.js"))({ fin: fin2, renderPdf: async () => ({}), mailSend: async () => ({}) }); await L2.load();
    const lineX = (i, ord, amt, txt) => '<cac:InvoiceLine>\n<cbc:ID>' + i + '</cbc:ID>\n<cbc:Note>70000000' + i + '-1,' + ord + ',1 ' + txt + '</cbc:Note>\n<cbc:LineExtensionAmount currencyID="EUR">' + amt + '</cbc:LineExtensionAmount>\n</cac:InvoiceLine>';
    const x = '<?xml version="1.0"?>\n<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2">\n<cbc:ID>26070399010</cbc:ID>\n<cbc:IssueDate>2026-12-21</cbc:IssueDate>\n<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>\n<cac:TaxTotal>\n<cbc:TaxAmount currencyID="EUR">0</cbc:TaxAmount>\n</cac:TaxTotal>\n<cac:LegalMonetaryTotal>\n<cbc:PayableAmount currencyID="EUR">2300.00</cbc:PayableAmount>\n</cac:LegalMonetaryTotal>\n' +
      lineX(1, "D-261220-AAAA", "200.00", "Flyer - A5") + "\n" + lineX(2, "D-261220-CZ01", "2086.20", "Klebeband bedruckt - 50 mm") + "\n" + lineX(3, "D-261220-CZ01", "13.80", "Versand") + '\n</Invoice>';
    const ms = [Object.assign(mail(21, "26070399010"), {})];
    const fa = async m2 => /\.xml$/.test(m2.filename) ? { buf: Buffer.from(x, "utf8"), fname: m2.filename, ctype: "application/xml" } : { buf: Buffer.from("%PDF-1.4 test"), fname: m2.filename, ctype: "application/pdf" };
    const DM2 = require(path.join(ROOT, "fin-docmatch.js"))({ L: L2, getMeta: fin2.getMeta, setMeta: fin2.setMeta, snapshot: async () => ({ messages: ms }), fetchAtt: fa, kiReady: () => false, kiExtract: async () => { throw new Error("aus"); }, onChange: null, P: () => null,
      orderCountry: async nr => nr === "D-261220-CZ01" ? "CZ" : nr === "D-261220-AAAA" ? "AT" : "" });
    await DM2.run(true);
    const vs = L2.all("Voucher").filter(v => /26070399010/.test(v.description || ""));
    assert.strictEqual(vs.length, 2, JSON.stringify(vs.map(v => v.description)));
    const v8 = vs.find(v => String((v.taxRule && v.taxRule.id) || v.taxRule) === "8"), v16 = vs.find(v => String((v.taxRule && v.taxRule.id) || v.taxRule) === "16");
    assert.ok(v8 && v16, "Regeln 8 und 16"); assert.strictEqual(+v8.sumGross, 200); assert.strictEqual(+v16.sumGross, 2100); assert.ok(/Dreiecksgeschäft CZ \(D-261220-CZ01\)/.test(v16.description), v16.description);
    await DM2.run(true); assert.strictEqual(L2.all("Voucher").filter(v => /26070399010/.test(v.description || "")).length, 2, "nicht doppelt");
  });
  console.log((fail ? "FEHLER" : "OK") + ": Print.com-Belege " + pass + " bestanden, " + fail + " fehlgeschlagen");
  fails.forEach(f => console.log(" ✗ " + f));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
