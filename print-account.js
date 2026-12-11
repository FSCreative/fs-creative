"use strict";
// Druckshop-Kundenkonten: Registrierung mit E-Mail + Passwort, Bestätigung per 6-stelligem Code (Mail), Login, Passwort vergessen (Code),
// Profil (Rechnungs-/Lieferadresse), Warenkorb im Konto (30 Tage), letzte Bestellungen. Sitzung = signiertes Cookie (30 Tage, HttpOnly).
// Gespeichert in print_meta „print_customers“ (eine Map, für die Größe des Shops ausreichend). Passwörter nur als scrypt-Hash.
const crypto = require("crypto");

module.exports = function (D) {
  const { store, mail, sig, sigOk, limited, nowIso } = D;
  const COOKIE = "ps_kunde", DAY = 864e5, SESSION_DAYS = 30, CODE_MIN = 15, CART_DAYS = 30;
  const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  const normMail = e => clip(e, 160).toLowerCase();
  const mailOk = e => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e);
  let CACHE = null;
  async function all() { if (!CACHE) CACHE = (await store.getMeta("print_customers").catch(() => null)) || {}; return CACHE; }
  async function save() { await store.setMeta("print_customers", CACHE || {}); }
  const byId = async id => { const m = await all(); return Object.values(m).find(c => c.id === id) || null; };
  // scrypt asynchron (blockiert den Server nicht bei vielen gleichzeitigen Anmeldungen); Passwortlänge begrenzt
  const hash = (pw, salt) => new Promise((ok, no) => crypto.scrypt(String(pw).slice(0, 200), salt, 32, (e, k) => e ? no(e) : ok(k.toString("hex"))));
  async function pwOk(c, pw) { if (!c || !c.pw) { await hash(pw, "x".repeat(32)); return false; } const h = Buffer.from(await hash(pw, c.pw.salt), "hex"), x = Buffer.from(c.pw.h, "hex"); return h.length === x.length && crypto.timingSafeEqual(h, x); }
  async function setPw(c, pw) { const salt = crypto.randomBytes(16).toString("hex"); c.pw = { salt, h: await hash(pw, salt) }; }
  // Passwort-Sicherheit (Simon 12.11.2026): mind. 8 Zeichen, Buchstaben UND Zahlen, keine gängigen Passwörter, nicht die eigene E-Mail – gleiche Regel wie im Shop (print/app.js pwIssue)
  const PW_COMMON = /^(passwort|password|qwertz|qwerty|asdf|abc|test|hallo|willkommen|welcome|admin|letmein|iloveyou|sommer|winter|fussball|monkey)\d*!?$|^(\d)\1+$|^(0?123456789?0?|987654321|11111111|12341234)$/i;
  const pwBad = (pw, email) => { const p = String(pw || ""), loc = String(email || "").split("@")[0].toLowerCase();
    if (p.length < 8) return "Das Passwort braucht mindestens 8 Zeichen.";
    if (p.length > 200) return "Das Passwort ist zu lang (max. 200 Zeichen).";
    if (!/[a-zäöüß]/i.test(p) || !/\d/.test(p)) return "Das Passwort braucht Buchstaben und Zahlen.";
    if (PW_COMMON.test(p) || (loc.length >= 4 && p.toLowerCase().indexOf(loc) > -1)) return "Dieses Passwort ist zu leicht zu erraten – bitte ein anderes wählen.";
    return null; };
  // je Konto: max. 10 falsche Passwörter in 15 Min.; Codes frühestens alle 60 s und max. 6 pro Stunde (gegen Mail-Flut)
  const { hitCounter } = require("./client-ip.js"), PW_FAILS = hitCounter(5000, 3600000), CODE_SENT = hitCounter(5000, 3600000);
  const pwLocked = email => PW_FAILS.count(email, 900000) >= 10;
  // Code: 6 Ziffern, nur als Hash gespeichert, 15 Minuten gültig, max. 5 Versuche
  function newCode(c, purpose) { const code = String(crypto.randomInt(0, 1e6)).padStart(6, "0"); c.code = { h: crypto.createHash("sha256").update(code + c.id).digest("hex"), purpose, exp: Date.now() + CODE_MIN * 60e3, tries: 0 }; return code; }
  function codeOk(c, code, purpose) {
    const k = c && c.code; if (!k || k.purpose !== purpose || Date.now() > k.exp) return "Der Code ist abgelaufen – bitte einen neuen anfordern.";
    if (k.tries >= 5) return "Zu viele Versuche – bitte einen neuen Code anfordern.";
    const h = crypto.createHash("sha256").update(String(code || "").replace(/\D/g, "") + c.id).digest("hex");
    if (h !== k.h) { k.tries++; return "Der Code stimmt nicht."; }
    c.code = null; return null;
  }
  async function sendCode(c, purpose, to) {
    const k = c.id + "|" + (to || c.email);
    if (c.code && c.code.purpose === purpose && c.code.exp - CODE_MIN * 60e3 > Date.now() - 60000) return;   // gerade erst geschickt
    if (CODE_SENT.hit(k, 6, 3600000)) return;   // zu viele Codes in einer Stunde – still ignorieren (keine Auskunft über das Konto)
    const code = newCode(c, purpose); await save();
    const t = purpose === "reset" ? "Passwort zurücksetzen" : purpose === "email" ? "Neue E-Mail-Adresse bestätigen" : "E-Mail-Adresse bestätigen";
    await mail(to || c.email, code + " – dein Code für den FS Creative Druckshop", t, ["Hallo" + (c.firstName ? " " + c.firstName : "") + ",",
      purpose === "reset" ? "mit diesem Code kannst du ein neues Passwort für dein Kundenkonto im Druckshop setzen:" : purpose === "email" ? "du möchtest die E-Mail-Adresse deines Kundenkontos im FS Creative Druckshop auf diese Adresse ändern. Bitte bestätige mit diesem Code:" : "danke für deine Registrierung im FS Creative Druckshop. Bitte bestätige deine E-Mail-Adresse mit diesem Code:"],
      [["Dein Code", code]], ["Der Code ist " + CODE_MIN + " Minuten gültig. Wenn du das nicht angefordert hast, kannst du diese Mail ignorieren."]);
  }
  // ── Sitzung ──
  const cookieOf = req => { const m = String(req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]+)")); return m ? decodeURIComponent(m[1]) : ""; };
  async function current(req) {
    const v = cookieOf(req), m = v.match(/^([A-Za-z0-9]{8,40})\.(\d{10,13})\.([a-f0-9]{40})$/); if (!m) return null;
    if (+m[2] < Date.now() || !sigOk("kunde", m[1] + "." + m[2], m[3])) return null;
    const c = await byId(m[1]); return c && c.verified ? c : null;
  }
  function cookie(c) { const exp = Date.now() + SESSION_DAYS * DAY, v = c.id + "." + exp + "." + sig("kunde", c.id + "." + exp);
    return COOKIE + "=" + encodeURIComponent(v) + "; Path=/; Max-Age=" + SESSION_DAYS * 86400 + "; HttpOnly; SameSite=Lax" + (D.secure ? "; Secure" : ""); }
  const clearCookie = () => COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" + (D.secure ? "; Secure" : "");
  // ── Profil ──
  const ADDR = ["type", "company", "uid", "firstName", "lastName", "phone", "street", "zip", "city", "country"];
  // keepType: Profil-Formular darf Kontotyp nicht ändern (Umstellung Privat ↔ Firma nur über /account/type in den Einstellungen)
  function profileIn(c, p, keepType) { p = Object.assign({}, p || {}); if (keepType) { delete p.type; if (c.type !== "company") { delete p.company; delete p.uid; } }
    ADDR.forEach(k => { if (p[k] !== undefined) c[k] = clip(p[k], k === "street" ? 120 : k === "company" ? 120 : 80); });
    c.type = c.type === "company" ? "company" : "private"; c.country = "AT"; if (c.uid) c.uid = c.uid.replace(/[\s.\-]/g, "").toUpperCase(); }
  const pub = c => ({ id: c.id, email: c.email, verified: !!c.verified, createdAt: c.createdAt, type: c.type || "private", company: c.company || "", uid: c.uid || "", firstName: c.firstName || "", lastName: c.lastName || "",
    phone: c.phone || "", street: c.street || "", zip: c.zip || "", city: c.city || "", country: c.country || "AT", newsletter: !!c.newsletter,
    uidValid: c.uidCheck ? !!c.uidCheck.valid : null, typeAt: c.typeAt || "", pendingEmail: c.pendingEmail || "", drafts: draftsOf(c), saved: savedOf(c),
    features: { bc: !!(c.features && c.features.bc) }, org: orgPub(c) });
  // ── Visitenkarten-Vorlagen (Simon 19.11.2026): vom Cockpit je Konto freigeschaltet – eigene Schriften + Vorlagen (Designer-Stand) im Konto ──
  const bcOn = c => !!(c && c.features && c.features.bc && c.type === "company");   // nur Firmenkonten
  const FONT_MAX = 10 * 1048576, TPL_MAX = 30 * 1048576;
  const fontKind = b => { if (!b || b.length < 12) return ""; const h = b.subarray(0, 4).toString("binary"); return h === "\u0000\u0001\u0000\u0000" || h === "true" ? "ttf" : h === "OTTO" ? "otf" : h === "wOFF" ? "woff" : h === "wOF2" ? "woff2" : ""; };
  const FONT_CT = { ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2" };
  const readRaw = (req, max) => new Promise((ok, no) => { const parts = []; let n = 0; req.on("data", d => { n += d.length; if (n > max) { no(Object.assign(new Error("Datei zu groß"), { status: 413 })); req.destroy(); } else parts.push(d); }); req.on("end", () => ok(Buffer.concat(parts))); req.on("error", no); });
  const newId = pre => pre + crypto.randomBytes(10).toString("hex");
  const bcOf = c => ({ fonts: (c.bcFonts || []).slice(0, 40), templates: (c.bcTemplates || []).slice(0, 60) });
  // ── Firmen-Team (Simon 11.12.2026): Firmenkonto mit Portal = Inhaber (Admin); weitere Personen mit eigenem Konto per Einladung.
  // Mitarbeiter-Konto: c.org = Id des Firmenkontos, c.orgRole = "admin" | "member", c.orgSite = Standort-Id. Firmenkonto: bcSites (Standorte),
  // bcInvites (offene Einladungen, 14 Tage), orgSite (eigener Standort des Inhabers). Vorlagen/Schriften liegen weiter nur im Firmenkonto.
  const INV_DAYS = 14, INV_SENT = hitCounter(5000, 3600000);
  const findId = id => CACHE ? Object.values(CACHE).find(y => y.id === id) || null : null;   // synchron – CACHE ist nach current()/all() geladen
  function orgOf(c) {
    if (!c) return null;
    if (c.org) { const o = findId(c.org); return o && o.id !== c.id && bcOn(o) ? { owner: o, role: c.orgRole === "admin" ? "admin" : "member", site: c.orgSite || "" } : null; }
    return bcOn(c) ? { owner: c, role: "owner", site: c.orgSite || "" } : null;
  }
  const isAdm = ctx => !!ctx && (ctx.role === "owner" || ctx.role === "admin");
  const sitesOf = o => (o.bcSites || []).slice(0, 100);
  const siteOf = (o, id) => (id && sitesOf(o).find(s => s.id === id)) || null;
  const membersOf = o => Object.values(CACHE || {}).filter(y => y.org === o.id && y.id !== o.id);
  const invitesOf = o => (o.bcInvites || []).filter(i => i && i.exp > Date.now());
  const nameOf = y => [y.firstName, y.lastName].filter(Boolean).join(" ");
  const orgPub = c => { const ctx = orgOf(c); if (!ctx) return null; const s = siteOf(ctx.owner, ctx.site);
    return { role: ctx.role, admin: isAdm(ctx), company: ctx.owner.company || "", site: s ? s.label : "", sites: sitesOf(ctx.owner).length }; };
  function teamOf(o) {
    return [{ id: o.id, name: nameOf(o), email: o.email, role: "owner", site: o.orgSite || "" }]
      .concat(membersOf(o).map(y => ({ id: y.id, name: nameOf(y), email: y.email, role: y.orgRole === "admin" ? "admin" : "member", site: y.orgSite || "", at: y.orgAt || "" })));
  }
  function bcState(c, ctx) {
    const o = ctx.owner, adm = isAdm(ctx), mine = siteOf(o, ctx.site);
    return Object.assign({ ok: true }, bcOf(o), { role: ctx.role, admin: adm, me: c.id, company: o.company || "", uid: o.uid || "", uidValid: !!(o.uidCheck && o.uidCheck.valid),
      billing: { company: o.company || "", street: o.street || "", zip: o.zip || "", city: o.city || "" }, mySite: mine ? mine.id : "",
      sites: adm ? sitesOf(o) : mine ? [mine] : [] }, adm ? { team: teamOf(o), invites: invitesOf(o).map(i => ({ id: i.id, email: i.email, role: i.role, site: i.site, at: i.at, exp: new Date(i.exp).toISOString() })) } : {});
  }
  const invTok = (o, i) => o.id + "." + i.id + "." + i.exp + "." + sig("bcinv", o.id + "." + i.id + "." + i.exp);
  function invOf(t) {   // Einladungs-Link prüfen: Signatur, Ablauf, Einladung noch offen, Portal noch freigeschaltet
    const mm = String(t || "").match(/^([A-Za-z0-9]{8,40})\.(inv[a-f0-9]{20})\.(\d{10,13})\.([a-f0-9]{40})$/); if (!mm) return { error: "Der Einladungs-Link ist ungültig." };
    if (!sigOk("bcinv", mm[1] + "." + mm[2] + "." + mm[3], mm[4])) return { error: "Der Einladungs-Link ist ungültig." };
    if (+mm[3] < Date.now()) return { error: "Die Einladung ist abgelaufen – bitte deinen Firmen-Admin um eine neue." };
    const o = findId(mm[1]), i = o && invitesOf(o).find(y => y.id === mm[2] && y.exp === +mm[3]);
    if (!o || !bcOn(o) || !i) return { error: "Die Einladung gilt nicht mehr – bitte deinen Firmen-Admin um eine neue." };
    return { owner: o, inv: i };
  }
  function siteIn(b) {   // Standort aus dem Formular: Bezeichnung, Firma/Abteilung, Straße, PLZ, Ort, Land (+ Telefon für den Paketdienst)
    const s = { label: clip(b.label, 60), company: clip(b.company, 120), street: clip(b.street, 120), zip: clip(b.zip, 10), city: clip(b.city, 80), country: clip(b.country || "AT", 2).toUpperCase(), phone: clip(b.phone, 40) };
    const bad = [];
    if (s.label.length < 2) bad.push("Bezeichnung"); if (!s.street || !/\d/.test(s.street)) bad.push("Straße und Hausnummer"); if (!s.city) bad.push("Ort");
    if (D.addrOk ? !D.addrOk(s.country, s.zip) : !/^\d{4}$/.test(s.zip)) bad.push("PLZ/Land");
    if (s.phone && (!/^[+0-9 ()\/-]{6,40}$/.test(s.phone) || s.phone.replace(/[^\d+]/g, "").length > 15)) bad.push("Telefon");
    return bad.length ? { error: "Bitte prüfen: " + bad.join(", ") } : { site: s };
  }
  async function sendInvite(o, i, by) {
    const link = (D.base ? D.base() : "") + "/print?konto&team=" + encodeURIComponent(invTok(o, i)), s = siteOf(o, i.site);
    await mail(i.email, "Einladung: Visitenkarten für " + (o.company || "deine Firma") + " bestellen", "Du bist ins Firmen-Team eingeladen", ["Hallo,",
      (nameOf(by) || o.company || "Deine Firma") + " hat dich ins Visitenkarten-Portal von " + (o.company || "eurer Firma") + " im FS Creative Druckshop eingeladen.",
      "Dort trägst du deine Daten in die Firmenvorlage ein, siehst die Vorschau und bestellst deine Visitenkarten – geliefert wird an deinen Standort, die Rechnung geht an die Firma."],
      [["Firma", o.company || ""], ["Dein Standort", s ? s.label : "wird noch zugeordnet"], ["Rolle", i.role === "admin" ? "Admin" : "Mitarbeiter:in"], ["Einladung annehmen", link, "button"]],
      ["Der Link ist " + INV_DAYS + " Tage gültig. Melde dich mit dieser E-Mail-Adresse (" + i.email + ") an oder lege damit ein Kundenkonto an.", "Wenn du die Einladung nicht erwartet hast, kannst du diese Mail einfach ignorieren."]);
  }
  // Einladung ansehen (ohne Anmeldung) und annehmen (angemeldet, Konto mit der eingeladenen E-Mail-Adresse)
  async function teamInvite(req, res, p, ip, J) {
    if (limited("acctbcinv", ip, 30, 3600e3)) return J(res, 429, { ok: false, error: "Zu viele Anfragen – bitte später erneut" });
    await all();
    if (req.method === "GET") { const u = new URL(req.url, "http://x"), r = invOf(u.searchParams.get("t")); if (r.error) return J(res, 400, { ok: false, error: r.error });
      const s = siteOf(r.owner, r.inv.site); return J(res, 200, { ok: true, company: r.owner.company || "", email: r.inv.email, role: r.inv.role, site: s ? s.label : "", hasAccount: !!(CACHE[r.inv.email] && CACHE[r.inv.email].verified) }); }
    if (req.method !== "POST") return J(res, 405, { ok: false, error: "method_not_allowed" });
    const c = await current(req); if (!c) return J(res, 401, { ok: false, error: "Bitte anmelden." });
    let b; try { b = JSON.parse((await readRaw(req, 4000)).toString("utf8") || "{}"); } catch (e) { return J(res, 400, { ok: false, error: "Ungültige Anfrage" }); }
    const r = invOf(b.t); if (r.error) return J(res, 400, { ok: false, error: r.error });
    const o = r.owner, i = r.inv;
    if (c.email !== i.email) return J(res, 403, { ok: false, error: "Diese Einladung gilt für " + i.email + " – bitte mit dieser E-Mail-Adresse anmelden." });
    if (c.id === o.id) return J(res, 400, { ok: false, error: "Das ist dein eigenes Firmenkonto." });
    if (bcOn(c)) return J(res, 409, { ok: false, error: "Dein Konto hat ein eigenes Visitenkarten-Portal und kann keinem anderen Firmen-Team beitreten." });
    if (c.org && c.org !== o.id && findId(c.org)) return J(res, 409, { ok: false, error: "Dein Konto gehört schon zu einem anderen Firmen-Team." });
    c.org = o.id; c.orgRole = i.role === "admin" ? "admin" : "member"; c.orgSite = siteOf(o, i.site) ? i.site : ""; c.orgAt = nowIso();
    c.orgLog = (c.orgLog || []).concat([{ org: o.id, at: nowIso(), what: "beigetreten" }]).slice(-10);
    o.bcInvites = (o.bcInvites || []).filter(y => y.id !== i.id); await save();
    return J(res, 200, { ok: true, customer: pub(c) });
  }
  async function bcHandle(req, res, p, ip, J) {
    if (p === "/print/api/account/bc/invite-info" || p === "/print/api/account/bc/accept") return teamInvite(req, res, p, ip, J);
    const c = await current(req); if (!c) return J(res, 401, { ok: false, error: "Bitte anmelden." });
    const ctx = orgOf(c); if (!ctx) return J(res, 403, { ok: false, error: "Visitenkarten-Vorlagen sind für dein Konto nicht freigeschaltet." });
    const x = ctx.owner, adm = isAdm(ctx);   // Vorlagen, Schriften, Standorte und Team liegen im Firmenkonto
    if (p === "/print/api/account/bc" && req.method === "GET") return J(res, 200, bcState(c, ctx));
    if (p === "/print/api/account/bc/orders" && req.method === "GET") {   // alle Bestellungen der Firma aus dem Portal (nur Admins)
      if (!adm) return J(res, 403, { ok: false, error: "Nur für Firmen-Admins." });
      return J(res, 200, { ok: true, orders: D.teamOrders ? await D.teamOrders(x.id) : [] });
    }
    const fm = p.match(/^\/print\/api\/account\/bc\/font\/([a-z0-9]{6,40})$/);
    if (fm && req.method === "GET") { const f = (x.bcFonts || []).find(y => y.id === fm[1]); if (!f) return J(res, 404, { ok: false, error: "not_found" });
      const buf = await store.fileData(f.id); if (!buf) return J(res, 404, { ok: false, error: "not_found" });
      res.writeHead(200, { "Content-Type": FONT_CT[f.fmt] || "application/octet-stream", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" }); return res.end(buf); }
    const tm = p.match(/^\/print\/api\/account\/bc\/tpl\/([a-z0-9]{6,40})$/);
    if (tm && req.method === "GET") { const t = (x.bcTemplates || []).find(y => y.id === tm[1]); if (!t) return J(res, 404, { ok: false, error: "Vorlage nicht gefunden" });
      const buf = await store.fileData(t.id); if (!buf) return J(res, 404, { ok: false, error: "Vorlage nicht gefunden" });
      let design = null; try { design = JSON.parse(buf.toString("utf8")); } catch (e) {} return J(res, 200, { ok: true, template: t, design }); }
    if (req.method !== "POST") return J(res, 405, { ok: false, error: "method_not_allowed" });
    if (limited("acctbc", ip, 400, 3600e3)) return J(res, 429, { ok: false, error: "Zu viele Anfragen – bitte später erneut" });
    if (!adm) return J(res, 403, { ok: false, error: "Das kann nur ein Firmen-Admin ändern." });   // Mitarbeiter: Vorlagen nur lesen und bestellen
    if (p === "/print/api/account/bc/font") {   // Body = Schriftdatei (TTF/OTF/WOFF/WOFF2), Name im Header
      if ((x.bcFonts || []).length >= 40) return J(res, 400, { ok: false, error: "Höchstens 40 Schriften je Konto." });
      let buf; try { buf = await readRaw(req, FONT_MAX); } catch (e) { return J(res, e.status || 400, { ok: false, error: e.message }); }
      const fmt = fontKind(buf); if (!fmt) return J(res, 400, { ok: false, error: "Bitte eine Schriftdatei hochladen (TTF, OTF, WOFF oder WOFF2)." });
      const file = clip(decodeURIComponent(String(req.headers["x-file-name"] || "schrift")), 120), name = clip(decodeURIComponent(String(req.headers["x-font-name"] || "")), 60) || file.replace(/\.(ttf|otf|woff2?)$/i, "");
      const id = newId("fnt"); await store.putFile({ id, kind: "font", customerId: x.id, name: file, fmt, bytes: buf.length, createdAt: nowIso() }, buf);
      x.bcFonts = (x.bcFonts || []).concat([{ id, name, file, fmt, at: nowIso() }]); await save(); return J(res, 200, Object.assign({ ok: true }, bcOf(x)));
    }
    if (p === "/print/api/account/bc/tpl") {   // Vorlage speichern: Designer-Stand (JSON) + Produkt/Ausführung + kleine Vorschau
      let b; try { b = JSON.parse((await readRaw(req, TPL_MAX)).toString("utf8")); } catch (e) { return J(res, e.status || 400, { ok: false, error: e.status ? e.message : "Ungültige Vorlage" }); }
      if (!b || !b.design || !Array.isArray(b.design.pages) || typeof b.product !== "string") return J(res, 400, { ok: false, error: "Ungültige Vorlage" });
      const old = b.id ? (x.bcTemplates || []).find(y => y.id === String(b.id)) : null; if (!old && (x.bcTemplates || []).length >= 60) return J(res, 400, { ok: false, error: "Höchstens 60 Vorlagen je Konto." });
      const id = old ? old.id : newId("tpl"), buf = Buffer.from(JSON.stringify(b.design), "utf8");
      await store.putFile({ id, kind: "bctpl", customerId: x.id, name: clip(b.name, 80), bytes: buf.length, createdAt: old ? old.createdAt || nowIso() : nowIso() }, buf);
      const t = { id, name: clip(b.name, 80) || "Visitenkarte", product: clip(b.product, 80), sel: b.sel && typeof b.sel === "object" ? JSON.parse(JSON.stringify(b.sel)) : {}, sides: Math.max(1, Math.min(2, +b.sides || 1)),
        preview: /^data:image\/jpeg;base64,/.test(b.preview || "") && b.preview.length < 60000 ? b.preview : (old && old.preview) || "", fields: Array.isArray(b.fields) ? b.fields.slice(0, 20).map(f => clip(f, 40)) : [], at: nowIso(), createdAt: old ? old.createdAt : nowIso() };
      x.bcTemplates = [t].concat((x.bcTemplates || []).filter(y => y.id !== id)); await save(); return J(res, 200, Object.assign({ ok: true, id }, bcOf(x)));
    }
    let b; try { b = JSON.parse((await readRaw(req, 4000)).toString("utf8") || "{}"); } catch (e) { return J(res, 400, { ok: false, error: "Ungültige Anfrage" }); }
    if (p === "/print/api/account/bc/font-del") { const id = String(b.id || ""); if ((x.bcFonts || []).some(y => y.id === id)) { x.bcFonts = x.bcFonts.filter(y => y.id !== id); await store.delFile(id).catch(() => {}); await save(); } return J(res, 200, Object.assign({ ok: true }, bcOf(x))); }
    if (p === "/print/api/account/bc/font-name") { const f = (x.bcFonts || []).find(y => y.id === String(b.id || "")); if (f) { f.name = clip(b.name, 60) || f.name; await save(); } return J(res, 200, Object.assign({ ok: true }, bcOf(x))); }
    if (p === "/print/api/account/bc/tpl-del") { const id = String(b.id || ""); if ((x.bcTemplates || []).some(y => y.id === id)) { x.bcTemplates = x.bcTemplates.filter(y => y.id !== id); await store.delFile(id).catch(() => {}); await save(); } return J(res, 200, Object.assign({ ok: true }, bcOf(x))); }
    if (p === "/print/api/account/bc/tpl-name") { const t = (x.bcTemplates || []).find(y => y.id === String(b.id || "")); if (t) { t.name = clip(b.name, 80) || t.name; await save(); } return J(res, 200, Object.assign({ ok: true }, bcOf(x))); }
    const st = () => J(res, 200, bcState(c, orgOf(c) || ctx)), no = (code, e) => J(res, code, { ok: false, error: e });
    // ── Standorte ──
    if (p === "/print/api/account/bc/site") {
      const r = siteIn(b); if (r.error) return no(400, r.error);
      const old = b.id ? sitesOf(x).find(s => s.id === String(b.id)) : null; if (b.id && !old) return no(404, "Standort nicht gefunden.");
      if (!old && sitesOf(x).length >= 100) return no(400, "Höchstens 100 Standorte je Firma.");
      if (old) Object.assign(old, r.site, { at: nowIso() }); else x.bcSites = sitesOf(x).concat([Object.assign({ id: newId("st") }, r.site, { at: nowIso() })]);
      await save(); return st();
    }
    if (p === "/print/api/account/bc/site-del") {
      const id = String(b.id || ""); if (!siteOf(x, id)) return no(404, "Standort nicht gefunden.");
      const used = (x.orgSite === id ? 1 : 0) + membersOf(x).filter(y => y.orgSite === id).length + invitesOf(x).filter(i => i.site === id).length;
      if (used) return no(409, "Der Standort ist noch " + (used === 1 ? "einer Person" : used + " Personen") + " (inkl. offener Einladungen) zugeordnet – bitte zuerst einen anderen Standort zuordnen.");
      x.bcSites = sitesOf(x).filter(s => s.id !== id); await save(); return st();
    }
    // ── Team ──
    if (p === "/print/api/account/bc/invite") {
      const email = normMail(b.email), role = b.role === "admin" ? "admin" : "member", site = String(b.site || "");
      if (!mailOk(email)) return no(400, "Bitte eine gültige E-Mail-Adresse eingeben.");
      if (!siteOf(x, site)) return no(400, "Bitte einen Standort zuordnen.");
      if (email === x.email || membersOf(x).some(y => y.email === email)) return no(409, "Diese Person ist schon im Team.");
      if (invitesOf(x).length >= 100 && !invitesOf(x).some(i => i.email === email)) return no(400, "Zu viele offene Einladungen.");
      if (INV_SENT.hit(x.id, 30, 3600000) || INV_SENT.hit(x.id + "|" + email, 3, 3600000)) return no(429, "Zu viele Einladungen in kurzer Zeit – bitte später erneut.");
      const i = { id: newId("inv"), email, role, site, at: nowIso(), exp: Date.now() + INV_DAYS * DAY, by: c.id };
      x.bcInvites = invitesOf(x).filter(y => y.email !== email).concat([i]); await save();
      await sendInvite(x, i, c); return st();
    }
    if (p === "/print/api/account/bc/invite-del") { const id = String(b.id || ""); x.bcInvites = invitesOf(x).filter(i => i.id !== id); await save(); return st(); }
    if (p === "/print/api/account/bc/member") {   // Rolle und/oder Standort einer Person ändern (auch den eigenen Standort)
      const id = String(b.id || ""), y = id === x.id ? x : membersOf(x).find(z => z.id === id); if (!y) return no(404, "Person nicht gefunden.");
      if (b.site !== undefined) { if (!siteOf(x, String(b.site || ""))) return no(400, "Bitte einen Standort der Firma wählen."); if (y === x) x.orgSite = String(b.site); else y.orgSite = String(b.site); }
      if (b.role !== undefined && y !== x) y.orgRole = b.role === "admin" ? "admin" : "member";
      await save(); return st();
    }
    if (p === "/print/api/account/bc/member-del") {   // Person aus dem Team nehmen (ihr Konto bleibt, nur die Zuordnung zur Firma endet)
      const id = String(b.id || ""); if (id === x.id) return no(400, "Das Firmenkonto selbst kann nicht entfernt werden.");
      const y = membersOf(x).find(z => z.id === id); if (!y) return no(404, "Person nicht gefunden.");
      y.orgLog = (y.orgLog || []).concat([{ org: x.id, at: nowIso(), what: "entfernt von " + c.id }]).slice(-10); delete y.org; delete y.orgRole; delete y.orgSite; delete y.orgAt;
      await save(); if (y.id === c.id) return J(res, 200, { ok: true, left: true }); return st();
    }
    return J(res, 404, { ok: false, error: "not_found" });
  }
  // Merkliste: gespeicherte Konfigurationen (Produkt + Optionen als Link-Code, Preis beim Merken), max. 30
  const savedOf = c => (c.saved || []).slice(0, 30);
  // Produktbild: intern immer als images.ctfassets.net-Adresse speichern (der Browser lädt es über unseren Bild-Proxy /print/bild/…)
  const ctfImg = v => { v = String(v || ""); if (v.indexOf("/print/bild/") === 0) v = "https://images.ctfassets.net/" + v.slice(12); return /^https:\/\/images\.ctfassets\.net\//.test(v) ? clip(v, 400) : ""; };
  const cleanSaved = x => x && typeof x === "object" && typeof x.product === "string" && typeof x.c === "string" && /^[A-Za-z0-9_-]{5,3000}$/.test(x.c) ? {
    id: clip(x.id, 40) || crypto.randomBytes(5).toString("hex"), product: clip(x.product, 80), title: clip(x.title, 120), img: ctfImg(x.img),
    sum: clip(x.sum, 220), n: Math.max(0, Math.min(1e6, parseInt(x.n, 10) || 0)), gross: x.gross != null && isFinite(+x.gross) ? Math.round(+x.gross * 100) / 100 : null, c: String(x.c).replace(/[^A-Za-z0-9_-]/g, ""), at: clip(x.at, 30) || nowIso() } : null;
  // Entwürfe aus dem Designer (per Link gespeichert, 60 Tage gültig) – im Konto gelistet
  const draftsOf = c => (c.drafts || []).filter(d => Date.now() - Date.parse(d.at) < 60 * DAY).slice(0, 12);
  async function addDraft(c, d) { const m = await all(), x = m[c.email]; if (!x) return; x.drafts = [{ id: clip(d.id, 40), t: clip(d.t, 60), product: clip(d.product, 80), title: clip(d.title, 120), preview: /^data:image\/jpeg;base64,/.test(d.preview || "") && d.preview.length < 16000 ? d.preview : "", at: nowIso() }].concat(draftsOf(x).filter(y => y.id !== d.id)).slice(0, 12); await save(); }
  // Warenkorb: Positionen mit Ausführung, Datei-Referenz (signiert) und Preis zum Zeitpunkt des Hinzufügens; nach 30 Tagen verfällt er
  function cartClean(items) {
    return (Array.isArray(items) ? items : []).slice(0, 30).map(x => x && typeof x === "object" ? JSON.parse(JSON.stringify(x)) : null)
      .filter(x => x && typeof x.product === "string" && JSON.stringify(x).length < 20000);
  }
  const cartOf = c => (c.cart && c.cartAt && Date.now() - Date.parse(c.cartAt) < CART_DAYS * DAY ? c.cart : []);
  // Anlage aus dem Checkout (Häkchen „Kundenkonto anlegen“): Konto unbestätigt, Code per Mail; Bestellungen werden verknüpft
  async function createFromCheckout(cust, pw) {
    const m = await all(), email = normMail(cust.email); if (!mailOk(email)) return null;
    if (m[email]) return m[email];   // gibt es schon – Bestellung wird über die E-Mail im Profil angezeigt, sobald bestätigt
    if (pwBad(pw, email)) throw Object.assign(new Error(pwBad(pw, email)), { status: 400 });
    const c = { id: "K" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString("hex"), email, createdAt: nowIso(), verified: false };
    await setPw(c, pw); profileIn(c, cust); m[email] = c; await sendCode(c, "verify"); return c;
  }

  async function handle(req, res, p, ip, J, readJson, ordersOf, bonusOf) {
    const full = async c => ({ ok: true, customer: pub(c), cart: cartOf(c), orders: await ordersOf(c), bonus: bonusOf ? await bonusOf(c) : null });
    const send = (code, o, ck) => { if (ck) res.setHeader("Set-Cookie", ck); return J(res, code, o); };
    if (p === "/print/api/account/bc" || p.indexOf("/print/api/account/bc/") === 0) return bcHandle(req, res, p, ip, J);
    if (p === "/print/api/account/me" && req.method === "GET") {
      const c = await current(req); if (!c) return send(200, { ok: true, customer: null });
      return send(200, await full(c));
    }
    if (p === "/print/api/account/export" && req.method === "GET") {   // Auskunft (Art. 15 DSGVO): eigene Daten als Datei
      const c = await current(req); if (!c) return J(res, 401, { ok: false, error: "Bitte anmelden." });
      const data = { erstellt: nowIso(), hinweis: "Deine im FS Creative Druckshop gespeicherten Kontodaten. Bestellungen bewahren wir aus steuerlichen Gründen 7 Jahre auf.",
        konto: Object.assign(pub(c), { drafts: undefined, lastLogin: c.lastLogin || "", newsletterAt: c.newsletterAt || "", verifiedAt: c.verifiedAt || "" }), warenkorb: cartOf(c).map(x => ({ produkt: x.title, stueck: x.n, datei: x.fileName })),
        entwuerfe: draftsOf(c).map(d => ({ produkt: d.title, gespeichert: d.at })), merkliste: savedOf(c).map(x => ({ produkt: x.title, ausfuehrung: x.sum, stueck: x.n, preisBeimMerken: x.gross, gemerkt: x.at })), bestellungen: (await ordersOf(c)).map(o => ({ nr: o.nr, datum: o.createdAt, produkt: o.product, stueck: o.copies, status: o.statusText, brutto: o.gross })) };
      res.setHeader("Content-Disposition", 'attachment; filename="druckshop-meine-daten.json"'); return J(res, 200, data);
    }
    if (req.method !== "POST") return J(res, 405, { ok: false, error: "method_not_allowed" });
    if (limited("acct", ip, 40, 3600e3)) return J(res, 429, { ok: false, error: "Zu viele Versuche – bitte später erneut" });
    const b = await readJson(req, 40000), m = await all(), email = normMail(b.email);
    if (p === "/print/api/account/register") {
      if (!mailOk(email)) return J(res, 400, { ok: false, error: "Bitte eine gültige E-Mail-Adresse eingeben." });
      const e = pwBad(b.password); if (e) return J(res, 400, { ok: false, error: e });
      let c = m[email];
      if (c && c.verified) return J(res, 409, { ok: false, error: "Für diese E-Mail gibt es schon ein Konto – bitte anmelden." });
      if (!c) c = m[email] = { id: "K" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString("hex"), email, createdAt: nowIso(), verified: false };
      await setPw(c, b.password); profileIn(c, { firstName: b.firstName, lastName: b.lastName }); c.newsletter = b.newsletter === true; if (c.newsletter) c.newsletterAt = nowIso();
      await sendCode(c, "verify"); return J(res, 200, { ok: true, needCode: true });
    }
    if (p === "/print/api/account/verify") {
      const c = m[email]; if (!c) return J(res, 400, { ok: false, error: "Konto nicht gefunden." });
      const e = codeOk(c, b.code, "verify"); if (e) { await save(); return J(res, 400, { ok: false, error: e }); }
      c.verified = true; c.verifiedAt = nowIso(); await save();
      return send(200, await full(c), cookie(c));
    }
    if (p === "/print/api/account/resend") { const c = m[email]; if (c && (b.purpose === "reset" ? c.verified : !c.verified)) await sendCode(c, b.purpose === "reset" ? "reset" : "verify"); return J(res, 200, { ok: true }); }
    if (p === "/print/api/account/login") {
      const c = m[email];
      if (pwLocked(email)) return J(res, 429, { ok: false, error: "Zu viele Fehlversuche für dieses Konto – bitte 15 Minuten warten oder „Passwort vergessen“ nutzen." });
      if (!c || !(await pwOk(c, b.password))) { PW_FAILS.hit(email, 100, 900000); return J(res, 400, { ok: false, error: "E-Mail oder Passwort stimmt nicht." }); }
      PW_FAILS.reset(email);
      if (!c.verified) { await sendCode(c, "verify"); return J(res, 200, { ok: true, needCode: true, info: "Bitte bestätige zuerst deine E-Mail-Adresse – wir haben dir einen neuen Code geschickt." }); }
      c.lastLogin = nowIso(); await save();
      return send(200, await full(c), cookie(c));
    }
    if (p === "/print/api/account/forgot") { const c = m[email]; if (c && c.verified) await sendCode(c, "reset"); return J(res, 200, { ok: true }); }   // keine Auskunft, ob es das Konto gibt
    if (p === "/print/api/account/reset") {
      const c = m[email]; if (!c) return J(res, 400, { ok: false, error: "Der Code stimmt nicht." });
      const e0 = pwBad(b.password); if (e0) return J(res, 400, { ok: false, error: e0 });
      const e = codeOk(c, b.code, "reset"); if (e) { await save(); return J(res, 400, { ok: false, error: e }); }
      await setPw(c, b.password); c.verified = true; await save();
      return send(200, await full(c), cookie(c));
    }
    if (p === "/print/api/account/logout") return send(200, { ok: true }, clearCookie());
    // ab hier nur angemeldet
    const c = await current(req); if (!c) return J(res, 401, { ok: false, error: "Bitte anmelden." });
    if (p === "/print/api/account/profile") { profileIn(c, b, true); if (b.newsletter !== undefined) { if (b.newsletter === true && !c.newsletter) c.newsletterAt = nowIso(); c.newsletter = b.newsletter === true; } await save(); return J(res, 200, { ok: true, customer: pub(c), bonus: bonusOf ? await bonusOf(c) : null }); }
    if (p === "/print/api/account/password") {
      if (!(await pwOk(c, b.current))) return J(res, 400, { ok: false, error: "Das aktuelle Passwort stimmt nicht." });
      const e = pwBad(b.password); if (e) return J(res, 400, { ok: false, error: e }); await setPw(c, b.password); await save(); return J(res, 200, { ok: true });
    }
    if (p === "/print/api/account/type") {   // Umstellung Privat ↔ Firma (nur hier, mit Bestätigung)
      if (b.confirm !== true) return J(res, 400, { ok: false, error: "Bitte bestätige die Umstellung." });
      if (b.type === "company") {
        const company = clip(b.company, 120), uid = clip(b.uid, 20).replace(/[\s.\-]/g, "").toUpperCase();
        if (company.length < 2) return J(res, 400, { ok: false, error: "Bitte den Firmennamen angeben." });
        if (uid && !/^[A-Z]{2}[0-9A-Z]{8,12}$/.test(uid)) return J(res, 400, { ok: false, error: "Die UID-Nummer hat ein ungültiges Format (z. B. ATU12345678)." });
        let chk = null; if (uid && D.uidCheck) { chk = await D.uidCheck(uid).catch(() => null);
          if (chk && chk.format === false) return J(res, 400, { ok: false, error: "Die UID-Nummer hat ein ungültiges Format (z. B. ATU12345678)." });
          if (chk && !chk.valid && !chk.unreachable && chk.why !== "Prüfung nicht verfügbar") return J(res, 400, { ok: false, error: "Die UID-Nummer " + uid + " ist laut EU-Prüfung (VIES) nicht gültig." }); }
        c.company = company; c.uid = uid; c.uidCheck = chk ? { valid: chk.valid, name: chk.name || "", at: nowIso() } : null;
      } else if (b.type !== "private") return J(res, 400, { ok: false, error: "Unbekannter Kontotyp." });
      if (c.type !== b.type) { c.typeLog = (c.typeLog || []).concat([{ from: c.type || "private", to: b.type, at: nowIso() }]).slice(-10); c.typeAt = nowIso(); }
      c.type = b.type; await save(); return J(res, 200, { ok: true, customer: pub(c), bonus: bonusOf ? await bonusOf(c) : null });
    }
    if (p === "/print/api/account/email") {   // neue E-Mail-Adresse: Passwort + Code an die neue Adresse
      if (!(await pwOk(c, b.password))) return J(res, 400, { ok: false, error: "Das Passwort stimmt nicht." });
      const ne = normMail(b.newEmail); if (!mailOk(ne)) return J(res, 400, { ok: false, error: "Bitte eine gültige neue E-Mail-Adresse eingeben." });
      if (ne === c.email) return J(res, 400, { ok: false, error: "Das ist schon deine E-Mail-Adresse." });
      if (m[ne]) return J(res, 409, { ok: false, error: "Für diese E-Mail-Adresse gibt es schon ein Konto." });
      c.pendingEmail = ne; await sendCode(c, "email", ne); return J(res, 200, { ok: true, customer: pub(c) });
    }
    if (p === "/print/api/account/email-verify") {
      const ne = c.pendingEmail; if (!ne) return J(res, 400, { ok: false, error: "Keine Änderung offen." });
      const e = codeOk(c, b.code, "email"); if (e) { await save(); return J(res, 400, { ok: false, error: e }); }
      if (m[ne]) { c.pendingEmail = ""; await save(); return J(res, 409, { ok: false, error: "Für diese E-Mail-Adresse gibt es inzwischen ein Konto." }); }
      delete m[c.email]; c.emailLog = (c.emailLog || []).concat([{ from: c.email, at: nowIso() }]).slice(-5); c.email = ne; c.pendingEmail = ""; m[ne] = c; await save();
      return J(res, 200, { ok: true, customer: pub(c) });
    }
    if (p === "/print/api/account/email-cancel") { c.pendingEmail = ""; c.code = null; await save(); return J(res, 200, { ok: true, customer: pub(c) }); }
    if (p === "/print/api/account/saved") {   // Merkliste: add | del | merge (lokal Gemerktes beim Anmelden übernehmen)
      const cur = savedOf(c), same = (a, b) => a.product === b.product && a.c === b.c;
      if (b.op === "add") { const it = cleanSaved(b.item); if (!it) return J(res, 400, { ok: false, error: "Ungültige Konfiguration" }); c.saved = [it].concat(cur.filter(x => !same(x, it))).slice(0, 30); }
      else if (b.op === "del") c.saved = cur.filter(x => x.id !== String(b.id || ""));
      else if (b.op === "merge") { const add = (Array.isArray(b.items) ? b.items : []).slice(0, 30).map(cleanSaved).filter(Boolean).filter(a => !cur.some(x => same(x, a))); c.saved = cur.concat(add).slice(0, 30); }
      else return J(res, 400, { ok: false, error: "op" });
      await save(); return J(res, 200, { ok: true, customer: pub(c) });
    }
    if (p === "/print/api/account/draft-del") { c.drafts = (c.drafts || []).filter(d => d.id !== String(b.id || "")); await save(); return J(res, 200, { ok: true, customer: pub(c) }); }
    if (p === "/print/api/account/reorder") {   // „Nochmal bestellen“: Warenkorb-Position aus einer eigenen Bestellung (gleiche Datei, aktueller Preis)
      if (!D.reorderOf) return J(res, 404, { ok: false, error: "not_found" });
      const it = await D.reorderOf(c, String(b.orderId || "")); if (!it) return J(res, 404, { ok: false, error: "Diese Bestellung kann nicht erneut bestellt werden." });
      return J(res, 200, { ok: true, item: it });
    }
    if (p === "/print/api/account/cart") { c.cart = cartClean(b.items); c.cartAt = nowIso(); await save(); return J(res, 200, { ok: true, cart: c.cart }); }
    if (p === "/print/api/account/delete") {
      if (!(await pwOk(c, b.password))) return J(res, 400, { ok: false, error: "Das Passwort stimmt nicht." });
      delete m[c.email]; await save(); return send(200, { ok: true }, clearCookie());   // Bestellungen bleiben (Aufbewahrungspflicht), nur das Konto wird gelöscht
    }
    return J(res, 404, { ok: false, error: "not_found" });
  }
  // Cockpit: alle Kunden, eigener Rabatt je Kunde (zusätzlich zum Bonusprogramm – der höhere gilt)
  async function listAll() { const m = await all(); return Object.values(m).map(c => Object.assign(pub(c), { newsletterAt: c.newsletterAt || "", lastLogin: c.lastLogin || "", discountPct: +c.discountPct || 0, discountNote: c.discountNote || "", bcCount: (c.bcTemplates || []).length,
    teamCount: bcOn(c) ? membersOf(c).length : 0, inviteCount: bcOn(c) ? invitesOf(c).length : 0, orgOf: c.org && findId(c.org) ? { id: c.org, company: findId(c.org).company || "", role: c.orgRole === "admin" ? "admin" : "member" } : null })); }
  // Bestellung aus dem Firmen-Portal (/print/api/checkout mit team: true): Rechnung immer an das Firmenkonto (Adresse, UID), Lieferung an den Standort
  // der bestellenden Person – beides kommt nur vom Server, nie aus der Anfrage. person = Name aus dem Namensfeld der Karte, falls im Konto keiner steht.
  async function teamOrder(c, person) {
    await all(); const ctx = orgOf(c); if (!ctx) return { status: 403, error: "Das Visitenkarten-Portal ist für dein Konto nicht freigeschaltet." };
    const o = ctx.owner, s = siteOf(o, ctx.site);
    if (!s) return { status: 400, error: "Bitte deinen Firmen-Admin, dir einen Standort zuzuordnen." };
    if (!(o.type === "company" && o.uidCheck && o.uidCheck.valid && o.uid)) return { status: 400, error: "Für die Bestellung auf Rechnung braucht das Firmenkonto eine gültige UID-Nummer – bitte deinen Firmen-Admin, sie zu hinterlegen." };
    if (!o.street || !o.zip || !o.city || !o.company) return { status: 400, error: "Im Firmenkonto fehlt die Rechnungsadresse – bitte deinen Firmen-Admin, sie unter „Adresse“ zu ergänzen." };
    const pn = person && typeof person === "object" ? person : {}, first = c.firstName || clip(pn.firstName, 60), last = c.lastName || clip(pn.lastName, 60);
    if (!first || !last) return { status: 400, error: "Bitte trag unter „Adresse“ in deinem Konto deinen Vor- und Nachnamen ein." };
    const phone = s.phone || c.phone || o.phone; if (!phone) return { status: 400, error: "Für den Paketdienst fehlt eine Telefonnummer – bitte im Standort oder in deinem Konto hinterlegen." };
    return { owner: o,
      customer: { type: "company", company: o.company, uid: o.uid, firstName: first, lastName: last, email: o.email, phone: o.phone || phone, street: o.street, zip: o.zip, city: o.city, country: o.country || "AT" },
      shipTo: { company: s.company || o.company, firstName: first, lastName: last, street: s.street, zip: s.zip, city: s.city, country: s.country || "AT", phone },
      team: { org: o.id, company: o.company, by: c.id, name: first + " " + last, email: c.email, role: ctx.role, siteId: s.id, site: s.label } };
  }
  // Sammelbestellung der Zentrale (Simon 11.12.2026): nur Admins; ALLES geht an den Standort des bestellenden Admins (Zentrale, wegen Versandkosten),
  // Rechnung an die Firma. items = Warenkorb-Positionen des Portals, je Position people = [{ name, site }] in der Reihenfolge der Motive (bzw. 1 Person ohne Motive).
  // Standort je Person ist nur Info für die Weiterverteilung, wird aber gegen die Firma geprüft. Rückgabe wie teamOrder + perItem (Personen je Position).
  const BULK_PEOPLE = 50, BULK_POS = 30;
  async function teamBulk(c, items) {
    await all(); const ctx = orgOf(c); if (!ctx) return { status: 403, error: "Das Visitenkarten-Portal ist für dein Konto nicht freigeschaltet." };
    if (!isAdm(ctx)) return { status: 403, error: "Sammelbestellungen kann nur ein Firmen-Admin aufgeben." };
    const o = ctx.owner, s = siteOf(o, ctx.site);
    if (!s) return { status: 400, error: "Dir ist noch kein Standort zugeordnet – bitte unter „Team“ bei deinem Namen den Standort der Zentrale wählen. Die Sammelbestellung wird komplett dorthin geliefert." };
    if (!(o.type === "company" && o.uidCheck && o.uidCheck.valid && o.uid)) return { status: 400, error: "Für die Bestellung auf Rechnung braucht das Firmenkonto eine gültige UID-Nummer." };
    if (!o.street || !o.zip || !o.city || !o.company) return { status: 400, error: "Im Firmenkonto fehlt die Rechnungsadresse – bitte unter „Adresse“ ergänzen." };
    const first = c.firstName, last = c.lastName; if (!first || !last) return { status: 400, error: "Bitte trag unter „Adresse“ in deinem Konto deinen Vor- und Nachnamen ein (Empfänger der Sammellieferung)." };
    const phone = s.phone || c.phone || o.phone; if (!phone) return { status: 400, error: "Für den Paketdienst fehlt eine Telefonnummer – bitte im Standort oder in deinem Konto hinterlegen." };
    if (!Array.isArray(items) || !items.length) return { status: 400, error: "Bitte mindestens eine Person eintragen." };
    if (items.length > BULK_POS) return { status: 400, error: "Zu viele Positionen – bitte die Sammelbestellung aufteilen." };
    const perItem = []; let n = 0;
    for (const it of items) {
      const ms = it && Array.isArray(it.motifs) && it.motifs.length > 1 ? it.motifs : null, pp = it && Array.isArray(it.people) ? it.people : [];
      if (pp.length !== (ms ? ms.length : 1)) return { status: 400, error: "Die Personenliste passt nicht zu den Karten – bitte die Sammelbestellung neu berechnen." };
      const list = [];
      for (let k = 0; k < pp.length; k++) {
        const p = pp[k] && typeof pp[k] === "object" ? pp[k] : {}, name = clip(p.name, 80), sid = String(p.site || "");
        if (name.length < 2) return { status: 400, error: "Bitte bei jeder Person einen Namen eintragen." };
        const st = sid ? siteOf(o, sid) : null; if (sid && !st) return { status: 400, error: "Der Standort bei „" + name + "“ gehört nicht zu eurer Firma." };
        list.push({ name, siteId: st ? st.id : "", site: st ? st.label : "", copies: Math.max(1, parseInt(ms ? ms[k] && ms[k].copies : it.copies, 10) || 0) });
      }
      n += list.length; perItem.push(list);
    }
    if (n > BULK_PEOPLE) return { status: 400, error: "Höchstens " + BULK_PEOPLE + " Personen je Sammelbestellung – bitte aufteilen." };
    return { owner: o, perItem,
      customer: { type: "company", company: o.company, uid: o.uid, firstName: first, lastName: last, email: o.email, phone: o.phone || phone, street: o.street, zip: o.zip, city: o.city, country: o.country || "AT" },
      shipTo: { company: s.company || o.company, firstName: first, lastName: last, street: s.street, zip: s.zip, city: s.city, country: s.country || "AT", phone },
      team: { org: o.id, company: o.company, by: c.id, name: first + " " + last, email: c.email, role: ctx.role, siteId: s.id, site: s.label, bulk: true, count: n } };
  }
  // Preis im Portal: Bonus/Rabatt der Firma (alle Portal-Bestellungen zählen für das Firmenkonto) – für /print/api/price mit team: true
  async function orgOwner(c) { await all(); const ctx = orgOf(c); return ctx ? ctx.owner : null; }
  // Cockpit: Funktionen je Konto freischalten (bc = Visitenkarten-Vorlagen)
  async function setFlags(id, flags) { const c = await byId(id); if (!c) return null; c.features = Object.assign({}, c.features || {}); if (flags && "bc" in flags) c.features.bc = flags.bc === true; await save(); return c; }
  async function setDiscount(id, pct, note) { const c = await byId(id); if (!c) return null; const n = parseFloat(String(pct == null ? "" : pct).replace(",", ".")); c.discountPct = isFinite(n) && n > 0 ? Math.min(50, Math.round(n * 10) / 10) : 0; c.discountNote = clip(note, 200); await save(); return c; }
  const byEmail = async e => (await all())[normMail(e)] || null;   // gibt es zu dieser Adresse schon ein Konto?
  // Simon 01.12.2026: Druckdateien in gespeicherten Konto-Warenkörben (30 Tage) dürfen nicht nach 3 Tagen gelöscht werden
  async function cartFiles() { const ids = []; Object.values(await all()).forEach(c => cartOf(c).forEach(x => [x].concat(Array.isArray(x.motifs) ? x.motifs : []).forEach(m => { if (m && m.fileId) ids.push(String(m.fileId)); if (m && m.coverId) ids.push(String(m.coverId)); }))); return ids; }
  return { handle, current, createFromCheckout, byEmail, pub, listAll, cartFiles, setDiscount, setFlags, addDraft, teamOrder, teamBulk, orgOwner, _test: { codeOk, newCode, hash, fontKind, orgOf, invOf, invTok, siteIn } };
};
