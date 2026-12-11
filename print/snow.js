/* Leichter Schnee nur auf der Druckshop-Startseite (Simon 09.12.2026): wenige Flocken, die sich als Schneehaube
   oben auf den Kacheln absetzen. Nur Startseite, nicht bei „weniger Bewegung“, pausiert im Hintergrund-Tab. */
(function () {
  "use strict";
  if (!window.requestAnimationFrame || !document.createElement("canvas").getContext) return;
  try { if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
  var TILES = ".ps-feat, .ps-catt, .xm-hsc, .ps-tht";
  var BIN = 4, CAP_MAX = 9;
  var cv = null, cx = null, W = 0, H = 0, dpr = 1, flakes = [], caps = new WeakMap(), tiles = [], frame = 0, running = false, raf = 0;

  function isHome() {
    var p = location.pathname.replace(/\/+$/, "");
    if (p !== "/print") return false;
    var q = location.search.replace(/^\?/, "").split("&").filter(function (x) { return x && !/^(utm_|gclid|fbclid|msclkid|_gl)/.test(x); });
    return q.length === 0;
  }
  function setup() {
    cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40";
    document.body.appendChild(cv);
    cx = cv.getContext("2d");
    resize();
    window.addEventListener("resize", resize);
  }
  function resize() {
    if (!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = Math.round(Math.min(45, Math.max(14, W / 28)));
    while (flakes.length < n) flakes.push(newFlake(true));
    flakes.length = n;
  }
  function newFlake(anyY) {
    return { x: Math.random() * W, y: anyY ? Math.random() * H : -6 - Math.random() * 40, r: 1 + Math.random() * 2.1,
      v: 0.35 + Math.random() * 0.55, ph: Math.random() * 6.28, sw: 0.25 + Math.random() * 0.5 };
  }
  function capOf(el, w) {
    var c = caps.get(el), n = Math.max(2, Math.ceil(w / BIN) + 1);
    if (!c || c.length !== n) { var o = c; c = new Float32Array(n); if (o) for (var i = 0; i < n; i++) c[i] = o[Math.min(o.length - 1, Math.round(i * (o.length - 1) / (n - 1)))]; caps.set(el, c); }
    return c;
  }
  function refreshTiles() {
    tiles = [];
    var els = document.querySelectorAll(TILES);
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.width < 60 || r.top < 0 || r.top > H || r.right < 0 || r.left > W) continue;
      // nur wenn die Oberkante wirklich zu sehen ist (nicht in ausgeblendeten Karussell-Folien, nicht verdeckt, nicht unter dem Kopfbereich)
      try { if (els[i].checkVisibility && !els[i].checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; } catch (e) {}
      var hit = document.elementFromPoint(Math.min(W - 1, Math.max(0, r.left + r.width / 2)), Math.min(H - 1, r.top + 4));
      if (!hit || !(hit === els[i] || els[i].contains(hit))) continue;
      var rad = parseFloat(getComputedStyle(els[i]).borderTopLeftRadius) || 0;
      // Kachel ohne eigene Rundung (z. B. Themen: nur das Bild oben ist rund) → Rundung des obersten, vollbreiten Kindelements nehmen
      if (!rad) { var k0 = els[i].firstElementChild; if (k0) { var kr = k0.getBoundingClientRect(); if (Math.abs(kr.top - r.top) < 2 && kr.width > r.width - 4) rad = parseFloat(getComputedStyle(k0).borderTopLeftRadius) || 0; } }
      rad = Math.min(r.width / 2, rad);
      tiles.push({ el: els[i], l: r.left, rr: r.right, t: r.top, rad: rad, cap: capOf(els[i], r.width) });
    }
  }
  function land(tile, x) {
    var c = tile.cap, f = (x - tile.l) / BIN, i0 = Math.floor(f);
    for (var k = -5; k <= 5; k++) {
      var i = i0 + k; if (i < 1 || i > c.length - 2) continue;
      var d = (i - f) / 2.8, add = 1.9 * Math.exp(-d * d);
      c[i] = Math.min(CAP_MAX, c[i] + add * (1 - c[i] / (CAP_MAX + 1)));
    }
  }
  function drawCap(tile) {
    var c = tile.cap, n = c.length, w = tile.rr - tile.l, any = false;
    for (var i = 0; i < n; i++) if (c[i] > 0.3) { any = true; break; }
    if (!any) return;
    // Haube folgt der Oberkante samt runden Ecken: oben 35 % darüber, unten 65 % auf der Kachel (sonst weiß auf weißer Seite unsichtbar);
    // in den Ecken wird sie zur Seite hin dünn und endet auf der Rundung, nie daneben
    var step = w / (n - 1), rad = tile.rad, hs = [], ys = [];
    for (var j = 0; j < n; j++) {
      var a = c[Math.max(0, j - 1)], b = c[j], d = c[Math.min(n - 1, j + 1)], h = (a + 2 * b + d) / 4;
      var x = j * step, dx = Math.min(x, w - x), y = tile.t;
      if (rad > 0 && dx < rad) { var q = rad - dx; y = tile.t + rad - Math.sqrt(Math.max(0, rad * rad - q * q)); h *= Math.sqrt(Math.max(0, dx / rad)); }
      hs.push(h); ys.push(y);
    }
    cx.beginPath(); cx.moveTo(tile.l, ys[0]);
    for (j = 0; j < n; j++) cx.lineTo(tile.l + j * step, ys[j] - hs[j] * 0.35);
    for (j = n - 1; j >= 0; j--) cx.lineTo(tile.l + j * step, ys[j] + hs[j] * 0.65);
    cx.closePath();
    cx.fill(); cx.stroke();
  }
  function tick() {
    raf = 0; if (!running) return;
    frame++;
    if (frame % 8 === 1) refreshTiles();
    cx.clearRect(0, 0, W, H);
    var t = frame / 60;
    cx.fillStyle = "rgba(255,255,255,0.97)"; cx.strokeStyle = "rgba(105,130,165,0.55)"; cx.lineWidth = 0.7;
    for (var i = 0; i < flakes.length; i++) {
      var p = flakes[i], py = p.y;
      p.y += p.v; p.x += Math.sin(t * 0.9 + p.ph) * p.sw * 0.6;
      for (var k = 0; k < tiles.length; k++) {
        var tl = tiles[k];
        if (py < tl.t && p.y >= tl.t && p.x > tl.l + 2 && p.x < tl.rr - 2) { land(tl, p.x); flakes[i] = p = newFlake(false); break; }
      }
      if (p.y > H + 8 || p.x < -10 || p.x > W + 10) { flakes[i] = p = newFlake(false); }
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.2832); cx.fill(); cx.stroke();
    }
    cx.save();
    cx.shadowColor = "rgba(60,80,110,0.25)"; cx.shadowBlur = 3; cx.shadowOffsetY = 1;
    cx.fillStyle = "#fff"; cx.strokeStyle = "rgba(150,170,200,0.45)"; cx.lineWidth = 0.7;
    for (var m = 0; m < tiles.length; m++) drawCap(tiles[m]);
    cx.restore();
    raf = requestAnimationFrame(tick);
  }
  function check() {
    var on = isHome() && !document.hidden;
    if (on && !running) {
      if (!cv) setup();
      cv.style.display = ""; running = true; refreshTiles(); if (!raf) raf = requestAnimationFrame(tick);
    } else if (!on && running) {
      running = false; if (cv) { cx.clearRect(0, 0, W, H); cv.style.display = "none"; }
    }
  }
  document.addEventListener("visibilitychange", check);
  window.addEventListener("popstate", check);
  window.addEventListener("scroll", function () { if (running) refreshTiles(); }, { passive: true });
  setInterval(check, 700);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check); else check();
})();
