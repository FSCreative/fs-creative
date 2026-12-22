"use strict";
// Website-Automatik (site-auto.js): nur erfundene Daten. Kern: nie doppelt, nie ohne Kunde/E-Mail, nie vor dem Start.
const assert = require("assert"), mk = require("../site-auto.js");
const add = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function setup(sites, o) { o = o || {};
  const S = { bill: { sites, invoices: {}, auto: o.auto || { on: true, start: "2027-01-01" } }, day: o.day || "2027-01-01", made: [], sent: [], push: [], hour: 9 };
  const items = (day, b) => Object.keys(b.sites).filter(k => b.sites[k].active).map(k => { const c = b.sites[k], startM = c.activeSince ? c.activeSince.slice(0, 8) + "01" : ""; let from = c.billedUntil ? add(c.billedUntil, 1) : startM || day.slice(0, 4) + "-01-01";
    const due = c.billedUntil ? c.billedUntil < day : !!startM || day.slice(5, 7) === "01", to = from.slice(0, 4) + "-12-31", fac = (13 - +from.slice(5, 7)) / 12, amount = Math.round(228 * fac * 100) / 100;
    return { key: "site:" + k, billedUntil: c.billedUntil || null, storno: c._storno, next: { from, to, amount, date: due ? from : c.billedUntil ? from : +day.slice(0, 4) + 1 + "-01-01" }, action: due ? { items: [{ name: "Hosting", priceGross: amount }] } : null }; });
  S.A = mk({ items, sites: async () => ({ list: Object.keys(sites).map(k => ({ key: k, name: k, domain: k + ".test" })), incomplete: o.incomplete }), contacts: async () => [{ id: "7", name: "Verein Muster", email: "verein@example.test" }, { id: "8", name: "Ohne Mail", email: "" }],
    readBilling: () => JSON.parse(JSON.stringify(S.bill)), writeBilling: b => { if (o.noWrite) return false; S.bill = JSON.parse(JSON.stringify(b)); return true; },
    billingOp: p => { S.bill.sites[p.key.slice(5)].billedUntil = p.invoice.to; (S.bill.invoices[p.key] = S.bill.invoices[p.key] || []).push(p.invoice); },
    createInvoice: async p => { if (o.failCreate) throw new Error("weg"); S.made.push(p); return { id: String(900 + S.made.length), nr: "", gross: p.items.reduce((a, i) => a + i.priceGross, 0) }; },
    invoiceDetail: async id => ({ id, nr: "RE-" + id, gross: 1, contact: {} }), invoiceOp: async p => { if (p.op === "send") { if (o.failSend) throw new Error("Mail weg"); S.sent.push(p); } }, mailDefaults: d => ({ subject: "Rechnung " + d.nr }), notify: m => S.push.push(m), today: () => S.day, hour: () => S.hour });
  return S; }
let ok = 0, bad = 0; const t = async (n, f) => { try { await f(); ok++; } catch (e) { bad++; console.log("✗ " + n + "\n  " + (e.stack || e)); } };
(async () => {
  const base = () => ({ a: { active: true, contactId: "7" }, neu: { active: true, activeSince: "2026-11-27", contactId: "7" }, bezahlt: { active: true, contactId: "7", billedUntil: "2028-03-31" }, ohne: { active: true }, leer: { active: true, contactId: "8" }, aus: { active: true, contactId: "7", auto: false }, inaktiv: { active: false, contactId: "7" } });
  await t("1.1.: genau die richtigen Rechnungen, angelegt und gesendet; Rest Vorjahr + neues Jahr auf einer Rechnung", async () => { const S = setup(base()); const r = await S.A.run();
    assert.deepStrictEqual(r.sent.map(x => x.key), ["a", "neu"]); assert.strictEqual(S.sent.length, 2); assert.strictEqual(S.made[0].deliveryDate, "2027-01-01"); assert.strictEqual(S.made[0].deliveryDateUntil, "2027-12-31");
    assert.strictEqual(S.made[1].deliveryDate, "2026-11-01"); assert.strictEqual(S.made[1].deliveryDateUntil, "2027-12-31"); assert.strictEqual(S.made[1].items.length, 2); assert.ok(/RE-901/.test(S.sent[0].subject) && /RE-901/.test(S.sent[0].text) && /01\.01\.2027/.test(S.sent[0].text));
    assert.deepStrictEqual(r.held.map(x => x.state).sort(), ["kunde", "mail"]); assert.strictEqual(S.push.length, 1); });
  await t("stündlich erneut: nichts doppelt, keine zweite Mitteilung; Kunde nachgetragen → nächste Stunde", async () => { const S = setup(base()); await S.A.run(); await S.A.run(); S.day = "2027-01-05"; await S.A.run(); assert.strictEqual(S.made.length, 2); assert.strictEqual(S.push.length, 1);
    S.bill.sites.ohne.contactId = "7"; await S.A.run(); assert.strictEqual(S.made.length, 3); });
  await t("nächstes Jahr wieder (nur solange aktiv), Bezahltes erst nach Ablauf", async () => { const S = setup(base()); await S.A.run(); S.bill.sites.neu.active = false; S.day = "2028-01-01"; await S.A.run(); assert.strictEqual(S.made.length, 3); assert.strictEqual(S.made[2].deliveryDate, "2028-01-01");
    S.day = "2028-04-01"; await S.A.run(); assert.strictEqual(S.made.length, 4); assert.strictEqual(S.made[3].deliveryDate, "2028-04-01"); });
  await t("zurückgenommene/stornierte Abrechnung wird nicht automatisch neu verschickt", async () => { const S = setup({ a: { active: true, contactId: "7" } }); await S.A.run(); S.bill.sites.a.billedUntil = null; await S.A.run(); assert.strictEqual(S.made.length, 1); S.bill.auto.done = {}; S.bill.sites.a._storno = true; await S.A.run(); assert.strictEqual(S.made.length, 1); });
  await t("aus, vor Start, vor 8 Uhr, Daten unvollständig, nicht speicherbar → nichts", async () => {
    for (const o of [{ auto: { on: false, start: "2027-01-01" } }, { auto: { on: true, start: "2027-01-01" }, day: "2026-12-22" }, { incomplete: true }, { noWrite: true }]) { const S = setup(base(), o); await S.A.run().catch(() => {}); assert.strictEqual(S.made.length, 0, JSON.stringify(o)); } const S = setup(base()); S.hour = 7; await S.A.run(); assert.strictEqual(S.made.length, 0); });
  await t("Fehler: kein zweiter Versuch von selbst; „Nochmal“ nur, wenn keine Rechnung entstanden ist", async () => { const S = setup({ a: { active: true, contactId: "7" } }, { failCreate: true }); await S.A.run(); await S.A.run(); assert.strictEqual(S.push.length, 1); const v = await S.A.view(); assert.strictEqual(v.rows[0].state, "versucht"); S.A.op({ op: "retry", id: v.rows[0].id });
    const M = setup({ a: { active: true, contactId: "7" } }, { failSend: true }); await M.A.run(); await M.A.run(); assert.strictEqual(M.made.length, 1); assert.throws(() => M.A.op({ op: "retry", id: "a@2027-01-01" }), /schon angelegt/); });
  await t("Einschalten im Dezember startet erst am 1.1.; Vorschau zeigt den 1.1.", async () => { const S = setup(base(), { auto: {}, day: "2026-12-22" }); S.A.op({ op: "on" }); assert.strictEqual(S.bill.auto.start, "2027-01-01"); const v = await S.A.view(); assert.strictEqual(v.day, "2027-01-01"); assert.strictEqual(v.rows.find(x => x.key === "bezahlt").state, "bezahlt"); assert.strictEqual(v.rows.find(x => x.key === "a").state, "ok"); });
  console.log("site-auto: " + ok + " ok, " + bad + " Fehler"); process.exit(bad ? 1 : 0);
})();
