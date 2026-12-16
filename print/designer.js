/* FS Creative Druckshop – Online-Designer (Fabric.js 5.3.0 von cdnjs, erst in Schritt 3 geladen).
   Arbeitsfläche in Druckgeometrie: 1 mm = 4 Einheiten; Dokument = Endformat + 2 × Beschnitt. Hilfslinien (Beschnitt, Endformat,
   Sicherheitsabstand, Falz) werden nur angezeigt, nie exportiert. Export: je Seite SVG (Texte mit den mitgelieferten Schriften,
   Bilder in voller Auflösung eingebettet) → Server erzeugt daraus das Druck-PDF (Vektor, Schriften eingebettet, CMYK, TrimBox).
   Funktionen: Vorlagen, Text, Bilder (Zuschnitt, dpi-Warnung), Formen, Linien, QR-Code (URL/vCard), Hintergrund, Ebenen,
   Ausrichten/Verteilen, Gruppieren, Duplizieren, Rückgängig/Wiederholen, Tastenkürzel, Kopieren/Einfügen, Markenfarben & Logo,
   Smart Guides mit Einrasten, mm-Lineale, Zoom/Pan (Pinch), Vorder-/Rückseite, Autosave, Entwurf per Link, Vorschau & Druckdaten-Check.
   Erweiterungen: Text (Unter-/Durchgestrichen, Kontur, Box mit Innenabstand/Radius, Bogentext als Buchstaben-Gruppe), Verläufe (linear/radial,
   als SVG-<linearGradient>/<radialGradient>), Linienart (gestrichelt/gepunktet), Bild-Zuschnitt interaktiv, Masken (clipPath), Bildfilter
   (in die Pixel gerechnet – keine SVG-Filter, die das PDF nicht kann), weitere Formen + Icon-Bibliothek (eigene Pfade), Raster, Seite kopieren/tauschen,
   Farbwahl mit zuletzt verwendeten/CMYK-sicheren Farben und Pipette. Rechtsklick-Menü (Handy: lange drücken) mit Stil kopieren/einfügen, auf Seite zentrieren/ausfüllen, Deckkraft, Alles entsperren. Alles exportiert als einfaches SVG (nur #id-Verweise und data:-Bilder). */
(function () {
  "use strict";
  var LIB = {
    fabric: { src: "https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.0/fabric.min.js", sri: "sha512-P6uimDKoj1nnPSo2sPmgbZy99pPq9nHXhLwddOnLi1DC+fEM83FEUcHPRPifbx1rlRkdMinViaWyDfG45G9BuA==" },
    qr: { src: "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js", sri: "sha512-ZDSPMa/JM1D+7kdg2x3BsruQ6T/JpJo3jWDWkCZsP+5yVyp1KfESqLI+7RqB5k24F7p2cV7i2YHh/890y6P6Sw==" },
  };
  var U = 4, PT = 0.3528, MAXPX = 16e6, MAXSIDE = 6000;
  var PROPS = ["role", "__bg", "locked", "qr", "label", "nat", "dark", "name", "selectable", "evented", "hasControls", "lockMovementX", "lockMovementY", "lockScalingX", "lockScalingY", "lockRotation", "hoverCursor", "strokeUniform", "boxBg", "curve", "grad", "mask", "fx", "osrc", "ico", "poly", "shp", "ratio", "wh", "spot"];
  // Sonderfarben für die Weiterverarbeitung: Name = Sonderfarbe im PDF (überdruckend, wird nicht gedruckt), Anzeigefarbe im Designer (Wunsch Simon 05.11.2026)
  var SPOTS = [["Thrucut", "Konturschnitt (durchschneiden)", "#ff00ff"], ["Kisscut", "Anschnitt auf Trägermaterial (Kiss-Cut)", "#ff8a00"], ["Creasing", "Rilllinie / Falz", "#00a651"], ["Perforation", "Perforation", "#00a3e0"], ["Drilling", "Bohrung", "#e60000"]];
  var spotOf = function (n) { return SPOTS.filter(function (x) { return x[0] === n; })[0]; };
  var SW = ["#000000", "#1d1d1f", "#6e6e73", "#d1d1d6", "#ffffff", "#0a84ff", "#003a75", "#5ac8fa", "#30d158", "#5c7f4f", "#ffe600", "#ffb703", "#ff6b35", "#ff375f", "#9d4eff", "#b08d57", "#f7f3ec", "#0a0a0f"];
  // druckfreundliche Prozessfarben (liegen im CMYK-Farbraum, keine Warnung)
  var CMYKS = ["#1a171b", "#575756", "#9d9d9c", "#e30613", "#e6007e", "#951b81", "#312783", "#009fe3", "#008d36", "#95c11f", "#ffed00", "#f39200", "#a2662f", "#f7f3ec"];
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var mmT = function (v) { return String(Math.round(v * 10) / 10).replace(".", ","); };   // Maße mit Komma und ohne Rechenreste (1,5 statt 1.5)
  /* Sonderform des Endformats: "round" (Kreis/Oval), "hex" (Sechseck) oder "" – gleiche Regeln wie shapeNow() in app.js. Die gewählte „Form“ entscheidet,
     erst ohne Form-Option das Format (Komplett-Check 23.11.2026: „Viereck mit abgerundeten Ecken“ wurde als Oval gezeichnet, „Rund Ø 85 mm“ als Rechteck) */
  function shapeOfSel(opts) {
    var lb = function (k) { return ((opts.labels || []).filter(function (l) { return l[0] === k; })[0] || [])[1] || ""; }, sel = opts.sel || {};
    var sh = String(sel.shape || "") + " " + lb("shape"), sz = String(sel.size || "") + " " + lb("size"), t = /\S/.test(sh) ? sh : sz;
    return /hexagon|sechseck/i.test(sh + " " + sz) ? "hex" : /(^|[^a-zäöü])(runde?[rsn]?|round|circle|kreis|ovale?[rsn]?)(?![a-zäöü])/i.test(t) && !/eck|corner|abgerund|gerundet|rounded|doppel|double|unterseite|bottom|herz|heart/i.test(t) ? "round" : "";
  }
  /* Umriss des Endformats als Pfad, d = Abstand nach innen (0 = Schnittlinie, Sicherheitsabstand = innen); Sechseck wie in der Druckvorschau (Spitzen an der längeren Seite) */
  function trimPath(ctx, T, d) {
    d = d || 0;
    if (D.shape === "round") { ctx.moveTo(T.x + T.w - d, T.y + T.h / 2); ctx.ellipse(T.x + T.w / 2, T.y + T.h / 2, Math.max(1, T.w / 2 - d), Math.max(1, T.h / 2 - d), 0, 0, Math.PI * 2); return; }
    if (D.shape === "hex") { var k = 1.1547 * d, land = T.w >= T.h, x0 = T.x + (land ? k : d), x1 = T.x + T.w - (land ? k : d), y0 = T.y + (land ? d : k), y1 = T.y + T.h - (land ? d : k), q = (land ? x1 - x0 : y1 - y0) / 4;
      var P = land ? [[x0, (y0 + y1) / 2], [x0 + q, y0], [x1 - q, y0], [x1, (y0 + y1) / 2], [x1 - q, y1], [x0 + q, y1]] : [[(x0 + x1) / 2, y0], [x1, y0 + q], [x1, y1 - q], [(x0 + x1) / 2, y1], [x0, y1 - q], [x0, y0 + q]];
      P.forEach(function (pt, i) { if (i) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]); }); ctx.closePath(); return; }
    ctx.rect(T.x + d, T.y + d, T.w - 2 * d, T.h - 2 * d);
  }
  var r1 = function (n) { return Math.round(n * 10) / 10; };
  var isTouch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  var toast = function (m, bad) { if (window.PrintShop) window.PrintShop.toast(m, bad); };
  function loadScript(l) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = l.src; if (l.sri) { s.integrity = l.sri; s.crossOrigin = "anonymous"; } s.referrerPolicy = "no-referrer"; s.onload = res; s.onerror = function () { rej(new Error("Bibliothek konnte nicht geladen werden")); }; document.head.appendChild(s); }); }
  var libsP = null;
  function libs() {
    if (!libsP) libsP = Promise.all([window.fabric ? 1 : loadScript(LIB.fabric), window.qrcode ? 1 : loadScript(LIB.qr), window.PrintTemplates ? 1 : loadScript({ src: "/print/templates.js?v=" + (window.PRINT_V || "4") })]).catch(function (e) { libsP = null; throw e; });
    return libsP;
  }
  // ── Schriften (mitgeliefert, /print/fonts) ──
  var FONTS = [], fontCss = false;
  function fontFaces(list) {
    FONTS = list || []; if (fontCss) return; fontCss = true;
    var css = FONTS.map(function (f) { var a = [[400, "normal", ""]]; if (f.bold) a.push([700, "normal", ""]); if (f.italic) a.push([400, "italic", "i"]);
      return a.map(function (x) { return '@font-face{font-family:"' + f.family + '";src:url(/print/fonts/' + f.file + "-" + x[0] + x[2] + '.woff) format("woff");font-weight:' + x[0] + ";font-style:" + x[1] + ";font-display:block}"; }).join(""); }).join("");
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  }
  function fontInfo(fam) { return FONTS.filter(function (f) { return f.family === fam; })[0]; }
  function loadFont(fam, bold, italic) {
    if (!document.fonts || !fontInfo(fam)) return Promise.resolve();
    var p = document.fonts.load((italic ? "italic " : "") + (bold ? "700 " : "400 ") + "24px \"" + fam + "\"");
    return Promise.race([p.catch(function () {}), new Promise(function (r) { setTimeout(r, 4000); })]).then(function () { try { fabric.util.clearFabricFontCache(fam); } catch (e) {} });   // Schrift lädt nicht → Ersatzschrift, Vorlage trotzdem anwenden
  }
  function loadFontsOf(objs) {
    var seen = {}, ps = [];
    (function walk(list) { (list || []).forEach(function (o) { if (!o) return; if (o.objects) walk(o.objects); if (/text/i.test(o.type || "") || o.t === "text") { var fam = o.fontFamily || o.font, b = o.fontWeight === "bold" || o.bold, it = o.fontStyle === "italic" || o.italic, k = fam + b + it; if (fam && !seen[k]) { seen[k] = 1; ps.push(loadFont(fam, b, it)); } } }); })(objs);
    return Promise.all(ps);
  }
  /* ── Vektor-Logos (Simon 20.11.2026: „bau die drei Sachen“ – SVG und PDF fehlten, Profis haben ihr Logo meist so) ──
     SVG und PDF (Seite 1) werden im Browser in hoher Auflösung mit transparentem Hintergrund übernommen: längste Seite VEC_SIDE px
     (ein 10 cm breites Logo hat damit über 1000 dpi). Bewusst kein Import als Pfade – Filter, Masken und Schriften in fremden
     SVGs sähen im Druck sonst anders aus als in der Vorschau. */
  var IMG_ACC = "image/png,image/jpeg,image/svg+xml,application/pdf,.png,.jpg,.jpeg,.svg,.pdf", VEC_SIDE = 4096;
  var isSvg = function (f) { return f.type === "image/svg+xml" || /\.svg$/i.test(f.name || ""); }, isPdf = function (f) { return f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""); };
  function vecSize(w, h) { var k = Math.min(VEC_SIDE / Math.max(w, h), Math.sqrt(MAXPX / (w * h))); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }
  function readSvg(file) {
    return file.text().then(function (txt) {
      var tag = /<svg\b[^>]*>/i.exec(txt); if (!tag) throw new Error("SVG konnte nicht gelesen werden");
      var vb = /\bviewBox\s*=\s*["']\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/.exec(tag[0]), num = function (k) { var m = new RegExp("\\s" + k + "\\s*=\\s*[\"']\\s*([\\d.]+)(px)?\\s*[\"']").exec(tag[0]);   /* \s davor: nicht „stroke-width“ erwischen */ return m ? +m[1] : 0; };
      var w = num("width") || (vb ? +vb[1] : 0), h = num("height") || (vb ? +vb[2] : 0);
      /* ohne feste Breite/Höhe zeichnen manche Browser nichts – Maße aus der viewBox ergänzen */
      if (w > 0 && h > 0 && !(num("width") && num("height"))) txt = txt.replace(tag[0], tag[0].replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, "").replace(/<svg\b/i, '<svg width="' + w + '" height="' + h + '"'));
      return new Promise(function (res, rej) { var url = URL.createObjectURL(new Blob([txt], { type: "image/svg+xml" })), img = new Image();
        img.onload = function () { var iw = w || img.naturalWidth, ih = h || img.naturalHeight; if (!(iw > 0 && ih > 0)) { URL.revokeObjectURL(url); return rej(new Error("SVG ohne Größenangabe – bitte mit Breite/Höhe oder viewBox speichern")); }
          var z = vecSize(iw, ih), cv = document.createElement("canvas"); cv.width = z.w; cv.height = z.h; var cx = cv.getContext("2d"); cx.imageSmoothingQuality = "high";
          try { cx.drawImage(img, 0, 0, z.w, z.h); URL.revokeObjectURL(url); res({ src: cv.toDataURL("image/png"), w: z.w, h: z.h, scaled: false, vec: "SVG" }); } catch (e) { URL.revokeObjectURL(url); rej(new Error("SVG enthält Inhalte, die nicht übernommen werden können – bitte als PDF oder PNG speichern")); } };
        img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("SVG konnte nicht gelesen werden")); }; img.src = url; });
    });
  }
  var pdfP = null;
  function pdfLib() { if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib); if (!pdfP) pdfP = new Promise(function (res, rej) { var sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      sc.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; res(window.pdfjsLib); }; sc.onerror = function () { pdfP = null; rej(new Error("PDF-Leser konnte nicht geladen werden")); }; document.head.appendChild(sc); }); return pdfP; }
  function readPdf(file) {
    return file.arrayBuffer().then(function (ab) { return pdfLib().then(function (L) { return L.getDocument({ data: ab }).promise; }); }).then(function (doc) {
      return doc.getPage(1).then(function (pg) { var v0 = pg.getViewport({ scale: 1 }), z = vecSize(v0.width, v0.height), vp = pg.getViewport({ scale: z.w / v0.width }), cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: "rgba(0,0,0,0)" }).promise.then(function () { var n = doc.numPages; try { doc.destroy(); } catch (e) {} return { src: cv.toDataURL("image/png"), w: cv.width, h: cv.height, scaled: false, vec: "PDF", pages: n }; }); });
    }, function (e) { throw new Error(/password/i.test(String(e && e.message)) ? "PDF ist passwortgeschützt" : (e && /PDF-Leser/.test(e.message) ? e.message : "PDF konnte nicht gelesen werden")); });
  }
  // ── Bilder: große Bilder verkleinern (max. 16 MP), JPEG neu kodieren (Ausrichtung/EXIF) ──
  function readImage(file) {
    if (file.size > 40 * 1024 * 1024) return Promise.reject(new Error("Datei ist größer als 40 MB"));
    if (isSvg(file)) return readSvg(file); if (isPdf(file)) return readPdf(file);
    return new Promise(function (res, rej) {
      if (!/^image\/(png|jpeg)$/.test(file.type)) return rej(new Error("Bitte JPG, PNG, SVG oder PDF verwenden"));
      if (file.size > 40 * 1024 * 1024) return rej(new Error("Bild ist größer als 40 MB"));
      var fr = new FileReader(); fr.onerror = function () { rej(new Error("Bild konnte nicht gelesen werden")); };
      fr.onload = function () { var img = new Image(); img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, f = Math.min(1, MAXSIDE / Math.max(w, h), Math.sqrt(MAXPX / (w * h)));
        if (f >= 1 && file.type === "image/png") return res({ src: fr.result, w: w, h: h, scaled: false });
        var cw = Math.round(w * f), ch = Math.round(h * f), cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
        var cx = cv.getContext("2d"); cx.imageSmoothingQuality = "high"; cx.drawImage(img, 0, 0, cw, ch);
        res({ src: file.type === "image/png" ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", 0.95), w: cw, h: ch, scaled: f < 1 });
      }; img.onerror = function () { rej(new Error("Bildformat wird nicht unterstützt")); }; img.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }
  function pickFile(accept) { return new Promise(function (res) { var i = document.createElement("input"); i.type = "file"; i.accept = accept || IMG_ACC; i.onchange = function () { res(i.files && i.files[0]); }; i.click(); }); }
  // ── Farben ──
  function hexOf(c) { if (!c || typeof c !== "string") return "#000000"; if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase(); if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + c.slice(1).split("").map(function (x) { return x + x; }).join("").toLowerCase(); var m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); return m ? "#" + [1, 2, 3].map(function (i) { return ("0" + (+m[i]).toString(16)).slice(-2); }).join("") : "#000000"; }
  function vivid(c) { // sehr gesättigte Bildschirmfarbe → im CMYK-Druck matter
    var h = hexOf(c); if (CMYKS.indexOf(h) > -1) return false; var r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0, hue = 0;
    if (mx !== mn) { if (mx === r) hue = 60 * (((g - b) / (mx - mn)) % 6); else if (mx === g) hue = 60 * ((b - r) / (mx - mn) + 2); else hue = 60 * ((r - g) / (mx - mn) + 4); }
    if (hue < 0) hue += 360;
    return s > 0.72 && mx > 0.78 && !(hue >= 42 && hue <= 68);
  }
  var BRANDK = "fsc-print-brand", RECK = "fsc-print-recent";
  function recent(c) { var l = []; try { l = JSON.parse(localStorage.getItem(RECK) || "[]") || []; } catch (e) {} if (c && typeof c === "string") { c = hexOf(c); l = [c].concat(l.filter(function (x) { return x !== c; })).slice(0, 10); try { localStorage.setItem(RECK, JSON.stringify(l)); } catch (e) {} } return l; }
  function brand(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(BRANDK) || "null") || { colors: [], logo: null }; localStorage.setItem(BRANDK, JSON.stringify(v)); return v; } catch (e) { if (v !== undefined) toast("Speichern im Browser nicht möglich (Speicher voll?)", true); return { colors: [], logo: null }; } }

  var D = null;
  var ICON = {
    prod: '<path d="M8 3l-5 3 2 5 2-1v11h10V10l2 1 2-5-5-3c-.5 1.7-2.1 3-4 3S8.5 4.7 8 3z"/>',
    tpl: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/>',
    text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', spot: '<circle cx="6" cy="7" r="2.6"/><circle cx="6" cy="17" r="2.6"/><path d="M8.3 8.4 20 18M8.3 15.6 20 6" stroke-dasharray="2.5 2"/>', img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m21 16-5-5-9 9"/>',
    shape: '<rect x="3" y="11" width="9" height="9" rx="1"/><circle cx="16.5" cy="7.5" r="4.5"/>', qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2"/>',
    bg: '<path d="M4 20 20 4M4 13 13 4M11 20l9-9"/><rect x="3" y="3" width="18" height="18" rx="2"/>', layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    brand: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
    check: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>', dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    al: '<path d="M4 3v18M8 7h10v4H8zM8 14h6v4H8z"/>', ac: '<path d="M12 3v18M6 7h12v4H6zM8 14h8v4H8z"/>', ar: '<path d="M20 3v18M6 7h10v4H6zM10 14h6v4h-6z"/>',
    at: '<path d="M3 4h18M7 8h4v10H7zM14 8h4v6h-4z"/>', am: '<path d="M3 12h18M7 6h4v12H7zM14 8h4v8h-4z"/>', ab: '<path d="M3 20h18M7 6h4v10H7zM14 10h4v6h-4z"/>',
    dh: '<path d="M4 4v16M20 4v16M9 8h2v8H9zM13 8h2v8h-2z"/>', dv: '<path d="M4 4h16M4 20h16M8 9h8v2H8zM8 13h8v2H8z"/>', grp: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M3 15v6h6M21 9V3h-6" stroke-dasharray="2 2"/>',
    tl: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>', tc: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>', tr: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>', tj: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7M8 21v-7h8v7"/>',
    magnet: '<path d="M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3zM6 7h4M14 7h4"/>', grid: '<path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18"/>', zsel: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M8 8h6v6H8z"/>',
    rr: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', rl: '<path d="M4 11a8 8 0 1 1 2.3 5.7"/><path d="M4 4v7h7"/>', fx: '<path d="M12 4v16M4 7v10l5-5zM20 7v10l-5-5z"/>', fy: '<path d="M4 12h16M7 4h10l-5 5zM7 20h10l-5-5z"/>',
    crop: '<path d="M6 2v16h16M2 6h16v16"/>', pip: '<path d="m14.5 4.5 5 5M17 7l-9.5 9.5L4 20l3.5-3.5M12 7l5 5"/>', ul: '<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>', st: '<path d="M4 12h16M16 7c-.8-1.5-2.3-2.5-4-2.5-2.5 0-4 1.3-4 3 0 1.4.8 2.4 2.2 3.2M8.3 16.8c.8 1.4 2.2 2.2 3.9 2.2 2.5 0 4.3-1.4 4.3-3.5 0-.6-.1-1.1-.4-1.5"/>',
  };
  // Formen (Vorschau-Symbole) und Pfade der Vektorformen (Einheitsfeld 100)
  var SHAPES = [["rect", "Rechteck", '<rect x="3" y="6" width="18" height="12"/>'], ["round", "Abgerundetes Rechteck", '<rect x="3" y="6" width="18" height="12" rx="4"/>'], ["circle", "Kreis", '<circle cx="12" cy="12" r="8"/>'], ["ellipse", "Ellipse", '<ellipse cx="12" cy="12" rx="9.5" ry="6"/>'],
    ["tri", "Dreieck", '<path d="M12 4 21 20H3z"/>'], ["poly", "Polygon", '<path d="m12 3 8.6 6.2-3.3 10.1H6.7L3.4 9.2z"/>'], ["star", "Stern", '<path d="m12 3 2.6 6 6.4.6-4.8 4.3 1.4 6.3L12 17l-5.6 3.2 1.4-6.3L3 9.6l6.4-.6z"/>'], ["arrow", "Pfeil", '<path d="M3 9h10V5l8 7-8 7v-4H3z"/>'],
    ["heart", "Herz", '<path d="M12 20C5 15 3 12 3 8.5a4.5 4.5 0 0 1 9-2.3 4.5 4.5 0 0 1 9 2.3C21 12 19 15 12 20z"/>'], ["bubble", "Sprechblase", '<path d="M4 5h16v11h-9l-5 4v-4H4z"/>'], ["line", "Linie", '<path d="M3 12h18"/>'], ["aline", "Linie mit Pfeilspitze", '<path d="M3 12h18M15 6l6 6-6 6"/>'],
    ["dline", "Gestrichelte Linie", '<path d="M3 12h18" stroke-dasharray="3 3"/>'], ["frame", "Rahmen", '<rect x="3" y="3" width="18" height="18"/><rect x="6.5" y="6.5" width="11" height="11"/>']];
  var SHP = { arrow: "M0 35H60V10L100 50 60 90V65H0z", heart: "M50 90C20 68 4 52 4 32C4 18 15 8 28 8C38 8 45 14 50 22C55 14 62 8 72 8C85 8 96 18 96 32C96 52 80 68 50 90z", bubble: "M12 8H88Q96 8 96 16V60Q96 68 88 68H42L22 88V68H12Q4 68 4 60V16Q4 8 12 8z" };
  function starD(cx, cy, R, r) { var d = ""; for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, q = i % 2 ? r : R; d += (i ? "L" : "M") + r1(cx + q * Math.cos(a)) + " " + r1(cy + q * Math.sin(a)); } return d + "z"; }
  // Icon-Bibliothek: eigene, einfache Strichzeichnungen im 24er-Raster (keine Marken-Logos); [Schlüssel, Name, Pfad, gefüllt]
  var C = function (x, y, r) { return "M" + (x - r) + " " + y + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + -2 * r + " 0z"; };
  var ICONS = [["tel", "Telefon", "M5 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L14 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"], ["mob", "Handy", "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2"],
    ["mail", "E-Mail", "M3 5h18v14H3zM3 6l9 7 9-7"], ["web", "Web", C(12, 12, 9) + "M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"],
    ["pin", "Standort", "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" + C(12, 9.5, 2.5)], ["clock", "Uhr", C(12, 12, 9) + "M12 7v5l3 2"], ["cal", "Kalender", "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"],
    ["cam", "Kamera", "M3 8a2 2 0 0 1 2-2h3l2-2h4l2 2h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" + C(12, 13, 4)], ["chat", "Chat", "M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zM8 12h.5M12 12h.5M16 12h.5"],
    ["like", "Gefällt mir", "M7 10v11H3V10zM7 10l4-7a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2.3l-1.3 7A2 2 0 0 1 17.7 21H7"], ["share", "Teilen", C(18, 6, 3) + C(6, 12, 3) + C(18, 18, 3) + "M8.6 10.5l6.8-3M8.6 13.5l6.8 3"],
    ["star", "Stern", starD(12, 12.5, 10, 4.2), 1], ["rate", "Stern-Bewertung", [0, 1, 2, 3, 4].map(function (i) { return starD(6 + i * 13, 6, 6, 2.6); }).join(""), 1], ["ok", "Haken", "M4 12.5l5 5L20 6.5"], ["okc", "Haken im Kreis", C(12, 12, 9) + "M8 12.5l3 3 5-6"],
    ["x", "Kreuz", "M6 6l12 12M18 6 6 18"], ["ar", "Pfeil rechts", "M4 12h16M14 6l6 6-6 6"], ["al", "Pfeil links", "M20 12H4M10 6l-6 6 6 6"], ["au", "Pfeil hoch", "M12 20V4M6 10l6-6 6 6"], ["ad", "Pfeil runter", "M12 4v16M6 14l6 6 6-6"],
    ["heart", "Herz", "M12 21C5 15.5 2 12.3 2 8.5A4.5 4.5 0 0 1 6.5 4C9 4 10.8 5.4 12 7.2 13.2 5.4 15 4 17.5 4A4.5 4.5 0 0 1 22 8.5C22 12.3 19 15.5 12 21z", 1], ["note", "Musiknote", "M9 18V5l11-2v13" + C(6, 18, 3) + C(17, 16, 3)],
    ["food", "Besteck", "M6 3v7a2 2 0 0 0 4 0V3M8 3v18M17 21V3c-2 1.5-3 4.5-3 8h3"], ["cup", "Kaffee", "M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3c-1 1 1 2 0 3.5M12 3c-1 1 1 2 0 3.5"],
    ["home", "Haus", "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5"], ["car", "Auto", "M3 16v-4l2.5-5h13L21 12v4zM3 12h18M4 16v3h3v-3M17 16v3h3v-3" + C(7, 14, 1) + C(17, 14, 1)], ["eur", "Euro", "M18 6.5A7 7 0 1 0 18 17.5M4 10h10M4 14h9"],
    ["pct", "Prozent", "M19 5 5 19" + C(7, 7, 2) + C(17, 17, 2)], ["info", "Info", C(12, 12, 9) + "M12 11v6M12 7.5v.5"], ["warn", "Achtung", "M12 3 2 20h20zM12 9v5M12 17v.5"], ["help", "Frage", C(12, 12, 9) + "M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.5"],
    ["cart", "Warenkorb", "M3 4h2l2.5 11h11L21 7H6.2" + C(10, 19.5, 1.5) + C(17, 19.5, 1.5)], ["gift", "Geschenk", "M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C10 4 6.5 4 7 6.5S12 8 12 8zM12 8c2-4 5.5-4 5-1.5S12 8 12 8z"],
    ["user", "Person", C(12, 7, 4) + "M4 21a8 8 0 0 1 16 0"], ["users", "Personen", C(9, 7.5, 3.5) + "M2 20a7 7 0 0 1 14 0M16 4.5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 4 6"], ["key", "Schlüssel", C(8, 14, 4) + "M11 11.5 20 3M17 6l2 2M14.5 8.5 16 10"],
    ["bolt", "Blitz", "M13 2 4 14h7l-1 8 9-12h-7z", 1], ["sun", "Sonne", C(12, 12, 4) + "M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"], ["snow", "Schneeflocke", "M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"],
    ["leaf", "Blatt", "M5 19C5 10 10 4 20 4c0 10-6 15-15 15zM5 19l8-8"], ["wifi", "WLAN", "M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.5"], ["park", "Parken", "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 17V7h4a3 3 0 0 1 0 6H9"],
    ["find", "Lupe", C(10.5, 10.5, 7.5) + "M16 16l5 5"], ["bell", "Glocke", "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"], ["bike", "Fahrrad", C(5.5, 16.5, 3.5) + C(18.5, 16.5, 3.5) + "M5.5 16.5 9 9h6l3.5 7.5M12 16.5 9 9M8 6h3M15 9l-1-3h2.5"],
    ["truck", "Lieferung", "M2 6h12v11H2zM14 10h4l4 4v3h-8" + C(6, 18, 2) + C(18, 18, 2)], ["tag", "Preis", "M3 3h8l10 10-8 8L3 11z" + C(7.5, 7.5, 1.2)], ["cut", "Schere", C(6, 7, 3) + C(6, 17, 3) + "M8.5 8.5 20 19M8.5 15.5 20 5"]];
  var svgI = function (k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[k] || "") + "</svg>"; };
  var svgP = function (inner, solid) { return '<svg viewBox="0 0 24 24" fill="' + (solid ? "currentColor" : "none") + '" stroke="' + (solid ? "none" : "currentColor") + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>"; };
  var TOOLS = [["prod", "Produkt"], ["tpl", "Vorlagen"], ["text", "Text"], ["img", "Bilder"], ["shape", "Formen"], ["spot", "Schnitt &amp; Falz"], ["qr", "QR-Code"], ["bg", "Hinter&shy;grund"], ["layers", "Ebenen"], ["brand", "Marke"], ["check", "Prüfen"]];

  // Text-Box (Hintergrund mit Innenabstand/Radius) direkt im Textbox-Objekt: bleibt editierbar; im SVG ein einfaches <rect rx> vor dem Text
  function rrect(x, l, t, w, h, r) { x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
  function patchFabric() {
    var TP = fabric.Textbox.prototype; if (TP.__fsc) return; TP.__fsc = 1;
    // fabric 5.3.0 setzt textBaseline = "alphabetical" (ungültig) → Browser-Warnung bei jedem Zeichen; korrekt ist "alphabetic"
    fabric.Text.prototype._setTextStyles = function (ctx, charStyle, forMeasuring) {
      ctx.textBaseline = "alphabetic";
      if (this.path) switch (this.pathAlign) { case "center": ctx.textBaseline = "middle"; break; case "ascender": ctx.textBaseline = "top"; break; case "descender": ctx.textBaseline = "bottom"; break; }
      ctx.font = this._getFontDeclaration(charStyle, forMeasuring);
    };
    var rb = TP._renderBackground, sb = TP._setSVGBg, sc = TP.shouldCache, f3 = function (n) { return Math.round(n * 1000) / 1000; };
    var dim = function (o) { var b = o.boxBg, p = Math.max(0, +b.p || 0), w = o.width + 2 * p, h = o.height + 2 * p; return { p: p, w: w, h: h, r: Math.max(0, Math.min(+b.r || 0, w / 2, h / 2)) }; };
    TP._renderBackground = function (ctx) { if (!this.boxBg) return rb.call(this, ctx); var d = dim(this); ctx.fillStyle = hexOf(this.boxBg.c); ctx.beginPath(); rrect(ctx, -d.w / 2, -d.h / 2, d.w, d.h, d.r); ctx.fill(); };
    TP._setSVGBg = function (out) { if (!this.boxBg) return sb.call(this, out); var d = dim(this); out.push('\t\t<rect fill="' + hexOf(this.boxBg.c) + '" x="' + f3(-d.w / 2) + '" y="' + f3(-d.h / 2) + '" width="' + f3(d.w) + '" height="' + f3(d.h) + '" rx="' + f3(d.r) + '" ry="' + f3(d.r) + '"></rect>\n'); };
    TP.shouldCache = function () { if (this.boxBg) { this.ownCaching = false; return false; } return sc.call(this); };   // Box ragt über den Cache hinaus
  }

  // Falzlinien in Arbeitsflächen-Einheiten (Seite 1 = außen, Seite 2 = innen → gespiegelt); ohne Server-Geometrie gleich breite Felder
  function foldXs() {
    var T = D.trim; if (D.fold) return D.fold.x.map(function (x) { return T.x + ((D.cur % 2) ? D.mm.w - x : x) * U; });
    var a = []; if (D.panels > 1) for (var i = 1; i < D.panels; i++) a.push(T.x + T.w * i / D.panels); return a;
  }
  function foldYs() { return D.fold ? D.fold.y.map(function (y) { return D.trim.y + y * U; }) : []; }
  /* Felder des offenen Bogens je Seite (zeilenweise von links oben, Innenseite gespiegelt wie die Falzlinien), in mm ab Endformat: Bezeichnung (Titel, Rückseite,
     Innen …), Seitenzahl wie im Infoblatt und Drehung (r = 180 → auf dem Kopf anlegen) kommen vom Server (folds.cells). Simon 20.11.2026: „zu erkennen geben, was Vorderseite ist, was innen“ */
  function foldCells(page) {
    if (!D.fold) return [];
    var inner = (page == null ? D.cur : page) % 2, W = D.mm.w, H = D.mm.h, xs = [0].concat((D.fold.x || []).map(function (x) { return inner ? W - x : x; }).sort(function (a, b) { return a - b; })).concat([W]), ys = [0].concat((D.fold.y || []).slice().sort(function (a, b) { return a - b; })).concat([H]);
    var info = D.fold.cells ? (inner ? D.fold.cells["in"] : D.fold.cells.out) : null, txt = inner ? D.fold["in"] : D.fold.out, out = [], i = 0, r, c;
    for (r = 0; r < ys.length - 1; r++) for (c = 0; c < xs.length - 1; c++, i++) { var ci = (info && info[i]) || {}; out.push({ x0: xs[c], x1: xs[c + 1], y0: ys[r], y1: ys[r + 1], t: ci.t || String((txt && txt[i]) || "").replace(/\s*·.*$/, ""), p: ci.p || 0, r: ci.r || 0 }); }
    return out;
  }
  // ── Öffnen ──
  // Ausführung: Weißdruck (Slug oder Name, z. B. „50_200“ = 5/0 mit Weiß), transparentes Material, nötige Sonderfarben-Linien
  function inkOf(o) {
    var p = o.product || {}, sel = o.sel || {}, low = function (k) { return String(sel[k] == null ? "" : sel[k]).toLowerCase(); };
    var nm = function (sl) { var pr = (p.props || []).filter(function (x) { return x.slug === sl; })[0], op = pr && pr.options.filter(function (x) { return String(x.slug) === String(sel[sl]); })[0]; return op ? String(op.name || "") : ""; };
    var vals = Object.keys(sel).map(low).join(" "), blk = /^(yes|ja|true)$/.test(low("block-out-foil")), none = /^(|none|no|nee|geen|ohne|without|clean_cut|no_.*|__none|0)$/, need = [];
    Object.keys(sel).forEach(function (k) { var x = low(k); if (none.test(x)) return;
      if (/kiss_?cut/.test(x)) need.push("Kisscut"); else if (/die_?cut|thru_?cut/.test(x) || (/^custom_shape/.test(k) && /shape|complex|simple|contour/.test(x)) || k === "die_cut") need.push("Thrucut");
      if (/^(variable_creasing_line|creasing_lines?)$/.test(k)) need.push("Creasing"); if (/^perforation/.test(k)) need.push("Perforation"); if (/drill/.test(k) && !/corner/.test(x)) need.push("Drilling"); });
    return { white: !o.textile && (/white/.test(low("printtype")) || /wei(ß|ss)|white/i.test(nm("printtype"))), clear: /transparent|clear|klar/.test(vals) && !/opal/.test(vals) && !blk,
      need: need.filter(function (x, i, a) { return a.indexOf(x) === i; }) };
  }
  function spotCount(n) { return D.c.getObjects().filter(function (o) { return o.spot === n && o.visible; }).length; }
  function addSpot(n) {
    var sp = spotOf(n); if (!sp) return; var T = D.trim, o, base = { fill: "", stroke: sp[2], strokeWidth: 2, strokeUniform: true, spot: n };   // Anzeige 0,5 mm, im PDF Haarlinie (spotSVGs)
    if (n === "Creasing" || n === "Perforation") o = new fabric.Line([0, T.y + T.h / 2, D.W, T.y + T.h / 2], Object.assign({ strokeDashArray: n === "Perforation" ? [6, 4] : null }, base));   // von Rand zu Rand inkl. Beschnitt
    else if (n === "Drilling") o = new fabric.Circle(Object.assign({ radius: 2.5 * U, left: T.x + 10 * U, top: T.y + 10 * U }, base));   // Ø 5 mm, in Originalgröße
    else o = new fabric.Rect(Object.assign({ left: T.x + 2 * U, top: T.y + 2 * U, width: T.w - 4 * U, height: T.h - 4 * U, rx: 3 * U, ry: 3 * U }, base));
    addObj(o, true); changed(); renderPanel();
  }
  // Falz-/Perforationslinien millimetergenau (Simon 16.11.2026): waagrecht/senkrecht, Lage = Linienmitte ab Schnittkante, mehrere auf einmal
  function isLineSpot(o) { return o && o.type === "line" && (o.spot === "Creasing" || o.spot === "Perforation"); }
  function lineVert(o) { var b = o.getBoundingRect(true, true); return b.height > b.width; }
  function mkLine(n, vert, mm) { var sp = spotOf(n), T = D.trim, p = vert ? T.x + mm * U : T.y + mm * U;
    return new fabric.Line(vert ? [p, 0, p, D.H] : [0, p, D.W, p], { fill: "", stroke: sp[2], strokeWidth: 2, strokeUniform: true, spot: n, strokeDashArray: n === "Perforation" ? [6, 4] : null }); }
  function linePos(o) { var c = o.getCenterPoint(); return lineVert(o) ? (c.x - D.trim.x) / U : (c.y - D.trim.y) / U; }
  function setLinePos(o, mm) { var c = o.getCenterPoint(); if (lineVert(o)) o.setPositionByOrigin(new fabric.Point(D.trim.x + mm * U, c.y), "center", "center"); else o.setPositionByOrigin(new fabric.Point(c.x, D.trim.y + mm * U), "center", "center"); o.setCoords(); }
  function lineSec(o) { var v = lineVert(o);
    return '<div class="pd-sec"><h4>' + esc(spotOf(o.spot)[1]) + '</h4><div class="ps-seg pd-seg" role="group" aria-label="Richtung"><button type="button" data-a="lndir:h" aria-pressed="' + !v + '">Waagrecht</button><button type="button" data-a="lndir:v" aria-pressed="' + v + '">Senkrecht</button></div>' +
      '<div class="pd-row">' + num("lpos", r1(linePos(o)), v ? "Ab linker Schnittkante (mm)" : "Ab oberer Schnittkante (mm)", 0.5) + "</div>" +
      '<p class="pd-muted">Gemessen wird die Mitte der Linie. Endformat: ' + r1(D.trim.w / U) + " × " + r1(D.trim.h / U) + " mm.</p></div>"; }
  function multiLines(n) { var raw = (D.root.querySelector("#pdLm") || {}).value || "", vert = ((D.root.querySelector("#pdLd") || {}).value || "v") === "v", max = (vert ? D.trim.w : D.trim.h) / U;
    var l = raw.split(/[;\s]+|,(?=\s|$)/).map(function (x) { return parseFloat(String(x).replace(",", ".")); }).filter(function (x) { return x > 0 && x < max; });
    if (!l.length) { toast("Bitte Positionen in mm eingeben, z. B. 165; 205; 315; 355"); return; }
    l.forEach(function (mm) { D.c.add(mkLine(n, vert, mm)); }); D.c.requestRenderAll(); changed(); renderPanel(); toast(l.length + (l.length === 1 ? " Linie" : " Linien") + " angelegt"); }
  function spotPanel() {
    var ink = D.ink, h = "", sw = function (c) { return '<i style="display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:7px;vertical-align:-1px;background:' + c + '"></i>'; };
    if (ink.need.length) h += '<div class="pd-sec"><h4>Für deine Ausführung nötig</h4><p class="pd-muted">' + ink.need.map(function (n) { var x = spotOf(n); return sw(x[2]) + "<b>" + esc(x[1]) + "</b> (" + n + ")" + (spotCount(n) ? " ✓ angelegt" : " – fehlt noch"); }).join("<br>") + "</p></div>";
    h += '<div class="pd-sec"><h4>Linie anlegen</h4><div class="pd-btns col">' + SPOTS.map(function (x) { return '<button type="button" class="ps-btn small" style="justify-content:flex-start" data-a="spot:' + x[0] + '">' + sw(x[2]) + esc(x[1]) + "</button>"; }).join("") + "</div>" +
      '<p class="pd-muted">Linien kommen als Sonderfarbe (z. B. „Thrucut“) überdruckend ins PDF und werden <b>nicht gedruckt</b> – sie steuern Schnitt, Rillung, Perforation oder Bohrung. Form, Größe und Lage frei ändern. Eigene Formen (Kreis, Stern, Herz …) machst du unter <b>Bearbeiten → Verwendung</b> zur Schnittlinie.</p></div>';
    h += '<div class="pd-sec"><h4>Mehrere Linien auf einmal</h4><label class="pd-lbl">Positionen in mm ab Schnittkante (mit ; trennen)<input class="pd-in" id="pdLm" placeholder="z. B. 165; 205; 315; 355"></label>' +
      '<div class="pd-row"><select class="pd-in" id="pdLd" aria-label="Richtung"><option value="v">Senkrecht (ab links)</option><option value="h">Waagrecht (ab oben)</option></select></div>' +
      '<div class="pd-btns col"><button type="button" class="ps-btn small" data-a="spotmulti:Creasing">Rilllinien anlegen</button><button type="button" class="ps-btn small" data-a="spotmulti:Perforation">Perforationen anlegen</button></div></div>';
    if (ink.white) h += '<div class="pd-sec"><h4>Weißdruck</h4><p class="pd-muted">Deine Ausführung druckt <b>Weiß</b> (Sonderfarbe „White“). Unter allen Elementen wird automatisch deckendes Weiß gedruckt – je Element änderbar unter <b>Bearbeiten → Weißdruck</b>: darunter, ohne oder nur Weiß.</p></div>';
    else if (ink.clear) h += '<div class="pd-sec"><h4>Transparentes Material</h4><p class="pd-muted">Ohne Weißdruck wird <b>Weiß nicht gedruckt</b> – weiße Flächen und Texte bleiben durchsichtig, Farben wirken lasierend. Für deckende Farben die Ausführung „+ Weiß“ wählen.</p></div>';
    return h;
  }
  // Verwendung (Druck oder Sonderfarben-Linie) und Weißdruck je Element
  function inkSec(o, multi) {
    if (D.tex) return ""; var list = multi ? o.getObjects() : [o], sp = list[0].spot || "", h = "";
    if (list.every(function (x) { return x.type !== "image" && x.type !== "textbox" && x.type !== "group" && !x.role; }))
      h += '<div class="pd-sec"><h4>Verwendung</h4><div class="pd-btns" style="flex-wrap:wrap">' + [["", "Druck (Farbe)"]].concat(SPOTS.map(function (x) { return [x[0], x[1].replace(/ \(.*\)$/, "")]; })).map(function (x) { return '<button type="button" class="ps-btn small" data-a="spotset:' + x[0] + '" aria-pressed="' + (sp === x[0]) + '">' + esc(x[1]) + "</button>"; }).join("") + "</div></div>";
    if (D.ink.white && !sp) { var w = list[0].wh || "auto";
      h += '<div class="pd-sec"><h4>Weißdruck</h4><div class="pd-btns" style="flex-wrap:wrap">' + [["auto", "Weiß darunter"], ["off", "Ohne Weiß"], ["only", "Nur Weiß"]].map(function (x) { return '<button type="button" class="ps-btn small" data-a="wh:' + x[0] + '" aria-pressed="' + (w === x[0]) + '">' + x[1] + "</button>"; }).join("") +
        '</div><p class="pd-muted">' + (w === "only" ? "Wird <b>nur in Weiß</b> gedruckt (Sonderfarbe „White“) – die Farbe am Bildschirm dient nur der Anzeige." : w === "off" ? "Ohne Weiß darunter: Farben wirken lasierend, Licht scheint durch." : "Deckendes Weiß unter diesem Element – Farben wirken kräftig wie auf Papier.") + "</p></div>"; }
    return h;
  }
  // Weiß-Ebene einer Seite als Maske (PNG, Deckung im Alphakanal, ca. 300 dpi): alle Elemente außer „Ohne Weiß“ und Linien, farbiger Hintergrund mit
  function whiteMask() {
    if (!D.ink.white) return "";
    var c = D.c, v = c.viewportTransform.slice(), bg = bgRect(), all = c.getObjects(), vis = all.map(function (o) { return o.visible; }), any = false, bgc = c.backgroundColor, url = "";
    c.discardActiveObject(); D.exporting = true; c.backgroundColor = null;
    all.forEach(function (o) { var inc = !o.excludeFromExport && o.visible && o.role !== "ph" && !o.spot && o.wh !== "off";
      if (inc && o === bg) inc = !!o.grad || (typeof o.fill === "string" && hexOf(o.fill) !== "#ffffff" && !/rgba\(\d+,\s*\d+,\s*\d+,\s*0\)|transparent/.test(o.fill));
      o.visible = !!inc; if (inc) any = true; });
    try { if (any) { c.setViewportTransform([1, 0, 0, 1, 0, 0]); var m = Math.min(300 / 25.4 / U, Math.sqrt(24e6 / (D.W * D.H))), el = c.toCanvasElement(m, { left: 0, top: 0, width: D.W, height: D.H }), x = el.getContext("2d"), id = x.getImageData(0, 0, el.width, el.height), d = id.data;
        for (var i = 0; i < d.length; i += 4) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; } x.putImageData(id, 0, 0); url = el.toDataURL("image/png"); } }
    finally { all.forEach(function (o, i) { o.visible = vis[i]; }); c.backgroundColor = bgc; c.setViewportTransform(v); D.exporting = false; c.requestRenderAll(); }
    return url;
  }
  function spotSVGs() {   // Linien im PDF als Haarlinie 0,25 pt (am Bildschirm dicker angezeigt)
    var sp = D.c.getObjects().filter(function (o) { return o.spot; }), w0 = sp.map(function (o) { return o.strokeWidth; });
    sp.forEach(function (o) { o.strokeWidth = 0.25 * PT * U; });
    try { return SPOTS.map(function (x) { return x[0]; }).filter(function (n) { return spotCount(n); }).map(function (n) { return { name: n, svg: exportSVG(function (o) { return o.visible && o.spot === n; }) }; }); }
    finally { sp.forEach(function (o, i) { o.strokeWidth = w0[i]; }); }
  }
  function open(opts) {
    if (D) close(true);
    return libs().then(function () {
      fontFaces(opts.fonts); patchFabric();
      fabric.Object.prototype.set({ transparentCorners: false, cornerColor: "#ffffff", cornerStrokeColor: "#0a84ff", borderColor: "#0a84ff", cornerStyle: "circle", cornerSize: isTouch ? 12 : 10, touchCornerSize: 40, borderScaleFactor: 1.6, padding: 1 });
      fabric.Textbox.prototype.set({ editingBorderColor: "#0a84ff", cursorColor: "#0a84ff", selectionColor: "rgba(10,132,255,.25)" });
      var tex = opts.textile || null, sz = tex ? { w: tex.pages[0].area[0], h: tex.pages[0].area[1] } : opts.size, b = tex ? 0 : opts.bleed;
      var foldName = ((opts.labels || []).filter(function (l) { return /fold|falz/i.test(l[0]); })[0] || [])[1] || "";
      var panels = opts.folds ? opts.folds.x.length + 1 : opts.product.key === "folder" ? (/wickel|zickzack|leporello|zig|letter|wrap|z-|3|drei/i.test(foldName) ? 3 : 2) : 1;
      var shp = opts.shape != null ? String(opts.shape) : shapeOfSel(opts);
      D = { o: opts, W: (sz.w + 2 * b) * U, H: (sz.h + 2 * b) * U, mm: sz, b: b, safe: opts.safe || 3, sides: opts.sides, panels: panels, fold: opts.folds || null, round: shp === "round", shape: shp === "round" || shp === "hex" ? shp : "",
        pages: [], cur: 0, hist: [], fut: [], panel: tex ? "text" : "tpl", tex: tex, guides: [], showGuides: true, showBleed: true, snap: true, grid: false, crop: null, imgs: {}, clip: null, dirty: false, keyH: null, loading: false, cas: +opts.cassette || 0 };   /* Roll-up: unterer Streifen in der Kassette (mm) */
      D.ink = inkOf(opts);
      D.trim = { x: b * U, y: b * U, w: sz.w * U, h: sz.h * U };
      D.saferect = { x: (b + D.safe) * U, y: (b + D.safe) * U, w: (sz.w - 2 * D.safe) * U, h: (sz.h - 2 * D.safe) * U };
      if (tex) D.safe = 0;
      D.trim = { x: b * U, y: b * U, w: sz.w * U, h: sz.h * U };
      D.saferect = { x: (b + D.safe) * U, y: (b + D.safe) * U, w: (sz.w - 2 * D.safe) * U, h: (sz.h - 2 * D.safe) * U };
      D.akey = "fsc-print-autosave:" + opts.product.key + ":" + (tex ? "tex:" + tex.pages.map(function (x) { return x.slug; }).join(",") : JSON.stringify(opts.sel)) + (opts.motif ? ":m" + opts.motif : "");
      for (var i = 0; i < D.sides; i++) { D.pages.push(null); D.hist.push([]); D.fut.push([]); }
      build();
      var start = opts.design && opts.design.pages && opts.design.pages.length === D.sides ? Promise.resolve(opts.design.pages) : null;
      var auto = null; try { auto = JSON.parse(localStorage.getItem(D.akey) || "null"); } catch (e) {}
      if (start) return start.then(function (p) { D.pages = p.slice(); return loadPage(0, true); });
      if (tex) { texNavPaint(); if (opts.texPrice) texPrice(opts.texPrice); }
      if (tex) {   // Textil: leere Druckflächen (keine Papier-Vorlagen), Entwurf aus dem Browser übernehmen
        if (auto && auto.pages && auto.pages.length === D.sides) { D.pages = auto.pages.slice(); toast("Dein letzter Entwurf ist wiederhergestellt"); }
        else D.pages = D.pages.map(function () { return { objects: [] }; });
        return loadPage(0, true);
      }
      if (auto && auto.pages && auto.pages.length === D.sides) {
        return tplStart().then(function () {
          modal('<h3>Entwurf wiederherstellen?</h3><p class="pd-muted">Es gibt eine automatisch gespeicherte Gestaltung vom ' + esc(new Date(auto.at).toLocaleString("de-AT")) + '.</p><div class="foot"><button class="ps-btn" data-a="m:new">Neu beginnen</button><button class="ps-btn primary" data-a="m:resume">Wiederherstellen</button></div>', function (a) { if (a === "resume") { D.pages = auto.pages.slice(); D.hist = D.pages.map(function () { return []; }); D.fut = D.pages.map(function () { return []; }); loadPage(auto.cur > 0 && auto.cur < D.sides ? auto.cur : 0, true); } else if (a === "new") { try { localStorage.removeItem(D.akey); } catch (e) {} } });
        });
      }
      return tplStart();
    }).then(function () { setPanel(isTouch ? null : D.tex ? (D.o.texSide ? "prod" : "text") : !hasTpl() ? "text" : "tpl");
      // QR-Code vom Gratis-Generator (/print/qr-code-generator) automatisch einsetzen
      var qp = null; try { qp = JSON.parse(sessionStorage.getItem("psQrPrefill") || "null"); } catch (e) {}
      if (qp && qp.mode) { try { sessionStorage.removeItem("psQrPrefill"); } catch (e) {} D.qrDraft = qp; makeQR(); setPanel("qr"); toast("Dein QR-Code ist eingefügt – Größe und Position frei anpassbar"); }
      // Textil: hochgeladene Logos (Wunsch Simon 04.11.2026) direkt auf ihre Druckposition setzen – eingepasst und mittig, wie gedruckt
      var ti = D.tex && opts.texImages, idxs = ti ? D.tex.pages.map(function (x, i) { return ti[x.slug] ? i : -1; }).filter(function (i) { return i > -1; }) : [];
      if (idxs.length) return idxs.reduce(function (pr, i) { return pr.then(function () { return loadPage(i); }).then(function () { return fetch(ti[D.tex.pages[i].slug]).then(function (r) { return r.blob(); }); })
        .then(function (bl) { return addImage(new File([bl], "Logo." + ((bl.type.split("/")[1] || "png").replace("svg+xml", "svg")), { type: bl.type || "image/png" }), { fit: true, name: "Logo" }); }).catch(function () {}); }, Promise.resolve())
        .then(function () { return loadPage(idxs[0]); }).then(function () { texNavPaint(); toast("Dein Logo ist eingesetzt – Größe und Lage frei anpassbar"); });
    });
  }
  function hasTpl() { return !!(D && PrintTemplates.list(D.o.product.key).length); }
  function tplStart() { var l = PrintTemplates.list(D.o.product.key); if (l.length) return applyTemplate(l[0].id, true); D.pages = D.pages.map(function () { return { objects: [] }; }); return loadPage(0, true); }   // ohne passende Vorlage: leere Fläche
  function close(silent) {
    if (!D) return;
    try { saveCur(); } catch (e) {}
    var design = { pages: D.pages.slice(), slugs: D.tex ? D.tex.pages.map(function (x) { return x.slug; }) : undefined };
    document.removeEventListener("keydown", D.keyH, true); window.removeEventListener("resize", D.resizeH);
    if (D.ro) D.ro.disconnect();
    try { D.c.dispose(); } catch (e) {}
    D.root.remove(); document.body.classList.remove("pd-open");
    var o = D.o; D = null;
    if (!silent && o.onClose) o.onClose(design);
  }

  // ── Aufbau ──
  function build() {
    var o = D.o, sideNames = D.tex ? D.tex.pages.map(function (x) { return x.title; }) : (D.fold || D.o.product.key === "folder") ? ["Außenseite", "Innenseite"] : ["Vorderseite", "Rückseite"];
    var root = document.createElement("div"); root.className = "pd"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Designer " + o.product.title);
    var tools = function (cls) { return TOOLS.filter(function (t) { return (!D.tex || (t[0] !== "tpl" && t[0] !== "bg" && t[0] !== "spot")) && (t[0] !== "tpl" || hasTpl()) && (t[0] !== "prod" || !!(D.tex && D.o.texSide)); }).map(function (t) { return '<button type="button" class="pd-tool ' + cls + '" data-tool="' + t[0] + '" aria-pressed="false">' + svgI(t[0]) + "<span>" + t[1] + "</span></button>"; }).join(""); };
    root.innerHTML = '<div class="pd-top"><button type="button" class="pd-ib" data-a="close" aria-label="Designer schließen" title="Schließen">' + svgI("close") + '</button>' +
      '<div class="ttl">' + esc(o.product.title) + "<small>" + (D.tex ? (D.tex.kind === "cap" ? "Cap-Designer · " : "Textil-Designer · ") + esc(D.tex.colorName || "") + " · " + esc(D.tex.methodName || "") : mmT(D.mm.w) + " × " + mmT(D.mm.h) + " mm · Beschnitt " + mmT(D.b) + " mm") + "</small></div>" +
      (o.motif ? '<span class="pd-mot" title="Du gestaltest Motiv ' + o.motif + (o.motifs ? " von " + o.motifs : "") + (o.motifCopies ? " (" + o.motifCopies + " Stk.)" : "") + '">Motiv ' + o.motif + (o.motifs ? "<small>/" + o.motifs + "</small>" : "") + (o.motifCopies ? "<i>" + o.motifCopies + " Stk.</i>" : "") + "</span>" : "") +
      (D.sides > 1 && !D.tex ? '<div class="pd-pages" role="tablist">' + sideNames.slice(0, D.sides).map(function (n, i) { return '<button type="button" role="tab" data-page="' + i + '" aria-current="' + (i === 0) + '"><span class="lf">' + esc(n) + '</span><span class="ls">' + (D.tex ? esc(n.split(" ")[0]) : ((D.fold || D.o.product.key === "folder") ? ["Außen", "Innen"] : ["Vorne", "Hinten"])[i]) + "</span></button>"; }).join("") + "</div>" : "") +
      '<span class="sp"></span><button type="button" class="pd-ib" data-a="undo" title="Rückgängig (Strg+Z)" aria-label="Rückgängig">' + svgI("undo") + '</button><button type="button" class="pd-ib" data-a="redo" title="Wiederholen (Strg+Umschalt+Z)" aria-label="Wiederholen">' + svgI("redo") + "</button>" +
      '<button type="button" class="pd-ib hm" data-a="preview" title="Vorschau">' + svgI("eye") + '<span class="lbl">Vorschau</span></button><button type="button" class="pd-ib hm" data-a="savelink" title="Entwurf per Link speichern">' + svgI("link") + '<span class="lbl">Link</span></button>' +
      '<button type="button" class="pd-ib hm" data-a="help" title="Hilfe und Tastenkürzel (F1)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 1 1 4.2 2.4c-.9.6-1.5 1.1-1.5 2.2M12 17.2v.1"/></svg><span class="lbl">Hilfe</span></button>' +
      '<button type="button" class="pd-ib primary" data-a="finish">Fertig</button></div>' +
      '<div class="pd-rail" role="toolbar" aria-label="Werkzeuge">' + tools("") + "</div>" +
      '<div class="pd-stage">' + (D.tex ? '<div class="pd-texnav" role="toolbar" aria-label="Druckpositionen"></div>' : "") + '<div class="pd-corner"></div><canvas class="pd-rh" aria-hidden="true"></canvas><canvas class="pd-rv" aria-hidden="true"></canvas><div class="pd-cv"><canvas></canvas></div>' +
      (D.tex ? '<div class="pd-zoom"><div class="pd-legend"><span><i style="border-color:#ff375f;border-top-style:dashed"></i>Druckfläche (max.) – nur was darin liegt, wird gedruckt</span></div>' : '<div class="pd-zoom"><div class="pd-legend"><span><i style="border-color:#ff375f"></i>Endformat (Schnitt)</span><span><i style="border-color:#ff9f9f;border-top-width:6px;opacity:.6"></i>Beschnitt ' + mmT(D.b) + ' mm</span><span><i style="border-color:#0a84ff;border-top-style:dashed"></i>Sicherheitsabstand</span>' + ((D.panels > 1 || (D.fold && D.fold.y && D.fold.y.length)) ? '<span><i style="border-color:#30d158;border-top-style:dashed"></i>Falz</span>' : "") + (D.cas > 0 ? '<span><i style="border-color:#8e8e93;border-top-width:6px;opacity:.7"></i>Kassette unten – nicht sichtbar</span>' : "") + "</div>") +
      '<div class="grp"><button type="button" class="pd-ib" data-a="guides" aria-pressed="true" title="Hilfslinien ein/aus">' + svgI("eye") + '</button><button type="button" class="pd-ib" data-a="cut" aria-pressed="false" title="Schnittvorschau (ohne Beschnitt)">✂︎</button><button type="button" class="pd-ib" data-a="zoomout" aria-label="Verkleinern">' + svgI("minus") + '</button><span id="pdZ">100 %</span><button type="button" class="pd-ib" data-a="zoomin" aria-label="Vergrößern">' + svgI("plus") + '</button><button type="button" class="pd-ib" data-a="fit" title="Einpassen (0)" aria-label="Einpassen">' + svgI("fit") + '</button><button type="button" class="pd-ib" data-a="zsel" title="Auf Auswahl zoomen (Umschalt+2)" aria-label="Auf Auswahl zoomen">' + svgI("zsel") + '</button>' +
      '<button type="button" class="pd-ib" data-a="snap" aria-pressed="true" title="Ausrichtungshilfen (Einrasten an Seite, Sicherheitsabstand und Objekten)" aria-label="Ausrichtungshilfen">' + svgI("magnet") + '</button><button type="button" class="pd-ib" data-a="grid" aria-pressed="false" title="Raster 5 mm mit Einrasten" aria-label="Raster 5 mm">' + svgI("grid") + "</button></div></div></div>" +
      '<div class="pd-props" aria-live="polite"><div class="pd-sheet-h"><b id="pdPT"></b><button type="button" class="pd-ib" data-a="sheetclose" aria-label="Schließen">' + svgI("close") + '</button></div><div id="pdP"></div></div>' +
      '<div class="pd-mbar" role="toolbar" aria-label="Werkzeuge"><button type="button" class="pd-tool" data-tool="obj" aria-pressed="false" hidden>' + svgI("edit") + "<span>Bearbeiten</span></button>" + tools("") + "</div>" +
      // Touch: Schnellleiste direkt nach dem Antippen eines Elements
      '<div class="pd-qa" role="toolbar" aria-label="Auswahl" hidden><button type="button" data-tool="obj">' + svgI("edit") + '<span>Bearbeiten</span></button><button type="button" data-a="dup">' + svgI("dup") + '<span>Duplizieren</span></button><button type="button" data-a="del">' + svgI("trash") + '<span>Löschen</span></button></div>';
    document.body.appendChild(root); document.body.classList.add("pd-open");
    (function () { var mb = root.querySelector(".pd-mbar"); if (!mb) return; var upd = function () { mb.classList.toggle("at-end", mb.scrollLeft + mb.clientWidth >= mb.scrollWidth - 4); }; mb.addEventListener("scroll", upd, { passive: true }); setTimeout(upd, 50); })();   // Mobil: Verlauf rechts zeigt, dass es weitere Werkzeuge gibt
    D.root = root; D.cv = root.querySelector(".pd-cv"); D.rh = root.querySelector(".pd-rh"); D.rv = root.querySelector(".pd-rv"); D.P = root.querySelector("#pdP");
    var el = D.cv.querySelector("canvas");
    var c = D.c = new fabric.Canvas(el, { preserveObjectStacking: true, selection: !isTouch, stopContextMenu: true, enableRetinaScaling: true, uniformScaling: true, targetFindTolerance: isTouch ? 8 : 4, perPixelTargetFind: false });
    c.setDimensions({ width: D.cv.clientWidth || 300, height: D.cv.clientHeight || 300 });
    fit();
    c.on("after:render", overlay);
    if (D.tex && D.tex.threads) c.on("object:added", function (e) { threadSnap(e.target); });   // Caps: nur Stickgarne
    if (D.tex) { var rbg = c._renderBackground; c._renderBackground = function (ctx) { rbg.call(this, ctx); garment({ ctx: ctx }); }; }   // Textil: Kleidungsstück nach der Hintergrundfarbe, vor den Objekten (nur Ansicht, nie im SVG-Export)
    c.on("object:moving", snapMove);
    c.on("mouse:up", function () { if (D.guides.length) { D.guides = []; c.requestRenderAll(); } });
    ["object:modified", "object:added", "object:removed"].forEach(function (ev) { c.on(ev, function (e) { if (e && e.target && e.target.__tmp) return; changed(); }); });
    c.on("text:changed", function () { changed(); syncTextArea(); });
    c.on("selection:created", onSel); c.on("selection:updated", onSel); c.on("selection:cleared", onSel);
    c.on("mouse:wheel", function (opt) { var e = opt.e; e.preventDefault(); e.stopPropagation();
      if (e.ctrlKey || e.metaKey) { var z = c.getZoom() * Math.pow(0.996, e.deltaY); zoomTo(z, new fabric.Point(e.offsetX, e.offsetY)); }
      else { c.relativePan(new fabric.Point(-e.deltaX, -e.deltaY)); afterView(); } });
    // Verschieben der Ansicht: Leertaste/Alt + Ziehen, am Handy Ziehen auf leerer Fläche
    c.on("mouse:down", function (opt) { var e = opt.e; if (D.space || e.altKey || (isTouch && !opt.target)) { D.pan = { x: (e.touches ? e.touches[0] : e).clientX, y: (e.touches ? e.touches[0] : e).clientY }; c.selection = false; } });
    c.on("mouse:move", function (opt) { if (!D.pan || D.pinch) return; var e = opt.e, p = e.touches ? e.touches[0] : e; if (!p) return; c.relativePan(new fabric.Point(p.clientX - D.pan.x, p.clientY - D.pan.y)); D.pan = { x: p.clientX, y: p.clientY }; afterView(); });
    c.on("mouse:up", function () { if (D.pan) { D.pan = null; c.selection = !isTouch; } });
    // Pinch-Zoom mit zwei Fingern
    D.cv.addEventListener("touchstart", function (e) { if (e.touches.length === 2) { e.preventDefault(); e.stopPropagation(); var a = e.touches[0], bb = e.touches[1], r = D.cv.getBoundingClientRect(); D.pinch = { d: Math.hypot(a.clientX - bb.clientX, a.clientY - bb.clientY), z: c.getZoom(), mid: { x: (a.clientX + bb.clientX) / 2 - r.left, y: (a.clientY + bb.clientY) / 2 - r.top }, v: c.viewportTransform.slice() }; c._currentTransform = null; D.pan = null; } }, { passive: false, capture: true });
    D.cv.addEventListener("touchmove", function (e) { if (!D.pinch || e.touches.length !== 2) return; e.preventDefault(); e.stopPropagation(); var a = e.touches[0], bb = e.touches[1], r = D.cv.getBoundingClientRect(), P = D.pinch;
      var z = Math.max(P.z * 0.1, Math.min(P.z * 12, P.z * Math.hypot(a.clientX - bb.clientX, a.clientY - bb.clientY) / P.d)), mx = (a.clientX + bb.clientX) / 2 - r.left, my = (a.clientY + bb.clientY) / 2 - r.top;
      var dx = (P.mid.x - P.v[4]) / P.z, dy = (P.mid.y - P.v[5]) / P.z; c.setViewportTransform([z, 0, 0, z, mx - dx * z, my - dy * z]); afterView(); }, { passive: false, capture: true });
    D.cv.addEventListener("touchend", function (e) { if (e.touches.length < 2) D.pinch = null; }, { capture: true });
    // Größe
    D.resizeH = function () { var w = D.cv.clientWidth, h = D.cv.clientHeight; if (!w || !h) return; c.setDimensions({ width: w, height: h }); if (!D.userZoom) fit(); else afterView(); };
    if (window.ResizeObserver) { D.ro = new ResizeObserver(D.resizeH); D.ro.observe(D.cv); } window.addEventListener("resize", D.resizeH);
    root.addEventListener("click", onClick); root.addEventListener("input", onInput); root.addEventListener("change", onChange);
    // Rechtsklick-Menü (am Handy: lange drücken) – Wunsch Simon 03.11.2026
    D.cv.addEventListener("contextmenu", function (e) { e.preventDefault(); ctxOpen(e.clientX, e.clientY, e); }, true);   // capture: Fabric stoppt das Ereignis sonst (stopContextMenu)
    var lp = null; D.cv.addEventListener("touchstart", function (e) { if (e.touches.length !== 1) { clearTimeout(lp); return; } var t0 = e.touches[0], x0 = t0.clientX, y0 = t0.clientY; clearTimeout(lp);
      lp = setTimeout(function () { if (!D || D.pinch || D.crop) return; ctxOpen(x0, y0, { clientX: x0, clientY: y0 }); }, 600);
      var mv = function (ev) { var t1 = ev.touches[0]; if (!t1 || Math.hypot(t1.clientX - x0, t1.clientY - y0) > 10) { clearTimeout(lp); D.cv.removeEventListener("touchmove", mv); } }; D.cv.addEventListener("touchmove", mv, { passive: true }); }, { passive: true });
    D.cv.addEventListener("touchend", function () { clearTimeout(lp); }, { passive: true });
    document.addEventListener("pointerdown", function cd(e) { if (!D) { document.removeEventListener("pointerdown", cd, true); return; } var m = D.root.querySelector(".pd-ctx"); if (m && !m.contains(e.target)) m.remove(); }, true);
    D.keyH = onKey; document.addEventListener("keydown", D.keyH, true);
    document.addEventListener("keyup", function ku(e) { if (!D) { document.removeEventListener("keyup", ku); return; } if (e.code === "Space") D.space = false; });
  }

  // ── Ansicht: Einpassen, Zoom, Lineale ──
  // Textil: oben Platz für die Positions-Leiste
  function fit() { var c = D.c, cw = c.getWidth(), ch = c.getHeight(), pad = isTouch ? 18 : 40, B = D.tex ? garmentBox() : { x: 0, y: 0, w: D.W, h: D.H }, top = D.tex && D.sides > 1 ? 54 : 0, z = Math.min((cw - pad * 2) / B.w, (ch - pad * 2 - top) / B.h); c.setViewportTransform([z, 0, 0, z, (cw - B.w * z) / 2 - B.x * z, top + (ch - top - B.h * z) / 2 - B.y * z]); D.userZoom = false; afterView(); }
  // ── Textil-Designer (2D, Wunsch Simon 04.11.2026): je Druckposition eine Seite in Größe der max. Druckfläche; dahinter ein KI-Foto des
  //    Kleidungsstücks (print/garments/<art>-<ansicht>.webp, weiß, Maske im Alphakanal) in der gewählten Farbe eingefärbt. Ursprung = Mitte auf Höhe
  //    Halsansatz (Ärmel: oben an der Armkugel), Maßstab über die Brustbreite (Größe L). Nur Ansicht zur Visualisierung – exportiert wird
  //    ausschließlich die Druckfläche (transparent). Brust links = Träger links = vom Betrachter rechts; die Seitenansicht zeigt den linken Ärmel.
  /* "other" = Textil ohne passendes Foto (Schürze, Cap, Weste, Decke …): neutrale Ansicht nur mit der Druckfläche – kein T-Shirt vortäuschen (Komplett-Check 23.11.2026) */
  function texKind() { var k = (D.tex && D.tex.kind) || "tee"; if (k === "other" || k === "cap") return k; return /zip|jacke/.test(k) ? "zip" : /hood/.test(k) ? "hoodie" : /sweat|pullover/.test(k) ? "sweat" : /polo/.test(k) ? "polo" : "tee"; }
  var isHeavy = function (k) { return k === "hoodie" || k === "zip" || k === "sweat"; };
  function texPlace(i) {   // Lage der Druckfläche in mm (ax/ay = linke obere Ecke) und Ansicht
    var pg = D.tex.pages[i] || D.tex.pages[0], s = pg.slug, w = pg.area[0], h = pg.area[1], k = texKind(), heavy = isHeavy(k);
    if (k === "other" || k === "cap") return { view: k === "cap" ? s : "front", ax: -w / 2, ay: 0 };   // ohne Kleidungsfoto (Caps: eigenes Produktfoto je Position)
    // Lage nach üblichen Druckmaßen ab Halsansatz (Größe L): Brustlogo Mitte ca. 19–21 cm tief und 10 cm neben der Mitte, Frontdruck ca. 7 cm unter
    // dem Ausschnitt, Rückendruck ca. 7 cm unter dem Kragen (Hoodie/Zip unter der Kapuze), Ärmel Mitte ca. 10 cm (kurz) bzw. 17 cm (lang) unter der Schulter
    if (/sleeve/.test(s)) { var right = /right/.test(s); return { view: right ? "sleeveR" : "sleeveL", ax: -w / 2, ay: (heavy ? 170 : 100) - h / 2, side: right ? "rechts" : "links" }; }
    // Brustlogo (Simon 07.12.2026: „nicht die richtige Brustposition“ – saß zu tief und zu mittig): Druckfläche 10 × 10 cm ab ca. 10,5–12 cm unter dem Halsansatz,
    // Mitte ca. 11 cm (Hoodie/Zip 12 cm, neben Kordel bzw. Reißverschluss) neben der Mitte
    var cy = { tee: 105, polo: 115, hoodie: 120, zip: 120, sweat: 105 }[k], cx = k === "zip" || k === "hoodie" ? 70 : 60;
    if (/chest_right/.test(s)) return { view: "front", ax: -cx - w, ay: cy };
    if (/chest/.test(s)) return { view: "front", ax: cx, ay: cy };
    if (/back/.test(s)) return { view: "back", ax: -w / 2, ay: k === "hoodie" || k === "zip" ? 230 : 95 };
    return { view: "front", ax: -w / 2, ay: { tee: 140, polo: 200, hoodie: 170, zip: 170, sweat: 135 }[k] };   // Vorne groß: ca. 7 cm unter dem Ausschnitt (07.12.2026 etwas höher)
  }
  function texGeom(i) {
    if (!D.tex) return; var a = D.tex.pages[i].area;
    D.mm = { w: a[0], h: a[1] }; D.W = a[0] * U; D.H = a[1] * U;
    D.trim = { x: 0, y: 0, w: D.W, h: D.H }; D.saferect = { x: 0, y: 0, w: D.W, h: D.H };
  }
  //    Bildmaße (Pixel bezogen auf 1264 px): Ursprung x/y (Mitte, Halsansatz bzw. Armkugel oben), Pixel je mm waagrecht (Brustbreite) und senkrecht
  //    (Länge Halsansatz–Saum, Größe L), Weißpunkt, Hintergrund. Die KI-Fotos sind schlanker als echte Ware: das Foto wird nie verzerrt (ein Maßstab =
  //    Mittel aus beiden), die Mitte jeder Druckfläche aber getrennt waagrecht/senkrecht umgerechnet → sie sitzt relativ zu Kragen, Mitte und Saum richtig.
  var GARM = {
    "tee-front": [628, 95, 0.96, 1.41, 245, "#f1f1f3"], "tee-back": [631, 97, 0.97, 1.41, 248, "#eeeef0"], "tee-side": [674, 180, 1.03, 1.51, 249, "#efeff3"],
    "polo-front": [626, 80, 0.995, 1.51, 249, "#eeeef0"], "polo-back": [627, 75, 1.03, 1.52, 245, "#ecedef"], "polo-side": [680, 210, 0.98, 1.48, 248, "#efeff1"],
    "hoodie-front": [618, 240, 0.92, 1.34, 247, "#eff0f3"], "hoodie-back": [627, 250, 0.85, 1.23, 248, "#efeff1"], "hoodie-side": [620, 305, 0.85, 1.25, 246, "#ededef"],
    "zip-front": [628, 250, 0.84, 1.30, 250, "#f1f1f3"], "zip-back": [628, 255, 0.85, 1.30, 252, "#f0eff1"], "zip-side": [580, 275, 0.86, 1.27, 249, "#efeff1"],
    "sweat-front": [631, 85, 0.885, 1.55, 248, "#f0eff1"], "sweat-back": [628, 94, 0.95, 1.54, 247, "#efeff1"], "sweat-side": [655, 285, 0.9, 1.5, 241, "#f2f2f4"]
  };
  function garmVis(P, m) {   // linke obere Ecke der Druckfläche im unverzerrten Foto (mm-Raum mit Ursprung am Halsansatz) und Foto-Maßstab
    var su = Math.sqrt(m[2] * m[3]), w = D.mm.w, h = D.mm.h;
    return { su: su, ox: (P.ax + w / 2) * m[2] / su - w / 2, oy: (P.ay + h / 2) * m[3] / su - h / 2 };
  }
  var GIMG = {}, GTINT = {};
  function garmKey(view) { return texKind() + "-" + (/sleeve/.test(view) ? "side" : view); }
  function garmOf(view) {   // { m: Maße, img: eingefärbtes Bild (Canvas) oder null, solange es lädt }
    var key = garmKey(view), m = GARM[key]; if (!m) return null;
    var col = hexOf(D.tex.color || "#ffffff"), tk = key + "|" + col;
    if (GTINT[tk]) return { m: m, img: GTINT[tk] };
    var im = GIMG[key];
    if (!im) { im = GIMG[key] = new Image(); im.onload = function () { if (D && D.c) D.c.requestRenderAll(); }; im.src = "/print/garments/" + key + ".webp?v=" + (window.PRINT_V || "4"); }
    if (!im.complete || !im.naturalWidth) return { m: m, img: null };
    var cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    var g = cv.getContext("2d"); g.drawImage(im, 0, 0);
    var c = [1, 3, 5].map(function (i) { return parseInt(col.substr(i, 2), 16); }), lc = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
    if (lc < 0.93) {   // Einfärben: Schattierung des weißen Fotos × Farbe; dunkle Farben mit etwas mehr Kontrast und Glanzlicht, damit Falten sichtbar bleiben
      var id = g.getImageData(0, 0, cv.width, cv.height), d = id.data, wp = m[4], ex = 1.5 + (1 - lc) * 1.5, hl = (1 - lc) * 0.5, base = c.map(function (v) { return Math.max(v, 22); });
      for (var i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue;
        var sh = Math.min(1.08, (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / wp), k = Math.pow(sh, ex), h = Math.max(0, sh - 0.9) * hl * 255;
        d[i] = Math.min(255, base[0] * k + h); d[i + 1] = Math.min(255, base[1] * k + h); d[i + 2] = Math.min(255, base[2] * k + h); }
      g.putImageData(id, 0, 0);
    }
    GTINT[tk] = cv; return { m: m, img: cv };
  }
  /* Caps (Simon 07.12.2026): echtes Produktfoto der Ansicht (vorne/hinten/Seite) in der gewählten Farbe; Lage der Stickfläche im Foto aus photo.cx/cy/w
     (w = Anteil der Fotobreite für die Flächenbreite) → Foto in mm, Stickfläche liegt bei (0,0) */
  var CIMG = {};
  function capPhoto() { var pg = D.tex.pages[D.cur] || D.tex.pages[0], ph = D.tex.photoOf ? D.tex.photoOf(pg.slug) : null; if (!ph) return null;
    var im = CIMG[ph.src]; if (!im) { im = CIMG[ph.src] = new Image(); im.onload = function () { if (D && D.c) D.c.requestRenderAll(); }; im.src = ph.src; }
    var Pw = D.mm.w / ph.w; return { im: im, Pw: Pw, x: -(ph.cx * Pw - D.mm.w / 2), y: -(ph.cy * Pw - D.mm.h / 2) }; }
  function garmentBox() {   // Ausschnitt in Arbeitsflächen-Einheiten (für Einpassen und Vorschau): Foto ohne Randbereich
    if (texKind() === "cap") { var cp = capPhoto(); if (cp) { var m0 = cp.Pw * 0.08; return { x: (cp.x + m0) * U, y: (cp.y + m0) * U, w: (cp.Pw - 2 * m0) * U, h: (cp.Pw - 2 * m0 + 26) * U }; } var pd2 = Math.max(D.mm.w, D.mm.h) * 0.2; return { x: -pd2 * U, y: -pd2 * U, w: (D.mm.w + 2 * pd2) * U, h: (D.mm.h + 2 * pd2 + 26) * U }; }
    if (texKind() === "other") { var pd = Math.max(D.mm.w, D.mm.h) * 0.2; return { x: -pd * U, y: -pd * U, w: (D.mm.w + 2 * pd) * U, h: (D.mm.h + 2 * pd + 26) * U }; }   // nur Druckfläche mit Rand (unten Platz für die Beschriftung)
    var P = texPlace(D.cur), m = GARM[garmKey(P.view)] || [632, 100, 1, 1], V = garmVis(P, m), su = V.su, cx = P.view === "sleeveR" ? 1264 - m[0] : m[0];
    var b = [(60 - cx) / su, (30 - m[1]) / su, (1204 - cx) / su, (1234 - m[1]) / su];
    return { x: (b[0] - V.ox) * U, y: (b[1] - V.oy) * U, w: (b[2] - b[0]) * U, h: (b[3] - b[1] + 70) * U };
  }
  function garment(e) {
    if (!D || !D.tex || (D.exporting && !D.pvGarment)) return;
    if (texKind() === "cap") { var c0 = D.c, cx0 = (e && e.ctx) || c0.contextContainer, v0 = c0.viewportTransform, cp = capPhoto(), z0 = v0[0] * U;
      cx0.save(); cx0.transform(v0[0], v0[1], v0[2], v0[3], v0[4], v0[5]); cx0.scale(U, U); cx0.fillStyle = "#ffffff"; cx0.fillRect(-8000, -8000, 16000, 16000);
      if (cp && cp.im.complete && cp.im.naturalWidth) { cx0.imageSmoothingEnabled = true; cx0.imageSmoothingQuality = "high"; cx0.drawImage(cp.im, cp.x, cp.y, cp.Pw, cp.Pw); }
      if (!D.exporting) { var pg0 = D.tex.pages[D.cur] || {}, yb0 = cp ? cp.y + cp.Pw * 0.93 : D.mm.h + 20, fs0 = 13 / z0;
        cx0.textAlign = "center"; cx0.textBaseline = "bottom"; cx0.fillStyle = "rgba(60,60,67,.75)"; cx0.font = "600 " + fs0 + "px -apple-system,Segoe UI,sans-serif";
        cx0.fillText((pg0.title || "Stickfläche") + (D.tex.threads ? " · Stickfläche max. " : " · Druckfläche max. ") + (Math.round(D.mm.w) / 10).toString().replace(".", ",") + " × " + (Math.round(D.mm.h) / 10).toString().replace(".", ",") + " cm", D.mm.w / 2, yb0);
        cx0.fillStyle = "rgba(60,60,67,.6)"; cx0.font = (11.5 / z0) + "px -apple-system,Segoe UI,sans-serif"; cx0.fillText(D.tex.threads ? "Gestickt in bis zu 6 Garnfarben – Schrift ab 6,35 mm, Linien ab 1,3 mm" : "Vollfarbiger Druck – Fotos und Farbverläufe möglich", D.mm.w / 2, yb0 + fs0 * 1.5); }
      cx0.restore(); return; }
    var c = D.c, ctx = (e && e.ctx) || c.contextContainer, v = c.viewportTransform, P = texPlace(D.cur), z = v[0] * U, G = garmOf(P.view), V = garmVis(P, G ? G.m : [632, 100, 1, 1]);
    ctx.save(); ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]); ctx.translate(-V.ox * U, -V.oy * U); ctx.scale(U, U);
    ctx.fillStyle = G ? G.m[5] : "#eef0f3"; ctx.fillRect(-8000, -8000, 16000, 16000);   // Studio-Hintergrund des Fotos über die ganze Fläche
    var oth = texKind() === "other", opd = Math.max(D.mm.w, D.mm.h) * 0.12;
    if (oth) { ctx.fillStyle = hexOf(D.tex.color || "#ffffff"); ctx.beginPath(); rrect(ctx, -D.mm.w / 2 - opd, -opd, D.mm.w + 2 * opd, D.mm.h + 2 * opd, 5); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.14)"; ctx.lineWidth = 0.4; ctx.stroke(); }   // Stoffmuster in der Produktfarbe: Kontrast des Motivs bleibt beurteilbar
    if (G && G.img) {
      var m = G.m, f = 1264 / G.img.width;   // Bild → 1264er-Pixel
      ctx.save(); if (P.view === "sleeveR") ctx.scale(-1, 1);   // rechter Ärmel = gespiegelte Seitenansicht
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(G.img, -m[0] / V.su, -m[1] / V.su, G.img.width * f / V.su, G.img.height * f / V.su); ctx.restore();
    }
    if (!D.exporting && (G || oth)) {
      var yb = oth ? D.mm.h + opd + 9 : (1234 - G.m[1]) / V.su + 22, fs = 13 / z;
      var lab = (oth ? String((D.tex.pages[D.cur] || {}).title || "Druckfläche") : P.side ? "Ärmel " + P.side : P.view === "front" ? "Vorderseite" : "Rückseite") + " · Druckfläche max. " + (D.mm.w / 10).toString().replace(".", ",") + " × " + (D.mm.h / 10).toString().replace(".", ",") + " cm";
      ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillStyle = "rgba(60,60,67,.75)"; ctx.font = "600 " + fs + "px -apple-system,Segoe UI,sans-serif"; ctx.fillText(lab, 0, yb);   // Schrift zoomunabhängig
      ctx.fillStyle = "rgba(60,60,67,.6)"; ctx.font = (11.5 / z) + "px -apple-system,Segoe UI,sans-serif";
      var nw = ((ctx.canvas.clientWidth || 360) - 24) / z, ln = [], cur = "";   // Hinweis am Handy umbrechen statt abschneiden
      (oth ? "Ansicht ohne Produktfoto – du siehst die Druckfläche in Originalgröße; die Lage am Produkt ergibt sich aus der gewählten Druckposition." : "Nur Vorschau zur Visualisierung – Schnitt, Farbe und Lage können am gelieferten Kleidungsstück abweichen.").split(" ").forEach(function (w) { var t = cur ? cur + " " + w : w; if (cur && ctx.measureText(t).width > nw) { ln.push(cur); cur = w; } else cur = t; }); if (cur) ln.push(cur);
      ln.forEach(function (t, i) { ctx.fillText(t, 0, yb + fs * 1.5 + i * 15 / z); });
    }
    ctx.restore();
  }
  function zoomTo(z, pt) { var c = D.c; z = Math.max(0.05, Math.min(60, z)); c.zoomToPoint(pt || new fabric.Point(c.getWidth() / 2, c.getHeight() / 2), z); D.userZoom = true; afterView(); }
  function zoomSel() { var o = act(), c = D.c; if (!o) { fit(); return; } var b = o.getBoundingRect(true, true), cw = c.getWidth(), ch = c.getHeight(), z = Math.max(0.05, Math.min(60, Math.min(cw / Math.max(1, b.width * 1.35), ch / Math.max(1, b.height * 1.35)))); c.setViewportTransform([z, 0, 0, z, cw / 2 - (b.left + b.width / 2) * z, ch / 2 - (b.top + b.height / 2) * z]); D.userZoom = true; afterView(); }
  var rulerRaf = 0;
  function afterView() { var el = D.root.querySelector("#pdZ"); if (el) el.textContent = Math.round(D.c.getZoom() * U / 3.7795 * 100) + " %"; D.c.requestRenderAll(); if (!rulerRaf) rulerRaf = requestAnimationFrame(function () { rulerRaf = 0; if (D) rulers(); }); }
  function rulers() {
    var c = D.c, v = c.viewportTransform, z = v[0], dpr = window.devicePixelRatio || 1, ppm = z * U;
    var steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000], major = steps.filter(function (s) { return s * ppm >= 46; })[0] || 1000, minor = major / (String(major)[0] === "2" ? 4 : 5);
    [[D.rh, true], [D.rv, false]].forEach(function (pair) {
      var cv = pair[0], hor = pair[1], w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      var x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); x.fillStyle = "#16161c"; x.fillRect(0, 0, w, h);
      var off = hor ? v[4] : v[5], len = hor ? w : h, o0 = (hor ? D.trim.x : D.trim.y) * z + off; // Bildschirmposition von 0 mm (Endformat)
      x.fillStyle = "rgba(10,132,255,.18)"; var a = o0, bnd = (hor ? D.mm.w : D.mm.h) * ppm; if (hor) x.fillRect(a, 0, bnd, h); else x.fillRect(0, a, w, bnd);
      x.strokeStyle = "#5a5a66"; x.fillStyle = "#a1a1aa"; x.font = "10px -apple-system,Segoe UI,sans-serif"; x.lineWidth = 1;
      var startMm = Math.floor(-o0 / ppm / minor) * minor, endMm = (len - o0) / ppm;
      for (var mm = startMm; mm <= endMm; mm += minor) { var p = Math.round(o0 + mm * ppm) + 0.5, isMaj = Math.abs(mm / major - Math.round(mm / major)) < 1e-6, t = isMaj ? 10 : 5;
        x.beginPath(); if (hor) { x.moveTo(p, h); x.lineTo(p, h - t); } else { x.moveTo(w, p); x.lineTo(w - t, p); } x.stroke();
        if (isMaj) { var lab = String(Math.round(mm)); if (hor) x.fillText(lab, p + 2, 9); else { x.save(); x.translate(9, p + 2); x.rotate(-Math.PI / 2); x.fillText(lab, -x.measureText(lab).width - 2, 0); x.restore(); } } }
    });
  }
  function overlay(e) {
    if (!D || D.exporting) return;
    var c = D.c, ctx = c.contextContainer, v = c.viewportTransform, z = v[0], T = D.trim, S = D.saferect;
    ctx.save(); ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    // Beschnittzone
    ctx.beginPath(); ctx.rect(0, 0, D.W, D.H);
    trimPath(ctx, T, 0);   /* Aussparung des Endformats (Füllregel evenodd – Richtung egal) */
    ctx.fillStyle = D.showBleed ? "rgba(255,69,58,.13)" : "#2a2b33"; ctx.fill("evenodd");
    if (D.grid) { var gs = 5 * U; ctx.strokeStyle = "rgba(10,132,255,.22)"; ctx.lineWidth = 1 / z; ctx.beginPath(); for (var gx = T.x % gs; gx <= D.W; gx += gs) { ctx.moveTo(gx, 0); ctx.lineTo(gx, D.H); } for (var gy = T.y % gs; gy <= D.H; gy += gs) { ctx.moveTo(0, gy); ctx.lineTo(D.W, gy); } ctx.stroke(); }
    if (D.showGuides) {
      ctx.lineWidth = 1.3 / z; ctx.strokeStyle = "#ff375f"; ctx.setLineDash([]);
      ctx.beginPath(); trimPath(ctx, T, 0); ctx.stroke();
      ctx.lineWidth = 1 / z; ctx.strokeStyle = "#0a84ff"; ctx.setLineDash([6 / z, 4 / z]); ctx.beginPath();
      if (D.shape) trimPath(ctx, T, S.x - T.x); else ctx.rect(S.x, S.y, S.w, S.h); ctx.stroke();
      if (D.panels > 1 || foldYs().length) { ctx.strokeStyle = "#30d158"; ctx.setLineDash([8 / z, 5 / z]); foldXs().forEach(function (fx) { ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx, D.H); ctx.stroke(); }); foldYs().forEach(function (fy) { ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(D.W, fy); ctx.stroke(); });
        // Sicherheitsabstand an der Falz (3 mm je Seite): Texte nicht in den Bruch
        ctx.strokeStyle = "rgba(10,132,255,.45)"; ctx.setLineDash([4 / z, 4 / z]); var SR = D.saferect, fs = 3 * U;
        foldXs().forEach(function (fx) { [fx - fs, fx + fs].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x, SR.y); ctx.lineTo(x, SR.y + SR.h); ctx.stroke(); }); });
        foldYs().forEach(function (fy) { [fy - fs, fy + fs].forEach(function (y) { ctx.beginPath(); ctx.moveTo(SR.x, y); ctx.lineTo(SR.x + SR.w, y); ctx.stroke(); }); });
        /* Felder beschriften: kleine Marke am oberen Rand jedes Felds (bei auf dem Kopf stehenden Feldern unten und gedreht – so wie der Inhalt angelegt werden muss) */
        ctx.setLineDash([]); var fz = 11 / z; ctx.font = "600 " + fz + "px -apple-system,Segoe UI,Inter,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        foldCells().forEach(function (cl) { if (!cl.t && !cl.p) return; var cw = (cl.x1 - cl.x0) * U - 10 / z, full = cl.t + (cl.p ? " · S. " + cl.p : "") + (cl.r ? " · auf dem Kopf (180°)" : ""), mid = (cl.p ? "S. " + cl.p + " " : "") + cl.t + (cl.r ? " ↻" : ""), sh = cl.p ? "S. " + cl.p + (cl.r ? " ↻" : "") : cl.t.slice(0, 6);
          var lab = ctx.measureText(full).width <= cw - 14 / z ? full : ctx.measureText(mid).width <= cw - 14 / z ? mid : sh, tw = ctx.measureText(lab).width + 14 / z, hh = 18 / z, key = /^Titel/.test(cl.t), bk = /^Rückseite/.test(cl.t);
          var cx = T.x + (cl.x0 + cl.x1) / 2 * U, cy = cl.r ? T.y + cl.y1 * U - 8 / z - hh / 2 : T.y + cl.y0 * U + 8 / z + hh / 2;
          ctx.save(); ctx.translate(cx, cy); if (cl.r) ctx.rotate(Math.PI); ctx.fillStyle = key ? "rgba(10,132,255,.92)" : bk ? "rgba(88,86,214,.9)" : "rgba(28,28,30,.72)"; ctx.beginPath(); rrect(ctx, -tw / 2, -hh / 2, tw, hh, hh / 2); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(lab, 0, 0.5 / z); ctx.restore(); }); }
      ctx.setLineDash([]);
      if (D.cas > 0) { var cz = D.cas * U, cy0 = T.y + T.h - cz; ctx.save(); ctx.beginPath(); ctx.rect(T.x, cy0, T.w, cz); ctx.clip(); ctx.fillStyle = "rgba(60,60,67,.28)"; ctx.fillRect(T.x, cy0, T.w, cz);
        ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2 / z; for (var hx = T.x - cz; hx < T.x + T.w; hx += 14 / z) { ctx.beginPath(); ctx.moveTo(hx, cy0 + cz); ctx.lineTo(hx + cz, cy0); ctx.stroke(); }
        ctx.fillStyle = "#fff"; ctx.font = "600 " + Math.min(cz * 0.32, 18 / z) + "px -apple-system,Segoe UI,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Kassette – nicht sichtbar (ca. " + D.cas + " mm)", T.x + T.w / 2, cy0 + cz / 2); ctx.restore();
        ctx.strokeStyle = "#8e8e93"; ctx.setLineDash([6 / z, 4 / z]); ctx.beginPath(); ctx.moveTo(T.x, cy0); ctx.lineTo(T.x + T.w, cy0); ctx.stroke(); ctx.setLineDash([]); }
    }
    if (D.crop) { var cr = D.crop.r, cw = cr.width * cr.scaleX, chh = cr.height * cr.scaleY; ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.beginPath(); ctx.rect(-D.W, -D.H, D.W * 3, D.H * 3); ctx.rect(cr.left, cr.top, cw, chh); ctx.fill("evenodd"); ctx.strokeStyle = "#ff2d92"; ctx.lineWidth = 2 / z; ctx.setLineDash([]); ctx.strokeRect(cr.left, cr.top, cw, chh); }
    if (D.guides.length) { ctx.strokeStyle = "#ff2d92"; ctx.lineWidth = 1 / z; D.guides.forEach(function (g) { ctx.beginPath(); if (g.x != null) { ctx.moveTo(g.x, -D.H); ctx.lineTo(g.x, D.H * 2); } else { ctx.moveTo(-D.W, g.y); ctx.lineTo(D.W * 2, g.y); } ctx.stroke(); }); }
    ctx.restore();
    if (!rulerRaf) rulerRaf = requestAnimationFrame(function () { rulerRaf = 0; if (D) rulers(); });
  }
  // Smart Guides: Kanten/Mitten von Endformat, Sicherheitsabstand und anderen Objekten
  function snapMove(e) {
    var o = e.target; if (!o || (!D.snap && !D.grid)) return;
    var c = D.c, z = c.getZoom(), th = 7 / z, br = o.getBoundingRect(true, true), T = D.trim, S = D.saferect;
    var xs = [T.x, T.x + T.w / 2, T.x + T.w, S.x, S.x + S.w, 0, D.W], ys = [T.y, T.y + T.h / 2, T.y + T.h, S.y, S.y + S.h, 0, D.H];
    foldXs().forEach(function (fx) { xs.push(fx); });
    c.getObjects().forEach(function (x) { if (x === o || x.__bg || !x.visible || (o.contains && o.contains(x))) return; var b = x.getBoundingRect(true, true); xs.push(b.left, b.left + b.width / 2, b.left + b.width); ys.push(b.top, b.top + b.height / 2, b.top + b.height); });
    D.guides = [];
    var best = function (edges, cands) { var r = null; edges.forEach(function (ed) { cands.forEach(function (cd) { var d = cd - ed; if (Math.abs(d) <= th && (!r || Math.abs(d) < Math.abs(r.d))) r = { d: d, at: cd }; }); }); return r; };
    var bx = D.snap && best([br.left, br.left + br.width / 2, br.left + br.width], xs), by = D.snap && best([br.top, br.top + br.height / 2, br.top + br.height], ys);
    if (bx) { o.left += bx.d; D.guides.push({ x: bx.at }); } if (by) { o.top += by.d; D.guides.push({ y: by.at }); }
    if (D.grid) { var gs = 5 * U; if (!bx) o.left += T.x + Math.round((br.left - T.x) / gs) * gs - br.left; if (!by) o.top += T.y + Math.round((br.top - T.y) / gs) * gs - br.top; }   // Raster: linke/obere Kante auf 5 mm
    o.setCoords();
  }

  // ── Seiten, Verlauf, Autosave ──
  function packJSON(j) { (function walk(list) { (list || []).forEach(function (o) { if (o.objects) walk(o.objects); if (o.type === "image") ["src", "osrc"].forEach(function (f) { if (!o[f] || o[f].length <= 200) return; var k = D.imgs.__rev && D.imgs.__rev.get(o[f]); if (!k) { k = "img" + Object.keys(D.imgs).length; D.imgs[k] = o[f]; (D.imgs.__rev = D.imgs.__rev || new Map()).set(o[f], k); } o[f] = "#" + k; }); }); })(j.objects); return j; }
  function unpackJSON(j) { j = JSON.parse(JSON.stringify(j)); (function walk(list) { (list || []).forEach(function (o) { if (o.objects) walk(o.objects); if (o.type === "image") ["src", "osrc"].forEach(function (f) { if (/^#img\d+$/.test(o[f] || "")) o[f] = D.imgs[o[f].slice(1)] || ""; }); }); })(j.objects); return j; }
  function snapshot() { return packJSON(D.c.toJSON(PROPS)); }
  function saveCur() { if (!D || D.loading) return; if (D.crop) cropEnd(true); D.pages[D.cur] = unpackJSON(snapshot()); }
  var chT = 0, asT = 0;
  function changed() {
    if (!D || D.loading || D.crop) return; D.dirty = true;
    clearTimeout(chT); chT = setTimeout(function () { if (!D || D.loading) return; var s = JSON.stringify(snapshot()), h = D.hist[D.cur]; if (h[h.length - 1] !== s) { h.push(s); if (h.length > 60) h.shift(); D.fut[D.cur] = []; } updUndo(); checkBadge(); if (D.panel === "layers" || D.panel === "check") renderPanel(); }, 250);
    clearTimeout(asT); asT = setTimeout(autosave, 1500);
  }
  function autosave() { if (!D) return; saveCur(); try { localStorage.setItem(D.akey, JSON.stringify({ at: Date.now(), cur: D.cur, pages: D.pages })); D.asFail = false; } catch (e) { D.asFail = true; } }
  function updUndo() { if (!D) return; var u = D.root.querySelector('[data-a="undo"]'), r = D.root.querySelector('[data-a="redo"]'); if (u) u.disabled = D.hist[D.cur].length < 2; if (r) r.disabled = !D.fut[D.cur].length; }
  function loadJSON(json) {
    D.loading = true;
    return loadFontsOf(json.objects).then(function () { return new Promise(function (res) { D.c.loadFromJSON(json, function () { D.c.getObjects().forEach(function (o) { if (o.__bg) o.set({ selectable: false, evented: false, hoverCursor: "default" }); if (o.type === "textbox") { o.initDimensions(); o.setCoords(); } if (o.ratio) ratioCtl(o); }); D.c.requestRenderAll(); D.loading = false; res(); }); }); });
  }
  function loadPage(i, first) {
    if (!first) saveCur();
    D.cur = i; D.c.discardActiveObject();
    var j = D.pages[i] || { objects: [] }, g0 = D.W + "x" + D.H; texGeom(i);
    return loadJSON(j).then(function () {
      if (!D.c.getObjects().some(function (o) { return o.__bg; })) { addBg(D.tex ? "rgba(0,0,0,0)" : "#ffffff"); }
      if (D.tex) { D.c.getObjects().forEach(function (o) { if (o.__bg) o.set({ fill: "rgba(0,0,0,0)", width: D.W, height: D.H, excludeFromExport: true }); }); if (g0 !== D.W + "x" + D.H || first) fit(); else D.c.requestRenderAll(); }
      if (!D.hist[i].length) D.hist[i].push(JSON.stringify(snapshot()));
      updUndo(); D.root.querySelectorAll("[data-page]").forEach(function (b) { b.setAttribute("aria-current", String(+b.getAttribute("data-page") === i)); });
      renderPanel(); checkBadge();
    });
  }
  function undo(redo) {
    var h = D.hist[D.cur], f = D.fut[D.cur];
    if (!redo) { if (h.length < 2) return; f.push(h.pop()); } else { if (!f.length) return; h.push(f.pop()); }
    loadJSON(unpackJSON(JSON.parse(h[h.length - 1]))).then(function () { updUndo(); renderPanel(); checkBadge(); clearTimeout(asT); asT = setTimeout(autosave, 1500); });
  }

  // ── Objekte anlegen ──
  var X = function (mm) { return (mm + D.b) * U; };
  function addBg(fill) { var r = new fabric.Rect({ left: 0, top: 0, width: D.W, height: D.H, fill: fill, strokeWidth: 0, selectable: false, evented: false, hoverCursor: "default", __bg: true, name: "Hintergrund" }); r.__bg = true; D.c.add(r); D.c.moveTo(r, 0); return r; }
  // Standard-Textfarbe: hell auf dunklem Hintergrund bzw. dunklem Kleidungsstück (Textil-Designer)
  function inkFor() { if (D.tex) { var h = hexOf(D.tex.color || "#ffffff"); return (0.299 * parseInt(h.slice(1, 3), 16) + 0.587 * parseInt(h.slice(3, 5), 16) + 0.114 * parseInt(h.slice(5, 7), 16)) / 255 < 0.5 ? "#ffffff" : (D.tex.threads ? "#000000" : "#1d1d1f"); } return hexOf(bgRect().fill) === "#0a0a0f" ? "#ffffff" : "#1d1d1f"; }
  function bgRect() { return D.c.getObjects().filter(function (o) { return o.__bg; })[0] || addBg("#ffffff"); }
  function ptToU(pt) { return pt * PT * U; }
  function textObj(o) {
    return new fabric.Textbox(o.text, { left: o.left, top: o.top, width: o.width, fontFamily: o.font || "Inter", fontSize: o.fontSize, fontWeight: o.bold ? "bold" : "normal", fontStyle: o.italic ? "italic" : "normal", fill: o.color || "#000000", textAlign: o.align || "left", lineHeight: o.lh || 1.16, charSpacing: o.ls || 0, splitByGrapheme: false, objectCaching: true, minWidth: 8 });
  }
  function placeholder(x, y, w, h, label, dark) {
    var col = dark ? "rgba(255,255,255,.75)" : "rgba(10,132,255,.9)";
    var r = new fabric.Rect({ left: 0, top: 0, width: w, height: h, fill: dark ? "rgba(255,255,255,.08)" : "rgba(10,132,255,.07)", stroke: col, strokeWidth: Math.max(1, Math.min(w, h) * 0.012), strokeDashArray: [Math.max(3, w * 0.02), Math.max(2, w * 0.014)], strokeUniform: true });
    var t = new fabric.Text("+ " + (label || "Bild"), { fontFamily: "Inter", fontSize: Math.max(8, Math.min(w * 0.09, h * 0.22)), fill: col, originX: "center", originY: "center", left: w / 2, top: h / 2 });
    var g = new fabric.Group([r, t], { left: x, top: y, role: "ph", label: label || "Bild", dark: !!dark, name: (label || "Bild") + "-Platzhalter" }); g.role = "ph"; return g;
  }
  function qrObj(data, sizeU, color, transparent) {
    var q = qrcode(0, "M"); q.addData(unescape(encodeURIComponent(data))); q.make();
    var n = q.getModuleCount(), quiet = 2, tot = n + quiet * 2, d = "";
    for (var r = 0; r < n; r++) for (var cc = 0; cc < n; cc++) if (q.isDark(r, cc)) d += "M" + (cc + quiet) + " " + (r + quiet) + "h1v1h-1z";
    var path = new fabric.Path(d, { fill: color || "#000000", left: 0, top: 0, strokeWidth: 0, objectCaching: false });
    path.set({ left: quiet, top: quiet });
    var items = transparent ? [path] : [new fabric.Rect({ left: 0, top: 0, width: tot, height: tot, fill: "#ffffff", strokeWidth: 0 }), path];
    var g = new fabric.Group(items, { role: "qr", name: "QR-Code" }); var s = sizeU / tot; g.set({ scaleX: s, scaleY: s, lockUniScaling: true }); g.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false }); return g;
  }
  function elemToObj(e) {
    var o;
    if (e.t === "rect") o = new fabric.Rect({ left: X(e.x), top: X(e.y), width: e.w * U, height: e.h * U, fill: e.fill || null, stroke: e.stroke || null, strokeWidth: e.stroke ? e.sw * U : 0, rx: (e.rx || 0) * U, ry: (e.rx || 0) * U, opacity: e.opacity == null ? 1 : e.opacity, strokeUniform: true });
    else if (e.t === "circle") o = new fabric.Circle({ left: X(e.cx - e.r), top: X(e.cy - e.r), radius: e.r * U, fill: e.fill || null, stroke: e.stroke || null, strokeWidth: e.stroke ? e.sw * U : 0, opacity: e.opacity == null ? 1 : e.opacity, strokeUniform: true });
    else if (e.t === "line") o = new fabric.Line([X(e.x1), X(e.y1), X(e.x2), X(e.y2)], { stroke: e.stroke, strokeWidth: e.sw * U, strokeUniform: true });
    else if (e.t === "text") o = textObj({ text: e.text, left: X(e.x), top: X(e.y), width: e.w * U, font: e.font, fontSize: ptToU(e.size), bold: e.bold && (fontInfo(e.font) || {}).bold !== false, italic: e.italic, color: e.color, align: e.align, lh: e.lh, ls: e.ls });
    else if (e.t === "img") o = placeholder(X(e.x), X(e.y), e.w * U, e.h * U, e.label, e.dark);
    else if (e.t === "qr") { o = qrObj(e.data, e.s * U, e.color); o.set({ left: X(e.x), top: X(e.y) }); o.qr = { mode: "url", url: e.data, color: e.color || "#000000" }; }
    else if (e.t === "spot") {   // feste Sonderfarben-Form aus der Vorlage (z. B. Stanzform + Falzlinien der Gutscheinhülle): Pfad in mm (absolute M/L/C/Z), gesperrt
      var sp0 = spotOf(e.spot) || [e.spot, e.spot, "#ff00ff"], d0 = String(e.d || "").replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g, function (m, a, b) { return X(+a).toFixed(3) + " " + X(+b).toFixed(3); });
      o = new fabric.Path(d0, { fill: "", stroke: sp0[2], strokeWidth: 2, strokeUniform: true, objectCaching: false, selectable: false, evented: false, hasControls: false, lockMovementX: true, lockMovementY: true, lockScalingX: true, lockScalingY: true, lockRotation: true, hoverCursor: "default", name: e.name || sp0[1] });
      o.spot = e.spot; o.locked = true; }
    if (o && e.rot) { o.set({ angle: e.rot }); o.setCoords(); }   /* auf dem Kopf stehende Felder (Kreuzfalz, Falz oben): x/y = Ankerpunkt nach der Drehung */
    return o;
  }
  function applyTemplate(id, initial, over) {
    var ctx = { product: D.o.product.key, w: D.mm.w, h: D.mm.h, bleed: D.b, safe: D.safe, sides: D.sides, panels: D.panels, foldX: D.fold ? D.fold.x : null, cells: D.fold ? [foldCells(0), foldCells(1)] : null, round: D.round };
    if (over) { ctx.texts = over.texts; ctx.pal = over.pal; ctx.noImg = !!over.noImg; }
    var pages = PrintTemplates.build(id, ctx), all = []; pages.forEach(function (p) { all = all.concat(p); });
    return loadFontsOf(all).then(function () {
      var sc = new fabric.StaticCanvas(null, { width: D.W, height: D.H });
      D.pages = pages.map(function (els) { sc.clear(); els.forEach(function (e) { if (e.t === "bg") { var r = new fabric.Rect({ left: 0, top: 0, width: D.W, height: D.H, fill: e.fill, strokeWidth: 0, selectable: false, evented: false, hoverCursor: "default", __bg: true, name: "Hintergrund" }); r.__bg = true; sc.add(r); } else { var o = elemToObj(e); if (o) sc.add(o); } }); return sc.toJSON(PROPS); });
      sc.dispose();
      D.hist = D.pages.map(function () { return []; }); D.fut = D.pages.map(function () { return []; });
      D.dirty = !initial; return loadPage(0, true);
    });
  }
  function center(o) { o.set({ left: D.trim.x + (D.trim.w - o.getScaledWidth()) / 2, top: D.trim.y + (D.trim.h - o.getScaledHeight()) / 2 }); o.setCoords(); }
  /* Shirt-Designer: kleine Druckflächen (Brust 10 × 10 cm, Ärmel) sind im Ganz-Shirt-Bild nur briefmarkengroß – ein neues Element war dort nicht greifbar
     (Prüfung 20.11.2026). Beim Einfügen deshalb einmal auf die Druckfläche vergrößern; „Einpassen“ zeigt wieder das ganze Kleidungsstück. */
  function fitArea() { var c = D.c, cw = c.getWidth(), ch = c.getHeight(), z = Math.max(0.05, Math.min(60, Math.min(cw / (D.W * 1.9), ch / (D.H * 1.9)))); c.setViewportTransform([z, 0, 0, z, cw / 2 - D.W / 2 * z, ch / 2 - D.H / 2 * z]); D.userZoom = true; afterView(); }
  function areaTiny() { return !!D.tex && !D.userZoom && Math.min(D.W, D.H) * D.c.getZoom() < 230; }
  function addObj(o, keepPos) { if (!keepPos) center(o); D.c.add(o); D.c.setActiveObject(o); if (areaTiny()) { fitArea(); toast("Auf die Druckfläche vergrößert – „Einpassen“ unten zeigt wieder das ganze Kleidungsstück"); } D.c.requestRenderAll(); if (isTouch) setPanel("obj"); }
  var baseScale = function () { return Math.min(D.mm.w, D.mm.h) / 55; };
  function addText(kind) {
    var s = baseScale(), col = inkFor();
    if (kind === "c") { var q = { text: "DEIN TEXT IM BOGEN", r: r1(Math.min(D.mm.w, D.mm.h) * 0.45), up: true, font: "Montserrat", size: r1(11 * Math.max(0.6, s)), color: col, bold: true, italic: false, ls: 80 }; loadFont(q.font, true, false).then(function () { addObj(curveObj(q)); }); return; }
    var P = { h: ["Überschrift", 15, true, "Montserrat"], s: ["Untertitel", 9, false, "Inter"], b: ["Hier steht dein Text. Doppelt antippen zum Bearbeiten.", 7, false, "Inter"] }[kind] || ["Text", 9, false, "Inter"];
    var o = textObj({ text: window.PS_LANG && window.PS_I18N ? window.PS_I18N.t(P[0]) : P[0], left: 0, top: 0, width: D.trim.w * (kind === "b" ? 0.7 : 0.8), font: P[3], fontSize: ptToU(P[1] * Math.max(0.6, s)), bold: P[2], color: inkFor(), align: "left" });
    loadFont(P[3], P[2], false).then(function () { addObj(o); });
  }
  function addShape(k) {
    var m = Math.min(D.trim.w, D.trim.h) * 0.35, o, fill = "#0a84ff";
    if (k === "rect") o = new fabric.Rect({ width: m * 1.4, height: m, fill: fill, strokeUniform: true });
    else if (k === "round") o = new fabric.Rect({ width: m * 1.4, height: m, rx: m * 0.15, ry: m * 0.15, fill: fill, strokeUniform: true });
    else if (k === "circle") o = new fabric.Circle({ radius: m / 2, fill: fill, strokeUniform: true });
    else if (k === "tri") o = new fabric.Triangle({ width: m, height: m * 0.87, fill: fill, strokeUniform: true });
    else if (k === "star") { var pts = []; for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, r = i % 2 ? m * 0.21 : m / 2; pts.push({ x: m / 2 + r * Math.cos(a), y: m / 2 + r * Math.sin(a) }); } o = new fabric.Polygon(pts, { fill: fill, strokeUniform: true }); }
    else if (k === "line") o = new fabric.Line([0, 0, m * 1.6, 0], { stroke: "#1d1d1f", strokeWidth: 0.5 * U, strokeUniform: true });
    else if (k === "frame") o = new fabric.Rect({ width: D.saferect.w, height: D.saferect.h, fill: null, stroke: "#1d1d1f", strokeWidth: 0.4 * U, strokeUniform: true });
    else if (k === "ellipse") o = new fabric.Ellipse({ rx: m * 0.7, ry: m * 0.45, fill: fill, strokeUniform: true });
    else if (k === "poly") o = new fabric.Polygon(polyPts(6, m), { fill: fill, strokeUniform: true, poly: 6, name: "Polygon" });
    else if (SHP[k]) { o = new fabric.Path(SHP[k], { fill: fill, strokeUniform: true, name: { arrow: "Pfeil", heart: "Herz", bubble: "Sprechblase" }[k] }); o.scaleToWidth(m * (k === "arrow" ? 1.4 : 1.1)); }
    else if (k === "aline") { o = new fabric.Path("M0 20H100M84 6 100 20 84 34", { fill: null, stroke: "#1d1d1f", strokeWidth: 0.5 * U, strokeLineCap: "round", strokeLineJoin: "round", strokeUniform: true, shp: "aline", name: "Pfeillinie" }); o.scaleToWidth(m * 1.6); }
    else if (k === "dline") o = new fabric.Line([0, 0, m * 1.6, 0], { stroke: "#1d1d1f", strokeWidth: 0.5 * U, strokeDashArray: [2 * U, 1.5 * U], strokeUniform: true, name: "Gestrichelte Linie" });
    if (o) addObj(o);
  }
  function polyPts(n, m) { var pts = []; for (var i = 0; i < n; i++) { var a = 2 * Math.PI * i / n - Math.PI / 2; pts.push({ x: m / 2 * (1 + Math.cos(a)), y: m / 2 * (1 + Math.sin(a)) }); } return pts; }
  function icoD(d) { return d[2]; }
  function addIcon(i) {
    var d = ICONS[i]; if (!d) return; var solid = !!d[3], col = inkFor();
    var p = new fabric.Path(icoD(d), { fill: solid ? col : null, stroke: solid ? null : col, strokeWidth: solid ? 0 : 1.8, strokeLineCap: "round", strokeLineJoin: "round", ico: d[0], name: d[1] });
    var s = Math.min(D.trim.w, D.trim.h) * (d[0] === "rate" ? 0.5 : 0.16) / Math.max(p.width, p.height); p.set({ scaleX: s, scaleY: s }); addObj(p);
  }
  // Objekt ersetzen (gleiche Mitte, Drehung, Skalierung, Ebene)
  function replaceObj(o, n) { var c = o.getCenterPoint(); n.set({ angle: o.angle, scaleX: o.scaleX, scaleY: o.scaleY, flipX: o.flipX, flipY: o.flipY, opacity: o.opacity }); n.setPositionByOrigin(c, "center", "center"); n.setCoords(); var i = D.c.getObjects().indexOf(o); D.c.remove(o); D.c.insertAt(n, i); D.c.setActiveObject(n); D.c.requestRenderAll(); changed(); return n; }
  // Bogentext: je Buchstabe ein Text-Objekt auf einem Kreisbogen (exportiert als normale Texte mit Drehung – im PDF eingebettete Schrift)
  function curveObj(q) {
    var fs = ptToU(q.size), R = Math.max(5, +q.r || 30) * U, items = [], ws = [], tot = 0, sp = (q.ls || 0) * fs / 1000;
    Array.from(String(q.text || " ").replace(/\s+/g, " ")).forEach(function (ch) { var t = new fabric.Text(ch, { fontFamily: q.font, fontSize: fs, fontWeight: q.bold ? "bold" : "normal", fontStyle: q.italic ? "italic" : "normal", fill: q.color || "#1d1d1f", originX: "center", originY: q.up ? "bottom" : "top", objectCaching: false }); items.push(t); ws.push(t.width); tot += t.width + sp; });
    var a = -(tot - sp) / 2;
    items.forEach(function (t, i) { var phi = (a + ws[i] / 2) / R; a += ws[i] + sp;
      if (q.up) t.set({ left: R * Math.sin(phi), top: R - R * Math.cos(phi), angle: phi * 180 / Math.PI }); else t.set({ left: R * Math.sin(phi), top: -R + R * Math.cos(phi), angle: -phi * 180 / Math.PI }); });
    var g = new fabric.Group(items, { role: "curve", curve: q, name: "Bogentext" }); g.role = "curve"; g.curve = q; return g;
  }
  function updCurve(o, patch) { var q = Object.assign({}, o.curve, patch); return loadFont(q.font, q.bold, q.italic).then(function () { if (D && D.c.getObjects().indexOf(o) > -1) replaceObj(o, curveObj(q)); }); }
  // Verlauf (Koordinaten in Objekt-Einheiten → SVG <linearGradient>/<radialGradient> mit userSpaceOnUse)
  function gradOf(o, g) {
    var w = o.width || 1, h = o.height || 1, cs = g.c.map(function (c, i) { return { offset: i / (g.c.length - 1), color: hexOf(c) }; });
    if (g.t === "radial") return new fabric.Gradient({ type: "radial", gradientUnits: "pixels", coords: { x1: w / 2, y1: h / 2, r1: 0, x2: w / 2, y2: h / 2, r2: Math.max(w, h) / 2 }, colorStops: cs });
    var a = (+g.a || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), L = (Math.abs(w * ca) + Math.abs(h * sa)) / 2;
    return new fabric.Gradient({ type: "linear", gradientUnits: "pixels", coords: { x1: w / 2 - ca * L, y1: h / 2 - sa * L, x2: w / 2 + ca * L, y2: h / 2 + sa * L }, colorStops: cs });
  }
  function setGrad(o, g) { o.grad = g; o.set("fill", gradOf(o, g)); o.dirty = true; D.c.requestRenderAll(); changed(); }
  // Linienart
  function dashOf(o) { var a = o.strokeDashArray; return !a || !a.length ? "solid" : a[0] < 0.1 ? "dot" : "dash"; }
  function setDash(o, k) { var w = Math.max(o.strokeWidth || 0, 0.5); o.set({ strokeDashArray: k === "dash" ? [w * 3, w * 2] : k === "dot" ? [0.01, w * 2] : null, strokeLineCap: k === "dot" || o.shp === "aline" ? "round" : "butt" }); }
  function ratioCtl(o) { var v = !o.ratio; o.setControlsVisibility({ mt: v, mb: v, ml: v, mr: v }); }
  // Bild-Maske als clipPath (Objekt-Koordinaten, Mitte = 0/0) → SVG <clipPath>
  function applyMask(o) {
    var k = o.mask, w = o.width, h = o.height, m = Math.min(w, h), b = { originX: "center", originY: "center", left: 0, top: 0 }, cp = null;
    if (k === "circle") cp = new fabric.Circle(Object.assign({ radius: m / 2 }, b));
    else if (k === "ellipse") cp = new fabric.Ellipse(Object.assign({ rx: w / 2, ry: h / 2 }, b));
    else if (k === "round") cp = new fabric.Rect(Object.assign({ width: w, height: h, rx: m * 0.12, ry: m * 0.12 }, b));
    else if (k === "star") { var pts = []; for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, r = i % 2 ? m * 0.21 : m / 2; pts.push({ x: r * Math.cos(a), y: r * Math.sin(a) }); } cp = new fabric.Polygon(pts, b); }
    o.set("clipPath", cp); o.dirty = true;
  }
  // Bildfilter in die Pixel rechnen (vom Original aus) – das PDF bekommt ein normales JPG/PNG, keine SVG-Filter
  function bakeFx(o) {
    var fx = o.fx || {}, src = o.osrc || o.getSrc(); if (!o.osrc) o.osrc = src;
    return new Promise(function (res, rej) { var im = new Image(); im.onerror = function () { rej(new Error("Bild konnte nicht bearbeitet werden")); }; im.onload = function () {
      var url = src, w0 = o.width, h0 = o.height;
      if (fx.gray || fx.sepia || fx.b || fx.c || fx.s) {
        var cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight; var x = cv.getContext("2d"); x.drawImage(im, 0, 0);
        var d = x.getImageData(0, 0, cv.width, cv.height), p = d.data, br = (fx.b || 0) * 1.28, C = (fx.c || 0) * 1.28, cf = 259 * (C + 255) / (255 * (259 - C)), sat = 1 + (fx.s || 0) / 100;
        for (var i = 0; i < p.length; i += 4) { var r = cf * (p[i] + br - 128) + 128, g = cf * (p[i + 1] + br - 128) + 128, b = cf * (p[i + 2] + br - 128) + 128, l = 0.299 * r + 0.587 * g + 0.114 * b;
          r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
          if (fx.gray) { l = 0.299 * r + 0.587 * g + 0.114 * b; r = g = b = l; }
          if (fx.sepia) { var r0 = r, g0 = g; r = 0.393 * r0 + 0.769 * g0 + 0.189 * b; g = 0.349 * r0 + 0.686 * g0 + 0.168 * b; b = 0.272 * r0 + 0.534 * g0 + 0.131 * b; }
          p[i] = r; p[i + 1] = g; p[i + 2] = b; }
        x.putImageData(d, 0, 0); url = /^data:image\/png/.test(src) ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", 0.95);
      }
      o.setSrc(url, function () { o.set({ width: w0, height: h0, dirty: true }); o.setCoords(); res(); });
    }; im.src = src; });
  }
  function runFx(o) { busy("Bild wird bearbeitet …"); D.fxP = (D.fxP || Promise.resolve()).then(function () { return bakeFx(o); }).then(function () { busy(false); if (!D) return; D.c.requestRenderAll(); changed(); renderPanel(); }, function (e) { busy(false); toast(e.message, true); }); }
  // Zuschneiden: ganzes Bild abgedunkelt zeigen, Rahmen frei ziehen, übernehmen → cropX/cropY/width/height (echter Zuschnitt)
  function cropStart() {
    var o = act(); if (!o || o.type !== "image" || !o.nat || D.crop) return;
    if (Math.round(o.angle || 0) % 360) { toast("Zum Zuschneiden bitte zuerst die Drehung auf 0° stellen – oder die Prozent-Felder nutzen.", true); return; }
    var sx = o.scaleX, sy = o.scaleY, fl = o.left - (o.flipX ? o.nat.w - o.cropX - o.width : o.cropX) * sx, ft = o.top - (o.flipY ? o.nat.h - o.cropY - o.height : o.cropY) * sy;
    var r = new fabric.Rect({ left: o.left, top: o.top, width: o.width * sx, height: o.height * sy, fill: "rgba(255,255,255,0.01)", strokeWidth: 0, lockRotation: true, excludeFromExport: true, cornerColor: "#ff2d92", borderColor: "#ff2d92", cornerStrokeColor: "#ff2d92" }); r.__tmp = true; r.setControlsVisibility({ mtr: false });
    D.crop = { o: o, r: r, fl: fl, ft: ft, s: { cropX: o.cropX, cropY: o.cropY, width: o.width, height: o.height, left: o.left, top: o.top, opacity: o.opacity, clipPath: o.clipPath } };
    o.set({ cropX: 0, cropY: 0, width: o.nat.w, height: o.nat.h, left: fl, top: ft, clipPath: null, selectable: false, evented: false }); o.setCoords();
    D.c.uniformScaling = false; D.c.add(r); D.c.setActiveObject(r); D.c.requestRenderAll(); setPanel("obj");
  }
  function cropEnd(ok) {
    var C = D.crop; if (!C) return; D.crop = null; var o = C.o, r = C.r, sx = o.scaleX, sy = o.scaleY;
    D.c.uniformScaling = true; D.c.remove(r); o.set({ selectable: true, evented: true });
    var x0 = Math.max(C.fl, r.left), y0 = Math.max(C.ft, r.top), x1 = Math.min(C.fl + o.nat.w * sx, r.left + r.width * r.scaleX), y1 = Math.min(C.ft + o.nat.h * sy, r.top + r.height * r.scaleY);
    if (ok && x1 - x0 > 2 && y1 - y0 > 2) { var cw = (x1 - x0) / sx, ch = (y1 - y0) / sy, dx = (x0 - C.fl) / sx, dy = (y0 - C.ft) / sy;
      o.set({ cropX: o.flipX ? o.nat.w - dx - cw : dx, cropY: o.flipY ? o.nat.h - dy - ch : dy, width: cw, height: ch, left: x0, top: y0 }); if (o.mask) applyMask(o); }
    else o.set(C.s);
    o.setCoords(); D.c.setActiveObject(o); D.c.requestRenderAll(); changed(); renderPanel();
  }
  function addImage(file, opt) {
    opt = opt || {};
    return readImage(file).then(function (im) { return new Promise(function (res) { fabric.Image.fromURL(im.src, function (img) {
      img.set({ nat: { w: im.w, h: im.h }, name: opt.name || file.name.replace(/\.[^.]+$/, "").slice(0, 30) || "Bild" });
      var ph = opt.ph, T = D.trim;
      if (opt.bg) { var s = Math.max(D.W / im.w, D.H / im.h); img.set({ scaleX: s, scaleY: s, left: (D.W - im.w * s) / 2, top: (D.H - im.h * s) / 2, role: "bgimg", name: "Hintergrundbild" }); D.c.add(img); D.c.moveTo(img, 1); }
      else if (ph) { var pb = ph.getBoundingRect(true, true), s2 = Math.max(pb.width / im.w, pb.height / im.h); img.set({ scaleX: s2, scaleY: s2 });
        // in den Platzhalter einpassen (Rest zuschneiden)
        var cw = pb.width / s2, ch = pb.height / s2; img.set({ cropX: (im.w - cw) / 2, cropY: (im.h - ch) / 2, width: cw, height: ch, left: pb.left, top: pb.top });
        var idx = D.c.getObjects().indexOf(ph); D.c.remove(ph); D.c.insertAt(img, idx); }
      else { var s3 = Math.min(T.w * (opt.fit ? 1 : 0.6) / im.w, T.h * (opt.fit ? 1 : 0.6) / im.h); img.set({ scaleX: s3, scaleY: s3 }); center(img); D.c.add(img); }
      img.setCoords(); D.c.setActiveObject(img); D.c.requestRenderAll(); changed();
      if (im.scaled) toast("Sehr großes Bild – auf " + im.w + " × " + im.h + " px verkleinert (reicht für scharfen Druck).");
      if (im.vec) toast(im.vec + (im.pages > 1 ? " (Seite 1 von " + im.pages + ")" : "") + " in hoher Auflösung übernommen – transparenter Hintergrund bleibt erhalten.");
      var dpi = dpiOf(img); if (dpi < 250) toast("Achtung: Bild hat bei dieser Größe nur " + dpi + " dpi – kleiner platzieren oder größeres Bild verwenden.", true);
      res(img); }); }); }).catch(function (e) { toast(e.message, true); });
  }
  function dpiOf(o) { if (!o || o.type !== "image") return 0; var wmm = o.getScaledWidth() / U, hmm = o.getScaledHeight() / U; return Math.round(Math.min(o.width / (wmm / 25.4), o.height / (hmm / 25.4))); }

  // ── Auswahl & Eigenschaften ──
  function act() { return D.c.getActiveObject(); }
  function onSel() { if (D.crop && act() !== D.crop.r) { cropEnd(true); return; } var o = act(); var mb = D.root.querySelector('.pd-mbar [data-tool="obj"]'); if (mb) mb.hidden = !o; var qa = D.root.querySelector(".pd-qa"); if (qa) { qa.hidden = !(o && isTouch); qaPlace(qa); } if (o) { if (!isTouch || D.root.classList.contains("sheet-on")) setPanel("obj"); } else if (D.panel === "obj") setPanel(isTouch ? null : D.tex ? "text" : "tpl"); else renderPanel(); }
  function setPanel(p) {
    D.panel = p; D.root.querySelectorAll("[data-tool]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-tool") === p)); });
    D.root.classList.toggle("sheet-on", !!p && isTouch); if (!p && isTouch) { D.P.innerHTML = ""; peekEnd(); return; }
    renderPanel(); if (isTouch && p) requestAnimationFrame(peek);
  }
  /* Handy (Simon 11.12.2026): Schnellleiste immer knapp über der Zoom-Leiste; offenes Bearbeiten-Blatt verdeckt die Seite nicht –
     die Ansicht rückt in den freien Bereich darüber und springt beim Schließen zurück */
  function qaPlace(qa) { if (!qa || qa.hidden) return; var z = D.root.querySelector(".pd-zoom"), r = D.root.getBoundingClientRect(); if (!z || !z.offsetHeight) return; qa.style.bottom = Math.max(8, Math.round(r.bottom - z.getBoundingClientRect().top + 10)) + "px"; }
  function peek() {
    var c = D.c, P = D.root.querySelector(".pd-props"); if (!c || !P || !D.root.classList.contains("sheet-on")) return;
    var cr = D.cv.getBoundingClientRect(), sheetTop = window.innerHeight - P.offsetHeight, H = Math.min(cr.bottom, sheetTop) - cr.top - 8, cw = c.getWidth(); if (H < 110 || H >= c.getHeight() - 20) return;
    if (!D.peekV) D.peekV = { v: c.viewportTransform.slice(), u: D.userZoom };
    var pad = 14, B = D.tex ? garmentBox() : { x: 0, y: 0, w: D.W, h: D.H }, z = Math.max(0.05, Math.min((cw - pad * 2) / B.w, (H - pad * 2) / B.h)), o = act();
    var v = [z, 0, 0, z, (cw - B.w * z) / 2 - B.x * z, (H - B.h * z) / 2 - B.y * z];
    if (o) { var b = o.getBoundingRect(true, true);   // gewähltes Element zu klein (z. B. am Roll-up)? dann näher heran, Element mittig im freien Bereich
      if (b.width * z < 70 && b.height * z < 28) { z = Math.max(0.05, Math.min(60, Math.min(cw / Math.max(1, b.width * 2.2), H / Math.max(1, b.height * 3)))); v = [z, 0, 0, z, cw / 2 - (b.left + b.width / 2) * z, H / 2 - (b.top + b.height / 2) * z]; } }
    c.setViewportTransform(v); afterView();
  }
  function peekEnd() { var s = D.peekV; D.peekV = null; if (!s || !D.c) return; D.c.setViewportTransform(s.v); D.userZoom = s.u; afterView(); }
  function colorRow(key, cur, label) {
    var b = brand(), h = hexOf(cur);
    if (D.tex && D.tex.threads) return '<div class="pd-sec"><h4>' + esc(label) + ' · Garnfarbe</h4><div class="pd-col">' + D.tex.threads.map(function (t) { var c = t[0].toLowerCase(); return '<button type="button" class="pd-sw" style="background:' + c + '" data-sw="' + key + "|" + c + '" title="' + esc(t[1] + " (" + t[2] + ")") + '" aria-label="Garnfarbe ' + esc(t[1]) + '" aria-pressed="' + (c === h) + '"></button>'; }).join("") +
      '</div><p class="pd-muted" style="margin:6px 0 0">Gestickt wird mit 15 Stickgarnen – höchstens 6 Farben je Position.</p></div>';
    var sw = function (list, nm) { return list.map(function (c) { return '<button type="button" class="pd-sw" style="background:' + c + '" data-sw="' + key + "|" + c + '" aria-label="' + nm + " " + c + '" aria-pressed="' + (c === h) + '"></button>'; }).join(""); }, rc = recent();
    return '<div class="pd-sec"><h4>' + esc(label) + '</h4><div class="pd-col"><input type="color" data-color="' + key + '" value="' + h + '" aria-label="' + esc(label) + '"><input class="pd-in" style="width:96px" data-hex="' + key + '" value="' + h + '" maxlength="7" aria-label="Hex-Farbcode">' +
      (window.EyeDropper ? '<button type="button" class="pd-ib" data-a="eye:' + key + '" title="Farbe vom Bildschirm aufnehmen (Pipette)" aria-label="Pipette">' + svgI("pip") + "</button>" : "") + sw(SW, "Farbe") +
      (rc.length ? '<span class="pd-muted" style="width:100%">Zuletzt verwendet</span>' + sw(rc, "Zuletzt verwendet") : "") +
      '<span class="pd-muted" style="width:100%">Drucksicher (CMYK)</span>' + sw(CMYKS, "Druckfarbe") +
      (b.colors.length ? '<span class="pd-muted" style="width:100%">Markenfarben</span>' + sw(b.colors, "Markenfarbe") : "") + "</div>" +
      (cur && vivid(cur) ? '<div class="pd-warn">Sehr leuchtende Bildschirmfarbe – im Druck (CMYK) wirkt sie etwas matter.</div>' : "") + "</div>";
  }
  var TITLES = { prod: "Produkt, Farbe & Größen", tpl: "Vorlagen", text: "Text", img: "Bilder & Logo", shape: "Formen & Linien", spot: "Schnitt, Falz & Sonderfarben", qr: "QR-Code", bg: "Hintergrund", layers: "Ebenen", brand: "Marke", check: "Druckdaten-Check", obj: "Bearbeiten" };
  function renderPanel() {
    if (!D || !D.panel) return; if ((D.tex && (D.panel === "tpl" || D.panel === "bg")) || (D.panel === "tpl" && !hasTpl()) || (D.panel === "prod" && !(D.tex && D.o.texSide))) D.panel = "text"; var p = D.panel, h = "";   // Textil: keine Papier-Vorlagen/Hintergründe
    D.root.querySelector("#pdPT").textContent = TITLES[p] || "";
    if (p === "tpl") {
      var AI = window.PrintShop && window.PrintShop.ai;
      h = (AI ? '<div class="pd-sec pd-ai"><h4>✨ KI-Assistent</h4><p class="pd-muted">Beschreib kurz, was du brauchst – die KI schlägt Texte, Vorlage und Farben vor. Alles bleibt danach frei anpassbar.</p>' +
        '<textarea class="pd-in" id="pdAiQ" rows="4" maxlength="700" placeholder="z. B. Flyer für unser Sommerfest am 12. Juli ab 17 Uhr am Dorfplatz Gaschurn, Eintritt frei, Live-Musik – fröhlich und bunt">' + esc(D.aiQ || "") + '</textarea>' +
        '<button type="button" class="ps-btn primary" data-a="ai"' + (D.aiBusy ? " disabled" : "") + ">" + (D.aiBusy ? '<span class="ps-spin"></span> Entwirft …' : "Vorschlag erstellen") + "</button>" +
        (D.aiTip ? '<p class="pd-ai-tip"><b>Tipp:</b> ' + esc(D.aiTip) + "</p>" : "") + (D.aiErr ? '<p class="pd-ai-err">' + esc(D.aiErr) + "</p>" : "") + "</div>" : "") +
        '<div class="pd-sec"><h4>Vorlagen für ' + esc(D.o.product.title) + '</h4><p class="pd-muted">Alle Texte, Farben und Bilder sind anpassbar. Eine Vorlage ersetzt die aktuelle Gestaltung.</p><div class="pd-tpls" id="pdTpls">' +
        PrintTemplates.list(D.o.product.key).map(function (t) { return '<button type="button" class="pd-tpl" data-tpl="' + t.id + '"><canvas width="10" height="10" data-thumb="' + t.id + '"></canvas><span>' + esc(t.name) + "</span></button>"; }).join("") +
        '</div><button type="button" class="ps-btn small" data-a="blank">Leere Seite</button></div>' + pagesHtml();
      D.P.innerHTML = h; thumbs(); return;
    }
    if (p === "text") h = '<div class="pd-sec"><h4>Text hinzufügen</h4><button type="button" class="ps-btn" data-a="t:h" style="font-family:Montserrat;font-weight:700;font-size:20px;justify-content:flex-start">Überschrift</button><button type="button" class="ps-btn" data-a="t:s" style="justify-content:flex-start">Untertitel</button><button type="button" class="ps-btn small" data-a="t:b" style="justify-content:flex-start">Fließtext</button><button type="button" class="ps-btn small" data-a="t:c" style="justify-content:flex-start">Bogentext</button><p class="pd-muted">Tipp: Doppelklick bzw. doppelt antippen, um direkt im Text zu schreiben.</p></div>';
    else if (p === "img") { var ph = act() && act().role === "ph"; h = '<div class="pd-sec"><h4>Bild oder Logo</h4><button type="button" class="ps-btn primary" data-a="img:add">' + (ph ? "Bild in Platzhalter einsetzen" : "Bild hochladen") + '</button><button type="button" class="ps-btn small" data-a="img:bg">Als Hintergrundbild (randlos)</button><p class="pd-muted">JPG, PNG, SVG oder PDF (Logos am besten als SVG oder PDF, sonst als PNG mit transparentem Hintergrund). Für scharfen Druck mindestens 250–300 dpi in Druckgröße – wir zeigen dir die Auflösung an.</p>' + (brand().logo ? '<button type="button" class="ps-btn small" data-a="brand:logoins">Gespeichertes Logo einfügen</button>' : "") + "</div>"; }
    else if (p === "shape") h = '<div class="pd-sec"><h4>Formen &amp; Linien</h4><div class="pd-btns pd-icons">' + SHAPES.map(function (s) { return '<button type="button" class="pd-ib" data-a="sh:' + s[0] + '" title="' + s[1] + '" aria-label="' + s[1] + '">' + svgP(s[2]) + "</button>"; }).join("") + "</div></div>" +
      '<div class="pd-sec"><h4>Icons</h4><div class="pd-btns pd-icons">' + ICONS.map(function (d, i) { return '<button type="button" class="pd-ib" data-a="ico:' + i + '" title="' + d[1] + '" aria-label="Icon ' + d[1] + '">' + svgP('<path d="' + d[2] + '"/>', d[3]).replace('viewBox="0 0 24 24"', d[0] === "rate" ? 'viewBox="-1 -26 64 64"' : 'viewBox="0 0 24 24"') + "</button>"; }).join("") + '</div><p class="pd-muted">Icons sind Vektoren – Farbe und Größe frei änderbar, gestochen scharf im Druck.</p></div>';
    else if (p === "spot") h = spotPanel();
    else if (p === "qr") { var q = (act() && act().role === "qr" && act().qr) || D.qrDraft || { mode: "url", url: "https://", color: "#000000" };
      h = '<div class="pd-sec"><h4>QR-Code</h4><div class="ps-seg" role="group"><button type="button" data-qrm="url" aria-pressed="' + (q.mode === "url") + '">Link</button><button type="button" data-qrm="vcard" aria-pressed="' + (q.mode === "vcard") + '">Visitenkarte</button><button type="button" data-qrm="text" aria-pressed="' + (q.mode === "text") + '">Text</button></div>' +
        (q.mode === "url" ? '<label class="pd-lbl">Adresse<input class="pd-in" data-qr="url" value="' + esc(q.url || "https://") + '" inputmode="url"></label>' :
          q.mode === "vcard" ? ["fn:Name", "org:Firma", "tel:Telefon", "email:E-Mail", "web:Website", "adr:Adresse"].map(function (f) { var k = f.split(":"); return '<label class="pd-lbl">' + k[1] + '<input class="pd-in" data-qr="' + k[0] + '" value="' + esc(q[k[0]] || "") + '"></label>'; }).join("") :
          '<label class="pd-lbl">Text<textarea class="pd-in" data-qr="text">' + esc(q.text || "") + "</textarea></label>") +
        (D.tex && D.tex.threads ? '<label class="pd-lbl">Garnfarbe<select class="pd-in" data-qr="color">' + D.tex.threads.map(function (t) { var c = t[0].toLowerCase(); return '<option value="' + c + '"' + (c === threadOf(q.color) ? " selected" : "") + ">" + esc(t[1]) + "</option>"; }).join("") + "</select></label>" : '<label class="pd-lbl">Farbe<input type="color" data-qr="color" value="' + hexOf(q.color) + '"></label>') + '<button type="button" class="ps-btn primary" data-a="qr:make">' + (act() && act().role === "qr" ? "QR-Code aktualisieren" : "QR-Code einfügen") + '</button><p class="pd-muted">Für sicheres Scannen mindestens 15 × 15 mm groß drucken und dunkel auf hell.</p></div>'; D.qrDraft = q; }
    else if (p === "bg") { var bg = bgRect(); h = gradUI("bg", bg.grad) + (bg.grad ? "" : colorRow("bg", bg.fill, "Hintergrundfarbe (randlos inkl. Beschnitt)")) + '<div class="pd-sec"><h4>Hintergrundbild</h4><button type="button" class="ps-btn small" data-a="img:bg">Bild als Hintergrund</button>' + (D.c.getObjects().some(function (o) { return o.role === "bgimg"; }) ? '<button type="button" class="ps-btn small" data-a="bgimg:del">Hintergrundbild entfernen</button>' : "") + "</div>"; }
    else if (p === "layers") {
      var objs = D.c.getObjects().filter(function (o) { return !o.__bg; }).reverse(), a = act();
      h = pagesHtml() + '<div class="pd-sec"><h4>Ebenen (oben = vorne)</h4><div class="pd-layers">' + (objs.length ? objs.map(function (o) { var i = D.c.getObjects().indexOf(o), sel = a && (a === o || (a.contains && a.contains(o)));
        return '<div class="pd-layer' + (o.visible ? "" : " hid") + '" aria-selected="' + !!sel + '"><span class="nm" data-lsel="' + i + '">' + esc(nameOf(o)) + '</span><button type="button" class="pd-ib" data-lvis="' + i + '" aria-label="' + (o.visible ? "Ausblenden" : "Einblenden") + '">' + svgI(o.visible ? "eye" : "eyeoff") + '</button><button type="button" class="pd-ib" data-llock="' + i + '" aria-label="' + (o.locked ? "Entsperren" : "Sperren") + '">' + svgI(o.locked ? "lock" : "unlock") + '</button><button type="button" class="pd-ib" data-lup="' + i + '" aria-label="Nach vorne">' + svgI("up") + '</button><button type="button" class="pd-ib" data-ldown="' + i + '" aria-label="Nach hinten">' + svgI("down") + "</button></div>"; }).join("") : '<p class="pd-muted">Noch keine Elemente.</p>') + "</div></div>";
    }
    else if (p === "brand") { var bk = brand();
      h = '<div class="pd-sec"><h4>Markenfarben</h4><div class="pd-col">' + bk.colors.map(function (c, i) { return '<button type="button" class="pd-sw" style="background:' + c + '" data-bdel="' + i + '" title="Entfernen" aria-label="Markenfarbe ' + c + ' entfernen"></button>'; }).join("") + '<input type="color" id="pdBrandC" value="#0a84ff" aria-label="Farbe wählen"><button type="button" class="ps-btn small" data-a="brand:add">Farbe speichern</button></div>' +
        '<h4 style="margin-top:8px">Logo</h4>' + (bk.logo ? '<img src="' + bk.logo + '" alt="Gespeichertes Logo" style="max-width:160px;max-height:80px;background:#fff;border-radius:8px;padding:6px"><div class="pd-row"><button type="button" class="ps-btn small" data-a="brand:logoins">Einfügen</button><button type="button" class="ps-btn small" data-a="brand:logodel">Entfernen</button></div>' : "") +
        '<button type="button" class="ps-btn small" data-a="brand:logo">' + (bk.logo ? "Anderes Logo speichern" : "Logo hochladen & merken") + '</button><p class="pd-muted">Markenfarben und Logo werden nur in diesem Browser gespeichert (nicht auf unserem Server).</p></div>'; }
    else if (p === "check") h = checkHtml(issues(D.cur)) + '<div class="pd-sec"><div class="pd-row"><button type="button" class="ps-btn small" data-a="preview">Vorschau</button><button type="button" class="ps-btn small" data-a="savelink">Entwurf per Link speichern</button><button type="button" class="ps-btn small" data-a="help">Hilfe</button></div></div>';
    else if (p === "obj") h = objPanel();
    else if (p === "prod") h = '<div class="pd-texside" id="pdTexSide"></div>';
    D.P.innerHTML = h;
    if (p === "prod" && D.o.texSide) D.o.texSide(D.P.querySelector("#pdTexSide"), texApi());
  }
  function sideName(i) { if (D.tex && D.tex.pages[i]) return String(D.tex.pages[i].title || "Seite " + (i + 1)); return ((D.fold || D.o.product.key === "folder") ? ["Außenseite", "Innenseite"] : ["Vorderseite", "Rückseite"])[i]; }
  function pagesHtml() { if (D.sides < 2) return ""; var t = D.cur ? 0 : 1; return '<div class="pd-sec"><h4>Seiten</h4><div class="pd-row"><button type="button" class="ps-btn small" data-a="pg:dup">Seite duplizieren → ' + sideName(t) + '</button><button type="button" class="ps-btn small" data-a="pg:swap">Seiten tauschen</button></div></div>'; }
  // Caps: jede Farbe auf das nächste Printful-Stickgarn
  function threadOf(c) { if (!D || !D.tex || !D.tex.threads || typeof c !== "string" || !c || c === "transparent" || /rgba\([^)]*,\s*0\)/.test(c)) return c; var h = hexOf(c), r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16), best = h, bd = 1e9;
    D.tex.threads.forEach(function (t) { var x = t[0].replace("#", ""), dr = r - parseInt(x.slice(0, 2), 16), dg = g - parseInt(x.slice(2, 4), 16), db = b - parseInt(x.slice(4, 6), 16), dd = 2 * dr * dr + 4 * dg * dg + 3 * db * db; if (dd < bd) { bd = dd; best = t[0].toLowerCase(); } }); return best; }
  function threadSnap(o) { if (!o || !D || !D.tex || !D.tex.threads || o.__bg || o.type === "image") return; if (o.type === "group" && o.getObjects) { o.getObjects().forEach(threadSnap); return; }
    var ch = {}; if (typeof o.fill === "string" && o.fill && threadOf(o.fill) !== o.fill) ch.fill = threadOf(o.fill); if (typeof o.stroke === "string" && o.stroke && threadOf(o.stroke) !== o.stroke) ch.stroke = threadOf(o.stroke); if (o.fill && typeof o.fill === "object") ch.fill = threadOf("#000000");
    if (Object.keys(ch).length) o.set(ch); }
  function gradUI(pre, g) {
    if (D.tex && D.tex.threads) return "";   // Stick: keine Farbverläufe
    var t = g ? g.t : "solid";
    return '<div class="pd-sec"><h4>' + (pre === "bg" ? "Hintergrund" : "Füllung") + '</h4><div class="ps-seg pd-seg" role="group" aria-label="Füllart">' + [["solid", "Einfarbig"], ["linear", "Verlauf"], ["radial", "Radial"]].map(function (x) { return '<button type="button" data-a="gm:' + pre + "|" + x[0] + '" aria-pressed="' + (t === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      (g ? '<div class="pd-col">' + g.c.map(function (c, i) { return '<label class="pd-lbl" style="flex:0 0 auto">Farbe ' + (i + 1) + '<input type="color" data-gc="' + pre + "|" + i + '" value="' + hexOf(c) + '"></label>'; }).join("") +
        '<button type="button" class="ps-btn small" data-a="gn:' + pre + '">' + (g.c.length < 3 ? "+ 3. Farbe" : "− 3. Farbe") + "</button></div>" +
        (g.t === "linear" ? '<label class="pd-lbl">Winkel <span>' + Math.round(g.a) + '°</span><input type="range" min="0" max="360" step="5" data-ga="' + pre + '" value="' + g.a + '"></label>' : "") : "") + "</div>";
  }
  function nameOf(o) { if (o.role === "curve") return "Bogentext: " + String((o.curve || {}).text || "").slice(0, 22); if (o.role === "ph") return "Platzhalter: " + (o.label || "Bild"); if (o.role === "qr") return "QR-Code"; if (o.role === "bgimg") return "Hintergrundbild"; if (o.type === "textbox") return "Text: " + String(o.text).split("\n")[0].slice(0, 26); if (o.type === "image") return o.name || "Bild"; if (o.type === "group") return o.name || "Gruppe"; return o.name || ({ rect: "Rechteck", circle: "Kreis", triangle: "Dreieck", polygon: o.poly ? "Polygon" : "Stern", line: "Linie", ellipse: "Ellipse" }[o.type] || "Form"); }
  function num(k, v, lbl, step, unit) { return '<label class="pd-lbl">' + lbl + '<input class="pd-in num" type="number" inputmode="decimal" step="' + (step || 0.5) + '" data-num="' + k + '" value="' + v + '"' + (unit ? ' aria-label="' + lbl + " in " + unit + '"' : "") + "></label>"; }
  function objPanel() {
    if (D.crop) return '<div class="pd-sec"><h4>Zuschneiden</h4><p class="pd-muted">Ziehe den magentafarbenen Rahmen auf den gewünschten Bildausschnitt. Enter übernimmt, Esc bricht ab.</p><div class="pd-row"><button type="button" class="ps-btn small" data-a="crop:no">Abbrechen</button><button type="button" class="ps-btn small primary" data-a="crop:ok">Übernehmen</button></div></div>';
    var o = act(); if (!o) return '<p class="pd-muted">Nichts ausgewählt.</p>';
    var multi = o.type === "activeSelection", br = o.getBoundingRect(true, true), h = "";
    if (o.locked) return '<div class="pd-sec"><h4>' + esc(nameOf(o)) + '</h4><p class="pd-muted">Dieses Element ist gesperrt.</p><button type="button" class="ps-btn" data-a="unlock">Entsperren</button></div>';
    if (o.type === "textbox") {
      var fi = fontInfo(o.fontFamily) || { bold: true, italic: true };
      h += '<div class="pd-sec"><h4>Text</h4><textarea class="pd-in" id="pdTA" aria-label="Text bearbeiten">' + esc(o.text) + "</textarea></div>" +
        '<div class="pd-sec"><h4>Schrift</h4><div class="pd-fontsel" role="listbox" aria-label="Schriftart">' + FONTS.map(function (f) { return '<button type="button" role="option" data-font="' + esc(f.family) + '" style="font-family:\'' + esc(f.family) + '\'" aria-pressed="' + (f.family === o.fontFamily) + '">' + esc(f.family) + "</button>"; }).join("") + "</div>" +
        '<div class="pd-row">' + num("fontSize", r1(o.fontSize * (o.scaleY || 1) / U / PT), "Größe (pt)", 0.5) + '<button type="button" class="pd-ib" data-a="bold" aria-pressed="' + (o.fontWeight === "bold") + '"' + (fi.bold ? "" : " disabled") + ' style="font-weight:800" aria-label="Fett">B</button><button type="button" class="pd-ib" data-a="italic" aria-pressed="' + (o.fontStyle === "italic") + '"' + (fi.italic ? "" : " disabled") + ' style="font-style:italic;font-family:serif" aria-label="Kursiv">I</button><button type="button" class="pd-ib" data-a="upper" aria-label="GROSSBUCHSTABEN">Aa</button><button type="button" class="pd-ib" data-a="under" aria-pressed="' + !!o.underline + '" title="Unterstrichen" aria-label="Unterstrichen">' + svgI("ul") + '</button><button type="button" class="pd-ib" data-a="strike" aria-pressed="' + !!o.linethrough + '" title="Durchgestrichen" aria-label="Durchgestrichen">' + svgI("st") + "</button></div>" +
        '<label class="pd-lbl">Schriftgröße <span>' + r1(o.fontSize * (o.scaleY || 1) / U / PT) + ' pt</span><input type="range" min="4" max="120" step="0.5" data-range="fontPt" value="' + r1(o.fontSize * (o.scaleY || 1) / U / PT) + '"></label>' +
        '<div class="pd-row">' + [["left", "tl"], ["center", "tc"], ["right", "tr"], ["justify", "tj"]].map(function (a) { return '<button type="button" class="pd-ib" data-align="' + a[0] + '" aria-pressed="' + (o.textAlign === a[0]) + '" aria-label="Ausrichtung ' + a[0] + '">' + svgI(a[1]) + "</button>"; }).join("") + "</div>" +
        '<label class="pd-lbl">Zeichenabstand <span>' + Math.round(o.charSpacing) + '</span><input type="range" min="-100" max="800" step="10" data-range="charSpacing" value="' + o.charSpacing + '"></label>' +
        '<label class="pd-lbl">Zeilenabstand <span>' + r1(o.lineHeight) + '</span><input type="range" min="0.7" max="2.5" step="0.05" data-range="lineHeight" value="' + o.lineHeight + '"></label>' +
        (o.fontSize * (o.scaleY || 1) / U / PT < 5.5 ? '<div class="pd-warn">Sehr kleine Schrift (unter 6 pt) ist im Druck schwer lesbar.</div>' : "") + '<button type="button" class="ps-btn small" data-a="tocurve">In Bogentext umwandeln</button></div>' + colorRow("fill", o.fill, "Textfarbe") +
        colorRow("stroke", o.stroke || "#000000", "Kontur") + '<div class="pd-row">' + num("strokeWidth", o.stroke ? r1((o.strokeWidth || 0) / U * 100) / 100 : 0, "Kontur (mm)", 0.05) + '<button type="button" class="ps-btn small" data-a="nostroke">Ohne Kontur</button></div>' +
        '<div class="pd-sec"><h4>Text-Box</h4><div class="pd-row"><button type="button" class="ps-btn small" data-a="box" aria-pressed="' + !!o.boxBg + '">' + (o.boxBg ? "Box entfernen" : "Hintergrund-Box") + "</button></div>" +
        (o.boxBg ? '<div class="pd-row">' + num("boxp", r1(o.boxBg.p / U), "Innenabstand (mm)", 0.5) + num("boxr", r1(o.boxBg.r / U), "Radius (mm)", 0.5) + "</div></div>" + colorRow("boxc", o.boxBg.c, "Box-Farbe") : "</div>");
    } else if (o.role === "curve") {
      var q = o.curve || {}, cfi = fontInfo(q.font) || { bold: true, italic: true };
      h += '<div class="pd-sec"><h4>Bogentext</h4><input class="pd-in" data-cvt value="' + esc(q.text) + '" aria-label="Text (Bogen)"><div class="ps-seg pd-seg" role="group" aria-label="Richtung"><button type="button" data-a="cv:up" aria-pressed="' + !!q.up + '">Bogen oben</button><button type="button" data-a="cv:down" aria-pressed="' + !q.up + '">Bogen unten</button></div>' +
        '<label class="pd-lbl">Radius <span>' + q.r + ' mm</span><input type="range" min="8" max="400" step="1" data-cvr value="' + q.r + '"></label><label class="pd-lbl">Zeichenabstand <span>' + (q.ls || 0) + '</span><input type="range" min="-100" max="800" step="10" data-cvls value="' + (q.ls || 0) + '"></label>' +
        '<div class="pd-row">' + num("cvsize", q.size, "Größe (pt)", 0.5) + '<button type="button" class="pd-ib" data-a="bold" aria-pressed="' + !!q.bold + '"' + (cfi.bold ? "" : " disabled") + ' style="font-weight:800" aria-label="Fett">B</button><button type="button" class="pd-ib" data-a="italic" aria-pressed="' + !!q.italic + '"' + (cfi.italic ? "" : " disabled") + ' style="font-style:italic;font-family:serif" aria-label="Kursiv">I</button></div>' +
        '<div class="pd-fontsel" role="listbox" aria-label="Schriftart">' + FONTS.map(function (f) { return '<button type="button" role="option" data-font="' + esc(f.family) + '" style="font-family:\'' + esc(f.family) + '\'" aria-pressed="' + (f.family === q.font) + '">' + esc(f.family) + "</button>"; }).join("") + "</div></div>" + colorRow("fill", q.color, "Textfarbe");
    } else if (o.ico) {
      h += colorRow("ico", o.stroke || o.fill, "Icon-Farbe") + (o.stroke ? '<div class="pd-sec"><label class="pd-lbl">Strichstärke <span>' + r1(o.strokeWidth) + '</span><input type="range" min="0.6" max="3.5" step="0.1" data-range="strokeWidth" value="' + o.strokeWidth + '"></label></div>' : "");
    } else if (o.type === "image") {
      var dpi = dpiOf(o), cr = o.nat ? { l: Math.round(o.cropX / o.nat.w * 100), t: Math.round(o.cropY / o.nat.h * 100), r: Math.round((o.nat.w - o.cropX - o.width) / o.nat.w * 100), b: Math.round((o.nat.h - o.cropY - o.height) / o.nat.h * 100) } : null;
      h += '<div class="pd-sec"><h4>Bild</h4><div class="pd-warn' + (dpi < 150 ? " bad" : "") + '" style="' + (dpi >= 250 ? "background:#30d15822;color:#7ee2a0" : "") + '">Auflösung in Druckgröße: <b>' + dpi + " dpi</b>" + (dpi >= 300 ? " – sehr gut" : dpi >= 250 ? " – gut" : dpi >= 150 ? " – kann unscharf wirken (empfohlen ≥ 250)" : " – zu gering, bitte kleiner platzieren oder größeres Bild") + "</div>" +
        '<div class="pd-row"><button type="button" class="ps-btn small" data-a="img:replace">Ersetzen</button><button type="button" class="ps-btn small" data-a="flipx">Spiegeln</button><button type="button" class="ps-btn small" data-a="img:fill">Randlos füllen</button></div>' +
        (cr ? '<h4 style="margin-top:6px">Zuschneiden</h4><button type="button" class="ps-btn small" data-a="crop">' + svgI("crop") + ' Ausschnitt wählen</button><div class="pd-row">' + num("crop:l", cr.l, "Links %", 1) + num("crop:r", cr.r, "Rechts %", 1) + num("crop:t", cr.t, "Oben %", 1) + num("crop:b", cr.b, "Unten %", 1) + "</div>" : "") + "</div>" +
        '<div class="pd-sec"><h4>Form (Maske)</h4><div class="ps-seg pd-seg" role="group" aria-label="Maske">' + [["none", "Ohne"], ["circle", "Kreis"], ["ellipse", "Oval"], ["round", "Abgerundet"], ["star", "Stern"]].map(function (x) { return '<button type="button" data-a="mask:' + x[0] + '" aria-pressed="' + ((o.mask || "none") === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div></div>" +
        '<div class="pd-sec"><h4>Filter</h4><div class="pd-row"><button type="button" class="ps-btn small" data-a="fx:gray" aria-pressed="' + !!(o.fx && o.fx.gray) + '">Schwarz-Weiß</button><button type="button" class="ps-btn small" data-a="fx:sepia" aria-pressed="' + !!(o.fx && o.fx.sepia) + '">Sepia</button><button type="button" class="ps-btn small" data-a="fx:reset">Zurücksetzen</button></div>' +
        [["b", "Helligkeit"], ["c", "Kontrast"], ["s", "Sättigung"]].map(function (x) { var v = (o.fx && o.fx[x[0]]) || 0; return '<label class="pd-lbl">' + x[1] + " <span>" + v + '</span><input type="range" min="-100" max="100" step="5" data-fx="' + x[0] + '" value="' + v + '"></label>'; }).join("") + '<p class="pd-muted">Filter werden direkt ins Bild gerechnet – so wie hier sichtbar wird auch gedruckt.</p></div>';
    } else if (o.role === "ph") {
      h += '<div class="pd-sec"><h4>Platzhalter</h4><p class="pd-muted">Platzhalter werden nicht gedruckt.</p><button type="button" class="ps-btn primary" data-a="img:add">Bild einsetzen</button>' + (o.label === "Logo" && brand().logo ? '<button type="button" class="ps-btn small" data-a="brand:logoins">Gespeichertes Logo einsetzen</button>' : "") + "</div>";
    } else if (o.role === "qr") {
      var mm = Math.min(o.getScaledWidth(), o.getScaledHeight()) / U;
      h += '<div class="pd-sec"><h4>QR-Code</h4>' + (mm < 15 ? '<div class="pd-warn">Nur ' + r1(mm) + " mm groß – mindestens 15 mm empfohlen.</div>" : "") + '<button type="button" class="ps-btn small" data-tool="qr">Inhalt bearbeiten</button></div>';
    } else if (!multi && o.type !== "group") {
      var isLine = o.type === "line" || o.shp === "aline", ds = dashOf(o);
      if (!isLine) h += gradUI("o", o.grad) + (o.grad ? "" : colorRow("fill", typeof o.fill === "string" && o.fill ? o.fill : "#ffffff", "Füllfarbe") + '<div class="pd-row"><button type="button" class="ps-btn small" data-a="nofill">Ohne Füllung</button></div>');
      h += colorRow("stroke", o.stroke || "#000000", isLine ? "Linienfarbe" : "Kontur") + '<div class="pd-row">' + num("strokeWidth", r1((o.strokeWidth || 0) / U), isLine ? "Stärke (mm)" : "Kontur (mm)", 0.1) + (o.type === "rect" ? num("rx", r1((o.rx || 0) / U), "Ecken (mm)", 0.5) : "") + (o.poly ? num("poly", o.poly, "Ecken", 1) : "") + "</div>" +
        '<div class="ps-seg pd-seg" role="group" aria-label="Linienart">' + [["solid", "Durchgezogen"], ["dash", "Gestrichelt"], ["dot", "Gepunktet"]].map(function (x) { return '<button type="button" data-a="dash:' + x[0] + '" aria-pressed="' + (ds === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
        ((o.strokeWidth || 0) > 0 && o.strokeWidth / U < 0.1 ? '<div class="pd-warn">Linien unter 0,1 mm können im Druck verschwinden.</div>' : "");
    }
    if (!multi && isLineSpot(o)) h += lineSec(o);
    h += inkSec(o, multi);
    h += '<div class="pd-sec"><h4>Position &amp; Größe (mm, ab Schnittkante)</h4><div class="pd-row">' + num("x", r1((br.left - D.trim.x) / U), "X") + num("y", r1((br.top - D.trim.y) / U), "Y") + num("w", r1(br.width / U), "Breite") + num("h", r1(br.height / U), "Höhe") + (multi ? "" : num("angle", Math.round(o.angle || 0), "Drehung°", 1)) + "</div>" +
      '<div class="pd-btns"><button type="button" class="pd-ib" data-a="rot:-90" title="90° nach links drehen" aria-label="90 Grad nach links drehen">' + svgI("rl") + '</button><button type="button" class="pd-ib" data-a="rot:90" title="90° nach rechts drehen" aria-label="90 Grad nach rechts drehen">' + svgI("rr") + '</button><button type="button" class="pd-ib" data-a="flipx" aria-pressed="' + !!o.flipX + '" title="Horizontal spiegeln" aria-label="Horizontal spiegeln">' + svgI("fx") + '</button><button type="button" class="pd-ib" data-a="flipy" aria-pressed="' + !!o.flipY + '" title="Vertikal spiegeln" aria-label="Vertikal spiegeln">' + svgI("fy") + "</button>" +
      (multi || o.type === "textbox" || o.type === "image" || o.role ? "" : '<button type="button" class="pd-ib" data-a="ratio" aria-pressed="' + !!o.ratio + '" title="Seitenverhältnis sperren" aria-label="Seitenverhältnis sperren">' + svgI("link") + "</button>") + "</div>" +
      '<label class="pd-lbl">Deckkraft <span>' + Math.round((o.opacity == null ? 1 : o.opacity) * 100) + ' %</span><input type="range" min="0.05" max="1" step="0.05" data-range="opacity" value="' + (o.opacity == null ? 1 : o.opacity) + '"></label></div>' +
      '<div class="pd-sec"><h4>Ausrichten ' + (multi ? "(zur Auswahl)" : "(zur Seite)") + '</h4><div class="pd-btns">' + [["al", "Links"], ["ac", "Mitte horizontal"], ["ar", "Rechts"], ["at", "Oben"], ["am", "Mitte vertikal"], ["ab", "Unten"]].map(function (a) { return '<button type="button" class="pd-ib" data-a="align:' + a[0] + '" title="' + a[1] + '" aria-label="' + a[1] + '">' + svgI(a[0]) + "</button>"; }).join("") +
      (multi && o.size() >= 3 ? '<button type="button" class="pd-ib" data-a="dist:h" title="Horizontal verteilen" aria-label="Horizontal verteilen">' + svgI("dh") + '</button><button type="button" class="pd-ib" data-a="dist:v" title="Vertikal verteilen" aria-label="Vertikal verteilen">' + svgI("dv") + "</button>" : "") + "</div></div>" +
      '<div class="pd-sec"><h4>Anordnen</h4><div class="pd-btns"><button type="button" class="pd-ib" data-a="front" title="Ganz nach vorne" aria-label="Ganz nach vorne">⤒</button><button type="button" class="pd-ib" data-a="fwd" title="Eine Ebene nach vorne" aria-label="Nach vorne">' + svgI("up") + '</button><button type="button" class="pd-ib" data-a="bwd" title="Eine Ebene nach hinten" aria-label="Nach hinten">' + svgI("down") + '</button><button type="button" class="pd-ib" data-a="back" title="Ganz nach hinten" aria-label="Ganz nach hinten">⤓</button>' +
      (multi ? '<button type="button" class="pd-ib" data-a="group" title="Gruppieren (Strg+G)" aria-label="Gruppieren">' + svgI("grp") + "</button>" : o.type === "group" && !o.role ? '<button type="button" class="pd-ib" data-a="ungroup" title="Gruppierung lösen" aria-label="Gruppierung lösen">⧉</button>' : "") +
      '<button type="button" class="pd-ib" data-a="lock" title="Sperren" aria-label="Sperren">' + svgI("lock") + '</button><button type="button" class="pd-ib" data-a="dup" title="Duplizieren (Strg+D)" aria-label="Duplizieren">' + svgI("dup") + '</button><button type="button" class="pd-ib" data-a="del" title="Löschen (Entf)" aria-label="Löschen" style="color:#ff6961">' + svgI("trash") + "</button></div></div>";
    return h;
  }
  function syncTextArea() { var ta = D && D.root.querySelector("#pdTA"), o = D && act(); if (ta && o && o.type === "textbox" && document.activeElement !== ta) ta.value = o.text; }
  var thumbCache = {};
  function thumbs() {
    var ctx = { product: D.o.product.key, w: D.mm.w, h: D.mm.h, bleed: D.b, safe: D.safe, sides: 1, panels: D.panels, foldX: D.fold ? D.fold.x : null, cells: D.fold ? [foldCells(0), foldCells(1)] : null, round: D.round };
    PrintTemplates.list(D.o.product.key).forEach(function (t) {
      var cv = D.P.querySelector('[data-thumb="' + t.id + '"]'); if (!cv) return; var key = t.id + JSON.stringify(ctx);
      if (thumbCache[key]) { var im = new Image(); im.src = thumbCache[key]; im.alt = ""; cv.replaceWith(im); return; }
      var els = PrintTemplates.build(t.id, ctx)[0];
      loadFontsOf(els).then(function () {
        if (!D) return; var k = 240 / Math.max(D.mm.w, D.mm.h) / U, sc = new fabric.StaticCanvas(null, { width: Math.round(D.mm.w * U * k), height: Math.round(D.mm.h * U * k), enableRetinaScaling: false });
        sc.setViewportTransform([k, 0, 0, k, -D.b * U * k, -D.b * U * k]);
        els.forEach(function (e) { if (e.t === "bg") sc.add(new fabric.Rect({ left: 0, top: 0, width: D.W, height: D.H, fill: e.fill, strokeWidth: 0 })); else { var o = elemToObj(e); if (o) sc.add(o); } });
        sc.renderAll(); var url = sc.toDataURL({ format: "png" }); sc.dispose(); thumbCache[key] = url;
        var c2 = D && D.P.querySelector('[data-thumb="' + t.id + '"]'); if (c2) { var img = new Image(); img.src = url; img.alt = ""; c2.replaceWith(img); }
      });
    });
  }

  // ── Werkzeuge: Ausrichten, Verteilen, Ebenen ──
  function objsOf(o) { return o.type === "activeSelection" ? o.getObjects().slice() : [o]; }
  function reselect(list) { D.c.discardActiveObject(); if (list.length === 1) D.c.setActiveObject(list[0]); else D.c.setActiveObject(new fabric.ActiveSelection(list, { canvas: D.c })); D.c.requestRenderAll(); }
  function moveBy(o, dx, dy) { o.set({ left: o.left + dx, top: o.top + dy }); o.setCoords(); }
  function align(k) {
    var o = act(); if (!o) return; var list = objsOf(o), multi = list.length > 1; D.c.discardActiveObject();
    var ref = multi ? (function () { var b = list.map(function (x) { return x.getBoundingRect(true, true); }); var l = Math.min.apply(0, b.map(function (x) { return x.left; })), t = Math.min.apply(0, b.map(function (x) { return x.top; })); return { left: l, top: t, width: Math.max.apply(0, b.map(function (x) { return x.left + x.width; })) - l, height: Math.max.apply(0, b.map(function (x) { return x.top + x.height; })) - t }; })() : { left: D.trim.x, top: D.trim.y, width: D.trim.w, height: D.trim.h };
    list.forEach(function (x) { var b = x.getBoundingRect(true, true);
      if (k === "al") moveBy(x, ref.left - b.left, 0); if (k === "ar") moveBy(x, ref.left + ref.width - b.left - b.width, 0); if (k === "ac") moveBy(x, ref.left + ref.width / 2 - b.left - b.width / 2, 0);
      if (k === "at") moveBy(x, 0, ref.top - b.top); if (k === "ab") moveBy(x, 0, ref.top + ref.height - b.top - b.height); if (k === "am") moveBy(x, 0, ref.top + ref.height / 2 - b.top - b.height / 2); });
    reselect(list); changed();
  }
  function distribute(k) {
    var o = act(); if (!o || o.type !== "activeSelection") return; var list = objsOf(o); if (list.length < 3) return; D.c.discardActiveObject();
    var hor = k === "h", bs = list.map(function (x) { return { o: x, b: x.getBoundingRect(true, true) }; }).sort(function (a, b) { return hor ? a.b.left - b.b.left : a.b.top - b.b.top; });
    var first = bs[0].b, last = bs[bs.length - 1].b, total = bs.reduce(function (s, x) { return s + (hor ? x.b.width : x.b.height); }, 0);
    var span = hor ? last.left + last.width - first.left : last.top + last.height - first.top, gap = (span - total) / (bs.length - 1), pos = hor ? first.left : first.top;
    bs.forEach(function (x) { if (hor) moveBy(x.o, pos - x.b.left, 0); else moveBy(x.o, 0, pos - x.b.top); pos += (hor ? x.b.width : x.b.height) + gap; });
    reselect(list); changed();
  }
  function arrange(k) { var o = act(); if (!o) return; var c = D.c; objsOf(o).forEach(function (x) { if (k === "front") c.bringToFront(x); else if (k === "fwd") c.bringForward(x); else if (k === "bwd") { if (c.getObjects().indexOf(x) > 1) c.sendBackwards(x); } else if (k === "back") c.moveTo(x, 1); }); c.moveTo(bgRect(), 0); c.requestRenderAll(); changed(); }
  function cloneObj(o) { return new Promise(function (res) { o.clone(function (cl) { res(cl); }, PROPS); }); }
  function duplicate(src, off) {
    var o = src || act(); if (!o) return; off = off == null ? 3 * U : off;
    cloneObj(o).then(function (cl) { D.c.discardActiveObject(); cl.set({ left: cl.left + off, top: cl.top + off, evented: true });
      if (cl.type === "activeSelection") { cl.canvas = D.c; cl.forEachObject(function (x) { D.c.add(x); }); cl.setCoords(); } else D.c.add(cl);
      D.c.setActiveObject(cl); D.c.requestRenderAll(); changed(); });
  }
  function delSel() { var o = act(); if (!o || (o.isEditing)) return; objsOf(o).forEach(function (x) { if (!x.__bg) D.c.remove(x); }); D.c.discardActiveObject(); D.c.requestRenderAll(); }
  function setLock(o, on) { o.set({ locked: on, selectable: !on, evented: !on, lockMovementX: on, lockMovementY: on, lockScalingX: on, lockScalingY: on, lockRotation: on, hasControls: !on }); }
  function setProp(k, v) {
    var o = act(), c = D.c;
    if (k === "bg") { var bg = bgRect(); bg.grad = null; bg.set("fill", v); c.requestRenderAll(); changed(); return; }
    if (!o) return;
    objsOf(o).forEach(function (x) {
      if (k === "fill" && x.type === "group" && x.role !== "qr") { x.getObjects().forEach(function (y) { if (y.fill) y.set("fill", v); }); if (x.curve) x.curve = Object.assign({}, x.curve, { color: v }); x.dirty = true; }
      else if (k === "boxc") { if (x.boxBg) { x.boxBg = Object.assign({}, x.boxBg, { c: v }); x.dirty = true; } }
      else if (k === "ico") x.set(x.stroke ? "stroke" : "fill", v);
      else if (k === "stroke" && x.type === "textbox" && !x.stroke) x.set({ stroke: v, strokeWidth: Math.max(0.15 * U, x.strokeWidth || 0) });
      else { if (k === "fill") x.grad = null; x.set(k, v); }
      if (x.type === "textbox") { x.initDimensions(); x.setCoords(); }
    });
    c.requestRenderAll(); changed();
  }
  function setNum(k, v) {
    var o = act(); if (!o || !isFinite(v)) return; var br = o.getBoundingRect(true, true);
    if (k === "lpos" && isLineSpot(o)) setLinePos(o, v);
    else if (k === "x") moveBy(o, D.trim.x + v * U - br.left, 0); else if (k === "y") moveBy(o, 0, D.trim.y + v * U - br.top);
    else if (k === "w" && v > 0) { var f = v * U / br.width; o.set({ scaleX: o.scaleX * f, scaleY: (o.type === "textbox" || o.role || o.ratio || o.ico || o.type === "image") ? o.scaleY * f : o.scaleY }); }
    else if (k === "h" && v > 0) { var g = v * U / br.height; o.set({ scaleY: o.scaleY * g, scaleX: (o.role || o.ratio || o.ico || o.type === "image") ? o.scaleX * g : o.scaleX }); }
    else if (k === "cvsize" && o.curve && v > 0) { updCurve(o, { size: Math.min(400, v) }); return; }
    else if (k === "poly" && o.poly) { var n = Math.max(3, Math.min(16, Math.round(v))), np = new fabric.Polygon(polyPts(n, Math.max(o.width, o.height)), { fill: o.fill, stroke: o.stroke, strokeWidth: o.strokeWidth, strokeDashArray: o.strokeDashArray, strokeLineCap: o.strokeLineCap, strokeUniform: true, poly: n, name: "Polygon" }); if (o.grad) { np.grad = o.grad; np.set("fill", gradOf(np, o.grad)); } replaceObj(o, np); return; }
    else if ((k === "boxp" || k === "boxr") && o.boxBg) { var nb = Object.assign({}, o.boxBg); nb[k.slice(3)] = Math.max(0, v) * U; o.boxBg = nb; o.dirty = true; }
    else if (k === "angle") o.rotate(v);
    else if (k === "fontSize") { o.set({ fontSize: ptToU(v) / (o.scaleY || 1) }); o.initDimensions(); }
    else if (k === "strokeWidth") { o.set({ strokeWidth: Math.max(0, v) * U }); if (o.type === "textbox" && v > 0 && !o.stroke) o.set("stroke", "#000000"); if (dashOf(o) !== "solid") setDash(o, dashOf(o)); }
    else if (k === "rx") o.set({ rx: v * U, ry: v * U });
    else if (k.indexOf("crop:") === 0 && o.nat) {
      var side = k.slice(5), p = Math.max(0, Math.min(90, v)) / 100, cur = { l: o.cropX / o.nat.w, t: o.cropY / o.nat.h, r: (o.nat.w - o.cropX - o.width) / o.nat.w, b: (o.nat.h - o.cropY - o.height) / o.nat.h }; cur[side] = p;
      if (cur.l + cur.r > 0.95 || cur.t + cur.b > 0.95) return;
      var nx = cur.l * o.nat.w, ny = cur.t * o.nat.h; o.set({ left: o.left + (nx - o.cropX) * o.scaleX, top: o.top + (ny - o.cropY) * o.scaleY, cropX: nx, cropY: ny, width: o.nat.w * (1 - cur.l - cur.r), height: o.nat.h * (1 - cur.t - cur.b) }); if (o.mask) applyMask(o);
    }
    o.setCoords(); D.c.requestRenderAll(); changed();
  }
  function makeQR() {
    var q = D.qrDraft || {}, data = q.mode === "vcard" ? ["BEGIN:VCARD", "VERSION:3.0", "N:" + (q.fn || "").split(" ").reverse().join(";"), "FN:" + (q.fn || ""), q.org ? "ORG:" + q.org : "", q.tel ? "TEL:" + q.tel : "", q.email ? "EMAIL:" + q.email : "", q.web ? "URL:" + q.web : "", q.adr ? "ADR:;;" + q.adr + ";;;;" : "", "END:VCARD"].filter(Boolean).join("\n") : q.mode === "text" ? (q.text || "") : (q.url || "");
    if (!data || data === "https://" || data.length > 1200) { toast(data.length > 1200 ? "Zu viel Inhalt für einen QR-Code" : "Bitte Inhalt eingeben", true); return; }
    var old = act() && act().role === "qr" ? act() : null, size = old ? old.getScaledWidth() : Math.max(18, Math.min(D.mm.w, D.mm.h) * 0.3) * U;
    var g = qrObj(data, size, q.color || "#000000"); g.qr = JSON.parse(JSON.stringify(q));
    if (old) { g.set({ left: old.left, top: old.top }); var i = D.c.getObjects().indexOf(old); D.c.remove(old); D.c.insertAt(g, i); D.c.setActiveObject(g); D.c.requestRenderAll(); changed(); } else addObj(g);
  }

  // ── Prüfung ──
  function issues(pageIdx) {
    var out = [], viv = {}, c = D.c, T = D.trim, S = D.saferect, tol = 0.5 * U, all = c.getObjects(), objs = all.filter(function (o) { return !o.__bg && o.visible; });
    var pg = D.sides > 1 ? (D.tex ? D.tex.pages[pageIdx].title : ((D.fold || D.o.product.key === "folder") ? ["Außenseite", "Innenseite"] : ["Vorderseite", "Rückseite"])[pageIdx]) + ": " : "";
    var add = function (level, text, o, fix) {
      if (D.tex) { if (/Beschnitt|Blitzer|Sicherheitsabstand|Falz|weiß gedruckt/.test(text)) return; text = text.replace(/Schnittkante/g, "Druckfläche").replace(/Endformat/g, "Druckfläche"); fix = fix === "safe" ? "safe" : ""; }   // Textil: kein Beschnitt
      out.push({ level: level, text: pg + text, idx: o ? all.indexOf(o) : -1, fix: fix || "" }); };
    if (D.tex && !objs.filter(function (o) { return o.role !== "ph"; }).length) add("error", "Diese Druckposition ist noch leer – gestalte sie oder wähle die Position im Shop ab.");
    if (D.tex && D.tex.threads) {   // Caps: Printful-Stickregeln (Garnfarben, Schrifthöhe, Linienstärke)
      var cols = {}, R = D.tex.rules || {}, mt = R.minText || 6.35, ml = R.minLine || 1.27;
      objs.forEach(function (o) { if (o.role === "ph" || o.type === "image") return; [o.fill, o.stroke].forEach(function (f) { if (typeof f === "string" && f && f !== "transparent" && !/rgba\([^)]*,\s*0\)/.test(f) && f !== "none") cols[hexOf(f)] = 1; });
        if (/text/.test(o.type || "")) { var hh = (o.fontSize || 0) * (o.scaleY || 1) * 0.7 / U; if (hh && hh < mt) add("warn", "Schrift „" + String(o.text || "").slice(0, 20) + "“ ist nur ca. " + hh.toFixed(1).replace(".", ",") + " mm hoch – für den Stick mindestens " + String(mt).replace(".", ",") + " mm, sonst wird sie vereinfacht oder weggelassen.", o); }
        var sw = (o.strokeWidth || 0) * Math.max(o.scaleX || 1, o.scaleY || 1) / U; if (o.stroke && sw > 0 && sw < ml) add("warn", "Linie/Kontur nur " + sw.toFixed(1).replace(".", ",") + " mm – für den Stick mindestens " + String(ml).replace(".", ",") + " mm.", o); });
      var nc = Object.keys(cols).length; if (nc > (R.maxColors || 6)) add("warn", nc + " Garnfarben verwendet – beim Stick sind höchstens " + (R.maxColors || 6) + " je Position möglich.");
      if (objs.some(function (o) { return o.type === "image"; })) add("info", "Bilder/Logos werden beim Digitalisieren auf die Garnfarben reduziert – Farbverläufe und feine Details werden vereinfacht.");
      if (D.tex.puff && pageIdx === 0) add("warn", "3D-Stick: nur kräftige Formen und dicke Schrift (Linien 5–12,7 mm breit) – feine Details sind nicht möglich.");
    }
    var SIDE = { left: "links", top: "oben", right: "rechts", bottom: "unten" };
    if (!objs.length && (bgRect().fill === "#ffffff")) add("warn", "Die Seite ist leer – sie wird weiß gedruckt.");
    var folds = foldXs();
    var trimArea = T.w * T.h;
    objs.forEach(function (o) {
      var b = o.getBoundingRect(true, true), nm = nameOf(o), r = b.left + b.width, bo = b.top + b.height;
      if (o.role === "ph") { add("info", nm + " ist noch leer – Platzhalter werden nicht gedruckt.", o); return; }
      if (o.spot) return;   // Sonderfarben-Linien: eigene Prüfung unten
      var isText = o.type === "textbox" || o.role === "curve" || (o.type === "group" && o.getObjects().some(function (x) { return x.type === "textbox" || x.type === "text"; }));
      // ganz außerhalb des Endformats → wird nicht gedruckt
      if (b.left >= T.x + T.w - tol || r <= T.x + tol || b.top >= T.y + T.h - tol || bo <= T.y + tol) { add("warn", nm + " liegt außerhalb des Endformats und wird nicht gedruckt.", o, "safe"); return; }
      var outS = { left: b.left < S.x - tol, top: b.top < S.y - tol, right: r > S.x + S.w + tol, bottom: bo > S.y + S.h + tol };
      var outT = { left: b.left < T.x - tol, top: b.top < T.y - tol, right: r > T.x + T.w + tol, bottom: bo > T.y + T.h + tol };
      var toEdge = { left: b.left <= tol, top: b.top <= tol, right: r >= D.W - tol, bottom: bo >= D.H - tol };
      var sides = function (m) { return Object.keys(m).filter(function (k) { return m[k]; }); };
      if (D.cas > 0 && bo > T.y + T.h - D.cas * U + tol && (isText || o.role === "qr" || ((o.type === "image" || o.type === "group" || o.type === "path") && b.width * b.height < trimArea * 0.35))) add("warn", nm + " liegt im unteren Bereich, der beim Roll-up in der Kassette verschwindet (ca. " + D.cas + " mm) – bitte nach oben schieben.", o);
      if (isText) {
        var os = sides(outS), ot = sides(outT);
        if (os.length) add(ot.length ? "error" : "warn", "„" + String(o.text || (o.curve || {}).text || nm).split("\n")[0].slice(0, 30) + "“ " + (ot.length ? "ragt über die Schnittkante (" + ot.map(function (k) { return SIDE[k]; }).join(", ") + ") und wird abgeschnitten." : "liegt im Sicherheitsabstand (" + os.map(function (k) { return SIDE[k]; }).join(", ") + ") – kann beim Schneiden angeschnitten werden."), o, "safe");
        if (o.type === "textbox" && o.fontSize * (o.scaleY || 1) / U / PT < 5.5) add("warn", "Sehr kleine Schrift bei „" + String(o.text).slice(0, 24) + "“ (unter 6 pt) – im Druck schwer lesbar.", o);
        foldYs().forEach(function (fy) { if (b.top < fy + 3 * U && bo > fy - 3 * U) add("warn", "„" + String(o.text || nm).split("\n")[0].slice(0, 30) + "“ liegt über bzw. direkt an der Falz – Text bitte ins Feld darüber oder darunter schieben.", o); });
        folds.forEach(function (fx) { if (b.left < fx + 3 * U && r > fx - 3 * U) add("warn", "„" + String(o.text || nm).split("\n")[0].slice(0, 30) + "“ liegt über bzw. direkt an der Falz – Text bitte ins Feld daneben schieben.", o); });
        if (o.type === "textbox" && vivid(o.fill)) viv[hexOf(o.fill)] = 1;
      } else {
        var big = b.width * b.height > trimArea * 0.35, os2 = sides(outS).filter(function (k) { return !toEdge[k]; }), ot2 = sides(outT).filter(function (k) { return !toEdge[k]; });
        if (ot2.length) add("warn", nm + " ragt über die Schnittkante (" + ot2.map(function (k) { return SIDE[k]; }).join(", ") + "), reicht aber nicht bis zum Beschnittrand – bis zum Rand ziehen (randlos) oder nach innen schieben.", o, "bleed");
        else if (os2.length && !big && (o.role === "qr" || o.type === "image" || o.type === "group" || o.type === "path")) add("warn", nm + " liegt im Sicherheitsabstand (" + os2.map(function (k) { return SIDE[k]; }).join(", ") + ") – kann beim Schneiden angeschnitten werden.", o, "safe");
        // endet genau an der Schnittkante → weißer Blitzer
        var at = [["left", b.left, T.x], ["top", b.top, T.y], ["right", r, T.x + T.w], ["bottom", bo, T.y + T.h]].filter(function (e) { return Math.abs(e[1] - e[2]) < tol; }).map(function (e) { return e[0]; });
        if (at.length) add("warn", nm + " endet genau an der Schnittkante (" + at.map(function (k) { return SIDE[k]; }).join(", ") + ") – bitte bis in den Beschnitt ziehen, sonst können weiße Blitzer entstehen.", o, "bleed");
        if (o.fill && typeof o.fill === "string" && vivid(o.fill) && o.type !== "image") viv[hexOf(o.fill)] = 1;
      }
      if (o.type === "image" && o.role !== "bgimg") { var dpi = dpiOf(o), lo = D.tex ? 150 : 250, mn = D.tex ? 100 : 150; if (dpi < lo) add(dpi < mn ? "error" : "warn", nm + ": nur " + dpi + " dpi in Druckgröße (empfohlen ≥ " + (D.tex ? 200 : 300) + ", mindestens " + lo + ")" + (dpi < mn ? " – wird sichtbar unscharf." : "."), o); }
      if (o.role === "bgimg") { var dpb = dpiOf(o); if (dpb < 150) add(dpb < 100 ? "error" : "warn", "Hintergrundbild: nur " + dpb + " dpi in Druckgröße – wirkt unscharf.", o); }
      if (o.role === "qr" && Math.min(b.width, b.height) / U < 15) add("warn", "QR-Code ist kleiner als 15 mm – schwer scannbar.", o);
      if ((o.strokeWidth || 0) > 0 && o.stroke && o.type !== "group" && o.strokeWidth * (o.strokeUniform ? 1 : Math.min(o.scaleX, o.scaleY)) / U < 0.1) add("warn", nm + ": Linie dünner als 0,1 mm – wird evtl. nicht sichtbar gedruckt.", o);
    });
    if (Object.keys(viv).length) add("info", "Sehr leuchtende Bildschirmfarbe" + (Object.keys(viv).length > 1 ? "n " : " ") + Object.keys(viv).join(", ") + " – im Druck (CMYK) wirk" + (Object.keys(viv).length > 1 ? "en sie" : "t sie") + " etwas matter.");
    if (!D.tex) { var spo = objs.filter(function (o) { return o.spot; });
      if (pageIdx === 0) D.ink.need.forEach(function (n) { if (!D.c.getObjects().some(function (o) { return o.spot === n; })) add("warn", "Deine Ausführung braucht eine Linie „" + spotOf(n)[1] + "“ (Sonderfarbe " + n + ") – unter „Schnitt & Falz“ anlegen."); });
      spo.forEach(function (o) { if (D.ink.need.indexOf(o.spot) < 0) add("warn", "Linie „" + spotOf(o.spot)[1] + "“ ist angelegt, deine Ausführung sieht diese Verarbeitung aber nicht vor – bitte im Shop die passende Option wählen oder die Linie löschen.", o); });
      if (D.ink.clear && !D.ink.white) objs.forEach(function (o) { if (!o.spot && o.role !== "ph" && typeof o.fill === "string" && o.fill && hexOf(o.fill) === "#ffffff") add("warn", nameOf(o) + " ist weiß – ohne Weißdruck bleibt Weiß auf transparentem Material durchsichtig. Für Weiß die Ausführung „+ Weiß“ wählen.", o); });
      if (D.ink.white) add("info", "Weißdruck: unter allen Elementen wird deckendes Weiß gedruckt (Sonderfarbe „White“) – je Element änderbar unter „Bearbeiten → Weißdruck“."); }
    var seen = {}; return out.filter(function (x) { if (seen[x.text]) return false; seen[x.text] = 1; return true; });
  }
  // Ein-Klick-Korrekturen: in den Sicherheitsabstand schieben bzw. randlos bis zum Beschnittrand ziehen
  function fixIssue(idx, kind) {
    var c = D.c, o = c.getObjects()[idx]; if (!o) return; var S = D.saferect, T = D.trim, b = o.getBoundingRect(true, true), tol = 0.5 * U;
    if (kind === "safe") {
      if (b.width > S.w || b.height > S.h) { var k = Math.min(S.w / b.width, S.h / b.height) * 0.98; o.set({ scaleX: o.scaleX * k, scaleY: o.scaleY * k }); o.setCoords(); b = o.getBoundingRect(true, true); }
      var dx = b.left < S.x ? S.x - b.left : b.left + b.width > S.x + S.w ? S.x + S.w - b.left - b.width : 0, dy = b.top < S.y ? S.y - b.top : b.top + b.height > S.y + S.h ? S.y + S.h - b.top - b.height : 0;
      o.set({ left: o.left + dx, top: o.top + dy });
    } else if (kind === "bleed") {
      var L = b.left, R = b.left + b.width, Tp = b.top, Bm = b.top + b.height, nL = L, nR = R, nT = Tp, nB = Bm;
      if (L <= T.x + tol) nL = 0; if (R >= T.x + T.w - tol) nR = D.W; if (Tp <= T.y + tol) nT = 0; if (Bm >= T.y + T.h - tol) nB = D.H;
      var sx = (nR - nL) / b.width, sy = (nB - nT) / b.height;
      if (o.type === "image" || o.type === "group") { var k2 = Math.max(sx, sy); o.set({ scaleX: o.scaleX * k2, scaleY: o.scaleY * k2 }); o.setCoords(); var b2 = o.getBoundingRect(true, true); o.set({ left: o.left + (nL === 0 ? -b2.left : nR === D.W ? D.W - (b2.left + b2.width) : (nL - b2.left)), top: o.top + (nT === 0 ? -b2.top : nB === D.H ? D.H - (b2.top + b2.height) : (nT - b2.top)) }); }
      else { o.set({ scaleX: o.scaleX * sx, scaleY: o.scaleY * sy }); o.setCoords(); var b3 = o.getBoundingRect(true, true); o.set({ left: o.left + (nL - b3.left), top: o.top + (nT - b3.top) }); }
    }
    o.setCoords(); c.setActiveObject(o); c.requestRenderAll(); changed(); toast(kind === "safe" ? "In den Sicherheitsabstand verschoben" : "Bis zum Beschnittrand gezogen"); setTimeout(function () { setPanel("check"); }, 300);
  }
  // Live-Zähler am „Prüfen“-Knopf
  // Positions-Leiste (Textil): gewählte Positionen zum Umschalten (× = entfernen), weitere mögliche Positionen mit „+“ hinzufügen – der Shop rechnet den Preis neu
  var texIc = function (sl) { return /^cap_/.test(sl) || (D && D.tex && D.tex.kind === "cap") ? (/back/.test(sl) ? "↩" : /left|right/.test(sl) ? "◐" : "🧢") : /back/.test(sl) ? "↩" : /sleeve/.test(sl) ? "💪" : /chest/.test(sl) ? "♥" : "👕"; };
  function texNavPaint() {
    var el = D && D.tex && D.root.querySelector(".pd-texnav"); if (!el) return;
    var sel = D.tex.pages.map(function (x) { return x.slug; }), all = D.tex.all && D.tex.all.length ? D.tex.all : D.tex.pages;
    el.innerHTML = all.map(function (pg) { var i = sel.indexOf(pg.slug);
      if (i < 0) return D.o.texSide ? "" : '<button type="button" class="add" data-texadd="' + esc(pg.slug) + '" title="Druckposition hinzufügen – Preis wird neu berechnet">+ ' + esc(pg.title) + "</button>";
      return '<span class="pos"><button type="button" role="tab" data-page="' + i + '" aria-current="' + (i === D.cur) + '"><span aria-hidden="true">' + texIc(pg.slug) + "</span>" + esc(pg.title) + '<i class="ok" hidden>✓</i></button>' + (sel.length > 1 ? '<button type="button" class="rm" data-texdel="' + esc(pg.slug) + '" title="' + esc(pg.title) + ' entfernen" aria-label="' + esc(pg.title) + ' entfernen">×</button>' : "") + "</span>"; }).join("") +
      '<span class="pd-texprice" id="pdTexPrice">' + esc(D.texPrice || "") + "</span>";
    texNavUpd();
  }
  function texAdd(slug) {
    var all = D.tex.all || [], pg = all.filter(function (x) { return x.slug === slug; })[0]; if (!pg || D.tex.pages.some(function (x) { return x.slug === slug; })) return;
    saveCur(); var order = all.map(function (x) { return x.slug; }), idx = 0; while (idx < D.tex.pages.length && order.indexOf(D.tex.pages[idx].slug) < order.indexOf(slug)) idx++;
    D.tex.pages.splice(idx, 0, { slug: pg.slug, title: pg.title, area: pg.area.slice() }); D.pages.splice(idx, 0, { objects: [] }); D.hist.splice(idx, 0, []); D.fut.splice(idx, 0, []);
    if (idx <= D.cur) D.cur++; D.sides = D.tex.pages.length; texTell(); loadPage(idx, true).then(function () { texNavPaint(); toast(pg.title + " hinzugefügt – Preis wird neu berechnet"); });
  }
  function texDel(slug, ok) {
    var idx = D.tex.pages.map(function (x) { return x.slug; }).indexOf(slug); if (idx < 0 || D.tex.pages.length < 2) return; saveCur();
    var pg = D.tex.pages[idx], full = ((D.pages[idx] && D.pages[idx].objects) || []).some(function (o) { return o && !o.__bg && o.role !== "ph"; });
    if (full && !ok) { modal("<h3>" + esc(pg.title) + " entfernen?</h3><p class=\"pd-muted\">Die Gestaltung auf dieser Position wird verworfen.</p><div class=\"foot\"><button class=\"ps-btn\" data-a=\"m:no\">Abbrechen</button><button class=\"ps-btn primary\" data-a=\"m:yes\">Entfernen</button></div>", function (r) { if (r === "yes") texDel(slug, true); }); return; }
    D.tex.pages.splice(idx, 1); D.pages.splice(idx, 1); D.hist.splice(idx, 1); D.fut.splice(idx, 1); D.sides = D.tex.pages.length;
    var nc = D.cur === idx ? Math.min(idx, D.sides - 1) : D.cur > idx ? D.cur - 1 : D.cur; D.cur = nc; texTell(); loadPage(nc, true).then(function () { texNavPaint(); toast(pg.title + " entfernt – Preis wird neu berechnet"); });
  }
  function texTell() { D.texPrice = "Preis wird berechnet …"; var el = D.root.querySelector("#pdTexPrice"); if (el) el.textContent = D.texPrice; if (D.o.onTexPositions) D.o.onTexPositions(D.tex.pages.map(function (x) { return x.slug; })); }
  function texApi() { return { has: function () { return D.tex.pages.map(function (x) { return x.slug; }); }, add: texAdd, del: function (slug) { texDel(slug); } }; }
  function texColorSet(hex, name) { if (!D || !D.tex) return; D.tex.color = hex;
    if (name) { D.tex.colorName = name; var sm = document.querySelector(".pd-top .ttl small"); if (sm) sm.textContent = (D.tex.kind === "cap" ? "Cap-Designer · " : "Textil-Designer · ") + name + " · " + (D.tex.methodName || ""); }   // Farbname in der Kopfzeile mitführen (blieb beim Farbwechsel stehen)
    D.c.requestRenderAll(); }   // Kleidungsstück neu einfärben (Foto wird je Farbe zwischengespeichert)
  function texSideRefresh() { if (D && D.tex && D.panel === "prod") renderPanel(); }
  function snapshotDesign() { if (!D) return null; saveCur(); return { pages: D.pages.slice(), slugs: D.tex ? D.tex.pages.map(function (x) { return x.slug; }) : undefined }; }
  function texPrice(txt) { if (!D || !D.tex) return; D.texPrice = txt || ""; var el = D.root.querySelector("#pdTexPrice"); if (el) el.textContent = D.texPrice; }
  function texNavUpd() {   // Häkchen an Positionen, die schon etwas enthalten
    if (!D || !D.tex) return; D.root.querySelectorAll(".pd-texnav [data-page]").forEach(function (b) { var i = +b.getAttribute("data-page"), objs = i === D.cur ? D.c.getObjects() : ((D.pages[i] && D.pages[i].objects) || []), ok = objs.some(function (o) { return o && !o.__bg && o.role !== "ph"; }), m = b.querySelector(".ok"); if (m) m.hidden = !ok; });
  }
  function checkBadge() {
    if (!D || !D.root) return; texNavUpd(); var l = issues(D.cur).filter(function (x) { return x.level !== "info"; }), e = l.some(function (x) { return x.level === "error"; });
    D.root.querySelectorAll('[data-tool="check"]').forEach(function (bt) { var bd = bt.querySelector(".pd-cnt"); if (!bd) { bd = document.createElement("i"); bd.className = "pd-cnt"; bt.appendChild(bd); } bd.textContent = l.length || "✓"; bd.className = "pd-cnt " + (e ? "err" : l.length ? "warn" : "ok"); });
  }
  function checkHtml(list) {
    return '<div class="pd-sec"><h4>Aktuelle Seite</h4>' + (list.length ? '<ul class="ps-checks">' + list.map(function (x) { return '<li class="' + (x.level === "info" ? "warn" : x.level) + '">' + esc(x.text) +
      (x.idx > -1 ? '<span class="pd-fixes"><button type="button" class="ps-link" data-a="isel:' + x.idx + '">Zeigen</button>' + (x.fix === "safe" ? '<button type="button" class="ps-link" data-a="ifix:' + x.idx + ',safe">In den Sicherheitsabstand schieben</button>' : x.fix === "bleed" ? '<button type="button" class="ps-link" data-a="ifix:' + x.idx + ',bleed">Bis zum Beschnittrand ziehen</button>' : "") + "</span>" : "") + "</li>"; }).join("") + "</ul>" : '<ul class="ps-checks"><li>Keine Auffälligkeiten – Texte im Sicherheitsabstand, Bilder ausreichend aufgelöst.</li></ul>') +
      '<div class="pd-geo"><span><i class="t"></i>Endformat <b>' + mmT(D.mm.w) + " × " + mmT(D.mm.h) + ' mm</b></span><span><i class="b"></i>Beschnitt (Druckzugabe) <b>' + mmT(D.b) + ' mm</b> je Seite → Datei ' + mmT(D.mm.w + 2 * D.b) + " × " + mmT(D.mm.h + 2 * D.b) + ' mm</span><span><i class="s"></i>Sicherheitsabstand <b>' + mmT(D.safe) + ' mm</b> – Texte &amp; Logos innerhalb</span>' + (D.cas > 0 ? '<span><i class="s" style="border-color:#8e8e93;background:rgba(60,60,67,.28)"></i>Kassette unten <b>ca. ' + mmT(D.cas) + ' mm</b> – verschwindet im Standfuß, nur Hintergrund</span>' : "") + '</div><p class="pd-muted">Hintergründe und randlose Bilder bis zum äußeren Rand (Beschnitt) ziehen. Farben werden für den Druck in CMYK umgerechnet.' + (D.panels > 1 ? " Falzlinien sind grün markiert – keine Texte über der Falz." : "") + (D.asFail ? " Automatisches Speichern im Browser war nicht möglich (zu groß) – nutze „Link“." : "") + "</p></div>";
  }

  // ── Vorschau, Export ──
  function renderPreview(maxSide, q) {
    var c = D.c, v = c.viewportTransform.slice(), act0 = act(); c.discardActiveObject(); D.exporting = true;
    var hidden = c.getObjects().filter(function (o) { return o.role === "ph" && o.visible; }); hidden.forEach(function (o) { o.visible = false; });
    c.setViewportTransform([1, 0, 0, 1, 0, 0]);
    var R = D.tex ? garmentBox() : { x: D.trim.x, y: D.trim.y, w: D.trim.w, h: D.trim.h }; if (D.tex) D.pvGarment = true;
    var k = (maxSide || 1400) / Math.max(R.w, R.h), url = c.toDataURL({ format: D.tex ? "png" : "jpeg", quality: q || 0.9, left: R.x, top: R.y, width: R.w, height: R.h, multiplier: k }); D.pvGarment = false;
    hidden.forEach(function (o) { o.visible = true; }); c.setViewportTransform(v); D.exporting = false; if (act0 && c.getObjects().indexOf(act0) > -1) c.setActiveObject(act0); c.requestRenderAll();
    return url;
  }
  function exportSVG(only) {   // only: nur diese Elemente (Sonderfarben-Linien); sonst Druckfarben ohne Linien und „nur Weiß“
    var c = D.c, v = c.viewportTransform.slice(); c.discardActiveObject(); D.exporting = true;
    var tmp = c.getObjects().filter(function (o) { return !o.excludeFromExport && (only ? !only(o) : (!o.visible || o.role === "ph" || o.spot || (D.ink && D.ink.white && o.wh === "only"))); }); tmp.forEach(function (o) { o.excludeFromExport = true; });   // Platzhalter/ausgeblendet nie drucken
    c.setViewportTransform([1, 0, 0, 1, 0, 0]);
    // „strokeUniform“ (Kontur bleibt beim Skalieren gleich dick) kennt svg-to-pdfkit nicht (vector-effect) → für den Export Kontur/Strichmuster durch die Skalierung teilen
    var adj = []; (function walk(list) { list.forEach(function (o) { if (o.type === "group") walk(o.getObjects()); if (o.strokeUniform && o.stroke && o.strokeWidth) { var sc = o.getObjectScaling(), k = Math.sqrt(Math.abs(sc.scaleX * sc.scaleY)) || 1; if (Math.abs(k - 1) > 1e-3) { var cp = o.getCenterPoint(); adj.push([o, o.strokeWidth, o.strokeDashArray, o.left, o.top]); o.strokeWidth /= k; if (o.strokeDashArray) o.strokeDashArray = o.strokeDashArray.map(function (d) { return d / k; }); o.setPositionByOrigin(cp, "center", "center"); } } }); })(c.getObjects());
    var svg; try { svg = c.toSVG({ viewBox: { x: 0, y: 0, width: D.W, height: D.H }, width: D.W, height: D.H, suppressPreamble: true }); } finally { adj.forEach(function (a) { a[0].set({ strokeWidth: a[1], strokeDashArray: a[2], left: a[3], top: a[4] }); a[0].setCoords(); }); }
    tmp.forEach(function (o) { o.excludeFromExport = false; }); c.setViewportTransform(v); D.exporting = false; c.requestRenderAll();
    return svg;
  }
  function texColors() {
    var cols = {}, photo = false;
    (function walk(list) { (list || []).forEach(function (o) { if (!o || o.__bg || o.visible === false || o.role === "ph") return; if (o.objects) walk(o.objects);
      if (o.type === "image") { photo = true; return; } if (o.grad || (o.fill && typeof o.fill === "object")) photo = true;
      if (typeof o.fill === "string" && o.fill && !/rgba\(\d+,\s*\d+,\s*\d+,\s*0\)|transparent|none/.test(o.fill)) cols[hexOf(o.fill)] = 1;
      if (o.stroke && typeof o.stroke === "string" && (o.strokeWidth || 0) > 0) cols[hexOf(o.stroke)] = 1;
      if (o.boxBg && o.boxBg.c) cols[hexOf(o.boxBg.c)] = 1; }); })([].concat.apply([], D.pages.map(function (p) { return (p && p.objects) || []; })));
    return { colors: Object.keys(cols).length, photo: photo };
  }
  function eachPage(fn) { // nacheinander alle Seiten laden und fn ausführen
    saveCur(); var start = D.cur, res = [], i = 0;
    return new Promise(function (resolve, reject) {
      (function next() { if (i >= D.sides) return loadPage(start, true).then(function () { resolve(res); }); loadPage(i, true).then(function () { try { res.push(fn(i)); } catch (e) { return reject(e); } i++; next(); }).catch(reject); })();
    });
  }
  // Gefalzte Vorschau: offenes Blatt in Felder geteilt, im Zickzack angewinkelt – so sieht der Folder halb geöffnet aus
  function foldMock(src, xs, wmm, hmm, back) {
    var e = [0].concat(xs.slice().sort(function (a, b) { return a - b; })).concat([wmm]), H = 230, k = H / hmm, W = wmm * k;
    return '<div class="ps-fold" role="img" aria-label="Vorschau gefalzt">' + e.slice(0, -1).map(function (x0, i) { var w = (e[i + 1] - x0) * k;
      return '<i style="width:' + w.toFixed(1) + "px;height:" + H + "px;background-image:url(" + src + ");background-size:" + W.toFixed(1) + "px " + H + "px;background-position:" + (-x0 * k).toFixed(1) + "px 0;transform:rotateY(" + (i % 2 ? -20 : 20) + "deg)" + (i ? ";margin-left:" + (-w * 0.06).toFixed(1) + "px" : "") + '"></i>'; }).join("") + "</div>" + (back ? '<div class="ps-fold-in"><img src="' + back + '" alt=""><span>Innenseite</span></div>' : "");
  }
  function mock(previews) {
    if (D.tex) return '<div class="ps-thumbs">' + previews.map(function (s, i) { return '<figure><img src="' + s + '" alt=""><figcaption>' + esc(D.tex.pages[i].title) + "</figcaption></figure>"; }).join("") + '</div><p class="pd-muted">Vorschau – Bildschirmfarben können vom Druck abweichen.</p>';
    if (D.fold && D.fold.x && D.fold.x.length) return '<div class="ps-mock ps-mock-fold">' + foldMock(previews[0], D.fold.x, D.mm.w, D.mm.h, previews[1]) + '<span class="cap">Vorschau gefalzt – Bildschirmfarben können vom Druck abweichen</span></div>';
    var k = D.o.product.key, wall = k === "plakate" || k === "rollups", wpct = k === "visitenkarten" ? 46 : k === "aufkleber" ? 38 : k === "rollups" ? 22 : 40, land = D.mm.w >= D.mm.h;
    var sheet = function (src, cls) { return '<div class="sheet ' + (cls || "") + (D.round ? " round" : "") + '" style="width:' + (land ? wpct * 1.25 : wpct) + '%"><img src="' + src + '" alt=""></div>'; };
    return '<div class="ps-mock' + (wall ? " wall" : "") + '">' + (previews[1] && !wall ? sheet(previews[1], "back") : "") + sheet(previews[0]) + (k === "rollups" ? '<div class="stand" style="width:' + (wpct + 6) + '%"></div>' : "") + '<span class="cap">Vorschau – Bildschirmfarben können vom Druck abweichen</span></div>';
  }
  /* 3D-Vorschau (print/view3d.js, erst bei Bedarf geladen – Simon 20.11.2026): Folder je Falzart auf- und zuklappen, flache Drucksachen drehen, Lichtreflexe je
     Veredelung, Schatten. Nicht für Textil, Roll-ups, Plakate an der Wand und sehr große Formate – dort bleibt die bisherige Vorschau; ebenso ohne WebGL. */
  var p3d = null;
  function need3d() { if (window.PS3D) return Promise.resolve(window.PS3D); if (!p3d) p3d = loadScript({ src: "/print/view3d.js?v=" + (window.PRINT_V || "1") }).then(function () { return window.PS3D || null; }, function () { p3d = null; return null; }); return p3d; }
  function look3d() { var s = D.o.sel || {}, fin = String(s.finish || ""), mat = String(s.material || ""), g = /(\d{2,3})gr/.exec(mat), rc = /^(\d+(?:[.,]\d+)?)_?mm/.exec(String(s.rounded_corners || ""));
    return { finish: /soft_?touch/.test(fin) ? "soft" : /gloss/.test(fin) ? "gloss" : /matt|scratch/.test(fin) ? "matt" : /gesatineerd|gloss/.test(mat) ? "coated" : /silk/.test(mat) ? "matt" : "none", gsm: g ? +g[1] : 0, radius: rc ? parseFloat(rc[1].replace(",", ".")) : 0 }; }
  function can3d() { var k = D.o.product.key; return !D.tex && !D.cas && k !== "rollups" && k !== "plakate" && (!!D.fold || Math.max(D.mm.w, D.mm.h) <= 700); }
  function preview() {
    busy("Vorschau wird erstellt …");
    var use3d = can3d();
    eachPage(function () { return renderPreview(use3d && D.fold ? 2000 : use3d ? 1500 : 1100); }).then(function (pv) { busy(false);
      modal('<h3>Vorschau</h3>' + (D.tex ? '<p class="pd-muted">Nur Vorschau zur Visualisierung – Schnitt, Farbe und Lage können am gelieferten Kleidungsstück abweichen.</p>' : "") + (use3d ? '<div class="pd-3d" id="pd3d">' + mock(pv) + "</div>" : mock(pv)) + '<div class="ps-thumbs" style="margin-top:14px">' + pv.map(function (s, i) { return '<figure><img src="' + s + '" alt=""><figcaption>' + (D.tex ? esc((D.tex.pages[i] || {}).title || "") : (pv.length > 1 ? sideName(i) : "Endformat") + " – so wird geschnitten") + "</figcaption></figure>"; }).join("") + '</div><div class="foot"><button class="ps-btn primary" data-a="m:ok">Schließen</button></div>', null, "wide");
      if (use3d) need3d().then(function (P3) { var host = document.getElementById("pd3d"); if (!host || !P3 || !D) return; var lk = look3d();
        P3.mount(host, { pages: pv, mm: D.mm, folds: D.fold, shape: D.shape || "", radius: lk.radius, finish: lk.finish, gsm: lk.gsm, caption: "Vorschau – Farben am Bildschirm können vom Druck abweichen" }); });
    }).catch(function (e) { busy(false); toast(e.message, true); });
  }
  function finish() {
    busy("Druckdaten werden geprüft …");
    var all = [];
    eachPage(function (i) { all = all.concat(issues(i)); return { svg: exportSVG(), pv: renderPreview(1400), white: D.tex ? "" : whiteMask(), spots: D.tex ? [] : spotSVGs() }; }).then(function (res) {
      busy(false);
      var errs = all.filter(function (x) { return x.level === "error"; }), warns = all.filter(function (x) { return x.level !== "error"; });
      modal('<h3>Druckdaten-Check</h3>' + mock(res.map(function (r) { return r.pv; })) +
        '<ul class="ps-checks">' + (all.length ? all.map(function (x) { return '<li class="' + (x.level === "info" ? "warn" : x.level) + '">' + esc(x.text) + "</li>"; }).join("") : '<li>Alles im grünen Bereich: Texte im Sicherheitsabstand, Bilder ausreichend aufgelöst.</li>') + "</ul>" +
        '<p class="pd-muted" style="margin-top:10px">' + (D.tex ? (D.tex.kind === "cap" ? "Die Ansicht auf der Cap ist nur eine Vorschau zur Visualisierung – vor der Produktion wird dein Design fürs Sticken digitalisiert. " : "") + "Die Ansicht auf dem Kleidungsstück ist nur eine Vorschau zur Visualisierung – Schnitt, Farbe und Lage können am gelieferten Stück abweichen. Im nächsten Schritt erzeugen wir die Logo-PDF für die Druckerei – eine Seite je Druckposition in Größe der Druckfläche, Hintergrund transparent (nur dein Design wird gedruckt)." : "Im nächsten Schritt erzeugen wir das Druck-PDF (" + (D.mm.w + 2 * D.b) + " × " + (D.mm.h + 2 * D.b) + " mm inkl. Beschnitt, Schriften eingebettet, CMYK) und prüfen es nochmals.") + "</p>" +
        '<div class="foot"><button class="ps-btn" data-a="m:back">Weiter bearbeiten</button><button class="ps-btn primary" data-a="m:pdf">' + (errs.length ? "Trotzdem Druck-PDF erstellen" : "Druck-PDF erstellen") + "</button></div>", function (a) {
          if (a !== "pdf") return;
          busy("Druck-PDF wird erstellt …");
          var o = D.o, body = { product: o.product.key, sel: o.sel, copies: o.copies, urgency: o.urgency, custom: o.custom, textile: o.textileSel || undefined, pages: res.map(function (r) { return r.svg; }), white: D.ink && D.ink.white ? res.map(function (r) { return r.white || ""; }) : undefined, spots: res.some(function (r) { return r.spots && r.spots.length; }) ? res.map(function (r) { return r.spots || []; }) : undefined, warnings: warns.filter(function (x) { return x.level === "warn" && !/dpi/.test(x.text); }).map(function (x) { return x.text; }).slice(0, 10) };
          fetch("/print/api/design", { method: "POST", headers: { "Content-Type": "application/json", "X-Print-Shop": "1" }, body: JSON.stringify(body) }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "Fehler " + r.status }; }); }).then(function (j) {
            busy(false);
            if (!j.ok) { toast(j.error || "PDF konnte nicht erstellt werden", true); return; }
            saveCur(); var design = { pages: D.pages.slice(), slugs: D.tex ? D.tex.pages.map(function (x) { return x.slug; }) : undefined }, pv = res.map(function (r) { return r.pv; }), cb = D.o.onDone, meta = D.tex ? texColors() : null;
            autosave(); close(true); cb(j, pv, design, meta);
          }).catch(function () { busy(false); toast("Keine Verbindung – bitte erneut versuchen", true); });
        }, "wide");
    }).catch(function (e) { busy(false); toast(e.message || "Export fehlgeschlagen", true); });
  }
  function saveLink() {
    saveCur(); if (!window.PrintShop || !window.PrintShop.saveDraftLink) return;
    busy("Entwurf wird gespeichert …");
    var pv = ""; try { pv = renderPreview(180, 0.62); } catch (e) {}
    window.PrintShop.saveDraftLink({ pages: D.pages }, pv.length < 16000 ? pv : "").then(function (j) { busy(false);
      if (!j.ok) { toast(j.error || "Speichern fehlgeschlagen", true); return; }
      modal('<h3>Entwurf gespeichert</h3><p class="pd-muted">Mit diesem Link kannst du die Gestaltung später (auch auf einem anderen Gerät) weiterbearbeiten. Er ist 60 Tage gültig – wer ihn kennt, kann den Entwurf öffnen.</p><input class="pd-in" id="pdLink" readonly value="' + esc(j.url) + '" style="margin-top:10px"><div class="foot"><button class="ps-btn" data-a="m:ok">Schließen</button><button class="ps-btn primary" data-a="m:copy">Link kopieren</button></div>', function (a) { if (a === "copy") { var i = document.getElementById("pdLink"); try { navigator.clipboard.writeText(i.value).then(function () { toast("Link kopiert"); }); } catch (e) { i.select(); document.execCommand("copy"); toast("Link kopiert"); } return true; } });
    }).catch(function () { busy(false); toast("Speichern fehlgeschlagen", true); });
  }
  function busy(t) { var b = D && D.root.querySelector(".pd-busy"); if (!t) { if (b) b.remove(); return; } if (!b) { b = document.createElement("div"); b.className = "pd-busy"; D.root.querySelector(".pd-stage").appendChild(b); } b.innerHTML = '<span><span class="ps-spin"></span> ' + esc(t) + "</span>"; }
  document.addEventListener("input", function (e) { if (D && e.target && e.target.id === "pdAiQ") D.aiQ = e.target.value; });
  // KI-Assistent: Vorschlag (Stil, Texte, Farben, Schriften) vom Server holen und als Vorlage anwenden
  function aiRun() {
    var ta = D.root.querySelector("#pdAiQ"), q = ta ? ta.value.trim() : ""; D.aiQ = q;
    if (q.length < 4) { D.aiErr = "Beschreib kurz, was du gestalten möchtest."; renderPanel(); return; }
    var run = function () {
      D.aiBusy = true; D.aiErr = ""; renderPanel();
      var stl = PrintTemplates.list(D.o.product.key).map(function (x) { var s = PrintTemplates.styles[x.id] || {}; return { id: x.id, bg: s.bg, fg: s.fg, ac: s.ac, ac2: s.ac2, fh: s.fh, fb: s.fb }; });
      window.PrintShop.api("/print/api/ai/design", { product: D.o.product.key, brief: q, w: D.mm.w, h: D.mm.h, styles: stl }).then(function (j) {
        D.aiBusy = false;
        if (!j.ok) { D.aiErr = j.error || "Das hat nicht geklappt."; renderPanel(); return; }
        var d = j.design || {}, texts = {}; "HSOBFAW".split("").forEach(function (k) { if (typeof d[k] === "string") texts[k] = d[k]; });
        if (!PrintTemplates.list(D.o.product.key).some(function (x) { return x.id === d.style; })) d.style = PrintTemplates.list(D.o.product.key)[0].id;
        applyTemplate(d.style, false, { texts: texts, pal: d.pal, noImg: d.photo === false }).then(function () { changed(); D.aiTip = d.tip || ""; renderPanel(); toast("KI-Vorschlag übernommen – alles bleibt frei anpassbar" + (j.left != null && j.left < 0.05 ? " (heutiges KI-Kontingent fast aufgebraucht)" : "")); });
      }).catch(function () { D.aiBusy = false; D.aiErr = "Keine Verbindung – bitte erneut versuchen."; renderPanel(); });
    };
    if (D.dirty) modal('<h3>KI-Vorschlag übernehmen?</h3><p class="pd-muted">Der Vorschlag ersetzt deine aktuelle Gestaltung.</p><div class="foot"><button class="ps-btn" data-a="m:no">Abbrechen</button><button class="ps-btn primary" data-a="m:yes">Übernehmen</button></div>', function (r) { if (r === "yes") run(); });
    else run();
  }
  /* Hilfe (Prüfung 20.11.2026): die wichtigsten Handgriffe für Einsteiger und die Tastenkürzel für Geübte – bisher nirgends nachzulesen */
  function help() {
    var mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ""), M = mac ? "⌘" : "Strg";
    var steps = D.tex ? [["Druckposition wählen", "Oben zwischen Brust, Rücken, Ärmel wechseln – unter „Produkt“ weitere Positionen, Farbe und Größen."], ["Motiv einfügen", "Links Text, Bilder (Logo), Formen oder QR-Code – alles landet in der markierten Druckfläche."], ["Platzieren", "Ziehen zum Verschieben, an den Ecken die Größe ändern. Nur was in der Druckfläche liegt, wird gedruckt."], ["Fertig", "„Prüfen“ zeigt Hinweise, „Vorschau“ das Ergebnis – mit „Fertig“ geht es zurück in den Shop."]]
      : [["Vorlage wählen oder leer starten", "Links unter „Vorlagen“ – Texte, Farben und Bilder bleiben frei änderbar."], ["Text ändern", (isTouch ? "Doppelt antippen" : "Doppelklick") + " auf einen Text und losschreiben – Schrift, Größe und Farbe stehen " + (isTouch ? "unter „Bearbeiten“." : "rechts.")], ["Bilder & Logo", "Auf einen Platzhalter „+ Bild“ " + (isTouch ? "tippen" : "klicken") + " oder links „Bilder“ – wir zeigen dir, ob die Auflösung reicht."], ["Ränder beachten", "Hintergründe bis an den äußeren Rand ziehen, Texte und Logos innerhalb der gestrichelten Linie halten."], ["Fertig", "„Prüfen“ zeigt Hinweise, „Vorschau“ das Ergebnis – „Fertig“ erstellt das Druck-PDF."]];
    var keys = [[M + " Z", "Rückgängig"], [M + " ⇧ Z", "Wiederholen"], [M + " C · V · X", "Kopieren · Einfügen · Ausschneiden"], [M + " D", "Duplizieren"], ["Entf", "Löschen"], ["Pfeiltasten", "Verschieben (mit ⇧ in großen Schritten)"], ["⇧ + Klick", "Mehrere Elemente auswählen"], [M + " A", "Alles auswählen"], [M + " G · " + M + " ⇧ G", "Gruppieren · Gruppe auflösen"], ["Leertaste + Ziehen", "Ansicht verschieben"], ["+ · − · 0", "Vergrößern · Verkleinern · Einpassen"], ["⇧ 2", "Auf die Auswahl zoomen"], ["Rechtsklick", "Menü mit allen Befehlen"], ["Esc", "Auswahl aufheben"]];
    modal('<h3>So funktioniert der Designer</h3><ol class="pd-help-s">' + steps.map(function (x) { return "<li><b>" + esc(x[0]) + "</b><span>" + esc(x[1]) + "</span></li>"; }).join("") + "</ol>" +
      (isTouch ? '<p class="pd-muted">Am Handy: mit zwei Fingern zoomen und die Ansicht verschieben; ein Element antippen zeigt „Bearbeiten · Duplizieren · Löschen“.</p>' : '<h4 class="pd-help-h">Tastenkürzel</h4><dl class="pd-help-k">' + keys.map(function (x) { return "<dt>" + esc(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("") + "</dl>") +
      '<div class="foot"><button type="button" class="ps-btn primary" data-a="m:ok">Alles klar</button></div>', null, "wide");
  }
  function modal(html, cb, cls) {
    var m = document.createElement("div"); m.className = "pd-modal"; m.innerHTML = '<div class="pd-dlg ' + (cls || "") + '" role="dialog" aria-modal="true">' + html + "</div>"; D.root.appendChild(m);
    var f = m.querySelector(".primary") || m.querySelector("button"); if (f) f.focus();
    m.addEventListener("click", function (e) { var t = e.target.closest("[data-a]"); if (e.target === m) { m.remove(); return; } if (!t || t.getAttribute("data-a").indexOf("m:") !== 0) return; e.stopPropagation(); var a = t.getAttribute("data-a").slice(2); var keep = cb && cb(a) === true; if (!keep) m.remove(); });
  }

  // ── Ereignisse ──
  function onClick(e) {
    var tx = e.target.closest("[data-texadd],[data-texdel]"); if (tx) { if (tx.hasAttribute("data-texadd")) texAdd(tx.getAttribute("data-texadd")); else texDel(tx.getAttribute("data-texdel")); return; }
    var t = e.target.closest("[data-a],[data-tool],[data-page],[data-tpl],[data-sw],[data-font],[data-align],[data-qrm],[data-lsel],[data-lvis],[data-llock],[data-lup],[data-ldown],[data-bdel]"); if (!t || t.disabled || !D) return;
    if (t.closest(".pd-modal")) return;
    if (D.crop && !/^(crop|zoom|fit|zsel|guides|cut|snap|grid|sheetclose)/.test(t.getAttribute("data-a") || "")) cropEnd(true);
    var c = D.c, o = act(), g = function (n) { return t.getAttribute(n); };
    if (t.hasAttribute("data-tool")) { var tl = g("data-tool"); setPanel(D.panel === tl && isTouch ? null : tl); return; }
    if (t.hasAttribute("data-page")) { loadPage(+g("data-page")); return; }
    if (t.hasAttribute("data-tpl")) { var id = g("data-tpl"); var go = function () { applyTemplate(id).then(function () { changed(); toast("Vorlage „" + PrintTemplates.styles[id].name + "“ übernommen"); if (isTouch) setPanel(null); }); }; if (D.dirty) modal('<h3>Vorlage übernehmen?</h3><p class="pd-muted">Die aktuelle Gestaltung (alle Seiten) wird ersetzt. Du kannst das mit „Rückgängig“ nicht zurückholen.</p><div class="foot"><button class="ps-btn" data-a="m:no">Abbrechen</button><button class="ps-btn primary" data-a="m:yes">Ersetzen</button></div>', function (a) { if (a === "yes") go(); }); else go(); return; }
    if (t.hasAttribute("data-sw")) { var p = g("data-sw").split("|"); setProp(p[0], p[1]); recent(p[1]); renderPanel(); return; }
    if (t.hasAttribute("data-font")) { var fam = g("data-font"), fi = fontInfo(fam) || {}; if (!o) return;
      if (o.role === "curve") { updCurve(o, { font: fam, bold: !!(o.curve.bold && fi.bold), italic: !!(o.curve.italic && fi.italic) }); return; } var bold = o.fontWeight === "bold" && fi.bold, it = o.fontStyle === "italic" && fi.italic; loadFont(fam, bold, it).then(function () { objsOf(o).forEach(function (x) { if (x.type === "textbox") { x.set({ fontFamily: fam, fontWeight: bold ? "bold" : "normal", fontStyle: it ? "italic" : "normal" }); x.initDimensions(); x.setCoords(); } }); c.requestRenderAll(); changed(); renderPanel(); }); return; }
    if (t.hasAttribute("data-align")) { setProp("textAlign", g("data-align")); renderPanel(); return; }
    if (t.hasAttribute("data-qrm")) { D.qrDraft = Object.assign({}, D.qrDraft, { mode: g("data-qrm") }); renderPanel(); return; }
    var li = function (n) { return c.getObjects()[+g(n)]; };
    if (t.hasAttribute("data-lsel")) { var x = li("data-lsel"); if (x) { c.setActiveObject(x); c.requestRenderAll(); setPanel("obj"); } return; }
    if (t.hasAttribute("data-lvis")) { var y = li("data-lvis"); if (y) { y.visible = !y.visible; if (!y.visible) c.discardActiveObject(); c.requestRenderAll(); changed(); renderPanel(); } return; }
    if (t.hasAttribute("data-llock")) { var z = li("data-llock"); if (z) { setLock(z, !z.locked); c.discardActiveObject(); c.requestRenderAll(); changed(); renderPanel(); } return; }
    if (t.hasAttribute("data-lup")) { var u = li("data-lup"); if (u) { c.bringForward(u); changed(); renderPanel(); } return; }
    if (t.hasAttribute("data-ldown")) { var dn = li("data-ldown"); if (dn && c.getObjects().indexOf(dn) > 1) { c.sendBackwards(dn); changed(); renderPanel(); } return; }
    if (t.hasAttribute("data-bdel")) { var bk = brand(); bk.colors.splice(+g("data-bdel"), 1); brand(bk); renderPanel(); return; }
    var a = g("data-a"), i = a.indexOf(":"), k = i > -1 ? a.slice(0, i) : a, v = i > -1 ? a.slice(i + 1) : "";
    switch (k) {
      case "close": modal('<h3>Designer schließen?</h3><p class="pd-muted">Deine Gestaltung bleibt in diesem Browser gespeichert und ist beim nächsten Öffnen wieder da.</p><div class="foot"><button class="ps-btn" data-a="m:no">Weiter gestalten</button><button class="ps-btn primary" data-a="m:yes">Schließen</button></div>', function (r) { if (r === "yes") { autosave(); close(); } }); break;
      case "undo": undo(false); break; case "redo": undo(true); break;
      case "help": help(); break;
      case "preview": preview(); break; case "finish": finish(); break; case "savelink": saveLink(); break;
      case "sheetclose": setPanel(null); break;
      case "guides": D.showGuides = !D.showGuides; t.setAttribute("aria-pressed", String(D.showGuides)); c.requestRenderAll(); break;
      case "cut": D.showBleed = !D.showBleed; t.setAttribute("aria-pressed", String(!D.showBleed)); c.requestRenderAll(); break;
      case "zoomin": zoomTo(c.getZoom() * 1.25); break; case "zoomout": zoomTo(c.getZoom() / 1.25); break; case "fit": fit(); break;
      case "t": addText(v); break; case "sh": addShape(v); break;
      case "spot": addSpot(v); break;
      case "spotmulti": multiLines(v); break;
      case "lndir": if (isLineSpot(o) && lineVert(o) !== (v === "v")) { var pos = linePos(o), nl = mkLine(o.spot, v === "v", Math.max(0, Math.min(v === "v" ? D.trim.w / U : D.trim.h / U, pos))); c.remove(o); c.add(nl); c.setActiveObject(nl); c.requestRenderAll(); changed(); renderPanel(); } break;
      case "wh": if (o) { (o.type === "activeSelection" ? o.getObjects() : [o]).forEach(function (x) { x.wh = v === "auto" ? undefined : v; }); changed(); renderPanel(); } break;
      case "spotset": if (o) { (o.type === "activeSelection" ? o.getObjects() : [o]).forEach(function (x) { var sp = spotOf(v);
          if (sp) { if (!x.spot) x.__fill0 = x.fill; x.spot = v; x.set({ fill: "", stroke: sp[2], strokeWidth: 2, strokeUniform: true }); }
          else if (x.spot) { x.spot = undefined; x.set({ fill: x.__fill0 || "#0a84ff", stroke: null }); } x.dirty = true; }); c.requestRenderAll(); changed(); renderPanel(); } break;
      case "ai": aiRun(); break;
      case "isel": var so = D.c.getObjects()[+v]; if (so) { D.c.setActiveObject(so); D.c.requestRenderAll(); } break;
      case "ifix": var fp = v.split(","); fixIssue(+fp[0], fp[1]); break;
      case "blank": modal('<h3>Leere Seite?</h3><p class="pd-muted">Alle Elemente werden entfernt.</p><div class="foot"><button class="ps-btn" data-a="m:no">Abbrechen</button><button class="ps-btn primary" data-a="m:yes">Leeren</button></div>', function (r) { if (r === "yes") { D.pages = PrintTemplates.blank({ sides: D.sides }).map(function () { return { objects: [] }; }); D.hist = D.pages.map(function () { return []; }); loadPage(0, true).then(changed); } }); break;
      case "img": if (v === "add" || v === "replace") pickFile().then(function (f) { if (!f) return; var ph = o && o.role === "ph" ? o : (v === "replace" && o && o.type === "image" ? o : null); if (v === "replace" && ph) { var pb = ph; addImage(f, { ph: pb }); } else addImage(f, { ph: ph }); });
        else if (v === "bg") pickFile().then(function (f) { if (f) { c.getObjects().filter(function (x) { return x.role === "bgimg"; }).forEach(function (x) { c.remove(x); }); addImage(f, { bg: true }); } });
        else if (v === "fill" && o && o.type === "image") { var s = Math.max(D.W / o.width, D.H / o.height); o.set({ scaleX: s, scaleY: s, angle: 0, left: (D.W - o.width * s) / 2, top: (D.H - o.height * s) / 2 }); o.setCoords(); c.requestRenderAll(); changed(); }
        break;
      case "bgimg": c.getObjects().filter(function (x) { return x.role === "bgimg"; }).forEach(function (x) { c.remove(x); }); renderPanel(); break;
      case "qr": makeQR(); break;
      case "bold": if (o && o.role === "curve") { updCurve(o, { bold: !o.curve.bold }); break; } if (o) { var nb = o.fontWeight === "bold" ? "normal" : "bold"; loadFont(o.fontFamily, nb === "bold", o.fontStyle === "italic").then(function () { setProp("fontWeight", nb); renderPanel(); }); } break;
      case "italic": if (o && o.role === "curve") { updCurve(o, { italic: !o.curve.italic }); break; } if (o) { var ni = o.fontStyle === "italic" ? "normal" : "italic"; loadFont(o.fontFamily, o.fontWeight === "bold", ni === "italic").then(function () { setProp("fontStyle", ni); renderPanel(); }); } break;
      case "upper": if (o && o.type === "textbox") { o.set("text", o.text === o.text.toUpperCase() ? o.text.toLowerCase().replace(/(^|\s)\S/g, function (m) { return m.toUpperCase(); }) : o.text.toUpperCase()); o.initDimensions(); c.requestRenderAll(); changed(); syncTextArea(); } break;
      case "nofill": setProp("fill", null); renderPanel(); break;
      case "flipx": setProp("flipX", !(o && o.flipX)); renderPanel(); break;
      case "flipy": setProp("flipY", !(o && o.flipY)); renderPanel(); break;
      case "rot": if (o) { o.rotate(((o.angle || 0) + (+v) + 360) % 360); o.setCoords(); c.requestRenderAll(); changed(); renderPanel(); } break;
      case "ratio": if (o) { o.ratio = !o.ratio; ratioCtl(o); c.requestRenderAll(); changed(); renderPanel(); } break;
      case "under": setProp("underline", !(o && o.underline)); renderPanel(); break;
      case "strike": setProp("linethrough", !(o && o.linethrough)); renderPanel(); break;
      case "nostroke": setProp("stroke", null); renderPanel(); break;
      case "box": if (o && o.type === "textbox") { o.boxBg = o.boxBg ? null : { c: hexOf(bgRect().fill) === "#0a0a0f" ? "#ffffff" : "#ffe600", p: 2 * U, r: 1.5 * U }; o.dirty = true; c.requestRenderAll(); changed(); renderPanel(); } break;
      case "tocurve": if (o && o.type === "textbox") { var q0 = { text: String(o.text).replace(/\s+/g, " ").slice(0, 120), r: r1(Math.max(15, o.getScaledWidth() / U * 0.6)), up: true, font: o.fontFamily, size: r1(o.fontSize * (o.scaleY || 1) / U / PT), color: typeof o.fill === "string" ? o.fill : "#1d1d1f", bold: o.fontWeight === "bold", italic: o.fontStyle === "italic", ls: o.charSpacing || 0 };
        loadFont(q0.font, q0.bold, q0.italic).then(function () { replaceObj(o, curveObj(q0)); }); } break;
      case "cv": if (o && o.role === "curve") updCurve(o, { up: v === "up" }); break;
      case "ico": addIcon(+v); break;
      case "crop": if (!v) cropStart(); else cropEnd(v === "ok"); break;
      case "mask": if (o && o.type === "image") { o.mask = v === "none" ? null : v; applyMask(o); c.requestRenderAll(); changed(); renderPanel(); } break;
      case "fx": if (o && o.type === "image") { var fx = Object.assign({}, o.fx); if (v === "reset") fx = {}; else fx[v] = !fx[v]; o.fx = fx; runFx(o); } break;
      case "gm": var gp = v.split("|"), tg = gp[0] === "bg" ? bgRect() : o; if (!tg) break;
        if (gp[1] === "solid") { var c0 = tg.grad ? tg.grad.c[0] : (typeof tg.fill === "string" && tg.fill ? tg.fill : "#ffffff"); tg.grad = null; tg.set("fill", c0); tg.dirty = true; c.requestRenderAll(); changed(); }
        else { var base = tg.grad ? tg.grad.c : [typeof tg.fill === "string" && tg.fill ? hexOf(tg.fill) : "#0a84ff"]; if (base.length < 2) base = [base[0], base[0] === "#ffffff" ? "#0a84ff" : "#ffffff"]; setGrad(tg, { t: gp[1], c: base.slice(), a: tg.grad ? tg.grad.a : 90 }); }
        renderPanel(); break;
      case "gn": var tg2 = v === "bg" ? bgRect() : o; if (tg2 && tg2.grad) { var gc = tg2.grad.c.slice(); if (gc.length < 3) gc.splice(1, 0, "#ffe600"); else gc.splice(1, 1); setGrad(tg2, Object.assign({}, tg2.grad, { c: gc })); renderPanel(); } break;
      case "dash": if (o) { objsOf(o).forEach(function (x) { setDash(x, v); if (v !== "solid" && !x.stroke) x.set({ stroke: "#000000", strokeWidth: Math.max(x.strokeWidth || 0, 0.3 * U) }); }); c.requestRenderAll(); changed(); renderPanel(); } break;
      case "eye": if (window.EyeDropper) new window.EyeDropper().open().then(function (r) { if (!D) return; setProp(v, r.sRGBHex); recent(r.sRGBHex); renderPanel(); }).catch(function () {}); break;
      case "pg": if (D.sides < 2) break; if (v === "swap") { saveCur(); D.pages.reverse(); D.hist.reverse(); D.fut.reverse(); loadPage(D.cur, true).then(function () { changed(); toast("Seiten getauscht"); }); }
        else { var tp = D.cur ? 0 : 1; modal('<h3>Seite duplizieren?</h3><p class="pd-muted">Die ' + sideName(tp) + ' wird durch eine Kopie der ' + sideName(D.cur) + ' ersetzt. Auf der ' + sideName(tp) + ' kannst du das mit „Rückgängig“ zurücknehmen.</p><div class="foot"><button class="ps-btn" data-a="m:no">Abbrechen</button><button class="ps-btn primary" data-a="m:yes">Kopieren</button></div>', function (r) {
          if (r !== "yes") return; saveCur(); D.pages[tp] = JSON.parse(JSON.stringify(D.pages[D.cur])); loadPage(tp).then(function () { var hh = D.hist[tp], sn = JSON.stringify(snapshot()); if (hh[hh.length - 1] !== sn) hh.push(sn); D.fut[tp] = []; updUndo(); changed(); toast("Seite kopiert – du bist jetzt auf der " + sideName(tp)); }); }); }
        break;
      case "zsel": zoomSel(); break;
      case "snap": D.snap = !D.snap; t.setAttribute("aria-pressed", String(D.snap)); toast(D.snap ? "Ausrichtungshilfen an" : "Ausrichtungshilfen aus"); break;
      case "grid": D.grid = !D.grid; t.setAttribute("aria-pressed", String(D.grid)); c.requestRenderAll(); break;
      case "align": align(v); break; case "dist": distribute(v); break;
      case "front": case "fwd": case "bwd": case "back": arrange(k); break;
      case "group": if (o && o.type === "activeSelection") { o.toGroup(); c.requestRenderAll(); changed(); setPanel("obj"); } break;
      case "ungroup": if (o && o.type === "group") { o.toActiveSelection(); c.requestRenderAll(); changed(); setPanel("obj"); } break;
      case "lock": if (o) { objsOf(o).forEach(function (x) { setLock(x, true); }); c.discardActiveObject(); c.requestRenderAll(); changed(); toast("Gesperrt – über „Ebenen“ wieder entsperren"); } break;
      case "unlock": if (o) { setLock(o, false); c.requestRenderAll(); changed(); renderPanel(); } break;
      case "dup": duplicate(); break; case "del": delSel(); break;
      case "cm": ctxAct(v); break;
      case "brand": var b = brand();
        if (v === "add") { var col = D.root.querySelector("#pdBrandC").value; if (b.colors.indexOf(col) < 0) b.colors.push(col); b.colors = b.colors.slice(-12); brand(b); renderPanel(); }
        else if (v === "logo") pickFile().then(function (f) { if (!f) return; readImage(f).then(function (im) { if (im.src.length > 2.5e6) { toast("Logo ist zu groß zum Merken (max. ca. 1,8 MB)", true); return; } b.logo = im.src; brand(b); renderPanel(); toast("Logo gemerkt"); }).catch(function (er) { toast(er.message, true); }); });
        else if (v === "logodel") { b.logo = null; brand(b); renderPanel(); }
        else if (v === "logoins" && b.logo) { fetch(b.logo).then(function (r) { return r.blob(); }).then(function (bl) { addImage(new File([bl], "Logo.png", { type: bl.type }), { ph: o && o.role === "ph" ? o : null, name: "Logo" }); }); }
        break;
    }
  }
  function onInput(e) {
    var t = e.target, o = act(); if (!D) return;
    if (t.id === "pdTA" && o && o.type === "textbox") { o.set("text", t.value); o.initDimensions(); o.setCoords(); D.c.requestRenderAll(); changed(); return; }
    if (t.hasAttribute("data-gc") || t.hasAttribute("data-ga")) { var q = (t.getAttribute("data-gc") || t.getAttribute("data-ga")).split("|"), tg = q[0] === "bg" ? bgRect() : o; if (!tg || !tg.grad) return; var ng = Object.assign({}, tg.grad, { c: tg.grad.c.slice() }); if (t.hasAttribute("data-gc")) ng.c[+q[1]] = t.value; else { ng.a = +t.value; var sa = t.parentNode.querySelector("span"); if (sa) sa.textContent = t.value + "°"; } setGrad(tg, ng); return; }
    if (t.hasAttribute("data-fx") || t.hasAttribute("data-cvr") || t.hasAttribute("data-cvls")) { var sf = t.parentNode.querySelector("span"); if (sf) sf.textContent = t.value + (t.hasAttribute("data-cvr") ? " mm" : ""); return; }
    if (t.getAttribute("data-range") === "fontPt" && o) { setNum("fontSize", parseFloat(t.value)); var sp = t.parentNode.querySelector("span"), nf = D.P.querySelector('[data-num="fontSize"]'); if (sp) sp.textContent = t.value + " pt"; if (nf) nf.value = t.value; return; }
    if (t.hasAttribute("data-range") && o) { var k = t.getAttribute("data-range"), v = parseFloat(t.value); setProp(k, v); var s = t.parentNode.querySelector("span"); if (s) s.textContent = k === "opacity" ? Math.round(v * 100) + " %" : k === "lineHeight" || k === "strokeWidth" ? r1(v) : Math.round(v); return; }
    if (t.hasAttribute("data-color")) { var key = t.getAttribute("data-color"); setProp(key, t.value); var hx = D.P.querySelector('[data-hex="' + key + '"]'); if (hx) hx.value = t.value; return; }
    if (t.hasAttribute("data-qr")) { D.qrDraft = D.qrDraft || {}; D.qrDraft[t.getAttribute("data-qr")] = t.value; return; }
  }
  function onChange(e) {
    var t = e.target; if (!D) return;
    if (t.hasAttribute("data-num")) { setNum(t.getAttribute("data-num"), parseFloat(String(t.value).replace(",", "."))); renderPanel(); return; }
    if (t.hasAttribute("data-hex")) { var v = t.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { v = v[0] === "#" ? v : "#" + v; setProp(t.getAttribute("data-hex"), v); recent(v); renderPanel(); } return; }
    if (t.hasAttribute("data-color")) { recent(t.value); renderPanel(); return; }
    var o = act(); if (!o) return;
    if (t.hasAttribute("data-fx") && o.type === "image") { var fx = Object.assign({}, o.fx); fx[t.getAttribute("data-fx")] = parseFloat(t.value) || 0; o.fx = fx; runFx(o); return; }
    if (o.role === "curve") { if (t.hasAttribute("data-cvt")) updCurve(o, { text: t.value.slice(0, 200) || " " }); else if (t.hasAttribute("data-cvr")) updCurve(o, { r: Math.max(5, parseFloat(t.value) || 30) }); else if (t.hasAttribute("data-cvls")) updCurve(o, { ls: parseFloat(t.value) || 0 }); return; }
  }
  // ── Rechtsklick-Menü ──
  function ctxOpen(x, y, ev) {
    var c = D.c, old = D.root.querySelector(".pd-ctx"); if (old) old.remove(); if (D.crop) return;
    var tg = ev && ev.clientX != null ? c.findTarget(ev, false) : null, o = act();
    if (tg && !tg.__bg && tg.selectable !== false && (!o || objsOf(o).indexOf(tg) < 0)) { c.setActiveObject(tg); c.requestRenderAll(); o = tg; }
    if (tg && tg.locked) o = null;
    var mac = /Mac|iPhone|iPad/.test(navigator.platform || ""), K = function (k) { return isTouch ? "" : '<kbd>' + (mac ? "⌘" : "Strg+") + k + "</kbd>"; };
    var it = function (a, label, kb, dis) { return '<button type="button" role="menuitem" data-a="' + a + '"' + (dis ? " disabled" : "") + "><span>" + label + "</span>" + (kb || "") + "</button>"; }, sep = '<hr>';
    var h = "";
    if (o) {
      var one = objsOf(o).length === 1 ? objsOf(o)[0] : null, img = one && one.type === "image", txt = one && (one.type === "textbox" || one.role === "curve");
      h = it("cm:copy", "Kopieren", K("C")) + it("cm:cut", "Ausschneiden", K("X")) + it("cm:paste", "Einfügen", K("V"), !D.clip) + it("dup", "Duplizieren", K("D")) + it("del", "Löschen", isTouch ? "" : "<kbd>Entf</kbd>") + sep +
        it("cm:stcopy", "Stil kopieren") + it("cm:stpaste", "Stil einfügen", "", !D.style) + sep +
        it("front", "Ganz nach vorne") + it("fwd", "Eine Ebene nach vorne") + it("bwd", "Eine Ebene nach hinten") + it("back", "Ganz nach hinten") + sep +
        it("cm:pc", "Auf der Seite zentrieren") + it("cm:ph", "Waagrecht zentrieren") + it("cm:pv", "Senkrecht zentrieren") +
        (one ? it("cm:pfill", img ? "Seite ausfüllen (bis in den Beschnitt)" : "Auf Seitengröße ziehen") : "") + sep +
        it("flipx", "Waagrecht spiegeln") + it("flipy", "Senkrecht spiegeln") + it("rot:90", "90° drehen") + it("cm:rot0", "Drehung zurücksetzen") + sep +
        (o.type === "activeSelection" ? it("group", "Gruppieren", K("G")) + it("align:al", "Links ausrichten") + it("align:ac", "Mittig ausrichten") + it("align:ar", "Rechts ausrichten") : "") +
        (one && one.type === "group" && !one.role ? it("ungroup", "Gruppierung aufheben") : "") +
        (img ? it("img:replace", "Bild ersetzen") + it("crop", "Zuschneiden") : "") +
        (txt && one.type === "textbox" ? it("upper", "GROSS / klein umschalten") : "") +
        it("cm:op100", "Deckkraft 100 %", "", (o.opacity == null ? 1 : o.opacity) === 1) + it("cm:op50", "Deckkraft 50 %") + sep +
        it("lock", "Sperren") + it("zsel", "Heranzoomen");
    } else {
      var locked = c.getObjects().some(function (x) { return x.locked; });
      h = it("cm:paste", "Einfügen", K("V"), !D.clip) + it("cm:all", "Alles auswählen", K("A")) + sep + it("img:add", "Bild hinzufügen") + it("qr", "QR-Code hinzufügen") + sep +
        it("grid", (D.grid ? "Raster ausblenden" : "Raster einblenden")) + it("guides", (D.showGuides ? "Hilfslinien ausblenden" : "Hilfslinien einblenden")) + it("snap", (D.snap ? "Einrasten aus" : "Einrasten an")) + it("fit", "Ganze Seite zeigen", isTouch ? "" : "<kbd>0</kbd>") +
        (locked ? sep + it("cm:unlockall", "Alles entsperren") : "") + sep + it("undo", "Rückgängig", K("Z")) + it("redo", "Wiederholen", K("⇧Z"));
    }
    var m = document.createElement("div"); m.className = "pd-ctx"; m.setAttribute("role", "menu"); m.innerHTML = h.replace(/(<hr>)+$/, ""); D.root.appendChild(m);
    var r = m.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    m.style.left = Math.max(8, Math.min(x, vw - r.width - 8)) + "px"; m.style.top = Math.max(8, Math.min(y, vh - r.height - 8)) + "px";
    m.addEventListener("click", function () { setTimeout(function () { m.remove(); }, 0); });
    var b0 = m.querySelector("button:not([disabled])"); if (b0 && !isTouch) b0.focus();
    m.addEventListener("keydown", function (e) { var bs = [].slice.call(m.querySelectorAll("button:not([disabled])")), i = bs.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); var n = bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]; if (n) n.focus(); } else if (e.key === "Escape") { e.stopPropagation(); m.remove(); } });
  }
  // Stil eines Elements merken und auf andere übertragen (Farbe, Kontur, Schrift, Deckkraft, Schatten …)
  var STYLE_KEYS = ["fill", "stroke", "strokeWidth", "strokeDashArray", "opacity", "fontFamily", "fontSize", "fontWeight", "fontStyle", "underline", "linethrough", "textAlign", "lineHeight", "charSpacing", "shadow", "rx", "ry", "boxBg", "grad"];
  function ctxAct(v) {
    var c = D.c, o = act();
    if (v === "copy" && o) { cloneObj(o).then(function (cl) { D.clip = cl; toast("Kopiert"); }); return; }
    if (v === "cut" && o) { cloneObj(o).then(function (cl) { D.clip = cl; delSel(); changed(); }); return; }
    if (v === "paste" && D.clip) { duplicate(D.clip, 4 * U); return; }
    if (v === "all") { var all = c.getObjects().filter(function (x) { return !x.__bg && !x.locked && x.visible; }); if (all.length) reselect(all); return; }
    if (v === "unlockall") { c.getObjects().forEach(function (x) { if (x.locked) setLock(x, false); }); c.requestRenderAll(); changed(); toast("Alles entsperrt"); return; }
    if (!o) return;
    var list = objsOf(o);
    if (v === "stcopy") { var src = list[0], st = {}; STYLE_KEYS.forEach(function (k) { if (src[k] !== undefined) st[k] = src[k] && typeof src[k] === "object" && k !== "shadow" ? JSON.parse(JSON.stringify(src[k])) : src[k]; }); D.style = { st: st, text: src.type === "textbox" }; toast("Stil kopiert – jetzt anderes Element wählen und „Stil einfügen“"); return; }
    if (v === "stpaste" && D.style) { list.forEach(function (x) { var st = D.style.st; Object.keys(st).forEach(function (k) { if (/^(font|underline|linethrough|textAlign|lineHeight|charSpacing)/.test(k) && x.type !== "textbox") return; if (k === "fill" && x.type === "image") return; x.set(k, st[k] && typeof st[k] === "object" && k !== "shadow" ? JSON.parse(JSON.stringify(st[k])) : st[k]); }); if (x.dirty !== undefined) x.dirty = true; x.setCoords(); }); c.requestRenderAll(); changed(); renderPanel(); toast("Stil übernommen"); return; }
    if (v === "rot0") { list.forEach(function (x) { x.rotate(0); x.setCoords(); }); c.requestRenderAll(); changed(); renderPanel(); return; }
    if (v === "op100" || v === "op50") { list.forEach(function (x) { x.set("opacity", v === "op50" ? 0.5 : 1); }); c.requestRenderAll(); changed(); renderPanel(); return; }
    if (v === "pc" || v === "ph" || v === "pv") { var b = o.getBoundingRect(true, true); moveBy(o, v === "pv" ? 0 : D.W / 2 - b.left - b.width / 2, v === "ph" ? 0 : D.H / 2 - b.top - b.height / 2); if (o.type === "activeSelection") o.setCoords(); c.requestRenderAll(); changed(); return; }
    if (v === "pfill" && list.length === 1) { var x = list[0]; x.rotate(0); var bw = x.width * x.scaleX, bh = x.height * x.scaleY;
      if (x.type === "image" || x.type === "group") { var k2 = Math.max(D.W / bw, D.H / bh); x.set({ scaleX: x.scaleX * k2, scaleY: x.scaleY * k2 }); }
      else x.set({ scaleX: x.scaleX * D.W / bw, scaleY: x.scaleY * D.H / bh });
      x.setCoords(); var b3 = x.getBoundingRect(true, true); moveBy(x, (D.W - b3.width) / 2 - b3.left, (D.H - b3.height) / 2 - b3.top); c.requestRenderAll(); changed(); renderPanel(); return; }
  }
  function onKey(e) {
    if (!D) return; var tg = e.target, typing = tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable), o = act(), editing = o && o.isEditing, mod = e.metaKey || e.ctrlKey, k = e.key;
    if (k === "Escape") { var m = D.root.querySelector(".pd-modal"); if (m) { m.remove(); e.preventDefault(); return; } if (editing) return; if (D.crop) { cropEnd(false); return; } if (o) { D.c.discardActiveObject(); D.c.requestRenderAll(); } else if (isTouch) setPanel(null); return; }
    if (typing || editing || D.root.querySelector(".pd-modal")) return;
    if (k === "F1" || k === "?") { e.preventDefault(); help(); return; }
    if (e.code === "Space") { D.space = true; e.preventDefault(); return; }
    if (D.crop) { if (k === "Enter") { e.preventDefault(); cropEnd(true); } else if (/^Arrow/.test(k)) { e.preventDefault(); var cs = (e.shiftKey ? 5 : 0.5) * U; moveBy(D.crop.r, k === "ArrowLeft" ? -cs : k === "ArrowRight" ? cs : 0, k === "ArrowUp" ? -cs : k === "ArrowDown" ? cs : 0); D.c.requestRenderAll(); } return; }
    if (e.shiftKey && e.code === "Digit2") { e.preventDefault(); zoomSel(); return; }
    if (mod && k.toLowerCase() === "z") { e.preventDefault(); undo(e.shiftKey); return; }
    if (mod && k.toLowerCase() === "y") { e.preventDefault(); undo(true); return; }
    if (mod && k.toLowerCase() === "c" && o) { e.preventDefault(); cloneObj(o).then(function (cl) { D.clip = cl; toast("Kopiert"); }); return; }
    if (mod && k.toLowerCase() === "x" && o) { e.preventDefault(); cloneObj(o).then(function (cl) { D.clip = cl; delSel(); }); return; }
    if (mod && k.toLowerCase() === "v" && D.clip) { e.preventDefault(); duplicate(D.clip, 4 * U); return; }
    if (mod && k.toLowerCase() === "d" && o) { e.preventDefault(); duplicate(); return; }
    if (mod && k.toLowerCase() === "g" && o) { e.preventDefault(); if (e.shiftKey && o.type === "group" && !o.role) o.toActiveSelection(); else if (!e.shiftKey && o.type === "activeSelection") o.toGroup(); D.c.requestRenderAll(); changed(); renderPanel(); return; }
    if (mod && k.toLowerCase() === "a") { e.preventDefault(); var all = D.c.getObjects().filter(function (x) { return !x.__bg && !x.locked && x.visible; }); if (all.length) reselect(all); return; }
    if ((k === "Delete" || k === "Backspace") && o) { e.preventDefault(); delSel(); return; }
    if (/^Arrow/.test(k) && o) { e.preventDefault(); var st = (e.shiftKey ? 5 : 0.5) * U; moveBy(o, k === "ArrowLeft" ? -st : k === "ArrowRight" ? st : 0, k === "ArrowUp" ? -st : k === "ArrowDown" ? st : 0); D.c.requestRenderAll(); changed(); return; }
    if (k === "+" || k === "=") { zoomTo(D.c.getZoom() * 1.25); return; } if (k === "-") { zoomTo(D.c.getZoom() / 1.25); return; } if (k === "0") { fit(); return; }
  }

  // Shirt-Vorschau ohne Designer (Simon 02.12.2026: hochgeladene Logos/Profi-Datencheck/Warenkorb-Links zeigten kein Shirt, im Warenkorb nur das Herstellerfoto
  // in falscher Farbe): je Druckseite das eingefärbte Kleidungsstück mit der Druckfläche an der üblichen Stelle; imgs = Bild je Seite in Druckflächengröße.
  // Nutzt dieselbe Geometrie wie der Designer (texPlace/garmVis/GARM), arbeitet mit einem eigenen Zustand und lässt einen offenen Designer unberührt.
  function texMock(tex, imgs, px) {
    px = px || 640; var keep = D, ST = { tex: tex, mm: { w: 1, h: 1 }, cur: 0 }, keys = [];
    D = ST; try { keys = tex.pages.map(function (pg, i) { return garmKey(texPlace(i).view); }); } finally { D = keep; }
    var load = function (src) { return new Promise(function (res) { if (!src) return res(null); var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; }); };
    var gl = keys.filter(function (k, i) { return GARM[k] && keys.indexOf(k) === i && !(GIMG[k] && GIMG[k].complete && GIMG[k].naturalWidth); }).map(function (k) {
      return load("/print/garments/" + k + ".webp?v=" + (window.PRINT_V || "4")).then(function (im) { if (im) GIMG[k] = im; }); });
    return Promise.all([Promise.all(gl), Promise.all((imgs || []).map(load))]).then(function (r) {
      var logos = r[1], out = []; D = ST;
      try {
        tex.pages.forEach(function (pg, i) {
          ST.cur = i; ST.mm = { w: pg.area[0], h: pg.area[1] };
          var P = texPlace(i), G = texKind() === "other" ? null : garmOf(P.view), m = G ? G.m : null, w = pg.area[0], h = pg.area[1], b, ox, oy, su;
          if (m) { var V = garmVis(P, m), cx = P.view === "sleeveR" ? 1264 - m[0] : m[0]; su = V.su; ox = V.ox; oy = V.oy; b = [(60 - cx) / su, (30 - m[1]) / su, (1204 - cx) / su, (1234 - m[1]) / su]; }
          else { var pd = Math.max(w, h) * 0.2; ox = 0; oy = 0; b = [-pd, -pd, w + pd, h + pd]; }
          var k = px / (b[2] - b[0]), cv = document.createElement("canvas"); cv.width = px; cv.height = Math.round((b[3] - b[1]) * k);
          var g = cv.getContext("2d"); g.fillStyle = m ? m[5] : "#eef0f3"; g.fillRect(0, 0, cv.width, cv.height);
          g.save(); g.scale(k, k); g.translate(-b[0], -b[1]);
          if (G && G.img) { var f = 1264 / G.img.width; g.save(); if (P.view === "sleeveR") g.scale(-1, 1); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
            g.drawImage(G.img, -m[0] / su, -m[1] / su, G.img.width * f / su, G.img.height * f / su); g.restore(); }
          else if (!m) { g.fillStyle = hexOf(tex.color || "#ffffff"); g.beginPath(); rrect(g, -w * 0.12, -h * 0.12, w * 1.24, h * 1.24, 5); g.fill(); }
          if (logos[i]) g.drawImage(logos[i], ox, oy, w, h);
          g.restore(); out.push(cv.toDataURL("image/jpeg", 0.85));
        });
      } finally { D = keep; }
      return out;
    });
  }
  window.PrintDesigner = { open: open, close: function (silent) { close(silent); }, price: texPrice, texColor: texColorSet, texSide: texSideRefresh, snapshot: snapshotDesign, texMock: texMock, _state: function () { return D; } };
})();
