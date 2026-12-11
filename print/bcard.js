/* Visitenkarten-Vorlagen im Kundenportal (Simon 19.11.2026) – nur Firmenkunden, je Konto im Cockpit freigeschaltet.
   Einfacher eigener Editor: leeres Design (PDF/PNG/JPG) als Hintergrund, Textfelder (Schrift, Größe, Farbe, Ausrichtung, Position), Logos.
   Bestellen: Vorlage wählen → Daten der Person eintippen → „Bestellen“ → Lieferadresse im Pop-up bestätigen → Bestellung auf Rechnung.
   Die Karte wird als SVG gebaut (gleiches SVG für Vorschau und Druck) und über /print/api/design zum Druck-PDF (Schriften eingebettet, CMYK, Beschnitt). */
(function () {
  "use strict";
  var MM_PT = 72 / 25.4, PT_MM = 25.4 / 72, PROD = "visitenkarten", BASE_SEL = { size: "bc", material: "350gr_silk_mc", finish: "geen" };
  var PRESETS = [["name", "Name", "Max Mustermann", 10, true], ["role", "Funktion", "Geschäftsführung", 7.5, false], ["dept", "Abteilung", "Vertrieb", 7, false], ["phone", "Telefon", "+43 5556 12345", 7, false],
    ["mobile", "Mobil", "+43 664 1234567", 7, false], ["mail", "E-Mail", "max.mustermann@firma.at", 7, false], ["addr", "Adresse", "Musterstraße 1, 6780 Schruns", 7, false], ["web", "Web", "www.firma.at", 7, false], ["free", "Freitext", "Text", 7, false]];
  var C = null, ST = { view: "list", tpls: null, fonts: [], prod: null, info: null };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var r1 = function (n) { return Math.round(n * 10) / 10; };
  var toast = function (m, bad) { if (C && C.toast) C.toast(m, bad); };
  function jfetch(url, body, method) { return fetch(url, { method: method || (body ? "POST" : "GET"), credentials: "same-origin", headers: Object.assign({ "X-Print-Shop": "1" }, body && !(body instanceof Blob) ? { "Content-Type": "application/json" } : {}), body: body ? (body instanceof Blob ? body : JSON.stringify(body)) : undefined })
    .then(function (r) { return r.json().catch(function () { return { ok: false, error: "Fehler " + r.status }; }); }); }
  /* ── Schriften: mitgelieferte (/print/fonts) + eigene des Kunden ── */
  var baseCss = null;
  function fontCss() { var el = document.getElementById("bcFonts"); if (!el) { el = document.createElement("style"); el.id = "bcFonts"; document.head.appendChild(el); }
    if (baseCss == null) { baseCss = ""; (C.fonts || []).forEach(function (f) { baseCss += '@font-face{font-family:"' + f.family + '";src:url(/print/fonts/' + f.file + '-400.woff) format("woff");font-weight:400;font-display:swap}';
      if (f.bold) baseCss += '@font-face{font-family:"' + f.family + '";src:url(/print/fonts/' + f.file + '-700.woff) format("woff");font-weight:700;font-display:swap}';
      if (f.italic) baseCss += '@font-face{font-family:"' + f.family + '";src:url(/print/fonts/' + f.file + '-400i.woff) format("woff");font-weight:400;font-style:italic;font-display:swap}'; }); }
    el.textContent = baseCss + ST.fonts.map(function (f) { return '@font-face{font-family:"cf-' + f.id + '";src:url(/print/api/account/bc/font/' + f.id + ');font-display:swap}'; }).join(""); }
  function fontList() { return ST.fonts.map(function (f) { return { family: "cf-" + f.id, label: f.name + " (eigene)", bold: false, italic: false }; }).concat((C.fonts || []).map(function (f) { return { family: f.family, label: f.family, bold: !!f.bold, italic: !!f.italic }; })); }
  function fontOf(fam) { return fontList().filter(function (f) { return f.family === fam; })[0]; }
  /* ── Karte als SVG (Maße in mm; Text-y = Grundlinie) – Vorschau und Druck identisch ── */
  function cardSvg(t, side, vals, opt) {
    opt = opt || {}; var p = t.pages[side] || { items: [] }, b = t.bleed, W = t.w + 2 * b, H = t.h + 2 * b;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + r1(W * MM_PT) + '" height="' + r1(H * MM_PT) + '" viewBox="' + (opt.trim ? b + " " + b + " " + t.w + " " + t.h : "0 0 " + W + " " + H) + '"' + (opt.cls ? ' class="' + opt.cls + '"' : "") + ">";
    s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#ffffff"/>';
    if (p.bg) s += '<image x="0" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="xMidYMid slice" xlink:href="' + p.bg + '"/>';
    var up = vals ? closeGaps(p.items || [], vals) : {};
    (p.items || []).forEach(function (it, i) {
      if (it.t === "img") { s += '<image x="' + r1(it.x + b) + '" y="' + r1(it.y + b) + '" width="' + r1(it.w) + '" height="' + r1(it.h) + '" preserveAspectRatio="xMidYMid meet" xlink:href="' + it.src + '"' + (opt.edit ? ' data-i="' + i + '" class="bc-it' + (opt.sel === i ? " sel" : "") + '"' : "") + "/>"; return; }
      var txt = vals && vals[it.key] != null ? vals[it.key] : it.text; if (!txt && !opt.edit) return; if (!txt) txt = "[" + it.label + "]";
      var anc = it.align === "center" ? "middle" : it.align === "right" ? "end" : "start", ax = it.x + b + (it.align === "center" ? it.w / 2 : it.align === "right" ? it.w : 0), fs = (vals ? fitOf(t, it, txt).size : it.size) * PT_MM;
      var lines = String(txt).split(/\n/).slice(0, 4);
      s += '<text x="' + r1(ax) + '" y="' + r1(it.y + b - (up[i] || 0)) + '" font-family="' + esc(it.font) + '" font-size="' + r1(fs * 100) / 100 + '" font-weight="' + (it.bold ? "bold" : "normal") + '" font-style="' + (it.italic ? "italic" : "normal") + '" fill="' + esc(it.color || "#000000") + '" text-anchor="' + anc + '"' + (opt.edit ? ' data-i="' + i + '" class="bc-it' + (opt.sel === i ? " sel" : "") + '"' : "") + ">" +
        lines.map(function (l, k) { return k ? '<tspan x="' + r1(ax) + '" dy="' + r1(fs * 1.2 * 100) / 100 + '">' + esc(l) + "</tspan>" : esc(l); }).join("") + "</text>";
    });
    if (opt.edit) { (p.items || []).forEach(function (it, i) { var g = boxOf(t, it); s += '<rect x="' + g.x + '" y="' + g.y + '" width="' + g.w + '" height="' + g.h + '" data-i="' + i + '" class="bc-it bc-box' + (opt.sel === i ? " sel" : "") + '" fill="transparent"/>'; });
      var si = opt.sel != null ? (p.items || [])[opt.sel] : null; if (si && si.t === "img") s += '<rect x="' + r1(si.x + b + si.w - 1.3) + '" y="' + r1(si.y + b + si.h - 1.3) + '" width="2.6" height="2.6" rx="0.5" data-h="' + opt.sel + '" class="bc-h"><title>Ziehen = Größe ändern</title></rect>';
      s += '<rect x="' + b + '" y="' + b + '" width="' + t.w + '" height="' + t.h + '" fill="none" stroke="#ff375f" stroke-width="0.25" pointer-events="none"/><rect x="' + (b + 3) + '" y="' + (b + 3) + '" width="' + (t.w - 6) + '" height="' + (t.h - 6) + '" fill="none" stroke="#0a84ff" stroke-width="0.2" stroke-dasharray="1 0.8" pointer-events="none"/>'; }
    return s + "</svg>";
  }
  /* Lange Texte (Simon 20.11.2026: „bau die drei Sachen“): passt ein Name o. Ä. nicht in die Feldbreite, wird die Schrift automatisch verkleinert –
     höchstens bis MIN_PT bzw. 65 % der eingestellten Größe. Reicht auch das nicht, meldet fitOf „over“ → Warnung beim Feld und vor dem Bestellen.
     Verfügbar ist die Feldbreite, aber nie über den Sicherheitsabstand (3 mm) hinaus. Gemessen wird mit der echten Schrift (Canvas), deshalb
     müssen die Schriften geladen sein (fontsReady). Vorschau und Druck verwenden dasselbe SVG, also dieselbe Größe. */
  var MIN_PT = 5.5, mcx = null;
  function textW(it, line, pt) { if (!mcx) mcx = document.createElement("canvas").getContext("2d"); mcx.font = (it.italic ? "italic " : "") + (it.bold ? "700 " : "400 ") + '100px "' + it.font + '"'; return mcx.measureText(line).width / 100 * pt * PT_MM; }
  function availW(t, it) { var L = 3, R = t.w - 3, a;
    if (it.align === "right") { a = it.x + it.w; return Math.max(1, a - Math.max(it.x, L)); }
    if (it.align === "center") { a = it.x + it.w / 2; return Math.max(1, 2 * Math.min(it.w / 2, a - L, R - a)); }
    return Math.max(1, Math.min(it.x + it.w, R) - it.x); }
  function fitOf(t, it, txt) { var wmax = 0; String(txt == null ? "" : txt).split(/\n/).slice(0, 4).forEach(function (l) { wmax = Math.max(wmax, textW(it, l, it.size)); });
    var av = availW(t, it); if (!(wmax > av + 0.05)) return { size: it.size, shrunk: false, over: false };
    var min = Math.min(it.size, Math.max(MIN_PT, it.size * 0.65)), sz = Math.max(min, Math.floor(it.size * av / wmax * 10) / 10);
    return { size: sz, shrunk: sz < it.size, over: wmax * sz / it.size > av + 0.05 }; }
  /* Hinweis je Feld der Bestellmaske: schlechtester Fall über alle Seiten, auf denen das Feld vorkommt */
  function fitNote(t, key, vals) { var worst = null; t.pages.forEach(function (p) { (p.items || []).forEach(function (it) { if (it.t === "img" || it.key !== key) return; var v = vals[key]; if (!String(v == null ? "" : v).trim()) return; var f = fitOf(t, it, v); f.from = it.size; if (!worst || (f.over && !worst.over) || (f.shrunk && !worst.shrunk && !worst.over)) worst = f; }); });
    if (!worst || (!worst.over && !worst.shrunk)) return { cls: "", txt: "" }; var n = function (x) { return String(x).replace(".", ","); };
    return worst.over ? { cls: "bad", txt: "Zu lang für dieses Feld – bitte kürzen oder abkürzen, sonst ragt der Text über den Rand." } : { cls: "ok", txt: "Schrift automatisch verkleinert (" + n(worst.from) + " → " + n(worst.size) + " pt), damit der Text ins Feld passt." }; }
  function fontsReady(t) { if (!document.fonts || !document.fonts.load) return Promise.resolve(); var sp = {}; t.pages.forEach(function (p) { (p.items || []).forEach(function (it) { if (it.t !== "img") sp[(it.italic ? "italic " : "") + (it.bold ? "700 " : "400 ") + '16px "' + it.font + '"'] = 1; }); });
    return Promise.all(Object.keys(sp).map(function (x) { return document.fonts.load(x).catch(function () { return null; }); })).then(function () {}, function () {}); }
  /* Bleibt ein Feld bei einer Person leer (z. B. keine Mobilnummer), rücken die Zeilen darunter nach – sonst bliebe eine Lücke im Textblock (Prüfung 20.11.2026).
     Gilt nur innerhalb eines Blocks: gleiche linke Kante und Ausrichtung, normaler Zeilenabstand (bis 2,3 × Schriftgröße). Einzeln stehende Felder bleiben, wo sie sind. */
  function closeGaps(items, vals) { var cols = {}, out = {};
    items.forEach(function (it, i) { if (it.t === "img") return; var k = Math.round(it.x * 2) + "|" + (it.align || "left"); (cols[k] = cols[k] || []).push({ it: it, i: i }); });
    Object.keys(cols).forEach(function (k) { var l = cols[k].sort(function (a, c) { return a.it.y - c.it.y; }), sh = 0;
      var near = function (a, c) { var g = c.it.y - a.it.y; return g > 0 && g <= Math.max(a.it.size, c.it.size) * PT_MM * 2.3; };
      l.forEach(function (o, n) { if (n && !near(l[n - 1], o)) sh = 0; out[o.i] = sh; var v = vals[o.it.key] != null ? vals[o.it.key] : o.it.text; if (!String(v == null ? "" : v).trim() && l[n + 1] && near(o, l[n + 1])) sh += l[n + 1].it.y - o.it.y; }); });
    return out; }
  /* Rahmen eines Felds in mm (inkl. Beschnitt-Versatz): Text = Feldbreite × Zeilenhöhe ab Grundlinie, Logo = Bildfläche. Dient als Auswahlrahmen und Greiffläche. */
  function boxOf(t, it) { var b = t.bleed; if (it.t === "img") return { x: r1(it.x + b), y: r1(it.y + b), w: r1(it.w), h: r1(it.h) };
    var fs = it.size * PT_MM, n = Math.max(1, Math.min(4, String(it.text || "").split(/\n/).length)); return { x: r1(it.x + b - 0.6), y: r1(it.y + b - fs * 0.95), w: r1(it.w + 1.2), h: r1(fs * 1.2 * (n - 1) + fs * 1.3) }; }
  /* ── Daten laden ── */
  function load() { return jfetch("/print/api/account/bc").then(function (j) { if (!j.ok) { ST.err = j.error; ST.tpls = []; return; } ST.err = ""; ST.tpls = j.templates || []; ST.fonts = j.fonts || []; teamFrom(j); fontCss(); }); }
  function setFrom(j) { if (j && j.ok) { ST.tpls = j.templates || ST.tpls; ST.fonts = j.fonts || ST.fonts; teamFrom(j); fontCss(); } }
  /* ── Firmen-Team (Simon 11.12.2026): Rolle, Standorte, Team, Einladungen – kommt mit jeder Antwort von /print/api/account/bc… ── */
  function teamFrom(j) { if (!j || j.role === undefined) return; ST.role = j.role; ST.admin = !!j.admin; ST.me = j.me; ST.company = j.company || ""; ST.uid = j.uid || ""; ST.uidValid = !!j.uidValid; ST.billing = j.billing || {};
    ST.sites = j.sites || []; ST.mySite = j.mySite || ""; ST.team = j.team || []; ST.invites = j.invites || []; }
  /* Team-Bestellung: Lieferung an den eigenen Standort (vom Server). Bisheriges Lieferadress-Pop-up nur für das Firmenkonto selbst, solange keine Standorte gepflegt sind. */
  function teamMode() { return !!ST.role && (ST.role !== "owner" || (ST.sites || []).length > 0); }
  function mySite() { return (ST.sites || []).filter(function (s) { return s.id === ST.mySite; })[0] || null; }
  function siteName(id) { var s = (ST.sites || []).filter(function (x) { return x.id === id; })[0]; return s ? s.label : ""; }
  function siteAddr(s) { return [s.company, s.street, [s.zip, s.city].join(" ")].filter(function (x) { return String(x || "").trim(); }).join(" · "); }
  function teamPost(url, body, ok) { return jfetch(url, body).then(function (j) { if (!j.ok) { toast(j.error || "Fehler", true); return j; } if (j.left) { location.reload(); return j; } setFrom(j); if (ok) toast(ok); paint(); return j; }).catch(function () { toast("Keine Verbindung", true); }); }
  function prodInfo(sides) { var sel = Object.assign({}, BASE_SEL, { printtype: sides > 1 ? "44" : "40" });
    return jfetch("/print/api/price", { product: PROD, sel: sel, copies: 100, urgency: "standard", pm: "auto", country: "AT", zip: "", customerType: "company" }).then(function (j) { if (!j.ok) throw new Error(j.error || "Preis nicht verfügbar");
      var sz = j.price.size || { w: 85, h: 55 }; return { sel: sel, w: +sz.w || 85, h: +sz.h || 55, bleed: j.price.bleed != null ? +j.price.bleed : 1.5 }; }); }
  /* ── Bild/PDF → JPEG (ca. 600 dpi, max. 4000 px) ── */
  function pdfLib() { if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib); return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"; s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; res(window.pdfjsLib); }; s.onerror = function () { rej(new Error("PDF-Leser konnte nicht geladen werden")); }; document.head.appendChild(s); }); }
  function toImg(file, page, png) {
    var out = function (cv) { return png ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", 0.92); };
    if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) return file.arrayBuffer().then(function (ab) { return pdfLib().then(function (L) { return L.getDocument({ data: ab }).promise; }); }).then(function (doc) { if (page > doc.numPages) return null;
      return doc.getPage(page).then(function (pg) { var v0 = pg.getViewport({ scale: 1 }), sc = Math.min(600 / 72, 4000 / Math.max(v0.width, v0.height)), vp = pg.getViewport({ scale: sc }), cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        var x = cv.getContext("2d"); if (!png) { x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); } return pg.render({ canvasContext: x, viewport: vp, background: png ? "rgba(0,0,0,0)" : undefined }).promise.then(function () { return { src: out(cv), w: cv.width, h: cv.height, pages: doc.numPages }; }); }); });
    if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name || "")) return file.text().then(function (txt) { var tag = /<svg\b[^>]*>/i.exec(txt); if (!tag) throw new Error("SVG konnte nicht gelesen werden");
      var vb = /\bviewBox\s*=\s*["']\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/.exec(tag[0]), num = function (k) { var m = new RegExp("\\s" + k + "\\s*=\\s*[\"']\\s*([\\d.]+)(px)?\\s*[\"']").exec(tag[0]); return m ? +m[1] : 0; }, w = num("width") || (vb ? +vb[1] : 0), h = num("height") || (vb ? +vb[2] : 0);
      if (w > 0 && h > 0 && !(num("width") && num("height"))) txt = txt.replace(tag[0], tag[0].replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, "").replace(/<svg\b/i, '<svg width="' + w + '" height="' + h + '"'));
      return new Promise(function (res, rej) { var u = URL.createObjectURL(new Blob([txt], { type: "image/svg+xml" })), im = new Image();
        im.onload = function () { var iw = w || im.naturalWidth, ih = h || im.naturalHeight; if (!(iw > 0 && ih > 0)) { URL.revokeObjectURL(u); return rej(new Error("SVG ohne Größenangabe")); } var k = 4000 / Math.max(iw, ih), cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(iw * k)); cv.height = Math.max(1, Math.round(ih * k));
          var x = cv.getContext("2d"); if (!png) { x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); } try { x.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); res({ src: out(cv), w: cv.width, h: cv.height, pages: 1 }); } catch (e) { URL.revokeObjectURL(u); rej(new Error("SVG kann nicht übernommen werden – bitte als PDF oder PNG speichern")); } };
        im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("SVG konnte nicht gelesen werden")); }; im.src = u; }); });
    if (!/^image\/(png|jpeg)$/.test(file.type)) return Promise.reject(new Error("Bitte PDF, SVG, PNG oder JPG verwenden"));
    return new Promise(function (res, rej) { var im = new Image(), u = URL.createObjectURL(file); im.onload = function () { var k = Math.min(1, 4000 / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      var x = cv.getContext("2d"); if (!png) { x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); } x.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); res({ src: out(cv), w: cv.width, h: cv.height, pages: 1 }); }; im.onerror = function () { rej(new Error("Bild konnte nicht gelesen werden")); }; im.src = u; });
  }
  function thumb(t) { return new Promise(function (res) { var im = new Image(), svg = cardSvg(t, 0, null, {}); im.onload = function () { var cv = document.createElement("canvas"), k = 320 / im.width; cv.width = 320; cv.height = Math.round(im.height * k); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); try { res(cv.toDataURL("image/jpeg", 0.78)); } catch (e) { res(""); } }; im.onerror = function () { res(""); }; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); }); }

  /* ════════ Ansichten ════════ */
  function paint() { var el = C && C.el; if (!el || !document.body.contains(el)) return;
    try { var hd = document.querySelector("header.nav"), fx = hd && getComputedStyle(hd).position === "fixed"; el.style.setProperty("--bc-top", (fx ? Math.round(hd.getBoundingClientRect().height) + 6 : 8) + "px"); } catch (e0) {}   /* Abstand der mitlaufenden Karte zur festen Kopfleiste (Handy) */ el.innerHTML = ST.view === "edit" ? vEdit() : ST.view === "order" ? vOrder() : vList(); after(); }
  var TABS = [["tpl", "Vorlagen"], ["sites", "Standorte"], ["team", "Team"], ["bulk", "Sammelbestellung"], ["orders", "Bestellungen"]];
  function vList() {
    if (!ST.tpls) return '<p class="pd-muted"><span class="ps-spin"></span> Vorlagen werden geladen …</p>';
    if (ST.role && !ST.admin) return vMember();
    var tab = ST.tab || "tpl", nav = ST.role ? '<div class="bc-seg bc-tabs" role="tablist" aria-label="Visitenkarten">' + TABS.map(function (t) { return '<button type="button" role="tab" data-bc="tab:' + t[0] + '" aria-pressed="' + (tab === t[0]) + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + (t[0] === "team" && ST.team.length > 1 ? " (" + ST.team.length + ")" : "") + "</button>"; }).join("") + "</div>" : "";
    if (tab === "sites") return head() + nav + vSites();
    if (tab === "team") return head() + nav + vTeam();
    if (tab === "orders") return head() + nav + vOrders();
    if (tab === "bulk") return head() + nav + vBulk();
    return head() + nav + vTpl();
  }
  function head() { return '<div class="bc-head"><div><h2>Visitenkarten</h2><p class="pd-muted">Vorlage einmal einrichten – dann für jede Person nur noch Name &amp; Daten eintippen und bestellen. Geliefert wird an den Standort, verrechnet auf Rechnung an ' + esc(ST.company || (C.me || {}).company || "eure Firma") + ".</p></div></div>" + (ST.err ? '<p class="ps-err">' + esc(ST.err) + "</p>" : ""); }
  function uidOk() { var me = C.me || {}; return ST.role ? ST.uidValid : me.type === "company" && me.uidValid; }
  /* Hinweis zum eigenen Standort (Admins bestellen auch an ihren Standort) */
  function siteBox(admin) { var s = mySite();
    if (!teamMode()) return "";
    return s ? '<div class="bc-site"><span class="pd-muted small">Lieferung an deinen Standort</span><b>' + esc(s.label) + "</b>" + esc(siteAddr(s)) + "</div>"
      : '<div class="bc-site miss">' + (admin ? "Dir ist noch kein Standort zugeordnet – bitte unter „Team“ bei deinem Namen einen Standort wählen, dann kannst du bestellen." : "Bitte deinen Firmen-Admin, dir einen Standort zuzuordnen – dann kannst du hier bestellen.") + "</div>"; }
  /* Mitarbeiter: nur die Vorlagen der Firma ansehen und eigene Karte bestellen */
  function vMember() {
    return '<div class="bc-head"><div><h2>Visitenkarten bestellen</h2><p class="pd-muted">Vorlage von ' + esc(ST.company || "deiner Firma") + " wählen, deine Daten eintragen, Vorschau prüfen, bestellen. Die Rechnung geht an die Firma.</p></div></div>" +
      (ST.err ? '<p class="ps-err">' + esc(ST.err) + "</p>" : "") + siteBox(false) +
      (ST.uidValid ? "" : '<p class="ps-help ps-info">Das Firmenkonto braucht für die Bestellung auf Rechnung eine gültige UID-Nummer – bitte deinen Firmen-Admin, sie zu hinterlegen.</p>') +
      (ST.tpls.length ? '<div class="bc-grid">' + ST.tpls.map(function (t) { return '<div class="bc-card"><div class="pv">' + (t.preview ? '<img src="' + esc(t.preview) + '" alt="">' : "") + "</div><b>" + esc(t.name) + '</b><small class="pd-muted">' + (t.sides > 1 ? "Vorder- &amp; Rückseite" : "Einseitig") + "</small>" +
        '<div class="ac"><button type="button" class="ps-btn primary" data-bc="order:' + esc(t.id) + '"' + (mySite() ? "" : " disabled") + ">Karte bestellen</button></div></div>"; }).join("") + "</div>"
        : '<p class="pd-muted">Dein Firmen-Admin hat noch keine Vorlage eingerichtet.</p>');
  }
  /* Standorte (Admins): Bezeichnung, Firma/Abteilung, Straße, PLZ, Ort, Land, Telefon für den Paketdienst */
  function vSites() { var f = ST.siteEd, cs = (C.countries && C.countries.length ? C.countries : [{ code: "AT", name: "Österreich" }]);
    var inp = function (k, l, cls, ph) { return '<label class="bc-fld ' + (cls || "") + '">' + l + '<input data-sf="' + k + '" value="' + esc(f ? f[k] || "" : "") + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + "></label>"; };
    var used = function (id) { return ST.team.filter(function (p) { return p.site === id; }).length; };
    return '<p class="pd-muted small">Lieferadressen eurer Standorte. Jede Person im Team bekommt einen Standort – dorthin gehen ihre Visitenkarten, ohne Adressauswahl.</p>' +
      '<ul class="bc-list">' + (ST.sites.length ? ST.sites.map(function (s) { var n = used(s.id); return '<li class="bc-li"><span class="who"><b>' + esc(s.label) + "</b><small>" + esc(siteAddr(s)) + (s.phone ? " · Tel. " + esc(s.phone) : "") + " · " + n + (n === 1 ? " Person" : " Personen") + '</small></span><button type="button" class="ps-btn small" data-bc="sedit:' + esc(s.id) + '">Bearbeiten</button><button type="button" class="ps-link bad" data-bc="sdel:' + esc(s.id) + '">Löschen</button></li>'; }).join("") : '<li class="pd-muted">Noch keine Standorte – lege den ersten an (z. B. „Zentrale“).</li>') + "</ul>" +
      (f ? '<div class="bc-form"><h4 class="w2" style="margin:0">' + (f.id ? "Standort bearbeiten" : "Neuer Standort") + "</h4>" + inp("label", "Bezeichnung *", "", "z. B. Zentrale Wien") + inp("company", "Firma / Abteilung", "", ST.company) + inp("street", "Straße & Nr. *", "w2") + inp("zip", "PLZ *", "zp") + inp("city", "Ort *", "ct") +
        '<label class="bc-fld">Land<select data-sf="country">' + cs.map(function (c) { return '<option value="' + esc(c.code) + '"' + ((f.country || "AT") === c.code ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + "</select></label>" + inp("phone", "Telefon (Paketdienst)", "", "+43 …") +
        '<div class="ac"><button type="button" class="ps-btn primary" data-bc="ssave">Standort speichern</button><button type="button" class="ps-btn" data-bc="scancel">Abbrechen</button></div></div>'
        : '<button type="button" class="ps-btn" data-bc="snew">+ Standort anlegen</button>');
  }
  /* Team (Admins): Personen mit Rolle und Standort, offene Einladungen, neue Person einladen */
  function vTeam() {
    var siteSel = function (attr, cur, none) { return '<select ' + attr + ' aria-label="Standort">' + (none || !cur ? '<option value="">– Standort wählen –</option>' : "") + ST.sites.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === cur ? " selected" : "") + ">" + esc(s.label) + "</option>"; }).join("") + "</select>"; };
    var dd = function (iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("de-AT"); };
    return (ST.sites.length ? "" : '<p class="ps-help ps-info">Lege zuerst unter „Standorte“ mindestens einen Standort an – jede Person braucht einen.</p>') +
      '<ul class="bc-list">' + ST.team.map(function (p) { var own = p.role === "owner", self = p.id === ST.me;
        return '<li class="bc-li"><span class="who"><b>' + esc(p.name || p.email) + (self ? " (du)" : "") + '<span class="bc-tag' + (p.role !== "member" ? " adm" : "") + '">' + (own ? "Firmenkonto · Admin" : p.role === "admin" ? "Admin" : "Mitarbeiter:in") + "</span></b><small>" + esc(p.email) + (p.site ? "" : " · noch kein Standort") + "</small></span>" +
          siteSel('data-ms="' + esc(p.id) + '"', p.site) + (own ? "" : '<select data-mr="' + esc(p.id) + '" aria-label="Rolle"><option value="member"' + (p.role === "member" ? " selected" : "") + '>Mitarbeiter:in</option><option value="admin"' + (p.role === "admin" ? " selected" : "") + ">Admin</option></select>" +
          '<button type="button" class="ps-link bad" data-bc="mdel:' + esc(p.id) + '">' + (self ? "Team verlassen" : "Entfernen") + "</button>") + "</li>"; }).join("") + "</ul>" +
      (ST.invites.length ? '<h3 class="bc-h3">Offene Einladungen</h3><ul class="bc-list">' + ST.invites.map(function (i) { return '<li class="bc-li"><span class="who"><b>' + esc(i.email) + '<span class="bc-tag' + (i.role === "admin" ? " adm" : "") + '">' + (i.role === "admin" ? "Admin" : "Mitarbeiter:in") + "</span></b><small>" + esc(siteName(i.site) || "–") + " · gültig bis " + esc(dd(i.exp)) + "</small></span>" +
        '<button type="button" class="ps-btn small" data-bc="ires:' + esc(i.id) + '">Erneut senden</button><button type="button" class="ps-link bad" data-bc="idel:' + esc(i.id) + '">Zurückziehen</button></li>'; }).join("") + "</ul>" : "") +
      '<h3 class="bc-h3">Person einladen</h3><p class="pd-muted small">Die Person bekommt eine E-Mail mit einem Link (14 Tage gültig), legt damit ihr eigenes Konto an oder meldet sich an – und kann danach mit eurer Vorlage bestellen.</p>' +
      '<div class="bc-form"><label class="bc-fld w2">E-Mail *<input type="email" data-if="email" autocomplete="off" placeholder="vorname.nachname@firma.at"></label><label class="bc-fld">Standort *' + siteSel('data-if="site"', "", true) + '</label><label class="bc-fld">Rolle<select data-if="role"><option value="member">Mitarbeiter:in – nur bestellen</option><option value="admin">Admin – Vorlagen, Standorte, Team</option></select></label>' +
      '<div class="ac"><button type="button" class="ps-btn primary" data-bc="invite"' + (ST.sites.length ? "" : " disabled") + ">Einladung senden</button></div></div>";
  }
  /* Bestellungen der Firma (Admins) */
  function vOrders() {
    if (!ST.orders) { if (!ST.ordBusy) { ST.ordBusy = true; jfetch("/print/api/account/bc/orders").then(function (j) { ST.ordBusy = false; ST.orders = j.ok ? j.orders || [] : []; if (!j.ok) toast(j.error || "Fehler", true); paint(); }).catch(function () { ST.ordBusy = false; ST.orders = []; paint(); }); }
      return '<p class="pd-muted"><span class="ps-spin"></span> Bestellungen werden geladen …</p>'; }
    if (!ST.orders.length) return '<p class="pd-muted">Noch keine Bestellungen über das Portal.</p>';
    return '<div class="bc-tbl"><table><thead><tr><th>Datum</th><th>Person</th><th>Standort</th><th class="r">Menge</th><th class="r">Betrag netto</th><th>Status</th><th>Nr.</th></tr></thead><tbody>' + ST.orders.map(function (o) {
      return '<tr><td data-l="Datum">' + esc(new Date(o.createdAt).toLocaleDateString("de-AT")) + '</td><td data-l="Person">' + (o.bulk ? '<span title="' + esc((o.names || []).join("\n")) + '">Sammelbestellung · ' + o.bulk + (o.bulk === 1 ? " Person" : " Personen") + '</span><br><small class="pd-muted">durch ' + esc(o.person) + "</small>" : esc(o.person)) + '</td><td data-l="Standort">' + esc(o.site) + '</td><td class="r" data-l="Menge">' + esc(o.copies) + ' Stk.</td><td class="r" data-l="Netto">' + C.eur(o.net) + '</td><td data-l="Status">' + esc(o.statusText) + '</td><td data-l="Nr.">' + esc(o.nr) + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }
  function vTpl() {
    var inv = uidOk();
    return siteBox(true) + (inv ? "" : '<p class="ps-help ps-info">Für die Bestellung auf Rechnung braucht euer Konto eine gültige UID-Nummer – bitte unter „Profil &amp; Einstellungen“ hinterlegen.</p>') +
      (ST.tpls.length ? "" : '<ol class="bc-how"><li><b>Leeres Kartendesign hochladen</b><span>Eure Visitenkarte ohne Namen und Kontaktdaten – als PDF, PNG oder JPG.</span></li><li><b>Felder platzieren</b><span>Name, Funktion, Telefon … einmal an die richtige Stelle ziehen, Schrift und Farbe wählen.</span></li><li><b>Für jede Person bestellen</b><span>Nur noch die Daten eintippen – Vorschau prüfen, bestellen, fertig.</span></li></ol>') +
      '<div class="bc-grid">' + ST.tpls.map(function (t) { return '<div class="bc-card"><div class="pv">' + (t.preview ? '<img src="' + esc(t.preview) + '" alt="">' : "") + '</div><b>' + esc(t.name) + '</b><small class="pd-muted">' + (t.sides > 1 ? "Vorder- &amp; Rückseite" : "Einseitig") + (t.fields && t.fields.length ? " · " + t.fields.length + " Felder" : "") + "</small>" +
        '<div class="ac"><button type="button" class="ps-btn primary" data-bc="order:' + esc(t.id) + '"' + (teamMode() && !mySite() ? " disabled" : "") + '>Karte bestellen</button><button type="button" class="ps-btn small" data-bc="edit:' + esc(t.id) + '">Vorlage bearbeiten</button><button type="button" class="ps-link" data-bc="del:' + esc(t.id) + '">Löschen</button></div></div>'; }).join("") +
      '<div class="bc-card new"><b>Neue Vorlage</b><p class="pd-muted small">Leeres Design der Visitenkarte (ohne Namen) als PDF, PNG oder JPG – 85 × 55 mm, am besten mit 1,5 mm Beschnitt.</p>' +
      '<label class="bc-up">Vorderseite *<input type="file" id="bcF" accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"></label><label class="bc-up">Rückseite (optional)<input type="file" id="bcB" accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"></label>' +
      '<button type="button" class="ps-btn primary" data-bc="new"' + (ST.busy ? " disabled" : "") + ">" + (ST.busy ? '<span class="ps-spin"></span> ' + esc(ST.busy) : "Vorlage einrichten →") + "</button>" +
      '<button type="button" class="ps-link bc-blank" data-bc="blank"' + (ST.busy ? " disabled" : "") + ">Noch kein fertiges Design? Mit weißer Karte starten</button></div></div>" +
      '<h3 class="bc-h3">Eigene Schriften</h3><p class="pd-muted small">TTF, OTF, WOFF oder WOFF2 – stehen im Editor ganz oben in der Schriftauswahl. Bitte nur Schriften hochladen, die ihr verwenden dürft.</p><ul class="bc-fonts">' +
      (ST.fonts.length ? ST.fonts.map(function (f) { return '<li><span class="smp" style="font-family:\'cf-' + esc(f.id) + '\'">Max Mustermann 0123</span><span>' + esc(f.name) + '</span><button type="button" class="ps-link" data-bc="fdel:' + esc(f.id) + '">Entfernen</button></li>'; }).join("") : '<li class="pd-muted">Noch keine eigenen Schriften – 36 Schriften stehen immer zur Auswahl.</li>') +
      '</ul><label class="ps-btn small">+ Schrift hochladen<input type="file" id="bcFont" multiple accept=".ttf,.otf,.woff,.woff2" hidden></label>';
  }
  /* ── Editor ── */
  function E() { return ST.ed; }
  function vEdit() {
    var e = E(), t = e.t, it = e.sel != null ? (t.pages[e.side].items || [])[e.sel] : null, fl = fontList();
    var side = t.pages.length > 1 ? '<div class="bc-seg">' + t.pages.map(function (_, i) { return '<button type="button" data-bc="side:' + i + '" aria-pressed="' + (e.side === i) + '">' + (i ? "Rückseite" : "Vorderseite") + "</button>"; }).join("") + "</div>" : "";
    var panel = "";
    if (it && it.t !== "img") {
      var fo = fontOf(it.font) || {};
      panel = '<div class="bc-props"><h4>Textfeld</h4><label>Bezeichnung<input data-p="label" value="' + esc(it.label) + '" maxlength="30"></label><label>Beispieltext<input data-p="text" value="' + esc(it.text) + '" maxlength="120"></label>' +
        '<label>Schrift<select data-p="font">' + fl.map(function (f) { return '<option value="' + esc(f.family) + '"' + (f.family === it.font ? " selected" : "") + ' style="font-family:\'' + esc(f.family) + '\'">' + esc(f.label) + "</option>"; }).join("") + "</select></label>" +
        '<div class="bc-row"><label>Größe (pt)<input data-p="size" type="number" min="4" max="40" step="0.5" value="' + it.size + '"></label><label>Farbe<input data-p="color" type="color" value="' + esc(it.color || "#000000") + '"></label></div>' +
        '<div class="bc-row"><button type="button" class="bc-tg" data-bc="bold" aria-pressed="' + !!it.bold + '"' + (fo.bold ? "" : " disabled title=\"Diese Schrift hat keinen fetten Schnitt\"") + '><b>F</b> Fett</button><button type="button" class="bc-tg" data-bc="italic" aria-pressed="' + !!it.italic + '"' + (fo.italic ? "" : " disabled") + '><i>K</i> Kursiv</button></div>' +
        '<div class="bc-row bc-al">' + [["left", "Links"], ["center", "Mitte"], ["right", "Rechts"]].map(function (a) { return '<button type="button" class="bc-tg" data-bc="align:' + a[0] + '" aria-pressed="' + (it.align === a[0]) + '">' + a[1] + "</button>"; }).join("") + "</div>" +
        '<div class="bc-row"><label>X (mm)<input data-p="x" type="number" step="0.5" value="' + r1(it.x) + '"></label><label>Grundlinie Y (mm)<input data-p="y" type="number" step="0.5" value="' + r1(it.y) + '"></label><label>Breite (mm)<input data-p="w" type="number" step="1" min="5" value="' + r1(it.w) + '"></label></div>' +
        '<p class="pd-muted small">Die Breite ist der Platz für den Text: Längere Angaben (z. B. lange Namen) werden beim Bestellen automatisch verkleinert – höchstens bis ' + String(r1(Math.min(it.size, Math.max(MIN_PT, it.size * 0.65)))).replace(".", ",") + ' pt, darunter gibt es eine Warnung.</p>' +
        '<button type="button" class="ps-link bad" data-bc="rm">Feld entfernen</button></div>';
    } else if (it) panel = '<div class="bc-props"><h4>Logo</h4><div class="bc-row"><label>X (mm)<input data-p="x" type="number" step="0.5" value="' + r1(it.x) + '"></label><label>Y (mm)<input data-p="y" type="number" step="0.5" value="' + r1(it.y) + '"></label><label>Breite (mm)<input data-p="iw" type="number" step="0.5" min="3" value="' + r1(it.w) + '"></label></div><p class="pd-muted small">Größe: am blauen Griff rechts unten ziehen oder die Breite eintippen.</p><button type="button" class="ps-link bad" data-bc="rm">Logo entfernen</button></div>';
    else panel = '<div class="bc-props"><p class="pd-muted">Feld oder Logo in der Karte anklicken, um es zu bearbeiten. Verschieben: mit der Maus ziehen oder mit den Pfeiltasten (Umschalt = größere Schritte), Entf entfernt das Feld.</p></div>';
    return '<div class="bc-ed"><div class="bc-top"><button type="button" class="ps-link" data-bc="back">← Zurück</button><input class="bc-name" data-p="tname" value="' + esc(t.name) + '" maxlength="80" aria-label="Name der Vorlage"><span class="sp"></span><button type="button" class="ps-btn small" data-bc="undo"' + (e.hist && e.hist.length ? "" : " disabled") + ' title="Letzte Änderung zurücknehmen (Strg+Z)">↶ Rückgängig</button><button type="button" class="ps-btn primary" data-bc="save">Vorlage speichern</button></div>' +
      '<div class="bc-cols"><div class="bc-stage">' + side + '<div class="bc-cv" id="bcCv">' + cardSvg(t, e.side, null, { edit: true, sel: e.sel, cls: "bc-svg" }) + '</div><p class="pd-muted small">Rot = Schnittkante, blau gestrichelt = 3 mm Sicherheitsabstand. Texte und Logos innerhalb der blauen Linie halten.</p></div>' +
      '<aside class="bc-side"><h4>Feld hinzufügen</h4><div class="bc-add">' + PRESETS.map(function (p) { return '<button type="button" class="ps-btn small" data-bc="add:' + p[0] + '">+ ' + p[1] + "</button>"; }).join("") + '</div><label class="ps-btn small bc-logo">+ Logo (SVG, PDF, PNG, JPG)<input type="file" id="bcLogo" accept="application/pdf,image/png,image/jpeg,image/svg+xml,.pdf,.png,.jpg,.jpeg,.svg" hidden></label>' + panel +
      '<div class="bc-props"><h4>Karte</h4><p class="pd-muted small">' + (t.pages[e.side].bg ? "Hintergrund-Design ist hinterlegt." : "Weiße Karte ohne Hintergrund-Design.") + " " + (t.pages.length > 1 ? "Vorder- und Rückseite." : "Einseitig.") + '</p><div class="bc-row">' +
      '<label class="ps-btn small">' + (t.pages[e.side].bg ? "Hintergrund ersetzen" : "+ Hintergrund-Design") + '<input type="file" id="bcBg" accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg" hidden></label>' +
      (t.pages[e.side].bg ? '<button type="button" class="ps-btn small" data-bc="rmbg">Hintergrund entfernen</button>' : "") +
      (t.pages.length < 2 ? '<button type="button" class="ps-btn small" data-bc="addback">+ Rückseite</button>' : e.side === 1 ? '<button type="button" class="ps-btn small" data-bc="rmback">Rückseite entfernen</button>' : "") + "</div></div></aside></div></div>";
  }
  /* Rückgängig (Prüfung 20.11.2026: ein versehentlich gelöschtes oder verschobenes Feld war nicht zurückzuholen): vor jeder Änderung den Stand der Felder merken */
  function snap(tag) { var e = E(); if (!e) return; var now = Date.now(); if (tag && e.snapTag === tag && now - (e.snapAt || 0) < 1500) { e.snapAt = now; return; }   /* Tippen/Schieben im selben Feld = ein Schritt */
    e.snapTag = tag || ""; e.snapAt = now; e.hist = e.hist || []; e.hist.push({ side: e.side, items: e.t.pages.map(function (pg) { return (pg.items || []).map(function (it) { return Object.assign({}, it); }); }) }); if (e.hist.length > 60) e.hist.shift(); }
  function undo() { var e = E(), h = e && e.hist && e.hist.pop(); if (!h) { toast("Nichts mehr rückgängig zu machen"); return; } h.items.forEach(function (its, i) { if (e.t.pages[i]) e.t.pages[i].items = its; }); e.side = Math.min(h.side, e.t.pages.length - 1); e.sel = null; e.snapTag = ""; paint(); }
  function addField(key) {
    var e = E(), t = e.t, p = PRESETS.filter(function (x) { return x[0] === key; })[0], items = t.pages[e.side].items, n = items.filter(function (x) { return x.t !== "img"; }).length; snap();
    var k = key === "free" ? "free" + (Date.now() % 100000) : key; if (items.some(function (x) { return x.key === k; })) k = key + (n + 1);
    var f0 = fontList().filter(function (f) { return !/^cf-/.test(f.family); })[0] || { family: "Inter" };
    /* unter das letzte Textfeld setzen und dessen linke Kante, Schrift, Farbe und Ausrichtung übernehmen – so stehen die Zeilen von selbst sauber untereinander */
    var last = items.filter(function (x) { return x.t !== "img"; }).slice(-1)[0], fnt = last ? last.font : (ST.fonts[0] ? "cf-" + ST.fonts[0].id : f0.family), fo = fontOf(fnt) || {};
    items.push({ t: "text", key: k, label: p[1], text: p[2], font: fnt, size: p[3], bold: !!(p[4] && fo.bold), italic: false, color: last ? last.color : "#1d1d1f", align: last ? last.align : "left", x: last ? last.x : 6,
      y: last ? r1(Math.min(t.h - 4, last.y + Math.max(4, (last.size + p[3]) / 2 * PT_MM * 1.55))) : 12, w: last ? last.w : t.w - 12 });
    e.sel = items.length - 1; paint();
  }
  function fieldsOf(t) { var out = []; t.pages.forEach(function (p) { (p.items || []).forEach(function (it) { if (it.t !== "img" && !out.some(function (o) { return o.key === it.key; })) out.push({ key: it.key, label: it.label, text: it.text }); }); }); return out; }
  function save() { var e = E(), t = e.t; if (!fieldsOf(t).length) { toast("Bitte mindestens ein Textfeld anlegen (z. B. Name)", true); return; }
    toast("Vorlage wird gespeichert …");
    thumb(t).then(function (pv) { return jfetch("/print/api/account/bc/tpl", { id: t.id || undefined, name: t.name, product: PROD, sel: t.sel, sides: t.pages.length, design: { v: 1, w: t.w, h: t.h, bleed: t.bleed, pages: t.pages }, preview: pv, fields: fieldsOf(t).map(function (f) { return f.label; }) }); })
      .then(function (j) { if (!j.ok) { toast(j.error || "Speichern fehlgeschlagen", true); return; } setFrom(j); t.id = j.id; toast("Vorlage „" + t.name + "“ gespeichert ✓"); ST.view = "list"; ST.ed = null; paint(); }).catch(function () { toast("Keine Verbindung", true); }); }
  function getTpl(id) { var meta = ST.tpls.filter(function (x) { return x.id === id; })[0]; if (!meta) return Promise.reject(new Error("Vorlage nicht gefunden"));
    return jfetch("/print/api/account/bc/tpl/" + encodeURIComponent(id)).then(function (j) { if (!j.ok || !j.design || !j.design.pages) throw new Error(j.error || "Vorlage nicht gefunden"); var d = j.design;
      return { id: id, name: meta.name, sel: meta.sel || Object.assign({}, BASE_SEL, { printtype: d.pages.length > 1 ? "44" : "40" }), w: d.w, h: d.h, bleed: d.bleed, pages: d.pages }; }); }
  /* ── Bestellen ── */
  function vOrder() {
    var o = ST.ord, t = o.t, fs = fieldsOf(t), me = C.me || {}, co = true, pr = o.price;
    return '<div class="bc-ed"><div class="bc-top"><button type="button" class="ps-link" data-bc="back">← Alle Vorlagen</button><b class="bc-tn">' + esc(t.name) + '</b><span class="sp"></span></div>' +
      '<div class="bc-cols"><div class="bc-stage">' + '<div class="bc-pair' + (t.pages.length > 1 ? " two" : "") + '">' + t.pages.map(function (_, i) { return '<figure class="bc-cv sm">' + cardSvg(t, i, o.vals, { cls: "bc-svg", trim: true }) + "<figcaption>" + (i ? "Rückseite" : "Vorderseite") + "</figcaption></figure>"; }).join("") + '</div><p class="pd-muted small">Vorschau im Endformat 85 × 55 mm – so wird die Karte gedruckt.</p></div>' +
      '<aside class="bc-side"><h4>Daten der Person</h4>' + fs.map(function (f) { return '<label class="bc-fld">' + esc(f.label) + (/addr/.test(f.key) ? '<textarea data-v="' + esc(f.key) + '" rows="2">' : '<input data-v="' + esc(f.key) + '" value="') + esc(o.vals[f.key] != null ? o.vals[f.key] : "") + (/addr/.test(f.key) ? "</textarea>" : '" placeholder="' + esc(f.text) + '">') + (function (nt) { return '<small class="bc-fit ' + nt.cls + '" data-fit="' + esc(f.key) + '">' + esc(nt.txt) + "</small>"; })(fitNote(t, f.key, o.vals)) + "</label>"; }).join("") +
      '<label class="bc-fld">Menge<select data-q>' + [100, 250, 500, 1000].map(function (n) { return '<option value="' + n + '"' + (o.copies === n ? " selected" : "") + ">" + n + " Stück</option>"; }).join("") + "</select></label>" +
      '<div class="bc-price">' + (o.busy ? '<span class="ps-spin"></span> Preis wird berechnet …' : pr ? '<b>' + C.eur(pr.net) + '</b> netto <small class="pd-muted">(' + C.eur(pr.gross) + " inkl. USt) · inkl. Versand · Lieferung voraussichtlich " + esc(dShort(pr.deliveryDate)) + "</small>" : '<span class="pd-muted">Preis nicht verfügbar</span>') + "</div>" +
      siteBox(ST.admin) + '<button type="button" class="ps-btn primary bc-go" data-bc="buy"' + (pr && !o.busy && !(teamMode() && !mySite()) ? "" : " disabled") + ">Bestellen →</button>" +
      '<p class="pd-muted small">Leere Felder werden nicht gedruckt. Verrechnung auf Rechnung an ' + esc(ST.company || me.company || "eure Firma") + ".</p></aside></div></div>";
  }
  function dShort(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("de-AT", { weekday: "short", day: "numeric", month: "short" }) : ""; }
  function quote() { var o = ST.ord; o.busy = true; paint();
    jfetch("/print/api/price", { product: PROD, sel: o.t.sel, copies: o.copies, urgency: "standard", pm: "auto", country: (teamMode() && mySite() && mySite().country) || "AT", zip: (teamMode() && mySite() ? mySite().zip : (o.ship && o.ship.zip) || (C.me || {}).zip) || "", customerType: "company", uid: ST.uid || (C.me || {}).uid || "" })
      .then(function (j) { o.busy = false; o.price = j.ok ? j.price : null; if (!j.ok) toast(j.error || "Preis nicht verfügbar", true); paint(); }).catch(function () { o.busy = false; paint(); }); }
  function buyPop() {
    var o = ST.ord, me = C.me || {}, s = o.ship || { company: me.company || "", firstName: me.firstName || "", lastName: me.lastName || "", street: me.street || "", zip: me.zip || "", city: me.city || "", phone: me.phone || "" };
    /* Steht im Konto kein Ansprechpartner, den Empfänger aus dem Namensfeld der Karte vorschlagen (statt leerer Felder) – bleibt änderbar */
    var nm = String((o.vals && o.vals.name) || "").replace(/\s+/g, " ").trim(); if (nm && !o.ship && !s.firstName && !s.lastName) { var nmP = nm.split(" "); s.lastName = nmP.length > 1 ? nmP.pop() : ""; s.firstName = nmP.join(" "); }
    if (!uidOk()) { toast(ST.role && !ST.admin ? "Das Firmenkonto braucht eine gültige UID – bitte deinen Firmen-Admin fragen" : "Kauf auf Rechnung braucht eine gültige UID – bitte im Profil hinterlegen", true); return; }
    if (teamMode() && !mySite()) { toast("Bitte deinen Firmen-Admin, dir einen Standort zuzuordnen", true); return; }
    var tooLong = fieldsOf(o.t).filter(function (f) { return fitNote(o.t, f.key, o.vals).cls === "bad"; }).map(function (f) { return f.label; });
    if (tooLong.length && !confirm("Der Text ist zu lang für " + (tooLong.length > 1 ? "die Felder " : "das Feld ") + "„" + tooLong.join("“, „") + "“ und ragt über den Rand.\n\nBitte kürzen – oder trotzdem so bestellen?")) return;
    if (teamMode()) return teamPop();
    var ov = document.createElement("div"); ov.className = "ps-pop bc-pop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Bestellung bestätigen");
    var f = function (k, l, w) { return '<label class="bc-fld' + (w ? " " + w : "") + '">' + l + '<input data-s="' + k + '" value="' + esc(s[k] || "") + '"></label>'; };
    var inv = [me.company, [me.firstName, me.lastName].join(" "), me.street, [me.zip, me.city].join(" ")].filter(function (x) { return String(x || "").trim(); });
    ov.innerHTML = '<div class="ps-pop-c"><button type="button" class="bc-pop-x" data-x aria-label="Schließen">×</button><div class="bc-pop-b">' +
      '<h3>Bestellung bestätigen</h3><div class="bc-pop-sum"><span>' + esc(o.t.name) + '</span><span>' + o.copies + ' Stück</span><b>' + C.eur(o.price.net) + ' netto</b></div>' +
      '<section class="bc-pop-s"><h4>Lieferadresse (Standort)</h4><div class="bc-grid2">' + f("company", "Firma / Standort", "w2") + f("firstName", "Vorname", "t3") + f("lastName", "Nachname", "t3") + f("phone", "Telefon (Paketdienst)", "t3") + f("street", "Straße & Nr.", "w2") + f("zip", "PLZ", "zp") + f("city", "Ort", "ct") + "</div></section>" +
      '<section class="bc-pop-s"><h4>Rechnung an</h4><div class="bc-pop-inv">' + "<b>" + esc(inv[0] || "") + "</b>" + (me.uid ? ' <span class="pd-muted">· UID ' + esc(me.uid) + "</span>" : "") + "<br>" + esc(inv.slice(1).join(" · ")) + "</div></section>" +
      '<label class="ps-cb bc-pop-cb"><input type="checkbox" data-agb><span>Ich bestelle verbindlich auf Rechnung – es gelten die <a href="/print/agb" target="_blank" rel="noopener">AGB</a>. Die Vorschau habe ich geprüft.</span></label></div>' +
      '<div class="bc-pop-f"><button type="button" class="ps-btn" data-x>Abbrechen</button><button type="button" class="ps-btn primary" data-ok>Jetzt bestellen</button></div></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); };
    ov.addEventListener("click", function (ev) { if (ev.target === ov || ev.target.closest("[data-x]")) { close(); return; }
      if (!ev.target.closest("[data-ok]")) return; var sh = {}; [].forEach.call(ov.querySelectorAll("[data-s]"), function (i) { sh[i.getAttribute("data-s")] = i.value.trim(); });
      var miss = ["firstName", "lastName", "street", "zip", "city", "phone"].filter(function (k) { return !sh[k]; }); if (miss.length || !/^\d{4}$/.test(sh.zip)) { toast("Bitte die Lieferadresse vollständig ausfüllen (PLZ 4-stellig, Telefon)", true); return; }
      if (!ov.querySelector("[data-agb]").checked) { toast("Bitte die Bestellung bestätigen (Häkchen)", true); return; }
      o.ship = sh; var bt = ev.target.closest("[data-ok]"); bt.disabled = true; bt.innerHTML = '<span class="ps-spin"></span> Wird bestellt …'; order(sh).then(function (r) { close(); if (r) { ST.done = r; paint(); } }, function () { bt.disabled = false; bt.textContent = "Jetzt bestellen"; }); });
  }
  /* Team-Bestellung: Lieferadresse = zugeordneter Standort (nur Anzeige, keine Auswahl), Rechnung an die Firma */
  function teamPop() {
    var o = ST.ord, s = mySite(), b = ST.billing || {};
    var ov = document.createElement("div"); ov.className = "ps-pop bc-pop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Bestellung bestätigen");
    ov.innerHTML = '<div class="ps-pop-c"><button type="button" class="bc-pop-x" data-x aria-label="Schließen">×</button><div class="bc-pop-b">' +
      '<h3>Bestellung bestätigen</h3><div class="bc-pop-sum"><span>' + esc(o.t.name) + "</span><span>" + o.copies + " Stück</span><b>" + C.eur(o.price.net) + " netto</b></div>" +
      '<section class="bc-pop-s"><h4>Lieferung an deinen Standort</h4><div class="bc-pop-inv"><b>' + esc(s.label) + "</b><br>" + esc(siteAddr(s)) + "</div></section>" +
      '<section class="bc-pop-s"><h4>Rechnung an</h4><div class="bc-pop-inv"><b>' + esc(b.company || ST.company) + "</b>" + (ST.uid ? ' <span class="pd-muted">· UID ' + esc(ST.uid) + "</span>" : "") + "<br>" + esc([b.street, [b.zip, b.city].join(" ")].filter(function (x) { return String(x || "").trim(); }).join(" · ")) + "</div></section>" +
      '<label class="ps-cb bc-pop-cb"><input type="checkbox" data-agb><span>Ich bestelle verbindlich auf Rechnung an ' + esc(ST.company || "die Firma") + ' – es gelten die <a href="/print/agb" target="_blank" rel="noopener">AGB</a>. Die Vorschau habe ich geprüft.</span></label></div>' +
      '<div class="bc-pop-f"><button type="button" class="ps-btn" data-x>Abbrechen</button><button type="button" class="ps-btn primary" data-ok>Jetzt bestellen</button></div></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); };
    ov.addEventListener("click", function (ev) { if (ev.target === ov || ev.target.closest("[data-x]")) { close(); return; }
      if (!ev.target.closest("[data-ok]")) return; if (!ov.querySelector("[data-agb]").checked) { toast("Bitte die Bestellung bestätigen (Häkchen)", true); return; }
      var bt = ev.target.closest("[data-ok]"); bt.disabled = true; bt.innerHTML = '<span class="ps-spin"></span> Wird bestellt …'; order(null).then(function (r) { close(); if (r) { ST.done = r; ST.orders = null; paint(); } }, function () { bt.disabled = false; bt.textContent = "Jetzt bestellen"; }); });
  }
  function order(sh) {
    var o = ST.ord, t = o.t, me = C.me || {};
    return fontsReady(t).then(function () { var pages = t.pages.map(function (_, i) { return cardSvg(t, i, o.vals, {}); });
      return jfetch("/print/api/design", { product: PROD, sel: t.sel, copies: o.copies, urgency: "standard", pages: pages }); }).then(function (f) {
      if (!f.ok) throw new Error(f.error || "Druckdatei konnte nicht erstellt werden");
      if (f.blocked) throw new Error("Die Druckdatei hat Fehler – bitte die Vorlage prüfen");
      if (!sh) {   /* Team: Rechnungs- und Lieferadresse setzt der Server (Firmenkonto + Standort); person = Name von der Karte, falls im Konto keiner steht */
        var nm = String(o.vals.name || "").replace(/\s+/g, " ").trim().split(" "), ln = nm.length > 1 ? nm.pop() : "";
        var titem = { product: PROD, sel: t.sel, copies: o.copies, urgency: "standard", pm: "auto", fileId: f.fileId, fileToken: f.token, check: "self" };
        var tb = function (exp) { return { team: true, person: { firstName: nm.join(" "), lastName: ln }, items: [Object.assign({}, titem, { expectedGross: exp })], payment: "invoice", check: "self", acceptTerms: true, acceptFagg: true, acceptProof: true, origin: { land: "/print/konto/visitenkarten" } }; };
        return jfetch("/print/api/checkout", tb(o.price.gross)).then(function (j) { if (!j.ok && j.price) return jfetch("/print/api/checkout", tb(j.price.gross)); return j; });
      }
      var cust = { type: "company", company: me.company, uid: me.uid, firstName: me.firstName || sh.firstName, lastName: me.lastName || sh.lastName, street: me.street, zip: me.zip, city: me.city, country: "AT", email: me.email, phone: me.phone || sh.phone };
      var ship = { company: sh.company, firstName: sh.firstName, lastName: sh.lastName, street: sh.street, zip: sh.zip, city: sh.city, country: "AT", phone: sh.phone };
      var item = { product: PROD, sel: t.sel, copies: o.copies, urgency: "standard", pm: "auto", fileId: f.fileId, fileToken: f.token, check: "self" };
      var body = function (exp) { return { items: [Object.assign({}, item, { expectedGross: exp })], customer: cust, shipTo: ship, ship: ship, payment: "invoice", check: "self", acceptTerms: true, acceptFagg: true, acceptProof: true, origin: { land: "/print/konto/visitenkarten" } }; };
      return jfetch("/print/api/checkout", body(o.price.gross)).then(function (j) { if (!j.ok && j.price) return jfetch("/print/api/checkout", body(j.price.gross)); return j; });
    }).then(function (j) { if (!j.ok) throw new Error(j.error || "Bestellung fehlgeschlagen"); toast("Bestellt ✓ – " + j.nr); if (C.onOrder) C.onOrder(); return { nr: j.nr, name: o.vals.name || "" }; })
      .catch(function (e) { toast(e.message || "Bestellung fehlgeschlagen", true); throw e; });
  }
  function vDone() { var d = ST.done; return '<div class="bc-done"><div class="ic">✓</div><h2>Bestellt!</h2><p>' + (d.name ? "Visitenkarten für <b>" + esc(d.name) + "</b> – " : "") + "Bestellnummer <b>" + esc(d.nr) + "</b>. Die Rechnung kommt an die hinterlegte Firmenadresse.</p>" +
    '<div class="ac"><button type="button" class="ps-btn primary" data-bc="again">Nächste Person bestellen</button><button type="button" class="ps-btn" data-bc="back">Zu den Vorlagen</button></div></div>'; }

  /* ════════ Sammelbestellung der Zentrale (Simon 11.12.2026) ════════
     Admin wählt eine Vorlage, übernimmt Personen aus dem Team oder tippt neue ein (ohne Konto), füllt je Person die Felder (Zeile aufklappbar mit Live-Vorschau)
     und die Menge. Alles geht gemeinsam an den eigenen Standort des Admins (Zentrale, wegen Versandkosten) – der Standort je Person ist nur Info zum Weiterverteilen.
     Alle Personen = EINE Position mit mehreren Motiven (Print.com „designs“, Preis nach Gesamtmenge); mehr Motive als Print.com je Auftrag zulässt (maxDesigns)
     → mehrere Positionen, alle an dieselbe Adresse, ein Warenkorb, eine Sammelrechnung. Adressen, Rechnung, Rabatt setzt der Server. */
  var BK_Q = [100, 250, 500, 1000], BK_MAX = 50;
  function bk() { if (!ST.bk) ST.bk = { tid: "", t: null, rows: [], seq: 0, calc: null, busy: "", done: null, v: 0 }; return ST.bk; }
  function bkGet(id) { return bk().rows.filter(function (r) { return r.id === id; })[0] || null; }
  function bkName(r) { var v = String((r.vals && r.vals.name) || "").replace(/\s+/g, " ").trim(); return v || String(r.label || "").trim(); }
  function bkDirty() { var B = bk(); B.calc = null; B.v++; }
  function bkVals(t, old, p) { var v = {}; fieldsOf(t).forEach(function (f) { v[f.key] = old && old[f.key] != null ? old[f.key] : ""; });
    if (p) { if ("name" in v && !v.name) v.name = p.name || ""; if ("mail" in v && !v.mail) v.mail = p.email || ""; } return v; }
  function bkAdd(p) { var B = bk(); if (B.rows.length >= BK_MAX) { toast("Höchstens " + BK_MAX + " Personen je Sammelbestellung", true); return false; }
    B.rows.push({ id: "r" + (++B.seq), label: p ? p.name || p.email || "" : "", vals: bkVals(B.t, null, p), copies: 100, site: p ? p.site || "" : "", open: !p, from: p ? p.id : "" }); return true; }
  function vBulk() {
    var B = bk(), s = mySite(), t = B.t;
    if (B.done) return '<div class="bc-done"><div class="ic">✓</div><h2>Sammelbestellung aufgegeben!</h2><p>Visitenkarten für <b>' + B.done.people + (B.done.people === 1 ? " Person" : " Personen") + "</b> · Bestellnummer" + (B.done.nrs.length > 1 ? "n " : " ") + "<b>" + esc(B.done.nrs.join(", ")) + "</b>.<br>Geliefert wird alles gemeinsam an <b>" + esc(B.done.site) + "</b>, die Rechnung kommt an die Firmenadresse.</p>" +
      '<div class="ac"><button type="button" class="ps-btn primary" data-bc="bkreset">Neue Sammelbestellung</button><button type="button" class="ps-btn" data-bc="tab:orders">Zu den Bestellungen</button></div></div>';
    var h = '<p class="pd-muted small">Visitenkarten für mehrere Personen auf einmal bestellen: Alle Karten laufen als ein Druckauftrag mit mehreren Motiven – der Preis richtet sich nach der Gesamtmenge und ist deshalb günstiger als einzeln. Geliefert wird alles gemeinsam an euren Standort (Zentrale) und dort verteilt.</p>' +
      (s ? '<div class="bc-site"><span class="pd-muted small">Lieferung der ganzen Sammelbestellung an</span><b>' + esc(s.label) + "</b>" + esc(siteAddr(s)) + "</div>"
        : '<div class="bc-site miss">Dir ist noch kein Standort zugeordnet – bitte unter „Team“ bei deinem Namen den Standort der Zentrale wählen. Die Sammelbestellung wird komplett dorthin geliefert.</div>') +
      (uidOk() ? "" : '<p class="ps-help ps-info">Für die Bestellung auf Rechnung braucht euer Konto eine gültige UID-Nummer – bitte unter „Profil &amp; Einstellungen“ hinterlegen.</p>');
    if (!ST.tpls.length) return h + '<p class="pd-muted">Bitte zuerst unter „Vorlagen“ eine Vorlage einrichten.</p>';
    h += '<div class="bc-form"><label class="bc-fld w2">Vorlage<select data-bkt><option value="">– Vorlage wählen –</option>' + ST.tpls.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === B.tid ? " selected" : "") + ">" + esc(x.name) + (x.sides > 1 ? " (Vorder- & Rückseite)" : "") + "</option>"; }).join("") + "</select></label></div>";
    if (!t) return h + (B.busy ? '<p class="pd-muted"><span class="ps-spin"></span> ' + esc(B.busy) + "</p>" : "");
    var team = (ST.team || []).filter(function (p) { return !B.rows.some(function (r) { return r.from === p.id; }); });
    h += '<h3 class="bc-h3">Personen (' + B.rows.length + ")</h3>";
    if (team.length) h += '<p class="pd-muted small">Aus dem Team übernehmen:</p><div class="bc-bk-team">' + team.map(function (p) { return '<label><input type="checkbox" data-bkm="' + esc(p.id) + '"> ' + esc(p.name || p.email) + (p.site ? ' <small class="pd-muted">· ' + esc(siteName(p.site)) + "</small>" : "") + "</label>"; }).join("") + "</div>" +
      '<div class="ac" style="display:flex;gap:10px;flex-wrap:wrap;margin:0 0 12px"><button type="button" class="ps-btn small" data-bc="bkteam">Ausgewählte übernehmen</button><button type="button" class="ps-btn small" data-bc="bkall">Alle übernehmen</button></div>';
    h += (B.rows.length ? '<ul class="bc-list">' + B.rows.map(function (r, i) { return vBkRow(B, r, i); }).join("") + "</ul>" : '<p class="pd-muted">Noch keine Personen – aus dem Team übernehmen oder eine Person ohne Konto eintragen.</p>') +
      '<p><button type="button" class="ps-btn" data-bc="bkadd"' + (B.rows.length >= BK_MAX ? " disabled" : "") + '>+ Person ohne Konto</button> <span class="pd-muted small">höchstens ' + BK_MAX + " Personen · Menge je Person frei wählbar</span></p>";
    return h + vBkSum(B);
  }
  function vBkRow(B, r, i) {
    var t = B.t, fs = fieldsOf(t), nm = bkName(r), bad = fs.some(function (f) { return fitNote(t, f.key, r.vals).cls === "bad"; });
    var info = fs.filter(function (f) { return f.key !== "name" && String(r.vals[f.key] || "").trim(); }).slice(0, 2).map(function (f) { return r.vals[f.key]; }).join(" · ");
    var head = '<div class="bc-bk-h"><span class="who"><b><span data-bkn="' + r.id + '">' + (i + 1) + ". " + esc(nm || "Neue Person") + "</span>" + (bad ? '<span class="bc-tag">Text zu lang</span>' : "") + "</b><small>" + esc(info || "Daten noch nicht eingetragen") + "</small></span>" +
      '<select data-bkq="' + r.id + '" aria-label="Menge">' + BK_Q.map(function (n) { return '<option value="' + n + '"' + (r.copies === n ? " selected" : "") + ">" + n + " Stk.</option>"; }).join("") + "</select>" +
      '<select data-bks="' + r.id + '" aria-label="Standort der Person (Info zum Verteilen)"><option value="">– Standort (Info) –</option>' + (ST.sites || []).map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === r.site ? " selected" : "") + ">" + esc(s.label) + "</option>"; }).join("") + "</select>" +
      '<button type="button" class="ps-btn small" data-bc="bkopen:' + r.id + '" aria-expanded="' + !!r.open + '">' + (r.open ? "Zuklappen" : "Daten &amp; Vorschau") + '</button><button type="button" class="ps-link bad" data-bc="bkdel:' + r.id + '">Entfernen</button></div>';
    if (!r.open) return '<li class="bc-li bc-bk-li">' + head + "</li>";
    var flds = (fs.some(function (f) { return f.key === "name"; }) ? "" : '<label class="bc-fld">Name der Person (für Liste &amp; Lieferschein)<input data-bkl="' + r.id + '" value="' + esc(r.label) + '"></label>') +
      fs.map(function (f) { var k = r.id + "|" + esc(f.key), nt = fitNote(t, f.key, r.vals);
        return '<label class="bc-fld">' + esc(f.label) + (/addr/.test(f.key) ? '<textarea data-bkv="' + k + '" rows="2">' + esc(r.vals[f.key] || "") + "</textarea>" : '<input data-bkv="' + k + '" value="' + esc(r.vals[f.key] || "") + '" placeholder="' + esc(f.text) + '">') +
          '<small class="bc-fit ' + nt.cls + '" data-bkfit="' + k + '">' + esc(nt.txt) + "</small></label>"; }).join("");
    var pv = '<div class="bc-pair' + (t.pages.length > 1 ? " two" : "") + '" data-bkpv="' + r.id + '">' + t.pages.map(function (_, k) { return '<figure class="bc-cv sm">' + cardSvg(t, k, r.vals, { cls: "bc-svg", trim: true }) + "<figcaption>" + (k ? "Rückseite" : "Vorderseite") + "</figcaption></figure>"; }).join("") + "</div>";
    return '<li class="bc-li bc-bk-li">' + head + '<div class="bc-bk-d">' + pv + "<div>" + flds + '<p class="pd-muted small">Leere Felder werden nicht gedruckt.</p></div></div></li>';
  }
  function vBkSum(B) {
    if (!B.rows.length) return ""; var c = B.calc, s = mySite() || {};
    var h = '<div class="bc-bk-sum"><h3 class="bc-h3" style="margin:0">Übersicht</h3>';
    if (B.busy) return h + '<p class="pd-muted"><span class="ps-spin"></span> ' + esc(B.busy) + "</p></div>";
    if (!c) return h + '<p class="pd-muted small">Personen und Mengen fertig? Dann den Preis berechnen – du siehst den Gesamtpreis und die Ersparnis gegenüber Einzelbestellungen.</p><div><button type="button" class="ps-btn primary" data-bc="bkcalc">Preis berechnen</button></div></div>';
    if (c.err) return h + '<p class="ps-err">' + esc(c.err) + '</p><div><button type="button" class="ps-btn" data-bc="bkcalc">Erneut berechnen</button></div></div>';
    h += '<div class="bc-tbl"><table><thead><tr><th>Position</th><th>Personen</th><th class="r">Menge</th><th class="r">Betrag netto</th></tr></thead><tbody>' + c.chunks.map(function (ch, k) {
      return '<tr><td data-l="Position">' + (c.chunks.length > 1 ? "Druckauftrag " + (k + 1) : "Ein Druckauftrag") + '</td><td data-l="Personen" style="white-space:normal">' + esc(ch.rows.map(function (r) { return bkName(r) + " (" + r.copies + ")"; }).join(", ")) + '</td><td class="r" data-l="Menge">' + ch.copies + ' Stk.</td><td class="r" data-l="Netto">' + C.eur(ch.price.net) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    h += '<div class="bc-bk-tot"><span>' + c.people + (c.people === 1 ? " Person" : " Personen") + " · " + c.copies + " Karten</span><span></span>" +
      "<span>Einzeln bestellt (Summe der Einzelpreise)</span><span class=\"r\">" + C.eur(c.single) + "</span>" +
      '<span class="save">Ersparnis mit der Sammelbestellung</span><span class="r save">' + C.eur(Math.max(0, c.save)) + "</span>" +
      '<span class="big">Gesamt netto</span><span class="r big">' + C.eur(c.net) + "</span><span>zzgl. " + c.rate + " % USt</span><span class=\"r\">" + C.eur(c.vat) + "</span><span>Gesamt brutto</span><span class=\"r\">" + C.eur(c.gross) + "</span></div>";
    h += '<p class="pd-muted small">Inkl. Versand an ' + esc(s.label || "eure Zentrale") + " · Lieferung voraussichtlich " + esc(dShort(c.date)) + " (abhängig vom Paketdienst) · Rechnung an " + esc(ST.company || "eure Firma") + "." +
      (c.chunks.length > 1 ? " Print.com druckt höchstens " + c.mx + " Motive je Auftrag – deshalb " + c.chunks.length + " Druckaufträge, alle an dieselbe Adresse und auf einer Sammelrechnung." : "") + "</p>";
    return h + '<div><button type="button" class="ps-btn primary bc-go" data-bc="bkgo"' + (mySite() && uidOk() ? "" : " disabled") + ">Sammelbestellung absenden →</button></div></div>";
  }
  function bkPrice(copies, motifs) { var B = bk(), s = mySite() || {};
    return jfetch("/print/api/price", Object.assign({ product: PROD, sel: B.t.sel, copies: copies, urgency: "standard", pm: "auto", country: s.country || "AT", zip: s.zip || "", customerType: "company", uid: ST.uid || "", team: true }, motifs > 1 ? { motifs: motifs, bulk: true } : {}))
      .then(function (j) { if (!j.ok) throw new Error((motifs > 1 ? "Sammelauftrag " + copies + " Stk.: " : copies + " Stk.: ") + (j.error || "Preis nicht verfügbar")); return j; }); }
  /* Einzelpreise je Menge (Vergleich + Höchstzahl Motive), dann je Position der Preis nach Gesamtmenge – nacheinander, um Print.com zu schonen */
  function bkCalc() {
    var B = bk(), v = B.v; if (!B.t || !B.rows.length) return;
    if (B.rows.some(function (r) { return bkName(r).length < 2; })) { toast("Bitte bei jeder Person einen Namen eintragen", true); return; }
    B.busy = "Preise werden berechnet …"; B.calc = null; paint();
    var qs = B.rows.map(function (r) { return r.copies; }).filter(function (q, i, a) { return a.indexOf(q) === i; }), one = {}, chunks = [], mx = 50;
    qs.reduce(function (p, q) { return p.then(function () { return bkPrice(q, 1).then(function (j) { one[q] = j; }); }); }, Promise.resolve()).then(function () {
      mx = Math.max(1, Math.min(BK_MAX, +one[qs[0]].maxDesigns || BK_MAX));
      for (var i = 0; i < B.rows.length; i += mx) { var rs = B.rows.slice(i, i + mx); chunks.push({ rows: rs, copies: rs.reduce(function (a, r) { return a + r.copies; }, 0) }); }
      return chunks.reduce(function (p, ch) { return p.then(function () { if (ch.rows.length === 1) { ch.price = one[ch.rows[0].copies].price; return; } return bkPrice(ch.copies, ch.rows.length).then(function (j) { ch.price = j.price; }); }); }, Promise.resolve());
    }).then(function () {
      if (B.v !== v) return; var sum = function (f) { return Math.round(chunks.reduce(function (a, ch) { return a + (+f(ch) || 0); }, 0) * 100) / 100; };
      var single = Math.round(B.rows.reduce(function (a, r) { return a + (+one[r.copies].price.net || 0); }, 0) * 100) / 100, net = sum(function (ch) { return ch.price.net; });
      B.busy = ""; B.calc = { chunks: chunks, mx: mx, people: B.rows.length, copies: sum(function (ch) { return ch.copies; }), net: net, vat: sum(function (ch) { return ch.price.vat; }), gross: sum(function (ch) { return ch.price.gross; }), rate: chunks[0].price.rate != null ? chunks[0].price.rate : 20,
        single: single, save: Math.round((single - net) * 100) / 100, date: chunks.map(function (ch) { return ch.price.deliveryDate || ""; }).sort().pop() };
      paint();
    }).catch(function (e) { if (B.v !== v) return; B.busy = ""; B.calc = { err: (e && e.message) || "Preis nicht verfügbar" }; paint(); });
  }
  function bkPop() {
    var B = bk(), c = B.calc, t = B.t, s = mySite(), b = ST.billing || {}; if (!c || c.err || !t) return;
    if (!uidOk()) { toast("Kauf auf Rechnung braucht eine gültige UID – bitte im Profil hinterlegen", true); return; }
    if (!s) { toast("Bitte unter „Team“ deinen Standort (Zentrale) wählen", true); return; }
    var long = B.rows.filter(function (r) { return fieldsOf(t).some(function (f) { return fitNote(t, f.key, r.vals).cls === "bad"; }); }).map(bkName);
    if (long.length && !confirm("Bei " + long.join(", ") + " ist ein Text zu lang für sein Feld und ragt über den Rand.\n\nBitte kürzen – oder trotzdem so bestellen?")) return;
    var ov = document.createElement("div"); ov.className = "ps-pop bc-pop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Sammelbestellung bestätigen");
    ov.innerHTML = '<div class="ps-pop-c"><button type="button" class="bc-pop-x" data-x aria-label="Schließen">×</button><div class="bc-pop-b">' +
      '<h3>Sammelbestellung bestätigen</h3><div class="bc-pop-sum"><span>' + esc(t.name) + "</span><span>" + c.people + (c.people === 1 ? " Person" : " Personen") + " · " + c.copies + " Stk.</span><b>" + C.eur(c.net) + " netto</b></div>" +
      '<section class="bc-pop-s"><h4>Lieferung (alles gemeinsam)</h4><div class="bc-pop-inv"><b>' + esc(s.label) + "</b><br>" + esc(siteAddr(s)) + "</div></section>" +
      '<section class="bc-pop-s"><h4>Rechnung an</h4><div class="bc-pop-inv"><b>' + esc(b.company || ST.company) + "</b>" + (ST.uid ? ' <span class="pd-muted">· UID ' + esc(ST.uid) + "</span>" : "") + "<br>" + esc([b.street, [b.zip, b.city].join(" ")].filter(function (x) { return String(x || "").trim(); }).join(" · ")) + "</div></section>" +
      '<label class="ps-cb bc-pop-cb"><input type="checkbox" data-agb><span>Ich bestelle verbindlich auf Rechnung an ' + esc(ST.company || "die Firma") + ' – es gelten die <a href="/print/agb" target="_blank" rel="noopener">AGB</a>. Die Vorschauen aller Personen habe ich geprüft.</span></label><p class="pd-muted small" data-step></p></div>' +
      '<div class="bc-pop-f"><button type="button" class="ps-btn" data-x>Abbrechen</button><button type="button" class="ps-btn primary" data-ok>Jetzt bestellen</button></div></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); }, busy = false;
    ov.addEventListener("click", function (ev) { if (busy) return; if (ev.target === ov || ev.target.closest("[data-x]")) { close(); return; }
      if (!ev.target.closest("[data-ok]")) return; if (!ov.querySelector("[data-agb]").checked) { toast("Bitte die Bestellung bestätigen (Häkchen)", true); return; }
      var bt = ev.target.closest("[data-ok]"), st = ov.querySelector("[data-step]"); busy = true; bt.disabled = true; bt.innerHTML = '<span class="ps-spin"></span> Wird bestellt …';
      bkOrder(function (i, n) { st.textContent = "Druckdatei " + i + " von " + n + " wird erstellt …"; }).then(function (j) { close();
        B.done = { nrs: (j.orders || [{ nr: j.nr }]).map(function (x) { return x.nr; }), people: c.people, site: s.label }; ST.orders = null; toast("Sammelbestellung aufgegeben ✓"); if (C.onOrder) C.onOrder(); paint(); },
        function () { busy = false; bt.disabled = false; bt.textContent = "Jetzt bestellen"; st.textContent = ""; }); });
  }
  function bkOrder(step) {
    var B = bk(), t = B.t, c = B.calc, files = {}, i = 0;
    var next = function () { if (i >= B.rows.length) return Promise.resolve(); var r = B.rows[i++]; step(i, B.rows.length);
      return jfetch("/print/api/design", { product: PROD, sel: t.sel, copies: r.copies, urgency: "standard", pages: t.pages.map(function (_, k) { return cardSvg(t, k, r.vals, {}); }) }).then(function (f) {
        if (!f.ok) throw new Error(bkName(r) + ": " + (f.error || "Druckdatei konnte nicht erstellt werden"));
        if (f.blocked) throw new Error(bkName(r) + ": Die Druckdatei hat Fehler – bitte die Vorlage prüfen");
        files[r.id] = f; return next(); }); };
    return fontsReady(t).then(next).then(function () {
      var items = c.chunks.map(function (ch) { var base = { product: PROD, sel: t.sel, urgency: "standard", pm: "auto", check: "self", expectedGross: ch.price.gross, people: ch.rows.map(function (r) { return { name: bkName(r), site: r.site || "" }; }) };
        if (ch.rows.length === 1) { var f = files[ch.rows[0].id]; return Object.assign(base, { copies: ch.rows[0].copies, fileId: f.fileId, fileToken: f.token }); }
        return Object.assign(base, { copies: ch.copies, motifs: ch.rows.map(function (r) { return { fileId: files[r.id].fileId, fileToken: files[r.id].token, copies: r.copies }; }) }); });
      var body = { team: true, bulk: true, items: items, payment: "invoice", check: "self", acceptTerms: true, acceptFagg: true, acceptProof: true, origin: { land: "/print/konto/visitenkarten" } }, tries = 0;
      /* Preis an der Kasse anders (Einkauf frisch geholt): kleine Abweichung übernehmen (wie bei der Einzelbestellung), größere → neu berechnen lassen */
      var send = function () { return jfetch("/print/api/checkout", body).then(function (j) { var ix = +j.index || 0, it = items[ix];
        if (!j.ok && j.price && it && tries++ <= items.length) { if (Math.abs(j.price.gross - it.expectedGross) > Math.max(0.5, it.expectedGross * 0.01)) { bkDirty(); throw new Error("Der Preis hat sich geändert – bitte neu berechnen und prüfen."); } it.expectedGross = j.price.gross; return send(); }
        return j; }); };
      return send(); }).then(function (j) { if (!j.ok) throw new Error(j.error || "Bestellung fehlgeschlagen"); return j; })
      .catch(function (e) { toast(e.message || "Bestellung fehlgeschlagen", true); paint(); throw e; });
  }

  /* ════════ Ereignisse ════════ */
  function after() {
    var el = C.el; if (ST.done && ST.view === "order") { el.innerHTML = vDone(); }
    var cv = el.querySelector("#bcCv svg"); if (cv && ST.view === "edit") drag(cv);
  }
  function drag(svg) {
    var e = E(), t = e.t, W = t.w + 2 * t.bleed, H = t.h + 2 * t.bleed;
    /* immer die gerade angezeigte Karte vermessen: paint() ersetzt das SVG, eine alte (abgehängte) Fläche hat Breite 0 */
    var pt = function (ev) { var cur = (C.el && C.el.querySelector("#bcCv svg")) || svg, r = cur.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return null; return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H }; };
    svg.addEventListener("pointerdown", function (ev) { var hn = ev.target.closest("[data-h]");
      if (hn) { var hi = +hn.getAttribute("data-h"), im = t.pages[e.side].items[hi], q0 = pt(ev), w0 = im && im.w, h0 = im && im.h, did = false; ev.preventDefault(); if (!im || !q0) return;
        var rmv = function (m) { var q = pt(m); if (!q) return; var nw = Math.max(3, Math.min(t.w + 2 * t.bleed, w0 + (q.x - q0.x))); if (!isFinite(nw)) return; if (!did) { snap(); did = true; } im.w = r1(nw); im.h = r1(nw * h0 / w0); live(); };
        var rup = function () { window.removeEventListener("pointermove", rmv); window.removeEventListener("pointerup", rup); window.removeEventListener("pointercancel", rup); if (did) paint(); };
        window.addEventListener("pointermove", rmv); window.addEventListener("pointerup", rup); window.addEventListener("pointercancel", rup); return; }
      var n = ev.target.closest("[data-i]"); if (!n) { if (e.sel != null) { e.sel = null; paint(); } return; }
      var i = +n.getAttribute("data-i"), it = t.pages[e.side].items[i], p0 = pt(ev), x0 = it.x, y0 = it.y, moved = false; ev.preventDefault(); if (!it || !p0) return;
      /* Einrasten (0,7 mm): Sicherheitsabstand links/oben und linke Kanten der anderen Felder – Zeilen stehen ohne Zielen bündig */
      var snapX = [3].concat(t.pages[e.side].items.filter(function (o, k) { return k !== i; }).map(function (o) { return o.x; })), near = function (v, list) { for (var k = 0; k < list.length; k++) if (Math.abs(v - list[k]) < 0.7) return list[k]; return v; };
      if (e.sel !== i) { e.sel = i; paint(); }
      var mv = function (m) { var p = pt(m); if (!p) return; var nx = x0 + p.x - p0.x, ny = y0 + p.y - p0.y; if (!isFinite(nx) || !isFinite(ny)) return;
        if (!moved && Math.abs(p.x - p0.x) < 0.3 && Math.abs(p.y - p0.y) < 0.3) return;   /* reiner Klick = nur auswählen */
        if (!moved) snap(); if (!m.altKey) { nx = near(nx, snapX); if (it.t === "img") ny = near(ny, [3]); }   /* Alt gedrückt = frei, ohne Einrasten */
        it.x = r1(Math.max(-t.bleed, Math.min(t.w + t.bleed - 3, nx))); it.y = r1(Math.max(it.t === "img" ? -t.bleed : 1, Math.min(t.h + t.bleed, ny))); moved = true; liveMove(i); };
      var up = function () { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); if (moved) paint(); };
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); });
  }
  /* beim Ziehen nur das bewegte Feld versetzen (kein Neuaufbau der Karte mit dem großen Hintergrundbild je Mausbewegung) */
  function liveMove(i) { var e = E(), t = e.t, it = t.pages[e.side].items[i], svg = C.el.querySelector("#bcCv svg"), b = t.bleed; if (!svg || !it) return;
    [].forEach.call(svg.querySelectorAll('[data-i="' + i + '"]'), function (n) { var g = boxOf(t, it);
      if (n.classList.contains("bc-box")) { n.setAttribute("x", g.x); n.setAttribute("y", g.y); var hd = svg.querySelector('[data-h="' + i + '"]'); if (hd) { hd.setAttribute("x", r1(it.x + b + it.w - 1.3)); hd.setAttribute("y", r1(it.y + b + it.h - 1.3)); } }
      else if (it.t === "img") { n.setAttribute("x", r1(it.x + b)); n.setAttribute("y", r1(it.y + b)); }
      else { var ax = r1(it.x + b + (it.align === "center" ? it.w / 2 : it.align === "right" ? it.w : 0)); n.setAttribute("x", ax); n.setAttribute("y", r1(it.y + b)); [].forEach.call(n.querySelectorAll("tspan"), function (ts) { ts.setAttribute("x", ax); }); } }); }
  function live() { var e = E(), cv = C.el.querySelector("#bcCv"); if (cv) { cv.innerHTML = cardSvg(e.t, e.side, null, { edit: true, sel: e.sel, cls: "bc-svg" }); var svg = cv.querySelector("svg"); if (svg) drag(svg); } }
  /* Tastatur im Editor (nicht während der Eingabe in ein Feld): Pfeile verschieben das gewählte Feld um 0,5 mm (Umschalt 2 mm), Entf entfernt es, Esc hebt die Auswahl auf */
  function onKey(ev) { if (!C || !C.el || !document.body.contains(C.el) || ST.view !== "edit") return; var e = E(), tg = ev.target; if (!e) return;
    if (tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable)) return;
    if ((ev.metaKey || ev.ctrlKey) && !ev.shiftKey && String(ev.key).toLowerCase() === "z") { ev.preventDefault(); undo(); return; }
    if (ev.metaKey || ev.ctrlKey || ev.altKey || e.sel == null) return;
    var it = e.t.pages[e.side].items[e.sel], k = ev.key, d = ev.shiftKey ? 2 : 0.5; if (!it) return;
    if (k === "Escape") { e.sel = null; paint(); return; }
    if (k === "Delete" || k === "Backspace") { ev.preventDefault(); snap(); e.t.pages[e.side].items.splice(e.sel, 1); e.sel = null; paint(); return; }
    var dx = k === "ArrowLeft" ? -d : k === "ArrowRight" ? d : 0, dy = k === "ArrowUp" ? -d : k === "ArrowDown" ? d : 0; if (!dx && !dy) return;
    ev.preventDefault(); snap("key" + e.sel); it.x = r1(it.x + dx); it.y = r1(it.y + dy); paint(); }
  function onClick(ev) {
    var b = ev.target.closest("[data-bc]"); if (!b || !C.el.contains(b)) return; var a = b.getAttribute("data-bc"), i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1);
    if (k === "back") { ST.view = "list"; ST.ed = null; ST.ord = null; ST.done = null; paint(); return; }
    if (k === "new") return newTpl();
    if (k === "blank") return blankTpl();
    /* Firmen-Team */
    if (k === "tab") { ST.tab = v; ST.siteEd = null; if (v === "orders") ST.orders = null; paint(); return; }
    if (k === "snew") { ST.siteEd = { country: "AT" }; paint(); var sf = C.el.querySelector('[data-sf="label"]'); if (sf) sf.focus(); return; }
    if (k === "sedit") { ST.siteEd = Object.assign({}, (ST.sites || []).filter(function (s) { return s.id === v; })[0] || {}); paint(); return; }
    if (k === "scancel") { ST.siteEd = null; paint(); return; }
    if (k === "ssave") { var sd = Object.assign({}, ST.siteEd || {}); [].forEach.call(C.el.querySelectorAll("[data-sf]"), function (x) { sd[x.getAttribute("data-sf")] = x.value.trim(); }); ST.siteEd = sd;
      b.disabled = true; teamPost("/print/api/account/bc/site", sd).then(function (j) { if (j && j.ok) { ST.siteEd = null; toast("Standort gespeichert ✓"); paint(); } else b.disabled = false; }); return; }
    if (k === "sdel") { if (confirm("Standort „" + siteName(v) + "“ löschen?")) teamPost("/print/api/account/bc/site-del", { id: v }, "Standort gelöscht"); return; }
    if (k === "invite") { var iv = {}; [].forEach.call(C.el.querySelectorAll("[data-if]"), function (x) { iv[x.getAttribute("data-if")] = x.value.trim(); });
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(iv.email || "")) { toast("Bitte eine gültige E-Mail-Adresse eingeben", true); return; } if (!iv.site) { toast("Bitte einen Standort zuordnen", true); return; }
      b.disabled = true; teamPost("/print/api/account/bc/invite", iv, "Einladung an " + iv.email + " gesendet ✓").then(function () { b.disabled = false; }); return; }
    if (k === "ires") { var i0 = (ST.invites || []).filter(function (x) { return x.id === v; })[0]; if (i0) teamPost("/print/api/account/bc/invite", { email: i0.email, role: i0.role, site: i0.site }, "Einladung erneut gesendet ✓"); return; }
    if (k === "idel") { teamPost("/print/api/account/bc/invite-del", { id: v }, "Einladung zurückgezogen"); return; }
    if (k === "mdel") { var p0 = (ST.team || []).filter(function (x) { return x.id === v; })[0]; if (p0 && confirm(v === ST.me ? "Das Firmen-Team wirklich verlassen? Du kannst dann nicht mehr über das Portal bestellen." : "„" + (p0.name || p0.email) + "“ aus dem Team nehmen? Das Konto der Person bleibt bestehen, sie kann aber nicht mehr über das Portal bestellen.")) teamPost("/print/api/account/bc/member-del", { id: v }, "Aus dem Team entfernt"); return; }
    /* Sammelbestellung */
    if (k === "bkadd") { if (bkAdd(null)) { bkDirty(); paint(); var nf = C.el.querySelector('[data-bkv^="' + bk().rows[bk().rows.length - 1].id + '|"], [data-bkl="' + bk().rows[bk().rows.length - 1].id + '"]'); if (nf) nf.focus(); } return; }
    if (k === "bkteam" || k === "bkall") { var ids = k === "bkall" ? (ST.team || []).map(function (x) { return x.id; }) : [].map.call(C.el.querySelectorAll("[data-bkm]:checked"), function (x) { return x.getAttribute("data-bkm"); });
      if (!ids.length) { toast("Bitte Personen anhaken", true); return; }
      ids.some(function (id) { var p = (ST.team || []).filter(function (x) { return x.id === id; })[0]; if (!p || bk().rows.some(function (r) { return r.from === id; })) return false; return !bkAdd(p); }); bkDirty(); paint(); return; }
    if (k === "bkopen") { var ro = bkGet(v); if (ro) { ro.open = !ro.open; paint(); } return; }
    if (k === "bkdel") { var B0 = bk(); B0.rows = B0.rows.filter(function (r) { return r.id !== v; }); bkDirty(); paint(); return; }
    if (k === "bkcalc") return bkCalc();
    if (k === "bkgo") return bkPop();
    if (k === "bkreset") { ST.bk = null; paint(); return; }
    if (k === "addback") { var eb = E(); if (eb.t.pages.length < 2) { eb.t.pages.push({ bg: "", items: [] }); eb.t.sel = Object.assign({}, eb.t.sel, { printtype: "44" }); eb.side = 1; eb.sel = null; eb.hist = []; paint(); toast("Rückseite angelegt – Hintergrund, Logo oder Felder hinzufügen"); } return; }
    if (k === "rmback") { var er = E(); if (er.t.pages.length > 1 && confirm("Rückseite samt Feldern entfernen? Die Karte wird dann einseitig gedruckt.")) { er.t.pages.length = 1; er.t.sel = Object.assign({}, er.t.sel, { printtype: "40" }); er.side = 0; er.sel = null; er.hist = []; paint(); } return; }
    if (k === "rmbg") { var eg = E(); eg.t.pages[eg.side].bg = ""; paint(); return; }
    if (k === "edit" || k === "order") { toast(k === "edit" ? "Vorlage wird geöffnet …" : "Karte wird vorbereitet …"); getTpl(v).then(function (t) { if (k === "edit") { ST.ed = { t: t, side: 0, sel: null }; ST.view = "edit"; paint(); }
        else { var vals = {}; fieldsOf(t).forEach(function (f) { vals[f.key] = ""; }); fontsReady(t).then(function () { ST.ord = { t: t, vals: vals, copies: 100, price: null }; ST.done = null; ST.view = "order"; paint(); quote(); }); } }).catch(function (e2) { toast(e2.message, true); }); return; }
    if (k === "del") { var t0 = ST.tpls.filter(function (x) { return x.id === v; })[0]; if (t0 && confirm("Vorlage „" + t0.name + "“ löschen?")) jfetch("/print/api/account/bc/tpl-del", { id: v }).then(function (j) { setFrom(j); paint(); }); return; }
    if (k === "fdel") { if (confirm("Schrift entfernen? Vorlagen mit dieser Schrift zeigen dann eine Ersatzschrift.")) jfetch("/print/api/account/bc/font-del", { id: v }).then(function (j) { setFrom(j); paint(); }); return; }
    if (k === "side") { E().side = +v; E().sel = null; paint(); return; }
    if (k === "add") return addField(v);
    if (k === "save") return save();
    if (k === "undo") return undo();
    if (k === "rm") { var e = E(); snap(); e.t.pages[e.side].items.splice(e.sel, 1); e.sel = null; paint(); return; }
    if (k === "bold" || k === "italic") { var it = E().t.pages[E().side].items[E().sel]; snap(); it[k] = !it[k]; paint(); return; }
    if (k === "align") { var it2 = E().t.pages[E().side].items[E().sel]; snap(); it2.align = v; paint(); return; }
    if (k === "buy") return buyPop();
    if (k === "again") { var o = ST.ord; Object.keys(o.vals).forEach(function (x) { o.vals[x] = ""; }); ST.done = null; paint(); var f0 = C.el.querySelector("[data-v]"); if (f0) f0.focus(); return; }
  }
  function onInput(ev) {
    var x = ev.target; if (!C.el.contains(x)) return;
    if (x.hasAttribute("data-bkv")) {   /* Sammelbestellung: Feld einer Person → Vorschau und Hinweis dieser Zeile neu */
      var kv = x.getAttribute("data-bkv"), rid = kv.split("|")[0], fk2 = kv.slice(rid.length + 1), rr = bkGet(rid), Bt = bk().t; if (!rr || !Bt) return; rr.vals[fk2] = x.value;
      [].forEach.call(C.el.querySelectorAll('[data-bkpv="' + rid + '"] .bc-cv'), function (cv, i) { var sv = cv.querySelector("svg"); if (sv) sv.outerHTML = cardSvg(Bt, i, rr.vals, { cls: "bc-svg", trim: true }); });
      var fn2 = C.el.querySelector('[data-bkfit="' + kv + '"]'); if (fn2) { var nt2 = fitNote(Bt, fk2, rr.vals); fn2.className = "bc-fit " + nt2.cls; fn2.textContent = nt2.txt; }
      if (fk2 === "name") { var hn = C.el.querySelector('[data-bkn="' + rid + '"]'); if (hn) hn.textContent = (bk().rows.indexOf(rr) + 1) + ". " + (bkName(rr) || "Neue Person"); } return; }
    if (x.hasAttribute("data-bkl")) { var rl = bkGet(x.getAttribute("data-bkl")); if (rl) { rl.label = x.value; var hl = C.el.querySelector('[data-bkn="' + rl.id + '"]'); if (hl) hl.textContent = (bk().rows.indexOf(rl) + 1) + ". " + (bkName(rl) || "Neue Person"); } return; }
    if (x.hasAttribute("data-v")) { ST.ord.vals[x.getAttribute("data-v")] = x.value; [].forEach.call(C.el.querySelectorAll(".bc-stage .bc-cv"), function (cv, i) { var sv = cv.querySelector("svg"); if (sv) sv.outerHTML = cardSvg(ST.ord.t, i, ST.ord.vals, { cls: "bc-svg", trim: true }); });
      var fk = x.getAttribute("data-v"), fn = C.el.querySelector('[data-fit="' + fk + '"]'); if (fn) { var nt = fitNote(ST.ord.t, fk, ST.ord.vals); fn.className = "bc-fit " + nt.cls; fn.textContent = nt.txt; } return; }
    if (x.hasAttribute("data-q") && ev.type === "change") { ST.ord.copies = +x.value; quote(); return; }
    var p = x.getAttribute("data-p"); if (!p || !ST.ed) return; var e = E();
    if (p === "tname") { e.t.name = x.value; return; }
    var it = e.t.pages[e.side].items[e.sel]; if (!it) return; snap("in" + p + e.sel);
    if (p === "size" || p === "x" || p === "y" || p === "w") { var n = parseFloat(String(x.value).replace(",", ".")); if (!isFinite(n)) return; it[p] = n; }
    else if (p === "iw") { var n2 = parseFloat(x.value); if (!(n2 > 0)) return; var k2 = n2 / it.w; it.w = n2; it.h = r1(it.h * k2); }
    else if (p === "font") { it.font = x.value; var fo = fontOf(it.font) || {}; if (!fo.bold) it.bold = false; if (!fo.italic) it.italic = false; if (ev.type === "change") { paint(); return; } }
    else it[p] = x.value;
    live();
  }
  function onChange(ev) {
    var x = ev.target; if (!C.el.contains(x)) return;
    if (x.id === "bcFont") { upFonts(x.files); return; }
    /* Sammelbestellung: Vorlage, Menge, Standort (Info) je Person */
    if (x.hasAttribute("data-bkt")) { var Bk = bk(), tv = x.value; if (!tv) { Bk.t = null; Bk.tid = ""; bkDirty(); paint(); return; }
      Bk.busy = "Vorlage wird geladen …"; paint();
      getTpl(tv).then(function (t) { return fontsReady(t).then(function () { Bk.busy = ""; Bk.t = t; Bk.tid = tv; Bk.rows.forEach(function (r) { r.vals = bkVals(t, r.vals, r.from ? { name: r.label, email: ((ST.team || []).filter(function (p) { return p.id === r.from; })[0] || {}).email } : null); }); bkDirty(); paint(); }); })
        .catch(function (e) { Bk.busy = ""; paint(); toast(e.message || "Vorlage nicht gefunden", true); }); return; }
    if (x.hasAttribute("data-bkq")) { var rq = bkGet(x.getAttribute("data-bkq")); if (rq) { rq.copies = +x.value || 100; bkDirty(); paint(); } return; }
    if (x.hasAttribute("data-bks")) { var rs0 = bkGet(x.getAttribute("data-bks")); if (rs0) rs0.site = x.value; return; }
    if (x.hasAttribute("data-bkm")) return;
    if (x.hasAttribute("data-ms") && x.value) { teamPost("/print/api/account/bc/member", { id: x.getAttribute("data-ms"), site: x.value }, "Standort zugeordnet ✓"); return; }   /* Firmen-Team: Standort / Rolle einer Person */
    if (x.hasAttribute("data-mr")) { teamPost("/print/api/account/bc/member", { id: x.getAttribute("data-mr"), role: x.value }, "Rolle geändert ✓"); return; }
    if (x.id === "bcBg" && x.files && x.files[0]) { var eb2 = E(), sd = eb2.side; toast("Design wird gelesen …");
      /* PDF mit zwei Seiten: auf der Rückseite Seite 2 nehmen, sonst Seite 1 */
      toImg(x.files[0], sd + 1, false).then(function (im) { return im || toImg(x.files[0], 1, false); }).then(function (im) { if (!im) throw new Error("Design konnte nicht gelesen werden"); eb2.t.pages[sd].bg = im.src; paint(); toast("Hintergrund übernommen"); }).catch(function (er2) { toast(er2.message || "Design konnte nicht gelesen werden", true); }); return; }
    if (x.id === "bcLogo" && x.files && x.files[0]) { var e = E(); toImg(x.files[0], 1, true).then(function (im) { var w = 25, h = r1(w * im.h / im.w); snap(); e.t.pages[e.side].items.push({ t: "img", src: im.src, x: e.t.w - w - 6, y: 6, w: w, h: h }); e.sel = e.t.pages[e.side].items.length - 1; paint(); }).catch(function (er) { toast(er.message, true); }); return; }
    onInput(ev);
  }
  function upFonts(files) { var l = Array.prototype.slice.call(files || []), i = 0;
    var nx = function () { if (i >= l.length) { paint(); return; } var f = l[i++]; toast("Schrift „" + f.name + "“ wird hochgeladen …");
      fetch("/print/api/account/bc/font", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(f.name), "X-Font-Name": encodeURIComponent(f.name.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/[-_]+/g, " ")) }, body: f })
        .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) toast(j.error || "Upload fehlgeschlagen", true); else { setFrom(j); toast("Schrift „" + f.name + "“ hinzugefügt ✓"); } nx(); }).catch(function () { toast("Keine Verbindung", true); nx(); }); };
    nx(); }
  /* Start ohne hochgeladenes Design (Simon 20.11.2026): weiße Karte, Logo und Felder direkt im Editor; Hintergrund und Rückseite lassen sich dort nachreichen */
  function blankTpl() { ST.busy = "Wird vorbereitet …"; paint();
    prodInfo(1).then(function (pi) { ST.busy = ""; ST.ed = { t: { id: "", name: "Visitenkarte " + (ST.tpls.length + 1), sel: pi.sel, w: pi.w, h: pi.h, bleed: pi.bleed, pages: [{ bg: "", items: [] }] }, side: 0, sel: null }; ST.view = "edit"; addField("name"); addField("role"); ST.ed.hist = []; paint();
      toast("Weiße Karte: Logo hinzufügen und Felder platzieren – ein Hintergrund-Design geht jederzeit rechts unter „Karte“"); }).catch(function (e) { ST.busy = ""; paint(); toast(e.message || "Konnte nicht gestartet werden", true); }); }
  function newTpl() {
    var fF = C.el.querySelector("#bcF"), fB = C.el.querySelector("#bcB"), front = fF && fF.files[0], back = fB && fB.files[0];
    if (!front) { toast("Bitte die Vorderseite (leeres Design) auswählen", true); return; }
    ST.busy = "Design wird gelesen …"; paint();
    toImg(front, 1).then(function (a) { return (back ? toImg(back, 1) : a.pages > 1 ? toImg(front, 2) : Promise.resolve(null)).then(function (bk) { return [a, bk]; }); })
      .then(function (ims) { var sides = ims[1] ? 2 : 1; return prodInfo(sides).then(function (pi) { ST.busy = ""; ST.ed = { t: { id: "", name: "Visitenkarte " + (ST.tpls.length + 1), sel: pi.sel, w: pi.w, h: pi.h, bleed: pi.bleed, pages: [{ bg: ims[0].src, items: [] }].concat(ims[1] ? [{ bg: ims[1].src, items: [] }] : []) }, side: 0, sel: null }; ST.view = "edit"; addField("name"); addField("role"); ST.ed.hist = []; paint(); toast("Felder verschieben, Schrift wählen, dann „Vorlage speichern“"); }); })
      .catch(function (e) { ST.busy = ""; paint(); toast(e.message || "Design konnte nicht gelesen werden", true); });
  }
  var bound = null, lastMe = null;
  window.PrintBCard = {
    mount: function (el, ctx) { C = Object.assign({}, ctx, { el: el });
      var mid = (ctx && ctx.me && ctx.me.id) || ""; if (mid !== lastMe) { lastMe = mid; ST = { view: "list", tpls: null, fonts: [], prod: null, info: null }; }   /* anderes Konto (Abmelden/Anmelden ohne Neuladen): Rolle und Daten neu laden */
      if (bound !== el) { if (!bound) document.addEventListener("keydown", onKey); bound = el; el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("change", onChange); }
      if (!ST.tpls) { paint(); load().then(paint); } else paint(); }
  };
})();
