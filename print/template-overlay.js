/* Offizielle Druckvorlage über der Druckdatei (22.12.2026).
   EINE Datei für das Studio im Shop (print/app.js) und das Studio im Cockpit (admin-cockpit/zprint.js) – nie getrennt nachbauen.
   Quelle: /print/api/workfiles (Vorlage des Herstellers zur gewählten Ausführung, mit exakten Maßen aus der PDF: boxes).
   Grundsatz: Linien nur, wenn das Maß wirklich stimmt – kein Skalieren, kein „ungefähr“. Sonst Klartext mit beiden Maßen.
   Aus der weißen Vorlagenseite wird eine durchsichtige Ebene: Linien (Pink = Schnitt, Orange = Falz, Grün = Sicherheit) mit hellem Saum, damit man sie
   auf jedem Motiv sieht; der graue Beschriftungskasten in der Mitte fällt weg. */
(function (root, factory) { var m = factory(); if (typeof module === "object" && module.exports) module.exports = m; else root.PSTPL = m; })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var CACHE = {}, LISTS = {};
  function tol(mm) { return Math.max(0.5, mm * 0.0005); }   /* wie tplTol in print-shop.js */
  function near(a, b, s) { return Math.abs(a - b) <= tol(Math.max(a, b)) + (s || 0); }
  /* Vorlagenseite b = {w,h,trim:{x,y,w,h}} auf Datei-Seite w×h (mm): {how, x, y} = Lage der Vorlage auf der Datei, oder null (gleiche Regel wie tplMatch in print-shop.js) */
  function match(b, w, h, s) {
    if (near(b.w, w, s) && near(b.h, h, s)) return { how: "exakt", x: 0, y: 0 };
    var t = b.trim, dw = w - t.w, dh = h - t.h;
    if (Math.abs(dw - dh) <= tol(Math.max(w, h)) + (s || 0) && dw >= -tol(w) && dw <= 120) return { how: "beschnitt", x: dw / 2 - t.x, y: dh / 2 - t.y };
    if (near(b.w, h, s) && near(b.h, w, s)) return { how: "gedreht" };
    return null;
  }
  /* s = Messungenauigkeit in mm (nur für grobe Vorschaubilder). Vorlagenseite zur Datei-Seite idx (0 = erste) von n → {page, m} | {how:"gedreht"} | null */
  function choose(pages, idx, n, w, h, s) {
    var c = [], rot = false; (pages || []).forEach(function (p) { var m = match(p, w, h, s); if (!m) return; if (m.how === "gedreht") rot = true; else c.push({ page: p, m: m, how: m.how }); });
    var ex = c.filter(function (x) { return x.how === "exakt"; }); if (ex.length) c = ex;
    if (!c.length) return rot ? { how: "gedreht" } : null;
    if (idx < c.length) return c[idx]; if (n > 2) return c[c.length - 1];
    return c[0].page.sym === false ? { how: c[0].how, back: true } : c[0];   /* Rückseite ohne eigene Vorlagenseite: nur, wenn die Form links/rechts gleich ist */
  }
  function num(v) { return String(Math.round(v * 10) / 10).replace(".", ","); }
  function sizes(pages) { var s = []; (pages || []).forEach(function (p) { var t = num(p.w) + " × " + num(p.h); if (s.indexOf(t) < 0) s.push(t); }); return s.slice(0, 3).join(" / ") + " mm"; }
  function canvas(W, H) { var c = document.createElement("canvas"); c.width = W; c.height = H; return c; }
  /* Beschriftungskasten finden: zusammenhängende hellgraue Fläche, kompakt und klein gegenüber der Seite → Rechtecke [x0,y0,x1,y1] */
  function labelBoxes(d, W, H) {
    var S = 4, gw = Math.floor(W / S), gh = Math.floor(H / S), seen = new Uint8Array(gw * gh), out = [], st = [], X, Y;
    var grey = function (gx, gy) { var p = (gy * S * W + gx * S) * 4; return d[p] >= 214 && d[p] <= 228 && Math.abs(d[p] - d[p + 1]) < 5 && Math.abs(d[p] - d[p + 2]) < 5; };
    for (Y = 0; Y < gh; Y++) for (X = 0; X < gw; X++) {
      if (seen[Y * gw + X] || !grey(X, Y)) continue; var x0 = X, x1 = X, y0 = Y, y1 = Y, cnt = 0; st.push([X, Y]); seen[Y * gw + X] = 1;
      while (st.length) { var g = st.pop(), x = g[0], y = g[1]; cnt++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach(function (q) { if (q[0] < 0 || q[1] < 0 || q[0] >= gw || q[1] >= gh) return; var k = q[1] * gw + q[0]; if (!seen[k] && grey(q[0], q[1])) { seen[k] = 1; st.push(q); } }); }
      var bw = x1 - x0 + 1, bh = y1 - y0 + 1, part = bw * bh / (gw * gh), ar = bw / bh;
      if (part > 0.004 && part < 0.3 && cnt / (bw * bh) > 0.55 && ar > 0.5 && ar < 3) out.push([Math.max(0, x0 * S - S), Math.max(0, y0 * S - S), Math.min(W, (x1 + 2) * S), Math.min(H, (y1 + 2) * S)]);
    }
    return out;
  }
  /* weiße Seite → durchsichtige Linien-Ebene + Symmetrie */
  function layer(cv) {
    var W = cv.width, H = cv.height, x = cv.getContext("2d"), im = x.getImageData(0, 0, W, H), d = im.data, i, X, Y;
    labelBoxes(d, W, H).forEach(function (b) { for (var yy = b[1]; yy < b[3]; yy++) d.fill(255, (yy * W + b[0]) * 4, (yy * W + b[2]) * 4); });
    for (i = 0; i < d.length; i += 4) { var mn = Math.min(d[i], d[i + 1], d[i + 2]), a = 1 - mn / 255; if (a < 0.03) { d[i + 3] = 0; continue; }
      d[i] = (d[i] - mn) / a; d[i + 1] = (d[i + 1] - mn) / a; d[i + 2] = (d[i + 2] - mn) / a; d[i + 3] = Math.round(a * 255); }
    var N = 48, cell = new Float32Array(N * N), L = 0, D = 0;
    for (Y = 0; Y < H; Y += 2) for (X = 0; X < W; X += 2) if (d[(Y * W + X) * 4 + 3] > 100) cell[Math.floor(Y / H * N) * N + Math.floor(X / W * N)]++;
    for (Y = 0; Y < N; Y++) for (X = 0; X < N / 2; X++) { var p = cell[Y * N + X], q = cell[Y * N + N - 1 - X]; L += Math.max(p, q); D += Math.abs(p - q); }
    x.putImageData(im, 0, 0);
    var halo = canvas(W, H), hx = halo.getContext("2d"), out = canvas(W, H), ox = out.getContext("2d"), r = Math.max(1.6, Math.max(W, H) / 620);
    hx.drawImage(cv, 0, 0); hx.globalCompositeOperation = "source-in"; hx.fillStyle = "#fff"; hx.fillRect(0, 0, W, H);
    ox.globalAlpha = 0.55; for (i = 0; i < 8; i++) ox.drawImage(halo, Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r);
    ox.globalAlpha = 1; [[0, 0], [r * 0.35, 0], [-r * 0.35, 0], [0, r * 0.35], [0, -r * 0.35]].forEach(function (o) { ox.drawImage(cv, o[0], o[1]); });
    return { img: out, sym: !L || D / L < 0.35 };
  }
  function pdfPages(L, f) {
    if (CACHE[f.url]) return CACHE[f.url];
    CACHE[f.url] = L.getDocument({ url: f.url }).promise.then(function (doc) {
      var out = [], i = 0, step = function () { if (i >= f.boxes.length || i >= doc.numPages) { try { doc.destroy(); } catch (e) {} return out; } var b = f.boxes[i++];
        return doc.getPage(i).then(function (pg) { var v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 1500 / Math.max(v0.width, v0.height) }), cv = canvas(Math.round(vp.width), Math.round(vp.height));
          return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: "#fff" }).promise.then(function () { var k = layer(cv); out.push({ w: b.w, h: b.h, trim: b.trim, img: k.img, sym: k.sym }); }); }).then(step); };
      return step(); });
    CACHE[f.url].catch(function () { delete CACHE[f.url]; }); return CACHE[f.url];
  }
  /* o = {product, c: {sel, copies, custom?}, pdfjs: function → Promise<pdfjsLib>} → Promise<Vorlagenseiten[]> (leer, wenn es keine gibt) */
  function load(o) {
    var k = o.product + "|" + JSON.stringify(o.c || {});
    if (!LISTS[k]) {
      LISTS[k] = fetch("/print/api/workfiles?product=" + encodeURIComponent(o.product) + "&c=" + encodeURIComponent(JSON.stringify(o.c || {}))).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function (j) {
        var f = ((j && j.files) || []).filter(function (x) { return x.boxes && x.boxes.length; }).slice(0, 4); if (!f.length) return [];
        return o.pdfjs().then(function (L) { return Promise.all(f.map(function (x) { return pdfPages(L, x); })); }).then(function (r) { return [].concat.apply([], r); }); });
      LISTS[k].catch(function () { delete LISTS[k]; });
    }
    return LISTS[k].catch(function () { return []; });
  }
  /* Ebene zeichnen: Zeichenfläche W Pixel breit = Datei-Seite wmm breit */
  function draw(x, W, wmm, hit) { var p = hit.page, px = W / wmm; x.save(); x.setLineDash([]); x.imageSmoothingQuality = "high"; x.drawImage(p.img, hit.m.x * px, hit.m.y * px, p.w * px, p.h * px); x.restore(); }
  /* Meldung zum Ergebnis – in beiden Studios wortgleich: {lv, t, mm} */
  function info(pages, hit, w, h) {
    if (!pages || !pages.length) return null; var is = num(w) + " × " + num(h) + " mm", soll = sizes(pages);
    if (!hit) return { lv: "error", t: "Maß stimmt nicht mit der offiziellen Druckvorlage überein.", mm: is + " ≠ " + soll };
    if (hit.how === "gedreht") return { lv: "error", t: "Datei ist gegenüber der offiziellen Druckvorlage gedreht angelegt.", mm: is + " ≠ " + soll };
    if (hit.how === "beschnitt") return { lv: "warn", t: "Endformat stimmt, aber der Beschnitt ist anders als in der offiziellen Druckvorlage.", mm: is + " ≠ " + soll };
    return { lv: "ok", t: "Maß stimmt genau mit der offiziellen Druckvorlage überein.", mm: is };
  }
  return { match: match, choose: choose, sizes: sizes, load: load, draw: draw, info: info };
});
