/* Firmen-Team im Visitenkarten-Portal (print-account.js, Simon 11.12.2026): Rollen, Standorte, Einladungen (signiert, 14 Tage), Team-Bestellung.
   Nur fiktive Testdaten, alles im Speicher. Start: node test/print-team.test.js */
"use strict";
const assert = require("assert"), crypto = require("crypto"), { Readable } = require("stream");
const KEY = "test-geheim";
const sig = (k, v) => crypto.createHmac("sha1", KEY).update(k + "|" + v).digest("hex");
const sigOk = (k, v, s) => sig(k, v) === s;
const META = {}, FILES = {}, MAILS = [];
const store = { getMeta: async k => META[k] ? JSON.parse(JSON.stringify(META[k])) : null, setMeta: async (k, v) => { META[k] = v; },
  putFile: async (m, b) => { FILES[m.id] = { m, b }; }, fileData: async id => FILES[id] ? FILES[id].b : null, delFile: async id => { delete FILES[id]; } };
const D = { store, sig, sigOk, nowIso: () => new Date().toISOString(), limited: () => false, mail: async (to, subject, title, intro, rows) => { MAILS.push({ to, subject, rows }); return true; },
  base: () => "https://shop.example.test", addrOk: (c, z) => c === "AT" && /^\d{4}$/.test(String(z)), teamOrders: async id => [{ nr: "D-TEST-1", org: id }] };
const ag = { verified: true, createdAt: "2026-11-01T00:00:00Z", pw: null };
META.print_customers = {
  "chefin@musterbau.example.test": Object.assign({ id: "KOWNER0001", email: "chefin@musterbau.example.test", type: "company", company: "Musterbau GmbH", uid: "ATU99999999", uidCheck: { valid: true },
    firstName: "Erika", lastName: "Muster", phone: "+43 5556 11111", street: "Testweg 1", zip: "6780", city: "Testdorf", country: "AT", features: { bc: true } }, ag),
  "max@musterbau.example.test": Object.assign({ id: "KMEMBER001", email: "max@musterbau.example.test", type: "private", firstName: "Max", lastName: "Probe" }, ag),
  "fremd@andere.example.test": Object.assign({ id: "KFREMD0001", email: "fremd@andere.example.test", type: "private", firstName: "Fritz", lastName: "Fremd" }, ag)
};
const A = require("../print-account.js")(D);
const ck = id => { const exp = Date.now() + 864e5; return "ps_kunde=" + encodeURIComponent(id + "." + exp + "." + sig("kunde", id + "." + exp)); };
function call(p, who, body, method) {
  const raw = body === undefined ? [] : [Buffer.from(JSON.stringify(body))], req = Readable.from(raw);
  req.method = method || (body === undefined ? "GET" : "POST"); req.url = p; req.headers = who ? { cookie: ck(who) } : {};
  return new Promise((ok, no) => { const J = (res, code, o) => ok({ code, o }); const res = { setHeader() {}, writeHead() {}, end() {} };
    A.handle(req, res, p.split("?")[0], "203.0.113.9", J, async () => body || {}, async () => [], null).catch(no); });
}
let ok = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); ok++; } catch (e) { fail++; console.log("✗ " + name + ": " + e.message); } };
const OW = "KOWNER0001", MB = "KMEMBER001", FR = "KFREMD0001";
const cust = () => META.print_customers;   // gespeichert wird die Map im Speicher (save → setMeta)

(async () => {
  let site1, tok;
  await t("Firmenkonto: Rolle owner, Admin, noch keine Standorte → bisheriges Verhalten", async () => {
    const r = await call("/print/api/account/bc", OW); assert.strictEqual(r.code, 200); assert.strictEqual(r.o.role, "owner"); assert.strictEqual(r.o.admin, true);
    assert.deepStrictEqual(r.o.sites, []); assert.strictEqual(r.o.team.length, 1); assert.strictEqual(r.o.mySite, "");
  });
  await t("Standort: Pflichtfelder geprüft, dann angelegt", async () => {
    let r = await call("/print/api/account/bc/site", OW, { label: "Z", street: "ohne Nummer", zip: "12", city: "" }); assert.strictEqual(r.code, 400);
    r = await call("/print/api/account/bc/site", OW, { label: "Zentrale", company: "Musterbau GmbH – Vertrieb", street: "Hauptstraße 5", zip: "6700", city: "Musterstadt", country: "AT", phone: "+43 5552 22222" });
    assert.strictEqual(r.code, 200); assert.strictEqual(r.o.sites.length, 1); site1 = r.o.sites[0].id;
    r = await call("/print/api/account/bc/site", OW, { label: "Lager", street: "Lagerweg 9", zip: "6800", city: "Lagerort" }); assert.strictEqual(r.o.sites.length, 2);
  });
  await t("Einladung: Standort Pflicht, Mail mit signiertem Link", async () => {
    let r = await call("/print/api/account/bc/invite", OW, { email: "max@musterbau.example.test", role: "member", site: "stfalsch" }); assert.strictEqual(r.code, 400);
    r = await call("/print/api/account/bc/invite", OW, { email: "max@musterbau.example.test", role: "member", site: site1 }); assert.strictEqual(r.code, 200); assert.strictEqual(r.o.invites.length, 1);
    const m = MAILS.pop(); assert.strictEqual(m.to, "max@musterbau.example.test"); const btn = m.rows.find(x => x[2] === "button");
    const mm = /team=([^&]+)$/.exec(btn[1]); assert.ok(mm && /^https:\/\/shop\.example\.test\/print\?konto&team=/.test(btn[1])); tok = decodeURIComponent(mm[1]);
  });
  await t("Einladung ansehen ohne Anmeldung; manipulierter Link abgelehnt", async () => {
    let r = await call("/print/api/account/bc/invite-info?t=" + encodeURIComponent(tok), null); assert.strictEqual(r.code, 200); assert.strictEqual(r.o.company, "Musterbau GmbH"); assert.strictEqual(r.o.site, "Zentrale");
    const bad = tok.replace(/\.(\d+)\./, (a, n) => "." + (+n + 1000) + "."); r = await call("/print/api/account/bc/invite-info?t=" + encodeURIComponent(bad), null); assert.strictEqual(r.code, 400);
  });
  await t("Annehmen nur mit der eingeladenen E-Mail-Adresse", async () => {
    let r = await call("/print/api/account/bc/accept", FR, { t: tok }); assert.strictEqual(r.code, 403);
    r = await call("/print/api/account/bc/accept", MB, { t: tok }); assert.strictEqual(r.code, 200); assert.strictEqual(r.o.customer.org.role, "member"); assert.strictEqual(r.o.customer.org.site, "Zentrale");
    const m = Object.values(cust()).find(c => c.id === MB); assert.strictEqual(m.org, OW); assert.strictEqual(m.orgSite, site1);
    r = await call("/print/api/account/bc/accept", MB, { t: tok }); assert.strictEqual(r.code, 400);   // Einladung verbraucht
  });
  await t("Mitarbeiter: liest Vorlagen, sieht nur eigenen Standort, kein Team", async () => {
    const r = await call("/print/api/account/bc", MB); assert.strictEqual(r.code, 200); assert.strictEqual(r.o.role, "member"); assert.strictEqual(r.o.admin, false);
    assert.strictEqual(r.o.sites.length, 1); assert.strictEqual(r.o.team, undefined); assert.strictEqual(r.o.invites, undefined);
  });
  await t("Mitarbeiter: keine Vorlagen/Schriften/Standorte/Team ändern, keine Firmen-Bestellungen", async () => {
    for (const p of ["tpl-del", "font-del", "site", "site-del", "invite", "member", "member-del"]) { const r = await call("/print/api/account/bc/" + p, MB, { id: "x" }); assert.strictEqual(r.code, 403, p); }
    const r = await call("/print/api/account/bc/orders", MB); assert.strictEqual(r.code, 403);
  });
  await t("Admin: Standort nur aus der eigenen Firma, Rolle ändern", async () => {
    let r = await call("/print/api/account/bc/member", OW, { id: MB, site: "stfremd" }); assert.strictEqual(r.code, 400);
    const s2 = (await call("/print/api/account/bc", OW)).o.sites[1].id;
    r = await call("/print/api/account/bc/member", OW, { id: MB, site: s2, role: "admin" }); assert.strictEqual(r.code, 200);
    const p = r.o.team.find(x => x.id === MB); assert.strictEqual(p.site, s2); assert.strictEqual(p.role, "admin");
    r = await call("/print/api/account/bc/member", OW, { id: FR, site: s2 }); assert.strictEqual(r.code, 404);   // fremde Person
    r = await call("/print/api/account/bc/member", OW, { id: MB, role: "member" }); assert.strictEqual(r.code, 200);
  });
  await t("Team-Bestellung: Rechnung an Firma, Lieferung an Standort; ohne Standort gesperrt", async () => {
    const own = Object.values(cust()).find(c => c.id === OW), mem = Object.values(cust()).find(c => c.id === MB);
    let r = await A.teamOrder(own); assert.ok(/Standort zuzuordnen/.test(r.error));   // Inhaber hat sich noch keinen zugeordnet
    r = await A.teamOrder(mem); assert.ok(!r.error, r.error);
    assert.strictEqual(r.customer.company, "Musterbau GmbH"); assert.strictEqual(r.customer.email, own.email); assert.strictEqual(r.customer.uid, "ATU99999999");
    assert.strictEqual(r.shipTo.street, "Lagerweg 9"); assert.strictEqual(r.shipTo.firstName, "Max"); assert.strictEqual(r.team.email, mem.email); assert.strictEqual(r.team.site, "Lager"); assert.strictEqual(r.owner.id, OW);
    assert.strictEqual(r.shipTo.phone, "+43 5556 11111");   // Standort ohne Telefon → Firmenkonto
    const r2 = await call("/print/api/account/bc/orders", OW); assert.strictEqual(r2.o.orders[0].org, OW);
  });
  // ── Sammelbestellung der Zentrale (Simon 11.12.2026): nur Admins, alles an den Standort des bestellenden Admins, Personen je Position ──
  const pos = (people, copies) => people.length > 1 ? { product: "visitenkarten", copies: copies.reduce((a, x) => a + x, 0), motifs: copies.map((c, k) => ({ fileId: "f" + k, fileToken: "x", copies: c })), people }
    : { product: "visitenkarten", copies: copies[0], fileId: "f0", fileToken: "x", people };
  await t("Sammelbestellung: Mitarbeiter:in darf nicht, Admin ohne eigenen Standort gesperrt", async () => {
    const own = Object.values(cust()).find(c => c.id === OW), mem = Object.values(cust()).find(c => c.id === MB);
    let r = await A.teamBulk(mem, [pos([{ name: "Anna Beispiel" }], [100])]); assert.strictEqual(r.status, 403);
    r = await A.teamBulk(own, [pos([{ name: "Anna Beispiel" }], [100])]); assert.strictEqual(r.status, 400); assert.ok(/Zentrale/.test(r.error));
    r = await call("/print/api/account/bc/member", OW, { id: OW, site: site1 }); assert.strictEqual(r.code, 200);   // Inhaber = Zentrale
  });
  await t("Sammelbestellung: Lieferung komplett an die Zentrale, Rechnung an die Firma, Personen je Position", async () => {
    const own = Object.values(cust()).find(c => c.id === OW), s2 = (await call("/print/api/account/bc", OW)).o.sites[1].id;
    const r = await A.teamBulk(own, [pos([{ name: "Anna Beispiel", site: site1 }, { name: "Bert Probe", site: s2 }, { name: "Cora Test" }], [250, 100, 250])]);
    assert.ok(!r.error, r.error); assert.strictEqual(r.shipTo.street, "Hauptstraße 5"); assert.strictEqual(r.shipTo.firstName, "Erika"); assert.strictEqual(r.customer.uid, "ATU99999999");
    assert.strictEqual(r.team.bulk, true); assert.strictEqual(r.team.count, 3); assert.strictEqual(r.team.site, "Zentrale");
    assert.deepStrictEqual(r.perItem[0].map(p => p.name + "|" + p.site + "|" + p.copies), ["Anna Beispiel|Zentrale|250", "Bert Probe|Lager|100", "Cora Test||250"]);
    // eine Position mit mehreren Motiven = Preis nach Gesamtmenge (Summe der Personen)
    assert.strictEqual(r.perItem[0].reduce((a, p) => a + p.copies, 0), 600);
  });
  await t("Sammelbestellung: mehrere Positionen (Print.com-Grenze Motive) gehen alle an dieselbe Adresse", async () => {
    const own = Object.values(cust()).find(c => c.id === OW);
    const r = await A.teamBulk(own, [pos([{ name: "Anna Beispiel" }, { name: "Bert Probe" }], [100, 100]), pos([{ name: "Cora Test" }], [500])]);
    assert.ok(!r.error, r.error); assert.strictEqual(r.perItem.length, 2); assert.strictEqual(r.team.count, 3); assert.strictEqual(r.perItem[1][0].copies, 500);
  });
  await t("Sammelbestellung: fremder Standort, fehlender Name, falsche Personenzahl, Limit 50 abgelehnt", async () => {
    const own = Object.values(cust()).find(c => c.id === OW);
    let r = await A.teamBulk(own, [pos([{ name: "Anna Beispiel", site: "stfremd" }], [100])]); assert.strictEqual(r.status, 400); assert.ok(/gehört nicht/.test(r.error));
    r = await A.teamBulk(own, [pos([{ name: " " }], [100])]); assert.strictEqual(r.status, 400);
    r = await A.teamBulk(own, [Object.assign(pos([{ name: "Anna Beispiel" }, { name: "Bert Probe" }], [100, 100]), { people: [{ name: "Anna Beispiel" }] })]); assert.strictEqual(r.status, 400);
    const many = Array.from({ length: 51 }, (_, k) => ({ name: "Person " + (k + 1) }));
    r = await A.teamBulk(own, [pos(many.slice(0, 26), many.slice(0, 26).map(() => 100)), pos(many.slice(26), many.slice(26).map(() => 100))]); assert.strictEqual(r.status, 400); assert.ok(/50 Personen/.test(r.error));
    r = await A.teamBulk(own, []); assert.strictEqual(r.status, 400);
  });
  await t("Sammelbestellung: Admin (nicht Inhaber) bestellt an seinen eigenen Standort", async () => {
    const mem = Object.values(cust()).find(c => c.id === MB), s2 = (await call("/print/api/account/bc", OW)).o.sites[1].id;
    mem.orgRole = "admin"; mem.orgSite = s2;
    const r = await A.teamBulk(mem, [pos([{ name: "Anna Beispiel" }], [100])]); assert.ok(!r.error, r.error); assert.strictEqual(r.shipTo.street, "Lagerweg 9"); assert.strictEqual(r.team.email, mem.email);
    assert.strictEqual((await A.orgOwner(mem)).id, OW);
    mem.orgRole = "member";
  });
  await t("Standort löschen nur, wenn niemand zugeordnet ist", async () => {
    const s2 = (await call("/print/api/account/bc", OW)).o.sites[1].id;
    let r = await call("/print/api/account/bc/site-del", OW, { id: s2 }); assert.strictEqual(r.code, 409);
    r = await call("/print/api/account/bc/site-del", OW, { id: "stunbekannt" }); assert.strictEqual(r.code, 404);
  });
  await t("Einladungen: Rate-Limit je Adresse (3/h)", async () => {
    let last; for (let i = 0; i < 4; i++) last = await call("/print/api/account/bc/invite", OW, { email: "neu@musterbau.example.test", role: "admin", site: site1 });
    assert.strictEqual(last.code, 429);
  });
  await t("Abgelaufene Einladung abgelehnt", async () => {
    const own = Object.values(cust()).find(c => c.id === OW), i = { id: "inv" + "a".repeat(20), email: "alt@musterbau.example.test", role: "member", site: site1, at: "", exp: Date.now() - 1000 };
    own.bcInvites = (own.bcInvites || []).concat([i]); const r = await call("/print/api/account/bc/invite-info?t=" + encodeURIComponent(A._test.invTok(own, i)), null);
    assert.strictEqual(r.code, 400); assert.ok(/abgelaufen/.test(r.o.error));
  });
  await t("Cockpit-Liste: Teamgröße und Zuordnung", async () => {
    const l = await A.listAll(), o = l.find(c => c.id === OW), m = l.find(c => c.id === MB);
    assert.strictEqual(o.teamCount, 1); assert.ok(o.inviteCount >= 1); assert.strictEqual(m.orgOf.company, "Musterbau GmbH"); assert.strictEqual(l.find(c => c.id === FR).orgOf, null);
  });
  await t("Entfernen: Zuordnung endet, Portal gesperrt; Firmenkonto nicht entfernbar", async () => {
    let r = await call("/print/api/account/bc/member-del", OW, { id: OW }); assert.strictEqual(r.code, 400);
    r = await call("/print/api/account/bc/member-del", OW, { id: MB }); assert.strictEqual(r.code, 200); assert.strictEqual(r.o.team.length, 1);
    r = await call("/print/api/account/bc", MB); assert.strictEqual(r.code, 403);
  });
  await t("Portal im Cockpit abgeschaltet → Team-Zugang endet", async () => {
    const own = Object.values(cust()).find(c => c.id === OW), mem = Object.values(cust()).find(c => c.id === MB); mem.org = OW; mem.orgRole = "member"; mem.orgSite = site1;
    assert.strictEqual((await call("/print/api/account/bc", MB)).code, 200);
    own.features.bc = false; assert.strictEqual((await call("/print/api/account/bc", MB)).code, 403); assert.ok((await A.teamOrder(mem)).error); own.features.bc = true;
  });
  console.log((fail ? "✗ " : "✓ ") + ok + " ok, " + fail + " fehlgeschlagen"); process.exit(fail ? 1 : 0);
})();
