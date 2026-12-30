"use strict";
/* Eigene Produkte des Druckshops (nicht über Print.com): Werbefeuerzeuge mit Logo (Simon 04.12.2026).
   Einkauf beim Lieferanten (Name nur intern: Cockpit/Admin-APIs – nie in Shop, öffentlichen APIs, Kundenmails, Rechnungen, Feed, llms, Sitemap),
   bestellt wird von Simon selbst; der Shop rechnet den Preis aus der Einkaufstabelle + Aufschlag (Standard BIC 18 %, Cricket 30 %,
   im Cockpit je Produkt über den Produkt-Aufschlag änderbar).
   Einkaufsmodell netto, exakt aus dem Preisrechner des Lieferanten vom 04.12.2026:
   Stückpreis je Stufe × Menge × 0,95 (5 % Online-Rabatt) + je Druckposition (Druckpreis je Stück für c Farben × Menge + 48 € Druckvorkosten × c)
   + Versand-Schätzung 15 € + Gewicht (g/Stk.) × Menge / 1000 × 0,60 €. */

const SUPPLIER = "Gaschnitz";
const SETUP = 48;   // Druckvorkosten je Farbe und Druckposition (netto)
const ONLINE = 0.95;   // 5 % Online-Rabatt auf den Artikelpreis
const BR = [250, 500, 1000, 2500, 5000], CR = [500, 1000, 2500, 5000, 10000];
const PC_BIC = [[0.111, 0.222, 0.333, 0.444], [0.093, 0.186, 0.279, 0.372], [0.086, 0.172, 0.258, 0.344], [0.083, 0.166, 0.249, 0.332], [0.072, 0.144, 0.216, 0.288]];
const PC_CRI = [[0.144, 0.204, 0.264, 0.324], [0.125, 0.194, 0.263, 0.332], [0.095, 0.151, 0.207, 0.263], [0.087, 0.133, 0.179, 0.225], [0.080, 0.125, 0.170, 0.215]];
// br = Mengenstufen, u = Artikelpreis je Stück, pc = Druckpreis je Stück für 1–4 Farben (je Stufe), w = Gewicht g/Stk.
const PURCHASE = {
  j26: { br: BR, u: [1.154, 1.021, 0.955, 0.908, 0.855], pc: PC_BIC, w: 21 },
  j23: { br: BR, u: [0.99, 0.876, 0.819, 0.78, 0.734], pc: PC_BIC, w: 12 },
  co: { br: CR, u: [0.425, 0.416, 0.401, 0.393, 0.387], pc: PC_CRI, w: 15 },
  cm: { br: CR, u: [0.425, 0.416, 0.401, 0.393, 0.387], pc: PC_CRI, w: 11 },
};
/* BIC Graphic Europe direkt (Händlerpreisliste „Distributor“ Österreich ab 01.09.2026, Mail vom 16.12.2026) – vorbereitet, aktiv erst mit Händlerkonto:
   Stückpreis inkl. 1 Farbe auf 1 Position (Siebdruck), jede weitere Farbe und/oder Position + Aufpreis je Stück, keine Druckvorkosten laut Preisliste,
   3 % Webrabatt bei Online-Erfassung (auf Stück- und Druckpreis), Versand je Auftrag: < 110 € 13,80 €, 110–1.100 € 20,60 €, darüber frei; Lieferung direkt an Kunden möglich.
   Neukunden: die ersten 3 Aufträge Vorauskasse (Kreditkarte oder Überweisung), danach Rechnung. */
const BIC_DIRECT = true;   // Simon 17.12.2026: BIC-Händlerkonto (Webzugang) aktiv – J26/J23 rechnen mit BIC-Einkauf
const BIC_WEB = 0.97, BIC_T = [300, 600, 1200, 3000, 5100], BIC_EX = [0.088, 0.0825, 0.0825, 0.0825, 0.066];
const BIC = { j26: { u: [1.1443, 0.9988, 0.948, 0.9029, 0.8583], code: "2320-01" }, j23: { u: [0.9517, 0.8747, 0.8182, 0.7731, 0.7461], code: "2340-01" } };
/* Versand je Auftrag laut BIC-Händlerliste (Österreich). Ausland (Simon 17.12.2026): keine Angabe von BIC → vorsichtig, nie frei – von BIC bestätigen lassen.
   Prüfbefund 18.12.2026: Auslandspreise waren gleich wie in Österreich (zwischen 110 und 1.100 € kostet auch AT 20,60 €) → Ausland = österreichische Stufe
   + BIC_ABROAD Auslandszuschlag (höhere Stufe der Händlerliste, bis BIC einen eigenen Auslandstarif nennt); gilt für alle BIC-Produkte inkl. J26/J23 */
const BIC_ABROAD = 20.6;
const abroadCc = cc => !!cc && String(cc).toUpperCase() !== "AT";
const bicShip = (v, cc) => (v < 110 ? 13.8 : v < 1100 ? 20.6 : 0) + (abroadCc(cc) ? BIC_ABROAD : 0);
const viaBic = calc => BIC_DIRECT && !!BIC[calc];
// Gehäusefarben: Name im Shop, Farbwert, Schreibweise beim Lieferanten
const COLORS = {
  weiss: ["Weiß", "#FFFFFF", "Weiss"], gelb: ["Gelb", "#FFE500", "Gelb"], orange: ["Orange", "#F8931F", "Orange"], rot: ["Rot", "#E2231A", "Rot"],
  violett: ["Violett", "#662E91", "Violett"], hellblau: ["Hellblau", "#90C6F4", "Hellblau"], blau: ["Blau", "#0047BB", "Blau"], dunkelblau: ["Dunkelblau", "#0B1F5C", "Dunkelblau"],
  hellgruen: ["Hellgrün", "#5BC236", "Hellgrün"], gruen: ["Grün", "#009A44", "Grün"], grau: ["Grau", "#9EA0A3", "Grau"], schwarz: ["Schwarz", "#111111", "Schwarz"],
};
// dims = Breite × Höhe × Tiefe (mm), area = Druckfläche je Seite (Breite × Höhe, mm, quer zum stehenden Feuerzeug), days = voraussichtliche Lieferzeit in Werktagen ab Bestellung
const MODELS = {
  "feuerzeug-bic-j26": { calc: "j26", brand: "bic", art: "001928", title: "BIC J26 Maxi Feuerzeug mit Logo", short: "BIC J26 Maxi", dims: [25, 82, 15], area: [50, 20], markup: 18, days: 17, lead: "2–3 Wochen",
    colors: ["weiss", "gelb", "orange", "rot", "hellblau", "dunkelblau", "hellgruen", "schwarz"], def: "rot", tiers: [600, 1000, 2000, 5000], qty: [600, 10000, 200],
    feats: [["Zündung", "Reibrad"], ["Sicherheit", "Kindersicherung"], ["Brenndauer", "bis zu 3.000 Zündungen"]],
    desc: "Der Klassiker: BIC J26 Maxi mit deinem Logo – ab 600 Stück.",
    about: "Der Klassiker unter den Werbefeuerzeugen: das BIC J26 Maxi mit deinem Logo. Zuverlässiges Reibrad, Kindersicherung und bis zu 3.000 Zündungen – ein Werbeartikel, der monatelang in Hosentaschen, Autos und auf Tischen mit deiner Marke unterwegs ist." },
  "feuerzeug-bic-j23": { calc: "j23", brand: "bic", art: "000216", title: "BIC J23 Slim Feuerzeug mit Logo", short: "BIC J23 Slim", dims: [22, 76, 11], area: [50, 16], markup: 18, days: 17, lead: "2–3 Wochen",
    colors: ["weiss", "gelb", "orange", "rot", "hellblau", "blau", "dunkelblau", "hellgruen", "gruen", "schwarz"], def: "blau", tiers: [600, 1000, 2000, 5000], qty: [600, 10000, 200],
    feats: [["Zündung", "Reibrad"], ["Sicherheit", "Kindersicherung"]],
    desc: "Das schlanke BIC J23 Slim mit deinem Logo – ab 600 Stück.",
    about: "Das schlanke BIC J23 Slim mit deinem Logo: handlich, leicht und mit Reibrad und Kindersicherung – ideal als Give-away für Events, Gastronomie und Kundengeschenke." },
  "feuerzeug-cricket": { calc: "co", brand: "cricket", art: "000895", title: "Cricket Original Feuerzeug mit Logo", short: "Cricket Original", dims: [22, 78, 10], area: [57, 13], markup: 30, days: 22, lead: "3–4 Wochen",
    colors: ["weiss", "gelb", "orange", "rot", "violett", "blau", "dunkelblau", "hellgruen", "gruen", "grau", "schwarz"], def: "rot", tiers: [500, 1000, 2500, 5000], qty: [500, 20000, 100],
    feats: [["Zündung", "Reibrad"], ["Nachfüllbar", "ja"], ["Norm", "ISO 9994"], ["Herkunft", "hergestellt in den Niederlanden"]],
    desc: "Das Cricket Original mit deinem Logo – nachfüllbar, ab 500 Stück.",
    about: "Das Cricket Original mit deinem Logo: das flache Kult-Feuerzeug mit Reibrad, nachfüllbar, geprüft nach ISO 9994 und hergestellt in den Niederlanden. Große, quer liegende Druckfläche – dein Logo ist bei jeder Benutzung im Blick." },
  "feuerzeug-cricket-mini": { calc: "cm", brand: "cricket", art: "000552", title: "Cricket Mini Feuerzeug mit Logo", short: "Cricket Mini", dims: [22, 58, 10], area: [40, 13], markup: 30, days: 22, lead: "3–4 Wochen",
    colors: ["weiss", "gelb", "orange", "rot", "violett", "blau", "dunkelblau", "gruen", "schwarz"], def: "gelb", tiers: [500, 1000, 2500, 5000], qty: [500, 20000, 100],
    feats: [["Zündung", "Reibrad"]],
    desc: "Das kleine Cricket Mini mit deinem Logo – ab 500 Stück.",
    about: "Das Cricket Mini mit deinem Logo: die kompakte Variante des Cricket-Feuerzeugs mit Reibrad – passt in jede Tasche und ist ein günstiges Give-away für Messen, Vereine und Gastronomie." },
};
// ── Bestickte Flexfit-Caps über Printful (Simon 07.12.2026) ──
// Einkauf laut Printful-Kostenschätzung (07.12.2026, EUR netto, Versand nach AT): Stückpreis inkl. Stick vorne, Versand 4,49 € + 1,25 € je weiteres Stück,
// Digitalisierung des Logos einmalig 5,75 € je Bestellung, 3D-Stick +1,30 €/Stk., jede weitere Stickposition (hinten, Seite) +2,60 €/Stk.
// (per Printful-Kostenschätzung geprüft am 07.12.2026: Front groß kostet gleich viel wie Front normal). Aufschlag nach Menge (CAP_MARKUP).
const CAP_SHIP = { first: 4.49, add: 1.25 }, CAP_DIGI = 5.75, CAP_PUFF = 1.30, CAP_EXTRA = 2.60;
// Printful-Garnfarben (Flach- und 3D-Stick): Hex → Name/Nummer; Standardstick max. 6 Farben je Motiv
const THREADS = [["#FFFFFF", "Weiß", "1801"], ["#000000", "Schwarz", "1800"], ["#96A1A8", "Grau", "1718"], ["#333366", "Navy", "1966"], ["#3399FF", "Aqua/Türkis", "1695"], ["#6B5294", "Lila", "1832"], ["#660000", "Weinrot", "1784"],
  ["#CC3333", "Rot", "1839"], ["#CC3366", "Flamingo", "1910"], ["#E25C27", "Orange", "1987"], ["#FFCC00", "Gold", "1951"], ["#A67843", "Altgold", "1672"], ["#7BA35A", "Kiwigrün", "1848"], ["#01784E", "Kellygrün", "1751"], ["#005397", "Royalblau", "1842"]];
// Stickregeln laut Printful-Hilfe „How should I prepare my design for embroidery?“ (abgerufen 07.12.2026)
const STICK_RULES = { maxColors: 6, minText: 6.35, minLine: 1.27, minGap: 6.35, puffLine: [5, 12.7], puffGap: 1.27, dropBelow: 2.54 };
// Zusatz-Stickpositionen (nicht beim Trucker): Fläche je Position laut Printful-Druckvorlage (600 × 300 px @ 300 dpi = 5 × 2,5 cm)
const CAP_EXTRA_POS = [["hinten", "cap_back", "Hinten", "hinten"], ["links", "cap_left", "Seite links", "links"], ["rechts", "cap_right", "Seite rechts", "rechts"]];
// Stickflächen auf den Printful-Mockup-Vorlagen (v2 mockup-templates, 3000 × 3000 px → Anteil): [links, oben, Breite, Höhe] je Ansicht – pixelgenau wie bei Printful
const CAP_TPL = {"flexfit-6277": {"vorne": [0.21167, 0.34233, 0.57633, 0.19533], "hinten": [0.39333, 0.66033, 0.219, 0.10967], "links": [0.555, 0.59933, 0.20233, 0.10167], "rechts": [0.30667, 0.59767, 0.20167, 0.10133]}, "flexfit-trucker-6606": {"vorne": [0.22367, 0.39033, 0.55233, 0.18667]}, "flexfit-snapback-6089m": {"vorne": [0.215, 0.39, 0.572, 0.231], "hinten": [0.419, 0.39667, 0.16133, 0.08067], "links": [0.50633, 0.581, 0.16433, 0.082], "rechts": [0.35333, 0.58367, 0.159, 0.07933]}, "flexfit-dadcap-6245cm": {"vorne": [0.19933, 0.28333, 0.60133, 0.21867], "hinten": [0.386, 0.44367, 0.22767, 0.11367], "links": [0.53733, 0.576, 0.177, 0.08833], "rechts": [0.28533, 0.553, 0.177, 0.08833]}};
const CAP_EXTRA_AREA = [50.8, 25.4], CAP_EXTRA_PX = [600, 300];   // Printful-Stickflächen exakt (px bei 300 dpi → mm), damit die Logo-PDF-Seite 1:1 der Printful-Druckvorlage entspricht
const CAP_MARKUP = [[1, 30], [10, 30], [25, 25], [50, 20], [100, 18]];
// Farben je Modell: slug → [Name, Farbe, Zweitfarbe, {Größe: Printful-Varianten-ID}, Printful-Farbname]
const CAPCOLS = {"flexfit-6277": {"schwarz": ["Schwarz", "#1b1b1b", "", {"L/XL": 5277, "S/M": 5276}, "Black"], "dunkelgrau": ["Dunkelgrau", "#554e46", "", {"L/XL": 5281, "S/M": 5280}, "Dark Grey"], "dunkelnavy": ["Dunkles Navy", "#171822", "", {"L/XL": 5279, "S/M": 5278}, "Dark Navy"], "grau": ["Grau", "#717171", "", {"L/XL": 5283, "S/M": 5282}, "Grey"], "khaki": ["Khaki", "#bdaa97", "", {"L/XL": 5293, "S/M": 5292}, "Khaki"], "multicam-schwarz": ["Multicam Schwarz", "#131211", "#58534a", {"L/XL": 15898, "S/M": 15897}, "Multicam Black"], "multicam-gruen": ["Multicam Grün", "#585c30", "#c3b3a2", {"L/XL": 15900, "S/M": 15899}, "Multicam Green"], "oliv": ["Oliv", "#483d20", "", {"L/XL": 15902, "S/M": 15901}, "Olive"], "rot": ["Rot", "#bf0a1b", "", {"L/XL": 5289, "S/M": 5288}, "Red"], "royalblau": ["Royalblau", "#0b3466", "", {"L/XL": 5287, "S/M": 5286}, "Royal Blue"], "weiss": ["Weiß", "#ffffff", "", {"L/XL": 5275, "S/M": 5274}, "White"]}, "flexfit-trucker-6606": {"schwarz": ["Schwarz", "#181818", "", {"one": 8747}, "Black"], "schwarz-weiss": ["Schwarz/Weiß", "#181818", "#FFFFFF", {"one": 8748}, "Black/White"], "braun-khaki": ["Braun/Khaki", "#4e3c32", "#b3a58e", {"one": 8749}, "Brown/Khaki"], "karamell": ["Karamell", "#97622e", "", {"one": 20394}, "Caramel"], "anthrazit-schwarz": ["Anthrazit/Schwarz", "#3f3c38", "#101010", {"one": 16709}, "Charcoal/Black"], "cranberry": ["Cranberry", "#7e293b", "", {"one": 20395}, "Cranberry"], "dunkelgrau-meliert": ["Dunkelgrau meliert", "#434344", "", {"one": 20391}, "Dark Heather Gray"], "tannengruen": ["Tannengrün", "#385e3d", "", {"one": 20393}, "Evergreen"], "grau-meliert-weiss": ["Grau meliert/Weiß", "#a4a3a3", "#FFFFFF", {"one": 22454}, "Heather Grey/White"], "grau-meliert-schwarz": ["Grau meliert/Schwarz", "#a4a3a3", "#101010", {"one": 16710}, "Heather/Black"], "khaki": ["Khaki", "#b3a58e", "", {"one": 8752}, "Khaki"], "moos-khaki": ["Moosgrün/Khaki", "#fcd18a", "#554d18", {"one": 8750}, "Moss/Khaki"], "navy": ["Navy", "#24303b", "", {"one": 8751}, "Navy"], "navy-weiss": ["Navy/Weiß", "#24303b", "#FFFFFF", {"one": 8755}, "Navy/White"], "rot": ["Rot", "#c6172f", "", {"one": 8754}, "Red"], "silber": ["Silber", "#a4a4a3", "", {"one": 20392}, "Silver"], "weiss": ["Weiß", "#FFFFFF", "", {"one": 8746}, "White"]}, "flexfit-snapback-6089m": {"schwarz": ["Schwarz", "#2a2a2a", "", {"one": 4792}, "Black"], "schwarz-rot": ["Schwarz/Rot", "#2a2a2a", "#dd0b2e", {"one": 4794}, "Black/ Red"], "schwarz-silber": ["Schwarz/Silber", "#2a2a2a", "#9f9da5", {"one": 4795}, "Black/ Silver"], "schwarz-petrol": ["Schwarz/Petrol", "#2a2a2a", "#12A7C7", {"one": 4796}, "Black/ Teal"], "dunkelgrau": ["Dunkelgrau", "#666061", "", {"one": 4797}, "Dark Grey"], "dunkelnavy": ["Dunkles Navy", "#15293a", "", {"one": 4798}, "Dark Navy"], "camo-gruen": ["Camouflage Grün", "#4d573e", "#9e7853", {"one": 7835}, "Green Camo"], "grau-meliert": ["Grau meliert", "#A8A59E", "", {"one": 7836}, "Heather Grey"], "grau-meliert-schwarz": ["Grau meliert/Schwarz", "#A8A59E", "#2a2a2a", {"one": 7837}, "Heather/Black"], "bordeaux": ["Bordeaux", "#651929", "", {"one": 4799}, "Maroon"], "natur-schwarz": ["Natur/Schwarz", "#f5eee1", "#2a2a2a", {"one": 4801}, "Natural/ Black"], "navy": ["Navy", "#303044", "", {"one": 4802}, "Navy"], "royalblau": ["Royalblau", "#10337a", "", {"one": 4807}, "Royal Blue"], "silber": ["Silber", "#9f9da5", "", {"one": 4808}, "Silver"], "fichtengruen": ["Fichtengrün", "#183e41", "", {"one": 4809}, "Spruce"], "weiss": ["Weiß", "#ffffff", "#ffffff", {"one": 22453}, "White"]}, "flexfit-dadcap-6245cm": {"schwarz": ["Schwarz", "#181717", "", {"one": 7854}, "Black"], "hellblau": ["Hellblau", "#b5cbda", "", {"one": 7856}, "Light Blue"], "navy": ["Navy", "#182031", "", {"one": 7857}, "Navy"], "rosa": ["Rosa", "#fab2ba", "", {"one": 7858}, "Pink"], "stein": ["Stein", "#d6bdad", "", {"one": 7859}, "Stone"], "weiss": ["Weiß", "#ffffff", "", {"one": 7853}, "White"], "cranberry": ["Cranberry", "#a3001b", "", {"one": 12735}, "Cranberry"], "dunkelgrau": ["Dunkelgrau", "#39353a", "", {"one": 12736}, "Dark Grey"]}};
const CAPS = {
  "flexfit-6277": { pf: 140, unit: 15.25, title: "Flexfit Cap", short: "Flexfit 6277", model: "Flexfit 6277 Wooly Combed", def: "schwarz", cy: 0.37, mw: 0.40, front: [149.9, 50.8], px: [1770, 600], extra: true, views: { hinten: [0.5, 0.64, 0.21], links: [0.61, 0.52, 0.2], rechts: [0.39, 0.52, 0.2] },
    sizes: [["S/M", "S/M (ca. 55–58 cm)"], ["L/XL", "L/XL (ca. 58–61 cm)"]],
    feats: [["Marke / Modell", "Flexfit 6277 (Original Flexfit „Wooly Combed“)"], ["Passform", "Flexfit-Stretchband, geschlossene Rückseite – 2 Größen (S/M, L/XL)"], ["Form", "strukturiert, 6 Panels, Mid-Profile, gebogener Schirm"], ["Material", "63 % Polyester, 34 % Baumwolle, 3 % Elasthan"]],
    desc: "Das Original-Flexfit mit Stretchband und deinem Logo bestickt – schon ab 1 Stück.",
    about: "Das Flexfit 6277 ist das Original unter den Stretch-Caps: geschlossene Rückseite, elastisches Flexfit-Band, strukturierte Front und leicht gebogener Schirm. Wir besticken es mit deinem Logo vorne – sauber, langlebig und waschbar. Ideal für Firmen, Vereine, Teams und Merchandise." },
  "flexfit-trucker-6606": { pf: 252, unit: 15.75, title: "Flexfit Trucker Cap", short: "Trucker Cap 6606", model: "YP Classics by Flexfit 6606 Retro Trucker", def: "schwarz-weiss", cy: 0.38, mw: 0.40, front: [149.9, 50.8], px: [1770, 600], extra: false, views: {},
    feats: [["Marke / Modell", "YP Classics by Flexfit 6606 Retro Trucker"], ["Passform", "verstellbarer Snapback-Verschluss, Einheitsgröße"], ["Form", "6 Panels, Mid-Profile, Netzrücken (atmungsaktiv), gebogener Schirm"], ["Material", "Front Baumwolle/Polyester, Rückseite Polyester-Mesh"]],
    desc: "Das Retro Trucker Cap von Flexfit mit Netzrücken – mit deinem Logo bestickt, ab 1 Stück.",
    about: "Das Retro Trucker Cap 6606 aus der YP-Classics-Linie von Flexfit: feste Front für dein besticktes Logo, luftiger Netzrücken und verstellbarer Snapback-Verschluss. In vielen Farben und zweifarbigen Kombinationen – der Klassiker für Events, Werbung und Team-Merch." },
  "flexfit-snapback-6089m": { pf: 99, unit: 15.95, title: "Flexfit Snapback Cap", short: "Snapback 6089M", model: "YP Classics by Flexfit 6089M Premium Snapback", def: "schwarz", cy: 0.43, mw: 0.42, front: [160, 64.8], px: [1890, 765], extra: true, views: { hinten: [0.5, 0.45, 0.2], links: [0.6, 0.47, 0.2], rechts: [0.4, 0.47, 0.2] },
    feats: [["Marke / Modell", "YP Classics by Flexfit 6089M Premium Snapback"], ["Passform", "Snapback-Druckknopfverschluss, Einheitsgröße"], ["Form", "strukturiert, 6 Panels, High-Profile, flacher Schirm"], ["Material", "80 % Acryl, 20 % Wolle (Camouflage: 60 % Baumwolle, 40 % Polyester)"]],
    desc: "Das Premium-Snapback von Flexfit mit flachem Schirm – mit deinem Logo bestickt, ab 1 Stück.",
    about: "Das Premium Snapback 6089M von Flexfit (YP Classics) mit hoher, strukturierter Front und flachem Schirm – der Streetwear-Klassiker. Dein Logo wird vorne gestickt; der Druckknopf-Verschluss passt fast jedem Kopf." },
  "flexfit-dadcap-6245cm": { pf: 206, unit: 13.76, title: "Flexfit Dad Cap", short: "Dad Cap 6245CM", model: "YP Classics by Flexfit 6245CM Classic Dad Cap", def: "schwarz", cy: 0.33, mw: 0.38, front: [139.7, 50.8], px: [1650, 600], extra: true,
    dtf: { unit: 14.27, area: [127, 50.8], px: [1500, 600], r: [0.22667, 0.284, 0.54567, 0.21833] },   /* Printful front_dtf_hat: 14,27 €/Stk. inkl. Druck, ohne Digitalisierung, Printfile 1500 × 600 px; nicht mit Zusatzstick kombinierbar */ views: { hinten: [0.5, 0.42, 0.2], links: [0.58, 0.53, 0.2], rechts: [0.42, 0.53, 0.2] },
    feats: [["Marke / Modell", "YP Classics by Flexfit 6245CM Classic Dad Cap"], ["Passform", "verstellbarer Riemen mit Metallschnalle, Einheitsgröße"], ["Form", "unstrukturiert, 6 Panels, Low-Profile, gebogener Schirm"], ["Material", "100 % Baumwoll-Chino-Twill"]],
    desc: "Die lässige Dad Cap von Flexfit aus Baumwolle – mit deinem Logo bestickt, ab 1 Stück.",
    about: "Die Classic Dad Cap 6245CM von Flexfit (YP Classics): weich, unstrukturiert und flach geschnitten aus Baumwoll-Twill, mit verstellbarem Riemen und Metallschnalle. Dein Logo wird vorne gestickt – dezent und hochwertig." },
};
const CAPS_OFF = ["flexfit-dadcap-6245cm"];   // Simon 07.12.2026: Dad Cap aus dem Sortiment (sportliche 6277 bleibt); Adresse leitet auf Caps/Accessoires um
Object.keys(CAPS).filter(k => CAPS_OFF.indexOf(k) < 0).forEach(k => { const C = CAPS[k]; C.area = C.front.slice(); C.mw = Math.round(C.mw * C.front[0] / 110 * 1000) / 1000;   // Frontfläche = Printful „Front groß“ (gleicher Preis)
  MODELS[k] = Object.assign({ family: "cap", calc: "cap", brand: "flexfit", brandName: "Flexfit", supplier: "Printful", group: "clothing-textile", icon: "🧢", art: String(C.pf),
  dims: null, markup: 30, days: 10, lead: "ca. 2 Wochen", colors: Object.keys(CAPCOLS[k]), tiers: [1, 5, 10, 25, 50, 100], qty: [1, 500, 1] }, C); });
// BIC direkt: ab 300 Stück (Preisstufen der Händlerliste), Lieferzeit laut BIC ca. 2–4 Wochen, Lieferant intern „BIC Graphic“
if (BIC_DIRECT) Object.keys(MODELS).forEach(k => { const M = MODELS[k]; if (!viaBic(M.calc)) return;
  Object.assign(M, { supplier: "BIC Graphic", art: BIC[M.calc].code, tiers: [300, 600, 1200, 3000, 5000], qty: [300, 10000, 100], lead: "2–4 Wochen", days: 22 });
  if (M.desc) M.desc = M.desc.replace("ab 600 Stück", "ab 300 Stück"); });
const KEYS = Object.keys(MODELS);
const isCap = k => !!(MODELS[k] && MODELS[k].family === "cap");
const supplierOf = k => (MODELS[k] && MODELS[k].supplier) || SUPPLIER;
const brandName = k => { const M = MODELS[k]; return !M ? "" : M.brandName || (M.brand === "bic" ? "BIC" : "Cricket"); };
const colorName = (k, c) => isCap(k) ? ((CAPCOLS[k] || {})[c] || [c])[0] : FAM[k] ? ((FAM[k].colors.find(x => x.slug === c) || {}).name || c) : BICAPI[k] ? ((BICAPI[k].colors.find(x => x.slug === c) || {}).name || c) : (COLORS[c] || [c])[0];
const colorHex = (k, c) => FAM[k] ? ((FAM[k].colors.find(x => x.slug === c) || {}).hex || "#CCCCCC") : BICAPI[k] ? ((BICAPI[k].colors.find(x => x.slug === c) || {}).hex || "#CCCCCC") : (COLORS[c] || [c, "#CCCCCC"])[1];
const markupFor = (k, q) => { const M = MODELS[k]; if (!isCap(k)) return M ? M.markup : 0; let m = CAP_MARKUP[0][1]; CAP_MARKUP.forEach(r => { if (+q >= r[0]) m = r[1]; }); return m; };
const isOwn = k => Object.prototype.hasOwnProperty.call(MODELS, String(k || ""));
const r2 = n => Math.round((+n || 0) * 100) / 100;
const mmTxt = a => Math.round(a[0]) + " × " + Math.round(a[1]) + " mm";
const de = n => String(Math.round(+n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");   // 1.000 (Tausenderpunkt, unabhängig von der ICU-Version)

/* ── Printful-Abgleich der Caps (Simon 18.12.2026: „wie die Print.com-Preise automatisch abgleichen“) ──
   Täglich über die nur lesenden Katalog-Endpunkte (v2 catalog-products/{id}/prices + /availability, print-shop.js pfCapSync), gespeichert in Meta „print_pf_caps“.
   Einkauf = Wert im Code (Printful-Kostenschätzung 07.12.2026) × aktueller Katalogpreis / Katalogpreis beim ersten Abgleich („base“) – so bleibt die geprüfte
   Kostenbasis (inkl. Stick vorne groß) erhalten und jede Preisänderung bei Printful wirkt anteilig. Ohne Abgleich, bei Ausfall oder unplausiblen Werten
   (Faktor außerhalb 0,5–2) gilt der Wert im Code. Digitalisierung und Versand bleiben feste Werte aus der Kostenschätzung.
   Nicht lieferbare Varianten (Farbe/Größe) werden nicht angeboten: Farbe ohne lieferbare Größe fällt aus der Auswahl, einzelne Größe → Hinweis beim Preis. */
const CAP0 = {}; Object.keys(CAPS).forEach(k => { CAP0[k] = { unit: CAPS[k].unit, dtf: CAPS[k].dtf ? CAPS[k].dtf.unit : null }; });
const CAPX0 = { puff: CAP_PUFF, extra: CAP_EXTRA }, CAPX = Object.assign({}, CAPX0);
let PF_OFF = new Set(), PFSYNC = null;
const capActive = () => Object.keys(CAPS).filter(k => CAPS_OFF.indexOf(k) < 0);
const pfNum = v => { const n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; };
const pfPrice = o => o ? (pfNum(o.discounted_price) || pfNum(o.price) || pfNum(o.additional_price)) : 0;
// Katalogpreise eines Modells aus der v2-Antwort (tolerant gelesen): emb = teuerste genutzte Variante mit Stick, dtf = Variante mit Druck,
// extra = Zusatz-Stickposition (hinten/seitlich), puff = 3D-Stick-Option – jeweils 0, wenn nicht gefunden
function pfParsePrices(key, res) {
  const d = (res && (res.data || res.result)) || res || {}, C = CAPCOLS[key] || {}, used = new Set();
  Object.keys(C).forEach(c => Object.values(C[c][3] || {}).forEach(id => used.add(+id)));
  let emb = 0, dtf = 0; (Array.isArray(d.variants) ? d.variants : []).forEach(v => { if (!used.has(+(v.id || v.catalog_variant_id))) return;
    (v.techniques || []).forEach(t => { const k = String(t.technique_key || t.key || ""), p = pfPrice(t); if (/embroider/i.test(k)) emb = Math.max(emb, p); else if (/dtf|film/i.test(k)) dtf = Math.max(dtf, p); }); });
  const pl = (d.product && Array.isArray(d.product.placements) ? d.product.placements : Array.isArray(d.placements) ? d.placements : []);
  const ex = pl.filter(p => /^embroidery_(back|left|right)$/.test(String(p.id || p.placement || ""))).map(pfPrice).filter(Boolean);
  let puff = 0; const walk = (o, dep) => { if (!o || typeof o !== "object" || dep > 6) return; if (Array.isArray(o)) return o.forEach(x => walk(x, dep + 1));
    if (/3d|puff/i.test(String(o.name || o.id || o.key || ""))) { const p = pfNum(o.additional_price) || pfNum(Array.isArray(o.price) ? o.price[0] : o.price) || pfNum(o.discounted_price); if (p) puff = Math.max(puff, p); }
    Object.keys(o).forEach(k => { if (o[k] && typeof o[k] === "object") walk(o[k], dep + 1); }); };
  walk(pl.filter(p => /^embroidery_front/.test(String(p.id || ""))), 0);
  return { emb: Math.round(emb * 100) / 100, dtf: Math.round(dtf * 100) / 100, extra: ex.length ? Math.round(Math.max.apply(null, ex) * 100) / 100 : 0, puff: Math.round(puff * 100) / 100 };
}
// nicht lieferbare Varianten-IDs aus der v2-Verfügbarkeit: lieferbar, wenn eine Region Europa/weltweit „in stock“ (o. ä.) meldet; ohne Angabe = lieferbar
function pfParseAvail(res) {
  const d = (res && (res.data || res.result)) || res, off = [], seen = [];
  (Array.isArray(d) ? d : []).forEach(it => { const id = +(it.catalog_variant_id || it.variant_id || it.id); if (!id) return; seen.push(id);
    const reg = []; const walk = (o, dep) => { if (!o || typeof o !== "object" || dep > 6) return; if (Array.isArray(o)) return o.forEach(x => walk(x, dep + 1));
      if (typeof o.availability === "string") reg.push([String(o.name || o.region || ""), o.availability]); Object.keys(o).forEach(k => { if (o[k] && typeof o[k] === "object") walk(o[k], dep + 1); }); };
    walk(it, 0); if (!reg.length) return;
    const eu = reg.filter(r => /europe|^eu$|^eu_|worldwide/i.test(r[0])), use = eu.length ? eu : reg;
    if (!use.some(r => /in[ _-]?stock|stocked|available/i.test(r[1]) && !/out[ _-]?of|discontinued|not[ _-]?fulfil|unavailable/i.test(r[1]))) off.push(id); });
  return { off, seen };
}
// gespeicherten Abgleich anwenden (Start + nach jedem Abgleich); m = Meta „print_pf_caps“ oder null (= Werte im Code)
function pfSet(m) {
  PFSYNC = m && m.models ? m : null; const off = new Set((PFSYNC && PFSYNC.off) || []); PF_OFF = new Set();
  const rat = (cur, base) => { const f = cur > 0 && base > 0 ? cur / base : 1; return f >= 0.5 && f <= 2 ? f : 1; };
  const ex = PFSYNC && PFSYNC.models, b = (PFSYNC && PFSYNC.base) || {};
  const exF = [], puF = []; capActive().forEach(k => { const c = ex && ex[k], bb = b[k]; if (c && bb) { if (c.extra && bb.extra) exF.push(rat(c.extra, bb.extra)); if (c.puff && bb.puff) puF.push(rat(c.puff, bb.puff)); } });
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 1;
  CAPX.extra = r2(CAPX0.extra * avg(exF)); CAPX.puff = r2(CAPX0.puff * avg(puF));
  Object.keys(CAPS).forEach(k => { const M = MODELS[k] || CAPS[k], c = ex && ex[k], bb = b[k] || {};
    M.unit = r2(CAP0[k].unit * (c ? rat(c.emb, bb.emb) : 1)); if (M.dtf && CAP0[k].dtf) M.dtf.unit = r2(CAP0[k].dtf * (c ? rat(c.dtf, bb.dtf) : 1));
    if (!MODELS[k]) return; if (!M.colors0) { M.colors0 = M.colors.slice(); M.def0 = M.def; }
    const C = CAPCOLS[k], ok = [];
    M.colors0.forEach(col => { const vs = C[col][3] || {}, szs = Object.keys(vs), bad = szs.filter(z => off.has(+vs[z])); bad.forEach(z => PF_OFF.add(k + "|" + col + "|" + z)); if (bad.length < szs.length || !szs.length) ok.push(col); });
    M.colors = ok.length ? ok : M.colors0.slice();   // alles aus: Auswahl bleibt, der Preis meldet „nicht lieferbar“
    M.def = M.colors.indexOf(M.def0) > -1 ? M.def0 : M.colors[0]; });
  return PFSYNC;
}
// Hinweis, wenn die gewählte Farbe/Größe gerade nicht lieferbar ist (sonst "")
function capAvailErr(key, sel) {
  if (!isCap(key) || !PF_OFF.size) return ""; const M = MODELS[key], C = CAPCOLS[key], col = sel && C[sel.color] ? sel.color : M.def, vs = C[col][3] || {};
  const sz = M.sizes ? String((sel && sel.groesse) || M.sizes[1][0]).toUpperCase().replace("-", "/") : Object.keys(vs)[0];
  return PF_OFF.has(key + "|" + col + "|" + sz) || (M.colors.indexOf(col) < 0 && Object.keys(vs).every(z => PF_OFF.has(key + "|" + col + "|" + z))) ? "Diese Farbe" + (M.sizes ? "/Größe" : "") + " ist gerade nicht lieferbar – bitte eine andere wählen" : "";
}
const pfState = () => ({ sync: PFSYNC, unit: Object.fromEntries(capActive().map(k => [k, { unit: MODELS[k].unit, dtf: MODELS[k].dtf ? MODELS[k].dtf.unit : null, colors: MODELS[k].colors.length }])), extra: CAPX.extra, puff: CAPX.puff, off: Array.from(PF_OFF) });

// Einkauf netto (Lieferant) für Menge q, c Druckfarben, sides Druckpositionen (1 = Vorderseite, 2 = Vorder- und Rückseite)
// gewählte Zusatz-Stickpositionen einer Cap (Auswahl hinten/links/rechts = „ja“)
const isDtf = (key, sel) => !!(MODELS[key] && MODELS[key].dtf && sel && sel.stick === "druck");
function capExtras(key, sel) { const M = MODELS[key]; if (!M || !M.extra || !sel || isDtf(key, sel)) return []; return CAP_EXTRA_POS.filter(x => sel[x[0]] === "ja"); }
// vorhandene Ansichten je Farbe (Fotos von Printful: hinten, links, rechts, flach liegend)
const CAP_VIEWS = ["hinten", "links", "rechts", "flach"];
function capViews(key) { const o = {}; (MODELS[key].colors || []).forEach(c => { o[c] = CAP_VIEWS.filter(v => hasPhoto(key, c + "-" + v)); }); return o; }
function cost(key, q, c, sides, sel, cc) {
  const M = MODELS[key]; if (!M) throw new Error("kein eigenes Produkt: " + key);
  if (M.family === "bic") return bicCost(key, q, sel, cc);
  if (M.family === "cap") { q = Math.max(1, +q || 1); const dtf = isDtf(key, sel), nx = capExtras(key, sel).length, unit = dtf ? M.dtf.unit : M.unit + (sel && sel.stick === "3d" ? CAPX.puff : 0) + nx * CAPX.extra, goods = unit * q, DIGI = dtf ? 0 : CAP_DIGI, ship = CAP_SHIP.first + CAP_SHIP.add * (q - 1);
    return { tier: q, unit: r2(unit), goods: r2(goods), print: 0, setup: DIGI, ship: r2(ship), product: r2(goods + DIGI), shipping: r2(ship), total: r2(goods + DIGI + ship), raw: goods + DIGI + ship }; }
  const P = PURCHASE[M.calc]; q = +q; c = Math.max(1, Math.min(4, Math.round(+c) || 1)); sides = sides === 2 ? 2 : 1; const c2 = backColors(sel, c);
  if (viaBic(M.calc)) { const B = BIC[M.calc]; let j = 0; BIC_T.forEach((b, k) => { if (q >= b) j = k; });
    const goods = B.u[j] * q * BIC_WEB, print = (c + (sides === 2 ? c2 : 0) - 1) * BIC_EX[j] * q * BIC_WEB, ship = bicShip(goods + print, cc);
    // Simon 16.12.2026: Kundenpreis netto = bisheriger Einkaufspreis bei Gaschnitz (gleiche Kundenpreise wie bisher, Marge = Differenz zum BIC-Einkauf)
    return { tier: BIC_T[j], unit: B.u[j], goods: r2(goods), print: r2(print), setup: 0, ship: r2(ship), product: r2(goods + print), shipping: r2(ship), total: r2(goods + print + ship), raw: goods + print + ship,
      priceBase: gasCost(P, q, c, sides, c2) + (abroadCc(cc) ? BIC_ABROAD : 0) }; }   // Ausland: Auslandszuschlag auch im festen Kundenpreis (Prüfbefund 18.12.2026)
  return Object.assign({}, gasCalc(P, q, c, sides, c2));
}
const gasCost = (P, q, c, sides, c2) => gasCalc(P, q, c, sides, c2).raw;
// Druckfarben der Rückseite (Simon 30.12.2026: vorne z. B. 1, hinten 2) – ohne eigene Auswahl („gleich“, alte Warenkörbe) wie vorne
const backColors = (sel, c) => { const n = Math.round(+(sel && sel.farben2)); return n >= 1 && n <= 4 ? n : c; };
function gasCalc(P, q, c, sides, c2) {   // Einkauf beim Großhändler (Preisrechner Gaschnitz vom 04.12.2026)
  let i = 0; P.br.forEach((b, k) => { if (q >= b) i = k; });
  const goods = P.u[i] * q * ONLINE, back = sides === 2 ? c2 || c : 0, printAll = (P.pc[i][c - 1] + (back ? P.pc[i][back - 1] : 0)) * q, setup = SETUP * (c + back), print = printAll + setup, ship = 15 + q * P.w / 1000 * 0.6;
  return { tier: P.br[i], unit: P.u[i], goods: r2(goods), print: r2(printAll), setup: r2(setup), ship: r2(ship),
    product: r2(goods + print), shipping: r2(ship), total: r2(goods + print + ship), raw: goods + print + ship };
}

// Gehäusefarbe → Werte (Name, Hex, Lieferanten-Schreibweise)
const colorOf = slug => COLORS[slug] ? { slug, name: COLORS[slug][0], hex: COLORS[slug][1], supplier: COLORS[slug][2] } : null;
// Produktfotos (in Blender in echten Maßen gerendert, Simon 04.12.2026): print/eigen/<key>-<farbe|multi>.jpg (+ -600.jpg klein), 3D-Modell print/eigen/<key>.glb
// Draufsicht je Farbe exakt wie die frühere Zeichnung ausgerichtet (Länge = 82 % der Bildbreite, mittig, Kappe rechts) → mockOf passt weiter für die Logo-Vorschau
const fs = require("fs"), path = require("path");
const EIG = path.join(__dirname, "print", "eigen"), FILE = new Map();
function eigFile(name) {
  if (!/^[a-z0-9-]{1,80}\.(jpg|glb)$/.test(name)) return null;
  if (FILE.has(name)) return FILE.get(name);
  let b = null; try { b = fs.readFileSync(path.join(EIG, name)); } catch (e) { b = null; }
  if (FILE.size > 200) FILE.clear(); FILE.set(name, b); return b;
}
const hasPhoto = (key, f) => !!eigFile(key + "-" + (f || "multi") + ".jpg");
// Foto (JPEG) der Farbe f bzw. „multi“, w ≤ 600 → kleine Fassung
function photo(key, f, w) { return (w && w <= 600 && eigFile(key + "-" + f + "-600.jpg")) || eigFile(key + "-" + f + ".jpg"); }
const glb = key => BICAPI[key] ? null : eigFile(key + ".glb");   // BIC aus der API: keine 3D-Ansicht mehr (Fotos von BIC)
const imgUrl = (key, f) => BICAPI[key] && f !== "mass" ? bicImgUrl(key, f) : BICAPI[key] && isBic(key) ? bicImgUrl(key, "mass") : imgUrl0(key, f);
const imgUrl0 = (key, f) => hasPhoto(key, f || "multi") ? "/print/eigen/" + key + ".jpg?f=" + encodeURIComponent(f || "multi") + "&v=2" : "/print/eigen/" + key + ".png?f=" + encodeURIComponent(f || "multi") + (f === "mass" ? "&v=2" : "&v=1");   // mass v=2: BIC-Form korrigiert (alte Fassung war bis 7 Tage zwischengespeichert)

// Internes Produkt-Objekt (gleiche Felder wie parseProduct in print-shop.js) – ohne Lieferantennamen und Einkaufspreise
function capProduct(key, group) {
  const M = MODELS[key], C = CAPCOLS[key], n = M.colors.length;
  const props = [{ slug: "color", title: "Farbe", options: M.colors.map(s => ({ slug: s, name: C[s][0], w: null, h: null, color: C[s][1], color2: C[s][2] || undefined })) }]
    .concat(M.sizes ? [{ slug: "groesse", title: "Größe", options: M.sizes.map(z => ({ slug: z[0].toLowerCase().replace("/", "-"), name: z[1], w: null, h: null })) }] : [])
    .concat([{ slug: "stick", title: M.dtf ? "Veredelung" : "Stickart", options: [{ slug: "flach", name: "Flachstick", w: null, h: null, desc: "Klassischer Stick – bis zu 6 Garnfarben, Linien ab 1,3 mm, Schrift ab ca. 6,5 mm Höhe." }, { slug: "3d", name: "3D-Stick (erhaben)", w: null, h: null, desc: "Erhabener 3D-Stick (Puff) für einen plastischen Look – nur für einfache, kräftige Formen: Linien 5–12,7 mm breit, keine feinen Details." }]
      .concat(M.dtf ? [{ slug: "druck", name: "Druck vollfarbig", w: null, h: null, desc: "Vollfarbiger Druck vorne (bis " + mmTxt(M.dtf.area) + ") – Fotos, Farbverläufe und beliebig viele Farben möglich, ohne Digitalisierung. Nur vorne, nicht mit Zusatzstick hinten/seitlich kombinierbar." }] : []) }])
    .concat(M.extra ? CAP_EXTRA_POS.map(x => ({ slug: x[0], title: "Zusätzlich " + x[2].replace("Seite ", "Seite ").toLowerCase().replace(/^seite/, "seitlich"), options: [{ slug: "nein", name: "Nein", w: null, h: null }, { slug: "ja", name: "Ja – Stick " + (x[0] === "hinten" ? "hinten" : x[2]) + " (bis " + mmTxt(CAP_EXTRA_AREA) + ")", w: null, h: null, desc: x[0] === "hinten" ? "Zweiter Stick hinten mittig über dem Verschluss – z. B. Webadresse, Name oder kleines Logo." : "Kleiner Stick auf der Seite – z. B. Jahreszahl, Initialen oder Symbol." }] })) : []);
  const ex = (M.extra ? ", optional zusätzlich hinten und/oder seitlich (je bis " + mmTxt(CAP_EXTRA_AREA) + ")" : "") + (M.dtf ? "; alternativ vollfarbiger Druck vorne bis " + mmTxt(M.dtf.area) : "");
  const specs = M.feats.map(f => [f[0], f[1], "feat"]).concat([["Stick", "vorne mittig bis " + mmTxt(M.area) + ex, "area"], ["Garnfarben", "bis zu 6 aus 15 Stickgarnen (Weiß, Schwarz, Grau, Navy, Royalblau, Aqua, Lila, Weinrot, Rot, Flamingo, Orange, Gold, Altgold, Kiwigrün, Kellygrün)", "feat"], ["Stickregeln", "Schrift mind. 6,35 mm hoch, Linien mind. 1,3 mm, keine Farbverläufe; 3D-Stick: Linien 5–12,7 mm", "feat"], ["Mindestmenge", "ab 1 Stück", "qty"], ["Lieferzeit", "voraussichtlich ca. " + M.days + " Werktage ab Bestellung", "lead"]]);
  const about = M.about + "\n- Modell: " + M.model + "\n- " + M.feats.slice(1).map(f => f[0] + ": " + f[1]).join("\n- ") + "\n- Stick vorne mittig, Logo bis " + mmTxt(M.area) + ", bis zu 6 Garnfarben (Flachstick oder erhabener 3D-Stick)" + (M.extra ? "\n- auf Wunsch zusätzlich hinten und/oder seitlich bestickt (je bis " + mmTxt(CAP_EXTRA_AREA) + ")" : "") + (M.dtf ? "\n- auch bedruckbar: vollfarbiger Druck vorne bis " + mmTxt(M.dtf.area) + " – ideal für Fotos, Farbverläufe und viele Farben" : "") + "\n- Tipp für den Stick: Schrift mindestens 6,35 mm hoch, Linien mindestens 1,3 mm, Zwischenräume nicht zu eng, keine Farbverläufe oder Schatten – feine Details werden beim Digitalisieren vereinfacht\n- " + n + " Farben\n- schon ab 1 Stück, ohne Einrichtungskosten pro Farbe\n- Lieferung voraussichtlich ca. " + M.days + " Werktage nach der Bestellung\n\nDie Abbildungen dienen zur Visualisierung – Farben können am Bildschirm leicht abweichen. Flexfit® ist eine eingetragene Marke von Yupoong, Inc.";
  return { key, title: M.title, icon: M.icon, desc: M.desc, group, kind: "promo", generic: false, designer: false, safe: 0, sku: "fs-" + key, own: true, ownMarkup: M.markup, ownDays: M.days, cap: true, added: "2026-12-07",
    bleed: 0, dpi: 300, specs, props, tiers: M.tiers.slice(), qty: [{ pm: null, summary: M.tiers.slice(), ranges: [{ min: M.qty[0], max: M.qty[1], step: M.qty[2] }] }], urgency: [], fixed: {}, auto: {}, omitAlt: {}, excludes: M.dtf && M.extra ? CAP_EXTRA_POS.map(x => [{ property: "stick", options: ["druck"] }, { property: x[0], options: ["ja"] }]) : [],
    dims: null, dimsArea: false, sizeLabel: "Stick bis " + mmTxt(M.area), custom: null, sizes: null, positions: null, methods: null, maxCopies: M.qty[1], maxDesigns: null, areaProp: null, areas: {}, printArea: M.area.slice(),
    defaults: Object.assign({ color: M.def, stick: "flach" }, M.sizes ? { groesse: M.sizes[1][0].toLowerCase().replace("/", "-") } : {}), white: null, cat: { main: group, sub: "headwear" },
    start: { copies: 10, sel: Object.assign({ color: M.def, stick: "flach" }, M.sizes ? { groesse: M.sizes[1][0].toLowerCase().replace("/", "-") } : {}) },   // Konfigurator startet mit 10 Stück
    img: imgUrl(key, M.def), images: [imgUrl(key, M.def)].concat(capViews(key)[M.def].map(v => imgUrl(key, M.def + "-" + v)), [imgUrl(key, "multi")]), about, summary: M.desc,
    mock: { cx: 0.5, cy: M.cy, w: M.mw, aw: M.area[0], ah: M.area[1] }, glb: null,
    capTpl: { r: CAP_TPL[key] || {}, c: M.colors.filter(c => hasPhoto(key, c + "-tpl-vorne")), rd: M.dtf ? { vorne: M.dtf.r } : undefined }, dtf: M.dtf ? { area: M.dtf.area.slice() } : undefined,
    capViews: capViews(key), capPos: Object.fromEntries(CAP_EXTRA_POS.filter(() => M.extra).map(x => [x[1], { view: x[3], title: x[2], cx: M.views[x[3]][0], cy: M.views[x[3]][1], w: M.views[x[3]][2], aw: CAP_EXTRA_AREA[0], ah: CAP_EXTRA_AREA[1] }])),
    threads: THREADS, stickRules: STICK_RULES };
}
function product(key, group) {
  const M = MODELS[key]; if (!M) return null; if (M.family === "cap") return capProduct(key, M.group || group);
  if (M.family === "bic") return FAM[key] ? famProduct(key, group) : bicProduct(key, group);
  if (BICAPI[key]) return bicLighter(key, group, product0(key, group));
  return product0(key, group);
}
function product0(key, group) {
  const M = MODELS[key];
  const sides ="Logo auf einer Seite – Druckfläche " + mmTxt(M.area), both = "Logo auf beiden Seiten (je " + mmTxt(M.area) + ") – gleiches oder anderes Logo. Soll die Rückseite mehr oder weniger Druckfarben haben, stell das unter „Weitere Optionen“ ein.";
  const props = [
    { slug: "color", title: "Gehäusefarbe", options: M.colors.map(s => ({ slug: s, name: colorName(key, s), w: null, h: null, color: colorHex(key, s) })) },
    { slug: "druck", title: "Druck", options: [{ slug: "vorne", name: "Vorderseite", w: null, h: null, desc: sides }, { slug: "beidseitig", name: "Vorder- und Rückseite", w: null, h: null, desc: both }] },
    { slug: "farben", title: "Druckfarben", options: [1, 2, 3, 4].map(c => ({ slug: String(c), name: c + "-farbig", w: null, h: null,
      desc: c === 1 ? "Eine Druckfarbe, z. B. Weiß, Schwarz oder deine Firmenfarbe als Sonderfarbe (Pantone)." : c + " Druckfarben als Sonderfarben (Pantone) – jede Farbe deines Logos zählt (ohne Farbverläufe/Fotos)." })) },
    { slug: "farben2", title: "Andere Farbanzahl hinten", options: [{ slug: "gleich", name: "Nein", w: null, h: null, desc: "Bei Druck auf Vorder- und Rückseite haben beide Seiten gleich viele Druckfarben." }].concat([1, 2, 3, 4].map(c => ({ slug: String(c), name: "Rückseite " + c + "-farbig", w: null, h: null,
      desc: "Rückseite mit " + c + (c === 1 ? " Druckfarbe" : " Druckfarben") + ", unabhängig von der Vorderseite (nur bei Druck auf Vorder- und Rückseite)." }))) },
  ];
  const specs = [["Maße (B × H × T)", M.dims.join(" × ") + " mm", "dims"], ["Druckfläche", mmTxt(M.area) + " je Seite", "area"]].concat(M.feats.map(f => [f[0], f[1], "feat"]))
    .concat([["Logodruck", "1- bis 4-farbig in Sonderfarben (Pantone), Vorder- und Rückseite auch verschieden", "print"], ["Mindestmenge", de(M.qty[0]) + " Stück, dann in " + M.qty[2] + "er-Schritten", "qty"], ["Lieferzeit", "voraussichtlich ca. " + M.days + " Werktage ab Bestellung", "lead"]]);
  const sib = KEYS.filter(k => k !== key && MODELS[k].brand === M.brand).map(k => MODELS[k])[0];
  const cmp = sib ? "\n- Größenvergleich: " + M.short + " " + M.dims[1] + " × " + M.dims[0] + " × " + M.dims[2] + " mm, " + sib.short + " " + sib.dims[1] + " × " + sib.dims[0] + " × " + sib.dims[2] + " mm (Länge × Breite × Tiefe) – " + (M.dims[1] > sib.dims[1] ? "das größere Modell" : "das kleinere Modell") : "";
  const about = M.about + "\n- Größe " + M.dims[1] + " × " + M.dims[0] + " × " + M.dims[2] + " mm (Länge × Breite × Tiefe) – " + (M.dims[1] >= 80 ? "fast so lang" : M.dims[1] >= 70 ? "etwas kürzer, als" : "rund zwei Drittel so lang, wie") + (M.dims[1] >= 80 ? ", wie" : "") + " eine Bankomatkarte breit ist (85,6 mm)" + cmp + "\n- Maße " + M.dims.join(" × ") + " mm (B × H × T)\n- Druckfläche " + mmTxt(M.area) + " je Seite – Vorderseite oder Vorder- und Rückseite\n- Logodruck 1- bis 4-farbig in Sonderfarben (Pantone)\n- " + M.colors.length + " Gehäusefarben\n- ab " + de(M.qty[0]) + " Stück, in " + M.qty[2] + "er-Schritten bis " + de(M.qty[1]) + " Stück\n- Lieferung voraussichtlich ca. " + M.days + " Werktage nach der Bestellung\n\nDie Abbildungen und die 3D-Ansicht dienen nur zur Visualisierung – Form, Details und Farben können vom Original abweichen.";
  return { key, title: M.title, icon: "🔥", desc: M.desc, group, kind: "promo", generic: false, designer: false, safe: 0, sku: "fs-" + key, own: true, ownMarkup: M.markup, ownDays: M.days,
    bleed: 0, dpi: 300, specs, props, tiers: M.tiers.slice(), qty: [{ pm: null, summary: M.tiers.slice(), ranges: [{ min: M.qty[0], max: M.qty[1], step: M.qty[2] }] }], urgency: [], fixed: {}, auto: {}, omitAlt: {}, excludes: [[{ property: "druck", options: ["vorne"] }, { property: "farben2", options: ["1", "2", "3", "4"] }]],
    dims: null, dimsArea: false, sizeLabel: M.dims.join(" × ") + " mm", custom: null, sizes: null, positions: null, methods: null, maxCopies: M.qty[1], maxDesigns: null, areaProp: null, areas: {}, printArea: M.area.slice(),
    defaults: { color: M.def, druck: "vorne", farben: "1", farben2: "gleich" }, white: null, cat: { main: group, sub: "" },
    start: { copies: M.qty[0], sel: { color: M.def, druck: "vorne", farben: "1", farben2: "gleich" } },   // Prüfbefund 18.12.2026: Start = Mindestmenge (J26/J23 300 statt 600 aus der allgemeinen Startregel)
    img: imgUrl(key, "multi"), images: [imgUrl(key, M.def), imgUrl(key, "multi"), imgUrl(key, "mass")], about, summary: M.desc, mock: mockOf(key), glb: glb(key) ? "/print/eigen/" + key + ".glb?v=1" : null };
}

// ── Produktbilder (eigene Zeichnung, keine Fotos des Lieferanten): Feuerzeug liegend, Gehäuse in der gewählten Farbe, Druckfläche gestrichelt ──
const VW = 1200, VH = 800;
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (h, t, a) => { const x = hexRgb(h), y = hexRgb(t); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * a).toString(16).padStart(2, "0")).join(""); };
const lum = h => { const c = hexRgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; };
// Lage eines Feuerzeugs: Länge (H) waagrecht, Breite (B) senkrecht; Körper links, Metallkappe rechts
function geo(key, len) {
  const M = MODELS[key], L = M.dims[1], D = M.dims[0], s = len / L, hood = (M.brand === "bic" ? 0.2 : key === "feuerzeug-cricket-mini" ? 0.16 : 0.15) * L;   // Kappenhöhe wie im Blender-Modell (Cricket-Kappe ca. 11–12 mm)
  return { M, s, L, D, hood, body: L - hood };
}
function lighter(key, hex, cx, cy, len, uid, area) {
  const g = geo(key, len), s = g.s, W = g.L * s, H = g.D * s, x0 = cx - W / 2, y0 = cy - H / 2, bw = g.body * s, hw = g.hood * s, bic = g.M.brand === "bic";
  const r = bic ? H * 0.22 : H * 0.16, light = lum(hex) > 0.8, dark = lum(hex) < 0.25;
  const top = mix(hex, "#ffffff", light ? 0.0 : 0.28), bot = mix(hex, "#000000", light ? 0.1 : 0.22), edge = light ? "#c9ccd1" : mix(hex, "#000000", 0.35);
  const body = "M" + (x0 + r) + " " + y0 + " H" + (x0 + bw + 4) + " V" + (y0 + H) + " H" + (x0 + r) + " A" + r + " " + r + " 0 0 1 " + x0 + " " + (y0 + H - r) + " V" + (y0 + r) + " A" + r + " " + r + " 0 0 1 " + (x0 + r) + " " + y0 + " Z";
  const hx = x0 + bw, hy = y0 + H * 0.03, hh = H * 0.94, wheelW = hw * 0.34, wheelH = H * 0.42;
  let out = '<defs><linearGradient id="b' + uid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset=".55" stop-color="' + hex + '"/><stop offset="1" stop-color="' + bot + '"/></linearGradient>' +
    '<linearGradient id="m' + uid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef0f3"/><stop offset=".35" stop-color="#ffffff"/><stop offset=".7" stop-color="#c4c9cf"/><stop offset="1" stop-color="#9aa1a9"/></linearGradient>' +
    '<filter id="s' + uid + '" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="' + (H * 0.09).toFixed(1) + '"/></filter></defs>';
  out += '<ellipse cx="' + (cx + 6) + '" cy="' + (y0 + H + H * 0.16) + '" rx="' + (W * 0.47) + '" ry="' + (H * 0.1) + '" fill="#000" opacity=".18" filter="url(#s' + uid + ')"/>';
  // Rad (Reibrad) ragt rechts aus der Kappe, Drücker darunter
  out += '<rect x="' + (hx + hw - wheelW * 0.55) + '" y="' + (y0 + H * 0.1) + '" width="' + wheelW + '" height="' + wheelH + '" rx="' + (wheelW * 0.3) + '" fill="#3a3d42"/>';
  for (let i = 1; i < 6; i++) out += '<line x1="' + (hx + hw - wheelW * 0.55 + wheelW * i / 6) + '" y1="' + (y0 + H * 0.12) + '" x2="' + (hx + hw - wheelW * 0.55 + wheelW * i / 6) + '" y2="' + (y0 + H * 0.1 + wheelH - 2) + '" stroke="#202225" stroke-width="2"/>';
  out += '<rect x="' + hx + '" y="' + hy + '" width="' + hw + '" height="' + hh + '" rx="' + (bic ? H * 0.12 : H * 0.08) + '" fill="url(#m' + uid + ')" stroke="#8d949c" stroke-width="2"/>';
  out += '<rect x="' + (hx + hw * 0.18) + '" y="' + (y0 + H * 0.56) + '" width="' + (hw * 0.62) + '" height="' + (H * 0.3) + '" rx="' + (H * 0.06) + '" fill="' + (bic ? "#2b2d31" : mix(hex, "#000000", 0.45)) + '"/>';
  out += '<path d="' + body + '" fill="url(#b' + uid + ')" stroke="' + edge + '" stroke-width="2"/>';
  out += '<rect x="' + (x0 + r * 0.6) + '" y="' + (y0 + H * 0.1) + '" width="' + (bw - r * 0.6) + '" height="' + (H * 0.1) + '" rx="' + (H * 0.05) + '" fill="#fff" opacity="' + (light ? ".55" : ".22") + '"/>';
  if (area) {
    const aw = g.M.area[0] * s, ah = g.M.area[1] * s, ax = x0 + bw / 2 - aw / 2, ay = cy - ah / 2;
    out += '<rect x="' + ax.toFixed(1) + '" y="' + ay.toFixed(1) + '" width="' + aw.toFixed(1) + '" height="' + ah.toFixed(1) + '" rx="6" fill="none" stroke="' + (dark ? "rgba(255,255,255,.6)" : "rgba(0,0,0,.38)") + '" stroke-width="3" stroke-dasharray="14 10"/>';
  }
  return out;
}
// Lage der Druckfläche im Einzelbild (Anteile der Bildbreite/-höhe) – für die Logo-Vorschau im Shop
function mockOf(key) {
  const g = geo(key, VW * 0.82), s = g.s, x0 = VW / 2 - g.L * s / 2, cx = x0 + g.body * s / 2;
  return { cx: Math.round(cx / VW * 1e4) / 1e4, cy: 0.5, w: Math.round(g.M.area[0] * s / VW * 1e4) / 1e4, aw: g.M.area[0], ah: g.M.area[1] };
}
function svg(key, f) {
  const M = MODELS[key]; if (!M || M.family === "cap" || M.family === "bic") return null; if (f === "mass") return massSvg(key);
  let inner = "";
  if (f === "multi") {   // Übersicht: vier Gehäusefarben, leicht versetzt
    const pick = [COLORS[M.def] ? M.def : "rot"].concat(M.colors.filter(c => COLORS[c] && c !== M.def && ["weiss", "schwarz", "grau"].indexOf(c) < 0)).slice(0, 3).concat(["schwarz"]);
    pick.forEach((c, i) => { inner += '<g transform="rotate(-8 600 400)">' + lighter(key, COLORS[c][1], 600 + (i - 1.5) * 34, 400 + (i - 1.5) * 128, VW * 0.56, "x" + i, false) + "</g>"; });
  } else {
    const c = M.colors.indexOf(f) > -1 ? f : M.def;
    inner = lighter(key, colorHex(key, c), VW / 2, VH / 2, VW * 0.82, "o", true);
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + VW + " " + VH + '" width="' + VW + '" height="' + VH + '"><rect width="' + VW + '" height="' + VH + '" fill="#f3f3f5"/>' + inner + "</svg>";
}
// Maßzeichnung (Simon 04.12.2026: Fotos von J26/J23 bzw. Cricket/Mini wirken gleich groß): alle Modelle im selben Maßstab (6 px je mm), Länge, Breite, Tiefe,
// Druckfläche und eine Bankomatkarte (85,6 × 54 mm) zum Vergleich – Bild /print/eigen/<key>.png?f=mass
const MK = 6, numDe = v => String(v).replace(".", ",");
function dimLine(x1, y1, x2, y2, label, vert) {
  const t = 9, c = "#4a4f57"; let o = '<g stroke="' + c + '" stroke-width="2.5"><line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
  o += vert ? '<line x1="' + (x1 - t) + '" y1="' + y1 + '" x2="' + (x1 + t) + '" y2="' + y1 + '"/><line x1="' + (x2 - t) + '" y1="' + y2 + '" x2="' + (x2 + t) + '" y2="' + y2 + '"/>'
    : '<line x1="' + x1 + '" y1="' + (y1 - t) + '" x2="' + x1 + '" y2="' + (y1 + t) + '"/><line x1="' + x2 + '" y1="' + (y2 - t) + '" x2="' + x2 + '" y2="' + (y2 + t) + '"/>';
  o += "</g>";
  return o + (vert ? '<text x="' + (x1 - 20) + '" y="' + ((y1 + y2) / 2) + '" transform="rotate(-90 ' + (x1 - 20) + " " + ((y1 + y2) / 2) + ')" text-anchor="middle" font-size="28" font-weight="700" fill="#1c1d21">' + label + "</text>"
    : '<text x="' + ((x1 + x2) / 2) + '" y="' + (y1 + 38) + '" text-anchor="middle" font-size="30" font-weight="700" fill="#1c1d21">' + label + "</text>");
}
function massSvg(key) {
  const M = MODELS[key]; if (!M) return null;
  const B = M.dims[0], L = M.dims[1], T = M.dims[2], hex = colorHex(key, M.def), len = L * MK, x0 = 110, cy = 330, h = B * MK, y0 = cy - h / 2;
  let o = '<rect width="' + VW + '" height="' + VH + '" fill="#f3f3f5"/>';
  o += '<text x="60" y="84" font-size="46" font-weight="700" fill="#1c1d21">' + M.short + ' – Größe</text>';
  o += '<text x="60" y="128" font-size="26" fill="#555a62">' + L + " × " + B + " × " + T + " mm (Länge × Breite × Tiefe) · Druckfläche " + mmTxt(M.area) + " je Seite</text>";
  o += '<text x="' + (x0 + len / 2) + '" y="' + (y0 - 22) + '" text-anchor="middle" font-size="22" fill="#6b7078">gestrichelt: Druckfläche ' + mmTxt(M.area) + "</text>";
  o += lighter(key, hex, x0 + len / 2, cy, len, "m", true);
  o += dimLine(x0, y0 + h + 46, x0 + len, y0 + h + 46, L + " mm");
  o += dimLine(x0 - 26, y0, x0 - 26, y0 + h, B + " mm", true);
  // Seitenansicht: Tiefe
  const sy = y0 + h + 128, sw = T * MK;
  // Ansicht von unten (Breite × Tiefe): BIC oval, Cricket flach mit gerundeten Ecken
  o += M.brand === "bic" ? '<ellipse cx="' + (x0 + sw / 2) + '" cy="' + (sy + h / 2) + '" rx="' + (sw / 2) + '" ry="' + (h / 2) + '" fill="' + hex + '" stroke="#8d949c" stroke-width="2"/>'
    : '<rect x="' + x0 + '" y="' + sy + '" width="' + sw + '" height="' + h + '" rx="' + (sw * 0.3) + '" fill="' + hex + '" stroke="#8d949c" stroke-width="2"/>';
  o += dimLine(x0, sy + h + 22, x0 + sw, sy + h + 22, T + " mm");
  o += '<text x="' + (x0 + sw + 28) + '" y="' + (sy + h / 2 + 9) + '" font-size="24" fill="#555a62">Ansicht von unten (Breite × Tiefe)</text>';
  // Bankomatkarte im selben Maßstab
  const cw = 85.6 * MK, ch = 54 * MK, cx0 = VW - 50 - cw, cy0 = 210;
  o += '<rect x="' + cx0 + '" y="' + cy0 + '" width="' + cw + '" height="' + ch + '" rx="' + (3.2 * MK) + '" fill="#ffffff" stroke="#b6bac1" stroke-width="3" stroke-dasharray="16 10"/>';
  o += '<rect x="' + (cx0 + 9 * MK) + '" y="' + (cy0 + 20 * MK) + '" width="' + (11 * MK) + '" height="' + (8.5 * MK) + '" rx="10" fill="#e3e5e9" stroke="#c3c7cd" stroke-width="2"/>';
  o += '<text x="' + (cx0 + cw / 2) + '" y="' + (cy0 + ch - 70) + '" text-anchor="middle" font-size="30" font-weight="700" fill="#8a8f97">Bankomatkarte</text>';
  o += '<text x="' + (cx0 + cw / 2) + '" y="' + (cy0 + ch - 32) + '" text-anchor="middle" font-size="26" fill="#9a9fa7">' + numDe(85.6) + " × 54 mm</text>";
  o += '<text x="' + (cx0 + cw / 2) + '" y="' + (cy0 + ch + 44) + '" text-anchor="middle" font-size="24" fill="#555a62">zum Größenvergleich – alles im selben Maßstab</text>';
  o += '<text x="' + (VW - 50) + '" y="' + (VH - 28) + '" text-anchor="end" font-size="20" fill="#8a8f97">Zeichnung zur Visualisierung – Maße laut Hersteller</text>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + VW + " " + VH + '" width="' + VW + '" height="' + VH + '" font-family="Carlito, Calibri, Arial, sans-serif">' + o + "</svg>";
}
let Resvg;   // erst beim ersten Bild laden (Serverstart nicht verlangsamen)
const PNG = new Map();
function png(key, f, w) {
  const k = key + "|" + f + "|" + w; if (PNG.has(k)) return PNG.get(k);
  if (Resvg === undefined) { try { Resvg = require("@resvg/resvg-js").Resvg; } catch (e) { Resvg = null; } }
  const s = svg(key, f); if (!s || !Resvg) return null;
  const buf = Buffer.from(new Resvg(s, { fitTo: { mode: "width", value: w }, font: f === "mass" ? { loadSystemFonts: false, fontFiles: ["Regular", "Bold"].map(x => path.join(__dirname, "print-fonts", "Carlito-" + x + ".ttf")), defaultFontFamily: "Carlito" } : { loadSystemFonts: false } }).render().asPng());
  if (PNG.size > 200) PNG.clear(); PNG.set(k, buf); return buf;
}

// Angaben für die Bestellung (intern, nur Cockpit): Modell, Art.-Nr., Farbe in Lieferanten-Schreibweise, Druck, Einkauf
function orderInfo(key, n, q) {
  if (isCap(key)) { const M = MODELS[key], C = CAPCOLS[key], col = (n.sel && C[n.sel.color]) ? n.sel.color : M.def, sz = M.sizes ? String((n.sel && n.sel.groesse) || M.sizes[1][0]).toUpperCase().replace("-", "/") : "one";
    const c = cost(key, n.copies, 1, 1, n.sel), vid = C[col][3][sz] || C[col][3].one || Object.values(C[col][3])[0];
    return { key, family: "cap", supplier: "Printful", model: M.model, art: M.art, color: C[col][0], colorSupplier: C[col][4], size: M.sizes ? sz : "", variantId: vid, stick: isDtf(key, n.sel) ? "DTF-Druck vollfarbig (keine Garnfarben)" : (n.sel && n.sel.stick) === "3d" ? "3D-Stick (Puff)" : "Flachstick", extras: capExtras(key, n.sel).map(x => x[2]),
      pf: [isDtf(key, n.sel) ? { title: "Vorne (Druck)", placement: "front_dtf_hat", px: M.dtf.px.slice(), mm: M.dtf.area.slice() } : { title: "Vorne", placement: "embroidery_front_large", px: M.px.slice(), mm: M.area.slice() }].concat(capExtras(key, n.sel).map(x => ({ title: x[2], placement: "embroidery_" + (x[0] === "hinten" ? "back" : x[0] === "links" ? "left" : "right"), px: CAP_EXTRA_PX.slice(), mm: CAP_EXTRA_AREA.slice() }))),
      sides: 1, colors: 1, area: M.area.slice(), lead: M.lead, days: M.days, cost: { goods: c.goods, print: 0, setup: c.setup, ship: c.ship, total: c.total, tier: c.tier, unit: c.unit }, markupPct: q ? q.markupPct : markupFor(key, n.copies) }; }
  if (isBic(key)) return bicOrderInfo(key, n, q);
  const M = MODELS[key], sides = n.positions && n.positions.length === 2 ? 2 : 1, colors = Math.max(1, Math.min(4, +(n.sel && n.sel.farben) || 1));
  const A = BICAPI[key], ac = A && (A.colors.find(x => x.slug === (n.sel && n.sel.color)) || A.colors.find(x => x.slug === M.def) || A.colors[0]);
  const col = ac ? { name: ac.name, supplier: ac.name } : colorOf(n.sel && n.sel.color) || colorOf(M.def);
  const c = cost(key, n.copies, colors, sides, n.sel);
  return Object.assign({ key, supplier: supplierOf(key), model: M.short, art: M.art, color: col.name, colorSupplier: col.supplier, sides, colors, colorsBack: sides === 2 ? backColors(n.sel, colors) : 0, area: M.area.slice(), lead: M.lead, days: M.days,
    cost: { goods: c.goods, print: c.print, setup: c.setup, ship: c.ship, total: c.total, tier: c.tier, unit: c.unit }, markupPct: q ? q.markupPct : M.markup }, A ? { bic: bicLines(key, n.sel, ac) } : {});
}
// Bestelltext für den Lieferanten (zum Kopieren im Cockpit)
function orderText(o, logoUrl) {
  if ((o.own || {}).family === "bic") return bicOrderText(o, logoUrl);
  if ((o.own || {}).family === "cap") { const w = o.own, a = (o.shipTo || o.customer || {}), c = o.customer || {};
    return ["Printful-Bestellung bestickte Caps – " + o.nr, "", "Artikel: " + w.model + " (Printful-Produkt " + w.art + ", Variante " + w.variantId + ")", "Farbe: " + w.colorSupplier + " (" + w.color + ")" + (w.size ? " · Größe " + w.size : ""),
      "Menge: " + de(o.copies) + " Stück", /DTF/.test(w.stick) ? "Technik: " + w.stick + " – in Printful die Technik „DTF printing“ wählen" : "Stick: " + w.stick + (w.pf && w.pf.length > 1 ? " vorne, Zusatzpositionen immer Flachstick" : "") + " – Garnfarben passend zum Logo wählen (max. 6)",
      "Druckdateien (Position vom Kunden festgelegt – jede Datei = komplette Stickfläche, in Printful unverändert einsetzen, nicht verschieben/skalieren):"].concat((w.pf || [{ title: "Vorne", placement: "embroidery_front_large", px: [1770, 600] }]).map((f, i) => "  Seite " + (i + 1) + " → " + f.placement + " (" + f.title + ", " + f.px.join(" × ") + " px)"), [ "Logo: " + (logoUrl || "liegt bei"), "", "Lieferadresse:"].concat([a.company, ((a.firstName || "") + " " + (a.lastName || "")).trim(), a.street, ((a.zip || "") + " " + (a.city || "")).trim(), a.country === "AT" || !a.country ? "Österreich" : a.country,
      (a.phone || c.phone) ? "Tel. " + (a.phone || c.phone) : "", o.neutral ? "Neutral versenden (Absender = Firma des Kunden, Packzettel ohne Preise)." : ""].filter(Boolean), ["", "Referenz: " + o.nr])).join("\n"); }
  const w = o.own || {}, a = (o.shipTo || o.customer || {}), c = o.customer || {}, area = (w.area || []).join(" × ");
  return ["Bestellung Werbefeuerzeuge mit Logo – " + o.nr, ""].concat(w.supplier === "BIC Graphic" ? ["Im BIC-Webportal selbst erfassen (3 % Webrabatt) – Produkt-Technik " + (w.art || "") + ", Lieferung direkt an die Adresse unten.", ""] : [], [
    "Artikel: " + (w.model || (o.product && o.product.title) || "") + " (Art.-Nr. " + (w.art || "") + ")",
    "Gehäusefarbe: " + (w.colorSupplier || w.color || ""),
    "Menge: " + de(o.copies) + " Stück",
    "Druck: " + (w.sides === 2 ? "Vorder- und Rückseite (2 Druckpositionen)" : "Vorderseite (1 Druckposition)"),
    "Druckfarben: " + (w.sides === 2 && w.colorsBack && w.colorsBack !== w.colors ? "Vorderseite " + (w.colors || 1) + "-farbig, Rückseite " + w.colorsBack + "-farbig" : (w.colors || 1) + "-farbig je Druckposition") + " (Sonderfarben/Pantone laut Logo)",
    "Druckfläche: " + area + " mm",
    "Logo: Druck-PDF" + (w.sides === 2 ? " (Seite 1 = Vorderseite, Seite 2 = Rückseite)" : "") + (logoUrl ? " – " + logoUrl : " – liegt bei"), "",
    "Lieferadresse:"].concat([a.company, ((a.firstName || "") + " " + (a.lastName || "")).trim(), a.street, ((a.zip || "") + " " + (a.city || "")).trim(), a.country === "AT" || !a.country ? "Österreich" : a.country,
    (a.phone || c.phone) ? "Tel. " + (a.phone || c.phone) : "", o.neutral ? "Bitte neutral versenden (ohne Absender FS Creative)." : ""].filter(Boolean), ["", "Unsere Referenz: " + o.nr])).join("\n");
}

/* ── Alle BIC-Produkte aus der BIC-API (Simon 17.12.2026) ──
   Katalog kommt aus print-bic.js (syncCatalog, gespeichert in store-Meta, Abgleich täglich); bicSet() legt je Produkt ein eigenes Produkt „bic-<slug>“ an
   (J26/J23 behalten ihre Schlüssel feuerzeug-bic-j26/-j23 und ihre Kundenpreisregel, bekommen aber Farben, Fotos und Designer aus der API).
   Kundenpreis = Einkauf (Händlerpreise der API + Versand nach BIC-Regel) × (1 + Aufschlag, Standard 30 %), Mindestmarge wie bei allen eigenen Produkten (ownQuote).
   Lieferant und BIC-IDs nur intern (Cockpit/Bestellung) – im Shop nur eigene Schlüssel/Slugs, Marke „BIC“. */
const BIC_FEUER = { "3460002320": "feuerzeug-bic-j26", "3460002340": "feuerzeug-bic-j23" };
const BIC_STD = { markup: 30, days: 20, lead: "ca. 20 Werktage", maxq: 20000 };   // Prüfbefund 18.12.2026: Text passend zum Liefertermin im Konfigurator (days), vorher „ca. 15–20 Werktage“
const BICK = [], BICAPI = {};
let BICV = "0";
const isBic = k => !!(MODELS[k] && MODELS[k].family === "bic");
const bicOf = k => BICAPI[k] || null;
const isLighter = k => !!MODELS[k] && !isCap(k) && !isBic(k);
const bad400 = m => Object.assign(new Error(m), { status: 400 });
const tierAt = (arr, q) => { let v = null; (arr || []).forEach(x => { if (q >= x[0]) v = x[1]; }); return v == null && arr && arr.length ? arr[0][1] : v; };
// lange, schlanke Produkte (Stifte, Feuerzeuge, Marker): im Shop liegend zeigen, Druckfläche quer (Leserichtung entlang der Länge) wie bisher bei J26/J23
const longOf = it => { const d = (it.dims || []).filter(x => x > 0).sort((a, b) => b - a); return d.length > 1 && d[0] / d[1] >= 2.5; };
const bicIcon = it => { const t = (it.name + " " + it.cat.join(" ")).toLowerCase(); return /feuerzeug/.test(t) ? "🔥" : /bleistift|buntstift|druckbleistift/.test(t) ? "✏️" : /marker/.test(t) ? "🖍️" : /notiz|notebook|cover|a5/.test(t) ? "📓" : /stift|pen|kugelschreiber|roller|gel|stylus/.test(t) ? "🖊️" : "🎁"; };
const bicTitle = it => (it.title || it.name).replace(/[®™]/g, "").replace(/\s+/g, " ").trim();
const bicHasBrand = it => /\bBIC\b/.test(it.name);
function bicDefColor(it, pref) { if (pref && it.colors.some(c => c.slug === pref)) return pref; const ok = it.colors.filter(c => c.stock !== 0); return ((ok.find(c => c.cfg) || it.colors.find(c => c.cfg) || ok[0] || it.colors[0]) || {}).slug; }
function bicQty(it) {
  const T = []; it.pos.forEach(p => p.tech.forEach(t => (t.pr.length ? t.pr : t.bp).forEach(x => T.push(x[0]))));
  const min = Math.max(1, Math.round(it.moq || Math.min.apply(null, T.concat([1e9]))) || 1);
  const tiers = T.filter((x, i, a) => a.indexOf(x) === i && x >= min && x <= BIC_STD.maxq).sort((a, b) => a - b); if (tiers[0] !== min) tiers.unshift(min);
  /* Schritt (Prüfbefund 18.12.2026: Tipp-Ex Mini Pocket Mouse – Staffeln 288/576/1.152 …, Schritt war 1): Djeep-Box = ganze Boxen; runde Mindestmengen 50/25 wie bisher;
     sonst Verpackungseinheit, wenn Mindestmenge und alle Staffeln Vielfache davon sind; als Rückfall der größte gemeinsame Teiler der Staffeln (statt Schritt 1) */
  const gcd = (a, b) => b ? gcd(b, a % b) : a, allOf = s => s > 1 && min % s === 0 && tiers.every(x => x % s === 0), g = tiers.reduce((a, b) => gcd(a, b), 0);
  const step = it.boxOf > 1 ? it.boxOf : min % 50 === 0 ? 50 : min % 25 === 0 ? 25 : allOf(it.pack) ? it.pack : allOf(g) ? g : 1;
  return { qty: [min, BIC_STD.maxq, step], tiers: tiers.slice(0, 6) };
}
/* Prüfbefund 18.12.2026: Konfigurator-Foto mancher Produkte ist nur eine Ebene (Wide Body: nur die Kappen, Radiergummi-Bleistift: nur das Ende) → nicht als
   Farbfoto/Designer-Ansicht verwenden. Erkennung über die gespeicherte Lage (Ansicht ohne Rand): Seitenverhältnis der Ansicht < 45 % des Produkts (längstes : zweites Maß). */
function cfgPartial(it) {
  const L = it.layout, d = (it.dims || []).filter(x => x > 0).sort((a, b) => b - a); if (!L || !Array.isArray(L.crops) || !L.crops.length || d.length < 2) return false;
  const P = d[0] / d[1]; if (P < 2 || P > 40) return false;   // P > 40: Maße unplausibel (z. B. 1 × 150 mm)
  const ar = L.crops.map(c => { const k = c && c.clip; if (!k) return 0; const big = Math.max(k[2], k[3]) / 1.06, small = Math.min(k[2], k[3]) - 0.06 * big; return small > 0 ? big / small : 0; });
  return Math.max.apply(null, ar) < P * 0.45;
}
// Katalog-Eintrag aufbereiten (nur Anzeige, idempotent): Farbnamen bereinigen (Slug bleibt), Teil-Fotos markieren
function bicPrep(it) {
  const B = require("./print-bic.js"); it.cfgPart = cfgPartial(it);
  it.colors.forEach(c => { if (c.raw == null) c.raw = c.name; c.name = B.colName(c.raw, c.hex) || c.raw; c.cfgPart = it.cfgPart && !!c.cfg; });
  it.colors.forEach(c => { if (it.colors.some(x => x !== c && x.name === c.name)) c.name = c.raw; });   // bereinigt nicht mehr unterscheidbar → alter Name
}
function bicSet(cat) {
  BICK.splice(0).forEach(k => { delete MODELS[k]; const i = KEYS.indexOf(k); if (i > -1) KEYS.splice(i, 1); });
  Object.keys(BICAPI).forEach(k => { delete BICAPI[k]; });
  Object.keys(BIC_FEUER).forEach(code => { const M = MODELS[BIC_FEUER[code]]; if (M && M.colors0) { M.colors = M.colors0; M.def = M.def0; } });
  if (!cat || !Array.isArray(cat.items)) { BICV = "0"; return []; }
  BICV = require("crypto").createHash("sha1").update("p1" + JSON.stringify(cat.items.map(it => [it.slug, it.colors.map(c => [c.slug, c.cfg, c.imp, c.unimp]), it.list, it.imgs, it.layout ? it.layout.crops : 0, it.dims]))).digest("hex").slice(0, 8);
  cat.items.forEach(it => {
    if (!it || !Array.isArray(it.colors) || !it.colors.length || !Array.isArray(it.pos) || !it.pos.length) return;
    bicPrep(it);
    const fk = BIC_FEUER[it.code];
    if (fk && MODELS[fk]) { const M = MODELS[fk]; BICAPI[fk] = it; if (!M.colors0) { M.colors0 = M.colors.slice(); M.def0 = M.def; }
      M.colors = it.colors.map(c => c.slug); M.def = bicDefColor(it, M.def0); return; }
    const key = "bic-" + it.slug; if (MODELS[key] || !/^bic-[a-z0-9-]{1,60}$/.test(key)) return;
    const Q = bicQty(it), p0 = it.pos[0], lg = longOf(it), short = bicTitle(it), d = it.dims.filter(x => x > 0);
    const feats = [].concat(d.length ? [["Maße", it.dims.filter(x => x > 0).map(x => String(x).replace(".", ",")).join(" × ") + " mm"]] : [], it.materials.length ? [["Material", it.materials.join(", ")]] : []);
    MODELS[key] = { family: "bic", calc: "bic", brand: "bic", brandName: bicHasBrand(it) ? "BIC" : "", supplier: "BIC Graphic", art: it.code, title: short + " mit Logo", short, icon: bicIcon(it), dims: it.dims.slice(), long: lg,
      area: lg ? [p0.h, p0.w] : [p0.w, p0.h], markup: BIC_STD.markup, days: BIC_STD.days, lead: BIC_STD.lead, colors: it.colors.map(c => c.slug), def: bicDefColor(it), tiers: Q.tiers, qty: Q.qty, feats,
      desc: short + " mit deinem Logo – ab " + de(Q.qty[0]) + " Stück" + (it.boxOf ? " (" + de(Q.qty[0] / it.boxOf) + " Boxen à " + it.boxOf + " Feuerzeuge)" : "") + ".", about: it.desc, boxOf: it.boxOf || 0, writing: !/feuerzeug/i.test(short) };
    KEYS.push(key); BICK.push(key); BICAPI[key] = it;
  });
  famBuild();
  return BICK.filter(k => !MODELS[k].fam);   // sichtbar: Familien + Einzelprodukte (Varianten nur intern: alte Warenkörbe/Adressen)
}

/* ── Produktfamilien (Simon 17.12.2026: „Nur die Gruppen anzeigen – die einzelnen Produkte sollen in der Ausführung wählbar sein“) ──
   Zuordnung über den deutschen Titel, erste passende Zeile gewinnt (Reihenfolge wichtig: Bleistifte/Druckbleistifte vor „Media Clic“, Buntstifte vor Bleistifte).
   [Slug, Titel der Familie, Treffer-Regel, entfernen aus dem Variantennamen]. Familie mit nur 1 Produkt → bleibt ein normales Produkt.
   Feuerzeuge: J26/J23 bleiben eigene Produkte (eigene Schlüssel, SEO, Preisregel); J25 + J25 All Black = gleiches Modell → Familie;
   J38 (Chrom-Haube, anderes Gehäuse/Druckflächen) und EZ Reach (Stabfeuerzeug mit langem Hals) sind andere Produkte → einzeln. */
const BIC_FAMS = [
  ["kids-buntstifte", "BIC Kids Buntstifte-Set", /\bBuntstifte\b/i, [/^BIC Kids Evolution\s*/i]],
  ["bleistifte", "BIC Bleistifte & Druckbleistifte", /\b(Druckbleistift|Bleistift)\b|^Sprout\b/i, [/^BIC\s+/]],
  ["marker", "BIC Marker & Textmarker", /\b(Marker|Textmarker|Whiteboard-Marker)\b|Liner/i, [/^BIC\s+/]],
  ["4-colours", "BIC 4 Colours Kugelschreiber", /^BIC 4 Colours\b/, [/^BIC 4 Colours\s*/, /\s*Kugelschreiber\b/]],
  ["media-clic", "BIC Media Clic Kugelschreiber", /^BIC Media Clic\b/, [/^BIC Media Clic\s*/, /\s*Kugelschreiber\b/]],
  ["super-clip", "BIC Super Clip Kugelschreiber", /^BIC Super Clip\b/, [/^BIC Super Clip\s*/, /\s*Kugelschreiber\b/]],
  ["cristal", "BIC Cristal Kugelschreiber", /^BIC Cristal\b/, [/^BIC Cristal\s*/, /\s*Kugelschreiber\b/]],
  ["round-stic", "BIC Round Stic Kugelschreiber", /^BIC Round Stic\b/, [/^BIC Round Stic\s*/, /\s*Kugelschreiber\b/]],
  ["clic-stic", "BIC Clic Stic Kugelschreiber", /^BIC Clic Stic\b/, [/^BIC Clic Stic\s*/, /\s*Kugelschreiber\b/]],
  ["wide-body", "BIC Wide Body Kugelschreiber", /^BIC Wide Body\b/, [/^BIC Wide Body\s*/, /\s*Kugelschreiber\b/]],
  ["sleek-stylus", "Sleek Stylus Kugelschreiber", /^Sleek Stylus\b/, [/^Sleek Stylus\s*/, /\s*Kugelschreiber\b/]],
  ["partner-notizbuch", "BIC Partner A5 Notizbuch", /^BIC Partner\b/, [/^BIC Partner A5\s*/, /\s*Notizbuch\b/]],
  ["j25", "BIC J25 Feuerzeug", /^BIC J25\b/, [/^BIC J25\s*/, /\s*Feuerzeug\b/]],
];
/* Ausführungsnamen auf Deutsch erklärt (Prüfbefund 18.12.2026: „Advance“, „BGUARD“, „BIO Based“, „Shine“ sagt Kunden nichts) – Markennamen bleiben, Erklärung in Klammern
   (Angaben aus den Herstellerbeschreibungen der Ausführungen). Nur Anzeige: der Slug der Ausführung bleibt der alte (Warenkörbe, Links). */
const VAR_NOTE = [[/\bAdvance\b/i, "mit Metallspitze"], [/\bEcolutions\b/i, "aus Recyclingmaterial"], [/\bBGUARD\b/i, "antibakteriell"], [/\bBio-basiert\b/, "aus biobasiertem Material"],
  [/\bGrip\b/i, "mit Griffzone"], [/\bShine\b/i, "glänzende Farben"], [/\bGlac[eé](?=$|[\s,])/i, "schillernde Glanzfarben"], [/^Soft\b|\bSoftfeel\b/i, "weiche Oberfläche"],
  [/\bOrigin\b/i, "aus biobasiertem Material"], [/\bStylus\b/i, "mit Touchscreen-Spitze"]];
// Positionsname nur in der Anzeige („Rechts Clip“ → „rechts vom Clip“); Slugs der Positionen bleiben aus dem alten Namen
const posLabel = n => String(n || "").replace(/^(Rechts|Links) Clip$/i, (m, a) => a.charAt(0).toUpperCase() + a.slice(1).toLowerCase() + " vom Clip");
function varDesc(n, short) {
  let t = String(n || "").replace(/\bGlace\b/, "Glacé").replace(/\bBIO Based\b/i, "Bio-basiert").replace(/\s*\bantibakteriell\b/i, "").replace(/\bRe'?New Black\b/i, "ReNew Schwarz").replace(/\bReNew Stift\b/i, "ReNew").replace(/^3\+1\s*Hb$/i, "3+1 HB").replace(/\s+/g, " ").trim();
  if (short || /\(/.test(t)) return t;   // short: Bestellung/Rechnung (kurze Positionsnamen)
  const notes = VAR_NOTE.filter(x => x[1] && x[0].test(t)).map(x => x[1]).filter((x, i, a) => a.indexOf(x) === i);
  if (/^Bio-basiert\b/.test(t) && notes.indexOf("aus biobasiertem Material") > -1) notes.splice(notes.indexOf("aus biobasiertem Material"), 1);
  return notes.length ? t + " (" + notes.join(", ") + ")" : t;
}
const FAM = {};   // Familien-Schlüssel → { slug, title, vars: [{ slug, name, key, pmap }], def, colors, props }
const isFam = k => !!FAM[k];
const famOf = k => (MODELS[k] && MODELS[k].fam) || "";
function famBuild() {
  Object.keys(FAM).forEach(k => { delete FAM[k]; });
  const groups = {};
  BICK.forEach(k => { const t = MODELS[k].short, f = BIC_FAMS.find(x => x[2].test(t)); if (f) (groups[f[0]] = groups[f[0]] || []).push(k); });
  BIC_FAMS.forEach(f => {
    const ks = groups[f[0]] || []; if (ks.length < 2) return;
    const key = "bic-" + f[0]; if (MODELS[key] && !MODELS[key].famRoot) return;
    const seen = {}, vars = ks.map(k => { let n = MODELS[k].short; f[3].forEach(rx => { n = n.replace(rx, " "); }); n = n.replace(/\s+/g, " ").trim().replace(/\bAntibakterieller\b/, "antibakteriell").replace(/^mit /, "Classic mit ") || "Classic";
      let s = BICX.slugify(n) || "standard"; if (seen[s]) s += "-" + (++seen[s]); else seen[s] = 1; return { slug: s, name: varDesc(n.charAt(0).toUpperCase() + n.slice(1)), short: varDesc(n.charAt(0).toUpperCase() + n.slice(1), true), key: k }; }).sort((a, b) => a.name.localeCompare(b.name, "de"));
    // Druckpositionen über alle Varianten nach Namen vereint (gleicher Name zweimal in einer Variante → „…-2“)
    const props = [], colors = [];
    vars.forEach(v => { const it = BICAPI[v.key], cnt = {}; v.pmap = {};
      it.pos.forEach(p => { const b = "p-" + (BICX.slugify(p.name) || "druck"); cnt[b] = (cnt[b] || 0) + 1; const ps = cnt[b] > 1 ? b + "-" + cnt[b] : b; v.pmap[p.id] = ps;
        let pr = props.find(x => x.slug === ps); if (!pr) { pr = { slug: ps, title: "Druck " + posLabel(p.name) + (cnt[b] > 1 ? " (" + cnt[b] + ")" : ""), opts: [] }; props.push(pr); }
        p.tech.forEach(t => { if (!pr.opts.some(o => o.slug === t.slug)) pr.opts.push({ slug: t.slug, name: t.name }); }); });
      it.colors.forEach(c => { if (!colors.some(x => x.slug === c.slug)) colors.push({ slug: c.slug, name: c.name, hex: c.hex, hex2: c.hex2 }); }); });
    // Startausführung = günstigste Variante bei ihrer Mindestmenge (Preis „ab“)
    let best = null; vars.forEach(v => { const d = bicDefaults(v.key), q = startQty(v.key); try { const c = bicCost(v.key, q, d); if (!best || c.total / q < best.u) best = { v, u: c.total / q }; } catch (e) { /* Variante ohne gültige Startausführung */ } });
    const dv = (best || { v: vars[0] }).v, M0 = MODELS[dv.key], items = vars.map(v => BICAPI[v.key]);
    const moqs = vars.map(v => MODELS[v.key].qty[0]), min = Math.min.apply(null, moqs), st0 = MODELS[vars[0].key].qty[2];
    const step = st0 > 1 && vars.every(v => MODELS[v.key].qty[2] === st0 && MODELS[v.key].qty[0] % st0 === 0) ? st0 : vars.every(v => MODELS[v.key].qty[0] % 50 === 0) ? 50 : vars.every(v => MODELS[v.key].qty[0] % 25 === 0) ? 25 : 1;   // gleiche Verpackungseinheit aller Ausführungen bleibt Schritt
    // Staffeln: alle Mindestmengen der Ausführungen (Links ?menge=… aus dem Feed) + übliche Stufen, höchstens 8
    const moqU = moqs.filter((x, i, a) => a.indexOf(x) === i), more = [].concat.apply([], vars.map(v => MODELS[v.key].tiers)).filter((x, i, a) => a.indexOf(x) === i && moqU.indexOf(x) < 0).sort((a, b) => a - b);
    const tiers = moqU.concat(more.slice(0, Math.max(0, 8 - moqU.length))).sort((a, b) => a - b);
    FAM[key] = { slug: f[0], title: f[1], vars, def: dv.slug, colors, props };
    vars.forEach(v => { MODELS[v.key].fam = key; MODELS[v.key].famVar = v.slug; });
    MODELS[key] = Object.assign({}, M0, { famRoot: true, art: "", title: f[1] + " mit Logo", short: f[1], colors: colors.map(c => c.slug), def: MODELS[dv.key].def, tiers, qty: [min, BIC_STD.maxq, step],
      desc: f[1] + " mit deinem Logo – " + vars.length + " Ausführungen, ab " + de(min) + " Stück.", about: "", fam: "", long: M0.long, brandName: items.some(bicHasBrand) ? "BIC" : "" });
    KEYS.push(key); BICK.push(key); BICAPI[key] = BICAPI[dv.key];
  });
}
const BICX = { slugify: s => require("./print-bic.js").slugify(s) };
/* Startausführung: günstigste Druckart der ersten Position – bevorzugt eine, die schon bei der Mindestmenge geht (Prüfbefund 18.12.2026: Sleek Stylus startete mit
   100 Stück und „Siebdruck 1 Farbe (Gegenüber Clip)“, den es erst ab 250 gibt → kein Preis). Geht keine, hebt bicStartQty die Startmenge an. */
const techOk = (t, q) => !t.moq || q >= t.moq;
function bicDefaults(k) { const it = BICAPI[k], M = MODELS[k], one = it.pos.length === 1, d = { color: M.def }, q0 = M.qty[0];
  const pr = t => tierAt(t.pr.length ? t.pr : t.bp, q0) || 9;
  const cheap = p => { const ok = p.tech.filter(t => techOk(t, q0)); return (ok.length ? ok : p.tech).slice().sort((a, b) => pr(a) - pr(b) || (a.moq || 0) - (b.moq || 0))[0].slug; };
  it.pos.forEach((p, i) => { d[p.slug] = i && !one ? "ohne" : cheap(p); }); return d; }
// Menge auf das Mengenraster (Mindestmenge + n × Schritt) aufrunden
const onGrid = (q, qty) => { const st = Math.max(1, qty[2] || 1); return q <= qty[0] ? qty[0] : qty[0] + Math.ceil((q - qty[0]) / st) * st; };
/* Startmenge = kleinste Menge, ab der die Startausführung bestellbar ist (Mindestmengen je Druckart der gewählten Positionen), auf dem Mengenraster.
   Eine Quelle für Konfigurator (start), Familien-„ab“-Preis, /print/bic und Feeds. J26/J23 und andere eigene Produkte: Mindestmenge. */
function startQty(k) {
  const M = MODELS[k]; if (!M) return 0;
  if (FAM[k]) { const F = FAM[k], v = F.vars.find(x => x.slug === F.def) || F.vars[0]; return v ? onGrid(startQty(v.key), M.qty) : M.qty[0]; }
  if (!isBic(k) || !BICAPI[k]) return M.qty[0];
  let q = M.qty[0]; try { bicPick(k, bicDefaults(k)).forEach(x => { if (x.t.moq > q) q = x.t.moq; }); } catch (e) { /* ohne Auswahl: Mindestmenge */ }
  let r = onGrid(q, M.qty); const FM = M.fam && MODELS[M.fam]; if (FM && FM.qty) r = onGrid(r, FM.qty);   // Ausführung einer Familie: auch auf deren Mengenraster (Konfigurator/Feed-Links)
  return Math.min(r, M.qty[1]);
}
// Familien-Auswahl → Variante + deren eigene Auswahl (color, d1 …)
function famSel(key, sel) {
  const F = FAM[key]; if (!F) return null; sel = sel || {};
  const v = F.vars.find(x => x.slug === String(sel.ausfuehrung || "")) || F.vars.find(x => x.slug === F.def), it = BICAPI[v.key], vs = { color: it.colors.some(c => c.slug === sel.color) ? sel.color : MODELS[v.key].def };
  it.pos.forEach(p => { vs[p.slug] = sel[v.pmap[p.id]] != null ? String(sel[v.pmap[p.id]]) : "ohne"; });
  return { v, vkey: v.key, vsel: vs };
}
// gewählte Druckpositionen (Reihenfolge = Seiten der Logo-PDF): [{ p, t }]
function bicPick(key, sel) {
  const fs = famSel(key, sel); if (fs) return bicPick(fs.vkey, fs.vsel);
  const it = BICAPI[key]; if (!it) return []; sel = sel || {};
  if (!isBic(key)) {   // J26/J23: Druck vorne/beidseitig + Druckfarben → Seite A (+ Seite C), Siebdruck n Farben
    const c = Math.max(1, Math.min(4, +sel.farben || 1)), front = it.pos.find(p => /seite a\b|vorderseite/i.test(p.name)) || it.pos[0], back = it.pos.find(p => p !== front && /seite c\b|r(ü|u)ckseite/i.test(p.name));
    const tf = p => p && p.tech.find(x => x.slug === "s" + (p === back ? backColors(sel, c) : c));
    return [front].concat(sel.druck === "beidseitig" && back ? [back] : []).map(p => ({ p, t: tf(p) })).filter(x => x.t);
  }
  return it.pos.map(p => ({ p, t: p.tech.find(x => x.slug === String(sel[p.slug] || "")) })).filter(x => x.t);
}
// Einkauf netto bei BIC: teuerste gewählte Position = Stückpreis inkl. Artikel und erster Position, jede weitere Position + Druckfarben × Aufpreis (Händlerliste: „jede weitere Farbe und/oder Position“)
function bicCost(key, q, sel, cc) {
  const fs = famSel(key, sel); if (fs) return bicCost(fs.vkey, q, fs.vsel, cc);   // Familie: Einkauf der gewählten Ausführung
  const ch = bicPick(key, sel); q = Math.round(+q || 0); if (!ch.length) throw bad400("Bitte mindestens eine Druckposition wählen");
  ch.forEach(x => { if (x.t.moq && q < x.t.moq) { const alt = x.p.tech.filter(t => t !== x.t && techOk(t, q)).map(t => t.name);   // Hinweis mit Druckart, die bei dieser Menge geht (nicht still umstellen)
    throw Object.assign(bad400(x.t.name + " (" + x.p.name + ") ist ab " + de(x.t.moq) + " Stück möglich" + (alt.length ? ". Andere Druckart für diese Menge: " + alt.slice(0, 2).join(", ") : "")), { minQty: x.t.moq }); } });
  const pr = x => tierAt(x.t.pr.length ? x.t.pr : x.t.bp, q) || 0, srt = ch.slice().sort((a, b) => pr(b) - pr(a));
  const base = tierAt(srt[0].t.bp, q) || pr(srt[0]); let unit = pr(srt[0]);
  srt.slice(1).forEach(x => { const ac = tierAt(x.t.ac, q); unit += ac != null ? Math.max(1, x.t.colours || 1) * ac : pr(x); });   // ohne Aufpreis-Staffel: voller Preis (vorsichtig, kommt durch die Ausschlüsse kaum vor)
  let tier = 0; (srt[0].t.pr.length ? srt[0].t.pr : srt[0].t.bp).forEach(x => { if (q >= x[0]) tier = x[0]; });
  const goods = base * q, print = (unit - base) * q, ship = bicShip(goods + print, cc);
  return { tier, unit: Math.round(unit * 10000) / 10000, goods: r2(goods), print: r2(print), setup: 0, ship: r2(ship), product: r2(goods + print), shipping: r2(ship), total: r2(goods + print + ship), raw: goods + print + ship };
}
// Lage einer Druckfläche im Ansichtsbild (Designer): { v: "v0"/"r0" (liegend gedreht)/"s" (Schema), cx, cy, w, h } als Anteile des Bildes
function bicMk(key, p) {
  const it = BICAPI[key], lg = isBic(key) ? MODELS[key].long : true, r = layOf(it) && it.layout.pos && it.layout.pos[p.id];
  if (r && it.layout.ar && it.layout.ar[r.v]) { const o = { v: (lg ? "r" : "v") + r.v, cx: r.cx, cy: r.cy, w: r.w, h: r.h, ar: lg ? Math.round(1 / it.layout.ar[r.v] * 1e4) / 1e4 : it.layout.ar[r.v] };
    if (lg) Object.assign(o, { cx: Math.round((1 - r.cy) * 1e4) / 1e4, cy: r.cx, w: r.h, h: r.w }); return o; }
  const g = schemaGeo(it, lg), aw = Math.min((lg ? p.h : p.w) * g.k, g.bw * 0.96), ah = Math.min((lg ? p.w : p.h) * g.k, g.bh * 0.96);
  let cx = 0.5, cy = 0.5; if (/\bclip\b/i.test(p.name) && !/verl(ä|a)nger|gegen/i.test(p.name)) { if (lg) cx = (g.x0 + g.bw * 0.8) / SCH; else cy = (g.y0 + g.bh * 0.2) / SCH; }
  return { v: "s", cx, cy, w: Math.round(aw / SCH * 1e4) / 1e4, h: Math.round(ah / SCH * 1e4) / 1e4, ar: 1 };
}
function bicPositions(key, sel) {
  const fs = famSel(key, sel); if (fs) return bicPositions(fs.vkey, fs.vsel).map(p => Object.assign(p, { pos: fs.v.pmap[(BICAPI[fs.vkey].pos.find(x => x.slug === p.pos) || {}).id] || p.pos }));
  const ch = bicPick(key, sel), M = MODELS[key], lg = isBic(key) ? M.long : true, u = "/print/bic/" + key + "/{c}-{v}.png?v=" + BICV;
  return ch.map((x, i) => ({ slug: i ? "area" + (i + 1) : "area", title: isBic(key) ? posLabel(x.p.name) : i ? "Rückseite" : "Vorderseite", area: isBic(key) ? (lg ? [x.t.h || x.p.h, x.t.w || x.p.w] : [x.t.w || x.p.w, x.t.h || x.p.h]) : M.area.slice(), pos: isBic(key) ? x.p.slug : i ? "back" : "front", mk: Object.assign(bicMk(key, x.p), { u }) }));
}
// Bestell-Zeilen für die BIC-Schnittstelle (nur intern): Farbe + je Position Technik und Anzahl Druckfarben (PMS trägt Simon beim Senden ein)
function bicLines(key, sel, col) {
  const fs = !col && famSel(key, sel); if (fs) return bicLines(fs.vkey, fs.vsel);
  const it = BICAPI[key]; if (!it) return null; const c = col || it.colors.find(x => x.slug === (sel || {}).color) || it.colors.find(x => x.slug === MODELS[key].def) || it.colors[0];
  return { productId: it.id, code: it.code, name: it.name, colorId: c.id, color: c.name, long: isBic(key) ? !!MODELS[key].long : true,
    lines: bicPick(key, sel).map((x, i) => ({ page: i + 1, pos: x.p.orig || x.p.name, posId: x.t.pid || x.p.id, techId: x.t.id, tech: x.t.name, colours: x.t.colours || 0, full: !!x.t.full, area: [x.t.w || x.p.w, x.t.h || x.p.h] })) };   // posId = ID der gewählten Technik an dieser Stelle (BIC: je Technik eigene ID)
}
function bicOrderInfo(key, n, q) {
  const fs = famSel(key, n.sel); if (fs) return Object.assign(bicOrderInfo(fs.vkey, Object.assign({}, n, { sel: fs.vsel }), q), { key, famVar: fs.v.slug, model: MODELS[key].short + " – " + (fs.v.short || fs.v.name), variantKey: fs.vkey });   // Familie: Bestellzeile der gewählten Ausführung (richtige BIC-productId/Farbe)
  const M = MODELS[key], b = bicLines(key, n.sel), c = bicCost(key, n.copies, n.sel), pos = bicPositions(key, n.sel);
  return { key, family: "bic", supplier: supplierOf(key), model: M.short, art: M.art, color: b.color, colorSupplier: b.color, sides: pos.length, colors: b.lines.reduce((s, l) => s + (l.colours || 0), 0),
    area: pos.length ? pos[0].area.slice() : M.area.slice(), positions: pos.map(p => ({ title: p.title, area: p.area })), lead: M.lead, days: M.days,
    cost: { goods: c.goods, print: c.print, setup: 0, ship: c.ship, total: c.total, tier: c.tier, unit: c.unit }, markupPct: q ? q.markupPct : M.markup, bic: b };
}
function bicOrderText(o, logoUrl) {
  const w = o.own || {}, b = w.bic || {}, a = (o.shipTo || o.customer || {}), c = o.customer || {};
  return ["Bestellung BIC – " + o.nr, "", "Am besten im Cockpit mit „An BIC senden“ (Korrekturabzug ist immer angefordert).", "",
    "Artikel: " + (b.name || w.model || "") + " (Produkt-Code " + (b.code || w.art || "") + ")", "Farbe: " + (b.color || w.color || ""), "Menge: " + de(o.copies) + " Stück"]
    .concat((b.lines || []).map(l => "Druck " + l.page + ": " + l.pos + " – " + l.tech + (l.colours ? " (" + l.colours + (l.colours === 1 ? " Farbe" : " Farben") + ", PMS laut Logo)" : "") + ", Fläche " + l.area.join(" × ") + " mm"),
      ["Logo: Druck-PDF, Seite je Druckposition" + (b.long ? " (liegend angelegt, Leserichtung entlang der Produktlänge)" : "") + (logoUrl ? " – " + logoUrl : ""), "", "Lieferadresse:"],
      [a.company, ((a.firstName || "") + " " + (a.lastName || "")).trim(), a.street, ((a.zip || "") + " " + (a.city || "")).trim(), a.country === "AT" || !a.country ? "Österreich" : a.country, (a.phone || c.phone) ? "Tel. " + (a.phone || c.phone) : ""].filter(Boolean),
      ["", "Unsere Referenz: " + o.nr]).join("\n");
}
// Bild-Adressen (eigene Route, nie die Lieferanten-Adresse): /print/bic/<key>/<farbe>-<art>.<png|jpg>?v=<Stand>
// Arten: c = Konfigurator-Foto (beide Seiten), i = bedruckt, u = unbedruckt, t = kleines Vorschaubild (Kachel, Auswahl, Warenkorb), s = Schema, v<n>/r<n> = Ansicht n (r = liegend);
// Produktbilder x-l (Listenbild), x-p<n>, x-t (klein). Simon 17.12.2026: echte Fotos statt „komischer Rechtecke“ – Schema nur, wenn es gar kein Foto gibt.
const cfgOf = c => (c && !c.cfgPart ? c.cfg || "" : "");   // Konfigurator-Foto nur, wenn es das ganze Produkt zeigt (bicPrep)
const layOf = it => (it && !it.cfgPart ? it.layout || null : null);
const hasPh = c => !!(c && (cfgOf(c) || c.imp || c.unimp));
function bicFile(it, c) { return cfgOf(c) ? c.slug + "-c.png" : c.imp ? c.slug + "-i.jpg" : c.unimp ? c.slug + "-u.jpg" : it.list ? "x-l.jpg" : it.imgs.length ? "x-p0.jpg" : c.slug + "-s.png"; }
function bicImgUrl(key, f) {
  const it = BICAPI[key]; if (!it) return ""; const M = MODELS[key], u = x => "/print/bic/" + key + "/" + x + "?v=" + BICV;
  const c0 = it.colors.find(c => c.slug === M.def) || it.colors[0];
  if (!f || f === "multi") return it.list ? u("x-l.jpg") : u(bicFile(it, c0));
  if (f === "mass") return u(c0.slug + "-s.png");
  if (f === "thumb") return u((hasPh(c0) ? c0.slug : "x") + "-t.png");
  const c = it.colors.find(x => x.slug === f) || c0; return u(bicFile(it, c));
}
const bicThumb = (key, cs) => { const it = BICAPI[key]; if (!it) return ""; const c = it.colors.find(x => x.slug === cs) || it.colors[0]; return "/print/bic/" + key + "/" + (hasPh(c) ? c.slug : "x") + "-t.png?v=" + BICV; };
function bicGallery(key, cs) {
  const it = BICAPI[key], c = it.colors.find(x => x.slug === cs) || it.colors[0], u = x => "/print/bic/" + key + "/" + x + "?v=" + BICV;
  return [u(bicFile(it, c))].concat(cfgOf(c) && c.imp ? [u(c.slug + "-i.jpg")] : [], (cfgOf(c) || c.imp) && c.unimp ? [u(c.slug + "-u.jpg")] : [], !hasPh(c) && it.list && it.imgs.length ? [u("x-p0.jpg")] : [], it.imgs.slice(hasPh(c) ? 0 : 1, 4).map((x, i) => u("x-p" + (hasPh(c) ? i : i + 1) + ".jpg"))).filter((x, i, a) => a.indexOf(x) === i);
}
// Schemazeichnung (Produkte ohne Konfigurator-Foto): Produktumriss in der Farbe, liegend bei langen Produkten
const SCH = 600;
function schemaGeo(it, lg) { const d = (it.dims || []).filter(x => x > 0).sort((a, b) => b - a), L = d[0] || 60, Wd = d[1] || L * 0.3, w = lg ? L : Wd, h = lg ? Wd : L, k = 520 / Math.max(w, h), bw = w * k, bh = h * k;
  return { k, bw, bh, x0: SCH / 2 - bw / 2, y0: SCH / 2 - bh / 2 }; }
function bicSchemaSvg(key, cs) {
  const it = BICAPI[key]; if (!it) return null; const lg = isBic(key) ? MODELS[key].long : true, g = schemaGeo(it, lg), c = it.colors.find(x => x.slug === cs) || it.colors[0], hex = c.hex || "#CCCCCC";
  const r = Math.min(g.bw, g.bh) * 0.35, edge = lum(hex) > 0.8 ? "#c9ccd1" : mix(hex, "#000000", 0.35);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + SCH + " " + SCH + '" width="' + SCH + '" height="' + SCH + '"><defs><linearGradient id="g" x1="0" y1="0" x2="' + (lg ? 0 : 1) + '" y2="' + (lg ? 1 : 0) + '"><stop offset="0" stop-color="' + mix(hex, "#ffffff", 0.25) + '"/><stop offset=".55" stop-color="' + hex + '"/><stop offset="1" stop-color="' + mix(hex, "#000000", 0.2) + '"/></linearGradient></defs>' +
    '<rect x="' + g.x0.toFixed(1) + '" y="' + g.y0.toFixed(1) + '" width="' + g.bw.toFixed(1) + '" height="' + g.bh.toFixed(1) + '" rx="' + r.toFixed(1) + '" fill="url(#g)" stroke="' + edge + '" stroke-width="3"/></svg>';
}
/* Bilder ausliefern (Simon 17.12.2026: „Bilder laden zu langsam“, Logs: „aborted due to timeout“): fertige Bilder liegen auf der Platte (bicCacheDir, je Stand v=BICV)
   und im Speicher; Fotos von BIC höchstens 3 gleichzeitig laden (60 s), Erzeugen nacheinander; nach jedem Abgleich werden Kachel-, Farb- und Ansichtsbilder vorab erzeugt (bicPrewarm). */
const BIMG = new Map(), BRAW = new Map(), BINF = new Map();
let BDIR = "";
const bicCacheDir = d => { BDIR = d || ""; if (BDIR) { try { fs.mkdirSync(BDIR, { recursive: true }); } catch (e) { BDIR = ""; } } return BDIR; };
const sema = n => { let a = 0; const q = []; const nx = () => { if (a >= n || !q.length) return; a++; const [f, r, j] = q.shift(); Promise.resolve().then(f).then(r, j).finally(() => { a--; nx(); }); }; return f => new Promise((r, j) => { q.push([f, r, j]); nx(); }); };
const FETCH = sema(3), RENDER = sema(1);
const jpgSize = b => { let i = 2; while (b && i + 9 < b.length) { if (b[i] !== 0xFF) { i++; continue; } const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + l; } return null; };
// beliebiges Foto (PNG/JPEG) auf Breite w verkleinern, auf hellem Grund (Kacheln) bzw. transparent → PNG
function shrink(buf, w, bg) {
  let R; try { R = require("@resvg/resvg-js").Resvg; } catch (e) { return null; }
  const png = buf[0] === 0x89, sz = png ? require("./print-bic.js").pngSize(buf) : jpgSize(buf); if (!sz) return null;
  const href = "data:image/" + (png ? "png" : "jpeg") + ";base64," + buf.toString("base64");
  return Buffer.from(new R('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + sz[0] + '" height="' + sz[1] + '">' + (bg ? '<rect width="100%" height="100%" fill="' + bg + '"/>' : "") + '<image width="' + sz[0] + '" height="' + sz[1] + '" xlink:href="' + href + '" href="' + href + '"/></svg>', { fitTo: { mode: "width", value: Math.min(w, sz[0]) }, background: "rgba(0,0,0,0)" }).render().asPng());
}
/* Fotos schlank ausliefern (Prüfbefund 18.12.2026: x-l.jpg der Kids-Buntstifte 3,9–7 MB als PNG, -c.png als 850-KB-JPEG, viele 500–900 KB): auf maxW Pixel
   verkleinern und als JPEG (ffmpeg, Qualität ~85, ohne sichtbaren Verlust) kodieren; PNG wird dabei mit resvg auf Weiß gelegt (Produktfotos auf weißem Grund).
   Fehlt ein Werkzeug (resvg/ffmpeg), bleibt das kleinste vorhandene Ergebnis – nie ein kaputtes Bild. Content-Type ergibt sich danach aus den Magic Bytes. */
const FFBIN = () => { if (process.env.FFMPEG_BIN) return process.env.FFMPEG_BIN; try { return require("ffmpeg-static") || ""; } catch (e) { return ""; } };
function toJpeg(buf, maxW) {
  const bin = FFBIN(); if (!bin) return Promise.resolve(null);
  return new Promise(resolve => {
    let p; try { p = require("child_process").spawn(bin, ["-v", "error", "-i", "pipe:0", "-vf", "scale='min(" + maxW + ",iw)':-2:flags=lanczos,format=yuvj420p", "-q:v", "3", "-frames:v", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1"], { stdio: ["pipe", "pipe", "ignore"] }); } catch (e) { return resolve(null); }
    const ch = [], t = setTimeout(() => { try { p.kill("SIGKILL"); } catch (e) { /* schon beendet */ } }, 20000);
    p.stdout.on("data", c => ch.push(c)); p.on("error", () => { clearTimeout(t); resolve(null); });
    p.on("close", code => { clearTimeout(t); const o = Buffer.concat(ch); resolve(code === 0 && o.length > 2 && o[0] === 0xFF && o[1] === 0xD8 ? o : null); });
    p.stdin.on("error", () => {}); p.stdin.end(buf);
  });
}
async function slimPhoto(buf, maxW) {
  if (!buf || !buf.length) return buf;
  const png = buf[0] === 0x89, sz = png ? require("./print-bic.js").pngSize(buf) : jpgSize(buf); if (!sz) return buf;
  if (!png && sz[0] <= maxW && buf.length <= 250e3) return buf;   // schon klein
  let src = buf;
  if (png) { const f = await RENDER(() => shrink(buf, maxW, "#ffffff")); if (f) src = f; else return buf; }   // Transparenz auf Weiß, gleich verkleinert
  const j = await FFJOB(() => toJpeg(src, maxW)).catch(() => null);
  return [buf, src, j].filter(Boolean).sort((a, b) => a.length - b.length)[0];
}
const FFJOB = sema(2), SLIM_V = "z1";   // SLIM_V: neuer Stand der Bildaufbereitung → Platten-Cache neu (Dateiname endet weiter auf BICV, sonst löscht bicPrewarm)
async function bicImage(key, file) {
  const it = BICAPI[key], m = String(file || "").match(/^([a-z0-9-]{1,60})-(c|i|u|s|t|l|p[0-5]|[vr][0-7])\.(png|jpg)$/); if (!it || !m) return null;
  const ck = key + "/" + file + "/" + BICV; if (BIMG.has(ck)) return BIMG.get(ck); if (BINF.has(ck)) return BINF.get(ck);
  const BIC = require("./print-bic.js"), c = it.colors.find(x => x.slug === m[1]) || (m[1] === "x" ? null : undefined), kind = m[2];
  if (c === undefined) return null;
  const dk = BDIR ? path.join(BDIR, key + "~" + file + "~" + SLIM_V + "~" + BICV) : "";
  const raw = async url => { if (!url) return null; if (BRAW.has(url)) return BRAW.get(url); const b = await FETCH(() => BIC.fetchBuf(url, 60000)); if (BRAW.size > 12) BRAW.clear(); BRAW.set(url, b); return b; };
  const job = (async () => {
    let out = null;
    if (dk) { try { out = await fs.promises.readFile(dk); } catch (e) { out = null; } }
    if (!out) {
      if (kind === "l") out = await slimPhoto(await raw(it.list), 1200);
      else if (/^p\d$/.test(kind)) out = await slimPhoto(await raw(it.imgs[+kind.slice(1)]), 1200);
      else if (kind === "t") { const src = c ? (cfgOf(c) || c.imp || c.unimp) : (it.list || it.imgs[0]); const b = await raw(src); out = b ? await RENDER(() => shrink(b, 360, c && cfgOf(c) ? "" : "#ffffff")) : null; }   // Kachel/Auswahl/Warenkorb: klein
      else if (!c) return null;
      else if (kind === "i") out = await slimPhoto(await raw(c.imp), 1200);
      else if (kind === "u") out = await slimPhoto(await raw(c.unimp), 1200);
      else if (kind === "s") { const s = bicSchemaSvg(key, c.slug); if (!s) return null;
        let Rv; try { Rv = require("@resvg/resvg-js").Resvg; } catch (e) { Rv = null; } if (!Rv) return null; out = Buffer.from(new Rv(s, { fitTo: { mode: "width", value: SCH } }).render().asPng()); }
      else { const b = await raw(c.cfg || (kind !== "c" && it.layout ? (it.colors.find(x => x.cfg) || {}).cfg : "")); if (!b) return null;   // Ansicht einer Farbe ohne eigenes Foto: Foto einer anderen Farbe (Form/Druckfläche stimmen)
        if (kind === "c") { const r = await RENDER(() => BIC.raster(b, 800)); out = r ? Buffer.from(r.png()) : await slimPhoto(b, 800); }   // Foto ohne Transparenz (JPEG): verkleinert als JPEG, Content-Type nach Inhalt
        else { const L = layOf(it), vi = +kind.slice(1); if (!L || !L.crops || !L.crops[vi]) return null; const cr = L.crops[vi];
          out = await RENDER(() => { const r = BIC.raster(b, 600, cr.crop, cr.clip); if (!r) return null; let o = Buffer.from(r.png());
            if (kind[0] === "r") { const R = require("@resvg/resvg-js").Resvg, href = "data:image/png;base64," + o.toString("base64");   // 90° im Uhrzeigersinn: oben (Kappe/Spitze) nach rechts
              o = Buffer.from(new R('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + r.h + '" height="' + r.w + '"><g transform="translate(' + r.h + ',0) rotate(90)"><image width="' + r.w + '" height="' + r.h + '" xlink:href="' + href + '" href="' + href + '"/></g></svg>', { background: "rgba(0,0,0,0)" }).render().asPng()); }
            return o; }); } }
      if (out && dk) fs.promises.writeFile(dk, out).catch(() => {});
    }
    if (!out) return null;
    const ct = out[0] === 0x89 ? "image/png" : out[0] === 0xFF ? "image/jpeg" : out.slice(0, 4).toString() === "RIFF" ? "image/webp" : "application/octet-stream";
    const res = { buf: out, ct }; let tot = 0; BIMG.forEach(v => { tot += v.buf.length; }); if (tot > 120e6 || BIMG.size > 600) BIMG.clear(); BIMG.set(ck, res); return res;
  })().finally(() => BINF.delete(ck));
  BINF.set(ck, job); return job;
}
// alle Bilder, die Shop/Kacheln/Designer brauchen, vorab erzeugen (nacheinander, mit Pausen; fertige liegen schon auf der Platte → schnell übersprungen)
let PREWARM = null;
function bicPrewarm(log) {
  if (PREWARM) return PREWARM; const v0 = BICV, files = [];
  if (BDIR) { try { fs.readdirSync(BDIR).forEach(f => { if (!f.endsWith("~" + BICV) || f.indexOf("~" + SLIM_V + "~") < 0) fs.unlink(path.join(BDIR, f), () => {}); }); } catch (e) { /* Ordner fehlt */ } }   // alte Stände löschen
  Object.keys(BICAPI).forEach(k => { if (FAM[k]) return; const it = BICAPI[k], M = MODELS[k];
    files.push([k, (hasPh(it.colors.find(c => c.slug === M.def)) ? M.def : "x") + "-t.png"]); if (it.list) files.push([k, "x-l.jpg"]);   // Listenbild (Feed, Seite) schon verkleinert bereit
    it.colors.forEach(c => { files.push([k, (hasPh(c) ? c.slug : "x") + "-t.png"]); const f = bicFile(it, c); if (/-c\.png$/.test(f)) files.push([k, f]); });
    const L = layOf(it); if (L && L.crops) L.crops.forEach((x, i) => { files.push([k, M.def + "-" + ((M.long || !isBic(k)) ? "r" : "v") + i + ".png"]); }); });
  const uniq = files.filter((x, i, a) => a.findIndex(y => y[0] === x[0] && y[1] === x[1]) === i);
  let n = 0, bad = 0; const t0 = Date.now();
  PREWARM = (async () => { for (const [k, f] of uniq) { if (BICV !== v0) break; try { const r = await bicImage(k, f); if (r) n++; else bad++; } catch (e) { bad++; } await new Promise(r => setTimeout(r, 40)); }
    if (log) log("BIC-Bilder vorab erzeugt: " + n + " von " + uniq.length + (bad ? ", " + bad + " ohne Bild" : "") + " in " + Math.round((Date.now() - t0) / 1000) + " s"); })().finally(() => { PREWARM = null; });
  return PREWARM;
}
const techDesc = (t, p, lg) => (t.full ? "Vollfarbig (Fotos und Farbverläufe möglich)" : t.colours ? t.colours + (t.colours === 1 ? " Druckfarbe" : " Druckfarben") + " als Sonderfarbe (Pantone) – jede Farbe deines Logos zählt" : "ohne Druckfarbe") +
  " · Fläche " + mmTxt(lg ? [t.h || p.h, t.w || p.w] : [t.w || p.w, t.h || p.h]) + (t.moq ? " · ab " + de(t.moq) + " Stück" : "") + (p.orig && p.orig !== p.name ? " · Lage laut Hersteller: " + p.orig : "");
function bicExcludes(it) {
  const P = it.pos, on = p => p.tech.map(t => t.slug), noAc = p => p.tech.filter(t => !t.ac.length).map(t => t.slug), out = [];
  it.excl.forEach(e => { const A = P.find(p => p.id === e[0]), B = P.find(p => p.id === e[1]); if (A && B) out.push([{ property: A.slug, options: on(A) }, { property: B.slug, options: on(B) }]); });
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = noAc(P[i]), b = noAc(P[j]); if (a.length && b.length) out.push([{ property: P[i].slug, options: a }, { property: P[j].slug, options: b }]); }   // zwei Positionen ohne Aufpreis-Staffel nicht kombinieren (Preis unklar)
  if (P.length > 1) out.push(P.map(p => ({ property: p.slug, options: ["ohne"] })));   // mindestens eine Position bedrucken
  return out;
}
function bicProduct(key, group) {
  const M = MODELS[key], it = BICAPI[key], lg = M.long, one = it.pos.length === 1;
  const props = [{ slug: "color", title: "Farbe", options: it.colors.map(c => ({ slug: c.slug, name: c.name, w: null, h: null, color: c.hex, color2: c.hex2 || undefined })) }]
    .concat(it.pos.map(p => ({ slug: p.slug, title: "Druck " + posLabel(p.name), options: (one ? [] : [{ slug: "ohne", name: "Ohne Druck", w: null, h: null }]).concat(p.tech.map(t => ({ slug: t.slug, name: t.name, w: null, h: null, desc: techDesc(t, p, lg) }))) })));
  const defaults = bicDefaults(key);   // gleiche Startausführung wie Familien/Feed (Druckart, die bei der Startmenge geht)
  const posTxt = it.pos.map(p => posLabel(p.name) + " " + mmTxt(lg ? [p.h, p.w] : [p.w, p.h])).join(", "), techs = []; it.pos.forEach(p => p.tech.forEach(t => { const n = t.name.replace(/ \d+ Farben?$/, ""); if (techs.indexOf(n) < 0) techs.push(n); }));
  const dimTxt = it.dims.filter(x => x > 0).map(x => String(x).replace(".", ",")).join(" × ");
  // Farbanzahl (Prüfbefund 18.12.2026: J25 „13 Farben“ im Text, „14 Farben“ in den Daten): Ausführung einer Familie zählt nur ihre eigenen Farben – und sagt das
  const ncT = it.colors.length + (it.colors.length === 1 ? " Farbe" : " Farben") + (M.fam ? " in dieser Ausführung" : "");
  const specs = [].concat(dimTxt ? [["Maße", dimTxt + " mm", "dims"]] : [], [["Druckflächen", posTxt, "area"], ["Druckarten", techs.join(", "), "print"]], M.feats.filter(f => f[0] !== "Maße").map(f => [f[0], f[1], "feat"]),
    [["Farben", ncT, "feat"], ["Mindestmenge", de(M.qty[0]) + " Stück" + (M.qty[2] > 1 ? ", dann in " + M.qty[2] + "er-Schritten" : ""), "qty"], ["Lieferzeit", "voraussichtlich " + M.lead + " ab Bestellung", "lead"]]);
  // eigener deutscher Text aus den Produktdaten (Simon 17.12.2026: KI/SEO – nicht nur die teils dünne/englische Herstellerbeschreibung)
  const bk = bicKat(key), kind = bk === "feuerzeuge" ? "Werbefeuerzeug" : bk === "notizbuch" ? "Notizbuch" : bk === "bleistifte" ? "Bleistift" : bk === "kids-buntstifte" ? "Buntstifte-Set" : "Werbe-Kugelschreiber";
  const lead = M.short + " mit deinem Logo bedruckt – ein " + kind + (bicHasBrand(it) ? " der Marke BIC" : "") + " für Firmen, Vereine und Events." + (dimTxt ? " Maße " + dimTxt + " mm" + (it.weight ? ", Gewicht ca. " + String(it.weight).replace(".", ",") + " g" : "") + "." : "") +
    " Bedruckbar " + (it.pos.length === 1 ? "auf der Fläche " : "auf " + it.pos.length + " Flächen: ") + posTxt + " – per " + techs.join(", ") + "." + (it.materials.length ? " Material: " + it.materials.join(", ") + "." : "") +
    " " + ncT + ", ab " + de(M.qty[0]) + " Stück" + (it.boxOf ? " (geliefert in Boxen à " + it.boxOf + " Stück – bestellt wird in ganzen Boxen)" : "") + ", Preisstaffeln ab " + M.tiers.map(t => de(t)).join(", ") + " Stück. Lieferung voraussichtlich " + M.lead + "; vor dem Druck wird dein Logo geprüft und ein Korrekturabzug erstellt.";
  const about = lead + "\n" + (it.desc ? "Vom Hersteller: " + it.desc + "\n" : "") + "- Druckflächen: " + posTxt + "\n- Druckarten: " + techs.join(", ") + "\n- " + ncT + "\n- ab " + de(M.qty[0]) + " Stück" + (it.boxOf ? " (Boxen à " + it.boxOf + ")" : "") +
    "\n- Lieferung voraussichtlich " + M.lead + " nach der Bestellung – vor dem Druck wird dein Logo mit einem Korrekturabzug geprüft\n\nDie Abbildungen dienen nur zur Visualisierung – Farben und Details können vom Original abweichen." + (bicHasBrand(it) ? " BIC® ist eine eingetragene Marke der Société BIC." : "");
  const imgs = {}; it.colors.forEach(c => { imgs[c.slug] = bicGallery(key, c.slug); });
  return { key, title: M.title, icon: M.icon, desc: M.desc, group, kind: "promo", generic: false, designer: false, safe: 0, sku: "fs-" + key, own: true, ownMarkup: M.markup, ownDays: M.days, bic: true, added: "2026-12-17",
    bleed: 0, dpi: 300, specs, props, tiers: M.tiers.slice(), qty: [{ pm: null, summary: M.tiers.slice(), ranges: [{ min: M.qty[0], max: M.qty[1], step: M.qty[2] }] }], urgency: [], fixed: {}, auto: {}, omitAlt: {}, excludes: bicExcludes(it),
    dims: null, dimsArea: false, sizeLabel: dimTxt ? dimTxt + " mm" : "", custom: null, sizes: null, positions: null, methods: null, maxCopies: M.qty[1], maxDesigns: null, areaProp: null, areas: {}, printArea: M.area.slice(),
    defaults, white: null, cat: { main: group, sub: M.writing ? "writing" : "" }, start: { copies: startQty(key), sel: Object.assign({}, defaults) },
    img: bicThumb(key, M.def), images: imgs[M.def], bicImgs: imgs, bicTh: Object.fromEntries(it.colors.map(c => [c.slug, bicThumb(key, c.slug)])), bicView: "/print/bic/" + key + "/{c}-{v}.png?v=" + BICV, about, summary: M.desc, mock: null, glb: null,
    bicNoPh: it.colors.filter(c => !hasPh(c)).map(c => c.slug), proof: true };   // bicNoPh: Farben ohne eigenes Foto → Shop zeigt das Farbfeld; proof: BIC-Aufträge immer mit Korrekturabzug (bicBody)
}
/* Familien-Produkt: oben „Ausführung“ (alle Varianten), darunter Farben und Druckpositionen aller Varianten vereint; Ausschlussregeln je Ausführung sperren,
   was es dort nicht gibt (Farbe, Position, Technik), plus die Regeln der Variante selbst. Preis/Positionen/Designer/Bestellung rechnen über famSel mit der Variante. */
function famProduct(key, group) {
  const F = FAM[key], M = MODELS[key], dv = F.vars.find(v => v.slug === F.def), allP = F.props;
  const opt = (pr, slug) => (pr.opts.find(o => o.slug === slug) || {}).name || slug;
  const props = [{ slug: "ausfuehrung", title: "Ausführung", options: F.vars.map(v => ({ slug: v.slug, name: v.name, w: null, h: null, img: bicThumb(v.key, MODELS[v.key].def) })) },
    { slug: "color", title: "Farbe", options: F.colors.map(c => ({ slug: c.slug, name: c.name, w: null, h: null, color: c.hex, color2: c.hex2 || undefined })) }]
    .concat(allP.map(pr => ({ slug: pr.slug, title: pr.title, options: [{ slug: "ohne", name: "Ohne Druck", w: null, h: null }].concat(pr.opts.map(o => ({ slug: o.slug, name: opt(pr, o.slug), w: null, h: null }))) })));
  const ex = [];
  F.vars.forEach(v => { const it = BICAPI[v.key], A = { property: "ausfuehrung", options: [v.slug] }, mine = {};
    it.pos.forEach(p => { mine[v.pmap[p.id]] = p; });
    const noCol = F.colors.filter(c => !it.colors.some(x => x.slug === c.slug)).map(c => c.slug); if (noCol.length) ex.push([A, { property: "color", options: noCol }]);
    allP.forEach(pr => { const p = mine[pr.slug], miss = pr.opts.map(o => o.slug).filter(s => !p || !p.tech.some(t => t.slug === s)); if (miss.length) ex.push([A, { property: pr.slug, options: miss }]);
      if (p && it.pos.length === 1) ex.push([A, { property: pr.slug, options: ["ohne"] }]); });
    bicExcludes(it).forEach(r => ex.push([A].concat(r.map(c => ({ property: v.pmap[(it.pos.find(p => p.slug === c.property) || {}).id] || c.property, options: c.options }))))); });
  const dsel = famDefaults(key, dv);
  const imgs = {}, th = {}; F.vars.forEach(v => { BICAPI[v.key].colors.forEach(c => { imgs[v.slug + "|" + c.slug] = bicGallery(v.key, c.slug).slice(0, 3); th[v.slug + "|" + c.slug] = bicThumb(v.key, c.slug); }); });
  const dimTxt = (k) => BICAPI[k].dims.filter(x => x > 0).map(x => String(x).replace(".", ",")).join(" × ");
  const specs = [["Ausführungen", F.vars.map(v => v.name).join(", "), "feat"], ["Farben", F.colors.length + (F.colors.length === 1 ? " Farbe" : " Farben") + " (je nach Ausführung)", "feat"], ["Druckflächen", "je nach Ausführung – " + BICAPI[dv.key].pos.map(p => posLabel(p.name) + " " + mmTxt(M.long ? [p.h, p.w] : [p.w, p.h])).join(", ") + " (" + dv.name + ")", "area"],
    ["Mindestmenge", "ab " + de(M.qty[0]) + " Stück (je nach Ausführung)", "qty"], ["Lieferzeit", "voraussichtlich " + M.lead + " ab Bestellung", "lead"]].concat(dimTxt(dv.key) ? [["Maße", dimTxt(dv.key) + " mm (" + dv.name + ")", "dims"]] : []);
  const about = F.title + " mit deinem Logo – " + F.vars.length + " Ausführungen in einem Produkt: " + F.vars.map(v => v.name).join(", ") + ".\n- Ausführung, Farbe, Druckposition(en) und Druckart wählst du im Konfigurator – der Preis passt sich sofort an\n- ab " + de(M.qty[0]) + " Stück (je nach Ausführung)\n- Lieferung voraussichtlich " + M.lead + " nach der Bestellung – vor dem Druck wird dein Logo mit einem Korrekturabzug geprüft\n" +
    (BICAPI[dv.key].desc ? "\n" + dv.name + ": " + BICAPI[dv.key].desc + "\n" : "") + "\nDie Abbildungen dienen nur zur Visualisierung – Farben und Details können vom Original abweichen." + (M.brandName ? " BIC® ist eine eingetragene Marke der Société BIC." : "");
  return { key, title: M.title, icon: M.icon, desc: M.desc, group, kind: "promo", generic: false, designer: false, safe: 0, sku: "fs-" + key, own: true, ownMarkup: M.markup, ownDays: M.days, bic: true, bicFam: true, added: "2026-12-17",
    bleed: 0, dpi: 300, specs, props, tiers: M.tiers.slice(), qty: [{ pm: null, summary: M.tiers.slice(), ranges: [{ min: M.qty[0], max: M.qty[1], step: M.qty[2] }] }], urgency: [], fixed: {}, auto: {}, omitAlt: {}, excludes: ex,
    dims: null, dimsArea: false, sizeLabel: "", custom: null, sizes: null, positions: null, methods: null, maxCopies: M.qty[1], maxDesigns: null, areaProp: null, areas: {}, printArea: M.area.slice(),
    defaults: dsel, white: null, cat: { main: group, sub: M.writing ? "writing" : "" }, start: { copies: startQty(key), sel: Object.assign({}, dsel) },
    img: bicThumb(dv.key, MODELS[dv.key].def), images: bicGallery(dv.key, MODELS[dv.key].def), bicImgs: imgs, bicTh: th, bicView: "/print/bic/" + dv.key + "/{c}-{v}.png?v=" + BICV, about, summary: M.desc, mock: null, glb: null,
    bicNoPh: [].concat.apply([], F.vars.map(v => BICAPI[v.key].colors.filter(c => !hasPh(c)).map(c => v.slug + "|" + c.slug))), proof: true,
    vars: F.vars.map(v => ({ slug: v.slug, name: v.name, key: v.key })), varAbout: Object.fromEntries(F.vars.map(v => [v.slug, bicProduct(v.key, group).about])) };   // „Mehr zum Produkt“ je Ausführung
}
function famDefaults(key, v) { const F = FAM[key], it = BICAPI[v.key], d0 = bicDefaults(v.key), d = { ausfuehrung: v.slug, color: d0.color };
  F.props.forEach(pr => { d[pr.slug] = "ohne"; }); it.pos.forEach(p => { d[v.pmap[p.id]] = d0[p.slug]; }); return d; }
const famStart = (key, vs) => { const F = FAM[key], v = F && (F.vars.find(x => x.slug === vs) || F.vars.find(x => x.slug === F.def)); return v ? famDefaults(key, v) : {}; };
// alte Einzeladresse einer Variante → Familie mit vorgewählter Ausführung
const famRedirect = k => { const M = MODELS[k]; return M && M.fam && FAM[M.fam] ? { key: M.fam, ausf: M.famVar } : null; };
// J26/J23 mit API-Daten: gleiche Auswahl (Druck/Druckfarben) und Kundenpreise, aber Farben, Fotos und Designer von BIC
function bicLighter(key, group, P) {
  const M = MODELS[key], it = BICAPI[key], imgs = {}; it.colors.forEach(c => { imgs[c.slug] = bicGallery(key, c.slug).concat([imgUrl0(key, "mass")]); });
  P.props[0] = { slug: "color", title: "Gehäusefarbe", options: it.colors.map(c => ({ slug: c.slug, name: c.name, w: null, h: null, color: c.hex, color2: c.hex2 || undefined })) };
  P.defaults = Object.assign({}, P.defaults, { color: M.def }); P.img = bicThumb(key, M.def); P.images = imgs[M.def]; P.bicImgs = imgs; P.bicTh = Object.fromEntries(it.colors.map(c => [c.slug, bicThumb(key, c.slug)])); P.bicView = "/print/bic/" + key + "/{c}-{v}.png?v=" + BICV;
  P.bicNoPh = it.colors.filter(c => !hasPh(c)).map(c => c.slug); P.proof = !!viaBic(M.calc);   // Farbfeld ohne eigenes Foto; über BIC bestellt → immer Korrekturabzug
  P.mock = null; P.glb = null; P.about = String(P.about || "").replace(/ und die 3D-Ansicht/, "").replace(/\d+ Gehäusefarben/, it.colors.length + " Gehäusefarben");
  return P;
}

// Kategorie im Shop-Vormenü / auf den Landingpages (gleiche Regel wie print/app.js BIC_KAT): Feuerzeuge, Kids Buntstifte, Kugelschreiber (Rest inkl. Marker/Tipp-Ex), Bleistifte, Notizbuch
function bicKat(key) { const t = key + " " + ((MODELS[key] && MODELS[key].title) || ""); return /feuerzeug/i.test(t) ? "feuerzeuge" : /buntstift/i.test(t) ? "kids-buntstifte" : /bleistift/i.test(t) ? "bleistifte" : /notizbuch|partner/i.test(t) ? "notizbuch" : "kugelschreiber"; }
// sichtbare BIC-Produkte (Familien, Einzelprodukte, J26/J23) – ohne interne Varianten
const bicShopKeys = () => KEYS.filter(k => BICAPI[k] && !famOf(k));
// Lieferländer (Simon 17.12.2026): BIC-Produkte in alle Shop-Länder außer Deutschland und Spanien (BIC liefert aus Spanien – kein Dreiecksgeschäft), dazu nur Länder aus
// onlyAvailableInCountries der Ausführung; Cricket (Gaschnitz) vorerst nur Österreich; Caps (Printful) wie bisher. Rückgabe: Fehlertext oder ""
const BIC_NO_CC = { DE: "Deutschland", ES: "Spanien" };
function ownCountryErr(key, sel, cc) {
  cc = String(cc || "").toUpperCase(); if (!cc || cc === "AT" || !MODELS[key]) return "";
  if (/^feuerzeug-cricket/.test(key)) return "Dieses Feuerzeug liefern wir derzeit nur innerhalb Österreichs";
  if (!BICAPI[key]) return "";
  if (BIC_NO_CC[cc]) return "BIC-Produkte liefern wir derzeit nicht nach " + BIC_NO_CC[cc];
  const fs = famSel(key, sel), it = fs ? BICAPI[fs.vkey] : BICAPI[key];
  return it && Array.isArray(it.only) && it.only.length && it.only.indexOf(cc) < 0 ? "Dieses Produkt ist für dieses Lieferland leider nicht erhältlich" : "";
}
const capFront = (key, sel) => isDtf(key, sel) ? MODELS[key].dtf.area.slice() : MODELS[key] ? MODELS[key].area.slice() : null;
module.exports = { pfParsePrices, pfParseAvail, pfSet, capAvailErr, pfState, capActive, cfgPartial, varDesc, startQty, BIC_ABROAD, bicKat, bicShopKeys, ownCountryErr, BIC_NO_CC,bicCacheDir, bicPrewarm, bicThumb, FAM, isFam, famOf, famSel, famRedirect, famStart, bicSet, bicOf, isBic, isLighter, bicPick, bicCost, bicPositions, bicLines, bicImage, bicImgUrl, bicSchemaSvg, bicVersion: () => BICV, colorHex, CAP_TPL, isDtf, capFront, THREADS, STICK_RULES, CAP_EXTRA_POS, CAP_EXTRA_AREA, capExtras, capViews, SUPPLIER, MODELS, KEYS, COLORS, CAPCOLS, PURCHASE, SETUP, isOwn, isCap, supplierOf, brandName, colorName, markupFor, cost, product, svg, png, photo, glb, hasPhoto, mockOf, orderInfo, orderText, colorOf, imgUrl };
