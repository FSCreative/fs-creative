"use strict";
// Lieferung auf mehrere Adressen: Prüfung und Umwandlung in Sendungen (nur erfundene Daten)
const assert = require("assert"), S = require("../print-split");
const addr = s => {
  if (!s.street) return null;
  if (!/\d/.test(s.street)) throw Object.assign(new Error("Bitte prüfen: Straße"), { status: 400, fields: ["Straße"] });
  const a = Object.assign({ country: "AT" }, s); delete a.copies; return a;
};
const A = { copies: 750, company: "Beispiel GmbH", firstName: "Test", lastName: "Eins", street: "Testweg 1", zip: "1220", city: "Wien" };
const B = { copies: 250, firstName: "Test", lastName: "Zwei", street: "Probegasse 2", zip: "1160", city: "Wien" };
const no = (raw, n, re) => assert.throws(() => S.validate(raw, n, addr), e => e.status === 400 && re.test(e.message), String(re));

assert.strictEqual(S.validate(undefined, 1000, addr), null);
assert.strictEqual(S.validate([], 1000, addr), null);
const list = S.validate([A, B], 1000, addr);
assert.deepStrictEqual(list.map(x => x.copies), [750, 250]);

no([A], 750, /mindestens zwei/);
no([A, B], 900, /ergeben zusammen 1000, bestellt sind 900/);
no([A, Object.assign({}, B, { copies: 0 })], 750, /Adresse 2: .*Stückzahl/);
no([A, Object.assign({}, B, { copies: 2.5 })], 752.5, /Stückzahl/);
no([A, Object.assign({}, B, { street: "ohne" })], 1000, /Adresse 2: Bitte prüfen/);
no([A, { copies: 250 }], 1000, /Adresse 2: Bitte ausfüllen/);
no([A, Object.assign({}, A, { copies: 250 })], 1000, /doppelt/);
no([A, Object.assign({}, B, { country: "CZ" })], 1000, /selben Land/);
no(Array(11).fill(B), 2750, /Höchstens/);
no("x", 1, /ungültig/);
no([null, B], 250, /Adresse 1/);

const o = { nr: "D-TEST", copies: 1000, shipSplit: list };
const items = [{ shipments: S.shipments(o, x => ({ postcode: x.zip }), null) }];
assert.deepStrictEqual(items[0].shipments, [{ address: { postcode: "1220" }, copies: 750 }, { address: { postcode: "1160" }, copies: 250 }]);
S.setWish(items, { deliveryDate: "2027-01-05", method: "M" });
assert.ok(items[0].shipments.every(s => s.method === "M" && s.deliveryDate));
S.clearWish(items);
assert.ok(items[0].shipments.every(s => !("method" in s) && !("deliveryDate" in s)));
assert.throws(() => S.shipments(Object.assign({}, o, { copies: 800 }), x => x), /nicht gesendet/);
assert.deepStrictEqual(S.shipments({ copies: 50 }, null, "F"), [{ address: "F", copies: 50 }]);

assert.ok(S.blocked({ own: {} }) && S.blocked({ motifs: [1, 2] }) && S.blocked({ variants: [1] }) && S.blocked({ envelope: { options: {} } }));
assert.strictEqual(S.blocked({ motifs: [1] }), "");
console.log("print-split: ok");
{ // ein Artikel geht ganz an eine Adresse (Warenkorb mit mehreren Artikeln)
  const A = require("assert"), S1 = require("../print-split"), a = { copies: 50, firstName: "Mia", lastName: "Muster", street: "Testweg 1", zip: "1010", city: "Wien", country: "AT" };
  A.strictEqual(S1.validate([a], 50, x => x, 1).length, 1);
  A.throws(() => S1.validate([a], 50, x => x), /mindestens zwei/);
  A.throws(() => S1.validate([a], 60, x => x, 1), /zusammen 50/);
  A.strictEqual(S1.FEE, 19);
}
{ // Lieferadressen im Warenkorb-Link: gekürzt, fremde Felder weg, Stückzahlen je Position
  const A = require("assert"), L = require("../print-split").linkRows;
  A.strictEqual(L(null, 1), null); A.strictEqual(L([{ n: [1] }], 1), null);
  const r = L([{ firstName: " Mia ", street: "x".repeat(300), n: [750, "5", -1], böse: 1 }, null], 3);
  A.deepStrictEqual(r[0].n, [750, 5, 0]); A.strictEqual(r[0].firstName, "Mia"); A.strictEqual(r[0].street.length, 100); A.ok(!("böse" in r[0])); A.deepStrictEqual(r[1].n, [0, 0, 0]);
  A.strictEqual(L(Array(15).fill({}), 1).length, 10);
}
