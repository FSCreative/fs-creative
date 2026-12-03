/* Ratgeber-Beiträge (print-blog.js). Aufruf: node test/print-blog.test.js – ohne Netz, KI und Google über Attrappen.
   Geprüft: Links nur auf erlaubte Shop-Adressen, Text-Format für das Cockpit, KI-Entwurf (Slug, Lieferanten-Filter, Link-Whitelist),
   Ablauf Entwurf → Bearbeiten → Veröffentlichen → Google-Profil (nur veröffentlicht), Wochenlauf nur montags und einmal je Woche. */
"use strict";
const assert = require("assert");
let pass = 0, fail = 0; const fails = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; fails.push("✗ " + name + "\n    " + (e && e.stack || e)); } }

const META = {};
const store = { getMeta: async k => (META[k] ? JSON.parse(JSON.stringify(META[k])) : null), setMeta: async (k, v) => { META[k] = JSON.parse(JSON.stringify(v)); } };
const escH = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const LINKS = [{ path: "/print/flyer", title: "Flyer", kind: "produkt", img: "https://www.fs-creative.at/print/bild/x/y/z/flyer.jpg?fm=jpg" }, { path: "/print/ratgeber/papier", title: "Papier", kind: "ratgeber" }, { path: "/print/online-designer", title: "Designer", kind: "seite" }];
let kiOut = null, gbpCalls = [], pushes = [];
const KI = { marketingOn: () => true, marketingGen: async () => ({ json: kiOut, eur: 0.4 }) };
const sent = [];
const B = require("../print-blog.js")({ store, log: () => {}, nowIso: () => new Date().toISOString(), escH, SITE: "https://www.fs-creative.at", send: (res, c, b) => { res.status = c; res.body = b; },
  scrub: s => String(s).replace(/print\.com/gi, "").replace(/\s{2,}/g, " "), ki: () => KI, push: async (tp, m) => { pushes.push(m); },
  links: async () => LINKS, questions: async () => ["Welches Papier für Flyer?"], queries: async () => [{ q: "flyer papier", impressions: 50, clicks: 1, position: 18 }],
  existing: () => ["Ratgeber: Papier"], existingSlugs: () => ["papier", "druckformate"], gbpOn: () => true, gbpPost: async o => { gbpCalls.push(o); return {}; },
  page: async (req, res, post, preview) => { const r = await B.render(post, { preview }); res.status = 200; res.body = r.main; } });
const { inline, normPath, slugify, toText, fromText } = B._test;
const J = (res, c, o) => { res.status = c; res.body = o; };
const call = async (method, p, body, q) => { const res = {}; const req = { method }; const readJson = async () => body || {}; await B.handleAdmin(req, res, p, new URL("https://x" + p + (q || "")), J, readJson); return res; };

(async () => {
  await t("Links nur auf erlaubte Shop-Adressen, Rest wird Text", () => {
    const a = { "/print/flyer": 1 };
    assert.strictEqual(inline("Siehe [Flyer](/print/flyer) und [böse](https://evil.com) **wichtig**", a), 'Siehe <a href="/print/flyer">Flyer</a> und böse <strong>wichtig</strong>');
    assert.strictEqual(inline("[x](https://www.fs-creative.at/print/flyer)", a), '<a href="/print/flyer">x</a>');
    assert.strictEqual(inline("[x](/print/unbekannt)", a), "x");
    assert.strictEqual(inline("<script>", a), "&lt;script&gt;");
    assert.strictEqual(normPath("/print/../admin"), ""); assert.strictEqual(normPath("/print?produkt=flyer-a5"), "/print?produkt=flyer-a5");
    assert.strictEqual(slugify("Größe & Grammatur für Flyer!"), "groesse-grammatur-fuer-flyer");
  });
  await t("Text-Format hin und zurück", () => {
    const p = { sections: [{ h: "Was ist Beschnitt?", paras: ["Absatz eins.", "Absatz zwei."], bullets: ["Punkt A", "Punkt B"] }, { h: "Fazit", paras: ["Ende."], bullets: [] }] };
    const txt = toText(p); assert.ok(/^## Was ist Beschnitt\?/.test(txt)); assert.ok(txt.indexOf("- Punkt A\n- Punkt B") > -1);
    assert.deepStrictEqual(fromText(txt), p.sections);
  });
  await t("KI-Entwurf: Slug eindeutig, Lieferant entfernt, nur erlaubte Produkt-Links", async () => {
    kiOut = { posts: [{ keyword: "flyer papier", why: "Suchbegriff mit 50 Impressionen", title: "Welches Papier für Flyer? Print.com-Tipp", short: "Papier für Flyer", desc: "d".repeat(140), slug: "papier",
      intro: "Kurz gesagt: 170 g.", sections: [{ h: "Grammatur", paras: ["Mehr dazu im [Ratgeber](/print/ratgeber/papier)."], bullets: [] }], faq: [{ q: "Matt oder glänzend?", a: "Kommt drauf an." }],
      products: ["/print/flyer", "/print/gibtsnicht"], gbp: "Neuer Ratgeber: welches Papier passt zu deinem Flyer? " + "x".repeat(400) }] };
    const r = await call("POST", "/admin/api/print/blog", { op: "generate", n: 1 });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body)); const p = r.body.posts[0];
    assert.notStrictEqual(p.slug, "papier"); assert.ok(!/print\.com/i.test(p.title)); assert.deepStrictEqual(p.products, ["/print/flyer"]); assert.strictEqual(p.status, "draft");
  });
  await t("Vorschau, Bearbeiten, Google-Profil erst nach Veröffentlichung, Veröffentlichen", async () => {
    let L = (await call("GET", "/admin/api/print/blog")).body; const id = L.posts[0].id;
    const pv = await call("GET", "/admin/api/print/blog/preview", null, "?id=" + id); assert.ok(/<h1>/.test(pv.body) && /href="\/print\/ratgeber\/papier"/.test(pv.body) && /flyer\.jpg/.test(pv.body));
    const s = await call("POST", "/admin/api/print/blog", { op: "save", id, title: "Papier für Flyer: die richtige Grammatur", text: "## Neu\n\nText mit [Flyer](/print/flyer).\n- A" });
    assert.strictEqual(s.body.post.title, "Papier für Flyer: die richtige Grammatur"); assert.ok(/## Neu/.test(s.body.post.text));
    assert.strictEqual((await call("POST", "/admin/api/print/blog", { op: "save", id, slug: "druckformate" })).status, 400);
    assert.strictEqual((await call("POST", "/admin/api/print/blog", { op: "gbp", id })).status, 400); assert.strictEqual(gbpCalls.length, 0);
    assert.strictEqual((await B.published()).length, 0);
    const pb = await call("POST", "/admin/api/print/blog", { op: "publish", id }); assert.strictEqual(pb.body.post.status, "published");
    const slug = pb.body.post.slug; assert.ok(await B.bySlug(slug));
    const g = await call("POST", "/admin/api/print/blog", { op: "gbp", id }); assert.strictEqual(g.status, 200); assert.strictEqual(gbpCalls.length, 1);
    assert.strictEqual(gbpCalls[0].link, "https://www.fs-creative.at/print/ratgeber/" + slug); assert.ok(/flyer\.jpg/.test(gbpCalls[0].image));
    assert.strictEqual((await call("POST", "/admin/api/print/blog", { op: "discard", id })).status, 400);
    await call("POST", "/admin/api/print/blog", { op: "unpublish", id }); assert.strictEqual((await B.published()).length, 0);
  });
  await t("Wochenlauf: nur montags ab 6 Uhr, einmal je Woche", async () => {
    const RealDate = Date, at = iso => { global.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [iso])); } static now() { return new RealDate(iso).getTime(); } }; };
    kiOut = { posts: [1, 2].map(i => ({ keyword: "k" + i, why: "w", title: "Titel " + i, short: "T" + i, desc: "d", slug: "titel-" + i, intro: "i", sections: [{ h: "h", paras: ["p"], bullets: [] }], faq: [], products: [], gbp: "g" })) };
    const n0 = (await B.data()).posts.length;
    try {
      at("2026-12-08T04:30:00Z"); await B.tick(); assert.strictEqual((await B.data()).posts.length, n0);   /* Dienstag */
      at("2026-12-07T04:30:00Z"); await B.tick(); assert.strictEqual((await B.data()).posts.length, n0);   /* Montag 5:30 Wien */
      at("2026-12-07T06:00:00Z"); await B.tick(); assert.strictEqual((await B.data()).posts.length, n0 + 2); assert.strictEqual(pushes.length, 1);
      await B.tick(); assert.strictEqual((await B.data()).posts.length, n0 + 2);
    } finally { global.Date = RealDate; }
  });
  console.log(fails.join("\n")); console.log(pass + " bestanden, " + fail + " fehlgeschlagen"); process.exit(fail ? 1 : 0);
})();
