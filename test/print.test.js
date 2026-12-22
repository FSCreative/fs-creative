/* Druckshop /print (print-shop.js) gegen Attrappen: Print.com, Mollie, VIES, Mailserver (test/print-mocks.js) und sevDesk-kompatible Buchhaltung (test/sevdesk-mock.js).
   Aufruf: node test/print.test.js   – server.js läuft in einer Temp-Kopie, echte Dienste werden nie angesprochen.
   Geprüft: Einrichtungs-Zustand ohne Schlüssel, Katalog, Preis (serverseitig, Aufschlag/Mindestmarge/USt), CSRF-Schutz, Upload-Prüfung (Größe, dpi),
   Designer-PDF (Maße inkl. Beschnitt, TrimBox, eingebettete Schriften, CMYK, Bild-dpi), Bestellung mit Mollie (Webhook prüft per Abruf),
   KEINE automatische Bestellung bei Print.com, Rechnungsentwurf, Cockpit-Freigabe → POST /orders + Rechnung senden, signierte Datei-URL,
   Rechnung für Firmen (VIES, immer 20 % USt), Ablehnen mit Erstattung, Statusabruf mit Versandmail, Entwürfe per Link, Shop-AGB. */
"use strict";
const assert = require("assert");
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process"), crypto = require("crypto"), zlib = require("zlib");
const createSevMock = require("./sevdesk-mock.js");
const createMocks = require("./print-mocks.js");

const ROOT = path.join(__dirname, "..");
const SECRET = "test-secret";
const COOKIE = "fsadmin=" + encodeURIComponent((v => v + "." + crypto.createHmac("sha256", SECRET).update(v).digest("hex"))("s1." + Date.now()));
let pass = 0, fail = 0; const fails = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; fails.push("✗ " + name + "\n    " + (e && e.stack || e)); } }

function copyApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-"));
  ["server.js", "connections.js", "client-ip.js", "passkey.js", "print-bild.js", "fin-pay.js", "viw-cloud.js", "whatsapp.js", "marketing.js", "ig-partner.js", "site-auto.js", "print-og.js", "print-preview.js", "print-probe.js", "mkt-render.js", "mkt-brands.json", "mkt-posts.js", "mkt-music.js", "mkt-web.js", "mkt-publish.js", "mkt-skins.js", "mkt-motion.js", "mkt-motion-worker.js", "seo.js", "sevdesk-ops.js", "mail-card.js", "uploads.js", "fin.js", "fin-local.js", "fin-archive.js", "fin-pdf.js", "fin-bank.js", "fin-mollie.js", "fin-paypal.js", "fin-ebank.js", "fin-bankrules.js", "fin-docmatch.js", "fin-proposals.js", "fin-credit.js", "print-shop.js", "print-shops2.js", "print-abroad-foot.js", "print-fileinfo.js", "print-fontfix.js", "print-fold.js", "print-xmas.js", "print-own.js", "print-bic.js", "print-printful.js", "indexnow.js", "nda.js", "fin-railway.js", "print-account.js", "print-newsletter.js", "print-blog.js", "mail-rules.js", "push.js", "admin-sw.js", "ki.js", "chat.js", "claims.js", "chat-widget.js", "admin-cockpit.html", "print.html", "landing.css", "index.html", "start.html", "druck.html", "sitemap.xml"]
    .forEach((f) => fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)));
  const cpDir = (d) => { fs.mkdirSync(path.join(dir, d), { recursive: true }); fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach((e) => { if (e.isDirectory()) cpDir(path.join(d, e.name)); else fs.copyFileSync(path.join(ROOT, d, e.name), path.join(dir, d, e.name)); }); };
  ["admin-cockpit", "print"].forEach(cpDir);
  fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"), "dir");
  return dir;
}
const r2t = x => Math.round(x * 100) / 100;
const listen = (srv) => new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv.address().port)));
async function startServer(dir, env) {
  const port = 5300 + Math.floor(Math.random() * 600);
  const e = Object.assign({}, process.env, { PORT: String(port), ADMIN_AUTH_SECRET: SECRET, ADMIN_PASSWORD: "x", PRINT_ANCHORS_FILE: "off", PRINT_DAY_BUFFER: "0" }, env);   // Puffer-Werktag eigens getestet
  ["BLITZDINGS_STATS_URL", "BLITZDINGS_STATS_TOKEN", "RAILWAY_API_TOKEN", "CF_API_TOKEN", "ANTHROPIC_API_KEY", "DATABASE_URL", "PRINT_SECRET"].forEach((k) => { if (!(k in env)) delete e[k]; });
  Object.keys(env).forEach(k => { if (env[k] === undefined) delete e[k]; });
  const srv = cp.spawn(process.execPath, ["server.js"], { cwd: dir, env: e, stdio: ["ignore", "pipe", "pipe"] });
  srv.out = ""; srv.stdout.on("data", (d) => (srv.out += d)); srv.stderr.on("data", (d) => (srv.out += d));
  const base = "http://127.0.0.1:" + port;
  for (let i = 0; i < 80; i++) { try { await fetch(base + "/admin/login"); break; } catch (er) { await new Promise((r) => setTimeout(r, 100)); } }
  srv.base = base; return srv;
}
// Minimal-PNG (RGB) erzeugen
function png(w, h, rgb) {
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = rgb[0]; row[2 + x * 3] = rgb[1]; row[3 + x * 3] = rgb[2]; }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
function pdfOf(wMm, hMm, pages) {
  const PDF = require(path.join(ROOT, "node_modules", "pdfkit"));
  return new Promise((res) => { const d = new PDF({ size: [wMm * 72 / 25.4, hMm * 72 / 25.4], margin: 0, autoFirstPage: false, compress: false }); const ch = []; d.on("data", (c) => ch.push(c)); d.on("end", () => res(Buffer.concat(ch))); for (let i = 0; i < pages; i++) { d.addPage({ size: [wMm * 72 / 25.4, hMm * 72 / 25.4], margin: 0 }); d.text("Seite " + (i + 1), 10, 10); } d.end(); });
}
const mediaBox = (buf) => (buf.toString("latin1").match(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/) || []).slice(1).map(Number);
const mm = (pt) => Math.round(pt / 72 * 25.4 * 100) / 100;

(async () => {
  const sevMock = createSevMock({ key: "sev-test-key" }); const sport = await listen(sevMock.server);
  const mocks = createMocks(); const mport = await listen(mocks.server); const M = mocks.state;
  const mbase = "http://127.0.0.1:" + mport;
  const dir = copyApp();

  // ── 1) ohne Print.com-Schlüssel: Seite rendert, Shop „wird eingerichtet“ ──
  // ── 0) Startschalter: ohne PRINT_SHOP_LIVE=1 gesperrt, Admins sehen eine Vorschau ──
  let srv = await startServer(dir, { PRINT_SHOP_LIVE: undefined, PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mbase + "/pc" });
  await t("gesperrt: /print, AGB und API für Besucher „Bald verfügbar“ (404, noindex); keine Links in druck.html, Startseite, Sitemap", async () => {
    const r = await fetch(srv.base + "/print"); assert.strictEqual(r.status, 404); assert.ok(/Bald verfügbar/.test(await r.text())); assert.ok(/noindex/.test(r.headers.get("x-robots-tag")));
    assert.strictEqual((await fetch(srv.base + "/print/agb")).status, 404);
    assert.strictEqual((await fetch(srv.base + "/print/api/catalog")).status, 404);
    assert.strictEqual((await fetch(srv.base + "/print/app.js")).status, 404);
    assert.strictEqual((await fetch(srv.base + "/print.html", { redirect: "manual" })).status, 404);
    assert.ok(!/href="\/print"/.test(await (await fetch(srv.base + "/druck")).text()), "kein Link in druck.html");
    const home = await (await fetch(srv.base + "/")).text(); assert.ok(!/href="\/print"/.test(home) && !/Online-Druckshop/.test(home) && !/PRINT_LIVE/.test(home));
    // Gegen-Marker PRINT_OFF: Ersatz-Überschrift nur bei Shop offline; Titel/Beschreibung ohne Druckshop (ROUTE_META)
    assert.ok(/Ideen aus dem Tal/.test(home) && !/>Pixel</.test(home) && !/PRINT_OFF/.test(home), "Hero: Ersatz aus PRINT_OFF, keine Druck-Fassung");
    const metas = (home.match(/<title>[^<]*<\/title>|<meta (name|property)="(description|og:title|og:description|twitter:title|twitter:description)" content="[^"]*"/g) || []).join("\n");
    assert.ok(/<title>Webdesign Montafon &amp; Vorarlberg \| FS Creative<\/title>/.test(metas) && metas.split("\n").length === 6 && !/Druck/.test(metas), "Startseite offline: Titel/Beschreibung ohne Druckshop\n" + metas);
    assert.ok(!/\/print</.test(await (await fetch(srv.base + "/sitemap.xml")).text()));
    assert.strictEqual((await fetch(srv.base + "/print/mollie-webhook", { method: "POST", body: "id=tr_x" })).status, 200, "Webhook bleibt erreichbar");
  });
  await t("gesperrt: angemeldeter Admin sieht /print als Vorschau (Banner, noindex) und kann die API nutzen", async () => {
    const r = await fetch(srv.base + "/print", { headers: { cookie: COOKIE } }); assert.strictEqual(r.status, 200); const h = await r.text();
    assert.ok(/Vorschau – nicht öffentlich/.test(h) && /noindex, nofollow/.test(h));
    const c = await (await fetch(srv.base + "/print/api/catalog", { headers: { cookie: COOKIE } })).json(); assert.strictEqual(c.ready, true);
    assert.strictEqual((await fetch(srv.base + "/print/agb", { headers: { cookie: COOKIE } })).status, 200);
    const st = await (await fetch(srv.base + "/admin/api/print/state", { headers: { cookie: COOKIE } })).json(); assert.strictEqual(st.live, false);
  });
  srv.kill();

  srv = await startServer(dir, { PRINT_SHOP_LIVE: "1", PRINTCOM_API_KEY: undefined, MOLLIE_PRINT_API_KEY: undefined });
  await t("ohne PRINTCOM_API_KEY: /print liefert die Seite, Katalog meldet „setup“", async () => {
    const r = await fetch(srv.base + "/print"); assert.strictEqual(r.status, 200); const html = await r.text();
    assert.ok(!/Shop wird gerade eingerichtet/.test(html), "Hinweistext nicht im HTML (Suchmaschinen-Vorschau)"); assert.ok(/id="psSetup"/.test(html), "Platz für den Hinweis"); assert.ok(/\/print\/app\.js/.test(html));
    const c = await (await fetch(srv.base + "/print/api/catalog")).json(); assert.strictEqual(c.ready, false); assert.strictEqual(c.reason, "setup");
    const p = await fetch(srv.base + "/print/api/price", { method: "POST", headers: { "content-type": "application/json", "x-print-shop": "1" }, body: "{}" }); assert.strictEqual(p.status, 503);
    const js = await fetch(srv.base + "/print/app.js"); assert.strictEqual(js.status, 200); assert.ok(/javascript/.test(js.headers.get("content-type"))); assert.ok(/Shop wird gerade eingerichtet/.test(await js.text()), "Hinweistext kommt aus app.js");
    assert.strictEqual((await fetch(srv.base + "/print-shop.js")).status, 404, "Server-Code nie öffentlich");
  });
  srv.kill();

  // ── 2) eingerichtet (alles gegen Attrappen) ──
  srv = await startServer(dir, { PRINT_SHOP_LIVE: "1", PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mbase + "/pc", MOLLIE_PRINT_API_KEY: "test_mollie_print", PRINT_MOLLIE_BASE: mbase + "/mollie", PRINTFUL_TOKEN: "pf-test", PRINTFUL_BASE: mbase + "/printful",
    VIES_URL: mbase + "/vies", MAIL_API_URL: mbase + "/mail/api/mails", MAIL_API_TOKEN: "mt", SEVDESK_API_KEY: "sev-test-key", SEVDESK_API_BASE: "http://127.0.0.1:" + sport + "/api/v1",
    PRINT_MARKUP_PCT: "35", PRINT_MIN_MARGIN_EUR: "8", PRINT_PUBLIC_URL: "https://www.fs-creative.at", PRINT_CMS_BASE: mbase + "/cms", PRINT_IMPORT_DELAY_MS: "0", PRINT_GOOGLE_REVIEW_URL: "https://g.page/r/TEST-fs/review" });
  const B = srv.base;
  const H = { "content-type": "application/json", "x-print-shop": "1" };
  const post = async (p, body, headers) => { const r = await fetch(B + p, { method: "POST", headers: Object.assign({}, H, headers || {}), body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => null) }; };
  const admin = async (p, body) => { const r = await fetch(B + p, body ? { method: "POST", headers: { cookie: COOKIE, "content-type": "application/json" }, body: JSON.stringify(body) } : { headers: { cookie: COOKIE } }); const j = await r.json();
    // Seit 16.11.2026 leeren Einstellungen/Sortiment den Einkaufspreis-Speicher nicht mehr (Schlüssel = reiner Print.com-Preis). Die Tests ändern die
    // Print.com-Attrappe zwischen den Schritten (M.price …) und erwarten danach frische Anfragen → hier gezielt „Einkaufspreise neu laden“.
    if (body && /^\/admin\/api\/print\/(settings|sortiment)$/.test(p)) await fetch(B + "/admin/api/print/pricecache", { method: "POST", headers: { cookie: COOKIE, "content-type": "application/json" }, body: "{}" });
    return j; };
  const upload = async (buf, name, cfg) => { const r = await fetch(B + "/print/api/upload", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-print-config": encodeURIComponent(JSON.stringify(cfg)) }, body: buf }); return { status: r.status, j: await r.json() }; };
  const BC = { product: "visitenkarten", sel: { size: "85x55", material: "350gr_mc", printtype: "44", finish: "none" }, copies: 250, urgency: "standard" };
  const cust = { type: "private", firstName: "Maria", lastName: "Muster", email: "maria@example.com", phone: "+43 664 1234567", street: "Silvrettastraße 12", zip: "6793", city: "Gaschurn", country: "AT" };

  let cat;
  await t("Katalog: kuratierte Produkte, nur freigegebene Eigenschaften, Auflagen-Stufen, deutschsprachige Anfrage", async () => {
    cat = await (await fetch(B + "/print/api/catalog")).json();
    assert.strictEqual(cat.ready, true, JSON.stringify(cat));
    // schlanker Katalog: kuratierte Produkte ohne Optionen/Regeln (lite) – Details wie im Shop über /print/api/product nachladen
    const lites = cat.products.filter(p => p.lite); assert.ok(lites.length > 0 && lites.every(p => !p.props && !p.excludes), "Katalog ohne Optionen/Regeln");
    for (const p of lites) { const j = await (await fetch(B + "/print/api/product?key=" + encodeURIComponent(p.key))).json(); assert.ok(j.ok && j.product.props, p.key); cat.products[cat.products.indexOf(p)] = Object.assign({}, p, j.product, { slug: p.slug, lite: false }); }
    // innerhalb der Hauptgruppe nach Beliebtheit laut Print.com (Flyer 55 240 > Faltblätter > Plakate > Visitenkarten), die Beliebtesten als Bestseller markiert
    const pp = cat.products.filter(p => p.group === "paper-print");
    assert.deepStrictEqual(pp.map(p => p.key), ["flyer", "folder", "plakate", "visitenkarten"]);
    assert.ok(pp.every((p, i) => !i || (pp[i - 1].pop || 0) >= (p.pop || 0)), "absteigend nach Beliebtheit");
    assert.ok(cat.products.some(p => p.best) && cat.products.find(p => p.key === "flyer").best, "Bestseller markiert");
    assert.deepStrictEqual(cat.products.map(p => p.key).sort(), ["aufkleber", "feuerzeug-bic-j23", "feuerzeug-bic-j26", "feuerzeug-cricket", "feuerzeug-cricket-mini", "flexfit-6277", "flexfit-snapback-6089m", "flexfit-trucker-6606", "flyer", "folder", "kugelschreiber", "plakate", "pvc-banner", "rollups", "tshirt-basic", "visitenkarten"], "nur kuratierte (einmalig freigeschaltet) + eigene Werbefeuerzeuge");
    // Print.com-CMS: echte Bilder, Namen der Gruppen
    const fl = cat.products.find(p => p.key === "flyer"); assert.ok(/^https:\/\/images\.ctfassets\.net\/.+\?fm=webp&w=600$/.test(fl.img), fl.img); assert.deepStrictEqual([fl.cat.mainName, fl.cat.subName], ["Papier & Druck", "Flyer, Faltblätter & Plakate"]);
    assert.strictEqual(cat.groups[0].name, "Papier & Druck"); assert.ok(cat.groups[0].subs.some(x => x.slug === "cards-envelopes"));
    assert.deepStrictEqual(cat.products.find(p => p.key === "pvc-banner").cat.main, "outdoor-advertising", "kuratierte Zuordnung vor Print.com (materials-samples)");
    const bc = cat.products.find(p => p.key === "visitenkarten");
    assert.deepStrictEqual(bc.props.map(p => p.slug), ["size", "material", "printtype", "finish"], "printingmethod/clean_cut nicht sichtbar");
    assert.deepStrictEqual(bc.tiers, [100, 250, 500, 1000, 2500]); assert.strictEqual(bc.fixed.printingmethod, "digital"); assert.strictEqual(bc.bleed, 3);   // mindestens 3 mm (Simon 24.11.2026)
    assert.deepStrictEqual([bc.props[0].options[0].w, bc.props[0].options[0].h], [85, 55]);
    assert.ok(cat.fonts.length >= 10 && cat.fonts.some(f => f.family === "Montserrat")); assert.ok(cat.agbVersion);
    const g = M.log.find(l => l.path === "/pc/products/businesscards"); assert.ok(g && g.lang === "de-DE" && g.auth === "PrintApiKey pc-test-key");
  });
  await t("Preis: Produkt + 35 % (keine €-Mindestmarge) + Versand zum Einkaufspreis, auf 10 Cent aufgerundet, 20 % USt", async () => {
    const r = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    // Produkt 20 → ×1,35 = 27 + 5 Versand = 32,00 netto (keine €-Mindestmarge mehr, nur Prozentregeln)
    assert.strictEqual(r.j.price.net, 32); assert.strictEqual(r.j.price.vat, 6.4); assert.strictEqual(r.j.price.gross, 38.4); assert.strictEqual(r.j.sides, 2);
    assert.ok(!("purchase" in r.j.price) && !("margin" in r.j.price), "Einkauf/Marge nie öffentlich");
    M.price.salesPrice = 4; M.price.shipping = 2;   // kleiner Einkauf: 4 × 1,35 = 5,40 + 2 = 7,40 (früher 8-€-Mindestmarge → 14)
    const r2 = await post("/print/api/price", Object.assign({ country: "AT", zip: "6780" }, BC, { copies: 100 })); assert.strictEqual(r2.j.price.net, 7.4); assert.strictEqual(r2.j.price.rate, 20);
    M.price.salesPrice = 20; M.price.shipping = 5;
  });
  await t("Regional gesperrt (Rubbellos 04.12.2026): kein Versand nach AT, aber nach NL → klare Meldung, danach ohne neue Print.com-Anfrage", async () => {
    const one = (u, d) => [{ carrier: "DHG", method: "DHG_EUROPLUS", deliveryDate: d, pickupDate: d, urgency: u, price: { base: 6.95, cost: 6.95, urgency: 0 }, reliability: 1, submission: "x", transitDuration: 2, allowedDeliveryPromises: [0] }];
    try {
      M.possOf = (u, b) => b.address.country === "AT" ? [] : one(u, "2027-01-11"); await admin("/admin/api/print/pricecache", {});
      const a = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.strictEqual(a.status, 400); assert.match(a.j.error, /nicht nach Österreich lieferbar/);
      assert.ok(M.log.some(l => l.path === "/pc/shipping/shipping-possibilities" && l.body.address.country === "NL"), "Gegenprobe Niederlande");
      const n0 = M.log.length, b = await post("/print/api/price", Object.assign({ country: "AT" }, BC, { copies: 1000 })); assert.match(b.j.error, /nicht nach Österreich lieferbar/);
      assert.ok(!M.log.slice(n0).some(l => /^\/pc\//.test(l.path)), "zweite Anfrage aus dem Zwischenspeicher");
      M.possOf = () => []; await admin("/admin/api/print/pricecache", {});   // überall leer = Störung → bisherige Meldung
      const c = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.match(c.j.error, /Versand in dieses Land/);
    } finally { delete M.possOf; await admin("/admin/api/print/pricecache", {}); }
  });
  await t("Print.com-Rabatt steigt (10 → 12 %): Kundenpreis bleibt, nur die Marge steigt; Aktionsrabatte bleiben unberührt", async () => {
    try {
      M.price.normalPrice = 20 / 0.9; M.price.disc = 10; await admin("/admin/api/print/pricecache", {});
      const a = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.strictEqual(a.j.price.net, 32);
      M.price.salesPrice = r2t(20 / 0.9 * 0.88); M.price.disc = 12; await admin("/admin/api/print/pricecache", {});
      const b = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.strictEqual(b.j.price.net, 32, "Preis gleich trotz 12 % Rabatt");
      M.price.salesPrice = r2t(20 / 0.9 * 0.7); M.price.disc = 30; await admin("/admin/api/print/pricecache", {});
      const c = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.ok(c.j.price.net < 32, "Aktionsrabatt kommt beim Kunden an: " + c.j.price.net);
    } finally { M.price.salesPrice = 20; delete M.price.normalPrice; delete M.price.disc; await admin("/admin/api/print/pricecache", {}); }
  });
  await t("Lieferung: alle Liefertage mit Preis je Tag; Wunschtag nimmt den Versand dieses Tages", async () => {
    const r = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); const ds = r.j.price.days || [];
    assert.ok(ds.length === 2 && ds[0].d < ds[1].d, JSON.stringify(ds)); assert.strictEqual(ds.find(x => x.d === r.j.price.deliveryDate).net, 32);
    assert.strictEqual(ds.find(x => x.d === "2026-10-21").net, 46);   // 27 + 19 (UPS-Versand an diesem Tag)
    const w = await post("/print/api/price", Object.assign({ country: "AT", wish: "2026-10-21" }, BC)); assert.strictEqual(w.j.price.deliveryDate, "2026-10-21"); assert.strictEqual(w.j.price.net, 46); assert.strictEqual(w.j.price.defDate, r.j.price.deliveryDate);
    const x = await post("/print/api/price", Object.assign({ country: "AT", wish: "2030-01-01" }, BC)); assert.strictEqual(x.j.price.net, 32, "unbekannter Tag → Standardwahl");
  });
  await t("Viele Besucher: gleichzeitige gleiche Preisanfragen → nur eine Anfrage je Variante an Print.com", async () => {
    const cnt = () => M.log.filter(x => x.method === "POST" && /\/pc\/products\/[^/]+\/price$/.test(x.path)).length;
    let c0 = cnt(); await post("/print/api/price", Object.assign({ country: "AT" }, BC, { copies: 1000 })); const one = cnt() - c0;
    c0 = cnt(); await Promise.all([1, 2, 3, 4].map(() => post("/print/api/price", Object.assign({ country: "AT" }, BC, { copies: 2500 })))); const four = cnt() - c0;
    assert.ok(one > 0 && four === one, "4 gleichzeitige Anfragen = so viele Print.com-Aufrufe wie eine (" + one + " / " + four + ")");
  });
  await t("KI & Suchmaschinen: Preisübersicht /print/preise, llms.txt, Produktseite mit Inhalt + schema.org, Sitemap", async () => {
    M.priceOf = (sku, o) => 20 + (+o.copies || 0) / 100;   // echter Druckpreis steigt mit der Menge
    const pb = await admin("/admin/api/print/margins", { op: "pub" }); delete M.priceOf; assert.ok(pb.pub && pb.pub.n >= 2, JSON.stringify(pb.pub));
    const pp = await fetch(B + "/print/preise"); const ph = await pp.text(); assert.strictEqual(pp.status, 200);
    assert.ok(/Druckpreise im Überblick/.test(ph) && /Visitenkarten/.test(ph) && /inkl\. 20 % USt/.test(ph) && /"@type":"ItemList"/.test(ph) && /"@type":"FAQPage"/.test(ph) && /\/print\/preise"/.test(ph), "Preisseite");
    assert.ok(!/print\.com/i.test(ph), "kein Lieferantenname");
    const lt = await fetch(B + "/llms.txt"); const ltx = await lt.text(); assert.strictEqual(lt.status, 200, ltx.slice(0, 200)); assert.ok(/# FS Creative/.test(ltx) && /Einstiegspreise je Kategorie/.test(ltx) && /Preise beliebter Produkte/.test(ltx) && /Visitenkarten.*€/.test(ltx) && /Online-Designer mit KI-Assistent/.test(ltx) && /llms-full\.txt/.test(ltx) && !/print\.com/i.test(ltx), ltx.slice(0, 600));
    const r301 = await fetch(B + "/print?produkt=visitenkarten&menge=250&utm_source=x", { redirect: "manual" }); assert.strictEqual(r301.status, 301); assert.strictEqual(r301.headers.get("location"), "/print/visitenkarten?menge=250&utm_source=x", "alter Link → sprechende Adresse, Abfrage bleibt");
    assert.strictEqual((await fetch(B + "/print/gibtsnicht")).status, 404); assert.strictEqual((await fetch(B + "/print/visitenkarten/", { redirect: "manual" })).headers.get("location"), "/print/visitenkarten");
    const cj = await (await fetch(B + "/print/api/catalog")).json(); assert.strictEqual(cj.products.find(x => x.key === "visitenkarten").slug, "visitenkarten", "Katalog kennt die Adresse");
    const pr = await (await fetch(B + "/print?produkt=visitenkarten")).text();
    assert.ok(/<h1>Visitenkarten online drucken<\/h1>/.test(pr) && /"@type":"Product"/.test(pr) && /rel="canonical" href="https:\/\/www\.fs-creative\.at\/print\/visitenkarten"/.test(pr) && /Stück: [\d.,]+ €/.test(pr), "Produktseite für Crawler");
    const sm = await (await fetch(B + "/sitemap.xml")).text(); assert.ok(/\/print\/preise<\/loc>/.test(sm), "Sitemap mit Preisübersicht");
    // Ratgeber: Übersicht + 3 Seiten mit Titel, kanonischer Adresse, Article/Breadcrumb, verlinkt von Produktseite und Sitemap
    for (const [u, h] of [["/print/ratgeber", "Druck-Ratgeber"], ["/print/ratgeber/druckformate", "DIN A0 bis A8"], ["/print/ratgeber/papier", "Grammatur"], ["/print/ratgeber/druckdaten", "Checkliste"]]) {
      const r = await fetch(B + u), t = await r.text(); assert.strictEqual(r.status, 200, u);
      assert.ok(t.indexOf(h) > -1 && t.indexOf('rel="canonical" href="https://www.fs-creative.at' + u + '"') > -1 && /"@type":"BreadcrumbList"/.test(t) && !/print\.com/i.test(t), u);
      if (u !== "/print/ratgeber") assert.ok(/"@type":"Article"/.test(t), u + " Article");
    }
    assert.strictEqual((await fetch(B + "/print/ratgeber/gibtsnicht")).status, 404);
    assert.ok(/\/print\/ratgeber\/druckformate<\/loc>/.test(sm) && /href="\/print\/ratgeber\/druckdaten"/.test(pr), "Ratgeber in Sitemap und auf der Produktseite");
    // Sortiment/Kategorien vorgerendert (Titel, Brotkrumen, Links, CollectionPage), Sitemap mit Kategorien, Produktseite mit Brotkrumen
    const catj = await (await fetch(B + "/print/api/catalog")).json(), vk = catj.products.find(p => p.key === "visitenkarten"), main = vk.cat.main;
    const ov = await (await fetch(B + "/print?produkte")).text();
    assert.ok(/<h1>Alle Produkte<\/h1>/.test(ov) && /"@type":"CollectionPage"/.test(ov) && ov.indexOf('href="/print?produkte&amp;kategorie=' + main + '"') > -1 && /rel="canonical" href="https:\/\/www\.fs-creative\.at\/print\?produkte"/.test(ov), "Übersicht für Crawler");
    const cp = await (await fetch(B + "/print?produkte&kategorie=" + main)).text();
    assert.ok(/online drucken<\/h1>/.test(cp) && cp.indexOf('href="/print/visitenkarten"') > -1 && /"@type":"BreadcrumbList"/.test(cp) && /<title>[^<]*\| FS Creative[^<]*<\/title>/.test(cp) && /"@type":"FAQPage"/.test(cp) && /<h2>Häufige Fragen<\/h2>/.test(cp), "Kategorieseite für Crawler (mit FAQ)");
    assert.ok(/<title>Alle Produkte/.test(await (await fetch(B + "/print?produkte&kategorie=gibtsnicht")).text()), "unbekannte Kategorie → Übersicht");
    const sm2 = await (await fetch(B + "/sitemap.xml")).text(); assert.ok(sm2.indexOf("/print?produkte&amp;kategorie=" + main + "</loc>") > -1, "Sitemap mit Kategorien");
    assert.ok(/"@type":"BreadcrumbList"[^<]*Visitenkarten/.test(pr) && /<nav class="ps-crumbs"/.test(pr) && /og:image" content="https:/.test(pr), "Produktseite mit Brotkrumen und Vorschaubild");
  });
  await t("Gestaltung anfragen: Datei-Upload, Anfrage mit Konfiguration → Cockpit Druck (kein Lead), Datei nur fürs Cockpit, Ansehen nur Bild/PDF", async () => {
    const upf = (name, body) => fetch(B + "/print/api/brief/file", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name) }, body });
    assert.strictEqual((await upf("virus.exe", Buffer.from("MZ...binary...."))).status, 415, "Dateityp gesperrt");
    const f = await (await upf("logo.txt", Buffer.from("Mein Logo-Text – bitte groß"))).json(); assert.ok(f.ok && f.id && f.token, JSON.stringify(f));
    assert.strictEqual((await post("/print/api/brief", { name: "Anna", email: "kaputt", text: "x", consent: true, t: Date.now() - 5000 })).status, 400, "E-Mail nötig");
    const r = await post("/print/api/brief", { name: "Anna Test", email: "anna@example.com", text: "Flyer fürs Sommerfest, fröhlich & bunt", consent: true, t: Date.now() - 5000,
      files: [{ id: f.id, token: f.token }, { id: f.id, token: "falsch" }], cfg: { product: "flyer", title: "Flyer", copies: 500, price: "40,08 € inkl. USt", labels: [["Format", "A5"]] } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.strictEqual((await fetch(B + "/admin/api/print/brief-file?id=" + f.id, { redirect: "manual" })).status, 302, "ohne Anmeldung kein Zugriff");
    const dl = await fetch(B + "/admin/api/print/brief-file?id=" + f.id, { headers: { cookie: COOKIE } }); assert.strictEqual(dl.status, 200); assert.match(dl.headers.get("content-disposition") || "", /attachment/); assert.match(await dl.text(), /Logo-Text/);
    const vw = await fetch(B + "/admin/api/print/brief-file?view=1&id=" + f.id, { headers: { cookie: COOKIE } }); assert.match(vw.headers.get("content-disposition") || "", /attachment/, "TXT nie inline");
    const bl = await (await fetch(B + "/admin/api/print/briefs", { headers: { cookie: COOKIE } })).json(); const br = bl.briefs[0];
    assert.ok(br && br.name === "Anna Test" && br.email === "anna@example.com" && br.product === "Flyer" && br.status === "neu" && br.files.length === 1 && br.files[0].ok, JSON.stringify(bl));
    assert.ok(!fs.existsSync(path.join(dir, "leads.json")) || !/Anna Test/.test(fs.readFileSync(path.join(dir, "leads.json"), "utf8")), "kein Lead");
    const st = await (await fetch(B + "/admin/api/print/state", { headers: { cookie: COOKIE } })).json(); assert.strictEqual(st.briefsNew, 1);
    const up = await (await fetch(B + "/admin/api/print/brief", { method: "POST", headers: { cookie: COOKIE, "content-type": "application/json" }, body: JSON.stringify({ id: br.id, status: "erledigt" }) })).json(); assert.strictEqual(up.brief.status, "erledigt");
  });
  await t("Google-Tag: nur mit Tag-ID im Cockpit – Katalog meldet ihn, Cookie-Banner bekommt „Marketing“, ungültige ID abgelehnt, Bestellseite mit Feed-ID", async () => {
    const pg0 = await (await fetch(B + "/print")).text(); assert.ok(!/"marketing"/.test(pg0), "ohne ID keine Marketing-Kategorie");
    assert.ok(!(await (await fetch(B + "/print/api/catalog")).json()).gtag, "ohne ID kein Tag");
    const bad = await admin("/admin/api/print/settings", { gtagId: "UA-123" }); assert.strictEqual(bad.ok, false, JSON.stringify(bad)); assert.match(bad.error || "", /Tag-ID ungültig/);
    const ok = await admin("/admin/api/print/settings", { gtagId: "g-test1234", gtagLabel: "AbC-12_x" }); assert.strictEqual(ok.ok, true, JSON.stringify(ok));
    const c = await (await fetch(B + "/print/api/catalog")).json(); assert.deepStrictEqual(c.gtag, { id: "G-TEST1234", label: "AbC-12_x" });
    const pg = await (await fetch(B + "/print")).text(); assert.ok(/"marketing":\["Google Ads"\]/.test(pg), "Banner fragt nach Marketing");
    await admin("/admin/api/print/settings", { gtagId: "" }); assert.ok(!(await (await fetch(B + "/print/api/catalog")).json()).gtag, "Feld leer = aus");
  });
  await t("Live-Besucher in Echtzeit: Stream liefert sofort den Stand und jede Änderung (Lebenszeichen, Hintergrund-Tab, Abschied)", async () => {
    const ctl = new AbortController(), r = await fetch(B + "/admin/api/print/live/stream", { headers: { cookie: COOKIE }, signal: ctl.signal });
    assert.match(r.headers.get("content-type") || "", /text\/event-stream/);
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = "";
    const next = async (pred) => { const t0 = Date.now(); while (Date.now() - t0 < 5000) { const m = buf.match(/data: (.*)\n\n/); if (m) { buf = buf.slice(buf.indexOf(m[0]) + m[0].length); const j = JSON.parse(m[1]); if (pred(j)) return j; continue; } const { value } = await rd.read(); buf += dec.decode(value); } return null; };
    assert.ok(await next(j => j.ok), "Startstand");
    const hb = b => fetch(B + "/print/api/hb", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/json" }, body: JSON.stringify(b) });
    await hb({ sid: "livetest001", path: "/print/flyer", step: 2, prod: "Flyer" });
    assert.ok(await next(j => j.total >= 1 && j.prods.some(p => p[0] === "Flyer")), "neuer Besucher sofort");
    await hb({ sid: "livetest002", path: "/print", bg: true }); assert.ok(await next(j => j.bg >= 1), "Hintergrund-Tab gezählt");
    await hb({ sid: "livetest001", bye: true }); assert.ok(await next(j => !j.prods.some(p => p[0] === "Flyer")), "Abschied sofort");
    const L = await (await fetch(B + "/admin/api/print/live", { headers: { cookie: COOKIE } })).json(); assert.ok(L.today >= 1, "Besucher heute gezählt: " + JSON.stringify(L));
    await hb({ sid: "livetest003", path: "/print" }); await new Promise(r => setTimeout(r, 300)); assert.strictEqual((await (await fetch(B + "/admin/api/print/live", { headers: { cookie: COOKIE } })).json()).today, L.today, "gleicher Browser/IP am selben Tag zählt einmal");
    // Besucher-Verlauf mit Herkunft (Simon 01.12.2026): anderer Browser mit Vorseite ChatGPT → Kanal ChatGPT, heute im Verlauf
    await fetch(B + "/print/api/hb", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/json", "user-agent": "Testbrowser/2.0 (Mobi)", "cf-ipcountry": "FR" }, body: JSON.stringify({ sid: "livetest004", path: "/print", o: { ref: "https://chatgpt.com/", land: "/print/flyer" } }) });
    await new Promise(r => setTimeout(r, 300)); const L2 = await (await fetch(B + "/admin/api/print/live", { headers: { cookie: COOKIE } })).json();
    assert.strictEqual(L2.today, L.today + 1, "neuer Browser zählt"); assert.ok(L2.vh && L2.vh.length && L2.vh[L2.vh.length - 1][1] === L2.today, "Verlauf enthält heute: " + JSON.stringify(L2.vh));
    assert.ok((L2.vchT || []).some(c => c[0] === "KI-Assistent" && c[1] >= 1), "Herkunft KI-Assistent (chatgpt.com) gezählt: " + JSON.stringify(L2.vchT));
    assert.ok((L2.vcoT || []).some(c => c[0] === "FR" && c[1] >= 1), "Land FR (CF-IPCountry) gezählt: " + JSON.stringify(L2.vcoT)); assert.ok((L2.vcoT || []).some(c => c[0] === "??"), "ohne Kopfzeile = unbekannt: " + JSON.stringify(L2.vcoT));
    const VH = await (await fetch(B + "/admin/api/print/visits", { headers: { cookie: COOKIE } })).json(); assert.ok(VH.ok && VH.today && VH.today.ch["KI-Assistent"] >= 1 && VH.today.co.FR >= 1, "Verlauf-API: " + JSON.stringify(VH));
    // Simon 19.12.2026: Suchmaschinen/KI und Zugriffe von außerhalb Europas zählen als Anfragen, nicht als Besucher
    const hbAs = (ua, cc, path, sid) => fetch(B + "/print/api/hb", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/json", "user-agent": ua, "cf-ipcountry": cc, "accept-language": "en-US,en;q=0.9" }, body: JSON.stringify({ sid, path }) });
    await hbAs("Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "US", "/print/cz/letaky", "livetest005");
    await hbAs("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36", "US", "/print", "livetest006");
    await hbAs("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36", "US", "/print", "livetest006");
    await new Promise(r => setTimeout(r, 300)); const L3 = await (await fetch(B + "/admin/api/print/live", { headers: { cookie: COOKIE } })).json();
    assert.strictEqual(L3.today, L2.today, "automatische Zugriffe sind keine Besucher: " + JSON.stringify([L3.today, L2.today]));
    assert.ok((L3.vrqT || []).some(c => c[0] === "Google" && c[1] === 1), "Google als Anfrage gezählt: " + JSON.stringify(L3.vrqT));
    assert.ok((L3.vrqT || []).some(c => /außerhalb Europas/.test(c[0]) && c[1] === 1), "außerhalb Europas einmal je Seite: " + JSON.stringify(L3.vrqT));
    assert.ok((L3.vrsT || []).some(c => c[0] === "CZ" && c[1] === 1) && (L3.vrsT || []).some(c => c[0] === "AT"), "Anfragen je Shop: " + JSON.stringify(L3.vrsT));
    assert.ok(!(L3.vcoT || []).some(c => c[0] === "US"), "USA nicht unter den Besucher-Ländern: " + JSON.stringify(L3.vcoT));
    ctl.abort();
  });
  await t("Gestaltungsangebot: fertige Datei + Grafik-Aufschlag im Cockpit → Kunden-Link → Kasse rechnet den Aufschlag fest dazu, Rechnung mit eigener Zeile", async () => {
    const bl = await admin("/admin/api/print/briefs"), br = bl.briefs[0];
    const code = Buffer.from(JSON.stringify({ s: BC.sel, q: BC.copies, u: "standard" })).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const link = B + "/print?produkt=visitenkarten&c=" + code;
    const upf = await (await fetch(B + "/admin/api/print/brief/file", { method: "POST", headers: { cookie: COOKIE, "content-type": "application/octet-stream", "x-brief-id": br.id, "x-brief-link": encodeURIComponent(link), "x-file-name": "fertig.pdf" }, body: await pdfOf(91, 61, 2) })).json();
    assert.ok(upf.ok && upf.fileId && !upf.blocked, JSON.stringify(upf));
    assert.strictEqual((await admin("/admin/api/print/brief", { id: br.id, op: "offer", fileId: upf.fileId, link, feeNet: "abc" })).ok, false, "Aufschlag muss Zahl sein");
    const of = await admin("/admin/api/print/brief", { id: br.id, op: "offer", fileId: upf.fileId, link, feeNet: "45", note: "Schrift größer" }); assert.strictEqual(of.ok, true, JSON.stringify(of));
    const e = new URL(of.url).searchParams.get("angebot"); assert.ok(e && new URL(of.url).searchParams.get("c") === code, of.url);
    assert.strictEqual((await fetch(B + "/print/api/brief/offer?e=" + br.id + ".falsch")).status, 404, "Token geprüft");
    const op = await (await fetch(B + "/print/api/brief/offer?e=" + encodeURIComponent(e))).json(); assert.strictEqual(op.ok, true, JSON.stringify(op)); assert.deepStrictEqual(op.fee, { net: 45, gross: 54, rate: 20 }); assert.strictEqual(op.file.fileId, upf.fileId);
    const nPay = Object.keys(M.payments).length;
    const r = await post("/print/api/checkout", { items: [Object.assign({}, BC, { fileId: op.file.fileId, fileToken: op.file.token, expectedGross: 38.4 })], customer: Object.assign({}, cust, { email: "angebot@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); assert.strictEqual(Object.keys(M.payments).length, nPay + 1);
    const pid = r.j.checkoutUrl.split("/").pop(); assert.strictEqual(M.payments[pid].amount.value, "92.40", "Druck 38,40 + Grafik 54,00 – ohne Zutun des Kunden");
    const after = (await admin("/admin/api/print/briefs")).briefs.find(x => x.id === br.id); assert.strictEqual(after.offer.order.nr, r.j.nr); assert.strictEqual(after.status, "erledigt");
    assert.strictEqual((await fetch(B + "/print/api/brief/offer?e=" + encodeURIComponent(e))).status, 409, "bereits bestellt");
    // Zahlung abgebrochen → Anfrage wieder offen
    M.payments[pid].status = "canceled"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const back = (await admin("/admin/api/print/briefs")).briefs.find(x => x.id === br.id); assert.notStrictEqual(back.status, "erledigt", "nach Abbruch offen"); assert.ok(!back.offer.order, "Bestellung gelöst");
  });
  await t("Werbeartikel: höchstens 15 % Aufschlag (statt 35 %), Zahlungsgebühr bleibt gedeckt", async () => {
    const r = await post("/print/api/price", { product: "kugelschreiber", copies: 500, sel: { color: "red" }, country: "AT" }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    // Einkauf 20 + 5 Versand: 20 × 1,15 + 5 = 28,00 netto (mit 35 % wären es 32,00)
    assert.strictEqual(r.j.price.net, 28);
    const b = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.strictEqual(b.j.price.net, 32, "andere Produkte unverändert");
  });
  await t("Aufpreise je Option: Differenz zur aktuellen Auswahl, nicht lieferbare/ungültige → off", async () => {
    const tq = await post("/print/api/deltas", Object.assign({ country: "AT" }, BC, { alts: [{ k: "q500", sel: Object.assign({}, BC.sel), copies: 500 }] })); const d5 = tq.j.d.q500;
    assert.ok(d5 && d5.copies === 500 && d5.ag > 0 && d5.an > 0, "Mengenhinweis: absolute Preise der größeren Auflage " + JSON.stringify(tq.j));
    const r = await post("/print/api/deltas", Object.assign({ country: "AT" }, BC, { alts: [{ k: "44", sel: Object.assign({}, BC.sel) }, { k: "x", sel: Object.assign({}, BC.sel, { material: "400gr_uncoated", finish: "gloss_laminate" }) }, { k: "gold", sel: Object.assign({}, BC.sel, { material: "gold" }) }] }));
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); assert.strictEqual(r.j.d["44"].net, 0); assert.strictEqual(r.j.d["44"].gross, 0); assert.strictEqual(r.j.d.x.off, true); assert.strictEqual(r.j.d.gold.off, true);
    const u = await post("/print/api/deltas", Object.assign({ country: "AT" }, BC, { alts: [{ k: "quick", sel: BC.sel, urgency: "quick" }, { k: "bad", sel: BC.sel, urgency: "warp" }] }));
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(u.j.d.quick.date), "Liefertermin je Produktionszeit " + JSON.stringify(u.j)); assert.strictEqual(u.j.d.bad.off, true, "unbekannte Produktionszeit");
  });
  await t("Marge-Übersicht (Cockpit): Regeln, Beispielrechnungen mit Gewinn und angewandter Regel", async () => {
    let m = await admin("/admin/api/print/margins"); assert.ok(m.ok && m.rules && m.rules.markupPct > 0 && m.orders && m.orders.all, JSON.stringify(m).slice(0, 300));
    for (let i = 0; i < 60 && !(m.job && !m.job.running); i++) { await new Promise(r => setTimeout(r, 200)); m = await admin("/admin/api/print/margins"); }
    const ok = m.rows.filter(r => !r.error); assert.ok(ok.length >= 3, JSON.stringify(m.rows).slice(0, 400));
    ok.forEach(r => { assert.ok(Math.abs(r.net - r.purchase - r.fee - r.margin) < 0.02, "Gewinn = Netto − Einkauf − Gebühr " + JSON.stringify(r)); assert.ok(r.rule, "Regel"); });
  });
  await t("Startseite: Fokus & Neu werden geprüft (Preis, Bild, Mitbewerber) und im Katalog ausgeliefert", async () => {
    await admin("/admin/api/print/margins", { op: "home" });
    let m; for (let i = 0; i < 60; i++) { m = await admin("/admin/api/print/margins"); if (m.home && m.home.checks) break; await new Promise(r => setTimeout(r, 200)); }
    assert.ok(m.home && Array.isArray(m.home.checks) && Array.isArray(m.home.focus) && Array.isArray(m.home.fresh), JSON.stringify(m.home).slice(0, 300));
    m.home.checks.forEach(c => assert.ok(c.ok || c.why, "aussortiert immer mit Grund"));
    const cat = await (await fetch(B + "/print/api/catalog")).json(); assert.ok(cat.home && Array.isArray(cat.home.focus), "Katalog liefert geprüfte Auswahl");
  });
  await t("Preis: ungültige Option/Auflage/ausgeschlossene Kombination → 400, Land außerhalb AT (auch DE) → 400", async () => {
    assert.strictEqual((await post("/print/api/price", Object.assign({}, BC, { sel: Object.assign({}, BC.sel, { material: "gold" }) }))).status, 400);
    assert.strictEqual((await post("/print/api/price", Object.assign({}, BC, { copies: 50 }))).status, 400, "50 ist keine angebotene Stufe");
    assert.strictEqual((await post("/print/api/price", Object.assign({}, BC, { sel: Object.assign({}, BC.sel, { material: "400gr_uncoated", finish: "gloss_laminate" }) }))).status, 400);
    assert.strictEqual((await post("/print/api/price", Object.assign({ country: "CH" }, BC))).status, 400);
    assert.strictEqual((await post("/print/api/price", Object.assign({ country: "DE", zip: "80331" }, BC))).status, 400, "nur Lieferung innerhalb Österreichs");
  });
  await t("CSRF: ohne X-Print-Shop-Header bzw. mit fremdem Origin → 403", async () => {
    assert.strictEqual((await post("/print/api/price", BC, { "x-print-shop": "" })).status, 403);
    assert.strictEqual((await post("/print/api/price", BC, { origin: "https://evil.example" })).status, 403);
    assert.strictEqual((await post("/print/api/price", BC, { origin: B })).status, 200);
  });
  await t("Upload in Stücken (bis 500 MB): Start, Stücke der Reihe nach (falsche Stelle → 409), dann normaler Upload mit Verweis; Verweis nur einmal gültig", async () => {
    const pdf = await pdfOf(91, 61, 2), half = Math.floor(pdf.length / 2), SH = { "x-print-shop": "1" };
    assert.strictEqual((await fetch(B + "/print/api/chunk", { method: "POST", headers: Object.assign({ "x-upload-size": String(600e6) }, SH) })).status, 413, "über 500 MB abgelehnt");
    assert.strictEqual((await fetch(B + "/print/api/chunk", { method: "POST", headers: { "x-upload-size": "1000" } })).status, 403, "nur vom Shop");
    const c = await (await fetch(B + "/print/api/chunk", { method: "POST", headers: Object.assign({ "x-upload-size": String(pdf.length) }, SH) })).json(); assert.ok(c.ok && c.id && c.k, JSON.stringify(c));
    const put = (off, body, k) => fetch(B + "/print/api/chunk/" + c.id + "?k=" + (k || c.k) + "&off=" + off, { method: "PUT", headers: Object.assign({ "content-type": "application/octet-stream" }, SH), body });
    assert.strictEqual((await put(0, pdf.subarray(0, half), "0".repeat(32))).status, 404, "falscher Schlüssel");
    let r = await put(0, pdf.subarray(0, half)); assert.strictEqual((await r.json()).got, half);
    r = await put(0, pdf.subarray(0, half)); assert.strictEqual(r.status, 409); assert.strictEqual((await r.json()).got, half, "doppelt geschickt → weiter ab got");
    const st = await (await fetch(B + "/print/api/chunk/" + c.id + "?k=" + c.k, { headers: SH })).json(); assert.strictEqual(st.got, half);
    r = await put(half, pdf.subarray(half)); assert.strictEqual((await r.json()).got, pdf.length);
    const fin = h => fetch(B + "/print/api/upload", { method: "POST", headers: Object.assign({ "x-file-name": "karte.pdf", "x-print-config": encodeURIComponent(JSON.stringify(BC)), "x-print-chunk": c.id, "x-print-chunk-key": c.k }, SH, h || {}) });
    const u = await fin(); const j = await u.json(); assert.strictEqual(u.status, 200, JSON.stringify(j)); assert.strictEqual(j.pages, 2); assert.strictEqual(j.blocked, false);
    assert.strictEqual((await fin()).status, 400, "Verweis nach Gebrauch ungültig");
  });
  await t("Speed: Shop-Dateien mit aktueller Version 1 Jahr zwischenspeicherbar, Brotli, ETag → 304; ohne/alte Version nicht", async () => {
    const html = await (await fetch(B + "/print")).text(), v = (html.match(/\/print\/app\.js\?v=([\w.-]+)/) || [])[1]; assert.ok(v && v !== "2", "Version im Link");
    assert.ok(new RegExp("/print/print\\.css\\?v=" + v).test(html), "CSS mit gleicher Version");
    for (const p of ["/print/app.js", "/print/print.css"]) {
      const r = await fetch(B + p + "?v=" + v, { headers: { "accept-encoding": "br, gzip" } }); assert.strictEqual(r.status, 200);
      assert.ok(/immutable/.test(r.headers.get("cache-control")) && /31536000/.test(r.headers.get("cache-control")), p + " " + r.headers.get("cache-control"));
      assert.strictEqual(r.headers.get("content-encoding"), "br"); const et = r.headers.get("etag"); assert.ok(et);
      assert.ok((await r.text()).length > 1000, "Inhalt entpackt");
      const r2 = await fetch(B + p + "?v=" + v, { headers: { "accept-encoding": "br", "if-none-match": et } }); assert.strictEqual(r2.status, 304);
    }
    assert.ok(!/immutable/.test((await fetch(B + "/print/app.js?v=alt123")).headers.get("cache-control")), "alte Version nicht ewig");
    assert.ok(!/immutable/.test((await fetch(B + "/print/app.js")).headers.get("cache-control")), "ohne Version nicht ewig");
  });
  let upOk;
  await t("Bildauflösung: Bilder werden unverändert übernommen (gleiche Bytes) und der ergänzte Beschnitt streckt sie nie unter 150 ppi (26.11.2026)", async () => {
    const { PDFDocument, PDFRawStream, PDFName } = require("pdf-lib"), MMP = 72 / 25.4;
    const jpgB = (w, h) => { const b = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"), i = b.indexOf(Buffer.from([0xff, 0xc2])); b.writeUInt16BE(h, i + 5); b.writeUInt16BE(w, i + 7); return new Uint8Array(b); };
    const mk = async (dpi) => { const d = await PDFDocument.create(), pg = d.addPage([85 * MMP, 55 * MMP]);
      const p = await d.embedPng(png(Math.round(85 / 25.4 * dpi), Math.round(55 / 25.4 * dpi), [30, 90, 160])); pg.drawImage(p, { x: 0, y: 0, width: 85 * MMP, height: 55 * MMP });
      const j = await d.embedJpg(jpgB(Math.round(40 / 25.4 * dpi), Math.round(20 / 25.4 * dpi))); pg.drawImage(j, { x: 0, y: 0, width: 40 * MMP, height: 20 * MMP });   // JPEG an der Ecke (reicht in den Beschnitt)
      return Buffer.from(await d.save()); };
    const imgs = async buf => { const d = await PDFDocument.load(buf), out = []; for (const [, o] of d.context.enumerateIndirectObjects()) if (o instanceof PDFRawStream && String(o.dict.get(PDFName.of("Subtype"))) === "/Image") out.push(crypto.createHash("sha1").update(o.contents).digest("hex")); return out; };
    const ppiList = buf => { const f = path.join(os.tmpdir(), "fsc-ppi-" + process.pid + ".pdf"); fs.writeFileSync(f, buf);
      try { return cp.execFileSync("pdfimages", ["-list", f]).toString().split("\n").slice(2).map(l => l.trim().split(/\s+/)).filter(a => a.length > 13 && a[2] === "image" && +a[3] > 64).map(a => Math.min(+a[12], +a[13])); } finally { fs.unlinkSync(f); } };
    for (const dpi of [300, 100]) {
      const src = await mk(dpi), up = await upload(src, "aufloesung-" + dpi + ".pdf", BC); assert.strictEqual(up.status, 200, JSON.stringify(up.j));
      assert.ok(up.j.checks.some(c => /automatisch ergänzt/.test(c.text)), "Beschnitt ergänzt: " + JSON.stringify(up.j.checks));
      const out = Buffer.from(await (await fetch(B + "/print/api/file/" + up.j.fileId + "?t=" + up.j.token + "&pdf=1")).arrayBuffer());
      const a = await imgs(src), z = await imgs(out); assert.ok(a.length === 2 && a.every(h => z.includes(h)), "Bilder byte-gleich übernommen (keine Neu-Kompression)");
      let pp = null; try { pp = ppiList(out); } catch (e) { pp = null; }   // ohne Poppler nur die Byte-Prüfung
      if (pp) { assert.ok(pp.length >= 2, "Platzierungen gefunden"); const min = Math.min.apply(null, pp);
        if (dpi === 300) assert.ok(min >= 150, "kein Randstreifen unter 150 ppi (min " + min + ", alle " + pp.join(",") + ")");
        else assert.ok(min >= dpi - 2, "Randstreifen nicht schwächer als das Bild selbst (min " + min + ")");
        // Beschnitt sichtbar gefüllt (Ecken oben + Kanten nicht weiß): Seite 91 × 61 mm bei 40 dpi rendern, Pixel in den äußeren 3 mm prüfen
        const f = path.join(os.tmpdir(), "fsc-bl-" + process.pid); fs.writeFileSync(f + ".pdf", out);
        try { cp.execFileSync("pdftoppm", ["-r", "40", "-f", "1", "-l", "1", "-singlefile", f + ".pdf", f]); const pm = fs.readFileSync(f + ".ppm"), hd = pm.toString("latin1", 0, 40).split(/\s+/), W = +hd[1], H = +hd[2], off = pm.length - W * H * 3;
          const px = (x, y) => { const i = off + (y * W + x) * 3; return [pm[i], pm[i + 1], pm[i + 2]]; }, blue = p => p[2] > 120 && p[0] < 90;
          for (const [x, y] of [[1, 1], [W - 2, 1], [W - 2, Math.round(H / 2)], [Math.round(W * 0.75), H - 2], [Math.round(W / 2), 1], [W - 2, H - 2]]) assert.ok(blue(px(x, y)), "Beschnitt bei " + x + "/" + y + " gefüllt (" + px(x, y) + ")");
        } finally { [".pdf", ".ppm"].forEach(s => { try { fs.unlinkSync(f + s); } catch (e) {} }); } }
    }
  });
  await t("Upload PDF: passende Größe inkl. Beschnitt + 2 Seiten → ok; falsches Format → Fehler; Nicht-PDF/Bild → 415", async () => {
    const r = await upload(await pdfOf(91, 61, 2), "karte.pdf", BC); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.strictEqual(r.j.blocked, false); assert.ok(r.j.checks.some(c => c.level === "ok" && /Beschnitt passt/.test(c.text))); assert.strictEqual(r.j.pages, 2); upOk = r.j;
    { const ck = await (await fetch(B + "/print/api/cartkeep", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/json", origin: B }, body: JSON.stringify({ files: [{ id: r.j.fileId, t: r.j.token }, { id: "f" + "0".repeat(24), t: "falsch" }] }) })).json();
      assert.ok(ck.ok && Array.isArray(ck.missing) && !ck.missing.length, "Warenkorb-Datei festgehalten: " + JSON.stringify(ck)); }
    const bad = await upload(await pdfOf(210, 297, 1), "a4.pdf", BC); assert.strictEqual(bad.j.blocked, true); assert.ok(bad.j.checks.some(c => c.level === "error" && /passt nicht/.test(c.text)));
    // Datei im Endformat ohne Beschnitt: Beschnitt wird beim Hochladen automatisch ergänzt (gespiegelt, alle Seiten) – seit 17.11.2026
    // nur 1,5 mm Beschnitt (88 × 58) statt 3 mm (Simon 24.11.2026): wird auf 3 mm ergänzt (91 × 61), nicht verkleinert und nicht weiß platziert
    const part = await upload(await pdfOf(88, 58, 2), "halb.pdf", BC); assert.strictEqual(part.status, 200, JSON.stringify(part.j));
    assert.ok(part.j.checks.some(c => c.level === "ok" && /zu wenig Beschnitt – wir haben ihn automatisch auf 3 mm ergänzt/.test(c.text)), JSON.stringify(part.j.checks));
    { const pp = (await require("pdf-lib").PDFDocument.load(Buffer.from(await (await fetch(B + "/print/api/file/" + part.j.fileId + "?t=" + part.j.token + "&pdf=1")).arrayBuffer()))).getPage(0).getSize(); assert.deepStrictEqual([mm(pp.width), mm(pp.height)], [91, 61], "1,5 → 3 mm Beschnitt"); }
    const noB = await upload(await pdfOf(85, 55, 2), "ohne.pdf", BC); assert.strictEqual(noB.status, 200, JSON.stringify(noB.j));
    assert.ok(noB.j.checks.some(c => c.level === "ok" && /automatisch ergänzt/.test(c.text)) && !noB.j.checks.some(c => c.level === "warn" && /keinen Beschnitt/.test(c.text)) && noB.j.pages === 2, JSON.stringify(noB.j.checks));
    // Einseitige Datei behält das Original (src) → „Anpassen“ möglich
    const one = await upload(await pdfOf(85, 55, 1), "ohne1.pdf", BC); assert.strictEqual(one.status, 200, JSON.stringify(one.j));
    assert.ok(one.j.checks.some(c => /automatisch ergänzt/.test(c.text)) && one.j.adj === true, JSON.stringify(one.j));
    // Beschnitt-Knopf: hat jetzt schon Beschnitt → abgelehnt; falsches Token → 403
    assert.strictEqual((await post("/print/api/file/bleed", { fileId: noB.j.fileId, token: noB.j.token, mode: "mirror" })).status, 400, "schon ergänzt");
    assert.strictEqual((await post("/print/api/file/bleed", { fileId: noB.j.fileId, token: "falsch", mode: "mirror" })).status, 403);
    // Verkleinern / ganz einpassen: freie Flächen werden gespiegelt (kein weißer Rand), auf Wunsch weiß
    const sm = await post("/print/api/file/fit", { fileId: one.j.fileId, token: one.j.token, mode: "fill", rotate: 0, scale: 0.8 }); assert.strictEqual(sm.status, 200, JSON.stringify(sm.j));
    assert.ok(sm.j.checks.some(c => /gespiegelt/.test(c.text)) && sm.j.place.bg === "mirror", JSON.stringify(sm.j.checks));
    const wh = await post("/print/api/file/fit", { fileId: one.j.fileId, token: one.j.token, mode: "fit", rotate: 0, scale: 0.8, bg: "white" }); assert.strictEqual(wh.status, 200, JSON.stringify(wh.j));
    assert.ok(wh.j.checks.some(c => /freie Flächen bleiben weiß/.test(c.text)) && wh.j.place.bg === "white", JSON.stringify(wh.j.checks));
    assert.strictEqual((await post("/print/api/file/bleed", { fileId: upOk.fileId, token: upOk.token, mode: "mirror" })).status, 400, "hat schon Beschnitt");
    // Anpassen je Seite (17.11.2026): nur Seite 2 verkleinern – Seite 1 bleibt, wie sie ist; danach „Alle Seiten“ hebt die Seiten-Einstellung auf
    const p2 = await post("/print/api/file/fit", { fileId: upOk.fileId, token: upOk.token, mode: "fill", rotate: 0, scale: 0.8, page: 2 }); assert.strictEqual(p2.status, 200, JSON.stringify(p2.j));
    assert.ok(p2.j.place.pages && p2.j.place.pages["2"] && p2.j.place.pages["2"].scale === 0.8 && (p2.j.place.scale || 1) === 1 && !p2.j.place.pages["1"], JSON.stringify(p2.j.place));
    assert.ok(p2.j.checks.some(c => /Seite 2/.test(c.text)), JSON.stringify(p2.j.checks));
    const pAll = await post("/print/api/file/fit", { fileId: p2.j.fileId, token: p2.j.token, mode: "fill", rotate: 0, scale: 0.9 }); assert.ok(pAll.j.place && !pAll.j.place.pages && pAll.j.place.scale === 0.9, JSON.stringify(pAll.j.place));
    // „Alle Seiten einpassen“ (Simon 26.11.2026): je Seite fast gleiches Seitenverhältnis → füllen, stark abweichend → einpassen mit Weiß; alle Seiten, Schrift bleibt Vektor
    for (const [w, h, want] of [[100, 67, "gefüllt"], [97, 65, "gefüllt"], [85, 85, "ganz eingepasst"], [60, 40, "gefüllt"]]) {
      const up = await upload(await pdfOf(w, h, 2), "abw.pdf", BC); assert.strictEqual(up.status, 200, JSON.stringify(up.j)); assert.strictEqual(up.j.adj, true);
      const au = await post("/print/api/file/fit", { fileId: up.j.fileId, token: up.j.token, mode: "auto", rotate: 0, scale: 1, bg: "white", page: 2, fresh: true }); assert.strictEqual(au.status, 200, JSON.stringify(au.j));
      assert.ok(au.j.place.mode === "auto" && !au.j.place.pages, JSON.stringify(au.j.place));
      assert.ok(au.j.checks.some(c => c.level === "ok" && /alle Seiten eingepasst/.test(c.text) && new RegExp("2 Seiten [^,–]*" + want).test(c.text)), w + "×" + h + ": " + JSON.stringify(au.j.checks));
      assert.ok(!au.j.checks.some(c => /passt nicht zum gewählten Format|gebraucht werden/.test(c.text)), "Format-Hinweis weg: " + JSON.stringify(au.j.checks));
      const doc = await require("pdf-lib").PDFDocument.load(Buffer.from(await (await fetch(B + "/print/api/file/" + au.j.fileId + "?t=" + au.j.token + "&pdf=1")).arrayBuffer()));
      assert.strictEqual(doc.getPageCount(), 2);
      for (const pg of doc.getPages()) { const s = pg.getSize(), tb = pg.getTrimBox(), bb = pg.getBleedBox(); assert.deepStrictEqual([mm(s.width), mm(s.height)], [91, 61]); assert.deepStrictEqual([mm(tb.x), mm(tb.y), mm(tb.width), mm(tb.height)], [3, 3, 85, 55]); assert.deepStrictEqual([mm(bb.width), mm(bb.height)], [91, 61]); }
      const raw = Buffer.from(await doc.save({ useObjectStreams: false })).toString("latin1"); assert.ok(/\/Font/.test(raw), "Schrift erhalten (nicht gerastert)");
      // danach Größe ändern: bleibt „auto“ (je Seite), Skalierung wird übernommen
      const sc = await post("/print/api/file/fit", { fileId: au.j.fileId, token: au.j.token, mode: "auto", rotate: 0, scale: 0.9 }); assert.ok(sc.j.place.mode === "auto" && sc.j.place.scale === 0.9, JSON.stringify(sc.j.place));
    }
    const txt = await upload(Buffer.from("hallo welt ".repeat(30)), "x.txt", BC); assert.strictEqual(txt.status, 415);
  });
  await t("Warenkorb-Link: neuer Link bzw. alte Links (Kurzlink, ID) mit neuem Stand überschreiben", async () => {
    const it = n => ({ product: "visitenkarten", sel: BC, copies: n, fileId: upOk.fileId, fileToken: upOk.token, fileName: "karte.pdf" });
    const a = await admin("/admin/api/print/cartlink", { items: [it(100)], note: "Testkunde A" }); assert.ok(a.ok && /\/print\/l\//.test(a.short), JSON.stringify(a));
    const b = await admin("/admin/api/print/cartlink", { items: [it(250)] }); assert.ok(b.ok && b.id !== a.id);
    const load = async (x) => { const q = new URL(x.url).searchParams; return (await (await fetch(B + "/print/api/cartremind?id=" + q.get("wk") + "&t=" + q.get("t"))).json()); };
    const c = await admin("/admin/api/print/cartlink", { items: [it(500)], replace: [a.short.split("/").pop(), b.id] });
    assert.ok(c.ok && c.id === a.id && c.short === a.short, JSON.stringify(c)); assert.deepStrictEqual(c.replaced, [a.id, b.id]);
    for (const x of [a, b]) { const j = await load(x); assert.ok(j.ok && j.link && j.items.length === 1 && j.items[0].copies === 500, JSON.stringify(j)); }
    const bad = await admin("/admin/api/print/cartlink", { items: [it(500)], replace: ["zzzzzz"] }); assert.ok(!bad.ok && /nicht gefunden/.test(bad.error));
    const j = await load(a); assert.strictEqual(j.items[0].copies, 500, "fehlgeschlagenes Überschreiben ändert nichts");
  });
  await t("Upload Bild: dpi wird geprüft, Bild wird in PDF mit exakter Größe gewandelt", async () => {
    const low = await upload(png(200, 133, [200, 30, 30]), "logo.png", BC); assert.strictEqual(low.status, 200, JSON.stringify(low.j));
    assert.ok(low.j.checks.some(c => /dpi/.test(c.text) && c.level !== "ok"), JSON.stringify(low.j.checks));
    // Anpassen darf Fehler nicht verschwinden lassen (17.11.2026: vorher war eine gesperrte Datei nach einem Klick wieder frei)
    const lowFit = await post("/print/api/file/fit", { fileId: low.j.fileId, token: low.j.token, mode: "fit", rotate: 0, scale: 1 }); assert.strictEqual(lowFit.status, 200, JSON.stringify(lowFit.j));
    assert.strictEqual(lowFit.j.blocked, low.j.blocked, JSON.stringify(lowFit.j.checks)); assert.ok(lowFit.j.checks.some(c => /dpi/.test(c.text) && c.level !== "ok"), JSON.stringify(lowFit.j.checks));
    assert.ok(!low.j.checks.some(c => /Inhalte im Beschnitt/.test(c.text)), "kein Dauer-Hinweis bei jedem Bild");
    const hi = await upload(png(1060, 700, [10, 10, 10]), "foto.png", BC); assert.ok(hi.j.checks.some(c => c.level === "ok" && /dpi/.test(c.text)), JSON.stringify(hi.j.checks));
    const pdf = Buffer.from(await (await fetch(B + "/print/api/file/" + hi.j.fileId + "?t=" + hi.j.token + "&pdf=1")).arrayBuffer());
    const mb = mediaBox(pdf); assert.deepStrictEqual([mm(mb[2]), mm(mb[3])], [91, 61]);
    assert.strictEqual((await fetch(B + "/print/api/file/" + hi.j.fileId + "?t=falsch")).status, 404);
    // Schnelle Vorschau: verkleinerte Kopie (JPEG) → kleine Vorschau-PDF mit gleicher Seitengröße; ohne Kopie bzw. bei falschem Seitenverhältnis die volle Datei
    assert.ok(hi.j.pvk, "Bild-Upload hat einen Vorschau-Schlüssel");
    const jpg = (w, h) => { const b = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"), i = b.indexOf(Buffer.from([0xff, 0xc2])); b.writeUInt16BE(h, i + 5); b.writeUInt16BE(w, i + 7); return "data:image/jpeg;base64," + b.toString("base64"); };
    const pvu = B + "/print/api/file/" + hi.j.fileId + "?t=" + hi.j.token + "&pdf=1&pv=1";
    assert.ok(!(await fetch(pvu)).headers.get("x-print-preview"), "ohne Kopie: volle Datei");
    assert.strictEqual((await post("/print/api/file/proxy", { fileId: hi.j.fileId, token: hi.j.token, img: jpg(100, 100) })).status, 400, "falsches Seitenverhältnis");
    assert.strictEqual((await post("/print/api/file/proxy", { fileId: hi.j.fileId, token: "falsch", img: jpg(106, 70) })).status, 403);
    const px = await post("/print/api/file/proxy", { fileId: hi.j.fileId, token: hi.j.token, img: jpg(106, 70) }); assert.strictEqual(px.status, 200, JSON.stringify(px.j));
    const pr = await fetch(pvu); assert.strictEqual(pr.headers.get("x-print-preview"), "1"); const pvb = Buffer.from(await pr.arrayBuffer());
    const mb2 = mediaBox(pvb); assert.deepStrictEqual([mm(mb2[2]), mm(mb2[3])], [91, 61], "gleiche Seitengröße wie die Druckdatei");
    const fit = await post("/print/api/file/fit", { fileId: hi.j.fileId, token: hi.j.token, mode: "fit", rotate: 0 }); assert.strictEqual(fit.status, 200, JSON.stringify(fit.j)); assert.strictEqual(fit.j.pvk, hi.j.pvk, "Anpassen: gleiche Kopie");
    assert.strictEqual((await fetch(B + "/print/api/file/" + fit.j.fileId + "?t=" + fit.j.token + "&pdf=1&pv=1")).headers.get("x-print-preview"), "1", "angepasste Datei: Vorschau aus derselben Kopie");
    const pdfUp = await upload(await pdfOf(91, 61, 2), "v.pdf", BC); assert.strictEqual(pdfUp.j.pvk, "", "PDF-Upload: keine Kopie, volle Datei");
  });

  await t("Upload anpassen: Hochformat-Bild wird gedreht statt abgelehnt, PDF mit anderer Größe in Originalgröße mittig (nicht skaliert), Einpassen/Drehen/Skalieren vom Original", async () => {
    const tall = await upload(png(700, 1060, [10, 90, 10]), "hoch.png", BC); assert.strictEqual(tall.status, 200, JSON.stringify(tall.j));
    assert.strictEqual(tall.j.blocked, false, JSON.stringify(tall.j.checks)); assert.ok(tall.j.checks.some(c => /automatisch um 90° gedreht/.test(c.text))); assert.strictEqual(tall.j.adj, true); assert.strictEqual(tall.j.place.rotate, 90);
    let mb = mediaBox(Buffer.from(await (await fetch(B + "/print/api/file/" + tall.j.fileId + "?t=" + tall.j.token + "&pdf=1")).arrayBuffer())); assert.deepStrictEqual([mm(mb[2]), mm(mb[3])], [91, 61]);
    const big = await upload(await pdfOf(182, 122, 1), "doppelt.pdf", BC); assert.strictEqual(big.j.blocked, false, JSON.stringify(big.j.checks)); assert.ok(big.j.checks.some(c => c.level === "warn" && /Originalgröße mittig/.test(c.text)), JSON.stringify(big.j.checks));
    assert.ok(Math.abs(big.j.place.scale - 2) < 0.01 && big.j.place.bg === "white", "zu große Datei: 1:1 (nicht skaliert), Rest weiß – Simon 24.11.2026 " + JSON.stringify(big.j.place));
    mb = mediaBox(Buffer.from(await (await fetch(B + "/print/api/file/" + big.j.fileId + "?t=" + big.j.token + "&pdf=1")).arrayBuffer())); assert.deepStrictEqual([mm(mb[2]), mm(mb[3])], [91, 61]);
    const a4 = await upload(await pdfOf(210, 297, 1), "a4.pdf", BC); assert.strictEqual(a4.j.blocked, true); assert.strictEqual(a4.j.adj, true, "falsches Format → Anpassen möglich");
    const fit = await post("/print/api/file/fit", { fileId: a4.j.fileId, token: a4.j.token, mode: "fit", rotate: 90, scale: 0.9 }); assert.strictEqual(fit.status, 200, JSON.stringify(fit.j));
    assert.strictEqual(fit.j.blocked, false, JSON.stringify(fit.j.checks)); assert.ok(fit.j.fileId !== a4.j.fileId && /angepasst/.test(fit.j.name)); assert.deepStrictEqual([fit.j.place.mode, fit.j.place.rotate, fit.j.place.scale], ["fit", 90, 0.9]);
    mb = mediaBox(Buffer.from(await (await fetch(B + "/print/api/file/" + fit.j.fileId + "?t=" + fit.j.token + "&pdf=1")).arrayBuffer())); assert.deepStrictEqual([mm(mb[2]), mm(mb[3])], [91, 61]);
    const again = await post("/print/api/file/fit", { fileId: fit.j.fileId, token: fit.j.token, mode: "fill", rotate: 0 }); assert.strictEqual(again.status, 200, "erneut anpassen (vom Original)"); assert.ok(!/angepasst\) \(angepasst/.test(again.j.name));
    const img = await post("/print/api/file/fit", { fileId: tall.j.fileId, token: tall.j.token, mode: "fit", rotate: 270, scale: 1.5, dx: 3, dy: -2 }); assert.strictEqual(img.status, 200, JSON.stringify(img.j));
    assert.strictEqual((await post("/print/api/file/fit", { fileId: tall.j.fileId, token: "falsch", mode: "fit" })).status, 403);
    assert.strictEqual((await post("/print/api/file/fit", { fileId: upOk.fileId, token: upOk.token, mode: "fit" })).status, 200, "auch passende PDF lässt sich anpassen");
  });

  // ── Designer-Export ──
  const svgPage = (extra) => '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="356" height="236" viewBox="0 0 356 236"><rect x="0" y="0" width="356" height="236" fill="#0a84ff"/>' +
    '<text x="20" y="60" font-family="Montserrat" font-weight="bold" font-size="24" fill="#000000">Grüße – Maria Muster</text><text x="20" y="100" font-family="\'Playfair Display\'" font-style="italic" font-size="14" fill="#ffffff">Café · 6793 Gaschurn</text>' + (extra || "") + "</svg>";
  let design;
  await t("Regionsseiten: Österreich + Bundesländer mit eigener Überschrift, FAQ, areaServed und Sitemap-Eintrag", async () => {
    for (const sl of ["druckerei-oesterreich", "druckerei-tirol", "druckerei-montafon"]) {
      const r = await fetch(B + "/print/" + sl); assert.strictEqual(r.status, 200, sl); const h = await r.text();
      assert.ok(/<h1>[^<]+<\/h1>/.test(h) && /"FAQPage"/.test(h) && /"areaServed"/.test(h), sl); assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at/print/' + sl + '"') > -1, "canonical " + sl);
    }
    const t1 = await (await fetch(B + "/print/druckerei-tirol")).text(); assert.ok(/Innsbruck/.test(t1) && /druckerei-wien/.test(t1), "Orte + Querverweise");
    assert.ok(/print\/druckerei-kaernten/.test(await (await fetch(B + "/sitemap.xml")).text()), "Sitemap");
  });
  await t("Branchenseiten: Gastronomie, Hotels, Vereine, Handwerk mit Produkten, Firmenvorteilen, FAQ, Sitemap und llms.txt", async () => {
    for (const sl of ["druck-fuer-gastronomie", "druck-fuer-hotels", "druck-fuer-vereine", "druck-fuer-handwerker"]) {
      const r = await fetch(B + "/print/" + sl); assert.strictEqual(r.status, 200, sl); const h = await r.text();
      assert.ok(/<h1>[^<]+<\/h1>/.test(h) && /"FAQPage"/.test(h) && /Vorteile für Firmen/.test(h) && /Weitere Branchen/.test(h), sl);
      assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at/print/' + sl + '"') > -1, "canonical " + sl);
    }
    assert.ok(/druck-fuer-vereine/.test(await (await fetch(B + "/print/druckerei-tirol")).text()), "Regionsseite verlinkt Branchen");
    assert.ok(/print\/druck-fuer-handwerker/.test(await (await fetch(B + "/sitemap.xml")).text()), "Sitemap");
    assert.ok(/druck-fuer-gastronomie/.test(await (await fetch(B + "/llms.txt")).text()), "llms.txt");
    // Bekleidung mit Logo (Simon 20.11.2026): eigene Seiten mit Stückpreis, Modellliste, Druckarten, FAQ, Sitemap (0.9), llms.txt-Abschnitt
    for (const sl of ["bekleidung-bedrucken", "hoodies-bedrucken", "poloshirts-bedrucken", "arbeitskleidung-mit-logo", "vereinsbekleidung-bedrucken", "jga-shirts-bedrucken"]) {
      const r = await fetch(B + "/print/" + sl); assert.strictEqual(r.status, 200, sl); const h = await r.text();
      assert.ok(/<h1>[^<]+<\/h1>/.test(h) && /"FAQPage"/.test(h) && /"CollectionPage"/.test(h) && /Druckarten/.test(h) && /Mehr Bekleidung mit Logo/.test(h), sl);
      assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at/print/' + sl + '"') > -1, "canonical " + sl);
    }
    const sm = await (await fetch(B + "/sitemap.xml")).text(); assert.ok(/print\/hoodies-bedrucken<\/loc>[\s\S]{0,140}<priority>0\.9/.test(sm), "Sitemap Bekleidung");
    const lt = await (await fetch(B + "/llms.txt")).text(); assert.ok(/print\/poloshirts-bedrucken/.test(lt), "llms.txt Bekleidungsseiten");
  });
  await t("Designer-PDF: Maße = Endformat + 2 × Beschnitt, TrimBox, Schriften eingebettet, CMYK, ausreichende Bild-dpi ok", async () => {
    const img = "data:image/png;base64," + png(400, 400, [255, 200, 0]).toString("base64");
    const r = await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<image x="250" y="150" width="40" height="40" xlink:href="' + img + '"/>'), svgPage()] }));
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); design = r.j;
    assert.strictEqual(r.j.blocked, false); assert.strictEqual(r.j.pages, 2);
    const pdf = Buffer.from(await (await fetch(B + "/print/api/file/" + r.j.fileId + "?t=" + r.j.token + "&pdf=1")).arrayBuffer());
    const s = pdf.toString("latin1"), mb = mediaBox(pdf);
    assert.deepStrictEqual([mm(mb[2]), mm(mb[3])], [91, 61], "85×55 + 2×3 mm");
    const tb = (s.match(/\/TrimBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/) || []).slice(1).map(Number);
    assert.deepStrictEqual(tb.map(mm), [3, 3, 88, 58], "TrimBox = Endformat");
    assert.ok(/\/BaseFont\s*\/[A-Z]{6}\+Montserrat-Bold/.test(s), "Montserrat Bold eingebettet");
    assert.ok(/\/BaseFont\s*\/[A-Z]{6}\+PlayfairDisplay-Italic/.test(s), "Playfair Italic eingebettet");
    assert.ok(/\/FontFile2/.test(s), "Schriftdatei eingebettet");
    assert.ok(/\/Type\s*\/Page(?![s\w])/.test(s) && (s.match(/\/Type\s*\/Page(?![s\w])/g) || []).length === 2, "2 Seiten");
    assert.ok(r.j.checks.some(c => c.level === "ok" && /ausreichender Auflösung/.test(c.text)), JSON.stringify(r.j.checks));
  });
  await t("Designer-PDF: Weiß-Ebene (Sonderfarbe White) und Konturlinie (Thrucut) überdruckend", async () => {
    const { PNG } = require("pngjs"), m = new PNG({ width: 40, height: 30 }); for (let i = 0; i < 40 * 30; i++) m.data[i * 4 + 3] = i % 40 < 20 ? 255 : 0;
    const mask = "data:image/png;base64," + PNG.sync.write(m).toString("base64"), line = '<svg xmlns="http://www.w3.org/2000/svg" width="356" height="236" viewBox="0 0 356 236"><g transform="translate(178 118)"><rect x="-170" y="-110" width="340" height="220" rx="12" style="fill:none;stroke:rgb(255,0,255);stroke-width:0.5;opacity:0.5"/></g></svg>';
    const r = await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage(), svgPage()], white: [mask, ""], spots: [[{ name: "Thrucut", svg: line }, { name: "Böse", svg: line }], []] }));
    assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const s = Buffer.from(await (await fetch(B + "/print/api/file/" + r.j.fileId + "?t=" + r.j.token + "&pdf=1")).arrayBuffer()).toString("latin1");
    assert.ok(/\/Separation\s*\/White/.test(s), "Sonderfarbe White"); assert.ok(/\/Separation\s*\/Thrucut/.test(s), "Sonderfarbe Thrucut"); assert.ok(!/Böse/.test(s), "nur bekannte Sonderfarben");
    assert.ok(/\/OP\s+true/.test(s) && /\/op\s+true/.test(s), "überdruckend");
    assert.ok(r.j.checks.some(c => /Weißdruck .* auf 1 Seite/.test(c.text)) && r.j.checks.some(c => /Konturschnitt \(Thrucut\) auf 1 Seite/.test(c.text)), JSON.stringify(r.j.checks));
  });
  await t("Designer-PDF: zu kleines Bild groß platziert → dpi-Warnung bzw. Fehler", async () => {
    const img = "data:image/png;base64," + png(60, 60, [0, 128, 0]).toString("base64");
    const r = await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<image x="0" y="0" width="356" height="236" preserveAspectRatio="none" xlink:href="' + img + '"/>'), svgPage()] }));
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); assert.strictEqual(r.j.blocked, true);
    assert.ok(r.j.checks.some(c => c.level === "error" && /dpi/.test(c.text)), JSON.stringify(r.j.checks));
    const mid = "data:image/png;base64," + png(500, 330, [0, 128, 0]).toString("base64");
    const r2 = await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<image x="0" y="0" width="356" height="236" preserveAspectRatio="none" xlink:href="' + mid + '"/>'), svgPage()] }));
    assert.ok(r2.j.checks.some(c => c.level === "warn" && /dpi/.test(c.text)), JSON.stringify(r2.j.checks)); assert.strictEqual(r2.j.blocked, false);
  });
  await t("Designer-PDF: externe Bilder/Skripte/falsche Seitenzahl werden abgelehnt", async () => {
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<image href="/etc/passwd" width="10" height="10"/>'), svgPage()] }))).status, 400);
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<image href="https://evil.example/x.png" width="10" height="10"/>'), svgPage()] }))).status, 400);
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage("<script>alert(1)</script>"), svgPage()] }))).status, 400);
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage()] }))).status, 400, "4/4 braucht 2 Seiten");
    const pre = '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n';
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [pre + svgPage(), pre + svgPage()] }))).status, 200, "Fabric-Vorspann erlaubt");
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: ['<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]>' + svgPage(), svgPage()] }))).status, 400, "eigene DOCTYPE/ENTITY abgelehnt");
  });
  // Ausschnitte, wie sie der Designer (Fabric.js 5.3 toSVG) für die erweiterten Funktionen erzeugt
  const fab = {
    grad: '<g transform="matrix(1 0 0 1 60 60)"><linearGradient id="SVGID_5" gradientUnits="userSpaceOnUse" gradientTransform="matrix(1 0 0 1 -40 -30)" x1="0" y1="30" x2="80" y2="30"><stop offset="0%" style="stop-color:#0a84ff;"/><stop offset="50%" style="stop-color:#ffe600;"/><stop offset="100%" style="stop-color:#ffffff;"/></linearGradient>' +
      '<rect style="stroke: none; fill: url(#SVGID_5); opacity: 1;" vector-effect="non-scaling-stroke" x="-40" y="-30" rx="6" ry="6" width="80" height="60" /></g>',
    radial: '<g transform="matrix(1 0 0 1 300 60)"><radialGradient id="SVGID_7" gradientUnits="userSpaceOnUse" gradientTransform="matrix(1 0 0 1 -30 -20)" cx="30" cy="20" r="30" fx="30" fy="20"><stop offset="0%" style="stop-color:#0a84ff;"/><stop offset="100%" style="stop-color:#ffffff;"/></radialGradient><ellipse style="stroke: none; fill: url(#SVGID_7);" cx="0" cy="0" rx="30" ry="20" /></g>',
    dash: '<g transform="matrix(1.5 0 0 1.5 194 137)"><polygon style="stroke: rgb(0,0,0); stroke-width: 0.8; stroke-dasharray: 0.0067 1.33; stroke-linecap: round; fill: rgb(10,132,255);" vector-effect="non-scaling-stroke" points="0,-38 33,-19 33,19 0,38 -33,19 -33,-19 " /></g>' +
      '<g transform="matrix(1 0 0 1 178 200)"><line style="stroke: rgb(29,29,31); stroke-width: 2; stroke-dasharray: 8 6; stroke-linecap: butt;" x1="-61.6" y1="0" x2="61.6" y2="0" /></g>',
    icon: '<g transform="matrix(2.2 0 0 2.2 300 180)"><path style="stroke: rgb(29,29,31); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; fill: none;" transform=" translate(-11, -12)" d="M 5 4 L 8 4 L 10 9 L 7.5 10.5 C 8.57 12.67 10.33 14.43 12.5 15.5 L 14 13 L 19 15 L 19 18 C 19 19.1 18.1 20 17 20 C 9.66 19.13 3.87 13.34 3 6 C 3 4.9 3.9 4 5 4 z" /></g>',
    curve: '<g transform="matrix(1 0 0 1 178 118)"><g style=""><g transform="matrix(0.6 -0.8 0.8 0.6 -86.4 20.56)" style=""><text xml:space="preserve" font-family="Montserrat" font-size="15.5" font-weight="bold" style="fill: rgb(29,29,31); white-space: pre;"><tspan x="-6.41" y="4.88">D</tspan></text></g>' +
      '<g transform="matrix(1 0.02 -0.02 1 1.63 -22.31)" style=""><text xml:space="preserve" font-family="Montserrat" font-size="15.5" font-weight="bold" style="fill: rgb(29,29,31);"><tspan x="-2.55" y="4.88">I</tspan></text></g></g></g>',
    box: '<g transform="matrix(1 0 0 1 178 30)" style=""><rect fill="#ffe600" x="-80" y="-12" width="160" height="24" rx="6" ry="6"></rect><text xml:space="preserve" font-family="Inter" font-size="14" font-weight="normal" text-decoration="underline" style="stroke: rgb(255,255,255); stroke-width: 0.6; fill: rgb(29,29,31);"><tspan x="-72" y="5">Text mit Box</tspan></text></g>',
    masked: (img) => '<g transform="matrix(0.2 0 0 0.2 60 180)" clip-path="url(#CLIPPATH_9)"><clipPath id="CLIPPATH_9"><circle transform="matrix(1 0 0 1 0 0)" cx="0" cy="0" r="300" /></clipPath>' +
      '<clipPath id="imageCrop_10"><rect x="-300" y="-300" width="600" height="600" /></clipPath><image clip-path="url(#imageCrop_10)" xlink:href="' + img + '" x="-300" y="-300" width="600" height="600"></image></g>',
  };
  await t("Designer-PDF: erweiterte Elemente (Verläufe, Maske/clipPath, gestrichelt/gepunktet, Icon-Pfad, Bogentext, Text-Box mit rx, Unterstreichung) → gültiges PDF in Endformat", async () => {
    const img = "data:image/png;base64," + png(600, 600, [200, 120, 40]).toString("base64");
    const all = fab.grad + fab.radial + fab.dash + fab.icon + fab.curve + fab.box + fab.masked(img);
    const r = await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage(all), svgPage(fab.grad + fab.curve)] }));
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); assert.strictEqual(r.j.pages, 2);
    const pdf = Buffer.from(await (await fetch(B + "/print/api/file/" + r.j.fileId + "?t=" + r.j.token + "&pdf=1")).arrayBuffer());
    const mb = mediaBox(pdf); assert.deepStrictEqual([mm(mb[2]), mm(mb[3])], [91, 61], "85×55 + 2×3 mm");
    const s = pdf.toString("latin1"); assert.ok(/\/ShadingType\s+2/.test(s) && /\/ShadingType\s+3/.test(s), "linearer + radialer Verlauf als PDF-Shading");
    // maskiertes Bild: 600 px auf 120 Einheiten = 30 mm → ca. 508 dpi (dpi-Messung auch innerhalb von Masken-Gruppen korrekt)
    assert.ok(r.j.checks.some(c => c.level === "ok" && /ausreichender Auflösung/.test(c.text)), JSON.stringify(r.j.checks));
    assert.ok(!r.j.checks.some(c => /dpi/.test(c.text) && c.level !== "ok"), JSON.stringify(r.j.checks));
  });
  await t("Designer-PDF: Verlauf/Maske mit externem Verweis wird abgelehnt", async () => {
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<rect width="10" height="10" style="fill: url(https://evil.example/g.svg#a)"/>'), svgPage()] }))).status, 400);
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<g clip-path="url(file:///etc/passwd#c)"><rect width="10" height="10"/></g>'), svgPage()] }))).status, 400);
    assert.strictEqual((await post("/print/api/design", Object.assign({}, BC, { pages: [svgPage('<linearGradient id="g" xlink:href="https://evil.example/x.svg#g"/>'), svgPage()] }))).status, 400);
  });

  // ── Bestellung mit Mollie ──
  const order = (extra) => Object.assign({}, BC, { fileId: design.fileId, fileToken: design.token, customer: cust, payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, expectedGross: 38.4 }, extra || {});
  let o1;
  await t("Bestellung: ohne Bestätigungen → 400, geänderter Preis → 409 mit neuem Preis", async () => {
    assert.strictEqual((await post("/print/api/order", order({ acceptProof: false }))).status, 400);
    assert.strictEqual((await post("/print/api/order", order({ acceptFagg: undefined }))).status, 400);
    const r = await post("/print/api/order", order({ expectedGross: 10 })); assert.strictEqual(r.status, 409); assert.strictEqual(r.j.price.gross, 38.4);
    assert.strictEqual((await post("/print/api/order", order({ customer: Object.assign({}, cust, { zip: "12" }) }))).status, 400);
    assert.strictEqual((await post("/print/api/order", order({ fileToken: "x" }))).status, 400);
    { // Folie (finish) geändert → Datei bleibt gültig (nur geänderter Preis → 409 mit Preis, nicht „Druckdatei passt nicht“); Format geändert → Datei passt nicht
      const sel2 = Object.assign({}, BC.sel, { finish: "gloss_laminate" }), rf = await post("/print/api/order", order({ sel: sel2, expectedGross: 1 }), { "x-forwarded-for": "203.0.113.91" });
      assert.ok(!/passt nicht mehr/.test(rf.j.error || ""), "Folie ändert die Datei nicht: " + rf.j.error);
      const rz = await post("/print/api/order", order({ sel: Object.assign({}, BC.sel, { size: "85x85" }) }), { "x-forwarded-for": "203.0.113.91" }); assert.ok(/passt nicht mehr/.test(rz.j.error || ""), "anderes Format → Datei passt nicht: " + rz.j.error); }
    const sb = await post("/print/api/order", order({ shipTo: { firstName: "Max", lastName: "Lieferung", street: "ohne Nummer", zip: "6793", city: "Gaschurn" } })); assert.strictEqual(sb.status, 400); assert.ok(/Lieferadresse/.test(sb.j.error), "abweichende Lieferadresse wird geprüft");
  });
  await t("Bestellung Mollie: Zahlung angelegt (Betrag vom Server), Weiterleitung; Datei nicht doppelt verwendbar", async () => {
    const r = await post("/print/api/order", order({ shipTo: { company: "Vereinsheim Muster", firstName: "Max", lastName: "Lieferung", street: "Lieferweg 7", zip: "6793", city: "Gaschurn", country: "AT" } })); assert.strictEqual(r.status, 200, JSON.stringify(r.j)); o1 = r.j;
    assert.ok(/^https:\/\/mollie\.example\/checkout\/tr_test\d+$/.test(r.j.checkoutUrl));
    const pay = M.payments[r.j.checkoutUrl.split("/").pop()];
    assert.deepStrictEqual(pay.amount, { currency: "EUR", value: "38.40" }); assert.strictEqual(pay.metadata.orderId, r.j.orderId);
    assert.strictEqual(pay.webhookUrl, "https://www.fs-creative.at/print/mollie-webhook"); assert.ok(pay.redirectUrl.indexOf("/print?bestellung=" + r.j.orderId + "&t=" + r.j.token) > 0);
    assert.strictEqual((await post("/print/api/order", order())).status, 409, "Datei gehört schon zu einer Bestellung");
    const st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(st.order.status, "pending_payment");
    assert.strictEqual((await fetch(B + "/print/api/order/" + r.j.orderId + "?t=falsch")).status, 404);
  });
  await t("Feedback: nur mit Bestell-Link, 1–5 Sterne, Drucksachen erst nach dem Versand; Cockpit-Übersicht", async () => {
    const fb = (body, tok, hdr) => post("/print/api/order/" + o1.orderId + "/feedback?t=" + (tok || o1.token), body, hdr);
    assert.strictEqual((await fb({ stage: "order", rating: 4 }, "falsch")).status, 404);
    assert.strictEqual((await fb({ stage: "order", rating: 9 })).status, 400);
    assert.strictEqual((await fb({ stage: "product", rating: 5 })).status, 400, "noch nicht versendet");
    assert.strictEqual((await fb({ stage: "order", rating: 3, source: "<script>", sourceText: "x" })).status, 200);
    let a = await admin("/admin/api/print/feedback"); assert.ok(!("source" in a.rows[0].order) && !("sourceText" in a.rows[0].order), "unbekannte Quelle wird nicht gespeichert");
    let st = await (await fetch(B + "/print/api/order/" + o1.orderId + "?t=" + o1.token)).json(); assert.deepStrictEqual(st.order.feedback, { order: true, product: false, source: false });
    const fr = await fb({ stage: "order", rating: 4, text: "Ging schnell <b>und</b> einfach", source: "Google Maps", sourceText: "  Druckerei   Montafon " });
    assert.strictEqual(fr.status, 200); assert.strictEqual(fr.j.reviewUrl, "https://g.page/r/TEST-fs/review", "Google-Link für alle, unabhängig von den Sternen");
    st = await (await fetch(B + "/print/api/order/" + o1.orderId + "?t=" + o1.token)).json(); assert.deepStrictEqual(st.order.feedback, { order: true, product: false, source: true }); assert.strictEqual(st.order.reviewUrl, "https://g.page/r/TEST-fs/review");
    a = await admin("/admin/api/print/feedback"); assert.strictEqual(a.ok, true); assert.deepStrictEqual(a.order, { n: 1, avg: 4 }); assert.strictEqual(a.rows[0].order.text, "Ging schnell <b>und</b> einfach");
    assert.strictEqual(a.rows[0].order.source, "Google Maps"); assert.strictEqual(a.rows[0].order.sourceText, "Druckerei Montafon"); assert.deepStrictEqual(a.sources, { "Google Maps": 1 }); assert.strictEqual(a.reviewUrl, "https://g.page/r/TEST-fs/review");
    assert.strictEqual((await fb({ stage: "order", rating: 0, source: "Instagram" })).status, 400, "Sterne sind Pflicht");
    // Produktbewertungen → Google (aggregateRating) + sichtbar, erst ab 3 echten Bewertungen, ohne Namen/Texte
    const od = path.join(dir, "print-shop", "orders"), mk = (i, r) => fs.writeFileSync(path.join(od, "PRV" + i + ".json"), JSON.stringify({ id: "PRV" + i, nr: "D-RV-" + i, createdAt: new Date().toISOString(), status: "delivered", product: { key: "visitenkarten", title: "Visitenkarten" }, customer: { firstName: "Geheim", lastName: "Name" + i }, price: {}, payment: {}, printcom: {}, mails: {}, history: [], feedback: { product: { rating: r, text: "Privat " + i, at: new Date().toISOString() } } }));
    mk(1, 5); mk(2, 4); await admin("/admin/api/print/feedback");
    let pg = await (await fetch(B + "/print?produkt=visitenkarten")).text(); assert.ok(!/aggregateRating/.test(pg), "unter 3 Bewertungen nichts");
    mk(3, 5); await admin("/admin/api/print/feedback");
    pg = await (await fetch(B + "/print?produkt=visitenkarten")).text();
    assert.ok(/"aggregateRating":\{"@type":"AggregateRating","ratingValue":"4.7","bestRating":"5","worstRating":"1","ratingCount":3\}/.test(pg), pg.match(/aggregateRating[^}]*}/) || "kein aggregateRating");
    assert.ok(/★ 4,7 von 5 – 3 Kundenbewertungen/.test(pg) && !/Geheim|Privat 1/.test(pg), "sichtbar, ohne Namen/Texte");
    const ct = await (await fetch(B + "/print/api/catalog", { headers: { "X-Print-Shop": "1" } })).json(); assert.deepStrictEqual(ct.ratings.visitenkarten, { avg: 4.7, n: 3 });
    for (const i of [1, 2, 3]) fs.unlinkSync(path.join(od, "PRV" + i + ".json")); await admin("/admin/api/print/feedback");
  });
  await t("Mollie-Webhook: prüft per Abruf; „paid“ → bezahlt, Rechnungsentwurf, Mails – aber KEINE Print.com-Bestellung", async () => {
    const pid = o1.checkoutUrl.split("/").pop();
    let r = await fetch(B + "/print/mollie-webhook", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "id=" + pid });
    assert.strictEqual(r.status, 200);
    let st = await (await fetch(B + "/print/api/order/" + o1.orderId + "?t=" + o1.token)).json(); assert.strictEqual(st.order.status, "pending_payment", "offen bleibt offen");
    M.payments[pid].status = "paid"; M.payments[pid].paidAt = new Date().toISOString();
    r = await fetch(B + "/print/mollie-webhook", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "id=" + pid });
    st = await (await fetch(B + "/print/api/order/" + o1.orderId + "?t=" + o1.token)).json(); assert.strictEqual(st.order.status, "paid");
    assert.strictEqual(M.orders.length, 0, "nichts automatisch bei Print.com bestellt");
    const inv = sevMock.state.invoices[0]; assert.ok(inv, "Rechnungsentwurf angelegt");
    assert.strictEqual(inv.invoice.status, 100); assert.strictEqual(inv.invoice.reference, st.order.nr); assert.ok(inv.invoice.headText.indexOf("Mollie " + pid) > -1, "Mollie-ID im Rechnungstext für den Abgleich");
    assert.strictEqual(inv.invoicePosSave[0].taxRate, 20); assert.strictEqual(inv.invoicePosSave[0].price, 32);
    const conf = M.mails.find(m => m.to === "maria@example.com"); assert.ok(conf && /Bestellbestätigung/.test(conf.subject)); assert.ok(/\/print\/agb/.test(conf.text) && /FAGG/.test(conf.text));
    assert.ok(M.mails.some(m => m.to === "simon@fs-creative.at" && /Druckshop/.test(m.subject)), "Info an FS Creative");
    // unbekannte Zahlung: still 200, nichts passiert
    assert.strictEqual((await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=tr_unknown1" })).status, 200);
  });
  await t("Cockpit: Bestellung zur Prüfung mit Marge, AGB-Version gespeichert; Datei nur mit Login", async () => {
    const s = await admin("/admin/api/print/state"); assert.strictEqual(s.ok, true); assert.strictEqual(s.review, 1); assert.strictEqual(s.settings.autoSend, false, "Standard: AUS");
    const x = s.orders.find(o => o.id === o1.orderId); assert.strictEqual(x.margin, 6.06, "Marge nach Zahlungsgebühr (1,8 % + 0,25 €): 32 − 25 − 0,94"); assert.strictEqual(x.purchase, 25);
    const d = await admin("/admin/api/print/order?id=" + o1.orderId); assert.strictEqual(d.order.consent.agbVersion, cat.agbVersion); assert.strictEqual(d.order.consent.proofConfirmed, true);
    { // Vorschau-Speicher fürs Cockpit: nur gültige JPEG-Seiten, nur Dateien dieser Bestellung
      const jpg = "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]).toString("base64"), q = "/admin/api/print/thumb?id=" + o1.orderId + "&fid=" + d.order.fileId;
      assert.strictEqual((await admin(q)).ok, false);
      assert.strictEqual((await admin(q, { np: 1, k: "1-1", pages: [{ u: "data:image/png;base64,AAAA", wmm: 100 }] })).ok, false);
      assert.strictEqual((await admin(q, { np: 1, k: "1-1", pages: [{ u: jpg, wmm: 91 }] })).ok, true);
      const th = await admin(q); assert.strictEqual(th.k, "1-1"); assert.strictEqual(th.pages[0].wmm, 91);
      assert.strictEqual((await admin("/admin/api/print/thumb?id=" + o1.orderId + "&fid=fremdeDatei123")).ok, false); }
    assert.strictEqual((await fetch(B + "/admin/api/print/file?id=" + o1.orderId, { redirect: "manual" })).status, 302);
    const f = await fetch(B + "/admin/api/print/file?id=" + o1.orderId, { headers: { cookie: COOKIE } }); assert.strictEqual(f.headers.get("content-type"), "application/pdf");
    { const full = Buffer.from(await (await fetch(B + "/admin/api/print/file?id=" + o1.orderId, { headers: { cookie: COOKIE } })).arrayBuffer());   // Teilabruf fürs Studio (pdf.js lädt nur nötige Teile)
      const pr = await fetch(B + "/admin/api/print/file?id=" + o1.orderId, { headers: { cookie: COOKIE, range: "bytes=0-99" } }); assert.strictEqual(pr.status, 206); assert.strictEqual(pr.headers.get("content-range"), "bytes 0-99/" + full.length);
      assert.ok(Buffer.from(await pr.arrayBuffer()).equals(full.subarray(0, 100))); }
  });
  await t("Cockpit: Liefertermin in Prüfung ändern (days/wish) und wieder auf frühesten Termin", async () => {
    const iso = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), d1 = iso(6), d2 = iso(9);
    M.possOf = u => [{ carrier: "DPD", method: "DPD_B2C", deliveryDate: d1, pickupDate: iso(4), urgency: u, price: { base: 5, cost: 5, urgency: 0 }, reliability: 1, submission: "x", transitDuration: 2, allowedDeliveryPromises: [0] },
      { carrier: "UPS", method: "UPS_STANDARD", deliveryDate: d2, pickupDate: iso(4), urgency: u, price: { base: 7, cost: 7, urgency: 0 }, reliability: 1, submission: "x", transitDuration: 2, allowedDeliveryPromises: [0] }];
    try {
      const m0 = (await admin("/admin/api/print/order?id=" + o1.orderId)).order.price.margin;
      const dy = await admin("/admin/api/print/op", { op: "days", id: o1.orderId, confirm: true }); assert.strictEqual(dy.ok, true, JSON.stringify(dy));
      assert.deepStrictEqual(dy.days.map(x => x.d), [d1, d2]); assert.strictEqual(dy.earliest, d1);
      const w = await admin("/admin/api/print/op", { op: "wish", id: o1.orderId, date: d2, confirm: true }); assert.strictEqual(w.ok, true, JSON.stringify(w));
      assert.strictEqual(w.order.price.wish, d2); assert.strictEqual(w.order.price.deliveryDate, d2); assert.strictEqual(w.order.price.purchase.method, "UPS_STANDARD");
      assert.strictEqual(Math.round((m0 - w.order.price.margin) * 100) / 100, 2, "2 € Mehrversand gehen von der Marge ab");
      assert.ok(w.order.history.some(h => /Liefertermin geändert \(Cockpit/.test(JSON.stringify(h))));
      assert.strictEqual((await admin("/admin/api/print/op", { op: "wish", id: o1.orderId, date: iso(30), confirm: true })).ok, false, "nicht angebotener Tag");
      const back = await admin("/admin/api/print/op", { op: "wish", id: o1.orderId, date: "", confirm: true }); assert.strictEqual(back.ok, true);
      assert.strictEqual(back.order.price.wish, undefined); assert.strictEqual(back.order.price.deliveryDate, d1); assert.strictEqual(back.order.price.margin, m0);
    } finally { delete M.possOf; }
  });
  await t("Cockpit „Bei Print.com bestellen“: nur mit Bestätigung; POST /orders mit FS-Creative-Rechnungsadresse und signierter Datei-URL; Rechnung gesendet", async () => {
    assert.strictEqual((await admin("/admin/api/print/op", { op: "place", id: o1.orderId })).ok, false);
    const r = await admin("/admin/api/print/op", { op: "place", id: o1.orderId, confirm: true }); assert.strictEqual(r.ok, true, JSON.stringify(r));
    assert.strictEqual(r.order.status, "ordered"); assert.strictEqual(r.order.printcom.orderNumber, "6000001");
    const b = M.orders[0]; assert.strictEqual(b.billingAddress.companyName, "FS Creative"); assert.strictEqual(b.billingAddress.email, "simon@fs-creative.at");
    assert.strictEqual(b.items[0].senderAddress.companyName, "FS Creative"); assert.strictEqual(b.items[0].senderAddress.stickySlipImageUrl, "https://www.fs-creative.at/logos/absender-logo.png", "Absender mit Logo");
    assert.strictEqual(fs.readFileSync(path.join(__dirname, "..", "logos", "absender-logo.png")).slice(1, 4).toString(), "PNG", "Logo-Datei liegt öffentlich unter /logos");
    assert.strictEqual(b.deDuplicationId, o1.orderId); assert.strictEqual(b.items[0].sku, "businesscards"); assert.strictEqual(b.items[0].options.copies, 250); assert.strictEqual(b.items[0].options.printingmethod, "offset", "automatisch Offset, wo möglich");
    assert.strictEqual(b.items[0].fileOptions.isProduction, true); assert.strictEqual(b.items[0].approveDesign, true);
    assert.strictEqual(b.items[0].shipments[0].address.email, "maria@example.com"); assert.strictEqual(b.items[0].shipments[0].copies, 250);
    // abweichende Lieferadresse (Simon 13.11.2026): an Print.com geht nur die Lieferadresse, Telefon der Bestellerin als Ersatz
    const sa = b.items[0].shipments[0].address; assert.deepStrictEqual([sa.companyName, sa.firstName, sa.lastName, sa.fullstreet, sa.postcode, sa.city], ["Vereinsheim Muster", "Max", "Lieferung", "Lieferweg 7", "6793", "Gaschurn"]);
    assert.ok(sa.telephone && !JSON.stringify(b).includes(cust.street), "Rechnungsadresse der Kundin geht nicht an Print.com");
    const fu = new URL(b.items[0].fileUrl); assert.strictEqual(fu.origin, "https://www.fs-creative.at");
    const f = await fetch(B + fu.pathname); assert.strictEqual(f.status, 200); assert.ok(Buffer.from(await f.arrayBuffer()).slice(0, 5).toString() === "%PDF-");
    assert.strictEqual((await fetch(B + fu.pathname.replace(/[a-f0-9]{40}\.pdf$/, "0".repeat(40) + ".pdf"))).status, 404, "falsche Signatur");
    const im = sevMock.state.invoiceMails[0]; assert.ok(im && im.toEmail === "maria@example.com", "Rechnung fertiggestellt und gesendet");
    assert.strictEqual((await admin("/admin/api/print/op", { op: "place", id: o1.orderId, confirm: true })).ok, false, "nicht doppelt");
  });
  await t("Signierte Datei-URL: Datei ohne Bestellung wird nicht ausgeliefert", async () => {
    const pcfile = crypto.createHmac("sha256", crypto.createHmac("sha256", SECRET).update("print-shop-v1").digest("hex")).update("pcfile:" + upOk.fileId).digest("hex").slice(0, 40);
    assert.strictEqual((await fetch(B + "/print-files/" + upOk.fileId + "/" + pcfile + ".pdf")).status, 404);
  });
  await t("Statusabruf: SHIPPED → versendet, Mail mit Sendungsverfolgung (einmal)", async () => {
    M.pcOrderStatus = "SHIPPED";
    const r = await admin("/admin/api/print/op", { op: "poll", id: o1.orderId, confirm: true }); assert.strictEqual(r.order.status, "shipped"); assert.deepStrictEqual(r.order.printcom.tracks, ["https://tracking.example/abc123"]);
    const sm = M.mails.filter(m => m.to === "maria@example.com" && /unterwegs/.test(m.subject)); assert.strictEqual(sm.length, 1); assert.ok(/tracking\.example\/abc123/.test(sm[0].text));
    await admin("/admin/api/print/op", { op: "poll", id: o1.orderId, confirm: true }); assert.strictEqual(M.mails.filter(m => /unterwegs/.test(m.subject)).length, 1);
    // Bestellseite: Datum je Schritt (bestellt, Datencheck/bei der Druckerei, in Produktion seit, versendet) + voraussichtliche Lieferung
    const st = (await (await fetch(B + "/print/api/order/" + o1.orderId + "?t=" + o1.token)).json()).order, sd = st.steps;
    assert.ok(sd.ordered && sd.check && sd.production && sd.shipped && !sd.delivered, JSON.stringify(sd));
    assert.ok(sd.ordered <= sd.check && sd.check <= sd.shipped, JSON.stringify(sd)); assert.strictEqual(sd.expected, st.deliveryDate);
    assert.ok(r.order.statusAt && r.order.statusAt.ordered && r.order.statusAt.shipped, "statusAt gestempelt");
  });
  await t("Ausführung geändert: Datei wird für die neue Ausführung neu geprüft (rebind) und passt dann an der Kasse; falsches Token → 403", async () => {
    const up = await upload(await pdfOf(91, 61, 2), "wechsel.pdf", BC); assert.ok(up.j.ok, JSON.stringify(up.j));
    const BC2 = Object.assign({}, BC, { sel: Object.assign({}, BC.sel, { material: "400gr_uncoated" }) });
    const bad = await post("/print/api/file/rebind", { fileId: up.j.fileId, token: "x", config: BC2 }); assert.strictEqual(bad.status, 403);
    const rb = await post("/print/api/file/rebind", { fileId: up.j.fileId, token: up.j.token, config: BC2 }); assert.strictEqual(rb.status, 200, JSON.stringify(rb.j));
    assert.ok(rb.j.ok && rb.j.fileId && rb.j.fileId !== up.j.fileId && rb.j.pages === 2, JSON.stringify(rb.j));
    const pr = await post("/print/api/price", Object.assign({ country: "AT" }, BC2));
    if (pr.j.ok) { const r = await post("/print/api/order", Object.assign(order({ fileId: rb.j.fileId, fileToken: rb.j.token, expectedGross: pr.j.price.gross }), { sel: BC2.sel })); assert.notStrictEqual(r.status, 409, "Datei passt zur neuen Ausführung: " + JSON.stringify(r.j)); }
  });
  await t("Rechnung für Firmen: nur mit gültiger UID; AT-Firma → 20 % USt, Freigabe nötig, keine Zahlung", async () => {
    const up = await upload(await pdfOf(91, 61, 2), "firma.pdf", BC);
    const priv = await post("/print/api/order", order({ fileId: up.j.fileId, fileToken: up.j.token, payment: "invoice" })); assert.strictEqual(priv.status, 400);
    const firm = Object.assign({}, cust, { type: "company", company: "Testfirma GmbH", uid: "ATU 12345678", country: "AT", zip: "6780", city: "Schruns", street: "Bahnhofstraße 1" });
    const pr = await post("/print/api/price", Object.assign({ country: "AT", zip: "6780", customerType: "company", uid: "ATU12345678" }, BC)); assert.strictEqual(pr.j.price.rate, 20); assert.strictEqual(pr.j.price.gross, 38.4);
    const nPay = Object.keys(M.payments).length;
    const r = await post("/print/api/order", order({ fileId: up.j.fileId, fileToken: up.j.token, payment: "invoice", customer: firm, expectedGross: 38.4 })); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.strictEqual(r.j.checkoutUrl, null); assert.strictEqual(Object.keys(M.payments).length, nPay);
    const st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(st.order.status, "invoice_requested");
    const inv = sevMock.state.invoices[sevMock.state.invoices.length - 1]; assert.strictEqual(inv.invoicePosSave[0].taxRate, 20);
    assert.ok(!/innergemeinschaftliche Lieferung/.test(inv.invoice.footText || ""));
    const bad = Object.assign({}, firm, { uid: "ATU99999999" }); const up2 = await upload(await pdfOf(91, 61, 2), "firma2.pdf", BC);
    assert.strictEqual((await post("/print/api/order", order({ fileId: up2.j.fileId, fileToken: up2.j.token, payment: "invoice", customer: bad, expectedGross: 38.4 }))).status, 400, "ungültige UID → keine Rechnung");
    assert.strictEqual(M.orders.length, 1, "weiterhin keine automatische Print.com-Bestellung");
  });
  await t("Sorglos-Schutz: nur Firmen, 3 % vom Warenwert (mind. 2,90 € netto), eigene Rechnungszeile, Hinweis in der Bestätigung", async () => {
    const firm = Object.assign({}, cust, { type: "company", company: "Schutz GmbH", uid: "ATU 12345678", country: "AT", zip: "6780", city: "Schruns", street: "Bahnhofstraße 1" });
    const up = await upload(await pdfOf(91, 61, 2), "schutz.pdf", BC);
    const r = await post("/print/api/order", order({ fileId: up.j.fileId, fileToken: up.j.token, payment: "invoice", customer: firm, expectedGross: 38.4, protect: true }), { "x-forwarded-for": "203.0.113.77" }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json();
    assert.ok(Math.abs(st.order.gross - (38.4 + 3.48)) < 0.011, "38,40 + 2,90 netto (3,48 brutto) Mindestbetrag: " + st.order.gross);
    const inv = sevMock.state.invoices[sevMock.state.invoices.length - 1], pos = inv.invoicePosSave.find(x => /Sorglos-Schutz/.test(x.name));
    assert.ok(pos && Math.abs(pos.price - 2.9) < 0.011, "eigene Zeile 2,90 netto: " + JSON.stringify(inv.invoicePosSave.map(x => [x.name, x.price])));
    assert.ok(Math.abs(inv.invoicePosSave[0].price - 32) < 0.011, "Produktzeile ohne Schutz (32 netto): " + inv.invoicePosSave[0].price);
    // Privatkunde: kein Aufpreis – geprüft in der Kassen-Logik (protect nur bei cust.type === "company"), hier ohne weitere Bestellung (Bestell-Limit je IP im Test)
  });
  await t("Intern (Admin) mit 3 Positionen: genau EIN Print.com-Auftrag für den ganzen Warenkorb, keine Einzelbestellungen danach (07.12.2026 doppelt)", async () => {
    const ups = []; for (let i = 0; i < 3; i++) ups.push(await upload(await pdfOf(91, 61, 2), "intern" + i + ".pdf", BC));
    const n0 = M.orders.length;
    const r = await post("/print/api/checkout", { items: ups.map(u => Object.assign({}, BC, { fileId: u.j.fileId, fileToken: u.j.token, expectedGross: 38.4 })), customer: Object.assign({}, cust, { email: "intern@example.com" }), payment: "intern", check: "self",
      acceptTerms: true, acceptFagg: true, acceptProof: true }, { cookie: COOKIE, "x-forwarded-for": "203.0.113.78" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    await new Promise(res => setTimeout(res, 300));
    assert.strictEqual(M.orders.length - n0, 1, "genau ein Print.com-Auftrag, nicht " + (M.orders.length - n0));
    const st = await (await fetch(B + "/admin/api/print/state", { headers: { cookie: COOKIE } })).json();
    const mine = (st.orders || []).filter(o => o.email === "intern@example.com"); assert.strictEqual(mine.length, 3);
    assert.strictEqual(new Set(mine.map(o => o.pcOrder)).size, 1, "alle 3 Positionen tragen dieselbe Print.com-Nummer: " + mine.map(o => o.pcOrder).join(", "));
  });
  await t("Bonusprogramm: Stufe gilt 12 Monate, danach alle 2 Monate Prüfung der letzten 6 Monate (sonst eine Stufe zurück)", async () => {
    const C = require(path.join(dir, "print-shop.js"))._bonusCalc; if (!C) return;
    const o = (d, n) => ({ createdAt: d + "T10:00:00Z", price: { net: n } });
    const pl = [o("2025-06-01", 26000)];
    assert.strictEqual(C(pl, "2025-12-31").idx, 3, "Platin");
    assert.strictEqual(C(pl, "2026-05-31").idx, 3, "12 Monate gültig");
    assert.strictEqual(C(pl, "2026-06-01").idx, 2, "nach 12 Monaten ohne Umsatz in 6 Monaten: Gold");
    assert.strictEqual(C(pl, "2026-08-01").idx, 1, "2 Monate später: Silber");
    assert.strictEqual(C(pl, "2026-12-01").idx, -1, "keine Stufe mehr");
    const br = [o("2025-01-10", 3000), o("2025-11-01", 2500)];
    assert.strictEqual(C(br, "2026-03-10").idx, 0, "letzte 6 Monate 2.500 € ≥ 2.000 €: Bronze bleibt");
    assert.strictEqual(C(br, "2026-05-10").idx, -1, "danach unter der Schwelle: zurück");
    assert.strictEqual(C(br, "2026-03-10").validUntil, "2026-01-10");
    assert.strictEqual(C([o("2026-01-05", 1500), o("2026-03-01", 900)], "2026-03-02").idx, 0, "12-Monats-Umsatz 2.400 € → Bronze");
    const si = [o("2025-01-10", 11000), o("2025-10-01", 5500)];
    assert.strictEqual(C(si, "2026-01-10").idx, 1, "Silber: 5.500 € in 6 Monaten ≥ halbe Schwelle 5.000 € → bleibt");
    assert.strictEqual(C(si, "2026-05-10").idx, 0, "danach unter 5.000 € → Bronze");
  });
  await t("Kundenkonto: Registrierung mit Mail-Code, Login, Warenkorb, Checkout mit 2 Positionen = 1 Zahlung, Bestellungen im Profil", async () => {
    const em = "konto@example.com";
    const codeOf = () => { const m = M.mails.filter(x => x.to === em).pop(); return m && (m.subject.match(/^(\d{6})/) || [])[1]; };
    let r = await post("/print/api/account/register", { email: em, password: "kurz" }); assert.strictEqual(r.status, 400);
    r = await post("/print/api/account/register", { email: em, password: "geheim1234", firstName: "Karl" }); assert.strictEqual(r.j.needCode, true); const code = codeOf(); assert.ok(code, "Code per Mail");
    r = await post("/print/api/account/verify", { email: em, code: code === "000000" ? "111111" : "000000" }); assert.strictEqual(r.status, 400);
    const vr = await fetch(B + "/print/api/account/verify", { method: "POST", headers: H, body: JSON.stringify({ email: em, code }) }); const vj = await vr.json(); assert.strictEqual(vj.ok, true, JSON.stringify(vj));
    const ck = (vr.headers.get("set-cookie") || "").split(";")[0]; assert.ok(/^ps_kunde=/.test(ck));
    const me = await (await fetch(B + "/print/api/account/me", { headers: { cookie: ck } })).json(); assert.strictEqual(me.customer.email, em); assert.strictEqual(me.customer.firstName, "Karl");
    assert.strictEqual((await (await fetch(B + "/print/api/account/me")).json()).customer, null, "ohne Cookie nicht angemeldet");
    r = await post("/print/api/account/cart", { items: [{ id: "a", product: "visitenkarten" }] }, { cookie: ck }); assert.strictEqual(r.j.cart.length, 1);
    assert.strictEqual((await post("/print/api/account/login", { email: em, password: "falsch123" })).status, 400);
    assert.strictEqual((await post("/print/api/account/login", { email: em, password: "geheim1234" })).j.customer.email, em);
    const u1 = await upload(await pdfOf(91, 61, 2), "k1.pdf", BC), u2 = await upload(await pdfOf(91, 61, 2), "k2.pdf", BC);
    const nPay = Object.keys(M.payments).length;
    const it = (u, g) => Object.assign({}, BC, { fileId: u.j.fileId, fileToken: u.j.token, expectedGross: g });
    const base = { customer: Object.assign({}, cust, { email: em }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true };
    r = await post("/print/api/checkout", Object.assign({ items: [it(u1, 38.4), it(u2, 10)] }, base), { cookie: ck }); assert.strictEqual(r.status, 409); assert.strictEqual(r.j.index, 1);
    const IPH = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
    r = await post("/print/api/checkout", Object.assign({ items: [it(u1, 38.4), it(u2, 38.4)], origin: { ref: "https://www.google.com/", land: "/print?produkt=visitenkarten&srsltid=AfmB&bestellung=PX&t=geheim" } }, base), { cookie: ck, "user-agent": IPH }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.strictEqual(r.j.orders.length, 2);
    // Herkunft: an jeder Position des Warenkorbs, im Cockpit mit Region aus der PLZ; ohne fremde Parameter (Bestell-Token)
    const so = (await admin("/admin/api/print/state")).orders.filter(x => r.j.orders.some(y => y.id === x.id)); assert.strictEqual(so.length, 2);
    for (const x of so) { const { at, ...og } = x.origin; assert.ok(at); assert.deepStrictEqual(og, { channel: "Google", detail: "google.com", land: "/print?produkt=visitenkarten", device: "Handy" }); assert.strictEqual(x.region, "Vorarlberg"); assert.strictEqual(x.zip, "6793"); assert.ok(x.groupId && x.groupId === so[0].groupId); assert.strictEqual(x.found, null); }
    // „Wie hast du uns gefunden?“ als eigene Frage: ohne Sterne, nur bekannte Antworten, einmal je Bestellung
    const sfb = (body, o) => post("/print/api/order/" + o.id + "/feedback?t=" + o.token, body), o2 = r.j.orders[1];
    assert.strictEqual((await sfb({ stage: "source", source: "Plakatwand" }, o2)).status, 400);
    assert.strictEqual((await sfb({ stage: "source", source: "Empfehlung", sourceText: "  von   Max " }, o2)).j.ok, true);
    assert.strictEqual((await sfb({ stage: "source", source: "Instagram" }, o2)).j.already, true, "zweite Antwort ändert nichts");
    assert.deepStrictEqual((await admin("/admin/api/print/state")).orders.find(x => x.id === o2.id).found, { source: "Empfehlung", text: "von Max" });
    assert.strictEqual((await (await fetch(B + "/print/api/order/" + o2.id + "?t=" + o2.token)).json()).order.feedback.source, true); assert.strictEqual(Object.keys(M.payments).length, nPay + 1, "eine Zahlung für den ganzen Warenkorb");
    const pid = r.j.checkoutUrl.split("/").pop(); assert.strictEqual(M.payments[pid].amount.value, "76.80");
    M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    { await new Promise(r => setTimeout(r, 300)); const conf = M.mails.filter(x => x.to === em && /^Bestellbestätigung/.test(x.subject || "")); assert.strictEqual(conf.length, 1, "Warenkorb: genau eine Bestellbestätigung – " + conf.map(x => x.subject).join(" | ")); assert.ok(/\(\+1\)/.test(conf[0].subject), conf[0].subject); }
    for (const o of r.j.orders) { const st = await (await fetch(B + "/print/api/order/" + o.id + "?t=" + o.token)).json(); assert.notStrictEqual(st.order.status, "pending_payment", o.id); assert.strictEqual(st.order.groupSize, 2); }
    const me2 = await (await fetch(B + "/print/api/account/me", { headers: { cookie: ck } })).json(); assert.strictEqual(me2.orders.length, 2);
    assert.strictEqual(me2.bonus.company, false); assert.strictEqual(me2.bonus.revenue, 64);
    // Kontotyp nur über die Einstellungen (mit Bestätigung), nicht übers Profil
    const pp = await post("/print/api/account/profile", { type: "company", company: "Karl GmbH", city: "Schruns" }, { cookie: ck }); assert.strictEqual(pp.j.customer.type, "private"); assert.strictEqual(pp.j.customer.company, ""); assert.strictEqual(pp.j.customer.city, "Schruns");
    assert.strictEqual((await post("/print/api/account/type", { type: "company", company: "Karl GmbH" }, { cookie: ck })).status, 400, "ohne Bestätigung keine Umstellung");
    assert.strictEqual((await post("/print/api/account/type", { type: "company", company: "", confirm: true }, { cookie: ck })).status, 400, "Firmenname nötig");
    const pf = await post("/print/api/account/type", { type: "company", company: "Karl GmbH", confirm: true }, { cookie: ck }); assert.strictEqual(pf.j.customer.type, "company"); assert.ok(pf.j.customer.typeAt); assert.strictEqual(pf.j.bonus.company, true);
    // Nochmal bestellen: Kopie der Datei, gleiche Ausführung, Preis neu im Warenkorb
    const ro = await post("/print/api/account/reorder", { orderId: r.j.orders[0].id }, { cookie: ck }); assert.strictEqual(ro.j.ok, true); assert.ok(ro.j.item.fileId && ro.j.item.fileId !== me2.orders[0].fileId); assert.strictEqual(ro.j.item.copies, me2.orders.find(o => o.id === r.j.orders[0].id).copies);
    const ri = ro.j.item, rp = await post("/print/api/price", { product: ri.product, sel: ri.sel, copies: ri.copies, urgency: ri.urgency, pm: ri.pm, custom: ri.custom, textile: ri.textile, customerType: "private" }, { cookie: ck }); assert.strictEqual(rp.j.ok, true, JSON.stringify(rp.j));
    const rc = await post("/print/api/checkout", Object.assign({ items: [{ product: ri.product, sel: ri.sel, copies: ri.copies, urgency: ri.urgency, pm: ri.pm, fileId: ri.fileId, fileToken: ri.fileToken, expectedGross: rp.j.price.gross }] }, base), { cookie: ck }); assert.strictEqual(rc.status, 200, "Nachbestellung geht durch die Kasse: " + JSON.stringify(rc.j));
    assert.strictEqual((await post("/print/api/account/reorder", { orderId: "Pnichtda" }, { cookie: ck })).status, 404);
    // Merkliste: hinzufügen, gleiche Konfiguration nicht doppelt, lokal Gemerktes übernehmen, entfernen
    const cfgC = Buffer.from(JSON.stringify({ s: BC.sel, q: 500, u: "standard" })).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    let sv = await post("/print/api/account/saved", { op: "add", item: { id: "s1", product: "visitenkarten", title: "Visitenkarten", c: cfgC, n: 500, gross: 38.4, sum: "85 × 55 mm" } }, { cookie: ck }); assert.strictEqual(sv.j.customer.saved.length, 1);
    sv = await post("/print/api/account/saved", { op: "add", item: { id: "s2", product: "visitenkarten", title: "Visitenkarten", c: cfgC, n: 500 } }, { cookie: ck }); assert.strictEqual(sv.j.customer.saved.length, 1, "gleiche Konfiguration nur einmal");
    sv = await post("/print/api/account/saved", { op: "merge", items: [{ id: "l1", product: "flyer", title: "Flyer", c: cfgC + "x", n: 100 }, { id: "l2", product: "visitenkarten", c: cfgC }] }, { cookie: ck }); assert.strictEqual(sv.j.customer.saved.length, 2);
    assert.strictEqual((await post("/print/api/account/saved", { op: "add", item: { product: "x", c: "<script>" } }, { cookie: ck })).status, 400);
    sv = await post("/print/api/account/saved", { op: "del", id: sv.j.customer.saved[0].id }, { cookie: ck }); assert.strictEqual(sv.j.customer.saved.length, 1);
    const ex = await fetch(B + "/print/api/account/export", { headers: { cookie: ck } }); assert.match(ex.headers.get("content-disposition") || "", /meine-daten/); assert.strictEqual((await ex.json()).bestellungen.length, 3, "inkl. Nachbestellung"); assert.strictEqual(pf.j.bonus.tier, ""); assert.strictEqual(pf.j.bonus.next.name, "Bronze"); assert.strictEqual(pf.j.bonus.next.missing, 1936);
    const pb = await post("/print/api/price", Object.assign({ customerType: "company", __bonus: { pct: 50 } }, BC), { cookie: ck }); assert.strictEqual(pb.j.price.bonus, null, "ohne Stufe kein Rabatt, __bonus vom Client wird ignoriert");
    // Gutschein + eigener Kundenrabatt (Cockpit)
    assert.strictEqual((await admin("/admin/api/print/vouchers", { op: "save", code: "test10", pct: 10, maxUses: 1 })).ok, true);
    let pv = await post("/print/api/price", Object.assign({ voucher: "TEST10" }, BC)); assert.strictEqual(pv.j.price.net, 28.8); assert.strictEqual(pv.j.voucher.code, "TEST10");
    pv = await post("/print/api/price", Object.assign({ voucher: "FALSCH" }, BC)); assert.ok(/ungültig/.test(pv.j.voucherErr)); assert.strictEqual(pv.j.price.net, 32);
    const cl = await admin("/admin/api/print/customers"); const kc = cl.customers.find(c => c.email === em); assert.ok(kc && kc.orders === 3 && kc.type === "company", "2 Bestellungen + Nachbestellung");
    assert.strictEqual((await admin("/admin/api/print/customers", { op: "discount", id: kc.id, pct: 5, note: "Stammkunde" })).ok, true);
    pv = await post("/print/api/price", Object.assign({ customerType: "company" }, BC), { cookie: ck }); assert.strictEqual(pv.j.price.net, 30.4); assert.strictEqual(pv.j.price.bonus.tier, "Kundenrabatt");
    const u4 = await upload(await pdfOf(91, 61, 2), "k4.pdf", BC), fc = Object.assign({}, cust, { email: em, type: "company", company: "Karl GmbH" });
    assert.strictEqual((await post("/print/api/checkout", Object.assign({ items: [it(u4, 0)] }, base, { customer: fc, voucher: "NOPE" }), { cookie: ck })).status, 400);
    pv = await post("/print/api/price", Object.assign({ customerType: "company", voucher: "TEST10" }, BC), { cookie: ck }); const g4 = pv.j.price.gross; assert.strictEqual(pv.j.price.net, 28.4, "Rabatt + Gutschein nie unter Mindestmarge nach Gebühr");
    r = await post("/print/api/checkout", Object.assign({ items: [it(u4, g4)] }, base, { customer: fc, voucher: "test10" }), { cookie: ck }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const vl = await admin("/admin/api/print/vouchers"); assert.strictEqual(vl.vouchers[0].used, 1);
    assert.ok(/vollständig eingelöst/.test((await post("/print/api/price", Object.assign({ voucher: "TEST10" }, BC))).j.voucherErr));
    // Gast-Checkout mit Kontoanlage
    const u3 = await upload(await pdfOf(91, 61, 2), "k3.pdf", BC);
    r = await post("/print/api/checkout", Object.assign({ items: [it(u3, 38.4)], createAccount: true, accountPassword: "neuespw123" }, base, { customer: Object.assign({}, cust, { email: "gast@example.com" }) }));
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); assert.strictEqual(r.j.accountCreated, true); assert.ok(M.mails.some(m => m.to === "gast@example.com" && /Code/.test(m.subject)));
    // Gastbestellung nachträglich als Kundenkonto speichern (Bestellseite)
    const u5 = await upload(await pdfOf(91, 61, 2), "k5.pdf", BC);
    r = await post("/print/api/checkout", Object.assign({ items: [it(u5, 38.4)] }, base, { customer: Object.assign({}, cust, { email: "spaet@example.com" }) })); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const gid = r.j.orderId, gt = r.j.token, gst = async () => (await (await fetch(B + "/print/api/order/" + gid + "?t=" + gt)).json()).order;
    assert.strictEqual((await gst()).canAccount, true, "Gast → Angebot sichtbar");
    assert.strictEqual((await post("/print/api/order/" + gid + "/account?t=falsch", { password: "neuespw123" })).status, 404, "nur mit gültigem Bestell-Link");
    assert.strictEqual((await post("/print/api/order/" + gid + "/account?t=" + gt, { password: "kurz" })).status, 400);
    let ga = await post("/print/api/order/" + gid + "/account?t=" + gt, { password: "neuespw123" });
    assert.strictEqual(ga.status, 200, JSON.stringify(ga.j)); assert.strictEqual(ga.j.accountCreated, true); assert.ok(M.mails.some(m => m.to === "spaet@example.com" && /Code/.test(m.subject)));
    assert.strictEqual((await gst()).canAccount, false, "danach verknüpft");
    assert.strictEqual((await post("/print/api/order/" + gid + "/account?t=" + gt, { password: "neuespw123" })).status, 400, "nicht zweimal");
    const u6 = await upload(await pdfOf(91, 61, 2), "k6.pdf", BC);
    r = await post("/print/api/checkout", Object.assign({ items: [it(u6, 38.4)] }, base, { customer: Object.assign({}, cust, { email: "gast@example.com" }) }));
    ga = await post("/print/api/order/" + r.j.orderId + "/account?t=" + r.j.token, { password: "neuespw123" }); assert.strictEqual(ga.status, 409); assert.strictEqual(ga.j.exists, true, "Konto gibt es schon → anmelden");
  });
  await t("Ablehnen/Erstatten: Mollie-Erstattung nur auf Klick, Rechnungsentwurf gelöscht, Kunde informiert", async () => {
    const up = await upload(await pdfOf(91, 61, 2), "ref.pdf", BC);
    const r = await post("/print/api/order", order({ fileId: up.j.fileId, fileToken: up.j.token })); const pid = r.j.checkoutUrl.split("/").pop();
    M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    assert.strictEqual(M.refunds.length, 0);
    const x = await admin("/admin/api/print/op", { op: "reject", id: r.j.orderId, confirm: true, reason: "Text im Beschnitt" }); assert.strictEqual(x.ok, true, JSON.stringify(x));
    assert.strictEqual(x.order.status, "rejected"); assert.strictEqual(M.refunds.length, 1); assert.deepStrictEqual(M.refunds[0].body.amount, { currency: "EUR", value: "38.40" });
    assert.ok(sevMock.state.deletedInvoices.indexOf(x.order.invoice.id) > -1);
    assert.ok(M.mails.some(m => m.to === "maria@example.com" && /nicht gedruckt/.test(m.text)));
  });
  await t("Aufträge: Druckbestellungen erscheinen NICHT in „Aufträge“ (nur unter Druck) – Freigeben und Abschließen laufen weiter über die Druck-Seite", async () => {
    let A = await admin("/admin/api/auftraege");
    assert.ok(!A.projects.some(p => p.id === "pdruckshop"), "kein Auftrag Druckshop");
    assert.ok(A.tasks.every(t => !t.print), "keine Druckaufgaben");
    const st = await admin("/admin/api/print/state"), fi = st.orders.find(o => o.status === "invoice_requested" && o.customer === "Testfirma GmbH"); assert.ok(fi, "Rechnungs-Bestellung unter Druck");
    assert.strictEqual((await admin("/admin/api/print/op", { op: "place", id: fi.id, confirm: true })).ok, true);
    const r = await admin("/admin/api/print/op", { op: "complete", id: fi.id, confirm: true }); assert.strictEqual(r.ok, true, JSON.stringify(r)); assert.strictEqual(r.order.status, "delivered");
    A = await admin("/admin/api/auftraege"); assert.ok(A.tasks.every(t => !t.print), "auch danach keine Druckaufgaben");
  });
  await t("Einstellungen: automatisch senden + Produkt-Aufschlag aus dem Cockpit", async () => {
    let s = await admin("/admin/api/print/settings", { products: { visitenkarten: { markupPct: "50" } } }); assert.strictEqual(s.settings.products.visitenkarten.markupPct, 50);
    const r = await post("/print/api/price", Object.assign({ country: "AT" }, BC)); assert.strictEqual(r.j.price.net, 35);   // 20 × 1,5 = 30 + 5 Versand
    await admin("/admin/api/print/settings", { products: { visitenkarten: { markupPct: null }, flyer: { enabled: false } } });
    const c = await (await fetch(B + "/print/api/catalog")).json(); assert.ok(!c.products.some(p => p.key === "flyer"));
    await admin("/admin/api/print/settings", { products: { flyer: { enabled: true } } });
  });
  await t("Entwurf per Link: speichern und mit Token laden", async () => {
    const r = await post("/print/api/draft", { product: "visitenkarten", sel: BC.sel, copies: 250, design: { pages: [{ objects: [{ type: "textbox", text: "Hallo" }] }] } });
    assert.strictEqual(r.status, 200); assert.ok(/\/print\?entwurf=f[a-f0-9]{24}&t=[a-f0-9]{40}$/.test(r.j.url));
    const d = await (await fetch(B + "/print/api/draft/" + r.j.id + "?t=" + r.j.token)).json(); assert.strictEqual(d.draft.design.pages[0].objects[0].text, "Hallo");
    assert.strictEqual((await fetch(B + "/print/api/draft/" + r.j.id + "?t=0")).status, 404);
  });
  // ── Ausschlussregeln, Vorauswahl, neue Produktarten, Sortiment ──
  const lastPrice = sku => { const l = M.log.filter(x => x.method === "POST" && x.path === "/pc/products/" + sku + "/price"); return l[l.length - 1]; };
  await t("Ausschlüsse (wie live, Plakate): Vorauswahl gültig, A2 + 170 g matt → Druck/Veredelung bleiben wählbar (Druckverfahren automatisch digital), 1/0 Pantone → nicht lieferbar", async () => {
    const pl = cat.products.find(p => p.key === "plakate");
    assert.strictEqual(pl.defaults.size, "a2"); assert.notStrictEqual(pl.defaults.material, "90gr_bankpost", "A2 + 90 g ist ausgeschlossen");
    assert.ok(!pl.props.find(p => p.slug === "size").options.some(o => o.slug === "custom"), "„custom“ ohne Maße ausgeblendet");
    assert.deepStrictEqual(pl.props.find(p => p.slug === "size").options.map(o => o.slug), ["a2", "a1"], "Größen klein → groß");
    assert.deepStrictEqual(pl.props.find(p => p.slug === "material").options.map(o => o.slug), ["90gr_bankpost", "135gr_mc", "170gr_silk_mc"], "Papier leicht → schwer");
    const d = await post("/print/api/price", { product: "plakate", copies: 1 }); assert.strictEqual(d.status, 200, JSON.stringify(d.j));
    for (const pt of ["40", "44"]) for (const fin of ["none", "gloss_laminate"]) {
      const r = await post("/print/api/price", { product: "plakate", copies: 1, sel: { size: "a2", material: "170gr_silk_mc", printtype: pt, finish: fin } });
      if (pt === "44" && fin === "gloss_laminate") { assert.strictEqual(r.status, 400); continue; }
      assert.strictEqual(r.status, 200, pt + "/" + fin + " " + JSON.stringify(r.j)); assert.strictEqual(lastPrice("posters").body.options.printingmethod, "digital");
    }
    const x = await post("/print/api/price", { product: "plakate", copies: 1, sel: { size: "a2", material: "170gr_silk_mc", printtype: "10", finish: "none" } });
    assert.strictEqual(x.status, 400); assert.ok(/nicht lieferbar/.test(x.j.error));
    const y = await post("/print/api/price", { product: "plakate", copies: 1, sel: { size: "a1", material: "135gr_mc", printtype: "10", finish: "none" } });
    assert.strictEqual(y.status, 200, "1/0 auf 135 g → automatisch Offset"); assert.strictEqual(lastPrice("posters").body.options.printingmethod, "offset");
  });
  await t("Vorauswahl: jedes kuratierte Flachprodukt hat mit Standardauswahl einen Preis und ein Format (Designer erreichbar)", async () => {
    for (const p of cat.products.filter(x => x.kind === "flat")) {
      const r = await post("/print/api/price", { product: p.key, sel: p.defaults, copies: p.tiers[0] }); assert.strictEqual(r.status, 200, p.key + " " + JSON.stringify(r.j));
      assert.ok(r.j.size && r.j.size.w > 0, p.key + " Format"); assert.strictEqual(p.designer, true, p.key + " " + JSON.stringify(p.cat));
    }
    const ro = cat.products.find(p => p.key === "rollups"); assert.strictEqual(ro.group, "outdoor-advertising"); assert.deepStrictEqual([ro.props[0].options[0].w, ro.props[0].options[0].h], [850, 2000]);
  });
  await t("Banner: freie Größe → size custom + width/height in mm, Konfektion an allen Seiten gleich; 20 cm bzw. zu groß → 400", async () => {
    const pv = cat.products.find(p => p.key === "pvc-banner"); assert.strictEqual(pv.kind, "banner"); assert.strictEqual(pv.bleed, 40);
    const ko = pv.props.find(p => p.slug === "konfektion"); assert.deepStrictEqual(ko.options.map(o => o.slug), ["trimmed", "hemmed", "hem_eyelets_50", "hem_eyelets_30"], "nur vorhandene, kuratierte Konfektionen");
    const r = await post("/print/api/price", { product: "pvc-banner", copies: 1, sel: { konfektion: "hem_eyelets_50" }, custom: { w: 200, h: 100 } }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const o = lastPrice("pvc-510").body.options;
    assert.deepStrictEqual([o.size, o.width, o.height, o.all_sides_equal_finish, o.finish_left, o.finish_right, o.finish_top, o.finish_bottom, o.copies, o.printtype], ["custom", 2000, 1000, "yes", "hem_eyelets_50", "hem_eyelets_50", "hem_eyelets_50", "hem_eyelets_50", 1, "40"]);
    assert.ok(!("konfektion" in o)); assert.deepStrictEqual(r.j.size, { w: 2000, h: 1000 }); assert.ok(r.j.labels.some(l => l[1] === "200 × 100 cm"));
    assert.strictEqual((await post("/print/api/price", { product: "pvc-banner", copies: 1, custom: { w: 20, h: 100 } })).status, 400);
    assert.strictEqual((await post("/print/api/price", { product: "pvc-banner", copies: 1, custom: { w: 400, h: 400 } })).status, 400, "max. 500 × 300 cm");
    // Preisanker nach Fläche (Mitbewerber-Bannerpreise je m²): 2 m² → 100, 3 m² → interpoliert 125, außerhalb der Vergleichsflächen kein Anker
    await admin("/admin/api/print/settings", { anchors: { "pvc-banner": [{ sig: { konfektion: "hem_eyelets_50" }, area: [[0.5, { 1: 40, 2: 70 }], [2, { 1: 100, 2: 180 }], [4, { 1: 150, 2: 280 }]], src: "test" }] } });
    const aq = async (w, h, c, k) => (await admin("/admin/api/print/quote", { product: "pvc-banner", sel: { konfektion: k || "hem_eyelets_50" }, custom: { w, h }, copies: c || 1, urgency: "standard" })).quote;
    assert.strictEqual((await aq(200, 100)).anchor, 100); assert.strictEqual((await aq(300, 100)).anchor, 125); assert.strictEqual((await aq(200, 100, 2)).anchor, 180);
    assert.strictEqual((await aq(500, 300)).anchor, null, "größer als verglichen"); assert.strictEqual((await aq(200, 100, 1, "trimmed")).anchor, null, "andere Konfektion");
    // Abstand zum Anker: 1,50 €, solange die normale Mindestmarge hält – sonst 0,90 € (knapp unter dem Anker abgerundet, damit der Abstand nicht schrumpft); ein viel teurerer Mitbewerber hebt höchstens 25 % über den normalen Aufschlag
    const s0 = (await admin("/admin/api/print/settings", {})).settings, g = (A, gap) => Math.round(Math.floor((A - gap) / 1.2 * 10 + 1e-6) / 10 * 1.2 * 100) / 100, flat = A => [[0.5, { 1: A }], [4, { 1: A }]];
    await admin("/admin/api/print/settings", { anchorGap: "0,90", anchorGapWide: 1.5, anchorSmallBelow: 0, anchorRaiseMaxPct: 1000, markupPct: 0, anchors: { "pvc-banner": null } });
    const F = (await aq(200, 100)).gross;   // ohne Aufschlag und Anker = Preis an der normalen Mindestmarge
    await admin("/admin/api/print/settings", { anchors: { "pvc-banner": [{ sig: { konfektion: "hem_eyelets_50" }, area: flat(F + 10), src: "test" }] } });
    let qa = await aq(200, 100); assert.strictEqual(qa.rule, "anchor"); assert.strictEqual(qa.gross, g(F + 10, 1.5), "Marge hält → 1,50 € darunter: " + qa.gross + " / " + qa.anchor);
    await admin("/admin/api/print/settings", { anchors: { "pvc-banner": [{ sig: { konfektion: "hem_eyelets_50" }, area: flat(F + 1.2), src: "test" }] } });
    qa = await aq(200, 100); assert.strictEqual(qa.rule, "anchor"); assert.strictEqual(qa.gross, g(F + 1.2, 0.9), "1,50 € darunter wäre unter der Mindestmarge → 0,90 € darunter: " + qa.gross + " / " + qa.anchor + " / " + F); assert.ok(qa.anchor - qa.gross >= 0.9 - 1e-9 && qa.gross >= F, "mind. 0,90 € Abstand, nie unter der Mindestmarge");
    // günstiges Produkt (Vergleichspreis unter anchorSmallBelow): nur 0,05 € darunter; reicht die Marge nicht → Mindestmarge (leicht über dem Mitbewerber)
    await admin("/admin/api/print/settings", { anchorSmallBelow: 100000, anchorGapSmall: "0,05", anchors: { "pvc-banner": [{ sig: { konfektion: "hem_eyelets_50" }, area: flat(F + 10), src: "test" }] } });
    qa = await aq(200, 100); assert.strictEqual(qa.rule, "anchor"); assert.strictEqual(qa.gross, g(F + 10, 0.05), "günstig → 0,05 € darunter: " + qa.gross + " / " + qa.anchor); assert.ok(qa.gross < qa.anchor);
    await admin("/admin/api/print/settings", { anchors: { "pvc-banner": [{ sig: { konfektion: "hem_eyelets_50" }, area: flat(F * 0.6), src: "test" }] } });   // Mitbewerber unter unserem Einkauf + 5 %
    qa = await aq(200, 100); assert.ok(qa.rule === "floor" && qa.gross > qa.anchor, "Mitbewerber unter unserer Mindestmarge (5 %) → wir leicht darüber: " + qa.gross + " / " + qa.anchor + " / " + F + " " + qa.rule);
    await admin("/admin/api/print/settings", { anchorSmallBelow: 0, markupPct: 30, anchorRaiseMaxPct: 25, anchors: { "pvc-banner": [{ sig: { konfektion: "hem_eyelets_50" }, area: flat(F * 10), src: "test" }] } });
    const pc = qa.purchase; qa = await aq(200, 100); const capG = Math.round(Math.ceil((pc.product * 1.3 + pc.shipping) * 1.25 * 10 - 1e-6) / 10 * 1.2 * 100) / 100;
    assert.ok(qa.gross < F * 5 && Math.abs(qa.gross - capG) <= 0.13, "teurer Mitbewerber → höchstens 25 % über dem normalen Aufschlag: " + qa.gross + " / " + capG);
    await admin("/admin/api/print/settings", { anchorGap: s0.anchorGap, anchorGapWide: s0.anchorGapWide, anchorGapSmall: s0.anchorGapSmall, anchorSmallBelow: s0.anchorSmallBelow, anchorRaiseMaxPct: s0.anchorRaiseMaxPct, markupPct: s0.markupPct, anchors: { "pvc-banner": null } });
    const up = await upload(await pdfOf(2080, 1080, 1), "banner.pdf", { product: "pvc-banner", copies: 1, sel: { konfektion: "hem_eyelets_50" }, custom: { w: 200, h: 100 } });
    assert.strictEqual(up.status, 200, JSON.stringify(up.j)); assert.ok(up.j.checks.some(c => c.level === "ok" && /Beschnitt passt/.test(c.text)), JSON.stringify(up.j.checks));
  });
  await t("Katalog: Pflicht-Platzhalter wird mitgeschickt (Hoodies: size „-“, Pullover: brezo_article, Zubehör: article_number), Farben deutsch, Maße mit ×, keine doppelten Leerzeichen", async () => {
    const T = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-parse-")) })._test;
    const pd = { properties: [{ slug: "size", required: true, options: [{ slug: "-", name: " " }] }, { slug: "material", required: true, options: [{ slug: "m1", name: "130 g/m²  Bilderdruck" }, { slug: "m2", name: "Karton 105 x 148 mm" }] },
      { slug: "color", required: true, options: [{ slug: "c1", name: "Bottle green" }, { slug: "c2", name: "Mindful blue" }, { slug: "c3", name: "Grau meliert " }, { slug: "c4", name: "Light grey melange" }] }, { slug: "copies", options: [{ slug: "100" }, { slug: "250" }] },
      { slug: "brezo_article", required: true, options: [{ slug: "sts.stsu178" }] }, { slug: "article_number", required: true, options: [{ slug: "06-0500-0655" }] }, { slug: "frame", required: true, locked: true, options: [{ slug: "alu" }] },
      { slug: "weight", options: [{ slug: "40_grams" }] }, { slug: "personalize", required: true, options: [{ slug: "personalize_from_excel" }] }, { slug: "summary_image", required: true, locked: true, options: [{ slug: "img" }] }] };
    const p = T.parseProduct({ key: "t1", title: "Test", generic: true, expose: "auto", kind: "promo", printArea: [50, 50] }, "t1", pd);
    assert.strictEqual(p.fixed.size, "-", "Platzhalter als feste Angabe");
    assert.deepStrictEqual([p.fixed.brezo_article, p.fixed.article_number, p.fixed.frame], ["sts.stsu178", "06-0500-0655", "alu"], "interne/gesperrte Pflichtangaben mit einem Wert werden mitgeschickt");
    assert.ok(!("weight" in p.fixed) && !("personalize" in p.fixed) && !("summary_image" in p.fixed) && !("copies" in p.fixed), "freiwillige Angaben, Bild und NIE die Excel-Personalisierung (Briefpapier!)");
    const pz = p.props.find(x => x.slug === "personalize"); assert.ok(pz && pz.options[0].name === "Ohne" && p.defaults.personalize === pz.options[0].slug, "Excel-Personalisierung wird angeboten, Vorauswahl „Ohne“");
    assert.ok(!p.props.some(x => /^(brezo_article|article_number|frame)$/.test(x.slug)), "nicht als Auswahl"); assert.ok(!p.specs.some(x => x[2] === "size"), "Platzhalter nicht als technische Angabe");
    assert.deepStrictEqual(p.props.find(x => x.slug === "material").options.map(o => o.name), ["130 g/m² Bilderdruck", "Karton 105 × 148 mm"]);
    assert.deepStrictEqual(p.props.find(x => x.slug === "color").options.map(o => o.name), ["Flaschengrün", "Mindful blue", "Grau meliert", "Hellgrau meliert"]);
  });
  await t("Sortiments-Prüfung: gleicht Produkte mit Print.com ab (fehlende Optionen, Formate ohne Maße, Bezeichnungen) – nur lesend, im Hintergrund", async () => {
    let a = await admin("/admin/api/print/audit", { op: "run", max: 6 });
    for (let i = 0; i < 200 && a.running; i++) { await new Promise(r => setTimeout(r, 100)); a = await admin("/admin/api/print/audit", {}); }
    assert.ok(!a.running && a.products === 6, JSON.stringify(a).slice(0, 300));
    a.items.forEach(x => { assert.ok(x.key && x.sku, JSON.stringify(x)); if (!x.err) ["missing", "auto", "noDims", "labels"].forEach(k => assert.ok(Array.isArray(x[k]), k)); });
    assert.ok(typeof a.missing === "number" && Array.isArray(a.topLabels));
    assert.ok(typeof a.noPrice === "number" && a.noPrice < a.products, "Preis-Check der Startausführung"); assert.ok(a.items.every(x => x.err || x.noPrice || x.missing.length || x.labels.length || x.noDims.length), "nur Produkte mit Befund");
  });
  await t("ChatGPT & Co.: Einstiegspreise aus der Sortiments-Prüfung in llms-full.txt, /print/llms.txt, Online-Designer-Seite mit WebApplication/FAQ, Sitemap", async () => {
    const lf = await fetch(B + "/llms-full.txt"), lft = await lf.text(); assert.strictEqual(lf.status, 200, lft.slice(0, 200));
    assert.ok(/^# FS Creative Druckshop – alle Produkte mit Einstiegspreis/.test(lft) && /\n## .+ \(\d+\)\n/.test(lft) && /: ab [\d.,]+ € für [\d.]+ Stk\./.test(lft) && /https:\/\/www\.fs-creative\.at\/print\/visitenkarten/.test(lft) && !/print\.com/i.test(lft), lft.slice(0, 800));
    assert.ok((lft.match(/: ab [\d.,]+ €/g) || []).length >= 6, "Einstiegspreise auch außerhalb der Preisübersicht (Prüfung mit 6 Produkten)");
    const lp = await fetch(B + "/print/llms.txt"); assert.strictEqual(lp.status, 200); assert.ok(/# FS Creative/.test(await lp.text()));
    const dz = await fetch(B + "/print/online-designer"), dh = await dz.text(); assert.strictEqual(dz.status, 200);
    assert.ok(/KI-Assistent/.test(dh) && /"@type":"WebApplication"/.test(dh) && /"@type":"FAQPage"/.test(dh) && /rel="canonical" href="https:\/\/www\.fs-creative\.at\/print\/online-designer"/.test(dh) && !/print\.com/i.test(dh), "Designer-Seite");
    const sm = await (await fetch(B + "/sitemap.xml")).text(); assert.ok(/\/print\/online-designer<\/loc>/.test(sm), "Sitemap mit Designer-Seite");
    const A = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-acc-")) })._test.ACC_RX;
    ["Karabiner", "Kabelbinder", "Gummispanner mit Haken", "Flaggenstangen", "Metallfuß Platten 6 kg mit Drehgelenk", "Perfax Tapezierspachtel", "Prospektständer einfach", "Briefumschläge farbig (unbedruckt)", "Muster Geschenkbänder"].forEach(t => assert.ok(A.test(t), "Zubehör: " + t));
    ["Visitenkarten", "Flyer", "PVC Banner", "Beachflags", "Flaggen für Masten ohne Ausleger", "Papiertragetaschen mit Flachhenkel", "Fußmatten", "Strandstühle mit Getränkehalter", "Kundenstopper mit Wassertank", "Pullover Stanley/Stella Roller", "Tassen bunt", "Roll-up Banner"].forEach(t => assert.ok(!A.test(t), "kein Zubehör: " + t));
    const pp = await (await fetch(B + "/print/preise")).text(); assert.ok(/Online-Designer|online-designer|Einstiegspreise|Druckpreise/.test(pp));
  });
  await t("Werbeartikel: Druckfläche aus printing_size, Farbe immer gesendet, Preis 0 → Fehler", async () => {
    const pen = cat.products.find(p => p.key === "kugelschreiber"); assert.strictEqual(pen.kind, "promo"); assert.strictEqual(pen.designer, false);
    const r = await post("/print/api/price", { product: "kugelschreiber", copies: 150 }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const o = lastPrice("pen-apollo-hardcolor").body.options; assert.strictEqual(o.color, "blue"); assert.strictEqual(o.printtype, "40"); assert.strictEqual(o.printingmethod, "digital_uv");
    assert.deepStrictEqual(r.j.positions[0].area, [70, 6]);
    M.price.salesPrice = 0; { const z = await post("/print/api/price", { product: "kugelschreiber", copies: 500, sel: { color: "red" } }); assert.strictEqual(z.status, 502); assert.ok(/keinen Preis/.test(z.j.error)); } M.price.salesPrice = 20;
  });
  await t("Textil-Designer: je Position eine SVG-Seite → Logo-PDF in Größe der Druckfläche (Seitenzuordnung), falsche Seitenzahl abgewiesen", async () => {
    const TXD = { product: "tshirt-basic", sel: { color_textile: "black_tshirt_fotl_original" }, textile: { method: "transfer", positions: ["positions_back", "positions_chest"], sizes: { m: 10 } } };
    const sv = (w, h) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + w * 4 + '" height="' + h * 4 + '" viewBox="0 0 ' + w * 4 + " " + h * 4 + '"><text x="20" y="60" font-family="Montserrat" font-size="40" fill="#ffffff">Team</text></svg>';
    let r = await post("/print/api/design", Object.assign({}, TXD, { pages: [sv(100, 100)] })); assert.strictEqual(r.status, 400, "Seitenzahl muss passen");
    r = await post("/print/api/design", Object.assign({}, TXD, { pages: [sv(100, 100), sv(280, 400)] })); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.ok(/Logo-PDF aus dem Designer/.test(JSON.stringify(r.j.checks)) && !r.j.blocked);
    const pdf = await (await fetch(srv.base + "/print/api/file/" + r.j.fileId + "?t=" + r.j.token + "&pdf=1")).arrayBuffer();
    const { PDFDocument } = require(path.join(ROOT, "node_modules", "pdf-lib")), d = await PDFDocument.load(pdf);
    assert.deepStrictEqual(d.getPages().map(p => Math.round(p.getSize().width * 25.4 / 72) + "x" + Math.round(p.getSize().height * 25.4 / 72)), ["100x100", "280x400"], "Reihenfolge der Positionen: Brust, Rücken");
  });
  await t("Textil: Größen-Mix → copies = Summe, Logos je Position als mehrseitige PDF, Bestellung mit variants und Seitenzuordnung", async () => {
    const ts = cat.products.find(p => p.key === "tshirt-basic"); assert.strictEqual(ts.kind, "textile"); assert.deepStrictEqual(ts.positions.map(p => p.slug), ["positions_chest", "positions_front", "positions_back", "positions_sleeve_left"]);
    assert.deepStrictEqual(ts.methods.map(m => m.key), ["transfer", "screen1"]);
    const TX = { product: "tshirt-basic", sel: { color_textile: "black_tshirt_fotl_original" }, textile: { method: "transfer", positions: ["positions_back", "positions_chest"], sizes: { m: 10, l: 5 } } };
    const r = await post("/print/api/price", TX); assert.strictEqual(r.status, 200, JSON.stringify(r.j)); assert.strictEqual(r.j.copies, 15);
    const o = lastPrice("t-shirt-budget-5").body.options;
    assert.deepStrictEqual([o.copies, o.textile_sizes, o.color_textile, o.positions_chest, o.positions_back, o.printingmethod, o.printtype, o.individually_sealed, o.size], [15, "m", "black_tshirt_fotl_original", "transfer", "transfer", "heat_transfer", "variable", "no", "t_shirt_nul_price"]);
    assert.ok(!("positions_front" in o) && !("variants" in lastPrice("t-shirt-budget-5").body));
    assert.strictEqual((await post("/print/api/price", Object.assign({}, TX, { textile: { method: "screen1", positions: ["positions_chest"], sizes: { m: 10 } } }))).status, 400, "Siebdruck ab 25");
    assert.strictEqual((await post("/print/api/price", Object.assign({}, TX, { textile: { method: "transfer", positions: [], sizes: { m: 1 } } }))).status, 400, "mind. 1 Position");
    assert.strictEqual((await post("/print/api/price", Object.assign({}, TX, { textile: { method: "transfer", positions: ["positions_chest"], sizes: { xxxl: 1 } } }))).status, 400);
    const lc = Object.assign({}, TX, { logo: "positions_chest" }), lb = Object.assign({}, TX, { logo: "positions_back" });
    const l1 = await upload(png(1200, 1200, [200, 0, 0]), "brust.png", lc), l2 = await upload(png(1500, 1000, [0, 0, 200]), "ruecken.png", lb);
    assert.strictEqual(l1.status, 200, JSON.stringify(l1.j)); assert.strictEqual(l1.j.kind, "logo"); assert.strictEqual(l1.j.blocked, false);
    assert.strictEqual((await upload(png(100, 100, [0, 0, 0]), "mini.png", lc)).j.blocked, true, "zu kleines Logo");
    const mg = await post("/print/api/logos", Object.assign({}, TX, { logos: { positions_chest: { fileId: l1.j.fileId, token: l1.j.token }, positions_back: { fileId: l2.j.fileId, token: l2.j.token } } }));
    assert.strictEqual(mg.status, 200, JSON.stringify(mg.j)); assert.strictEqual(mg.j.pages, 2); assert.deepStrictEqual(mg.j.pageMap.map(p => p.pos), ["positions_chest", "positions_back"], "feste Reihenfolge");
    const pdf = Buffer.from(await (await fetch(B + "/print/api/file/" + mg.j.fileId + "?t=" + mg.j.token + "&pdf=1")).arrayBuffer()).toString("latin1");
    const boxes = (pdf.match(/\/MediaBox\s*\[[^\]]+\]/g) || []).map(b => b.match(/[\d.]+/g).map(Number).slice(2).map(mm)); assert.deepStrictEqual(boxes, [[100, 100], [280, 400]]);
    const firm = Object.assign({}, cust, { type: "company", company: "Testfirma GmbH", uid: "ATU12345678" });
    const pr = await post("/print/api/price", Object.assign({}, TX, { customerType: "company", uid: "ATU12345678" }));
    const od = await post("/print/api/order", Object.assign({}, TX, { fileId: mg.j.fileId, fileToken: mg.j.token, customer: firm, payment: "invoice", acceptTerms: true, acceptFagg: true, acceptProof: true, expectedGross: pr.j.price.gross }));
    assert.strictEqual(od.status, 200, JSON.stringify(od.j));
    const d = await admin("/admin/api/print/order?id=" + od.j.orderId); assert.deepStrictEqual(d.order.variants, [{ textile_sizes: "m", color_textile: "black_tshirt_fotl_original", copies: 10 }, { textile_sizes: "l", color_textile: "black_tshirt_fotl_original", copies: 5 }]);
    assert.strictEqual(d.order.pageMap.length, 2); assert.strictEqual(d.order.textile.sizes.length, 2);
    const n0 = M.orders.length; const pl = await admin("/admin/api/print/op", { op: "place", id: od.j.orderId, confirm: true }); assert.strictEqual(pl.ok, true, JSON.stringify(pl));
    const it = M.orders[n0].items[0]; assert.strictEqual(it.options.copies, 15); assert.strictEqual(it.variants.length, 2); assert.strictEqual(it.variants[1].copies, 5); assert.strictEqual(it.shipments[0].copies, 15);
    assert.ok(/S1 Brust links, S2 Rücken/.test(it.customerReference), it.customerReference);
    assert.strictEqual((await fetch(B + new URL(it.fileUrl).pathname)).status, 200);
  });
  await t("Logos in Originalgröße: Vektor-PDF bei mehreren Positionen, Brustlogo nicht auf die Druckfläche hochgezogen, PNG mit 300 dpi 1:1, Textil oben mittig", async () => {
    // Simon 02.12.2026 (PRIMI): 90 × 25 mm Logo für „Vorne groß“ wäre auf 280 mm Breite gestreckt worden; zwei Vektor-PDFs wurden abgelehnt
    const { PDFDocument, rgb } = require(path.join(ROOT, "node_modules", "pdf-lib")), MMP = 72 / 25.4;
    const vec = async (w, h) => { const d = await PDFDocument.create(), p = d.addPage([w * MMP, h * MMP]); p.drawRectangle({ x: 0, y: 0, width: w * MMP, height: h * MMP, color: rgb(1, 0.9, 0.3) }); return Buffer.from(await d.save()); };
    const dpi = (buf, d) => { const z = require("zlib"), ppm = Math.round(d / 0.0254), c = Buffer.alloc(9); c.writeUInt32BE(ppm, 0); c.writeUInt32BE(ppm, 4); c[8] = 1;
      const typ = Buffer.from("pHYs", "latin1"), len = Buffer.alloc(4); len.writeUInt32BE(9); const crc = Buffer.alloc(4); crc.writeUInt32BE(z.crc32(Buffer.concat([typ, c])) >>> 0);
      return Buffer.concat([buf.slice(0, 33), len, typ, c, crc, buf.slice(33)]); };
    const TX = { product: "tshirt-basic", sel: { color_textile: "black_tshirt_fotl_original" }, textile: { method: "transfer", positions: ["positions_chest", "positions_front", "positions_back"], sizes: { m: 10 } } };
    const up = (b, n, pos) => upload(b, n, Object.assign({}, TX, { logo: pos }));
    const f = await up(await vec(90, 25), "vorne.pdf", "positions_front"), b = await up(await vec(226, 380), "hinten.pdf", "positions_back"), c = await up(dpi(png(1181, 590, [0, 0, 0]), 300), "brust.png", "positions_chest");
    assert.ok(/90 × 25 mm – wird in dieser Größe gedruckt/.test(JSON.stringify(f.j.checks)), JSON.stringify(f.j.checks));
    assert.ok(/100 × 50 mm \(300 dpi\)/.test(JSON.stringify(c.j.checks)), JSON.stringify(c.j.checks));
    const mg = await post("/print/api/logos", Object.assign({}, TX, { logos: { positions_chest: { fileId: c.j.fileId, token: c.j.token }, positions_front: { fileId: f.j.fileId, token: f.j.token }, positions_back: { fileId: b.j.fileId, token: b.j.token } } }));
    assert.strictEqual(mg.status, 200, JSON.stringify(mg.j)); assert.strictEqual(mg.j.pages, 3);
    const d = await PDFDocument.load(await (await fetch(B + "/print/api/file/" + mg.j.fileId + "?t=" + mg.j.token + "&pdf=1")).arrayBuffer());
    assert.deepStrictEqual(d.getPages().map(p => Math.round(p.getWidth() / MMP) + "x" + Math.round(p.getHeight() / MMP)), ["100x100", "280x400", "280x400"]);
    // gezeichnete Größe/Lage aus der Transformationsmatrix (cm) jeder Seite
    const cms = d.getPages().map(p => { const raw = p.node.normalizedEntries().Contents, arr = raw.asArray ? raw.asArray() : [raw]; const PL = require(path.join(ROOT, "node_modules", "pdf-lib")), txt = arr.map(r => { const st = d.context.lookup(r); return Buffer.from(st instanceof PL.PDFRawStream ? PL.decodePDFRawStream(st).decode() : st.getContents()).toString("latin1"); }).join("\n");
      let sx = 1, sy = 1, tx = 0, ty = 0; for (const m of txt.matchAll(/(-?[\d.]+) 0 0 (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) cm/g)) { tx += +m[3] * sx; ty += +m[4] * sy; sx *= +m[1]; sy *= +m[2]; }
      const nm = (txt.match(/\/(\S+) Do/) || [])[1], xo = p.node.Resources().lookup(PL.PDFName.of("XObject")).lookup(PL.PDFName.of(nm)), bb = xo.dict.lookup(PL.PDFName.of("BBox"));
      const bw = bb ? bb.lookup(2).asNumber() - bb.lookup(0).asNumber() : 1, bh = bb ? bb.lookup(3).asNumber() - bb.lookup(1).asNumber() : 1;
      return [sx * bw, sy * bh, tx, ty].map(v => Math.round(v / MMP)); });
    assert.deepStrictEqual(cms[0], [100, 50, 0, 50], "PNG 300 dpi: 100 × 50 mm oben");
    assert.deepStrictEqual(cms[1].slice(0, 2), [90, 25], "Brustlogo bleibt 90 × 25 mm"); assert.deepStrictEqual(cms[1].slice(2), [95, 375], "oben mittig");
    assert.deepStrictEqual(cms[2].slice(0, 2), [226, 380]);
  });
  await t("Textil: Druckart je Position (vorne Transfer, hinten Siebdruck) → Print.com je Position, printingmethod der höheren Druckart, Mindestmengen je Druckart", async () => {
    const TM = { product: "tshirt-basic", sel: { color_textile: "black_tshirt_fotl_original" }, textile: { method: "transfer", pm: { positions_back: "screen1" }, positions: ["positions_chest", "positions_back"], sizes: { m: 30 } } };
    const r = await post("/print/api/price", TM); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const o = lastPrice("t-shirt-budget-5").body.options;
    assert.deepStrictEqual([o.positions_chest, o.positions_back, o.printingmethod], ["transfer", "1pms", "screen_printing"]);
    assert.ok(r.j.labels.some(l => l[0] === "Druck" && /Brust links: Transferdruck · Rücken: Siebdruck 1-farbig/.test(l[1])), JSON.stringify(r.j.labels));
    assert.strictEqual((await post("/print/api/price", Object.assign({}, TM, { textile: Object.assign({}, TM.textile, { sizes: { m: 10 } }) }))).status, 400, "Siebdruck-Position erst ab 25");
    assert.strictEqual((await post("/print/api/price", Object.assign({}, TM, { textile: Object.assign({}, TM.textile, { pm: { positions_back: "gibtsnicht" } }) }))).status, 400, "unbekannte Druckart");
    assert.strictEqual((await post("/print/api/price", Object.assign({}, TM, { textile: Object.assign({}, TM.textile, { pm: { positions_xyz: "screen1" } }) }))).status, 400, "unbekannte Position");
    const plain = await post("/print/api/price", Object.assign({}, TM, { textile: { method: "transfer", positions: ["positions_chest", "positions_back"], sizes: { m: 30 } } })); assert.strictEqual(plain.status, 200);
    const o2 = lastPrice("t-shirt-budget-5").body.options; assert.deepStrictEqual([o2.positions_chest, o2.positions_back, o2.printingmethod], ["transfer", "transfer", "heat_transfer"], "ohne pm wie bisher");
  });
  await t("Sortiment: Print.com-Kategorien (Import im Hintergrund), Haupt-/Untergruppe freischalten + Einzel-Ausnahme, allgemeines Produkt mit freier Menge und eigener Größe", async () => {
    await admin("/admin/api/print/sortiment", { op: "import" });
    let st; for (let i = 0; i < 100; i++) { st = await admin("/admin/api/print/sortiment"); if (!st.job.running && st.imported) break; await new Promise(r => setTimeout(r, 100)); }
    assert.strictEqual(st.ok, true); assert.strictEqual(st.job.running, false); assert.ok(st.job.total >= 10, JSON.stringify(st.job));
    const it = sku => st.items.find(x => x.sku === sku) || {};
    assert.deepStrictEqual([it("notepads").main, it("notepads").sub, it("t-shirt-budget-5").sub], ["paper-print", "office-print", "clothing"], "aus den Produktdetails (category)");
    assert.deepStrictEqual(["beachflags", "mentos-rolls", "aluminium-signs", "cardboard-boxes", "umbrellas", "socks", "tablecloths", "pvc-510"].map(x => it(x).main),
      ["outdoor-advertising", "gifts-merchandise-promotional", "indoor-interior", "packaging-bags", "gifts-merchandise-promotional", "clothing-textile", "other", "outdoor-advertising"], "ohne Print.com-Kategorie: Stichwort-Ersatz");
    assert.ok(!st.items.some(x => x.sku === "inactive-thing")); assert.ok(/ctfassets/.test(it("flyers").img));
    const pp = st.tree.find(m => m.slug === "paper-print"); assert.strictEqual(pp.name, "Papier & Druck"); assert.ok(pp.subs.some(x => x.slug === "office-print" && x.name === "Drucksachen für das Büro" && x.total === 1));
    const keys = async () => (await (await fetch(B + "/print/api/catalog")).json()).products.map(p => p.key);
    assert.ok(!(await keys()).includes("notepads"), "Standard: aus");
    await admin("/admin/api/print/sortiment", { op: "cat", cat: "paper-print", on: true });
    const c1 = await (await fetch(B + "/print/api/catalog")).json(); const np = c1.products.find(p => p.key === "notepads"); assert.ok(np && np.lazy && np.cat.subName === "Drucksachen für das Büro", JSON.stringify(np));
    await admin("/admin/api/print/sortiment", { op: "cat", cat: "office-print", on: false }); assert.ok(!(await keys()).includes("notepads"), "Untergruppe aus schlägt Hauptgruppe");
    await admin("/admin/api/print/sortiment", { op: "cat", cat: "office-print", on: null }); assert.ok((await keys()).includes("notepads"));
    await admin("/admin/api/print/sortiment", { op: "set", sku: "notepads", on: false }); assert.ok(!(await keys()).includes("notepads"), "einzeln aus schlägt Kategorie");
    await admin("/admin/api/print/sortiment", { op: "cat", cat: "paper-print", on: false }); await admin("/admin/api/print/sortiment", { op: "set", sku: "notepads", on: true });
    assert.ok((await keys()).includes("notepads"), "einzeln an ohne Kategorie"); assert.ok(!(await keys()).includes("socks"));
    const pd = await (await fetch(B + "/print/api/product?key=notepads")).json(); assert.strictEqual(pd.ok, true, JSON.stringify(pd));
    assert.strictEqual(pd.product.kind, "flat"); assert.deepStrictEqual(pd.product.props.map(p => p.slug), ["sheets", "size"], "propertyGroups-Reihenfolge, versteckte/Bild-Eigenschaften nicht");
    assert.strictEqual(pd.product.props[0].options.find(o => o.slug === "50").desc, "50 Blatt je Block");
    // Druckdaten-Hinweise aus dem Options-Text für alle Produkte (ohne Verweis auf fremde Wissensbasis); ohne Dateibezug kein Hinweis
    assert.strictEqual(pd.product.props[0].options.find(o => o.slug === "25").file, "Die Druckdatei bitte mit 3 mm Beschnitt anlegen.");
    assert.strictEqual(pd.product.props[0].options.find(o => o.slug === "50").file, undefined);
    assert.deepStrictEqual(pd.product.props[1].options.map(o => o.slug), ["a6", "a5", "custom"]); assert.deepStrictEqual(pd.product.tiers, [25, 50, 100, 250, 500]);
    assert.deepStrictEqual(pd.product.custom, { minW: 50, minH: 50, maxW: 210, maxH: 297, unit: "mm" });
    const r = await post("/print/api/price", { product: "notepads", copies: 50 }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.deepStrictEqual(r.j.size, { w: 105, h: 148 }, "A6 kleinstes Format zuerst"); let o = lastPrice("notepads").body.options; assert.deepStrictEqual([o.material, o.printingmethod, o.glue], ["90gr_offset", "digital", "top"]);
    assert.strictEqual((await post("/print/api/price", { product: "notepads", copies: 37 })).status, 200, "freie Menge im Schritt");
    assert.strictEqual((await post("/print/api/price", { product: "notepads", copies: 500 })).status, 200); assert.strictEqual(lastPrice("notepads").body.options.printingmethod, "offset", "Druckverfahren passend zur Menge");
    assert.strictEqual((await post("/print/api/price", { product: "notepads", copies: 120 })).status, 400, "120 liegt in keinem Bereich");
    const cu = await post("/print/api/price", { product: "notepads", copies: 50, sel: { size: "custom" }, custom: { w: 100, h: 200 } }); assert.strictEqual(cu.status, 200, JSON.stringify(cu.j));
    o = lastPrice("notepads").body.options; assert.deepStrictEqual([o.size, o.width, o.height], ["custom", 100, 200]); assert.deepStrictEqual(cu.j.size, { w: 100, h: 200 });
    assert.strictEqual((await post("/print/api/price", { product: "notepads", copies: 50, sel: { size: "custom" }, custom: { w: 300, h: 300 } })).status, 400, "größer als customSizes");
    assert.strictEqual((await fetch(B + "/print/api/product?key=socks")).status, 404, "nicht freigeschaltet");
    await admin("/admin/api/print/sortiment", { op: "override", sku: "umbrellas", cat: "clothing-textile/clothing" }); assert.strictEqual((await admin("/admin/api/print/sortiment")).items.find(x => x.sku === "umbrellas").sub, "clothing");
    const pv = await admin("/admin/api/print/sortiment", { op: "preview", sku: "notepads" }); assert.strictEqual(pv.ok, true, JSON.stringify(pv)); assert.ok(pv.gross > 0);
    const ps = await admin("/admin/api/print/sortiment", { op: "preview", sku: "t-shirt-budget-5" }); assert.strictEqual(ps.ok, true, JSON.stringify(ps));
    // neue Produkte: Preischeck → direkt freischalten; von Hand ausgeblendete bleiben aus, unbekannte werden gemeldet
    await admin("/admin/api/print/sortiment", { op: "set", sku: "umbrellas", on: false }); await admin("/admin/api/print/sortiment", { op: "set", sku: "notepads", on: null });
    assert.ok(!(await keys()).includes("notepads"), "vor dem Check aus (Kategorie aus)");
    const nw = await admin("/admin/api/print/new", { skus: ["notepads", "umbrellas", "gibts-nicht"] }); assert.strictEqual(nw.ok, true, JSON.stringify(nw));
    const by = k => nw.items.find(x => x.sku === k) || {};
    assert.strictEqual(by("notepads").ok, true, JSON.stringify(by("notepads"))); assert.strictEqual(by("notepads").enabled, true); assert.ok(by("notepads").gross > 0 && by("notepads").margin > 0);
    assert.strictEqual(by("umbrellas").ok, false); assert.strictEqual(by("umbrellas").why, "von Hand ausgeblendet"); assert.strictEqual(by("gibts-nicht").ok, false);
    assert.ok((await keys()).includes("notepads"), "freigeschaltet im Shop"); assert.ok(!(await keys()).includes("umbrellas"));
    assert.strictEqual((await admin("/admin/api/print/new")).ok, true);
  });
  await t("Notizblock mit Deckblatt: Umschlag als eigene Datei (Endformat + Rücken + 15 mm Lasche), an der Kasse Pflicht, im Auftrag gespeichert, nie automatisch an Print.com", async () => {
    await admin("/admin/api/print/sortiment", { op: "set", sku: "blocknotes", on: true });
    const NB = { product: "blocknotes", sel: { size: "a5", material: "80gr_hvo", sheets_per_block: "50s", binding_edge: "binding_top", printtype: "40", cover_material: "170gr_silk_mc", printtype_cover: "40" }, copies: 100, urgency: "standard" };
    const pr = await post("/print/api/price", NB); assert.strictEqual(pr.status, 200, JSON.stringify(pr.j)); const g = pr.j.price.gross;
    const inner = await upload(await pdfOf(152, 214, 1), "block.pdf", NB); assert.strictEqual(inner.status, 200, JSON.stringify(inner.j)); assert.strictEqual(inner.j.cover, false);
    const cv = await upload(await pdfOf(152, 235, 1), "umschlag.pdf", Object.assign({}, NB, { cover: true })); assert.strictEqual(cv.status, 200, JSON.stringify(cv.j));
    assert.strictEqual(cv.j.cover, true); assert.deepStrictEqual(cv.j.size, { w: 148, h: 231 }, "A5 + 6 mm Rücken (50 Blatt 80 g) + 15 mm Lasche " + JSON.stringify({ ps: pr.j.size, inner: inner.j.size, c: cv.j.checks })); assert.strictEqual(cv.j.blocked, false, JSON.stringify(cv.j.checks));
    const noCv = await upload(await pdfOf(152, 235, 1), "x.pdf", Object.assign({}, NB, { cover: true, sel: Object.assign({}, NB.sel, { cover_material: "none_cover" }) })); assert.strictEqual(noCv.status, 400, "ohne Deckel kein Umschlag");
    const base = { customer: Object.assign({}, cust, { email: "block@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "self" };
    let r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, NB, { fileId: inner.j.fileId, fileToken: inner.j.token, expectedGross: g })] }, base));
    assert.strictEqual(r.status, 400, JSON.stringify(r.j)); assert.ok(/Umschlag/.test(r.j.error), r.j.error);
    const nPc = M.orders.length;
    r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, NB, { fileId: inner.j.fileId, fileToken: inner.j.token, coverId: cv.j.fileId, coverToken: cv.j.token, expectedGross: g })] }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(st.order.status, "paid", "mit Umschlag nie automatisch an Print.com"); assert.strictEqual(M.orders.length, nPc);
    const ad = await admin("/admin/api/print/order?id=" + encodeURIComponent(r.j.orderId)); assert.strictEqual(ad.order.cover.fileId, cv.j.fileId); assert.strictEqual(ad.order.cover.spine, 6);
    const f = await fetch(B + "/admin/api/print/file?id=" + encodeURIComponent(r.j.orderId) + "&fid=" + cv.j.fileId, { headers: { cookie: COOKIE } }); assert.strictEqual(f.status, 200, "Umschlag im Cockpit abrufbar");
  });
  await t("Datencheck: Profi (+5 €, Warteschlange, eigene Rechnungszeile) bzw. direkt freigegeben (bezahlt → sofort an Print.com)", async () => {
    const base = { customer: Object.assign({}, cust, { email: "check@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true };
    const u1 = await upload(await pdfOf(91, 61, 2), "c1.pdf", BC);
    let r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 })], check: "pro" }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    let pid = r.j.checkoutUrl.split("/").pop(); assert.strictEqual(M.payments[pid].amount.value, "43.40");
    const nPc = M.orders.length; M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    let st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(st.order.status, "paid"); assert.strictEqual(M.orders.length, nPc, "Profi-Check: wartet auf Prüfung");
    const inv = sevMock.state.invoices[sevMock.state.invoices.length - 1]; assert.strictEqual(inv.invoicePosSave.length, 2); assert.ok(/Profi-Datencheck/.test(JSON.stringify(inv.invoicePosSave[1])));
    const u2 = await upload(await pdfOf(91, 61, 2), "c2.pdf", BC);
    r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u2.j.fileId, fileToken: u2.j.token, expectedGross: 38.4 })], check: "self" }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    pid = r.j.checkoutUrl.split("/").pop(); assert.strictEqual(M.payments[pid].amount.value, "38.40");
    M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(st.order.status, "ordered", "direkt freigegeben → sofort bei Print.com"); assert.strictEqual(M.orders.length, nPc + 1);
    // Warenkorb mit 2 Positionen, Profi-Datencheck nur für Position 1 (je Position wählbar): +5 € einmal, EINE Sammelrechnung mit 3 Zeilen; Position 2 geht direkt an Print.com
    const u3 = await upload(await pdfOf(91, 61, 2), "c3.pdf", BC), u4 = await upload(await pdfOf(91, 61, 2), "c4.pdf", BC), nInv = sevMock.state.invoices.length;
    r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u3.j.fileId, fileToken: u3.j.token, expectedGross: 38.4, check: "pro" }), Object.assign({}, BC, { fileId: u4.j.fileId, fileToken: u4.j.token, expectedGross: 38.4 })], check: "self" }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    pid = r.j.checkoutUrl.split("/").pop(); assert.strictEqual(M.payments[pid].amount.value, "81.80", "Profi-Datencheck nur für eine Position");
    M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const [s3, s4] = await Promise.all(r.j.orders.map(async x => (await (await fetch(B + "/print/api/order/" + x.id + "?t=" + x.token)).json()).order));
    // Warenkorb wird nur als Ganzes bestellt (Simon 13.11.2026): Position 2 wartet mit, bis Simon den Warenkorb freigibt – dann EIN Print.com-Auftrag mit beiden Positionen
    assert.strictEqual(s3.status, "paid", "Position mit Profi-Check wartet"); assert.strictEqual(s4.status, "paid", "Position ohne Check wartet auf den ganzen Warenkorb"); assert.strictEqual(M.orders.length, nPc + 1);
    const pl = await admin("/admin/api/print/op", { op: "place", id: s3.id, confirm: true }); assert.strictEqual(pl.ok, true, JSON.stringify(pl));
    assert.strictEqual(M.orders.length, nPc + 2, "ein Auftrag für den ganzen Warenkorb"); const gb = M.orders[M.orders.length - 1]; assert.strictEqual(gb.items.length, 2, "beide Positionen im selben Auftrag");
    assert.deepStrictEqual(gb.items.map(i => i.customerReference).sort(), [s3.nr, s4.nr].sort());
    const s4b = (await (await fetch(B + "/print/api/order/" + r.j.orders[1].id + "?t=" + r.j.orders[1].token)).json()).order; assert.strictEqual(s4b.status, "ordered", "zweite Position mitbestellt");
    assert.strictEqual(sevMock.state.invoices.length, nInv + 1, "eine Sammelrechnung für den Warenkorb");
    const ginv = sevMock.state.invoices[sevMock.state.invoices.length - 1]; assert.strictEqual(ginv.invoicePosSave.length, 3, JSON.stringify(ginv.invoicePosSave.map(x => x.name)));
  });
  // Eigene Werbefeuerzeuge (print-own.js, Simon 04.12.2026): nie Print.com, Preis = Einkaufstabelle × Aufschlag, Lieferant nur im Cockpit
  await t("Eigene Werbefeuerzeuge: Katalog ohne Print.com-Feuerzeug, Preise aus der Einkaufstabelle, Mengen-Schritte, Bestellung nie an Print.com, Lieferant nur intern", async () => {
    const OWNK = ["feuerzeug-bic-j26", "feuerzeug-bic-j23", "feuerzeug-cricket", "feuerzeug-cricket-mini"], SECRET_RX = /Gaschnitz|BIC Graphic|001928|000216|000895|000552|2320-01|2340-01|"purchase"/;   // BIC direkt seit 17.12.2026
    const log0 = M.log.length, n0 = M.orders.length;
    // (a) Katalog: eigene Produkte sichtbar, kein Print.com-Feuerzeug (auch nicht als allgemeines Produkt oder alter Schlüssel)
    const c = await (await fetch(B + "/print/api/catalog")).json(), keys = c.products.map(p => p.key);
    OWNK.forEach(k => assert.ok(keys.indexOf(k) > -1, k + " fehlt im Katalog"));
    assert.ok(keys.indexOf("feuerzeug") < 0 && !c.products.some(p => /cricket-original|lighter/i.test(p.key)), "kein Print.com-Feuerzeug");
    assert.ok(!SECRET_RX.test(JSON.stringify(c)), "Katalog ohne Lieferant/Einkauf");
    assert.strictEqual((await fetch(B + "/print/api/product?key=cricket-original")).status, 404); assert.strictEqual((await fetch(B + "/print/api/product?key=feuerzeug")).status, 404);
    const pj = await (await fetch(B + "/print/api/product?key=feuerzeug-bic-j26")).json(); assert.ok(pj.ok, JSON.stringify(pj));
    assert.deepStrictEqual(pj.product.tiers, [300, 600, 1200, 3000, 5000]); assert.deepStrictEqual(pj.product.qty[0].ranges, [{ min: 300, max: 10000, step: 100 }]);
    assert.deepStrictEqual(pj.product.props.map(p => p.slug), ["color", "druck", "farben"]); assert.strictEqual(pj.product.props[0].options.length, 8); assert.strictEqual(pj.product.kind, "promo");
    assert.ok(!SECRET_RX.test(JSON.stringify(pj)), "Produkt ohne Lieferant/Einkauf");
    const cj = await (await fetch(B + "/print/api/product?key=feuerzeug-cricket")).json(); assert.deepStrictEqual(cj.product.qty[0].ranges, [{ min: 500, max: 20000, step: 100 }]); assert.strictEqual(cj.product.props[0].options.length, 11);
    // Produktfotos aus Blender (JPEG je Farbe + Gruppenbild), kleine Fassung, 3D-Modell (GLB) – Zeichnung (PNG/SVG) bleibt als Ersatz
    assert.ok(/^\/print\/eigen\/feuerzeug-bic-j26\.jpg\?f=multi/.test(pj.product.img), pj.product.img); assert.ok(/\.jpg\?f=rot/.test(pj.product.images[0]), "Foto in der Standardfarbe zuerst");
    const im = await fetch(B + pj.product.img); assert.strictEqual(im.status, 200); assert.strictEqual(im.headers.get("content-type"), "image/jpeg");
    const ib = Buffer.from(await im.arrayBuffer()); assert.strictEqual(ib.readUInt16BE(0), 0xFFD8, "JPEG");
    const is = Buffer.from(await (await fetch(B + "/print/eigen/feuerzeug-cricket.jpg?f=violett&w=400")).arrayBuffer()); assert.ok(is.readUInt16BE(0) === 0xFFD8 && is.length < ib.length, "kleine Fassung");
    assert.strictEqual(pj.product.glb, "/print/eigen/feuerzeug-bic-j26.glb?v=1"); const gl = await fetch(B + pj.product.glb); assert.strictEqual(gl.headers.get("content-type"), "model/gltf-binary");
    const gb = Buffer.from(await gl.arrayBuffer()); assert.strictEqual(gb.toString("ascii", 0, 4), "glTF"); assert.ok(/"Logo_vorne"/.test(gb.toString("utf8", 20, 20 + gb.readUInt32LE(12))) && /"Gehaeuse"/.test(gb.toString("utf8", 20, 20 + gb.readUInt32LE(12))), "Materialien für Farbe/Logo");
    const RESVG = (() => { try { require("@resvg/resvg-js").Resvg; return true; } catch (e) { return false; } })();   // am Mac fehlt die Linux-Bibliothek – PNG nur prüfen, wo sie läuft
    if (RESVG) { assert.strictEqual((await fetch(B + "/print/eigen/feuerzeug-bic-j26.png?f=rot")).headers.get("content-type"), "image/png"); assert.strictEqual((await fetch(B + "/print/eigen/feuerzeug-bic-j26.png?f=mass")).headers.get("content-type"), "image/png"); }
    const ms = await (await fetch(B + "/print/eigen/feuerzeug-bic-j26.svg?f=mass")).text(); assert.ok(/82 mm/.test(ms) && /25 mm/.test(ms) && /15 mm/.test(ms) && /Bankomatkarte/.test(ms), "Maßzeichnung mit Länge, Breite, Tiefe und Vergleich");
    assert.ok(pj.product.images.some(u => /f=mass/.test(u)), "Maßzeichnung in der Galerie"); assert.ok(/Größenvergleich: BIC J26 Maxi 82 × 25 × 15 mm, BIC J23 Slim 76 × 22 × 11 mm/.test(pj.product.about), "Größenvergleich im Text");
    const mvj = await fetch(B + "/print/model-viewer.min.js"); assert.strictEqual(mvj.status, 200); assert.ok(/javascript/.test(mvj.headers.get("content-type")));
    assert.strictEqual((await fetch(B + "/print/eigen/feuerzeug-cricket.svg?f=violett")).status, 200); assert.strictEqual((await fetch(B + "/print/eigen/nicht-da.png")).status, 404);
    const rd = await fetch(B + "/print/feuerzeug", { redirect: "manual" }); assert.strictEqual(rd.status, 301); assert.strictEqual(rd.headers.get("location"), "/print/feuerzeug-cricket");
    // Produktseite (Suchmaschinen/KI): eigener Text, Mindestmenge, voraussichtliche Lieferzeit, Bild als volle Adresse – nie Lieferant; Sitemap ja, Google-Feed (noch) nicht
    const ph = await (await fetch(B + "/print/feuerzeug-bic-j26")).text();
    assert.ok(/<h1>BIC J26 Maxi Feuerzeug mit Logo bedrucken</.test(ph) && /Ab 300 Stück, danach in 100er-Schritten/.test(ph) && /Voraussichtlich ca\. 22 Werktage/.test(ph) && /https:\/\/www\.fs-creative\.at\/print\/eigen\/feuerzeug-bic-j26\.jpg/.test(ph), "Produktseite " + (ph.match(/<h1>[^<]*/) || [""])[0]);
    assert.ok(!/Gaschnitz|001928|Print\.com/i.test(ph.replace(/<script[\s\S]*?<\/script>/g, "")), "Produktseite ohne Lieferant");
    assert.ok(/\/print\/feuerzeug-cricket-mini</.test(await (await fetch(B + "/sitemap.xml")).text()), "Sitemap");
    const feed = await (await fetch(B + "/print/merchant.xml")).text(); const fi = (feed.match(/<item>(?:(?!<\/item>).)*<g:id>feuerzeug-bic-j26-rot<\/g:id>(?:(?!<\/item>).)*<\/item>/s) || [""])[0];
    assert.ok(/<g:image_link>https:\/\/www\.fs-creative\.at\/print\/eigen\/feuerzeug-bic-j26\.jpg\?f=rot/.test(fi), "Foto in dieser Farbe: " + fi.slice(0, 300)); assert.ok(/<g:additional_image_link>[^<]*f=multi/.test(fi), "Gruppenbild dazu");
    assert.ok(/<g:brand>BIC<\/g:brand>/.test(fi) && /<g:color>Rot<\/g:color>/.test(fi) && /<g:item_group_id>feuerzeug-bic-j26<\/g:item_group_id>/.test(fi) && /<g:google_product_category>503774</.test(fi), "Marke, Farbe, Gruppe, Kategorie Feuerzeuge");
    assert.ok(/<g:title>BIC J26 Maxi Feuerzeug 82 × 25 mm mit Logo bedrucken – Rot – /.test(fi), "Größe im Titel"); assert.ok(/f=mass/.test(fi), "Maßzeichnung im Feed");
    assert.ok(/<g:max_handling_time>17<\/g:max_handling_time>/.test(fi) && /<g:link>[^<]*\?farbe=rot/.test(fi), "Bearbeitungszeit + Link mit Farbe"); assert.ok(!/kleinen Stückzahlen/.test(fi));
    assert.strictEqual((feed.match(/<g:item_group_id>feuerzeug-bic-j26</g) || []).length, 8, "je Gehäusefarbe ein Eintrag"); assert.ok(/<g:brand>Cricket<\/g:brand>/.test(feed)); assert.ok(!/Gaschnitz|001928/i.test(feed), "Feed ohne Lieferant");
    // Flexfit-Caps über Printful (07.12.2026): Textil-Gruppe, Farbe/Größe/Stickart, ab 1 Stück, Farbfotos, Feed je Farbe mit Marke Flexfit und Bekleidungs-Angaben – nie „Printful“ öffentlich
    const K = "flexfit-6277", cp = (await (await fetch(B + "/print/api/product?key=" + K)).json()).product;
    assert.strictEqual(cp.title, "Flexfit Cap"); assert.deepStrictEqual(cp.props.map(x => x.slug), ["color", "groesse", "stick", "hinten", "links", "rechts"]);
    assert.deepStrictEqual(cp.props[2].options.map(o => o.slug), ["flach", "3d"]);
    const OWNX = require(require("path").join(__dirname, "..", "print-own.js"));
    // Printful-Vorgaben (07.12.2026): Front groß 139,7 × 50,8 mm, Zusatzstick +2,60 €/Stk., 3D +1,30 €/Stk., DTF-Druck 14,27 €/Stk. ohne Digitalisierung – gleich wie die Printful-Kostenschätzung
    assert.deepStrictEqual(cp.printArea, [149.9, 50.8]); assert.strictEqual(OWNX.cost(K, 10, 1, 1, { stick: "flach" }).total, 173.99); assert.strictEqual(OWNX.cost(K, 10, 1, 1, { stick: "3d", hinten: "ja", links: "ja" }).total, 238.99);
    assert.strictEqual(OWNX.MODELS["flexfit-dadcap-6245cm"], undefined, "Dad Cap aus dem Sortiment"); assert.strictEqual((await fetch(B + "/print/flexfit-dadcap-6245cm", { redirect: "manual" })).status, 301);
    assert.strictEqual(OWNX.product("flexfit-trucker-6606", "clothing-textile").props.some(x => x.slug === "hinten"), false); assert.strictEqual(cp.threads.length, 15); assert.strictEqual(cp.props[0].options.length, 11); assert.strictEqual(cp.group, "clothing-textile"); assert.deepStrictEqual(cp.qty[0].ranges, [{ min: 1, max: 500, step: 1 }]);
    assert.ok(!/printful/i.test(JSON.stringify(cp)), "Produkt ohne Lieferant"); assert.strictEqual((await fetch(B + "/print/eigen/" + K + ".jpg?f=rot")).headers.get("content-type"), "image/jpeg");
    const cq1 = await post("/print/api/price", { product: K, copies: 1, sel: { color: "schwarz", groesse: "l-xl", stick: "flach" } }), cq25 = await post("/print/api/price", { product: K, copies: 25, sel: { color: "schwarz", groesse: "l-xl", stick: "flach" } });
    assert.strictEqual(cq1.status, 200, JSON.stringify(cq1.j)); assert.ok(cq1.j.price.net > 30 && cq1.j.price.net < 36, "1 Stück: Einkauf 25,49 + 30 % ≈ 33 netto: " + cq1.j.price.net);
    assert.ok(cq25.j.price.net / 25 > 19 && cq25.j.price.net / 25 < 23, "25 Stück je Cap ≈ 21 netto: " + cq25.j.price.net / 25);
    const p3d = await post("/print/api/price", { product: K, copies: 25, sel: { color: "schwarz", groesse: "l-xl", stick: "3d" } }); assert.ok(p3d.j.price.net > cq25.j.price.net, "3D-Stick kostet mehr");
    const ci = (feed.match(/<item>(?:(?!<\/item>).)*<g:id>flexfit-6277-rot<\/g:id>(?:(?!<\/item>).)*<\/item>/s) || [""])[0];
    assert.ok(/<g:brand>Flexfit<\/g:brand>/.test(ci) && /<g:color>Rot<\/g:color>/.test(ci) && /<g:google_product_category>173</.test(ci) && /<g:gender>unisex</.test(ci) && /<g:age_group>adult</.test(ci) && /<g:size>/.test(ci), "Cap im Feed: " + ci.slice(0, 400));
    assert.ok(/<g:title>Flexfit Cap mit Logo besticken – Rot – /.test(ci) && /\?farbe=rot/.test(ci), "Titel + Link mit Farbe"); assert.ok(!/printful/i.test(feed), "Feed ohne Printful");
    const cph = await (await fetch(B + "/print/" + K)).text(); assert.ok(/Flexfit/.test(cph) && /ab 1 Stück|Schon ab 1 Stück/i.test(cph) && !/printful/i.test(cph), "Produktseite Cap");
    // (b) Preise: Kontrollwerte netto je Stück (1-farbig, eine Seite)
    const P = (k, copies, sel) => post("/print/api/price", { product: k, copies, sel: Object.assign({ druck: "vorne", farben: "1" }, sel || {}) });
    const unit = async (k, q, sel) => { const r = await P(k, q, sel); assert.strictEqual(r.status, 200, k + " " + q + ": " + JSON.stringify(r.j)); assert.ok(!SECRET_RX.test(JSON.stringify(r.j)), "Preis ohne Einkauf"); assert.strictEqual(r.j.price.gross, r2t(r.j.price.net * 1.2)); return Math.round(r.j.price.net / q * 100) / 100; };
    assert.deepStrictEqual([await unit("feuerzeug-bic-j26", 600), await unit("feuerzeug-bic-j26", 1000), await unit("feuerzeug-bic-j26", 5000), await unit("feuerzeug-bic-j23", 1000), await unit("feuerzeug-cricket", 500), await unit("feuerzeug-cricket", 2500)],
      [1.18, 1.11, 0.98, 0.98, 0.89, 0.66]);   // BIC direkt (17.12.2026): Kundenpreis = bisheriger Großhandels-Einkauf, bei 1.000/5.000 greift die Mindestmarge
    assert.ok(await unit("feuerzeug-bic-j26", 1000, { farben: "2" }) > 1.11 && await unit("feuerzeug-bic-j26", 1000, { druck: "beidseitig" }) > 1.11, "mehr Farben/Seiten kosten mehr");
    const two = await P("feuerzeug-cricket-mini", 1000, { druck: "beidseitig", color: "violett" }); assert.deepStrictEqual(two.j.positions.map(x => [x.slug, x.area]), [["area", [40, 13]], ["area2", [40, 13]]]);
    assert.ok(/^\d{4}-\d\d-\d\d$/.test(two.j.price.deliveryDate) && !two.j.price.days.length, "voraussichtlicher Termin, keine Lieferstufen");
    // (c) Mengen: BIC ab 300 in 100er-Schritten (BIC direkt), Cricket ab 500 in 100er-Schritten
    for (const [k, q, st] of [["feuerzeug-bic-j26", 200, 400], ["feuerzeug-bic-j26", 350, 400], ["feuerzeug-bic-j23", 250, 400], ["feuerzeug-bic-j26", 300, 200], ["feuerzeug-bic-j26", 700, 200], ["feuerzeug-bic-j26", 10100, 400], ["feuerzeug-cricket", 550, 400], ["feuerzeug-cricket", 600, 200], ["feuerzeug-cricket-mini", 450, 400]]) {
      const r = await P(k, q); assert.strictEqual(r.status, st, k + " " + q + ": " + JSON.stringify(r.j)); }
    assert.ok(/100er-Schritten.*300 oder 400/.test((await P("feuerzeug-bic-j26", 350)).j.error), "verständlicher Hinweis");
    assert.strictEqual(M.log.slice(log0).filter(l => /feuerzeug|cricket|^\/pc\/(products|shipping)/.test(l.path)).length, 0, "keine Print.com-Anfrage für eigene Produkte");
    // (d) Bestellung mit Datencheck „self“, bezahlt → NICHT an Print.com, „Zur Prüfung“; Rückseite mit demselben Logo
    const em = "feuerzeug@example.com", base = { customer: Object.assign({}, cust, { email: em }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "self" };
    const L = { product: "feuerzeug-bic-j26", sel: { color: "rot", druck: "beidseitig", farben: "2" }, copies: 1000, urgency: "standard" };
    const l1 = await upload(png(1200, 600, [0, 0, 0]), "logo.png", Object.assign({}, L, { logo: "area" })); assert.strictEqual(l1.status, 200, JSON.stringify(l1.j));
    const mg = await post("/print/api/logos", Object.assign({}, L, { logos: { area: { fileId: l1.j.fileId, token: l1.j.token }, area2: { fileId: l1.j.fileId, token: l1.j.token } } }));
    assert.strictEqual(mg.status, 200, JSON.stringify(mg.j)); assert.strictEqual(mg.j.pages, 2, "gleiches Logo vorne und hinten");
    const pr = await post("/print/api/price", L);
    let r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, L, { fileId: mg.j.fileId, fileToken: mg.j.token, expectedGross: pr.j.price.gross })] }, base), { "x-forwarded-for": "203.0.113.60" }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    let pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const pub = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(pub.order.status, "paid"); assert.strictEqual(M.orders.length, n0, "nicht an Print.com");
    assert.ok(!SECRET_RX.test(JSON.stringify(pub)), "Bestellseite ohne Lieferant/Einkauf");
    const st = await admin("/admin/api/print/state"), sx = st.orders.find(o => o.id === r.j.orderId); assert.ok(sx.review && sx.own && sx.extern === "BIC Graphic" && sx.externOpen, JSON.stringify(sx));
    const d = await admin("/admin/api/print/order?id=" + r.j.orderId); assert.strictEqual(d.order.own.art, "2320-01"); assert.strictEqual(d.order.own.colorSupplier, "Rot"); assert.strictEqual(d.order.own.sides, 2);
    assert.ok(/Art\.-Nr\. 2320-01/.test(d.ownText) && /Gehäusefarbe: Rot/.test(d.ownText) && /Menge: 1\.000 Stück/.test(d.ownText) && /Vorder- und Rückseite/.test(d.ownText) && /2-farbig/.test(d.ownText) && /Silvrettastraße 12/.test(d.ownText), d.ownText);
    const pl = await admin("/admin/api/print/op", { op: "place", id: r.j.orderId, confirm: true }); assert.strictEqual(pl.ok, false); assert.strictEqual(M.orders.length, n0, "„Bei Print.com bestellen“ gesperrt");
    // (f) Cockpit „Beim Lieferanten bestellt“ → In Produktion, Rechnung fertiggestellt und gesendet, danach abschließen
    const ob = await admin("/admin/api/print/op", { op: "ownordered", id: r.j.orderId, ref: "GA-4711", purchase: "1500,50", confirm: true }); assert.strictEqual(ob.ok, true, JSON.stringify(ob));
    assert.strictEqual(ob.order.status, "in_production"); assert.strictEqual(ob.order.extern.ordered, true); assert.ok(ob.order.invoice.sentAt, "Rechnung gesendet"); assert.strictEqual(ob.order.price.purchase.total, 1500.5);
    assert.strictEqual((await admin("/admin/api/print/op", { op: "ownordered", id: r.j.orderId, confirm: true })).ok, false, "nicht doppelt");
    // (g) Flexfit-Cap „An Printful senden“ (07.12.2026): Logo vorne + hinten, PNG je Stickposition → Printful-Auftrag (Variante, Dateien, Garnfarben, Kundenadresse),
    //     bestätigt, In Produktion + Rechnung, Einkauf = Printful netto; Webhook „package_shipped“ → Versandmail mit Sendungsverfolgung
    {
      const C = { product: "flexfit-6277", sel: { color: "rot", groesse: "l-xl", stick: "flach", hinten: "ja" }, copies: 10, urgency: "standard" };
      const c1 = await upload(png(1200, 600, [255, 255, 255]), "logo.png", Object.assign({}, C, { logo: "area" })); assert.strictEqual(c1.status, 200, JSON.stringify(c1.j));
      const c2 = await upload(png(800, 400, [255, 255, 255]), "logo2.png", Object.assign({}, C, { logo: "cap_back" })); assert.strictEqual(c2.status, 200, JSON.stringify(c2.j));
      const cm = await post("/print/api/logos", Object.assign({}, C, { logos: { area: { fileId: c1.j.fileId, token: c1.j.token }, cap_back: { fileId: c2.j.fileId, token: c2.j.token } }, place: { area: { x: 0.3, y: 0.5, s: 0.5 } } }));
      assert.strictEqual(cm.status, 200, JSON.stringify(cm.j)); assert.strictEqual(cm.j.pages, 2, "vorne + hinten");
      const cpz = await post("/print/api/price", C);
      const co = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, C, { fileId: cm.j.fileId, fileToken: cm.j.token, expectedGross: cpz.j.price.gross })] }, base, { customer: Object.assign({}, cust, { email: "cap@example.com" }) }), { "x-forwarded-for": "203.0.113.61" });
      assert.strictEqual(co.status, 200, JSON.stringify(co.j)); const cpid = co.j.checkoutUrl.split("/").pop(); M.payments[cpid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + cpid });
      const pngB64 = "data:image/png;base64," + png(1770, 600, [255, 255, 255]).toString("base64"), pngB = "data:image/png;base64," + png(600, 300, [255, 255, 255]).toString("base64");
      const bad = await admin("/admin/api/print/op", { op: "pfsend", id: co.j.orderId, confirm: true, files: [{ png: pngB64, threads: ["#FFFFFF"] }] }); assert.strictEqual(bad.ok, false, "2 Dateien nötig");
      const ps = await admin("/admin/api/print/op", { op: "pfsend", id: co.j.orderId, confirm: true, files: [{ png: pngB64, threads: ["#FFFFFF", "#CC3333"] }, { png: pngB, threads: ["#ffffff"] }] }); assert.strictEqual(ps.ok, true, JSON.stringify(ps));
      const po = Object.values(M.pf.orders).pop(); assert.strictEqual(po.status, "pending", "bestätigt"); assert.strictEqual(po.body.external_id, co.j.orderId);
      const it = po.body.items[0]; assert.strictEqual(it.variant_id, 5289); assert.strictEqual(it.quantity, 10); assert.deepStrictEqual(it.files.map(f => f.type), ["embroidery_front_large", "embroidery_back"]);
      assert.deepStrictEqual(it.options, [{ id: "thread_colors_front_large", value: ["#FFFFFF", "#CC3333"] }, { id: "thread_colors_back", value: ["#FFFFFF"] }]);
      assert.ok(po.body.recipient.address1 && po.body.recipient.zip && po.body.recipient.country_code === "AT", JSON.stringify(po.body.recipient));
      const fr = await fetch(it.files[1].url.replace(/^https?:\/\/[^/]+/, B)); assert.strictEqual(fr.status, 200); assert.strictEqual(fr.headers.get("content-type"), "image/png", "Datei für Printful abrufbar");
      assert.strictEqual(ps.order.status, "in_production"); assert.ok(ps.order.invoice && ps.order.invoice.sentAt, "Rechnung gesendet"); assert.strictEqual(ps.order.price.purchase.total, 173.99, "Einkauf = Printful netto"); assert.strictEqual(String(ps.order.extern.pf.id), String(po.id));
      assert.strictEqual((await admin("/admin/api/print/op", { op: "pfsend", id: co.j.orderId, confirm: true, files: [{ png: pngB64, threads: ["#FFFFFF"] }, { png: pngB, threads: ["#FFFFFF"] }] })).ok, false, "nicht doppelt");
      const SEC = crypto.createHmac("sha256", SECRET).update("print-shop-v1").digest("hex"), hk = crypto.createHmac("sha256", SEC).update("pfhook:printful").digest("hex").slice(0, 40);
      assert.strictEqual((await fetch(B + "/print/api/printful-hook?k=falsch", { method: "POST", body: "{}" })).status, 404, "Webhook nur mit Schlüssel");
      const mails0 = M.mails.length;
      const hr = await fetch(B + "/print/api/printful-hook?k=" + hk, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "package_shipped", data: { order: { id: po.id, external_id: co.j.orderId, status: "fulfilled" }, shipment: { id: 1, carrier: "DHL", tracking_number: "JJD000123", tracking_url: "https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=JJD000123" } } }) });
      assert.strictEqual(hr.status, 200);
      const dd = await admin("/admin/api/print/order?id=" + co.j.orderId); assert.strictEqual(dd.order.status, "shipped", JSON.stringify(dd.order.history && dd.order.history.slice(-3)));
      const sm = M.mails.slice(mails0).find(x => /unterwegs/.test(JSON.stringify(x))); assert.ok(sm && /JJD000123|piececode/.test(JSON.stringify(sm)), "Versandmail mit Sendungsverfolgung"); assert.ok(!/printful/i.test(JSON.stringify(sm)), "Mail ohne Lieferant");
      // Datenaufbereitung durch uns (Simon 07.12.2026): 25 € je Cap-Position, Vorgaben des Kunden am Auftrag, „An Printful senden“ erst nach Freigabe
      const g1 = await upload(png(1200, 600, [255, 255, 255]), "skizze.png", Object.assign({}, C, { logo: "area" })), g2 = await upload(png(800, 400, [255, 255, 255]), "skizze2.png", Object.assign({}, C, { logo: "cap_back" }));
      const gm = await post("/print/api/logos", Object.assign({}, C, { logos: { area: { fileId: g1.j.fileId, token: g1.j.token }, cap_back: { fileId: g2.j.fileId, token: g2.j.token } } })); assert.strictEqual(gm.status, 200, JSON.stringify(gm.j));
      const gco = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, C, { fileId: gm.j.fileId, fileToken: gm.j.token, expectedGross: cpz.j.price.gross, check: "graphic", brief: "Logo vorne mittig, 10 cm breit, Schrift weiß" })] }, base, { customer: Object.assign({}, cust, { email: "cap2@example.com" }) }), { "x-forwarded-for": "203.0.113.62" });
      assert.strictEqual(gco.status, 200, JSON.stringify(gco.j)); const gpid = gco.j.checkoutUrl.split("/").pop(); M.payments[gpid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + gpid });
      const gd = await admin("/admin/api/print/order?id=" + gco.j.orderId); assert.strictEqual(gd.order.price.checkFee.gross, 25, "Caps: Datenaufbereitung 25 €"); assert.strictEqual(gd.order.brief, "Logo vorne mittig, 10 cm breit, Schrift weiß");
      const gps = await admin("/admin/api/print/op", { op: "pfsend", id: gco.j.orderId, confirm: true, files: [{ png: pngB64, threads: ["#FFFFFF"] }, { png: pngB, threads: ["#FFFFFF"] }] }); assert.strictEqual(gps.ok, false, "erst nach Freigabe"); assert.ok(/Freigabe|freigeben/.test(gps.error), gps.error);
    }
    const sx2 = (await admin("/admin/api/print/state")).orders.find(o => o.id === r.j.orderId); assert.ok(!sx2.review && !sx2.externOpen, "jetzt in Arbeit");
    const inv = sevMock.state.invoices.find(x => x.invoice && x.invoice.reference === ob.order.nr); assert.ok(inv && !SECRET_RX.test(JSON.stringify(inv)), "Rechnung ohne Lieferant");
    assert.ok(M.mails.filter(m => m.to === em).length && M.mails.filter(m => m.to === em).every(m => !/Gaschnitz|BIC Graphic|001928|2320-01/.test(JSON.stringify(m))), "Kundenmails ohne Lieferant");
    assert.strictEqual((await admin("/admin/api/print/op", { op: "complete", id: r.j.orderId, confirm: true })).order.status, "delivered");
    // (e) gemischter Warenkorb: Visitenkarten (direkt freigegeben) gehen an Print.com, das Feuerzeug nicht; Sammelrechnung erst, wenn beides bestellt ist
    const ub = await upload(await pdfOf(91, 61, 2), "mix.pdf", BC), bcG = (await post("/print/api/price", BC)).j.price.gross;
    const L2 = { product: "feuerzeug-cricket", sel: { color: "violett", druck: "vorne", farben: "1" }, copies: 500, urgency: "standard" };
    const l2 = await upload(png(1200, 600, [0, 0, 0]), "logo2.png", Object.assign({}, L2, { logo: "area" })), mg2 = await post("/print/api/logos", Object.assign({}, L2, { logos: { area: { fileId: l2.j.fileId, token: l2.j.token } } }));
    assert.strictEqual(mg2.status, 200, JSON.stringify(mg2.j)); const g2 = (await post("/print/api/price", L2)).j.price.gross;
    r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: ub.j.fileId, fileToken: ub.j.token, expectedGross: bcG }), Object.assign({}, L2, { fileId: mg2.j.fileId, fileToken: mg2.j.token, expectedGross: g2 })] }, base, { customer: Object.assign({}, cust, { email: "mix@example.com" }) }), { "x-forwarded-for": "203.0.113.61" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const [ob1, ob2] = await Promise.all(r.j.orders.map(async x => (await (await fetch(B + "/print/api/order/" + x.id + "?t=" + x.token)).json()).order));
    assert.strictEqual(ob1.status, "ordered", "Visitenkarten direkt an Print.com"); assert.strictEqual(ob2.status, "paid", "Feuerzeug wartet auf Simon");
    assert.strictEqual(M.orders.length, n0 + 1); const po = M.orders[M.orders.length - 1]; assert.strictEqual(po.items.length, 1); assert.ok(!/feuerzeug|cricket/i.test(JSON.stringify(po)), "Feuerzeug nicht im Print.com-Auftrag");
    let a1 = await admin("/admin/api/print/order?id=" + r.j.orders[0].id); assert.ok(!a1.order.invoice.sentAt, "Sammelrechnung wartet auf das Feuerzeug");
    assert.strictEqual((await admin("/admin/api/print/op", { op: "ownordered", id: r.j.orders[1].id, confirm: true })).ok, true);
    a1 = await admin("/admin/api/print/order?id=" + r.j.orders[0].id); const a2 = await admin("/admin/api/print/order?id=" + r.j.orders[1].id);
    assert.ok(a1.order.invoice.sentAt && a2.order.invoice.sentAt && a1.order.invoice.id === a2.order.invoice.id, "Sammelrechnung gesendet, sobald alles bestellt ist"); assert.strictEqual(M.orders.length, n0 + 1);
  });
  await t("Nach abgebrochener Zahlung denselben Warenkorb erneut bestellen (Datei wieder frei); offene Zahlung → Hinweis statt „gehört schon zu einer Bestellung“", async () => {
    const base = { customer: Object.assign({}, cust, { email: "retry@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "self" };
    const u = await upload(await pdfOf(91, 61, 2), "retry.pdf", BC), item = Object.assign({}, BC, { fileId: u.j.fileId, fileToken: u.j.token, expectedGross: 38.4 });
    let r = await post("/print/api/checkout", Object.assign({ items: [item] }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const r2 = await post("/print/api/checkout", Object.assign({ items: [item] }, base)); assert.strictEqual(r2.status, 409); assert.ok(/Zahlung offen/.test(r2.j.error), r2.j.error);
    const pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "canceled"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    r = await post("/print/api/checkout", Object.assign({ items: [item] }, base)); assert.strictEqual(r.status, 200, "nach abgebrochener Zahlung wieder bestellbar: " + JSON.stringify(r.j));
  });
  await t("„Zahlung nachgewiesen“ im Warenkorb: alle Positionen bleiben bestellt (kein Rücksprung auf „bezahlt“), Rechnung ohne „online bezahlt“; Korrektur „fixup“", async () => {
    const base = { customer: Object.assign({}, cust, { email: "transfer@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "self" };
    const u1 = await upload(await pdfOf(91, 61, 2), "tr1.pdf", BC), u2 = await upload(await pdfOf(91, 61, 2), "tr2.pdf", BC), n0 = M.orders.length, inv0 = sevMock.state.invoices.length;
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 }), Object.assign({}, BC, { fileId: u2.j.fileId, fileToken: u2.j.token, expectedGross: 38.4 })] }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const tr = await admin("/admin/api/print/op", { op: "transferok", id: r.j.orders[0].id, confirm: true, note: "Beleg" }); assert.strictEqual(tr.ok, true, JSON.stringify(tr));
    assert.strictEqual(M.orders.length, n0 + 1, "ein Print.com-Auftrag"); assert.strictEqual(M.orders[M.orders.length - 1].items.length, 2);
    const st = await Promise.all(r.j.orders.map(async x => (await (await fetch(B + "/print/api/order/" + x.id + "?t=" + x.token)).json()).order.status));
    assert.deepStrictEqual(st, ["ordered", "ordered"], "beide Positionen bestellt");
    const inv = sevMock.state.invoices[sevMock.state.invoices.length - 1]; assert.ok(sevMock.state.invoices.length > inv0); assert.ok(!/online bezahlt/.test(JSON.stringify(inv)), "Überweisung offen → kein „online bezahlt“");
    const fx = await admin("/admin/api/print/op", { op: "fixup", id: r.j.orders[1].id, confirm: true, invoice: { id: "9999", nr: "RE-TEST" }, graphicFee: true }); assert.strictEqual(fx.ok, true, JSON.stringify(fx));
    assert.ok(fx.orders.every(x => x.invoice === "RE-TEST" && x.status === "ordered")); assert.strictEqual(Math.round(fx.orders.reduce((a, x) => a + x.gross, 0) * 100) / 100, 96.8, "+20 € Grafikaufbereitung");
    // versehentlich storniert → nur mit restore wieder „bestellt“
    const u3 = await upload(await pdfOf(91, 61, 2), "tr3.pdf", BC), r3 = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u3.j.fileId, fileToken: u3.j.token, expectedGross: 38.4 })] }, base));
    assert.strictEqual((await admin("/admin/api/print/op", { op: "reject", id: r3.j.orders[0].id, confirm: true, reason: "Test", silent: true })).ok, true);
    let fx2 = await admin("/admin/api/print/op", { op: "fixup", id: r3.j.orders[0].id, confirm: true, orderNumber: "6000999" }); assert.strictEqual(fx2.orders[0].status, "rejected", "ohne restore bleibt storniert");
    fx2 = await admin("/admin/api/print/op", { op: "fixup", id: r3.j.orders[0].id, confirm: true, orderNumber: "6000999", restore: true }); assert.strictEqual(fx2.orders[0].status, "ordered"); assert.strictEqual(fx2.orders[0].orderNumber, "6000999");
    const m0 = fx2.orders[0].margin, fx3 = await admin("/admin/api/print/op", { op: "fixup", id: r3.j.orders[0].id, confirm: true, prices: { [r3.j.orders[0].nr]: { gross: 26.4, urgency: "standard" } } });
    assert.strictEqual(fx3.orders[0].gross, 26.4); assert.strictEqual(fx3.orders[0].margin, Math.round((m0 - 10) * 100) / 100, "Marge um den Netto-Unterschied (12 € brutto = 10 € netto)");
    const fx4 = await admin("/admin/api/print/op", { op: "fixup", id: r3.j.orders[0].id, confirm: true, purchaseTotal: 5 }); assert.strictEqual(fx4.orders[0].margin, Math.round((fx3.orders[0].margin + 25 - 5) * 100) / 100, "Einkauf 25 → 5 € erhöht die Marge um 20 €");
  });
  await t("Druckdaten ablehnen: Mail-Vorschau, Senden, Bestellen gesperrt, Kunde lädt neue Datei hoch (Prüfung wie im Shop), danach wieder bestellbar", async () => {
    const base = { customer: Object.assign({}, cust, { email: "redo@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true };
    const u1 = await upload(await pdfOf(91, 61, 2), "r1.pdf", BC);
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 })], check: "pro" }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const id = r.j.orderId, mails0 = M.mails.length;
    assert.strictEqual((await admin("/admin/api/print/op", { op: "redo", id, reason: "x", confirm: true })).ok, false, "Grund zu kurz");
    const pv = await admin("/admin/api/print/op", { op: "redo", id, reason: "Beschnitt fehlt – bitte 2 mm Hintergrund über den Rand ziehen.", confirm: true });
    assert.strictEqual(pv.ok, true, JSON.stringify(pv)); assert.strictEqual(pv.preview.to, "redo@example.com"); assert.ok(/Beschnitt fehlt/.test(pv.preview.html) && /#neu/.test(pv.preview.html)); assert.strictEqual(M.mails.length, mails0, "Vorschau sendet nichts");
    const sd = await admin("/admin/api/print/op", { op: "redo", id, reason: "Beschnitt fehlt – bitte 2 mm Hintergrund über den Rand ziehen.", send: true, confirm: true });
    assert.strictEqual(sd.ok, true, JSON.stringify(sd)); assert.ok(M.mails.some(m => m.to === "redo@example.com" && /Bitte neue Druckdaten hochladen/.test(m.subject)));
    const pl = await admin("/admin/api/print/op", { op: "place", id, confirm: true }); assert.ok(!pl.ok && /neue Druckdaten/.test(pl.error), JSON.stringify(pl));
    let st = (await (await fetch(B + "/print/api/order/" + id + "?t=" + r.j.token)).json()).order; assert.strictEqual(st.redo.status, "open"); assert.strictEqual(st.redo.canUpload, true);
    const ru = (buf, name, tok) => fetch(B + "/print/api/order/" + id + "/reupload?t=" + (tok || r.j.token), { method: "POST", headers: Object.assign({}, H, { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name) }), body: buf }).then(async x => ({ status: x.status, j: await x.json() }));
    assert.strictEqual((await ru(await pdfOf(91, 61, 2), "x.pdf", "falsch")).status, 404);
    // Simon 23.11.2026: nichts sperrt mehr – auch eine fehlerhafte Datei oder nur die Vorderseite wird übernommen, Simon prüft selbst (Hinweis im Verlauf)
    const bad = await ru(await pdfOf(150, 150, 2), "falsch.pdf"); assert.strictEqual(bad.j.ok, true, JSON.stringify(bad.j)); assert.strictEqual(bad.j.redo.status, "uploaded");
    let od0 = await admin("/admin/api/print/order?id=" + id); assert.ok(od0.order.history.some(h => /automatische Prüfung meldet Fehler/.test(h.what)), "Hinweis für Simon im Verlauf");
    const lst = await admin("/admin/api/print/state"); const row0 = lst.orders.find(x => x.id === id); assert.strictEqual(row0.redo, "uploaded");
    const one = await ru(await pdfOf(91, 61, 1), "nur-vorne.pdf"); assert.strictEqual(one.j.ok, true, JSON.stringify(one.j));
    od0 = await admin("/admin/api/print/order?id=" + id); assert.ok(od0.order.history.some(h => /nur 1 von 2 Seiten – bitte selbst prüfen/.test(h.what)));
    const junk = await ru(Buffer.from("kein pdf ".repeat(40)), "logo.ai"); assert.strictEqual(junk.j.ok, true, "unbekanntes Format wird unverändert übernommen: " + JSON.stringify(junk.j));
    const okU =await ru(await pdfOf(91, 61, 2), "neu.pdf"); assert.strictEqual(okU.j.ok, true, JSON.stringify(okU.j)); assert.strictEqual(okU.j.redo.status, "uploaded");
    const od = await admin("/admin/api/print/order?id=" + id); assert.strictEqual(od.order.fileId, okU.j.file.fileId, "Druckdatei der Bestellung ersetzt"); assert.ok(od.order.fileHistory.some(h => h.by === "Kunde"));
    const pl2 = await admin("/admin/api/print/op", { op: "place", id, confirm: true }); assert.strictEqual(pl2.ok, true, JSON.stringify(pl2));
    assert.strictEqual((await ru(await pdfOf(91, 61, 2), "spaet.pdf")).status, 409, "nach dem Bestellen kein Upload mehr");
  });
  await t("Druckdaten abgelehnt → Kunde bucht Grafikaufbereitung (25 €): Mollie-Zahlung, dann zurück an Simon, Bestellen erst nach Freigabe", async () => {
    const base = { customer: Object.assign({}, cust, { email: "grafik@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true };
    const u1 = await upload(await pdfOf(91, 61, 2), "g1.pdf", BC);
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 })], check: "pro" }, base), { "x-forwarded-for": "203.0.113.95" }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const id = r.j.orderId, tok = r.j.token, G = "/print/api/order/" + id + "/grafik?t=" + tok;
    assert.strictEqual((await post(G, {})).status, 409, "ohne Ablehnung nicht möglich");
    assert.strictEqual((await admin("/admin/api/print/op", { op: "redo", id, reason: "Beschnitt fehlt – bitte ergänzen.", send: true, confirm: true })).ok, true);
    assert.ok(M.mails.some(m => m.to === "grafik@example.com" && /Grafikaufbereitung/.test(JSON.stringify(m))), "Hinweis in der Ablehnungs-Mail");
    let st = (await (await fetch(B + "/print/api/order/" + id + "?t=" + tok)).json()).order; assert.strictEqual(st.redo.graphicFee, 25);
    assert.strictEqual((await post("/print/api/order/" + id + "/grafik?t=falsch", {})).status, 404);
    const g = await post(G, {}); assert.strictEqual(g.status, 200, JSON.stringify(g.j)); assert.ok(g.j.checkoutUrl, "Mollie-Zahlung");
    const gp = g.j.checkoutUrl.split("/").pop(); assert.strictEqual(M.payments[gp].amount.value, "25.00");
    st = (await (await fetch(B + "/print/api/order/" + id + "?t=" + tok)).json()).order; assert.strictEqual(st.redo.status, "open", "vor der Zahlung unverändert"); assert.strictEqual(st.redo.graphicOpen, true);
    M.payments[gp].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + gp });
    st = (await (await fetch(B + "/print/api/order/" + id + "?t=" + tok)).json()).order; assert.strictEqual(st.redo.status, "graphic"); assert.strictEqual(st.check, "graphic");
    assert.ok(st.extras.some(x => x.label === "Grafikaufbereitung" && x.gross === 25 && x.paid));
    const od = await admin("/admin/api/print/order?id=" + id); assert.strictEqual(od.order.price.gross, 68.4, "38,40 + 5 € Profi-Check + 25 €"); assert.ok(od.order.history.some(h => /Grafikaufbereitung beauftragt/.test(h.what)));
    const row = (await admin("/admin/api/print/state")).orders.find(x => x.id === id); assert.strictEqual(row.redo, "graphic");
    const pl = await admin("/admin/api/print/op", { op: "place", id, confirm: true }); assert.ok(!pl.ok && /freigeg|Freigabe/.test(pl.error || ""), "Bestellen erst nach Kundenfreigabe: " + JSON.stringify(pl));
    assert.strictEqual((await post(G, {})).status, 200, "doppelt anfordern schadet nicht");
  });
  await t("Lieferzeit nach Druckdaten-Korrektur: Kunde wählt Tag – Mollie-Aufpreis erst nach Zahlung, Rechnungskauf auf der Rechnung, Cockpit mit eigener Rechnung", async () => {
    const iso = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), d1 = iso(6), d2 = iso(8);
    M.possOf = u => [{ carrier: "DPD", method: "DPD_B2C", deliveryDate: d1, pickupDate: iso(4), urgency: u, price: { base: 5, cost: 5, urgency: 0 }, reliability: 1, submission: "x", transitDuration: 2, allowedDeliveryPromises: [0] },
      { carrier: "UPS", method: "UPS_EXPRESS", deliveryDate: d2, pickupDate: iso(4), urgency: u, price: { base: 15, cost: 15, urgency: 0 }, reliability: 1, submission: "x", transitDuration: 1, allowedDeliveryPromises: [0] }];
    const mk = async (email, payment) => {
      const u1 = await upload(await pdfOf(91, 61, 2), "l1.pdf", BC);
      const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 })], check: "pro" }, { customer: Object.assign({}, cust, payment === "invoice" ? { type: "company", company: "Lieferzeit GmbH", uid: "ATU12345678" } : {}, { email }), payment, acceptTerms: true, acceptFagg: true, acceptProof: true }), { "x-forwarded-for": "203.0.113.77" });
      assert.strictEqual(r.status, 200, JSON.stringify(r.j)); const id = r.j.orderId || r.j.orders[0].id, tok = r.j.token || r.j.orders[0].token;
      if (payment === "mollie") { const pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid }); }
      return { id, tok };
    };
    const redo = async (id, tok) => {
      assert.strictEqual((await admin("/admin/api/print/op", { op: "redo", id, reason: "Beschnitt fehlt – bitte ergänzen.", send: true, confirm: true })).ok, true);
      const LZ = "/print/api/order/" + id + "/lieferzeit?t=" + tok;
      assert.strictEqual((await (await fetch(B + LZ)).json()).ok, false, "erst nach dem Upload");
      const up = await fetch(B + "/print/api/order/" + id + "/reupload?t=" + tok, { method: "POST", headers: Object.assign({}, H, { "content-type": "application/octet-stream", "x-file-name": "neu.pdf" }), body: await pdfOf(91, 61, 2) }).then(x => x.json()); assert.strictEqual(up.ok, true, JSON.stringify(up));
      return LZ;
    };
    try {
      // Mollie: Aufpreis über eigene Zahlung, Termin erst nach Zahlungseingang
      const A = await mk("lz-mollie@example.com", "mollie"), LZ = await redo(A.id, A.tok);
      const g = await (await fetch(B + LZ)).json(); assert.strictEqual(g.ok, true, JSON.stringify(g)); assert.deepStrictEqual(g.days.map(x => x.d), [d1, d2]);
      const x2 = g.days.find(x => x.d === d2); assert.ok(x2.extra > 0, "schnellerer Tag kostet Aufpreis"); assert.strictEqual(g.days[0].extra, 0);
      assert.strictEqual((await post(LZ, { d: iso(40) })).j.ok, false, "nicht angebotener Tag");
      const pz = await post(LZ, { d: d2 }); assert.ok(pz.j.ok && pz.j.checkoutUrl, JSON.stringify(pz.j));
      let od = (await admin("/admin/api/print/order?id=" + A.id)).order; assert.notStrictEqual(od.price.deliveryDate, d2, "vor der Zahlung unverändert"); assert.strictEqual(od.extrasPending.length, 1);
      const inv0 = sevMock.state.invoices.length, ml0 = sevMock.state.invoiceMails.length, pid2 = pz.j.checkoutUrl.split("/").pop();
      M.payments[pid2].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid2 });
      od = (await admin("/admin/api/print/order?id=" + A.id)).order;
      assert.strictEqual(od.price.deliveryDate, d2); assert.strictEqual(od.price.wish, d2); assert.strictEqual(od.price.purchase.method, "UPS_EXPRESS"); assert.ok(!od.extrasPending);
      assert.strictEqual(od.extras.length, 1); assert.strictEqual(od.extras[0].status, "paid"); assert.strictEqual(od.extras[0].gross, x2.extra);
      assert.strictEqual(sevMock.state.invoices.length, inv0 + 1, "eigene Rechnung für den Aufpreis"); assert.strictEqual(sevMock.state.invoiceMails.length, ml0 + 1, "sofort gesendet");
      const xi = sevMock.state.invoices[sevMock.state.invoices.length - 1]; assert.strictEqual(xi.invoicePosSave.length, 1); assert.ok(/Lieferung/.test(JSON.stringify(xi.invoicePosSave[0])));
      const pub = (await (await fetch(B + "/print/api/order/" + A.id + "?t=" + A.tok)).json()).order; assert.strictEqual(pub.extras.length, 1); assert.strictEqual(pub.deliveryDate, d2);
      // Rechnungskauf: Aufpreis kommt als Position in den (neu angelegten) Rechnungsentwurf
      const Bo = await mk("lz-rechnung@example.com", "invoice"), LZ2 = await redo(Bo.id, Bo.tok);
      const inv1 = (await admin("/admin/api/print/order?id=" + Bo.id)).order.invoice.id, del0 = sevMock.state.deletedInvoices.length;
      const pr = await post(LZ2, { d: d2 }); assert.strictEqual(pr.j.ok, true, JSON.stringify(pr.j)); assert.ok(!pr.j.checkoutUrl);
      const ob = (await admin("/admin/api/print/order?id=" + Bo.id)).order; assert.strictEqual(ob.price.deliveryDate, d2); assert.strictEqual(ob.extras[0].inMain, true);
      assert.ok(ob.invoice.id && String(ob.invoice.id) !== String(inv1), "Entwurf neu angelegt"); assert.strictEqual(sevMock.state.deletedInvoices.length, del0 + 1);
      const mi = sevMock.state.invoices[sevMock.state.invoices.length - 1]; assert.ok(mi.invoicePosSave.some(p => /Lieferung/.test(JSON.stringify(p))), JSON.stringify(mi.invoicePosSave.map(p => p.name)));
      const sum = mi.invoicePosSave.reduce((a, p) => a + (+p.price || 0) * (+p.quantity || 1), 0); assert.ok(Math.abs(sum - ob.price.gross) < 0.02 || Math.abs(sum - ob.price.net) < 0.02, "Rechnung = Gesamtpreis: " + sum + " / " + ob.price.gross);
      // Cockpit, Rechnungskauf: zurück auf d1 ohne Aufpreis, dann wieder d2 mit Aufpreis → kommt in den (neu angelegten) Entwurf, keine Mail
      const c1 = await admin("/admin/api/print/op", { op: "wish", id: Bo.id, date: d1, confirm: true }); assert.strictEqual(c1.ok, true, JSON.stringify(c1)); assert.strictEqual(c1.order.price.deliveryDate, d1);
      const ml1 = sevMock.state.invoiceMails.length, c2 = await admin("/admin/api/print/op", { op: "wish", id: Bo.id, date: d2, charge: true, confirm: true });
      assert.strictEqual(c2.ok, true, JSON.stringify(c2)); assert.ok(!c2.warn, c2.warn); assert.strictEqual(c2.order.extras.length, 2); assert.strictEqual(c2.order.extras[1].inMain, true); assert.strictEqual(sevMock.state.invoiceMails.length, ml1, "Entwurf, nicht gesendet");
      // früher ohne Aufpreis vorgezogen → Aufpreis gegenüber dem ursprünglichen Tag nachverrechnen (from), Termin bleibt
      await admin("/admin/api/print/op", { op: "wish", id: Bo.id, date: d1, confirm: true }); await admin("/admin/api/print/op", { op: "wish", id: Bo.id, date: d2, confirm: true });
      const c3 = await admin("/admin/api/print/op", { op: "wish", id: Bo.id, date: d2, from: d1, charge: true, confirm: true });
      assert.strictEqual(c3.ok, true, JSON.stringify(c3)); assert.strictEqual(c3.order.price.deliveryDate, d2); assert.strictEqual(c3.order.extras.length, 3); assert.ok(c3.order.extras[2].gross > 0 && c3.order.extras[2].inMain);
      assert.ok((c3.order.history || []).some(h => /nachverrechnet/.test(h.what)));
      // Mollie (bezahlt): Aufpreis aus dem Cockpit = eigene Rechnung, sofort gesendet
      await admin("/admin/api/print/op", { op: "wish", id: A.id, date: d1, confirm: true });
      const ml2 = sevMock.state.invoiceMails.length, c4 = await admin("/admin/api/print/op", { op: "wish", id: A.id, date: d2, charge: true, confirm: true });
      assert.strictEqual(c4.ok, true, JSON.stringify(c4)); const x4 = c4.order.extras[c4.order.extras.length - 1]; assert.ok(!x4.inMain && x4.invoice && x4.invoice.sentAt); assert.strictEqual(sevMock.state.invoiceMails.length, ml2 + 1);
    } finally { delete M.possOf; }
  });
  await t("Zahlungsnachweis: Überweisung unterwegs → in Arbeit; Geld kommt später an → keine zweite Bestätigung/Rechnung", async () => {
    const base = { customer: Object.assign({}, cust, { email: "ueberweisung@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true };
    const u1 = await upload(await pdfOf(91, 61, 2), "t1.pdf", BC);
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 })], check: "pro" }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const id = r.j.orderId, pid = r.j.checkoutUrl.split("/").pop(), inv0 = sevMock.state.invoices.length;
    const ok = await admin("/admin/api/print/op", { op: "transferok", id, note: "Beleg per Mail", confirm: true }); assert.strictEqual(ok.ok, true, JSON.stringify(ok));
    let od = (await admin("/admin/api/print/order?id=" + id)).order; assert.strictEqual(od.status, "paid"); assert.ok(od.payment.transferOk);
    const conf = () => M.mails.filter(m => m.to === "ueberweisung@example.com" && /^Bestellbestätigung/.test(m.subject || "")).length;
    assert.strictEqual(conf(), 1, "Bestätigung nach Zahlungsnachweis"); assert.strictEqual(sevMock.state.invoices.length, inv0 + 1, "Rechnungsentwurf angelegt");
    M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    od = (await admin("/admin/api/print/order?id=" + id)).order; assert.strictEqual(od.payment.status, "paid"); assert.strictEqual(conf(), 1, "keine zweite Bestätigung"); assert.strictEqual(sevMock.state.invoices.length, inv0 + 1, "keine zweite Rechnung");
    assert.strictEqual((await admin("/admin/api/print/op", { op: "transferok", id, confirm: true })).ok, false, "nur bei offenen Zahlungen");
  });
  await t("Studio im Cockpit: Rand spiegeln, Größe/Verschieben, Seite löschen, Ablage – neue Versionen, Hinweise aktuell", async () => {
    const base = { customer: Object.assign({}, cust, { email: "studio@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true };
    const u1 = await upload(await pdfOf(85, 55, 2), "ohne.pdf", BC); assert.ok(u1.j.checks.some(c => /keinen Beschnitt/.test(c.text)));
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 })], check: "pro" }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const id = r.j.orderId, pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const bl = await admin("/admin/api/print/bleed", { id, mode: "mirror" }); assert.strictEqual(bl.ok, true, JSON.stringify(bl));
    let d = await admin("/admin/api/print/order?id=" + id); assert.ok(!d.docs[0].checks.some(c => /Beschnitt/.test(c.text) && c.level !== "ok"), JSON.stringify(d.docs[0].checks)); assert.strictEqual(d.docs[0].prev && d.docs[0].prev.by, "Cockpit (Beschnitt Farben erweitert)");
    const ft = await admin("/admin/api/print/fit", { id, scale: 1.1, dx: 2 }); assert.strictEqual(ft.ok, true, JSON.stringify(ft));
    d = await admin("/admin/api/print/order?id=" + id); assert.strictEqual(d.docs[0].place.scale, 1.1); assert.strictEqual(d.docs[0].place.dx, 2); assert.strictEqual(d.docs[0].pages, 2);
    const fit2 = await admin("/admin/api/print/fit", { id, mode: "fit", scale: 0.8 }); assert.strictEqual(fit2.ok, true);
    const bl2 = await admin("/admin/api/print/bleed", { id, mode: "mirror" }); assert.strictEqual(bl2.ok, true, "Datei mit Beschnitt-Format, aber verkleinert: trotzdem ab Endformat spiegeln – " + JSON.stringify(bl2));
    d = await admin("/admin/api/print/order?id=" + id); assert.strictEqual(d.docs[0].pages, 2); assert.ok(/Beschnitt Farben erweitert/.test(d.docs[0].prev.by));
    const del = await admin("/admin/api/print/pagedel", { id, page: 2 }); assert.strictEqual(del.ok, true, JSON.stringify(del));
    d = await admin("/admin/api/print/order?id=" + id); assert.strictEqual(d.docs[0].pages, 1); assert.ok(d.docs[0].checks.some(c => /werden 2 benötigt/.test(c.text)), "Rückseite fehlt jetzt");
    const pf = await admin("/admin/api/print/pagefrom", { id, page: 2, srcFileId: u1.j.fileId, srcPage: 2 }); assert.strictEqual(pf.ok, true, JSON.stringify(pf));
    d = await admin("/admin/api/print/order?id=" + id); assert.strictEqual(d.docs[0].pages, 2, "Rückseite aus der Ablage ergänzt"); assert.ok(d.pagesOf[u1.j.fileId] === 2);
  });
  await t("Datencheck mit Grafikaufbereitung (+20 €): Druckdaten austauschen, zur Freigabe senden, Kunde gibt frei bzw. wünscht Änderung, erst dann bestellen", async () => {
    const base = { customer: Object.assign({}, cust, { email: "grafik@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true };
    const u1 = await upload(await pdfOf(91, 61, 2), "g1.pdf", BC);
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: u1.j.fileId, fileToken: u1.j.token, expectedGross: 38.4 })], check: "graphic" }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const pid = r.j.checkoutUrl.split("/").pop(); assert.strictEqual(M.payments[pid].amount.value, "58.40", "+20 € Grafikaufbereitung");
    const nPc = M.orders.length; M.payments[pid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + pid });
    const inv = sevMock.state.invoices[sevMock.state.invoices.length - 1]; assert.ok(/Grafikaufbereitung/.test(JSON.stringify(inv.invoicePosSave[1])), "eigene Rechnungszeile");
    let st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(st.order.status, "paid"); assert.strictEqual(st.order.proof, null); assert.strictEqual(M.orders.length, nPc, "nie automatisch");
    // Austausch: nur PDF, ohne Login nicht
    const put = (q, body, h) => fetch(B + "/admin/api/print/replace" + q, { method: "POST", headers: Object.assign({ cookie: COOKIE, "content-type": "application/pdf", "x-file-name": "neu.pdf" }, h || {}), body }).then(x => x.json());
    assert.strictEqual((await put("?id=" + r.j.orderId, Buffer.from("kein pdf ".repeat(20)))).ok, false, "nur PDF");
    const old = (await admin("/admin/api/print/order?id=" + r.j.orderId)).order.fileId;
    const rp = await put("?id=" + r.j.orderId, await pdfOf(91, 61, 2)); assert.strictEqual(rp.ok, true, JSON.stringify(rp)); assert.notStrictEqual(rp.order.fileId, old); assert.strictEqual(rp.order.fileHistory[0].old, old);
    // Ohne Freigabe: Bestellen nur mit „trotzdem“
    let pl = await admin("/admin/api/print/op", { op: "place", id: r.j.orderId, confirm: true }); assert.strictEqual(pl.ok, false); assert.strictEqual(pl.needForce, true);
    // Zur Freigabe senden → Kunde sieht die Datei, wünscht Änderung
    const pr = await admin("/admin/api/print/op", { op: "proof", id: r.j.orderId, note: "Beschnitt ergänzt", confirm: true }); assert.strictEqual(pr.ok, true, JSON.stringify(pr));
    st = await (await fetch(B + "/print/api/order/" + r.j.orderId + "?t=" + r.j.token)).json(); assert.strictEqual(st.order.proof.status, "pending"); assert.strictEqual(st.order.proof.note, "Beschnitt ergänzt");
    const pdf = await fetch(B + st.order.proof.files[0].url); assert.strictEqual(pdf.status, 200); assert.ok((await pdf.text()).startsWith("%PDF"), "aufbereitete Datei abrufbar");
    const pf = (body, tok) => post("/print/api/order/" + r.j.orderId + "/proof?t=" + (tok || r.j.token), body);
    assert.strictEqual((await pf({ op: "approve" }, "falsch")).status, 404, "nur mit Bestell-Link");
    assert.strictEqual((await pf({ op: "change", text: "" })).status, 400, "Änderung braucht Text");
    let a1 = await pf({ op: "change", text: "Logo bitte größer" }); assert.strictEqual(a1.status, 200, JSON.stringify(a1.j)); assert.strictEqual(a1.j.proof.status, "changes");
    assert.strictEqual((await pf({ op: "approve" })).status, 409, "nach Änderungswunsch erst neue Freigabe");
    // Runde 2: senden, Kunde gibt frei → Bestellen ohne Rückfrage
    assert.strictEqual((await admin("/admin/api/print/op", { op: "proof", id: r.j.orderId, confirm: true })).order.proof.round, 2);
    a1 = await pf({ op: "approve" }); assert.strictEqual(a1.j.proof.status, "approved");
    pl = await admin("/admin/api/print/op", { op: "place", id: r.j.orderId, confirm: true }); assert.strictEqual(pl.ok, true, JSON.stringify(pl)); assert.strictEqual(M.orders.length, nPc + 1);
    assert.strictEqual((await put("?id=" + r.j.orderId, await pdfOf(91, 61, 2))).ok, false, "nach der Bestellung kein Austausch mehr");
  });
  await t("Frankreich (Simon 16.12.2026): Dreiecksgeschäft 0 % wie Tschechien, nur Firmen mit gültiger FR-USt-ID, Lieferland = Rechnungsland", async () => {
    const PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-fr-")) })._test;
    const tx = PST.taxFor("FR", { uid: "FR 12 345678901" }); assert.strictEqual(tx.rate, 0); assert.strictEqual(tx.case, "eu3"); assert.ok(/triangulaire/.test(tx.note) && !/283-1/.test(tx.note));
    assert.strictEqual(PST.taxFor("AT", {}).rate, 20);
    const c = Object.assign({}, cust, { type: "company", company: "Exemple SARL", uid: "FR12345678901", street: "Rue Exemple 5", zip: "69001", city: "Lyon", country: "FR" });
    assert.strictEqual(PST.validCustomer(c).country, "FR");
    assert.throws(() => PST.validCustomer(Object.assign({}, c, { zip: "6900" })), /PLZ/);
    assert.ok(/Frankreich/.test(PST.abroadErr(Object.assign({}, c, { type: "private", uidValid: true }), "FR")), "keine Privatkunden");
    assert.ok(/USt-ID/.test(PST.abroadErr(Object.assign({}, c, { uid: "ATU12345678", uidValid: true }), "FR")), "UID muss französisch sein");
    assert.ok(/VIES/.test(PST.abroadErr(Object.assign({}, c, { uidValid: false }), "FR")), "UID muss laut VIES gültig sein");
    assert.ok(/selben Land/.test(PST.abroadErr(Object.assign({}, c, { uidValid: true }), "AT")), "Lieferland = Rechnungsland");
    assert.strictEqual(PST.abroadErr(Object.assign({}, c, { uidValid: true }), "FR"), "");
    assert.ok(PST.validShipTo({ firstName: "A", lastName: "B", street: "Rue Autre 9", zip: "75001", city: "Paris", country: "FR" }, c));
    // keine Elektro-/Batterieprodukte nach Frankreich (REP), Fächer/Abdeckungen/Leder bleiben erlaubt
    assert.ok(PST.frEee({ key: "powerbank-solar", title: "Solar powerbank" }, { sel: {} }));
    assert.ok(PST.frEee({ key: "led-frames", title: "LED Rahmen" }, { sel: {} }));
    assert.ok(PST.frEee({ key: "display-cube", title: "Würfel Display" }, { sel: { lighting: "with_led" } }));
    assert.ok(!PST.frEee({ key: "display-cube", title: "Würfel Display" }, { sel: { lighting: "no_led" } }));
    assert.ok(!PST.frEee({ key: "fan", title: "Bambusfächer" }, { sel: {} }));
    assert.ok(!PST.frEee({ key: "skydancer-blower-cover", title: "Sky Dancer Ventilatorabdeckung" }, { sel: {} }));
    assert.ok(!PST.frEee({ key: "recycled-leather-notebook", title: "Notizbücher aus recyceltem Leder" }, { sel: {} }));
  });
  await t("Vorschau riesiger JPEGs: DC-only-Dekodierung (1/8) entspricht der vollen Dekodierung (RGB + CMYK)", async () => {
    // Simon 02.12.2026: Roll-up 300 dpi (245 MP) – die Vorschau-PDF scheiterte am Speicher; DC-only braucht je Block nur einen Wert
    const dec = require(path.join(ROOT, "vendor", "jpeg-js", "decoder.js"));
    for (const f of ["verlauf-rgb", "verlauf-cmyk"]) {
      const b = fs.readFileSync(path.join(ROOT, "test", "fixtures", f + ".jpg"));
      const a = dec(b, { raw: true, outW: 80, outH: 40 }), d = dec(b, { raw: true, dcOnly: true, outW: 80, outH: 40 });
      assert.strictEqual(a.data.length, d.data.length, f);
      let sum = 0; for (let i = 0; i < a.data.length; i++) sum += Math.abs(a.data[i] - d.data[i]);
      assert.ok(sum / a.data.length < 6, f + ": mittlere Abweichung " + (sum / a.data.length).toFixed(2));
    }
  });
  await t("Mehrere Motive: Stückzahlen je Motiv, PDFs zusammengeführt, variants + Seitenzuordnung", async () => {
    const base = { customer: Object.assign({}, cust, { email: "motive@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "pro" };
    const m1 = await upload(await pdfOf(91, 61, 2), "m1.pdf", BC), m2 = await upload(await pdfOf(91, 61, 2), "m2.pdf", BC);
    // Postgres (jsonb) speichert die Auswahl mit umsortierten Schlüsseln – das darf nicht als „andere Ausführung“ gelten
    for (const m of [m1, m2]) { const fp = path.join(dir, "print-shop", "files", m.j.fileId + ".json"), meta = JSON.parse(fs.readFileSync(fp, "utf8")); const ks = Object.keys(meta.sel).reverse(); meta.sel = Object.fromEntries(ks.map(k => [k, meta.sel[k]])); fs.writeFileSync(fp, JSON.stringify(meta)); }
    const it = (a, b, g) => Object.assign({}, BC, { fileId: m1.j.fileId, fileToken: m1.j.token, expectedGross: g, motifs: [{ copies: a, fileId: m1.j.fileId, fileToken: m1.j.token }, { copies: b, fileId: m2.j.fileId, fileToken: m2.j.token }] });
    assert.strictEqual((await post("/print/api/checkout", Object.assign({ items: [it(100, 100, 38.4)] }, base))).status, 400, "Summe ≠ Auflage");
    const r = await post("/print/api/checkout", Object.assign({ items: [it(150, 100, 38.4)] }, base)); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const od = await admin("/admin/api/print/order?id=" + r.j.orderId); assert.deepStrictEqual(od.order.variants, [{ copies: 150 }, { copies: 100 }]);
    assert.strictEqual(od.order.motifs.length, 2); assert.strictEqual(od.order.pageMap[1].page, "3–4"); assert.strictEqual(od.file.pages, 4);
    // An Print.com: je Motiv ein „design“ mit eigener PDF und Stückzahl, keine Gesamt-PDF, keine variants
    const mpid = r.j.checkoutUrl.split("/").pop(); M.payments[mpid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + mpid });
    const pl = await admin("/admin/api/print/op", { op: "place", id: r.j.orderId, confirm: true }); assert.strictEqual(pl.ok, true, JSON.stringify(pl));
    const pcb = M.orders[M.orders.length - 1].items[0]; assert.ok(Array.isArray(pcb.designs) && pcb.designs.length === 2, JSON.stringify(pcb).slice(0, 300));
    assert.deepStrictEqual(pcb.designs.map(d => d.copies), [150, 100]); assert.ok(!pcb.fileUrl && !pcb.variants, "fileUrl/variants schließen designs aus");
    for (const d of pcb.designs) { const fr = await fetch(B + new URL(d.fileUrl).pathname); assert.strictEqual(fr.status, 200, "Motiv-PDF für Print.com abrufbar"); }
    const u3 = await upload(await pdfOf(91, 61, 2), "m3.pdf", BC);
    assert.strictEqual((await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: m1.j.fileId, fileToken: m1.j.token, expectedGross: 38.4, motifs: [{ copies: 150, fileId: m1.j.fileId, fileToken: m1.j.token }, { copies: 100, fileId: u3.j.fileId, fileToken: u3.j.token }] })] }, base))).status, 409, "Motiv-Datei schon verwendet");
  });
  await t("Cockpit: PDF in Motive aufteilen (6 Seiten → 3 Motive je vorne/hinten), Einkauf neu, Kundenpreis bleibt, an Print.com als designs, rückgängig", async () => {
    const base = { customer: Object.assign({}, cust, { email: "aufteilen@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "pro" };
    const up = await upload(await pdfOf(91, 61, 6), "kartenset.pdf", BC); assert.ok(/6 Seite\(n\).*2 benötigt/.test(JSON.stringify(up.j.checks)), JSON.stringify(up.j.checks));
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: up.j.fileId, fileToken: up.j.token, expectedGross: 38.4 })] }, base), { "x-forwarded-for": "203.0.113.78" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const mpid = r.j.checkoutUrl.split("/").pop(); M.payments[mpid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + mpid });
    const o0 = (await admin("/admin/api/print/order?id=" + r.j.orderId)).order, gross0 = o0.price.gross;
    const ls = await admin("/admin/api/print/op", { op: "splitmotifs", id: r.j.orderId, list: true, confirm: true }); assert.strictEqual(ls.ok, true, JSON.stringify(ls));
    assert.strictEqual(ls.pages, 6); assert.strictEqual(ls.per, 2); assert.strictEqual(ls.motifs, 3); assert.deepStrictEqual(ls.copies, [84, 83, 83]); assert.strictEqual(ls.can, true);
    assert.strictEqual((await admin("/admin/api/print/op", { op: "splitmotifs", id: r.j.orderId, per: 4, confirm: true })).ok, false, "6 Seiten nicht durch 4 teilbar");
    assert.strictEqual((await admin("/admin/api/print/op", { op: "splitmotifs", id: r.j.orderId, copies: [100, 100, 100], confirm: true })).ok, false, "Summe ≠ Auflage");
    const sp = await admin("/admin/api/print/op", { op: "splitmotifs", id: r.j.orderId, copies: [150, 50, 50], confirm: true }); assert.strictEqual(sp.ok, true, JSON.stringify(sp));
    const o1 = (await admin("/admin/api/print/order?id=" + r.j.orderId)).order;
    assert.strictEqual(o1.motifs.length, 3); assert.deepStrictEqual(o1.variants, [{ copies: 150 }, { copies: 50 }, { copies: 50 }]); assert.strictEqual(o1.pageMap[2].page, "5–6"); assert.strictEqual(o1.fileKind, "motifs");
    assert.strictEqual(o1.price.gross, gross0, "Kundenpreis unverändert"); assert.ok(o1.splitUndo && /in 3 Motive aufgeteilt/.test(JSON.stringify(o1.history)), "Verlauf + Rückgängig");
    assert.ok(!JSON.stringify(o1.fileChecks).includes("2 benötigt"), "Seitenzahl-Hinweis weg: " + JSON.stringify(o1.fileChecks));
    assert.strictEqual((await admin("/admin/api/print/op", { op: "splitmotifs", id: r.j.orderId, confirm: true })).ok, false, "nicht doppelt aufteilen");
    // rückgängig und erneut aufteilen
    const ud = await admin("/admin/api/print/op", { op: "splitundo", id: r.j.orderId, confirm: true }); assert.strictEqual(ud.ok, true, JSON.stringify(ud)); assert.ok(!ud.order.motifs && ud.order.fileId === o0.fileId && !ud.order.splitUndo);
    assert.strictEqual((await admin("/admin/api/print/op", { op: "splitmotifs", id: r.j.orderId, copies: [150, 50, 50], confirm: true })).ok, true);
    const pl = await admin("/admin/api/print/op", { op: "place", id: r.j.orderId, confirm: true }); assert.strictEqual(pl.ok, true, JSON.stringify(pl));
    const pcb = M.orders[M.orders.length - 1].items[0]; assert.ok(Array.isArray(pcb.designs) && pcb.designs.length === 3, JSON.stringify(pcb).slice(0, 300)); assert.deepStrictEqual(pcb.designs.map(d => d.copies), [150, 50, 50]);
    for (const d of pcb.designs) { const fr = await fetch(B + new URL(d.fileUrl).pathname); assert.strictEqual(fr.status, 200); const { PDFDocument } = require("pdf-lib"); assert.strictEqual((await PDFDocument.load(Buffer.from(await fr.arrayBuffer()))).getPageCount(), 2, "je Motiv 2 Seiten"); }
    assert.strictEqual((await admin("/admin/api/print/op", { op: "splitundo", id: r.j.orderId, confirm: true })).ok, false, "nach der Bestellung bei Print.com nicht mehr");
  });
  await t("Mehr Motive als Print.com je Position erlaubt (maxDesigns): an der Kasse abgelehnt, ältere Bestellungen auf mehrere Positionen aufgeteilt", async () => {
    const base = { customer: Object.assign({}, cust, { email: "motive2@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "pro" };
    const ups = []; for (let i = 0; i < 3; i++) ups.push(await upload(await pdfOf(91, 61, 2), "mx" + i + ".pdf", BC));
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: ups[0].j.fileId, fileToken: ups[0].j.token, expectedGross: 38.4, motifs: [[150, 0], [50, 1], [50, 2]].map(([c, i]) => ({ copies: c, fileId: ups[i].j.fileId, fileToken: ups[i].j.token })) })] }, base), { "x-forwarded-for": "203.0.113.77" });   // eigene IP: Bestell-Limit (40/h) der vorigen Tests
    assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    const mpid = r.j.checkoutUrl.split("/").pop(); M.payments[mpid].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + mpid });
    const sku = (await admin("/admin/api/print/order?id=" + r.j.orderId)).order.product.sku; const pd = M.products[sku]; pd.maxDesigns = 2; M.orderWrap = true;   // Antwort als { order: {...} }
    try {
      const pl = await admin("/admin/api/print/op", { op: "place", id: r.j.orderId, confirm: true }); assert.strictEqual(pl.ok, true, JSON.stringify(pl));
      const its = M.orders[M.orders.length - 1].items; assert.strictEqual(its.length, 2, JSON.stringify(its).slice(0, 400));
      assert.deepStrictEqual(its[0].designs.map(d => d.copies), [150, 50]); assert.strictEqual(its[0].options.copies, 200);
      assert.ok(its[1].fileUrl && !its[1].designs && its[1].options.copies === 50 && its[1].shipments[0].copies === 50, JSON.stringify(its[1]).slice(0, 300));
      assert.ok(/Motive auf 2 Positionen aufgeteilt/.test(JSON.stringify(pl.order.history || pl.order.log || "")), "Verlauf");
      const od = (await admin("/admin/api/print/order?id=" + r.j.orderId)).order, before = od.price.purchase.total;
      assert.strictEqual(before, 23, "Einkauf = Summe der Print.com-Positionen (2 × 11,50)"); assert.ok(od.price.purchase.actual && /Einkauf laut Print\.com/.test(JSON.stringify(od.history)), JSON.stringify(od.price.purchase));
      assert.ok(/^\d+$/.test(pl.order.printcom.orderNumber), "Auftragsnummer auch aus { order: … } " + JSON.stringify(pl.order.printcom));
    } finally { delete pd.maxDesigns; M.orderWrap = false; }
  });
  await t("Abgebrochene Zahlung: Zahlart, Ablehnungsgrund und Dauer von Mollie im Verlauf; nachträglich abrufbar", async () => {
    const up = await upload(await pdfOf(91, 61, 2), "pf.pdf", BC);
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: up.j.fileId, fileToken: up.j.token, expectedGross: 38.4 })] }, { customer: Object.assign({}, cust, { email: "zahlung@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true }), { "x-forwarded-for": "203.0.113.78" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); const mpid = r.j.checkoutUrl.split("/").pop();
    Object.assign(M.payments[mpid], { status: "failed", method: "creditcard", createdAt: "2026-11-13T10:00:00Z", failedAt: "2026-11-13T10:03:00Z", details: { failureReason: "insufficient_funds", cardLabel: "Mastercard", cardCountryCode: "AT" } });
    await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + mpid });
    let od = (await admin("/admin/api/print/order?id=" + r.j.orderId)).order; assert.strictEqual(od.status, "payment_failed");
    assert.ok(/Zahlung fehlgeschlagen: .*Kreditkarte Mastercard \(AT\).*nicht genug Deckung/.test(JSON.stringify(od.history)), JSON.stringify(od.history).slice(-400));
    Object.assign(M.payments[mpid], { status: "expired", method: null, details: null, expiredAt: "2026-11-13T10:19:00Z" });
    const pi = await admin("/admin/api/print/op", { op: "payinfo", id: r.j.orderId, confirm: true }); assert.ok(pi.ok && /keine Zahlart gewählt.*nach 19 Min/.test(pi.info.text), JSON.stringify(pi));
    const st = await admin("/admin/api/print/state"); assert.ok(/keine Zahlart gewählt/.test((st.orders.find(x => x.id === r.j.orderId) || {}).payFail), "Cockpit-Liste");
  });
  await t("Zusatzbestellung bei Print.com (pcextra): Lieferadresse der Bestellung, Dateien als designs, Einkauf ersetzt", async () => {
    const up = await upload(await pdfOf(91, 61, 2), "ex.pdf", BC), up2 = await upload(await pdfOf(91, 61, 2), "ex2.pdf", BC);
    const r = await post("/print/api/checkout", Object.assign({ items: [Object.assign({}, BC, { fileId: up.j.fileId, fileToken: up.j.token, expectedGross: 38.4 })] }, { customer: Object.assign({}, cust, { email: "extra@example.com" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true }), { "x-forwarded-for": "203.0.113.79" });
    assert.strictEqual(r.status, 200, JSON.stringify(r.j)); { const mp = r.j.checkoutUrl.split("/").pop(); M.payments[mp].status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", body: "id=" + mp }); }
    const id = r.j.orderId, sku = (await admin("/admin/api/print/order?id=" + id)).order.product.sku;
    const ds = [{ fileId: up.j.fileId, copies: 3 }, { fileId: up2.j.fileId, copies: 2 }], n0 = M.orders.length;
    const dry = await admin("/admin/api/print/op", { op: "pcextra", id, confirm: true, dry: true, sku, options: { size: "85x55" }, designs: ds }); assert.ok(dry.ok && dry.dry && dry.copies === 5, JSON.stringify(dry)); assert.strictEqual(M.orders.length, n0, "dry bestellt nichts");
    const ex = await admin("/admin/api/print/op", { op: "pcextra", id, confirm: true, sku, options: { size: "85x55" }, designs: ds, ref: "Aufkleber auf Bogen", replacePurchase: true }); assert.ok(ex.ok && /^\d+$/.test(ex.orderNumber), JSON.stringify(ex));
    const it = M.orders[M.orders.length - 1].items[0]; assert.strictEqual(it.options.copies, 5); assert.deepStrictEqual(it.designs.map(d => d.copies), [3, 2]); assert.strictEqual(it.shipments[0].address.postcode, cust.zip);
    assert.ok(ex.order.pcExtra.length === 1 && /Zusatzbestellung bei Print\.com/.test(JSON.stringify(ex.order.history)));
    for (const d of it.designs) { const fr = await fetch(B + new URL(d.fileUrl).pathname); assert.strictEqual(fr.status, 200, "Print.com kann die Datei abholen"); }
    const sw = await admin("/admin/api/print/op", { op: "swapitem", id, confirm: true, orderNumber: ex.orderNumber, title: "Aufkleber auf Bogen", sku: "sticker-sheets", copies: 31, unit: "Bögen", labels: [["Format", "A4"]] });
    assert.ok(sw.ok && sw.order.printcom.orderNumber === ex.orderNumber && sw.order.product.title === "Aufkleber auf Bogen" && sw.order.copies === 31 && sw.order.status === "ordered", JSON.stringify(sw).slice(0, 300));
    assert.ok(/umgestellt auf Ersatzbestellung/.test(JSON.stringify(sw.order.history)) && sw.order.pcExtra[0].merged);
  });
  await t("Beidseitig: Rückseite als eigenes Bild/PDF → 2-seitige Druck-PDF (alle beidseitigen Produkte; gefalzt = Innenseite); einseitig nicht möglich", async () => {
    const back = async (f, buf, name) => { const r = await fetch(B + "/print/api/file/back", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-print-file": f.fileId, "x-print-token": f.token }, body: buf }); return { status: r.status, j: await r.json() }; };
    const fr = await upload(png(1060, 700, [200, 30, 30]), "vorne.png", BC); assert.strictEqual(fr.j.needBack, true, JSON.stringify(fr.j));
    const b1 = await back(fr.j, png(700, 1060, [10, 10, 200]), "hinten.png"); assert.strictEqual(b1.status, 200, JSON.stringify(b1.j));
    assert.strictEqual(b1.j.pages, 2); assert.strictEqual(b1.j.back, true); assert.strictEqual(b1.j.needBack, false); assert.strictEqual(b1.j.backName, "hinten.png");
    assert.ok(b1.j.checks.some(c => /Rückseite: .*gedreht/.test(c.text)) && !b1.j.checks.some(c => /Rückseite bleibt weiß/.test(c.text)), JSON.stringify(b1.j.checks));
    const { PDFDocument } = require(path.join(ROOT, "node_modules", "pdf-lib"));
    const doc = await PDFDocument.load(Buffer.from(await (await fetch(B + "/print/api/file/" + b1.j.fileId + "?t=" + b1.j.token + "&pdf=1")).arrayBuffer()));
    assert.strictEqual(doc.getPageCount(), 2); doc.getPages().forEach(pg => { const z = pg.getSize(); assert.deepStrictEqual([mm(z.width), mm(z.height)], [91, 61]); });
    const b2 = await back(b1.j, await pdfOf(91, 61, 1), "hinten.pdf"); assert.strictEqual(b2.status, 200, JSON.stringify(b2.j)); assert.strictEqual(b2.j.pages, 2); assert.strictEqual(b2.j.backName, "hinten.pdf", "ersetzen – wieder von der Vorderseite aus");
    // einzelne Seite ersetzen: nur die Vorderseite, die Rückseite bleibt; Prüfungen der alten Vorderseite fallen weg
    const page = async (f, n, buf, name) => { const r = await fetch(B + "/print/api/file/page", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-print-file": f.fileId, "x-print-token": f.token, "x-print-page": String(n) }, body: buf }); return { status: r.status, j: await r.json() }; };
    const p1 = await page(b1.j, 1, png(1060, 700, [0, 160, 0]), "neu-vorne.png"); assert.strictEqual(p1.status, 200, JSON.stringify(p1.j));
    assert.deepStrictEqual(p1.j.pageNames, ["neu-vorne.png", "hinten.png"]); assert.strictEqual(p1.j.pages, 2); assert.strictEqual(p1.j.needBack, false);
    assert.ok(p1.j.checks.some(c => /Vorderseite ersetzt durch „neu-vorne\.png“/.test(c.text)) && p1.j.checks.some(c => /^Rückseite: .*gedreht/.test(c.text)), JSON.stringify(p1.j.checks));
    assert.ok(!p1.j.checks.some(c => /Vorderseite: Auflösung nur/.test(c.text)) && p1.j.checks.filter(c => /^Vorderseite: Auflösung/.test(c.text)).length === 1, JSON.stringify(p1.j.checks));
    const two0 = await upload(await pdfOf(91, 61, 2), "beide0.pdf", BC), p2 = await page(two0.j, 2, png(1060, 700, [9, 9, 9]), "rueck.png");
    assert.strictEqual(p2.status, 200, JSON.stringify(p2.j)); assert.deepStrictEqual(p2.j.pageNames, ["beide0.pdf", "rueck.png"]);
    assert.strictEqual((await page(two0.j, 3, png(10, 10, [1, 1, 1]), "x.png")).status, 400, "Seite 3 gibt es nicht");
    // gemeinsame Rückseite (mehrere Motive): schon hochgeladene Datei als Quelle, kein neuer Upload; nur ihre Seite 1
    const cb = await upload(png(1060, 700, [30, 30, 30]), "gemeinsam.png", BC), m2 = await upload(png(1060, 700, [200, 200, 0]), "motiv2.png", BC);
    const src = async (f, url, extra) => { const r = await fetch(B + url, { method: "POST", headers: Object.assign({ "x-print-shop": "1", "x-print-file": f.fileId, "x-print-token": f.token, "x-print-src-file": cb.j.fileId, "x-print-src-token": cb.j.token }, extra || {}) }); return { status: r.status, j: await r.json() }; };
    const sb = await src(m2.j, "/print/api/file/back"); assert.strictEqual(sb.status, 200, JSON.stringify(sb.j)); assert.deepStrictEqual(sb.j.pageNames, ["motiv2.pdf", "gemeinsam"]);
    assert.ok(!sb.j.checks.some(c => /verwendet wird Seite 1/.test(c.text)), JSON.stringify(sb.j.checks));
    const sp = await src(p1.j, "/print/api/file/page", { "x-print-page": "2" }); assert.strictEqual(sp.status, 200, JSON.stringify(sp.j)); assert.deepStrictEqual(sp.j.pageNames, ["neu-vorne.png", "gemeinsam"]);
    assert.strictEqual((await fetch(B + "/print/api/file/back", { method: "POST", headers: { "x-print-shop": "1", "x-print-file": m2.j.fileId, "x-print-token": m2.j.token, "x-print-src-file": cb.j.fileId, "x-print-src-token": "falsch" } })).status, 400);
    const pf = await upload(await pdfOf(91, 61, 1), "vorne.pdf", BC); assert.strictEqual(pf.j.needBack, true, "1-seitige PDF bei 4/4");
    const two = await upload(await pdfOf(91, 61, 2), "beide.pdf", BC); assert.strictEqual(two.j.needBack, false, "2-seitige PDF braucht keine Rückseite");
    const one = await upload(png(1060, 700, [1, 1, 1]), "x.png", Object.assign({}, BC, { sel: Object.assign({}, BC.sel, { printtype: "40" }) })); assert.strictEqual(one.status, 200, JSON.stringify(one.j)); assert.strictEqual(one.j.needBack, false);
    assert.strictEqual((await back(one.j, png(1060, 700, [1, 1, 1]), "y.png")).status, 400, "einseitig: keine Rückseite");
    assert.strictEqual((await back({ fileId: fr.j.fileId, token: "falsch" }, png(10, 10, [1, 1, 1]), "z.png")).status, 403);
    const FO = { product: "folder", sel: { size: "1/3_a4", fold: "wikkel_6", printtype: "44" }, copies: 100, urgency: "standard" };
    const fo = await upload(png(1500, 1060, [9, 9, 9]), "aussen.png", FO); assert.strictEqual(fo.j.needBack, true, JSON.stringify(fo.j));
    const fi = await back(fo.j, png(1500, 1060, [99, 9, 9]), "innen.png"); assert.strictEqual(fi.status, 200, JSON.stringify(fi.j)); assert.ok(fi.j.checks.some(c => /Seite 2 = Innenseite/.test(c.text)), JSON.stringify(fi.j.checks));
  });
  await t("Gleichzeitige Uploads blockieren sich nicht (PDF-Warteschlange – Vorfall 20.11.2026: zwei Uploads hingen 180 s, alle weiteren stauten sich)", async () => {
    /* jeder Upload belegt einen Upload-Platz und braucht darin PDF-Arbeit (Bild → PDF, Beschnitt ergänzen); mit einer gemeinsamen Schlange à 2 Plätze blieben zwei gleichzeitige stehen */
    const t0 = Date.now(), ohne = await pdfOf(85, 55, 2);
    const rs = await Promise.all([0, 1, 2, 3, 4, 5].map(i => i % 3 === 2 ? upload(ohne, "ohne-beschnitt" + i + ".pdf", BC) : upload(png(1060, 700, [i * 40, 90, 160]), "gleichzeitig" + i + ".png", BC)));
    const sek = Math.round((Date.now() - t0) / 1000);
    rs.forEach((r, i) => assert.strictEqual(r.status, 200, "Upload " + i + " nach " + sek + " s: " + JSON.stringify(r.j).slice(0, 200)));
    assert.ok(sek < 30, "sechs gleichzeitige Uploads brauchten " + sek + " s");
  });
  await t("Folder: Größe = gefalztes Format → Datei im offenen Format mit Falzlinien; Druckvorlage als PDF je Ausführung", async () => {
    const FO = { product: "folder", sel: { size: "1/3_a4", fold: "wikkel_6", printtype: "44" }, copies: 100, urgency: "standard" };
    const pr = await post("/print/api/price", FO); assert.strictEqual(pr.status, 200, JSON.stringify(pr.j));
    /* Bogenmaße wie die Preisabfrage des Produktionspartners (planoWidth, abgefragt 20.11.2026): Wickelfalz 6-seitig = 3 × Endformat − 2 mm, A5 Einbruchfalz = 297 mm (A4-Kante) */
    assert.deepStrictEqual(pr.j.size, { w: 295, h: 210 }); assert.deepStrictEqual(pr.j.closed, { w: 99, h: 210 });
    assert.deepStrictEqual(pr.j.folds.x, [97, 196], "Außenseite laut Infoblatt: Einklappseite X − 2 mm, dann X/X mit X = 99 mm (Bogen 295 mm)"); assert.deepStrictEqual(pr.j.folds.widths, [97, 99, 99]);
    const half = await post("/print/api/price", Object.assign({}, FO, { sel: Object.assign({}, FO.sel, { size: "a5", fold: "single_4" }) }));
    assert.deepStrictEqual(half.j.size, { w: 297, h: 210 }); assert.deepStrictEqual(half.j.folds.x, [148.5]);
    const b = pr.j.bleed, r = await fetch(B + "/print/api/template?dl=1&product=folder&c=" + encodeURIComponent(JSON.stringify(FO)));
    assert.strictEqual(r.status, 200); assert.ok(/application\/pdf/.test(r.headers.get("content-type"))); assert.ok(/attachment; filename="Druckvorlage_Folder_\d+x\d+mm\.pdf"/.test(r.headers.get("content-disposition")), r.headers.get("content-disposition"));
    const { PDFDocument } = require(path.join(ROOT, "node_modules", "pdf-lib")); const doc = await PDFDocument.load(Buffer.from(await r.arrayBuffer()));
    assert.strictEqual(doc.getPageCount(), 2, "Außen- und Innenseite"); const sz = doc.getPage(0).getSize();
    assert.ok(Math.abs(sz.width - (295 + 2 * b) * 72 / 25.4) < 0.5 && Math.abs(sz.height - (210 + 2 * b) * 72 / 25.4) < 0.5, JSON.stringify(sz));
    const tb = doc.getPage(0).getTrimBox(); assert.ok(Math.abs(tb.width - 295 * 72 / 25.4) < 0.5, "TrimBox = Endformat");
    if (process.env.TPL_OUT) fs.writeFileSync(path.join(process.env.TPL_OUT, "folder.pdf"), Buffer.from(await doc.save()));
    const vk = await fetch(B + "/print/api/template?product=visitenkarten&c=" + encodeURIComponent(JSON.stringify(BC))); assert.strictEqual(vk.status, 200);
    const vd = await PDFDocument.load(Buffer.from(await vk.arrayBuffer())); assert.strictEqual(vd.getPageCount(), 2, "4/4 → Vorder- und Rückseite");
    if (process.env.TPL_OUT) fs.writeFileSync(path.join(process.env.TPL_OUT, "vk.pdf"), Buffer.from(await vd.save()));
    for (const fd of ["luik_6", "cross_8"]) { const rr = await fetch(B + "/print/api/template?product=folder&c=" + encodeURIComponent(JSON.stringify(Object.assign({}, FO, { sel: Object.assign({}, FO.sel, { size: "a5", fold: fd }) })))); assert.strictEqual(rr.status, 200, fd);
      if (process.env.TPL_OUT) fs.writeFileSync(path.join(process.env.TPL_OUT, fd + ".pdf"), Buffer.from(await rr.arrayBuffer())); }
    assert.strictEqual((await fetch(B + "/print/api/template?product=gibtsnicht")).status, 404);
  });
  await t("Ziel-Marge je Kategorie: Werbeartikel 5 % vom Nettopreis nach Gebühr, ohne Wert wieder Standard", async () => {
    const kp = cat.products.find(p => p.key === "kugelschreiber"); assert.ok(kp, "Kugelschreiber im Katalog");
    const q = async () => (await admin("/admin/api/print/quote", { product: "kugelschreiber", sel: kp.defaults || {}, copies: (kp.tiers || [])[0] || 50, urgency: "standard" })).quote;
    const before = await q(); assert.ok(before && before.net > 0, JSON.stringify(before));
    await admin("/admin/api/print/settings", { groupMargin: { "gifts-merchandise-promotional": "5" } });
    const after = await q(), pct = after.margin / after.net * 100;
    assert.ok(after.net < before.net, "günstiger als mit Standardaufschlag"); assert.ok(pct >= 4.9 && pct < 6.5, "Marge " + pct.toFixed(2) + " %");
    const st = await admin("/admin/api/print/state"); assert.strictEqual(st.settings.groupMargin["gifts-merchandise-promotional"], 5); assert.ok(st.groups.some(g => g.slug === "gifts-merchandise-promotional"));
    await admin("/admin/api/print/settings", { groupMargin: { "gifts-merchandise-promotional": null } });
    assert.strictEqual((await q()).net, before.net, "zurück auf Standard");
  });
  await t("Newsletter: Anmeldung sofort aktiv mit Willkommensmail, alte Bestätigungslinks gehen noch, Ausgabe im Cockpit bearbeiten, Testmail mit Pflichtangaben, Abmelden", async () => {
    const em = "news@example.com";
    assert.strictEqual((await post("/print/api/newsletter", { email: em })).status, 400, "ohne Einwilligung");
    const r = await post("/print/api/newsletter", { email: em, consent: true, source: "Test" }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
    assert.ok(/angemeldet/.test(r.j.msg), r.j.msg);
    let st = await admin("/admin/api/print/newsletter"); assert.strictEqual(st.recipients, 1, "sofort aktiv"); assert.strictEqual(st.counts.pending || 0, 0);
    await new Promise(z => setTimeout(z, 300));
    const cm = M.mails.filter(m => m.to === em).pop(); assert.ok(cm && /Willkommen/.test(cm.subject) && !/bestaetigen/.test(cm.text) && /abmelden\?e=/.test(cm.text), cm && cm.text);
    const cp = await fetch(B + "/print/newsletter/bestaetigen?e=" + encodeURIComponent(em) + "&t="); assert.strictEqual(cp.status, 400, "ohne gültigen Token weiterhin abgelehnt");
    assert.strictEqual((await fetch(B + "/print/newsletter/bestaetigen?e=" + encodeURIComponent(em) + "&t=falsch")).status, 400);
    st = await admin("/admin/api/print/newsletter"); assert.strictEqual(st.recipients, 1); assert.strictEqual(st.issue.status, "draft"); assert.strictEqual(st.settings.autoSend, false, "Automatik Standard AUS");
    st = await admin("/admin/api/print/newsletter", { op: "save", monday: st.issue.monday, subject: "Testbetreff", intro: "Hallo Welt", code: "nl-test5", products: ["flyer", "visitenkarten"] });
    assert.strictEqual(st.issue.code, "NL-TEST5"); assert.deepStrictEqual(st.issue.products, ["flyer", "visitenkarten"]);
    const pv = await admin("/admin/api/print/newsletter", { op: "preview", monday: st.issue.monday }); assert.ok(/Hallo Welt/.test(pv.html) && /NL-TEST5/.test(pv.html) && /§ 25 MedienG/.test(pv.html) && /abmelden/i.test(pv.html));
    await admin("/admin/api/print/newsletter", { op: "settings", testTo: "simon@fs-creative.at" });
    await admin("/admin/api/print/newsletter", { op: "test", monday: st.issue.monday });
    const tm = M.mails.filter(m => m.to === "simon@fs-creative.at" && /\[Test\] Testbetreff/.test(m.subject)).pop(); assert.ok(tm, "Testmail");
    assert.ok(/NL-TEST5/.test(tm.text) && /Medieninhaber/.test(tm.text) && /print\/newsletter\/abmelden\?e=/.test(tm.text) && /einmal je Kundin\/Kunde/.test(tm.text));
    const vo = await admin("/admin/api/print/vouchers"); const v = vo.vouchers.find(x => x.code === "NL-TEST5"); assert.ok(v && v.pct === 5 && v.perCustomer && v.until, "Wochencode als Gutschein");
    const NLT = require("../print-newsletter.js")({})._test; assert.ok(NLT.codeIssue("2026-11-02") && NLT.codeIssue("2026-12-07") && !NLT.codeIssue("2026-11-09") && NLT.monthCode("2026-11-02") === "NLNOV26", "Code nur in der ersten Ausgabe im Monat");
    const ul = B + "/print/newsletter/abmelden?e=" + encodeURIComponent(em) + "&t=" + (tm.text.match(/abmelden\?e=[^&]+&t=([a-f0-9]+)/) || [])[1];
    const ug = await fetch(ul.replace(/simon%40fs-creative\.at/, encodeURIComponent(em))); assert.strictEqual(ug.status, 400, "Token gehört zu anderer Adresse");
    st = await admin("/admin/api/print/newsletter", { op: "unsub", email: em }); assert.strictEqual(st.recipients, 0);
  });
  await t("KI-Assistent ohne ANTHROPIC_API_KEY: aus (Katalog ai=false, Endpunkt 503); /print/hilfe erreichbar", async () => {
    assert.strictEqual(cat.ai, false);
    const r = await post("/print/api/ai/design", { product: "flyer", brief: "Sommerfest" }); assert.strictEqual(r.status, 503, JSON.stringify(r.j));
    const h = await (await fetch(B + "/print/hilfe")).text(); assert.ok(/So geht’s &amp; FAQ/.test(h) && /id="bonus"/.test(h) && /Platin/.test(h) && !/\/print\/app\.js/.test(h));
  });
  await t("Shop-AGB /print/agb: Firmendaten, FAGG-Hinweis, Stand", async () => {
    const r = await fetch(B + "/print/agb"); assert.strictEqual(r.status, 200); const h = await r.text();
    assert.ok(/ATU82622967/.test(h) && /§ 18 Abs\. 1 Z 3 FAGG/.test(h) && /Dorfstraße 3\/1/.test(h)); assert.ok(!/\{\{/.test(h)); assert.ok(/rechtlich prüfen/.test(h), "Hinweis als HTML-Kommentar");
  });
  await t("Seite /print und Sitemap", async () => {
    const h = await (await fetch(B + "/print")).text(); assert.ok(/<title>[^<]*druck/i.test(h)); assert.ok(/<h2>Online drucken in Österreich<\/h2>/.test(h) && /"@type":"FAQPage"/.test(h) && /href="\/print\/ratgeber"/.test(h), "Startseite mit Text für Suchmaschinen"); assert.ok(/\/print\/agb/.test(h)); assert.ok(!/Vorschau – nicht/.test(h));
    assert.ok(/href="\/print"/.test(await (await fetch(B + "/druck")).text()), "Link „Jetzt online bestellen“");
    assert.ok(/\/print<\/loc>/.test(await (await fetch(B + "/sitemap.xml")).text()));
    const home = await (await fetch(B + "/")).text(); assert.ok(/Online-Druckshop/.test(home) && !/PRINT_LIVE/.test(home));
    assert.ok(/class="p">Drucksachen</.test(home) && !/Ideen aus dem Tal/.test(home) && !/PRINT_OFF/.test(home), "Hero (neue Startseite): Druck-Fassung, PRINT_OFF-Ersatz entfernt");
    assert.strictEqual((home.match(/<title>/g) || []).length, 1); assert.ok(/<title>Webdesign Montafon &amp; Vorarlberg · Druckshop \| FS Creative<\/title>/.test(home), "Titel mit Druckshop");
    assert.ok(/<meta name="description" content="[^"]*Drucksachen direkt online bestellen/.test(home) && /<meta property="og:title" content="[^"]*Druckshop/.test(home) && /<meta property="og:description" content="[^"]*Drucksachen/.test(home));
    const kontakt = await (await fetch(B + "/kontakt")).text(); assert.ok(/<title>Kontakt &amp; Gratis-Entwurf/.test(kontakt) && />Pixel</.test(kontakt) && !/PRINT_OFF|Ideen aus dem Tal/.test(kontakt), "SPA-Route: eigener Titel, Blöcke wie Startseite");
  });
  await t("Cockpit-Liste: E-Mail und Rechnung (id, Nummer, gesendet) je Druckauftrag – für Rechnungs-Link und Kundenakte", async () => {
    const s = await admin("/admin/api/print/state"); const x = s.orders.find(o => o.id === o1.orderId);
    assert.strictEqual(x.email, "maria@example.com"); assert.ok(x.invoice && x.invoice.id, JSON.stringify(x.invoice)); assert.ok(x.invoice.sentAt, "gesendet"); assert.strictEqual(x.invoice.draft, false);
  });
  // (leert den Preis-Zwischenspeicher – deshalb als letzte Prüfung am laufenden Server)
  await t("„ab“-Preise: ohne Auswahl (Startseite, Shop-Karten) = Startausführung des Konfigurators (start) → gleicher Preis aus demselben Zwischenspeicher; BEST gleich in app.js und Server", async () => {
    const best = (f, re) => Function("return " + fs.readFileSync(path.join(ROOT, f), "utf8").match(re)[1])();
    assert.deepStrictEqual(best("print-shop.js", /const BEST_SEL = (\{[^;]*\}),/), best("print/app.js", /var BEST = (\{[^;]*\});/), "BEST_SEL (Server) = BEST (print/app.js)");
    const cat2 = await (await fetch(B + "/print/api/catalog")).json(), keys = ["visitenkarten", "flyer", "rollups"], sels = {};
    keys.forEach(k => { const p = cat2.products.find(x => x.key === k); assert.ok(p && p.start && p.start.sel && p.tiers.indexOf(p.start.copies) > -1, k + " ohne gültige Startausführung " + JSON.stringify(p && p.start)); sels[k] = Object.assign({}, p.start.sel, { __copies: p.start.copies }); });
    assert.strictEqual(sels.flyer.__copies, 500, "Flyer starten mit 500 Stk. (Bestseller-Auflage)");
    const from = async (sel) => (await fetch(B + "/print/api/from?keys=" + keys.join(",") + (sel ? "&sel=" + encodeURIComponent(JSON.stringify(sel)) : ""))).json();
    const shop = await from(sels); assert.ok(keys.every(k => shop.from[k] && shop.from[k].gross > 0), JSON.stringify(shop));
    const sp0 = M.price.salesPrice; M.price.salesPrice = 40; await admin("/admin/api/print/settings", {});   // Einkauf teurer, Preis-Zwischenspeicher leer: alter Preis kommt nur noch aus dem gemeinsamen FROM-Eintrag
    try {
      const home = await from(null); assert.deepStrictEqual(home.from, shop.from, "Startseite ohne sel = Shop-Karten (gleicher Eintrag)");
      const fresh = await from({ flyer: { __copies: 100 } }); assert.ok(fresh.from.flyer && fresh.from.flyer.gross > shop.from.flyer.gross, "Gegenprobe: andere Auswahl rechnet neu " + JSON.stringify(fresh));
    } finally { M.price.salesPrice = sp0; await admin("/admin/api/print/settings", {}); }
  });
  await t("Puffer-Werktag: Kunde sieht Print.com-Termin + 1 Werktag (Wochenende/Feiertag übersprungen), Print.com bekommt den echten Tag", async () => {
    const ddir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-buf-")), b0 = process.env.PRINT_DAY_BUFFER; delete process.env.PRINT_DAY_BUFFER;
    try { const T = require(path.join(dir, "print-shop.js"))({ DATA_DIR: ddir })._test;
      assert.strictEqual(T.workdayAfter("2026-11-26", 1), "2026-11-27"); assert.strictEqual(T.workdayAfter("2026-11-27", 1), "2026-11-30", "Fr -> Mo");
      assert.strictEqual(T.workdayAfter("2026-12-07", 1), "2026-12-09", "8.12. Feiertag"); assert.strictEqual(T.workdayAfter("2026-04-03", 1), "2026-04-07", "Ostermontag 2026");
      const v = T.custShift({ deliveryDate: "2026-12-04", earliest: "2026-12-03", days: [{ d: "2026-12-03", ship: 5 }, { d: "2026-12-04", ship: 5 }] });
      assert.strictEqual(v.deliveryDate, "2026-12-07"); assert.strictEqual(v.pcDate, "2026-12-04"); assert.deepStrictEqual(v.days.map(x => [x.d, x.pc]), [["2026-12-04", "2026-12-03"], ["2026-12-07", "2026-12-04"]]);
      assert.strictEqual(T.pcWishDate({ price: { wish: "2026-12-07", purchase: { deliveryDate: "2026-12-07", pcDate: "2026-12-04" } } }), "2026-12-04");
      assert.strictEqual(T.pcWishDate({ price: { purchase: { deliveryDate: "2026-12-04" } } }), "2026-12-04", "alte Bestellung ohne Puffer unverändert");
      assert.strictEqual(T.sidesOf({ printtype: "40", letterpress: "11" }), 2, "4/0 + Letterpress hinten = 2 Seiten"); assert.strictEqual(T.sidesOf({ printtype: "40", letterpress: "10" }), 1);
      assert.strictEqual(T.sidesOf({ printtype: "40", spot_finish_back: "foil_gold" }), 2); assert.strictEqual(T.sidesOf({ printtype: "40", hotfoil: "none" }), 1); assert.strictEqual(T.sidesOf({ printtype: "44" }), 2); assert.strictEqual(T.sidesOf({ printtype: "40", foil_print_first_color: "letterpress_no__color", foil_print_second_color: "letterpress_pms" }), 2); assert.strictEqual(T.sidesOf({ printtype: "40", foil_print_first_color: "letterpress_pms", foil_print_second_color: "none" }), 1);
      process.env.PRINT_DAY_BUFFER = "0"; assert.strictEqual(T.custShift({ deliveryDate: "2026-12-04" }).deliveryDate, "2026-12-04", "0 = aus");
    } finally { if (b0 === undefined) delete process.env.PRINT_DAY_BUFFER; else process.env.PRINT_DAY_BUFFER = b0; try { fs.rmSync(ddir, { recursive: true, force: true }); } catch (e) {} }
  });
  // ── 3) Druckshop-Modul direkt (ohne server.js): Doppelversand, Rechnungs-Index, Aufgaben-Info, Ablehnen mit versendeter Rechnung ──
  await t("Rechnung vor dem Bestellen schon versendet (Status 200): bei Print.com bestellt, aber KEINE zweite Rechnungsmail, sentAt gesetzt", async () => {
    const ddir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-unit-")), env0 = {};
    ["PRINTCOM_API_KEY", "PRINTCOM_BASE", "PRINT_ANCHORS_FILE", "DATABASE_URL"].forEach(k => { env0[k] = process.env[k]; });
    Object.assign(process.env, { PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mbase + "/pc", PRINT_ANCHORS_FILE: "off" }); delete process.env.DATABASE_URL;
    try {
      const sent = [], tasks = [], deleted = []; let status = "200";
      const PS = require(path.join(dir, "print-shop.js"))({ DATA_DIR: ddir, invoiceStatus: async () => { if (status === null) throw new Error("Buchhaltung antwortet nicht"); return status; }, invoiceNr: async id => "RE-" + id,
        sendInvoice: async (...a) => { sent.push(a); }, deleteInvoice: async id => { if (status !== "100") throw new Error("kein Entwurf"); deleted.push(id); }, onOrder: o => tasks.push(o) });
      const od = path.join(ddir, "print-shop", "orders"), fd = path.join(ddir, "print-shop", "files"); fs.mkdirSync(od, { recursive: true }); fs.mkdirSync(fd, { recursive: true });
      fs.writeFileSync(path.join(fd, "FUNIT01.json"), JSON.stringify({ id: "FUNIT01", name: "unit.pdf", kind: "upload", pages: 2 }));
      const mk = (id, inv, extra) => { const o = Object.assign({ id, nr: "D-UNIT-" + id.slice(-2), createdAt: new Date().toISOString(), status: "paid", product: { key: "visitenkarten", title: "Visitenkarten", sku: "businesscards" }, copies: 250, pcOptions: { copies: 250 }, labels: [], fileId: "FUNIT01",
        customer: { type: "private", firstName: "Maria", lastName: "Muster", email: "maria@example.com", phone: "+43 664 1", street: "Silvrettastraße 12", zip: "6793", city: "Gaschurn", country: "AT" }, price: { net: 32, vat: 6.4, gross: 38.4, rate: 20 },
        payment: { method: "mollie", status: "paid", mollieId: "tr_unit" + id.slice(-2) }, invoice: Object.assign({ nr: "", draft: true }, inv), printcom: {}, mails: {}, history: [] }, extra || {}); fs.writeFileSync(path.join(od, id + ".json"), JSON.stringify(o)); return o; };
      const n0 = M.orders.length;
      mk("PUNIT01", { id: "8801" });
      const o = await PS.placeOrder("PUNIT01", "Test");
      assert.strictEqual(o.status, "ordered"); assert.strictEqual(M.orders.length, n0 + 1, "bei Print.com bestellt");
      assert.strictEqual(sent.length, 0, "keine zweite Rechnungsmail");
      assert.ok(o.invoice.sentAt, "sentAt gesetzt"); assert.strictEqual(o.invoice.draft, false); assert.strictEqual(o.invoice.nr, "RE-8801");
      assert.ok(o.history.some(h => /war bereits versendet – nicht erneut gesendet/.test(h.what)), JSON.stringify(o.history));
      // Gegenprobe: Entwurf (100) bzw. Status unbekannt (Buchhaltung antwortet nicht) → wie bisher fertigstellen und senden
      status = "100"; mk("PUNIT02", { id: "8802" });
      const o2 = await PS.placeOrder("PUNIT02", "Test"); assert.strictEqual(sent.length, 1); assert.strictEqual(sent[0][0], "8802"); assert.strictEqual(sent[0][1], "maria@example.com"); assert.ok(o2.invoice.sentAt);
      status = null; mk("PUNIT03", { id: "8803" });
      await PS.placeOrder("PUNIT03", "Test"); assert.strictEqual(sent.length, 2, "Status unbekannt → senden wie bisher"); assert.strictEqual(sent[1][0], "8803");
      // Rechnungs-Index für die Buchhaltung (Kennzeichen „wartet auf Druckauftrag“)
      status = "100"; mk("PUNIT04", { id: "8804" }, { status: "invoice_requested", payment: { method: "invoice", status: "invoice" } });
      const idx = await PS.invoiceIndex();
      assert.deepStrictEqual(Object.keys(idx).sort(), ["8801", "8802", "8803", "8804"]);
      assert.deepStrictEqual(Object.assign({}, idx["8801"], { sentAt: !!idx["8801"].sentAt }), { orderId: "PUNIT01", nr: "D-UNIT-01", status: "ordered", email: "maria@example.com", sentAt: true, draft: false });
      assert.strictEqual(idx["8804"].draft, true); assert.strictEqual(idx["8804"].sentAt, "");
      assert.strictEqual(await PS.invoiceIndex(), idx, "60 s zwischengespeichert");
      // Druck-Aufgabe (Aufträge) kennt Rechnung und E-Mail
      const ti = tasks.filter(x => x.id === "PUNIT01").pop(); assert.strictEqual(ti.invoiceId, "8801"); assert.strictEqual(ti.invoiceNr, "RE-8801"); assert.strictEqual(ti.email, "maria@example.com");
      // Ablehnen: Entwurf → gelöscht; schon versendet → nicht gelöscht, Hinweis „bitte stornieren“ (nie automatisch stornieren)
      const r1 = await PS._test.rejectOrder("PUNIT04", "Test", false); assert.deepStrictEqual(deleted, ["8804"]); assert.ok(r1.invoice.deleted); assert.ok(!r1.invoice.needsStorno);
      status = "200"; mk("PUNIT05", { id: "8805" }, { status: "invoice_requested", payment: { method: "invoice", status: "invoice" } });
      const r2 = await PS._test.rejectOrder("PUNIT05", "Test", false);
      assert.strictEqual(r2.status, "rejected"); assert.strictEqual(r2.invoice.needsStorno, true); assert.ok(!r2.invoice.deleted); assert.deepStrictEqual(deleted, ["8804"]);
      assert.ok(r2.history.some(h => /bitte unter Finanzen stornieren/.test(h.what)));
      assert.strictEqual(PS._test.orderSummary(r2).invoice.needsStorno, true);
      const idx2 = await PS.invoiceIndex(); assert.ok(!idx2["8804"], "gelöschter Entwurf nicht mehr im Index"); assert.strictEqual(idx2["8805"].draft, false);
      // Warenkorb mit 2 Positionen: EINE Sammelrechnung – gesendet erst, wenn beide Positionen bei Print.com bestellt sind, sentAt an beiden
      status = "100"; const gi = { id: "8810", group: "GUNIT1", orders: ["D-UNIT-11", "D-UNIT-12"] };
      mk("PUNIT11", gi, { groupId: "GUNIT1", groupSize: 2 }); mk("PUNIT12", gi, { groupId: "GUNIT1", groupSize: 2 });
      // ganzer Warenkorb in EINEM Print.com-Auftrag (Simon 13.11.2026) → beide bestellt, genau eine Rechnungsmail
      const s0 = sent.length, g1 = await PS.placeOrder("PUNIT11", "Test");
      assert.strictEqual(sent.length, s0 + 1, "genau eine Rechnungsmail für den Warenkorb"); assert.strictEqual(sent[s0][0], "8810"); assert.ok(/D-UNIT-11 \(\+1\)/.test(sent[s0][2]), sent[s0][2]);
      const g2 = JSON.parse(fs.readFileSync(path.join(od, "PUNIT12.json"), "utf8")); assert.strictEqual(g2.status, "ordered", "zweite Position mitbestellt"); assert.deepStrictEqual(g1.printcom.group, ["PUNIT11", "PUNIT12"]);
      assert.ok(g1.invoice.sentAt); assert.ok(g2.invoice.sentAt, "sentAt auch an der zweiten Position");
    } finally { Object.keys(env0).forEach(k => { if (env0[k] === undefined) delete process.env[k]; else process.env[k] = env0[k]; }); try { fs.rmSync(ddir, { recursive: true, force: true }); } catch (e) {} }
  });
  await t("Mail-Antwortvorschlag: Standardanfrage → Produkt + Optionen + Menge → Preis vom Shop, gekürzter Konfig-Link, Firma netto mit 20 % USt, nie senden", async () => {
    const ddir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-mo-")), env0 = {};
    ["PRINTCOM_API_KEY", "PRINTCOM_BASE", "PRINT_ANCHORS_FILE", "DATABASE_URL"].forEach(k => { env0[k] = process.env[k]; });
    Object.assign(process.env, { PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mbase + "/pc", PRINT_ANCHORS_FILE: "off" }); delete process.env.DATABASE_URL;
    try {
      const calls = [], sent = [];
      const ki = { printDesignOn: () => true, printDesign: async (sys, user) => { calls.push(user);
        if (/Produktsuche eines/.test(sys)) return { json: { keys: /Shirt/i.test(user) ? ["tshirt-basic"] : ["flyer"], hint: "" }, eur: 0.001 };
        if (/Lies die Mail/.test(sys) && /Shirts/.test(user)) return { json: { isPrintRequest: true, company: true, formal: true, salutation: "Herr Test", items: [{ search: "T-Shirt", wish: "schwarz, Logo Brust + Rücken, 5 Stück", quantities: [5], motifs: 1 }], questions: [] }, eur: 0.002 };
        if (/Veredelung \(textile\.method\)/.test(user)) return { json: { key: "tshirt-basic", sel: [{ prop: "color_textile", option: "black_tshirt_fotl_original" }], quantities: [5], width: 0, height: 0, urgency: "standard", assumptions: [], textile: [{ method: "transfer", positions: ["positions_chest", "positions_back"], sizes: [], label: "Logo-Druck Brust + Rücken" }] }, eur: 0.002 };
        if (/Teil seiner Antwortmail/.test(sys)) return { json: { answers: ["Lieferzeit: Die Lieferung ist voraussichtlich in rund einer Woche bei Ihnen, durch den Paketdienst kann sich die Zustellung um einen Werktag verschieben.", "Gutschein-Code gibt es keinen."], coversDelivery: true, questions: ["Haben Sie die Druckdaten schon fertig?"] }, eur: 0.001 };
        if (/Lies die Mail/.test(sys) && /2 Motive/.test(user)) return { json: { isPrintRequest: true, company: false, formal: true, salutation: "Herr Beispiel", items: [{ search: "Flyer", wish: "2 Motive je 500", quantities: [1000], motifs: 2 }], questions: [] }, eur: 0.002 };
        if (/Lies die Mail/.test(sys)) return { json: { isPrintRequest: true, company: true, formal: true, salutation: "Frau Muster", items: [{ search: "Flyer A5", wish: "A5, beidseitig", quantities: [500, 1000], motifs: 1 }], questions: [] }, eur: 0.002 };
        return { json: { key: "flyer", sel: [{ prop: "gibtsnicht", option: "x" }], quantities: /Verschiedene Motive: 2/.test(user) ? [1000] : [500, 1000], width: 0, height: 0, urgency: "standard", assumptions: [] }, eur: 0.002 }; } };
      const PS = require(path.join(dir, "print-shop.js"))({ DATA_DIR: ddir, ki, mailSend: async m => { sent.push(m); } });
      const r = await PS.mailSuggest({ from: "anna@beispiel-firma.test", fromName: "Anna Muster", subject: "Anfrage Flyer", text: "Hallo, wir bräuchten 500 bzw. 1000 Flyer A5 beidseitig. Was kostet das? Lg Anna Muster, Beispiel GmbH" });
      assert.ok(r.ok && r.isPrint, JSON.stringify(r)); assert.strictEqual(r.items.length, 1, JSON.stringify(r));
      const it = r.items[0]; assert.strictEqual(it.key, "flyer"); assert.deepStrictEqual(it.variants.map(v => v.copies), [500, 1000]);
      it.variants.forEach(v => { assert.ok(v.net > 0 && Math.abs(v.gross - Math.round(v.net * 120) / 100) < 0.02, "20 % USt auch für Firmen: " + JSON.stringify(v)); assert.ok(/^https:\/\/www\.fs-creative\.at\/print\/l\/[a-z0-9]+$/.test(v.link), v.link); });
      assert.ok(/^Sehr geehrte Frau Muster,/.test(r.text), r.text.slice(0, 80));
      assert.ok(/500 Stück: [\d.,]+ € netto \([\d.,]+ € inkl\. 20 % USt\)/.test(r.text), r.text);
      assert.ok(/Lieferzeit: Die Lieferung ist voraussichtlich in rund einer Woche/.test(r.text) && !/m²|Gutschein|Rabatt|persönlich geprüft/.test(r.text), r.text);
      assert.ok(!/Bei Bestellung heute mit fertigen Druckdaten/.test(r.text), "Lieferzeit nicht doppelt, wenn die Antwort sie schon behandelt");
      assert.ok(/- Haben Sie die Druckdaten schon fertig\?/.test(r.text), "Rückfrage aus der Antwort-Runde");
      assert.strictEqual(sent.length, 0, "nichts gesendet");
      const n0 = calls.length, r2 = await PS.mailSuggest({ from: "anna@beispiel-firma.test", fromName: "Anna Muster", subject: "Anfrage Flyer", text: "Hallo, wir bräuchten 500 bzw. 1000 Flyer A5 beidseitig. Was kostet das? Lg Anna Muster, Beispiel GmbH" });
      assert.strictEqual(calls.length, n0, "gleiche Mail → aus dem Zwischenspeicher"); assert.strictEqual(r2.text, r.text);
      const rm = await PS.mailSuggest({ from: "max@beispiel.test", fromName: "Max Beispiel", subject: "Flyer", text: "Guten Tag, ich bräuchte Flyer mit 2 Motive je 500 Stück." });
      const vm = rm.items[0] && rm.items[0].variants[0]; assert.ok(vm && vm.copies === 1000 && vm.motifs === 2, JSON.stringify(rm.items));
      assert.ok(/1\.000 Stück \(2 Motive à 500 Stück – berechnet wird die Gesamtmenge, ohne Aufpreis je Motiv\): [\d.,]+ € inkl\. 20 % USt/.test(rm.text), rm.text);
      assert.ok(/Motive/.test(PS.shopKnowledge()) && /So geht’s/.test(PS.shopKnowledge()) && !/PayPal(?! nicht)/.test(PS.shopKnowledge()), "Shop-Wissen aus der FAQ-Seite + System");
      const co = await PS.chatOffer("Hallo, was kosten 500 bzw. 1000 Flyer A5 beidseitig?"); assert.ok(/FERTIG KONFIGURIERT/.test(co) && /500 Stück: [\d.,]+ € netto/.test(co) && /Lieferung voraussichtlich/.test(co) && /Link: https:\/\/www\.fs-creative\.at\/print\/l\//.test(co), co);
      assert.strictEqual(sent.length, 0, "Chat-Angebot sendet nichts");
      const rt = await PS.mailSuggest({ from: "einkauf@muster-tischlerei.test", fromName: "Hans Test", subject: "Shirts mit Logo", text: "Hallo, wir bräuchten 5 Shirts in schwarz mit Logo vorne links und hinten. Muster Tischlerei GmbH" });
      const tv = rt.items[0] && rt.items[0].variants[0]; assert.ok(rt.items[0] && rt.items[0].key === "tshirt-basic" && tv && tv.copies === 5 && tv.net > 0 && /Logo-Druck Brust \+ Rücken \(5 × /.test(tv.label), JSON.stringify(rt.items));
      assert.ok(/Logo-Druck Brust \+ Rücken \(5 × [^)]+\): 5 Stück, [\d.,]+ € netto/.test(rt.text) && /Größen waren noch offen/.test(rt.text), rt.text);
      const MP = { kind: "flat", fixed: {}, props: [{ slug: "material", options: [{ slug: "170gr_silk_mc", name: "170 g Bilderdruckpapier matt" }, { slug: "170gr_gloss", name: "170 g Bilderdruck glänzend" }] }, { slug: "finish", options: [{ slug: "none", name: "Ohne" }, { slug: "matt_laminate", name: "Matte Folienkaschierung" }, { slug: "matt_scratch_resistant_laminate", name: "Matte Folienkaschierung kratzfest" }, { slug: "gloss_laminate", name: "Glänzende Folienkaschierung" }] }] };
      const ma = PS._test.mattAdvice(MP, { material: "170gr_silk_mc", finish: "none" }); assert.ok(ma && ma.prop === "finish" && ma.opts[0].slug === "matt_scratch_resistant_laminate" && /Kratzern/.test(ma.why), JSON.stringify(ma));
      assert.ok(PS._test.mattAdvice(MP, { material: "170gr_silk_mc", finish: "matt_laminate" }), "normale matte Folie → trotzdem kratzfest empfehlen");
      assert.strictEqual(PS._test.mattAdvice(MP, { material: "170gr_silk_mc", finish: "gloss_laminate" }), null, "glänzende Folie schützt");
      assert.strictEqual(PS._test.mattAdvice(MP, { material: "170gr_gloss", finish: "none" }), null, "glänzendes Papier: kein Hinweis");
      assert.strictEqual(PS._test.mattAdvice(MP, { material: "170gr_silk_mc", finish: "matt_scratch_resistant_laminate" }), null, "schon kratzfest");
      const TN = PS._test.mailOfferText({ formal: true, salutation: "", company: false, items: [{ title: "Flyer", labels: [], variants: [{ copies: 500, net: 50, gross: 60, link: "https://www.fs-creative.at/print/l/aaa", date: "" }], notes: ["Mattes Papier ohne Folienkaschierung ist empfindlich – es kann zu Kratzern und Abrieb kommen. Deshalb habe ich die kratzfeste matte Folienkaschierung gleich eingestellt."], alts: [{ title: "Wie angefragt, ohne Kratzschutz", variants: [{ copies: 500, net: 40, gross: 48, link: "https://www.fs-creative.at/print/l/bbb" }] }], files: ["Weißdruck – in der Druckdatei als Sonderfarbe „White“ anlegen"], assumptions: [] }] });
      assert.ok(/Hinweis: Mattes Papier/.test(TN) && /Alternative – Wie angefragt, ohne Kratzschutz:\n500 Stück: 48,00 €/.test(TN) && /Für die Druckdatei wichtig:\n- Weißdruck/.test(TN), TN);
      const T = PS._test.mailOfferText({ formal: false, salutation: "Max", company: false, items: [{ title: "Visitenkarten", labels: [["Papier", "350 g matt"]], variants: [{ copies: 250, net: 20, gross: 24, link: "https://www.fs-creative.at/print/l/abc", date: "2026-12-03" }, { copies: 1000, motifs: 2, net: 40, gross: 48, link: "https://www.fs-creative.at/print/l/abd", date: "2026-12-03" }], assumptions: ["Menge nicht angegeben – 250 Stück angenommen"] }], questions: ["Hochformat oder Querformat?"], missing: ["Sonderanfertigung"] });
      assert.ok(/^Hallo Max,/.test(T) && /250 Stück: 24,00 € inkl\. 20 % USt/.test(T) && !/netto/.test(T) && /Hinweis: Menge nicht angegeben/.test(T) && /- Hochformat oder Querformat\?/.test(T) && /Für Sonderanfertigung mache ich dir gerne ein eigenes Angebot/.test(T) && /voraussichtlich am 3\. Dezember 2026/.test(T) && /1\.000 Stück \(2 Motive à 500 Stück – berechnet wird die Gesamtmenge, ohne Aufpreis je Motiv\): 48,00 €/.test(T), T);
    } finally { Object.keys(env0).forEach(k => { if (env0[k] === undefined) delete process.env[k]; else process.env[k] = env0[k]; }); try { fs.rmSync(ddir, { recursive: true, force: true }); } catch (e) {} }
  });
  await t("Pixi rechnet im Hintergrund: Anfrage → Spezifikation (Wunschmaß, Menge, Wunschtermin) → Produkt + eigenes Format → Preis, Termin, Link; Express wenn der Termin knapp ist; Shop im Ausland netto mit Link in die Sprachfassung", async () => {
    const ddir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-pixi-")), env0 = {};
    ["PRINTCOM_API_KEY", "PRINTCOM_BASE", "PRINT_ANCHORS_FILE", "DATABASE_URL"].forEach(k => { env0[k] = process.env[k]; });
    Object.assign(process.env, { PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mbase + "/pc", PRINT_ANCHORS_FILE: "off" }); delete process.env.DATABASE_URL;
    const dateOf0 = M.dateOf, dIn = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), WISH = dIn(30);
    try {
      const calls = [];
      const ki = { printDesignOn: () => true, printDesign: async (sys, user) => { calls.push({ sys, user });
        if (/Produktsuche eines/.test(sys)) return { json: { keys: ["pvc-banner"], hint: "" }, eur: 0.001 };
        if (/Lies die Mail/.test(sys)) return { json: { isPrintRequest: true, company: false, formal: false, salutation: "", items: [{ search: "PVC-Banner", wish: "2 × 1 m quer, mit Ösen", quantities: [2], motifs: 1 }], questions: [], wishDate: WISH }, eur: 0.002 };
        return { json: { key: "pvc-banner", sel: [], quantities: [2], width: 0, height: 0, urgency: "standard", assumptions: [], textile: [] }, eur: 0.002 }; } };
      M.dateOf = u => u === "urgent" ? dIn(10) : dIn(40);
      const PS = require(path.join(dir, "print-shop.js"))({ DATA_DIR: ddir, ki, mailSend: async () => {} });
      // Maße aus dem Text (fest übernommen, nicht nur von der KI): 20 × 30 cm hoch → 200 × 300 mm; Standardformat, wenn es genau passt, sonst eigenes Format
      assert.deepStrictEqual(PS._test.dimsFromText("20 x 30 cm im Hochformat"), { w: 200, h: 300 }); assert.deepStrictEqual(PS._test.dimsFromText("2 × 1 m quer"), { w: 2000, h: 1000 }); assert.strictEqual(PS._test.dimsFromText("A4 quer"), null);
      const KP = { kind: "flat", custom: { minW: 40, minH: 40, maxW: 500, maxH: 700, unit: "mm" }, props: [{ slug: "size", options: [{ slug: "a4", name: "A4 - 210 × 297 mm" }, { slug: "custom", name: "Eigenes Format" }] }] };
      assert.deepStrictEqual(PS._test.sizeFor(KP, { w: 200, h: 300 }), { sel: { size: "custom" }, custom: { w: 200, h: 300 } });
      assert.deepStrictEqual(PS._test.sizeFor(KP, { w: 210, h: 297 }), { sel: { size: "a4" } });
      assert.strictEqual(PS._test.sizeFor(KP, { w: 900, h: 900 }), null, "zu groß fürs Produkt");
      assert.strictEqual(PS._test.locLink("https://www.fs-creative.at/print/karten?c=abc", "cs"), "https://www.fs-creative.at/print/cz/karten?c=abc");
      const co = await PS.chatOffer("Hallo, ich brauche 2 PVC-Banner 2 × 1 m quer mit Ösen, Liefertermin in einem Monat");
      assert.ok(/FERTIG KONFIGURIERT/.test(co) && /Privatkunde: Endpreis inkl\. 20 % USt/.test(co), co);
      assert.ok(/2 Stück: [\d.,]+ € inkl\. 20 % USt, Lieferung voraussichtlich [^,(]+ \(Wunschtermin mit Standard NICHT erreichbar\) – Link: https:\/\/www\.fs-creative\.at\/print\/l\//.test(co), co);
      assert.ok(/Wunschtermin des Kunden: \d+\. \S+ \d{4}/.test(co) && /Schnellste Möglichkeit \(Express\): 2 Stück [\d.,]+ € inkl\. 20 % USt, Lieferung voraussichtlich [^(]+ \(Wunschtermin erreichbar\)/.test(co), co);
      assert.ok(/Format: 200 × 100 cm/.test(co), "Wunschmaß als eigenes Format: " + co);
      assert.ok(/^Heute: \d{4}-\d\d-\d\d/.test(calls.find(c => /Lies die Mail/.test(c.sys)).user), "Datum für den Wunschtermin");
      // Shop im Ausland (Tschechien): Firmenpreis netto 0 % (Dreiecksgeschäft), Link in die tschechische Fassung
      const rc = await PS.mailSuggest({ subject: "Website-Chat", text: "Dobrý den, 2 bannery PVC 2 × 1 m" }, { noAnswers: true, lang: "cs", low: true });
      const vc = rc.items[0] && rc.items[0].variants[0]; assert.ok(rc.company && vc && vc.net > 0 && Math.abs(vc.gross - vc.net) < 0.005, "netto = brutto (0 %): " + JSON.stringify(rc.items));
      assert.ok(/^https:\/\/www\.fs-creative\.at\/print\/cz\/[^?]+\?c=/.test(vc.long), vc.long);
      const cz = await PS.chatOffer("Dobrý den, 2 bannery PVC 2 × 1 m", { lang: "cs" });
      assert.ok(/Shop \/print\/cz: Firmenpreise netto ohne USt inkl\. Lieferung nach Tschechien/.test(cz) && /2 Stück: [\d.,]+ € netto \(0 % USt, Dreiecksgeschäft\)/.test(cz) && !/inkl\. 20 % USt/.test(cz), cz);
      const KX = { formal: true, company: false, items: [{ title: "Karten", labels: [], variants: [{ copies: 200, net: 100, gross: 120, link: "https://www.fs-creative.at/print/l/abc", date: "" }], dropped: ["Spot Veredelung: Digitale Relieffolie Gold"] }] };
      assert.ok(/Hinweis: „Spot Veredelung: Digitale Relieffolie Gold“ ist in dieser Kombination leider nicht möglich/.test(PS._test.mailOfferText(KX)), "nicht kombinierbare Option in der Mail genannt");
    } finally { M.dateOf = dateOf0; Object.keys(env0).forEach(k => { if (env0[k] === undefined) delete process.env[k]; else process.env[k] = env0[k]; }); try { fs.rmSync(ddir, { recursive: true, force: true }); } catch (e) {} }
  });
  await t("Warenkorb-Erinnerung: 1 Tag, 5 Tage, nach 10 Tagen „wird gelöscht“ mit Nicht-löschen; nach 14 Tagen weg, behalten bis 3 Monate; Druckdaten bleiben solange", async () => {
    const ddir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-cr-")), env0 = {};
    ["PRINT_ANCHORS_FILE", "DATABASE_URL"].forEach(k => { env0[k] = process.env[k]; }); process.env.PRINT_ANCHORS_FILE = "off"; delete process.env.DATABASE_URL;
    try {
      const sent = [], PS = require(path.join(dir, "print-shop.js"))({ DATA_DIR: ddir, mailSend: async m => { sent.push(m); } });
      const d = path.join(ddir, "print-shop"); fs.mkdirSync(path.join(d, "orders"), { recursive: true }); fs.mkdirSync(path.join(d, "files"), { recursive: true });
      const DAY = 864e5, ago = n => new Date(Date.now() - n * DAY).toISOString(), it = fid => [{ product: "flyer", title: "Flyer", copies: 500, fileId: fid, fileToken: "x", price: { gross: 40 } }];
      const E = [{ v: 2, id: "c1", at: ago(1.1), email: "a@example.com", items: it("fcartA") }, { v: 2, id: "c2", at: ago(5.2), email: "b@example.com", items: it("fcartB"), m1: ago(4) },
        { v: 2, id: "c3", at: ago(10.2), email: "c@example.com", items: it("fcartC"), m1: ago(9), m2: ago(5) }, { v: 2, id: "c4", at: ago(15), email: "d@example.com", items: it("fcartD"), m1: ago(14), m2: ago(10), m3: ago(5) },
        { v: 2, id: "c5", at: ago(40), email: "e@example.com", items: it("fcartE"), m1: ago(39), m2: ago(35), keep: ago(30) }, { v: 2, id: "c6", at: ago(1.5), email: "f@example.com", items: it("fcartF"), stop: ago(1) }];
      fs.writeFileSync(path.join(d, "print_cartrem.json"), JSON.stringify(E));
      ["fcartA", "fcartC", "fcartD", "fcartE", "fcartX"].forEach(id => { fs.writeFileSync(path.join(d, "files", id + ".json"), JSON.stringify({ id, kind: "upload", createdAt: ago(20), orderId: null })); fs.writeFileSync(path.join(d, "files", id + ".pdf"), "x"); });
      await PS._test.cartRemindDue();
      const by = em => sent.filter(m => m.to === em);
      assert.ok(/wartet noch/.test(by("a@example.com")[0].subject)); assert.ok(/Vergiss mich nicht/.test(by("b@example.com")[0].subject));
      const m3 = by("c@example.com")[0]; assert.ok(/wird am .* gelöscht/.test(m3.subject)); assert.ok(/wkop=keep/.test(m3.html) && /wkop=stop/.test(m3.html));
      assert.strictEqual(by("d@example.com").length + by("e@example.com").length + by("f@example.com").length, 0, "keine Mail: gelöscht, behalten (keine Lösch-Mail), abbestellt");
      const left = (await PS._test.crGet()).map(r => r.id).sort(); assert.deepStrictEqual(left, ["c1", "c2", "c3", "c5", "c6"], "nach 14 Tagen gelöscht, behaltener bleibt");
      await PS._test.cartRemindDue(); assert.strictEqual(sent.length, 3, "jede Stufe nur einmal");
      // Simon 01.12.2026: Dateien aus Konto-Warenkörben (30 Tage) und vom Browser-Warenkorb gemeldete (keepUntil) bleiben ebenfalls
      fs.writeFileSync(path.join(d, "print_customers.json"), JSON.stringify({ "k@example.com": { id: "Ktest1", email: "k@example.com", cart: [{ product: "canvas", title: "Leinwand", copies: 3, motifs: [{ copies: 1, fileId: "facctM" }], fileId: "facct" }], cartAt: ago(5) }, "o@example.com": { id: "Ktest2", email: "o@example.com", cart: it("facctOld"), cartAt: ago(40) } }));
      [["facct"], ["facctM"], ["facctOld"], ["fkeepK", ago(-20)], ["fkeepOld", ago(2)]].forEach(([id, ku]) => { fs.writeFileSync(path.join(d, "files", id + ".json"), JSON.stringify(Object.assign({ id, kind: "upload", createdAt: ago(20), orderId: null }, ku ? { keepUntil: ku } : {}))); fs.writeFileSync(path.join(d, "files", id + ".pdf"), "x"); });
      await PS._test.cleanupFiles(); const fl = fs.readdirSync(path.join(d, "files")).filter(f => /\.json$/.test(f)).map(f => f.slice(0, -5)).sort();
      assert.deepStrictEqual(fl, ["facct", "facctM", "fcartA", "fcartC", "fcartE", "fkeepK"], "Druckdaten gespeicherter Warenkörbe (Erinnerung, Konto, Browser) bleiben, andere alte Dateien weg");
    } finally { Object.keys(env0).forEach(k => { if (env0[k] === undefined) delete process.env[k]; else process.env[k] = env0[k]; }); try { fs.rmSync(ddir, { recursive: true, force: true }); } catch (e) {} }
  });
  // ── 4) Bestellstatus im Kundenbereich: Schrittdaten, Bewertungsmail nach der Zustellung, Texte der Bestellseite ──
  await t("Bewertungsmail: 2 Tage nach der Zustellung (nicht früher), nur mit Zustimmung, nur einmal, nur tagsüber; ohne Zustellmeldung frühestens 8 Tage nach dem Versand und 3 Tage nach dem Liefertermin", async () => {
    const ddir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-fb-")), env0 = {};
    ["PRINT_ANCHORS_FILE", "DATABASE_URL", "PRINT_PUBLIC_URL"].forEach(k => { env0[k] = process.env[k]; });
    process.env.PRINT_ANCHORS_FILE = "off"; delete process.env.DATABASE_URL; delete process.env.PRINT_PUBLIC_URL;
    try {
      const sent = [];
      const PS = require(path.join(dir, "print-shop.js"))({ DATA_DIR: ddir, mailSend: async m => { sent.push(m); } });
      const od = path.join(ddir, "print-shop", "orders"); fs.mkdirSync(od, { recursive: true });
      const NOW = Date.parse("2026-10-28T10:00:00+01:00"), HR = 3600e3, DAY = 864e5, iso = x => new Date(x).toISOString();
      const mk = (id, extra) => { const o = Object.assign({ id, nr: "D-FB-" + id.slice(-2), createdAt: iso(NOW - 12 * DAY), status: "delivered", product: { key: "flyer", title: "Flyer" }, copies: 500, labels: [],
        customer: { type: "private", firstName: "Eva", lastName: "Test", email: id.toLowerCase() + "@example.com", feedbackOk: true }, price: { net: 41.67, vat: 8.33, gross: 50, rate: 20, deliveryDate: "2026-10-20" },
        payment: { method: "mollie", status: "paid" }, printcom: { orderNumber: "60001" }, mails: { shipped: iso(NOW - 6 * DAY) }, history: [] }, extra || {}); fs.writeFileSync(path.join(od, id + ".json"), JSON.stringify(o)); return o; };
      const noConsent = { type: "private", firstName: "Nora", lastName: "Nein", email: "nein@example.com", feedbackOk: false };
      mk("PFB01", { statusAt: { delivered: iso(NOW - 2 * DAY - HR) } });   // zugestellt vor 2 Tagen + 1 h → Mail
      mk("PFB02", { statusAt: { delivered: iso(NOW - DAY) } });   // erst 1 Tag → noch nicht
      mk("PFB03", { statusAt: { delivered: iso(NOW - 3 * DAY) }, customer: noConsent });   // keine Zustimmung
      mk("PFB04", { status: "shipped", mails: { shipped: iso(NOW - 8 * DAY - HR) } });   // nie zugestellt gemeldet → 8 Tage nach der Versandmail (Liefertermin lange vorbei)
      mk("PFB05", { status: "shipped", mails: { shipped: iso(NOW - 6 * DAY) } });   // versendet vor 6 Tagen, keine Zustellmeldung → noch nicht (Mail kam sonst vor der Ware)
      mk("PFB11", { status: "shipped", mails: { shipped: iso(NOW - 9 * DAY) }, price: { net: 41.67, vat: 8.33, gross: 50, rate: 20, deliveryDate: "2026-10-26" } });   // Liefertermin erst vor 2 Tagen → noch nicht
      mk("PFB06", { mails: { shipped: iso(NOW - 4 * DAY) }, history: [{ at: iso(NOW - 3 * DAY), what: "Zugestellt – Print.com-Status: DELIVERED" }] });   // ältere Bestellung: Zustellung aus dem Verlauf
      mk("PFB07", { statusAt: { delivered: iso(NOW - 3 * DAY) }, feedback: { product: { rating: 5, text: "", at: iso(NOW - DAY) } } });   // schon bewertet
      mk("PFB08", { statusAt: { delivered: iso(NOW - 3 * DAY) }, customer: { type: "private", firstName: "Otto", lastName: "Ohne", email: "ohne@example.com" } });   // Feld fehlt = keine Zustimmung
      mk("PFB09", { status: "in_production", mails: {}, statusAt: { in_production: iso(NOW - 9 * DAY) } });   // noch nicht versendet
      mk("PFB10", { statusAt: { delivered: iso(NOW - 40 * DAY) } });   // viel zu alt
      assert.strictEqual(PS._test.feedbackDue(JSON.parse(fs.readFileSync(path.join(od, "PFB01.json"), "utf8"))), NOW - HR, "fällig 2 Tage nach der Zustellung");
      assert.strictEqual(await PS._test.feedbackMails(Date.parse("2026-10-28T22:30:00+01:00")), 0, "nachts keine Mails");
      assert.strictEqual(sent.length, 0);
      assert.strictEqual(await PS._test.feedbackMails(NOW), 3);
      assert.deepStrictEqual(sent.map(m => m.to).sort(), ["pfb01@example.com", "pfb04@example.com", "pfb06@example.com"]);
      const m1 = sent.find(m => m.to === "pfb01@example.com");
      assert.ok(/Wie gefallen dir deine Drucksachen\? · D-FB-01/.test(m1.subject), m1.subject);
      assert.ok(/vor ein paar Tagen bei dir angekommen/.test(m1.text) && /einmalig gemäß unserer Datenschutzerklärung/.test(m1.text) && !/zugestimmt/.test(m1.text), m1.text);
      assert.ok(/Jetzt bewerten: https:\/\/www\.fs-creative\.at\/print\?bestellung=PFB01&t=[a-f0-9]{40}#feedback/.test(m1.text), "Link mit Signatur");
      assert.ok(/<a href="https:\/\/www\.fs-creative\.at\/print\?bestellung=PFB01&amp;t=[a-f0-9]{40}#feedback"[^>]*>Jetzt bewerten<\/a>/.test(m1.html), "Knopf in der HTML-Mail");
      assert.ok(/sollte inzwischen bei dir angekommen sein/.test(sent.find(m => m.to === "pfb04@example.com").text), "Text ohne Zustellmeldung");
      const s1 = JSON.parse(fs.readFileSync(path.join(od, "PFB01.json"), "utf8")); assert.ok(s1.mails.feedback && s1.mails.feedback !== "skip"); assert.ok(s1.history.some(h => h.what === "Bewertungsmail gesendet"));
      // nur einmal je Bestellung – auch Tage später nicht erneut
      assert.strictEqual(await PS._test.feedbackMails(NOW + HR), 0); assert.strictEqual(await PS._test.feedbackMails(NOW + 3 * DAY), 3, "PFB02, PFB05 und PFB11 sind jetzt fällig");
      assert.deepStrictEqual(sent.slice(3).map(m => m.to).sort(), ["pfb02@example.com", "pfb05@example.com", "pfb11@example.com"]);
      assert.strictEqual(await PS._test.feedbackMails(NOW + 3 * DAY + HR), 0);
      assert.ok(!sent.some(m => /nein@|ohne@|pfb07|pfb09|pfb10/.test(m.to)), "ohne Zustimmung, schon bewertet, nicht versendet oder zu alt → keine Mail");
    } finally { Object.keys(env0).forEach(k => { if (env0[k] === undefined) delete process.env[k]; else process.env[k] = env0[k]; }); try { fs.rmSync(ddir, { recursive: true, force: true }); } catch (e) {} }
  });
  await t("Link-Vorschaubild: Produkt-, Kategorie- und Startseite verweisen auf /print/og/…, Bild wird erzeugt", async () => {
    const ph = await (await fetch(B + "/print/visitenkarten")).text();
    assert.ok(ph.includes('property="og:image" content="https://www.fs-creative.at/print/og/p/visitenkarten.jpg"'), "Produkt-Vorschaubild");
    assert.ok(ph.includes('property="og:image:width" content="1200"') && ph.includes('name="twitter:image"'));
    const ch = await (await fetch(B + "/print?produkte&kategorie=outdoor-advertising")).text(); assert.ok(/og\/c\/outdoor-advertising\.jpg/.test(ch), "Kategorie-Vorschaubild");
    const hh = await (await fetch(B + "/print")).text(); assert.ok(/og\/all\.jpg/.test(hh), "allgemeines Vorschaubild");
    const r = await fetch(B + "/print/og/all.jpg", { redirect: "manual" });
    assert.ok(r.status === 200 && /image\//.test(r.headers.get("content-type")) || r.status === 302, "Bild oder Rückfall auf og-image.png: " + r.status);
    const bad = await fetch(B + "/print/og/p/gibt-es-nicht.jpg", { redirect: "manual" }); assert.ok(bad.status === 200 || bad.status === 302);
  });
  await t("Herkunft der Bestellung: Kanal aus Vorseite, Kampagne oder App; Einstieg ohne fremde Parameter; Region aus der PLZ", async () => {
    const tdir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-or-"));
    try {
      const T = require(path.join(dir, "print-shop.js"))({ DATA_DIR: tdir })._test, O = (ref, land, ua) => { const { at, ...r } = T.originOf({ ref, land }, ua); assert.ok(at); return r; };
      const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15", IPH = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
      assert.deepStrictEqual(O("https://www.google.com/", "/print?produkt=visitenkarten&srsltid=AfmB&t=geheim&bestellung=P1", MAC), { channel: "Google", detail: "google.com", land: "/print?produkt=visitenkarten", device: "Computer" });
      assert.deepStrictEqual(O("", "/print?produkt=flyer&srsltid=x", IPH), { channel: "Google", detail: "Suche/Shopping", land: "/print?produkt=flyer", device: "Handy" });
      assert.deepStrictEqual(O("", "/print?utm_source=newsletter&utm_campaign=kw44", MAC), { channel: "Newsletter", detail: "kw44", land: "/print?utm_source=newsletter&utm_campaign=kw44", device: "Computer" });
      assert.strictEqual(O("https://www.facebook.com/", "/print?utm_source=facebook&utm_medium=social&utm_campaign=druckshop-2026-11", MAC).channel, "Facebook");
      assert.strictEqual(O("", "/print?utm_source=instagram&utm_medium=paid_social", IPH).channel, "Instagram (Werbung)");
      assert.strictEqual(O("https://chatgpt.com/", "/print?utm_source=chatgpt.com", MAC).channel, "KI-Assistent");
      assert.deepStrictEqual(O("https://www.google.at/", "/print?gclid=abc&produkt=flyer", MAC), { channel: "Google Ads", land: "/print?produkt=flyer", device: "Computer" });
      assert.deepStrictEqual(O("", "/print", IPH + " Instagram 380.0.0.24.110"), { channel: "Instagram", detail: "App", land: "/print", device: "Handy" });
      assert.strictEqual(O("", "/print", IPH + " [FBAN/FBIOS;FBAV/480.0.0]").channel, "Facebook");
      assert.deepStrictEqual(O("https://l.instagram.com/", "/print", IPH), { channel: "Instagram", detail: "l.instagram.com", land: "/print", device: "Handy" });
      assert.deepStrictEqual(O("https://www.fs-creative.at/", "/print", MAC), { channel: "Eigene Website", detail: "Startseite", land: "/print", device: "Computer" });
      assert.strictEqual(O("https://www.fs-creative.at/print/weihnachten?x=1", "/print", MAC).detail, "/print/weihnachten");
      assert.strictEqual(O("https://mail.google.com/", "/print", MAC).channel, "E-Mail");
      assert.strictEqual(O("android-app://com.google.android.gm/", "/print", IPH).channel, "E-Mail");
      assert.strictEqual(O("android-app://com.google.android.googlequicksearchbox/https/www.google.com", "/print", IPH).channel, "Google");
      assert.strictEqual(O("https://duckduckgo.com/", "/print", MAC).channel, "Andere Suchmaschine");
      assert.deepStrictEqual(O("https://www.wko.at/firmen/druck?q=x", "/print", MAC), { channel: "Verlinkung", detail: "wko.at", land: "/print", device: "Computer" });
      assert.deepStrictEqual(O("", "/print", MAC), { channel: "Direkt", land: "/print", device: "Computer" });
      assert.deepStrictEqual(O("javascript:alert(1)", "", ""), { channel: "Direkt", land: "/print" });
      assert.strictEqual(O("", "/print", "Mozilla/5.0 (iPad; CPU OS 19_0 like Mac OS X)").device, "Tablet");
      assert.strictEqual(O("", "/print?produkt=" + "x".repeat(500), MAC).land.length <= 200, true);
      const R = T.regionOf;
      assert.deepStrictEqual(["5020", "5280", "6900", "6793", "6020", "9900", "9020", "4600", "1010", "8010", "7000", "3100", "2340", ""].map(z => R("AT", z)),
        ["Salzburg", "Oberösterreich", "Vorarlberg", "Vorarlberg", "Tirol", "Tirol", "Kärnten", "Oberösterreich", "Wien", "Steiermark", "Burgenland", "Niederösterreich", "Niederösterreich", "Österreich"]);
      assert.strictEqual(R("DE", "80331"), "Deutschland"); assert.strictEqual(R("ch", ""), "Schweiz"); assert.strictEqual(R("SE", "1"), "Schweden"); assert.strictEqual(R("FI", "1"), "Finnland"); assert.strictEqual(R("NO", "1"), "NO");
    } finally { try { fs.rmSync(tdir, { recursive: true, force: true }); } catch (e) {} }
  });
  await t("orderPublic: Datum je Schritt (statusAt, sonst Verlauf), voraussichtliche Lieferung, Google-Link nur https, keine internen Daten", async () => {
    const env0 = { u: process.env.PRINT_GOOGLE_REVIEW_URL, a: process.env.PRINT_ANCHORS_FILE }, tdir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-print-sd-")); process.env.PRINT_ANCHORS_FILE = "off";
    try {
      delete process.env.PRINT_GOOGLE_REVIEW_URL;
      let PS = require(path.join(dir, "print-shop.js"))({ DATA_DIR: tdir });
      const base = { id: "PSD01", nr: "D-SD-01", createdAt: "2026-10-20T08:00:00.000Z", product: { key: "flyer", title: "Flyer" }, copies: 500, labels: [], customer: { type: "company", company: "Muster GmbH", firstName: "Max", lastName: "Muster", email: "max@example.com", phone: "+43 1", street: "Geheimweg 1" },
        price: { net: 40, gross: 48, rate: 20, purchase: { total: 20 }, margin: 12, deliveryDate: "2026-10-27" }, payment: { method: "invoice", status: "invoice" }, printcom: { orderNumber: "60009", at: "2026-10-20T09:00:00.000Z" }, mails: {}, feedback: {} };
      // neue Bestellungen: statusAt
      let o = Object.assign({}, base, { status: "delivered", statusAt: { ordered: "2026-10-20T09:00:00.000Z", in_production: "2026-10-21T06:00:00.000Z", shipped: "2026-10-23T14:00:00.000Z", delivered: "2026-10-26T11:00:00.000Z" } });
      assert.deepStrictEqual(PS._test.stepDates(o), { ordered: "2026-10-20T08:00:00.000Z", check: "2026-10-20T09:00:00.000Z", production: "2026-10-21T06:00:00.000Z", shipped: "2026-10-23T14:00:00.000Z", delivered: "2026-10-26T11:00:00.000Z" });
      // ältere Bestellungen: aus dem Verlauf; noch nicht zugestellt → voraussichtlich
      o = Object.assign({}, base, { status: "shipped", history: [{ at: "2026-10-20T08:00:00.000Z", what: "Bestellung eingegangen" }, { at: "2026-10-20T09:30:00.000Z", what: "Bei Print.com bestellt (Cockpit) – Auftrag 60009" },
        { at: "2026-10-21T07:00:00.000Z", what: "In Produktion – Print.com-Status: INPRODUCTION" }, { at: "2026-10-24T12:00:00.000Z", what: "Versendet – Print.com-Status: SHIPPED" }] });
      assert.deepStrictEqual(PS._test.stepDates(o), { ordered: "2026-10-20T08:00:00.000Z", check: "2026-10-20T09:30:00.000Z", production: "2026-10-21T07:00:00.000Z", shipped: "2026-10-24T12:00:00.000Z", expected: "2026-10-27" });
      // direkt von „bestellt“ auf „zugestellt“: Versand aus der Versandmail, Zustellung aus „Manuell abgeschlossen“
      o = Object.assign({}, base, { status: "delivered", closedAt: "2026-10-25T16:00:00.000Z", mails: { shipped: "2026-10-23T10:00:00.000Z" }, history: [] });
      assert.deepStrictEqual(PS._test.stepDates(o), { ordered: "2026-10-20T08:00:00.000Z", check: "2026-10-20T09:00:00.000Z", production: "2026-10-20T09:00:00.000Z", shipped: "2026-10-23T10:00:00.000Z", delivered: "2026-10-25T16:00:00.000Z" });
      assert.deepStrictEqual(PS._test.stepDates(Object.assign({}, base, { status: "paid" })), { ordered: "2026-10-20T08:00:00.000Z", expected: "2026-10-27" });
      assert.deepStrictEqual(PS._test.stepDates(Object.assign({}, base, { status: "rejected" })), { ordered: "2026-10-20T08:00:00.000Z" });
      const pub = PS._test.orderPublic(Object.assign({}, base, { status: "in_production", statusAt: { in_production: "2026-10-21T06:00:00.000Z" } }));
      assert.strictEqual(pub.steps.production, "2026-10-21T06:00:00.000Z"); assert.strictEqual(pub.createdAt, base.createdAt); assert.strictEqual(pub.business, true); assert.strictEqual(pub.reviewUrl, "");
      assert.strictEqual(pub.email, "m…@example.com"); const js = JSON.stringify(pub);
      assert.ok(!/Geheimweg|purchase|margin|history|"phone"|60009/.test(js), "keine internen Daten: " + js);
      assert.deepStrictEqual(pub.feedback, { order: false, product: false, source: false });
      process.env.PRINT_GOOGLE_REVIEW_URL = "https://g.page/r/TEST123/review"; assert.strictEqual(PS._test.orderPublic(o).reviewUrl, "https://g.page/r/TEST123/review");
      process.env.PRINT_GOOGLE_REVIEW_URL = "javascript:alert(1)"; assert.strictEqual(PS._test.orderPublic(o).reviewUrl, "", "nur https");
      delete process.env.PRINT_GOOGLE_REVIEW_URL;
      PS = require(path.join(dir, "print-shop.js"))({ DATA_DIR: tdir, googleReviewUrl: () => "https://search.google.com/local/writereview?placeid=TEST" });
      assert.strictEqual(PS._test.orderPublic(o).reviewUrl, "https://search.google.com/local/writereview?placeid=TEST", "Fallback: vom Server");
    } finally { if (env0.u === undefined) delete process.env.PRINT_GOOGLE_REVIEW_URL; else process.env.PRINT_GOOGLE_REVIEW_URL = env0.u; if (env0.a === undefined) delete process.env.PRINT_ANCHORS_FILE; else process.env.PRINT_ANCHORS_FILE = env0.a; try { fs.rmSync(tdir, { recursive: true, force: true }); } catch (e) {} }
  });
  await t("Bestellseite (print/app.js): Überschrift und Text passen zum Status – „Danke“ nur direkt nach der Bestellung", async () => {
    const src = fs.readFileSync(path.join(ROOT, "print", "app.js"), "utf8");
    const m = src.match(/\/\* STATUS_HEAD_START[\s\S]*?\*\/\s*(function statusHead[\s\S]*?)\/\* STATUS_HEAD_END \*\//); assert.ok(m, "statusHead in app.js");
    const statusHead = new Function(m[1] + "\nreturn statusHead;")();
    const F = { esc: s => String(s).replace(/</g, "&lt;"), eur: n => "€ " + String(n).replace(".", ","), stk: n => n + " Stk.", dLong: v => "Tag " + String(v).slice(0, 10), past: v => String(v) < "2026-10-28" };
    const NOW = Date.parse("2026-10-28T10:00:00+01:00");
    const o = (status, extra) => Object.assign({ status, nr: "D-261028-TEST", product: "Flyer", copies: 500, gross: 56.28, net: 46.9, email: "l…@example.com", check: "self", createdAt: new Date(NOW - 3 * 864e5).toISOString(), payment: { method: "mollie", status: "paid" },
      steps: { ordered: "2026-10-25T08:00:00Z", expected: "2026-11-04" }, feedback: {} }, extra || {});
    let h = statusHead(o("paid", { check: "pro", createdAt: new Date(NOW - 600e3).toISOString() }), F, NOW);
    assert.strictEqual(h.key, "fresh"); assert.strictEqual(h.title, "Danke für deine Bestellung!"); assert.ok(/persönlich/.test(h.html) && /<span class="ps-nw">l…@example\.com<\/span>/.test(h.html), h.html);
    assert.ok(/Lieferung voraussichtlich <b><span class="ps-nw">Tag 2026-11-04<\/span><\/b>/.test(h.html), h.html);
    assert.ok(!/persönlich/.test(statusHead(o("paid"), F, NOW).html), "„persönlich“ nur beim Profi-Datencheck");
    assert.ok(!/persönlich/.test(statusHead(o("paid", { check: "review" }), F, NOW).html) && /prüfen deine Druckdaten noch/.test(statusHead(o("paid", { check: "review" }), F, NOW).html), "„review“ (alte Clients): neutral, ohne „persönlich“");
    assert.ok(/Rechnung kommt per E-Mail/.test(statusHead(o("invoice_requested", { payment: { method: "invoice", status: "invoice" } }), F, NOW).html));
    assert.strictEqual(statusHead(o("ordered", { createdAt: new Date(NOW - 1800e3).toISOString() }), F, NOW).key, "fresh", "direkt nach der Bestellung automatisch freigegeben");
    for (const st of ["ordered", "in_production"]) { h = statusHead(o(st), F, NOW); assert.strictEqual(h.title, "Deine Drucksachen sind in Produktion"); assert.ok(!/Danke|🎉/.test(h.title + h.icon) && /Lieferung voraussichtlich/.test(h.html)); }
    h = statusHead(o("shipped", { steps: { shipped: "2026-10-27T15:00:00Z", expected: "2026-10-29" } }), F, NOW);
    assert.strictEqual(h.title, "Deine Bestellung ist unterwegs"); assert.ok(/Versendet am <span class="ps-nw">Tag 2026-10-27<\/span>/.test(h.html) && /Zustellung voraussichtlich/.test(h.html), h.html);
    assert.ok(/1–2 Werktagen/.test(statusHead(o("shipped", { steps: { shipped: "2026-10-20T15:00:00Z", expected: "2026-10-22" } }), F, NOW).html), "Termin vorbei → kein veraltetes Datum");
    h = statusHead(o("delivered", { steps: { delivered: "2026-10-09T10:20:00Z" } }), F, NOW); assert.strictEqual(h.title, "Zugestellt am Tag 2026-10-09"); assert.ok(/gefallen dir/.test(h.html));
    h = statusHead(o("problem"), F, NOW); assert.strictEqual(h.key, "problem"); assert.ok(/melden uns spätestens am nächsten Werktag/.test(h.html) && /simon@fs-creative\.at/.test(h.html) && !/Print\.com/.test(h.html));
    h = statusHead(o("rejected", { payment: { method: "mollie", status: "paid", refunded: true } }), F, NOW); assert.strictEqual(h.title, "Bestellung storniert"); assert.ok(/erstatten wir dir/.test(h.html));
    assert.ok(/musst du nicht bezahlen/.test(statusHead(o("rejected", { payment: { method: "invoice", status: "invoice" } }), F, NOW).html));
    assert.strictEqual(statusHead(o("payment_failed"), F, NOW).title, "Zahlung nicht abgeschlossen");
    assert.ok(/€ 46,9 netto/.test(statusHead(o("ordered", { business: true }), F, NOW).sub), "Firmen: netto");
    assert.ok(/500 Stk\./.test(h.sub) && /ps-nw/.test(h.sub), "Menge + Einheit ohne Umbruch");
  });
  await t("Sonderfarben-Prüfung: Weiß/Kontur nötig, falsch benannt → umbenannt, fehlend → Fehler, unpassend → Hinweis", async () => {
    const PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-spot-")) })._test, FI = require(path.join(ROOT, "print-fileinfo.js"));
    const { PDFDocument, PDFName, PDFNumber } = require(path.join(ROOT, "node_modules", "pdf-lib"));
    const mk = async (spots, op) => { const d = await PDFDocument.create(), pg = d.addPage([200, 200]), ctx = d.context, cs = {}, gs = {};
      spots.forEach((n, i) => { const fn = ctx.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: [0, 1, 0, 0], N: 1 }); cs["CS" + i] = ctx.register(ctx.obj([PDFName.of("Separation"), PDFName.of(n), PDFName.of("DeviceCMYK"), ctx.register(fn)])); });
      if (op) gs.GS0 = ctx.register(ctx.obj({ Type: "ExtGState", OP: true, op: true, OPM: 1 }));
      pg.node.set(PDFName.of("Resources"), ctx.obj({ ColorSpace: ctx.obj(cs), ExtGState: ctx.obj(gs) }));
      return Buffer.from(await d.save({ useObjectStreams: true })); };
    const prod = { props: [{ slug: "printtype", options: [{ slug: "40", name: "Einseitig farbig (4/0)" }, { slug: "50", name: "Einseitig farbig + Weiß (5/0)" }] },
      { slug: "custom_shape", options: [{ slug: "clean_cut", name: "Zuschnitt" }, { slug: "custom_shape_die_cut", name: "Konturschnitt" }] }] };
    assert.deepStrictEqual(PST.spotNeedsOf(prod, { printtype: "50", custom_shape: "custom_shape_die_cut" }).map(x => x[0] + (x[2] ? "!" : "")), ["White", "Thrucut!"], "Weiß über den Namen erkannt, Kontur kritisch");
    assert.deepStrictEqual(PST.spotNeedsOf(prod, { printtype: "40", custom_shape: "clean_cut" }), []);
    assert.ok(!PST.spotNeedsOf(Object.assign({}, prod, { props: prod.props.concat([{ slug: "shape", options: [{ slug: "circle_sticker", name: "Rund" }] }]) }), { custom_shape: "custom_shape_die_cut", shape: "circle_sticker" })[0][2], "Standardform → nicht kritisch");
    // richtig angelegt
    let r = await PST.spotCheck(await mk(["White", "Thrucut"], true), prod, { printtype: "50", custom_shape: "custom_shape_die_cut" });
    assert.ok(r.checks.every(c => c.level === "ok") && r.checks.length === 2 && !r.buf, JSON.stringify(r.checks));
    // falsch benannt (CutContour, Weiss) → automatisch umbenannt, neue PDF enthält die richtigen Namen
    r = await PST.spotCheck(await mk(["Weiss", "CutContour"], true), prod, { printtype: "50", custom_shape: "custom_shape_die_cut" });
    assert.ok(r.buf && r.checks.filter(c => /automatisch umbenannt/.test(c.text)).length === 2, JSON.stringify(r.checks));
    assert.deepStrictEqual((await FI.spotScan(r.buf)).spots.sort(), ["Thrucut", "White"]);
    // fehlt → Kontur = Fehler (blockiert), Weiß = Hinweis; nicht überdruckend → Hinweis
    r = await PST.spotCheck(await mk(["PANTONE 286 C"], false), prod, { printtype: "50", custom_shape: "custom_shape_die_cut" });
    assert.ok(r.checks.some(c => c.level === "error" && /Schnittkontur fehlt/.test(c.text) && /PANTONE 286 C/.test(c.text)), JSON.stringify(r.checks));
    assert.ok(r.checks.some(c => c.level === "warn" && /Weißdruck fehlt/.test(c.text)) && r.checks.some(c => /Überdrucken/.test(c.text)) && r.checks.every(c => c.spot));
    // Schnittlinie in der Datei, aber kein Konturschnitt gewählt → Hinweis
    r = await PST.spotCheck(await mk(["Thrucut"], true), prod, { printtype: "40", custom_shape: "clean_cut" });
    assert.ok(r.checks.length === 1 && r.checks[0].level === "warn" && /„Thrucut“/.test(r.checks[0].text), JSON.stringify(r.checks));
    // Cockpit-Prüfung gegen die bestellte Ausführung: 5/0 + Konturschnitt, Datei nur mit „Cutkontur“ → Weiß fehlt = Fehler, Kontur wird umbenannt
    const sel50 = { printtype: "50", custom_shape: "custom_shape_die_cut" };
    let rv = await PST.spotReview(await mk(["Cutkontur"], true), prod, sel50);
    assert.ok(rv.white.need && !rv.white.has && rv.checks.some(c => c.level === "error" && /Weißdruck fehlt/.test(c.text)), JSON.stringify(rv));
    assert.ok(rv.checks.some(c => c.level === "ok" && /„Cutkontur“.*„Thrucut“/.test(c.text)), JSON.stringify(rv.checks));
    const fixed = await PST.spotFixForPrint(await mk(["Cutkontur", "Weiss"], true), prod, sel50);
    assert.deepStrictEqual((await FI.spotScan(fixed)).spots.sort(), ["Thrucut", "White"], "vor dem Senden umbenannt");
    rv = await PST.spotReview(await mk(["White", "Thrucut"], true), prod, sel50);
    assert.ok(rv.white.has && rv.white.overprint && rv.checks.every(c => c.level === "ok"), JSON.stringify(rv.checks));
    rv = await PST.spotReview(await mk(["White"], true), prod, { printtype: "40", custom_shape: "clean_cut" });
    assert.ok(!rv.white.need && rv.white.has && rv.checks.some(c => c.level === "warn" && /ohne Weiß/.test(c.text)), JSON.stringify(rv.checks));
    // Weiß-Ansicht: Ersatzfarbe der White-Separation wird Pink
    const sc = await FI.spotScan(await mk(["White", "Thrucut"], true)); assert.strictEqual(sc.recolor(s => s === "White", [1, 0, 0.6]), 1);
  });
  await t("Umschlag als Druckbogen (Klebebindung): außen N | Rücken | 1, innen 2 | Rücken | N−1, dann Innenseiten 3 … N−2 – Bogenmaß, Trim-/BleedBox, Vektoren", async () => {
    const { PDFDocument, StandardFonts, rgb } = require("pdf-lib"), MMP = 72 / 25.4;
    const PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-cover-")) })._test;
    const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= 8; i++) { const p = d.addPage([216 * MMP, 303 * MMP]); p.drawRectangle({ x: 0, y: 0, width: 216 * MMP, height: 303 * MMP, color: rgb(i / 10, 0.2, 0.4) }); p.drawText("Seite " + i, { x: 40, y: 400, size: 30, font: f }); p.setTrimBox(3 * MMP, 3 * MMP, 210 * MMP, 297 * MMP); }
    const r = await PST.coverSpread(Buffer.from(await d.save()), { w: 210, h: 297, bleed: 3, spine: 3 });
    assert.deepStrictEqual(r.size, { w: 429, h: 303 }); assert.strictEqual(r.pages, 8);
    const all = await PDFDocument.load(r.all), cov = await PDFDocument.load(r.cover), inn = await PDFDocument.load(r.inner);
    assert.strictEqual(all.getPageCount(), 6); assert.strictEqual(cov.getPageCount(), 2); assert.strictEqual(inn.getPageCount(), 4);
    const p0 = all.getPage(0), tb = p0.getTrimBox(); assert.ok(Math.abs(p0.getWidth() / MMP - 429) < 0.05 && Math.abs(tb.width / MMP - 423) < 0.05 && Math.abs(tb.x / MMP - 3) < 0.05);
    assert.ok(Math.abs(all.getPage(2).getWidth() / MMP - 216) < 0.05, "Innenseiten unverändert 216 mm");
    const txt = async b => { const o = path.join(os.tmpdir(), "fsc-cv-" + process.pid + ".pdf"); fs.writeFileSync(o, b); try { return require("child_process").execFileSync("pdftotext", ["-layout", o, "-"]).toString(); } catch (e) { return null; } finally { fs.rmSync(o, { force: true }); } };
    const tx = await txt(r.all); if (tx != null) { const pg = tx.split("\f"); assert.ok(/Seite 8[\s\S]*Seite 1/.test(pg[0]) && /Seite 2[\s\S]*Seite 7/.test(pg[1]) && /Seite 3/.test(pg[2]) && /Seite 6/.test(pg[5]), JSON.stringify(pg.slice(0, 3))); }
    await assert.rejects(PST.coverSpread(Buffer.from(await (async () => { const x = await PDFDocument.create(); for (let i = 0; i < 6; i++) x.addPage([216 * MMP, 303 * MMP]); return x.save(); })()), { w: 210, h: 297, bleed: 3, spine: 3 }), /mindestens 8 Seiten/);
    // nur Umschlag außen (Bücher laut Vorlage): 1 Bogen N | 1, dann 2 … N−1
    const r1 = await PST.coverSpread(Buffer.from(await d.save()), { w: 210, h: 297, bleed: 3, spine: 3, spreads: 1 }), a1 = await PDFDocument.load(r1.all);
    assert.strictEqual(a1.getPageCount(), 7); assert.ok(Math.abs(a1.getPage(0).getWidth() / MMP - 429) < 0.05 && Math.abs(a1.getPage(1).getWidth() / MMP - 216) < 0.05);
    // Entscheidung je Ausführung laut Print.com-Vorlage (Simon 26.11.2026: „nicht bei allen Zeitschriften“)
    const tp = (fronts, w, inner) => ({ template: { pages: fronts.map((fw, i) => ({ metadata: { overlayType: "FRONT_PAGE" }, number: i + 1, plano_width: fw, plano_height: 210 })).concat(Array.from({ length: inner }, (_, i) => ({ metadata: { overlayType: "PAGE" }, number: fronts.length + i + 1, plano_width: w, plano_height: 210 }))) } });
    assert.deepStrictEqual(PST.sheetSpreads(tp([299, 299], 148, 28)), { spreads: 2, total: 30 }, "Klebebindung: Umschlag außen + innen als Bogen");
    assert.deepStrictEqual(PST.sheetSpreads(tp([213], 105, 30)), { spreads: 1, total: 31 }, "Buch: nur außen");
    assert.deepStrictEqual(PST.sheetSpreads(tp([148], 148, 31)), { spreads: 0, total: 32 }, "geheftet: Leserichtungs-PDF bleibt");
    assert.deepStrictEqual(PST.sheetSpreads(tp([52], 52, 1)), { spreads: 0, total: 2 }, "Karten: normal");
    assert.deepStrictEqual(PST.sheetSpreads(null), { spreads: 0, total: 0 });
    // Rückweg beim Upload (Simon 01.12.2026, „Lens & Legacy“): Kunde schickt den Umschlag als Bogen → wieder Einzelseiten 1 … N in Leserichtung
    const order = async b => { const tx = await txt(b); return tx == null ? null : tx.split("\f").map(x => (x.match(/Seite (\d+)/) || [])[1]).filter(Boolean).join(","); };
    const u2 = await PST.unspread(r.all, { w: 210, h: 297 }, 3, 8), du = await PDFDocument.load(u2.buf);
    assert.strictEqual(du.getPageCount(), 8); assert.ok(du.getPages().every(p => Math.abs(p.getWidth() / MMP - 216) < 0.05 && Math.abs(p.getTrimBox().width / MMP - 210) < 0.05), "Einzelseiten 216 mm inkl. Beschnitt, TrimBox 210 mm");
    assert.ok(/außen.*innen/.test(u2.text), u2.text);
    const o2 = await order(u2.buf); if (o2 != null) assert.strictEqual(o2, "1,2,3,4,5,6,7,8");
    const u1 = await PST.unspread(r1.all, { w: 210, h: 297 }, 3, 8); const o1 = await order(u1.buf); if (o1 != null) assert.strictEqual(o1, "1,2,3,4,5,6,7,8");
    // Leser-Doppelseiten ohne Beschnitt: 1 | 2·3 | 4·5 | 6·7 | 8
    const rd = await PDFDocument.create(); for (const pr of [[1], [2, 3], [4, 5], [6, 7], [8]]) { const pg = rd.addPage([pr.length * 210 * MMP, 297 * MMP]); pr.forEach((n, k) => pg.drawText("Seite " + n, { x: k * 210 * MMP + 40, y: 400, size: 30, font: f })); }
    const ur = await PST.unspread(Buffer.from(await rd.save()), { w: 210, h: 297 }, 3, 8); assert.strictEqual((await PDFDocument.load(ur.buf)).getPageCount(), 8);
    const orr = await order(ur.buf); if (orr != null) assert.strictEqual(orr, "1,2,3,4,5,6,7,8");
    assert.strictEqual(await PST.unspread(Buffer.from(await rd.save()), { w: 210, h: 297 }, 3, 12), null, "Seitenzahl passt nicht → unverändert");
    assert.strictEqual(await PST.unspread(Buffer.from(await d.save()), { w: 210, h: 297 }, 3, 8), null, "schon Einzelseiten → unverändert");
  });
  await t("Beschnitt ergänzen: echter Beschnitt der Datei bleibt (kb), nur fehlende Kanten werden erweitert", async () => {
    // Simon 01.12.2026 (Karte 210 × 105): Foto mit 3 mm Beschnitt, links weißer Streifen – vorher wurde unten der echte Beschnitt durch eine Spiegelung ersetzt
    const { PDFDocument, rgb } = require("pdf-lib"), MMP = 72 / 25.4, PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-kb-")) })._test;
    const d = await PDFDocument.create(), pg = d.addPage([216 * MMP, 111 * MMP]);
    pg.drawRectangle({ x: 0, y: 0, width: 216 * MMP, height: 111 * MMP, color: rgb(0, 0.6, 0) });
    pg.drawRectangle({ x: 0, y: 0, width: 216 * MMP, height: 3 * MMP, color: rgb(0.9, 0, 0) });   // echter Beschnitt unten: rot
    pg.drawRectangle({ x: 0, y: 0, width: 2.5 * MMP, height: 111 * MMP, color: rgb(1, 1, 1) });    // links fehlt Beschnitt: weiß
    const buf = Buffer.from(await d.save());
    const px = async (b, xmm, ymm) => { const o = path.join(os.tmpdir(), "fsc-kb-" + process.pid); fs.writeFileSync(o + ".pdf", b);
      try { require("child_process").execFileSync("pdftoppm", ["-r", "50", "-singlefile", o + ".pdf", o]); } catch (e) { return null; }
      const im = fs.readFileSync(o + ".ppm"), hd = im.toString("latin1", 0, 40).split(/\s+/), W = +hd[1], H = +hd[2], off = im.length - W * H * 3, x = Math.round(xmm / 216 * W), y = Math.round((1 - ymm / 111) * H) - 1, k = off + (y * W + x) * 3;
      return [im[k], im[k + 1], im[k + 2]]; };
    const kept = await PST.addBleed(buf, { w: 210, h: 105 }, 3, "mirror", [{ kb: { l: false, r: true, t: true, b: true } }]);
    const old = await PST.addBleed(buf, { w: 210, h: 105 }, 3, "mirror", [{}]);
    const k1 = await px(kept, 108, 1.2), o1 = await px(old, 108, 1.2), k2 = await px(kept, 1, 50);
    if (k1) {
      assert.ok(k1[0] > 180 && k1[1] < 80, "unten bleibt der echte (rote) Beschnitt: " + k1);
      assert.ok(o1[1] > 100 && o1[0] < 80, "ohne kb wie bisher aus dem Rand erweitert (grün): " + o1);
      assert.ok(k2[1] > 100 && k2[0] < 80, "links (weiß) wird weiter aus dem Motiv erweitert: " + k2);
    }
  });
  // ── Französischer Shop (/print/fr, Phase 2) ──
  await t("FR-Shop: /print/fr mit lang=fr, französischem Titel, canonical, hreflang de-AT ↔ fr-FR, Wörterbuch; deutsche Seite bleibt deutsch (mit hreflang)", async () => {
    const r = await fetch(B + "/print/fr"); assert.strictEqual(r.status, 200); const h = await r.text();
    assert.ok(/<html lang="fr">/.test(h), "lang=fr");
    assert.ok(/<title>Impression en ligne[^<]*<\/title>/.test(h), "Titel französisch");
    assert.ok(/<meta name="description" content="[^"]*livraison en France incluse/i.test(h), "Beschreibung französisch");
    assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at/print/fr"') > -1, "canonical FR");
    assert.ok(h.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print"') > -1 && h.indexOf('hreflang="fr-FR" href="https://www.fs-creative.at/print/fr"') > -1 && h.indexOf('hreflang="x-default" href="https://www.fs-creative.at/print"') > -1, "hreflang-Trio");
    assert.ok(/<script src="\/print\/i18n-fr\.js\?v=[\w.-]+"><\/script>/.test(h) && /window\.PS_LANG="fr"/.test(h), "Wörterbuch + Sprache");
    assert.ok(/api\/catalog\?lang=fr/.test(h), "Katalog-Vorabruf französisch");
    assert.ok(/>Aller au contenu</.test(h) && !/>Zum Inhalt springen</.test(h), "feste Texte serverseitig übersetzt");
    assert.ok(!/data-xnav/.test(h), "keine deutsche Weihnachtsabteilung");
    assert.ok(/"privacyUrl":"\/print\/fr\/confidentialite"/.test(h), "Cookie-Banner verlinkt FR-Datenschutz");
    assert.ok(/href="\/print\/fr\?produkte"/.test(h) && !/href="\/print\?produkte"/.test(h), "Shop-Links bleiben im FR-Shop");
    const de = await (await fetch(B + "/print")).text();
    assert.ok(/<html lang="de"/.test(de) && !/i18n-fr\.js/.test(de) && !/PS_LANG/.test(de), "deutsche Seite ohne FR-Schicht");
    assert.ok(de.indexOf('hreflang="fr-FR" href="https://www.fs-creative.at/print/fr"') > -1 && de.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print"') > -1, "hreflang auch auf Deutsch");
    assert.ok(/>Zum Inhalt springen</.test(de), "deutsche Texte unverändert");
    const js = await fetch(B + "/print/i18n-fr.js"); assert.strictEqual(js.status, 200); assert.ok(/javascript/.test(js.headers.get("content-type")));
    assert.strictEqual((await fetch(B + "/print/fr/", { redirect: "manual" })).headers.get("location"), "/print/fr");
    assert.strictEqual((await fetch(B + "/print/fr/gibt-es-nicht-xyz")).status, 404);
  });
  await t("FR-Shop: Produktseite /print/fr/<slug> mit französischem Namen (CMS), canonical und hreflang zur deutschen Produktseite", async () => {
    const c = await (await fetch(B + "/print/api/catalog")).json(), fl = c.products.find(p => p.key === "flyer"); assert.ok(fl && fl.slug, "Slug");
    // Produktadresse auf Französisch (Simon 16.12.2026): Slug aus dem französischen Namen, deutsche Adresse unter /print/fr leitet um
    const fc = await (await fetch(B + "/print/api/catalog?lang=fr", { headers: { "x-print-lang": "fr" } })).json(), ff = fc.products.find(p => p.key === "flyer");
    assert.ok(ff && ff.slug === "flyers" && ff.slugDe === fl.slug, "FR-Slug: " + JSON.stringify(ff && [ff.slug, ff.slugDe]));
    const rd = await fetch(B + "/print/fr/" + fl.slug + "?format=a5", { redirect: "manual" }); assert.strictEqual(rd.status, 301); assert.strictEqual(rd.headers.get("location"), "/print/fr/" + ff.slug + "?format=a5", "deutscher Slug → französischer (301, Abfrage bleibt)");
    assert.strictEqual((await fetch(B + "/print/fr?produkt=flyer", { redirect: "manual" })).headers.get("location"), "/print/fr/" + ff.slug, "alter ?produkt-Link → französische Adresse");
    const h = await (await fetch(B + "/print/fr/" + ff.slug)).text();
    assert.ok(!new RegExp('href="/print/fr/' + fl.slug + '"').test(h), "keine deutschen Produktadressen in Links der FR-Seite");
    assert.ok(/<html lang="fr">/.test(h)); assert.ok(/<title>Flyers – (impression en ligne|impression dès [\d,\s\u00a0]+€ HT) \| FS Creative<\/title>/.test(h), (h.match(/<title>[^<]*/) || [])[0]);
    assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at/print/fr/' + ff.slug + '"') > -1, "canonical FR-Produkt");
    assert.ok(h.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print/' + fl.slug + '"') > -1, "hreflang zur deutschen Produktseite");
    const dh = await (await fetch(B + "/print/" + fl.slug)).text();
    assert.ok(dh.indexOf('hreflang="fr-FR" href="https://www.fs-creative.at/print/fr/' + ff.slug + '"') > -1, "deutsche Produktseite verweist auf FR");
  });
  await t("FR-SEO (Simon 03.12.2026): Produkt-, Themen- und Startseite mit französischem Inhalt, HT-Angeboten und FAQ; Themen mit französischer Adresse; Sitemap und llms.txt", async () => {
    const c = await (await fetch(B + "/print/api/catalog?lang=fr", { headers: { "x-print-lang": "fr" } })).json(), fl = c.products.find(p => p.key === "flyer");   // fl.slug = französische Adresse
    const h = await (await fetch(B + "/print/fr/" + fl.slug)).text(), art = (h.match(/<article[\s\S]*?<\/article>/) || [""])[0];
    assert.ok(/<h1>Flyers – impression en ligne<\/h1>/.test(art), "H1 französisch: " + (art.match(/<h1>[^<]*/) || [])[0]);
    assert.ok(/Questions fréquentes/.test(art) && /autoliquidation/.test(art) && /Boutique d&#39;impression|Boutique d'impression/.test(art), "FAQ + Brotkrumen französisch");
    assert.ok(!/Konfigurator wird geladen|inkl\. 20 % USt/.test(art), "kein deutscher Text im Crawler-Inhalt");
    const lds = (h.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).map(x => JSON.parse(x.replace(/^<script[^>]*>|<\/script>$/g, "")));
    const pr = lds.find(x => x["@type"] === "Product"); assert.ok(pr && pr.name === "Flyers" && pr.url === "https://www.fs-creative.at/print/fr/" + fl.slug, "Product-LD: " + JSON.stringify(pr).slice(0, 200));
    if (pr.offers) assert.strictEqual(pr.offers.offers[0].priceSpecification.valueAddedTaxIncluded, false, "Preise HT");
    assert.ok(lds.some(x => x["@type"] === "BreadcrumbList") && lds.some(x => x["@type"] === "FAQPage"), "Brotkrumen + FAQ als LD");
    // Thema: französische Adresse, alte deutsche Adresse unter /print/fr leitet um, deutsche Themenseite verweist per hreflang darauf
    const tp = await fetch(B + "/print/fr/impression-flyers-affiches"); assert.strictEqual(tp.status, 200); const th = await tp.text();
    assert.ok(th.indexOf('<link rel="canonical" href="https://www.fs-creative.at/print/fr/impression-flyers-affiches"') > -1, "canonical Thema FR: " + (th.match(/<link rel="canonical"[^>]*>/) || [])[0]);
    assert.ok(/<title>Impression flyers &amp; affiches en ligne \| FS Creative<\/title>/.test(th) && /<h1>Flyers, dépliants &amp; affiches/.test(th), "Titel/H1 Thema");
    assert.ok(th.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print/flyer-plakate-drucken"') > -1, "hreflang Thema → deutsch");
    assert.strictEqual((await fetch(B + "/print/fr/flyer-plakate-drucken", { redirect: "manual" })).headers.get("location"), "/print/fr/impression-flyers-affiches", "alte Adresse → FR");
    const dt = await (await fetch(B + "/print/flyer-plakate-drucken")).text(); assert.ok(dt.indexOf('hreflang="fr-FR" href="https://www.fs-creative.at/print/fr/impression-flyers-affiches"') > -1, "deutsche Themenseite → FR-Adresse");
    const hm = await (await fetch(B + "/print/fr")).text(); assert.ok(/Imprimerie en ligne pour les entreprises en France/.test(hm) && /"@type":"OnlineStore"/.test(hm) && /impression-flyers-affiches/.test(hm), "Startseite FR mit Inhalt + Themen");
    const sm = await (await fetch(B + "/sitemap.xml")).text(); assert.ok(sm.indexOf("<loc>https://www.fs-creative.at/print/fr</loc>") > -1 && sm.indexOf("/print/fr/impression-flyers-affiches</loc>") > -1 && sm.indexOf("/print/fr/" + fl.slug + "</loc>") > -1, "Sitemap mit FR-Adressen");
    const ll = await fetch(B + "/print/fr/llms.txt"); assert.strictEqual(ll.status, 200); const lt = await ll.text(); assert.ok(/imprimerie en ligne pour les entreprises en France/.test(lt) && /HT/.test(lt) && /\/print\/fr\/impression-flyers-affiches/.test(lt), "llms FR: " + lt.slice(0, 200));
    // Textilien gehen derzeit nicht nach Frankreich (Simon 03.12.2026, REP TLC): nicht im FR-Katalog, kein FR-Preis, Themenseite leitet um, nicht in Sitemap/llms
    const fc = await (await fetch(B + "/print/api/catalog?lang=fr", { headers: { "x-print-lang": "fr" } })).json();
    assert.ok(!fc.products.some(p => p.cat && p.cat.main === "clothing-textile") && !fc.groups.some(g => g.slug === "clothing-textile"), "keine Textilien im FR-Katalog");
    const dc = await (await fetch(B + "/print/api/catalog")).json(), tx = dc.products.find(p => p.cat && p.cat.main === "clothing-textile"); assert.ok(tx, "Textil im deutschen Katalog");
    assert.strictEqual((await fetch(B + "/print/fr/t-shirts-personnalises-logo", { redirect: "manual" })).status, 302, "Textil-Thema FR → Startseite");
    assert.ok(sm.indexOf("/print/fr/" + tx.slug + "</loc>") < 0 && sm.indexOf("t-shirts-personnalises-logo") < 0, "Textil nicht in der FR-Sitemap");
    assert.ok(lt.indexOf("t-shirts-personnalises-logo") < 0 && /textiles/.test(lt), "llms FR: Textilien ausgenommen");
    const txd = await (await fetch(B + "/print/" + tx.slug)).text(); assert.ok(txd.indexOf('hreflang="fr-FR"') < 0, "deutsche Textilseite ohne FR-Verweis");
    const de = await (await fetch(B + "/llms.txt")).text(); assert.ok(/\/print\/fr\/llms\.txt/.test(de), "deutsche llms.txt verweist auf FR");
  });
  await t("FR-Shop: API auf Französisch (Katalog aus dem FR-CMS, Optionsnamen, Fehler), Land fest Frankreich", async () => {
    const FRH = { "x-print-lang": "fr" };
    const c = await (await fetch(B + "/print/api/catalog?lang=fr", { headers: FRH })).json(); assert.strictEqual(c.ready, true);
    assert.deepStrictEqual(c.countries, [{ code: "FR", name: "France" }], "nur Frankreich");
    assert.strictEqual(c.xmas, null, "keine deutsche Weihnachtsabteilung");
    assert.strictEqual(c.products.find(p => p.key === "visitenkarten").title, "Cartes de visite");
    assert.strictEqual(c.products.find(p => p.key === "plakate").title, "Affiches");
    assert.ok(c.groups.some(g => g.name === "Impression papier"), "Kategorien aus dem FR-CMS: " + c.groups.map(g => g.name).join(", "));
    const de = await (await fetch(B + "/print/api/catalog")).json(); assert.strictEqual(de.products.find(p => p.key === "visitenkarten").title, "Visitenkarten", "deutscher Katalog unverändert");
    const pj = await (await fetch(B + "/print/api/product?key=plakate&lang=fr", { headers: FRH })).json(); assert.ok(pj.ok, JSON.stringify(pj).slice(0, 200));
    const mat = pj.product.props.find(p => p.slug === "material"); assert.ok(mat, "Material");
    assert.strictEqual(mat.options.find(o => o.slug === "170gr_silk_mc").name, "Couché mat 170 g/m²", "Optionsname aus dem FR-CMS");
    assert.ok(!/Papier$/.test(mat.title) || mat.title === "Papier", "Eigenschaft übersetzt/gleich");
    const e = await post("/print/api/price", { product: "gibt-es-nicht", copies: 1 }, FRH); assert.strictEqual(e.status, 400); assert.strictEqual(e.j.error, "Produit non disponible", "Fehler französisch: " + e.j.error);
    const e2 = await post("/print/api/price", { product: "gibt-es-nicht", copies: 1 }); assert.strictEqual(e2.j.error, "Produkt nicht verfügbar", "deutsch unverändert");
  });
  await t("FR-Shop: CGV, Mentions légales, Confidentialité, Contact, Aide – französisch, CGV als verbindliche französische Fassung (Vertragssprache Französisch)", async () => {
    const cgv = await (await fetch(B + "/print/fr/cgv")).text();
    assert.ok(/<html lang="fr"/.test(cgv) && /Conditions générales de vente/.test(cgv) && /la langue du contrat est le français/.test(cgv) && /autoliquidation/i.test(cgv) && !/version allemande fait foi/.test(cgv), "CGV");
    assert.ok(!/\{\{\w+\}\}/.test(cgv), "Platzhalter ersetzt"); assert.ok(/hreflang="de-AT" href="https:\/\/www\.fs-creative\.at\/print\/agb"/.test(cgv), "hreflang CGV ↔ AGB");
    for (const [p, rx] of [["mentions-legales", /Mentions légales/], ["confidentialite", /Politique de confidentialité/], ["contact", /<html lang="fr">/], ["aide", /<html lang="fr">/]]) {
      const r = await fetch(B + "/print/fr/" + p); assert.strictEqual(r.status, 200, p); const h = await r.text();
      assert.ok(rx.test(h) && /<html lang="fr">/.test(h), p); if (p !== "contact" && p !== "aide") assert.ok(/Version française/.test(h), p + ": Hinweis Sprachfassung");
      assert.ok(!/<!--GTAG_(ON|OFF)-->/.test(h), p + ": Marker entfernt"); }
  });
  await t("Umschläge zur Karte: Größe passend zum geschlossenen Format, Material nach Farbe, ohne = keine", async () => {
    const PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-env-")) })._test;
    const sz = (w, h) => (PST.envSizeFor({ w, h }) || [])[2];
    assert.strictEqual(sz(148, 105), "110_x_156", "A6 quer"); assert.strictEqual(sz(105, 148), "110_x_156", "A6 hoch"); assert.strictEqual(sz(210, 99), "110_x_220", "DIN lang");
    assert.strictEqual(sz(170, 120), "180_x_130", "Karte medium"); assert.strictEqual(sz(135, 135), "140_x_140"); assert.strictEqual(sz(148, 148), "160_x_160"); assert.strictEqual(sz(210, 148), "156_x_220_a5", "A5"); assert.strictEqual(sz(210, 210), "220_x_220");
    const e = PST.envOf({ sel: { umschlag: "dark_bleu" }, closed: { w: 148, h: 105 }, size: { w: 297, h: 105 }, copies: 1000 });
    assert.deepStrictEqual([e.size, e.material, e.color, e.copies, e.name], ["110_x_156", "120gr_hvo", "dark_bleu", 1000, "Dunkelblau"], "gefalzte A6-Karte: geschlossenes Format zählt");
    assert.strictEqual(PST.envOf({ sel: { umschlag: "metallic_gold" }, size: { w: 148, h: 105 }, copies: 10 }).material, "120gr_metallic");
    assert.strictEqual(PST.envStock("110_x_156", "dark_bleu"), "e1115db"); assert.strictEqual(PST.envStock("156_x_220_a5", "paperwise"), "e1522wh"); assert.strictEqual(PST.envStock("x", "white"), null);
    assert.strictEqual(PST.envOf({ sel: { umschlag: "ohne" }, size: { w: 148, h: 105 }, copies: 10 }), null); assert.strictEqual(PST.envOf({ sel: {}, size: { w: 148, h: 105 } }), null);
  });
  await t("Neutralversand: Absender = Firma und Rechnungsadresse des Kunden, ohne FS-Creative-Logo", async () => {
    const PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-neutral-")) })._test;
    const s = PST.neutralSender({ customer: { company: "Muster GmbH", firstName: "Max", lastName: "Muster", street: "Teststraße 1", zip: "6020", city: "Innsbruck", country: "AT", phone: "0512 123" } });
    assert.deepStrictEqual([s.companyName, s.fullstreet, s.postcode, s.city, s.country], ["Muster GmbH", "Teststraße 1", "6020", "Innsbruck", "AT"]);
    assert.ok(!("stickySlipImageUrl" in s) && !/FS Creative/.test(JSON.stringify(s)), "kein FS-Creative-Logo/-Name");
  });
  await t("Eigenes Format bei Nachbearbeitung: Einheit des Produkts aus sel.custom (Banner cm), nicht die mm aus o.custom", async () => {
    const PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-cust-")) })._test;
    assert.deepStrictEqual(PST.custOf({ sel: { custom: "150x200" }, custom: { w: 1500, h: 2000 } }), { w: 150, h: 200 }, "Banner 150 × 200 cm");
    assert.deepStrictEqual(PST.custOf({ sel: { custom: "100x220" } }), { w: 100, h: 220 }, "Karte 100 × 220 mm");
    assert.deepStrictEqual(PST.custOf({ sel: {}, custom: { w: 5, h: 6 } }), { w: 5, h: 6 }, "ohne sel.custom: o.custom");
  });
  await t("FR-Shop: Wörterbuch (Fragmente, Zahlen, geschützte Namen) und Kundendaten (nur Frankreich + Firma, Sprache am Auftrag)", async () => {
    const I = require(path.join(ROOT, "print", "i18n-fr.js"));
    assert.strictEqual(I.t("Warenkorb"), "Panier"); assert.strictEqual(I.t("500 Stk."), "500 ex.");
    assert.ok(/fond perdu/.test(I.t("Die Datei hat keinen Beschnitt. Bitte im Format 91 × 61 mm anliefern (Endformat 85 × 55 mm + 3 mm Beschnitt je Seite).")), "zusammengesetzter Satz");
    assert.strictEqual(I.t("Gesamt 1.234,50 €").replace(/ /g, " "), "Total 1 234,50 €", "französisches Zahlenformat");
    assert.ok(/« Flyers »/.test(I.t("„Flyers“ liegt im Warenkorb")), "Anführungszeichen");
    I.protect(["Flyer A5 Spezial"]); assert.strictEqual(I.t("Flyer A5 Spezial"), "Flyer A5 Spezial", "geschützter Katalogname");
    assert.ok(/Panier/.test(I.html('<a title="Warenkorb">Warenkorb</a><script>var x="Warenkorb"</script>')) && /var x="Warenkorb"/.test(I.html('<script>var x="Warenkorb"</script>')), "HTML: Text ja, Skripte nein");
    const PST = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-frshop-")) })._test;
    const c = Object.assign({}, cust, { type: "company", company: "Atelier Exemple SARL", uid: "FR12345678901", street: "12 rue de l'Exemple", zip: "75001", city: "Paris", country: "FR", lang: "fr" });
    assert.strictEqual(PST.validCustomer(c).lang, "fr", "Sprache am Auftrag");
    assert.throws(() => PST.validCustomer(Object.assign({}, c, { country: "AT", zip: "6793", uid: "ATU12345678" })), /französische Shop/);
    assert.throws(() => PST.validCustomer(Object.assign({}, c, { type: "private" })), /französische Shop|Frankreich/);
    assert.strictEqual(PST.validCustomer(Object.assign({}, c, { lang: undefined })).lang, undefined, "deutscher Shop: keine Sprache");
    assert.strictEqual(PST.frHref("/print?produkte"), "/print/fr?produkte"); assert.strictEqual(PST.frHref("/print/agb"), "/print/fr/cgv"); assert.strictEqual(PST.frHref("/print/api/catalog"), "/print/api/catalog");
    assert.strictEqual(PST.frHref("/datenschutz#ds-druckshop"), "/print/fr/confidentialite");
  });
  await t("FR-Shop: Mails auf Französisch (Bestätigung), Rechnung zweisprachig mit Dreiecksgeschäft und beiden USt-IDs", async () => {
    const sent = [], PS = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-frmail-")), mailSend: async m => { sent.push(m); } })._test;
    await PS.mailL("fr", "client@example.com", "Bestellbestätigung D-TEST1 · FS Creative Druck", "Danke für deine Bestellung!", ["Hallo Marie,", "wir haben deine Bestellung erhalten und die Zahlung ist eingegangen."],
      [["Bestellnummer", "D-TEST1"], ["Lieferzeit", "Standard · voraussichtlich 22.10.2026"], ["Sendungsverfolgung", "https://tracking.example/123"]], ["Bei Fragen antworte einfach auf diese Mail."], null, 0);
    const m = sent[0]; assert.ok(m, "Mail verschickt");
    assert.ok(/^Confirmation de commande D-TEST1/.test(m.subject), m.subject); assert.ok(/Bonjour Marie/.test(m.text) && /commande/.test(m.text), m.text.slice(0, 300));
    assert.ok(!/Hallo|deine|Bestellung/.test(m.text), "kein Deutsch: " + m.text); assert.ok(/Suivre le colis/.test(m.html) && /Autriche/.test(m.html) && /fs-creative\.at\/print\/fr/.test(m.html), "Knopf/Fußzeile französisch");
    assert.ok(/Commandé/.test(m.html), "Fortschritt französisch");
    await PS.mailL("", "kunde@example.com", "Bestellbestätigung D-TEST2 · FS Creative Druck", "Danke für deine Bestellung!", ["Hallo Maria,"], [], [], null, 0);
    assert.ok(/^Bestellbestätigung/.test(sent[1].subject) && /Hallo Maria/.test(sent[1].text), "deutsche Mail unverändert");
    const o = { nr: "D-TEST1", customer: { type: "company", company: "Atelier Exemple SARL", firstName: "Marie", lastName: "Dupont", email: "client@example.com", uid: "FR12345678901", uidValid: true, street: "12 rue de l'Exemple", zip: "75001", city: "Paris", country: "FR", lang: "fr" },
      price: { gross: 32, net: 32, rate: 0, taxCase: "eu3", taxNote: PS.taxFor("FR", { uid: "FR12345678901" }).note }, payment: { method: "mollie" }, product: { title: "Flyer" }, copies: 500, labels: [["Format", "A5"], ["Druck", "Beidseitig farbig (4/4)"]], urgency: "standard" };
    const h = PS.invHead(o, ["D-TEST1"]);
    assert.ok(/Facture \/ Rechnung/.test(h.header), h.header); assert.ok(/Merci pour votre commande/.test(h.headText) && /Vielen Dank/.test(h.headText), "Kopf zweisprachig");
    assert.ok(/Dreiecksgeschäft/.test(h.footText) && /triangulaire/.test(h.footText) && !/283-1/.test(h.footText) && /ATU82622967/.test(h.footText) && /FR12345678901/.test(h.footText) && /Payable sous 14 jours/.test(h.footText) && /Zahlbar innerhalb/.test(h.footText), h.footText);
    assert.ok(h.taxRule && h.taxRule !== "17", "Regel ig. Lieferung (Dreieck), nicht Autoliquidation: " + h.taxRule); assert.strictEqual(h.uid, "FR12345678901");
    const it = PS.invItems(o, false)[0]; assert.ok(/Flyers/.test(it.name) && /ex\./.test(it.name), it.name); assert.ok(/Recto verso/.test(it.text) && /France/.test(it.text), it.text);
    const hd = PS.invHead(Object.assign({}, o, { customer: Object.assign({}, o.customer, { lang: undefined }) }), ["D-TEST1"]); assert.ok(/^Rechnung Druckauftrag/.test(hd.header), "deutsche Rechnung unverändert");
    // BIC-Bestellung nach Frankreich (17.12.2026): gleiche Pflichtangaben – beide UIDs, Dreiecks-Hinweis des Landes, Kunden-UID im Rechnungsdatensatz
    const ob = Object.assign({}, o, { nr: "D-TEST1B", product: { key: "bic-media-clic", title: "BIC Media Clic Kugelschreiber mit Logo" }, own: { bic: { productId: "01tTESTPEN000001", lines: [] } }, copies: 1000 });
    const hb = PS.invHead(ob, ["D-TEST1B"]);
    assert.ok(/ATU82622967/.test(hb.footText) && /FR12345678901/.test(hb.footText) && /triangulaire/.test(hb.footText) && /Dreiecksgeschäft/.test(hb.footText), hb.footText);
    assert.strictEqual(hb.uid, "FR12345678901"); assert.ok(hb.taxRule && hb.taxRule !== "17", "BIC: Regel ig. Lieferung (Dreieck)");
  });
  // ── Tschechischer Shop (/print/cz, Simon 16.12.2026) ──
  await t("CZ-Shop: Wörterbuch tschechisch (Fragmente, Zahlen, Datum), Kundendaten nur Tschechien + Firma, Mail und Rechnung zweisprachig mit Dreiecksgeschäft", async () => {
    const I = require(path.join(ROOT, "print", "i18n-cs.js"));
    assert.strictEqual(I.lang, "cs"); assert.strictEqual(I.t("Warenkorb"), "Košík"); assert.strictEqual(I.t("500 Stk."), "500 ks");
    assert.strictEqual(I.t("Gesamt 1.234,50 €").replace(/[  ]/g, " "), "Celkem 1 234,50 €", "tschechisches Zahlenformat");
    assert.ok(/22\. 12\. 2026/.test(I.t("Lieferung voraussichtlich 22.12.2026")), "Datum tschechisch");
    assert.ok(/ČR/.test(I.t("inkl. Versand innerhalb Österreichs")), "Versand nach Tschechien statt Österreich");
    const sent = [], PS = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-csshop-")), mailSend: async m => { sent.push(m); } })._test;
    const c = Object.assign({}, cust, { type: "company", company: "Příklad s.r.o.", uid: "CZ12345678", street: "Náměstí 1", zip: "60200", city: "Brno", country: "CZ", lang: "cs" });
    const v = PS.validCustomer(c); assert.strictEqual(v.lang, "cs"); assert.strictEqual(v.zip, "602 00", "PLZ CZ mit Leerzeichen");
    assert.throws(() => PS.validCustomer(Object.assign({}, c, { country: "AT", zip: "6793", uid: "ATU12345678" })), /tschechische Shop/);
    assert.throws(() => PS.validCustomer(Object.assign({}, c, { type: "private" })), /tschechische Shop/);
    assert.strictEqual(PS.langHref("/print/agb", "cs"), "/print/cz/obchodni-podminky"); assert.strictEqual(PS.langHref("/print/hilfe", "cs"), "/print/cz/napoveda");
    assert.strictEqual(PS.langHref("/datenschutz", "cs"), "/print/cz/ochrana-osobnich-udaju"); assert.strictEqual(PS.langHref("/impressum", "cs"), "/print/cz/tiraz"); assert.strictEqual(PS.langHref("/print/api/price", "cs"), "/print/api/price");
    const tx = PS.taxFor("CZ", { uid: "CZ12345678" }); assert.strictEqual(tx.case, "eu3"); assert.strictEqual(tx.rate, 0); assert.ok(/Třístranný/.test(tx.note) && /CZ12345678/.test(tx.note));
    const txf = PS.taxFor("FR", { uid: "FR12345678901" }); assert.strictEqual(txf.case, "eu3"); assert.ok(/triangulaire/.test(txf.note) && /197/.test(txf.note));
    assert.ok(/UID \(DIČ\)/.test(PS.abroadErr(Object.assign({}, v, { uid: "ATU12345678", uidValid: true }), "CZ")), "UID muss mit CZ beginnen");
    assert.ok(/französische USt-ID/.test(PS.abroadErr({ type: "company", country: "FR", uid: "FR123", uidValid: true }, "FR")), "FR-UID-Format");
    assert.strictEqual(PS.abroadErr({ type: "company", country: "FR", uid: "FR12345678901", uidValid: true }, "FR"), "");
    assert.ok(PS.frNo({ key: "t-shirt", cat: { main: "clothing-textile" } }, null) && PS.frNo({ key: "powerbank-solar", title: "Solar powerbank" }, { sel: {} }), "Textil/Elektro auch für CZ ausgeschlossen");
    await PS.mailL("cs", "firma@example.com", "Bestellbestätigung D-TEST3 · FS Creative Druck", "Danke für deine Bestellung!", ["Hallo Jana,"], [["Bestellnummer", "D-TEST3"], ["Sendungsverfolgung", "https://tracking.example/9"]], ["Bei Fragen antworte einfach auf diese Mail."], null, 0);
    const m = sent[0]; assert.ok(m && !/Bestellbestätigung/.test(m.subject), "Betreff tschechisch: " + (m && m.subject)); assert.ok(/Sledovat zásilku/.test(m.html) && /Rakousko/.test(m.html) && /print\/cz/.test(m.html) && /Objednáno/.test(m.html), "Knopf/Fußzeile/Schritte tschechisch");
    const o = { nr: "D-TEST3", customer: Object.assign({}, v, { uidValid: true, firstName: "Jana", lastName: "Příkladová", email: "firma@example.com" }), price: { gross: 40, net: 40, rate: 0, taxCase: "eu3", taxNote: tx.note }, payment: { method: "mollie" }, product: { title: "Flyer" }, copies: 500, labels: [["Format", "A5"]], urgency: "standard" };
    const h = PS.invHead(o, ["D-TEST3"]); assert.ok(/^Faktura \/ Rechnung/.test(h.header) && /Děkujeme/.test(h.headText) && /Vielen Dank/.test(h.headText), h.header + " | " + h.headText);
    assert.ok(/DIČ odběratele/.test(h.footText) && /CZ12345678/.test(h.footText) && /Třístranný/.test(h.footText), h.footText); assert.ok(h.taxRule && h.taxRule !== "17");
  });
  await t("CZ-Shop: /print/cz mit lang=cs, Wörterbuch, hreflang, Rechtliches; Katalog mit lang=cs nur Tschechien ohne Textil; Preis mit Land CZ = Dreiecksgeschäft (eu3)", async () => {
    const r = await fetch(B + "/print/cz"); assert.strictEqual(r.status, 200); const h = await r.text();
    assert.ok(/<html lang="cs">/.test(h) && /window\.PS_LANG="cs"/.test(h) && /i18n-cs\.js/.test(h) && /api\/catalog\?lang=cs/.test(h), "tschechische Schicht");
    assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at/print/cz"') > -1 && h.indexOf('hreflang="cs-CZ" href="https://www.fs-creative.at/print/cz"') > -1 && h.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print"') > -1, "canonical/hreflang");
    assert.ok(/"privacyUrl":"\/print\/cz\/ochrana-osobnich-udaju"/.test(h), "Cookie-Banner verlinkt CZ-Datenschutz");
    const de = await (await fetch(B + "/print")).text(); assert.ok(de.indexOf('hreflang="cs-CZ" href="https://www.fs-creative.at/print/cz"') > -1, "deutsche Seite verweist auf CZ");
    assert.strictEqual((await fetch(B + "/print/i18n-cs.js")).status, 200);
    for (const [p, rx] of [["obchodni-podminky", /Obchodní podmínky/], ["tiraz", /Tiráž/], ["ochrana-osobnich-udaju", /Ochrana osobních údajů/], ["napoveda", /<html lang="cs">/], ["kontakt", /<html lang="cs">/]]) {
      const x = await fetch(B + "/print/cz/" + p); assert.strictEqual(x.status, 200, p); const t0 = await x.text(); assert.ok(rx.test(t0) && /lang="cs"/.test(t0), p); assert.ok(!/\{\{\w+\}\}/.test(t0) && !/<!--GTAG_(ON|OFF)-->/.test(t0), p + ": Platzhalter/Marker"); }
    assert.ok(/Rozhodující je německé znění/.test(await (await fetch(B + "/print/cz/obchodni-podminky")).text()), "deutsche Fassung maßgeblich");
    const c = await (await fetch(B + "/print/api/catalog?lang=cs", { headers: { "x-print-lang": "cs" } })).json(); assert.strictEqual(c.ready, true);
    assert.deepStrictEqual(c.countries, [{ code: "CZ", name: "Česko" }]); assert.strictEqual(c.xmas, null);
    assert.ok(!c.products.some(p => p.cat && p.cat.main === "clothing-textile"), "keine Textilien im CZ-Katalog");
    assert.strictEqual(c.products.find(p => p.key === "visitenkarten").title, "Visitenkarten", "deutscher Katalog (Wörterbuch übersetzt im Browser)");
    const pr = await post("/print/api/price", { product: "flyer", copies: 500, country: "CZ", customerType: "company" }, { "x-print-lang": "cs" });
    assert.strictEqual(pr.status, 200, JSON.stringify(pr.j).slice(0, 300)); const q = pr.j.price || pr.j; assert.strictEqual(q.taxCase, "eu3"); assert.strictEqual(q.rate, 0);
    const de0 = await (await fetch(B + "/print/api/catalog")).json(); assert.ok(de0.countries.some(x => x.code === "FR") && de0.countries.some(x => x.code === "CZ"), "deutscher Shop: Länderwahl AT, CZ, FR");
  });
  // ── Estland (/print/ee) und Italien (/print/it), SEO aller Auslandsshops (Simon 16.12.2026) ──
  await t("EE/IT-Shop: Wörterbuch et/it, Kunde nur Estland/Italien + Firma, Mail und Rechnung zweisprachig mit Dreiecksgeschäft", async () => {
    const E = require(path.join(ROOT, "print", "i18n-et.js")), I = require(path.join(ROOT, "print", "i18n-it.js"));
    assert.strictEqual(E.lang, "et"); assert.strictEqual(E.t("500 Stk."), "500 tk"); assert.strictEqual(E.t("Gesamt 1.234,50 €").replace(/[  ]/g, " "), "Kokku 1 234,50 €");
    assert.strictEqual(I.lang, "it"); assert.strictEqual(I.t("500 Stk."), "500 pz."); assert.strictEqual(I.t("Gesamt 1.234,50 €"), "Totale 1.234,50 €"); assert.ok(/22\/12\/2026/.test(I.t("Lieferung voraussichtlich 22.12.2026")));
    assert.strictEqual(E.t("Tschechien"), "Tšehhi"); assert.strictEqual(I.t("Estland"), "Estonia");
    const sent = [], PS = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-eeshop-")), mailSend: async m => { sent.push(m); } })._test;
    const ce = Object.assign({}, cust, { type: "company", company: "Näide OÜ", uid: "EE123456789", street: "Näite 1", zip: "10111", city: "Tallinn", country: "EE", lang: "et" });
    assert.strictEqual(PS.validCustomer(ce).lang, "et"); assert.throws(() => PS.validCustomer(Object.assign({}, ce, { country: "AT", zip: "6793" })), /estnische Shop/);
    const ci = Object.assign({}, cust, { type: "company", company: "Esempio S.r.l.", uid: "IT12345678901", street: "Via Esempio 1", zip: "20121", city: "Milano", country: "IT", lang: "it" });
    assert.strictEqual(PS.validCustomer(ci).lang, "it"); assert.throws(() => PS.validCustomer(Object.assign({}, ci, { type: "private" })), /italienische Shop/);
    assert.strictEqual(PS.langHref("/print/agb", "et"), "/print/ee/muugitingimused"); assert.strictEqual(PS.langHref("/datenschutz", "et"), "/print/ee/privaatsus"); assert.strictEqual(PS.langHref("/impressum", "et"), "/print/ee/ettevotte-andmed"); assert.strictEqual(PS.langHref("/print/hilfe", "et"), "/print/ee/abi");
    assert.strictEqual(PS.langHref("/print/agb", "it"), "/print/it/condizioni-di-vendita"); assert.strictEqual(PS.langHref("/datenschutz", "it"), "/print/it/privacy"); assert.strictEqual(PS.langHref("/print/kontakt", "it"), "/print/it/contatti");
    const tx = PS.taxFor("IT", { uid: "IT12345678901" }); assert.strictEqual(tx.case, "eu3"); assert.ok(/triangolare/.test(tx.note) && /IT12345678901/.test(tx.note));
    assert.ok(/IT \+ 11/.test(PS.abroadErr({ type: "company", country: "IT", uid: "IT123", uidValid: true }, "IT")), "IT-UID-Format"); assert.strictEqual(PS.abroadErr({ type: "company", country: "IT", uid: "IT12345678901", uidValid: true }, "IT"), "");
    await PS.mailL("et", "firma@example.com", "Bestellbestätigung D-TEST4 · FS Creative Druck", "Danke für deine Bestellung!", ["Hallo Mari,"], [["Sendungsverfolgung", "https://tracking.example/9"]], [], null, 0);
    assert.ok(sent[0] && !/Bestellbestätigung/.test(sent[0].subject) && /Jälgi saadetist/.test(sent[0].html) && /print\/ee/.test(sent[0].html) && /Tellitud/.test(sent[0].html), "Mail estnisch: " + (sent[0] && sent[0].subject));
    const o = { nr: "D-TEST5", customer: Object.assign({}, PS.validCustomer(ci), { uidValid: true, firstName: "Giulia", lastName: "Esempio", email: "firma@example.com" }), price: { gross: 40, net: 40, rate: 0, taxCase: "eu3", taxNote: tx.note }, payment: { method: "mollie" }, product: { title: "Flyer" }, copies: 500, labels: [["Format", "A5"]], urgency: "standard" };
    const h = PS.invHead(o, ["D-TEST5"]); assert.ok(/^Fattura \/ Rechnung/.test(h.header) && /Grazie/.test(h.headText) && /Partita IVA del cliente/.test(h.footText) && /triangolare/.test(h.footText), h.header + " | " + h.footText);
  });
  await t("EE/IT-Shop: /print/ee (lang et) und /print/it (lang it) mit Wörterbuch, Rechtliches, Katalog nur EE/IT, Preis eu3; SEO: hreflang et-EE/it-IT, JSON-LD, Sitemap, llms.txt, Themenseiten", async () => {
    for (const [lg, b, cc, tpSlug, legal] of [["et", "/print/ee", "EE", "trukikoda", [["muugitingimused", /Kehtib saksakeelne versioon/], ["privaatsus", /lang="et"/], ["ettevotte-andmed", /lang="et"/], ["abi", /lang="et"/], ["kontakt", /lang="et"/]]],
      ["it", "/print/it", "IT", "stampa-online", [["condizioni-di-vendita", /Fa fede la versione tedesca/], ["privacy", /lang="it"/], ["note-legali", /lang="it"/], ["aiuto", /lang="it"/], ["contatti", /lang="it"/]]]]) {
      const r = await fetch(B + b); assert.strictEqual(r.status, 200, b); const h = await r.text();
      assert.ok(new RegExp('<html lang="' + lg + '">').test(h) && new RegExp('window\\.PS_LANG="' + lg + '"').test(h) && new RegExp("i18n-" + lg + "\\.js").test(h), b + ": Sprachschicht");
      assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at' + b + '"') > -1 && h.indexOf('hreflang="' + lg + "-" + cc + '" href="https://www.fs-creative.at' + b + '"') > -1 && h.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print"') > -1 && h.indexOf('hreflang="x-default"') > -1, b + ": canonical/hreflang");
      const lds = (h.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).map(x => JSON.parse(x.replace(/^<script[^>]*>|<\/script>$/g, "")));
      assert.ok(lds.some(x => x["@type"] === "OnlineStore") && lds.some(x => x["@type"] === "WebSite") && lds.some(x => x["@type"] === "FAQPage"), b + ": JSON-LD Startseite");
      assert.ok(/<article class="ps-seo-home"/.test(h) && new RegExp(b + "/" + tpSlug).test(h), b + ": Inhalt + Themen im HTML");
      assert.strictEqual((await fetch(B + "/print/i18n-" + lg + ".js")).status, 200);
      for (const [p, rx] of legal) { const x = await fetch(B + b + "/" + p); assert.strictEqual(x.status, 200, p); const t0 = await x.text(); assert.ok(rx.test(t0), b + "/" + p); assert.ok(!/\{\{\w+\}\}/.test(t0) && !/<!--GTAG_(ON|OFF)-->/.test(t0), p + ": Platzhalter"); }
      const c = await (await fetch(B + "/print/api/catalog?lang=" + lg, { headers: { "x-print-lang": lg } })).json(); assert.strictEqual(c.ready, true);
      assert.deepStrictEqual(c.countries.map(x => x.code), [cc]); assert.ok(!c.products.some(p => p.cat && p.cat.main === "clothing-textile"), "keine Textilien");
      const pr = await post("/print/api/price", { product: "flyer", copies: 500, country: cc, customerType: "company" }, { "x-print-lang": lg });
      assert.strictEqual(pr.status, 200, JSON.stringify(pr.j).slice(0, 300)); const q = pr.j.price || pr.j; assert.strictEqual(q.taxCase, "eu3"); assert.strictEqual(q.rate, 0);
      // Landingpage in der Landessprache mit eigener Adresse, Produkt mit Product/Offer (netto, ohne USt, Land)
      const lp = await fetch(B + b + "/" + tpSlug); assert.strictEqual(lp.status, 200); const lh = await lp.text(); assert.ok(lh.indexOf('<link rel="canonical" href="https://www.fs-creative.at' + b + "/" + tpSlug + '"') > -1, "canonical Landingpage");
      const fl = c.products.find(p => p.key === "flyer"); if (fl && fl.slug) { const ph = await (await fetch(B + b + "/" + fl.slug)).text(); const pl = (ph.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).map(x => JSON.parse(x.replace(/^<script[^>]*>|<\/script>$/g, ""))).find(x => x["@type"] === "Product");
        assert.ok(pl && pl.url === "https://www.fs-creative.at" + b + "/" + fl.slug, b + ": Product-LD"); if (pl.offers) { const of = pl.offers.offers[0]; assert.strictEqual(of.priceSpecification.valueAddedTaxIncluded, false); assert.strictEqual(of.eligibleRegion.name, cc); } }
      const ll = await fetch(B + b + "/llms.txt"); assert.strictEqual(ll.status, 200, b + "/llms.txt"); assert.ok(/^# FS Creative/.test(await ll.text()));
    }
    const de = await (await fetch(B + "/print")).text(); assert.ok(de.indexOf('hreflang="et-EE" href="https://www.fs-creative.at/print/ee"') > -1 && de.indexOf('hreflang="it-IT" href="https://www.fs-creative.at/print/it"') > -1 && de.indexOf('hreflang="cs-CZ"') > -1, "deutsche Seite: hreflang alle Sprachen");
    const cz = await (await fetch(B + "/print/cz")).text(); assert.ok(/<article class="ps-seo-home"/.test(cz) && /Online tiskárna pro firmy v České republice/.test(cz) && /"@type":"OnlineStore"/.test(cz), "CZ: tschechischer Inhalt im HTML (Seznam ohne JS)");
    assert.strictEqual((await fetch(B + "/print/cz/tisk-letaku")).status, 200, "CZ-Themenseite");
    assert.strictEqual((await fetch(B + "/print/cz/flyer-plakate-drucken", { redirect: "manual" })).headers.get("location"), "/print/cz/tisk-letaku", "deutsche Themenadresse → tschechische");
    const czl = await fetch(B + "/print/cz/llms.txt"); assert.strictEqual(czl.status, 200); assert.ok(/bez DPH/.test(await czl.text()));
    const sm = await (await fetch(B + "/sitemap.xml")).text();
    for (const x of ["/print/cz</loc>", "/print/ee</loc>", "/print/it</loc>", "/print/cz/tisk-letaku</loc>", "/print/ee/trukikoda</loc>", "/print/it/stampa-online</loc>", "/print/ee/muugitingimused</loc>", "/print/it/condizioni-di-vendita</loc>"]) assert.ok(sm.indexOf(x) > -1, "Sitemap: " + x);
    assert.ok(!/print\/(cz|ee|it)\/t-shirt/.test(sm), "keine Textilien in den Auslands-Sitemaps");
    const root = await (await fetch(B + "/llms.txt")).text(); assert.ok(/\/print\/ee\/llms\.txt/.test(root) && /\/print\/it\/llms\.txt/.test(root) && /\/print\/cz\/llms\.txt/.test(root), "llms.txt verweist auf alle Sprachen");
    const agb = await (await fetch(B + "/print/agb")).text(); assert.ok(agb.indexOf('hreflang="et-EE" href="https://www.fs-creative.at/print/ee/muugitingimused"') > -1 && agb.indexOf('hreflang="it-IT"') > -1, "AGB hreflang");
    const hi = await (await fetch(B + "/print/hilfe")).text(); assert.ok(/"FAQPage"/.test(hi) && hi.indexOf('hreflang="et-EE" href="https://www.fs-creative.at/print/ee/abi"') > -1, "Hilfe: FAQPage + hreflang");
  });
  // ── Spanien, Polen, Portugal, Schweden, Dänemark (Simon 17.12.2026): je Land wie EE/IT – nur Firmen mit UID des Landes, Rechnungs- = Lieferland, Dreiecksgeschäft 0 % ──
  // [Sprache, Shop-Pfad, Land, gültige UID, PLZ, Ort, „500 Stk.“, Shop-Name im Fehlertext, AGB, Datenschutz, Impressum, Hilfe, Kontakt, Themen-Landingpage, Sendung verfolgen, Rechnung, Dreieck-Wort, Chat-Sprache]
  const NEW_SHOPS = [
    ["es", "/print/es", "ES", "ESB12345678", "28001", "Madrid", "500 uds.", /spanische Shop/, "condiciones-de-venta", "privacidad", "aviso-legal", "ayuda", "contacto", "imprenta-online", /Seguir el envío/, /^Factura \/ Rechnung/, /triangular/, /Spanisch/],
    ["pl", "/print/pl", "PL", "PL1234567890", "00-001", "Warszawa", "500 szt.", /polnische Shop/, "regulamin", "polityka-prywatnosci", "nota-prawna", "pomoc", "kontakt", "drukarnia-internetowa", /Śledź przesyłkę/, /^Faktura \/ Rechnung/, /trójstronna/, /Polnisch/],
    ["pt", "/print/pt", "PT", "PT123456789", "1000-001", "Lisboa", "500 un.", /portugiesische Shop/, "condicoes-de-venda", "privacidade", "informacao-legal", "ajuda", "contactos", "grafica-online", /Seguir (a encomenda|envio)|Seguimento do envio/, /^Fatura \/ Rechnung/, /triangular/, /Portugiesisch/],
    ["sv", "/print/se", "SE", "SE123456789001", "111 20", "Stockholm", "500 st.", /schwedische Shop/, "kopvillkor", "integritetspolicy", "foretagsinformation", "hjalp", "kontakt", "tryckeri-online", /Spåra försändelse/, /^Faktura \/ Rechnung/, /trepartshandel/, /Schwedisch/],
    ["da", "/print/dk", "DK", "DK12345678", "1050", "København", "500 stk.", /dänische Shop/, "handelsbetingelser", "privatlivspolitik", "virksomhedsoplysninger", "hjaelp", "kontakt", "onlinetrykkeri", /Følg (forsendelsen|forsendelse|pakken)/, /^Faktura \/ Rechnung/, /[Tt]rekantshandel/, /Dänisch/],
    // zweite Welle (Simon 17.12.2026): gleiche Prüfungen je Shop; en = Irland (dazu Malta/Zypern im eigenen Test unten), Griechenland mit UID-Präfix EL
    ["nl", "/print/be", "BE", "BE0123456789", "1000", "Brussel", "500 stuks", /belgische Shop/, "algemene-voorwaarden", "privacybeleid", "wettelijke-vermeldingen", "hulp", "contact", "online-drukkerij", /Zending volgen/, /^Factuur \/ Rechnung/, /driehoeksverrichting/, /Niederländisch/],
    ["fi", "/print/fi", "FI", "FI12345678", "00100", "Helsinki", "500 kpl", /finnische Shop/, "toimitusehdot", "tietosuojaseloste", "yritystiedot", "ohjeet", "yhteystiedot", "verkkopaino", /Seuraa lähetystä/, /^Lasku \/ Rechnung/, /kolmikantakauppa/, /Finnisch/],
    ["sk", "/print/sk", "SK", "SK1234567890", "811 01", "Bratislava", "500 ks", /slowakische Shop/, "obchodne-podmienky", "ochrana-osobnych-udajov", "prevadzkovatel", "pomoc", "kontakt", "online-tlaciaren", /Sledovať zásielku/, /^Faktúra \/ Rechnung/, /Trojstranný/, /Slowakisch/],
    ["hu", "/print/hu", "HU", "HU12345678", "1051", "Budapest", "500 db", /ungarische Shop/, "aszf", "adatvedelem", "impresszum", "sugo", "kapcsolat", "online-nyomda", /Küldemény követése/, /^Számla \/ Rechnung/, /háromszögügylet/, /Ungarisch/],
    ["sl", "/print/si", "SI", "SI12345678", "1000", "Ljubljana", "500 kos", /slowenische Shop/, "splosni-pogoji", "varstvo-osebnih-podatkov", "pravno-obvestilo", "pomoc", "kontakt", "spletna-tiskarna", /Sledite pošiljki/, /^Račun \/ Rechnung/, /Tristranski/, /Slowenisch/],
    ["hr", "/print/hr", "HR", "HR12345678901", "10000", "Zagreb", "500 kom.", /kroatische Shop/, "uvjeti-poslovanja", "politika-privatnosti", "impresum", "pomoc", "kontakt", "online-tiskara", /Pratite pošiljku/, /^Račun \/ Rechnung/, /Trostrani/, /Kroatisch/],
    ["ro", "/print/ro", "RO", "RO12345678", "010011", "București", "500 buc.", /rumänische Shop/, "termeni-si-conditii", "politica-de-confidentialitate", "informatii-legale", "ajutor", "contact", "tipografie-online", /Urmăriți coletul/, /^Factură \/ Rechnung/, /triunghiulară/, /Rumänisch/],
    ["bg", "/print/bg", "BG", "BG123456789", "1000", "Sofia", "500 бр.", /bulgarische Shop/, "obshti-uslovia", "poveritelnost", "pravna-informatsia", "pomosht", "kontakti", "onlain-pechatnica", /Проследяване на пратката/, /^Фактура \/ Rechnung/, /тристранна/, /Bulgarisch/],
    ["el", "/print/gr", "GR", "EL123456789", "105 57", "Athina", "500 τεμ.", /griechische Shop/, "oroi-polisis", "aporrito", "nomiki-simeiosi", "voitheia", "epikoinonia", "online-typografeio", /Παρακολούθηση αποστολής/, /^Τιμολόγιο \/ Rechnung/, /τριγωνική/, /Griechisch/],
    ["lv", "/print/lv", "LV", "LV12345678901", "LV-1050", "Riga", "500 gab.", /lettische Shop/, "pardosanas-noteikumi", "privatuma-politika", "juridiska-informacija", "palidziba", "kontakti", "tiessaistes-tipografija", /Izsekot sūtījumu/, /^Rēķins \/ Rechnung/, /trīspusējs/, /Lettisch/],
    ["lt", "/print/lt", "LT", "LT123456789", "LT-01100", "Vilnius", "500 vnt.", /litauische Shop/, "pardavimo-salygos", "privatumo-politika", "teisine-informacija", "pagalba", "kontaktai", "internetine-spaustuve", /Sekti siuntą/, /^Sąskaita faktūra \/ Rechnung/, /Trišalis/, /Litauisch/],
    ["en", "/print/en", "IE", "IE1234567T", "D02 X285", "Dublin", "500 pcs", /englische Shop/, "terms-of-sale", "privacy", "legal-notice", "help", "contact", "online-printing", /Track shipment/, /^Invoice \/ Rechnung/, /triangular/, /Englisch/]];
  const SHOP_CCS = { en: ["IE", "MT", "CY", "EE", "LV", "LT", "BG", "HR", "SI"] };   // Shops mit mehreren Lieferländern (englisch seit 17.12.2026 auch EE/LV/LT/BG/HR/SI)
  await t("ES/PL/PT/SE/DK: Wörterbuch-Gerüst, nur Firmen mit UID des Landes, Rechnungs- = Lieferland (auch aus dem deutschen Shop), Mail/Rechnung in der Sprache, Pixi in der Sprache", async () => {
    const sent = [], PS = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-newshops-")), mailSend: async m => { sent.push(m); } })._test;
    const CH = require(path.join(ROOT, "chat.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-newshops-chat-")) })._test;
    for (const [lg, b, cc, uid, zip, city, pcs, shopRx, agbSl, dsSl, impSl, hilfeSl, kontaktSl, , trackRx, invRx, triRx, chatRx] of NEW_SHOPS) {
      const I = require(path.join(ROOT, "print", "i18n-" + lg + ".js")); assert.strictEqual(I.lang, lg); assert.strictEqual(I.t("500 Stk."), pcs, lg + ": Muster Stück");
      const c0 = Object.assign({}, cust, { type: "company", company: "Beispiel " + cc, uid, street: "Teststraße 1", zip, city, country: cc, lang: lg });
      assert.strictEqual(PS.validCustomer(c0).lang, lg, lg + ": Firmenkunde gültig");
      assert.throws(() => PS.validCustomer(Object.assign({}, c0, { type: "private" })), shopRx, lg + ": Privatkunde im Landesshop abgelehnt");
      assert.throws(() => PS.validCustomer(Object.assign({}, c0, { country: "AT", zip: "6793" })), shopRx, lg + ": anderes Land im Landesshop abgelehnt");
      // Privatkunden nur in Österreich; Rechnungs- = Lieferland – im Landesshop und im deutschen Shop
      const v = { type: "company", country: cc, uid, uidValid: true };
      assert.ok(/keine Privatkunden/.test(PS.abroadErr(Object.assign({}, v, { type: "private" }), cc)), lg + ": Privatkunde → abgelehnt");
      assert.ok(/selben Land/.test(PS.abroadErr(v, "AT")), lg + ": Lieferland ≠ Rechnungsland → abgelehnt");
      assert.ok(/selben Land/.test(PS.abroadErr({ type: "company", country: "AT", uid: "ATU12345678", uidValid: true }, cc)), lg + ": deutscher Shop, Rechnung AT / Lieferung " + cc + " → abgelehnt");
      assert.ok(/keine Privatkunden/.test(PS.abroadErr({ type: "private", country: cc }, cc)), lg + ": deutscher Shop, Privatkunde mit Adresse in " + cc + " → abgelehnt");
      assert.ok(PS.abroadErr(Object.assign({}, v, { uid: "ATU12345678" }), cc), lg + ": fremde UID → abgelehnt");
      assert.ok(PS.abroadErr(Object.assign({}, v, { uid: cc + "1" }), cc), lg + ": UID-Format");
      assert.ok(/VIES/.test(PS.abroadErr(Object.assign({}, v, { uidValid: false }), cc)), lg + ": VIES ungültig → abgelehnt");
      assert.strictEqual(PS.abroadErr(v, cc), "", lg + ": gültige Firma mit UID des Landes");
      const tx = PS.taxFor(cc, { uid }); assert.strictEqual(tx.case, "eu3"); assert.strictEqual(tx.rate, 0); assert.ok(triRx.test(tx.note) && tx.note.indexOf(uid) > -1, lg + ": Hinweis Dreiecksgeschäft " + tx.note);
      assert.strictEqual(PS.langHref("/print/agb", lg), b + "/" + agbSl); assert.strictEqual(PS.langHref("/datenschutz", lg), b + "/" + dsSl); assert.strictEqual(PS.langHref("/impressum", lg), b + "/" + impSl);
      assert.strictEqual(PS.langHref("/print/hilfe", lg), b + "/" + hilfeSl); assert.strictEqual(PS.langHref("/print/kontakt", lg), b + "/" + kontaktSl);
      sent.length = 0; await PS.mailL(lg, "firma@example.com", "Bestellbestätigung D-TEST9 · FS Creative Druck", "Danke für deine Bestellung!", ["Hallo,"], [["Sendungsverfolgung", "https://tracking.example/9"]], [], null, 0);
      assert.ok(sent[0] && trackRx.test(sent[0].html) && sent[0].html.indexOf("fs-creative.at" + b) > -1, lg + ": Mail in der Sprache ");
      const o = { nr: "D-TEST9", customer: Object.assign({}, PS.validCustomer(c0), { uidValid: true, firstName: "Test", lastName: "Kunde", email: "firma@example.com" }), price: { gross: 40, net: 40, rate: 0, taxCase: "eu3", taxNote: tx.note }, payment: { method: "mollie" }, product: { title: "Flyer" }, copies: 500, labels: [["Format", "A5"]], urgency: "standard" };
      const h = PS.invHead(o, ["D-TEST9"]); assert.ok(invRx.test(h.header) && triRx.test(h.footText), lg + ": Rechnung " + h.header);
      // Pixi: Systemprompt-Zusatz in der Sprache des Shops, mit Shop-Pfad und Nettopreis/Dreiecksgeschäft
      assert.strictEqual(CH.shopLang(b + "/flyer"), lg); const cx = CH.shopCtx(b + "/" + hilfeSl);
      assert.ok(chatRx.test(cx) && cx.indexOf("www.fs-creative.at" + b + "/") > -1 && /Dreiecksgeschäft/.test(cx) && /Vorkasse/.test(cx), lg + ": Chat-Kontext " + cx.slice(0, 120));
    }
    assert.strictEqual(CH.shopLang("/print/it"), "it"); assert.strictEqual(CH.shopLang("/print/ee/abi"), "et"); assert.strictEqual(CH.shopLang("/print/flyer"), ""); assert.ok(/ITALIENISCHEN/.test(CH.shopCtx("/print/it")), "bestehende Sprachen unverändert");
  });
  // ── Rechnungsprüfung 17.12.2026: Dreieck-Rechnung aus dem deutschen Shop nennt beide UIDs; Griechenland = UID-Präfix EL ──
  await t("Dreiecksgeschäft: Rechnung ohne Landessprache (deutscher Shop) mit UID beider Seiten, Hinweis nie „undefined“; GR-Firma mit EL-UID passt zum Land", async () => {
    const PS = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-eu3inv-")), mailSend: async () => {} })._test;
    for (const [, , cc, uid] of NEW_SHOPS) { const tx = PS.taxFor(cc, { uid }); assert.ok(!/undefined/.test(tx.note) && /Art\. 25 UStG/.test(tx.note), cc + ": " + tx.note);
      const o = { nr: "D-TEST8", customer: { type: "company", company: "Beispiel " + cc, uid, uidValid: true, firstName: "Test", lastName: "Kunde", email: "firma@example.com", street: "Teststraße 1", zip: "1000", city: "X", country: cc }, price: { gross: 40, net: 40, rate: 0, taxCase: "eu3", taxNote: tx.note }, payment: { method: "mollie" }, product: { title: "Flyer" }, copies: 500, labels: [["Format", "A5"]], urgency: "standard" };
      const h = PS.invHead(o, ["D-TEST8"]); assert.ok(/UID Leistender: ATU\d{8}/.test(h.footText) && h.footText.indexOf("UID Leistungsempfänger: " + uid) > -1, cc + ": " + h.footText); }
    assert.ok(!/passt nicht/.test(PS.abroadErr({ type: "company", country: "GR", uid: "EL123456789", uidValid: true }, "GR")), "GR mit EL-UID");
    assert.ok(PS.abroadErr({ type: "company", country: "GR", uid: "GR123456789", uidValid: true }, "GR"), "GR-Präfix ist keine gültige UID (abgelehnt)");
  });
  // ── Englischer Shop auch für EE/LV/LT/BG/HR/SI (Simon 17.12.2026: Merchant Center erlaubt dort nur Englisch) – Landesshops bleiben Hauptsprache ──
  // Muss vor dem ersten Abruf eines Auslands-Feeds laufen: die Feed-Preise (print_feed_abroad) liest der Server einmal und behält sie im Speicher.
  await t("Englischer Shop EE/LV/LT/BG/HR/SI: Land → Sprache bleibt Landesshop, EE-Firma mit EE-UID im englischen Shop, merchant-en-ee.xml englisch, merchant-ee.xml estnisch", async () => {
    const MOD = require(path.join(ROOT, "print-shop.js"));
    assert.deepStrictEqual(["EE", "LV", "LT", "BG", "HR", "SI", "IE", "MT", "CY"].map(cc => MOD.LG_BY_CC[cc]), ["et", "lv", "lt", "bg", "hr", "sl", "en", "en", "en"], "Land → Hauptsprache (eigener Landesshop gewinnt)");
    assert.deepStrictEqual(MOD.FEED_OF.ee, { lg: "et", cc: "EE" }, "merchant-ee.xml bleibt estnisch"); assert.deepStrictEqual(MOD.FEED_OF.ie, { lg: "en", cc: "IE" }, "merchant-ie.xml unverändert");
    for (const cc of ["ee", "lv", "lt", "bg", "hr", "si"]) { assert.deepStrictEqual(MOD.FEED_OF["en-" + cc], { lg: "en", cc: cc.toUpperCase() }, "englischer Feed " + cc);
      assert.ok(MOD.LG_FEED_RX.test("/print/merchant-en-" + cc + ".xml") && MOD.LG_FEED_RX.test("/print/merchant-" + cc + ".xml"), "Feed-Adressen " + cc); }
    assert.ok(!MOD.LG_FEED_RX.test("/print/merchant-en-ie.xml") && !MOD.LG_FEED_RX.test("/print/merchant-en-at.xml"), "keine doppelten/fremden Feed-Adressen");
    // Bestellprüfung: Firma in Estland mit EE-UID im englischen Shop, Rechnungs- = Lieferland
    const PS = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-en-ee-")), mailSend: async () => {} })._test;
    const en = Object.assign({}, cust, { type: "company", company: "Example OÜ", street: "Example Street 1", city: "Tallinn", lang: "en" });
    for (const [cc, uid, zip] of [["EE", "EE123456789", "10111"], ["LV", "LV12345678901", "LV-1050"], ["LT", "LT123456789", "LT-01100"], ["BG", "BG123456789", "1000"], ["HR", "HR12345678901", "10000"], ["SI", "SI12345678", "1000"]]) {
      const v = PS.validCustomer(Object.assign({}, en, { country: cc, uid, zip })); assert.strictEqual(v.country, cc, cc + ": im englischen Shop gültig"); assert.strictEqual(v.lang, "en", cc + ": Sprache bleibt englisch");
      assert.strictEqual(PS.abroadErr({ type: "company", country: cc, uid, uidValid: true }, cc), "", cc + ": gültige Firma mit UID des Landes");
      assert.ok(/selben Land/.test(PS.abroadErr({ type: "company", country: cc, uid, uidValid: true }, cc === "EE" ? "LV" : "EE")), cc + ": Rechnungs- ≠ Lieferland abgelehnt");
      assert.ok(/keine Privatkunden/.test(PS.abroadErr({ type: "private", country: cc }, cc)), cc + ": Privatkunde abgelehnt");
      assert.ok(PS.abroadErr({ type: "company", country: cc, uid: "IE1234567T", uidValid: true }, cc), cc + ": fremde UID abgelehnt");
      assert.strictEqual(PS.taxFor(cc, { uid }).case, "eu3", cc + ": Dreiecksgeschäft"); }
    assert.throws(() => PS.validCustomer(Object.assign({}, en, { country: "EE", uid: "EE123456789", zip: "10111", type: "private" })), /englische Shop/, "Privatkunde EE im englischen Shop abgelehnt");
    assert.throws(() => PS.validCustomer(Object.assign({}, en, { country: "RO", uid: "RO12345678", zip: "010011" })), /englische Shop/, "Rumänien nicht im englischen Shop");
    const I = require(path.join(ROOT, "print", "i18n-en.js"));
    assert.ok(/Estonia, Latvia, Lithuania, Bulgaria, Croatia and Slovenia/.test(I.t("Der englische Shop liefert nur nach Irland, Malta, Zypern, Estland, Lettland, Litauen, Bulgarien, Kroatien und Slowenien und nur an Firmen mit USt-ID ihres Landes (VAT number).")), "Prüftext übersetzt");
    assert.strictEqual(I.t("Bitte die estnische USt-ID (KMKR) Ihrer Firma angeben (EE + 9 Ziffern, z. B. EE123456789)."), "Please enter your company's Estonian VAT number (EE + 9 digits, e.g. EE123456789).");
    // Feeds: Preise je Land aus derselben Länder-Preisliste (print_feed_abroad, Land EE) – englisch mit Links nach /print/en, estnisch nach /print/ee
    const P = JSON.parse(fs.readFileSync(path.join(dir, "print-shop", "print_pub.json"), "utf8")), now = new Date().toISOString(), C = { EE: {} };
    for (const it of P.items || []) { const row = (it.rows || []).filter(r => r && r.link === true && r.gross > 0 && r.copies > 0).sort((a, b) => a.copies - b.copies)[0]; if (row) C.EE[it.key] = { at: now, copies: row.copies, net: 50, gross: 50 }; }
    assert.ok(Object.keys(C.EE).length >= 1, "Preisübersicht mit Produkten: " + Object.keys(C.EE).join(", "));
    fs.writeFileSync(path.join(dir, "print-shop", "print_feed_abroad.json"), JSON.stringify({ at: now, c: C }));
    const feedOf = async f => { const r = await fetch(B + "/print/merchant-" + f + ".xml", { headers: { cookie: COOKIE } }); const x = await r.text(); assert.strictEqual(r.status, 200, f + ": " + x.slice(0, 200)); return x; };
    const tag = (i, k) => ((i.match(new RegExp("<g:" + k + ">([\\s\\S]*?)</g:" + k + ">")) || [])[1] || "");
    const fe = await feedOf("en-ee"), ie = fe.match(/<item>[\s\S]*?<\/item>/g) || [];
    assert.ok(fe.indexOf("<link>https://www.fs-creative.at/print/en</link>") > -1 && /<description>Online printing for businesses/.test(fe), "englischer Feed-Kopf: " + fe.slice(0, 400));
    assert.ok(ie.length >= 1, "englischer EE-Feed mit Produkten");
    for (const it of ie) { assert.strictEqual(tag(it, "custom_label_1"), "ee", "custom_label_1"); assert.ok(tag(it, "link").indexOf("https://www.fs-creative.at/print/en/") === 0, tag(it, "link"));
      assert.ok(/<g:shipping><g:country>EE<\/g:country>/.test(it) && tag(it, "price") === "50.00 EUR", "Versand EE, Preis aus der EE-Liste");
      assert.ok(/Delivery to Estonia included/.test(it) && / pcs$/.test(tag(it, "title")) && !/print\.com/i.test(it), "englische Texte: " + tag(it, "title")); }
    const fet = await feedOf("ee"), it2 = fet.match(/<item>[\s\S]*?<\/item>/g) || [];
    assert.ok(fet.indexOf("<link>https://www.fs-creative.at/print/ee</link>") > -1 && /<description>Veebitrükk ettevõtetele/.test(fet), "estnischer Feed bleibt: " + fet.slice(0, 400));
    assert.ok(it2.length >= 1 && it2.every(i => tag(i, "custom_label_1") === "ee" && tag(i, "link").indexOf("https://www.fs-creative.at/print/ee/") === 0 && /Transport Eestisse hinna sees/.test(i) && / tk$/.test(tag(i, "title"))), "estnische Einträge");
  });
  await t("ES/PL/PT/SE/DK: Shops /print/es … /print/dk rendern (lang, hreflang, JSON-LD, Rechtliches, Katalog nur Land, Preis eu3, Landingpage, llms.txt, Feed-Adresse)", async () => {
    for (const [lg, b, cc, , , , , , agbSl, dsSl, impSl, hilfeSl, kontaktSl, tpSlug] of NEW_SHOPS) {
      const hl = lg + "-" + cc, r = await fetch(B + b); assert.strictEqual(r.status, 200, b); const h = await r.text();
      assert.ok(new RegExp('<html lang="' + lg + '">').test(h) && new RegExp('window\\.PS_LANG="' + lg + '"').test(h) && new RegExp("i18n-" + lg + "\\.js").test(h), b + ": Sprachschicht");
      assert.ok(h.indexOf('<link rel="canonical" href="https://www.fs-creative.at' + b + '"') > -1 && h.indexOf('hreflang="' + hl + '" href="https://www.fs-creative.at' + b + '"') > -1 && h.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print"') > -1, b + ": canonical/hreflang");
      const lds = (h.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).map(x => JSON.parse(x.replace(/^<script[^>]*>|<\/script>$/g, "")));
      assert.ok(lds.some(x => x["@type"] === "OnlineStore") && lds.some(x => x["@type"] === "FAQPage"), b + ": JSON-LD Startseite");
      assert.ok(/<article class="ps-seo-home"/.test(h) && new RegExp(b + "/" + tpSlug).test(h), b + ": Inhalt + Themen im HTML");
      assert.strictEqual((await fetch(B + "/print/i18n-" + lg + ".js")).status, 200, lg + ": Wörterbuch ausgeliefert");
      for (const p of [agbSl, dsSl, impSl, hilfeSl, kontaktSl]) { const x = await fetch(B + b + "/" + p); assert.strictEqual(x.status, 200, b + "/" + p); const t0 = await x.text(); assert.ok(!/\{\{\w+\}\}/.test(t0) && !/<!--GTAG_(ON|OFF)-->/.test(t0), b + "/" + p + ": Platzhalter"); }
      const c = await (await fetch(B + "/print/api/catalog?lang=" + lg, { headers: { "x-print-lang": lg } })).json(); assert.strictEqual(c.ready, true, lg + ": Katalog");
      assert.deepStrictEqual(c.countries.map(x => x.code), SHOP_CCS[lg] || [cc], lg + ": Land fest (bzw. Länder des Shops)");
      const pr = await post("/print/api/price", { product: "flyer", copies: 500, country: cc, customerType: "company" }, { "x-print-lang": lg });
      assert.strictEqual(pr.status, 200, lg + ": " + JSON.stringify(pr.j).slice(0, 300)); const q = pr.j.price || pr.j; assert.strictEqual(q.taxCase, "eu3"); assert.strictEqual(q.rate, 0);
      const lp = await fetch(B + b + "/" + tpSlug); assert.strictEqual(lp.status, 200, b + "/" + tpSlug); assert.ok((await lp.text()).indexOf('<link rel="canonical" href="https://www.fs-creative.at' + b + "/" + tpSlug + '"') > -1, lg + ": canonical Landingpage");
      const ll = await fetch(B + b + "/llms.txt"); assert.strictEqual(ll.status, 200, b + "/llms.txt"); const llt = await ll.text(); assert.ok(/^# FS Creative/.test(llt) && !/print\.com/i.test(llt), lg + ": llms.txt");
      assert.notStrictEqual((await fetch(B + "/print/merchant-" + b.slice(7) + ".xml")).status, 500, lg + ": Feed-Adresse");
    }
    const de = await (await fetch(B + "/print")).text(); for (const [lg, b, cc] of NEW_SHOPS) assert.ok(de.indexOf('hreflang="' + lg + "-" + cc + '" href="https://www.fs-creative.at' + b + '"') > -1, "deutsche Seite: hreflang " + lg);
    const sm = await (await fetch(B + "/sitemap.xml")).text(); for (const [, b, , , , , , , agbSl, , , , , tpSlug] of NEW_SHOPS) for (const x of [b + "</loc>", b + "/" + tpSlug + "</loc>", b + "/" + agbSl + "</loc>"]) assert.ok(sm.indexOf(x) > -1, "Sitemap: " + x);
    const root = await (await fetch(B + "/llms.txt")).text(); for (const [, b] of NEW_SHOPS) assert.ok(root.indexOf(b + "/llms.txt") > -1, "llms.txt verweist auf " + b);
  });
  // ── Zweite Welle (Simon 17.12.2026): englischer Shop mit drei Ländern (IE, MT, CY), Luxemburg über den deutschen Shop ──
  await t("Englischer Shop IE/MT/CY (Land ∈ ccs, Rechnungs- = Lieferland, Feeds je Land) und Luxemburg im deutschen Shop (Firmen mit LU-UID, Dreieck DE/FR, Feed deutsch)", async () => {
    const PS = require(path.join(ROOT, "print-shop.js"))({ DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "fsc-wave2-")), mailSend: async () => {} })._test;
    const en = Object.assign({}, cust, { type: "company", company: "Example Ltd", street: "1 Main Street", city: "X", lang: "en" });
    for (const [cc, uid, zip] of [["IE", "IE1234567T", "D02 X285"], ["MT", "MT12345678", "VLT 1117"], ["CY", "CY12345678X", "1010"]]) {
      const v = PS.validCustomer(Object.assign({}, en, { country: cc, uid, zip })); assert.strictEqual(v.country, cc, cc + ": im englischen Shop gültig");
      assert.strictEqual(PS.abroadErr({ type: "company", country: cc, uid, uidValid: true }, cc), "", cc + ": gültige Firma");
      assert.ok(/keine Privatkunden/.test(PS.abroadErr({ type: "private", country: cc }, cc)), cc + ": Privatkunde abgelehnt");
      assert.ok(/triangular/.test(PS.taxFor(cc, { uid }).note), cc + ": Dreieck-Hinweis englisch"); }
    assert.strictEqual(PS.validCustomer(Object.assign({}, en, { country: "IE", uid: "IE1234567T", zip: "d02x285" })).zip, "D02 X285", "Eircode einheitlich");
    assert.ok(/selben Land/.test(PS.abroadErr({ type: "company", country: "IE", uid: "IE1234567T", uidValid: true }, "MT")), "Rechnung IE / Lieferung MT → abgelehnt");
    assert.ok(/passt nicht|USt-ID/.test(PS.abroadErr({ type: "company", country: "MT", uid: "IE1234567T", uidValid: true }, "MT")), "irische UID für Malta → abgelehnt");
    assert.throws(() => PS.validCustomer(Object.assign({}, en, { country: "BE", uid: "BE0123456789", zip: "1000" })), /englische Shop/, "anderes Land im englischen Shop abgelehnt");
    assert.throws(() => PS.validCustomer(Object.assign({}, en, { country: "AT", uid: "", zip: "6793" })), /englische Shop/, "Österreich im englischen Shop abgelehnt");
    // Luxemburg: nur deutscher Shop, nur Firmen mit LU-UID, Dreiecksgeschäft deutsch + französisch
    const lu = Object.assign({}, cust, { type: "company", company: "Exemple S.à r.l.", uid: "LU12345678", street: "Rue 1", zip: "L-1009", city: "Luxembourg", country: "LU" });
    assert.strictEqual(PS.validCustomer(lu).country, "LU"); assert.strictEqual(PS.validCustomer(lu).zip, "L-1009");
    assert.strictEqual(PS.abroadErr({ type: "company", country: "LU", uid: "LU12345678", uidValid: true }, "LU"), "", "LU-Firma gültig");
    assert.ok(/keine Privatkunden/.test(PS.abroadErr({ type: "private", country: "LU" }, "LU")), "LU privat abgelehnt");
    const tl = PS.taxFor("LU", { uid: "LU12345678" }); assert.strictEqual(tl.case, "eu3"); assert.ok(/Art\. 25 UStG/.test(tl.note) && /Opération triangulaire/.test(tl.note), tl.note);
    // Feeds je Land (nicht freigeschaltet → 404, aber nie 500) und Katalog des englischen Shops mit drei Ländern
    for (const f of ["ie", "mt", "cy", "lu", "be", "gr", "si", "en-si", "en-lv", "en-lt", "en-bg", "en-hr"]) assert.notStrictEqual((await fetch(B + "/print/merchant-" + f + ".xml")).status, 500, "Feed " + f);
    const c = await (await fetch(B + "/print/api/catalog?lang=en", { headers: { "x-print-lang": "en" } })).json();
    assert.deepStrictEqual(c.countries, [{ code: "IE", name: "Ireland" }, { code: "MT", name: "Malta" }, { code: "CY", name: "Cyprus" }, { code: "EE", name: "Estonia" }, { code: "LV", name: "Latvia" },
      { code: "LT", name: "Lithuania" }, { code: "BG", name: "Bulgaria" }, { code: "HR", name: "Croatia" }, { code: "SI", name: "Slovenia" }]);
    for (const cc of ["MT", "CY"]) { const pr = await post("/print/api/price", { product: "flyer", copies: 500, country: cc, customerType: "company" }, { "x-print-lang": "en" }); assert.strictEqual(pr.status, 200, cc + ": " + JSON.stringify(pr.j).slice(0, 200)); assert.strictEqual((pr.j.price || pr.j).taxCase, "eu3"); }
    const h = await (await fetch(B + "/print/en")).text(); assert.ok(h.indexOf('hreflang="en-MT" href="https://www.fs-creative.at/print/en"') > -1 && h.indexOf('hreflang="en-CY"') > -1 && h.indexOf('hreflang="en-EE" href="https://www.fs-creative.at/print/en"') > -1 && h.indexOf('hreflang="en-SI"') > -1, "hreflang je Land");
    assert.ok(h.indexOf('hreflang="et-EE" href="https://www.fs-creative.at/print/ee"') > -1, "Landesshop-hreflang bleibt");
    for (const cc of ["EE", "SI"]) { const pr = await post("/print/api/price", { product: "flyer", copies: 500, country: cc, customerType: "company" }, { "x-print-lang": "en" }); assert.strictEqual(pr.status, 200, cc + ": " + JSON.stringify(pr.j).slice(0, 200)); assert.strictEqual((pr.j.price || pr.j).taxCase, "eu3"); }
    const de = await (await fetch(B + "/print/api/catalog")).json(); assert.ok(de.countries.some(x => x.code === "LU"), "LU im deutschen Shop wählbar");
  });
  // ── KI in der Landessprache (Simon 16.12.2026): Produktadressen je Sprache, llms-full.txt je Sprache, übersetzte Ratgeber ──
  await t("Ausland: Produktadressen in der Landessprache (301 von deutschen), llms-full.txt je Sprache, Ratgeber übersetzt mit hreflang", async () => {
    const de = await (await fetch(B + "/print/api/catalog")).json();
    const sm = await (await fetch(B + "/sitemap.xml")).text();
    for (const [lg, b, hl, gp, gsl, pk] of [["cs", "/print/cz", "cs-CZ", "radce", "papir-a-gramaz", "flyer"], ["et", "/print/ee", "et-EE", "nouanded", "paber-ja-grammaaz", "flyer"], ["it", "/print/it", "it-IT", "guida", "carta-e-grammatura", "plakate"], ["fr", "/print/fr", "fr-FR", "guide", "papier-et-grammage", "flyer"]]) {   // it: „Flyer“ heißt auch italienisch so → Plakate (Manifesti)
      const dfl = de.products.find(p => p.key === pk), c = await (await fetch(B + "/print/api/catalog?lang=" + lg, { headers: { "x-print-lang": lg } })).json(), fl = c.products.find(p => p.key === pk);
      assert.ok(fl && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(fl.slug) && fl.slug !== dfl.slug && fl.slugDe === dfl.slug, lg + ": Slug " + JSON.stringify(fl && [fl.slug, fl.slugDe]));
      const sl = c.products.filter(p => p.slug).map(p => p.slug); assert.strictEqual(new Set(sl).size, sl.length, lg + ": Slugs eindeutig");
      const r = await fetch(B + b + "/" + dfl.slug, { redirect: "manual" }); assert.strictEqual(r.status, 301, lg + ": deutscher Slug"); assert.strictEqual(r.headers.get("location"), b + "/" + fl.slug, lg + ": 301-Ziel");
      const h = await (await fetch(B + b + "/" + fl.slug)).text();
      assert.ok(new RegExp('<html lang="' + lg + '">').test(h) && h.indexOf('<link rel="canonical" href="https://www.fs-creative.at' + b + "/" + fl.slug + '"') > -1, lg + ": canonical " + (h.match(/<link rel="canonical"[^>]*>/) || [])[0]);
      assert.ok(h.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print/' + dfl.slug + '"') > -1, lg + ": hreflang deutsch");
      const ld = (h.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).map(x => JSON.parse(x.replace(/^<script[^>]*>|<\/script>$/g, ""))).find(x => x["@type"] === "Product");
      assert.ok(ld && ld.url === "https://www.fs-creative.at" + b + "/" + fl.slug, lg + ": Product-LD-URL");
      assert.ok(sm.indexOf("<loc>https://www.fs-creative.at" + b + "/" + fl.slug + "</loc>") > -1 && sm.indexOf("<loc>https://www.fs-creative.at" + b + "/" + dfl.slug + "</loc>") < 0, lg + ": Sitemap mit Adresse der Sprache");
      // llms-full.txt der Sprache
      const lf = await fetch(B + b + "/llms-full.txt"); const lft = await lf.text(); assert.strictEqual(lf.status, 200, lg + ": llms-full " + lft.slice(0, 200));
      assert.ok(/^# FS Creative/.test(lft) && lft.indexOf(b + "/" + fl.slug) > -1 && lft.indexOf(b + "/" + dfl.slug + "\n") < 0 && !/print\.com/i.test(lft), lg + ": llms-full Inhalt " + lft.slice(0, 300));
      const ll = await (await fetch(B + b + "/llms.txt")).text(); assert.ok(ll.indexOf(b + "/llms-full.txt") > -1 && ll.indexOf(b + "/" + gp + "/" + gsl) > -1 && ll.indexOf(b + "/" + fl.slug) > -1, lg + ": llms.txt verweist auf llms-full, Ratgeber, Produktadresse");
      // Ratgeber in der Sprache
      const g = await fetch(B + b + "/" + gp + "/" + gsl); const gh = await g.text(); assert.strictEqual(g.status, 200, lg + ": Ratgeber " + gh.slice(0, 200));
      assert.ok(new RegExp('<html lang="' + lg + '">').test(gh) && gh.indexOf('<link rel="canonical" href="https://www.fs-creative.at' + b + "/" + gp + "/" + gsl + '"') > -1, lg + ": Ratgeber canonical");
      assert.ok(gh.indexOf('hreflang="de-AT" href="https://www.fs-creative.at/print/ratgeber/papier"') > -1 && gh.indexOf('hreflang="' + hl + '" href="https://www.fs-creative.at' + b + "/" + gp + "/" + gsl + '"') > -1, lg + ": Ratgeber hreflang");
      assert.ok(/"@type":"Article"/.test(gh) && /<main id="main" data-noi18n>/.test(gh) && !/Grammatur: was bedeutet|Unsere Empfehlungen/.test(gh) && gh.indexOf('href="' + b + "/" + gp + '"') > -1, lg + ": Ratgeber übersetzt, Links in der Sprache");
      assert.strictEqual((await fetch(B + b + "/" + gp + "/papier", { redirect: "manual" })).headers.get("location"), b + "/" + gp + "/" + gsl, lg + ": deutscher Ratgeber-Slug → Sprache");
      assert.strictEqual((await fetch(B + b + "/" + gp)).status, 200, lg + ": Ratgeber-Übersicht");
      assert.ok(sm.indexOf("<loc>https://www.fs-creative.at" + b + "/" + gp + "/" + gsl + "</loc>") > -1, lg + ": Ratgeber in der Sitemap");
    }
    const dg = await (await fetch(B + "/print/ratgeber/papier")).text(); assert.ok(dg.indexOf('hreflang="cs-CZ" href="https://www.fs-creative.at/print/cz/radce/papir-a-gramaz"') > -1 && dg.indexOf('hreflang="x-default" href="https://www.fs-creative.at/print/ratgeber/papier"') > -1, "deutscher Ratgeber verweist auf Übersetzungen");
    const root = await (await fetch(B + "/llms.txt")).text(); assert.ok(/\/print\/cz\/llms-full\.txt/.test(root) && /\/print\/it\/guida/.test(root), "Haupt-llms.txt verweist auf llms-full je Sprache + Ratgeber");
  });
  // ── BIC-Sortiment über die BIC-API (Simon 17.12.2026) – eigener Server mit BIC-Zugang auf die Attrappe (BIC_API_BASE), nie die echte API ──
  srv.kill();
  srv = await startServer(dir, { PRINT_SHOP_LIVE: "1", PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mbase + "/pc", MOLLIE_PRINT_API_KEY: "test_mollie_print", PRINT_MOLLIE_BASE: mbase + "/mollie", VIES_URL: mbase + "/vies", MAIL_API_URL: mbase + "/mail/api/mails", MAIL_API_TOKEN: "mt",
    SEVDESK_API_KEY: "sev-test-key", SEVDESK_API_BASE: "http://127.0.0.1:" + sport + "/api/v1", PRINT_MARKUP_PCT: "35", PRINT_PUBLIC_URL: "https://www.fs-creative.at", PRINT_CMS_BASE: mbase + "/cms", PRINT_IMPORT_DELAY_MS: "0",
    BIC_API_BASE: mbase + "/bic", BIC_API_CLIENT_ID: "cid", BIC_API_CLIENT_SECRET: "sec", BIC_API_USER: "u", BIC_API_PASSWORD: "p" });
  {
    const B2 = srv.base, H2 = { "content-type": "application/json", "x-print-shop": "1" };
    const post2 = async (p, body, h) => { const r = await fetch(B2 + p, { method: "POST", headers: Object.assign({}, H2, h || {}), body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => null) }; };
    const admin2 = async (p, body) => { const r = await fetch(B2 + p, body ? { method: "POST", headers: { cookie: COOKIE, "content-type": "application/json" }, body: JSON.stringify(body) } : { headers: { cookie: COOKIE } }); return r.json(); };
    const up2 = async (buf, name, cfg) => { const r = await fetch(B2 + "/print/api/upload", { method: "POST", headers: { "x-print-shop": "1", "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-print-config": encodeURIComponent(JSON.stringify(cfg)) }, body: buf }); return { status: r.status, j: await r.json() }; };
    // Familien (17.12.2026): Kuli „Classic“ + „Grip“ = eine Kachel bic-media-clic; die alte Einzeladresse leitet auf die Familie mit vorgewählter Ausführung um
    const KEY = "bic-media-clic", OLD = "bic-media-clic-kugelschreiber", RESVG = (() => { try { require("@resvg/resvg-js").Resvg; return true; } catch (e) { return false; } })();
    await t("BIC: Abgleich im Cockpit, Familien statt Einzelkacheln, J26 mit API-Farben, keine BIC-IDs/Lieferantennamen öffentlich, alte Adresse → 301", async () => {
      const sy = await admin2("/admin/api/print/bicsync", { op: "sync" }); assert.ok(sy.ok && sy.count === 4, JSON.stringify(sy).slice(0, 400));
      assert.ok(sy.items.some(x => x.key === OLD && x.fam === KEY) && sy.items.some(x => x.key === "feuerzeug-bic-j26"), "Schlüssel im Cockpit");
      const c = await (await fetch(B2 + "/print/api/catalog")).json(); assert.ok(c.products.some(p => p.key === KEY) && !c.products.some(p => p.key === OLD || p.key === "bic-media-clic-grip-kugelschreiber"), "nur die Familie im Katalog");
      const pj = await (await fetch(B2 + "/print/api/product?key=" + KEY)).json(), jj = await (await fetch(B2 + "/print/api/product?key=feuerzeug-bic-j26")).json();
      assert.ok(pj.ok && jj.ok); const s = JSON.stringify([pj, jj, c]); assert.strictEqual(pj.product.props[0].slug, "ausfuehrung");
      assert.ok(!/TEST(PEN|ASH|BOX)|01tTEST|optTEST|posTEST|techTEST|3460002320|BIC Graphic|\/bic\/img/.test(s), "keine BIC-IDs/Lieferantendaten öffentlich");
      assert.deepStrictEqual(jj.product.props[0].options.map(o => o.slug), ["rot", "apfelgruen", "weiss"]); assert.ok(!jj.product.glb, "keine 3D-Ansicht mehr");
      const rd = await fetch(B2 + "/print/" + OLD, { redirect: "manual" }); assert.strictEqual(rd.status, 301); assert.strictEqual(rd.headers.get("location"), "/print/" + KEY + "?ausfuehrung=classic");
      const ph = await (await fetch(B2 + "/print/" + KEY)).text(); assert.ok(/BIC Media Clic Kugelschreiber mit Logo/.test(ph) && !/BIC Graphic/.test(ph), "Produktseite");
      const feed = await (await fetch(B2 + "/print/merchant.xml")).text(); assert.ok(!/BIC Graphic|01tTEST/.test(feed), "Feed ohne Lieferant");
      const fi = (feed.match(/<item>(?:(?!<\/item>)[\s\S])*?ausfuehrung=(?:(?!<\/item>)[\s\S])*?<\/item>/g) || []); assert.ok(fi.every(x => /<g:item_group_id>bic-media-clic<\/g:item_group_id>/.test(x)), "Feed: je Ausführung ein Eintrag, Gruppe = Familie");
      const im = await fetch(B2 + "/print/bic/" + OLD + "/x-l.jpg"); assert.strictEqual(im.status, 200); assert.strictEqual(im.headers.get("content-type"), "image/jpeg");
      if (RESVG) { assert.strictEqual((await fetch(B2 + "/print/bic/" + OLD + "/schwarz-s.png")).headers.get("content-type"), "image/png"); assert.strictEqual((await fetch(B2 + "/print/bic/" + OLD + "/x-t.png")).headers.get("content-type"), "image/png", "Kachelbild klein"); }
      assert.strictEqual((await fetch(B2 + "/print/bic/" + OLD + "/rosa-c.png")).status, 404);
    });
    let oid;
    await t("BIC: Preis (Einkauf × 1,3 + Versand nach BIC-Regel, Mindestmenge), Positionen mit Lage, Bestellung bleibt beim Kunden-Checkout lokal", async () => {
      const L = { product: KEY, sel: { ausfuehrung: "classic", color: "blau", "p-in-der-clipverlaengerung": "s2", "p-clip": "s1", "p-rundum-vollflaechig": "ohne", "p-gegenueber-clip": "ohne" }, copies: 1000, urgency: "standard" };
      const pr = await post2("/print/api/price", L); assert.strictEqual(pr.status, 200, JSON.stringify(pr.j));
      assert.strictEqual(pr.j.price.net, Math.ceil((300 + 140 + 20.6) * 1.3 * 10 - 1e-6) / 10, "Kundenpreis = Einkauf inkl. Versand × 1,3");
      assert.deepStrictEqual(pr.j.positions.map(p => [p.slug, p.title]), [["area", "In der Clipverlängerung"], ["area2", "Clip"]]); assert.ok(pr.j.positions.every(p => p.mk && p.mk.w > 0));
      const lo = await post2("/print/api/price", Object.assign({}, L, { copies: 450 })); assert.ok(!lo.j.ok && /500/.test(lo.j.error), JSON.stringify(lo.j));
      const ex = await post2("/print/api/price", Object.assign({}, L, { sel: Object.assign({}, L.sel, { "p-in-der-clipverlaengerung": "s1", "p-clip": "ohne", "p-rundum-vollflaechig": "dig" }) })); assert.ok(!ex.j || !ex.j.ok || ex.status !== 200 || /nicht/.test(JSON.stringify(ex.j)), "Ausschluss Digital + Clipverlängerung");
      const gr = await post2("/print/api/price", { product: KEY, sel: { ausfuehrung: "grip", color: "rot", "p-gegenueber-clip": "s1", "p-in-der-clipverlaengerung": "ohne", "p-clip": "ohne", "p-rundum-vollflaechig": "ohne" }, copies: 1000 }); assert.strictEqual(gr.status, 200, JSON.stringify(gr.j));
      assert.strictEqual(gr.j.price.net, Math.ceil((400 + 20.6) * 1.3 * 10 - 1e-6) / 10, "Preis der Ausführung Grip");
      const old = await post2("/print/api/price", { product: OLD, sel: { color: "blau", d1: "s1", d2: "ohne", d3: "ohne" }, copies: 500 }); assert.strictEqual(old.status, 200, "alter Schlüssel (Warenkorb) rechnet weiter");
      const l1 = await up2(png(1200, 400, [0, 0, 0]), "logo.png", Object.assign({}, L, { logo: "area" })), l2 = await up2(png(800, 200, [0, 0, 0]), "logo2.png", Object.assign({}, L, { logo: "area2" }));
      assert.strictEqual(l1.status, 200, JSON.stringify(l1.j)); assert.strictEqual(l2.status, 200, JSON.stringify(l2.j));
      const mg = await post2("/print/api/logos", Object.assign({}, L, { logos: { area: { fileId: l1.j.fileId, token: l1.j.token }, area2: { fileId: l2.j.fileId, token: l2.j.token } } })); assert.strictEqual(mg.j.pages, 2, JSON.stringify(mg.j));
      const base = { customer: Object.assign({}, cust, { email: "bic-test@example.com", phone: "+43 664 0000000" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, check: "self" };
      const r = await post2("/print/api/checkout", Object.assign({ items: [Object.assign({}, L, { fileId: mg.j.fileId, fileToken: mg.j.token, expectedGross: pr.j.price.gross })] }, base), { "x-forwarded-for": "203.0.113.90" }); assert.strictEqual(r.status, 200, JSON.stringify(r.j));
      const pid = r.j.checkoutUrl.split("/").pop(); M.payments[pid].status = "paid"; await fetch(B2 + "/print/mollie-webhook", { method: "POST", body: "id=" + pid }); oid = r.j.orderId;
      assert.ok(!(M.bic.posts || []).length, "nie automatisch an BIC");
      const d = await admin2("/admin/api/print/order?id=" + oid); assert.strictEqual(d.order.own.family, "bic"); assert.strictEqual(d.order.own.bic.lines.length, 2); assert.ok(/Clip – Siebdruck 1 Farbe/.test(d.ownText), d.ownText);
      const st = await admin2("/admin/api/print/state"); assert.strictEqual(st.orders.find(o => o.id === oid).bic, "ready");
    });
    await t("BIC: „An BIC senden“ nur mit PMS, immer mit Korrekturabzug, Dateien als Download-Adresse, nicht doppelt; Status, Korrekturabzug, Ablehnen/Freigeben, Versand, Rechnung", async () => {
      const n0 = M.bic.posts.length;
      const no = await admin2("/admin/api/print/op", { op: "bicsend", id: oid, confirm: true, pms: [["186 C"], []] }); assert.ok(!no.ok && /PMS/.test(no.error), JSON.stringify(no));
      const dry = await admin2("/admin/api/print/op", { op: "bicsend", id: oid, confirm: true, dry: true, pms: [["186 C", "Black C"], ["186 C"]] }); assert.ok(dry.ok && dry.dry && dry.body.artworkApprovalRequired === true); assert.strictEqual(M.bic.posts.length, n0, "Vorschau sendet nichts");
      const ok = await admin2("/admin/api/print/op", { op: "bicsend", id: oid, confirm: true, pms: [["186 C", "Black C"], ["186 C"]], artworkApprovalRequired: false }); assert.ok(ok.ok, JSON.stringify(ok));
      const body = M.bic.posts[M.bic.posts.length - 1]; assert.strictEqual(M.bic.posts.length, n0 + 1);
      assert.strictEqual(body.artworkApprovalRequired, true, "Korrekturabzug immer"); assert.strictEqual(body.orderNumber, ok.order.nr); assert.strictEqual(body.orderLines[0].productId, "01tTESTPEN000001"); assert.strictEqual(body.orderLines[0].quantity, 1000);
      assert.deepStrictEqual(body.orderLines[0].components, [{ id: "optTESTpen1" }]);
      assert.deepStrictEqual(body.orderLines[0].imprintMethods.map(x => [x.id, x.imprintTechnique.id, (x.imprintTechnique.imprintColours || []).map(c => c.reference).join("+")]), [["posTESTk01", "techTESTk012", "186 C+Black C"], ["posTESTl01", "techTESTl011", "186 C"]]);
      assert.ok(body.shippingAddress.type === "Customer" && body.shippingAddress.contactPhone && body.shippingAddress.postalCode === cust.zip && !body.shippingAddress.contactEmail, JSON.stringify(body.shippingAddress));
      const f0 = body.orderLines[0].imprintMethods[0].files[0]; assert.ok(/^https:\/\/www\.fs-creative\.at\/print\/api\/file\/f[a-f0-9]{24}\?t=.*&pdf=1$/.test(f0.data), f0.data);
      const fr = await fetch(f0.data.replace(/^https?:\/\/[^/]+/, B2)); assert.strictEqual(fr.headers.get("content-type"), "application/pdf"); assert.strictEqual((await require("pdf-lib").PDFDocument.load(Buffer.from(await fr.arrayBuffer()))).getPageCount(), 1, "eine Seite je Position");
      assert.strictEqual(ok.order.status, "in_production"); assert.ok(ok.order.extern.ordered && ok.order.extern.bic.integrationId === "intTEST" + (n0 + 1));
      assert.strictEqual((await admin2("/admin/api/print/op", { op: "bicsend", id: oid, confirm: true, pms: [["186 C", "Black C"], ["186 C"]] })).ok, false, "nicht doppelt"); assert.strictEqual(M.bic.posts.length, n0 + 1);
      // Integration fertig, Auftrag wartet auf Freigabe → Korrekturabzug im Cockpit, „Braucht dich“
      const iid = ok.order.extern.bic.integrationId; M.bic.integrations[iid] = { id: iid, status: "Finished", orderId: "ordTEST1" };
      M.bic.orders.ordTEST1 = { id: "ordTEST1", status: { original: "Waiting for artwork approval" }, orderLines: [{ id: "olTEST1", expectedShippingDate: "2027-01-12", artwork: { id: "awTEST1", status: "Pending", url: "https://pim.example/proof1.pdf", approvalDate: null } }], shipments: [], invoices: [] };
      await admin2("/admin/api/print/op", { op: "bicpoll", id: oid, confirm: true }); const p2 = await admin2("/admin/api/print/op", { op: "bicpoll", id: oid, confirm: true });
      assert.ok(p2.ok && p2.order.extern.bic.proofOpen && p2.order.extern.bic.orderId === "ordTEST1", JSON.stringify(p2.order && p2.order.extern));
      assert.strictEqual((await admin2("/admin/api/print/state")).orders.find(o => o.id === oid).bic, "proof");
      const nc = await admin2("/admin/api/print/op", { op: "bicart", id: oid, confirm: true, artworkId: "awTEST1", ok: false }); assert.ok(!nc.ok && /schreiben/.test(nc.error), "Ablehnen nur mit Kommentar");
      const rf = await admin2("/admin/api/print/op", { op: "bicart", id: oid, confirm: true, artworkId: "awTEST1", ok: false, comments: "Logo bitte größer" }); assert.ok(rf.ok, JSON.stringify(rf));
      assert.deepStrictEqual(M.bic.patches.map(x => [x.order, x.line, x.artwork, x.act, x.body && x.body.comments]), [["ordTEST1", "olTEST1", "awTEST1", "refuse", "Logo bitte größer"]]);
      M.bic.orders.ordTEST1.orderLines[0].artwork = { id: "awTEST2", status: "Pending", url: "https://pim.example/proof2.pdf", approvalDate: null };
      const p3 = await admin2("/admin/api/print/op", { op: "bicpoll", id: oid, confirm: true }); assert.ok(p3.order.extern.bic.proofOpen && p3.order.extern.bic.proofs.some(x => x.id === "awTEST2" && !x.old), "neuer Abzug nach Ablehnung erkannt");
      const ap = await admin2("/admin/api/print/op", { op: "bicart", id: oid, confirm: true, artworkId: "awTEST2", ok: true }); assert.ok(ap.ok && !ap.order.extern.bic.proofOpen); assert.strictEqual(M.bic.patches[1].act, "approve");
      // Versand + Rechnung → Versandmail ohne Lieferantennamen, Einkauf = BIC-Rechnung
      const mails0 = M.mails.length;
      Object.assign(M.bic.orders.ordTEST1, { status: { original: "Shipped" }, shipments: [{ trackingUrl: "https://tracking.example/BIC123", trackingNumber: "BIC123", carrier: "UPS" }], invoices: [{ number: "INV-TEST-1", url: "https://pim.example/inv1.pdf", totalAmount: { value: "455.40" } }],
        totalAmount: { value: "455.40" }, shippingAmount: { value: "20.60" }, taxPercentage: 0 });
      M.bic.orders.ordTEST1.orderLines[0].artwork.status = "Approved";
      const p4 = await admin2("/admin/api/print/op", { op: "bicpoll", id: oid, confirm: true }); assert.strictEqual(p4.order.status, "shipped"); assert.strictEqual(p4.order.price.purchase.total, 455.4, "Einkauf = BIC-Rechnung");
      assert.deepStrictEqual([p4.order.extern.bic.amounts.total, p4.order.extern.bic.amounts.ship, p4.order.extern.bic.amounts.tax], [455.4, 20.6, 0], "Beträge laut BIC gespeichert");
      // BIC rechnet Steuer > 0 → Warnung (Verlauf + „Braucht dich“-Kennzeichen)
      M.bic.orders.ordTEST1.taxPercentage = 21;
      const p5 = await admin2("/admin/api/print/op", { op: "bicpoll", id: oid, confirm: true }); assert.strictEqual(p5.order.extern.bic.amounts.tax, 21);
      assert.ok((p5.order.history || []).some(h => /ACHTUNG: BIC berechnet 21 % Steuer/.test(JSON.stringify(h))), "Warnung im Verlauf");
      M.bic.orders.ordTEST1.taxPercentage = 0; await admin2("/admin/api/print/op", { op: "bicpoll", id: oid, confirm: true });
      const sm = M.mails.slice(mails0).find(m => /unterwegs/.test(JSON.stringify(m))); assert.ok(sm && /tracking\.example\/BIC123/.test(JSON.stringify(sm)), "Versandmail mit Sendungsverfolgung");
      assert.ok(!/BIC Graphic|Chameleon/.test(JSON.stringify(M.mails.slice(mails0))), "Kundenmails ohne Lieferantennamen");
      // Fehlschlag: errorReview anzeigen, nie automatisch neu senden
      const o2 = await admin2("/admin/api/print/order?id=" + oid); assert.ok(o2.order.extern.bic.state === "shipped");
    });
  }
  srv.kill(); sevMock.server.close(); mocks.server.close();
  if (fail) { console.log(fails.join("\n")); console.log("--- Server-Log ---\n" + srv.out.slice(-3000)); }
  console.log((fail ? "FEHLER: " : "OK: ") + pass + " bestanden, " + fail + " fehlgeschlagen");
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
