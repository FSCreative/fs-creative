/* Attrappen für den Druckshop-Test: Print.com-API, Mollie, VIES und Mailserver in EINEM lokalen HTTP-Server (Pfad-Präfixe).
   /pc/…    Print.com (PRINTCOM_BASE=http://127.0.0.1:<port>/pc)
   /mollie/… Mollie v2   (PRINT_MOLLIE_BASE=http://127.0.0.1:<port>/mollie)
   /vies/…   VIES REST   (VIES_URL=http://127.0.0.1:<port>/vies)
   /mail/api/send        (MAIL_API_URL=http://127.0.0.1:<port>/mail/api/mails)
   Alle Anfragen werden protokolliert; die echten Dienste werden nie angesprochen. */
"use strict";
const http = require("http");

const CATS = { businesscards: ["paper-print", "cards-envelopes"], flyers: ["paper-print", "flyers-folders-posters"], posters: ["paper-print", "flyers-folders-posters"], folders: ["paper-print", "flyers-folders-posters"], stickers: ["stickers-tapes", "stickers"],
  rollupbanners: ["outdoor-advertising", "roller-banners"], "pvc-510": ["materials-samples", "banner"], "t-shirt-budget-5": ["clothing-textile", "clothing", "clothing-per-type", "t-shirts"], "pen-apollo-hardcolor": ["gifts-merchandise-promotional", "writing"], blocknotes: ["paper-print", "cards-envelopes"], notepads: ["paper-print", "office-print"] };
function product(sku, props, bleed, excludes, extra) { return Object.assign({ sku, bleed, category: CATS[sku], properties: props, excludes: excludes || [[{ property: "material", options: ["400gr_uncoated"] }, { property: "finish", options: ["gloss_laminate"] }]] }, extra || {}); }
const opt = (slug, name, extra) => Object.assign({ slug, name, nullable: false }, extra || {});
const copies = arr => ({ slug: "copies", title: "Auflage", locked: false, required: true, options: arr.map(n => opt(String(n), String(n))) });
const urgency = { slug: "urgency", title: "Lieferzeit", locked: false, required: false, options: [opt("standard", "Standard"), opt("quick", "Schnell"), opt("urgent", "Express")] };
const PRODUCTS = {
  businesscards: product("businesscards", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("85x55", "85 × 55 mm", { width: "85", height: "55" }), opt("85x85", "85 × 85 mm", { width: "85", height: "85" })] },
    { slug: "material", title: "Papier", locked: false, required: true, options: [opt("350gr_mc", "350 g Bilderdruck matt"), opt("400gr_uncoated", "400 g Naturpapier")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("40", "Einseitig 4/0"), opt("44", "Beidseitig 4/4")] },
    { slug: "finish", title: "Veredelung", locked: false, required: false, options: [opt("none", "Keine"), opt("gloss_laminate", "Glanzfolie")] },
    { slug: "printingmethod", title: "Druckverfahren", locked: false, required: true, options: [opt("digital", "Digital"), opt("offset", "Offset")] },
    { slug: "clean_cut", title: "Clean cut", locked: true, required: false, options: [opt("no", "Nein")] },
    copies([50, 100, 250, 500, 1000, 2500]), urgency], 2),
  flyers: product("flyers", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("a6", "A6"), opt("a5", "A5"), opt("a4", "A4")] },
    { slug: "material", title: "Papier", locked: false, required: true, options: [opt("135gr_mc", "135 g Bilderdruck")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("40", "4/0"), opt("44", "4/4")] },
    copies([100, 250, 500, 1000]), urgency], 3),
  // wie live: Offset/Digital wird nicht gewählt (Pflicht, automatisch), 170 g matt geht nur digital, 1/0 Pantone nur Offset, A2 nicht auf 90 g Bankpost
  posters: product("posters", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("a1", "A1", { width: "594", height: "841" }), opt("a2", "A2 - 420 x 594 mm", { width: "420", height: "594" }), opt("custom", "custom")] },
    { slug: "material", title: "Papier", locked: false, required: true, options: [opt("90gr_bankpost", "90 g/m² Bankpostpapier holzfrei"), opt("170gr_silk_mc", "170 g/m² Bilderdruckpapier matt"), opt("135gr_mc", "135 g/m² Bilderdruckpapier glänzend")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("10", "1/0 Pantone Schwarz"), opt("40", "4/0"), opt("44", "4/4")] },
    { slug: "finish", title: "Veredelung", locked: false, required: false, options: [opt("none", "Keine"), opt("gloss_laminate", "Glanzfolie")] },
    { slug: "printingmethod", title: "Druckverfahren", locked: false, required: true, options: [opt("offset", "Offset"), opt("digital", "Digital")] },
    copies([1, 2, 5, 10]), urgency], 3, [
    [{ property: "material", options: ["170gr_silk_mc"] }, { property: "printingmethod", options: ["offset"] }],
    [{ property: "printtype", options: ["10"] }, { property: "printingmethod", options: ["digital"] }],
    [{ property: "size", options: ["a2"] }, { property: "material", options: ["90gr_bankpost"] }],
    [{ property: "finish", options: ["gloss_laminate"] }, { property: "printtype", options: [10, 44] }]]),
  folders: product("folders", [
    { slug: "size", title: "Format (gefalzt)", locked: false, required: true, options: [opt("1/3_a4", "1/3 A4 - 99 x 210 mm", { width: "99", height: "210" }), opt("a5", "A5 - 148 x 210 mm", { width: "148", height: "210" })] },
    { slug: "fold", title: "Falzart", locked: false, required: true, options: [opt("wikkel_6", "6-seitiger Wickelfalz"), opt("single_4", "Einbruchfalz Links"), opt("luik_6", "6-seitiger Fensterfalz"), opt("cross_8", "8-seitiger Zweibruch-Kreuzfalz")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("44", "4/4")] },
    copies([50, 100, 250]), urgency], 3),
  stickers: product("stickers", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("50x50", "50 × 50 mm", { width: "50", height: "50" })] },
    { slug: "shape", title: "Form", locked: false, required: true, options: [opt("round", "Rund"), opt("square", "Eckig")] },
    copies([50, 100]), urgency], 2),
  rollupbanners: product("rollupbanners", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("85x200", "85 × 200 cm", { width: "850", height: "2000" })] },
    copies([1, 2, 3]), urgency], 5),
  // Banner in Wunschgröße (size custom + width/height in mm)
  "pvc-510": product("pvc-510", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("100_x100_cm", "100 x 100 cm"), opt("custom", "Individuell")] },
    { slug: "material", title: "Material", locked: false, required: true, options: [opt("510gr_pvc", "510 g PVC Frontlit")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("40", "4/0")] },
    { slug: "printingmethod", title: "Druckverfahren", locked: false, required: true, options: [opt("lfp_latex_320", "Latex")] },
    { slug: "all_sides_equal_finish", title: "Alle Seiten gleich", locked: false, required: true, options: [opt("no", "Nein"), opt("yes", "Ja")] },
    ...["left", "right", "top", "bottom"].map(x => ({ slug: "finish_" + x, title: "Konfektion " + x, locked: false, required: true, options: [opt("none", "Keine"), opt("trimmed", "Trimmed"), opt("hemmed", "Hemmed"), opt("hem_eyelets_50", "Hem + eyelets 50"), opt("hem_eyelets_30", "Hem + eyelets 30"), opt("pole_pocket", "Pole pocket")] })),
    copies([1, 2, 3, 4, 5, 10]), urgency], 40, []),
  "t-shirt-budget-5": product("t-shirt-budget-5", [
    { slug: "brand_name", title: "Marke", locked: false, required: true, options: [opt("fotl_original_t", "Fruit of the Loom Original T")] },
    { slug: "material", title: "Material", locked: false, required: true, options: [opt("145gr_cotton", "145 g Baumwolle")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("variable", "Variabel")] },
    { slug: "quality_level", title: "Qualität", locked: false, required: true, options: [opt("budget", "Budget")] },
    { slug: "size", title: "Größe", locked: false, required: true, options: [opt("t_shirt_nul_price", "T-Shirt")] },
    { slug: "individually_sealed", title: "Einzeln verpackt", locked: false, required: true, options: [opt("yes", "Ja"), opt("no", "Nein")] },
    { slug: "printingmethod", title: "Druckverfahren", locked: false, required: true, options: [opt("heat_transfer", "Transfer"), opt("screen_printing", "Siebdruck")] },
    { slug: "color_textile", title: "Farbe", locked: false, required: true, options: [opt("white_tshirt_fotl_original", "Weiß"), opt("black_tshirt_fotl_original", "Schwarz")] },
    { slug: "textile_sizes", title: "Größe", locked: false, required: true, options: ["s", "m", "l", "xl", "xxl"].map(x => opt(x, x.toUpperCase())) },
    { slug: "positions_chest", title: "Brust", locked: false, required: false, options: [opt("transfer", "Transfer"), opt("1pms", "1 Farbe"), opt("2pms", "2 Farben")] },
    { slug: "positions_back", title: "Rücken", locked: false, required: false, options: [opt("transfer", "Transfer"), opt("1pms", "1 Farbe")] },
    { slug: "positions_front", title: "Vorne", locked: false, required: false, options: [opt("transfer", "Transfer"), opt("1pms", "1 Farbe")] },
    { slug: "positions_sleeve_left", title: "Ärmel links", locked: false, required: false, options: [opt("transfer", "Transfer")] },
    copies([1, 2, 3, 5, 10, 15, 25, 50, 100, 250, 500, 1000]), urgency], 0, [[{ property: "color_textile", options: ["white_tshirt_fotl_original"] }, { property: "textile_sizes", options: ["xxl"] }]]),
  "pen-apollo-hardcolor": product("pen-apollo-hardcolor", [
    { slug: "color", title: "Farbe", locked: false, required: true, options: [opt("blue", "Blau"), opt("red", "Rot"), opt("black", "Schwarz")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("00", "Ohne Druck"), opt("40", "4/0")] },
    { slug: "printingmethod", title: "Druckverfahren", locked: false, required: true, options: [opt("digital_uv", "Digital UV")] },
    { slug: "printing_size", title: "Druckfläche", locked: true, required: true, options: [opt("70_x_6_mm", "70 x 6 mm")] },
    copies([50, 150, 500, 2500]), urgency], 0, []),
  // allgemeines (nicht kuratiertes) Produkt
  // allgemeines Produkt wie live: freie Größe (customSizes), Mengen über rangeSets je Druckverfahren, Reihenfolge über propertyGroups
  // Notizblock mit Deckblatt (Umschlag als eigene Datei, 12.11.2026)
  blocknotes: product("blocknotes", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("a5", "A5")] },
    { slug: "material", title: "Papier", locked: false, required: true, options: [opt("80gr_hvo", "80 g Offset")] },
    { slug: "sheets_per_block", title: "Blätter", locked: false, required: true, options: [opt("50s", "50 Blatt")] },
    { slug: "binding_edge", title: "Bindeseite", locked: false, required: true, options: [opt("binding_top", "oben")] },
    { slug: "printtype", title: "Druck", locked: false, required: true, options: [opt("40", "Einseitig farbig (4/0)")] },
    { slug: "cover_material", title: "Umschlag", locked: false, required: true, options: [opt("none_cover", "Ohne"), opt("170gr_silk_mc", "Softcover 170 g")] },
    { slug: "printtype_cover", title: "Druck Umschlag", locked: false, required: true, options: [opt("00", "Unbedruckt"), opt("40", "Einseitig farbig (4/0)")] },
    copies([100, 250]), urgency], 2),
  notepads: product("notepads", [
    { slug: "size", title: "Format", locked: false, required: true, options: [opt("a5", "A5"), opt("a6", "A6"), opt("custom", "Eigene Größe", { customSizes: { minWidth: 50, minHeight: 50, maxWidth: 210, maxHeight: 297 } })] },
    { slug: "material", title: "Papier", locked: false, required: true, options: [opt("90gr_offset", "90 g Offset")] },
    { slug: "sheets", title: "Blätter", locked: false, required: true, options: [opt("50", "50 Blatt", { description: "<p>50 Blatt je Block</p>" }), opt("25", "25 Blatt", { description: "<p>25 Blatt je Block.</p><p>Die Druckdatei bitte mit 3 mm Beschnitt anlegen. Mehr dazu in unserer Wissensbasis.</p>" })] },
    { slug: "glue", title: "Leimung", locked: false, required: true, viewMode: { reseller: "hidden" }, options: [opt("top", "oben"), opt("left", "links")] },
    { slug: "backing", title: "Rückkarton", locked: false, required: false, options: [opt("none", "ohne"), opt("grey", "grau")] },
    { slug: "summary_image", title: "Bild", locked: false, required: false, options: [opt("x", "x"), opt("y", "y")] },
    { slug: "printingmethod", title: "Druckverfahren", locked: false, required: true, options: [opt("offset", "Offset"), opt("digital", "Digital")] },
    { slug: "copies", title: "Auflage", locked: false, required: true, options: [], rangeSets: [{ summary: [25, 50, 100], options: [{ steps: 1, min: 10, max: 100 }], printingmethod: "digital" }, { summary: [250, 500], options: [{ steps: 250, min: 250, max: 1000 }], printingmethod: "offset" }] }, urgency], 3, [],
    { propertyGroups: [{ columnWidth: { reseller: "default" }, properties: [{ slug: "sheets" }, { slug: "size" }] }, { columnWidth: { reseller: "hidden" }, properties: [{ slug: "backing" }] }] }),
};
const LIST = [{ sku: "businesscards", titleSingle: "Visitenkarte", titlePlural: "Visitenkarten", active: true }, { sku: "flyers", titleSingle: "Flyer", titlePlural: "Flyer", active: true }, { sku: "posters", titlePlural: "Posters", active: true }, { sku: "folders", titlePlural: "Folder", active: true }, { sku: "stickers", titlePlural: "Stickers", active: true }, { sku: "rollupbanners", titlePlural: "Roll-up Banner", active: true }, { sku: "socks", titlePlural: "Socken", active: true },
  { sku: "pvc-510", titlePlural: "PVC Banner", active: true }, { sku: "t-shirt-budget-5", titlePlural: "T-Shirts", active: true }, { sku: "pen-apollo-hardcolor", titlePlural: "Kugelschreiber", active: true },
  { sku: "blocknotes", titleSingle: "Notizblock", titlePlural: "Notizblöcke", active: true }, { sku: "notepads", titleSingle: "Notizblock", titlePlural: "Notizblöcke", active: true }, { sku: "beachflags", titlePlural: "Beachflags", active: true }, { sku: "mentos-rolls", titlePlural: "Mentos", active: true }, { sku: "aluminium-signs", titlePlural: "Alu-Schilder", active: true },
  { sku: "cardboard-boxes", titlePlural: "Kartons", active: true }, { sku: "umbrellas", titlePlural: "Regenschirme", active: true }, { sku: "tablecloths", titlePlural: "Tischdecken", active: true }, { sku: "inactive-thing", titlePlural: "Alt", active: false }];
// Print.com-Verhalten nachbilden: Ausschlussregel trifft zu, wenn ALLE Bedingungen einer Regel zutreffen; nicht mitgeschickte Eigenschaften mit Standardwert
// (pd.implied, z. B. personalize = none) zählen wie mitgeschickt
const hit = (pd, o) => { o = Object.assign({}, pd.implied || {}, o); return (pd.excludes || []).some(r => r.length && r.every(x => o[x.property] != null && x.options.map(String).indexOf(String(o[x.property])) > -1)); };

// opts.products / opts.list: zusätzliche Produkte für einzelne Tests (z. B. Weihnachtsabteilung); pd.needs = Eigenschaften, ohne die Print.com keinen Preis liefert
module.exports = function createMocks(opts) {
  const PRODUCTS2 = Object.assign({}, PRODUCTS, (opts && opts.products) || {}), LIST2 = LIST.concat((opts && opts.list) || []);
  const state = { log: [], orders: [], payments: {}, refunds: [], mails: [], pcOrderStatus: "ACCEPTEDBYSUPPLIER", price: { salesPrice: 20, shipping: 5 }, vies: { DE123456789: true, ATU12345678: true } };
  const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  const server = http.createServer((req, res) => {
    let raw = ""; req.setEncoding("utf8");
    req.on("data", c => (raw += c));
    req.on("end", () => {
      const u = new URL(req.url, "http://x"), p = u.pathname, m = req.method;
      let body = null; try { body = raw ? JSON.parse(raw) : null; } catch (e) { body = raw; }
      state.log.push({ method: m, path: p, auth: req.headers.authorization || "", body, lang: req.headers["accept-language"] || "" });
      let mm;
      if (p.indexOf("/pc/") === 0) {
        if (req.headers.authorization !== "PrintApiKey pc-test-key") return send(res, 401, { message: "unauthorized" });
        const q = p.slice(3);
        if (m === "GET" && q === "/products") return send(res, 200, LIST2);
        if (m === "GET" && (mm = q.match(/^\/products\/([\w-]+)$/))) return PRODUCTS2[mm[1]] ? send(res, 200, PRODUCTS2[mm[1]]) : send(res, 404, { message: "not found" });
        if (m === "POST" && (mm = q.match(/^\/products\/([\w-]+)\/price$/))) { const pd0 = PRODUCTS2[mm[1]]; if (!pd0) return send(res, 404, { message: "nope" }); if (hit(pd0, body.options || {})) return send(res, 400, { message: "Invalid combination of options" });
          if ((pd0.needs || []).some(k => (body.options || {})[k] == null)) return send(res, 400, { errorMessage: "[400] no supplier prices found for input" }); const sp = state.priceOf ? state.priceOf(mm[1], body.options || {}) : state.price.salesPrice; return send(res, 200, { includes: {}, prices: { salesPrice: sp, productPrice: sp, normalPrice: state.price.normalPrice || sp, discountPercentage: state.price.disc || 0, urgencyPrice: 0, deliveryPromisePrice: 0, deliveryPromisePremiumPrice: 0, agreementPriceType: "none" } }); }
        if (m === "POST" && q === "/shipping/shipping-possibilities" && state.possOf) return send(res, 200, { results: [{ deliveryDate: "", possibilities: state.possOf(body.item.options.urgency || "standard", body) }] });
        if (m === "POST" && q === "/shipping/shipping-possibilities") return send(res, 200, { results: [{ deliveryDate: "2026-10-22", possibilities: [
          { carrier: "DPD", method: "DPD_B2C", deliveryDate: state.dateOf ? state.dateOf(body.item.options.urgency || "standard") : "2026-10-22", pickupDate: "2026-10-20", urgency: body.item.options.urgency || "standard", price: { base: state.price.shipping, cost: state.price.shipping, urgency: 0 }, reliability: 1, submission: "x", transitDuration: 2, allowedDeliveryPromises: [0] },
          { carrier: "UPS", method: "UPS_EXPRESS", deliveryDate: "2026-10-21", pickupDate: "2026-10-20", urgency: body.item.options.urgency || "standard", price: { base: 19, cost: 19, urgency: 0 }, reliability: 1, submission: "x", transitDuration: 1, allowedDeliveryPromises: [0] }] }] });
        if (m === "POST" && q === "/orders") { const nr = String(6000000 + state.orders.length + 1); state.orders.push(body); const ord = { orderNumber: nr, orderTotal: 25, grandTotal: 30, status: "ORDERRECEIVED", items: [{ orderNumber: nr, status: "ORDERRECEIVED" }] }; if (state.orderWrap) ord.items = (body.items || []).map(it => ({ orderNumber: nr, status: "ORDERRECEIVED", customerReference: it.customerReference, grandTotal: 11.5 }));
          return send(res, 200, state.orderWrap ? { order: ord } : { page: 1, pagesize: 1, results: [ord] }); }
        if (m === "GET" && (mm = q.match(/^\/orders\/(\d+)$/))) return send(res, 200, { page: 1, pagesize: 1, results: [{ orderNumber: mm[1], status: state.pcOrderStatus, items: [{ status: state.pcOrderStatus }], shipments: state.pcOrderStatus === "SHIPPED" ? [{ shipmentId: 1, shipmentNumber: "S1", orderItemNumbers: ["1"], tracks: [{ id: 1, trackUrl: "https://tracking.example/abc123", reference: "abc123", addressId: "1", combined: false, shipmentId: 1 }] }] : [] }] });
        return send(res, 404, { message: "mock: unbekannt " + m + " " + q });
      }
      if (m === "GET" && p === "/cms/index.json") return send(res, 200, [{ langCode: "nl", fileName: "nl_cms-x.json" }, { langCode: "de", fileName: "de_cms-test.json" }, { langCode: "fr", fileName: "fr_cms-test.json" }]);
      if (m === "GET" && p === "/cms/de_cms-test.json") return send(res, 200, require("./print-cms-fixture.json"));
      if (m === "GET" && p === "/cms/fr_cms-test.json") return send(res, 200, require("./print-cms-fixture-fr.json"));   // französischer Shop (/print/fr)
      if (m === "POST" && (mm = p.match(/^\/mock\/paid\/(tr_\w+)$/)) && state.payments[mm[1]]) { state.payments[mm[1]].status = "paid"; return send(res, 200, { ok: true }); }   // nur für lokale Klicktests
      if (p.indexOf("/mollie/") === 0) {
        if (req.headers.authorization !== "Bearer test_mollie_print") return send(res, 401, { title: "Unauthorized", detail: "bad key" });
        const q = p.slice(7);
        if (m === "POST" && q === "/payments") { const id = "tr_test" + (Object.keys(state.payments).length + 1); state.payments[id] = { id, status: "open", amount: body.amount, metadata: body.metadata, description: body.description, redirectUrl: body.redirectUrl, webhookUrl: body.webhookUrl }; return send(res, 201, Object.assign({}, state.payments[id], { _links: { checkout: { href: "https://mollie.example/checkout/" + id } } })); }
        if (m === "GET" && (mm = q.match(/^\/payments\/(tr_\w+)$/))) return state.payments[mm[1]] ? send(res, 200, state.payments[mm[1]]) : send(res, 404, { title: "Not Found" });
        if (m === "POST" && (mm = q.match(/^\/payments\/(tr_\w+)\/refunds$/))) { state.refunds.push({ payment: mm[1], body }); return send(res, 201, { id: "re_" + state.refunds.length, status: "pending", amount: body.amount }); }
        return send(res, 404, { title: "unknown" });
      }
      if (p.indexOf("/printful/") === 0) {   // Printful-Attrappe (Caps): Auftrag anlegen, bestätigen, abrufen
        if (req.headers.authorization !== "Bearer pf-test") return send(res, 401, { code: 401, result: "unauthorized", error: { message: "unauthorized" } });
        const q = p.slice(9); state.pf = state.pf || { orders: {} };
        if (m === "POST" && q === "/orders") { const id = 9000 + Object.keys(state.pf.orders).length + 1; state.pf.orders[id] = { id, external_id: body.external_id, status: "draft", body, costs: { subtotal: "152.50", digitization: "5.75", shipping: "15.74", vat: "34.80", tax: "0.00", total: "208.79" }, shipments: [] }; return send(res, 200, { code: 200, result: state.pf.orders[id] }); }
        if (m === "POST" && (mm = q.match(/^\/orders\/(\d+)\/confirm$/))) { const o = state.pf.orders[mm[1]]; if (!o) return send(res, 404, { code: 404, result: "nf", error: { message: "Not found" } }); o.status = "pending"; return send(res, 200, { code: 200, result: o }); }
        if (m === "GET" && (mm = q.match(/^\/orders\/(\d+)$/))) { const o = state.pf.orders[mm[1]]; return o ? send(res, 200, { code: 200, result: o }) : send(res, 404, { code: 404, result: "nf" }); }
        // Katalog (täglicher Caps-Abgleich, nur lesend): Preise je Variante (state.pf.price je Produkt, Standard 13,50 €) und Verfügbarkeit (state.pf.off = Varianten-IDs)
        if (m === "GET" && (mm = q.match(/^\/v2\/catalog-products\/(\d+)\/(prices|availability)$/))) { state.pf.cat = (state.pf.cat || 0) + 1;
          const O = require("../print-own.js"), key = Object.keys(O.MODELS).find(k => O.MODELS[k].pf === +mm[1]), ids = key ? [].concat.apply([], Object.values(O.CAPCOLS[key]).map(c => Object.values(c[3]))) : [];
          if (mm[2] === "availability") return send(res, 200, { data: ids.map(id => ({ catalog_variant_id: id, techniques: [{ technique: "embroidery", selling_regions: [{ name: "europe", availability: (state.pf.off || []).includes(id) ? "discontinued" : "in stock" }] }] })) });
          const pr = String(((state.pf.price || {})[mm[1]]) || "13.50");
          return send(res, 200, { data: { currency: "EUR", product: { id: +mm[1], placements: [{ id: "embroidery_front_large", price: "0.00", layers: [{ type: "file", layer_options: [{ name: "3d_puff", additional_price: "1.20" }] }] }, { id: "embroidery_back", price: "2.40", discounted_price: "2.40" }] },
            variants: ids.map(id => ({ id, techniques: [{ technique_key: "embroidery", price: pr, discounted_price: pr }] })) } }); }
        return send(res, 404, { code: 404, result: "unknown" });
      }
      /* BIC-API-Attrappe (Chameleon, Simon 17.12.2026): Token, Produkte (test/bic-fixture.js), Aufträge (POST legt NIE etwas Echtes an), Status/Korrekturabzug per state.bic,
         Bilder unter /bic/img (Konfigurator-PNG mit zwei Ansichten: grauer Kopf + farbiger Körper) */
      if (p.indexOf("/bic/") === 0) {
        const q = p.slice(4), host = "http://" + req.headers.host, F = require("./bic-fixture.js")(host + "/bic/img"); state.bic = state.bic || { posts: [], patches: [], integrations: {}, orders: {} };
        if (m === "POST" && q === "/oauth/v2/token") return send(res, 200, { access_token: "bic-test-token", refresh_token: "r1", expires_in: 3600, token_type: "bearer" });
        if (q.indexOf("/img/") === 0) {
          if (/\.png$/.test(q)) { const { PNG } = require("pngjs"), W = 250, H = 250, im = new PNG({ width: W, height: H }), i = +(q.match(/j26-(\d)/) || [0, 0])[1], col = [[226, 35, 26], [176, 220, 51], [250, 250, 250]][i] || [226, 35, 26];
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, inV = (x >= 40 && x < 100) || (x >= 150 && x < 210), hood = y >= 20 && y < 60, body = y >= 60 && y < 232;
              if (inV && (hood || body)) { const c = hood ? [190, 190, 195] : col; im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255; } else im.data[o + 3] = 0; }
            res.writeHead(200, { "content-type": "image/png" }); return res.end(PNG.sync.write(im)); }
          res.writeHead(200, { "content-type": "image/jpeg" }); return res.end(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 0xFF, 0xD9])); }
        if (req.headers.authorization !== "Bearer bic-test-token") return send(res, 401, { detail: "unauthorized" });
        if (m === "GET" && q === "/api/products") return send(res, 200, F.list);
        if (m === "GET" && (mm = q.match(/^\/api\/products\/([\w-]+)$/))) return F.details[mm[1]] ? send(res, 200, F.details[mm[1]]) : send(res, 404, { detail: "not found" });
        if (m === "POST" && q === "/api/order_integrations") { state.bic.posts.push(body); if (state.bic.failPost) return send(res, state.bic.failPost, { detail: "Fehler in der Attrappe" });
          const id = "intTEST" + state.bic.posts.length; state.bic.integrations[id] = { id, status: "Received" }; return send(res, 202, { id, path: "/api/order_integrations/" + id }); }
        if (m === "GET" && (mm = q.match(/^\/api\/order_integrations\/([\w-]+)$/))) return state.bic.integrations[mm[1]] ? send(res, 200, state.bic.integrations[mm[1]]) : send(res, 404, { detail: "nf" });
        if (m === "GET" && (mm = q.match(/^\/api\/orders\/([\w-]+)$/))) return state.bic.orders[mm[1]] ? send(res, 200, state.bic.orders[mm[1]]) : send(res, 404, { detail: "nf" });
        if (m === "PATCH" && (mm = q.match(/^\/api\/orders\/([\w-]+)\/order_lines\/([\w-]+)\/artwork\/([\w-]+)\/(approve|refuse)$/))) { state.bic.patches.push({ order: mm[1], line: mm[2], artwork: mm[3], act: mm[4], body }); return send(res, 200, { ok: true }); }
        return send(res, 404, { detail: "unknown" });
      }
      if ((mm = p.match(/^\/vies\/(\w\w)\/vat\/(\w+)$/))) { const uid = (mm[1] === "EL" ? "GR" : mm[1]) + mm[2]; return send(res, 200, { isValid: !!state.vies[uid], name: state.vies[uid] ? "Testfirma GmbH" : "", userError: state.vies[uid] ? "VALID" : "INVALID" }); }
      if (p === "/mail/api/send" && m === "POST") { state.mails.push(body); return send(res, 200, { ok: true }); }
      if (p === "/mail/api/attachment" && m === "GET") {   // Anhang: Token nur im Header
        if (req.headers["x-api-token"] !== "mt" || /token=/.test(req.url)) return send(res, 401, { error: "unauthorized" });
        res.writeHead(200, { "content-type": "application/pdf", "content-disposition": 'attachment; filename="rechnung.pdf"' }); return res.end("%PDF-1.4\n%Test\n");
      }
      if (p === "/mail/api/message" && m === "GET") {
        if (req.headers["x-api-token"] !== "mt") return send(res, 401, { error: "unauthorized" });
        return send(res, 200, { ok: true, message: { id: "m_alt1", account: u.searchParams.get("account"), folder: u.searchParams.get("folder"), uid: +u.searchParams.get("uid"), subject: "Alte Mail", body: "<p>Voller Inhalt</p>", bodyHtml: true, read: true } });
      }
      if (p === "/mail/api/search" && m === "GET") {   // Postfach-Suche: Token nur im Header
        if (req.headers["x-api-token"] !== "mt" || /token=/.test(req.url)) return send(res, 401, { error: "unauthorized" });
        const q = u.searchParams.get("q") || ""; state.searches = (state.searches || []).concat([{ q, account: u.searchParams.get("account") }]);
        return send(res, 200, { ok: true, q, took: 5, partial: false, total: 1, messages: [{ id: "m_alt1", account: "fs", folder: "Archiv", uid: 7, from: "maria@example.com", fromName: "Maria", subject: "Alte Mail: " + q, date: "2025-03-01T09:00:00.000Z", read: true, body: "Text", attachments: [] }] });
      }
      send(res, 404, { error: "unknown" });
    });
  });
  state.products = PRODUCTS2;   // Tests können Produktdaten ändern (z. B. maxDesigns)
  return { server, state };
};
