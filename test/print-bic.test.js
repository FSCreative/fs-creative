/* BIC-Sortiment (print-bic.js + print-own.js, Simon 17.12.2026) gegen die BIC-Attrappe (test/print-mocks.js, Daten test/bic-fixture.js) – nie die echte API.
   Aufruf: node test/print-bic.test.js
   Geprüft: Katalog-Abgleich (Token, Liste, Details, Überspringen), kompakte Daten, Druckflächen-Lage aus dem Konfigurator-Foto (mit resvg), Shop-Produkte ohne BIC-IDs/Lieferantennamen,
   Einkauf (Staffeln, weitere Position = Farben × Aufpreis, Versand nach BIC-Regel, Mindestmenge je Technik), Ausschlüsse, Positionen mit Lage, J26/J23 mit API-Farben und alter Preisregel,
   Bestell-Zeilen, Bilder über die eigene Route. Der ganze Bestellablauf (Senden, Korrekturabzug, Versand, Rechnung) steht in test/print.test.js. */
"use strict";
const assert = require("assert"), http = require("http");
const createMocks = require("./print-mocks.js");
let pass = 0, fail = 0; const fails = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; fails.push("✗ " + name + "\n    " + (e && e.stack || e)); } }
const RESVG = (() => { try { require("@resvg/resvg-js").Resvg; return true; } catch (e) { return false; } })();

(async () => {
  const mocks = createMocks(), port = await new Promise(r => mocks.server.listen(0, "127.0.0.1", () => r(mocks.server.address().port))), M = mocks.state;
  Object.assign(process.env, { BIC_API_BASE: "http://127.0.0.1:" + port + "/bic", BIC_API_CLIENT_ID: "cid", BIC_API_CLIENT_SECRET: "sec", BIC_API_USER: "u", BIC_API_PASSWORD: "p" });
  const BIC = require("../print-bic.js"), OWN = require("../print-own.js");
  let cat;
  await t("Abgleich: Token + Liste + Details, 10er-Box und Artikel ohne Druck übersprungen, kompakte Daten", async () => {
    cat = await BIC.syncCatalog(null);
    assert.deepStrictEqual(cat.items.map(x => x.code).sort(), ["34600008D1", "3460002320", "TESTJ2501", "TESTPEN01", "TESTPEN02"], JSON.stringify(cat.errors));
    assert.ok(M.log.some(l => l.path === "/bic/oauth/v2/token") && M.log.filter(l => /^\/bic\/api\/products\//.test(l.path)).length === 6, "Token + 6 Details");
    assert.ok(!M.log.some(l => l.method !== "GET" && /order_integrations/.test(l.path)), "kein Auftrag beim Abgleich");
    const pen = cat.items.find(x => x.code === "TESTPEN01"), j26 = cat.items.find(x => x.code === "3460002320");
    assert.deepStrictEqual(pen.colors.map(c => [c.slug, c.name, c.hex]), [["schwarz", "Schwarz", "#000000"], ["blau", "Blau", "#0047BB"]]);
    assert.deepStrictEqual(pen.pos.map(p => [p.slug, p.name, p.w, p.h, p.tech.map(x => x.slug).join(",")]), [["d1", "In der Clipverlängerung", 20, 55, "s1,s2"], ["d2", "Clip", 4, 24, "s1"], ["d3", "Rundum (vollflächig)", 30, 91, "dig"]]);
    assert.deepStrictEqual(pen.dims, [13, 147, 9]); assert.strictEqual(pen.moq, 500); assert.deepStrictEqual(pen.excl, [["posTESTw01", "posTESTk01"]]);
    assert.deepStrictEqual(j26.colors.map(c => c.slug), ["rot", "apfelgruen", "weiss"]); assert.ok(!/BIC Graphic/.test(j26.desc) && /Original von BIC/.test(j26.desc), j26.desc);
    const t2 = j26.pos[0].tech.find(x => x.slug === "s2"); assert.deepStrictEqual(t2.pr[0], [300, 1.232]); assert.deepStrictEqual(t2.ac[0], [300, 0.088]);
  });
  await t("Druckflächen-Lage: Ansichten nebeneinander, Körper in Produktfarbe, Seite A vorne / Seite C hinten" + (RESVG ? "" : " (ohne resvg: nur Rechenkern)"), async () => {
    // Rechenkern mit künstlichem Bild: zwei Ansichten, grauer Kopf (oberes Fünftel), roter Körper
    const W = 200, H = 200, px = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, v = (x >= 30 && x < 80) || (x >= 120 && x < 170); if (!v || y < 10 || y >= 190) continue; const c = y < 46 ? [190, 190, 195] : [226, 35, 26]; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255; }
    const L = BIC.analyze(px, W, H, "#5C8E3D", [25, 82, 15], [{ id: "A", name: "Seite A (Vorderseite)", w: 20, h: 50 }, { id: "C", name: "Seite C (Rückseite)", w: 20, h: 50 }, { id: "V", name: "vollflächig", w: 68, h: 67 }]);
    assert.strictEqual(L.views.length, 2); assert.strictEqual(L.pos.A.v, 0); assert.strictEqual(L.pos.C.v, 1); assert.ok(L.pos.A.body && L.pos.C.body, "Körper erkannt (Hex weicht vom Foto ab)");
    const cyA = L.pos.A.y + L.pos.A.h / 2; assert.ok(Math.abs(cyA - (46 + 190) / 2) < 3, "mittig auf dem Körper unter dem Kopf: " + cyA);
    assert.ok(Math.abs(L.pos.A.h - 50 * 180 / 82) < 2, "Maßstab aus der Produktlänge"); assert.ok(L.pos.V.fit && L.pos.V.w <= 50, "Rundumdruck auf sichtbare Breite gekürzt");
    if (RESVG) { const j26 = cat.items.find(x => x.code === "3460002320"); assert.ok(j26.layout && j26.layout.n === 2, "Layout aus dem Konfigurator-Foto"); assert.strictEqual(j26.layout.pos.posTESTc01.v, 1); }
  });
  await t("Farb- und Produktnamen wie live (17.12.2026): ohne Produktnamen, Option ohne Farbe → Farbwert, gleiche Namen, deutsche Titel", async () => {
    const nm = s => ({ de: s }), mk = (pn, names) => ({ id: "x", productCode: "y", name: nm(pn), components: [{ options: names.map((s, i) => { const [a, h] = s.split("|"); return { id: "o" + i, name: nm(a), colour: { hex: h }, images: [] }; }) }],
      imprintMethods: [{ id: "p", width: { value: 20 }, height: { value: 50 }, position: nm("A"), imprintTechnique: { id: "t", name: nm("Siebdruck 1 Farbe"), group: "Screen printing" }, maxColours: 1, prices: [{ minQty: 300, price: { value: "1" } }], basePrices: [{ minQty: 300, price: { value: "1" } }] }], constraints: [] });
    const n = (pn, l) => BIC.compact(mk(pn, l)).colors.map(c => c.slug + "=" + c.name).join("; ");
    assert.strictEqual(n("BIC® Media Clic Kugelschreiber", ["Media Clic Kugelschreiber Schwarz, schwarze Tinte|000000", "Media Clic Kugelschreiber|FF6600"]), "schwarz-schwarze-tinte=Schwarz, schwarze Tinte; orange=Orange");
    assert.strictEqual(n("BIC® Radiergummi-Bleistift", ["Radiergummi-Bleistift|000000", "Radiergummi-Bleistift|FF0000", "Radiergummi-Bleistift|EE0000"]), "schwarz=Schwarz; rot-hell=Rot hell; rot-dunkel=Rot dunkel");
    assert.strictEqual(n("BIC® J26 Feuerzeug", ["BIC® J26 Feuerzeug Corpus Weiss Opak/Boden Weiss/Drücker Rot/Chromkappe|FFFFFF", "BIC® J26 Feuerzeug|FF6A13"]), "weiss-opak=Weiß opak; orange=Orange");
    assert.strictEqual(BIC.deTitle("BIC® 4 Colours Fashion with Lanyard ballpen", ["Kugelschreiber"]), "BIC 4 Colours Fashion Kugelschreiber mit Umhängeband");
    assert.strictEqual(BIC.deTitle("BIC® Evolution Basalt Eraser pencil", ["Bleistifte"]), "BIC Evolution Basalt Bleistift mit Radiergummi");
    assert.strictEqual(BIC.deTitle("BIC® Partner A5 Hard Cover", ["Notizbücher"]), "BIC Partner A5 Hard Cover Notizbuch");
  });
  let keys;
  await t("Shop-Produkte: bic-<slug>, J26 behält Schlüssel/Preisregel, keine BIC-IDs/Lieferantennamen im Shop", async () => {
    const old = OWN.cost("feuerzeug-bic-j26", 1000, 2, 2);
    keys = OWN.bicSet(cat); assert.deepStrictEqual(keys, ["bic-j25-feuerzeug", "bic-djeep-d1-feuerzeug-box-a-10", "bic-media-clic"], "sichtbar: J25 (allein), Djeep-Box, Familie Media Clic");
    assert.ok(OWN.KEYS.indexOf("bic-media-clic-kugelschreiber") > -1 && OWN.isBic("bic-media-clic-kugelschreiber") && !OWN.isLighter("bic-media-clic-kugelschreiber") && OWN.isLighter("feuerzeug-bic-j26"));
    const P = OWN.product("bic-media-clic-kugelschreiber", "promotional-items"), J = OWN.product("feuerzeug-bic-j26", "promotional-items"), s = JSON.stringify([P, J]);
    assert.ok(!/TEST|3460002320|TESTPEN01|BIC Graphic|127\.0\.0\.1|pim\./.test(s), "keine IDs/Lieferantendaten: " + (s.match(/.{40}(TEST|3460002320|BIC Graphic|127\.0\.0\.1).{20}/) || [])[0]);
    assert.strictEqual(P.title, "BIC Media Clic Kugelschreiber mit Logo"); assert.ok(P.own && P.bic && P.kind === "promo" && !P.glb);
    assert.deepStrictEqual(P.props.map(x => x.slug), ["color", "d1", "d2", "d3"]); assert.deepStrictEqual(P.defaults, { color: "schwarz", d1: "s1", d2: "ohne", d3: "ohne" });
    assert.deepStrictEqual(P.qty[0].ranges[0], { min: 500, max: 20000, step: 50 }); assert.deepStrictEqual(P.tiers, [500, 1000]);
    assert.ok(P.excludes.some(r => r.length === 2 && r[0].property === "d3" && r[1].property === "d1"), "Ausschluss laut API");
    assert.ok(P.excludes.some(r => r.length === 3 && r.every(x => x.options[0] === "ohne")), "mindestens eine Position");
    assert.ok(/^\/print\/bic\/bic-media-clic-kugelschreiber\/x-t\.png\?v=/.test(P.img), P.img); assert.ok(P.bicImgs.blau.length >= 1 && /\{c\}-\{v\}/.test(P.bicView));
    assert.ok(/Lieferzeit/.test(JSON.stringify(P.specs)) && /ca\. 20 Werktage/.test(JSON.stringify(P.specs)), "Lieferzeit wie der Termin im Konfigurator (18.12.2026)");
    assert.deepStrictEqual(J.props[0].options.map(o => o.slug), ["rot", "apfelgruen", "weiss"]); assert.strictEqual(J.defaults.color, "rot"); assert.strictEqual(J.glb, null); assert.ok(J.bicView && !J.mock);
    assert.deepStrictEqual(OWN.cost("feuerzeug-bic-j26", 1000, 2, 2), old, "J26: Einkauf/Kundenpreisregel unverändert");
    assert.strictEqual(OWN.colorName("feuerzeug-bic-j26", "apfelgruen"), "Apfelgrün");
  });
  await t("Einkauf: Staffel, weitere Position = Druckfarben × Aufpreis, Versand nach BIC-Regel, Mindestmenge je Technik", async () => {
    const k = "bic-media-clic-kugelschreiber";
    const a = OWN.cost(k, 500, 1, 1, { color: "schwarz", d1: "s1", d2: "ohne", d3: "ohne" });
    assert.strictEqual(a.goods, 171); assert.strictEqual(a.print, 0); assert.strictEqual(a.ship, 20.6); assert.strictEqual(a.total, 191.6); assert.strictEqual(a.tier, 500);
    const b = OWN.cost(k, 1000, 1, 1, { color: "schwarz", d1: "s2", d2: "s1", d3: "ohne" });
    assert.strictEqual(b.unit, 0.44); assert.strictEqual(b.goods, 300); assert.strictEqual(b.print, 140); assert.strictEqual(b.ship, 20.6);
    const c = OWN.cost(k, 500, 1, 1, { color: "blau", d1: "ohne", d2: "s1", d3: "dig" });
    assert.strictEqual(c.unit, 0.633, "Digital (teuerste) + Clip 1 Farbe × Aufpreis");
    assert.throws(() => OWN.cost(k, 400, 1, 1, { d1: "s1" }), /ab 500 Stück/); assert.throws(() => OWN.cost(k, 500, 1, 1, { d1: "ohne", d2: "ohne", d3: "ohne" }), /mindestens eine Druckposition/);  });
  await t("Positionen mit Lage im Foto, Bestell-Zeilen (nur intern) für Kuli und J26", async () => {
    const k = "bic-media-clic-kugelschreiber", pos = OWN.bicPositions(k, { color: "schwarz", d1: "s2", d2: "s1", d3: "ohne" });
    assert.deepStrictEqual(pos.map(p => [p.slug, p.title, p.area.join("x"), p.pos]), [["area", "In der Clipverlängerung", "55x20", "d1"], ["area2", "Clip", "24x4", "d2"]], "liegend: Länge waagrecht");
    pos.forEach(p => assert.ok(p.mk && p.mk.v === "s" && p.mk.w > 0 && p.mk.w <= 1 && p.mk.h > 0, JSON.stringify(p.mk)));
    const oi = OWN.orderInfo(k, { sel: { color: "blau", d1: "s2", d2: "s1", d3: "ohne" }, copies: 1000, positions: pos }, { markupPct: 30 });
    assert.strictEqual(oi.family, "bic"); assert.strictEqual(oi.supplier, "BIC Graphic"); assert.strictEqual(oi.bic.productId, "01tTESTPEN000001"); assert.strictEqual(oi.bic.colorId, "optTESTpen1");
    assert.deepStrictEqual(oi.bic.lines.map(l => [l.page, l.posId, l.techId, l.colours]), [[1, "posTESTk01", "techTESTk012", 2], [2, "posTESTl01", "techTESTl011", 1]]);
    const jp = OWN.bicPositions("feuerzeug-bic-j26", { color: "apfelgruen", druck: "beidseitig", farben: "3" });
    assert.deepStrictEqual(jp.map(p => [p.slug, p.title, p.area.join("x")]), [["area", "Vorderseite", "50x20"], ["area2", "Rückseite", "50x20"]]);
    if (RESVG) assert.deepStrictEqual(jp.map(p => p.mk.v), ["r0", "r1"], "J26 liegend aus dem Foto");
    const jo = OWN.orderInfo("feuerzeug-bic-j26", { sel: { color: "apfelgruen", druck: "beidseitig", farben: "3" }, copies: 1000, positions: jp });
    assert.strictEqual(jo.color, "Apfelgrün"); assert.deepStrictEqual(jo.bic.lines.map(l => [l.posId, l.techId, l.colours]), [["posTESTa01", "techTESTa013", 3], ["posTESTc01", "techTESTc013", 3]]);
    // vorne und hinten verschieden viele Druckfarben (30.12.2026)
    const sv = { color: "apfelgruen", druck: "beidseitig", farben: "1", farben2: "2" }, jv = OWN.orderInfo("feuerzeug-bic-j26", { sel: sv, copies: 1000, positions: jp });
    assert.deepStrictEqual(jv.bic.lines.map(l => [l.posId, l.techId, l.colours]), [["posTESTa01", "techTESTa011", 1], ["posTESTc01", "techTESTc012", 2]]); assert.deepStrictEqual([jv.colors, jv.colorsBack], [1, 2]);
    ["feuerzeug-bic-j26", "feuerzeug-bic-j23", "feuerzeug-cricket", "feuerzeug-cricket-mini"].forEach(k => [600, 1000, 5000].forEach(q => {
      const C = (a, s, b) => OWN.cost(k, q, a, s, b == null ? undefined : { druck: s === 2 ? "beidseitig" : "vorne", farben2: b });
      assert.deepStrictEqual(C(2, 2, "gleich"), C(2, 2)); assert.deepStrictEqual(C(2, 2, "2"), C(2, 2)); assert.deepStrictEqual(C(1, 1, "4"), C(1, 1), "einseitig: Rückseite zählt nie");
      const x = C(1, 2, "2"), y = C(2, 2, "1"), lo = C(1, 2), hi = C(2, 2); assert.ok(lo.raw < x.raw && x.raw < hi.raw, k + " " + q); assert.ok(Math.abs(x.raw - y.raw) < 1e-6);
      assert.ok(Math.abs((x.print + x.setup) - (lo.print + lo.setup + hi.print + hi.setup) / 2) < 0.011, "genau die Mitte zwischen 1+1 und 2+2"); }));
    const cv = OWN.orderInfo("feuerzeug-cricket", { sel: { color: "rot", druck: "beidseitig", farben: "1", farben2: "2" }, copies: 500, positions: [{}, {}] });
    assert.ok(/Vorderseite 1-farbig, Rückseite 2-farbig/.test(OWN.orderText({ nr: "D-261230-TEST", copies: 500, own: cv, customer: {} })));
    assert.ok(/2-farbig je Druckposition/.test(OWN.orderText({ nr: "D-261230-TEST", copies: 500, own: { sides: 2, colors: 2 }, customer: {} })), "alte Bestellungen unverändert");
    const txt = OWN.orderText({ nr: "D-261217-TEST", copies: 1000, own: oi, customer: { company: "Testfirma GmbH", firstName: "Erika", lastName: "Beispiel", street: "Teststraße 1", zip: "6020", city: "Innsbruck", country: "AT", phone: "+43 1 234" } });
    assert.ok(/Media Clic/.test(txt) && /Clip – Siebdruck 1 Farbe/.test(txt) && /Korrekturabzug/.test(txt), txt);
  });
  await t("Bilder über die eigene Route: Listenbild, Konfigurator-Foto, Ansicht, Schema", async () => {
    const l = await OWN.bicImage("bic-media-clic-kugelschreiber", "x-l.jpg"); assert.ok(l && l.ct === "image/jpeg");
    assert.strictEqual(await OWN.bicImage("bic-media-clic-kugelschreiber", "rosa-s.png"), null, "unbekannte Farbe"); assert.strictEqual(await OWN.bicImage("bic-gibtsnicht", "x-l.jpg"), null);
    if (RESVG) { const s = await OWN.bicImage("bic-media-clic-kugelschreiber", "schwarz-s.png"); assert.ok(s && s.ct === "image/png");
      const c = await OWN.bicImage("feuerzeug-bic-j26", "rot-c.png"), v = await OWN.bicImage("feuerzeug-bic-j26", "rot-r1.png"); assert.ok(c && c.ct === "image/png" && v && v.ct === "image/png");
      const sz = BIC.pngSize(v.buf); assert.ok(sz[0] > sz[1], "liegend gedreht: " + sz); }
    assert.ok(OWN.imgUrl("feuerzeug-bic-j26", "mass").indexOf("/print/eigen/") === 0, "Maßzeichnung bleibt");
  });
  await t("Familien (17.12.2026): eine Kachel je Modelllinie, Ausführung oben, Preis/Positionen/Bestellung der gewählten Ausführung, alte Adresse → Familie", async () => {
    const F = OWN.FAM["bic-media-clic"]; assert.ok(F, "Familie angelegt"); assert.deepStrictEqual(F.vars.map(v => [v.slug, v.name, v.key]), [["classic", "Classic", "bic-media-clic-kugelschreiber"], ["grip", "Grip (mit Griffzone)", "bic-media-clic-grip-kugelschreiber"]]);
    assert.strictEqual(OWN.famOf("bic-media-clic-grip-kugelschreiber"), "bic-media-clic"); assert.deepStrictEqual(OWN.famRedirect("bic-media-clic-grip-kugelschreiber"), { key: "bic-media-clic", ausf: "grip" });
    const P = OWN.product("bic-media-clic", "promotional-items"), s = JSON.stringify(P);
    assert.ok(!/TEST|BIC Graphic|127\.0\.0\.1/.test(s), "keine IDs"); assert.strictEqual(P.props[0].slug, "ausfuehrung"); assert.ok(P.bicFam && P.props[0].options.every(o => /^\/print\/bic\/.+-t\.png\?v=/.test(o.img)), "Ausführung mit kleinem Bild");
    assert.deepStrictEqual(P.props.map(p => p.slug), ["ausfuehrung", "color", "p-in-der-clipverlaengerung", "p-clip", "p-rundum-vollflaechig", "p-gegenueber-clip"]);
    assert.strictEqual(P.defaults.ausfuehrung, "classic", "Start = günstigste Ausführung (Preis „ab“)"); assert.deepStrictEqual(P.qty[0].ranges[0].min, 500); assert.ok(P.tiers.indexOf(1000) > -1);
    assert.ok(P.excludes.some(r => r[0].property === "ausfuehrung" && r[0].options[0] === "grip" && r[1].property === "p-in-der-clipverlaengerung"), "Position fehlt in Grip → gesperrt");
    assert.ok(P.excludes.some(r => r[0].options[0] === "grip" && r[1].property === "color" && r[1].options.indexOf("schwarz") > -1), "Farbe fehlt in Grip → gesperrt");
    const sel = { ausfuehrung: "grip", color: "rot", "p-gegenueber-clip": "s1", "p-in-der-clipverlaengerung": "ohne", "p-clip": "ohne", "p-rundum-vollflaechig": "ohne" };
    const c = OWN.cost("bic-media-clic", 1000, 1, 1, sel); assert.strictEqual(c.goods, 400); assert.strictEqual(c.ship, 20.6);
    assert.throws(() => OWN.cost("bic-media-clic", 500, 1, 1, sel), /ab 1\.000 Stück/, "Mindestmenge der Ausführung");
    const pos = OWN.bicPositions("bic-media-clic", sel); assert.deepStrictEqual(pos.map(p => [p.title, p.pos]), [["Gegenüber Clip", "p-gegenueber-clip"]]); assert.ok(/bic-media-clic-grip-kugelschreiber\/\{c\}/.test(pos[0].mk.u), "Designer-Fotos der Ausführung");
    const oi = OWN.orderInfo("bic-media-clic", { sel, copies: 1000 }); assert.strictEqual(oi.bic.productId, "01tTESTPEN000002"); assert.strictEqual(oi.bic.colorId, "optTESTgrip0"); assert.strictEqual(oi.model, "BIC Media Clic Kugelschreiber – Grip");
    assert.deepStrictEqual(oi.bic.lines.map(l => [l.posId, l.techId]), [["posTESTg01", "techTESTg011"]]);
    assert.strictEqual(OWN.cost("bic-media-clic-kugelschreiber", 500, 1, 1, { color: "schwarz", d1: "s1" }).total, 191.6, "alte Variante (Warenkorb) rechnet weiter");
    assert.strictEqual(OWN.colorName("bic-media-clic", "rot"), "Rot");
  });
  await t("Prüfbefund 18.12.2026: Farbnamen bereinigt, Ausführungen erklärt, Teil-Fotos erkannt, Farbfeld ohne Foto, Korrekturabzug", async () => {
    const N = BIC.colName;
    assert.strictEqual(N("Kugelschreiber Schwarz Schwarze Tinte"), "Schwarz, schwarze Tinte"); assert.strictEqual(N("Säurerosa"), "Neonrosa"); assert.strictEqual(N("Klare Blaue"), "Klares Blau");
    assert.strictEqual(N("MINT 565c"), "Mintgrün"); assert.strictEqual(N("INTERCO Transparent"), "Transparent"); assert.strictEqual(N(N("Weißes Glacé")), N("Weißes Glacé"), "idempotent");
    assert.strictEqual(OWN.varDesc("BGUARD antibakteriell"), "BGUARD (antibakteriell)"); assert.strictEqual(OWN.varDesc("Advance"), "Advance (mit Metallspitze)"); assert.strictEqual(OWN.varDesc("Advance", true), "Advance");
    const pen = { dims: [13, 147, 9] }, crop = ar => ({ clip: [0, 0, 100 * 1.06, 100 / ar + 0.06 * 100] });
    assert.strictEqual(OWN.cfgPartial(Object.assign({ layout: { crops: [crop(11)] } }, pen)), false, "ganzer Stift");
    assert.strictEqual(OWN.cfgPartial(Object.assign({ layout: { crops: [crop(3.2)] } }, pen)), true, "nur Kappen (Wide Body)");
    assert.strictEqual(OWN.cfgPartial({ dims: [22, 62, 11], layout: { crops: [crop(2.8)] } }), false, "Feuerzeug ganz");
    const P = OWN.product("bic-media-clic", "promotional-items"); assert.strictEqual(P.proof, true, "BIC: Korrekturabzug immer");
    assert.ok(Array.isArray(P.bicNoPh) && P.bicNoPh.every(k => /\|/.test(k) && P.bicImgs[k]), "Farben ohne Foto als Ausführung|Farbe");
    assert.ok(!OWN.product("feuerzeug-cricket", "promotional-items").proof, "Cricket: kein Korrekturabzug im Ablauf → kein Hinweis");
  });
  await t("J25-artig (live 17.12.2026): zweifarbige Farbfelder, sprechende Farbnamen ohne Nummern, eine Zeile je Position, Bestellung mit der ID der gewählten Technik", async () => {
    const it = OWN.bicOf("bic-j25-feuerzeug"); assert.ok(it);
    assert.deepStrictEqual(it.colors.map(c => [c.name, c.hex, c.hex2 || ""]), [["Schwarz, Boden weiß, Drücker rot", "#000000", "#FF0000"], ["Schwarz, Boden schwarz, Drücker schwarz", "#000000", ""], ["Weiß opak", "#FFFFFF", "#FF0000"]]);
    assert.deepStrictEqual(it.pos.map(p => [p.name, p.tech.map(t => t.slug + "@" + t.pid).join(",")]), [["Vorderseite", "s1@posTESTa25,s2@posTESTa25,bp@posTESTb25"], ["Rückseite", "s1@posTESTc25"]]);
    assert.deepStrictEqual(it.excl, [["posTESTa25", "posTESTc25"]], "Ausschluss britePix↔Rückseite auf die zusammengefasste Position gemappt");
    const P = OWN.product("bic-j25-feuerzeug", "promotional-items"); assert.ok(P.props[1].options.some(o => o.slug === "bp") && P.props[1].options.find(o => o.slug === "bp").desc.indexOf("Seite A (Vorderseite") > -1, "BIC-Name nur im Hinweis");
    assert.ok(P.props[0].options[0].color2 === "#FF0000");
    const oi = OWN.orderInfo("bic-j25-feuerzeug", { sel: { color: P.props[0].options[0].slug, d1: "bp", d2: "ohne" }, copies: 1000 }); assert.deepStrictEqual(oi.bic.lines.map(l => [l.posId, l.techId, l.pos]), [["posTESTb25", "techTESTbp25", "Seite A (Vorderseite, Rad rechts)"]]);
  });
  await t("Djeep-Box (Box à 10, Menge in Stück) und Lieferländer (Simon 17.12.2026): Ausland ohne DE/ES, nur API-Länder, Cricket nur AT, Versand Ausland nie frei", async () => {
    const k = "bic-djeep-d1-feuerzeug-box-a-10", M = OWN.MODELS[k], P = OWN.product(k, "promotional-items");
    assert.strictEqual(M.qty[2], 10, "nur ganze Boxen (10er-Schritte)"); assert.ok(/Boxen à 10/.test(P.desc) && /Boxen à 10/.test(P.about), P.desc); assert.strictEqual(OWN.bicKat(k), "feuerzeuge");
    assert.strictEqual(OWN.ownCountryErr(k, {}, "AT"), ""); assert.strictEqual(OWN.ownCountryErr(k, {}, "FR"), ""); assert.strictEqual(OWN.ownCountryErr(k, {}, "IT"), "");
    assert.ok(/Deutschland/.test(OWN.ownCountryErr(k, {}, "DE")) && /Spanien/.test(OWN.ownCountryErr(k, {}, "ES")), "DE/ES abgelehnt");
    assert.ok(/nicht erhältlich/.test(OWN.ownCountryErr(k, {}, "BE")), "nicht in onlyAvailableInCountries");
    assert.strictEqual(OWN.ownCountryErr("bic-media-clic", { ausfuehrung: "grip" }, "PL"), "", "ohne Länderliste: alle Shop-Länder");
    assert.ok(/Österreich/.test(OWN.ownCountryErr("feuerzeug-cricket", {}, "FR")), "Cricket nur AT"); assert.strictEqual(OWN.ownCountryErr("flexfit-6277", {}, "FR"), "", "Caps unverändert");
    const at = OWN.cost("bic-media-clic", 1000, 1, 1, { ausfuehrung: "classic", "p-in-der-clipverlaengerung": "s1" }, "AT"), fr = OWN.cost("bic-media-clic", 5000, 1, 1, { ausfuehrung: "classic", "p-in-der-clipverlaengerung": "s1" }, "FR");
    assert.strictEqual(at.ship, 20.6); assert.strictEqual(fr.ship, 20.6, "Ausland: nie frei (BIC-Versand ins Ausland nicht bekannt)");
    assert.strictEqual(OWN.cost("bic-media-clic", 5000, 1, 1, { ausfuehrung: "classic", "p-in-der-clipverlaengerung": "s1" }, "AT").ship, 0, "Österreich ab 1.100 € frei");
  });
  await t("Prüfbefund 18.12.2026: Auslandsversand im Preis, Startmenge passend zur Startausführung, Hinweis auf andere Druckart, J26/J23 ab 300", async () => {
    const sel = { ausfuehrung: "classic", "p-in-der-clipverlaengerung": "s1" }, at = OWN.cost("bic-media-clic", 1000, 1, 1, sel, "AT"), it = OWN.cost("bic-media-clic", 1000, 1, 1, sel, "IT");
    assert.strictEqual(at.ship, 20.6); assert.strictEqual(it.ship, Math.round((20.6 + OWN.BIC_ABROAD) * 100) / 100, "Ausland = AT-Stufe + Auslandszuschlag"); assert.ok(it.raw > at.raw);
    const ja = OWN.cost("feuerzeug-bic-j26", 600, 1, 1, null, "AT"), jf = OWN.cost("feuerzeug-bic-j26", 600, 1, 1, null, "FR");
    assert.ok(jf.priceBase > ja.priceBase && jf.raw > ja.raw, "J26: Auslandszuschlag auch im festen Kundenpreis");
    assert.strictEqual(OWN.MODELS["feuerzeug-bic-j26"].qty[0], 300); assert.strictEqual(OWN.product("feuerzeug-cricket", "promotional-items").start.copies, 500);
    const J = OWN.product("feuerzeug-bic-j26", "promotional-items"); assert.strictEqual(J.start.copies, 300, "J26 startet mit der Mindestmenge 300");
    // Startmenge: Startausführung muss bei der Startmenge gehen (Media Clic Familie: Classic ab 500)
    const F = OWN.product("bic-media-clic", "promotional-items"); assert.ok(F.start.copies >= F.qty[0].ranges[0].min);
    assert.doesNotThrow(() => OWN.cost("bic-media-clic", F.start.copies, 1, 1, F.start.sel), "Startausführung hat einen Preis");
    for (const k of OWN.KEYS.filter(x => OWN.bicOf(x) && OWN.isBic(x))) { const P = OWN.product(k, "promotional-items"); assert.strictEqual(P.start.copies, OWN.startQty(k));
      assert.doesNotThrow(() => OWN.cost(k, P.start.copies, 1, 1, P.start.sel), k + ": Startausführung bei " + P.start.copies + " Stück"); }
    try { OWN.cost("bic-media-clic", 500, 1, 1, { ausfuehrung: "grip", color: "rot", "p-gegenueber-clip": "s1" }); assert.fail("sollte werfen"); }
    catch (e) { assert.strictEqual(e.minQty, 1000, "Mindestmenge für das Pop-up „nächste Menge“"); }
  });
  await t("Katalog leer → J26 wieder wie vorher (alte Farben), bic-Produkte weg", async () => {
    OWN.bicSet(null); assert.ok(!OWN.KEYS.some(k => /^bic-/.test(k))); assert.deepStrictEqual(OWN.MODELS["feuerzeug-bic-j26"].colors.slice(0, 2), ["weiss", "gelb"]); assert.ok(/\/print\/eigen\//.test(OWN.imgUrl("feuerzeug-bic-j26", "rot")));
    OWN.bicSet(cat);
  });
  mocks.server.close();
  if (fail) console.log(fails.join("\n"));
  console.log((fail ? "FEHLER: " : "OK: ") + pass + " bestanden, " + fail + " fehlgeschlagen" + (RESVG ? "" : " (ohne resvg – Bild-Teile übersprungen)"));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
