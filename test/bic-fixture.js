"use strict";
/* Attrappen-Daten der BIC-API (Chameleon v2.4) für Tests – Aufbau wie die echte Antwort (17.12.2026 geprüft), Werte erfunden (IDs „…TEST…“).
   Enthält: J26 (Produkt-Code wie das echte J26 → Schlüssel feuerzeug-bic-j26) mit Konfigurator-Foto, einen Kugelschreiber ohne Fotos,
   eine 10er-Box (wird übersprungen) und einen Artikel ohne Druck (wird übersprungen). imgBase = Adresse der Bild-Attrappe. */
const nm = s => ({ original: s, de: s, en: s });
const mm = (v, u) => ({ value: String(v), unit: u || "mm" });
const T = (pairs) => pairs.map((x, i, a) => ({ minQty: x[0], maxQty: a[i + 1] ? a[i + 1][0] - 1 : 9999998, price: { value: String(x[1]), currency: "EUR" } }));
const screen = (pos, posId, w, h, n, moq, bp, ac, comp) => Array.from({ length: n }, (_, k) => ({ id: posId, width: mm(w), height: mm(h), component: nm(comp || "Körper"), position: nm(pos), priority: 80 - k,
  imprintTechnique: { id: "techTEST" + posId.slice(-3) + (k + 1), name: nm("Siebdruck " + (k + 1) + (k ? " Farben" : " Farbe")), group: "Screen printing" }, maxColours: k + 1, isFullColour: false, minOrderQty: moq, maxOrderQty: 5001,
  basePrices: T(bp), additionalCharges: T(ac), prices: T(bp.map((x, i) => [x[0], Math.round((x[1] + k * ac[i][1]) * 1000) / 1000])) }));
const digital = (pos, posId, w, h, moq, pr) => ({ id: posId, width: mm(w), height: mm(h), component: nm("Körper"), position: nm(pos), priority: 10, imprintTechnique: { id: "techTESTdig" + posId.slice(-3), name: nm("Digital"), group: "Digital Transfer" },
  maxColours: 1, isFullColour: true, minOrderQty: moq, maxOrderQty: null, basePrices: T(pr), additionalCharges: [], prices: T(pr) });
module.exports = function (imgBase) {
  const J26 = { id: "01tTESTJ26000001", productCode: "3460002320", active: true, name: nm("BIC® J26 Feuerzeug"), description: nm("<p>Das <b>Original</b> von BIC Graphic Europe.</p>"),
    width: mm(2.5, "cm"), height: mm(8.2, "cm"), depth: mm(1.5, "cm"), weight: mm(21, "g"), packaging: { capacity: { value: "500.00", unit: "u." } }, materials: [],
    components: [{ name: nm("Farbe"), options: [["Rot", "E2231A", 5000], ["Apfelgrün", "5C8E3D", 3000], ["Weiß", "FFFFFF", 0]].map((c, i) => ({ id: "optTESTj26" + i, name: nm("BIC® J26 Feuerzeug " + c[0]), availableStock: { value: c[2] }, colour: { hex: c[1] },
      images: [{ subtype: "Configurator Image", url: imgBase + "/j26-" + i + "-configurator.png" }, { subtype: "Imprinted Image", url: imgBase + "/j26-" + i + "-printed.jpg" }] })) }],
    imprintMethods: [].concat(screen("Seite A (Vorderseite, Rad rechts)", "posTESTa01", 20, 50, 4, 300, [[300, 1.144], [600, 0.999], [1200, 0.948], [3000, 0.903], [5100, 0.858]], [[300, 0.088], [600, 0.083], [1200, 0.083], [3000, 0.083], [5100, 0.066]]),
      screen("Seite C (Rückseite, Rad links)", "posTESTc01", 20, 50, 4, 300, [[300, 1.144], [600, 0.999], [1200, 0.948], [3000, 0.903], [5100, 0.858]], [[300, 0.088], [600, 0.083], [1200, 0.083], [3000, 0.083], [5100, 0.066]]),
      [digital("vollflächig", "posTESTv01", 68, 67, 600, [[600, 1.473], [1200, 1.394], [3000, 1.326], [5100, 1.212]])]),
    constraints: [{ id: "c1", constraining: "posTESTa01", constrained: "posTESTv01", type: "Exclusion" }, { id: "c2", constraining: "posTESTc01", constrained: "posTESTv01", type: "Exclusion" }],
    images: [], imprintTemplate: { url: imgBase + "/j26-template.pdf" }, listImage: { url: imgBase + "/j26-list.jpg" }, category1: nm("BIC Graphic"), category2: nm("BIC® Feuerzeuge und Etuis"), category3: nm("Feuerzeuge") };
  const PEN = { id: "01tTESTPEN000001", productCode: "TESTPEN01", active: true, name: nm("BIC® Media Clic Kugelschreiber"), description: nm("Kugelschreiber mit Druckmechanik."),
    width: mm(1.3, "cm"), height: mm(14.7, "cm"), depth: mm(0.9, "cm"), weight: mm(8, "g"), packaging: { capacity: { value: "500.00" } }, materials: [{ name: nm("Kunststoff") }],
    components: [{ name: nm("Farbe"), options: [["Schwarz", "000000", 9000], ["Blau", "0047BB", 9000]].map((c, i) => ({ id: "optTESTpen" + i, name: nm("BIC® Media Clic Kugelschreiber " + c[0]), availableStock: { value: c[2] }, colour: { hex: c[1] }, images: [] })) }],
    imprintMethods: [].concat(screen("in der Clipverlängerung", "posTESTk01", 20, 55, 2, 500, [[500, 0.342], [1000, 0.3]], [[500, 0.083], [1000, 0.07]], "Schaft"),
      screen("Clip", "posTESTl01", 4, 24, 1, 500, [[500, 0.342], [1000, 0.3]], [[500, 0.083], [1000, 0.07]], "Clip"),
      [digital("vollflächig", "posTESTw01", 30, 91, 500, [[500, 0.55], [1000, 0.5]])]),
    constraints: [{ id: "c3", constraining: "posTESTw01", constrained: "posTESTk01", type: "Exclusion" }],
    images: [{ subtype: "Unimprinted Image", url: imgBase + "/pen-lifestyle-1.jpg" }], imprintTemplate: { url: imgBase + "/pen-template.pdf" }, listImage: { url: imgBase + "/pen-list.jpg" },
    category1: nm("BIC Graphic"), category2: nm("BIC® Schreibgeräte"), category3: nm("Kugelschreiber") };
  // zweite Media-Clic-Ausführung → Familie „bic-media-clic“ (17.12.2026); andere Mindestmenge, andere Farben/Positionen
  const PEN2 = { id: "01tTESTPEN000002", productCode: "TESTPEN02", active: true, name: nm("BIC® Media Clic Grip Kugelschreiber"), description: nm("Mit Griffzone."),
    width: mm(1.3, "cm"), height: mm(14.7, "cm"), depth: mm(0.9, "cm"), components: [{ name: nm("Farbe"), options: [["Rot", "DD0000"], ["Blau", "0047BB"]].map((c, i) => ({ id: "optTESTgrip" + i, name: nm("Media Clic Grip Kugelschreiber " + c[0]), colour: { hex: c[1] }, images: [] })) }],
    imprintMethods: [].concat(screen("gegenüber Clip", "posTESTg01", 20, 50, 1, 1000, [[1000, 0.4], [2500, 0.35]], [[1000, 0.07], [2500, 0.06]])),
    constraints: [], images: [], listImage: { url: imgBase + "/grip-list.jpg" }, category1: nm("BIC Graphic"), category2: nm("BIC® Schreibgeräte"), category3: nm("Kugelschreiber") };
  // J25-artig (live 17.12.2026): Farbwert „Körper;Boden;Drücker;Kappe“, Farbnamen aus Teilen, dieselbe Stelle mit zwei Techniken unter verschiedenen IDs
  const J25 = { id: "01tTESTJ25000001", productCode: "TESTJ2501", active: true, name: nm("BIC® J25 Feuerzeug"), width: mm(2.4, "cm"), height: mm(8, "cm"), depth: mm(1.4, "cm"),
    components: [{ name: nm("Farbe"), options: [["Corpus Schwarz/Boden Weiss/Drücker Rot/Chromkappe", "000000;FFFFFF;FF0000;C4C7CA"], ["Corpus Schwarz/Boden Schwarz/Drücker Schwarz/Chromkappe", "000000;000000;000000;C4C7CA"], ["Corpus Opak Weiss/Boden Weiss/Drücker Rot/Chromkappe", "FFFFFF;FFFFFF;FF0000;C4C7CA"]]
      .map((c, i) => ({ id: "optTESTj25" + i, name: nm("BIC® J25 Feuerzeug " + c[0]), colour: { hex: c[1] }, images: [] })) }],
    imprintMethods: [].concat(screen("Seite A (Vorderseite, Rad rechts)", "posTESTa25", 20, 50, 2, 500, [[500, 0.9]], [[500, 0.08]]), screen("Seite C (Rückseite, Rad links)", "posTESTc25", 20, 50, 1, 500, [[500, 0.9]], [[500, 0.08]]),
      [Object.assign(digital("Seite A (Vorderseite, Rad rechts)", "posTESTb25", 20, 50, 1000, [[1000, 1.3]]), { imprintTechnique: { id: "techTESTbp25", name: nm("britePix™."), group: "britePix" } })]),
    constraints: [{ id: "c9", constraining: "posTESTb25", constrained: "posTESTc25", type: "Exclusion" }], images: [], listImage: { url: imgBase + "/j25-list.jpg" }, category1: nm("BIC Graphic"), category2: nm("BIC® Feuerzeuge und Etuis"), category3: nm("Feuerzeuge") };
  // Djeep-Box (live 17.12.2026: Preis je Feuerzeug, Box à 10) – seit 17.12. im Shop; nur bestimmte Länder (onlyAvailableInCountries, ohne BE)
  const BOX = { id: "01tTESTBOX000001", productCode: "34600008D1", active: true, name: nm("D1 CR DJeep FWS Box of 10"), width: mm(3.6, "cm"), height: mm(6.3, "cm"), depth: mm(1.4, "cm"),
    components: [{ name: nm("Farbe"), options: [{ id: "optTESTbox", name: nm("D1 CR DJeep FWS Box of 10 Schwarz"), colour: { hex: "000000" }, images: [] }] }],
    imprintMethods: [Object.assign(digital("vollflächig", "posTESTx01", 54, 48, 100, [[100, 1.5]]), { imprintTechnique: { id: "techTESTwrap", name: nm("Fullwrap-Aufkleber"), group: "Fullwrap Sticker" } })], constraints: [],
    onlyAvailableInCountries: ["AT", "FR", "IT", "PL", "DE", "ES"].map(c => ({ isoCode: c })), category1: nm("BIC Graphic"), category2: nm("BIC® Feuerzeuge und Etuis"), category3: nm("Feuerzeuge") };
  const ASH = { id: "01tTESTASH000001", productCode: "TESTASH01", active: true, name: nm("BIC® Pocket Ashtray"), components: [], imprintMethods: [], constraints: [] };
  const details = { [J26.id]: J26, [PEN.id]: PEN, [PEN2.id]: PEN2, [J25.id]: J25, [BOX.id]: BOX, [ASH.id]: ASH };
  const list = Object.values(details).map(d => ({ id: d.id, productCode: d.productCode, active: true, name: d.name, listImage: d.listImage || null }));
  return { list, details, J26, PEN };
};
