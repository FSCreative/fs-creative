"use strict";
/* Lieferung auf mehrere Adressen von Anfang bis Ende gegen Attrappen (nur erfundene Daten): Warenkorb mit 2 Artikeln → Zahlung → wartet auf Klick → EIN Auftrag mit Stückzahl je Adresse */
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const { PDFDocument } = require("pdf-lib"), createMocks = require("./print-mocks.js"), ROOT = path.join(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const mocks = createMocks(), fl = mocks.state.products.flyers; mocks.state.products.flyers = JSON.parse(JSON.stringify(fl)); const o = (slug, name) => ({ slug, name });
  await new Promise(r => mocks.server.listen(0, "127.0.0.1", r)); const mb = "http://127.0.0.1:" + mocks.server.address().port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsc-split-"));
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
    const file = async () => { const d = await PDFDocument.create(); d.addPage([154 / 25.4 * 72, 216 / 25.4 * 72]);
      const r = await fetch(B + "/print/api/upload", { method: "POST", headers: { "x-file-name": "split.pdf", "x-print-config": encodeURIComponent(JSON.stringify({ product: "flyer", sel: S, copies: 500 })), "content-type": "application/pdf", origin: B, "x-print-shop": "1" }, body: Buffer.from(await d.save()) });
      const j = await r.json(); assert.ok(j.fileId || (j.file && j.file.fileId), JSON.stringify(j).slice(0, 300)); return j.file || j; };
    const cust = { type: "company", company: "Muster GmbH", firstName: "Testperson", lastName: "Muster", email: "kunde@example.test", phone: "+43 660 0000000", street: "Musterweg 1", zip: "6793", city: "Gaschurn", country: "AT" };
    const A1 = { company: "Lager Fiktiv", firstName: "Mia", lastName: "Muster", street: "Testweg 1", zip: "1220", city: "Wien", country: "AT", phone: "+43 1 0000001" }, A2 = { firstName: "Tom", lastName: "Beispiel", street: "Probegasse 2", zip: "1160", city: "Wien", country: "AT" }, at = (a, copies) => Object.assign({ copies }, a);
    const ck = "s1." + Date.now(), H = { "content-type": "application/json", origin: B, cookie: "fsadmin=" + encodeURIComponent(ck + "." + require("crypto").createHmac("sha256", "t").update(ck).digest("hex")) };
    const order = async id => (await (await fetch(B + "/admin/api/print/order?id=" + id, { headers: H })).json()).order, op = async b => (await fetch(B + "/admin/api/print/op", { method: "POST", headers: H, body: JSON.stringify(Object.assign({ confirm: true }, b)) })).json();
    const state = async () => (await (await fetch(B + "/admin/api/print/state", { headers: H })).json()).orders;
    let f = await file(); const P = {}; for (const n of [250, 500]) { P[n] = await post("/print/api/price", { product: "flyer", sel: S, copies: n, customerType: "company" }); assert.ok(P[n].ok, JSON.stringify(P[n])); }
    const buy = (list, extra) => post("/print/api/checkout", Object.assign({ items: list.map(x => ({ product: "flyer", sel: S, copies: x[0], fileId: f.fileId, fileToken: f.token || f.fileToken, expectedGross: P[x[0]].price.gross, check: "self", split: x[1] })), customer: cust, payment: "mollie", acceptTerms: true, acceptFagg: true, acceptProof: true }, extra));
    const last = () => mocks.state.payments[Object.keys(mocks.state.payments).pop()], pay = async () => { const p = last(); p.status = "paid"; await fetch(B + "/print/mollie-webhook", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "id=" + p.id }); await sleep(2000); };
    const sum = l => +l.reduce((a, b) => a + b, 0).toFixed(2), FEE = 22.8;   // 19 € netto + 20 % USt
    let ids;
    await t("falsche Aufteilung wird abgelehnt, nichts wird angelegt", async () => {
      for (const [sp, re] of [[[at(A1, 300), at(A2, 100)], /zusammen 400/], [[at(A1, 300), at(A1, 200)], /doppelt/], [[at(A1, 300), at(Object.assign({}, A2, { zip: "" }), 200)], /Adresse 2/], [[at(A1, 300), at(Object.assign({}, A2, { country: "DE", zip: "80331" }), 200)], /Österreich|Land|Deutschland/]]) {
        const r = await buy([[500, sp]]); assert.strictEqual(r.status, 400, JSON.stringify(r)); assert.ok(re.test(r.error), r.error); }
      assert.strictEqual(Object.keys(mocks.state.payments).length, 0); });
    await t("Warenkorb mit 2 Artikeln: Aufpreis genau einmal in der Zahlung", async () => { const r = await buy([[500, [at(A1, 300), at(A2, 200)]], [250, [at(A2, 250)]]]); assert.ok(r.ok, JSON.stringify(r)); assert.strictEqual(+last().amount.value, sum([P[500].price.gross, P[250].price.gross, FEE])); });
    await t("bezahlt: geht nicht automatisch an die Druckerei", async () => { await pay(); assert.strictEqual(mocks.state.orders.length, 0); ids = (await state()).map(x => x.id); assert.strictEqual(ids.length, 2); });
    await t("Cockpit sieht beide Adressen, Preis und Aufpreis stimmen", async () => { const os = await Promise.all(ids.map(order)), a = os.find(x => x.copies === 500), b = os.find(x => x.copies === 250);
      assert.deepStrictEqual(a.shipSplit.map(x => [x.copies, x.zip]), [[300, "1220"], [200, "1160"]]); assert.strictEqual(a.price.splitFee.gross, FEE); assert.strictEqual(a.price.gross, sum([P[500].price.gross, FEE])); assert.ok(!b.shipSplit && !b.price.splitFee); assert.strictEqual(b.shipTo.zip, "1160"); });
    await t("Bestellmail nennt beide Adressen", async () => { const m = mocks.state.mails.map(x => JSON.stringify(x)).find(x => x.includes("Testweg 1") && x.includes("Probegasse 2")); assert.ok(m && /300 Stk/.test(m) && /200 Stk/.test(m)); });
    await t("Freigabe: EIN Auftrag, je Adresse die richtige Stückzahl", async () => { const r = await op({ op: "place", id: ids[0], force: true }); assert.ok(r.ok, JSON.stringify(r).slice(0, 500)); assert.strictEqual(mocks.state.orders.length, 1);
      const all = mocks.state.orders[0].items.map(i => i.shipments.map(s => [s.copies, s.address.postcode, s.address.companyName || ""])).sort((x, y) => y.length - x.length); assert.deepStrictEqual(all, [[[300, "1220", "Lager Fiktiv"], [200, "1160", ""]], [[250, "1160", all[1][0][2]]]]); });
    await t("zweiter Klick bestellt nicht doppelt", async () => { for (const id of ids) await op({ op: "place", id }); assert.strictEqual(mocks.state.orders.length, 1); });
    await t("normale Bestellung unverändert: kein Aufpreis, eine Sendung, geht automatisch raus", async () => { f = await file(); const r = await buy([[250]]); assert.ok(r.ok, JSON.stringify(r)); assert.strictEqual(+last().amount.value, P[250].price.gross); await pay(); assert.strictEqual(mocks.state.orders.length, 2); const s = mocks.state.orders[1].items[0].shipments; assert.strictEqual(s.length, 1); assert.strictEqual(s[0].copies, 250); assert.strictEqual(s[0].address.postcode, "6793"); });
    await t("Warenkorb-Link nimmt Lieferadressen mit, Überschreiben ohne Adressen entfernt sie", async () => {
      const mk = async b => (await fetch(B + "/admin/api/print/cartlink", { method: "POST", headers: H, body: JSON.stringify(Object.assign({ items: [{ product: "flyer", sel: S, copies: 500, needFile: true }] }, b)) })).json(), open = async l => { const u = new URL(l.url); return get("/print/api/cartremind?id=" + u.searchParams.get("wk") + "&t=" + u.searchParams.get("t")); };
      const l = await mk({ ship: [Object.assign({ n: [300] }, A1), Object.assign({ n: [200] }, A2)] }); assert.ok(l.ok, JSON.stringify(l)); const c = await open(l); assert.deepStrictEqual(c.ship.map(x => [x.n, x.zip, x.lastName]), [[[300], "1220", "Muster"], [[200], "1160", "Beispiel"]]);
      const l2 = await mk({ replace: [l.id] }); assert.strictEqual(l2.id, l.id); assert.ok(!(await open(l2)).ship); });
    console.log("print-split-e2e: " + ok + " ok");
  } catch (e) { console.log("✗ nach " + ok + ": " + e.stack); console.log(out.slice(-1500)); process.exitCode = 1; }
  srv.kill(); mocks.server.close(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} process.exit();
})();
