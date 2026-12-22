/* Offizielle Druckvorlage im Studio (Shop + Cockpit): Maßvergleich. Aufruf: node test/print-template-overlay.test.js */
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), T = require("../print/template-overlay.js");
let ok = 0; const t = (n, f) => { f(); ok++; };
const cube = { w: 1240, h: 900, trim: { x: 10, y: 10, w: 1220, h: 880 }, sym: true }, mat = { w: 850, h: 1320, trim: { x: 50, y: 50, w: 750, h: 1220 }, sym: true };
t("exaktes Maß → Vorlage liegt 1:1 auf der Datei", () => assert.deepStrictEqual(T.match(cube, 1240, 900), { how: "exakt", x: 0, y: 0 }));
t("0,4 mm Rundung geht, 2 mm nicht", () => { assert.strictEqual(T.match(cube, 1240.4, 899.7).how, "exakt"); assert.strictEqual(T.match(cube, 1242, 900), null); });
t("anderer Beschnitt: Endformat liegt auf Endformat", () => assert.deepStrictEqual(T.match(mat, 756, 1226), { how: "beschnitt", x: -47, y: -47 }));
t("gleiches Verhältnis, andere Größe → nie skalieren", () => assert.strictEqual(T.match(cube, 620, 450), null));
t("gedreht wird gemeldet, nicht gezeichnet", () => { const h = T.choose([cube], 0, 1, 900, 1240); assert.strictEqual(h.how, "gedreht"); assert.ok(!h.page); assert.strictEqual(T.info([cube], h, 900, 1240).lv, "error"); });
t("Rückseite einer unsymmetrischen Form ohne eigene Vorlagenseite: keine Linien", () => assert.ok(T.choose([Object.assign({}, cube, { sym: false })], 1, 2, 1240, 900).back));
t("Meldung nennt beide Maße", () => { const i = T.info([cube], null, 1000, 900); assert.strictEqual(i.lv, "error"); assert.strictEqual(i.mm, "1000 × 900 mm ≠ 1240 × 900 mm"); assert.strictEqual(T.info([], null, 1, 1), null); });
t("beide Studios benutzen denselben Baustein", () => { const c = fs.readFileSync(path.join(__dirname, "../admin-cockpit/zprint.js"), "utf8"); assert.ok(/template-overlay\.js/.test(c) && (c.match(/PSTPL\.draw/g) || []).length === 2); });
/* Vorgabe 22.12.2026: Die Vorlagenlinien dürfen NIE mitgesendet werden – nur Anzeige im Browser */
t("Baustein ist reine Anzeige: lädt nichts hoch, erzeugt keine Datei", () => { const s = fs.readFileSync(path.join(__dirname, "../print/template-overlay.js"), "utf8"); assert.ok(!/POST|toDataURL|toBlob|FormData|PDFDocument/.test(s)); });
t("Cockpit: Linien nur auf der eigenen Rand-Ebene (ov), nie auf dem Motiv", () => { const c = fs.readFileSync(path.join(__dirname, "../admin-cockpit/zprint.js"), "utf8"), d = c.match(/PSTPL\.draw\((\w+),/g); assert.deepStrictEqual(d, ["PSTPL.draw(y,", "PSTPL.draw(y,"]);
  c.split("\n").forEach((l, i, all) => { if (/PSTPL\.draw\(y,/.test(l)) assert.ok(/y=ov\.getContext/.test(all.slice(Math.max(0, i - 2), i + 1).join("\n")), "Zeile " + (i + 1)); }); });
console.log("print-template-overlay: " + ok + " ok");
