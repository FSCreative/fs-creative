"use strict";
/* Probedruck von Anfang bis Ende gegen Attrappen (keine echten Dienste, nur erfundene Daten): bestellen → bezahlen → Code + Link in der Mail → Auflage mit Abzug → einmalig */
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const { PDFDocument } = require("pdf-lib"), createMocks = require("./print-mocks.js"), ROOT = path.join(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const mocks = createMocks(), fl = mocks.state.products.flyers; mocks.state.products.flyers = JSON.parse(JSON.stringify(fl)); const o = (slug, name) => ({ slug, name });
  mocks.state.products.flyers.properties.push({ slug: "sample", title: "Gedrucktes Muster", locked: false, required: false, options: [o("none", "Ohne"), o("sample_with_voucher", "Gedrucktes Muster inkl. Gutschein"), o("sample_with_watermark", "Probedruck inkl. Wasserzeichen")] });
  { const ps = mocks.state.products.posters = JSON.parse(JSON.stringify(mocks.state.products.posters)), c = ps.properties.find(x => x.slug === "copies"); c.options = []; c.rangeSets = [{ summary: [1, 5, 50, 100], options: [{ steps: 1, min: 1, max: 500 }], printingmethod: "digital" }]; }
  { const np = mocks.state.products.notepads = JSON.parse(JSON.stringify(mocks.state.products.notepads)); np.properties.find(x => x.slug === "copies").rangeSets[0].options[0].min = 1; np.properties.push({ slug: "printtype", title: "Druck", locked: false, required: true, options: [o("40", "4/0")] }); }
  mocks.state.priceOf = (sku, x) => (/watermark/.test(x.sample || "") ? (x.size === "a4" ? 60 : 0) : 20);
  await new Promise(r => mocks.server.listen(0, "127.0.0.1", r)); const mb = "http://127.0.0.1:" + mocks.server.address().port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-probe-"));
  fs.readdirSync(ROOT).filter(f => /\.(js|html|css|xml|txt|webmanifest|json)$/.test(f) && fs.statSync(path.join(ROOT, f)).isFile()).forEach(f => fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)));
  ["admin-cockpit", "print", "logos"].forEach(d => { if (fs.existsSync(path.join(ROOT, d))) fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true }); });
  fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"), "dir");
  const port = 6600 + Math.floor(Math.random() * 300), B = "http://127.0.0.1:" + port;
  const env = Object.assign({}, process.env, { PORT: String(port), DATA_DIR: path.join(dir, "data"), ADMIN_AUTH_SECRET: "t", ADMIN_PASSWORD: "x", PRINT_SHOP_LIVE: "1", PRINTCOM_API_KEY: "pc-test-key", PRINTCOM_BASE: mb + "/pc", PRINTCOM_PLATFORM_BASE: mb + "/pc",
    PRINT_CMS_BASE: mb + "/cms", MAIL_API_URL: mb + "/mail/api/mails", MAIL_API_TOKEN: "mt", MOLLIE_PRINT_API_KEY: "test_mollie_print", PRINT_MOLLIE_BASE: mb + "/mollie", PRINT_PUBLIC_URL: B, PRINT_ANCHORS_FILE: "off", PRINT_IMPORT: "0", PRINT_XMAS: "0" });
  ["DATABASE_URL", "ANTHROPIC_API_KEY", "RAILWAY_API_TOKEN", "CF_API_TOKEN", "PRINT_SECRET"].forEach(k => delete env[k]);
  fs.mkdirSync(env.DATA_DIR, { recursive: true });
  const srv = cp.spawn(process.execPath, ["server.js"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] }); let out = ""; srv.stdout.on("data", d => (out += d)); srv.stderr.on("data", d => (out += d));
  const get = async p => (await fetch(B + p)).json();
  const post = async (p, body) => { const r = await fetch(B + p, { method: "POST", headers: { "content-type": "application/json", origin: B, "x-print-shop": "1" }, body: JSON.stringify(body) }); return Object.assign(await r.json(), { status: r.status }); };
  let ok = 0; const t = async (n, f) => { await f(); ok++; console.log("ok " + n); };
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(B + "/admin/login"); break; } catch (e) { await sleep(100); } }
    for (let i = 0; i < 40; i++) { const c = await get("/print/api/catalog"); if (c.ready) break; await sleep(250); }
    const pr = (await get("/print/api/product?key=flyer")).product, S = Object.assign({}, pr.start ? pr.start.sel : pr.defaults, { size: "a5", printtype: "40" });
    await t("Auswahl: genau zwei Möglichkeiten, kein Herstellergutschein", async () => { const p = pr.props.find(x => x.slug === "sample"); assert.strictEqual(p.title, "Probedruck");
      assert.deepStrictEqual(p.options.map(x => x.name), ["Kein Probedruck", "Probedruck mit Wasserzeichen"]); assert.ok(/Auflage wieder ab/.test(p.options[1].desc), p.options[1].desc); });
    const file = async sel => { const d = await PDFDocument.create(); d.addPage([154 / 25.4 * 72, 216 / 25.4 * 72]);
      const r = await fetch(B + "/print/api/upload", { method: "POST", headers: { "x-file-name": "probe.pdf", "x-print-config": encodeURIComponent(JSON.stringify({ product: "flyer", sel, copies: 100 })), "content-type": "application/pdf", origin: B, "x-print-shop": "1" }, body: Buffer.from(await d.save()) });
      const j = await r.json(); assert.ok(j.fileId || (j.file && j.file.fileId), JSON.stringify(j).slice(0, 300)); return j.file || j; };
    const cust = { type: "company", company: "Muster GmbH", firstName: "Testperson", lastName: "Muster", email: "kunde@example.test", phone: "+43 660 0000000", street: "Musterweg 1", zip: "6793", city: "Gaschurn", country: "AT" };
    const price = (sel, copies, voucher) => post("/print/api/price", { product: "flyer", sel, copies, voucher, customerType: "company" });
    const buy = async (sel, copies, voucher) => { const p = await price(sel, copies, ""); assert.ok(p.ok, JSON.stringify(p)); const f = await file(sel);
      return Object.assign(await post("/print/api/checkout", { items: [{ product: "flyer", sel, copies, fileId: f.fileId, fileToken: f.token || f.fileToken, expectedGross: p.price.gross, check: "review" }], customer: cust, payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true, voucher: voucher || "" }), { p: p.price }); };
    const last = () => mocks.state.payments[Object.keys(mocks.state.payments).pop()];
    const pay = async () => { const p = last(); p.status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "id=" + p.id }); await sleep(1500); };
    const status = async a => { const x = await get("/print/api/order/" + a.orderId + "?t=" + a.token); return x.order || x; };
    const W = Object.assign({}, S, { sample: "sample_with_watermark" }), N = Object.assign({}, S, { sample: "none" }); let A, M, code, st;
    await t("Probedruck: Menge immer 1, auch wenn 500 verlangt werden", async () => { const p = await price(W, 500); assert.ok(p.ok, JSON.stringify(p) + JSON.stringify(W)); assert.strictEqual(p.copies, 1); assert.ok(p.price.gross > 0 && p.price.gross < 15, String(p.price.gross)); });
    await t("nur für Firmen: Private bekommen weder Preis noch Bestellung", async () => { const p = await post("/print/api/price", { product: "flyer", sel: W, copies: 1, customerType: "private" }); assert.ok(!p.ok && /nur für Firmen/.test(p.error), JSON.stringify(p)); const g = await price(W, 1), f = await file(W);
      const r = await post("/print/api/checkout", { items: [{ product: "flyer", sel: W, copies: 1, fileId: f.fileId, fileToken: f.token || f.fileToken, expectedGross: g.price.gross, check: "review" }], customer: Object.assign({}, cust, { type: "private" }), payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true }); assert.ok(r.status === 400 && /nur für Firmen/.test(r.error), JSON.stringify(r)); });
    await t("über 30 €: kein Probedruck", async () => { const X = Object.assign({}, W, { size: "a4" }), p = await price(X, 1); assert.ok(!p.ok && /Probedruck/.test(p.error), JSON.stringify(p)); });
    await t("vor der Zahlung gibt es noch keinen Code", async () => { A = await buy(W, 1); assert.ok(A.ok, JSON.stringify(A)); assert.ok(!(await status(A)).probe); });
    await t("nach der Zahlung: Code über den bezahlten Betrag, auch in der Bestellmail mit Link", async () => { await pay(); st = await status(A); assert.ok(st.probe, JSON.stringify(st).slice(0, 400)); code = st.probe.code; assert.strictEqual(st.probe.gross, A.p.gross);
      const m = mocks.state.mails.map(x => JSON.stringify(x)).find(x => x.indexOf(code) > -1 && x.indexOf(cust.email) > -1); assert.ok(m && /probe=/.test(m), "Mail mit Code und Link"); });
    await t("Link legt die Auflage mit gleicher Datei in den Warenkorb", async () => { const j = await get(st.probe.url.replace(B, "").replace("/print?probe=", "/print/api/probe?id=")); assert.ok(j.ok, JSON.stringify(j)); assert.strictEqual(j.item.sel.sample, "none"); assert.ok(j.item.copies > 1); assert.strictEqual(j.item.probe, code); assert.ok(j.item.fileId); });
    await t("Code gilt nicht für einen weiteren Probedruck", async () => { const r = await buy(W, 1, code); assert.strictEqual(r.status, 400); assert.ok(/Auflage/.test(r.error), r.error); });
    await t("unter 100 € netto keine Gutschrift", async () => { const r = await buy(N, 100, code); assert.strictEqual(r.status, 400); assert.ok(/100 € netto/.test(r.error), r.error); });
    mocks.state.priceOf = (sku, x) => (/watermark/.test(x.sample || "") ? 0 : +x.copies >= 250 ? 140 : 20);
    await t("Auflage: Zahlung genau um den Betrag niedriger", async () => { const q = await price(N, 250, code); assert.strictEqual(q.voucher.credit.gross, A.p.gross); assert.strictEqual(q.voucher.credit.min, 100); M = await buy(N, 250, code); assert.ok(M.ok, JSON.stringify(M)); assert.strictEqual((+last().amount.value).toFixed(2), (M.p.gross - A.p.gross).toFixed(2)); });
    await t("schon eingelöst: kein zweites Mal", async () => { await pay(); const q = await price(N, 100, code); assert.ok(/eingelöst/.test(q.voucherErr), JSON.stringify(q.voucherErr)); const r = await buy(N, 100, code); assert.strictEqual(r.status, 400); });
    await t("Einkauf: mit Wasserzeichen und 1 Stück angefragt", async () => { const l = mocks.state.log.filter(x => /\/price$/.test(x.path) && x.body && x.body.options.sample === "sample_with_watermark"); assert.ok(l.length); l.forEach(x => assert.strictEqual(+x.body.options.copies, 1)); });
    await t("Druckprodukt ab 1 Stück ohne Muster-Option: Probedruck wählbar, Hersteller sieht nur 1 Stück", async () => { const q = (await get("/print/api/product?key=plakate")).product, p = (q.props || []).find(x => x.slug === "sample"); assert.ok(p, JSON.stringify(q.qty)); assert.strictEqual(p.options[1].slug, "sample_single");
      mocks.state.priceOf = () => 6; const n0 = mocks.state.log.length, r = await post("/print/api/price", { customerType: "company", product: "plakate", sel: Object.assign({}, q.start ? q.start.sel : q.defaults, { sample: "sample_single" }), copies: 50 }); assert.ok(r.ok, JSON.stringify(r)); assert.strictEqual(r.copies, 1); assert.ok(r.labels.some(l => l[0] === "Probedruck"));
      const l = mocks.state.log.slice(n0).filter(x => x.body && x.body.options); assert.ok(l.length && l.every(x => x.body.options.sample === undefined && +x.body.options.copies === 1), JSON.stringify(l.map(x => x.body.options)));
      const m = await post("/print/api/price", { customerType: "company", product: "plakate", sel: q.start ? q.start.sel : q.defaults, copies: 50 }); assert.ok(m.ok && !m.labels.some(l => l[0] === "Probedruck"), "steht nicht auf normalen Bestellungen"); });
    await t("auch bei Produkten außerhalb des festen Katalogs", async () => { const ck = "s1." + Date.now(), h = { "content-type": "application/json", origin: B, cookie: "fsadmin=" + encodeURIComponent(ck + "." + require("crypto").createHmac("sha256", "t").update(ck).digest("hex")) };
      const z = await (await fetch(B + "/admin/api/print/sortiment", { method: "POST", headers: h, body: JSON.stringify({ op: "set", sku: "notepads", on: true }) })).text(); const r = await get("/print/api/product?key=notepads"); assert.ok(r.product, z.slice(0, 200) + JSON.stringify(r)); assert.ok(r.product, JSON.stringify(r)); const p = r.product.props.find(x => x.slug === "sample"); assert.ok(p, JSON.stringify([r.product.kind, r.product.qty, r.product.cat, r.product.props.map(x => x.slug)])); });
    console.log("print-probe-e2e: " + ok + " ok");
  } catch (e) { console.log("✗ nach " + ok + ": " + e.stack); console.log(out.slice(-1500)); process.exitCode = 1; }
  srv.kill(); mocks.server.close(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} process.exit();
})();
