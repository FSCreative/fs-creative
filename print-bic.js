"use strict";
/* BIC Graphic Europe API „Chameleon“ v2.4 (Simon 17.12.2026: Händlerkonto + API-Zugang) – Werbefeuerzeuge J26/J23 direkt beim Hersteller.
   Zugang nur aus der Umgebung (in Railway von Simon gesetzt, nie im Code): BIC_API_CLIENT_ID, BIC_API_CLIENT_SECRET, BIC_API_USER, BIC_API_PASSWORD
   (OAuth 2.0 Password Grant laut Integration Guide), optional BIC_API_BASE (Test-/Produktionshost, Standard api.bicgraphic.com).
   Endpunkte: POST /oauth/v2/token | /oauth/v2/refresh, GET /api/products[/{id}?preconfigured=true&include=prices&pricingMethod=standard],
   GET /api/stocks[/{SkuID}], POST/GET /api/order_integrations[/{id}], GET /api/orders[/{id}], PATCH …/artwork/{artworkId}/approve|refuse. */
const BASE = () => String(process.env.BIC_API_BASE || "https://api.bicgraphic.com").replace(/\/+$/, "");
const KEYS = ["BIC_API_CLIENT_ID", "BIC_API_CLIENT_SECRET", "BIC_API_USER", "BIC_API_PASSWORD"];
const missing = () => KEYS.filter(k => !process.env[k]);
const on = () => !missing().length;
let TOK = null;   // { access, refresh, until }

async function call(method, path, opt) {
  opt = opt || {};
  const r = await fetch(BASE() + path, { method, headers: Object.assign({ Accept: "application/json" }, opt.headers || {}), body: opt.body, signal: AbortSignal.timeout(opt.timeout || 30000) });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { j = { raw: txt.slice(0, 500) }; }
  if (!r.ok) {
    const msg = (j && (j.detail || j.error_description || j.message || j.title || j.error)) || ("Fehler " + r.status);
    throw Object.assign(new Error("BIC: " + String(msg).slice(0, 300)), { status: r.status, detail: j });
  }
  return j;
}
async function token() {
  if (TOK && TOK.until > Date.now() + 30000) return TOK.access;
  if (!on()) throw Object.assign(new Error("BIC-API ist noch nicht verbunden (fehlt in Railway: " + missing().join(", ") + ")"), { status: 503 });
  const form = (o) => ({ headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
  let j = null;
  if (TOK && TOK.refresh) {   // abgelaufen: zuerst mit dem Refresh-Token erneuern
    try { j = await call("POST", "/oauth/v2/refresh", form({ grant_type: "refresh_token", client_id: process.env.BIC_API_CLIENT_ID, client_secret: process.env.BIC_API_CLIENT_SECRET, refresh_token: TOK.refresh })); }
    catch (e) { j = null; }
  }
  if (!j || !j.access_token) j = await call("POST", "/oauth/v2/token", form({ grant_type: "password", client_id: process.env.BIC_API_CLIENT_ID, client_secret: process.env.BIC_API_CLIENT_SECRET, username: process.env.BIC_API_USER, password: process.env.BIC_API_PASSWORD }));
  if (!j || !j.access_token) throw new Error("BIC: kein Zugriffsschlüssel erhalten");
  TOK = { access: j.access_token, refresh: j.refresh_token || null, until: Date.now() + Math.max(60, +j.expires_in || 3600) * 1000 };
  return TOK.access;
}
async function api(method, path, body, opt) {
  opt = opt || {};
  const go = async () => call(method, path, { timeout: opt.timeout, headers: Object.assign({ Authorization: "Bearer " + await token() }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined });
  try { return await go(); }
  catch (e) { if (e.status === 401) { TOK = null; return go(); } throw e; }
}
// Nur lesende Abfragen für die Prüfung im Cockpit – Bestellungen/Freigaben laufen nie über diesen Weg
const PROBE_OK = [/^GET \/api\/products(\?|$)/, /^GET \/api\/products\/[\w-]+(\?|$)/, /^GET \/api\/stocks(\?|$|\/[\w-]+(\?|$))/, /^GET \/api\/orders(\?|$|\/[\w-]+(\?|$))/, /^GET \/api\/order_integrations(\?|$|\/[\w-]+(\?|$))/];
const probeAllowed = (method, path) => PROBE_OK.some(rx => rx.test(String(method).toUpperCase() + " " + String(path)));
// Produktdetail mit Händler-Einkaufspreisen und fertig konfigurierten Varianten (Gehäusefarben)
const product = id => api("GET", "/api/products/" + encodeURIComponent(id) + "?preconfigured=true&include=prices&pricingMethod=standard");
const products = code => api("GET", "/api/products" + (code ? "?productCode=" + encodeURIComponent(code) : ""));
const integration = id => api("GET", "/api/order_integrations/" + encodeURIComponent(id));
const order = id => api("GET", "/api/orders/" + encodeURIComponent(id));
// Auftrag anlegen (Simon 17.12.2026): JEDER Aufruf erzeugt einen echten Auftrag bei BIC – nur aus dem Cockpit auf Simons Klick (op bicsend), nie automatisch/testweise
const createOrder = body => api("POST", "/api/order_integrations", body, { timeout: 60000 });
// Korrekturabzug freigeben / ablehnen – nur auf Simons Klick im Cockpit
const artwork = (orderId, lineId, artworkId, ok, comments) => api("PATCH", "/api/orders/" + encodeURIComponent(orderId) + "/order_lines/" + encodeURIComponent(lineId) + "/artwork/" + encodeURIComponent(artworkId) + "/" + (ok ? "approve" : "refuse"), ok ? (comments ? { comments: String(comments).slice(0, 1000) } : null) : { comments: String(comments || "").slice(0, 1000) });

/* ── Katalog (Simon 17.12.2026: alle BIC-Produkte in den Shop) ──
   Abgleich: GET /api/products?active=true + je Produkt das Detail mit Händlerpreisen → kompakte Form (nur was Shop/Bestellung brauchen) in store-Meta „print_bic_catalog“.
   BIC-IDs/Artikelnummern bleiben im Server (Bestellung, Cockpit) – der Shop bekommt nur eigene Schlüssel (bic-<slug>, Farb-/Positions-Slugs). */
const de = o => (o && typeof o === "object" ? o.de || o.original || o.en || "" : String(o || "")).trim();
const num = v => { const n = parseFloat(v && typeof v === "object" ? v.value : v); return isFinite(n) ? n : 0; };
const mmOf = v => { const n = num(v), u = String((v && v.unit) || "mm").toLowerCase(); return Math.round((u === "cm" ? n * 10 : u === "m" ? n * 1000 : n) * 10) / 10; };
const slugify = s => String(s || "").toLowerCase().replace(/[®™©]/g, "").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
const clean = s => String(s || "").replace(/BIC\s*Graphic(\s*Europe)?/gi, "BIC").replace(/\s+/g, " ").trim();
const noHtml = s => clean(String(s || "").replace(/<\s*(br|\/p|\/li)\s*\/?>/gi, "\n").replace(/<li[^>]*>/gi, "- ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n"));
const tiers = a => (Array.isArray(a) ? a : []).map(x => [Math.round(+x.minQty || 0), Math.round(num(x.price) * 10000) / 10000]).filter(x => x[0] > 0 && x[1] > 0).sort((a, b) => a[0] - b[0]);
const imgOf = (list, st) => { const i = (Array.isArray(list) ? list : []).find(x => x && x.subtype === st && x.url); return i ? String(i.url) : ""; };
// Prüfbefund 18.12.2026 (gleiches Bild für alle Farben): Foto der Farbe auch mit anderer Bildart (Packshot, Produktfoto …) nutzen, wenn die drei bekannten fehlen
const imgAny = list => { const i = (Array.isArray(list) ? list : []).find(x => x && x.url && !/^(Configurator|Imprinted|Unimprinted) Image$/.test(String(x.subtype || ""))); return i ? String(i.url) : ""; };
/* Farbnamen bereinigen (Prüfbefund 18.12.2026: „Schwarz Schwarz Tinte“, „Blaue tinte“, „MINT 565c“, „Säurerosa“, „Marineblaues liniertes Papier“ …) – reine Anzeige,
   allgemein für alle BIC-Farben (Slug bleibt der alte, damit Warenkörbe/Links gültig bleiben). Idempotent: ein bereinigter Name bleibt gleich. */
const COLW = ["Schwarz", "Weiß", "Grau", "Rot", "Orange", "Gelb", "Grün", "Blau", "Violett", "Lila", "Rosa", "Pink", "Braun", "Gold", "Silber", "Marineblau", "Apfelgrün", "Dunkelblau", "Dunkelgrün", "Hellblau", "Hellgrün", "Türkis", "Fuchsia"];
const LANG_ADJ = { deutsch: "deutsche", deutschland: "deutsche", englisch: "englische", "französisch": "französische", frankreich: "französische", italienisch: "italienische", italiennisch: "italienische", italien: "italienische", spanisch: "spanische", spanien: "spanische" };
function colName(s, hex) {
  let t = String(s || "").replace(/\s+/g, " ").trim(); if (!t) return t;
  t = t.replace(/^(Ballpen|Feiner Kugelschreiber|Mit Lanyard-Kugelschreiber|Kugelschreiber)\s+/i, "").replace(/\bSchwarzer Körper\b/i, "Schwarz").replace(/\bWeiße Wache\b/i, "Weiß").replace(/^INTERCO\s+/i, "");
  let ink = "";   // Tinte am Ende: „Schwarz Tinte“, „Schwarze Tinte Schwarz Tinte“, „, Blaue tinte“ → „…, schwarze/blaue Tinte“
  t = t.replace(/[,\s]*(?:Schwarze\s+Tinte\s+)?(Schwarz|Schwarze|Blau|Blaue)\s+Tinte$/i, (m, c) => { ink = /^schwarz/i.test(c) ? "schwarze Tinte" : "blaue Tinte"; return ""; }).replace(/[,\s]+$/, "");
  t = t.replace(/\s*\(#[0-9a-f]{6}\)/gi, "").replace(/\b(?:Pantone\s*)?\d{3,4}\s?[CU]\b/gi, "").replace(/\bMINT\b/, "Mintgrün").replace(/\bS(ä|ae)ure(\w)/gi, (m, a, c) => "Neon" + c.toLowerCase())
    .replace(/\bKlare\s+(\S+?)e\b/g, "Klares $1").replace(/\bRe'?New\b/gi, "ReNew").replace(/\bBlack\b/g, "Schwarz").replace(/\bWhite\b/g, "Weiß")
    .replace(/\bGoldglace\b/gi, "Gold Glacé").replace(/\bSilberglat[ée](?=$|[\s,])|\bSilberglasur\b/gi, "Silber Glacé").replace(/\bGlasiert\b|\bGlace\b/g, "Glacé").replace(/\b(Blau|Grün|Rot)es Glacé/g, "$1 Glacé").replace(/\bRecycelt\b/g, "recycelt")
    .replace(/\((F(ü|ue)r|fuer) Digital\)/gi, "(für Digitaldruck)").replace(/\bGesch(ä|a)rft\b/g, "gespitzt").replace(/\bUngesch(ä|a)rft\b/g, "ungespitzt").replace(/\b(Ungespitzt|Gespitzt)\b/g, w => w.toLowerCase())
    .replace(/\s+In (\S+) Geschrieben$/i, (m, l) => LANG_ADJ[l.toLowerCase()] ? " (" + LANG_ADJ[l.toLowerCase()] + " Aufschrift)" : m)
    .replace(/\s*[–-]\s*(Deutschland|Französisch|Frankreich|Italien|Italienisch|Spanien|Spanisch)$/i, (m, l) => " (" + LANG_ADJ[l.toLowerCase()] + " Aufschrift)").replace(/\s*[–-]\s*Alle Sprachen$/i, " (mehrsprachige Aufschrift)")
    .replace(/\bholz\b/g, "Holz").replace(/\s+-\s*|\s*-\s+/g, ", ").replace(/\s+/g, " ").trim();
  // Notizbuch: „Marineblaues liniertes Papier“ / „Rot Liniertes Papier“ → „Marineblau, liniertes Papier“
  t = t.replace(/^(\S+?)(es)?\s+liniertes\s+Papier$/i, (m, c, e) => c + (e && COLW.indexOf(c) < 0 ? e : "") + ", liniertes Papier");
  // Teile: Doppeltes weg, Eigenschaftswort nach dem Komma klein („Weißes, Schwarzes Holz“ → „Weiß, schwarzes Holz“), erstes Wort als Farbe („Weißes“ → „Weiß“)
  let parts = t.split(/\s*,\s*/).filter(Boolean).filter((x, i, a) => i === 0 || x.toLowerCase() !== a[i - 1].toLowerCase());
  parts = parts.map((x, i) => { const w = x.split(" ");
    if (i === 0 && w.length === 1 && parts.length > 1 && /es$/.test(w[0]) && COLW.indexOf(w[0].slice(0, -2)) > -1) return w[0].slice(0, -2);
    if (i > 0 && w.length > 1 && /(es|e)$/.test(w[0]) && /^[A-ZÄÖÜ]/.test(w[0]) && COLW.indexOf(w[0]) < 0) w[0] = w[0].toLowerCase();
    return w.join(" "); });
  if (ink) parts.push(ink);
  t = parts.join(", ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : hexName(hex) || String(s).trim();
}
// nicht sinnvoll bestellbar: 10er-Box (Weiterverkaufsverpackung) und Produkte ohne Druck oder ohne Farbe
const SKIP_CODES = [];   // Simon 17.12.2026: die Djeep-Box (34600008D1) doch aufnehmen – Einheit siehe boxOf
// Technik → eigener Slug + deutscher Name (Du-Form, ohne Lieferantenbegriffe)
function techOf(t, maxC, full) {
  const g = String((t && t.group) || "").toLowerCase(), n = de(t && t.name), c = Math.max(1, Math.round(+maxC || 1));
  if (/screen/.test(g) || /^siebdruck/i.test(n)) return { slug: "s" + c, name: "Siebdruck " + c + (c === 1 ? " Farbe" : " Farben"), colours: c, full: false };
  if (/pad/.test(g) || /^tampon/i.test(n)) return { slug: "t" + c, name: "Tampondruck " + c + (c === 1 ? " Farbe" : " Farben"), colours: c, full: false };
  if (/britepix/i.test(g + n)) return { slug: "bp", name: "britePix™ vollfarbig", colours: 0, full: true };
  if (/fullwrap|sticker/i.test(g + n)) return { slug: "wrap", name: "Rundum-Aufkleber vollfarbig", colours: 0, full: true };
  if (/foil/.test(g)) return { slug: "foil", name: "Metallic-Folie", colours: 1, full: false };
  if (/engraving 360|360/.test(g + " " + n)) return { slug: "laser360", name: "Lasergravur rundum", colours: 0, full: false };
  if (/laser/i.test(g + n)) return { slug: "laser", name: "Lasergravur", colours: 0, full: false };
  if (/deboss/i.test(g + n)) return { slug: "deboss", name: "Blindprägung", colours: 0, full: false };
  if (/hotstamp|heißpräg/i.test(g + n)) return { slug: "hot", name: "Heißprägung", colours: 1, full: false };
  if (/digital/i.test(g + n) || full) return { slug: "dig", name: "Digitaldruck vollfarbig", colours: 0, full: true };
  return { slug: slugify(n) || "druck", name: n || "Druck", colours: c, full: !!full };
}
// Farbname aus dem Farbwert (Option ohne Farbnamen): nächstgelegene Grundfarbe
const HEXN = [["Schwarz", 0, 0, 0], ["Weiß", 255, 255, 255], ["Grau", 140, 140, 140], ["Rot", 220, 30, 30], ["Orange", 255, 110, 20], ["Gelb", 255, 225, 0], ["Grün", 30, 150, 60], ["Hellgrün", 140, 200, 60], ["Blau", 20, 70, 190],
  ["Hellblau", 60, 160, 220], ["Dunkelblau", 15, 30, 90], ["Violett", 110, 50, 150], ["Rosa", 240, 130, 170], ["Braun", 120, 70, 30]];
function hexName(h) { const m = String(h || "").replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i); if (!m) return "";
  const c = m.slice(1).map(x => parseInt(x, 16)); let best = null, bd = 1e9; HEXN.forEach(n => { const d = (c[0] - n[1]) ** 2 + (c[1] - n[2]) ** 2 + (c[2] - n[3]) ** 2; if (d < bd) { bd = d; best = n[0]; } }); return best; }
// Shop-Titel auf Deutsch (die API liefert teils englische Namen: „ballpen“, „with lanyard“, „Eraser pencil“ …) + Produktart, wenn sie im Namen fehlt
function deTitle(name, cat) {
  let s = String(name || "").replace(/[®™]/g, "").replace(/\s+/g, " ").trim(), lan = false;
  s = s.replace(/\s*(\+|with)\s*lanyard\b/i, () => { lan = true; return ""; }).replace(/\s+Antibac\.\s*Logo\b/i, "").replace(/\s+britePix\b/i, "").replace(/\s*\|\s*/g, " ");
  s = s.replace(/^D1 CR DJeep FWS Box of (\d+)$/i, "BIC Djeep D1 Feuerzeug (Box à $1)").replace(/\bColouring set x\s*(\d+)\s*units?\s*-?\s*Box\b/i, "Buntstifte $1er-Set").replace(/\bWhite ?Board Marker\b/i, "Whiteboard-Marker").replace(/\bHighlighter\b\s*/i, /Textmarker/i.test(s) ? "" : "Textmarker ")
    .replace(/\bCut end pencil\b/i, "Bleistift").replace(/\bEraser pencil\b/i, "Bleistift mit Radiergummi").replace(/\bpencil\b/i, "Bleistift").replace(/\bball ?pen\b/i, "Kugelschreiber").replace(/\bPen\b/, "Kugelschreiber").replace(/\s+/g, " ").trim();
  const c = (cat || []).join(" ");
  if (!/(kugelschreiber|bleistift|stift|marker|feuerzeug|notizbuch|set|roller|gel\b|maus|liner)/i.test(s))
    s += /kugelschreiber/i.test(c) ? " Kugelschreiber" : /bleistift/i.test(c) ? " Bleistift" : /marker/i.test(c) ? " Marker" : /notiz/i.test(c) ? " Notizbuch" : /korrektur/i.test(c) ? " Korrekturroller" : /schreibger/i.test(c) ? " Stift" : "";
  return (s + (lan ? " mit Umhängeband" : "")).trim();
}
// Farbwert aus dem Farbnamen (BIC-Option ohne gültigen Farbwert): längstes enthaltenes Grundfarbwort
function nameHex(n) { const t = String(n || "").toLowerCase(); const hit = HEXN.filter(x => t.indexOf(x[0].toLowerCase()) > -1).sort((a, b) => b[0].length - a[0].length)[0];
  return hit ? "#" + hit.slice(1).map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase() : ""; }
// kurzer Positionsname für den Shop (BIC-Name bleibt als orig)
function posName(n) { const t = String(n || "").toLowerCase();
  if (/vorderseite/.test(t)) return "Vorderseite"; if (/r(ü|u)ckseite/.test(t)) return "Rückseite"; if (/^vollfl(ä|a)chig$/.test(t.trim())) return "Rundum (vollflächig)";
  const s = String(n || "").trim(); return s.charAt(0).toUpperCase() + s.slice(1); }
// Detail → kompakter Katalog-Eintrag
function compact(j) {
  if (!j || !j.id || SKIP_CODES.indexOf(String(j.productCode)) > -1) return null;
  const comp = (Array.isArray(j.components) ? j.components : []).find(c => c && Array.isArray(c.options) && c.options.length);
  const ims = Array.isArray(j.imprintMethods) ? j.imprintMethods : [];
  if (!comp || !ims.length) return null;
  const name = clean(de(j.name).replace(/\s+/g, " ")), words = name.split(" ");
  /* Farben (Simon 17.12.2026, iPhone: „alle grau“, „Weiß 1/2/3 versteht niemand“):
     – Name = Optionsname ohne Produktnamen; „Corpus Opak Weiss/Boden Weiss/Drücker Rot/Chromkappe“ → Körper „Weiß opak“ + Teile; gleiche Körpernamen werden mit den
       Teilen unterschieden, die sich unterscheiden („Schwarz, Boden weiß, Drücker rot“ / „Schwarz, Boden schwarz, Drücker schwarz“) – nie durchnummeriert
     – Farbwert: colour.hex ist teils „5C8E3D;FFFFFF;FF0000;C4C7CA“ (Körper;Boden;Drücker;Kappe) → erster Wert = Körper, zweiter Ton = Drücker bzw. Boden, wenn anders */
  const onames = comp.options.map(o => clean(de(o.name))), rest = onames.filter(s => !(s === name || s.indexOf(name + " ") === 0));
  let pre = 0; if (rest.length > 1) { const sp = rest.map(s => s.split(" ")); while (sp.every(a => a.length > pre + 1 && a[pre] === sp[0][pre])) pre++; }
  const deW = s => String(s || "").replace(/\bWeiss\b/g, "Weiß").replace(/\bweiss\b/g, "weiß").trim();
  const hexes = o => String((o.colour && o.colour.hex) || "").split(/[;,\s]+/).map(h => h.replace("#", "")).filter(h => /^[0-9a-f]{6}$/i.test(h)).map(h => "#" + h.toUpperCase());
  const lc = s => s.replace(/^(\S+)\s+(\S+)$/, (m, a, b) => a + " " + b.toLowerCase());
  const raw = comp.options.map((o, i) => {
    let cn = onames[i]; const ow = cn.split(" "), li = words.length > 1 ? ow.findIndex(w => w.toLowerCase() === words[words.length - 1].toLowerCase()) : -1;
    if (cn === name || cn.indexOf(name + " ") === 0) cn = cn.slice(name.length).trim();
    else if (li > -1) cn = ow.slice(li + 1).join(" ");   // „Media Clic Kugelschreiber Schwarz, schwarze Tinte“ → alles nach dem letzten Wort des Produktnamens
    else if (rest.length > 1) cn = cn.split(" ").slice(pre).join(" ");
    else { const w2 = cn.split(" "); let k = 0; while (k < w2.length - 1 && w2[k] === words[k]) k++; cn = w2.slice(k).join(" "); }
    cn = cn.replace(/^[-–,\s]+/, "").trim();
    let parts = [];
    if (/\//.test(cn)) { const sg = cn.split("/").map(x => deW(x)).filter(Boolean); cn = sg[0].replace(/^(corpus|körper|gehäuse|body)\s+/i, ""); parts = sg.slice(1).map(lc);
      const m = cn.match(/^(opak|transparent|durchscheinend)\s+(.+)$/i); if (m) cn = m[2] + " " + m[1].toLowerCase(); cn = cn.replace(/\s(Opak|Transparent)$/, (x, w) => " " + w.toLowerCase()); }
    cn = deW(cn);
    const cnm = deW(clean(de(o.colour && o.colour.name)));
    if (!cn && cnm && !/\//.test(cnm)) cn = cnm;
    const hx = hexes(o), hex = hx[0] || nameHex(cn) || "#CCCCCC";
    let hex2 = ""; if (hx.length > 2 && hx[2] !== hx[0]) hex2 = hx[2]; else if (hx.length > 1 && hx[1] !== hx[0]) hex2 = hx[1];
    return { o, cn: cn || hexName(hex) || "Standard", parts, hex, hex2, cnm };
  });
  // gleiche Namen unterscheiden: zuerst mit den Teilen, die sich in der Gruppe unterscheiden, dann mit dem Farbnamen von BIC, dann mit dem Farbwert
  const groupsN = {}; raw.forEach(r => { (groupsN[r.cn] = groupsN[r.cn] || []).push(r); });
  Object.keys(groupsN).forEach(k => { const g = groupsN[k]; if (g.length < 2) return;
    g.forEach(r => { const diff = r.parts.filter((p, i) => g.some(x => x.parts[i] !== p)); if (diff.length) r.cn = r.cn + ", " + diff.join(", "); }); });
  const dupe = () => raw.some((r, i) => raw.findIndex(x => x.cn === r.cn) !== i);
  if (dupe()) raw.forEach(r => { if (raw.filter(x => x.cn === r.cn).length > 1 && r.cnm && !/\//.test(r.cnm) && r.cnm !== r.cn) r.cn = r.cn + " (" + r.cnm + ")"; });
  if (dupe()) { const gs = {}; raw.forEach(r => { (gs[r.cn] = gs[r.cn] || []).push(r); });   // gleiche Grundfarbe: hell/dunkel nach Helligkeit, bei mehr als zwei mit Farbwert
    const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; };
    Object.keys(gs).forEach(k => { const g = gs[k]; if (g.length < 2) return; if (g.length === 2 && g[0].hex !== g[1].hex) { const s2 = g.slice().sort((a, b) => L(a.hex) - L(b.hex)); s2[0].cn = k + " dunkel"; s2[1].cn = k + " hell"; } else g.forEach(r => { r.cn = k + " (" + r.hex + ")"; }); }); }
  const colors = [], seen = {};
  raw.forEach(r => { const cn = r.cn.charAt(0).toUpperCase() + r.cn.slice(1); let s = slugify(cn) || "farbe"; if (seen[s]) s += "-" + (++seen[s]); else seen[s] = 1;
    colors.push(Object.assign({ id: String(r.o.id), slug: s, name: cn, hex: r.hex, stock: Math.round(num(r.o.availableStock)), cfg: imgOf(r.o.images, "Configurator Image"), imp: imgOf(r.o.images, "Imprinted Image"), unimp: imgOf(r.o.images, "Unimprinted Image") || imgAny(r.o.images) }, r.hex2 ? { hex2: r.hex2 } : {})); });
  /* Druckpositionen (Simon 17.12.2026: „Seite A (Vorderseite, Rad rechts)“ kapiert niemand, Positionen doppelt): BIC liefert je Technik einen Eintrag, teils mit
     eigener ID für dieselbe Stelle (Siebdruck und britePix auf Seite A) → nach Positionsname zusammengefasst, je Technik die eigene ID (pid) für die Bestellung;
     Anzeige-Name kurz („Vorderseite“, „Rückseite“, „Rundum (vollflächig)“), der BIC-Name bleibt als orig (Hinweis, Bestelltext). Reihenfolge nach Priorität. */
  const pos = [], mid2 = {};
  ims.forEach(m => {
    if (!m || !m.id || !m.imprintTechnique) return;
    const orig = clean(de(m.position)) || "Druckfläche";
    let p = pos.find(x => x.orig === orig);
    if (!p) { p = { id: String(m.id), orig, name: posName(orig), part: clean(de(m.component)), w: mmOf(m.width), h: mmOf(m.height), prio: +m.priority || 0, tech: [] }; pos.push(p); }
    mid2[String(m.id)] = p.id; p.prio = Math.max(p.prio, +m.priority || 0);
    const t = techOf(m.imprintTechnique, m.maxColours, m.isFullColour);
    let ts = t.slug; let k = 2; while (p.tech.some(x => x.slug === ts)) ts = t.slug + "-" + (k++);
    p.tech.push({ id: String(m.imprintTechnique.id), pid: String(m.id), w: mmOf(m.width), h: mmOf(m.height), slug: ts, name: t.name, colours: t.colours, full: !!(t.full || m.isFullColour), moq: Math.round(+m.minOrderQty || 0), maxq: Math.round(+m.maxOrderQty || 0), bp: tiers(m.basePrices), ac: tiers(m.additionalCharges), pr: tiers(m.prices) });
  });
  pos.forEach(p => p.tech = p.tech.filter(t => t.pr.length || t.bp.length));
  const P = pos.filter(p => p.tech.length).sort((a, b) => b.prio - a.prio);
  if (!P.length) return null;
  P.forEach((p, i) => { p.slug = "d" + (i + 1); });
  P.forEach(p => { if (P.filter(x => x.name === p.name).length > 1) p.name = p.orig.charAt(0).toUpperCase() + p.orig.slice(1); });   // Kurzname nicht eindeutig → BIC-Name
  const excl = [];
  (Array.isArray(j.constraints) ? j.constraints : []).forEach(c => { if (!c || !/exclu/i.test(String(c.type))) return; const a = mid2[String(c.constraining)], b = mid2[String(c.constrained)];
    if (a && b && a !== b && P.some(p => p.id === a) && P.some(p => p.id === b) && !excl.some(e => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a))) excl.push([a, b]); });
  const cat = [j.category2, j.category3].map(de).map(clean).filter(x => x && !/^BIC$/i.test(x));
  const dims = [mmOf(j.width), mmOf(j.height), mmOf(j.depth)], moq = Math.min.apply(null, P.map(p => Math.min.apply(null, p.tech.map(t => t.moq || 1e9))));
  const title = deTitle(name, cat), bx = name.match(/\bBox of (\d+)\b/i);   // Box mit n Stück (Djeep D1): Menge/Preise laut API je Stück, bestellt wird in ganzen Boxen
  const only = (Array.isArray(j.onlyAvailableInCountries) ? j.onlyAvailableInCountries : []).map(c => String((c && c.isoCode) || "").toUpperCase()).filter(c => /^[A-Z]{2}$/.test(c));
  // Beschreibung in weiteren Sprachen der API (en, es, fi, fr, it, nl, pt, sv …) für die Auslandsshops – nur wenn sie sich vom Deutschen unterscheidet (17.12.2026)
  const d0 = noHtml(de(j.description)).slice(0, 3000), descL = {};
  if (j.description && typeof j.description === "object") Object.keys(j.description).forEach(l => { if (!/^[a-z]{2}$/.test(l) || l === "de") return; const v = noHtml(String(j.description[l] || "")).slice(0, 3000).trim(); if (v && v !== d0) descL[l] = v; });
  return { id: String(j.id), code: String(j.productCode || ""), name, title, only, boxOf: bx ? +bx[1] : 0, slug: slugify(title.replace(/^BIC\s*/i, "")) || slugify(name), desc: d0, descL, cat,
    dims, diam: mmOf(j.diameter), weight: Math.round(num(j.weight) * 10) / 10, pack: Math.round(num(j.packaging && j.packaging.capacity)) || 0, materials: (Array.isArray(j.materials) ? j.materials : []).map(m => clean(de(m && (m.name || m)))).filter(Boolean).slice(0, 4),
    colors, pos: P, excl, moq: isFinite(moq) && moq < 1e9 ? moq : 1, imgs: (Array.isArray(j.images) ? j.images : []).filter(i => i && i.url && /Unimprinted|Imprinted/.test(String(i.subtype))).map(i => String(i.url)).slice(0, 6),
    list: j.listImage && j.listImage.url ? String(j.listImage.url) : "", tpl: j.imprintTemplate && j.imprintTemplate.url ? String(j.imprintTemplate.url) : "" };
}

/* ── Druckflächen-Lage auf dem Konfigurator-Foto (transparentes PNG, mehrere Ansichten nebeneinander) ──
   Nachvollziehbar statt geschätzt: 1. Bild klein rastern (resvg), 2. Ansichten = zusammenhängende Spalten mit Deckung, 3. Körper = Zeilen in der Produktfarbe
   (Farbe der Option, mind. 35 % der Ansichtsbreite), 4. Maßstab px/mm = längste Ansichtsseite / längstes Produktmaß, 5. Druckfläche mittig auf dem Körper,
   zu breite Flächen (Rundumdruck) auf die sichtbare Breite begrenzt. Ansicht je Position nach Name: Rückseite/„gegenüber“/Seite C → hintere Ansicht. */
const pngSize = b => b && b.length > 24 && b.readUInt32BE(0) === 0x89504e47 ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
let Resvg;
function resvg() { if (Resvg === undefined) { try { Resvg = require("@resvg/resvg-js").Resvg; } catch (e) { Resvg = null; } } return Resvg; }
// Ausschnitt (crop = [x, y, w, h] in Pixeln des Originals, clip = sichtbarer Bereich) als PNG der Breite outW bzw. Rohpixel
function cropSvg(buf, sz, crop, clip) {
  const href = "data:image/png;base64," + buf.toString("base64"), c = crop || [0, 0, sz[0], sz[1]];
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' + c.join(" ") + '" width="' + c[2] + '" height="' + c[3] + '">' +
    (clip ? '<defs><clipPath id="k"><rect x="' + clip[0] + '" y="' + clip[1] + '" width="' + clip[2] + '" height="' + clip[3] + '"/></clipPath></defs>' : "") +
    '<image width="' + sz[0] + '" height="' + sz[1] + '" xlink:href="' + href + '" href="' + href + '"' + (clip ? ' clip-path="url(#k)"' : "") + "/></svg>";
}
function raster(buf, outW, crop, clip) {
  const R = resvg(), sz = pngSize(buf); if (!R || !sz) return null;
  const img = new R(cropSvg(buf, sz, crop, clip), { fitTo: { mode: "width", value: Math.max(16, Math.round(outW)) }, background: "rgba(0,0,0,0)" }).render();
  return { w: img.width, h: img.height, px: img.pixels, png: () => img.asPng(), sz };
}
const hexRgb = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16) || 0);
// Pixel-Analyse (reine Funktion, auch für die Tests): px = RGBA, w × h, hex = Produktfarbe, dims = Produktmaße mm, pos = [{ id, name, w, h }]
function analyze(px, w, h, hex, dims, pos) {
  const A = (x, y) => px[(y * w + x) * 4 + 3];
  const col = new Array(w).fill(0); for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (A(x, y) > 60) col[x]++;
  const runs = []; let s = -1, gap = 0;
  for (let x = 0; x <= w; x++) { const on = x < w && col[x] > 0;
    if (on) { if (s < 0) s = x; gap = 0; } else if (s > -1) { gap++; if (gap > Math.max(2, w * 0.006) || x === w) { runs.push([s, x - gap]); s = -1; gap = 0; } } }
  const tot = col.reduce((a, b) => a + b, 0) || 1;
  const views = runs.filter(r => r[1] - r[0] >= 2 && col.slice(r[0], r[1] + 1).reduce((a, b) => a + b, 0) > tot * 0.03).map(r => {
    let y0 = h, y1 = -1; for (let x = r[0]; x <= r[1]; x++) for (let y = 0; y < h; y++) if (A(x, y) > 60) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0: r[0], x1: r[1], y0, y1 }; });
  if (!views.length) return null;
  /* Körperfarbe je Ansicht: längster senkrechter Block von Zeilen mit gleicher Mittelfarbe (Median des mittleren Streifens) – die Hex-Angabe weicht vom Foto ab
     (J26 Apfelgrün #5C8E3D, Foto ca. #B0DC33), Metallkappe/Spitze/Clip haben eine andere Farbe und fallen heraus; Hex nur als Rückfall */
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const modeOf = v => { const xa = v.x0 + Math.floor((v.x1 - v.x0) * 0.3), xb = v.x1 - Math.floor((v.x1 - v.x0) * 0.3), med = [];
    for (let y = v.y0; y <= v.y1; y++) { const cs = []; for (let x = xa; x <= xb; x++) { const o = (y * w + x) * 4; if (px[o + 3] >= 220) cs.push([px[o], px[o + 1], px[o + 2]]); }
      med.push(cs.length >= (xb - xa + 1) * 0.5 ? [0, 1, 2].map(k => cs.map(c => c[k]).sort((p, q) => p - q)[cs.length >> 1]) : null); }
    let best = null, cur = null;
    med.forEach((c, i) => { if (c && cur && dist(c, cur.ref) < 70) { cur.n++; cur.sum = cur.sum.map((s, k) => s + c[k]); cur.ref = cur.sum.map(s => s / cur.n); }
      else { if (cur && (!best || cur.n > best.n)) best = cur; cur = c ? { n: 1, sum: c.slice(), ref: c.slice() } : null; } });
    if (cur && (!best || cur.n > best.n)) best = cur;
    return best && best.n >= med.length * 0.2 ? best.ref : hexRgb(hex); };
  let rgb = hexRgb(hex); const near = (x, y) => { const o = (y * w + x) * 4; if (px[o + 3] < 200) return false; return dist([px[o], px[o + 1], px[o + 2]], rgb) < 110; };
  views.forEach(v => {   // Körper: längster Zeilenblock in der Produktfarbe
    rgb = modeOf(v); v.rgb = rgb;
    const vw = v.x1 - v.x0 + 1; let best = null, cur = null, miss = 0;
    for (let y = v.y0; y <= v.y1 + 1; y++) { let n = 0, a = w, b = -1; if (y <= v.y1) for (let x = v.x0; x <= v.x1; x++) if (near(x, y)) { n++; if (x < a) a = x; if (x > b) b = x; }
      if (n >= vw * 0.35) { if (!cur) cur = { y0: y, y1: y, xs: [] }; cur.y1 = y; cur.xs.push([a, b]); miss = 0; }
      else if (cur && ++miss > 2) { if (!best || cur.y1 - cur.y0 > best.y1 - best.y0) best = cur; cur = null; miss = 0; } }
    if (cur && (!best || cur.y1 - cur.y0 > best.y1 - best.y0)) best = cur;
    if (best &&best.y1 - best.y0 >= (v.y1 - v.y0) * 0.2) { const L = best.xs.map(e => e[0]).sort((p, q) => p - q), Rr = best.xs.map(e => e[1]).sort((p, q) => p - q);
      v.body = { x0: L[L.length >> 1], x1: Rr[Rr.length >> 1], y0: best.y0, y1: best.y1, color: true }; }
    else v.body = { x0: v.x0, x1: v.x1, y0: v.y0, y1: v.y1, color: false }; });
  const n = views.length, big = Math.max.apply(null, (dims || []).map(x => +x || 0).concat([0]));
  const viewOf = nm => { const t = String(nm || "").toLowerCase();
    if (n > 1 && /r(ü|u)ckseite|seite c\b|gegen(ü|u)ber|hinten|\bback\b/.test(t)) return n >= 4 ? 2 : n - 1;
    if (n >= 4 && /seite b\b|rechts/.test(t)) return 1; if (n >= 4 && /seite d\b|links/.test(t)) return 3; return 0; };
  const out = { w, h, views: views.map(v => [v.x0, v.y0, v.x1 - v.x0 + 1, v.y1 - v.y0 + 1]), pos: {} };
  (pos || []).forEach(p => { const vi = Math.min(viewOf(p.name), n - 1), v = views[vi], b = v.body, vw = v.x1 - v.x0 + 1, vh = v.y1 - v.y0 + 1;
    const sc = big > 0 ? Math.max(vw, vh) / big : (b.y1 - b.y0 + 1) / Math.max(1, (+p.h || 1) * 1.6);
    let aw = (+p.w || 10) * sc, ah = (+p.h || 10) * sc; const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1, fit = aw > bw * 1.05 || ah > bh * 1.05;
    aw = Math.min(aw, bw * 0.96); ah = Math.min(ah, bh * 0.98);
    let cx = (b.x0 + b.x1 + 1) / 2, cy = (b.y0 + b.y1 + 1) / 2;
    if (/\bclip\b/i.test(p.name) && !/verl(ä|a)nger|gegen/i.test(p.name)) cy = v.y0 + vh * 0.2;   // auf dem Clip: oberes Fünftel der Ansicht
    out.pos[p.id] = { v: vi, x: Math.round((cx - aw / 2) * 10) / 10, y: Math.round((cy - ah / 2) * 10) / 10, w: Math.round(aw * 10) / 10, h: Math.round(ah * 10) / 10, fit, body: b.color }; });
  return out;
}
// Ausschnitt je Ansicht (Pixel des Originals): Ansicht + Rand, mind. halb so breit wie hoch; Nachbaransichten werden abgedeckt (clip)
function viewCrops(L, sz) {
  const f = sz[0] / L.w;
  return L.views.map(v => { const x = v[0] * f, y = v[1] * f, vw = v[2] * f, vh = v[3] * f, pad = Math.max(vw, vh) * 0.05;
    const ch = Math.min(sz[1], vh + 2 * pad), cw = Math.min(sz[0], Math.max(vw + 2 * pad, ch * 0.5)), cx = x + vw / 2, cy = y + vh / 2;
    const crop = [Math.round(cx - cw / 2), Math.round(cy - ch / 2), Math.round(cw), Math.round(ch)], clip = [Math.round(x - pad * 0.6), Math.round(y - pad * 0.6), Math.round(vw + pad * 1.2), Math.round(vh + pad * 1.2)];
    return { crop, clip }; });
}
// Lage der Druckfläche je Position als Anteil des Ansichts-Ausschnitts { v, cx, cy, w, h } (für den Designer)
function layoutRel(L, sz) {
  const f = sz[0] / L.w, C = viewCrops(L, sz), out = {};
  Object.keys(L.pos).forEach(id => { const p = L.pos[id], c = C[p.v].crop;
    out[id] = { v: p.v, cx: Math.round(((p.x + p.w / 2) * f - c[0]) / c[2] * 1e4) / 1e4, cy: Math.round(((p.y + p.h / 2) * f - c[1]) / c[3] * 1e4) / 1e4, w: Math.round(p.w * f / c[2] * 1e4) / 1e4, h: Math.round(p.h * f / c[3] * 1e4) / 1e4, fit: p.fit, body: p.body }; });
  return { n: C.length, crops: C, ar: C.map(c => Math.round(c.crop[2] / c.crop[3] * 1e4) / 1e4), pos: out };
}
async function fetchBuf(url, ms) { const r = await fetch(url, { signal: AbortSignal.timeout(ms || 30000) }); if (!r.ok) throw new Error("Bild " + r.status); return Buffer.from(await r.arrayBuffer()); }
// Layout eines Produkts aus dem Konfigurator-Foto der Standardfarbe (null = kein Konfigurator-Foto → Schemazeichnung)
async function layoutOf(item, fetcher) {
  const c = item.colors.find(x => x.cfg); if (!c) return null;
  const buf = await (fetcher || fetchBuf)(c.cfg), sz = pngSize(buf); if (!sz) return null;
  const r = raster(buf, 400); if (!r) return null;
  const L = analyze(r.px, r.w, r.h, c.hex, item.dims, item.pos); if (!L) return null;
  return Object.assign(layoutRel(L, sz), { sz, from: c.slug, raw: L });
}
// ganzer Abgleich: Liste + Details (3 gleichzeitig), Layout neu nur bei neuem/geändertem Konfigurator-Foto
async function syncCatalog(prev, opt) {
  opt = opt || {}; const list = await api("GET", "/api/products?active=true"), arr = Array.isArray(list) ? list : (list && (list["hydra:member"] || list.items)) || [];
  const old = {}; ((prev && prev.items) || []).forEach(x => { old[x.id] = x; });
  const ids = arr.filter(p => p && p.id && p.active !== false).map(p => String(p.id)), items = [], errors = []; let i = 0;
  const work = async () => { while (i < ids.length) { const id = ids[i++];
    try { const it = compact(await product(id)); if (!it) continue;
      const o = old[id], cfg = (it.colors.find(x => x.cfg) || {}).cfg || "";
      if (o && o.layout && o.layoutSrc === cfg && JSON.stringify(o.pos.map(p => [p.id, p.w, p.h])) === JSON.stringify(it.pos.map(p => [p.id, p.w, p.h]))) { it.layout = o.layout; it.layoutSrc = o.layoutSrc; }
      else { try { const L = await layoutOf(it, opt.fetcher); if (L) { delete L.raw; it.layout = L; it.layoutSrc = cfg; } } catch (e) { errors.push(it.name + " (Foto): " + e.message); } }
      items.push(it); } catch (e) { errors.push(id + ": " + e.message); } } };
  await Promise.all([work(), work(), work()]);
  items.sort((a, b) => a.name.localeCompare(b.name, "de"));
  // eindeutige Slugs
  const seen = {}; items.forEach(it => { let s = it.slug; if (seen[s]) s = s + "-" + (++seen[s]); else seen[s] = 1; it.slug = s; });
  return { at: new Date().toISOString(), items, errors, count: arr.length };
}
module.exports = { on, missing, api, probeAllowed, product, products, integration, order, createOrder, artwork, compact, techOf, deTitle, hexName, nameHex, colName, posName, analyze, layoutRel, viewCrops, layoutOf, syncCatalog, raster, pngSize, fetchBuf, slugify, clean, noHtml };
