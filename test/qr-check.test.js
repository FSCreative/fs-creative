// QR-Check im Profi-Datencheck (admin-cockpit/zprint.js): Erkennung + Messung mit erzeugten Codes in bekannter Größe/Lage
const assert = require("assert"), fs = require("fs"), path = require("path"), QR = require("qrcode"), jsQR = require("../vendor/jsqr/jsQR.js");
const src = fs.readFileSync(path.join(__dirname, "../admin-cockpit/zprint.js"), "utf8");
const pick = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const code = pick("function qrLum", "function qrThumb") + pick("function qrMask", "function qrScanDoc") + pick("function qrKind", "function qrUrlChk");
const { qrMeasure, qrMask, qrKind, qrChecks, qrFindAll } = new Function(code + "; return { qrMeasure, qrMask, qrKind, qrChecks, qrFindAll };")();
function page(wmm, hmm, pxmm, codes) { const W = Math.round(wmm * pxmm), H = Math.round(hmm * pxmm), d = new Uint8ClampedArray(W * H * 4).fill(255);
  for (const c of codes) { const q = QR.create(c.text, { errorCorrectionLevel: "M" }), n = q.modules.size, m = c.mm * pxmm / n, x0 = c.x * pxmm, y0 = c.y * pxmm;
    if (c.bgDark) for (let y = Math.floor(y0 - c.qz * m); y < y0 + (n + c.qz) * m; y++) for (let x = Math.floor(x0 - c.qz * m); x < x0 + (n + c.qz) * m; x++) { const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 20; }
    if (c.noise) for (let y = Math.floor(y0 - 3 * m); y < y0 + (n + 3) * m; y++) for (let x = Math.floor(x0 - 3 * m); x < x0 - 0.5 * m; x++) if ((x + y) % 7 < 3) { const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 30; }
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) { const on = q.modules.get(k, r), col = c.bgDark ? (on ? 235 : 20) : (on ? (c.fg || 0) : 255);
      for (let y = Math.floor(y0 + r * m); y < Math.floor(y0 + (r + 1) * m); y++) for (let x = Math.floor(x0 + k * m); x < Math.floor(x0 + (k + 1) * m); x++) { const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = col; } } }
  return { d, W, H }; }
function scan(wmm, hmm, codes, inf) { const pxmm = Math.min(12, 4600 / Math.max(wmm, hmm)), P = page(wmm, hmm, pxmm, codes), out = [];
  out.push(...qrFindAll(P.d, P.W, P.H, jsQR, pxmm, wmm, hmm, inf));
  return out.map(q => Object.assign(q, { lv: qrChecks(q).reduce((a, c) => (a[c[0]] = (a[c[0]] || []).concat(c[1]), a), {}) })); }
const vk = { size: { w: 85, h: 55 }, bleed: 3, safe: 3 }, log = (n, l) => { console.log("== " + n); l.forEach(q => console.log("  " + qrKind(q.data) + " " + q.data.slice(0, 40).replace(/\n/g, " ") + " | " + qrChecks(q).map(c => c[0] + ":" + c[1]).join(" | "))); };
let L = scan(91, 61, [{ text: "https://www.fs-creative.at/print", mm: 20, x: 60, y: 20 }], vk); log("gut", L);
assert.strictEqual(L.length, 1); assert.ok(Math.abs(L[0].sizeMm - 20) < 0.6, "Größe " + L[0].sizeMm); assert.ok(!L[0].lv.bad && !L[0].lv.warn, JSON.stringify(L[0].lv)); assert.strictEqual(L[0].clear, 4); assert.ok(Math.abs(L[0].edge - 8) < 0.6, "Rand " + L[0].edge);
L = scan(91, 61, [{ text: "https://www.example.com/sehr/langer/pfad?utm_source=print&utm_medium=visitenkarte&utm_campaign=winter2026", mm: 12, x: 78, y: 5 }], vk); log("klein, lang, über Endformat", L);
assert.strictEqual(L.length, 1); assert.ok(L[0].lv.bad.some(t => /Zu klein/.test(t)) && L[0].lv.bad.some(t => /Module/.test(t)) && L[0].lv.bad.some(t => /Endformat/.test(t)), JSON.stringify(L[0].lv));
L = scan(91, 61, [{ text: "https://qrco.de/bcXyz", mm: 22, x: 10, y: 15, bgDark: true, qz: 1 }, { text: "BEGIN:VCARD\nVERSION:3.0\nFN:Max Muster\nEND:VCARD", mm: 18, x: 55, y: 20 }], vk); log("invertiert + vCard", L);
assert.strictEqual(L.length, 2); const iv = L.find(q => /qrco/.test(q.data)), vc = L.find(q => /VCARD/.test(q.data));
assert.ok(iv.inv && iv.clear < 2, "invertiert/Ruhezone " + iv.inv + " " + iv.clear); assert.strictEqual(qrKind(vc.data), "Visitenkarte (vCard)"); assert.ok(vc.lv.warn.some(t => /Größe 18/.test(t)));
L = scan(91, 61, [{ text: "WIFI:S:Gast;T:WPA;P:geheim;;", mm: 20, x: 40, y: 20, fg: 170 }], vk); log("schwacher Kontrast (hellgrau)", L);
assert.strictEqual(L.length, 1); assert.strictEqual(qrKind(L[0].data), "WLAN-Zugang"); assert.ok((L[0].lv.bad || []).concat(L[0].lv.warn || []).some(t => /Kontrast/.test(t)), JSON.stringify(L[0].lv));
L = scan(91, 61, [{ text: "https://www.fs-creative.at/print", mm: 20, x: 40, y: 20, noise: true }], vk); log("Grafik direkt neben dem Code", L);
assert.ok(L.length === 0 || L[0].clear < 4, "Ruhezone " + (L[0] && L[0].clear));
L = scan(216, 303, [{ text: "https://a.at", mm: 30, x: 20, y: 240 }, { text: "tel:+43664123", mm: 25, x: 160, y: 250 }], { size: { w: 210, h: 297 }, bleed: 3, safe: 3 }); log("A4 zwei Codes", L);
assert.strictEqual(L.length, 2); assert.ok(L.every(q => !q.lv.bad), JSON.stringify(L.map(q => q.lv)));
console.log("QR-Check: alle Tests ok");
