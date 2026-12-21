"use strict";
/* Leichte Vorschau-PDF für große Druckdateien (Simon 23.11.2026, Aquarena: 66-MB-Canva-PDF lud im Studio ewig).
   Vektoren/Text bleiben unverändert, nur große Bilder werden verkleinert (ca. 1,2 MP je Bild) und als Flate (verlustfrei gepackt) neu eingesetzt:
   - FlateDecode 8 bit (auch mit PNG-Predictor), Gray/RGB/CMYK: entpacken, Box-Filter verkleinern
   - DCTDecode (JPEG) Gray/RGB/CMYK: mit jpeg-js (vendor/, reines JS) dekodieren – CMYK/YCCK mit Adobe-Marker farbtreu wie Poppler/pdf.js
   Nur für die Bildschirm-Vorschau – gedruckt wird immer die Originaldatei. */
const zlib = require("zlib");
const jpegDecode = require("./vendor/jpeg-js/decoder.js");

const MAX_PX = 1.2e6;

function boxScale(src, W, H, n, w, h) {
  const out = Buffer.alloc(w * h * n), fx = W / w, fy = H / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.min(H, Math.floor((y + 1) * fy)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.min(W, Math.floor((x + 1) * fx))), cnt = (y1 - y0) * (x1 - x0);
      for (let c = 0; c < n; c++) {
        let s = 0;
        for (let yy = y0; yy < y1; yy++) { let i = (yy * W + x0) * n + c; for (let xx = x0; xx < x1; xx++, i += n) s += src[i]; }
        out[(y * w + x) * n + c] = Math.round(s / cnt);
      }
    }
  }
  return out;
}

// PNG-Predictor (10–15) rückgängig machen: Zeilen mit Filter-Byte → reine Pixeldaten
function unpredict(buf, W, H, n) {
  const row = W * n, out = Buffer.alloc(row * H); let p = 0;
  for (let y = 0; y < H; y++) {
    const ft = buf[p++], o = y * row, up = o - row;
    for (let x = 0; x < row; x++) {
      const a = x >= n ? out[o + x - n] : 0, b = y ? out[up + x] : 0, c = x >= n && y ? out[up + x - n] : 0, v = buf[p++];
      let r;
      if (ft === 0) r = v; else if (ft === 1) r = v + a; else if (ft === 2) r = v + b; else if (ft === 3) r = v + ((a + b) >> 1);
      else { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      out[o + x] = r & 255;
    }
  }
  return out;
}

// ASCII85 (z. B. Haktan 03.12.2026: Riesenbild als [/ASCII85Decode /FlateDecode]) → Bytes
function a85(buf) {
  // „z“ steht für 4 Nullbytes (1 Zeichen → 4 Bytes): mitzählen, sonst ist der Puffer zu klein und das Ende fehlt still (Alu Süd 21.12.2026: JPEG ohne Endmarke → nie eine Vorschau)
  let z = 0; for (let j = 0; j < buf.length; j++) if (buf[j] === 0x7a) z++;
  const out = Buffer.alloc(Math.ceil(buf.length * 0.8) + 4 * z + 8); let o = 0, n = 0, v = 0, i = 0;
  if (buf[0] === 0x3c && buf[1] === 0x7e) i = 2;   // optionales „<~“
  for (; i < buf.length; i++) {
    const c = buf[i]; if (c === 0x7e) break; if (c <= 32) continue;
    if (c === 0x7a && n === 0) { out.writeUInt32BE(0, o); o += 4; continue; }   // „z“ = 4 Nullbytes
    v = v * 85 + (c - 33); n++;
    if (n === 5) { out[o++] = (v >>> 24) & 255; out[o++] = (v >>> 16) & 255; out[o++] = (v >>> 8) & 255; out[o++] = v & 255; n = 0; v = 0; }
  }
  if (n > 0) { const k = n - 1; for (let j = n; j < 5; j++) v = v * 85 + 84; for (let j = 0; j < k; j++) out[o++] = (v >>> (24 - 8 * j)) & 255; }
  return out.subarray(0, o);
}
// ASCIIHex („4A6F…>“) → Bytes
function ahx(buf) {
  const out = Buffer.alloc((buf.length >> 1) + 2); let o = 0, hi = -1;
  for (let i = 0; i < buf.length; i++) { const c = buf[i]; if (c === 0x3e) break; const v = c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1; if (v < 0) continue; if (hi < 0) hi = v; else { out[o++] = hi * 16 + v; hi = -1; } }
  if (hi >= 0) out[o++] = hi * 16;
  return out.subarray(0, o);
}
// sehr große Flate-Bilder ohne Predictor zeilenweise entpacken und gleich verkleinern (Box-Filter) – nie das ganze Rohbild im Speicher (11 811 × 15 748 RGB = 560 MB)
async function flateScale(comp, W, H, n, w, h) {
  const row = W * n, fx = W / w, fy = H / h, oxOf = new Int32Array(W); for (let x = 0; x < W; x++) oxOf[x] = Math.min(w - 1, Math.floor(x / fx));
  const cntX = new Int32Array(w); for (let x = 0; x < W; x++) cntX[oxOf[x]]++;
  const out = Buffer.alloc(w * h * n), acc = new Float64Array(w * n); let cur = Buffer.alloc(row), fill = 0, y = 0, oy = 0, rowsIn = 0;
  const flush = () => { if (!rowsIn) return; for (let x = 0; x < w; x++) for (let c = 0; c < n; c++) out[(oy * w + x) * n + c] = Math.round(acc[x * n + c] / (cntX[x] * rowsIn)); acc.fill(0); rowsIn = 0; };
  const take = r => { const ny = Math.min(h - 1, Math.floor(y / fy)); if (ny !== oy) { flush(); oy = ny; }
    for (let x = 0, i = 0; x < W; x++) { const b = oxOf[x] * n; for (let c = 0; c < n; c++, i++) acc[b + c] += r[i]; } rowsIn++; y++; };
  const inf = zlib.createInflate(); inf.end(comp);
  for await (const chunk of inf) { let p = 0;
    while (p < chunk.length && y < H) { const k = Math.min(row - fill, chunk.length - p); chunk.copy(cur, fill, p, p + k); fill += k; p += k; if (fill === row) { take(cur); fill = 0; } } }
  flush(); if (y < H) throw new Error("Bild unvollständig");
  return out;
}
function compsOf(cs, ctx, PDFName, PDFArray) {
  if (!cs) return 0;
  cs = ctx.lookup(cs) || cs;
  if (cs instanceof PDFName) { const s = String(cs); return s === "/DeviceGray" ? 1 : s === "/DeviceRGB" ? 3 : s === "/DeviceCMYK" ? 4 : 0; }
  if (cs instanceof PDFArray) {
    const k = String(cs.get(0));
    if (k === "/ICCBased") { const st = ctx.lookup(cs.get(1)); const nn = st && st.dict && st.dict.get(PDFName.of("N")); return nn ? +String(nn) : 0; }
    if (k === "/CalRGB" || k === "/Lab") return 3; if (k === "/CalGray") return 1;
  }
  return 0;
}

// /Decode genau [1 0 1 0 …] (n Komponenten) = invertierte Werte
function invDecode(a, n, PDFArray) {
  if (!(a instanceof PDFArray) || a.size() !== 2 * n) return false;
  for (let i = 0; i < 2 * n; i++) if (+String(a.get(i)) !== (i % 2 ? 0 : 1)) return false;
  return true;
}
async function shrinkPdf(buf, opt) {
  const { PDFDocument, PDFName, PDFRawStream, PDFArray, PDFNumber, PDFDict } = require("pdf-lib");
  const o = Object.assign({ maxPx: MAX_PX, deadline: Date.now() + 120000 }, opt || {});
  const doc = await PDFDocument.load(buf, { updateMetadata: false, ignoreEncryption: true });
  const ctx = doc.context, N = s => PDFName.of(s); let done = 0, skipped = 0;
  const yieldNow = () => new Promise(r => setImmediate(r));
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (Date.now() > o.deadline) break;
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (String(d.get(N("Subtype"))) !== "/Image" || d.get(N("ImageMask"))) continue;
    const W = +String(d.get(N("Width"))), H = +String(d.get(N("Height"))), bpc = +String(d.get(N("BitsPerComponent")) || 8);
    if (!(W * H > o.maxPx) || bpc !== 8) continue;
    let f = d.get(N("Filter")), a85first = false;
    // Filterketten: Textverpackung (ASCII85/ASCIIHex) und Flate vor einem JPEG zuerst auspacken – z. B. ReportLab [/ASCII85Decode /DCTDecode], andere Programme [/FlateDecode /DCTDecode]
    const pre = [];
    if (f instanceof PDFArray) { const l = []; for (let i = 0; i < f.size(); i++) l.push(String(f.get(i)));
      while (l.length > 1 && (/^\/(ASCII85Decode|A85|ASCIIHexDecode|AHx)$/.test(l[0]) || (/^\/(FlateDecode|Fl)$/.test(l[0]) && !d.get(N("DecodeParms")) && /^\/(DCTDecode|DCT)$/.test(l[l.length - 1])))) pre.push(l.shift());
      a85first = pre.length > 0; f = l.length === 1 ? l[0] : null; }
    f = f ? String(f) : ""; if (f === "/DCT") f = "/DCTDecode"; if (f === "/Fl") f = "/FlateDecode";
    const unpack = b => { for (const p of pre) b = /85/.test(p) ? a85(b) : /Hex|AHx/.test(p) ? ahx(b) : zlib.inflateSync(b); return b; };
    const s = Math.sqrt(o.maxPx / (W * H)), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
    const hasCs = !!d.get(N("ColorSpace")), n = hasCs ? compsOf(d.get(N("ColorSpace")), ctx, PDFName, PDFArray) : 1;   // ohne ColorSpace: SMask (1 Kanal)
    try {
      let px = null;
      const contents = a85first ? unpack(Buffer.from(obj.contents)) : Buffer.from(obj.contents);
      if (f === "/FlateDecode" && n && W * H * n > 150e6 && !d.get(N("DecodeParms"))) {
        px = await flateScale(contents, W, H, n, w, h);   // Riesenbild: zeilenweise
      } else if (f === "/FlateDecode" && n) {
        let raw = zlib.inflateSync(contents);
        const dp = ctx.lookup(d.get(N("DecodeParms")));
        if (dp instanceof PDFDict) {
          const pr = +String(dp.get(N("Predictor")) || 1), cols = +String(dp.get(N("Columns")) || W), col = +String(dp.get(N("Colors")) || n), b = +String(dp.get(N("BitsPerComponent")) || 8);
          if (pr >= 10 && cols === W && col === n && b === 8) raw = unpredict(raw, W, H, n); else if (pr !== 1) { skipped++; continue; }
        }
        if (raw.length < W * H * n) { skipped++; continue; }
        px = boxScale(raw, W, H, n, w, h);
      } else if (f === "/DCTDecode" && (n === 1 || n === 3 || n === 4) && (!d.get(N("Decode")) || invDecode(ctx.lookup(d.get(N("Decode"))), n, PDFArray))) {
        // /Decode [1 0 …] (z. B. CMYK-JPEG aus pdf-lib): Pixel in echte Werte umrechnen und /Decode entfernen
        const keepInv = !!d.get(N("Decode"));
        // Riesige JPEGs (Simon 02.12.2026: Roll-up 300 dpi, 245 MP – Vorschau kam nie): nur die DC-Werte (1/8 Auflösung) dekodieren, braucht einen Bruchteil des Speichers;
        // reicht, solange 1/8 noch größer als die Vorschau ist. Progressive JPEGs gehen so nicht → normal dekodieren (wie bisher)
        const dcOk = W * H > 30e6 && (W / 8) >= w && (H / 8) >= h; let im = null;
        if (dcOk) { try { im = jpegDecode(contents, { raw: true, dcOnly: true, outW: w, outH: h, maxMemoryUsageInMB: 1500, maxResolutionInMP: 1000 }); } catch (e) { im = null; } }
        if (!im) im = jpegDecode(contents, { raw: true, outW: w, outH: h, maxMemoryUsageInMB: 1500, maxResolutionInMP: 400 });
        if (im.components !== n) { skipped++; continue; }
        px = Buffer.from(im.data.buffer, im.data.byteOffset, im.data.length);
        if (n === 4 && !keepInv) { px = Buffer.from(px); for (let i = 0; i < px.length; i++) px[i] = 255 - px[i]; }   // Adobe-CMYK: jpeg-js liefert invertiert
        if (keepInv) d.delete(N("Decode"));   // mit /Decode [1 0 …] liefert jpeg-js schon die echten Werte (geprüft am CMYK-Banner 02.12.2026) → so lassen, /Decode weg
      } else { skipped++; continue; }
      const data = zlib.deflateSync(px, { level: 6 });
      d.set(N("Width"), PDFNumber.of(w)); d.set(N("Height"), PDFNumber.of(h)); d.set(N("Filter"), N("FlateDecode")); d.delete(N("DecodeParms")); d.set(N("Length"), PDFNumber.of(data.length));
      ctx.assign(ref, PDFRawStream.of(d, new Uint8Array(data))); done++;
    } catch (e) { skipped++; }
    await yieldNow();
  }
  if (!done) return null;
  const out = Buffer.from(await doc.save({ useObjectStreams: false }));
  return { pdf: out, images: done, skipped };
}

module.exports = { shrinkPdf, _a85: a85, _flateScale: flateScale, _boxScale: boxScale };
