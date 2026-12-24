// Zero-dependency static server for FS Creative.
// Serves files from this directory and falls back to index.html (SPA routing).
// Handles macOS NFD vs NFC filename normalization (e.g. umlauts like ü).
// Zusätzlich: geschützter Admin-Bereich unter /admin (Dashboard mit Live-Daten).
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { clientIp, hitCounter } = require("./client-ip.js");   // echte Besucher-IP hinter Cloudflare/Railway + Rate-Limit-Zähler

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
// Build-Kennung: ändert sich bei jedem Deploy -> Client erkennt neue Version und lädt sich einmal neu.
const BUILD = process.env.RAILWAY_GIT_COMMIT_SHA || process.env.RAILWAY_DEPLOYMENT_ID || String(Date.now());

// Persistenter Speicher (Railway-Volume unter /data, sonst ROOT als Fallback).
const DATA_DIR = (() => { try { fs.mkdirSync("/data", { recursive: true }); return "/data"; } catch (e) { return ROOT; } })();
// Letzte Läufe schwerer Hintergrund-Jobs (Simon 16.11.2026): überstehen Deploys, damit nicht jeder Neustart alles auf einmal neu anstößt
const JOB_FILE = path.join(DATA_DIR, "job-stamps.json");
let JOB_AT = null;
function jobLast(name) { if (!JOB_AT) { try { JOB_AT = JSON.parse(fs.readFileSync(JOB_FILE, "utf8")) || {}; } catch (e) { JOB_AT = {}; } } return +JOB_AT[name] || 0; }
function jobDue(name, ms) { return Date.now() - jobLast(name) >= ms; }
function jobDone(name) { jobLast(name); JOB_AT[name] = Date.now(); try { fs.writeFileSync(JOB_FILE, JSON.stringify(JOB_AT)); } catch (e) {} }
// nächster Lauf: frühestens minDelay, sonst wenn das Intervall seit dem letzten (gespeicherten) Lauf um ist
function jobDelay(name, ms, minDelay) { return Math.max(minDelay, ms - (Date.now() - jobLast(name))); }
const TODOS_FILE = path.join(DATA_DIR, "todos.json");
function readTodos() { try { const a = JSON.parse(fs.readFileSync(TODOS_FILE, "utf8")); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
// Auftragsmanagement: Aufträge (Projekte) und Aufgaben mit Status, Priorität, Frist, Checkliste, Kommentaren – im Datenspeicher wie To-Dos
const AUFTRAG_FILE = path.join(DATA_DIR, "auftraege.json");
function readAuftraege() { try { const o = JSON.parse(fs.readFileSync(AUFTRAG_FILE, "utf8")); return { projects: Array.isArray(o.projects) ? o.projects : [], tasks: Array.isArray(o.tasks) ? o.tasks : [], rev: +o.rev || 0, printSkip: Array.isArray(o.printSkip) ? o.printSkip : [], todosMigrated: o.todosMigrated || "", todoConv: Array.isArray(o.todoConv) ? o.todoConv : [], trash: Array.isArray(o.trash) ? o.trash.filter(x => x && x.task && Date.now() - x.at < 30 * 864e5) : [] }; } catch (e) { return { projects: [], tasks: [], rev: 0, printSkip: [], todosMigrated: "", todoConv: [], trash: [] }; } }
function writeAuftraege(o) { o.rev = (+o.rev || 0) + 1; const tmp = AUFTRAG_FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(o)); fs.renameSync(tmp, AUFTRAG_FILE); return o; }
const TK_STATUS = ["offen", "arbeit", "pruefung", "erledigt"], TK_PRIO = ["normal", "hoch", "dringend"], PJ_STATUS = ["aktiv", "pausiert", "abgeschlossen"];
const tkClip = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n);
const tkDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
const tkId = p => p + Date.now().toString(36) + crypto.randomBytes(3).toString("hex");
// Druckshop ↔ Aufträge (Wunsch Simon 19.10.2026): jede Druckbestellung ab „zur Prüfung“ ist eine Aufgabe im Auftrag „Druckshop“.
// Der Status kommt immer von der Druck-Seite (zur Prüfung → In Prüfung, bei Print.com bestellt → In Arbeit, versendet/abgeschlossen/abgelehnt → Erledigt);
// im Board lösen die Spalten die passende Aktion auf der Druck-Seite aus (Freigeben & bestellen, Ablehnen, Abschließen) – nie stillschweigend.
const PRINT_PJ = "pdruckshop";
const PRINT_COL = { paid: "pruefung", invoice_requested: "pruefung", ordered: "arbeit", in_production: "arbeit", shipped: "erledigt", delivered: "erledigt", rejected: "erledigt" };
const PRINT_NEW = { paid: 1, invoice_requested: 1, ordered: 1, in_production: 1, problem: 1 };   // nur dafür neue Aufgaben (alte Bestellungen nicht nachtragen)
const PRINT_STEPS = ["Druckdaten geprüft & freigegeben", "Bei Print.com bestellt", "Versendet", "Zugestellt"], PRINT_RANK = { ordered: 2, in_production: 2, shipped: 3, delivered: 4 };
// Wunsch Simon 04.11.2026: Druckaufträge NICHT mehr als Aufgaben in „Aufträge“ anlegen/anzeigen – sie laufen nur noch unter „Druck“.
// Bestehende Druckaufgaben bleiben gespeichert (nichts gelöscht), werden aber über auftraegeView() ausgeblendet.
const PRINT_TASKS = false;
const auftraegeView = A => A ? Object.assign({}, A, { projects: (A.projects || []).filter(p => p.id !== PRINT_PJ), tasks: (A.tasks || []).filter(t => !t.print && t.projectId !== PRINT_PJ) }) : A;
// eine Bestellung → Aufgabe; A = gelesene Aufträge (Simon 16.11.2026: Abgleich liest/schreibt auftraege nur noch EINMAL je Lauf, printTaskSyncMany)
function printTaskSync(o) { if (!PRINT_TASKS) return false; const A = readAuftraege(); if (!printTaskApply(A, o)) return false; writeAuftraege(A); return true; }
function printTaskSyncMany(list) { if (!PRINT_TASKS || !list || !list.length) return 0; const A = readAuftraege(); let n = 0; for (const o of list) { try { if (printTaskApply(A, o)) n++; } catch (e) { console.error("Aufträge (Druck):", e.message); } } if (n) writeAuftraege(A); return n; }
function printTaskApply(A, o) {
  if (!o || !o.id || !o.status) return false;
  const col = o.status === "problem" ? (o.pcOrder ? "arbeit" : "pruefung") : PRINT_COL[o.status]; if (!col) return false;
  const now = Date.now();
  let t = A.tasks.find(x => x.print && x.print.id === o.id);
  if (!t && (!PRINT_NEW[o.status] || A.printSkip.indexOf(o.id) > -1)) return false;
  const num = v => isFinite(+v) && v !== null && v !== "" ? +v : null;
  const info = { id: tkClip(o.id, 60), nr: tkClip(o.nr, 40), status: tkClip(o.status, 30), statusText: tkClip(o.statusText, 80), product: tkClip(o.product, 160), copies: num(o.copies), customer: tkClip(o.customer, 160),
    gross: num(o.gross), purchase: num(o.purchase), margin: num(o.margin), payment: tkClip(o.payment, 20), paymentStatus: tkClip(o.paymentStatus, 30), pcOrder: tkClip(o.pcOrder, 40), reason: tkClip(o.reason, 300) };
  // Rechnung und Kunde anklickbar (nur wenn der Druckshop sie liefert – sonst bleibt die Aufgabe unverändert)
  if (o.invoiceId) info.invoiceId = tkClip(o.invoiceId, 20); if (o.invoiceNr) info.invoiceNr = tkClip(o.invoiceNr, 40); if (o.email) info.email = tkClip(o.email, 160);
  let changed = false;
  if (!A.projects.some(p => p.id === PRINT_PJ)) { A.projects.push({ id: PRINT_PJ, name: "Druckshop", customer: "", color: 4, status: "aktiv", due: "", note: "Bestellungen aus www.fs-creative.at/print – der Status kommt automatisch von der Druck-Seite.", leadId: "", created: now, updated: now }); changed = true; }
  if (!t) {
    t = { id: tkId("t"), created: now, order: now, comments: [], projectId: PRINT_PJ, title: tkClip(info.nr + " · " + (info.copies ? info.copies + "× " : "") + info.product + (info.customer ? " · " + info.customer : ""), 200),
      notes: "", checklist: PRINT_STEPS.map(x => ({ t: x, done: false })), status: col, prio: "normal", due: "", doneAt: null, print: {} };
    A.tasks.push(t); changed = true;
  }
  if (t.print.status !== o.status) {
    const day = v => tkDate(String(v || "").slice(0, 10)), r = PRINT_RANK[o.status] || 0;
    t.status = col; t.doneAt = col === "erledigt" ? (t.doneAt || now) : null;
    t.prio = o.status === "problem" ? "dringend" : col === "pruefung" ? "hoch" : "normal";
    if (col === "pruefung") t.due = day(o.createdAt) || t.due; else if (col === "arbeit") t.due = day(o.delivery) || t.due;
    if (r) (t.checklist || []).forEach(c => { const i = PRINT_STEPS.indexOf(c.t); if (i > -1) c.done = i < r; });
    if (t.print.status) t.comments = (t.comments || []).concat([{ at: now, text: "Druck-Seite: " + (info.statusText || info.status) + (o.status === "rejected" && info.reason ? " – " + info.reason : "") }]).slice(-200);
    changed = true;
  }
  if (JSON.stringify(t.print) !== JSON.stringify(info)) { t.print = info; changed = true; }
  if (!changed) return false;
  t.updated = now; return true;
}
// To-Dos gibt es nicht mehr (Wunsch Simon 20.10.2026): alles läuft über Aufgaben in „Aufträge“. Einmalig: offene To-Dos → Aufgaben (ohne Auftrag),
// vorher komplette Sicherung nach todos-archiv.json; danach ist todos.json leer. Anfragen (id lead_…) behalten die Verknüpfung zur Kundenakte (leadId).
const TODO_ARCHIV = path.join(DATA_DIR, "todos-archiv.json");
function todoToTask(t, now) {
  const lead = /^lead_/.test(String(t.id || "")) ? String(t.id) : "";
  return { id: tkId("t"), created: +t.created || now, order: +t.created || now, comments: [], projectId: "", title: tkClip(String(t.text || "").replace(/^📩\s*/u, ""), 200) || "Aufgabe",
    status: "offen", prio: lead ? "hoch" : "normal", due: tkDate(t.due), notes: tkClip([t.notes, "Aus den To-Dos übernommen"].filter(Boolean).join("\n"), 4000), checklist: [], doneAt: null, leadId: lead, updated: now };
}
function migrateTodos() {
  const A = readAuftraege(); if (A.todosMigrated) return 0;
  const todos = readTodos(), now = Date.now();
  if (todos.length) { try { fs.writeFileSync(TODO_ARCHIV, JSON.stringify({ at: new Date().toISOString(), todos })); } catch (e) { console.error("To-Do-Archiv:", e.message); return 0; } }
  const open = todos.filter(t => t && !t.done && String(t.text || "").trim());
  open.forEach(t => A.tasks.push(todoToTask(t, now)));
  A.todosMigrated = new Date().toISOString(); writeAuftraege(A); writeTodos([]);
  if (open.length) console.log("To-Dos → Aufgaben: " + open.length + " übernommen (Sicherung: todos-archiv.json)");
  return open.length;
}
// alte Cockpit-Fenster schicken evtl. noch To-Dos: neue offene Einträge werden zu Aufgaben (jeder nur einmal, archivierte nie)
function todosToTasks(arr) {
  const A = readAuftraege(), now = Date.now(); let arch = []; try { arch = (JSON.parse(fs.readFileSync(TODO_ARCHIV, "utf8")).todos || []).map(t => String(t.id)); } catch (e) {}
  let n = 0;
  (Array.isArray(arr) ? arr : []).forEach(t => { const id = String(t && t.id || ""); if (!t || t.done || !String(t.text || "").trim() || arch.indexOf(id) > -1 || (id && A.todoConv.indexOf(id) > -1)) return;
    A.tasks.push(todoToTask(t, now)); if (id) A.todoConv = A.todoConv.concat([id]).slice(-500); n++; });
  if (n) writeAuftraege(A);
  return n;
}
// Aufgabe direkt anlegen (Server: neue Anfrage usw.)
function addTask(t) { const A = readAuftraege(), now = Date.now(); const x = Object.assign({ id: tkId("t"), created: now, order: now, comments: [], projectId: "", status: "offen", prio: "normal", due: "", notes: "", checklist: [], doneAt: null, updated: now }, t); A.tasks.push(x); writeAuftraege(A); return x; }
try { migrateTodos(); } catch (e) { console.error("To-Dos → Aufgaben:", e.message); }
function auftragOp(b) {
  const A = readAuftraege(), op = String(b.op || ""), now = Date.now();
  const findT = id => A.tasks.find(t => t.id === id), findP = id => A.projects.find(p => p.id === id);
  if (op === "task.save") {
    const x = b.task || {}, old = x.id ? findT(String(x.id)) : null;
    const title = tkClip(x.title, 200); if (!title) throw new Error("Bitte einen Titel eingeben");
    const pid = x.projectId && findP(String(x.projectId)) ? String(x.projectId) : "";
    const status = old && old.print ? old.status : TK_STATUS.indexOf(x.status) > -1 ? x.status : (old ? old.status : "offen");   // Druckaufträge: Status nur über die Druck-Seite
    const t = Object.assign(old || { id: tkId("t"), created: now, comments: [], order: now }, {
      title, projectId: pid, status, prio: TK_PRIO.indexOf(x.prio) > -1 ? x.prio : "normal", due: tkDate(x.due), notes: tkClip(x.notes, 4000),
      checklist: (Array.isArray(x.checklist) ? x.checklist : []).slice(0, 60).map(c => ({ t: tkClip(c && c.t, 200), done: !!(c && c.done) })).filter(c => c.t), updated: now });
    if (x.leadId !== undefined) t.leadId = tkClip(x.leadId, 60);
    if (x.mailRef && typeof x.mailRef === "object") t.mailRef = { id: tkClip(x.mailRef.id, 60), account: tkClip(x.mailRef.account, 40), folder: tkClip(x.mailRef.folder, 200), uid: parseInt(x.mailRef.uid, 10) || 0, subject: tkClip(x.mailRef.subject, 200), from: tkClip(x.mailRef.from, 160) };
    if (status === "erledigt" && !t.doneAt) t.doneAt = now; if (status !== "erledigt") t.doneAt = null;
    if (!old) A.tasks.push(t);
    return { data: writeAuftraege(A), id: t.id };
  }
  if (op === "task.move") {
    const t = findT(String(b.id || "")); if (!t) throw new Error("Aufgabe nicht gefunden");
    if (t.print && b.status && b.status !== t.status) throw new Error("Druckaufträge folgen dem Status der Druck-Seite – bitte freigeben, ablehnen oder abschließen");
    if (TK_STATUS.indexOf(b.status) > -1) { t.status = b.status; if (b.status === "erledigt" && !t.doneAt) t.doneAt = now; if (b.status !== "erledigt") t.doneAt = null; }
    if (isFinite(+b.order)) t.order = +b.order; t.updated = now;
    return { data: writeAuftraege(A), id: t.id };
  }
  if (op === "task.check") {   // Checklisten-Punkt direkt abhaken
    const t = findT(String(b.id || "")); if (!t) throw new Error("Aufgabe nicht gefunden");
    const i = parseInt(b.index, 10); if (t.checklist && t.checklist[i]) { t.checklist[i].done = !!b.done; t.updated = now; }
    return { data: writeAuftraege(A), id: t.id };
  }
  if (op === "task.comment") {
    const t = findT(String(b.id || "")); if (!t) throw new Error("Aufgabe nicht gefunden");
    const text = tkClip(b.text, 2000); if (!text) throw new Error("Kommentar ist leer");
    t.comments = (t.comments || []).concat([{ at: now, text }]).slice(-200); t.updated = now;
    return { data: writeAuftraege(A), id: t.id };
  }
  if (op === "task.delete") { const d = findT(String(b.id || "")); if (!d) throw new Error("Aufgabe nicht gefunden");
    if (d.print && d.print.id) A.printSkip = A.printSkip.filter(x => x !== d.print.id).concat([d.print.id]).slice(-500);   // gelöschte Druckaufgabe nicht wieder anlegen
    A.tasks = A.tasks.filter(t => t !== d); A.trash = [{ at: now, task: d }].concat(A.trash || []).slice(0, 50);   // Papierkorb: 30 Tage, „Rückgängig“ im Cockpit
    return { data: writeAuftraege(A), deleted: d.id }; }
  if (op === "task.restore") { const i = (A.trash || []).findIndex(x => x.task.id === String(b.id || "")); if (i < 0) throw new Error("Nicht mehr im Papierkorb");
    const t = A.trash[i].task; A.trash.splice(i, 1); if (!findT(t.id)) A.tasks.push(Object.assign(t, { updated: now }));
    if (t.print && t.print.id) A.printSkip = A.printSkip.filter(x => x !== t.print.id);
    return { data: writeAuftraege(A), restored: t.id }; }
  if (op === "project.save") {
    const x = b.project || {}, old = x.id ? findP(String(x.id)) : null;
    const name = tkClip(x.name, 120); if (!name) throw new Error("Bitte einen Namen für den Auftrag eingeben");
    const p = Object.assign(old || { id: tkId("p"), created: now }, { name, customer: tkClip(x.customer, 160), color: Math.max(0, Math.min(11, parseInt(x.color, 10) || 0)),
      status: PJ_STATUS.indexOf(x.status) > -1 ? x.status : "aktiv", due: tkDate(x.due), note: tkClip(x.note, 2000), leadId: tkClip(x.leadId, 60), updated: now });
    if (x.contactId !== undefined) { const cid = String(x.contactId == null ? "" : x.contactId).trim(); if (!/^\d{0,12}$/.test(cid)) throw new Error("Ungültige Kontakt-ID"); if (cid) p.contactId = cid; else delete p.contactId; }   // Buchhaltungs-Kontakt (fehlt das Feld, bleibt er)
    if (!old) A.projects.push(p);
    return { data: writeAuftraege(A), id: p.id };
  }
  // Angebote/Rechnungen eines Auftrags merken (nur Verweise, ohne Beträge – die kommen immer frisch aus der Buchhaltung)
  if (op === "project.link" || op === "project.unlink") {
    const p = findP(String(b.id || "")); if (!p) throw new Error("Auftrag nicht gefunden");
    const kind = b.kind === "offer" || b.kind === "invoice" ? b.kind : ""; if (!kind) throw new Error("Unbekannte Belegart");
    const docId = String(b.docId == null ? "" : b.docId).trim(); if (!/^\d{1,12}$/.test(docId)) throw new Error("Ungültige Beleg-ID");
    const rest = (Array.isArray(p.docs) ? p.docs : []).filter(d => d && !(d.kind === kind && String(d.docId) === docId));
    p.docs = op === "project.link" ? rest.concat([{ kind, docId, nr: tkClip(b.nr, 40), at: now }]).slice(-100) : rest;
    p.updated = now;
    return { data: writeAuftraege(A), id: p.id };
  }
  if (op === "project.delete") {
    const id = String(b.id || ""); if (A.tasks.some(t => t.projectId === id)) throw new Error("Der Auftrag hat noch Aufgaben – bitte zuerst abschließen statt löschen");
    A.projects = A.projects.filter(p => p.id !== id); return { data: writeAuftraege(A) };
  }
  throw new Error("Unbekannte Aktion");
}
function writeTodos(arr) { try { fs.writeFileSync(TODOS_FILE, JSON.stringify(Array.isArray(arr) ? arr : [])); return true; } catch (e) { return false; } }
const EVENTS_FILE = path.join(DATA_DIR, "events.json");
// 3-Wege-Merge (per id): Server-Stand S, Basis B (was der Client zuletzt vom Server kannte), Client-Stand C.
// Verhindert, dass ein Gerät Änderungen eines anderen Geräts überschreibt.
function merge3(S, B, C) {
  S = Array.isArray(S) ? S : []; C = Array.isArray(C) ? C : [];
  const byId = a => { const m = new Map(); a.forEach(x => { if (x && x.id != null) m.set(String(x.id), x); }); return m; };
  const sm = byId(S), cm = byId(C);
  if (!Array.isArray(B)) { const out = S.slice(); C.forEach(x => { if (x && x.id != null && !sm.has(String(x.id))) out.push(x); }); return out; }
  const bm = byId(B); const out = [];
  S.forEach(sv => {
    if (!sv || sv.id == null) { out.push(sv); return; }
    const id = String(sv.id), b = bm.get(id), c = cm.get(id);
    if (b && !c) return;                                                        // am Client gelöscht
    if (c && (!b || JSON.stringify(c) !== JSON.stringify(b))) { out.push(c); return; } // am Client geändert
    out.push(sv);                                                               // unverändert -> Server-Stand
  });
  C.forEach(c => { if (c && c.id != null && !sm.has(String(c.id)) && !bm.has(String(c.id))) out.push(c); }); // am Client neu
  return out;
}
function readEvents() { try { const a = JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8")); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function writeEvents(arr) { try { fs.writeFileSync(EVENTS_FILE, JSON.stringify(Array.isArray(arr) ? arr : [])); return true; } catch (e) { return false; } }

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const ORIGIN = "https://www.fs-creative.at";
const CANON_HOST = "www.fs-creative.at";

const ROUTE_META = {
  "/": ["Webdesign Montafon & Vorarlberg | FS Creative", "Webdesign aus dem Montafon: FS Creative baut schnelle Websites, Online-Shops & Buchungsplattformen für Betriebe in Vorarlberg & Tirol. Gratis Entwurf anfragen."],
  "/blitzdings": ["Blitzdings — Fotobox & 360°-Videobooth | FS Creative", "Blitzdings: Fotobox und 360°-Videobooth für Events im Montafon und ganz Vorarlberg. Jetzt Verfügbarkeit prüfen und buchen."],
  "/valuero": ["VALUERO — Tourismusplattform & Hosting im Montafon | FS Creative", "VALUERO ist die Tourismusplattform für das Hochmontafon — plus Hosting-Service für Ferienwohnungen: Website, Buchungsportal und Marketing."],
  "/kochdu": ["kochdu — Essen bestellen im Montafon | FS Creative", "kochdu ist die Bestell- und Lieferplattform für Restaurants im Montafon. Auch für Gastronomen: einfach anmelden und mitmachen."],
  "/kantineur": ["Kantineur — Kantinen-Kasse für Vereinsheime | FS Creative", "Kantineur: die digitale Strichliste für Vereinsheime, Feuerwehrhäuser und Firmenküchen in Österreich. SB-Kasse am Tablet, Abrechnung am Handy. 14 Tage frei testen."],
  "/referenzen": ["Referenzen — Websites & Plattformen | FS Creative", "Referenzen von FS Creative: Websites und Plattformen aus dem Montafon — Blitzdings, VALUERO, kochdu, La Taverna, Ortsfeuerwehr Gaschurn, Spenglerei Flöry u. v. m."],
  "/ueber-uns": ["Über uns — FS Creative aus dem Montafon", "Lerne FS Creative kennen: Kreativ- und Digitalagentur aus Gaschurn im Montafon, gegründet von Simon Felder."],
  "/kontakt": ["Kontakt & Gratis-Entwurf anfragen | FS Creative", "Projekt anfragen bei FS Creative aus Gaschurn: kurzes Formular ausfüllen, Antwort in 1–2 Werktagen und auf Wunsch ein kostenloser, unverbindlicher Entwurf."],
  "/datenschutz": ["Datenschutzerklärung — FS Creative", "Datenschutzerklärung von FS Creative: kein Tracking, keine Werbe-Cookies, keine Google Fonts. Google Maps wird nur nach ausdrücklicher Einwilligung geladen."],
  "/nutzungsbedingungen": ["Nutzungsbedingungen — FS Cockpit | FS Creative", "Nutzungsbedingungen für das FS Cockpit, das interne Verwaltungsprogramm von FS Creative, und seine Verbindungen zu Instagram, Facebook, TikTok & Co."],
  "/impressum": ["Impressum — FS Creative", "Impressum von FS Creative (Simon Leonhard Felder), Dorfstraße 3/1, 6793 Gaschurn. Offenlegung gemäß § 5 ECG und § 25 Mediengesetz."],
};
// Bei Druckshop live (gleicher Schalter wie printLiveBlocks) nennt die Startseite auch den Druckshop; Kopie im Seiten-Script von index.html (ROUTE_META['/'])
const ROUTE_META_PRINT = {
  "/": ["Webdesign Montafon & Vorarlberg · Druckshop | FS Creative", "Webdesign aus dem Montafon: Websites, Online-Shops & Buchungsplattformen für Vorarlberg & Tirol – plus Drucksachen direkt online bestellen. Gratis Entwurf anfragen."],
};

const NOINDEX_ROUTES = { "/empfehlungen": true };

// Öffentlich ausgeliefert werden nur Website-Dateien — nie Server-Code, Admin-Vorlage oder Projektdateien.
const PUBLIC_EXT = { ".html": 1, ".css": 1, ".png": 1, ".jpg": 1, ".jpeg": 1, ".webp": 1, ".gif": 1, ".svg": 1, ".ico": 1, ".pdf": 1, ".woff2": 1, ".woff": 1, ".txt": 1, ".xml": 1, ".webmanifest": 1 };
const PRIVATE_FILES = { "server.js": 1, "admin-dashboard.html": 1, "admin-cockpit.html": 1, "package.json": 1, "package-lock.json": 1 };
// .js bleibt grundsätzlich privat (Server-Code); einzeln freigegeben nur Skripte für Besucher: Cookie-Banner (FS Consent)
const PUBLIC_JS = { "fs-consent.js": 1 };
function isPublicFile(filePath) {
  const rel = path.relative(ROOT, filePath);
  const top = rel.split(path.sep)[0];
  if (!rel || rel.split(path.sep).some(s => s.charAt(0) === ".") || top === "admin-cockpit" || top === "node_modules" || top === "test") return false;   // Bibliotheken und Tests nie öffentlich
  if (PRIVATE_FILES[rel.normalize("NFC")]) return false;
  if (PUBLIC_JS[rel.normalize("NFC")]) return true;
  return !!PUBLIC_EXT[path.extname(rel).toLowerCase()];
}

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function setAttrValue(html, re, value) {
  return html.replace(re, function (m, p1, p2) { return p1 + value + p2; });
}

// Druckshop-Startschalter (PRINT_SHOP_LIVE=1 oder Schalter im Cockpit)
function printOn(known) {
  let on = known === true || process.env.PRINT_SHOP_LIVE === "1"; try { if (!on && PRINT && PRINT.live) on = PRINT.live(); } catch (e) {}   // auch Schalter im Cockpit
  return on;
}
// Markierte Blöcke: <!--PRINT_LIVE-->…<!--/PRINT_LIVE--> nur bei Shop live ausliefern, <!--PRINT_OFF-->…<!--/PRINT_OFF--> (Ersatz) nur bei Shop offline
function printLiveBlocks(html, known) {
  const on = printOn(known);
  return String(html).replace(/<!--PRINT_LIVE-->([\s\S]*?)<!--\/PRINT_LIVE-->/g, (m, inner) => on ? inner : "")
    .replace(/<!--PRINT_OFF-->([\s\S]*?)<!--\/PRINT_OFF-->/g, (m, inner) => on ? "" : inner)
    .replace(/<!--GTAG_ON-->([\s\S]*?)<!--\/GTAG_ON-->/g, (m, inner) => { let g = false; try { g = on && !!PRINT && PRINT.gtagOn(); } catch (e) {} return g ? inner : ""; })   // Google-Tag im Druckshop (Einstellung im Cockpit)
    .replace(/<!--GTAG_OFF-->([\s\S]*?)<!--\/GTAG_OFF-->/g, (m, inner) => { let g = false; try { g = on && !!PRINT && PRINT.gtagOn(); } catch (e) {} return g ? "" : inner; })
    .replace(/<!--PRINT_XMAS-->([\s\S]*?)<!--\/PRINT_XMAS-->/g, (m, inner) => { let x = false; try { x = on && !!PRINT && PRINT.xmasOn(); } catch (e) {} return x ? inner : ""; });   // Weihnachtsabteilung (nur in der Saison)
}
// Genau eine H1 je Seite (SEO): die Startseite enthält alle Unterseiten als Abschnitte – H1 nur im Abschnitt der aufgerufenen Route,
// in den anderen als <h2 data-h1> (gleiches Aussehen per CSS in index.html)
function oneH1(html, route) {
  const own = html.indexOf('data-route="' + route + '"') > -1 ? route : "/";
  return html.replace(/(<section class="page[^"]*" data-route="([^"]*)"[\s\S]*?<\/section>)/g, (m, sec, r) => r === own ? sec : sec.replace(/<h1(\s|>)/g, "<h2 data-h1$1").replace(/<\/h1>/g, "</h2>"));
}
function renderIndex(baseHtml, route, live) {
  const on = printOn(live);
  const meta = (on && ROUTE_META_PRINT[route]) || ROUTE_META[route];
  const noindex = !!NOINDEX_ROUTES[route];
  const known = !!meta || noindex;
  const url = ORIGIN + (route === "/" ? "/" : route);
  let html = printLiveBlocks(baseHtml, on);
  if (meta) {
    const title = esc(meta[0]);
    const desc = esc(meta[1]);
    html = html.replace(/<title>[\s\S]*?<\/title>/, "<title>" + title + "</title>");
    html = setAttrValue(html, /(<meta name="description" content=")[^"]*(")/, desc);
    html = setAttrValue(html, /(<meta property="og:title" content=")[^"]*(")/, title);
    html = setAttrValue(html, /(<meta property="og:description" content=")[^"]*(")/, desc);
    html = setAttrValue(html, /(<meta name="twitter:title" content=")[^"]*(")/, title);
    html = setAttrValue(html, /(<meta name="twitter:description" content=")[^"]*(")/, desc);
  }
  if (known) {
    html = setAttrValue(html, /(<link rel="canonical" href=")[^"]*(")/, url);
    html = setAttrValue(html, /(<meta property="og:url" content=")[^"]*(")/, url);
  }
  if (!meta) {
    html = setAttrValue(html, /(<meta name="robots" content=")[^"]*(")/, "noindex, follow");
  }
  html = oneH1(html, route);
  return { html: html, status: known ? 200 : 404 };
}

const zlib = require("zlib");
// Komprimiert ausliefern (Speed 13.11.2026): Brotli wenn möglich (≈15–20 % kleiner als gzip), sonst gzip. Ergebnis wird je Inhalt gemerkt
// (vorher wurde z. B. app.js bei jedem Aufruf neu gepackt); ETag + 304, damit „no-cache“-Dateien beim erneuten Prüfen nicht neu geladen werden.
// Gemerkt/ETag nur für ausdrücklich zwischenspeicherbare Antworten (public/no-cache/max-age, nicht no-store/private – API-Antworten sind meist einmalig).
const GZC = new Map();
function sendGz(req, res, status, body, type, headers) {
  const ae = String(req.headers["accept-encoding"] || "");
  const buf = body == null ? null : Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  if (!buf || buf.length <= 1024) return send(res, status, body, type, headers);
  const h = Object.assign({ "Content-Type": type || "text/plain; charset=utf-8", "Vary": "Accept-Encoding" }, headers || {});
  const cc = String(h["Cache-Control"] || ""), cacheable = status === 200 && /public|no-cache|max-age/i.test(cc) && !/no-store|private/i.test(cc);
  let tag = "";
  if (cacheable) {
    tag = '"' + crypto.createHash("sha1").update(buf).digest("base64").replace(/[^\w]/g, "").slice(0, 22) + '"';
    if (!h.ETag) h.ETag = tag;
    if (String(req.headers["if-none-match"] || "").split(/\s*,\s*/).some(t => t.replace(/^W\//, "") === h.ETag)) { res.writeHead(304, { ETag: h.ETag, "Cache-Control": h["Cache-Control"] || "no-cache", Vary: "Accept-Encoding" }); return res.end(); }
  }
  const enc = /\bbr\b/.test(ae) ? "br" : /\bgzip\b/.test(ae) ? "gzip" : "";
  if (!enc) return send(res, status, buf, h["Content-Type"], h);
  const key = cacheable && buf.length < 4e6 ? enc + tag + buf.length : ""; let z = key && GZC.get(key);
  if (!z) {
    z = enc === "br" ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: key ? 9 : 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }) : zlib.gzipSync(buf, { level: 6 });
    if (key) { GZC.set(key, z); if (GZC.size > 300) GZC.delete(GZC.keys().next().value); }
  }
  h["Content-Encoding"] = enc; res.writeHead(status, h); return res.end(z);
}
// ---- ZIP (ohne Abhängigkeiten, "stored" – Anhänge sind meist schon komprimiert) ----
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
function crc32(buf) { if (typeof zlib.crc32 === "function") return zlib.crc32(buf) >>> 0; let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files) {
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], central = []; let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8"); const data = f.data; const crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(0, 8);
    lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, name, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10);
    ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat(parts.concat(central, [end]));
}
// Dateien (Belege, Anhänge) nur als PDF/Bild direkt im Browser anzeigen – XML, SVG, HTML u. a. könnten Skripte mit Cockpit-Rechten ausführen:
// solche Dateien immer als Download und zusätzlich in einer Sandbox (Sicherheitsprüfung 19.10.2026)
const INLINE_OK = /^(application\/pdf|image\/(png|jpe?g|gif|webp|bmp|heic)|text\/plain|audio\/|video\/)/i;
function send(res, status, body, type, headers) {
  headers = Object.assign({ "Content-Type": type || "text/plain; charset=utf-8" }, headers || {});
  const cd = headers["Content-Disposition"];
  if (cd && /^\s*inline/i.test(cd) && !INLINE_OK.test(String(headers["Content-Type"]))) { headers["Content-Disposition"] = cd.replace(/^\s*inline/i, "attachment"); headers["Content-Security-Policy"] = "sandbox; default-src 'none'"; }
  res.writeHead(status, headers);
  res.end(body);
}
const COMPRESSIBLE = { ".html": 1, ".css": 1, ".js": 1, ".json": 1, ".svg": 1, ".xml": 1, ".txt": 1, ".webmanifest": 1 };
function serveFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  fs.readFile(filePath, (e, data) => {
    if (e) return send(res, 500, "Server error");
    // HTML immer frisch prüfen; Bilder, Fonts und CSS dürfen im Browser zwischengespeichert werden.
    const cache = ext === ".html" ? "no-cache" : (ext === ".css" ? "public, max-age=86400" : (COMPRESSIBLE[ext] ? "public, max-age=3600" : "public, max-age=604800"));
    if (COMPRESSIBLE[ext]) return sendGz(req, res, 200, data, TYPES[ext], { "Cache-Control": cache });
    send(res, 200, data, TYPES[ext] || "application/octet-stream", { "Cache-Control": cache });
  });
}

// ===========================================================================
// ADMIN-BEREICH  /admin
// ===========================================================================
const ADMIN_PW = process.env.ADMIN_PASSWORD || "";
const ADMIN_SECRET = process.env.ADMIN_AUTH_SECRET || "bitte-ADMIN_AUTH_SECRET-setzen";
if (!process.env.ADMIN_AUTH_SECRET && process.env.RAILWAY_ENVIRONMENT) console.error("SICHERHEIT: ADMIN_AUTH_SECRET fehlt – Cockpit-Cookies und Shop-Signaturen wären fälschbar. Bitte in Railway setzen.");
const KANTINEUR = { url: process.env.KANTINEUR_STATS_URL || "https://kantineur.at/api/stats", token: process.env.KANTINEUR_STATS_TOKEN || "" };
// Betreiber-Schnittstelle des Kantineurs (Kantinen bearbeiten/öffnen): eigener Schlüssel, Adresse aus der Statistik-Adresse
const KANTINEUR_ADMIN = { base: (process.env.KANTINEUR_ADMIN_URL || (() => { try { return new URL(KANTINEUR.url).origin; } catch (e) { return "https://www.kantineur.at"; } })()).replace(/\/+$/, ""), token: process.env.KANTINEUR_ADMIN_TOKEN || "" };
const MAIL = { url: process.env.MAIL_API_URL || "", token: process.env.MAIL_API_TOKEN || "" };
const BLITZ = { url: process.env.BLITZDINGS_STATS_URL || "https://blitzdings.co.at/api/stats", token: process.env.BLITZDINGS_STATS_TOKEN || "" };
const KOCHDU = { url: process.env.KOCHDU_STATS_URL || "https://kochdu.at/api/stats", token: process.env.KOCHDU_STATS_TOKEN || "" };
// kochdu-Admin im Cockpit (Simon 14.12.2026): Der Server holt mit KOCHDU_ADMIN_TOKEN eine kurzlebige Global-Admin-Sitzung
// (kochdu /api/cockpit/session) und leitet /admin/api/kochdu/<pfad> an kochdu /api/<pfad> weiter. Sitzung bleibt auf dem Server.
const KOCHDU_ADMIN = { base: (process.env.KOCHDU_ADMIN_URL || (() => { try { return new URL(KOCHDU.url).origin; } catch (e) { return "https://kochdu.at"; } })()).replace(/\/+$/, ""), token: process.env.KOCHDU_ADMIN_TOKEN || "" };
let KD_SESS = null;
async function kochduSession(force) {
  if (!force && KD_SESS && KD_SESS.exp - Date.now() > 10 * 60e3) return KD_SESS.token;
  const r = await fetch(KOCHDU_ADMIN.base + "/api/cockpit/session", { method: "POST", headers: { "Authorization": "Bearer " + KOCHDU_ADMIN.token, "X-Betreiber": "FS-Cockpit" }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.token) { KD_SESS = null; throw Object.assign(new Error(j.error || ("kochdu-Anmeldung fehlgeschlagen (" + r.status + ")")), { status: r.status === 401 ? 502 : (r.status || 502) }); }
  KD_SESS = { token: j.token, exp: Date.parse(j.expiresAt) || (Date.now() + 3600e3), user: j.user || null };
  return KD_SESS.token;
}
// kochdu-Kontakte vervollständigen (Simon 21.12.2026: „Pizzeria da Pietro … keine Mail beim Kontakt“): Die Monatsabrechnung legt den Kunden nur mit
// Namen an. Hier werden fehlende E-Mail (Rechnungs-Mail, sonst Bestell-Mail), Telefon, Adresse und UID aus kochdu ergänzt – nur was im Kontakt leer ist,
// nichts wird überschrieben. Zuordnung über exakt gleichen Namen. Läuft nach jeder kochdu-Rechnung und über POST /admin/api/kochdu-contacts.
let KD_CT_BUSY = null, KD_CT_T = null;
function kochduContactSyncSoon() { if (!KOCHDU_ADMIN.token) return; clearTimeout(KD_CT_T); KD_CT_T = setTimeout(() => { kochduContactSync(false).then(r => { if (r && r.changed && r.changed.length) console.log("kochdu-Kontakte ergänzt:", r.changed.map(x => x.name).join(", ")); }).catch(e => console.log("kochdu-Kontakte:", e && e.message)); }, 20000); if (KD_CT_T.unref) KD_CT_T.unref(); }
async function kochduContactSync(dry) {
  if (!KOCHDU_ADMIN.token) return { ok: false, error: "kochdu_not_configured" };
  if (KD_CT_BUSY) return KD_CT_BUSY;
  KD_CT_BUSY = (async () => {
    const get = async sub => { const call = async force => fetch(KOCHDU_ADMIN.base + "/api/" + sub, { headers: { "Cookie": "session=" + await kochduSession(force), "X-Betreiber": "FS-Cockpit", "Accept": "application/json" }, signal: AbortSignal.timeout(20000) });
      let r = await call(false); if (r.status === 401) r = await call(true); const j = await r.json().catch(() => null); return Array.isArray(j) ? j : []; };
    const lists = await Promise.all([get("restaurants?all=true"), get("restaurants?type=shop&all=true").catch(() => [])]), by = {};
    lists[0].concat(lists[1]).forEach(r => { const k = String(r && r.name || "").trim().toLowerCase(); if (k && !by[k]) by[k] = r; });
    const cj = await SEV_OPS.contacts(true), changed = [];
    for (const c of (cj && cj.contacts) || []) {
      const r = by[String(c.name || "").trim().toLowerCase()]; if (!r || c.person) continue;
      const mail = [r.billingEmail, r.orderEmail].map(x => String(x || "").trim()).filter(x => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x))[0] || "", phone = String(r.phone || r.orderPhone || "").trim();
      const am = /^(.*?),\s*(\d{4,5})\s+(.+)$/.exec(String(r.address || "").trim()), addr = am ? { street: am[1].trim(), zip: am[2], city: am[3].trim() } : { street: String(r.address || "").trim(), zip: String(r.postalCode || "").trim(), city: String(r.city || "").trim() };
      const uid = String(r.uid || "").replace(/[\s.\-]/g, "").toUpperCase(), add = {};
      if (mail && !(c.email && c.email.value)) add.email = mail;
      if (phone && !(c.phone && c.phone.value)) add.phone = phone;
      if (!c.address && (addr.street || addr.zip || addr.city)) add.address = addr;
      if (!c.vat && /^[A-Z]{2}[A-Z0-9]{2,13}$/.test(uid)) add.vat = uid;
      if (!Object.keys(add).length) continue;
      changed.push({ id: c.id, name: c.name, add });
      if (dry) continue;
      const pl = { confirm: true, id: c.id, person: false, name: c.name, cat: c.cat || "3", note: c.note || "", vat: add.vat || c.vat || "", nr: c.nr || "" };
      if (c.timeToPay) pl.timeToPay = c.timeToPay;
      if (add.address) pl.address = add.address;
      if (add.email) { pl.email = add.email; pl.emailCur = null; }
      if (add.phone) { pl.phone = add.phone; pl.phoneCur = null; }
      await SEV_OPS.contactSave(pl);
    }
    return { ok: true, dry: !!dry, changed };
  })();
  try { return await KD_CT_BUSY; } finally { KD_CT_BUSY = null; }
}
// Nur diese kochdu-Schnittstellen sind übers Cockpit erreichbar (alles, was der kochdu-Admin selbst benutzt)
const KD_ALLOW = /^(admin\/[a-z0-9\/_\-\[\]]+|restaurants?(\/[a-z0-9\-_]+)*|auth\/me|newsletter(\/[a-z0-9\-]+)*|game(\/[a-z0-9\-]+)*|kitchen\/[a-z0-9\/\-]+|payment-methods|feedback(\/[a-z0-9\-]+)*|app-feedback|discount-code|active-discount|restaurant-wish|anfrage|geocode|reverse-geocode|places(\/[a-z0-9\-]+)*|stock(\/[a-z0-9\-]+)*|orders(\/[a-z0-9\-]+)*|order-status|popular|search-dishes|push\/[a-z0-9\-]+|drucker-app|version|wimo(\/[a-z0-9\-]+)*|mollie\/refund-status|call)$/i;
// VALUERO: Gebühren pro Objekt (Antonhaus über valuero-stats, Alpinappart über /api/fees).
const ANTONHAUS = { url: process.env.ANTONHAUS_STATS_URL || "https://antonhaus.at/api/valuero-stats", token: process.env.ANTONHAUS_STATS_TOKEN || "" };
let ANTONHAUS_MOVED = false;   // antonhaus.at/api/valuero-stats meldet 410 „umgezogen“ → nur noch die Partner-Plattform
const ALPINAPPART = { url: process.env.ALPINAPPART_FEES_URL || "https://www.alpinappart.at/api/fees", key: process.env.ALPINAPPART_FEES_KEY || "" };
// VALUERO Partner (Plattform): alle Häuser auf einmal, gleiches Format wie Antonhaus (provisionCents + months)
const VALUERO_PARTNER = { url: process.env.VALUERO_PARTNER_STATS_URL || "https://partner.valuero.at/api/stats/valuero", token: process.env.VALUERO_PARTNER_STATS_TOKEN || "" };
// Plattform-Slug → bisheriger Schlüssel im Cockpit (damit Rechnungen/Abrechnungen je Objekt weiter zusammenpassen)
const VALUERO_KEYS = { "alpinappart-wachter": "alpinappart", "antonhaus": "antonhaus" };
const AH_CUTOFF = "2026-09-30";
const VA_MONTHLY_FROM = "2027-01-01";   // VALUERO: ab hier monatlich am 1. für den Vormonat (vorher quartalsweise)   // Antonhaus: bis hierher nach Buchungseingang verrechnet (Startwert + RE-1272), danach nach Anreise
// Cloudflare: Zonen (= aktive Websites) + Insights
const CF = { token: process.env.CF_API_TOKEN || "" };

function hmac(v) { return crypto.createHmac("sha256", ADMIN_SECRET).update(v).digest("hex"); }
function sign(v) { return v + "." + hmac(v); }
// Cockpit-Sitzung: „s1.<Ausstellzeit>“ signiert, gilt 30 Tage ab der letzten Nutzung (wird bei Nutzung täglich erneuert).
// Alte Cookies ohne Zeitstempel („ok“) gelten nur noch bis ADMIN_LEGACY_UNTIL und werden bei der nächsten Nutzung umgestellt.
// Überall abmelden: ADMIN_AUTH_SECRET in Railway ändern.
const SESSION_MS = 30 * 86400000, ADMIN_LEGACY_UNTIL = Date.parse("2026-11-20T00:00:00Z");
// Sitzungs-Generation (Sicherheitsprüfung 07.11.2026): „Überall abmelden“ zählt sie hoch – alle älteren Cookies sind dann ungültig.
const SESS_FILE = path.join(DATA_DIR, "admin-session.json");
let SESS_GEN = (() => { try { return +JSON.parse(fs.readFileSync(SESS_FILE, "utf8")).gen || 0; } catch (e) { return 0; } })();
function sessBump() { SESS_GEN++; try { fs.writeFileSync(SESS_FILE, JSON.stringify({ gen: SESS_GEN, at: new Date().toISOString() })); } catch (e) {} }
function sessionAge(tok) {   // Alter der Sitzung in ms, -1 = ungültig
  if (!tok) return -1;
  const i = tok.lastIndexOf("."); if (i < 0) return -1;
  const v = tok.slice(0, i), sig = tok.slice(i + 1), exp = hmac(v);
  if (sig.length !== exp.length) return -1;
  try { if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return -1; } catch (e) { return -1; }
  if (v === "ok") return SESS_GEN === 0 && Date.now() < ADMIN_LEGACY_UNTIL ? SESSION_MS - 1 : -1;
  const m = /^(?:s1\.(\d{10,14})|s2\.(\d{10,14})\.(\d{1,6}))$/.exec(v); if (!m) return -1;
  if ((m[1] ? 0 : +m[3]) !== SESS_GEN) return -1;   // s1-Cookies (vor der Generation) gelten als Generation 0
  const ts = m[1] || m[2];
  const age = Date.now() - Number(ts);
  return age > -60000 && age < SESSION_MS ? Math.max(0, age) : -1;
}
const verify = tok => sessionAge(tok) >= 0;
const sessionCookie = () => "fsadmin=" + encodeURIComponent(sign("s2." + Date.now() + "." + SESS_GEN)) + "; HttpOnly; Path=/; Max-Age=" + SESSION_MS / 1000 + "; SameSite=Lax; Secure";
function parseCookies(req) {
  const out = {}; const c = req.headers.cookie || "";
  c.split(";").forEach(p => { const i = p.indexOf("="); if (i > 0) { const k = p.slice(0, i).trim(), v = p.slice(i + 1).trim(); try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; } } });   // ungültige Kodierung (z. B. „%“) nie zum Absturz führen lassen
  return out;
}
function adminAuthed(req) { return verify(parseCookies(req)["fsadmin"] || ""); }
// Passkey als zweiter Faktor (passkey.js): nach richtigem Passwort gibt es nur ein 5-Minuten-Vorstufen-Cookie, die Sitzung erst nach Face ID / Touch ID
const PASSKEY = require("./passkey.js")({ DATA_DIR });
const preCookie = () => "fspre=" + encodeURIComponent(sign("p1." + Date.now())) + "; HttpOnly; Path=/admin/login; Max-Age=300; SameSite=Strict; Secure";
function preOk(req) { const tok = parseCookies(req)["fspre"] || "", i = tok.lastIndexOf("."); if (i < 0) return false; const v = tok.slice(0, i), sig = tok.slice(i + 1), exp = hmac(v);
  if (sig.length !== exp.length) return false; try { if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return false; } catch (e) { return false; }
  const m = /^p1\.(\d{13})$/.exec(v); return !!m && Date.now() - Number(m[1]) < 300000 && Date.now() - Number(m[1]) > -60000; }
// Anfrage stammt von der eigenen Seite (Sec-Fetch-Site / Origin); ohne beide Header (ältere Clients, Skripte) erlaubt – Cookie ist SameSite=Lax
function sameSiteReq(req) {
  const sfs = String(req.headers["sec-fetch-site"] || ""); if (sfs && sfs !== "same-origin" && sfs !== "none") return false;
  const o = req.headers.origin; if (!o) return true;
  try { return new URL(o).host.toLowerCase() === String(req.headers.host || "").toLowerCase(); } catch (e) { return false; }
}
// Cockpit-Anmeldung: Fehlversuche pro IP und insgesamt
const LOGIN_FAILS = hitCounter(5000, 3600000), LOGIN_ALL = hitCounter(10, 3600000), LOGIN_DELAY = 800;
let loginAlarmAt = 0;
function loginFailed(ip) {
  LOGIN_FAILS.hit(ip, 100, 900000); LOGIN_ALL.hit("all", 1000, 3600000);
  const total = LOGIN_ALL.count("all", 3600000);
  console.log("Cockpit-Anmeldung fehlgeschlagen (" + total + " in der letzten Stunde)");
  if (total >= 20 && Date.now() - loginAlarmAt > 3600000) {
    loginAlarmAt = Date.now();
    if (process.env.DATABASE_URL) PUSH.send("*", { title: "Sicherheit: Cockpit-Anmeldung", body: total + " fehlgeschlagene Anmeldeversuche in der letzten Stunde\nFalls du das nicht warst: Passwort ändern (ADMIN_PASSWORD in Railway).", url: "/admin", tag: "login-alarm" }).catch(() => {});
  }
}

// Kurzzeit-Cache: mehrere offene Tabs/Polls lösen nicht jeweils eigene Abrufe bei den Plattformen aus.
// Simon 16.11.2026: gute Antworten 5 min (vorher 25 s), Fehler weiter nur 25 s; nach Änderungen leert forgetStats() den Stand der Plattform.
const JSON_MEMO_OK = 5 * 60e3, JSON_MEMO_ERR = 25e3;
let JSON_FORCE_AT = 0;   // „Aktualisieren“ im Cockpit (force=1): Stände älter als 25 s neu holen (wie früher)
const JSON_MEMO = new Map();
// Nach Änderungen (Verrechnen, Bezahlt) die zwischengespeicherten Statistiken dieser Plattform verwerfen
function forgetStats(baseUrl) { for (const k of Array.from(JSON_MEMO.keys())) if (k.indexOf(baseUrl) === 0) JSON_MEMO.delete(k); if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.at = 0; }
// Token im Header statt in der URL (URLs landen in Zugriffsprotokollen – Sicherheitsprüfung 19.10.2026).
// Kennt ein Dienst den Header nicht (401/403), einmal mit ?token= nachfragen und das merken.
const TOKEN_IN_URL = new Set();
// Letztes Ergebnis je Statistik-Adresse (ohne Abfrage): getJSON liefert weiter null bei jedem Fehler, hier steht der Grund
// (Schlüssel abgelehnt, Zeitüberschreitung, nicht erreichbar …) – für „Verbindungen“ und platformStatus im Cockpit.
const JSON_STATUS = new Map();
const statsKey = url => String(url || "").split("?")[0];
function jsonStatus(url) { return JSON_STATUS.get(statsKey(url)) || null; }
// Letzter guter Stand je Plattform-Statistik (Simon 13.11.2026: kochdu fehlte in der Finanzübersicht nach einem Aussetzer) –
// antwortet die Plattform einmal nicht rechtzeitig, zeigt das Cockpit bis zu 6 h den letzten Stand (mit _staleAt) statt die Kachel wegzulassen
const STATS_GOOD = new Map();
function keepGood(key, d) {
  if (d) { STATS_GOOD.set(key, { at: Date.now(), d }); return d; }
  const h = STATS_GOOD.get(key); return h && Date.now() - h.at < 6 * 3600e3 ? Object.assign({}, h.d, { _staleAt: new Date(h.at).toISOString() }) : null;
}
async function getJSON(url, token) {
  const hit = JSON_MEMO.get(url);
  if (hit && Date.now() - hit.at < (hit.bad || hit.at < JSON_FORCE_AT ? JSON_MEMO_ERR : JSON_MEMO_OK)) return hit.p;
  const p = (async () => {
    // 7,5 s: endet sicher vor dem 8-s-Limit von cockpitBuild (sonst kam die späte Antwort erst beim nächsten Aufbau an)
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 7500);
    const host = (() => { try { return new URL(url).host; } catch (e) { return url; } })();
    const withQ = () => url + (url.indexOf("?") > -1 ? "&" : "?") + "token=" + encodeURIComponent(token);
    const note = o => { JSON_STATUS.set(statsKey(url), Object.assign({ at: Date.now(), ok: false, status: 0, auth: false, timeout: false, error: "" }, o)); if (JSON_STATUS.size > 100) JSON_STATUS.delete(JSON_STATUS.keys().next().value); };
    const lost = e => e && e.name === "AbortError" ? { timeout: true, error: "keine Antwort (Zeitüberschreitung)" } : { error: "nicht erreichbar" };
    try {
      let r = await fetch(token && TOKEN_IN_URL.has(host) ? withQ() : url, { headers: token ? { "x-api-token": token, "x-stats-token": token, authorization: "Bearer " + token } : {}, signal: ctrl.signal });
      if (token && (r.status === 401 || r.status === 403) && !TOKEN_IN_URL.has(host)) { TOKEN_IN_URL.add(host); console.log("Token per Header abgelehnt, nutze URL:", host); r = await fetch(withQ(), { signal: ctrl.signal }); }
      if (!r.ok) { const auth = r.status === 401 || r.status === 403; note({ status: r.status, auth, error: auth ? "Schlüssel abgelehnt (HTTP " + r.status + ")" : "Fehler HTTP " + r.status }); return null; }
      let j; try { j = await r.json(); } catch (e) { note(e && e.name === "AbortError" ? lost(e) : { status: r.status, error: "ungültige Antwort (kein JSON)" }); return null; }
      if (j && j.error) { const m = String(typeof j.error === "string" ? j.error : (j.error.message || "Fehler")), scrub = token ? m.split(token).join("…") : m;   // Antworttext nie mit dem Schlüssel weitergeben
        note({ status: r.status, auth: /unauthori|token|forbidden/i.test(m), error: "meldet: " + scrub.slice(0, 120) }); }
      else note({ ok: true, status: r.status });
      return j; }
    catch (e) { note(lost(e)); return null; } finally { clearTimeout(t); }
  })();
  const ent = { at: Date.now(), p, bad: false }; JSON_MEMO.set(url, ent);
  p.then(j => { if (!j || j.error) ent.bad = true; }, () => { ent.bad = true; });
  if (JSON_MEMO.size > 200) { const now = Date.now(); for (const [k, v] of JSON_MEMO) if (now - v.at > JSON_MEMO_OK) JSON_MEMO.delete(k); }
  return p;
}
function yearParam(year) { return year ? "&year=" + encodeURIComponent(year) : ""; }
// Fehlercode der App-Statistiken (Skikaiser/Hüttengaudi) – die Cockpit-Seiten kennen unauthorized / timeout / keine_antwort
function statsErrCode(url) { const st = jsonStatus(url); return st && st.auth ? "unauthorized" : st && st.timeout ? "timeout" : "keine_antwort"; }
async function kantineurStats(year) {
  if (!KANTINEUR.token) return null;
  const d = keepGood("kantineur:" + year, await getJSON(KANTINEUR.url + yearParam(year).replace(/^&/, "?"), KANTINEUR.token).then(x => x && !x.error ? x : null));
  if (!d) return null;
  return Object.assign({
    fetchedAt: d.fetchedAt,
    revenueGrossCents: (d.revenue && d.revenue.grossCents) || 0,
    revenueNetCents: (d.revenue && d.revenue.netCents) || 0,
    thisMonthGrossCents: (d.revenue && d.revenue.thisMonthGrossCents) || 0,
    mrrCents: d.mrrCents || 0,
    subscribers: d.subscribers || { active: 0, paying: 0, sponsored: 0, byPlan: {} },
    canteens: d.canteens || { total: 0, byStatus: {} },
    trial: d.trial || null,   // Testzeit („Demo-Modus“): running, endingSoon, expired, showcase (Vorführ-Kantinen, nicht mitgezählt)
  }, kantineurV2(d));
}
// Kantineur ab apiVersion 2 (CONTRACT-der-kantineur §1): Zahlungen mit Rechnungsbezug, Erstattungen, Abo-Warnungen.
// Ältere Kantineur-Versionen liefern das nicht → leeres Objekt, alles bleibt wie bisher.
function kantineurV2(d) {
  if (!d || !(+d.apiVersion >= 2)) return {};
  const rv = d.revenue || {}, c = v => Math.round(+v || 0), s = (v, n) => v == null ? null : String(v).slice(0, n || 80);
  const pays = (Array.isArray(d.payments) ? d.payments : []).slice(0, 1000).map(p => ({
    molliePaymentId: s(p.molliePaymentId, 40), paidAt: s(p.paidAt, 30), createdAt: s(p.createdAt, 30), canteenId: s(p.canteenId, 40), canteenName: s(p.canteenName, 120), plan: s(p.plan, 30),
    grossCents: c(p.grossCents), netCents: p.netCents == null ? null : c(p.netCents), taxCents: p.taxCents == null ? null : c(p.taxCents), periodStart: s(p.periodStart, 10), periodEnd: s(p.periodEnd, 10),
    invoiceId: s(p.invoiceId, 40), invoiceNumber: s(p.invoiceNumber, 40), invoiceSentAt: s(p.invoiceSentAt, 30), invoiceState: s(p.invoiceState, 20), invoiceError: s(p.invoiceError, 300),
    refundedCents: c(p.refundedCents), chargedBackCents: c(p.chargedBackCents) }));
  const list = (a, f) => (Array.isArray(a) ? a : []).slice(0, 100).map(f);
  const at = d.attention || {};
  return { apiVersion: +d.apiVersion, refundedCents: c(rv.refundedCents), chargedBackCents: c(rv.chargedBackCents), invoicedGrossCents: c(rv.invoicedGrossCents),
    invoices: d.invoices && typeof d.invoices === "object" ? d.invoices : null, payments: pays, paymentsTruncated: !!d.paymentsTruncated,
    attention: { pastDue: list(at.pastDue, x => ({ id: s(x.id, 40), name: s(x.name, 120), paidUntil: s(x.paidUntil, 30) })), activeWithoutMollie: list(at.activeWithoutMollie, x => ({ id: s(x.id, 40), name: s(x.name, 120), paidUntil: s(x.paidUntil, 30), priceCents: c(x.priceCents) })),
      subscriptionErrors: list(at.subscriptionErrors, x => ({ id: s(x.id, 40), name: s(x.name, 120), error: s(x.error, 300) })), planChanges: list(at.planChanges, x => ({ id: s(x.id, 40), name: s(x.name, 120), plan: s(x.plan, 30), nextPlan: s(x.nextPlan, 30) })) } };
}
// Mail-Snapshot mit ETag: unverändert -> 304 (fast kein Traffic). Max. alle 20 s ein Abruf.
// err/errAt/okAt: Fehler des letzten Abrufs (sonst lieferte ein toter Mail-Dienst unbemerkt den alten Stand) → mailFlags() fürs Cockpit
let MAIL_SNAP = { at: 0, etag: "", data: null, p: null, err: "", errAt: 0, okAt: 0 };
let ON_NEW_MAIL = null;   // Mail-Regeln sofort bei neuen Mails (gesetzt unten)
async function mailSnapshot() {
  if (!MAIL.url || !MAIL.token) return null;
  if (MAIL_SNAP.data && Date.now() - MAIL_SNAP.at < 10000) return MAIL_SNAP.data;   // kurz puffern (10 s, Simon 16.11.2026 – vorher 2 s); „fresh=1“ und Mail-Aktionen setzen at = 0
  if (MAIL_SNAP.p) return MAIL_SNAP.p;
  const bad = msg => { if (!MAIL_SNAP.err) MAIL_SNAP.errAt = Date.now(); MAIL_SNAP.err = msg; try { if (typeof CONN !== "undefined" && CONN.suspect) CONN.suspect("mail"); } catch (e) {} return MAIL_SNAP.data; };
  const good = () => { MAIL_SNAP.err = ""; MAIL_SNAP.errAt = 0; MAIL_SNAP.okAt = Date.now(); };
  MAIL_SNAP.p = (async () => {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 12000);
    try {
      const headers = Object.assign({ "x-api-token": MAIL.token }, MAIL_SNAP.etag && MAIL_SNAP.data ? { "If-None-Match": MAIL_SNAP.etag } : {});
      const r = await fetch(MAIL.url, { headers, signal: ctrl.signal });
      if (r.status === 304 && MAIL_SNAP.data) { MAIL_SNAP.at = Date.now(); good(); return MAIL_SNAP.data; }
      if (!r.ok) return bad(r.status === 401 || r.status === 403 ? "Der Mail-Dienst lehnt den Zugang ab (HTTP " + r.status + ")" : "Der Mail-Dienst meldet einen Fehler (HTTP " + r.status + ")");
      const d = await r.json(); if (!d || d.error || d.warming) return bad(d && d.warming ? "Der Mail-Dienst startet gerade" : "Der Mail-Dienst meldet: " + String((d && (typeof d.error === "string" ? d.error : d.error && d.error.message)) || "keine Daten").slice(0, 120));
      MAIL_SNAP.data = d; MAIL_SNAP.etag = r.headers.get("etag") || d.etag || ""; MAIL_SNAP.at = Date.now(); good();
      if (ON_NEW_MAIL) ON_NEW_MAIL(d);   // synchron anstoßen: Regeln markieren Treffer, bevor wartende Abrufe den neuen Stand ausliefern
      return d;
    } catch (e) { return bad(e && e.name === "AbortError" ? "Der Mail-Dienst antwortet nicht (Zeitüberschreitung)" : "Der Mail-Dienst ist nicht erreichbar"); } finally { clearTimeout(t); MAIL_SNAP.p = null; }
  })();
  return MAIL_SNAP.p;
}
// Für Postfach/Heute: stale = alter Stand wird gezeigt (Fehler seit > 90 s, ein einzelner Aussetzer zählt nicht), error = Grund auf Deutsch
function mailFlags() {
  if (!MAIL.url || !MAIL.token || !MAIL_SNAP.err) return { stale: false, error: "" };
  const hm = t => new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit" }).format(new Date(t));
  if (!MAIL_SNAP.data) return { stale: false, error: MAIL_SNAP.err };
  if (Date.now() - MAIL_SNAP.errAt < 90e3) return { stale: false, error: "" };
  return { stale: true, error: MAIL_SNAP.err + (MAIL_SNAP.okAt ? " – angezeigt wird der Stand von " + hm(MAIL_SNAP.okAt) + " Uhr" : "") };
}
// Mail-Regeln (Outlook-artig): laufen sofort, wenn der Mailserver einen neuen Stand liefert (ON_NEW_MAIL in mailSnapshot).
// Der eigene 2-Minuten-Takt entfällt (Simon 16.11.2026): der Push-Takt (mailTick, jede Minute) holt den Stand ohnehin, jede Änderung löst ON_NEW_MAIL aus.
const MAIL_RULES = require("./mail-rules.js")({
  getMeta: k => process.env.DATABASE_URL ? FIN.init().then(() => FIN.getMeta(k)) : Promise.resolve(null),
  setMeta: (k, v) => process.env.DATABASE_URL ? FIN.init().then(() => FIN.setMeta(k, v)) : Promise.resolve(),
  snapshot: () => { MAIL_SNAP.at = 0; return mailSnapshot(); },
  action: async (op, items, target) => {
    if (!items || !items.length) return;
    const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/action"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: MAIL.token, op, items, target }), signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error("Mailserver " + r.status);
    MAIL_SNAP.at = 0; if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale();
  },
});
// ohne Datenbank kein Push-Takt (und keine gespeicherten Regeln) – dann wie bisher alle 2 Minuten selbst nachsehen
setInterval(() => { if (MAIL.url && MAIL.token && !process.env.DATABASE_URL) MAIL_RULES.tick(); }, 2 * 60 * 1000);
ON_NEW_MAIL = d => MAIL_RULES.tick(d).catch(() => {});
// Stand ohne Mails, die eine Regel gerade wegräumt (Postfach im Cockpit, Push) – sonst blitzen sie kurz im Posteingang auf
const mailVisible = m => { if (!m || !Array.isArray(m.messages) || !m.messages.some(x => MAIL_RULES.hidden(x.id))) return m; return Object.assign({}, m, { messages: m.messages.filter(x => !MAIL_RULES.hidden(x.id)) }); };
// Morgens (ab 7:30 Wiener Zeit, einmal pro Tag) Push an alle Geräte: was heute fällig bzw. überfällig ist (Aufträge + To-Dos)
const DIGEST_FILE = path.join(DATA_DIR, "digest.json");
let DIGEST_DAY = "";
// Vorsteuer-Erstattung Ausland (Simon 02.12.2026, Frankreich): Mitteilung am 10. nach Quartalsende (Quartal ≥ 400 € offen) und im September vor der Frist 30.09.
// (1., 15., 25. September) für noch nicht beantragte ausländische USt des Vorjahres. Daten wie im Cockpit: Klasse „fx“ je Quartal, Status in steuer.json (vst).
async function vstPush(day) {
  const m = +day.slice(5, 7), d = +day.slice(8, 10), y = +day.slice(0, 4);
  const qEnd = d === 10 && [1, 4, 7, 10].includes(m), sep = m === 9 && [1, 15, 25].includes(d);
  if (!qEnd && !sep) return;
  const raw = await steuerRaw(false), st = readSteuer(), open = [];
  for (let yy = 2026; yy <= y; yy++) for (let q = 1; q <= 4; q++) {
    const from = yy + "-" + String(q * 3 - 2).padStart(2, "0") + "-01", to = yy + "-" + String(q * 3).padStart(2, "0") + "-" + (q === 1 || q === 4 ? "31" : "30");
    if (to < "2026-10-01" || to >= day) continue;
    const r = STEUER_CALC.computeUva(raw, st, { key: yy + "-Q" + q, from, to }), by = {};
    ((r.other && r.other.fx) || []).forEach(x => { const cc = /print\.?com/i.test(String(x.doc.supplier || "")) ? "FR" : String(x.doc.supplierCountry || "").toUpperCase() || "??"; by[cc] = (by[cc] || 0) + (x.tax || 0); });
    Object.keys(by).forEach(cc => { const k = cc + "-" + yy + "-Q" + q, e = (st.vst || {})[k] || {}; if (!e.filed && !e.paid && by[cc] > 0.004) open.push({ k, cc, y: yy, q, tax: Math.round(by[cc] * 100) / 100 }); });
  }
  const eurDe = n => n.toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  if (qEnd) { const pq = m === 1 ? 4 : (m - 1) / 3, py = m === 1 ? y - 1 : y, hit = open.filter(o => o.y === py && o.q === pq && o.tax >= 400);
    if (hit.length) await PUSH.send("*", { title: "Vorsteuer-Erstattung: Antrag möglich", body: hit.map(o => o.cc + " Q" + o.q + " " + o.y + ": " + eurDe(o.tax)).join(" · ") + " – Quartalsantrag in FinanzOnline (Liste im Cockpit unter Finanzamt)", url: "/admin#finanzamt", tag: "vst-" + day }); }
  if (sep) { const hit = open.filter(o => o.y === y - 1), sum = hit.reduce((a, o) => a + o.tax, 0);
    if (hit.length && sum >= 50) await PUSH.send("*", { title: "Frist 30.09.: Vorsteuer-Erstattung " + (y - 1), body: "Noch nicht beantragt: " + eurDe(Math.round(sum * 100) / 100) + " (" + hit.map(o => o.cc + " Q" + o.q).join(", ") + ") – FinanzOnline → Vorsteuererstattung", url: "/admin#finanzamt", tag: "vst-" + day }); }
}
function dailyDigest() {
  if (!process.env.DATABASE_URL) return;
  const hm = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()), day = viennaToday();
  if (hm < "07:30") return;
  if (DIGEST_DAY === day) return;   // im Speicher (Simon 16.11.2026 – vorher alle 5 min die Datei gelesen)
  let last = ""; try { last = JSON.parse(fs.readFileSync(DIGEST_FILE, "utf8")).day || ""; } catch (e) {}
  if (last === day) { DIGEST_DAY = day; return; }
  try { fs.writeFileSync(DIGEST_FILE, JSON.stringify({ day })); DIGEST_DAY = day; } catch (e) { return; }
  vstPush(day).catch(e => console.error("Push-Vorsteuererstattung:", e.message));
  const A = auftraegeView(readAuftraege()), open = A.tasks.filter(t => t.status !== "erledigt" && t.due && t.due <= day), over = open.filter(t => t.due < day);
  if (!open.length) return;
  const parts = [];
  if (open.length) parts.push(open.length + (open.length === 1 ? " Aufgabe" : " Aufgaben") + (over.length ? " (" + over.length + " überfällig)" : ""));
  const first = open.slice(0, 3).map(t => t.title).join(" · ");
  PUSH.send("*", { title: "Aufgaben: heute fällig", body: parts.join(", ") + "\n" + first, url: "/admin#auftraege", tag: "digest-" + day }).catch(e => console.error("Push-Tagesübersicht:", e.message));
}
setInterval(dailyDigest, 5 * 60 * 1000);
// Push-Benachrichtigungen (Handy): neue Mails jede Minute prüfen
const PUSH = require("./push.js")({ getMeta: k => FIN.init().then(() => FIN.getMeta(k)), setMeta: (k, v) => FIN.init().then(() => FIN.setMeta(k, v)) });
setInterval(() => { if (MAIL.url && MAIL.token && process.env.DATABASE_URL) PUSH.mailTick(() => mailSnapshot().then(mailVisible)).catch(e => console.error("Push-Mail:", e.message)); }, 60 * 1000);
// Druckshop: Print.com-Auftragsnummer aus Bestellbestätigungen nachtragen (falls die API-Antwort keine lieferte) – alle 10 min
setInterval(() => { if (MAIL.url && MAIL.token && PRINT && PRINT.linkFromMails) mailSnapshot().then(s => PRINT.linkFromMails((s && s.messages) || [])).catch(e => console.error("Druck-Mails:", e.message)); }, 10 * 60 * 1000);
// Privates Railway-Netz nutzen (kostenlos, schneller) statt über das öffentliche Internet.
(async () => {
  if (!MAIL.url || /railway\.internal/.test(MAIL.url)) return;
  const internal = process.env.MAIL_API_INTERNAL || "http://mail-api.railway.internal:8080/api/mails";
  for (let i = 0; i < 5; i++) {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(internal.replace(/\/api\/mails.*$/, "/api/health"), { signal: ctrl.signal }); clearTimeout(t);
      if (r.ok) { console.log("mail-api via privates Netz:", internal); MAIL.url = internal; return; }
    } catch (e) {}
    await new Promise(r => setTimeout(r, 5000));
  }
  console.log("mail-api: privates Netz nicht erreichbar, nutze öffentliche URL");
})();
async function blitzdingsStats(year) {
  if (!BLITZ.token) return null;
  return keepGood("blitzdings:" + year, await getJSON(BLITZ.url + yearParam(year).replace(/^&/, "?"), BLITZ.token).then(x => x && !x.error ? x : null));
}
// Blitzdings-Cockpit-API (Verfügbarkeit, Katalog, Buchung anlegen). Basis aus BLITZDINGS_STATS_URL abgeleitet
// (…/api/stats → …/api/cockpit) oder explizit BLITZDINGS_COCKPIT_URL; Token BLITZDINGS_COCKPIT_TOKEN, sonst der Stats-Token.
const BLITZ_COCKPIT = {
  base: (process.env.BLITZDINGS_COCKPIT_URL || BLITZ.url.replace(/\/api\/stats\/?(\?.*)?$/, "/api/cockpit")).replace(/\/+$/, ""),
  token: process.env.BLITZDINGS_COCKPIT_TOKEN || BLITZ.token,
};
let BLITZ_CATALOG = { at: 0, data: null };
async function blitzCockpit(method, pathQ, body) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), method === "GET" ? 10000 : 30000);
  try {
    const r = await fetch(BLITZ_COCKPIT.base + pathQ, { method, signal: ctrl.signal,
      headers: Object.assign({ "x-api-token": BLITZ_COCKPIT.token, Accept: "application/json" }, body ? { "Content-Type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { j = { ok: false, error: "HTTP " + r.status }; }
    if (j && typeof j === "object" && !r.ok && j.ok === undefined) j.ok = false;
    return { status: r.status, json: j };
  } catch (e) { return { status: 502, json: { ok: false, error: e && e.name === "AbortError" ? "blitz_timeout" : "blitz_unreachable" } }; }
  finally { clearTimeout(t); }
}
// Alle Blitzdings-Buchungen eines Jahres (inkl. vergangener, mit Status und der von Blitzdings angelegten sevDesk-Rechnung) für den Abgleich
// Zwischenspeicher je Zeitraum (Audit BD-4/BD-10): Fällt Blitzdings aus, bleibt der letzte gute Stand (stale) statt still auf die
// „Nächsten Termine“ zurückzufallen. includeCancelled=1: stornierte Buchungen mit ihren Rechnungen (neues Blitzdings; ein altes ignoriert den Parameter).
const BLITZ_RANGES = new Map();   // "von|bis" → { at, data }
async function blitzRange(from, to) {
  const k = from + "|" + to, hit = BLITZ_RANGES.get(k);
  if (hit && Date.now() - hit.at < 3 * 60 * 1000) return { data: hit.data, at: hit.at, stale: false };
  const r = await blitzCockpit("GET", "/availability?from=" + from + "&to=" + to + "&includeCancelled=1");
  if (r.status === 200 && r.json && r.json.ok && Array.isArray(r.json.bookings)) {
    BLITZ_RANGES.set(k, { at: Date.now(), data: r.json.bookings }); if (BLITZ_RANGES.size > 12) BLITZ_RANGES.delete(BLITZ_RANGES.keys().next().value);
    return { data: r.json.bookings, at: Date.now(), stale: false };
  }
  const err = r.json && r.json.error ? String(r.json.error).slice(0, 80) : "HTTP " + r.status;
  return hit ? { data: hit.data, at: hit.at, stale: true, error: err } : { data: null, at: 0, stale: true, error: err };
}
// Buchungen für den Abgleich: gewähltes Jahr, im laufenden Jahr zusätzlich das Vorjahr (nicht verrechnete Dezember-Events verschwinden am 1.1.
// nicht – abgleichBuild behält davon nur Offenes, _prev) und ab 15.12. die ersten 14 Tage des Folgejahres (fällig ab 14 Tage vor dem Event, _next).
// status: ok | stale (Stand von …) | fehlt (nicht ladbar → Liste unvollständig, Banner im Cockpit)
async function blitzAbgleichBookings(year, today) {
  if (!BLITZ_COCKPIT.token || !BLITZ_COCKPIT.base) return { bookings: null, status: "aus" };
  const y = +year, cur = String(y) === String(today).slice(0, 4);
  const parts = [blitzRange(y + "-01-01", y + "-12-31")];
  if (cur) parts.push(blitzRange((y - 1) + "-01-01", (y - 1) + "-12-31"));
  if (cur && String(today).slice(5) >= "12-15") parts.push(blitzRange((y + 1) + "-01-01", (y + 1) + "-01-14"));
  const [main, prev, next] = await Promise.all(parts);
  if (!main.data) return { bookings: null, status: "fehlt", error: main.error || "" };
  const seen = new Set(), out = [];
  const add = (list, flag) => (list || []).forEach(b => { if (!b || !b.id || seen.has(b.id)) return; seen.add(b.id); out.push(flag ? Object.assign({}, b, { [flag]: true }) : b); });
  add(main.data); if (prev && prev.data) add(prev.data, "_prev"); if (next && next.data) add(next.data, "_next");
  const stale = [main, prev, next].filter(x => x && x.stale);
  return { bookings: out, status: stale.length ? "stale" : "ok", at: Math.min.apply(null, [main, prev, next].filter(x => x && x.data).map(x => x.at)), error: stale.map(x => x.error).filter(Boolean).join(" · "),
    partial: [prev, next].some(x => x && !x.data) };
}
// Einnahme-Belege aus dem alten Fotobox-Buchungssystem (SBPay „SI-2026…“, Wix „BD2“ …): die Blitzdings-Altbuchungen (Import) wurden dort bezahlt
// und als Einnahme verbucht – keine Rechnung nötig (B12). Zahler aus der verknüpften Bankbuchung (PayPal nennt den Namen, Stripe nicht).
let BLITZ_INC = { at: 0, data: null, p: null };
function blitzIncomeVouchers() {
  if (BLITZ_INC.data && Date.now() - BLITZ_INC.at < 10 * 60e3) return Promise.resolve(BLITZ_INC.data);
  if (BLITZ_INC.p) return BLITZ_INC.p;
  BLITZ_INC.p = (async () => {
    const [vs, tx] = await Promise.all([sevAll("/Voucher", {}, 8000), SEV_OPS.transactions(false).catch(() => null)]);
    const payers = {}; ((tx && tx.transactions) || []).forEach(t => { if (!(t.amount > 0) || !t.name) return; (t.links || []).forEach(l => { if (l && l.type === "Voucher" && l.id) (payers[l.id] = payers[l.id] || []).push(t.name); }); });
    const hint = v => /blitz|fotobox/i.test(String(v.supplierName || "")) || /^(SI-\d{6,}|BD\d+)\b/i.test(String(v.description || "").trim());
    const data = (vs || []).filter(v => v && v.creditDebit === "D" && ["100", "1000"].indexOf(String(v.status)) > -1 && sevNum(v.sumGross) > 0 && hint(v))
      .map(v => ({ id: String(v.id), nr: String(v.description || "Beleg").trim().slice(0, 40), date: sevDay(v.voucherDate), gross: sevNum(v.sumGross), payers: payers[String(v.id)] || [] }));
    BLITZ_INC = { at: Date.now(), data, p: null }; return data;
  })().catch(e => { BLITZ_INC.p = null; throw e; });
  return BLITZ_INC.p;
}
// Zahlstatus an Blitzdings melden (Simon 07.11.2026): ist eine Buchung im Cockpit voll verrechnet und bezahlt, Blitzdings führt sie aber noch
// als unbezahlt, wird dort „bezahlt“ gesetzt (PATCH paymentStatus). Ändert nur den Status – keine Rechnung, keine Mail. Je Buchung höchstens
// alle 6 Stunden versucht, damit ein Fehler bei Blitzdings keine Schleife auslöst.
const BLITZ_PAID_TRY = new Map();
function blitzPaidSync(items) {
  if (!BLITZ_COCKPIT.token) return;
  const due = (items || []).filter(x => x && x.src === "blitzdings" && !x.paidOnPlatform && !x.cancelled && x.bookingId && BLITZ_ID.test(String(x.bookingId))
    && (+x.paid || 0) > 0.005 && Math.abs(+x.open || 0) < 0.005 && Math.abs(+x.unbilled || 0) < 0.005 && !((x.invoices || []).some(l => l && l.state === "fehlt"))
    && Date.now() - (BLITZ_PAID_TRY.get(x.bookingId) || 0) > 6 * 3600e3);
  if (!due.length) return;
  due.slice(0, 20).forEach(x => BLITZ_PAID_TRY.set(x.bookingId, Date.now()));
  (async () => { for (const x of due.slice(0, 20)) {
    const r = await blitzCockpit("PATCH", "/bookings/" + encodeURIComponent(x.bookingId), { paymentStatus: "PAID" }).catch(e => ({ status: 0, json: { error: e.message } }));
    if (r.status === 200 && r.json && r.json.ok) { x.paidOnPlatform = true; console.log("Blitzdings bezahlt gemeldet:", x.reference || x.bookingId); }
    else console.error("Blitzdings bezahlt melden:", x.reference || x.bookingId, (r.json && r.json.error) || r.status);
  } if (BLITZ.url) forgetStats(BLITZ.url); })().catch(e => console.error("Blitzdings bezahlt melden:", e.message));
}
// Nach einem Storno einer Rechnung bzw. einer Abrechnung (billMonth) den Belegstatus bei kochdu ohne Zwischenspeicher laden (&fresh=1,
// CONTRACT-fs-order §1) – sonst gälte eine eben stornierte Monatsrechnung bis zu 5 min weiter als gültig und der Monat ließe sich nicht neu abrechnen.
// Ein altes kochdu ignoriert den Parameter.
let KOCHDU_FRESH_UNTIL = 0;
function kochduFreshSoon() { if (!KOCHDU.token) return; KOCHDU_FRESH_UNTIL = Date.now() + 10 * 60e3; forgetStats(KOCHDU.url); }
// ── Cockpit-Rechnung an Blitzdings melden (Audit BD-3, CONTRACT-blitzdings §1) ──
// Nach jeder Cockpit-Rechnung bzw. jedem „Zuordnen“ zu „blitz:<id>“ (billing.json) meldet das Cockpit die Rechnung an Blitzdings
// (POST /api/cockpit/bookings/:id/invoice). Danach legt Blitzdings für diese Buchung keine eigene Rechnung mehr an (Online-Zahlung,
// Angebotsannahme, Firmenbuchung). Keine Rechnung wird geändert. Kennt Blitzdings die Meldung noch nicht (alte Version, 404) oder ist es
// nicht erreichbar, bleibt sie in der Warteschlange und wird beim nächsten Abgleich wiederholt (mit Pause). Ältere Abrechnungs-Einträge
// (vor dieser Version) meldet das Cockpit nur auf Simons Klick („an Blitzdings melden“). Doppelrechnungen werden nur angezeigt – nie gemeldet, nie storniert.
const BLITZ_REPORT_FILE = path.join(DATA_DIR, "blitz-invoice-report.json");
const BLITZ_ID = /^[A-Za-z0-9_-]{1,64}$/;
// Stand im Speicher (Simon 16.11.2026): Datei nur neu lesen, wenn sie sich geändert hat (mtime/Größe) – ein Abgleich las sie sonst für jede Meldung neu.
// Alle Aufrufer arbeiten auf demselben Objekt und speichern über blitzReportSave (ein Prozess) – nichts geht verloren.
let BLITZ_REPORT_MEMO = null;
function blitzReportStat() { try { const st = fs.statSync(BLITZ_REPORT_FILE); return st.mtimeMs + ":" + st.size; } catch (e) { return ""; } }
function blitzReportState() {
  const sig = blitzReportStat(); if (BLITZ_REPORT_MEMO && sig && BLITZ_REPORT_MEMO.sig === sig) return BLITZ_REPORT_MEMO.o;
  let o = {}; try { o = JSON.parse(fs.readFileSync(BLITZ_REPORT_FILE, "utf8")) || {}; } catch (e) { o = {}; }
  ["q", "done", "dup", "revoked"].forEach(k => { o[k] = o[k] && typeof o[k] === "object" ? o[k] : {}; });   // revoked: Meldung im Cockpit zurückgenommen (B7)
  if (!o.since) { o.since = new Date().toISOString(); blitzReportSave(o); }   // ab hier gilt „neu“ (wird von selbst gemeldet)
  else BLITZ_REPORT_MEMO = { sig, o };
  return o;
}
function blitzReportSave(o) {
  try { const ks = Object.keys(o.done); if (ks.length > 3000) ks.sort((a, b) => String(o.done[a]).localeCompare(String(o.done[b]))).slice(0, ks.length - 3000).forEach(k => { delete o.done[k]; });
    fs.writeFileSync(BLITZ_REPORT_FILE, JSON.stringify(o)); BLITZ_REPORT_MEMO = { sig: blitzReportStat(), o }; } catch (e) { BLITZ_REPORT_MEMO = null; console.error("Blitzdings-Meldung speichern:", e.message); }
}
function blitzReportQueue(bookingId, invoiceId, nr, again) {
  bookingId = String(bookingId || ""); invoiceId = String(invoiceId || "");
  if (!BLITZ_COCKPIT.token || !BLITZ_ID.test(bookingId) || !BLITZ_ID.test(invoiceId)) return false;
  const o = blitzReportState(), k = bookingId + "|" + invoiceId;
  if (o.done[k] && !again) return false;
  delete o.revoked[k];   // wieder zugeordnet → gilt wieder
  o.q[k] = Object.assign(o.q[k] || { at: new Date().toISOString(), tries: 0 }, { b: bookingId, inv: invoiceId, nr: String(nr || "").slice(0, 40), next: 0 });
  blitzReportSave(o); blitzReportSoon(); return true;
}
// „Rückgängig“ einer Zuordnung blitz:<id> (B7): eine noch wartende Meldung entfällt; eine schon gesendete lässt sich bei Blitzdings nicht
// abmelden (CONTRACT-blitzdings §1) – sie wird im Cockpit als zurückgenommen vermerkt und im Abgleich nicht mehr als Treffer gewertet
function blitzReportRevoke(bookingId, invoiceId) {
  bookingId = String(bookingId || ""); invoiceId = String(invoiceId || "");
  if (!BLITZ_ID.test(bookingId) || !BLITZ_ID.test(invoiceId)) return false;
  const o = blitzReportState(), k = bookingId + "|" + invoiceId, was = !!(o.q[k] || o.done[k] || o.dup[k]);
  delete o.q[k]; delete o.dup[k]; if (o.done[k]) { delete o.done[k]; o.revoked[k] = new Date().toISOString(); }
  if (was) blitzReportSave(o); return was;
}
function blitzRevokedSet() { const o = blitzReportState(); return new Set(Object.keys(o.revoked)); }
let BLITZ_REPORT_T = null, BLITZ_REPORT_RUN = null;
function blitzReportSoon() { if (BLITZ_REPORT_T) return; BLITZ_REPORT_T = setTimeout(() => { BLITZ_REPORT_T = null; blitzReportFlush().catch(e => console.error("Blitzdings-Meldung:", e.message)); }, 1500); if (BLITZ_REPORT_T.unref) BLITZ_REPORT_T.unref(); }
async function blitzReportFlush(force) {
  if (BLITZ_REPORT_RUN) return BLITZ_REPORT_RUN;
  BLITZ_REPORT_RUN = (async () => {
    const res = [], seen = new Set();
    // mehrere Runden: was während des Laufs eingereiht wird (z. B. „an Blitzdings melden“), kommt im selben Lauf noch dran
    for (let round = 0; round < 5; round++) {
      const keys = Object.keys(blitzReportState().q).filter(k => !seen.has(k)); if (!keys.length) break;
      for (const k of keys) {
        seen.add(k);
        const e0 = blitzReportState().q[k]; if (!e0 || (!force && e0.next && Date.now() < e0.next)) continue;
        const r = await blitzCockpit("POST", "/bookings/" + encodeURIComponent(e0.b) + "/invoice", { invoiceId: e0.inv, invoiceNr: e0.nr || undefined });
        const j = r.json || {}, bk = j.booking || {};
        // Stand nach der Antwort frisch lesen und sofort speichern (währenddessen neu eingereihte Meldungen gehen nicht verloren)
        const o = blitzReportState(), e = o.q[k] || e0;
        if (r.status === 200 && j.ok) {
          o.done[k] = new Date().toISOString(); delete o.q[k];
          if (j.duplicate) o.dup[k] = { at: o.done[k], bookingId: e.b, invoiceId: e.inv, nr: e.nr, reference: String(bk.reference || ""), other: String(bk.sevdeskInvoiceId || ""), inProgress: !!bk.invoiceInProgress }; else delete o.dup[k];
          res.push({ bookingId: e.b, invoiceId: e.inv, ok: true, duplicate: !!j.duplicate });
        } else if ((r.status === 404 && j.error === "not_found") || r.status === 400) {   // Buchung unbekannt bzw. ungültig – nicht endlos wiederholen
          delete o.q[k]; o.done[k] = "abgelehnt"; res.push({ bookingId: e.b, invoiceId: e.inv, ok: false, error: r.status === 404 ? "Buchung in Blitzdings unbekannt" : String(j.error || "abgelehnt").slice(0, 120) });
        } else {
          e.tries = (e.tries || 0) + 1; e.next = Date.now() + Math.min(6 * 3600e3, 15 * 60e3 * e.tries);
          e.err = r.status === 404 || r.status === 405 ? "Blitzdings kennt die Meldung noch nicht (Update ausstehend)" : String(j.error || "HTTP " + r.status).slice(0, 120);
          res.push({ bookingId: e.b, invoiceId: e.inv, ok: false, error: e.err, queued: true });
          o.q[k] = e;
        }
        blitzReportSave(o);
      }
    }
    return res;
  })().finally(() => { BLITZ_REPORT_RUN = null; });
  return BLITZ_REPORT_RUN;
}
// Abgleich mit der Verfügbarkeit (neues Blitzdings liefert invoiceIds): fehlende Meldungen nachholen bzw. als Bestand/Doppelrechnung zeigen
function blitzReportReconcile(bookings, bill, sev) {
  if (!BLITZ_COCKPIT.token) return null;
  if (!Array.isArray(bookings)) bookings = [];
  const supported = bookings.some(b => b && Array.isArray(b.invoiceIds));
  const o = blitzReportState(), byId = {}, since = String(o.since).slice(0, 10), stock = [], dup = [], again = [];
  // eben gemeldet (Verfügbarkeit ist bis zu 3 min zwischengespeichert) bzw. von Blitzdings abgelehnt → nicht gleich noch einmal
  const recent = k => { const d = o.done[k]; return d === "abgelehnt" || (!!d && Date.now() - Date.parse(d) < 6 * 3600e3); };
  ((sev && (sev.invoicesAll || sev.invoices)) || []).forEach(i => { byId[i.id] = i; });
  const sevLoaded = !!(sev && (sev.invoicesAll || sev.invoices)), bById = {}; bookings.forEach(b => { if (b && b.id) bById[String(b.id)] = b; });
  // echte Doppelrechnung (B2): Cockpit- und Blitzdings-Rechnung beide gültig und zusammen mehr als der Buchungsbetrag. Keine Doppelrechnung:
  // Nachverrechnung einer Differenz (BD-7), Ersatz für eine stornierte Blitzdings-Rechnung, stornierte/gelöschte Cockpit-Rechnung.
  // wirksamer Betrag: Rechnung abzüglich Gutschriften – storniert oder voll gutgeschrieben zählt 0 (wie storniert); netto anteilig
  const eff = x => (!x || x.cancelled || x.type === "SR" ? 0 : Math.max(0, round2((+x.gross || 0) - (+x.credited || 0)))), effN = x => (eff(x) > 0 && +x.gross ? round2((+x.net || 0) * eff(x) / +x.gross) : 0);
  const realDup = (bookingId, invId, otherId, inProgress) => {
    const i = byId[String(invId)], b = bById[String(bookingId)]; if (eff(i) <= 0.005) return false;
    const oid = String(otherId || (b && b.sevdeskInvoiceId) || ""); if (!oid) return b ? b.invoiceInProgress === true : !!inProgress;   // Blitzdings legt (noch) an
    const ot = byId[oid]; if (oid === String(invId) || eff(ot) <= 0.005) return false;
    // doppelt nur, wenn brutto UND netto zusammen über der Buchung (Firmenbuchungen stehen netto, B2)
    if (b) { const amt = round2((+b.totalCents || 0) / 100); return round2(eff(i) + eff(ot)) > amt + 0.02 && round2(effN(i) + effN(ot)) > amt + 0.02; }
    return Math.abs(eff(i) - eff(ot)) < 0.02 ? true : null;   // Buchung nicht geladen: gleicher Betrag = doppelt, sonst unklar
  };
  if (supported) bookings.forEach(b => {
    if (!b || !BLITZ_ID.test(String(b.id || ""))) return;
    const known = new Set((b.invoiceIds || []).map(String));
    (((bill && bill.invoices) || {})["blitz:" + b.id] || []).forEach(r => {
      if (!r || !r.id) return; const i = byId[String(r.id)]; if (!i || i.cancelled || i.type === "SR") return;   // nur gültige, geladene Rechnungen
      const k = b.id + "|" + r.id;
      if (known.has(String(r.id))) { if (String(b.cockpitInvoiceId || "") === String(r.id) && !b.cockpitInvoiceNr && i.nr && !o.q[k] && !recent(k)) again.push([b.id, r.id, i.nr]); return; }   // Nummer nachtragen
      if (o.q[k]) return;
      const own = b.sevdeskInvoiceId ? byId[String(b.sevdeskInvoiceId)] : null;   // Blitzdings-Rechnung storniert → die Cockpit-Rechnung ist der Ersatz, keine Doppelrechnung
      if (b.sevdeskInvoiceId && String(b.sevdeskInvoiceId) !== String(r.id) && !(own && eff(own) <= 0.005)) { if (realDup(b.id, r.id, b.sevdeskInvoiceId)) dup.push({ bookingId: String(b.id), reference: b.reference || "", invoiceId: String(r.id), nr: i.nr || "", other: String(b.sevdeskInvoiceId), otherNr: (byId[String(b.sevdeskInvoiceId)] || {}).nr || "" }); return; }
      if (o.done[k]) { if (!recent(k)) again.push([b.id, r.id, i.nr]); return; }
      if (String(r.date || "") >= since) again.push([b.id, r.id, i.nr]);
      else stock.push({ bookingId: String(b.id), reference: b.reference || "", invoiceId: String(r.id), nr: i.nr || "", date: r.date || "" });
    });
  });
  // gespeicherte Doppelrechnungs-Meldungen von Blitzdings (duplicate:true) gegen den heutigen Stand prüfen – aufgelöste verschwinden (B2)
  // gelöscht wird nur, was sicher aufgelöst ist – unklar (Buchung nicht geladen, verschiedene Beträge) bleibt stehen
  let dupChanged = false; const stored = Object.keys(o.dup).filter(k => { if (!sevLoaded) return true; const d = o.dup[k], v = realDup(d.bookingId, d.invoiceId, d.other, d.inProgress); if (v !== false) return true; delete o.dup[k]; dupChanged = true; return false; }).map(k => o.dup[k]);
  if (dupChanged) blitzReportSave(o);   // vor dem Einreihen (das liest den Stand neu)
  again.forEach(x => blitzReportQueue(x[0], x[1], x[2], true));
  const q = blitzReportState().q, dupSeen = new Set();
  if (Object.keys(q).some(k => !q[k].next || Date.now() >= q[k].next)) blitzReportSoon();   // wartende Meldungen (z. B. nach dem Blitzdings-Update) wiederholen
  return { supported, pending: Object.keys(q).map(k => ({ bookingId: q[k].b, invoiceId: q[k].inv, nr: q[k].nr || "", err: q[k].err || "", tries: q[k].tries || 0 })).slice(0, 50),
    stock: stock.slice(0, 200), duplicates: dup.concat(stored).filter(d => { const k = d.bookingId + "|" + d.invoiceId; if (dupSeen.has(k)) return false; dupSeen.add(k); return true; }).slice(0, 50) };
}
async function kochduStats(year) {
  if (!KOCHDU.token) return null;
  const q = yearParam(year) + (Date.now() < KOCHDU_FRESH_UNTIL ? "&fresh=1" : "");
  return keepGood("kochdu:" + year, await getJSON(KOCHDU.url + q.replace(/^&/, "?"), KOCHDU.token).then(x => x && !x.error ? x : null));
}
// kochdu-Provisionen je Tag (Wunsch Simon 29.10.2026, Kachel auf „Heute“): kochdu liefert nur Jahressummen – kurz nach Mitternacht (Wien)
// den Stand merken (Bar-Gebühren offen + verrechnet, Online-Provisionen). Vortag = heute − gestern, montags Freitag bis Sonntag.
// Nur Stände bis 3 Uhr zählen (sonst fehlten oder doppelten sich die Bestellungen des Tages); 21 Tage aufbewahren.
const KO_DAY_FILE = path.join(DATA_DIR, "kochdu-days.json");
function koDays() { try { return JSON.parse(fs.readFileSync(KO_DAY_FILE, "utf8")) || {}; } catch (e) { return {}; } }
function koSum(ko) { const t = (ko && ko.totals) || {}; let bar = 0, online = 0;
  if (t.barOpenCents != null || t.onlineProvisionCents != null) { bar = (+t.barOpenCents || 0) + (+t.barSettledCents || 0); online = +t.onlineProvisionCents || 0; }
  else ((ko && ko.restaurants) || []).forEach(r => { bar += (+r.barOpenCents || 0) + (+r.barSettledCents || 0); online += +r.onlineProvisionCents || 0; });
  return { bar, online }; }
const viennaHour = () => +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", hour: "numeric", hourCycle: "h23" }).format(new Date());
async function koSnap() {
  if (!KOCHDU.token) return; const day = viennaToday(), d = koDays(); if (d[day]) return;
  const ko = await kochduStats(day.slice(0, 4)); if (!ko) return;
  const prev = Object.keys(d).sort().pop(), snap = Object.assign({ at: new Date().toISOString(), year: day.slice(0, 4), early: viennaHour() < 3 }, koSum(ko));
  if (prev && d[prev].year !== snap.year) { const ko0 = await kochduStats(d[prev].year); if (ko0) snap.prevYearEnd = koSum(ko0); }   // Jahreswechsel: Endstand des Vorjahrs
  d[day] = snap; Object.keys(d).sort().slice(0, -21).forEach(k => { delete d[k]; });
  try { fs.writeFileSync(KO_DAY_FILE, JSON.stringify(d)); } catch (e) { console.error("kochdu-Tagesstand:", e.message); }
}
if (require.main === module) { setTimeout(() => koSnap().catch(() => {}), 60e3); setInterval(() => koSnap().catch(() => {}), 10 * 60e3).unref(); }
function koDayInfo(today) {
  const d = koDays(), wd = new Date(today + "T12:00:00Z").getUTCDay(), from = ymdAdd(today, wd === 1 ? -3 : -1), a = d[from], b = d[today];
  const out = { from, to: ymdAdd(today, -1), weekend: wd === 1 };
  if (!a || !b || !a.early || !b.early) { const k = Object.keys(d).filter(x => d[x].early).sort(); out.ready = false; out.since = k.length ? ymdAdd(k[0], wd === 1 ? 3 : 1) : ymdAdd(today, 2); return out; }
  const part = f => (b.year !== a.year ? ((b.prevYearEnd ? b.prevYearEnd[f] : a[f]) - a[f]) + b[f] : b[f] - a[f]);
  out.ready = true; out.bar = Math.max(0, part("bar")); out.online = Math.max(0, part("online")); out.cents = out.bar + out.online; return out;
}
// VALUERO: Schlüssel, die zuletzt von der Partner-Plattform kamen (Datei, damit auch nach einem Neustart bei Ausfall der Plattform
// nicht still auf eine Altquelle mit anderer Datumsbasis gewechselt wird – Audit „VALUERO wechselt still die Datenquelle“)
const VA_SRC_FILE = path.join(DATA_DIR, "valuero-sources.json");
let VA_PARTNER_LAST = null;
function vaPartnerLast() { if (!VA_PARTNER_LAST) { try { VA_PARTNER_LAST = (JSON.parse(fs.readFileSync(VA_SRC_FILE, "utf8")).partner || []).filter(x => x && x.key); } catch (e) { VA_PARTNER_LAST = []; } } return VA_PARTNER_LAST; }
function vaPartnerRemember(list) {
  const sig = l => l.map(x => x.key + "|" + x.name).sort().join(",");
  if (sig(list) === sig(vaPartnerLast())) return;
  VA_PARTNER_LAST = list; try { fs.writeFileSync(VA_SRC_FILE, JSON.stringify({ partner: list, at: new Date().toISOString() })); } catch (e) {}
}
const vaUrl = (url, q) => url + (url.indexOf("?") > -1 ? "&" : "?") + q;
// VALUERO: alle Objekte abrufen und zu einem einheitlichen Format zusammenführen.
// objects: verrechenbare Häuser (je Monat provisionCents = volle Gebühr nach Anreisemonat, dazu – falls die Quelle sie liefert –
//   mollieFeesCents (schon per Online-Zahlung einbehalten), importedCents (Altsystem), prebilledCents (Antonhaus: schon nach Eingang verrechnet)).
// missing: Quelle hat nicht oder fehlerhaft geantwortet → im Abgleich „Gebührendaten fehlen – neu laden“, nie Verrechnen/Erstattung.
// notLive: auf der Partner-Plattform, aber nicht für die Abrechnung freigegeben → nur Hinweis.
async function valueroStats(year) {
  const objects = [], missing = [], notLive = [];
  const pct = (v) => String(v).replace(".", ",") + " %";
  const months = (arr, f) => (arr || []).map(m => Object.assign({ month: m.month, provisionCents: +m.provisionCents || 0, bookings: +m.bookings || 0 }, f ? f(m) : {}));
  // VALUERO Partner (Vertrag 2: Abrechnungsbeginn, Mollie-Anteil, Altbuchungen, Freigabe): ersetzt die Einzelquellen, sobald ein Haus dort freigegeben ist
  const fromPartner = new Set();
  if (VALUERO_PARTNER.token) {
    // transition: was das Antonhaus-Altsystem bis zum Stichtag nach Eingang verrechnet hat, je Anreisemonat (Plattform kennt das Eingangsdatum)
    const d = await getJSON(vaUrl(VALUERO_PARTNER.url, "contract=2" + yearParam(year) + "&transition=antonhaus:" + AH_CUTOFF), VALUERO_PARTNER.token);
    if (d && d.ok && Array.isArray(d.properties)) {
      const seen = [];
      for (const h of d.properties) {
        if (h.isDemo) continue;
        const key = VALUERO_KEYS[h.property] || h.property;
        if (h.billingLive === false) { notLive.push({ key, name: h.name || key, billingStartSuggestion: h.billingStartSuggestion || null, provisionCents: +h.provisionCents || 0 }); continue; }
        fromPartner.add(key); seen.push({ key, name: h.name || key });
        objects.push({
          key, name: h.name || key, src: "partner", basis: h.basis || d.basis || "arrival", contract: +d.contract || 0,
          ratesLabel: pct(h.feePercentDirect || 0) + " Website" + (h.feePercentOta ? " · " + pct(h.feePercentOta) + " Booking" : ""),
          provisionCents: h.provisionCents || 0, feeBookings: h.feeBookings || 0,
          billingStart: /^\d{4}-\d{2}-01$/.test(h.billingStart || "") ? h.billingStart : null, billingLiveSince: h.billingLiveSince || null,
          billingStartSuggestion: /^\d{4}-\d{2}-01$/.test(h.billingStartSuggestion || "") ? h.billingStartSuggestion : null, firstOwnBookingOn: h.firstOwnBookingOn || null, legacyBookings: +h.legacyBookings || 0,
          months: months(h.months, m => ({ mollieFeesCents: +m.mollieFeesCents || 0, mollieFeesCancelledCents: +m.mollieFeesCancelledCents || 0, importedCents: +m.importedCents || 0 })),
          transition: key === "antonhaus" && h.transition && typeof h.transition === "object" && Array.isArray(h.transition.byArrivalMonth) ? h.transition : null,
        });
      }
      (Array.isArray(d.notLive) ? d.notLive : []).forEach(h => { if (h && !h.isDemo) notLive.push({ key: VALUERO_KEYS[h.property] || h.property, name: h.name || h.property, billingStartSuggestion: h.billingStartSuggestion || null, provisionCents: +h.provisionCents || 0 }); });
      vaPartnerRemember(seen);
    } else {
      // Plattform nicht erreichbar: Häuser, die zuletzt von dort kamen, nicht aus den Altquellen holen (andere Datumsbasis), sondern als „fehlt“ melden
      vaPartnerLast().forEach(x => { fromPartner.add(x.key); missing.push({ key: x.key, name: x.name || x.key, src: "partner", error: "Partner-Plattform nicht erreichbar" }); });
    }
  }
  // Antonhaus (antonhaus.at/api/valuero-stats): nur mit basis=arrival nach Anreise verrechenbar. Ohne „basis“ antwortet die alte Version
  // (nach Buchungseingang) → im Abgleich nur Hinweis. „transition“ = was bis 30.09.2026 nach Eingang verrechnet wurde (Startwert + RE-1272).
  // Kommt Antonhaus schon von der Partner-Plattform, liefert die Plattform die Umstellungsdaten (antonhaus.at nur noch ersatzweise).
  // Liefert die Plattform Antonhaus samt Umstellungsdaten, wird antonhaus.at gar nicht mehr gefragt. Antwortet antonhaus.at mit 410
  // („Dieser Bereich ist umgezogen“, Antonhaus läuft über VALUERO), gilt das nicht als Störung: bis zum Neustart nicht mehr fragen.
  if (ANTONHAUS.token) {
    const viaPartner = fromPartner.has("antonhaus"), po = objects.find(o => o.key === "antonhaus"), skip = ANTONHAUS_MOVED || !!(viaPartner && po && po.transition);
    if (skip) JSON_STATUS.delete(statsKey(ANTONHAUS.url));   // keine alte Störung von antonhaus.at stehen lassen
    const d = skip ? null : await getJSON(vaUrl(ANTONHAUS.url, "basis=arrival" + yearParam(year)), ANTONHAUS.token);
    if (!skip && !d) { const st = jsonStatus(ANTONHAUS.url); if (st && st.status === 410) { ANTONHAUS_MOVED = true; JSON_STATUS.delete(statsKey(ANTONHAUS.url)); console.log("Antonhaus: valuero-stats umgezogen (HTTP 410) – nur noch über die Partner-Plattform"); } }
    const ok = !!(d && d.ok && !d.error);
    if (viaPartner) { if (po && !po.transition && ok && d.basis === "arrival" && d.transition) po.transition = d.transition; }
    else if (ok) {
      objects.push({
        key: "antonhaus", name: "Antonhaus", src: "antonhaus", basis: d.basis || "created", ratesLabel: d.ratesLabel || "5 % Website",
        provisionCents: d.provisionCents || 0, feeBookings: d.feeBookings || 0, transition: d.basis === "arrival" && d.transition && typeof d.transition === "object" ? d.transition : null,
        months: months(d.months, m => ({ prebilledCents: +m.prebilledCents || 0, prebilledCurrentRuleCents: +m.prebilledCurrentRuleCents || 0 })),
      });
    } else missing.push({ key: "antonhaus", name: "Antonhaus", src: "antonhaus", error: ANTONHAUS_MOVED ? "Antonhaus ist auf die VALUERO-Plattform umgezogen, dort aber noch nicht für die Abrechnung freigegeben" : "Gebührendaten Antonhaus fehlen", moved: ANTONHAUS_MOVED || undefined });
  }
  // Alpinappart (/api/fees: totals.fees + byMonth[{month,count,revenue,fees}]) – Datumsbasis ungeprüft; verrechnet wird Alpinappart nur über die
  // Partner-Plattform (Simon 28.10.2026: ab dem ersten Monat live dort, ohne eingespielte Altbuchungen) → hier nur Anzeige
  if (ALPINAPPART.key && !fromPartner.has("alpinappart")) {
    const d = await getJSON(ALPINAPPART.url + "?key=" + encodeURIComponent(ALPINAPPART.key) + (year ? "&year=" + encodeURIComponent(year) : ""));
    if (d && d.totals) {
      objects.push({
        key: "alpinappart", name: "Alpinappart", src: "alpinappart", basis: "unbekannt", ratesLabel: "5 % Website · 2,5 % Booking",
        provisionCents: Math.round((d.totals.fees || 0) * 100), feeBookings: d.totals.count || 0,
        months: (d.byMonth || []).map(m => ({ month: m.month, provisionCents: Math.round((m.fees || 0) * 100), bookings: m.count || 0 })),
      });
    } else missing.push({ key: "alpinappart", name: "Alpinappart", src: "alpinappart", error: "Gebührendaten Alpinappart fehlen" });
  }
  if (!objects.length && !missing.length && !notLive.length) return null;
  return { fetchedAt: new Date().toISOString(), objects, missing, notLive };
}
// Antonhaus-Umstellung (Ein-Klick „Umstellung übernehmen“): Schnappschuss aus den aktuellen Umstellungsdaten von antonhaus.at, damit spätere
// Stornos schon verrechneter Buchungen den Abzug nicht still verändern (und für einen späteren Wechsel auf die Partner-Plattform)
async function vaSwitchSnapshot(key) {
  if (String(key || "").replace(/^valuero:/, "") !== "antonhaus") throw new Error("Umstellung gibt es nur für Antonhaus");
  forgetStats(ANTONHAUS.url); forgetStats(VALUERO_PARTNER.url);   // frisch abrufen, nicht aus dem 25-s-Zwischenspeicher
  const va = await valueroStats(viennaToday().slice(0, 4)), o = va && (va.objects || []).find(x => x.key === "antonhaus"), t = o && o.transition;
  if (!t || !Array.isArray(t.byArrivalMonth)) throw new Error("Für Antonhaus kommen noch keine Umstellungsdaten (Partner-Plattform) – bitte neu laden");
  if (+t.unknownBookings > 0) throw new Error("Bei " + t.unknownBookings + " Antonhaus-Buchung(en) fehlt noch das Eingangsdatum aus Beds24 – Umstellung erst nach dem nächsten Beds24-Abgleich");
  const by = {}, byCur = {};
  // heutige Regel nur übernehmen, wenn Antonhaus sie liefert (fehlt sie, rechnet der Abgleich vorsichtig mit dem damaligen Betrag, A4)
  t.byArrivalMonth.forEach(m => { if (/^\d{4}-\d{2}$/.test(m.month || "") && +m.prebilledCents > 0) { by[m.month] = Math.round(+m.prebilledCents); if (m.prebilledCurrentRuleCents != null && isFinite(+m.prebilledCurrentRuleCents)) byCur[m.month] = Math.max(0, Math.round(+m.prebilledCurrentRuleCents)); } });
  // R3-11: ohne die Gebühr nach heutiger Regel würde je Anreisemonat der damalige Betrag abgezogen – neue Buchungen dieser Monate nie verrechnet
  const curMiss = Object.keys(by).filter(k => byCur[k] == null);
  if (curMiss.length) throw new Error("Antonhaus liefert die schon verrechneten Gebühren noch nicht nach heutiger Regel (" + curMiss.join(", ") + ") – ohne diese Werte würden neue Buchungen dieser Anreisemonate nie verrechnet. Bitte erst die neue Antonhaus-Version einspielen.");
  const cutoff = /^\d{4}-\d{2}-\d{2}$/.test(t.cutoffDate || "") ? t.cutoffDate : "2026-09-30", pre = (readBilling().invoices["valuero:antonhaus"] || []).filter(x => !x.to || x.to <= cutoff);
  return { cutoff, prebilledByMonth: by, prebilledCurrentRuleByMonth: byCur, totalCents: Object.keys(by).reduce((a, k) => a + by[k], 0), legacyTotalCents: (t.legacyMonths || []).reduce((a, m) => a + (+m.provisionCents || 0), 0),
    billedCents: Math.round(pre.reduce((a, x) => a + (+x.gross || 0), 0) * 100), invoiceNr: (pre.filter(x => x.nr && x.id).pop() || {}).nr || "RE-1272", notPrebilledCents: +t.notPrebilledArrivalUntilCutoffCents || 0, src: o.src || "", confirmedAt: new Date().toISOString() };
}
// ── Privater Kalender: iCloud (CalDAV) – lesen & schreiben, in beide Richtungen ──
// Zugangsdaten (Apple-ID + App-spezifisches Passwort + gewählter Kalender) liegen im Volume unter /data/icloud.json
// (oder per ENV: ICLOUD_USER / ICLOUD_PASS / ICLOUD_CAL_URL / ICLOUD_CAL_NAME).
const ICLOUD_FILE = path.join(DATA_DIR, "icloud.json");
function icloudCfg() {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(ICLOUD_FILE, "utf8")) || {}; } catch (e) {}
  return {
    user: c.user || process.env.ICLOUD_USER || "",
    pass: c.pass || process.env.ICLOUD_PASS || "",
    calUrl: c.calUrl || process.env.ICLOUD_CAL_URL || "",
    calName: c.calName || process.env.ICLOUD_CAL_NAME || "",
    calColor: c.calColor || "",
  };
}
function icloudSave(c) { try { fs.writeFileSync(ICLOUD_FILE, JSON.stringify(c), { mode: 0o600 }); return true; } catch (e) { return false; } }
function icloudClear() { try { fs.unlinkSync(ICLOUD_FILE); } catch (e) {} }

async function dav(method, url, { user, pass, body, depth, headers } = {}) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const h = Object.assign({ Authorization: "Basic " + Buffer.from(user + ":" + pass).toString("base64") }, headers || {});
    if (body && !h["Content-Type"]) h["Content-Type"] = "application/xml; charset=utf-8";
    if (depth != null) h.Depth = String(depth);
    const r = await fetch(url, { method, headers: h, body, signal: ctrl.signal, redirect: "follow" });
    const text = await r.text();
    return { status: r.status, text, etag: r.headers.get("etag") || "", url: r.url || url };
  } finally { clearTimeout(t); }
}
function xmlTag(block, name) { const m = block.match(new RegExp("<(?:[\\w-]+:)?" + name + "\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?" + name + ">", "i")); return m ? m[1] : ""; }
function xmlHref(block, name) { const inner = xmlTag(block, name); const m = inner.match(/<(?:[\w-]+:)?href[^>]*>([^<]+)</i); return m ? m[1].trim() : ""; }
function xmlResponses(text) { return text.split(/<(?:[\w-]+:)?response[\s>]/i).slice(1); }
function xmlUnesc(s) { return String(s || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#13;/g, "\r").replace(/&#10;/g, "\n").replace(/&amp;/g, "&"); }
function absUrl(base, href) { try { return new URL(href, base).toString(); } catch (e) { return href; } }

async function icloudDiscover(user, pass) {
  const root = "https://caldav.icloud.com/";
  const r1 = await dav("PROPFIND", root, { user, pass, depth: 0, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>' });
  if (r1.status === 401 || r1.status === 403) { const e = new Error("login_failed"); e.code = "login_failed"; throw e; }
  const principal = xmlHref(r1.text, "current-user-principal");
  if (!principal) throw new Error("principal_not_found (" + r1.status + ")");
  const pUrl = absUrl(r1.url || root, principal);
  const r2 = await dav("PROPFIND", pUrl, { user, pass, depth: 0, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>' });
  const home = xmlHref(r2.text, "calendar-home-set");
  if (!home) throw new Error("calendar_home_not_found (" + r2.status + ")");
  const hUrl = absUrl(r2.url || pUrl, home);
  const r3 = await dav("PROPFIND", hUrl, { user, pass, depth: 1, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:prop><d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><a:calendar-color/><d:current-user-privilege-set/></d:prop></d:propfind>' });
  const cals = [];
  for (const blk of xmlResponses(r3.text)) {
    const href = (blk.match(/<(?:[\w-]+:)?href[^>]*>([^<]+)</i) || [])[1];
    const rt = xmlTag(blk, "resourcetype");
    if (!href || !/calendar/i.test(rt)) continue;
    const comps = xmlTag(blk, "supported-calendar-component-set");
    if (comps && !/VEVENT/i.test(comps)) continue;       // nur Termin-Kalender (keine Erinnerungen)
    const priv = xmlTag(blk, "current-user-privilege-set");
    const writable = !priv || /<(?:[\w-]+:)?(write|write-content|all)\s*\/?>/i.test(priv);
    cals.push({ url: absUrl(hUrl, href.trim()), name: xmlUnesc(xmlTag(blk, "displayname")).trim() || "Kalender", color: (xmlTag(blk, "calendar-color").trim() || "").slice(0, 7), writable, shared: /shared/i.test(rt) });
  }
  return cals;
}

// ---- ICS lesen ----
function icsUnfold(s) { return String(s || "").replace(/\r?\n[ \t]/g, ""); }
function icsUnesc(s) { return String(s || "").replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\"); }
function icsEsc(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;"); }
function icsProps(block) {
  const props = {};
  block.split(/\r?\n/).forEach(line => {
    const m = line.match(/^([A-Z0-9-]+)((?:;[^:]*)?):(.*)$/i); if (!m) return;
    const name = m[1].toUpperCase(); const params = {};
    (m[2] || "").split(";").filter(Boolean).forEach(p => { const i = p.indexOf("="); if (i > 0) params[p.slice(0, i).toUpperCase()] = p.slice(i + 1).replace(/^"|"$/g, ""); });
    (props[name] = props[name] || []).push({ value: m[3], params });
  });
  return props;
}
const TZ = "Europe/Vienna";
function viennaParts(d) {
  const f = new Intl.DateTimeFormat("de-AT", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const o = {}; f.formatToParts(d).forEach(p => { o[p.type] = p.value; });
  return { date: o.year + "-" + o.month + "-" + o.day, time: (o.hour === "24" ? "00" : o.hour) + ":" + o.minute };
}
// Wiener Ortszeit -> UTC-Date
function viennaToUtc(dateStr, timeStr) {
  const [y, mo, d] = dateStr.split("-").map(Number); const [h, mi] = (timeStr || "00:00").split(":").map(Number);
  let guess = new Date(Date.UTC(y, mo - 1, d, h, mi));
  for (let i = 0; i < 2; i++) { const p = viennaParts(guess); const shown = Date.UTC(+p.date.slice(0, 4), +p.date.slice(5, 7) - 1, +p.date.slice(8, 10), +p.time.slice(0, 2), +p.time.slice(3, 5)); guess = new Date(guess.getTime() - (shown - Date.UTC(y, mo - 1, d, h, mi))); }
  return guess;
}
function icsParseDate(p) {
  if (!p) return null;
  const v = p.value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const date = m[1] + "-" + m[2] + "-" + m[3];
  if (!m[4] || (p.params.VALUE || "").toUpperCase() === "DATE") return { date, time: "", allDay: true, ms: Date.UTC(+m[1], +m[2] - 1, +m[3]) };
  if (m[7]) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))); const vp = viennaParts(d); return { date: vp.date, time: vp.time, allDay: false, ms: d.getTime() }; }
  // TZID oder "floating": Wanduhrzeit übernehmen (bei TZID=Europe/Vienna exakt)
  return { date, time: m[4] + ":" + m[5], allDay: false, ms: viennaToUtc(date, m[4] + ":" + m[5]).getTime() };
}
function addDaysStr(s, n) { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function expandRRule(rrule, start, fromMs, toMs, exdates) {
  // einfache Serien: DAILY / WEEKLY (inkl. BYDAY) / MONTHLY / YEARLY mit INTERVAL, COUNT, UNTIL
  const r = {}; rrule.split(";").forEach(kv => { const [k, v] = kv.split("="); r[(k || "").toUpperCase()] = v; });
  const freq = r.FREQ, interval = Math.max(1, +r.INTERVAL || 1), count = r.COUNT ? +r.COUNT : null;
  let until = null; if (r.UNTIL) { const u = icsParseDate({ value: r.UNTIL, params: {} }); if (u) until = u.date; }
  const out = []; let n = 0; const days = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const byday = r.BYDAY ? r.BYDAY.split(",").map(x => x.replace(/^[+-]?\d+/, "")) : null;
  const fromStr = new Date(fromMs).toISOString().slice(0, 10), toStr = new Date(toMs).toISOString().slice(0, 10);
  let cur = start.date, guard = 0;
  while (guard++ < 3000) {
    if (until && cur > until) break; if (cur > toStr) break;
    let cands = [cur];
    if (freq === "WEEKLY" && byday) { const d0 = new Date(cur + "T00:00:00Z"); const monday = addDaysStr(cur, -((d0.getUTCDay() + 6) % 7)); cands = byday.map(bd => addDaysStr(monday, (days.indexOf(bd) + 6) % 7)).sort(); }
    for (const c of cands) {
      if (c < start.date) continue; if (until && c > until) continue;
      n++; if (count && n > count) return out;
      if (c >= fromStr && c <= toStr && !exdates.has(c)) out.push(c);
    }
    if (freq === "DAILY") cur = addDaysStr(cur, interval);
    else if (freq === "WEEKLY") cur = addDaysStr(cur, 7 * interval);
    else if (freq === "MONTHLY") { const d = new Date(cur + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + interval); cur = d.toISOString().slice(0, 10); }
    else if (freq === "YEARLY") { const d = new Date(cur + "T00:00:00Z"); d.setUTCFullYear(d.getUTCFullYear() + interval); cur = d.toISOString().slice(0, 10); }
    else break;
  }
  return out;
}
function icsToEvents(ics, href, etag, fromMs, toMs) {
  const text = icsUnfold(ics);
  const blocks = text.split(/BEGIN:VEVENT/i).slice(1).map(b => b.split(/END:VEVENT/i)[0]);
  const masters = [], overrides = [];
  blocks.forEach(b => { const p = icsProps(b); (p["RECURRENCE-ID"] ? overrides : masters).push(p); });
  const out = [];
  const mk = (p, date, time, endTime, allDay, recurring, occ) => {
    const uidv = (p.UID && p.UID[0].value) || href;
    return {
      id: "ic_" + crypto.createHash("md5").update(uidv + "|" + (occ || date)).digest("hex").slice(0, 14),
      uid: uidv, href, etag, source: "icloud", sparte: "privat",
      title: icsUnesc((p.SUMMARY && p.SUMMARY[0].value) || "Termin"),
      date, time: allDay ? "" : time, endTime: allDay ? "" : (endTime || ""), allDay: !!allDay,
      location: icsUnesc((p.LOCATION && p.LOCATION[0].value) || ""), notes: icsUnesc((p.DESCRIPTION && p.DESCRIPTION[0].value) || ""),
      recurring: !!recurring,
    };
  };
  for (const p of masters) {
    if (p.STATUS && /CANCELLED/i.test(p.STATUS[0].value)) continue;
    const s = icsParseDate(p.DTSTART && p.DTSTART[0]); if (!s) continue;
    let e = icsParseDate(p.DTEND && p.DTEND[0]);
    const durMin = e ? Math.round((e.ms - s.ms) / 60000) : 60;
    const endTimeOf = startTime => { if (s.allDay || !startTime) return ""; const [h, m] = startTime.split(":").map(Number); const t = h * 60 + m + durMin; return (t >= 24 * 60) ? "" : (String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0")); };
    if (p.RRULE) {
      const ex = new Set(); (p.EXDATE || []).forEach(x => x.value.split(",").forEach(v => { const d = icsParseDate({ value: v, params: x.params }); if (d) ex.add(d.date); }));
      overrides.filter(o => o.UID && p.UID && o.UID[0].value === p.UID[0].value).forEach(o => { const rid = icsParseDate(o["RECURRENCE-ID"][0]); if (rid) ex.add(rid.date); });
      expandRRule(p.RRULE[0].value, s, fromMs, toMs, ex).forEach(d => out.push(mk(p, d, s.time, endTimeOf(s.time), s.allDay, true, d)));
    } else {
      out.push(mk(p, s.date, s.time, e && !s.allDay ? (e.date === s.date ? e.time : "") : "", s.allDay, false));
      // mehrtägige Ganztags-Termine: jeden Tag anzeigen
      if (s.allDay && e && e.date > addDaysStr(s.date, 1)) { let d = addDaysStr(s.date, 1), g = 0; while (d < e.date && g++ < 60) { out.push(mk(p, d, "", "", true, false, d)); d = addDaysStr(d, 1); } }
    }
  }
  for (const o of overrides) {
    if (o.STATUS && /CANCELLED/i.test(o.STATUS[0].value)) continue;
    const s = icsParseDate(o.DTSTART && o.DTSTART[0]); if (!s) continue; const e = icsParseDate(o.DTEND && o.DTEND[0]);
    const ms = s.ms; if (ms < fromMs - 864e5 || ms > toMs) continue;
    out.push(mk(o, s.date, s.time, e && e.date === s.date ? e.time : "", s.allDay, true, s.date));
  }
  return out;
}
function icsDt(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
function buildVevent(ev, uid) {
  const lines = ["BEGIN:VEVENT", "UID:" + uid, "DTSTAMP:" + icsDt(new Date()), "LAST-MODIFIED:" + icsDt(new Date())];
  if (!ev.time) {
    lines.push("DTSTART;VALUE=DATE:" + ev.date.replace(/-/g, ""), "DTEND;VALUE=DATE:" + addDaysStr(ev.date, 1).replace(/-/g, ""));
  } else {
    const st = viennaToUtc(ev.date, ev.time);
    let en = ev.endTime && ev.endTime > ev.time ? viennaToUtc(ev.date, ev.endTime) : new Date(st.getTime() + 3600000);
    lines.push("DTSTART:" + icsDt(st), "DTEND:" + icsDt(en));
  }
  lines.push("SUMMARY:" + icsEsc(ev.title || "Termin"));
  if (ev.location) lines.push("LOCATION:" + icsEsc(ev.location));
  if (ev.notes) lines.push("DESCRIPTION:" + icsEsc(ev.notes));
  lines.push("END:VEVENT");
  return lines;
}
function buildIcs(ev, uid) {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FS Creative//Dashboard//DE", "CALSCALE:GREGORIAN"].concat(buildVevent(ev, uid), ["END:VCALENDAR"]).join("\r\n") + "\r\n";
}

let PRIV_CACHE = { at: 0, data: null, p: null };
// Simon 16.11.2026: iCloud-Kalender 10 min puffern (vorher 45 s); Cockpit/Heute holt nur −7 … +60 Tage (PRIV_SHORT), der volle Bereich nur für die Kalender-Seite
const PRIV_TTL = 10 * 60e3;
let PRIV_SHORT = { at: 0, data: null, p: null };
let ICAL_LIST = { at: 0, key: "", cals: null };
async function icloudAllCals(c) {
  const key = c.user + "|" + c.calUrl;
  if (ICAL_LIST.cals && ICAL_LIST.key === key && Date.now() - ICAL_LIST.at < 3600000) return ICAL_LIST.cals;
  let cals = [];
  try { cals = (await icloudDiscover(c.user, c.pass)) || []; } catch (e) { cals = []; }
  if (!cals.some(x => x.url === c.calUrl)) cals.unshift({ url: c.calUrl, name: c.calName, color: c.calColor });
  ICAL_LIST = { at: Date.now(), key, cals };
  return cals;
}
async function privateCalendar(force, short) {
  const c = icloudCfg();
  if (!c.user || !c.pass || !c.calUrl) return { configured: false, events: [] };
  if (!short && force) PRIV_SHORT.at = 0;   // erzwungener voller Abruf (nach Änderungen) → kurzer Stand gilt danach als veraltet
  const C = short ? PRIV_SHORT : PRIV_CACHE, setC = v => { if (short) PRIV_SHORT = v; else PRIV_CACHE = v; };
  if (!force && C.data && Date.now() - C.at < PRIV_TTL) return C.data;
  if (C.p) return C.p;
  C.p = (async () => {
    const now = Date.now(), fromMs = now - (short ? 7 : 62) * 864e5, toMs = now + (short ? 60 : 400) * 864e5;
    const f = d => icsDt(new Date(d));
    const body = '<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="' + f(fromMs) + '" end="' + f(toMs) + '"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>';
    try {
      // alle Kalender des Kontos (nicht nur den gewählten) – Fehler einzelner Kalender überspringen
      const cals = c.allCals === false ? [{ url: c.calUrl, name: c.calName, color: c.calColor }] : await icloudAllCals(c);
      const r = await dav("REPORT", c.calUrl, { user: c.user, pass: c.pass, depth: 1, body });
      if (r.status === 401 || r.status === 403) return { configured: true, calName: c.calName, error: "login_failed", events: (C.data && C.data.events) || [] };
      if (r.status >= 400) return { configured: true, calName: c.calName, error: "http_" + r.status, events: (C.data && C.data.events) || [] };
      const events = [];
      const take = (text, cal) => { for (const blk of xmlResponses(text)) {
        const href = ((blk.match(/<(?:[\w-]+:)?href[^>]*>([^<]+)</i) || [])[1] || "").trim();
        const etag = xmlUnesc(xmlTag(blk, "getetag")).trim();
        const data = xmlUnesc(xmlTag(blk, "calendar-data"));
        if (!data) continue;
        icsToEvents(data, absUrl(cal.url, href), etag, fromMs, toMs).forEach(e => { e.calName = cal.name || ""; e.calColor = cal.color || ""; e.primaryCal = cal.url === c.calUrl; events.push(e); });
      } };
      take(r.text, { url: c.calUrl, name: c.calName, color: c.calColor });
      const others = cals.filter(x => x.url && x.url !== c.calUrl);
      const res2 = await Promise.all(others.map(x => dav("REPORT", x.url, { user: c.user, pass: c.pass, depth: 1, body }).then(rr => ({ rr, x })).catch(() => null)));
      res2.forEach(o => { if (o && o.rr && o.rr.status < 400) take(o.rr.text, o.x); });
      const out = { configured: true, calName: c.calName, calColor: c.calColor, user: c.user, fetchedAt: new Date().toISOString(), events };
      setC({ at: Date.now(), data: out, p: null });
      return out;
    } catch (e) {
      return { configured: true, calName: c.calName, error: String(e && e.message || e).slice(0, 160), events: (C.data && C.data.events) || [] };
    } finally { C.p = null; }
  })();
  return C.p;
}
async function privateCalWrite(op, payload) {
  const c = icloudCfg();
  if (!c.user || !c.pass || !c.calUrl) throw new Error("not_configured");
  const ev = payload.event || {};
  if (op === "create") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.date || "")) throw new Error("bad_date");
    const uid = crypto.randomUUID().toUpperCase();
    const url = c.calUrl.replace(/\/?$/, "/") + uid + ".ics";
    const r = await dav("PUT", url, { user: c.user, pass: c.pass, body: buildIcs(ev, uid), headers: { "Content-Type": "text/calendar; charset=utf-8", "If-None-Match": "*" } });
    if (r.status >= 300) throw new Error("create_failed_" + r.status);
  } else if (op === "update") {
    const href = String(payload.href || ""); if (!href.startsWith("https://")) throw new Error("bad_href");
    const g = await dav("GET", href, { user: c.user, pass: c.pass });
    if (g.status >= 300) throw new Error("load_failed_" + g.status);
    if (/RRULE:/i.test(g.text)) throw new Error("recurring_readonly");
    // bestehende Termin-Daten (z. B. Erinnerungen) behalten, nur die bearbeiteten Felder ersetzen
    const unf = icsUnfold(g.text).split(/\r?\n/);
    const out = []; let inEv = false, depth = 0, uid = payload.uid || "";
    for (const line of unf) {
      if (/^BEGIN:VEVENT/i.test(line)) { inEv = true; depth = 0; out.push("__VEVENT__"); continue; }
      if (inEv) {
        if (/^BEGIN:/i.test(line)) depth++;
        if (/^END:VEVENT/i.test(line) && depth === 0) { inEv = false; continue; }
        if (/^END:/i.test(line)) { depth--; out.push(line); continue; }
        if (depth === 0) {
          if (/^UID:/i.test(line)) { uid = line.slice(4); continue; }
          if (/^(DTSTART|DTEND|DURATION|SUMMARY|LOCATION|DESCRIPTION|DTSTAMP|LAST-MODIFIED)[;:]/i.test(line)) continue;
          if (/^SEQUENCE:/i.test(line)) { out.push("SEQUENCE:" + ((+line.slice(9) || 0) + 1)); continue; }
        }
        out.push(line); continue;
      }
      out.push(line);
    }
    const vev = buildVevent(ev, uid || crypto.randomUUID());
    // VALARMs usw. (in out zwischen __VEVENT__ und dem nächsten Block) hinter die neuen Felder hängen
    const idx = out.indexOf("__VEVENT__");
    const rest = [];
    let j = idx + 1; while (j < out.length && !/^END:VCALENDAR/i.test(out[j]) && !/^BEGIN:VEVENT/i.test(out[j])) { rest.push(out[j]); j++; }
    const merged = out.slice(0, idx).concat(vev.slice(0, -1), rest.filter(l => l !== "__VEVENT__"), ["END:VEVENT"], out.slice(j));
    const r = await dav("PUT", href, { user: c.user, pass: c.pass, body: merged.join("\r\n") + "\r\n", headers: { "Content-Type": "text/calendar; charset=utf-8", "If-Match": g.etag || payload.etag || "*" } });
    if (r.status >= 300) throw new Error(r.status === 412 ? "changed_elsewhere" : "update_failed_" + r.status);
  } else if (op === "delete") {
    const href = String(payload.href || ""); if (!href.startsWith("https://")) throw new Error("bad_href");
    if (payload.recurring) throw new Error("recurring_readonly");
    const r = await dav("DELETE", href, { user: c.user, pass: c.pass, headers: payload.etag ? { "If-Match": payload.etag } : {} });
    if (r.status >= 300 && r.status !== 404) throw new Error(r.status === 412 ? "changed_elsewhere" : "delete_failed_" + r.status);
  } else throw new Error("bad_op");
  return privateCalendar(true);
}

// short = nur −7 … +60 Tage (Cockpit/Heute); ist der volle Stand frisch, wird er mitbenutzt
function privateCalQuick(short) {
  const c = icloudCfg(); if (!c.user || !c.pass || !c.calUrl) return Promise.resolve({ configured: false, events: [] });
  if (short && PRIV_CACHE.data && Date.now() - PRIV_CACHE.at < PRIV_TTL) return Promise.resolve(PRIV_CACHE.data);
  const C = short ? PRIV_SHORT : PRIV_CACHE;
  if (C.data) { if (Date.now() - C.at > PRIV_TTL) privateCalendar(false, short).catch(() => {}); return Promise.resolve(C.data); }
  return Promise.race([privateCalendar(false, short), new Promise(r => setTimeout(() => r(null), 7000))]);
}
// Kalender-Termine (Outlook/CalDAV) über die Mail-API, falls dort ein CalDAV-Server konfiguriert ist.
async function calendarEvents() {
  if (!MAIL.url || !MAIL.token) return null;
  const calUrl = MAIL.url.replace(/\/api\/mails.*$/, "/api/calendar");
  const d = await getJSON(calUrl, MAIL.token);
  if (!d || d.error || !Array.isArray(d.events)) return null;
  return d;
}
// ── Cloudflare: aktive Websites (Zonen) + Status + Insights ──
let SITES_CACHE = { at: 0, data: null };
async function cfGet(pathq) {
  if (!CF.token) return null;
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 8000);
  try { const r = await fetch("https://api.cloudflare.com/client/v4" + pathq, { headers: { Authorization: "Bearer " + CF.token }, signal: ctrl.signal }); return await r.json(); }
  catch (e) { return null; } finally { clearTimeout(t); }
}
async function cfSend(method, pathq, body) {
  if (!CF.token) return null;
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 10000);
  try { const r = await fetch("https://api.cloudflare.com/client/v4" + pathq, { method, headers: { Authorization: "Bearer " + CF.token, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal }); return await r.json(); }
  catch (e) { return { success: false, errors: [{ message: e.message }] }; } finally { clearTimeout(t); }
}
// Cloudflare Web Analytics (Wunsch Simon 02.11.2026: echte Besucher + Herkunft, ohne Cookies): je aktiver Zone eine RUM-Site mit Auto-Install
// (Cloudflare fügt das Skript selbst ein – an den Websites ändert sich nichts). Nur auf Simons Klick bzw. Aufruf; vorhandene Sites bleiben.
async function rumSetup() {
  const zj = await cfGet("/zones?status=active&per_page=50"); const zones = (zj && zj.result) || []; if (!zones.length) throw new Error((zj && zj.errors && zj.errors[0] && zj.errors[0].message) || "keine Zonen");
  const acc = zones[0].account && zones[0].account.id, out = [];
  const lj = await cfGet("/accounts/" + acc + "/rum/site_info/list?per_page=100"); if (!lj || !lj.success) throw new Error("Web Analytics nicht erlaubt: " + ((lj && lj.errors && lj.errors[0] && lj.errors[0].message) || "keine Antwort") + " – der Cloudflare-Schlüssel braucht die Berechtigung „Account · Account Analytics/Web Analytics: Bearbeiten“");
  const have = new Set(((lj.result) || []).map(x => x.ruleset && x.ruleset.zone_tag || x.zone_tag).filter(Boolean));
  for (const z of zones) {
    if (have.has(z.id)) { out.push({ zone: z.name, status: "schon aktiv" }); continue; }
    const r = await cfSend("POST", "/accounts/" + acc + "/rum/site_info", { zone_tag: z.id, auto_install: true });
    out.push({ zone: z.name, status: r && r.success ? "aktiviert" : "Fehler: " + String((r && r.errors && r.errors[0] && r.errors[0].message) || "unbekannt").slice(0, 160) });
  }
  return { account: acc, zones: out };
}
async function cfGraphQL(query, variables) {
  if (!CF.token) return null;
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 10000);
  try { const r = await fetch("https://api.cloudflare.com/client/v4/graphql", { method: "POST", headers: { Authorization: "Bearer " + CF.token, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }), signal: ctrl.signal }); return await r.json(); }
  catch (e) { return null; } finally { clearTimeout(t); }
}
// Echte Seitenaufrufe (Wunsch Simon 01.11.2026): Cloudflare-Rohdaten je Tag – nur GET-HTML mit Status 200 von Besuchern (requestSource eyeball),
// ohne Cockpit (/admin), ohne Bots/Vorschauen/Skripte (Browserkennung) und ohne unsere eigenen Prüf-Abrufe (fs-research, HeadlessChrome).
// Getrennt: Hauptseite vs. Druckshop (/print…). Kein Tracking auf den Seiten – nur die Zugriffe, die Cloudflare ohnehin sieht.
const VISIT_BOT = /bot|crawl|spider|slurp|preview|externalhit|facebookcatalog|monitor|uptime|pingdom|statuscake|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|curl|wget|python|node|axios|go-http|java\/|okhttp|libwww|httpclient|fs-research|feedfetcher|validator|checker|scan|probe|semrush|ahrefs|majestic|mj12|dotbot|petal|yandex|baidu|bytespider|gptbot|chatgpt|claude|anthropic|perplexity|ccbot|amazonbot|applebot|google|bing|duckduck|whatsapp|telegram|skype|discord|slack|^$/i;
async function siteVisits(host, from, to) {
  const zj = await cfGet("/zones?name=" + encodeURIComponent(host)); const z = zj && zj.success && zj.result && zj.result[0]; if (!z) throw new Error("Cloudflare-Zone " + host + " nicht gefunden");
  const q = 'query($zt:String!,$a:Time!,$b:Time!,$h:[String!]){viewer{zones(filter:{zoneTag:$zt}){httpRequestsAdaptiveGroups(limit:10000,filter:{datetime_geq:$a,datetime_lt:$b,requestSource:"eyeball",edgeResponseContentTypeName:"html",clientRequestHTTPMethodName:"GET",edgeResponseStatus:200,clientRequestHTTPHost_in:$h}){count dimensions{clientRequestPath userAgent}}}}}';
  const days = [], out = { host, from, to, main: 0, print: 0, bots: 0, admin: 0, days: [], top: {}, errors: [] };
  for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= to; d = new Date(d.getTime() + 864e5)) days.push(d.toISOString().slice(0, 10));
  for (const day of days) {
    const a = new Date(day + "T00:00:00+01:00"), b = new Date(a.getTime() + 864e5), row = { date: day, main: 0, print: 0, bots: 0 };   // Kalendertag Wien (Winterzeit)
    const j = await cfGraphQL(q, { zt: z.id, a: a.toISOString(), b: b.toISOString(), h: [host, "www." + host] });
    const gs = j && j.data && j.data.viewer && j.data.viewer.zones && j.data.viewer.zones[0] && j.data.viewer.zones[0].httpRequestsAdaptiveGroups;
    if (!Array.isArray(gs)) { out.errors.push(day + ": " + String((j && j.errors && j.errors[0] && j.errors[0].message) || "keine Daten").slice(0, 160)); out.days.push(row); continue; }
    gs.forEach(g => { const p = String(g.dimensions.clientRequestPath || "/"), ua = String(g.dimensions.userAgent || ""), n = +g.count || 0;
      if (/^\/admin(\/|$)/.test(p)) { out.admin += n; return; }
      if (VISIT_BOT.test(ua)) { row.bots += n; return; }
      const k = /^\/print(\/|$)/.test(p) ? "print" : "main"; row[k] += n; out.top[p] = (out.top[p] || 0) + n; });
    out.main += row.main; out.print += row.print; out.bots += row.bots; out.days.push(row);
  }
  out.top = Object.keys(out.top).sort((x, y) => out.top[y] - out.top[x]).slice(0, 25).map(k => [k, out.top[k]]);
  return out;
}
// Echte Seitenaufrufe ALLER Websites (Wunsch Simon 01.11.2026): letzte 7 Kalendertage (Wien, inkl. heute), je Tag eine Abfrage für bis zu 10 Zonen,
// gleiche Regeln wie siteVisits (HTML-GET 200 von Besuchern, ohne Bots/Vorschauen/eigene Prüfungen, ohne /admin bzw. WordPress-Login). 3 h gemerkt, im Hintergrund.
let VIEWS = { at: 0, data: null, p: null };
const viennaDay = d => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Vienna" }).format(d);
function viennaStart(day) { for (const o of ["+01:00", "+02:00"]) { const t = new Date(day + "T00:00:00" + o); if (viennaDay(t) === day && viennaDay(new Date(t.getTime() - 1)) !== day) return t; } return new Date(day + "T00:00:00+01:00"); }
// Herkunft eines Besuchs aus der Verweis-Domain: KI-Assistenten, Google, andere Suchmaschinen, Social Media, andere Websites, ohne Verweis = direkt/App
function visitSource(ref) {
  if (!ref) return "direkt";
  if (/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com|you\.com|phind\.com|meta\.ai|mistral\.ai|deepseek\.com)$/.test(ref)) return "ki";
  if (/(^|\.)google\.[a-z.]+$/.test(ref)) return "google";
  if (/(^|\.)(bing\.com|duckduckgo\.com|ecosia\.org|yahoo\.com|qwant\.com|startpage\.com|search\.brave\.com|yandex\.[a-z]+|baidu\.com)$/.test(ref)) return "suche";
  if (/(^|\.)(facebook\.com|fb\.com|instagram\.com|t\.co|x\.com|twitter\.com|linkedin\.com|lnkd\.in|tiktok\.com|pinterest\.[a-z.]+|youtube\.com|whatsapp\.com|threads\.net|reddit\.com|snapchat\.com)$/.test(ref)) return "social";
  return "web";
}
async function buildSiteViews(zones) {
  const days = []; for (let i = 6; i >= 0; i--) days.push(viennaDay(new Date(Date.now() - i * 864e5)));
  const by = {}; zones.forEach(z => { by[z.id] = { name: z.name, views: 0, print: 0, bots: 0, days: days.map(() => 0), ok: false, src: {}, refs: {}, geo: {}, asn: {} }; });
  // Herkunft (Wunsch Simon 02.11.2026): eigene Abfrage ohne Pfad (weniger Gruppen) – Verweis-Domain (Referer) und Land; Klicks innerhalb der eigenen Website zählen nicht
  const q2 = 'query($tags:[String!],$a:Time!,$b:Time!){viewer{zones(filter:{zoneTag_in:$tags}){zoneTag httpRequestsAdaptiveGroups(limit:10000,filter:{datetime_geq:$a,datetime_lt:$b,requestSource:"eyeball",edgeResponseContentTypeName:"html",clientRequestHTTPMethodName:"GET",edgeResponseStatus:200}){count dimensions{clientCountryName userAgent}}}}}';
  const q = 'query($tags:[String!],$a:Time!,$b:Time!){viewer{zones(filter:{zoneTag_in:$tags}){zoneTag httpRequestsAdaptiveGroups(limit:10000,filter:{datetime_geq:$a,datetime_lt:$b,requestSource:"eyeball",edgeResponseContentTypeName:"html",clientRequestHTTPMethodName:"GET",edgeResponseStatus:200}){count dimensions{clientRequestPath userAgent}}}}}';
  for (let di = 0; di < days.length; di++) {
    const a = viennaStart(days[di]), b = di < days.length - 1 ? viennaStart(days[di + 1]) : new Date(a.getTime() + 864e5);
    for (let i = 0; i < zones.length; i += 10) {
      const chunk = zones.slice(i, i + 10), j = await cfGraphQL(q, { tags: chunk.map(z => z.id), a: a.toISOString(), b: b.toISOString() });
      const zs = j && j.data && j.data.viewer && j.data.viewer.zones; if (!Array.isArray(zs)) continue;
      zs.forEach(zz => { const v = by[zz.zoneTag]; if (!v) return; v.ok = true;
        (zz.httpRequestsAdaptiveGroups || []).forEach(g => { const p = String(g.dimensions.clientRequestPath || "/"), n = +g.count || 0;
          if (/^\/(admin|wp-admin|wp-login\.php)(\/|$)/.test(p)) return;
          if (VISIT_BOT.test(String(g.dimensions.userAgent || ""))) { v.bots += n; return; }
          v.views += n; v.days[di] += n; if (/^\/print(\/|$)/.test(p)) v.print += n; }); });
      const j2 = await cfGraphQL(q2, { tags: chunk.map(z => z.id), a: a.toISOString(), b: b.toISOString() }).catch(() => null);
      const z2 = j2 && j2.data && j2.data.viewer && j2.data.viewer.zones; if (!Array.isArray(z2)) { console.log("Herkunft (Cloudflare):", String((j2 && j2.errors && j2.errors[0] && j2.errors[0].message) || "keine Daten").slice(0, 300)); continue; }
      z2.forEach(zz => { const v = by[zz.zoneTag]; if (!v) return;
        (zz.httpRequestsAdaptiveGroups || []).forEach(g => { const d = g.dimensions || {}, n = +g.count || 0; if (VISIT_BOT.test(String(d.userAgent || ""))) return;
          // Verweis-Domain (clientRefererHost) gibt es im Cloudflare-Gratistarif nicht – nur Länder; Herkunft dafür über visitSource, sobald eine Quelle sie liefert
          const cc = String(d.clientCountryName || ""); if (cc) v.geo[cc] = (v.geo[cc] || 0) + n; }); });
    }
  }
  const top = (o, k) => Object.keys(o).sort((x, y) => o[y] - o[x]).slice(0, k).map(x => [x, o[x]]);
  const byName = {}; Object.keys(by).forEach(id => { const v = by[id]; if (v.ok) byName[v.name] = { views: v.views, print: v.print || undefined, bots: v.bots, days: v.days, src: v.src, refs: top(v.refs, 8), geo: top(v.geo, 6), asn: top(v.asn, 12) }; });
  return { at: new Date().toISOString(), days, byName };
}
function applyViews(d) {   // Aufrufe in den Websites-Stand übernehmen (ohne Cloudflare neu zu fragen)
  const V = VIEWS.data; if (!d || !Array.isArray(d.sites) || !V) return d;
  let tot = 0, any = false; const src = {}; d.sites.forEach(x => { const v = V.byName[x.name]; if (v) { x.views7d = v.views; x.viewsDays = v.days; if (v.print) x.print7d = v.print; tot += v.views; any = true;
    if (v.src) { x.src7d = v.src; x.refs7d = v.refs; x.geo7d = v.geo; x.asn7d = v.asn; Object.keys(v.src).forEach(k => { src[k] = (src[k] || 0) + v.src[k]; }); } } });
  if (any && d.totals) { d.totals.views7d = tot; d.totals.viewsAt = V.at; d.totals.viewsDays = V.days; d.totals.src7d = src; }
  return d;
}
function refreshViews(zones) {
  if (VIEWS.p || (VIEWS.data && Date.now() - VIEWS.at < 3 * 3600e3)) return VIEWS.p || Promise.resolve(VIEWS.data);
  VIEWS.p = buildSiteViews(zones).then(v => { VIEWS = { at: Date.now(), data: v, p: null }; if (SITES_CACHE.data) applyViews(SITES_CACHE.data); return v; })
    .catch(e => { console.log("Seitenaufrufe:", e.message); VIEWS.p = null; VIEWS.at = Date.now() - 2.5 * 3600e3; return VIEWS.data; });   // Fehler: in 30 min erneut
  return VIEWS.p;
}
async function pingSite(host) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 7000); const t0 = Date.now();
  try {
    let r = await fetch("https://" + host + "/", { method: "HEAD", redirect: "follow", signal: ctrl.signal });
    if (r.status === 405 || r.status === 501) r = await fetch("https://" + host + "/", { method: "GET", redirect: "follow", signal: ctrl.signal });
    return { up: r.status < 500, status: r.status, ms: Date.now() - t0 };
  } catch (e) { return { up: false, status: 0, ms: Date.now() - t0 }; } finally { clearTimeout(t); }
}
// Schnell: EIN GraphQL-Request für alle Zonen, Pings parallel, Ergebnis im Hintergrund frisch halten.
let SITES_BUSY = null, ADMIN_SEEN = Date.now();
async function buildSitesSnapshot() {
  const zj = await cfGet("/zones?status=active&per_page=200");
  if (!zj || !zj.success || !Array.isArray(zj.result)) {
    // wie keepRailway: alten Stand zeigen, aber als veraltet markieren (cfStale = Stand von, cfError = Grund) – sonst fiel ein abgelaufener Schlüssel nie auf
    const er = zj && Array.isArray(zj.errors) && zj.errors[0], error = !zj ? "Cloudflare nicht erreichbar" : er ? "Cloudflare meldet: " + String(er.message || er.code || "Fehler").slice(0, 120) : "Cloudflare-Antwort ohne Zonen";
    if (SITES_CACHE.data) return Object.assign({}, SITES_CACHE.data, { cfStale: SITES_CACHE.data.cfStale || SITES_CACHE.data.fetchedAt, cfError: error });
    return { fetchedAt: new Date().toISOString(), configured: true, error: "cf_zones_failed", cfError: error, totals: {}, sites: [] };
  }
  const zones = zj.result.map(z => ({ id: z.id, name: z.name }));
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const until = new Date().toISOString().slice(0, 10);
  const perZone = {}; zones.forEach(z => { perZone[z.id] = { requests: 0, threats: 0, bytes: 0, uniques: 0 }; });
  const gqAll = 'query($tags:[String!],$s:String!,$u:String!){viewer{zones(filter:{zoneTag_in:$tags}){zoneTag httpRequests1dGroups(limit:10,filter:{date_geq:$s,date_leq:$u}){sum{requests threats bytes}uniq{uniques}}}}}';
  const gqOne = 'query($zt:String!,$s:String!,$u:String!){viewer{zones(filter:{zoneTag:$zt}){zoneTag httpRequests1dGroups(limit:10,filter:{date_geq:$s,date_leq:$u}){sum{requests threats bytes}uniq{uniques}}}}}';
  function eat(zs) { (zs || []).forEach(zz => { const pz = perZone[zz.zoneTag]; if (!pz) return; (zz.httpRequests1dGroups || []).forEach(g => { pz.requests += g.sum.requests || 0; pz.threats += g.sum.threats || 0; pz.bytes += g.sum.bytes || 0; pz.uniques += (g.uniq && g.uniq.uniques) || 0; }); }); }
  const [gj, pings] = await Promise.all([
    cfGraphQL(gqAll, { tags: zones.map(z => z.id), s: since, u: until }),
    Promise.all(zones.map(z => pingSite(z.name)))
  ]);
  let ok = false;
  try { if (gj && gj.data && gj.data.viewer && Array.isArray(gj.data.viewer.zones) && gj.data.viewer.zones.length) { eat(gj.data.viewer.zones); ok = true; } } catch (e) {}
  if (!ok) { // Fallback: einzeln (älteres Verhalten)
    await Promise.all(zones.map(async z => { const g1 = await cfGraphQL(gqOne, { zt: z.id, s: since, u: until }); try { eat(g1.data.viewer.zones); } catch (e) {} }));
  }
  const sites = zones.map((z, i) => ({ name: z.name, up: pings[i].up, status: pings[i].status, ms: pings[i].ms, requests7d: perZone[z.id].requests, threats7d: perZone[z.id].threats, uniques7d: perZone[z.id].uniques, bytes7d: perZone[z.id].bytes }))
    .sort((a, b) => (a.up === b.up ? a.name.localeCompare(b.name) : (a.up ? 1 : -1)));
  const totals = sites.reduce((t, s) => { t.sites++; if (s.up) t.online++; t.requests7d += s.requests7d; t.threats7d += s.threats7d; t.uniques7d += s.uniques7d; t.bytes7d += s.bytes7d || 0; return t; }, { sites: 0, online: 0, requests7d: 0, threats7d: 0, uniques7d: 0, bytes7d: 0 });
  let railway = null; try { railway = await railwaySnapshot(); } catch (e) { railway = { configured: !!RW.token, error: String(e && e.message || e), projects: [] }; }
  refreshViews(zones);   // echte Seitenaufrufe im Hintergrund (3 h gemerkt)
  return applyViews({ fetchedAt: new Date().toISOString(), configured: true, totals, sites, railway });
}
function refreshSites() {
  if (!CF.token && !RW.token) return Promise.resolve(null);
  if (SITES_BUSY) return SITES_BUSY;
  SITES_BUSY = (CF.token ? buildSitesSnapshot() : (async () => ({ fetchedAt: new Date().toISOString(), configured: false, totals: {}, sites: [], railway: await railwaySnapshot().catch(() => null) }))())
    .then(d => { if (d) SITES_CACHE = { at: Date.now(), data: keepRailway(d) }; return d && SITES_CACHE.data; })
    .catch(() => SITES_CACHE.data)
    .finally(() => { SITES_BUSY = null; });
  return SITES_BUSY;
}
// Railway antwortet nicht (Störung, Schlüssel abgelaufen): letzten guten Stand weiterverwenden – sonst fallen alle Websites auf „cf:“-Schlüssel
// zurück und die Verrechnungs-Einstellungen (gespeichert je „rw:Projekt“) wirken leer
const RW_LAST_FILE = path.join(DATA_DIR, "railway-last.json");
let RW_LAST = (() => { try { return JSON.parse(fs.readFileSync(RW_LAST_FILE, "utf8")); } catch (e) { return null; } })(), RW_ERR_LOG = 0;
function keepRailway(d) {
  const r = d && d.railway;
  if (r && r.projects && r.projects.length) { RW_LAST = { at: d.fetchedAt || new Date().toISOString(), railway: r }; try { fs.writeFileSync(RW_LAST_FILE, JSON.stringify(RW_LAST)); } catch (e) {} return d; }
  if (r && r.configured !== false && RW_LAST && RW_LAST.railway) {
    if (Date.now() - RW_ERR_LOG > 3600e3) { RW_ERR_LOG = Date.now(); console.error("Websites: Railway antwortet nicht (" + (r.error || "keine Projekte") + ") – nutze Stand vom " + RW_LAST.at); }
    return Object.assign({}, d, { railway: Object.assign({}, RW_LAST.railway, { stale: RW_LAST.at, staleError: r.error || "keine Projekte" }) });
  }
  if (r && r.configured !== false && Date.now() - RW_ERR_LOG > 3600e3) { RW_ERR_LOG = Date.now(); console.error("Websites: Railway liefert keine Projekte (" + (r.error || "leer") + ") – noch kein gespeicherter Stand"); }
  return d;
}
// ADMIN_SEEN setzen nur echte Cockpit-Anfragen (Simon 16.11.2026) – sonst hielten cockpitBuild/SEO-Tick die Hintergrund-Aktualisierung ewig am Laufen
async function sitesSnapshot(force) {
  if (!CF.token && !RW.token) return { fetchedAt: new Date().toISOString(), configured: false, totals: {}, sites: [], railway: { configured: false, projects: [] } };
  if (SITES_CACHE.data && !force) {
    if ((Date.now() - SITES_CACHE.at) > 10 * 60 * 1000) refreshSites();   // veraltet nach 10 min (Simon 16.11.2026, vorher 2 min): sofort alten Stand liefern, im Hintergrund neu holen
    return SITES_CACHE.data;
  }
  return (await refreshSites()) || SITES_CACHE.data || { fetchedAt: new Date().toISOString(), configured: true, error: "load_failed", totals: {}, sites: [] };
}
// Hintergrund: beim Start vorwärmen, danach alle 15 Min (nur solange die Admin in der letzten Stunde benutzt wurde; Simon 16.11.2026, vorher 5 Min)
setTimeout(() => { refreshSites(); }, 25000);   // erst nach dem Umschalten auf den neuen Container (sonst meldet sich die eigene Seite als offline)
setInterval(() => { if (Date.now() - ADMIN_SEEN < 60 * 60 * 1000) refreshSites(); }, 15 * 60 * 1000);

// ── Railway: alle Projekte mit Services, Deploy-Status und Domains ──
const RW = { token: process.env.RAILWAY_API_TOKEN || "", workspace: process.env.RAILWAY_WORKSPACE_ID || "1e0fd4ca-38db-4393-9b78-9e418fca8445" };
async function rwGQL(query, variables) {
  if (!RW.token) return null;
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch("https://backboard.railway.com/graphql/v2", { method: "POST", headers: { Authorization: "Bearer " + RW.token, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }), signal: ctrl.signal });
    return await r.json();
  } catch (e) { return { errors: [{ message: String(e && e.message || e) }] }; } finally { clearTimeout(t); }
}
const RW_PROJ_FIELDS = 'id name description updatedAt environments{edges{node{id name serviceInstances{edges{node{serviceId serviceName source{repo image} latestDeployment{id status createdAt} domains{serviceDomains{domain} customDomains{domain}}}}}}}}';
const RW_PROJ_FIELDS_LITE = 'id name description updatedAt environments{edges{node{id name serviceInstances{edges{node{serviceId serviceName latestDeployment{id status createdAt}}}}}}}';
async function railwaySnapshot() {
  if (!RW.token) return { configured: false, projects: [] };
  let list = null, err = null;
  for (const fields of [RW_PROJ_FIELDS, RW_PROJ_FIELDS_LITE]) {
    const q = 'query($w:String){projects(workspaceId:$w,first:100){edges{node{' + fields + '}}}}';
    let j = await rwGQL(q, { w: RW.workspace || null });
    if (!(j && j.data && j.data.projects)) j = await rwGQL('query{projects(first:100){edges{node{' + fields + '}}}}', {});
    if (j && j.data && j.data.projects) { list = j.data.projects.edges.map(e => e.node); break; }
    err = (j && j.errors && j.errors[0] && j.errors[0].message) || "railway_failed";
  }
  if (!list) return { configured: true, error: err, projects: [] };
  const rank = { FAILED: 5, CRASHED: 5, BUILDING: 3, DEPLOYING: 3, INITIALIZING: 3, QUEUED: 3, WAITING: 3, SLEEPING: 1, SUCCESS: 0, REMOVED: 0, SKIPPED: 0 };
  const projects = list.map(p => {
    const envs = (p.environments && p.environments.edges || []).map(e => e.node);
    const env = envs.find(e => e.name === "production") || envs[0] || { serviceInstances: { edges: [] } };
    const services = (env.serviceInstances && env.serviceInstances.edges || []).map(e => e.node).map(si => {
      const d = si.latestDeployment || {};
      const doms = si.domains || {};
      return { id: si.serviceId, name: si.serviceName, status: d.status || "NONE", deployedAt: d.createdAt || null,
        db: !!(si.source && si.source.image && /postgres|mysql|redis|mongo/i.test(si.source.image)) || /postgres|mysql|redis|mongo/i.test(si.serviceName || ""),
        repo: (si.source && si.source.repo) || "",
        customDomains: (doms.customDomains || []).map(x => x.domain), railwayDomains: (doms.serviceDomains || []).map(x => x.domain) };
    });
    let worst = "SUCCESS", lastDeploy = null;
    services.forEach(sv => { if ((rank[sv.status] || 0) > (rank[worst] || 0)) worst = sv.status; if (sv.deployedAt && (!lastDeploy || sv.deployedAt > lastDeploy)) lastDeploy = sv.deployedAt; });
    if (!services.length) worst = "EMPTY";
    const domains = []; services.forEach(sv => sv.customDomains.forEach(d => { if (domains.indexOf(d) < 0) domains.push(d); }));
    const rdomains = []; services.forEach(sv => sv.railwayDomains.forEach(d => { if (rdomains.indexOf(d) < 0) rdomains.push(d); }));
    return { id: p.id, name: p.name, status: worst, lastDeploy, envId: env.id || null, services, domains, railwayDomains: rdomains };
  }).sort((a, b) => (b.lastDeploy || "").localeCompare(a.lastDeploy || ""));
  const totals = projects.reduce((t, p) => { t.projects++; t.services += p.services.length; if (p.status === "FAILED" || p.status === "CRASHED") t.failed++; else if (["BUILDING", "DEPLOYING", "INITIALIZING", "QUEUED", "WAITING"].indexOf(p.status) > -1) t.deploying++; else if (p.status === "SUCCESS") t.ok++; return t; }, { projects: 0, services: 0, ok: 0, failed: 0, deploying: 0 });
  return { configured: true, fetchedAt: new Date().toISOString(), totals, projects };
}
function adminPasskeyPage() {
  return adminLoginPage("").replace(/<form class="card"[\s\S]*<\/form>/, `<div class="card"><div class="logo">FS</div><h1>Bestätigen</h1><p>Mit Face ID, Touch ID oder deinem Passkey anmelden.</p><div class="err" id="e"></div><button type="button" id="go">Mit Passkey anmelden</button><p style="margin:14px 0 0"><a href="/admin/login" style="color:var(--mut)">Zurück zum Passwort</a></p></div>
<script>(function(){var u=function(s){s=s.replace(/-/g,"+").replace(/_/g,"/");var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;},e=function(b){var s="",a=new Uint8Array(b);for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");},E=document.getElementById("e"),B=document.getElementById("go");
function go(){E.textContent="";B.disabled=true;fetch("/admin/login/passkey/options",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:"{}"}).then(function(r){return r.json();}).then(function(j){if(!j.ok)throw new Error(j.error);var o=j.options;o.challenge=u(o.challenge);o.allowCredentials=o.allowCredentials.map(function(c){return {type:c.type,id:u(c.id)};});return navigator.credentials.get({publicKey:o});})
.then(function(c){return fetch("/admin/login/passkey/verify",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({id:c.id,clientDataJSON:e(c.response.clientDataJSON),authenticatorData:e(c.response.authenticatorData),signature:e(c.response.signature)})});}).then(function(r){return r.json();}).then(function(j){if(!j.ok)throw new Error(j.error);location.href="/admin";})
.catch(function(x){B.disabled=false;E.textContent=(x&&x.name==="NotAllowedError")?"Abgebrochen – bitte noch einmal.":((x&&x.message)||"Fehler");});}
B.onclick=go;if(window.PublicKeyCredential)setTimeout(go,300);else E.textContent="Dieser Browser unterstützt keine Passkeys.";})();</script>`);
}
function adminLoginPage(err) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>FS Cockpit — Anmelden</title><link rel="apple-touch-icon" href="/logos/cockpit-icon-180.png"><link rel="icon" type="image/png" href="/logos/cockpit-favicon.png"><link rel="manifest" href="/cockpit.webmanifest"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Cockpit"><meta name="theme-color" content="#0a0a0f">
<link href="/fonts/cockpit/fonts.css" rel="stylesheet">
<style>/* Look „Montafon Night“ wie im Cockpit (hell: „Montafon Day“) */
:root{color-scheme:dark;--bg:#0b0e14;--card:#121620;--line:#1f2533;--ink:#eef1f7;--mut:#8a93a8;--acc:#7b8bff;--on:#0b0e14;--bad:#f87171}
@media (prefers-color-scheme:light){:root{color-scheme:light;--bg:#f4f5f8;--card:#fff;--line:#e3e6ee;--ink:#11141b;--mut:#5f6778;--acc:#4f5bd5;--on:#fff;--bad:#c2364b}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);font-family:"Plus Jakarta Sans",-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink)}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:28px;width:min(340px,calc(100vw - 32px));box-sizing:border-box}
.logo{width:42px;height:42px;border-radius:12px;background:var(--acc);display:grid;place-items:center;color:var(--on);font-weight:800;font-size:14px;margin-bottom:16px}
h1{font-size:19px;margin:0 0 4px;letter-spacing:-.02em}p{font-size:13px;color:var(--mut);margin:0 0 18px}
input{width:100%;box-sizing:border-box;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:10px;padding:11px 12px;font:inherit;font-size:14px;margin-bottom:10px}
input:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 22%,transparent)}
button{width:100%;border:none;background:var(--acc);color:var(--on);border-radius:10px;padding:11px;font:inherit;font-weight:700;cursor:pointer}button:hover{filter:brightness(1.08)}
.err{color:var(--bad);font-size:12.5px;margin-bottom:10px}</style></head>
<body><form class="card" method="POST" action="/admin/login"><div class="logo">FS</div><h1>FS Cockpit</h1><p>Bitte anmelden.</p>
${err ? '<div class="err">' + err + "</div>" : ""}
<input type="password" name="password" placeholder="Passwort" autofocus autocomplete="current-password"><button type="submit">Anmelden</button></form></body></html>`;
}

// ── Buchhaltung: alles läuft über die eigene Buchhaltung (fin-local.js). Die frühere sevDesk-Verbindung ist entfernt.
// Nur die Tests hängen eine sevDesk-kompatible Attrappe an (SEVDESK_API_BASE auf 127.0.0.1) – in Betrieb nie.
const SEV_TEST = /^http:\/\/127\.0\.0\.1[:/]/.test(process.env.SEVDESK_API_BASE || "");
const SEV = { key: SEV_TEST ? (process.env.SEVDESK_API_KEY || "").trim() : "", src: SEV_TEST ? "test" : "", base: SEV_TEST ? process.env.SEVDESK_API_BASE.replace(/\/$/, "") : "", triedAt: 0, err: "" };
async function sevKey() { return SEV.key; }
const FINAPI_LEGACY = {};
const FINAPI_SEEN = { last: {}, bad: [] };   // für „Verbindungen“: letzter erfolgreicher Zugriff je Plattform, abgelehnte Zugriffe (Zeitpunkte, max. 50)
function finApiAuth(req) {
  const got = String(req.headers["authorization"] || req.headers["x-api-token"] || "").replace(/^Bearer\s+/i, "").trim();
  if (!got) return "";
  const ok = (exp, who) => { exp = String(exp || "").trim(); if (!exp || exp.length !== got.length) return ""; return crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(got)) ? who : ""; };
  // eigene fin-api-Tokens je Plattform (FINAPI_TOKEN_*); solange einer fehlt, gilt für diese Plattform übergangsweise noch der Statistik-Token
  const NEW = { kochdu: process.env.FINAPI_TOKEN_KOCHDU, blitzdings: process.env.FINAPI_TOKEN_BLITZDINGS, kantineur: process.env.FINAPI_TOKEN_KANTINEUR };
  const OLD = { blitzdings: [process.env.BLITZDINGS_COCKPIT_TOKEN, BLITZ.token], kochdu: [KOCHDU.token], kantineur: [KANTINEUR.token] };
  for (const who of Object.keys(NEW)) {
    if (String(NEW[who] || "").trim()) { if (ok(NEW[who], who)) return who; continue; }
    for (const t of OLD[who]) if (ok(t, who)) { if (!FINAPI_LEGACY[who]) { FINAPI_LEGACY[who] = 1; console.log("fin-api: " + who + " nutzt noch den Statistik-Token – FINAPI_TOKEN_" + who.toUpperCase() + " setzen"); } return who; }
  }
  return "";
}
function formNested(str) {   // a[b]=1&c=2 → {a:{b:"1"},c:"2"}
  const out = {};
  new URLSearchParams(str).forEach((v, k) => { const parts = k.replace(/\]/g, "").split("["); let cur = out; parts.forEach((pp, i) => { if (i === parts.length - 1) cur[pp] = v; else cur = cur[pp] = (cur[pp] && typeof cur[pp] === "object") ? cur[pp] : {}; }); });
  return out;
}
// Schnittstelle für die Plattformen (kochdu, Blitzdings, …): Sicherheitsprüfung 19.10.2026 – falsche Tokens gebremst,
// nie löschen, keine Einstellungen/Bankkonten/Buchungskategorien/Belege/Benutzer ändern, jeder Zugriff protokolliert.
// Freigabeliste je Plattform (Audit X2, 28.10.2026) statt Sperrliste: nur die Aufrufe, die die Plattform laut Vertrag braucht – für die alte
// UND die neue Plattform-Version (CONTRACT-fs-order §3, CONTRACT-der-kantineur §2, CONTRACT-blitzdings §5). Alles andere → 403 und Protokoll.
// [Methode, Pfad, Art]: "own" = nur Belege dieser Plattform, "list" = Suche nur mit einem der genannten Filter, Ergebnis nur eigene Belege.
const FINAPI_FAILS = hitCounter(2000, 3600000);
const FINAPI_ALLOW = {
  kochdu: [["GET", /^\/SevUser$/], ["GET", /^\/Contact$/], ["POST", /^\/Contact$/], ["POST", /^\/Contact\/\d+\/addAddress$/], ["POST", /^\/ContactAddress$/],
    ["POST", /^\/Invoice\/Factory\/saveInvoice$/, "save"], ["POST", /^\/CreditNote\/Factory\/saveCreditNote$/, "save"], ["PUT", /^\/Invoice\/\d+\/sendBy$/, "own"], ["POST", /^\/Invoice\/\d+\/sendViaEmail$/, "own"],
    ["GET", /^\/(Invoice|CreditNote)\/\d+$/, "own"], ["GET", /^\/(Invoice|CreditNote)$/, "list", ["platformRef", "contact[id]"]]],
  blitzdings: [["GET", /^\/SevUser$/], ["GET", /^\/Contact$/], ["POST", /^\/Contact$/], ["POST", /^\/ContactAddress$/], ["POST", /^\/CommunicationWay$/],
    ["GET", /^\/Invoice\/Factory\/getNextInvoiceNumber$/], ["POST", /^\/Invoice\/Factory\/saveInvoice$/, "save"], ["PUT", /^\/Invoice\/\d+\/enshrine$/, "own"], ["POST", /^\/Invoice\/\d+\/sendViaEmail$/, "own"]],
  kantineur: [["GET", /^\/Tools\/bookkeepingSystemVersion$/], ["GET", /^\/SevUser$/], ["GET", /^\/Contact\/\d+$/], ["POST", /^\/Contact$/], ["POST", /^\/Invoice\/Factory\/saveInvoice$/, "save"],
    ["POST", /^\/Invoice\/\d+\/sendViaEmail$/, "own"], ["GET", /^\/Invoice\/\d+$/, "own"], ["GET", /^\/Invoice$/, "list", ["customerInternalNote"]]],
};
// Beleg gehört der Plattform: beim Anlegen über die fin-api vermerkt (finApiSource) oder – ältere Belege – am Merkmal der Plattform
const FINAPI_MARK = {
  // A11: alte Auszahlungs-Gutschriften von fs-order („Auszahlung Online-Zahlungen MM/JJJJ“, ohne platformRef) am Fußtext der Plattform erkennen
  // („… abzueglich kochdu-Gebuehr … Automatischer Entwurf.“) – ein im Cockpit von Hand angelegter Beleg mit gleichem Kopf zählt nicht
  kochdu: o => /^kochdu:/.test(String(o.platformRef || "")) || /kochdu/i.test(String(o.header || "")) ||
    (/^\s*Auszahlung Online-Zahlungen \d{2}\/\d{4}\s*$/.test(String(o.header || "")) && /kochdu/i.test(String(o.footText || "")) && /Automatischer Entwurf/.test(String(o.footText || ""))),
  blitzdings: o => /^BD-/i.test(String(o.reference || "")) || /blitzdings|^\s*Buchung BD-/i.test(String(o.headText || "") + " " + String(o.header || "")),
  kantineur: o => /kantineur/i.test(String(o.headText || "") + " " + String(o.header || "")),   // „Vielen Dank für die Nutzung von Der Kantineur.“ (Mollie-ID allein reicht nicht – steht auch in Druckshop-Rechnungen)
};
function finApiOwns(who, o) { if (!o || typeof o !== "object") return false; const src = o.finApiSource || o.finApiWho; if (src) return src === who; return !!(FINAPI_MARK[who] && FINAPI_MARK[who](o)); }
const kindOf = rule => (rule && rule[2]) || "";
function finApiRule(who, method, fpath) { return (FINAPI_ALLOW[who] || []).find(r => r[0] === method && r[1].test(fpath)) || null; }
// Beleg nachschlagen: { doc } bzw. { err, notFound } – „nicht gefunden“ geht unverändert an die Plattform zurück (A5: fs-order erkennt
// gelöschte Belege an 400 „<Typ> nicht gefunden“ bzw. 404, CONTRACT-fs-order §3), andere Fehler ebenfalls wie bisher
async function finApiDoc(type, id) {
  try { const r = await sev("GET", "/" + type + "/" + id); const o = r && r.objects; return { doc: Array.isArray(o) ? o[0] || null : (o || null) }; }
  catch (e) { return { doc: null, err: e, notFound: e.status === 404 || (e.status === 400 && new RegExp("^" + type + " nicht gefunden", "i").test(String(e.message || ""))) }; }
}
// Anlegen/Überarbeiten über die fin-api (A6): nur Entwürfe der eigenen Plattform, Positionen nur dieses Belegs, Status/Nummer/Zahlung nur so,
// wie die Plattformen sie heute schicken (kochdu/Kantineur: Entwurf 100, Blitzdings: offen 200 mit Nummer aus getNextInvoiceNumber –
// alte und neue Versionen, CONTRACT-fs-order §3, CONTRACT-der-kantineur §2.2, CONTRACT-blitzdings §5), Gutschrift nur zu eigener Rechnung.
// Rückgabe: null = erlaubt, Text = Grund der Sperre, { err } = Fehler beim Nachschlagen (unverändert weitergeben), { bad } = ungültiger Aufruf.
async function finApiSaveCheck(who, fpath, body) {
  const k = /CreditNote/.test(fpath) ? "creditNote" : "invoice", T = k === "invoice" ? "Invoice" : "CreditNote", doc = body && body[k];
  if (!doc || typeof doc !== "object") return { bad: true };
  const ps = body[k + "PosSave"], pd = body[k + "PosDelete"];
  if ((ps != null && !Array.isArray(ps)) || (pd != null && !Array.isArray(pd))) return { bad: true };
  let cur = null;
  if (doc.id) {
    if (!/^\d+$/.test(String(doc.id).trim())) return "ungültige Beleg-ID";   // „1260x“ o. ä. nie auf eine andere ID kürzen (R3-9)
    const r = await finApiDoc(T, String(doc.id).trim()); if (r.err) return r;
    cur = r.doc; if (!finApiOwns(who, cur)) return "fremder Beleg";
    if (String(cur.status) !== "100" || cur.enshrined) return "Beleg ist kein Entwurf bzw. festgeschrieben";
  }
  doc.finApiSource = who; delete doc.finApiWho;   // Eigentum setzt der Server – auch beim Überarbeiten nie an eine andere Plattform übergeben (R4-6)
  const st = doc.status == null || doc.status === "" ? "100" : String(doc.status);
  if (st !== "100" && !(st === "200" && k === "invoice" && !cur && who === "blitzdings")) return "Status " + st;   // offen anlegen nur Blitzdings
  if (doc.paidAmount != null && doc.paidAmount !== "" && Math.abs(+doc.paidAmount || 0) > 0.004) return "paidAmount";
  if (doc.enshrined || doc.cancelled) return "Festschreiben/Storno nur über die dafür vorgesehenen Aufrufe";
  // nur normale Rechnungen: eine Stornorechnung (SR) bzw. ein Bezug (origin) auf einen fremden Beleg ließe diesen als storniert erscheinen
  if (k === "invoice" && doc.invoiceType != null && doc.invoiceType !== "" && String(doc.invoiceType) !== "RE") return "Rechnungsart " + doc.invoiceType;
  if (doc.origin) return "origin";
  const nrF = k === "invoice" ? "invoiceNumber" : "creditNoteNumber";
  if (doc[nrF] != null && String(doc[nrF]).trim()) {   // eigene Nummer nur Blitzdings (aus getNextInvoiceNumber): nicht vergeben, nicht über der nächsten freien
    const nr = String(doc[nrF]).trim(); if (who !== "blitzdings" || k !== "invoice") return "eigene Nummer";
    const ex = await sev("GET", "/" + T, { query: { [nrF]: nr, limit: 10 } }).catch(e => ({ err: e }));
    if (ex && ex.err) return { err: ex.err };
    if (((ex && ex.objects) || []).some(o => o && String(o[nrF] || "") === nr && (!cur || String(o.id) !== String(cur.id)))) return "Nummer schon vergeben";
    // R3-9: Format des Rechnungs-Nummernkreises (Präfix wie die nächste freie Nummer, sonst „RE-“), höchstens die nächste freie (ohne eigenen
    // Nummernkreis liefert getNextInvoiceNumber beim Reservieren und Nachsehen dieselbe Nummer) und nicht weit darunter (eben reserviert)
    const nx = await sev("GET", "/Invoice/Factory/getNextInvoiceNumber", { query: { invoiceType: "RE", useNextNumber: "false" } }).catch(() => null), nxs = nx && String(nx.objects || "");
    const mA = nr.match(/^(.*?)(\d+)$/), mB = nxs && nxs.match(/^(.*?)(\d+)$/);
    if (!mA || mA[1] !== (mB ? mB[1] : "RE-")) return "Nummer nicht im Format des Rechnungs-Nummernkreises";
    if (mB && +mA[2] > +mB[2]) return "Nummer über der nächsten freien (Lücke im Nummernkreis)";
    if (mB && +mA[2] < +mB[2] - 100) return "Nummer weit unter der nächsten freien (nicht reserviert)";
  }
  if (k === "creditNote" && doc.refSrcInvoice && (doc.refSrcInvoice.id || doc.refSrcInvoice.id === 0)) {
    if (!/^\d+$/.test(String(doc.refSrcInvoice.id).trim())) return "ungültige Rechnungs-ID";
    const r = await finApiDoc("Invoice", String(doc.refSrcInvoice.id).trim()); if (r.err && !r.notFound) return r;
    if (!finApiOwns(who, r.doc)) return "Gutschrift zu fremder Rechnung";
  }
  const ids = [].concat(ps || [], pd || []).filter(x => x && x.id != null && String(x.id) !== "").map(x => String(x.id));
  if (ids.length) {
    if (!cur) return "Positionen fremder Belege";
    const own = await sev("GET", "/" + T + "Pos", { query: { [k + "[id]"]: String(cur.id), limit: 1000 } }).catch(e => ({ err: e }));
    if (own && own.err) return { err: own.err };
    const mine = new Set(((own && own.objects) || []).map(x => String(x.id)));
    if (ids.some(id => !mine.has(id))) return "Positionen fremder Belege";
  }
  return null;
}
async function finApi(req, res, u, p) {
  const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
  const ip = clientIp(req);
  if (FINAPI_FAILS.count(ip, 900000) >= 10) return J(429, { error: { message: "too_many" } });
  const who = finApiAuth(req); if (!who) { FINAPI_FAILS.hit(ip, 100, 900000); FINAPI_SEEN.bad = FINAPI_SEEN.bad.concat([Date.now()]).slice(-50); console.log("fin-api: falscher Token"); return J(401, { error: { message: "unauthorized" } }); }
  FINAPI_SEEN.last[who] = new Date().toISOString();
  const fpath = p.slice("/fin-api/v1".length).replace(/\/+$/, ""), rule = req.method === "DELETE" ? null : finApiRule(who, req.method, fpath);
  const deny = why => { console.log("fin-api gesperrt", who, req.method, fpath.replace(/\d+/g, "{id}") + (why ? " (" + why + ")" : "")); req.resume(); return J(403, { error: { message: "forbidden" } }); };
  if (!rule) return deny("");
  let raw = ""; for await (const c of req) { raw += c; if (raw.length > 2000000) return J(413, { error: { message: "too_large" } }); }
  const ct = String(req.headers["content-type"] || "");
  let body; try { body = !raw ? undefined : /json/.test(ct) ? JSON.parse(raw) : /x-www-form-urlencoded/.test(ct) ? formNested(raw) : JSON.parse(raw); } catch (e) { return J(400, { error: { message: "bad_body" } }); }
  const query = {}; u.searchParams.forEach((v, k) => { if (k !== "token") query[k] = v; });
  // Kontakte, Adressen, Kommunikationswege werden nur neu angelegt: eine mitgeschickte ID (bzw. Kundennummer) würde einen fremden Kunden
  // überschreiben oder dessen Mail-Adresse umleiten (R3-4) – keine Plattform schickt sie, sie wird verworfen
  if (req.method === "POST" && !kindOf(rule) && body && typeof body === "object" && !Array.isArray(body)) ["id", "customerNumber", "finApiSource", "finApiWho"].forEach(k => { if (body[k] != null) { console.log("fin-api", who, "Feld „" + k + "“ verworfen", fpath.replace(/\d+/g, "{id}")); delete body[k]; } });
  const path = p.slice("/fin-api/v1".length);
  // Eigentum: Versand/Festschreiben/Lesen nur für Belege dieser Plattform; Entwurf überarbeiten nur, wenn er ihr gehört; neue Belege werden ihr zugeschrieben
  const docM = fpath.match(/^\/(Invoice|CreditNote)\/(\d+)/), kind = rule[2] || "";
  const errOut = r => J(r.err.status && r.err.status < 600 ? r.err.status : 500, { error: { message: String(r.err.message || r.err).slice(0, 300) } });
  if (kind === "own" && docM) { const r = await finApiDoc(docM[1], docM[2]); if (r.err) return errOut(r); if (!finApiOwns(who, r.doc)) return deny("fremder Beleg"); }
  if (kind === "save") { const deny2 = await finApiSaveCheck(who, fpath, body); if (deny2 && deny2.err) return errOut(deny2); if (deny2 && deny2.bad) return J(400, { error: { message: "bad_body" } }); if (deny2) return deny(deny2); }
  if (kind === "list" && !(rule[3] || []).some(f => query[f] != null && String(query[f]) !== "")) return deny("Suche ohne Filter");
  console.log("fin-api", who, req.method, path.replace(/\d+/g, "{id}"));   // jeder Zugriff, auch lesend (Grundlage für eine spätere Freigabeliste)
  try {
    const idem = await finApiIdem(who, req.method, path, req.headers["idempotency-key"], body, sev);   // X8: verlorene Antwort → keine zweite Rechnung
    if (idem) { console.log("fin-api", who, "Idempotency-Key: bestehende Rechnung", idem.objects.invoice.id); return J(200, idem); }
    const r = await sev(req.method, path, { query, body });
    if (kind === "list" && r && Array.isArray(r.objects)) r.objects = r.objects.filter(o => finApiOwns(who, o));
    if (req.method !== "GET") { SEV_CACHE.at = 0; if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale(); }   // nur veraltet (Simon 16.11.2026)
    if (who === "kochdu" && req.method === "POST") kochduContactSyncSoon();   // neuer Kunde/neue Rechnung von kochdu → fehlende Kontaktdaten nachtragen
    return J(200, r);
  } catch (e) { return J(e.status && e.status < 600 ? e.status : 500, { error: { message: String(e.message || e).slice(0, 300) } }); }
}
// Idempotency-Key bei neuen Rechnungen der Plattformen (Audit X8, CONTRACT-der-kantineur §2.3, CONTRACT-fs-order §3): Der Schlüssel wird mit
// der Rechnung gespeichert (finApiKey = Plattform:Schlüssel, fin-local übernimmt unbekannte Felder). Kommt derselbe Schlüssel von derselben
// Plattform noch einmal, gibt es die bestehende Rechnung zurück (gleiches Antwortformat, HTTP 200) statt einer zweiten. Ersatzweise für Kantineur:
// nicht stornierte Rechnung mit derselben Notiz „Mollie tr_…“. Ohne Header (ältere Plattform-Versionen) bleibt alles wie bisher.
async function finApiIdem(who, method, path, keyHeader, body, sevFn) {
  if (method !== "POST" || path !== "/Invoice/Factory/saveInvoice" || !body || typeof body !== "object" || !body.invoice || typeof body.invoice !== "object" || body.invoice.id) return null;
  const key = String(keyHeader || "").trim(); if (!key || key.length > 200 || !/^[\w:.\-]+$/.test(key)) return null;
  const tag = who + ":" + key;
  body.invoice.finApiKey = tag; body.invoice.finApiWho = who;
  const live = l => (Array.isArray(l) ? l : []).filter(i => i && String(i.invoiceType || "RE") === "RE" && !i.cancelled);
  let hit = live(((await sevFn("GET", "/Invoice", { query: { finApiKey: tag, limit: 50 } })) || {}).objects)[0];
  const note = String(body.invoice.customerInternalNote || "");
  if (!hit && who === "kantineur" && /^Mollie tr_[A-Za-z0-9]{4,40}$/.test(note)) hit = live(((await sevFn("GET", "/Invoice", { query: { customerInternalNote: note, limit: 50 } })) || {}).objects).filter(i => !i.finApiWho || i.finApiWho === who)[0];
  if (!hit) return null;
  const pos = await sevFn("GET", "/Invoice/" + hit.id + "/getPositions", { query: { limit: 100 } }).catch(() => ({ objects: [] }));
  return { objects: { invoice: hit, invoicePos: (pos && pos.objects) || [] } };
}
async function sev(method, path, opts) {
  if (FIN_STATE.local) return FIN_LOCAL.request(method, path, opts || {});
  return sevRemote(method, path, opts);   // nur Tests (Attrappe)
}
async function sevRemote(method, path, opts) {
  opts = opts || {};
  const key = await sevKey(); if (!key) { const e = new Error("sevdesk_not_configured"); e.status = 503; throw e; }
  const qs = opts.query ? new URLSearchParams(opts.query).toString() : "";
  const url = SEV.base + path + (qs ? (path.indexOf("?") > -1 ? "&" : "?") + qs : "");
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), opts.timeout || 25000);
  const headers = { Authorization: key, Accept: "application/json" };
  let body;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(opts.body); }
  try {
    const r = await fetch(url, { method, headers, body, signal: ctrl.signal });
    if (opts.binary && r.ok) {
      const ct = r.headers.get("content-type") || "";
      const buf = Buffer.from(await r.arrayBuffer());
      if (/json/i.test(ct)) { let jj = null; try { jj = JSON.parse(buf.toString("utf8")); } catch (e) {} return { json: jj, type: ct }; }
      return { buf, type: ct, disposition: r.headers.get("content-disposition") || "" };
    }
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) {}
    if (!r.ok) {
      const er = j && j.error; const msg = (er && (er.message || (typeof er === "string" ? er : ""))) || (j && j.message) || txt.slice(0, 300) || ("HTTP " + r.status);
      const e = new Error(String(msg)); e.status = r.status; throw e;
    }
    return j;
  } finally { clearTimeout(t); }
}

const SEV_USER = process.env.SEVDESK_USER_ID || "837373";   // Simon Felder (Ansprechpartner auf Rechnungen)
const SEV_COUNTRY_AT = 3;                                     // StaticCountry Österreich
function sevNum(v) { const n = parseFloat(v); return isFinite(n) ? n : 0; }
function sevDay(v) { if (!v) return null; const t = String(v); if (/^\d{9,11}$/.test(t)) return new Date(+t * 1000 + 12 * 3600e3).toISOString().slice(0, 10); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null; }   // ISO oder Unix-Zeitstempel
function sevName(c) { if (!c) return ""; return String(c.name || [c.surename, c.familyname].filter(Boolean).join(" ") || "").trim(); }
function sevDateDE(iso) { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "." + m[2] + "." + m[1] : iso; }
function viennaToday() { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Vienna" }).format(new Date()); }
function notePid(v) { const m = String(v || "").match(/(?:^|\s)Mollie\s+(tr_[A-Za-z0-9]{4,40})(?![A-Za-z0-9_])/); return m ? m[1] : undefined; }
// SEV_CACHE.at = 0 heißt „veraltet“; SEV_INV merkt den Zeitpunkt (Simon 16.11.2026: Serien-Änderungen bündeln, siehe sevSnapshot)
let SEV_INV = 0, SEV_T = null;
const SEV_CACHE = { _at: 0, data: null, p: null, get at() { return this._at; }, set at(v) { if (!v) SEV_INV = Date.now(); this._at = v; } };
let SEV_META = { at: 0, data: null };
// Vollständige Liste: eigene Buchhaltung liegt im Speicher → alles auf einmal, sonst seitenweise (sevAll)
function sevList(pth, q, max) {
  if (FIN_STATE.local) return sev("GET", pth, { query: Object.assign({}, q, { limit: 1000000 }), timeout: 40000 }).then(j => (j && j.objects) || []);
  return sevAll(pth, q, max);
}
// Druckshop-Rechnungen erkennen (print-shop.js invoiceIndex, dort 60 s zwischengespeichert). PRINT ist eine const weiter unten → nur im try (TDZ)
function printInvoiceIndex() {
  try { if (PRINT && typeof PRINT.invoiceIndex === "function") return withTimeout(PRINT.invoiceIndex(), 4000, {}).then(x => (x && typeof x === "object" ? x : {})); } catch (e) {}
  return Promise.resolve({});
}
/* Rechnung über einen Mollie-Zahlungslink bezahlt, Auszahlung aber noch offen (Simon 21.12.2026): Mollie meldet die Zahlung sofort (Webhook im Druckshop),
   der Umsatz kommt erst Tage später in die Buchhaltung. Bis dahin: Vermerk „bei Mollie bezahlt“, nicht fällig, kein Mahnvorschlag. Verbucht wird weiter erst
   mit dem Mollie-Abruf. Merker in FIN-Meta "molliepaid" { <Rechnungsnr>: { at, amount, id } }, gilt 30 Tage (danach wieder normal mahnbar). */
const MOLLIE_PAID = { at: 0, map: {} };
async function molliePaidMap(force) {
  if (!process.env.DATABASE_URL) return MOLLIE_PAID.map;
  if (!force && Date.now() - MOLLIE_PAID.at < 60000) return MOLLIE_PAID.map;
  try { await FIN.init(); const m = (await FIN.getMeta("molliepaid")) || {}; MOLLIE_PAID.map = m && typeof m === "object" ? m : {}; MOLLIE_PAID.at = Date.now(); } catch (e) {}
  return MOLLIE_PAID.map;
}
function molliePaidOf(nr, open) {
  const e = nr && MOLLIE_PAID.map[String(nr)]; if (!e || !e.at) return null;
  if (Date.now() - Date.parse(e.at) > 30 * 864e5) return null;
  if (open != null && (+e.amount || 0) < (+open || 0) - 0.005) return null;   // nur wenn der bezahlte Betrag den offenen deckt
  return { at: String(e.at), amount: +e.amount || 0, id: String(e.id || "") };
}
async function molliePaidMark(nr, info) {
  nr = String(nr || "").trim().slice(0, 40); const amount = Math.round((parseFloat(info && info.amount) || 0) * 100) / 100; if (!nr || !(amount > 0) || !process.env.DATABASE_URL) return false;
  const m = Object.assign({}, await molliePaidMap(true)); if (m[nr] && m[nr].id === String(info.id || "")) return false;
  Object.keys(m).forEach(k => { if (!m[k] || Date.now() - Date.parse(m[k].at) > 60 * 864e5) delete m[k]; });
  m[nr] = { at: String(info.at || new Date().toISOString()), amount, id: String(info.id || "").slice(0, 40) };
  await FIN.setMeta("molliepaid", m); MOLLIE_PAID.map = m; MOLLIE_PAID.at = Date.now(); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
  return true;
}
async function sevBuild() {
  const today = viennaToday(); await molliePaidMap();
  const [ver, invRaw, cas, tx, vou, txOpenRaw, vouDraftRaw, pidx, cnRaw] = await Promise.all([
    sev("GET", "/Tools/bookkeepingSystemVersion").catch(() => null),
    sevList("/Invoice", { embed: "contact" }, 30000),
    sev("GET", "/CheckAccount", { query: { limit: 100 } }),
    sev("GET", "/CheckAccountTransaction", { query: { limit: 300 } }).catch(() => ({ objects: [] })),
    sev("GET", "/Voucher", { query: { limit: 300 } }).catch(() => ({ objects: [] })),
    sevList("/CheckAccountTransaction", { status: 100 }, 30000).catch(() => null),   // Zähler „nicht zugeordnet“ aus allen Umsätzen
    sevList("/Voucher", { status: 50 }, 30000).catch(() => null),                    // Zähler Beleg-Entwürfe aus allen Belegen
    printInvoiceIndex(),
    sevList("/CreditNote", {}, 30000).catch(() => []),                                // Gutschriften zu Rechnungen (Abgleich: verrechnet abzüglich gutgeschrieben)
  ]);
  const creditBy = {}; (cnRaw || []).forEach(c => { const src = c && c.refSrcInvoice && c.refSrcInvoice.id; if (!src || String(c.status) === "100" || c.cancelled) return; creditBy[String(src)] = Math.round(((creditBy[String(src)] || 0) + Math.abs(sevNum(c.sumGross))) * 100) / 100; });
  const all = invRaw.filter(o => o.invoiceType !== "MA" && o.invoiceType !== "WKR").map(o => {   // WKR = Vorlage für wiederkehrende Rechnungen, keine Forderung
    const date = sevDay(o.invoiceDate), gross = sevNum(o.sumGross), paid = sevNum(o.paidAmount), status = parseInt(o.status, 10) || 0;
    let due = null;
    if (date) { const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + (parseInt(o.timeToPay, 10) || 0)); due = d.toISOString().slice(0, 10); }
    const open = (status === 200 || status === 750) ? Math.max(0, Math.round((gross - paid) * 100) / 100) : 0;
    return { id: String(o.id), nr: o.invoiceNumber || "", type: o.invoiceType || "RE", status, date, due, delivery: sevDay(o.deliveryDate),
      contact: sevName(o.contact), contactId: o.contact && o.contact.id ? String(o.contact.id) : "", header: o.header || "",
      ref: String(o.headText || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160),
      net: sevNum(o.sumNet), tax: sevNum(o.sumTax), gross, paid, open, credit: sevNum(o.creditOpen), payDate: sevDay(o.payDate), sent: !!o.sendDate, enshrined: !!o.enshrined, cancelled: !!o.cancelled, writtenOff: o.writtenOff ? { date: String(o.writtenOff.date || ""), amount: +o.writtenOff.amount || 0, reason: String(o.writtenOff.reason || "") } : undefined, stornoNr: o.cancelled && o.cancelledBy ? String(o.cancelledBy).slice(0, 60) : undefined, origin: o.origin && o.origin.id ? String(o.origin.id) : "", dunning: parseInt(o.dunningLevel, 10) || 0, feeOpen: sevNum(o.dunningFeeOpen),
      mpid: notePid(o.customerInternalNote),   // Kantineur: „Mollie tr_…“ in der Notiz → Zuordnung im Abgleich (KA-5)
      // Lastschrift (z. B. Kantineur-Abo über Mollie, Simon 07.11.2026): wird automatisch eingezogen – nie „fällig“, nie im Mahnlauf, bis die Zahlung zugeordnet ist
      sepa: /per\s+(SEPA-)?Lastschrift\s+(eingezogen|abgebucht)|wird\s+per\s+(SEPA-)?Lastschrift|SEPA-Lastschrift/i.test(String(o.footText || "") + " " + String(o.headText || "")) || undefined,
      mpaid: (open > 0.005 && molliePaidOf(o.invoiceNumber, open)) || undefined,   // über Zahlungslink bei Mollie bezahlt, Auszahlung offen → nicht fällig
      overdue: open > 0.005 && !!due && due < today && !molliePaidOf(o.invoiceNumber, open) && !/per\s+(SEPA-)?Lastschrift\s+(eingezogen|abgebucht)|wird\s+per\s+(SEPA-)?Lastschrift|SEPA-Lastschrift/i.test(String(o.footText || "") + " " + String(o.headText || "")) };
  }).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (parseInt(b.id, 10) - parseInt(a.id, 10)));
  // Storno: sevDesk setzt beim Original kein „storniert“ – erkennbar an der Stornorechnung (SR) mit origin = Original
  { const srOf = {}; all.forEach(i => { if (i.type === "SR" && i.origin) srOf[i.origin] = i.nr || true; }); all.forEach(i => { if (i.type !== "SR" && srOf[i.id]) { i.cancelled = true; i.stornoNr = srOf[i.id] === true ? "" : srOf[i.id]; i.overdue = false; } }); }
  // Herkunft Druckshop (src/printId/printNr) und Überzahlung (over = Guthaben des Kunden, nur Anzeige)
  all.forEach(i => { const px = pidx[i.id]; i.src = px ? "print" : ""; if (px) { i.printId = String(px.orderId || ""); i.printNr = String(px.nr || ""); }
    i.over = i.gross > 0 && !i.cancelled && (i.status === 750 || i.status === 1000) ? Math.max(0, Math.round((i.paid - i.gross) * 100) / 100) : 0; });
  // Simon 14.12.2026: letzte versendete Mahnung je Rechnung (Stufe, Datum, Nr.) – für die Mahnungen-Liste
  { const lastMa = {}; invRaw.forEach(o => { if (o.invoiceType !== "MA" || (parseInt(o.status, 10) || 0) === 100 || !o.origin || !o.origin.id) return; const k = String(o.origin.id), d = sevDay(o.sendDate) || sevDay(o.invoiceDate), lv = parseInt(o.dunningLevel, 10) || 0, cur = lastMa[k];
      if (!cur || lv > cur.level || (lv === cur.level && String(d) > String(cur.date))) lastMa[k] = { level: lv, date: d, nr: o.invoiceNumber || "", count: (cur ? cur.count : 0) + 1 }; else cur.count++; });
    all.forEach(i => { const m = lastMa[i.id]; if (m) { i.lastDun = m; if (m.level > i.dunning) i.dunning = m.level; } }); }
  all.forEach(i => { if (creditBy[i.id]) i.credited = creditBy[i.id]; });   // Gutschriften zur Rechnung (Abgleich: verrechnet abzüglich gutgeschrieben)
  // Ausgeliefert: neueste 600 + alle Entwürfe/offenen (ältere offene fehlten sonst überall); die vollständige Liste bleibt am Server (invoicesAll)
  const invoices = all.slice(0, 600).concat(all.slice(600).filter(i => i.status === 100 || i.status === 200 || i.status === 750));
  // Mahnungen (MA) im Entwurf: angelegt, aber nie versendet – nur lesen
  const invById = {}; all.forEach(i => { invById[i.id] = i; });
  const reminderDrafts = invRaw.filter(o => o.invoiceType === "MA" && (parseInt(o.status, 10) || 0) === 100).map(o => {
    const oid = o.origin && o.origin.id ? String(o.origin.id) : "", orig = invById[oid];
    return { id: String(o.id), nr: o.invoiceNumber || "", invoiceId: oid, invoiceNr: orig ? orig.nr : "", invoiceOpen: orig ? orig.open : 0, contact: sevName(o.contact) || (orig ? orig.contact : ""), contactId: o.contact && o.contact.id ? String(o.contact.id) : (orig ? orig.contactId : ""),
      level: parseInt(o.dunningLevel, 10) || 0, fee: sevNum(o.dunningFee), gross: sevNum(o.sumGross), date: sevDay(o.invoiceDate) };
  }).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (parseInt(b.id, 10) - parseInt(a.id, 10)));
  const accountsRaw = (cas && cas.objects || []).filter(a => String(a.status) !== "0");
  const balances = await Promise.all(accountsRaw.map(a => sev("GET", "/CheckAccount/" + a.id + "/getBalanceAtDate", { query: { date: today } }).then(j => sevNum(j && j.objects)).catch(() => null)));
  const accounts = accountsRaw.map((a, i) => ({ id: String(a.id), name: a.name || "Konto", type: a.type || "", importType: a.importType || "", isDefault: String(a.defaultAccount) === "1", balance: balances[i] }));
  const txAll = (tx && tx.objects || []).map(t => ({ id: String(t.id), date: sevDay(t.valueDate || t.entryDate), amount: sevNum(t.amount), name: t.payeePayerName || "", purpose: String(t.paymtPurpose || t.entryText || "").replace(/\s+/g, " ").trim().slice(0, 140), status: parseInt(t.status, 10) || 0, accountId: t.checkAccount && t.checkAccount.id ? String(t.checkAccount.id) : "" }))
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const vouchers = (vou && vou.objects || []).map(v => ({ id: String(v.id), date: sevDay(v.voucherDate), status: parseInt(v.status, 10) || 0, cd: v.creditDebit, gross: sevNum(v.sumGross), paid: sevNum(v.paidAmount), supplier: v.supplierName || "", desc: v.description || "" }));
  const txUnassigned = t => (parseInt(t.status, 10) || 0) === 100 && t.mollieType !== "application-fee";   // Connect-Provisionen laufen über die Monats-Sammelrechnung
  const autoBooked = FIN_STATE.local && process.env.DATABASE_URL ? await FIN_PROP.autoRecent(7).catch(() => []) : [];
  const out = { configured: true, source: SEV.src, local: !!FIN_STATE.local, autoBooked, version: ver && ver.objects && ver.objects.version || null, fetchedAt: new Date().toISOString(), today,
    invoices, reminderDrafts, accounts, transactions: txAll.slice(0, 120),
    unassigned: (txOpenRaw || (tx && tx.objects) || []).filter(txUnassigned).length,
    vouchers: { drafts: vouDraftRaw ? vouDraftRaw.filter(v => (parseInt(v.status, 10) || 0) === 50).length : vouchers.filter(v => v.status === 50).length, open: vouchers.filter(v => v.status === 100 && v.cd === "C").length,
      openSum: Math.round(vouchers.filter(v => v.status === 100 && v.cd === "C").reduce((s, v) => s + Math.max(0, v.gross - v.paid), 0) * 100) / 100,
      recent: vouchers.sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 12) } };
  // nur am Server: nicht aufzählbar → JSON.stringify und Object.assign lassen es weg (landet nie in einer Antwort)
  Object.defineProperty(out, "invoicesAll", { value: all, enumerable: false });
  return out;
}
async function sevSnapshot(force) {
  const C = SEV_CACHE, fresh = C.data && (Date.now() - C._at < 3 * 60 * 1000);
  if (fresh && !force) return C.data;
  // Simon 16.11.2026: nach Änderungen (oft ~20 kurz hintereinander) noch 5 s den letzten Stand liefern und erst danach EINMAL neu bauen
  if (!force && C.data && !C.p && Date.now() - SEV_INV < 5000) {
    if (!SEV_T) { SEV_T = setTimeout(() => { SEV_T = null; sevSnapshot().catch(() => {}); }, Math.max(100, 5000 - (Date.now() - SEV_INV) + 50)); if (SEV_T.unref) SEV_T.unref(); }
    return C.data;
  }
  if (!C.p) { const t0 = Date.now(); const pr = sevBuild().then(d => { C.data = d; C._at = t0 >= SEV_INV ? Date.now() : 0; C.p = null; return d; }).catch(e => { C.p = null; console.error("sevdesk snapshot:", e && e.message); throw e; }); pr.catch(() => {}); C.p = pr; }
  if (SEV_CACHE.data && !force) return SEV_CACHE.data;            // alte Daten sofort, neue im Hintergrund
  return SEV_CACHE.p;
}
async function sevMeta(force) {
  if (SEV_META.data && !force && Date.now() - SEV_META.at < 30 * 60 * 1000) return SEV_META.data;
  const [at, pos, ct] = await Promise.all([
    sev("GET", "/AccountingType", { query: { limit: 1000 } }),
    sev("GET", "/VoucherPos", { query: { limit: 300, embed: "accountingType" } }).catch(() => ({ objects: [] })),
    sevList("/Contact", { depth: 1 }, 30000).then(objects => ({ objects })).catch(() => ({ objects: [] })),   // alle Kontakte (früher max. 1000)
  ]);
  // Rechnungsdialog: Bestandskunden automatisch ausfüllen (Adresse, E-Mail, UID, Kunden-Nr.)
  const [ads, cws, ctry] = await Promise.all([
    sevAll("/ContactAddress", {}, 8000).catch(() => []),
    sevAll("/CommunicationWay", { type: "EMAIL" }, 12000).catch(() => []),
    sevCountries(),
  ]);
  const addrBy = {}, mailBy = {};
  ads.forEach(a => { const c = a && a.contact && a.contact.id; if (c != null && !addrBy[String(c)]) addrBy[String(c)] = a; });
  cws.filter(w => w && w.type === "EMAIL").sort((a, b) => (String(b.main) === "1" || b.main === true ? 1 : 0) - (String(a.main) === "1" || a.main === true ? 1 : 0))
    .forEach(w => { const c = w.contact && w.contact.id; if (c != null && !mailBy[String(c)] && w.value) mailBy[String(c)] = String(w.value); });
  const used = {};
  (pos && pos.objects || []).forEach(p => { const a = p.accountingType; if (a && a.id) used[a.id] = (used[a.id] || 0) + 1; });
  const skip = /^(rev|E|EQUITYIN|EQUITYOUT|TAX|VAT|VATIMPORT|VATINT|VATPAY)$/;
  const types = (at && at.objects || []).filter(a => String(a.active) !== "0" && String(a.hidden) !== "1" && String(a.status) === "100" && !skip.test(String(a.type || "")))
    .map(a => ({ id: String(a.id), name: a.name, used: used[a.id] || 0 }))
    .sort((a, b) => (b.used - a.used) || a.name.localeCompare(b.name, "de"));
  const contacts = (ct && ct.objects || []).map(c => {
    const id = String(c.id), a = addrBy[id], cid = a && a.country && a.country.id ? String(a.country.id) : "", co = cid && ctry.byId[cid];
    return { id, name: sevName(c), cat: c.category && c.category.id ? String(c.category.id) : "", nr: c.customerNumber ? String(c.customerNumber) : "",
      email: mailBy[id] || "", vat: c.vatNumber || "", street: a && a.street || "", zip: a && a.zip || "", city: a && a.city || "",
      country: co ? co.name : "", countryCode: co ? co.code.toUpperCase() : "" };
  }).filter(c => c.name).sort((a, b) => a.name.localeCompare(b.name, "de"));
  SEV_META = { at: Date.now(), data: { accountingTypes: types, contacts } };
  return SEV_META.data;
}
function sevNet(gross, rate) { return Math.round(gross / (1 + (rate || 0) / 100) * 100) / 100; }
// Preis einer Position (X3/A10): Bruttopreis maßgeblich nur, wo brutto eingegeben bzw. angeboten wird (Privatkunden, Mollie-, VALUERO-,
// Blitzdings-Beträge) – die Buchhaltung rechnet netto/USt cent-genau vom Brutto zurück. Netto eingegebene Positionen (priceNet: Firmenangebot,
// Website-Preise netto, KI-Angebot) bleiben netto-genau, sonst ändert sich das Netto bei Menge > 1 um Cents (7 × 10,04 → 70,29 statt 70,28).
function sevPosPrice(i, r) {
  const pn = i.priceNet === "" || i.priceNet == null ? NaN : parseFloat(i.priceNet), pg = parseFloat(i.priceGross);
  if (isFinite(pn)) return { price: Math.round(pn * 100) / 100 };
  return { price: sevNet(pg, r), priceGross: Math.round(pg * 100) / 100, grossPricing: true };
}
// sevDesk-Länder (StaticCountry) einmal laden: ISO-Code → ID; Fallback Österreich
let SEV_COUNTRIES = null;
const COUNTRY_NAMES = { at: "Österreich", de: "Deutschland", ch: "Schweiz", it: "Italien", li: "Liechtenstein", fr: "Frankreich", nl: "Niederlande", be: "Belgien", lu: "Luxemburg", es: "Spanien", pl: "Polen", cz: "Tschechien", sk: "Slowakei", hu: "Ungarn", si: "Slowenien", hr: "Kroatien", dk: "Dänemark", se: "Schweden", gb: "Vereinigtes Königreich", us: "USA" };
async function sevCountries() {   // { byCode: at→id, byName: österreich→code, byId: id→{code,name} }
  if (SEV_COUNTRIES) return SEV_COUNTRIES;
  const C = { byCode: {}, byName: {}, byId: {} };
  Object.keys(COUNTRY_NAMES).forEach(k => { C.byName[COUNTRY_NAMES[k].toLowerCase()] = k; });
  C.byName.austria = "at"; C.byName.germany = "de"; C.byName.switzerland = "ch"; C.byName.italy = "it";
  try {
    const j = await sev("GET", "/StaticCountry", { query: { limit: 1000 } });
    (j && j.objects || []).forEach(c => { if (!c || !c.code) return; const code = String(c.code).toLowerCase(), nm = String(c.name || COUNTRY_NAMES[code] || code.toUpperCase());
      C.byCode[code] = String(c.id); C.byId[String(c.id)] = { code, name: COUNTRY_NAMES[code] || nm }; if (c.name) C.byName[String(c.name).toLowerCase()] = code; if (c.nameEn) C.byName[String(c.nameEn).toLowerCase()] = code; });
    SEV_COUNTRIES = C;
  } catch (e) { C.byCode.at = String(SEV_COUNTRY_AT); C.byId[String(SEV_COUNTRY_AT)] = { code: "at", name: "Österreich" }; return C; }
  return C;
}
function countryCode(v, C) {
  v = String(v || "").trim().toLowerCase(); if (!v) return "at"; if (/^[a-z]{2}$/.test(v)) return v;
  if (C && C.byName[v]) return C.byName[v];
  return Object.keys(COUNTRY_NAMES).find(k => COUNTRY_NAMES[k].toLowerCase() === v) || "";
}
async function sevCountryId(v) {   // ISO-Code („DE“) oder Name („Deutschland“) → StaticCountry-ID; Fallback Österreich
  const C = await sevCountries(); const code = countryCode(v, C);
  if (!code || code === "at") return SEV_COUNTRY_AT;
  return C.byCode[code] || SEV_COUNTRY_AT;
}
// Anschrift auf der Rechnung aus Einzelfeldern: Name / z. H. / Straße / PLZ Ort / Land (Österreich weggelassen)
function sevAddressText(pl, name) {
  const street = String(pl.street || "").trim(), zip = String(pl.zip || "").trim(), city = String(pl.city || "").trim();
  if (!street && !zip && !city) return String(pl.address || name || "");
  const land = String(pl.country || "").trim(), code = countryCode(land, SEV_COUNTRIES);
  const landTxt = !land || code === "at" ? "" : (/^[a-z]{2}$/i.test(land) ? (COUNTRY_NAMES[land.toLowerCase()] || land.toUpperCase()) : land);
  return [name, pl.contactPerson ? "z. H. " + String(pl.contactPerson).trim() : "", street, [zip, city].filter(Boolean).join(" "), landTxt].filter(Boolean).join("\n");
}
function sevAddrOf(pl) { const a = { street: String(pl.street || "").trim().slice(0, 200), zip: String(pl.zip || "").trim().slice(0, 20), city: String(pl.city || "").trim().slice(0, 100) }; return a.street || a.zip || a.city ? a : null; }
async function sevAddContactAddress(contactId, addr, country) {
  if (!addr) return;
  let cat = null; try { cat = await SEV_OPS.addrCategory(); } catch (e) {}
  const body = { contact: { id: Number(contactId) || contactId, objectName: "Contact" }, street: addr.street, zip: addr.zip, city: addr.city, country: { id: Number(await sevCountryId(country)) || SEV_COUNTRY_AT, objectName: "StaticCountry" } };
  if (cat) body.category = { id: cat, objectName: "Category" };
  await sev("POST", "/ContactAddress", { body }).catch(e => console.error("ContactAddress:", e && e.message));
}
// Bestandskunde (per ID oder exakt gleichem Namen) → nichts anlegen; fehlt dort die Adresse, wird sie ergänzt.
// Neuer Kunde → Contact (Kategorie Kunde, Kunden-Nr. vergibt die Buchhaltung) + ContactAddress + E-Mail.
async function sevFindOrCreateContact(name, email, uid, pl) {
  pl = pl || {};
  const addr = sevAddrOf(pl);
  const meta = await sevMeta().catch(() => ({ contacts: [] }));
  const hit = pl.contactId ? (meta.contacts || []).find(c => c.id === String(pl.contactId)) || { id: String(pl.contactId), known: false }
    : (meta.contacts || []).find(c => c.name.toLowerCase() === String(name).trim().toLowerCase());
  if (hit) {
    if (addr && hit.known !== false && !hit.street && !hit.zip && !hit.city) { await sevAddContactAddress(hit.id, addr, pl.country); SEV_META.at = 0; }
    return hit.id;
  }
  const cbody = { name: String(name).trim(), category: { id: 3, objectName: "Category" }, status: 1000 };
  if (uid && /^[A-Z]{2}[A-Z0-9]{2,13}$/.test(String(uid).replace(/\s+/g, "").toUpperCase())) cbody.vatNumber = String(uid).replace(/\s+/g, "").toUpperCase();
  const cj = await sev("POST", "/Contact", { body: cbody });
  const id = String(cj && cj.objects && cj.objects.id || "");
  if (!id) throw new Error("contact_create_failed");
  if (email && /@/.test(email)) sev("POST", "/CommunicationWay", { body: { contact: { id, objectName: "Contact" }, type: "EMAIL", value: String(email).trim(), key: { id: 2, objectName: "CommunicationWayKey" }, main: true } }).catch(() => {});
  if (addr) await sevAddContactAddress(id, addr, pl.country);
  SEV_META.at = 0;
  return id;
}
async function sevCreateInvoice(pl) {
  const items = (Array.isArray(pl.items) ? pl.items : []).filter(i => i && String(i.name || "").trim() && isFinite(parseFloat(i.priceGross)));
  if (!items.length) throw new Error("keine_positionen");
  const name = String(pl.contactName || "").trim(); if (!name && !pl.contactId) throw new Error("kein_kunde");
  const contactId = await sevFindOrCreateContact(name, pl.email, pl.uid, pl);
  const countryId = await sevCountryId(pl.country);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(pl.invoiceDate || "") ? pl.invoiceDate : viennaToday();
  const delivery = /^\d{4}-\d{2}-\d{2}$/.test(pl.deliveryDate || "") ? pl.deliveryDate : date;
  const rate0 = parseFloat(items[0].taxRate); const taxRate = isFinite(rate0) ? rate0 : 20;
  const body = {
    invoice: { objectName: "Invoice", mapAll: true, invoiceDate: sevDateDE(date), deliveryDate: sevDateDE(delivery), header: String(pl.header || "Rechnung").slice(0, 200),
      headText: String(pl.headText || ""), footText: String(pl.footText || "Zahlbar innerhalb von 14 Tagen ohne Abzug."), timeToPay: parseInt(pl.timeToPay, 10) || 14,
      address: sevAddressText(pl, name), addressCountry: { id: countryId, objectName: "StaticCountry" },
      contact: { id: contactId, objectName: "Contact" }, contactPerson: { id: SEV_USER, objectName: "SevUser" },
      discount: 0, status: 100, taxRate: taxRate, taxText: "Umsatzsteuer " + taxRate + "%", taxType: "default", invoiceType: "RE", currency: "EUR", showNet: "1", smallSettlement: 0 },
    invoicePosSave: items.map((i, k) => { const r = isFinite(parseFloat(i.taxRate)) ? parseFloat(i.taxRate) : 20; const q = parseFloat(i.qty) || 1;
      const disc = Math.max(0, Math.min(100, parseFloat(i.discount) || 0));   // Rabatt je Position in % (z. B. aus Angebot/Schlussrechnung)
      // Bruttopreis maßgeblich (X3) außer bei netto eingegebenen Preisen (A10): sevPosPrice
      return Object.assign({ objectName: "InvoicePos", mapAll: true, positionNumber: k, quantity: q }, sevPosPrice(i, r), { name: String(i.name).slice(0, 250), text: String(i.text || ""), unity: { id: parseInt(i.unity, 10) > 0 ? parseInt(i.unity, 10) : 1, objectName: "Unity" }, taxRate: r }, disc ? { discount: disc } : {}); }),
    invoicePosDelete: null, takeDefaultAddress: false,
  };
  // Optional (KI-Rechnung): Steuerregel nach sevDesk Update 2.0 (z. B. Reverse Charge), Leistungszeitraum bis
  const rule = /^\d{1,2}$/.test(String(pl.taxRule || "")) ? String(pl.taxRule) : "";
  if (rule) { body.invoice.taxRule = { id: rule, objectName: "TaxRule" }; delete body.invoice.taxType; }
  else if (pl.taxType === "custom" && /^\d+$/.test(String(pl.taxSet || ""))) { body.invoice.taxType = "custom"; body.invoice.taxSet = { id: String(pl.taxSet), objectName: "TaxSet" }; }   // Update 1.0: eigene Steuerregel (z. B. Reverse Charge) beim Bearbeiten erhalten
  if (/^\d{4}-\d{2}-\d{2}$/.test(pl.deliveryDateUntil || "") && pl.deliveryDateUntil !== delivery) body.invoice.deliveryDateUntil = sevDateDE(pl.deliveryDateUntil);
  body.invoice.reference = String(pl.reference || "").trim().slice(0, 60);   // eigene Referenz (rechts oben auf dem PDF), leer = automatisch
  if (pl.id) await SEV_OPS.invoiceUpdateBody(pl, body);   // Entwurf bearbeiten: gleiche Rechnung, Positionen ersetzen
  const j = await sev("POST", "/Invoice/Factory/saveInvoice", { body, timeout: 40000 });
  const invo = j && j.objects && (j.objects.invoice || j.objects) || {};
  SEV_CACHE.at = 0;
  return { id: String(invo.id || ""), nr: invo.invoiceNumber || "", gross: sevNum(invo.sumGross), contactId: String(contactId || "") };   // contactId: Lead/Auftrag merken sich den Buchhaltungs-Kontakt
}
async function sevBook(pl) {
  const id = String(pl.id || "").replace(/\D/g, ""); if (!id) throw new Error("keine_rechnung");
  const amount = Math.round(parseFloat(pl.amount) * 100) / 100; if (!(amount > 0)) throw new Error("kein_betrag");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(pl.date || "") ? pl.date : viennaToday();
  const dt = { skonto: "CB", spesen: "MTC" }[String(pl.diffType || "")] || "N";
  const body = { amount, date: Math.floor(Date.parse(day + "T12:00:00Z") / 1000), type: dt, createFeed: true };
  if (pl.transactionId) {
    const snap = SEV_CACHE.data; const t = snap && (snap.transactions || []).find(x => x.id === String(pl.transactionId));
    body.checkAccountTransaction = { id: String(pl.transactionId), objectName: "CheckAccountTransaction" };
    body.checkAccount = { id: String(pl.accountId || (t && t.accountId) || ""), objectName: "CheckAccount" };
  } else {
    body.checkAccount = { id: String(pl.accountId || ""), objectName: "CheckAccount" };
  }
  if (!body.checkAccount.id) throw new Error("kein_konto");
  // Überzahlung: „Woher kommt die Differenz?“ (Mahnspesen, Verzugszinsen, Trinkgeld, weitere Rechnungen, Guthaben) – nur eigene Buchhaltung
  if (pl.extra && typeof pl.extra === "object" && pl.extra.kind) {
    if (!FIN_STATE.local) throw new Error("Differenz zuordnen geht nur mit der eigenen Buchhaltung");
    body.extra = { kind: String(pl.extra.kind).slice(0, 20), amount: pl.extra.amount != null ? Math.round(parseFloat(pl.extra.amount) * 100) / 100 : undefined,
      invoices: Array.isArray(pl.extra.invoices) ? pl.extra.invoices.slice(0, 20).map(x => ({ id: String(x && typeof x === "object" ? x.id : x).replace(/\D/g, "") })) : undefined };
  }
  const j = await sev("PUT", "/Invoice/" + id + "/bookAmount", { body });
  SEV_CACHE.at = 0; if (body.extra) { STEUER_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); }
  return j && j.objects || true;
}
// ── sevDesk-Angebote (Order, orderType "AN"): Liste, PDF, Entwurf anlegen, Status, in Rechnung umwandeln ──
// Status laut sevDesk-API: 100 Entwurf, 200 versendet, 300 abgelehnt, 500 angenommen, 750 teilweise berechnet, 1000 berechnet.
// Die API kennt kein Feld „gültig bis“: es steht im Fußtext („gültig bis TT.MM.JJJJ“), sonst Angebotsdatum + 30 Tage (geschätzt).
const OFFER_VALID_DAYS = 30;
const OFFER_STATUS = { 100: "Entwurf", 200: "versendet", 300: "abgelehnt", 500: "angenommen", 750: "teilweise berechnet", 1000: "berechnet" };
let OFFERS_CACHE = { at: 0, data: null, p: null };
function addDays(iso, n) { const d = new Date(String(iso).slice(0, 10) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function offerValidFromText(t) {
  const m = String(t || "").replace(/<[^>]+>/g, " ").match(/g(?:ü|ue)ltig\s+bis(?:\s+(?:zum|einschlie(?:ß|ss)lich))?\s*:?\s*(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/i);
  return m ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") : "";
}
async function sevOffersBuild() {
  const today = viennaToday();
  const since = Math.floor(Date.parse(addDays(today, -730) + "T00:00:00Z") / 1000);
  const [orders, pos] = await Promise.all([
    sevAll("/Order", { orderType: "AN", embed: "contact", startDate: since }, 4000),
    sevAll("/OrderPos", {}, 8000).catch(() => []),
  ]);
  const posBy = {};
  pos.forEach(x => { const oid = x && x.order && x.order.id; if (oid == null) return; (posBy[String(oid)] = posBy[String(oid)] || []).push(x); });
  const offers = orders.filter(o => !o.orderType || o.orderType === "AN").map(o => {
    const dm = String(o.orderDate || "").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    const id = String(o.id), date = dm ? dm[3] + "-" + dm[2].padStart(2, "0") + "-" + dm[1].padStart(2, "0") : sevDay(o.orderDate), status = parseInt(o.status, 10) || 0;
    const txtValid = offerValidFromText(o.footText) || offerValidFromText(o.headText);
    const validUntil = txtValid || (date ? addDays(date, OFFER_VALID_DAYS) : null);
    const lines = (posBy[id] || []).slice().sort((a, b) => (parseInt(a.positionNumber, 10) || 0) - (parseInt(b.positionNumber, 10) || 0))
      .map(x => ({ name: String(x.name || "").slice(0, 120), qty: x.quantity != null ? sevNum(x.quantity) : 1, net: Math.round(sevNum(x.priceNet != null ? x.priceNet : x.price) * (x.quantity != null ? sevNum(x.quantity) : 1) * 100) / 100, taxRate: sevNum(x.taxRate) }));
    const c = o.contact || {};
    const open = status === 100 || status === 200;
    return { id, nr: o.orderNumber || "", status, statusLabel: OFFER_STATUS[status] || String(status), date, validUntil, validEst: !txtValid,
      overdue: open && !!validUntil && validUntil < today, sent: !!o.sendDate, contact: sevName(c), contactId: c.id ? String(c.id) : "",
      header: String(o.header || "").slice(0, 200), ref: String(o.headText || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160),
      address: String(o.address || "").slice(0, 400), net: sevNum(o.sumNet), tax: sevNum(o.sumTax), gross: sevNum(o.sumGross),
      lines: lines.slice(0, 12), posCount: lines.length };
  }).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (parseInt(b.id, 10) - parseInt(a.id, 10)));
  return { ok: true, fetchedAt: new Date().toISOString(), today, offers };
}
async function sevOffers(force) {
  if (OFFERS_CACHE.data && !force && Date.now() - OFFERS_CACHE.at < 2 * 60 * 1000) return OFFERS_CACHE.data;
  if (!OFFERS_CACHE.p) { const pr = sevOffersBuild().then(d => { OFFERS_CACHE = { at: Date.now(), data: d, p: null }; return d; }).catch(e => { OFFERS_CACHE.p = null; throw e; }); pr.catch(() => {}); OFFERS_CACHE.p = pr; }
  return OFFERS_CACHE.p;
}
// Nächste Angebotsnummer: sevDesk-Nummernkreis (SevSequence), sonst aus den vorhandenen Angeboten hochzählen
async function sevNextOfferNumber() {
  try {
    const j = await sev("GET", "/SevSequence/Factory/getByType", { query: { objectType: "Order", type: "AN" } });
    const o = j && j.objects && (Array.isArray(j.objects) ? j.objects[0] : j.objects);
    const next = o && o.nextSequence != null ? String(o.nextSequence) : "";
    if (next) {
      if (/^\d+$/.test(next) && o.format && /\[%NUMBER\]/.test(o.format)) {
        const d = viennaToday();
        return String(o.format).replace("[%NUMBER]", next).replace(/\[%YEAR\]/g, d.slice(0, 4)).replace(/\[%SHORTYEAR\]/g, d.slice(2, 4)).replace(/\[%MONTH\]/g, d.slice(5, 7)).replace(/\[%DAY\]/g, d.slice(8, 10));
      }
      return next;
    }
  } catch (e) {}
  try {
    const d = await sevOffers(false); let best = null;
    (d.offers || []).forEach(x => { const m = String(x.nr || "").match(/^(.*?)(\d+)$/); if (m && (!best || parseInt(m[2], 10) > parseInt(best[2], 10))) best = m; });
    if (best) return best[1] + String(parseInt(best[2], 10) + 1).padStart(best[2].length, "0");
  } catch (e) {}
  return "AN-" + viennaToday().replace(/-/g, "") + "-" + String(Date.now()).slice(-4);
}
async function sevCreateOffer(pl) {
  // Bearbeiten (Simon 11.11.2026): mit id wird derselbe Entwurf überschrieben – Nummer bleibt, Positionen werden ersetzt; nur Entwürfe
  const editId = String(pl.id || "").replace(/\D/g, ""); let prev = null, prevPos = [];
  if (editId) {
    const oj = await sev("GET", "/Order/" + editId); prev = oj && oj.objects && (Array.isArray(oj.objects) ? oj.objects[0] : oj.objects);
    if (!prev || prev.orderType !== "AN") throw new Error("Angebot nicht gefunden");
    if (String(prev.status) !== "100") throw new Error("Nur Entwürfe können bearbeitet werden – versendete Angebote bitte neu anlegen");
    const pj = await sev("GET", "/Order/" + editId + "/getPositions", { query: { limit: 100 } }).catch(() => ({ objects: [] })); prevPos = (pj && pj.objects) || [];
    pl.orderNumber = prev.orderNumber;
  }
  const items = (Array.isArray(pl.items) ? pl.items : []).filter(i => i && String(i.name || "").trim() && isFinite(parseFloat(i.priceGross)));
  if (!items.length) throw new Error("keine_positionen");
  const name = String(pl.contactName || "").trim(); if (!name && !pl.contactId) throw new Error("kein_kunde");
  const contactId = await sevFindOrCreateContact(name, pl.email, pl.uid, pl);
  const countryId = await sevCountryId(pl.country);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(pl.orderDate || "") ? pl.orderDate : viennaToday();
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(pl.validUntil || "") && pl.validUntil >= date ? pl.validUntil : addDays(date, OFFER_VALID_DAYS);
  const rate0 = parseFloat(items[0].taxRate); const taxRate = isFinite(rate0) ? rate0 : 20;
  let foot = String(pl.footText || "").trim();
  if (!offerValidFromText(foot)) foot = "Dieses Angebot ist gültig bis " + sevDateDE(valid) + "." + (foot ? "\n" + foot : "");
  const nr = String(pl.orderNumber || "").trim().slice(0, 60) || await sevNextOfferNumber();
  const body = {
    order: { objectName: "Order", mapAll: true, ...(editId ? { id: Number(editId) } : {}), orderNumber: nr, orderDate: sevDateDE(date), status: 100, orderType: "AN", version: 0,
      header: String(pl.header || ("Angebot " + nr)).slice(0, 200), headText: String(pl.headText || ""), footText: foot,
      address: sevAddressText(pl, name), addressCountry: { id: countryId, objectName: "StaticCountry" },
      contact: { id: contactId, objectName: "Contact" }, contactPerson: { id: SEV_USER, objectName: "SevUser" },
      taxRate: taxRate, taxText: "Umsatzsteuer " + taxRate + "%", taxType: "default", currency: "EUR", showNet: true, smallSettlement: false,
      alternatives: pl.alternatives === true },   // Alternativangebot: jede Position eigener Preis, keine Gesamtsumme im PDF
    orderPosSave: items.map((i, k) => { const r = isFinite(parseFloat(i.taxRate)) ? parseFloat(i.taxRate) : 20; const q = parseFloat(i.qty) || 1;
      // Produktfotos je Position (bis 3; nur Produktbilder aus dem Druckshop-CMS bzw. unserem Bild-Proxy) – das PDF zeigt sie groß unter der Position
      const imgs = (Array.isArray(i.images) ? i.images : []).map(String).filter(u => /^https:\/\/images\.ctfassets\.net\/|^https:\/\/www\.fs-creative\.at\/print\/bild\/|^https:\/\/www\.fs-creative\.at\/logos\/angebote\/[\w.-]+\.(jpe?g|png)$/.test(u)).slice(0, 3);   // logos/angebote: eigene Produktfotos (z. B. Farbvarianten, die Print.com nicht liefert)
      return Object.assign({ objectName: "OrderPos", mapAll: true, positionNumber: k, quantity: q }, sevPosPrice(i, r), { name: String(i.name).slice(0, 250), text: String(i.text || ""), unity: { id: parseInt(i.unity, 10) > 0 ? parseInt(i.unity, 10) : 1, objectName: "Unity" }, taxRate: r }, imgs.length ? { images: imgs } : {}); }),   // Bruttopreis maßgeblich (X3), netto eingegeben bleibt netto (A10)
    orderPosDelete: editId && prevPos.length ? prevPos.map(x => ({ id: Number(x.id), objectName: "OrderPos" })) : null,
  };
  const rule = /^\d{1,2}$/.test(String(pl.taxRule || "")) ? String(pl.taxRule) : "";
  if (rule) { body.order.taxRule = { id: rule, objectName: "TaxRule" }; delete body.order.taxType; }
  if (pl.reference) body.order.customerInternalNote = String(pl.reference).slice(0, 200);
  const j = await sev("POST", "/Order/Factory/saveOrder", { body, timeout: 40000 });
  const o = j && j.objects && (j.objects.order || j.objects) || {};
  OFFERS_CACHE.at = 0;
  return { id: String(o.id || ""), nr: o.orderNumber || nr, gross: sevNum(o.sumGross), validUntil: valid, contactId: String(contactId || "") };
}
// Status ändern (nur auf ausdrücklichen Klick, confirm:true): 200 = als versendet markieren, 300 = abgelehnt, 500 = angenommen
async function sevOfferStatus(pl) {
  if (pl.confirm !== true) throw new Error("Bestätigung fehlt");
  const id = String(pl.id || "").replace(/\D/g, ""); if (!id) throw new Error("kein_angebot");
  const status = parseInt(pl.status, 10); if ([200, 300, 500].indexOf(status) < 0) throw new Error("ungültiger Status");
  const cur = OFFERS_CACHE.data && (OFFERS_CACHE.data.offers || []).find(x => x.id === id);
  if (cur && (cur.status === 750 || cur.status === 1000)) throw new Error("Das Angebot ist schon (teilweise) berechnet.");
  // Entwurf → versendet: über sendBy (sevDesk verlangt dafür eine Versandart: VM = per Mail, VPR = gedruckt übergeben, sonst VPDF), sonst Status direkt setzen
  if (status === 200 && (!cur || cur.status === 100)) await sev("PUT", "/Order/" + id + "/sendBy", { body: { sendType: ["VM", "VPR"].indexOf(pl.sendType) > -1 ? pl.sendType : "VPDF", sendDraft: false } });
  else await sev("PUT", "/Order/" + id, { body: { status } });
  OFFERS_CACHE.at = 0;
  let lead = null;
  if (status === 200 && (!cur || cur.status === 100)) { try { lead = await offerEnsureLead(id, pl.email); } catch (e) { console.error("Angebot → Kunde:", e.message); } }
  return { id, status, lead };
}
// Versendetes Angebot → Kunde unter „Kunden & Leads“ (Simon 11.11.2026: „wenn ich Angebote schicke, die Kunden auch gleich als Kunden anlegen“).
// Vorhandenen Lead suchen (Buchhaltungs-Kontakt, E-Mail, exakter Name/Firma) → verknüpfen und auf Phase „Angebot“ heben; sonst neu anlegen.
// Keine Aufgabe, keine Mail, keine Push-Meldung (anders als bei Website-Anfragen).
async function offerEnsureLead(id, email) {
  const oj = await sev("GET", "/Order/" + id, { query: { embed: "contact" } }); const o = oj && oj.objects && (Array.isArray(oj.objects) ? oj.objects[0] : oj.objects);
  if (!o || (o.orderType && o.orderType !== "AN")) return null;
  const c = o.contact || {}, cid = c.id ? String(c.id) : "", nm = (sevName(c) || String(o.address || "").split("\n")[0] || "").trim(); if (!nm && !cid) return null;
  let mail = ((String(email || "").match(/[^\s<>,;"']+@[^\s<>,;"']+\.[a-z]{2,}/i) || [""])[0]).toLowerCase();
  if (!mail) { mail = ""; try { const w = FIN_LOCAL.all("CommunicationWay").find(x => String(x.type || "").toUpperCase() === "EMAIL" && x.contact && String(x.contact.id) === cid && /@/.test(x.value || "")); if (w) mail = String(w.value).trim().toLowerCase(); } catch (e) {} }
  const norm = v => String(v || "").toLowerCase().replace(/[^a-z0-9äöüß]+/g, " ").trim();
  const leads = readLeads(), now = new Date().toISOString(), net = Math.round(sevNum(o.sumNet) * 100) / 100, nr = o.orderNumber || "";
  const live = leads.filter(l => l.stage !== "verloren");
  let l = (cid && live.find(x => String(x.contactId || "") === cid)) || (mail && live.find(x => String(x.email || "").trim().toLowerCase() === mail)) || null;
  if (!l && nm) { const hits = live.filter(x => !x.contactId && (norm(x.company) === norm(nm) || norm(x.name) === norm(nm))); if (hits.length === 1) l = hits[0]; }
  let created = false;
  if (l) {
    if (cid && !l.contactId) l.contactId = cid;
    if (mail && !l.email) l.email = mail;
    if (["anfrage", "entwurf"].indexOf(l.stage || "anfrage") > -1) { l.stage = "angebot"; l.history = (l.history || []).concat([{ at: now, stage: "angebot" }]).slice(-30); }
    if (!(+l.value > 0) && net > 0) l.value = net;
    l.updated = now;
  } else {
    const org = !!(c.name && String(c.name).trim()), person = [c.surename, c.familyname].filter(Boolean).join(" ").trim();
    l = { id: "lead_" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex"), created: now, name: clip(person || nm, 120), email: clip(mail, 160), phone: "", company: clip(org ? nm : "", 160),
      topic: "Angebot", entwurf: false, message: clip("Angebot " + nr + (o.header && !/^angebot( |$)/i.test(o.header) ? " – " + o.header : "") + " versendet am " + viennaToday(), 5000), source: "Angebot " + nr, stage: "angebot",
      history: [{ at: now, stage: "angebot" }], value: net > 0 ? net : 0 };
    if (cid) l.contactId = cid;
    leads.push(l); created = true;
  }
  fs.writeFileSync(LEADS_FILE, JSON.stringify(leads)); try { COCKPIT_MEMO.stale(); } catch (e) {}
  return { id: l.id, created, name: l.company || l.name };
}
// Angebot → Rechnung (Entwurf) über /Invoice/Factory/createInvoiceFromOrder (ganze Summe als Schlussrechnung)
async function sevOfferToInvoice(pl) {
  if (pl.confirm !== true) throw new Error("Bestätigung fehlt");
  const id = String(pl.id || "").replace(/\D/g, ""); if (!id) throw new Error("kein_angebot");
  const j = await sev("POST", "/Invoice/Factory/createInvoiceFromOrder", { body: { order: { id: Number(id), objectName: "Order" } }, timeout: 40000 });
  const inv = j && j.objects && (Array.isArray(j.objects) ? j.objects[0] : (j.objects.invoice || j.objects)) || {};
  OFFERS_CACHE.at = 0; SEV_CACHE.at = 0;
  return { id: String(inv.id || ""), nr: inv.invoiceNumber || "", gross: sevNum(inv.sumGross) };
}
// PDF aus sevDesk (Rechnung oder Angebot) inline ausliefern; preventSendBy: Abruf markiert den Beleg nicht als versendet
async function sevPdfSend(res, apiPath, fallbackName, dl) {
  try {
    const rr = await sev("GET", apiPath, { query: { download: "true", preventSendBy: "true" }, timeout: 40000, binary: true });
    let buf = null, fname = "";
    if (rr.buf && rr.buf.length > 4) { buf = rr.buf; const mf = String(rr.disposition || "").match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i); fname = mf ? decodeURIComponent(mf[1]) : ""; }
    else { const o = (rr.json && rr.json.objects) || {}; if (o.content) { buf = Buffer.from(String(o.content), o.base64encoded === false ? "binary" : "base64"); fname = o.filename || ""; } }
    if (!buf) return send(res, 404, "PDF nicht gefunden", "text/plain; charset=utf-8");
    fname = String(fname || fallbackName).replace(/[^\w.\- ]/g, "_");
    return send(res, 200, buf, "application/pdf", { "Content-Disposition": (dl ? "attachment" : "inline") + '; filename="' + fname + '"', "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  } catch (e) { return send(res, e.status || 500, "PDF konnte nicht geladen werden: " + String(e.message || e).slice(0, 200), "text/plain; charset=utf-8"); }
}
// Mail-Signatur (HTML) für Rechnungs-/Mahnungsmails: kommt aus dem Postfach-Fenster (dort im Browser gespeichert) und liegt hier als Kopie,
// damit auch automatisch versendete Rechnungen sie tragen. Nur einfache Bereinigung – die Signatur stammt vom Admin selbst.
const MAIL_SIG_FILE = path.join(DATA_DIR, "mail-signatur.json");
function mailSigClean(h) {
  const BAD = "script|style|iframe|frame|object|embed|form|input|button|textarea|select|link|meta|base|svg|math";
  return String(h || "").slice(0, 60000).replace(new RegExp("<(" + BAD + ")\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>", "gi"), "").replace(new RegExp("<\\/?(" + BAD + ")\\b[^>]*>", "gi"), "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/(href|src)\s*=\s*(["']?)\s*(javascript|vbscript):[^"'\s>]*\2/gi, "$1=\"#\"")
    .replace(/href\s*=\s*(["']?)\s*data:[^"'\s>]*\1/gi, "href=\"#\"").replace(/src\s*=\s*(["']?)\s*data:(?!image\/(png|jpe?g|gif|webp)[;,])[^"'\s>]*\1/gi, "src=\"#\"").trim();   // eingefügte Bilder (data:image) bleiben
}
function mailSignature() { try { const j = JSON.parse(fs.readFileSync(MAIL_SIG_FILE, "utf8")); return j && j.on !== false ? String(j.html || "") : ""; } catch (e) { return ""; } }
// Mail-Anhang als Datei holen (für VIW Cloud u. a.): { buf, fname, ctype } – m: { folder, uid, index, account, filename }
async function fetchMailAttachment(m) {
  if (!MAIL.url || !MAIL.token) throw new Error("Postfach nicht verbunden");
  m = m || {};
  const attUrl = MAIL.url.replace(/\/api\/mails.*$/, "/api/attachment") + "?folder=" + encodeURIComponent(m.folder || "INBOX") + "&uid=" + encodeURIComponent(m.uid || "") + "&index=" + encodeURIComponent(m.index || "0") + "&account=" + encodeURIComponent(m.account || "");
  const r = await fetch(attUrl, { headers: { "x-api-token": MAIL.token }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(r.status === 404 ? "Anhang nicht gefunden – die Mail wurde evtl. verschoben" : "Anhang konnte nicht geladen werden (Mail-Dienst " + r.status + ")");
  const buf = Buffer.from(await r.arrayBuffer()); if (!buf.length) throw new Error("Anhang nicht mehr verfügbar – die Mail wurde verschoben oder gelöscht");
  const cd = r.headers.get("content-disposition") || "", m5987 = cd.match(/filename\*=UTF-8''([^;]+)/i), mPlain = cd.match(/filename="([^"]*)"/i);
  let fname = String(m.filename || "anhang"); try { if (m5987) fname = decodeURIComponent(m5987[1]); else if (mPlain) fname = mPlain[1]; } catch (e) { if (mPlain) fname = mPlain[1]; }
  return { buf, fname, ctype: r.headers.get("content-type") || "" };
}
// Steuerliche Regel eines Ausgaben-Belegs (IDs wie sevDesk Update 2.0): 9 Vorsteuer, 10 keine Vorsteuer, 8 ig. Erwerb, 14/12 Reverse Charge EU/Drittland, 13 RC ohne Vorsteuer.
// Bei ig. Erwerb und Reverse Charge steht auf der Rechnung keine österr. USt → Positionen mit 0 % (netto = brutto), die 20 % rechnet die UVA selbst.
// 16 = ig. Erwerb im Dreiecksgeschäft (Print.com liefert direkt an CZ-Firmenkunden, Simon 16.12.2026) → nur KZ 077
const VOU_RULES = ["8", "9", "10", "12", "13", "14", "16"], VOU_RULES_ZERO = ["8", "12", "13", "14", "16"];
let SEV_RULES_OK = null;
async function sevRulesOk() {   // eigene Buchhaltung: immer; echtes sevDesk nur mit Update 2.0
  if (FIN_STATE.local) return true;
  if (SEV_RULES_OK && Date.now() - SEV_RULES_OK.at < 3600000) return SEV_RULES_OK.ok;
  let ok = false; try { const v = await sev("GET", "/Tools/bookkeepingSystemVersion"); ok = /^2/.test(String(v && v.objects && v.objects.version || "")); } catch (e) {}
  SEV_RULES_OK = { at: Date.now(), ok }; return ok;
}
function voucherRule(pl) {
  const r = String(pl && pl.taxRule || ""); if (!pl || pl.creditDebit === "D") return "";
  if (VOU_RULES.indexOf(r) > -1) return r;
  // ohne gewählte Regel, Beleg ohne USt: Belegtext entscheidet (sonst fehlt ig. Erwerb/Reverse Charge in der UVA – z. B. Geiger 08/2026)
  const zero = !(parseFloat(pl.taxRate) > 0) && !(Array.isArray(pl.positions) && pl.positions.some(x => parseFloat(x && x.taxRate) > 0));
  const txt = [pl.description, pl.supplierName].join(" ");
  if (zero && /\big\.? ?(lieferung|erwerb)|innergemeinschaftlich|intra.?community|art\.? ?138/i.test(txt)) return "8";
  if (zero && /reverse.?charge|steuerschuldnerschaft|(ü|ue)bergang der steuerschuld|art\.? ?196|§ ?13 ?b/i.test(txt)) return "14";
  return "";
}
async function sevVoucherFromMail(pl) {
  const m = pl.mail || {};
  let buf, fname, ctypeIn = "";
  if (pl.uploadId) {   // hochgeladene Datei (KI-Upload, liegt kurz im Arbeitsspeicher von ki.js)
    const f = KI.uploadFile(String(pl.uploadId)); if (!f) throw new Error("Die hochgeladene Datei ist abgelaufen – bitte erneut hochladen.");
    buf = f.buf; fname = f.fname; ctypeIn = f.ctype;
  } else {
  if (!MAIL.url || !MAIL.token) throw new Error("mail_not_configured");
  const attUrl = MAIL.url.replace(/\/api\/mails.*$/, "/api/attachment") + "?folder=" + encodeURIComponent(m.folder || "INBOX") + "&uid=" + encodeURIComponent(m.uid || "") + "&index=" + encodeURIComponent(m.index || "0") + "&account=" + encodeURIComponent(m.account || "");
  const r = await fetch(attUrl, { headers: { "x-api-token": MAIL.token } }); if (!r.ok) throw new Error("anhang_nicht_geladen");
  buf = Buffer.from(await r.arrayBuffer());
  const cd = r.headers.get("content-disposition") || ""; fname = String(m.filename || "beleg.pdf");
  const m5987 = cd.match(/filename\*=UTF-8''([^;]+)/i), mPlain = cd.match(/filename="([^"]*)"/i);
  try { if (m5987) fname = decodeURIComponent(m5987[1]); else if (mPlain) fname = mPlain[1]; } catch (e) {}
  ctypeIn = r.headers.get("content-type") || "";
  }
  const ext = (fname.split(".").pop() || "").toLowerCase();
  const ctype = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", xml: "application/xml" }[ext] || (ctypeIn || "application/octet-stream");
  const fd = new FormData(); fd.append("file", new Blob([buf], { type: ctype }), fname);
  const up = await sev("POST", "/Voucher/Factory/uploadTempFile", { form: fd, timeout: 60000 });
  const tmp = up && up.objects && (up.objects.filename || (up.objects[0] && up.objects[0].filename));
  if (!tmp) throw new Error("upload_fehlgeschlagen");
  const gross = Math.round(parseFloat(pl.gross) * 100) / 100; if (!(gross > 0)) throw new Error("kein_betrag");
  const rate = isFinite(parseFloat(pl.taxRate)) ? parseFloat(pl.taxRate) : 20;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(pl.date || "") ? pl.date : viennaToday();
  const at = String(pl.accountingTypeId || "").replace(/\D/g, ""); if (!at) throw new Error("keine_kategorie");
  // Optional (KI-Vorbefüllung): je Steuersatz eine Position, Steuerregel nach sevDesk Update 2.0, Leistungszeitraum
  let rule = voucherRule(pl); if (rule && !(await sevRulesOk())) rule = "";
  const zero = VOU_RULES_ZERO.indexOf(rule) > -1;
  const posIn = zero ? [] : (Array.isArray(pl.positions) ? pl.positions : []).filter(x => x && parseFloat(x.gross) > 0).slice(0, 10);
  // Lieferantengutschrift (Simon 27.11.2026): Ausgabe-Beleg mit Minusbetrag – mindert Aufwand und Vorsteuer (steuer-calc normalisiert das Vorzeichen, B8);
  // mit dem Geldeingang auf der Bank verbunden wie ein normaler Beleg. Nie als Einnahme-Beleg (der würde Umsatz und USt erhöhen).
  const credit = pl.credit === true && pl.creditDebit !== "D", sg = credit ? -1 : 1;
  const pos = (posIn.length ? posIn.map(x => { const r = isFinite(parseFloat(x.taxRate)) ? parseFloat(x.taxRate) : rate, g = Math.round(parseFloat(x.gross) * 100) / 100; return { r, g }; }) : [{ r: zero ? 0 : rate, g: gross }]).map(x => ({ r: x.r, g: sg * x.g }));
  const body = {
    voucher: { objectName: "Voucher", mapAll: true, voucherDate: sevDateDE(day), supplierName: String(pl.supplierName || "").slice(0, 200), description: String(pl.description || "").slice(0, 250),
      status: 50, taxType: "default", creditDebit: pl.creditDebit === "D" ? "D" : "C",   // D = Einnahme-Beleg (z. B. Provisionsgutschrift Paketshop)
      voucherType: "VOU", currency: "EUR" },
    voucherPosSave: pos.map(x => ({ objectName: "VoucherPos", mapAll: true, accountingType: { id: at, objectName: "AccountingType" }, taxRate: x.r, net: false, sumGross: x.g, sumNet: sevNet(x.g, x.r), comment: String(pl.description || "").slice(0, 250) })),
    voucherPosDelete: null, filename: tmp,
  };
  if (rule) { body.voucher.taxRule = { id: rule, objectName: "TaxRule" }; delete body.voucher.taxType; if (["12", "13", "14"].indexOf(rule) > -1) body.voucher.reverseCharge = true; }
  if (/^\d{4}-\d{2}-\d{2}$/.test(pl.deliveryDate || "")) body.voucher.deliveryDate = sevDateDE(pl.deliveryDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(pl.deliveryDateUntil || "") && pl.deliveryDateUntil !== pl.deliveryDate) body.voucher.deliveryDateUntil = sevDateDE(pl.deliveryDateUntil);
  const j = await sev("POST", "/Voucher/Factory/saveVoucher", { body, timeout: 40000 });
  const v = j && j.objects && (j.objects.voucher || j.objects) || {};
  SEV_CACHE.at = 0;
  const out = { id: String(v.id || ""), filename: fname };
  // Ein-Klick-Erfassung (Beleg scannen): gleich „fertig erfasst“ (offen statt Entwurf) und – nur wenn im Dialog eine Buchung
  // ausgewählt und mit Klick bestätigt wurde (confirm) – mit diesem Bankumsatz verbinden. Schlägt das fehl, bleibt der Beleg gespeichert.
  if (out.id && (pl.open !== false && !pl.draft || pl.txId)) {   // Belege aus Scan und Mail immer als offen anlegen (Entwurf nur auf Wunsch)
    try { await SEV_OPS.voucherOp({ confirm: true, op: "open", id: out.id }); out.opened = true; }
    catch (e) { out.openError = String(e.message || e).slice(0, 200); }
    if (out.opened && pl.txId && pl.confirm === true) {
      try { await SEV_OPS.bankOp({ confirm: true, op: "voucher", voucherId: out.id, txId: String(pl.txId) }); out.booked = true; }
      catch (e) { out.bookError = String(e.message || e).slice(0, 200); }
    }
    SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
  }
  return out;
}
function sevBody(req, max) { return new Promise((resolve, reject) => { let b = ""; req.on("data", c => { b += c; if (b.length > (max || 200000)) { req.destroy(); reject(new Error("too_large")); } }); req.on("end", () => { try { resolve(JSON.parse(b || "{}")); } catch (e) { reject(new Error("bad_json")); } }); }); }
const FIN = require("./fin.js")({ sev: sevRemote, sevAll });
// Eigene Buchhaltung: Firmendaten (für PDF/Fußzeile) und Betriebsart („local“ = ohne sevDesk, alle Anfragen gehen an fin-local.js)
const FIN_STATE = { local: !SEV_TEST, firm: null };
const FIN_PDF = require("./fin-pdf.js")({ firm: () => FIN_STATE.firm });
const FIN_BANK = require("./fin-bank.js");
// Mailversand über den eigenen Mailserver (MAIL_API_URL/…/api/send) – Buchhaltung und Druckshop
async function mailApiSend(m) {
  if (!MAIL.url || !MAIL.token) throw new Error("Mailserver nicht eingerichtet");
  const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/send"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ token: MAIL.token }, m)), signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw new Error("Versand fehlgeschlagen: " + (j.detail || j.error || r.status)); return j;
}
const FIN_LOCAL = require("./fin-local.js")({ fin: FIN, renderPdf: FIN_PDF, mailSend: mailApiSend });
const FIN_ARCHIVE = require("./fin-archive.js")({ fin: FIN, local: FIN_LOCAL });   // Jahresarchiv als ZIP (Aufbewahrung 7 Jahre)
(async () => { try { if (!process.env.DATABASE_URL) return; await FIN.init(); FIN_STATE.local = !SEV_TEST; FIN_STATE.firm = await FIN.getMeta("firm");
  // office@ gibt es nicht (Wunsch Simon 20.10.2026): auf Rechnungen/Angeboten die richtige Adresse – einmalig umstellen, wenn noch die alte Vorgabe gespeichert ist
  if (FIN_STATE.firm && String(FIN_STATE.firm.email || "").trim().toLowerCase() === "office@fs-creative.at") { FIN_STATE.firm = Object.assign({}, FIN_STATE.firm, { email: "simon@fs-creative.at" }); await FIN.setMeta("firm", FIN_STATE.firm); console.log("Firmendaten: E-Mail auf simon@fs-creative.at umgestellt"); }
  if (FIN_STATE.local) console.log("Buchhaltung: eigene Daten (ohne sevDesk)"); } catch (e) { console.error("fin init:", e.message); } })();
// Wiederkehrende Rechnungen/Belege: stündlich fällige Vorlagen abarbeiten – es entstehen nur ENTWÜRFE. Versand („automatisch senden“)
// bzw. „Fertig erfasst“ bei Belegen passiert erst nach Bestätigung unter „Zur Prüfung“ (fin-proposals.js).
async function proposeRecurringVouchers(made) {
  for (const v of made || []) { const pos = FIN_LOCAL.positionsOf("Voucher", v.id)[0], at = pos && pos.accountingType && FIN_LOCAL.get("AccountingType", pos.accountingType.id);
    await FIN_PROP.add({ kind: "recurring-voucher", key: "rvou:" + v.id, voucherId: String(v.id), amount: (String(v.creditDebit) === "D" ? 1 : -1) * Math.abs(+v.sumGross || 0), date: String(v.voucherDate || "").slice(0, 10), title: "Wiederkehrender Beleg: " + (v.supplierName || "Beleg") + " als fertig erfasst übernehmen", detail: (v.description || "").slice(0, 160) + (at ? " · " + at.name : ""), source: "Wiederkehrende Belege", payload: { voucherId: String(v.id) } }).catch(e => console.error("Vorschlag Beleg:", e.message)); }
}
async function finRecurringTick() {
  if (!FIN_STATE.local) return;
  try {
    const rvMade = await FIN_LOCAL.recurringVoucherRun().catch(e => { console.error("Wiederkehrende Belege:", e.message); return []; }); if (rvMade.length) { console.log("Wiederkehrende Belege:", rvMade.length, "Entwürfe angelegt"); await proposeRecurringVouchers(rvMade); }
    const made = await FIN_LOCAL.recurringRun();
    for (const m of made) {
      if (!(m.template.recur && m.template.recur.autoSend)) continue;
      const inv = m.invoice || {}, c = inv.contact && FIN_LOCAL.get("Contact", inv.contact.id);
      await FIN_PROP.add({ kind: "recurring-invoice", key: "rinv:" + inv.id, invoiceId: String(inv.id), amount: +inv.sumGross || 0, date: String(inv.invoiceDate || "").slice(0, 10), title: "Wiederkehrende Rechnung fertigstellen und senden" + (c ? " · " + (c.name || [c.surename, c.familyname].filter(Boolean).join(" ")) : ""), detail: String(inv.header || "Rechnung") + " · Vorlage " + m.template.id, source: "Wiederkehrende Rechnungen", payload: { invoiceId: String(inv.id) } }).catch(e => console.error("Vorschlag Rechnung:", e.message));
    }
    if (made.length) { SEV_CACHE.at = 0; console.log("Wiederkehrend:", made.length, "Rechnungsentwürfe erstellt"); }
  } catch (e) { console.error("Wiederkehrend:", e.message); }
}
// Wiederkehrende Rechnung senden (= früher automatischer Versand) – nur nach Bestätigung
async function recurringInvoiceSend(invoiceId) {
  const d = await SEV_OPS.invoiceDetail(invoiceId); const to = (d.emails || []).map(e => e.value).filter(Boolean)[0];
  if (!to) throw new Error("Keine E-Mail-Adresse beim Kontakt – Rechnung bitte manuell senden");
  const md = SEV_OPS.mailDefaults(d, "", ""); await SEV_OPS.invoiceOp({ confirm: true, op: "send", id: invoiceId, toEmail: to, subject: md.subject, text: md.text });
  SEV_CACHE.at = 0; return { to: to.replace(/^[^@]+/, "…") };
}
setTimeout(finRecurringTick, 60 * 1000); setInterval(finRecurringTick, 60 * 60 * 1000);
// Mahnlauf schon heute gelaufen → Stand im Speicher (Simon 16.11.2026: nicht mehr stündlich aus der Datenbank lesen)
let DUN_DAY = "";
// Einmal täglich ab 08:00 (Wien): Mahnlauf (nur Vorschläge – gesendet wird nach Freigabe) und Abgleich USt-Zahlungen ans Finanzamt (Vorschlag)
async function finDailyTick() {
  if (!FIN_STATE.local) return;
  const h = +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", hour: "2-digit", hour12: false }).format(new Date()); if (h < 8) return;
  const today = viennaToday();
  if (DUN_DAY !== today) try { const st = await dunState(); DUN_DAY = today;
    if (st.lastRun !== today) { st.lastRun = today; await FIN.setMeta("dunning", st);
      await FIN_LOCAL.load(); const pr = dunProposals(st); st.lastCount = pr.length;
      if (st.settings.enabled && pr.length) console.log("Mahnlauf:", pr.length, "Mahnungen zur Freigabe");   // nie automatisch senden
      await FIN.setMeta("dunning", Object.assign(await dunState(), { lastRun: today, lastCount: st.lastCount })); }
  } catch (e) { DUN_DAY = ""; console.error("Mahnlauf:", e.message); }
  try { const n = await uvaAutoPay(); if (n) console.log("UVA:", n, "Zahlung(en) ans Finanzamt zur Prüfung vorgeschlagen"); } catch (e) { console.error("UVA-Zahlungen:", e.message); }
}
setTimeout(finDailyTick, 150 * 1000); setInterval(finDailyTick, 60 * 60 * 1000);   // Start gestaffelt (Simon 16.11.2026: nicht gleichzeitig mit PRINT.tick nach 90 s)
// ── Automatischer Mahnlauf: überfällige Rechnungen bekommen nach X Tagen die nächste Stufe; Simon gibt frei (oder „automatisch senden“) ──
// Gebühren je Stufe, kumulativ (jede Stufe kommt zu den offenen Gebühren dazu): Firmen (UID oder Firmenkontakt) 0/10/30 € (= 40 €), Privat 0/5/5 €.
// Firmen: Pauschale bis 40 € nach § 458 UGB; Privat nur angemessene tatsächliche Kosten (§ 1333 ABGB). Mahngebühren = Schadenersatz → 0 %, nicht in der UVA.
const DUN_DEF = { enabled: false, mode: "suggest", days: [7, 14, 14], ttp: [7, 10, 7], b2bFees: [0, 10, 30], b2cFees: [0, 5, 5] };
const DUN_T = ["Zahlungserinnerung", "1. Mahnung", "2. Mahnung"];
async function dunState() { const m = (await FIN.getMeta("dunning").catch(() => null)) || {}; m.settings = Object.assign({}, DUN_DEF, m.settings || {}); m.settings.mode = "suggest"; m.skip = m.skip || {}; m.log = m.log || []; await molliePaidMap(); return m; }
function dunB2B(c) { return !!c && (!!String(c.vatNumber || "").trim() || (!!String(c.name || "").trim() && !c.surename && !c.familyname)); }
// Firma oder privat (gleiche Regel wie im Mahnlauf) – für das Rechnungsdetail (z. B. Mahngebühr im manuellen Dialog), nur lesen
async function contactB2B(id) {
  id = String(id || "").replace(/\D/g, ""); if (!id) return false;
  try {
    if (FIN_STATE.local) { await FIN_LOCAL.load(); return dunB2B(FIN_LOCAL.get("Contact", id)); }
    const j = await sev("GET", "/Contact/" + id); const o = j && j.objects; return dunB2B(Array.isArray(o) ? o[0] : o);
  } catch (e) { return false; }
}
function dunProposals(st) {
  const S = st.settings, today = viennaToday(), inv = FIN_LOCAL.all("Invoice"), out = [], r2 = n => Math.round((+n || 0) * 100) / 100;
  const txIn = FIN_LOCAL.all("CheckAccountTransaction").filter(t => String(t.status) === "100" && +t.amount > 0);
  const mails = FIN_LOCAL.all("CommunicationWay").filter(c => String(c.type || "").toUpperCase() === "EMAIL" && /@/.test(c.value || ""));
  for (const o of inv) {
    if (String(o.invoiceType) !== "RE" || !(+o.status === 200 || +o.status === 750) || o.cancelled || o.noDunning) continue;
    if (notePid(o.customerInternalNote)) continue;   // Kantineur-Abo: schon per Mollie eingezogen, die Zuordnung kommt über den Mollie-Abgleich – nie mahnen (KA-5)
    const open = r2((+o.sumGross || 0) - (+o.paidAmount || 0)), day = sevDay(o.invoiceDate); if (open < 1 || !day) continue;
    if (molliePaidOf(o.invoiceNumber, open)) continue;   // über Zahlungslink bei Mollie bezahlt, Auszahlung offen – nie mahnen
    const mas = inv.filter(x => String(x.invoiceType) === "MA" && x.origin && String(x.origin.id) === String(o.id));
    if (mas.some(x => String(x.status) === "100")) continue;   // Mahnung erstellt, aber noch nicht versendet
    const lvl = Math.max(+o.dunningLevel || 0, ...mas.map(x => +x.dunningLevel || 0)) + 1; if (lvl > 3) continue;
    if ((+st.skip[o.id] || 0) >= lvl) continue;
    const due = addDaysIso(day, parseInt(o.timeToPay, 10) || 0), last = mas.map(x => sevDay(x.invoiceDate)).filter(Boolean).sort().pop();
    const from = lvl === 1 || !last ? due : last, ripe = addDaysIso(from, +S.days[lvl - 1] || 0); if (ripe > today) continue;
    const c = o.contact && FIN_LOCAL.get("Contact", o.contact.id), b2b = dunB2B(c);
    const fee = +((b2b ? S.b2bFees : S.b2cFees) || [])[lvl - 1] || 0;
    const em = c ? mails.filter(m => m.contact && String(m.contact.id) === String(c.id)).sort((a, b) => (String(b.main) === "1" || b.main === true ? 1 : 0) - (String(a.main) === "1" || a.main === true ? 1 : 0))[0] : null;
    const pay = txIn.find(t => Math.abs(+t.amount - open) < 0.01 && (sevDay(t.valueDate) || "") >= day);
    out.push({ id: String(o.id), nr: o.invoiceNumber || "", contact: sevName(c), b2b, email: em ? String(em.value).trim() : "", open, feeOpen: r2(o.dunningFeeOpen), level: lvl, title: DUN_T[lvl - 1], fee: r2(fee),
      ttp: +S.ttp[lvl - 1] || 7, due, overdueDays: Math.round((Date.parse(today) - Date.parse(due)) / 864e5), hint: pay ? "Möglicher Zahlungseingang " + (+pay.amount).toFixed(2).replace(".", ",") + " € am " + (sevDay(pay.valueDate) || "") + " – erst Bank prüfen" : (!em ? "Keine E-Mail-Adresse beim Kontakt" : "") });
  }
  return out.sort((a, b) => b.overdueDays - a.overdueDays);
}
async function dunSend(st, list) {
  const res = [], eur = n => (+n || 0).toFixed(2).replace(".", ",") + " €";
  for (const p of list) {
    try {
      if (!p.email) throw new Error("Keine E-Mail-Adresse beim Kontakt");
      const hist = FIN_STATE.local && FIN_LOCAL.reminderHistory ? FIN_LOCAL.historyLine(FIN_LOCAL.reminderHistory(p.id)) : "";   // vor dem Anlegen der neuen Mahnung
      const r = await SEV_OPS.invoiceOp({ confirm: true, op: "reminder", id: p.id, fee: p.fee, days: p.ttp });
      const fees = Math.round(((+p.feeOpen || 0) + (+p.fee || 0)) * 100) / 100;
      const subject = p.title + " zu Rechnung " + p.nr + " · FS Creative";
      const text = "Guten Tag " + (p.contact || "") + ",\n\n" + (p.level === 1 ? "sicher haben Sie es nur übersehen: Die Rechnung " + p.nr + " ist noch offen (" + eur(p.open) + ")." : "leider ist die Rechnung " + p.nr + " trotz unserer Erinnerung noch offen (" + eur(p.open) + (fees > 0 ? " zzgl. " + eur(fees) + " Mahnspesen" : "") + ").") +
        " Die " + p.title + " finden Sie im Anhang – bitte überweisen Sie den Betrag innerhalb von " + p.ttp + " Tagen." + (hist ? "\n\n" + hist : "") + "\n\nFalls Sie bereits bezahlt haben, betrachten Sie diese Nachricht bitte als gegenstandslos.\n\nFreundliche Grüße\nSimon Felder\nFS Creative";
      await SEV_OPS.invoiceOp({ confirm: true, op: "send", id: r.reminder.id, toEmail: p.email, subject, text });
      res.push({ id: p.id, ok: true, nr: r.reminder.nr });
      st.log.unshift({ at: new Date().toISOString(), id: p.id, nr: p.nr, ma: r.reminder.nr, level: p.level, fee: p.fee, to: p.email.replace(/^[^@]+/, "…") });
    } catch (e) { res.push({ id: p.id, ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  st.log = st.log.slice(0, 60); await FIN.setMeta("dunning", st);
  SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
  return res;
}
const SEV_OPS = require("./sevdesk-ops.js")({ sev, sevAll, sevNum, sevDay, sevName, sevDateDE, sevNet, viennaToday, sevMeta, sevBook, mailSignature: () => mailSignature(), firm: () => FIN_STATE.firm || {},
  // Kartenzahlung ohne Zahlername: Händler aus dem Buchungstext („E-COMM 24,00 AT K1 01.10. 08:35 WORLD4YOU INTERNET“ → „World4you Internet“)
  cardName: p => { try { const c = FIN_RULES.card(p); return c && c.merchant ? c.merchant.replace(/[*]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|[\s\-\/])([a-zäöü])/g, (m, x, y) => x + y.toUpperCase()) : ""; } catch (e) { return ""; } },
  snapshot: force => sevSnapshot(force), invalidate: meta => { SEV_CACHE.at = 0; if (meta) SEV_META.at = 0; if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale(); } });

// ── Abrechnung: Preise, Website-Einstellungen, letzte Rechnungen (FS Creative, kochdu, VALUERO) ──
const BILLING_FILE = path.join(DATA_DIR, "billing.json");
function readBilling() {
  let o = {}; try { o = JSON.parse(fs.readFileSync(BILLING_FILE, "utf8")) || {}; } catch (e) { o = {}; }
  o.prices = Object.assign({ domain: 0, domainPer: "year", hosting: 0, hostingPer: "month", mail: 0, mailPer: "month", period: 12, taxRate: 20, gross: true,
    domainLabel: "Domain", hostingLabel: "Hosting & Wartung", mailLabel: "E-Mail" }, o.prices || {});
  o.sites = (o.sites && typeof o.sites === "object") ? o.sites : {};
  o.invoices = (o.invoices && typeof o.invoices === "object") ? o.invoices : {};
  o.valuero = (o.valuero && typeof o.valuero === "object") ? o.valuero : {};   // VALUERO je Haus: Abrechnungsbeginn, Umstellung Antonhaus (Schnappschuss), bestätigte Freigabe
  return o;
}
function writeBilling(o) { try { if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.at = 0; o.updatedAt = new Date().toISOString(); fs.writeFileSync(BILLING_FILE, JSON.stringify(o)); return true; } catch (e) { return false; } }
function billingOp(pl) {
  const o = readBilling(); const op = String(pl.op || ""); let blitzReport = null, blitzRevoke = null;
  const cleanKey = k => String(k || "").slice(0, 200);
  if (op === "prices" && pl.prices && typeof pl.prices === "object") {
    const P = pl.prices, num = v => { const n = parseFloat(v); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };
    ["domain", "hosting", "mail", "taxRate"].forEach(k => { if (k in P) o.prices[k] = num(P[k]); });
    ["domainPer", "hostingPer", "mailPer"].forEach(k => { if (k in P) o.prices[k] = P[k] === "year" ? "year" : "month"; });
    if ("period" in P) { const n = parseInt(P.period, 10); o.prices.period = [1, 3, 6, 12].indexOf(n) > -1 ? n : 12; }
    if ("gross" in P) o.prices.gross = !!P.gross;
    if ("yearStart" in P) o.prices.yearStart = !!P.yearStart;
    ["domainLabel", "hostingLabel", "mailLabel"].forEach(k => { if (k in P) o.prices[k] = String(P[k] || "").slice(0, 80); });
  } else if (op === "site" && pl.key && pl.patch && typeof pl.patch === "object") {
    const k = cleanKey(pl.key), cur = o.sites[k] || {}, P = pl.patch, wasActive = !!cur.active;
    ["active", "domain", "hosting", "mail", "own", "hidden"].forEach(f => { if (f in P) cur[f] = (P[f] === null ? undefined : !!P[f]); });   // hidden: Website gibt es nicht mehr – ausgeblendet
    // Jahresmodus anteilig ab dem Monat der Aktivierung (WEB-5): neue Website (noch nie verrechnet) oder nach einer echten Pause (> 31 Tage aus);
    // kurz aus- und wieder eingeschaltet ändert nichts
    if (wasActive && !cur.active) cur.inactiveSince = viennaToday();
    if (!wasActive && cur.active) { const hist = cur.billedUntil || (Array.isArray(o.invoices["site:" + k]) && o.invoices["site:" + k].length);
      if ((!hist && !cur.activeSince) || (cur.inactiveSince && cur.inactiveSince < ymdAdd(viennaToday(), -31))) cur.activeSince = viennaToday(); delete cur.inactiveSince; }
    if ("extra" in P) { const n = parseFloat(P.extra); cur.extra = isFinite(n) ? Math.round(n * 100) / 100 : 0; }
    if ("mailQty" in P) { const n = parseInt(P.mailQty, 10); cur.mailQty = n > 0 ? Math.min(n, 999) : 1; }
    if ("w4y" in P) cur.w4y = Array.isArray(P.w4y) ? P.w4y.filter(x => Object.prototype.hasOwnProperty.call(W4Y_PKG, x)).slice(0, 5) : undefined;
    if ("w4yQty" in P) { const n = parseInt(P.w4yQty, 10); cur.w4yQty = n > 0 ? Math.min(n, 99) : 1; }
    if ("fix" in P) { const n = parseFloat(String(P.fix).replace(",", ".")); cur.fix = isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; }   // vereinbarter Preis je Abrechnung statt Preisliste
    if ("auto" in P) cur.auto = P.auto === false ? false : undefined;   // false = am 1.1. nicht automatisch verrechnen
    if ("customer" in P && !("contactId" in P)) cur.contactId = "";     // anderer Name → alte Kontakt-Zuordnung gilt nicht mehr
    if ("contactId" in P) cur.contactId = String(P.contactId || "").replace(/\D/g, "").slice(0, 20);
    if ("toEmail" in P) cur.toEmail = /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(String(P.toEmail || "").trim()) ? String(P.toEmail).trim().slice(0, 160) : "";
    ["extraLabel", "customer", "note"].forEach(f => { if (f in P) cur[f] = String(P[f] || "").slice(0, 200); });
    if ("billedUntil" in P) cur.billedUntil = /^\d{4}-\d{2}-\d{2}$/.test(P.billedUntil || "") ? P.billedUntil : null;
    o.sites[k] = cur;
  } else if (op === "invoice" && pl.key && pl.invoice && typeof pl.invoice === "object") {
    const k = cleanKey(pl.key), I = pl.invoice;
    const inv = { id: String(I.id || ""), nr: String(I.nr || ""), date: String(I.date || new Date().toISOString().slice(0, 10)), gross: Math.round((parseFloat(I.gross) || 0) * 100) / 100,
      from: /^\d{4}-\d{2}-\d{2}$/.test(I.from || "") ? I.from : null, to: /^\d{4}-\d{2}-\d{2}$/.test(I.to || "") ? I.to : null, label: String(I.label || "").slice(0, 200), group: I.group === true || undefined, deposit: I.deposit === true || undefined };   // group: Sammelrechnung (mehrere Buchungen), deposit: Anzahlung (Rest bleibt offen)
    // VALUERO: Quelle/Datumsbasis der Abrechnung (Quellenwechsel erkennen), adj = Nachverrechnung ohne eigenen Zeitraum; Website: bisheriges „verrechnet bis“
    if (/^[a-z0-9-]{1,20}$/.test(String(I.src || ""))) inv.src = String(I.src); if (/^[a-z]{1,12}$/.test(String(I.basis || ""))) inv.basis = String(I.basis); if (I.adj === true) inv.adj = true; const untilBefore = k.indexOf("site:") === 0 ? ((o.sites[k.slice(5)] || {}).billedUntil || "") : "";
    // Nachverrechnung: gedeckte Zeiträume mit Teilbetrag (A1) – ohne eigenen from/to, damit „verrechnet bis“ unverändert bleibt
    if (inv.adj) { inv.from = null; inv.to = null; const ps = (Array.isArray(I.parts) ? I.parts : []).slice(0, 12).filter(p => p && /^\d{4}-\d{2}-\d{2}$/.test(p.from || "") && /^\d{4}-\d{2}-\d{2}$/.test(p.to || "") && p.from <= p.to && isFinite(parseFloat(p.gross)))
      .map(p => ({ from: p.from, to: p.to, gross: Math.round(parseFloat(p.gross) * 100) / 100 }));
      // im Formular geänderter Betrag: Teilbeträge auf den tatsächlich verrechneten Betrag umrechnen (Rest auf den letzten Teilzeitraum)
      const tot = ps.reduce((a, p) => a + p.gross, 0); if (ps.length && tot > 0.004 && Math.abs(tot - inv.gross) > 0.004) { let left = inv.gross; ps.forEach((p, i) => { p.gross = i === ps.length - 1 ? Math.round(left * 100) / 100 : Math.round(p.gross * inv.gross / tot * 100) / 100; left -= p.gross; }); }
      if (ps.length) inv.parts = ps; }
    const arr = Array.isArray(o.invoices[k]) ? o.invoices[k] : []; arr.push(inv); o.invoices[k] = arr.slice(-30);
    if (k.indexOf("blitz:") === 0 && inv.id) blitzReport = [k.slice(6), inv.id, inv.nr];   // Cockpit-Rechnung an Blitzdings melden (BD-3)
    if (k.indexOf("blitz:") === 0 && I.bookingAmount != null && isFinite(parseFloat(I.bookingAmount)) && parseFloat(I.bookingAmount) >= 0) inv.bookingAmount = Math.round(parseFloat(I.bookingAmount) * 100) / 100;   // Buchungsbetrag beim Verrechnen (B6)
    if (inv.to && k.indexOf("site:") === 0) { const s = o.sites[k.slice(5)] || {}; s.billedUntil = inv.to; o.sites[k.slice(5)] = s; }
    if (inv.to && untilBefore > inv.to) o.sites[k.slice(5)].billedUntil = untilBefore;   // nie zurück: Nachverrechnung eines früheren (stornierten) Zeitraums (WEB-2)
  } else if (op === "ignore" && pl.key) {        // Posten in „Zu verrechnen“ ausblenden, bis der Betrag wieder steigt
    o.ignore = (o.ignore && typeof o.ignore === "object") ? o.ignore : {};
    o.ignore[cleanKey(pl.key)] = { amount: Math.round((parseFloat(pl.amount) || 0) * 100) / 100, at: new Date().toISOString(), note: String(pl.note || "").slice(0, 200) };
    if (/^\d{4}-\d{2}-\d{2}$/.test(pl.from || "")) o.ignore[cleanKey(pl.key)].from = pl.from;   // Website: nur dieser Zeitraum (Folgejahre kommen wieder)
  } else if (op === "noteok" && pl.key) {        // Hinweis gelesen, passt so (z. B. Rabatt auf der Rechnung) – kommt wieder, wenn sich der Hinweis ändert
    o.ignore = (o.ignore && typeof o.ignore === "object") ? o.ignore : {};
    const k = cleanKey(pl.key), prev = o.ignore[k] || { amount: 0 };
    o.ignore[k] = Object.assign({}, prev, { at: prev.at || new Date().toISOString(), ack: true, ackSig: String(pl.sig || "").slice(0, 2000) || prev.ackSig || "", ackAt: new Date().toISOString() });
  } else if (op === "unignore" && pl.key) {
    if (o.ignore) delete o.ignore[cleanKey(pl.key)];
  } else if (op === "unbill" && pl.key) {
    const k = cleanKey(pl.key); const arr = Array.isArray(o.invoices[k]) ? o.invoices[k] : [];
    const gone = arr.pop(); o.invoices[k] = arr;
    if (k.indexOf("blitz:") === 0 && gone && gone.id && !arr.some(r => r && String(r.id) === String(gone.id))) blitzRevoke = [k.slice(6), gone.id];   // Meldung an Blitzdings zurücknehmen (B7)
    // ohne vorherigen Eintrag: Zeitraum des zurückgenommenen Eintrags gleich wieder fällig (nicht erst im nächsten Jänner, WEB-5)
    if (k.indexOf("site:") === 0) { const s = o.sites[k.slice(5)] || {}; const prev = arr.filter(r => r && r.to).sort((a, b) => a.to.localeCompare(b.to)).pop(); s.billedUntil = prev ? prev.to : (gone && gone.from ? ymdAdd(gone.from, -1) : null); o.sites[k.slice(5)] = s; }
    if (!gone) throw new Error("nichts_zum_zuruecknehmen");
  } else if ((op === "vastart" || op === "vaack" || op === "vaswitch") && pl.key) {   // VALUERO-Einstellungen je Haus (nur auf Simons Klick)
    const k = cleanKey(pl.key).replace(/^valuero:/, ""), cur = o.valuero[k] || {};
    if (op === "vastart") { if (/^\d{4}-\d{2}-01$/.test(pl.start || "")) cur.start = pl.start; else if (pl.start === "" || pl.start === null) delete cur.start; else throw new Error("Abrechnungsbeginn als JJJJ-MM-01"); }
    if (op === "vaack") { const okSrc = /^[a-z0-9-]{1,20}$/.test(String(pl.src || "")); if (!pl.liveSince && !okSrc) throw new Error("liveSince oder src fehlt");
      if (pl.liveSince) cur.ackLive = String(pl.liveSince).slice(0, 40); if (okSrc) cur.ackSrc = String(pl.src); }   // beides auf einen Klick (z. B. Antonhaus wechselt auf die Plattform)
    if (op === "vaswitch") { if (pl.undo === true) delete cur.switch; else if (pl._switch && typeof pl._switch === "object") cur.switch = pl._switch; else throw new Error("keine_umstellungsdaten"); }
    o.valuero[k] = cur;
  } else throw new Error("bad_op");
  if (!writeBilling(o)) throw new Error("save_failed");
  if (blitzReport) blitzReportQueue(blitzReport[0], blitzReport[1], blitzReport[2]);
  if (blitzRevoke) blitzReportRevoke(blitzRevoke[0], blitzRevoke[1]);
  return o;
}
if (process.env.NODE_ENV === "test") global.__fscBillingTest = { billingOp, readBilling, BILLING_FILE };   // nur Tests (test/plattform-abrechnung.test.js)

// ── Railway: echte Kosten je Projekt (letzte 30 Tage, Listenpreise) ──
let RWCOST = { at: 0, data: null, p: null };
// Wechselkurs USD→EUR (EZB über frankfurter.app). fallback = noch nie ein echter Kurs (0,86 geschätzt); bei Fehlern in 1 Std. neu versuchen statt 12 Std.
const FX_URL = process.env.FX_URL || "https://api.frankfurter.app/latest?from=USD&to=EUR";
let FXRATE = { at: 0, eur: 0.86, fallback: true, okAt: 0, err: "" };
async function usdEur(force) {
  if (!force && Date.now() - FXRATE.at < 12 * 3600 * 1000) return FXRATE.eur;
  const fail = msg => { FXRATE.at = Date.now() - 11 * 3600 * 1000; FXRATE.err = msg; };
  try { const r = await fetch(FX_URL, { signal: AbortSignal.timeout(8000) }); const j = await r.json(); const v = j && j.rates && j.rates.EUR;
    if (v > 0.5 && v < 1.5) FXRATE = { at: Date.now(), eur: v, fallback: false, okAt: Date.now(), err: "" }; else fail("unplausibler Kurs"); }
  catch (e) { fail(e && e.name === "TimeoutError" ? "keine Antwort (Zeitüberschreitung)" : "nicht erreichbar"); }
  return FXRATE.eur;
}
async function railwayCostsBuild() {
  if (!RW.token) return { configured: false, projects: {} };
  const end = new Date(), start = new Date(Date.now() - 30 * 86400000);
  const M = ["CPU_USAGE", "MEMORY_USAGE_GB", "NETWORK_TX_GB", "DISK_USAGE_GB", "BACKUP_USAGE_GB"];
  const q = "query($w:String!,$m:[MetricMeasurement!]!,$g:[MetricTag!],$s:DateTime,$e:DateTime){ usage(workspaceId:$w, measurements:$m, groupBy:$g, startDate:$s, endDate:$e, includeDeleted:true){ measurement value tags { projectId } } }";
  const j = await rwGQL(q, { w: RW.workspace, m: M, g: ["PROJECT_ID"], s: start.toISOString(), e: end.toISOString() });
  if (!j || j.errors || !j.data) return { configured: true, error: (j && j.errors && j.errors[0] && j.errors[0].message) || "railway_failed", projects: {} };
  // Railway-Listenpreise (30-Tage-Monat = 43.200 Minuten)
  const PRICE = { CPU_USAGE: 20 / 43200, MEMORY_USAGE_GB: 10 / 43200, NETWORK_TX_GB: 0.05, DISK_USAGE_GB: 0.15 / 43200, BACKUP_USAGE_GB: 0.15 / 43200 };
  const KEY = { CPU_USAGE: "cpu", MEMORY_USAGE_GB: "ram", NETWORK_TX_GB: "egress", DISK_USAGE_GB: "disk", BACKUP_USAGE_GB: "backup" };
  const projects = {};
  (j.data.usage || []).forEach(u => {
    const pid = u.tags && u.tags.projectId; if (!pid) return;
    const p = projects[pid] || (projects[pid] = { usd: 0, parts: {} });
    const usd = (+u.value || 0) * (PRICE[u.measurement] || 0);
    p.parts[KEY[u.measurement] || u.measurement] = Math.round(((p.parts[KEY[u.measurement]] || 0) + usd) * 10000) / 10000;
    p.usd += usd;
  });
  // je Service für Projekte mit mehreren Websites (siteRwCost); klappt das nicht, trägt die Projektzeile die ganzen Kosten
  let services = null;
  const js = await rwGQL(q.replace("tags { projectId }", "tags { serviceId }"), { w: RW.workspace, m: M, g: ["SERVICE_ID"], s: start.toISOString(), e: end.toISOString() });
  if (js && !js.errors && js.data && Array.isArray(js.data.usage)) {
    services = {};
    js.data.usage.forEach(u => {
      const sid = u.tags && u.tags.serviceId; if (!sid) return;
      const sv = services[sid] || (services[sid] = { usd: 0, parts: {} }), usd = (+u.value || 0) * (PRICE[u.measurement] || 0);
      sv.parts[KEY[u.measurement] || u.measurement] = Math.round(((sv.parts[KEY[u.measurement]] || 0) + usd) * 10000) / 10000;
      sv.usd += usd;
    });
  }
  const fx = await usdEur();
  let total = 0;
  Object.keys(projects).forEach(k => { const p = projects[k]; p.usd = Math.round(p.usd * 100) / 100; p.eur = Math.round(p.usd * fx * 100) / 100; total += p.usd; });
  if (services) Object.keys(services).forEach(k => { const sv = services[k]; sv.usd = Math.round(sv.usd * 100) / 100; sv.eur = Math.round(sv.usd * fx * 100) / 100; });
  return { configured: true, fetchedAt: new Date().toISOString(), days: 30, fx, fxFallback: !!FXRATE.fallback, totalUsd: Math.round(total * 100) / 100, totalEur: Math.round(total * fx * 100) / 100, projects, services };
}
async function railwayCosts(force) {
  if (RWCOST.data && !force && Date.now() - RWCOST.at < 30 * 60 * 1000) return RWCOST.data;
  if (!RWCOST.p) { const pr = railwayCostsBuild().then(d => { RWCOST = { at: Date.now(), data: d, p: null }; return d; }).catch(e => { RWCOST.p = null; throw e; }); pr.catch(() => {}); RWCOST.p = pr; }
  if (RWCOST.data && !force) return RWCOST.data;
  return RWCOST.p;
}

// ===========================================================================
// COCKPIT  /admin/neu  — bündelt alle Quellen + Abgleich Plattformen ↔ sevDesk
// ===========================================================================
const OWN_DEFAULT_RX = /^(fs creative|blitzdings|valuero|kochdu|der-kantineur|buchhaltung|blitzbooth zentrale|fs-creative-mail-api|fs-dashboard|gallant-gentleness|noble-flow)$/i;
// world4you, reguläre Preise inkl. 20 % USt pro Jahr (wie im klassischen Dashboard)
// world4you-Pakete pro Monat inkl. 20 % USt (12 Monate Laufzeit); Exchange je Postfach
const W4Y_PKG = { exchange5: 7, exchange10: 10, exchange15: 13.5, mailgrow: 4, go: 4, grow: 7, business: 12 };
// Voreinstellung je Website (bis in der Abrechnung etwas anderes gewählt wird)
const W4Y_DEFAULTS = [[/^of gaschurn$/i, ["exchange5"]], [/^lerch fleischhandel$/i, ["exchange5"]], [/bergfreunde/i, ["go"]], [/^fl(ö|oe)ry/i, ["go"]]];
function w4yDefault(name) { const m = W4Y_DEFAULTS.find(d => d[0].test(String(name || ""))); return m ? m[1].slice() : []; }
// Partnerrabatt world4you: 5 % auf Domains, 10 % auf Mail-Pakete (Exchange, E-Mail); Webhosting ohne Rabatt
const W4Y_RABATT = { domain: 0.05, mail: 0.10 };
function w4yYear(c) { return round2((c.w4y || []).reduce((a, k) => { const mail = /^exchange|^mail/.test(k); return a + (W4Y_PKG[k] || 0) * (mail ? (c.w4yQty || 1) * (1 - W4Y_RABATT.mail) : 1); }, 0) * 12); }
const W4Y = { "at": 36, "co.at": 36, "or.at": 36, "com": 24, "ch": 14.04, "net": 24, "org": 17.04, "eu": 19.92 };
const LEAD_STAGES = ["anfrage", "entwurf", "angebot", "auftrag", "erledigt", "verloren"];   // „live“ heißt seit 11.11.2026 „erledigt“ (Wunsch Simon)
function withTimeout(p, ms, fallback) { return Promise.race([Promise.resolve(p).catch(() => fallback), new Promise(r => setTimeout(() => r(fallback), ms))]); }
function round2(n) { return Math.round((+n || 0) * 100) / 100; }
function ymdAdd(iso, days) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
function ymdAddMonths(iso, months) { const d = new Date(iso + "T12:00:00Z"); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0, 10); }
function deDate(iso) { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "." + m[2] + "." + m[1] : ""; }
function zoneFor(domain, zones) { domain = String(domain || "").toLowerCase(); let best = null; (zones || []).forEach(z => { const n = String(z.name || "").toLowerCase(); if (domain === n || domain.slice(-(n.length + 1)) === "." + n) { if (!best || n.length > best.name.length) best = z; } }); return best; }
function regDomainsOf(domains) {
  const seen = {}, out = [];
  (domains || []).forEach(d => { d = String(d || "").toLowerCase().replace(/^www\./, ""); if (!d || /\.up\.railway\.app$/.test(d)) return; const parts = d.split("."); const n = /\.(co|or|gv|ac)\.at$/.test(d) ? 3 : 2; const reg = parts.slice(-n).join("."); if (seen[reg]) return; seen[reg] = 1; const tld = parts.slice(-(n - 1)).join("."); out.push({ name: reg, tld, year: W4Y[tld] != null ? round2(W4Y[tld] * (1 - W4Y_RABATT.domain)) : null }); });
  return out;
}
// Railway-Projekte mit mehreren Websites (VALUERO: web-antonhaus, web-alpinappart …) einzeln führen (Simon 29.10.2026; gleich in admin-cockpit/web.js):
// Services mit eigener Domain nach registrierter Domain gruppieren – ab zwei Gruppen wird jede Website eine eigene Zeile. Die Gruppe mit dem
// Projektnamen (valuero.at) und Services ohne öffentliche Adresse (Datenbanken) bleiben die Projektzeile; Website-Services ohne eigene Domain
// (noch im Aufbau) werden ebenfalls eigene Zeilen.
const SITE_RANK = { FAILED: 5, CRASHED: 5, BUILDING: 3, DEPLOYING: 3, INITIALIZING: 3, QUEUED: 3, WAITING: 3, SLEEPING: 1 };
function siteNorm(x) { return String(x || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/^web[-_ ]+/, "").replace(/[^a-z0-9]/g, ""); }
function regDomainOf(d) { d = String(d || "").toLowerCase().replace(/^www\./, ""); return d.split(".").slice(-(/\.(co|or|gv|ac)\.at$/.test(d) ? 3 : 2)).join("."); }
function projectParts(p) {
  const svs = p.services || [], groups = [];
  svs.forEach(sv => { const regs = (sv.customDomains || []).map(regDomainOf); if (!regs.length) return;
    let g = groups.find(x => regs.some(r => x.regs.indexOf(r) > -1)); if (!g) groups.push(g = { regs: [], svs: [] });
    regs.forEach(r => { if (g.regs.indexOf(r) < 0) g.regs.push(r); }); g.svs.push(sv); });
  if (groups.length < 2) return null;
  const pn = siteNorm(p.name), main = groups.find(g => g.regs.some(r => siteNorm(r.split(".")[0]) === pn));
  const parts = groups.filter(g => g !== main).map(g => g.svs);
  svs.forEach(sv => { if (!(sv.customDomains || []).length && (sv.railwayDomains || []).length && !sv.db) parts.push([sv]); });
  const inPart = {}; parts.forEach(ps => ps.forEach(sv => { inPart[sv.id] = 1; }));
  return { main: svs.filter(sv => !inPart[sv.id]), parts };
}
// Gleiche Website-Liste wie im klassischen Dashboard (Railway-Projekte + Cloudflare-Zonen ohne Projekt), Projekte mit mehreren Websites je Website (projectParts).
// Schlüssel einer einzelnen Website: „cf:<Zone>“ wie früher als reine Cloudflare-Website (bestehende Einstellungen gelten weiter), ohne eigene Domain „rws:<Service>“.
// Alt-Projekte gleichen Namens ohne Domain und ohne Abrechnungen (Antonhaus, ferienhaus-lerch, guter-tropfen) gehen in der Website auf, statt doppelt
// verrechnet zu werden: ihre Einstellungen gelten dort als Vorgabe (alias, siteCfgOf), ihre Railway-Kosten zählen mit (foldIds, siteRwCost).
function cockpitSites(snap, bill) {
  const rw = (snap && snap.railway) || {}, projects = rw.projects || [], zones = (snap && snap.sites) || [];
  const used = {}, list = [], loose = [], norms = new Map(), invs = (bill && bill.invoices) || {};
  const push = (o, doms, rd) => { const zs = [...new Set(doms.map(dm => zoneFor(dm, zones)).filter(Boolean))]; zs.forEach(z => { used[z.name] = 1; });   // apex + www = eine Zone (nicht doppelt zählen)
    const s = Object.assign({ key: "", name: "", domain: doms[0] || "", domains: doms, url: doms[0] ? "https://" + doms[0] : (rd ? "https://" + rd : ""), up: zs.length ? zs[0].up : null }, o, { requests7d: zs.reduce((a, z) => a + (z.requests7d || 0), 0) });
    list.push(s); return s; };
  const agg = svs => { const doms = [], rds = []; let status = svs.length ? "SUCCESS" : "EMPTY", last = null;
    svs.forEach(sv => { (sv.customDomains || []).forEach(d => { if (doms.indexOf(d) < 0) doms.push(d); }); (sv.railwayDomains || []).forEach(d => { if (rds.indexOf(d) < 0) rds.push(d); });
      if ((SITE_RANK[sv.status] || 0) > (SITE_RANK[status] || 0)) status = sv.status; if (sv.deployedAt && (!last || sv.deployedAt > last)) last = sv.deployedAt; });
    return { doms, rd: rds[0] || "", status, last }; };
  projects.forEach(p => {
    const doms = p.domains || []; if (!(p.services || []).length && !doms.length) return;
    const sp = projectParts(p);
    if (!sp) { if (!doms.length) loose.push(p); else push({ key: "rw:" + p.id, name: p.name, status: p.status, rwId: p.id, lastDeploy: p.lastDeploy || null }, doms, (p.railwayDomains || [])[0] || ""); return; }
    const partIds = [].concat(...sp.parts).map(sv => sv.id);
    if (sp.main.length) { const a = agg(sp.main); push({ key: "rw:" + p.id, name: p.name, status: a.status, rwId: p.id, lastDeploy: a.last, svcIds: sp.main.map(sv => sv.id), partSvcIds: partIds }, a.doms, a.rd); }
    sp.parts.forEach(svs => {
      const a = agg(svs), z = a.doms.map(dm => zoneFor(dm, zones)).filter(Boolean)[0], reg = a.doms.length ? regDomainOf(a.doms[0]) : "";
      const s = push({ key: reg ? "cf:" + (z ? z.name : reg) : "rws:" + svs[0].id, name: reg || String(svs[0].name || "").replace(/^web[-_ ]+/i, ""), status: a.status, rwId: p.id, lastDeploy: a.last,
        svcIds: svs.map(sv => sv.id), group: p.name, services: svs.map(sv => sv.name) }, a.doms, a.rd);
      norms.set(s, svs.map(sv => siteNorm(sv.name)).concat(reg ? [siteNorm(reg.split(".")[0])] : []));
    });
  });
  loose.forEach(p => {
    const n = siteNorm(p.name), part = n && !(invs["site:rw:" + p.id] || []).length ? list.find(s => norms.has(s) && !s.alias && norms.get(s).indexOf(n) > -1) : null;
    if (part) { part.alias = "rw:" + p.id; part.foldIds = [p.id]; return; }
    push({ key: "rw:" + p.id, name: p.name, status: p.status, rwId: p.id, lastDeploy: p.lastDeploy || null }, [], (p.railwayDomains || [])[0] || "");
  });
  zones.forEach(z => { if (used[z.name]) return; list.push({ key: "cf:" + z.name, name: z.name, domain: z.name, domains: [z.name], url: "https://" + z.name, up: z.up, status: null, rwId: null, requests7d: z.requests7d || 0 }); });
  return list.sort((a, b) => a.name.localeCompare(b.name, "de"));
}
// Railway-Kosten einer Website-Zeile (eur, parts in USD): ganzes Projekt; bei aufgeteilten Projekten je Service (Projektzeile = Rest des Projekts),
// zugeschlagene Alt-Projekte zählen mit. Ohne Kosten je Service: Projektzeile trägt alles, die Websites zeigen „unknown“.
function siteRwCost(s, rc) {
  if (!rc || !rc.projects || !s.rwId) return null;
  const ids = [s.rwId].concat(s.foldIds || []); if (!ids.some(id => rc.projects[id])) return null;
  const acc = { eur: 0, parts: {} }, sv = rc.services || null;
  const add = (x, f) => { if (!x) return; acc.eur += f * (+x.eur || 0); Object.keys(x.parts || {}).forEach(k => { acc.parts[k] = (acc.parts[k] || 0) + f * (+x.parts[k] || 0); }); };
  if (!s.svcIds) add(rc.projects[s.rwId], 1);
  else if (s.partSvcIds) { add(rc.projects[s.rwId], 1); if (sv) s.partSvcIds.forEach(id => add(sv[id], -1)); }
  else if (sv) s.svcIds.forEach(id => add(sv[id], 1));
  else acc.unknown = true;
  (s.foldIds || []).forEach(id => add(rc.projects[id], 1));
  acc.eur = Math.max(0, round2(acc.eur)); Object.keys(acc.parts).forEach(k => { acc.parts[k] = Math.max(0, Math.round(acc.parts[k] * 10000) / 10000); });
  return acc;
}
function siteCfgOf(bill, s) { const c = Object.assign({}, s.alias && bill.sites ? bill.sites[s.alias] : null, (bill.sites && bill.sites[s.key]) || {}); return { hidden: !!c.hidden, activeSince: /^\d{4}-\d{2}-\d{2}$/.test(c.activeSince || "") ? c.activeSince : null, active: !!c.active, domain: !!c.domain, hosting: !!c.hosting, mail: !!c.mail, mailQty: +c.mailQty || 1, extra: +c.extra || 0, extraLabel: c.extraLabel || "", fix: +c.fix || 0, customer: c.customer || "", billedUntil: c.billedUntil || null, own: c.own != null ? !!c.own : OWN_DEFAULT_RX.test(s.name), w4y: Array.isArray(c.w4y) ? c.w4y : w4yDefault(s.name), w4yQty: +c.w4yQty || 1 }; }
function perPeriodOf(price, per, period) { price = +price || 0; return per === "year" ? price * period / 12 : price * period; }
function siteLinesOf(s, c, P) {
  const n = +P.period || 12, L = [];
  if (c.fix > 0 && (c.domain || c.hosting || c.mail)) {   // mit dem Kunden vereinbarter Preis statt Preisliste (Simon 22.12.2026)
    L.push({ name: [c.hosting && (P.hostingLabel || "Hosting"), c.domain && (P.domainLabel || "Domain"), c.mail && (P.mailLabel || "E-Mail")].filter(Boolean).join(", ") + (s.domain ? " " + s.domain : ""), amount: c.fix });
    if (c.extra > 0) L.push({ name: c.extraLabel || "Zusatzleistung", amount: c.extra });
    return L.map(l => ({ name: l.name, amount: round2(l.amount) }));
  }
  if (c.domain) L.push({ name: (P.domainLabel || "Domain") + (s.domain ? " " + s.domain : ""), amount: perPeriodOf(P.domain, P.domainPer, n) });
  if (c.hosting) L.push({ name: (P.hostingLabel || "Hosting") + (s.domain ? " " + s.domain : ""), amount: perPeriodOf(P.hosting, P.hostingPer, n) });
  if (c.mail) L.push({ name: (P.mailLabel || "E-Mail") + (c.mailQty > 1 ? " (" + c.mailQty + " Postfächer)" : ""), amount: perPeriodOf(P.mail, P.mailPer, n) * (c.mailQty || 1) });
  if (c.extra > 0) L.push({ name: c.extraLabel || "Zusatzleistung", amount: c.extra });
  return L.map(l => ({ name: l.name, amount: round2(l.amount) }));
}
const INV_LABEL = { 100: "Entwurf", 200: "Offen", 750: "Teilbezahlt", 1000: "Bezahlt", 50: "Deaktiviert" };
// Status einer gespeicherten Rechnung mit dem echten Stand in sevDesk verbinden
function invLink(rec, sevById, oldest) {
  if (!rec) return null;
  if (!rec.id) return { id: "", nr: rec.nr || "", date: rec.date, gross: rec.gross, state: "manuell", label: "ohne Rechnung", paid: 0, open: 0 };
  const s = sevById[rec.id];
  // Nur als "fehlt" melden, wenn die Rechnung im geladenen sevDesk-Zeitraum liegen müsste (ältere werden nicht geladen)
  if (!s && oldest && String(rec.date || "") < oldest) return { id: rec.id, nr: rec.nr || "", date: rec.date, gross: rec.gross, state: "alt", label: "älter, nicht geprüft", paid: 0, open: 0 };
  // Gerade angelegt: sevDesk-Stand wird im Hintergrund nachgeladen
  if (!s && String(rec.date || "") >= ymdAdd(viennaToday(), -2)) return { id: rec.id, nr: rec.nr || "", date: rec.date, gross: rec.gross, state: "neu", label: "wird synchronisiert", paid: 0, open: +rec.gross || 0 };
  if (!s) return { id: rec.id, nr: rec.nr || "", date: rec.date, gross: rec.gross, state: "fehlt", label: "nicht in der Buchhaltung", paid: 0, open: 0 };
  // Storniert: zählt weder als verrechnet noch als bezahlt (die Buchhaltung führt das Original als „bezahlt“ durch die Stornorechnung)
  if (s.cancelled) return { id: s.id, nr: s.nr || rec.nr || "", date: s.date || rec.date, gross: s.gross, paid: 0, open: 0, state: "storniert", label: "storniert" + (s.stornoNr ? " (" + s.stornoNr + ")" : ""), due: s.due };
  const state = s.overdue ? "ueberfaellig" : s.status === 1000 ? "bezahlt" : s.status === 100 ? "entwurf" : (s.status === 200 || s.status === 750) ? "offen" : "sonst";
  return { id: s.id, nr: s.nr || rec.nr || "", date: s.date || rec.date, gross: s.gross, paid: s.paid, open: s.open, state, label: (s.overdue ? "überfällig" : (INV_LABEL[s.status] || "?")) + (s.credited ? " · Gutschrift " + String(s.credited.toFixed(2)).replace(".", ",") + " €" : ""), due: s.due, credited: s.credited || undefined };
}
// verrechnet = Rechnung abzüglich Gutschriften zu ihr (sonst stünde nach einer Gutschrift weiter „zu viel verrechnet“ da – zweite Korrektur droht).
// gross = Rechnungsbeträge ohne Gutschriften: Eine Gutschrift ist eine bewusste Minderung und darf nie zu „zu verrechnen“ bzw. einer
// Nachverrechnung führen (A3) – Vergleiche mit dem Soll-Betrag (Blitzdings, kochdu) laufen über gross.
function sumState(links) { return links.reduce((t, l) => { if (!l || l.state === "storniert") return t; t.gross += +l.gross || 0; t.credited += +l.credited || 0; t.invoiced += (+l.gross || 0) - (+l.credited || 0); t.paid += l.state === "bezahlt" ? (+l.gross || 0) : (+l.paid || 0); t.open += +l.open || 0; return t; }, { invoiced: 0, paid: 0, open: 0, gross: 0, credited: 0 }); }

// ── Abgleich Blitzdings (Plattform-Audit 28.10.2026: BD-1, BD-6, BD-7, BD-11, BD-4, BD-2/BD-3 Hinweise; Review B3/B6/B7) ──
// Jede bestätigte Buchung braucht genau eine Rechnung. Zwei Durchgänge:
//  1) starke Treffer: Blitzdings-Rechnung (sevdeskInvoiceId), Abrechnungs-Einträge „blitz:<id>“ (auch „Zuordnen“) und die Buchungsnummer im
//     Kopftext – gesucht über ALLE Rechnungen, nicht nur die neuesten 600 (B3). Alle diese Rechnungen sind „vergeben“ (claimed) – auch die
//     stornierter Buchungen –, ebenso alles, was schon Websites/kochdu/VALUERO/Kantineur zugeordnet ist (linked/reserved).
//     Vom Cockpit an Blitzdings gemeldete Rechnungen (cockpitInvoiceIds) zählen nur, wenn die Rechnung existiert, gültig ist, nicht
//     anderweitig zugeordnet und die Meldung nicht zurückgenommen wurde (B7).
//  2) nur für Buchungen ohne starken Treffer: Kunde + Betrag (brutto oder netto) bzw. Datum gegen freie Rechnungen ohne fremde Buchungsnummer,
//     Rechnungsdatum ab Event −300 Tage (früh angelegte Buchung: ab ihrer Anlage) bis Event +180 Tage. Zuordnung nach zeitlicher Nähe über alle
//     Buchungen (die zeitlich nächste passende Rechnung gewinnt, B3); jeder Treffer ist danach vergeben (eine Rechnung ↔ eine Buchung).
//  Danach Sammelrechnungen (mehrere Buchungen eines Kunden = genau eine freie Rechnung). Ist die Blitzdings-Rechnung storniert, zählt die
//  neueste gültige Zuordnung (BD-6). Teilen sich Buchungen eine Rechnung (Kopftext mit mehreren Buchungsnummern, „Zuordnen“ zu mehreren
//  Buchungen), zählt die Summe über die Gruppe (B6). Betrag nach der Rechnung geändert → Differenz nachverrechnen (nur wenn Blitzdings die
//  Rechnung selbst angelegt hat oder die Buchung nach der Rechnung geändert wurde – sonst z. B. Rabatt: nur Hinweis, B6), kleiner → Hinweis
//  „Gutschrift prüfen“ (BD-7). Gutschriften zur Rechnung führen nie zu „zu verrechnen“ (A3).
//  Zur Prüfung (unbilled 0, keine Rechnungsaktion): stornierte/erstattete Buchung mit gültiger Rechnung, offenes Angebot kurz vor/nach dem
//  Event, Rechnungsanlage in Blitzdings läuft/hängt, Doppelrechnung (Blitzdings + Cockpit). Vorjahresbuchungen (_prev) nur, wenn noch etwas offen ist.
function abgleichBlitz(o) {
  const { list, today, sevInv, sevById, oldest, recs, linked } = o, out = [], reserved = o.reserved || {}, revoked = o.revoked || new Set();
  const sevAll = o.sevAll || sevInv;
  const soon = ymdAdd(today, 14), lc = v => String(v || "").toLowerCase(), dayOf = b => String(b.eventDate || "").slice(0, 10), amtOf = b => round2((+b.totalCents || 0) / 100);
  const eu = n => (+n || 0).toFixed(2).replace(".", ",") + " €";
  const REF = /bd-[a-z0-9]{2,16}(?:-[a-z0-9]{1,16}){0,3}/g;   // Buchungsnummern im Kopftext (auch Altformat „BD-2026-0042“, B3)
  const refsIn = i => (lc(i.ref) + " " + lc(i.header)).match(REF) || [];
  const L0 = (i, src) => { const l = invLink({ id: i.id, nr: i.nr, date: i.date, gross: i.gross }, sevById, ""); if (l) l.src = src; return l; };
  const fullCr = x => !!x && (+x.gross || 0) > 0.005 && (+x.credited || 0) >= (+x.gross || 0) - 0.005;
  const cancelledB = b => b.status === "CANCELLED" || b.paymentStatus === "REFUNDED";
  const billable = b => amtOf(b) > 0 && !cancelledB(b) && !(b.status === "PENDING" && b.paymentStatus !== "PAID") && b.offerOpen !== true;
  const free0 = i => !linked[i.id] && !reserved[i.id];
  // Verzeichnisse über alle Rechnungen (einmal je Abgleich): Buchungsnummer → Rechnungen, Kunde → Rechnungen
  const byRef = {}, byName = {};
  sevAll.forEach(i => { if (!i || i.type === "SR") return; refsIn(i).forEach(r => { const a = byRef[r] = byRef[r] || []; if (a.indexOf(i) < 0) a.push(i); }); const n = lc(i.contact).trim(); if (n) (byName[n] = byName[n] || []).push(i); });
  const refHitsOf = ref => { const r = lc(ref).trim(); if (!r) return [];
    if (new RegExp("^" + REF.source + "$").test(r)) return byRef[r] || [];
    if (r.length < 5) return [];   // andere Formate: als ganzes Wort im Kopftext
    const rx = new RegExp("(^|[^a-z0-9])" + r.replace(/[^a-z0-9]/g, "\\$&") + "(?![a-z0-9])"); return sevAll.filter(i => i.type !== "SR" && rx.test(lc(i.ref) + " " + lc(i.header))); };
  const C = list.filter(b => b && b.id).map(b => ({ b, recsB: recs("blitz:" + b.id), sevI: b.sevdeskInvoiceId ? sevById[String(b.sevdeskInvoiceId)] || null : null,
    cockpitIds: Array.isArray(b.cockpitInvoiceIds) ? b.cockpitInvoiceIds.map(String) : [], refHits: refHitsOf(b.reference) }));
  // Durchgang 1: starke Treffer, alle vergeben
  const claimed = new Map(), claimedBy = new Map();   // Rechnungs-ID → Buchungsnummer (Hinweis „gehört schon zu …“) bzw. Buchungs-ID
  const claim = (id, c) => { if (id && !claimed.has(String(id))) { claimed.set(String(id), c.b.reference || c.b.id); claimedBy.set(String(id), String(c.b.id)); } };
  // Rangfolge: Blitzdings-Rechnung und ausdrückliche Zuordnung (blitz:<id>) vor der Buchungsnummer im Kopftext – eine Rechnung, die schon
  // ausdrücklich einer anderen Buchung gehört, zählt nicht über den Kopftext (mehrere Buchungsnummern im Kopftext = gemeinsame Rechnung)
  const strong = new Map();   // Rechnungs-ID → Buchungs-ID (Blitzdings-Rechnung bzw. Abrechnungs-Eintrag)
  C.forEach(c => { [c.b.sevdeskInvoiceId].concat(c.recsB.map(r => r && r.id)).forEach(id => { if (!id) return; if (!strong.has(String(id))) strong.set(String(id), String(c.b.id)); claim(id, c); }); });
  C.forEach(c => { c.refHits = c.refHits.filter(i => !strong.has(String(i.id)) || strong.get(String(i.id)) === String(c.b.id)); c.refHits.forEach(i => claim(i.id, c)); });
  C.forEach(c => { c.cockpitOk = c.cockpitIds.filter(id => { const i = sevById[id];
    if (!i || i.cancelled || i.type === "SR" || revoked.has(c.b.id + "|" + id) || !free0(i)) return false;
    if (claimed.has(id) && claimedBy.get(id) !== String(c.b.id)) return false;
    claim(id, c); return true; }); });
  C.forEach(c => {
    const ls = [], seen = {}, b = c.b;
    const push = (l, src) => { if (!l || l.state === "storniert" || (l.id && seen[l.id])) return; if (l.id) seen[l.id] = 1; l.src = src; ls.push(l); };
    if (c.sevI) { if (!c.sevI.cancelled) push(L0(c.sevI, "blitz"), "blitz"); }
    else if (b.sevdeskInvoiceId) push(invLink({ id: String(b.sevdeskInvoiceId), nr: "", date: dayOf(b), gross: amtOf(b) }, sevById, oldest), "blitz");   // (noch) nicht geladen
    c.recsB.forEach(r => push(invLink(r, sevById, oldest), "cockpit"));
    c.cockpitOk.forEach(id => { if (!seen[id]) push(L0(sevById[id], "cockpit"), "cockpit"); });
    c.refHits.forEach(i => { if (!i.cancelled) push(L0(i, "ref"), "ref"); });
    // voll gutgeschriebene Rechnung zählt nur dann wie eine stornierte, wenn es zur Buchung eine andere gültige Rechnung gibt (Ersatz, B2);
    // allein bleibt sie „verrechnet“ (A3: Gutschrift = bewusste Minderung) – mit Prüfhinweis, ohne Aktion (R4-2)
    const alive = ls.filter(l => !fullCr(l)); c.live = alive.length ? alive : ls;
  });
  // Durchgang 2: Kunde + Betrag/Datum nur gegen freie Rechnungen – Zuordnung nach zeitlicher Nähe (eine Rechnung ↔ eine Buchung, B3)
  const days = (a, b2) => Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b2 + "T12:00:00Z")) / 864e5);
  const pairs = [], candOf = {};
  C.forEach(c => {
    const b = c.b; if (c.live.length || !billable(b)) return;
    const cust = lc(b.customerName).trim(), comp = lc(b.companyName).trim(), amt = amtOf(b), d = dayOf(b), own = lc(b.reference);
    if ((!cust && !comp) || !d) return;
    const amtOk = i => Math.abs(i.gross - amt) < 0.02 || Math.abs((+i.net || 0) - amt) < 0.02 || i.date === d || i.delivery === d;   // Firmen stehen teils netto (BD-11)
    // Untergrenze: Event −300 Tage, bei früh angelegten Buchungen ab Anlage (−3 Tage) – nie enger als −300 (Telefonbuchung später erfasst, Import)
    const lo0 = ymdAdd(d, -300), cre = /^\d{4}-\d{2}-\d{2}/.test(String(b.createdAt || "")) ? ymdAdd(String(b.createdAt).slice(0, 10), -3) : "", lo = cre && cre < lo0 ? cre : lo0, hi = ymdAdd(d, 180);
    const cand = [].concat(byName[cust] || [], comp && comp !== cust ? byName[comp] || [] : []).filter(i => i.type !== "SR" && !i.cancelled && amtOk(i));
    candOf[b.id] = cand;
    cand.forEach(i => { if (!i.date || i.date < lo || i.date > hi || !free0(i) || claimed.has(String(i.id)) || !refsIn(i).every(r => r === own)) return;
      pairs.push({ c, i, dist: Math.abs(days(i.date, d)), after: i.date > d ? 1 : 0 }); });
  });
  pairs.sort((x, y) => x.dist - y.dist || x.after - y.after || dayOf(x.c.b).localeCompare(dayOf(y.c.b)) || String(x.i.id).localeCompare(String(y.i.id)));
  pairs.forEach(p => { if (p.c.weak || claimed.has(String(p.i.id))) return; p.c.weak = p.i; claim(p.i.id, p.c); });
  C.forEach(c => { if (c.live.length || c.weak || !candOf[c.b.id]) return; const t = candOf[c.b.id].find(i => claimed.has(String(i.id)) && claimedBy.get(String(i.id)) !== String(c.b.id)); if (t) c.takenBy = { inv: t, by: claimed.get(String(t.id)) }; });   // eigene Rechnung nie als „gehört schon zu …“
  // Sammelrechnungen: mehrere Buchungen desselben Kunden, die zusammen genau eine noch freie Rechnung ergeben
  const bnorm = x => String(x || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\b(gmbh|og|kg|e\.?u\.?|ag|co|mbh|ges\.?m\.?b\.?h\.?)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const nameHit = (a, b2) => { a = bnorm(a); b2 = bnorm(b2); return a.length >= 4 && b2.length >= 4 && (a.indexOf(b2) > -1 || b2.indexOf(a) > -1); };
  // Durchgang 2b (B12): Altbuchungen aus dem alten Buchungssystem (source „import“), dort online bezahlt → Einnahme-Beleg (SBPay „SI-2026…“, Wix „BD…“)
  // statt Rechnung. Treffer: Betrag (Blitzdings-Betrag bzw. inkl. Extras – der Import führt die Extras teils getrennt) oder Zahler der verknüpften
  // Bankbuchung = Kunde, Beleg höchstens 400 Tage vor bis 60 Tage nach dem Event; jeder Beleg nur einmal, bester Treffer zuerst.
  (function () {
    const vs = Array.isArray(o.incomeVouchers) ? o.incomeVouchers : []; if (!vs.length) return;
    const pairs = [];
    C.forEach(c => {
      const b = c.b, d = dayOf(b); if (b.source !== "import" || c.live.length || c.weak || c.recsB.length || !billable(b) || b.paymentStatus !== "PAID" || String(b.paymentMethod || "").toUpperCase() === "INVOICE" || !d) return;
      const ex = round2((b.extras || []).reduce((s, e) => s + (+(e && e.priceCents) || 0), 0) / 100), amt = amtOf(b), full = round2(amt + ex), who = [b.customerName, b.companyName].filter(Boolean);
      vs.forEach(v => {
        if (!v.date || v.date < ymdAdd(d, -400) || v.date > ymdAdd(d, 60)) return;
        const hitFull = Math.abs(v.gross - full) < 0.015, hitPkg = ex > 0 && Math.abs(v.gross - amt) < 0.015, hitName = (v.payers || []).some(p => who.some(w => nameHit(p, w)));
        if (!hitFull && !hitPkg && !hitName) return;
        pairs.push({ c, v, score: (hitName ? 2 : 0) + (hitFull ? 1.5 : hitPkg ? 1 : 0), dist: Math.abs(days(v.date, d)) });
      });
    });
    pairs.sort((x, y) => y.score - x.score || x.dist - y.dist || String(x.v.id).localeCompare(String(y.v.id)));
    const usedV = {}; pairs.forEach(p => { if (p.c.inc || usedV[p.v.id]) return; usedV[p.v.id] = 1; p.c.inc = p.v; });
  })();
  const groupInv = {};
  (function () {
    const pool = C.filter(c => billable(c.b) && !c.live.length && !c.weak && !c.recsB.length && !c.inc).map(c => c.b);   // auch mit stornierter Blitzdings-Rechnung (BD-6)
    if (!pool.length) return;
    const poolRefs = new Set(pool.map(b => lc(b.reference)).filter(Boolean)), recent = new Set(sevInv.map(i => String(i.id)));
    // ältere Rechnungen (außerhalb der neuesten 600, z. B. für Vorjahresbuchungen) nur, wenn der Kunde der Rechnung zu einer Buchung im Pool passt (B3)
    const poolNames = pool.map(b => [bnorm(b.companyName), bnorm(b.customerName)]);
    const oldOk = i => { const n = bnorm(i.contact); return n.length >= 4 && poolNames.some(ns => ns.some(x => x.length >= 4 && (n.indexOf(x) > -1 || x.indexOf(n) > -1))); };
    // Rechnung mit Buchungsnummer einer anderen (nicht im Pool befindlichen) Buchung ist nie eine Sammelrechnung für diesen Pool (BD-1)
    sevAll.filter(i => (i.type === "RE" || !i.type) && !i.cancelled && !claimed.has(String(i.id)) && free0(i) && i.gross > 0 && refsIn(i).every(r => poolRefs.has(r)) && (recent.has(String(i.id)) || oldOk(i))).sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(inv => {
      const lo = ymdAdd(String(inv.date || today), -180), hi = ymdAdd(String(inv.date || today), 45), old = !recent.has(String(inv.id));
      const inW = b => !groupInv[b.id] && dayOf(b) >= lo && dayOf(b) <= hi;
      const groups = [pool.filter(b => inW(b) && (nameHit(inv.contact, b.companyName) || nameHit(inv.contact, b.customerName)))];
      const byCust = {}; if (!old) pool.filter(inW).forEach(b => { const k = String(b.companyName || b.customerName || "").trim().toLowerCase(); if (k) (byCust[k] = byCust[k] || []).push(b); });
      Object.keys(byCust).forEach(k => { if (byCust[k].length >= 2) groups.push(byCust[k]); });
      const targets = [Math.round(inv.gross * 100), Math.round((+inv.net || 0) * 100)].filter(t => t > 0);   // Business-Buchungen stehen teils netto
      for (let gi = 0; gi < groups.length; gi++) {
        const grp = groups[gi].slice(0, 16); if (!grp.length || (gi > 0 && grp.length < 2)) continue;
        const cents = grp.map(b => Math.round(+b.totalCents || 0)); let best = 0;
        for (let m = 1; m < (1 << grp.length) && !best; m++) { let sum = 0, cnt = 0; for (let k = 0; k < grp.length; k++) if (m & (1 << k)) { sum += cents[k]; cnt++; } if ((gi === 0 || cnt >= 2) && targets.some(t => Math.abs(sum - t) <= 2)) best = m; }
        if (best) { for (let k = 0; k < grp.length; k++) if (best & (1 << k)) groupInv[grp[k].id] = inv; claimed.set(String(inv.id), "Sammelrechnung"); break; }
      }
    });
  })();
  // Rechnungen, die sich mehrere Buchungen teilen (Kopftext mit mehreren Buchungsnummern, „Zuordnen“ zu mehreren Buchungen): Vergleich über die Gruppe (B6)
  const share = {};
  C.forEach(c => { if (cancelledB(c.b)) return; c.live.forEach(l => { if (l && l.id && sevById[l.id]) (share[l.id] = share[l.id] || []).push(c); }); });
  const mates = c => { const seen = new Set([c]), q = [c]; while (q.length) { const x = q.shift(); x.live.forEach(l => (l && l.id && share[l.id] || []).forEach(y => { if (!seen.has(y)) { seen.add(y); q.push(y); } })); } return Array.from(seen); };
  C.forEach(c => {
    const b = c.b, amt = amtOf(b), day = dayOf(b); if (!(amt > 0)) return;
    const ref = b.reference || "", extras = (b.extras || []).map(e => e && e.name).filter(Boolean).join(", ");
    const pkg = typeof b.package === "string" ? b.package : (b.package && b.package.name) || "", who = b.companyName || b.customerName || "Buchung";
    const notes = [], rec = c.recsB.slice(-1)[0];
    const base = { src: "blitzdings", key: "blitz:" + b.id, bookingId: String(b.id), reference: ref, amount: amt, date: day, refund: 0, paidOnPlatform: b.paymentStatus === "PAID" };
    const subOf = extra => (day ? (day < today ? "Event war am " : "Event am ") + deDate(day) : "") + (ref ? " · " + ref : "") + (b.paymentStatus === "PAID" ? " · online bezahlt" : "") + (extra || "");
    const review = (text, lvl, links, more) => Object.assign({}, base, { name: who + (pkg ? " · " + pkg : ""), sub: subOf(), unbilled: 0, invoiced: round2(sumState(links).invoiced), paid: round2(sumState(links).paid), open: round2(sumState(links).open),
      last: links[0] || null, invoices: links.slice(0, 4), action: null, review: true, notes: [{ lvl, text }].concat(notes) }, more || {});
    // Storniert/erstattet: zählt nie zu „Zu verrechnen“; mit gültiger Rechnung bzw. Zahlung → „Storno prüfen“ (nie automatisch stornieren)
    if (cancelledB(b)) {
      c.live.forEach(l => { if (l && l.id) linked[l.id] = 1; });
      const inv = c.live.filter(l => l.id && l.state !== "manuell" && !fullCr(l));   // voll gutgeschrieben = schon erledigt
      if (inv.length) out.push(review("Storno prüfen: Buchung " + (b.status === "CANCELLED" ? "storniert" : "erstattet") + ", Rechnung " + inv.map(l => l.nr || "Entwurf").join(", ") + " ist noch gültig – offen: stornieren, bezahlt: Gutschrift oder bewusst behalten (Stornogebühr). Nichts wird automatisch gebucht.", "bad", inv, { cancelled: true }));
      else if (b.status === "CANCELLED" && b.paymentStatus === "PAID") out.push(review("Zahlung nach Storno: in Mollie erstatten oder Storno aufheben (danach normale Verrechnung).", "bad", [], { cancelled: true, paidAfterCancel: true }));
      return;
    }
    // Offenes Angebot (Blitzdings: offerOpen) – nie eine Rechnung anbieten; kurz vor oder nach dem Event als Prüfpunkt, damit es nicht still verschwindet
    if (b.offerOpen === true && !c.live.length) {
      if (day && day <= soon) out.push(review("Angebot nicht angenommen – Event " + (day < today ? "war am " : "am ") + deDate(day) + ". Als angenommen markieren (danach normale Verrechnung) oder stornieren.", "warn", [], { offerOpen: true }));
      return;
    }
    if (b.status === "PENDING" && b.paymentStatus !== "PAID" && !c.live.length) return;   // offene Anfrage bzw. laufende Online-Zahlung
    // Blitzdings legt gerade selbst die Rechnung an (Sperre ohne Rechnungs-ID) – nicht zusätzlich verrechnen
    if (b.invoiceInProgress === true && !c.live.length) {
      const hang = !!b.invoiceClaimedAt && Date.now() - Date.parse(b.invoiceClaimedAt) > 3600e3;
      if (hang || (day && day <= soon)) out.push(review(hang ? "Rechnungsanlage in Blitzdings hängt – Buchhaltung nach „Buchung " + ref + "“ durchsuchen, nicht blind neu anlegen." : "Blitzdings legt die Rechnung gerade an.", hang ? "bad" : "info", [], { inProgress: true }));
      return;
    }
    if (c.inc && !c.live.length && !c.weak) {   // Altbuchung: im alten Buchungssystem bezahlt und als Einnahme verbucht – erledigt, keine Rechnung (B12)
      const v = c.inc, l = { id: "", nr: v.nr, date: v.date, gross: v.gross, paid: v.gross, open: 0, state: "bezahlt", label: "Einnahme-Beleg", src: "beleg", voucherId: v.id };
      out.push(Object.assign({}, base, { name: who + (pkg ? " · " + pkg : ""), sub: subOf(" · Einnahme-Beleg " + v.nr), unbilled: 0, invoiced: v.gross, paid: v.gross, open: 0, last: l, invoices: [l], action: null, viaVoucher: true,
        notes: [{ lvl: "ok", text: "Im alten Buchungssystem bezahlt und als Einnahme-Beleg " + v.nr + " vom " + deDate(v.date) + " (" + eu(v.gross) + ") verbucht – keine Rechnung nötig." + (Math.abs(v.gross - amt) >= 0.02 ? " Blitzdings führt " + eu(amt) + " (Extras bzw. Rabatt im Beleg)." : "") }] }));
      return;
    }
    const viaGroup = !c.live.length && !c.weak && groupInv[b.id];
    const links = c.live.length ? c.live.slice() : c.weak ? [L0(c.weak, "name")] : viaGroup ? [L0(viaGroup, "group")] : [];
    links.forEach(l => { if (l && l.id) linked[l.id] = 1; });
    const dead = !links.length ? (c.sevI && c.sevI.cancelled ? L0(c.sevI, "blitz") : rec ? invLink(rec, sevById, oldest) : null) : null;   // nur zur Historie (storniert)
    if (dead && dead.id) linked[dead.id] = 1;
    if (links.length && links.every(fullCr)) notes.push({ lvl: "warn", text: "Rechnung " + links.map(l => l.nr || "Entwurf").join(", ") + " ist voll gutgeschrieben – Storno bzw. Kulanz prüfen: bewusst kostenlos → so lassen; sonst neue Rechnung von Hand (nichts wird automatisch verrechnet)." });
    const team = c.live.length ? mates(c) : [c], shared = team.length > 1;
    const deposit = c.recsB.some(r => r && r.deposit), group = !!viaGroup || shared || c.recsB.some(r => r && r.group);
    const st = sumState(links), sorted = links.slice().sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")));
    const gG = round2(st.gross), cr = round2(st.credited);   // A3: verglichen wird mit dem Rechnungsbetrag ohne Gutschriften (bewusste Minderung)
    let unbilled = links.length ? 0 : amt, diff = 0;
    if (b.offerOpen === true || (b.status === "PENDING" && b.paymentStatus !== "PAID")) notes.push({ lvl: "warn", text: "Angebot bzw. Anfrage noch nicht angenommen – Rechnung " + (links[0].nr || "Entwurf") + " gibt es schon." });
    if (links.length && deposit) unbilled = round2(Math.max(0, amt - gG));
    else if (shared && links.every(l => l.id && sevById[l.id])) {
      // gemeinsame Rechnung: Summe der Buchungen gegen Summe der (verschiedenen) Rechnungen – nie eine Aktion (Aufteilung wäre Ermessen)
      const invs = {}; team.forEach(x => x.live.forEach(l => { if (l && l.id && sevById[l.id]) invs[l.id] = sevById[l.id]; }));
      const sumA = round2(team.reduce((a, x) => a + amtOf(x.b), 0)), ids = Object.keys(invs), sG = round2(ids.reduce((a, id) => a + (+invs[id].gross || 0), 0)), sN = round2(ids.reduce((a, id) => a + (+invs[id].net || 0), 0)), sC = round2(ids.reduce((a, id) => a + (+invs[id].credited || 0), 0));
      if (Math.abs(sG - sumA) >= 0.02 && Math.abs(sN - sumA) >= 0.02 && !(sC > 0.005 && sumA >= sG - sC - 0.02 && sumA <= sG))
        notes.push({ lvl: "info", text: "Sammelrechnung " + ids.map(id => invs[id].nr || "Entwurf").join(", ") + ": Buchungen " + team.map(x => x.b.reference || x.b.id).join(", ") + " zusammen " + eu(sumA) + ", Rechnung " + eu(sG) + " – bitte prüfen (nicht automatisch)." });
    }
    else if (links.length && !group && !c.weak && links.every(l => l.id && sevById[l.id])) {
      const n = round2(links.reduce((a, l) => a + (+sevById[l.id].net || 0), 0)), nCr = gG > 0 ? round2(cr * n / gG) : cr;
      const bl = links.filter(l => l.src === "blitz"), co = links.filter(l => l.src !== "blitz");
      // erhöht nach der Verrechnung: die Blitzdings-Rechnung lautet auf den damaligen Buchungsbetrag; bei Cockpit-Rechnungen bzw. „Zuordnen“ ist der
      // Buchungsbetrag beim Verrechnen im Abrechnungs-Eintrag vermerkt (bookingAmount). Ohne diesen Vermerk (ältere Einträge, Kopftext, Name):
      // unbekannt → nur Hinweis (B6 – ein bewusster Rabatt wird nie nachverrechnet)
      const bases = c.recsB.filter(r => r && r.id && links.some(l => l.id === String(r.id)) && r.bookingAmount != null && isFinite(+r.bookingAmount)).map(r => +r.bookingAmount);
      const base = bases.length ? Math.max.apply(null, bases) : null, raised = bl.length > 0 || (base != null && amt > base + 0.02);
      if (bl.length && co.length && round2(gG - cr) > amt + 0.02 && round2(n - nCr) > amt + 0.02)   // brutto UND netto (nach Gutschriften) über der Buchung
        notes.push({ lvl: "bad", text: "Doppelrechnung prüfen: " + bl.map(l => l.nr || "Entwurf").join(", ") + " (von Blitzdings) und " + co.map(l => l.nr || "Entwurf").join(", ") + " (Cockpit) für dieselbe Buchung – eine davon stornieren bzw. den Entwurf löschen (nicht automatisch)." });
      else if (Math.abs(gG - amt) < 0.02 || Math.abs(n - amt) < 0.02) { /* passt */ }
      else if (amt > gG + 0.02 && raised) { diff = round2(Math.min(amt - gG, base != null && !bl.length ? amt - base : amt - gG)); unbilled = diff; notes.push({ lvl: "warn", text: "Betrag geändert: Buchung " + eu(amt) + ", verrechnet " + eu(gG) + " – Differenz " + eu(diff) + " nachverrechnen." }); }   // nur die Erhöhung seit dem Verrechnen – ein Rabatt bleibt
      else if (amt > gG + 0.02) notes.push({ lvl: "info", text: "Rechnung " + links.map(l => l.nr || "Entwurf").join(", ") + " über " + eu(gG) + " ist niedriger als die Buchung (" + eu(amt) + ") – Rabatt oder Buchung nach der Rechnung erhöht? Nichts wird automatisch verrechnet; soll die Differenz " + eu(amt - gG) + " verrechnet werden, Rechnung von Hand erstellen." });
      else if (amt < gG - cr - 0.02 && amt < n - nCr - 0.02) notes.push({ lvl: "warn", text: "Betrag kleiner als verrechnet: Buchung " + eu(amt) + ", Rechnung " + eu(gG) + (cr > 0.005 ? " (Gutschrift " + eu(cr) + ")" : "") + " – Gutschrift prüfen (nicht automatisch)." });
      else if (cr > 0.005) { /* Gutschrift deckt die Senkung */ }
      else notes.push({ lvl: "warn", text: "Betrag weicht ab: Buchung " + eu(amt) + ", Rechnung brutto " + eu(gG) + " / netto " + eu(n) + " – bitte prüfen." });
    }
    if (!links.length && c.takenBy) notes.push({ lvl: "warn", text: "Rechnung " + (c.takenBy.inv.nr || "Entwurf") + " (gleicher Kunde, gleicher Betrag) gehört schon zu " + c.takenBy.by + " – diese Buchung ist noch nicht verrechnet: Rechnung erstellen oder bewusst zuordnen." });
    if (b.paymentStatus === "PAID" && unbilled > 0.005 && !links.length && String(b.paymentMethod || "STRIPE").toUpperCase() !== "INVOICE") {
      const ex = round2((b.extras || []).reduce((s, e) => s + (+(e && e.priceCents) || 0), 0) / 100);
      notes.push(b.source === "import" ? { lvl: "info", text: "Altbuchung aus dem alten Buchungssystem (" + (b.paymentMethod || "online") + " bezahlt): kein Einnahme-Beleg (SI-…) mit passendem Betrag " + eu(amt) + (ex > 0 ? " bzw. " + eu(amt + ex) + " inkl. Extras" : "") + " oder Zahler gefunden. Anderswo verbucht → „Ausblenden“, sonst Rechnung erstellen." }
        : { lvl: "info", text: "Online bezahlt, aber ohne Rechnung – normale Rechnung (mit Buchungsnummer) erstellen; der Mollie-Abgleich ordnet die Zahlung zu." });
    }
    const dueNow = !!day && day <= soon;
    if (!links.length && !dead && !dueNow) return;                                  // Event noch weit weg: noch nichts zu tun
    const item = Object.assign({}, base, { name: who + (pkg ? " · " + pkg : ""), sub: subOf((viaGroup || group) ? " · Sammelrechnung" : ""),
      unbilled, invoiced: round2(st.invoiced), paid: round2(st.paid), open: round2(st.open),
      last: sorted[0] || dead || null, invoices: (sorted.length ? sorted : dead ? [dead] : []).slice(0, 4), depositOnly: deposit && links.length ? true : undefined, notes: notes.length ? notes : undefined,
      action: unbilled > 0.005 && !(deposit && links.length) ? { kind: "blitzdings", title: (diff ? "Nachverrechnung" : "Rechnung") + " · Blitzdings-Buchung", contactName: who, email: b.customerEmail || "", address: [who, b.billingStreet, [b.billingZip, b.billingCity].filter(Boolean).join(" ")].filter(Boolean).join("\n"), deliveryDate: day || undefined,
        headText: (ref ? "Buchung " + ref + " – " : "") + (diff ? "Nachverrechnung (Betrag nach der Rechnung geändert)." : "vielen Dank für Ihre Buchung bei Blitzdings."),
        items: [{ name: "Blitzdings " + (pkg || "Fotobox") + (diff ? " – Differenz" : ""), text: diff ? "Buchungsbetrag " + eu(amt) + " · bereits verrechnet " + eu(gG) + " (" + links.map(l => l.nr || "Entwurf").join(", ") + ")" : [day ? "Event am " + deDate(day) : "", (b.eventLocation || b.location) ? "Ort: " + (b.eventLocation || b.location) : "", extras ? "inkl. " + extras : ""].filter(Boolean).join(" · "), qty: 1, priceGross: diff || amt, taxRate: 20 }],
        after: { billing: { key: "blitz:" + b.id, label: who + (diff ? " (Differenz)" : ""), bookingAmount: amt } } } : null });   // Buchungsbetrag beim Verrechnen (B6)
    if (b._prev && !(item.unbilled > 0.005) && !(item.open > 0.005) && !notes.length) return;   // Vorjahr: nur, was noch offen ist
    out.push(item);
  });
  return out;
}
// ── Abgleich Kantineur (KA-5): Kantineur rechnet die Abos selbst ab (nie eine Rechnungsaktion). Ab apiVersion 2 werden die Rechnungen je
//    Mollie-Zahlung zugeordnet (payments[].invoiceId UND Notiz „Mollie tr_…“) und verrechnet/bezahlt/offen aus ihrem Status berechnet.
//    Gemeldet werden: Rechnung fehlt (zählt in totals.missing), mehrere Rechnungen zu einer Zahlung, Entwurf mit Fehlertext (z. B. Betrag weicht
//    ab, KA-1), Summe ≠ eingezogener Betrag, storniert (ohne Ersatz), nicht versendet, Rechnung ohne passende Zahlung (B5), Erstattung
//    (Gutschrift-Vorschlag unter „Zur Prüfung“, verschwindet nach der Gutschrift) und Rückbuchung (Forderung wieder offen, keine Gutschrift, B10).
//    Rechnungen mit „Mollie tr_…“ in der Notiz zählen nie als Blitzdings-Rechnung (reserved); „zugeordnet“ (linked) sind nur die, die zu einer
//    Zahlung gehören – alle anderen bleiben unter „ohne Zuordnung“ sichtbar, solange sie offen sind (alte Kantineur-Version: alle, B5).
function abgleichKantineur(k, o) {
  if (!k) return null;
  const { sevAllInv, sevById, link, linked } = o, reserved = o.reserved || {}, eu = n => (+n || 0).toFixed(2).replace(".", ",") + " €";
  const byPid = {}; sevAllInv.forEach(i => { if (i.mpid && i.type !== "SR") { (byPid[i.mpid] = byPid[i.mpid] || []).push(i); reserved[i.id] = 1; } });
  const nrOf = i => i.nr || "Entwurf", isOpen = i => (i.status === 200 || i.status === 750) && (+i.open || 0) > 0.005, isPaid = i => i.status === 750 || i.status === 1000;
  const subs = k.subscribers || {}, sub0 = (subs.paying || 0) + " zahlende Kantinen · MRR " + eu((k.mrrCents || 0) / 100) + (+subs.pastDue > 0 ? " · " + subs.pastDue + "× Zahlung offen" : "") + (+subs.activeWithoutMollie > 0 ? " · " + subs.activeWithoutMollie + "× ohne Monatsabo" : "");
  const head = { src: "kantineur", key: "kantineur", name: "Kantineur-Abos", sub: sub0, unbilled: 0, refund: 0, auto: true, action: null };
  if (!(+k.apiVersion >= 2) || !Array.isArray(k.payments) || !o.sevOk) {   // alte Kantineur-Version bzw. Buchhaltung nicht geladen (sonst „fehlt“ als Fehlalarm)
    const g = round2((k.revenueGrossCents || 0) / 100), late = o.today ? ymdAdd(o.today, -3) : "";
    // ohne Zahlungsliste: offene Kantineur-Rechnungen bleiben „ohne Zuordnung“ und werden hier gemeldet (z. B. 11,63 statt 9,69 €, KA-1)
    const notes = o.sevOk ? sevAllInv.filter(i => i.mpid && i.type !== "SR" && !i.cancelled && isOpen(i) && (!late || String(i.date || "") <= late)).slice(0, 40)
      .map(i => ({ lvl: "warn", text: "Rechnung " + nrOf(i) + " (" + (i.contact || "Kantine") + ", " + eu(i.gross) + ", Mollie " + i.mpid + ") ist seit " + deDate(i.date) + " offen – Kantineur zieht per Mollie ein: Betrag und Mollie-Zahlung prüfen (nichts wird automatisch geändert).", inv: i.id })) : [];
    return Object.assign(head, { invoiced: g, paid: g, open: 0, last: null, invoices: [], notes: notes.length ? notes : undefined });
  }
  const links = [], notes = [], miss = [], used = {}; let missingCents = 0;
  k.payments.forEach(p => {
    const g = round2((+p.grossCents || 0) / 100), when = p.paidAt ? deDate(String(p.paidAt).slice(0, 10)) : "", who = (p.canteenName || "Kantine") + (when ? " (" + when + ")" : "");
    // alle Rechnungen zu dieser Zahlung: gemeldete invoiceId UND „Mollie tr_…“ in der Notiz (B5 – eine zweite Rechnung bleibt so sichtbar)
    const byId = p.invoiceId ? sevById[String(p.invoiceId)] || null : null, cand = byId ? [byId] : [];
    (byPid[p.molliePaymentId] || []).forEach(i => { if (cand.indexOf(i) < 0) cand.push(i); });
    const live = cand.filter(i => !i.cancelled);
    cand.forEach(i => { used[i.id] = 1; linked[i.id] = 1; });
    if (!cand.length && p.invoiceId) { const l = link({ id: String(p.invoiceId), nr: p.invoiceNumber || "", date: String(p.paidAt || "").slice(0, 10), gross: g }); if (l) { if (l.id) linked[l.id] = 1; links.push(l); } return; }   // (noch) nicht geladen
    if (!cand.length) {
      missingCents += +p.grossCents || 0;
      miss.push({ id: "", nr: "", date: String(p.paidAt || p.createdAt || "").slice(0, 10), gross: g, paid: 0, open: 0, state: "fehlt", label: "Rechnung fehlt" });
      notes.push({ lvl: "bad", text: "Rechnung fehlt: " + who + " · " + eu(g) + " eingezogen" + (p.invoiceError ? " – " + p.invoiceError : " – im Kantineur-Abo-Bereich „Nochmal versuchen“") });
      return;
    }
    // gültige Rechnung: die gemeldete, sonst ein Ersatz mit derselben Mollie-ID (gemeldete storniert → Ersatz, keine Warnung)
    const inv = live.length ? (byId && !byId.cancelled ? byId : live[0]) : (byId || cand[0]);
    (live.length ? live : [inv]).forEach(i => { const l = link({ id: i.id, nr: i.nr, date: i.date, gross: i.gross }); if (l) links.push(l); });
    if (live.length > 1) notes.push({ lvl: "bad", text: "Mehrere Rechnungen zur Zahlung " + who + ": " + live.map(nrOf).join(", ") + " – doppelt angelegt? Eine davon stornieren bzw. den Entwurf löschen (nicht automatisch).", inv: live.filter(i => i !== inv)[0].id });
    if (!live.length) notes.push({ lvl: "warn", text: "Rechnung " + nrOf(inv) + " zu " + who + " ist storniert – die Zahlung hat keine gültige Rechnung.", inv: inv.id });
    else if (Math.abs((+inv.gross || 0) - g) > 0.005) notes.push({ lvl: "bad", text: "Rechnung " + nrOf(inv) + " lautet auf " + eu(inv.gross) + ", eingezogen wurden " + eu(g) + " (" + who + ") – bitte prüfen, nichts wird automatisch geändert.", inv: inv.id });
    if (live.length && inv.status === 100) notes.push({ lvl: "warn", text: "Rechnungsentwurf für " + who + " nicht versendet" + (p.invoiceError ? ": " + p.invoiceError : "") + ".", inv: inv.id });
    else if (live.length && p.invoiceState === "unsent") notes.push({ lvl: "info", text: "Rechnung " + nrOf(inv) + " für " + who + " wurde nicht per Mail versendet" + (p.invoiceError ? ": " + p.invoiceError : "") + ".", inv: inv.id });
    if (!live.length) return;
    // Rückbuchung (Chargeback): keine Entgeltminderung, die Forderung besteht weiter → nie ein Gutschrift-Vorschlag (B10)
    if (+p.chargedBackCents > 0) notes.push({ lvl: "warn", text: "Rückbuchung " + eu(+p.chargedBackCents / 100) + " zu Rechnung " + nrOf(inv) + " (" + who + ") – die Forderung ist wieder offen, keine Gutschrift. Betrag beim Verein einholen (Kantineur: „Zahlung offen“).", inv: inv.id });
    // Erstattung: Gutschrift-Vorschlag „Zur Prüfung“; ist sie gebucht (Gutschrift zur Rechnung), verschwindet der Hinweis (B11)
    const rf = round2((+p.refundedCents || 0) / 100), cr = +inv.credited || 0;
    if (rf > 0.005 && cr < rf - 0.005) notes.push({ lvl: isPaid(inv) ? "info" : "warn", text: "Erstattung " + eu(rf - cr) + " zu Rechnung " + nrOf(inv) + " (" + who + ") – " + (isPaid(inv) ? "Gutschrift-Vorschlag unter „Zur Prüfung“ (nur auf Klick)." : "Rechnung noch offen: zuerst die Mollie-Zahlung zuordnen, danach kommt der Gutschrift-Vorschlag."), inv: inv.id });
  });
  // Rechnungen mit Mollie-ID, die zu keiner gemeldeten Zahlung des Jahres gehören (z. B. zweite Rechnung mit anderer Notiz, falscher Betrag): sichtbar lassen (B5)
  if (!k.paymentsTruncated && o.year) sevAllInv.filter(i => i.mpid && i.type !== "SR" && !i.cancelled && !used[i.id] && String(i.date || "").slice(0, 4) === String(o.year)).slice(0, 40)
    .forEach(i => notes.push({ lvl: isOpen(i) ? "bad" : "warn", text: "Rechnung " + nrOf(i) + " (" + (i.contact || "Kantine") + ", " + eu(i.gross) + ", Mollie " + i.mpid + ") passt zu keiner Kantineur-Zahlung – doppelt oder falsch angelegt? Bitte prüfen (nichts wird automatisch geändert).", inv: i.id }));
  const st = sumState(links), all = links.concat(miss).sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")));
  return Object.assign(head, { invoiced: round2(st.invoiced), paid: round2(st.paid), open: round2(st.open), missing: miss.length, missingAmount: round2(missingCents / 100),
    last: all[0] || null, invoices: all.slice(0, 4), notes: notes.length ? notes.slice(0, 40) : undefined });
}

function abgleichBuild(ctx) {
  const { year, today, sev, bill, sitesSnap, kochdu, valuero, blitz, blitzAll, kantineur } = ctx;
  // Nachschlagen per ID in der vollständigen Liste; Heuristiken (Referenz, Name+Betrag, Sammelrechnung) und „oldest“ bleiben auf den neuesten 600
  const sevAllInv = (sev && (sev.invoicesAll || sev.invoices)) || [];
  const sevInv = sev && sev.invoicesAll ? sev.invoicesAll.slice(0, 600) : ((sev && sev.invoices) || []);
  const sevById = {}; sevAllInv.forEach(i => { sevById[i.id] = i; });
  const oldest = sevInv.length >= 600 ? sevInv.reduce((m, i) => (i.date && (!m || i.date < m) ? i.date : m), "") : "";
  const link = (r) => invLink(r, sevById, oldest);
  const linked = {};      // sevDesk-IDs, die einer Quelle zugeordnet sind
  const items = [];
  const P = bill.prices || {};
  const recs = key => (bill.invoices && bill.invoices[key]) || [];
  // 1) Websites (Hosting/Domain/Mail)
  const monthsIncl = (a, b) => (+b.slice(0, 4) * 12 + +b.slice(5, 7)) - (+a.slice(0, 4) * 12 + +a.slice(5, 7)) + 1;   // angefangene Monate von a bis b
  cockpitSites(sitesSnap, bill).forEach(s => {
    const c = siteCfgOf(bill, s); if (c.own || !c.active || c.hidden) return;   // hidden: Website gibt es nicht mehr – nicht mehr fällig (WEB-7)
    const lines = siteLinesOf(s, c, P); const sum = round2(lines.reduce((a, l) => a + l.amount, 0)); if (sum <= 0) return;
    const recArr = recs("site:" + s.key), links = recArr.map(link); links.forEach(l => { if (l && l.id) linked[l.id] = 1; });
    const n = +P.period || 12, tax = isFinite(+P.taxRate) ? +P.taxRate : 20;
    // Storno: ist die Rechnung des letzten Zeitraums storniert, gilt dieser Zeitraum wieder als offen („wirksam verrechnet bis“).
    // billing.json bleibt unverändert; nur wenn billedUntil noch auf diesen Eintrag zeigt (sonst gilt eine Änderung von Hand).
    const dead = links.map(l => !!l && l.state === "storniert");
    let top = -1; recArr.forEach((r, i) => { if (!r || !r.to) return; if (top < 0 || r.to > recArr[top].to || (r.to === recArr[top].to && dead[top] && !dead[i])) top = i; });
    const storno = top > -1 && dead[top] && c.billedUntil === recArr[top].to;
    const liveTo = recArr.reduce((m, r, i) => (r && r.to && !dead[i] && r.to > m ? r.to : m), "");
    const billedUntil = !storno ? c.billedUntil : (recArr[top].from ? [ymdAdd(recArr[top].from, -1), liveTo].sort().pop() : liveTo) || null;
    // Stichtag 1.1.: jährlich je Kalenderjahr verrechnet; fällig erst ab 1.1. (nie verrechnete nur im Jänner – nach Storno sofort).
    // Jahresmodus anteilig ab Startmonat (Simon 28.10.2026): mit Aktivierungsdatum (activeSince) ab diesem Monat bis 31.12., sofort fällig;
    // nach einer Pause erst ab dem Monat der Wiederaufnahme. Ohne Aktivierungsdatum (vor dieser Regel aktiviert) wie bisher.
    const yearly = n === 12 && P.yearStart !== false;
    const startM = yearly && c.activeSince ? c.activeSince.slice(0, 8) + "01" : "";
    let from = billedUntil ? ymdAdd(billedUntil, 1) : (yearly ? (startM || today.slice(0, 4) + "-01-01") : today);
    if (startM && startM > from) from = startM;
    const due = storno && !billedUntil ? true : yearly ? (billedUntil ? billedUntil < today : (!!startM || today.slice(5, 7) === "01")) : (!billedUntil || billedUntil < today);
    const to = yearly ? from.slice(0, 4) + "-12-31" : ymdAdd(ymdAddMonths(from, n), -1);
    const st = sumState(links);
    // Rechnung für einen Zeitraum: fac = Anteil am Abrechnungszeitraum (Jahresmodus: angefangene Monate ÷ 12)
    const mk = (f, t, fac) => { const sp = deDate(f) + " – " + deDate(t), mo = monthsIncl(f, t), part = fac < 0.999 ? " (anteilig " + mo + " von " + n + " Monaten)" : "", ls = lines.map(l => ({ name: l.name, amount: round2(l.amount * fac) }));
      return { amount: round2(ls.reduce((a, l) => a + l.amount, 0)), action: { kind: "site", title: "Rechnung · " + s.name, contactName: c.customer || s.name, deliveryDate: f, deliveryDateUntil: t, headText: "Leistungen für " + (s.domain || s.name) + " im Zeitraum " + sp + ".",
        items: ls.map(l => Object.assign({ name: l.name, text: "Zeitraum " + sp + part, qty: 1, priceGross: round2(P.gross ? l.amount : l.amount * (1 + tax / 100)), taxRate: tax }, P.gross ? {} : { priceNet: l.amount })),   // Nettopreise bleiben netto-genau (A10)
        after: { billing: { key: "site:" + s.key, from: f, to: t, label: s.name }, siteCustomer: c.customer ? null : s.key } } }; };
    const cur = mk(from, to, yearly ? Math.min(12, Math.max(1, monthsIncl(from, to))) / 12 : 1);
    items.push({ src: "website", key: "site:" + s.key, name: c.customer || s.name, sub: (s.domain || s.name) + " · " + (storno && due ? "storniert – wieder zu verrechnen" : billedUntil ? "verrechnet bis " + deDate(billedUntil) : "noch nie verrechnet"),
      unbilled: due ? cur.amount : 0, invoiced: round2(st.invoiced), paid: round2(st.paid), open: round2(st.open), refund: 0, billedUntil: billedUntil || null, storno: storno && due ? true : undefined, last: links[links.length - 1] || null, invoices: links.slice(-4).reverse(),
      next: { from, to, amount: cur.amount, date: due ? from : (billedUntil ? (from > today ? from : ymdAdd(billedUntil, 1)) : (yearly ? (+today.slice(0, 4) + 1) + "-01-01" : today)) }, nextAction: due ? undefined : cur.action, recCount: recArr.length, action: due ? cur.action : null });
    // Storno einer früheren Periode (WEB-2): jeder stornierte Zeitraum vor „verrechnet bis“, den kein gültiger Eintrag abdeckt, wird ein eigener Posten
    // (eigener Schlüssel je Zeitraum, damit „Ausblenden“ nur diesen trifft; die Abrechnung landet trotzdem unter site:<Website>).
    const gaps = {};
    recArr.forEach((r, i) => {
      if (!dead[i] || !r || !r.from || !r.to || !billedUntil || r.to > billedUntil || gaps[r.from]) return;
      if (recArr.some((q, j) => !dead[j] && q && q.from && q.to && q.from <= r.from && q.to >= r.to)) return;
      gaps[r.from] = 1; const g = mk(r.from, r.to, yearly ? Math.min(12, Math.max(1, monthsIncl(r.from, r.to))) / 12 : 1);
      items.push({ src: "website", key: "site:" + s.key + "@" + r.from, name: c.customer || s.name, sub: (s.domain || s.name) + " · storniert (" + (links[i].label || "storniert") + ") – Zeitraum " + deDate(r.from) + " – " + deDate(r.to) + " wieder zu verrechnen",
        unbilled: g.amount, invoiced: 0, paid: 0, open: 0, refund: 0, billedUntil: billedUntil || null, gap: { site: "site:" + s.key, from: r.from, to: r.to }, storno: true, last: links[i], invoices: [links[i]], action: g.action });
    });
  });
  if (ctx.sitesOnly) return { items };   // Website-Automatik (site-auto.js): nur dieser Abschnitt
  // 2) kochdu: Bar-Gebühren je Restaurant. kochdu rechnet seit 15.10.2026 selbst ab (Monatsrechnung am 1., Online-Provisionen behält Mollie ein):
  //    keine eigene Rechnung mehr (KO-4); „zu verrechnen“ ist nur der Rückstand abgeschlossener Monate (barDueCents) – Ein-Klick dafür im kochdu-Reiter
  //    (billMonth); der laufende Monat (barCurrentMonthCents) kommt am 1. automatisch. Die Monatsrechnungen von kochdu werden verlinkt (KO-3/X5),
  //    verrechnet/bezahlt/offen kommen aus der Buchhaltung. Ältere kochdu-Version ohne barDueCents: offen wie bisher (inkl. laufendem Monat), ohne Aktion.
  ((kochdu && kochdu.restaurants) || []).forEach(r => {
    const hasDue = r.barDueCents != null, open = round2((+(hasDue ? r.barDueCents : r.barOpenCents) || 0) / 100), cur = round2((+r.barCurrentMonthCents || 0) / 100);
    const settled = round2((+r.barSettledCents || 0) / 100), online = round2((+r.onlineProvisionCents || 0) / 100);
    const own = recs("kochdu:" + r.id).map(link), ko = (r.invoices || []).filter(i => i && i.docId && !i.deleted && (i.docType || "Invoice") === "Invoice")
      .map(i => link({ id: String(i.docId), nr: i.nr || "", date: String(i.at || "").slice(0, 10) || (i.month ? i.month + "-01" : ""), gross: (+(i.docGrossCents != null ? i.docGrossCents : i.grossCents) || 0) / 100 }));
    const seenId = {}, links = own.concat(ko).filter(l => { if (!l) return false; if (!l.id) return true; if (seenId[l.id]) return false; seenId[l.id] = 1; linked[l.id] = 1; return true; });
    if (open < 0.005 && cur < 0.005 && settled < 0.005 && !links.length && online < 0.005) return;
    const st = sumState(links), stOwn = sumState(own.filter(Boolean));
    // per Monatsrechnung verrechnet (neue kochdu-Version liefert es, sonst die verlinkten Monatsrechnungen) – nur der Rest ist „ohne Rechnung“
    const viaMonth = r.barInvoicedCents != null ? round2(((+r.barInvoicedCents || 0) + (+r.barBalancedCents || 0)) / 100) : round2(sumState(ko.filter(Boolean)).gross);   // Gutschriften (z. B. doppelt verrechnet) machen nichts „ohne Rechnung“ (A3)
    const dead = ko.filter(l => l && l.state === "storniert");
    items.push({ src: "kochdu", key: "kochdu:" + r.id, name: r.name || "Restaurant", sub: (+r.barOrders || 0) + " Bar-Bestellungen · Online-Provision " + online.toFixed(2).replace(".", ",") + " € (automatisch)" +
        (cur > 0.005 ? " · laufend " + cur.toFixed(2).replace(".", ",") + " € – wird am 1. automatisch verrechnet" : !hasDue && open > 0.005 ? " · inkl. laufendem Monat – kochdu verrechnet am 1. automatisch" : "") +
        (dead.length ? " · Monatsrechnung " + (dead[dead.length - 1].nr || "") + " storniert – im kochdu-Reiter neu abrechnen" : "") + (r.billingExclude ? " · von der Barabrechnung ausgenommen" : ""),
      unbilled: r.billingExclude ? 0 : open, invoiced: round2(Math.max(st.invoiced, settled)), paid: round2(st.paid), open: round2(st.open), refund: 0, pendingAuto: cur, auto: true,
      settledWithoutInvoice: round2(Math.max(0, settled - viaMonth - stOwn.gross)), last: links[links.length - 1] || null, invoices: links.slice(-4).reverse(), action: null });
  });
  // 3) VALUERO: Vermittlungsgebühren je Objekt nach Aufenthalt (Anreisemonat), nicht nach Buchungsdatum: bis dahin stornierte Buchungen
  //    fallen von selbst heraus. Bis Ende 2026 quartalsweise am 1. für das abgelaufene Quartal (1.1.2027: Oktober–Dezember), ab 1.1.2027
  //    monatlich am 1. für die Aufenthalte des Vormonats (Simon 30.10.2026). Alte Abrechnungen ohne Zeitraum werden bei der ersten Rechnung abgezogen.
  const qEnd = d => { const y = +d.slice(0, 4), q = Math.floor((+d.slice(5, 7) - 1) / 3); return q === 0 ? (y - 1) + "-12-31" : y + "-" + String(q * 3).padStart(2, "0") + "-" + (q === 2 || q === 3 ? "30" : "31"); };
  const pEnd = d => (d >= VA_MONTHLY_FROM ? ymdAdd(d.slice(0, 8) + "01", -1) : qEnd(d));          // letzter Tag des zuletzt abgeschlossenen Abrechnungszeitraums
  const yEnd = String(year) + "-12-31", dueThrough = pEnd(today <= yEnd ? today : ymdAdd(yEnd, 1));
  const nextQ = ymdAdd(dueThrough, 1) >= VA_MONTHLY_FROM ? ymdAddMonths(ymdAdd(dueThrough, 1), 1) : ymdAdd(qEnd(ymdAddMonths(dueThrough.slice(0, 8) + "01", 4)), 1);   // nächster Abrechnungstag
  const vaCycle = today >= VA_MONTHLY_FROM ? "monatlich nach Aufenthalt" : "quartalsweise nach Aufenthalt, ab " + deDate(VA_MONTHLY_FROM) + " monatlich";
  const vaPrevBy = {}; (((ctx.valueroPrev && ctx.valueroPrev.objects) || [])).forEach(o => { vaPrevBy[o.key] = o; });
  const winStart = (+year - 1) + "-01-01", prevEnd = (+year - 1) + "-12-31";
  // Vorjahr nicht geladen (Abruf gescheitert/Zeitüberschreitung oder Quelle meldet Fehler) → Zeiträume im Vorjahr nicht beurteilbar (VA-2)
  const vaPrevMissing = k => !ctx.valueroPrev || (ctx.valueroPrev.missing || []).some(x => x.key === k);
  const VS = bill.valuero || {}, eu = v => round2(v).toFixed(2).replace(".", ",") + " €";
  const monDE = ym => { const M = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]; return M[+String(ym).slice(5, 7) - 1] + " " + String(ym).slice(0, 4); };
  // Abrechnungen eines Hauses im Fenster (Vorjahr + gewähltes Jahr); stornierte zählen nicht (bleiben zur Anzeige in invoices).
  // Nachverrechnungen (adj) tragen keinen eigenen Zeitraum (from/to bleiben leer, sonst verschöbe sich „verrechnet bis“), sondern je
  // gedecktem Abrechnungszeitraum einen Teilbetrag (parts) – im Fenster, solange ihr letzter Teilzeitraum hineinreicht.
  const adjTo = x => (Array.isArray(x.parts) ? x.parts : []).reduce((m, p) => (p && p.to > m ? p.to : m), "");
  const vaRecs = k => { const recAll0 = recs("valuero:" + k), linksAll = recAll0.map(link); linksAll.forEach(l => { if (l && l.id) linked[l.id] = 1; });
    const inWin = recAll0.map(x => String(x.to || adjTo(x) || x.date || "") >= winStart), all = recAll0.filter((x, i) => inWin[i]), links = linksAll.filter((l, i) => inWin[i]);
    const net = all.map((x, i) => (+x.gross || 0) - (+(links[i] && links[i].credited) || 0)), ok = all.map((x, i) => !(links[i] && links[i].state === "storniert")), live = all.filter((x, i) => ok[i]);   // Gutschriften zur Rechnung abziehen
    const liveAll = recAll0.map((x, i) => ({ x, l: linksAll[i] })).filter(o => !(o.l && o.l.state === "storniert"));   // alle gültigen Einträge (Zeitraum-Abgleich), mit Link (Gutschriften)
    return { links, live, liveAll, deadAll: recAll0.filter((x, i) => linksAll[i] && linksAll[i].state === "storniert"), billedSum: round2(all.reduce((a, x, i) => a + (ok[i] ? net[i] : 0), 0)), adjSum: round2(all.reduce((a, x, i) => a + (ok[i] && x.adj ? net[i] : 0), 0)), invoicedYear: round2(all.reduce((a, x, i) => a + (ok[i] && String(x.date || "").slice(0, 4) === String(year) ? net[i] : 0), 0)),   // „Verrechnet <Jahr>“
      st: sumState(links.filter(l => l.state !== "manuell")), billedUntil: live.reduce((m, x) => (x.to && !x.adj && x.to > m ? x.to : m), "") }; };
  // Antonhaus: Ein-Klick-Vorschlag „Umstellung auf Anreise übernehmen“ (VA-1) – was bis zum Stichtag nach Eingang verrechnet wurde, gegen die Angaben von Antonhaus
  const vaSwitchLines = (t, arr) => { const cut = t.cutoffDate || "2026-09-30", pre = arr.filter(x => !x.to || x.to <= cut), billed = round2(pre.reduce((a, x) => a + (+x.gross || 0), 0)), nrs = pre.map(x => (x.id ? x.nr || (link(x) || {}).nr || "Rechnung" : "Startwert")).filter(Boolean).join(" + ");
    const legacyT = round2((t.legacyMonths || []).reduce((a, m) => a + (+m.provisionCents || 0), 0) / 100), D = round2(legacyT - billed), tol = 0.01 * Math.max(1, (t.legacyMonths || []).length);
    return ["Bis " + deDate(cut) + " nach Buchungseingang verrechnet: " + eu(billed) + (nrs ? " (" + nrs + ")" : "") + " – bleibt so bestehen",
      "Antonhaus rechnet dieselben Buchungen heute (Regel vom 01.10.2026): " + eu(legacyT),
      "Davon Anreise ab " + deDate(ymdAdd(cut, 1)) + ": " + eu((+t.prebilledArrivalAfterCutoffCents || 0) / 100) + " – wird bei der Abrechnung dieser Anreisemonate abgezogen und auf der Rechnung ausgewiesen",
      +t.notPrebilledArrivalUntilCutoffCents > 0 ? "Nie verrechnete Anreisen bis " + deDate(cut) + " (erst danach eingegangen bzw. angenommen): " + eu(t.notPrebilledArrivalUntilCutoffCents / 100) + " – erscheint danach als Nachverrechnung" : "",
      Math.abs(D) > tol ? (D < 0 ? "Abweichung " + eu(D) + ": seither storniert oder gesenkt – erscheint danach als „zu viel verrechnet“ (Gutschrift prüfen)" : "Abweichung +" + eu(D) + ": damals noch nicht bestätigt oder seither gestiegen – erscheint danach als Nachverrechnung") : "Abgleich mit den verrechneten Beträgen: passt"].filter(Boolean); };
  // Quelle ohne gültige Antwort (Fehler, 502/503, ok:false) bzw. ganzer Abruf gescheitert: Hinweis statt Verrechnen/Erstattung (VA-2)
  const vaKeys = new Set(((valuero && valuero.objects) || []).map(o => "valuero:" + o.key)), vaMiss = ((valuero && valuero.missing) || []).slice();
  if (!valuero && (ctx.valueroConfigured != null ? ctx.valueroConfigured : !!(VALUERO_PARTNER.token || ANTONHAUS.token || ALPINAPPART.key))) Object.keys(bill.invoices || {}).filter(k => k.indexOf("valuero:") === 0).forEach(k => vaMiss.push({ key: k.slice(8), error: "Gebührendaten VALUERO fehlen" }));
  vaMiss.forEach(x => {
    const key = "valuero:" + x.key; if (vaKeys.has(key)) return; vaKeys.add(key);
    const R = vaRecs(x.key), lbl = (recs(key).map(r => String(r.label || "").replace(/\s*\(.*\)\s*$/, "")).filter(Boolean).pop()) || x.name || x.key, msg = (x.error || "Gebührendaten fehlen") + (x.moved ? "" : " – neu laden");
    items.push({ src: "valuero", key, name: x.name || lbl, sub: msg, unbilled: 0, invoiced: R.billedSum, invoicedYear: R.invoicedYear, paid: round2(R.st.paid), open: round2(R.st.open), refund: 0, nextBilling: nextQ, billedUntil: R.billedUntil || null,
      blocked: msg, missing: true, last: R.links[R.links.length - 1] || null, invoices: R.links.slice(-4).reverse(), action: null });
  });
  ((valuero && valuero.objects) || []).forEach(o => {
    const key = "valuero:" + o.key, set = VS[o.key] || {}, notes = [], recAll = recs(key);
    const months = [].concat((vaPrevBy[o.key] && vaPrevBy[o.key].months) || [], o.months || []).filter(m => /^\d{4}-\d{2}$/.test(m.month || ""));
    // Antonhaus nach der Umstellung: Schnappschuss (bei Simons Bestätigung gespeichert) = je Anreisemonat schon mit Startwert/RE-1272 nach Eingang verrechnet
    const sw = o.key === "antonhaus" && set.switch && set.switch.prebilledByMonth ? set.switch : null;
    // A4: abgezogen wird je Anreisemonat nur die Gebühr der schon verrechneten Buchungen nach HEUTIGER Regel (prebilledCurrentRule…) – neue Buchungen
    // desselben Monats werden normal verrechnet. Was RE-1272 darüber hinaus (5 % statt 2 %) verrechnet hat, ist nur ein Hinweis. Fehlt der Wert im
    // Schnappschuss (ältere Antonhaus-Version), gilt der damalige Betrag – lieber zu wenig als doppelt verrechnen.
    const swCur = sw && sw.prebilledCurrentRuleByMonth && typeof sw.prebilledCurrentRuleByMonth === "object" ? sw.prebilledCurrentRuleByMonth : null;
    const preFullOf = mk => (sw ? Math.max(0, Math.round(+sw.prebilledByMonth[mk] || 0)) : 0);
    const preOf = mk => { const full = preFullOf(mk); return swCur && swCur[mk] != null && isFinite(+swCur[mk]) ? Math.min(full, Math.max(0, Math.round(+swCur[mk]))) : full; };
    // Umstellung (ältere Version) ohne Werte nach heutiger Regel: abgezogen wird der damalige Betrag – sichtbar machen statt still (R3-11)
    const swCurMiss = sw ? Object.keys(sw.prebilledByMonth).filter(mk => /^\d{4}-\d{2}$/.test(mk) && +sw.prebilledByMonth[mk] > 0 && !(swCur && swCur[mk] != null && isFinite(+swCur[mk]))).sort() : [];
    if (swCurMiss.length) notes.push("Umstellung ohne Gebühren nach heutiger Regel übernommen (ältere Antonhaus-Version): für " + swCurMiss.map(monDE).join(", ") + " wird der damals verrechnete Betrag abgezogen – neue Buchungen dieser Anreisemonate werden so nicht verrechnet. Sobald Antonhaus die Werte liefert: Umstellung zurücknehmen und neu bestätigen.");
    // Abrechnungsbeginn (VA-7): im Plattform-Admin festgelegt oder hier bestätigt; gilt nur für noch nicht verrechnete Monate (A8: nie eine Erstattung)
    const start = o.billingStart || (/^\d{4}-\d{2}-01$/.test(set.start || "") ? set.start : null);
    // Monatswerte (Cent). lo = was mindestens verrechnet sein muss (fällig, Nachverrechnung): Gebühr − eingespielte Altbuchungen (nie verrechnen,
    // Simon 28.10.2026; nicht bei Antonhaus) − bei Online-Zahlung einbehalten (VA-3) − schon mit RE-1272 verrechnet (heutige Regel); vor dem
    // Abrechnungsbeginn 0. hi = was höchstens verrechnet sein darf (Erstattung): ohne Abzug der Altbuchungen (A9) und ohne Abrechnungsbeginn (A8).
    const P3 = m => {
      const g0 = +m.provisionCents || 0, imp = o.key === "antonhaus" ? 0 : Math.min(Math.max(0, g0), +m.importedCents || 0), mol = +m.mollieFeesCents || 0, pre = preOf(m.month);
      const g = g0 - imp, molD = Math.min(mol, Math.max(0, g)), preD = Math.max(0, Math.min(pre, g - molD)), net = g - molD - preD;
      const molH = Math.min(mol, Math.max(0, g0)), preH = Math.max(0, Math.min(pre, g0 - molH)), hi = g0 - molH - preH;
      return { g0, gross: g, imp, mol: molD, pre: preD, net, lo: start && m.month + "-01" < start ? 0 : net, hi,
        molOver: mol - molH, preOver: pre - preH, ruleDiff: preFullOf(m.month) - pre, cxl: +m.mollieFeesCancelledCents || 0 }; };
    // schon verrechnete Monate, für die die Quelle nichts mehr liefert (z. B. Buchung storniert), trotzdem prüfen
    if (sw) Object.keys(sw.prebilledByMonth).forEach(mk => { if (/^\d{4}-\d{2}$/.test(mk) && mk >= winStart.slice(0, 7) && mk <= yEnd.slice(0, 7) && !months.some(x => x.month === mk)) months.push({ month: mk, provisionCents: 0 }); });
    const sumP = (a, b, f) => round2(months.filter(m => m.month + "-01" >= a && m.month + "-01" <= b).reduce((t, m) => t + P3(m)[f], 0) / 100);
    const sumM = (a, b) => sumP(a, b, "net");
    const R = vaRecs(o.key), billedUntil = R.billedUntil, billedSum = R.billedSum;
    const legacy = billedUntil ? 0 : round2(billedSum - R.adjSum);                                  // Altbestand ohne Zeitraum (Nachverrechnungen zählen über ihre Zeiträume)
    const first = (months.find(m => (+m.provisionCents || 0) > 0) || {}).month;
    let from = billedUntil ? ymdAdd(billedUntil, 1) : (first ? first + "-01" : winStart);
    if (start && start > from) from = start;
    // Vorjahr geladen, aber dieses Haus fehlt darin (bzw. ohne Monate), obwohl es im Vorjahr Abrechnungen gibt: Vorjahr nicht beurteilbar (R3-5) –
    // keine Erstattung/Nachverrechnung für Vorjahres-Zeiträume; liegt der fällige Zeitraum selbst im Vorjahr, gesperrt wie „Daten fehlen“
    const pv = vaPrevBy[o.key], touchesPrev = x => (x.from && x.to ? x.from <= prevEnd && x.to >= winStart : x.adj ? (Array.isArray(x.parts) ? x.parts : []).some(p => p && String(p.from || "") <= prevEnd) : String(x.date || "") <= prevEnd);
    // fälliger Zeitraum beginnt im Vorjahr – nicht beim bloßen Standardbeginn eines Hauses ohne Abrechnung, Gebühren und Abrechnungsbeginn (R4-5)
    const fromPrev = from <= prevEnd && !!(billedUntil || first || start || R.liveAll.length);
    const prevUnk = !vaPrevMissing(o.key) && !(pv && Array.isArray(pv.months) && pv.months.length) && (fromPrev || R.liveAll.some(o2 => touchesPrev(o2.x)));
    if (prevUnk) notes.push("Gebührendaten " + (+year - 1) + " für dieses Haus fehlen (die Quelle liefert es für " + (+year - 1) + " nicht) – Vorjahr nicht geprüft, keine Erstattung oder Nachverrechnung dafür. Bitte neu laden bzw. in der Quelle prüfen.");
    // ── Abgleich je verrechnetem Zeitraum (A1/A2/A8/A9): jede Quartalsrechnung (bzw. zusammenhängende Gruppe) wird nur mit den Anreisemonaten
    //    IHRES Zeitraums verglichen; Nachverrechnungen zählen über ihre Teilzeiträume (parts) genau dort. Geprüft werden nur Zeiträume, deren
    //    Monate geladen sind (Vorjahr + gewähltes Jahr) – nie ein Zeitraum, der halb aus dem Fenster fällt.
    //    Antonhaus nach der Umstellung: Startwert + RE-1272 (bis zum Stichtag) zählen nicht als Zeitraum – ihr Anteil steckt je Anreisemonat im
    //    Abzug (Schnappschuss genau einmal); die Monate bis zum Stichtag bilden einen eigenen Zeitraum (dort kommen nur Nachverrechnungen dazu).
    const isLegacyRec = x => !!sw && !x.adj && (!x.to || x.to <= sw.cutoff);
    const groups = [];
    R.liveAll.filter(o2 => o2.x.from && o2.x.to && !o2.x.adj && !isLegacyRec(o2.x)).sort((a, b) => a.x.from.localeCompare(b.x.from)).forEach(o2 => {
      const g = groups[groups.length - 1], cr = +(o2.l && o2.l.credited) || 0;
      if (g && !g.legacy && o2.x.from <= g.to) { g.to = o2.x.to > g.to ? o2.x.to : g.to; g.gross += +o2.x.gross || 0; g.credited += cr; g.nrs.push(o2.x.nr || ""); }
      else groups.push({ from: o2.x.from, to: o2.x.to, gross: +o2.x.gross || 0, credited: cr, adj: 0, nrs: [o2.x.nr || ""] }); });
    // Altbestand ohne Zeitraum (vor den Quartalsrechnungen) wurde bei der ersten Quartalsrechnung abgezogen → gehört zu deren Zeitraum
    if (!sw && groups.length) R.liveAll.filter(o2 => !o2.x.adj && !o2.x.from && !o2.x.to).forEach(o2 => { groups[0].gross += +o2.x.gross || 0; groups[0].credited += +(o2.l && o2.l.credited) || 0; });
    let legacyCred = 0;
    if (sw) { const lf = Object.keys(sw.prebilledByMonth).filter(k => /^\d{4}-\d{2}$/.test(k)).sort()[0], y0 = String(sw.cutoff).slice(0, 4) + "-01-01";
      groups.unshift({ from: lf && lf + "-01" < y0 ? lf + "-01" : y0, to: sw.cutoff, gross: 0, credited: 0, adj: 0, nrs: [], legacy: true });
      R.liveAll.filter(o2 => isLegacyRec(o2.x)).forEach(o2 => { legacyCred += +(o2.l && o2.l.credited) || 0; }); }   // Gutschriften zu RE-1272 = bewusste Minderung
    // Zeitraum einer stornierten Quartalsrechnung vor „verrechnet bis“ (ohne gültigen Ersatz): eigener Zeitraum mit 0 verrechnet → Nachverrechnung
    R.deadAll.filter(x => x.from && x.to && !x.adj && !isLegacyRec(x) && billedUntil && x.to <= billedUntil).sort((a, b) => a.from.localeCompare(b.from)).forEach(x => {
      if (groups.some(q => q.from <= x.to && x.from <= q.to)) return;
      groups.push({ from: x.from, to: x.to, gross: 0, credited: 0, adj: 0, nrs: [], gap: true }); });
    groups.sort((a, b) => (b.legacy ? 1 : 0) - (a.legacy ? 1 : 0) || a.from.localeCompare(b.from));
    let adjUnknown = 0, adjInDue = 0; const adjNrs = [];
    R.liveAll.filter(o2 => o2.x.adj).forEach(o2 => {
      const parts = Array.isArray(o2.x.parts) ? o2.x.parts.filter(p => p && /^\d{4}-\d{2}-\d{2}$/.test(p.from || "") && /^\d{4}-\d{2}-\d{2}$/.test(p.to || "") && isFinite(+p.gross)) : [];
      if (!parts.length) { adjUnknown += +o2.x.gross || 0; adjNrs.push(o2.x.nr || "Entwurf"); return; }
      let credG = null; const pt = parts.reduce((a, p) => a + (+p.gross || 0), 0), fac = pt > 0.004 && +o2.x.gross > 0 ? +o2.x.gross / pt : 1;   // zählt der tatsächlich verrechnete Betrag
      parts.forEach(p => { const g = groups.find(q => q.from <= p.from && p.to <= q.to) || groups.find(q => q.from <= p.to && p.from <= q.to), v = round2((+p.gross || 0) * fac);
        if (g) { g.adj += v; if (!credG) credG = g; } else if (p.to >= from && p.from <= dueThrough) adjInDue += v; });   // Zeitraum storniert: zählt gegen die neue Quartalsrechnung
      if (credG) credG.credited += +(o2.l && o2.l.credited) || 0;   // Gutschrift zur Nachverrechnung
    });
    // je Zeitraum: zu viel (vor Gutschriften) bzw. zu wenig verrechnet; Gutschriften zählen für das ganze Haus – die angebotene Gutschrift geht
    // zur letzten Rechnung, nicht unbedingt zum Zeitraum, der zu viel verrechnet hat (A2: Gutschriften lösen nie eine Nachverrechnung aus)
    let overG = 0, credJ = 0, catchup = 0; const catchParts = [];
    groups.forEach(g => {
      g.lo = sumP(g.from, g.to, "lo"); g.hi = sumP(g.from, g.to, "hi");
      if (!(g.from >= winStart && g.to <= yEnd)) return;   // nicht vollständig geladen → nicht beurteilbar
      if (prevUnk && g.from <= prevEnd) return;              // Vorjahr für dieses Haus nicht geliefert (R3-5)
      const billed = round2(g.gross + g.adj), cu = round2(g.lo - billed);
      overG = round2(overG + Math.max(0, round2(billed - g.hi))); credJ = round2(credJ + g.credited);
      if (cu > 0.02) { catchup = round2(catchup + cu); catchParts.push({ from: g.from, to: g.to, gross: cu, gap: !!g.gap }); }
    });
    let refund0 = round2(Math.max(0, overG - credJ)), deliberate = round2(legacyCred + Math.max(0, credJ - overG));
    if (adjUnknown > 0.005) { catchup = 0; catchParts.length = 0; notes.push("Nachverrechnung " + adjNrs.join(", ") + " ohne Zeitraumangabe (" + eu(adjUnknown) + ") – bitte prüfen; bis dahin keine weitere Nachverrechnung vorgeschlagen"); }
    const gross = from <= dueThrough ? sumM(from, dueThrough) : 0;
    const open = round2(Math.max(0, gross - legacy - adjInDue));
    if (!billedUntil) refund0 = prevUnk ? 0 : round2(Math.max(0, legacy - gross));
    const refund = refund0 > 0.02 ? refund0 : 0;   // bis 2 Cent: Cent-Rundung älterer Cockpit-Rechnungen (X3), keine Erstattung
    // Sperren: Daten fehlen, falsche Datumsbasis, Umstellung/Freigabe/Abrechnungsbeginn offen → kein Verrechnen, keine Erstattung, nur Hinweis (+ Ein-Klick-Vorschlag)
    let blocked = "", proposal = null;
    // A12: Einträge ohne Quelle (vor dieser Version) stammen aus der Altquelle – Antonhaus/Alpinappart von ihrer eigenen Quelle, alle anderen von der Partner-Plattform
    const lastRec = recAll[recAll.length - 1] || null, lastSrc = lastRec ? (lastRec.src || ({ antonhaus: "antonhaus", alpinappart: "alpinappart" }[o.key] || "partner")) : "";   // im Zweifel einmal bestätigen lassen
    const swDead = sw && R.deadAll.some(x => x.id && !x.adj && (!x.to || x.to <= sw.cutoff));
    const needSrc = !!lastSrc && lastSrc !== o.src && set.ackSrc !== o.src && !(sw && sw.src === o.src);   // Umstellung mit Daten dieser Quelle bestätigt = Quelle bestätigt
    const needLive = o.src === "partner" && !!o.billingLiveSince && recAll.length > 0 && String(o.billingLiveSince).slice(0, 10) > String((lastRec && lastRec.date) || "") && set.ackLive !== o.billingLiveSince;
    if ((vaPrevMissing(o.key) && (fromPrev || R.live.length > 0)) || (prevUnk && fromPrev)) blocked = "Gebührendaten " + (+year - 1) + " fehlen – neu laden";
    else if ((o.basis || "arrival") !== "arrival") blocked = o.src === "antonhaus" ? "Antonhaus liefert noch nach Buchungseingang – Umstellung auf Anreise ausstehend (neue Antonhaus-Version nötig)" : o.src === "alpinappart" ? "Alpinappart kommt nicht von der Partner-Plattform – verrechnet wird nur über die Plattform (ab dem ersten Monat live)" : "Datumsbasis „" + (o.basis || "?") + "“ statt Anreise – nicht verrechenbar";
    else if (o.key === "antonhaus" && !sw && recAll.length) {
      blocked = "Umstellung auf Anreise noch nicht bestätigt – bis dahin kein Verrechnen";
      const trMiss = o.transition ? (o.transition.byArrivalMonth || []).filter(m => m && +m.prebilledCents > 0 && !(m.prebilledCurrentRuleCents != null && isFinite(+m.prebilledCurrentRuleCents))) : [];
      const trUnk = o.transition && +o.transition.unknownBookings > 0 ? +o.transition.unknownBookings : 0;
      if (trUnk) notes.push("Bei " + trUnk + " Buchung" + (trUnk === 1 ? "" : "en") + " mit Anreise ab " + deDate(ymdAdd(o.transition.cutoffDate || AH_CUTOFF, 1)) + " (" + eu((+o.transition.unknownCents || 0) / 100) + ") fehlt noch das Eingangsdatum aus Beds24 – die Plattform holt es beim nächsten Beds24-Abgleich (alle 6 Stunden). Umstellung erst danach, damit nichts doppelt oder gar nicht verrechnet wird.");
      else if (o.transition && trMiss.length) notes.push("Antonhaus liefert die schon verrechneten Gebühren noch nicht nach heutiger Regel (" + trMiss.map(m => monDE(m.month)).join(", ") + ") – Umstellung erst mit der neuen Antonhaus-Version, sonst würden neue Buchungen dieser Anreisemonate nie verrechnet.");
      else if (o.transition) proposal = { op: "vaswitch", key: o.key, label: "Umstellung übernehmen", title: "Antonhaus: Umstellung Buchungseingang → Anreise", lines: vaSwitchLines(o.transition, recAll) };
      else notes.push("Für die Umstellung fehlen die Daten der Partner-Plattform (Eingangsdatum je Buchung) – bitte neu laden.");
    } else if (swDead) blocked = "Eine bei der Umstellung schon verrechnete Rechnung (" + (sw.invoiceNr || "RE-1272") + ") ist inzwischen storniert – der Abzug stimmt so nicht mehr. Bitte prüfen (Umstellung zurücknehmen und neu bestätigen).";
    else if (needSrc || needLive) {
      blocked = [needSrc ? "Quelle gewechselt (" + lastSrc + " → " + o.src + ") – bitte prüfen, ob Zeiträume und Beträge passen" : "", needLive ? "Am " + deDate(String(o.billingLiveSince).slice(0, 10)) + " (neu) für die Abrechnung freigegeben – nach der letzten Abrechnung. Bitte Quelle und Zeitraum prüfen" : ""].filter(Boolean).join(" · ");
      proposal = Object.assign({ op: "vaack", key: o.key, label: "Passt – weiter ab " + deDate(from) + " verrechnen" }, needSrc ? { src: o.src } : {}, needLive ? { liveSince: o.billingLiveSince } : {});
    } else if (!recAll.length && !start) {
      blocked = "Abrechnungsbeginn festlegen – erst dann wird verrechnet";
      proposal = { op: "vastart", key: o.key, start: o.billingStartSuggestion || "", label: o.billingStartSuggestion ? "Ab " + monDE(o.billingStartSuggestion) + " verrechnen" : "Abrechnungsbeginn festlegen",
        lines: [o.firstOwnBookingOn ? "Erste eigene Buchung auf der Plattform: " + deDate(o.firstOwnBookingOn) : "", o.legacyBookings ? o.legacyBookings + " eingespielte Altbuchungen – werden nie verrechnet" : "", "Verrechnet wird ab dem ersten Monat live auf der Plattform (deine Regel vom 28.10.2026)."].filter(Boolean) };
    }
    const off = !!blocked, span = deDate(from) + " – " + deDate(dueThrough);
    const due = f => (from <= dueThrough ? sumP(from, dueThrough, f) : 0), fullDue = due("gross"), molDue = due("mol"), preDue = due("pre"), impDue = due("imp");
    // Hinweise ohne Aktion (Gutschrift nur auf Simons Entscheidung). Schon gebuchte Gutschriften ohne Erstattungsgrund (bewusste Minderung)
    // lassen die Hinweise verschwinden – in dieser Reihenfolge: RE-1272 nach alter Regel, seither storniert, Online mehr einbehalten, Storno-Provision.
    let rest = deliberate; const take = v => { const t = Math.min(rest, v); rest = round2(rest - t); return round2(v - t); };
    const ruleDiff = take(sumP(winStart, "9999-12-31", "ruleDiff")), preOver = take(sumP(winStart, "9999-12-31", "preOver")), molOver = take(sumP(winStart, "9999-12-31", "molOver")), cxl = take(sumP(winStart, "9999-12-31", "cxl"));
    if (impDue > 0.005) notes.push("Eingespielte Altbuchungen im fälligen Zeitraum nicht verrechnet: " + eu(impDue));
    if (refund0 > 0.005 && !refund) notes.push("Rundungsdifferenz " + eu(refund0) + " (Cent-Rundung einer älteren Rechnung) – kein Handlungsbedarf");
    if (ruleDiff > 0.005) notes.push((sw.invoiceNr || "RE-1272") + " hat " + eu(ruleDiff) + " mehr verrechnet als nach heutiger Regel (z. B. 5 % statt 2 % Direkt) – Gutschrift nur, wenn du das so entscheidest");
    if (preOver > 0.005) notes.push("Mit " + (sw.invoiceNr || "RE-1272") + " verrechnete Buchungen sind seither storniert oder gesenkt: " + eu(preOver) + " mehr verrechnet als heute angefallen – Gutschrift nur, wenn du das so entscheidest");
    if (molOver > 0.005) notes.push("Per Online-Zahlung mehr einbehalten als heute angefallen: " + eu(molOver) + " – Gutschrift nur, wenn du das so entscheidest");
    if (cxl > 0.005) notes.push("Zu stornierten Buchungen wurde schon Provision per Online-Zahlung einbehalten: " + eu(cxl) + " – Gutschrift prüfen");
    if (rest > 0.02 && !(!off && catchup > 0.02)) notes.push("Gutschriften über " + eu(rest) + " ohne passenden Hinweis gelten als bewusste Minderung – dafür wird keine Nachverrechnung vorgeschlagen");   // nicht neben einer vorgeschlagenen Nachverrechnung (R3-12)
    if (!off && catchup > 0.02) notes.push("Nachverrechnung möglich: " + eu(catchup) + " (" + catchParts.map(p => "Anreisen " + deDate(p.from) + " – " + deDate(p.to) + (p.gap ? " – Rechnung storniert" : "")).join(", ") + ", nach der Abrechnung dazugekommen, gestiegen bzw. storniert)");
    const pend0 = ymdAdd(dueThrough, 1), pending = sumM(pend0 > from ? pend0 : from, "9999-12-31");   // laufender Zeitraum (+ spätere Anreisen)
    const txt = "Aufenthalte (Anreise) " + span + (preDue > 0.005 || molDue > 0.005 ? ": " + eu(fullDue) : "") +
      (preDue > 0.005 ? " · abzüglich bereits mit " + (sw.invoiceNr || "RE-1272") + " verrechnet (Buchungseingang bis " + deDate(sw.cutoff) + (swCurMiss.length ? "" : ", nach heutiger Regel") + ") " + eu(preDue) : "") +
      (molDue > 0.005 ? " · abzüglich bei Online-Zahlung bereits einbehalten " + eu(molDue) : "") + (adjInDue > 0.005 ? " · abzüglich bereits nachverrechnet " + eu(adjInDue) : "") + (o.ratesLabel ? " · " + o.ratesLabel : "") + (legacy > 0.005 ? " · abzüglich bereits verrechnet " + eu(legacy) : "") + " · lt. Buchungsaufstellung";
    const cuFrom = catchParts.length ? catchParts[0].from : "", cuTo = catchParts.length ? catchParts[catchParts.length - 1].to : "";
    // Vorschau: Gebühren aus schon gebuchten Aufenthalten ab dem laufenden Monat (auch nächstes Jahr), gleiche Abzüge wie bei der Abrechnung (P3) – reine Anzeige
    const nx = ((ctx.valueroNext && ctx.valueroNext.objects) || []).find(x => x.key === o.key), ahead = String(year) === today.slice(0, 4) ? [].concat(o.months || [], (nx && nx.months) || [])
      .filter(m => /^\d{4}-\d{2}$/.test(m.month || "") && m.month >= today.slice(0, 7) && !(billedUntil && m.month + "-01" <= billedUntil)).map(m => ({ month: m.month, bookings: +m.bookings || 0, amount: round2(P3(m).lo / 100), free: round2((P3(m).net - P3(m).lo) / 100) })) : undefined;
    items.push({ src: "valuero", key, name: o.name, ahead, sub: (o.ratesLabel || "") + " · " + (billedUntil ? "verrechnet bis " + deDate(billedUntil) : vaCycle) + " · nächste Abrechnung " + deDate(nextQ),
      unbilled: off ? 0 : open, invoiced: billedSum, invoicedYear: R.invoicedYear, paid: round2(R.st.paid), open: round2(R.st.open), refund: off ? 0 : refund, accrued: sumP(winStart, "9999-12-31", "g0"), pending, nextBilling: nextQ, billedUntil: billedUntil || null,
      blocked: blocked || undefined, proposal: proposal || undefined, notes: notes.length ? notes : undefined, catchup: off ? 0 : catchup, start: start || undefined, deducted: { mollie: molDue, prebilled: preDue, imported: impDue, adjusted: round2(adjInDue) },
      last: R.links[R.links.length - 1] || null, invoices: R.links.slice(-4).reverse(),
      action: !off && open > 0.005 ? { kind: "valuero", title: "Rechnung · VALUERO-Gebühren", contactName: o.name || "", deliveryDate: from, deliveryDateUntil: dueThrough, headText: "Vermittlungsgebühren VALUERO für Aufenthalte im Zeitraum " + span + ".",
        items: [{ name: "VALUERO Vermittlungsgebühren", text: txt, qty: 1, priceGross: open, taxRate: 20 }],
        after: { billing: { key, from, to: dueThrough, label: o.name || o.key, src: o.src, basis: o.basis } } } : null,
      catchupAction: !off && catchup > 0.02 ? { kind: "valuero", title: "Nachverrechnung · VALUERO-Gebühren", contactName: o.name || "", deliveryDate: cuFrom, deliveryDateUntil: cuTo, headText: "Nachverrechnung Vermittlungsgebühren VALUERO für Aufenthalte, die nach der Abrechnung dazugekommen sind.",
        items: catchParts.map(p => ({ name: "VALUERO Vermittlungsgebühren – Nachverrechnung", text: "Anreisen " + deDate(p.from) + " – " + deDate(p.to) + (p.gap ? " (frühere Rechnung storniert)" : " (nach der Abrechnung nachgetragen oder gestiegen)") + (o.ratesLabel ? " · " + o.ratesLabel : "") + " · lt. Buchungsaufstellung", qty: 1, priceGross: round2(p.gross), taxRate: 20 })),
        after: { billing: { key, label: (o.name || o.key) + " (Nachverrechnung)", adj: true, parts: catchParts.map(p => ({ from: p.from, to: p.to, gross: round2(p.gross) })), src: o.src, basis: o.basis } } } : null });
  });
  // 4) Blitzdings und 5) Kantineur: eigene Funktionen (abgleichBlitz, abgleichKantineur). Kantineur zuerst zuordnen (linked), damit seine
  //    Rechnungen nie über Name + Betrag als Blitzdings-Rechnung zählen; der Posten steht weiter am Ende.
  const reserved = {};   // Kantineur-Rechnungen (Mollie-ID in der Notiz): nie über Name + Betrag als Blitzdings-Rechnung, auch wenn (noch) keiner Zahlung zugeordnet
  const kaItem = abgleichKantineur(kantineur, { sevAllInv, sevById, link, linked, reserved, year, today, sevOk: !!(sev && sev.invoices) });
  abgleichBlitz({ list: Array.isArray(blitzAll) ? blitzAll : ((blitz && blitz.upcoming) || []), today, sevInv, sevAll: sevAllInv, sevById, oldest, recs, linked, reserved, revoked: ctx.blitzRevoked, incomeVouchers: ctx.incomeVouchers }).forEach(x => items.push(x));
  if (kaItem) items.push(kaItem);
  // Ausgeblendete Posten (bis der offene Betrag wieder steigt)
  const ign = bill.ignore || {};
  // Websites: nur der ausgeblendete Zeitraum (mit „from“; ältere Einträge ohne „from“ nur für Zeiträume, die beim Ausblenden schon begonnen hatten) – Folgejahre kommen wieder (WEB-6)
  const ignOk = (x, g) => { const f = x.src === "website" && x.action && x.action.after && x.action.after.billing ? x.action.after.billing.from : ""; return !f || (g.from ? g.from === f : f <= String(g.at || "").slice(0, 10)); };
  items.forEach(x => { const g = ign[x.key]; if (g && x.unbilled > 0.005 && x.unbilled <= (+g.amount || 0) + 0.01 && ignOk(x, g)) { x.ignored = { amount: x.unbilled, at: g.at, note: g.note || "" }; x.unbilled = 0; x.action = null; } });
  // Ausgeblendet bzw. „Passt so“: Hinweise nicht mehr unter „Zur Prüfung“ (Simon 07.11.2026) – „Passt so“ nur, solange sich der Hinweistext nicht ändert
  const noteSig = x => (x.notes || []).map(n => n.text).join("|");
  items.forEach(x => { const g = ign[x.key]; if (!g || !(x.notes || []).length) return; if (x.ignored || (g.ack && g.ackSig === noteSig(x))) x.notes = []; });
  blitzPaidSync(items);
  // 6) Offene sevDesk-Rechnungen ohne Zuordnung (alle offenen, auch ältere)
  const unlinked = sevAllInv.filter(i => !linked[i.id] && (i.status === 200 || i.status === 750) && i.open > 0.005).map(i => ({ id: i.id, nr: i.nr, contact: i.contact, date: i.date, due: i.due, gross: i.gross, open: i.open, overdue: i.overdue }));
  const totals = items.reduce((t, x) => { t.unbilled += x.unbilled || 0; t.open += x.open || 0; t.refund += x.refund || 0; if (x.unbilled > 0.005) t.unbilledCount++; if (x.invoices.some(l => l && l.state === "fehlt")) t.missing++; return t; }, { unbilled: 0, open: 0, refund: 0, unbilledCount: 0, missing: 0 });
  ["unbilled", "open", "refund"].forEach(k => { totals[k] = round2(totals[k]); });
  return { items, unlinked, totals };
}

function sevSummary(sev, year, today) {
  if (!sev || !sev.invoices) return null;
  const inv = sev.invoicesAll || sev.invoices, yr = String(year);   // Kennzahlen aus der vollständigen Liste (bleibt am Server)
  const counted = inv.filter(i => (i.status === 200 || i.status === 750 || i.status === 1000) && String(i.date || "").slice(0, 4) === yr);
  const byMonth = new Array(12).fill(0); counted.forEach(i => { const m = parseInt(String(i.date).slice(5, 7), 10) - 1; if (m >= 0 && m < 12) byMonth[m] += i.gross; });
  const open = inv.filter(i => i.open > 0.005), overdue = open.filter(i => i.overdue), drafts = inv.filter(i => i.status === 100);
  return { fetchedAt: sev.fetchedAt, revenueYear: round2(counted.reduce((a, i) => a + i.gross, 0)), byMonth: byMonth.map(round2),
    openSum: round2(open.reduce((a, i) => a + i.open, 0)), openCount: open.length, overdueSum: round2(overdue.reduce((a, i) => a + i.open, 0)), overdueCount: overdue.length,
    drafts: drafts.filter(i => i.src !== "print").length, printDrafts: drafts.filter(i => i.src === "print").length,   // Druck-Entwürfe sendet der Druckshop beim Bestellen selbst
    invoices: sev.invoices.slice(), reminderDrafts: sev.reminderDrafts || [], accounts: sev.accounts || [], unassigned: sev.unassigned || 0, vouchers: sev.vouchers || {}, transactions: (sev.transactions || []).slice(0, 120) };
}


// ── Skikaiser: In-App-Käufe (Einmalkäufe) ──
// Erwartet von der App-API (SKIKAISER_STATS_URL?token=…&year=…) entweder eine Kaufliste
// { purchases:[{ id, date, productId, productName, priceCents, proceedsCents, platform, country, refunded }] }
// oder fertige Summen { totals:{grossCents,proceedsCents,count}, byMonth:[{month,grossCents,proceedsCents,count}], byProduct:[{productId,name,count,grossCents,proceedsCents}] }.
const SKIKAISER = { url: process.env.SKIKAISER_STATS_URL || "", token: process.env.SKIKAISER_STATS_TOKEN || "" };
async function skikaiserStats(year) {
  if (!SKIKAISER.url) return { configured: false };
  const d = await getJSON(SKIKAISER.url + (SKIKAISER.url.indexOf("?") > -1 ? yearParam(year) : yearParam(year).replace(/^&/, "?")), SKIKAISER.token);
  if (!d || d.error) return { configured: true, error: (d && d.error) || statsErrCode(SKIKAISER.url) };
  const yr = String(year);
  let byMonth = {}, byProduct = {}, byPlatform = {}, totals = { grossCents: 0, proceedsCents: 0, count: 0, refunds: 0 }, recent = [];
  if (Array.isArray(d.purchases)) {
    d.purchases.forEach(p => {
      const day = String(p.date || "").slice(0, 10); if (yr && day.slice(0, 4) !== yr) return;
      const g = +p.priceCents || 0, pr = p.proceedsCents != null ? +p.proceedsCents : Math.round(g * 0.85);
      if (p.refunded) { totals.refunds++; return; }
      totals.grossCents += g; totals.proceedsCents += pr; totals.count++;
      const m = day.slice(0, 7); const bm = byMonth[m] || (byMonth[m] = { month: m, grossCents: 0, proceedsCents: 0, count: 0 }); bm.grossCents += g; bm.proceedsCents += pr; bm.count++;
      const k = p.productId || p.productName || "?"; const bp = byProduct[k] || (byProduct[k] = { productId: k, name: p.productName || k, grossCents: 0, proceedsCents: 0, count: 0 }); bp.grossCents += g; bp.proceedsCents += pr; bp.count++;
      const pl = p.platform || "?"; const bq = byPlatform[pl] || (byPlatform[pl] = { platform: pl, grossCents: 0, count: 0 }); bq.grossCents += g; bq.count++;
    });
    recent = d.purchases.filter(p => !p.refunded).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 15).map(p => ({ date: p.date, name: p.productName || p.productId, priceCents: +p.priceCents || 0, platform: p.platform || "", country: p.country || "" }));
  } else {
    totals = Object.assign(totals, d.totals || {});
    (d.byMonth || []).forEach(m => { byMonth[m.month] = { month: m.month, grossCents: +m.grossCents || 0, proceedsCents: +m.proceedsCents || 0, count: +m.count || 0 }; });
    (d.byProduct || []).forEach(p => { byProduct[p.productId || p.name] = { productId: p.productId || p.name, name: p.name || p.productId, grossCents: +p.grossCents || 0, proceedsCents: +p.proceedsCents || 0, count: +p.count || 0 }; });
    (d.byPlatform || []).forEach(p => { byPlatform[p.platform] = p; });
  }
  // Skikaiser-Backend liefert zusätzlich Nutzung (Downloads je System, aktive Spieler), Feedback, Fehler/Abstürze, Ranglisten-Namen und gespielte Läufe
  return { configured: true, fetchedAt: d.fetchedAt || new Date().toISOString(), totals, byMonth: Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month)), byProduct: Object.values(byProduct).sort((a, b) => b.grossCents - a.grossCents), byPlatform: Object.values(byPlatform), recent, users: d.users || null,
    feedback: d.feedback || null, fehler: Array.isArray(d.fehler) ? d.fehler : null, namen: d.namen || null, laeufe: d.laeufe || null, rangliste: d.rangliste || null, config: d.config || null, leistung: Array.isArray(d.leistung) ? d.leistung : null };
}

// ── Hüttengaudi: Idle-Game (iOS) – Edelweiß-Pakete, Nutzung, Fortschritt, Ereignisse, Feedback, Fehler und Fernsteuerung der App ──
// App-Backend: HuettengaudiUnity/Tools/backend/server.ts. HUETTENGAUDI_STATS_URL = https://<backend>/v1/stats, HUETTENGAUDI_STATS_TOKEN = dessen STATS_TOKEN.
// Käufe kommen im selben Format wie bei Skikaiser ({purchases:[…]}) und werden genauso zusammengefasst (totals/byMonth/byProduct/byPlatform/recent).
const HUETTENGAUDI = { url: process.env.HUETTENGAUDI_STATS_URL || "", token: process.env.HUETTENGAUDI_STATS_TOKEN || "" };
function appKaufSummen(d, year) {
  const yr = String(year);
  let byMonth = {}, byProduct = {}, byPlatform = {}, totals = { grossCents: 0, proceedsCents: 0, count: 0, refunds: 0 }, recent = [];
  if (Array.isArray(d.purchases)) {
    d.purchases.forEach(p => {
      const day = String(p.date || "").slice(0, 10); if (yr && day.slice(0, 4) !== yr) return;
      const g = +p.priceCents || 0, pr = p.proceedsCents != null ? +p.proceedsCents : Math.round(g * 0.85);
      if (p.refunded) { totals.refunds++; return; }
      totals.grossCents += g; totals.proceedsCents += pr; totals.count++;
      const m = day.slice(0, 7); const bm = byMonth[m] || (byMonth[m] = { month: m, grossCents: 0, proceedsCents: 0, count: 0 }); bm.grossCents += g; bm.proceedsCents += pr; bm.count++;
      const k = p.productId || p.productName || "?"; const bp = byProduct[k] || (byProduct[k] = { productId: k, name: p.productName || k, grossCents: 0, proceedsCents: 0, count: 0 }); bp.grossCents += g; bp.proceedsCents += pr; bp.count++;
      const pl = p.platform || "?"; const bq = byPlatform[pl] || (byPlatform[pl] = { platform: pl, grossCents: 0, count: 0 }); bq.grossCents += g; bq.count++;
    });
    recent = d.purchases.filter(p => !p.refunded).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 15).map(p => ({ date: p.date, name: p.productName || p.productId, priceCents: +p.priceCents || 0, platform: p.platform || "", country: p.country || "" }));
  } else {
    totals = Object.assign(totals, d.totals || {});
    (d.byMonth || []).forEach(m => { byMonth[m.month] = { month: m.month, grossCents: +m.grossCents || 0, proceedsCents: +m.proceedsCents || 0, count: +m.count || 0 }; });
    (d.byProduct || []).forEach(p => { byProduct[p.productId || p.name] = { productId: p.productId || p.name, name: p.name || p.productId, grossCents: +p.grossCents || 0, proceedsCents: +p.proceedsCents || 0, count: +p.count || 0 }; });
    (d.byPlatform || []).forEach(p => { byPlatform[p.platform] = p; });
  }
  return { totals, byMonth: Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month)), byProduct: Object.values(byProduct).sort((a, b) => b.grossCents - a.grossCents), byPlatform: Object.values(byPlatform), recent };
}
async function huettengaudiStats(year) {
  if (!HUETTENGAUDI.url) return { configured: false };
  const d = await getJSON(HUETTENGAUDI.url + (HUETTENGAUDI.url.indexOf("?") > -1 ? yearParam(year) : yearParam(year).replace(/^&/, "?")), HUETTENGAUDI.token);
  if (!d || d.error) return { configured: true, error: (d && d.error) || statsErrCode(HUETTENGAUDI.url) };
  // Backend liefert zusätzlich Nutzung, Fortschritt (Welten/Stufen), Ereignisse, Feedback, Fehler und die aktuelle Fernsteuerung (config)
  return Object.assign({ configured: true, fetchedAt: d.fetchedAt || new Date().toISOString() }, appKaufSummen(d, year), {
    users: d.users || null, fortschritt: d.fortschritt || null, ereignisse: d.ereignisse || null, feedback: Array.isArray(d.feedback) ? d.feedback : null,
    fehler: Array.isArray(d.fehler) ? d.fehler : null, zaehler: d.zaehler || null, config: d.config || null, configGeaendert: d.configGeaendert || null,
    // Werbe-Video: öffentliche Adresse des Backends (leitet auf einen kurz gültigen Bucket-Link weiter) – für die Vorschau im Cockpit
    werbung: d.werbung && d.werbung.id ? Object.assign({}, d.werbung, { url: HUETTENGAUDI.url.replace(/\/v1\/stats.*$/, "") + "/v1/werbung/" + encodeURIComponent(d.werbung.id) }) : null,
    speicher: d.speicher !== false });
}

// ── Geschätztes Monatseinkommen ──
// Kantineur: laufende Abos (MRR, live). kochdu, VALUERO, Skikaiser, Hüttengaudi: Prognose, die nur alle 14 Tage neu berechnet wird.
const FORECAST_FILE = path.join(DATA_DIR, "forecast.json");
function readForecast() { try { return JSON.parse(fs.readFileSync(FORECAST_FILE, "utf8")) || {}; } catch (e) { return {}; } }
// nur schreiben, wenn sich etwas geändert hat (Simon 16.11.2026 – vorher bei jedem Cockpit-Aufbau)
let FORECAST_LAST = null;
function writeForecast(o) { try { const t = JSON.stringify(o); if (FORECAST_LAST === null) { try { FORECAST_LAST = fs.readFileSync(FORECAST_FILE, "utf8"); } catch (e) { FORECAST_LAST = ""; } }
  if (t === FORECAST_LAST) return; fs.writeFileSync(FORECAST_FILE, t); FORECAST_LAST = t; } catch (e) {} }
function kochduCumCents(ko) { const t = (ko && ko.totals) || {}; return (+t.barOpenCents || 0) + (+t.barSettledCents || 0) + (+t.onlineProvisionCents || 0); }
// Tägliche Stände merken, damit die kochdu-Prognose auf echten Zuwächsen der letzten Wochen beruht
function forecastSnapshot(fc, today, ko) {
  fc.history = fc.history || {};
  if (ko && ko.totals) fc.history[today] = Object.assign({}, fc.history[today] || {}, { kochdu: kochduCumCents(ko) });
  const keys = Object.keys(fc.history).sort(); while (keys.length > 420) delete fc.history[keys.shift()];
}
function monthsBack(today, n) { const out = []; let y = +today.slice(0, 4), m = +today.slice(5, 7); for (let i = 0; i < n; i++) { m--; if (m === 0) { m = 12; y--; } out.push(y + "-" + String(m).padStart(2, "0")); } return out; }
function valueroForecast(va, vaPrev, today) {
  const sumMonth = (src, mk) => ((src && src.objects) || []).reduce((a, o) => a + ((o.months || []).filter(x => x.month === mk).reduce((b, x) => b + (+x.provisionCents || 0), 0)), 0);
  const last3 = monthsBack(today, 3);                                     // die letzten drei vollen Monate
  const cur = last3.map(mk => sumMonth(+mk.slice(0, 4) === +today.slice(0, 4) ? va : vaPrev, mk));
  const base = cur.reduce((a, b) => a + b, 0) / 3;
  // Saison: Verhältnis "kommender Monat" zu "letzte drei Monate" im Vorjahr (Wintersaison im Montafon)
  const nextMk = (+today.slice(0, 4) - 1) + "-" + today.slice(5, 7);
  const prevLast3 = last3.map(mk => (+mk.slice(0, 4) - 1) + mk.slice(4));
  const pBase = prevLast3.reduce((a, mk) => a + sumMonth(vaPrev, mk), 0) / 3, pNext = sumMonth(vaPrev, nextMk);
  let factor = 1, note = "Schnitt der letzten 3 Monate";
  if (pBase > 0 && pNext > 0) { factor = Math.max(0.4, Math.min(2.5, pNext / pBase)); note = "Schnitt der letzten 3 Monate × Saisonfaktor " + factor.toFixed(2).replace(".", ",") + " aus dem Vorjahr"; }
  return { monthly: round2(base * factor / 100), basis: note, months: last3.reverse().map((mk, i) => ({ month: mk, eur: round2(cur[2 - i] / 100) })) };
}
function kochduMonths(ko, n) {
  const bm = (ko && Array.isArray(ko.byMonth) ? ko.byMonth : []).filter(m => m && /^\d{4}-\d{2}$/.test(m.month || "")).sort((a, b) => a.month.localeCompare(b.month));
  return bm.slice(-(n || 6)).map(m => ({ month: m.month, eur: round2((+m.provisionCents || 0) / 100), orders: +m.orders || 0 }));
}
function kochduForecast(fc, ko, today) {
  const months = kochduMonths(ko, 6);
  // Bevorzugt: Provision der letzten 30 Tage direkt von kochdu (bar + online) – live, nicht eingefroren
  const tr = ko && ko.trend;
  if (tr && tr.last30Cents != null) {
    const last = +tr.last30Cents || 0, prev = +tr.prev30Cents || 0;
    let basis = "Provision der letzten 30 Tage (bar + online)";
    if (prev > 0) { const pct = Math.round((last - prev) / prev * 100); basis += ", " + (pct >= 0 ? "+" : "") + pct + " % ggü. Vormonat"; }
    return { monthly: round2(last / 100 * 30.4 / 30), basis, months, live: true };
  }
  const hist = fc.history || {}, keys = Object.keys(hist).filter(k => hist[k].kochdu != null && k.slice(0, 4) === today.slice(0, 4)).sort();
  const nowC = kochduCumCents(ko);
  // Sonst: Zuwachs der letzten ~60 Tage (mind. 21 Tage Daten), sonst Schnitt seit dem ersten Monat mit Provision
  const from = keys.find(k => (Date.parse(today) - Date.parse(k)) / 864e5 <= 60);
  if (from) { const days = (Date.parse(today) - Date.parse(from)) / 864e5; if (days >= 21) { const perDay = (nowC - hist[from].kochdu) / days; if (perDay >= 0) return { monthly: round2(perDay * 30.4 / 100), basis: "Zuwachs der letzten " + Math.round(days) + " Tage", months }; } }
  // Start nicht am 1. Jänner, sondern im ersten Monat mit Provision (sonst wird die Schätzung bei Start mitten im Jahr viel zu niedrig)
  let startIso = today.slice(0, 4) + "-01-01";
  const firstBm = ((ko && ko.byMonth) || []).filter(m => m && (+m.provisionCents || 0) > 0 && String(m.month || "").slice(0, 4) === today.slice(0, 4)).map(m => m.month).sort()[0];
  const firstOrder = ko && ko.trend && ko.trend.firstOrderAt ? String(ko.trend.firstOrderAt).slice(0, 10) : "";
  if (firstBm && firstBm + "-01" > startIso) startIso = firstBm + "-01";
  else if (/^\d{4}-\d{2}-\d{2}$/.test(firstOrder) && firstOrder > startIso) startIso = firstOrder;
  const days = Math.max(1, (Date.parse(today) - Date.parse(startIso)) / 864e5 + 1);
  return { monthly: round2(nowC / days * 30.4 / 100), basis: (startIso.slice(5) === "01-01" ? "Jahresschnitt " + today.slice(0, 4) : "Schnitt seit " + startIso.slice(8, 10) + "." + startIso.slice(5, 7) + "." + startIso.slice(0, 4)) + " (genauer, sobald 3 Wochen Verlauf vorliegen)", months };
}
async function incomeForecast(ctx) {
  const { today, year, k, ko, va, ski, hg, sites, force } = ctx;
  const fc = readForecast();
  const curYear = String(year) === today.slice(0, 4);
  if (curYear) forecastSnapshot(fc, today, ko);
  const age = fc.computedAt ? (Date.parse(today) - Date.parse(fc.computedAt)) / 864e5 : 999;
  if (curYear && (force || age >= 14 || !fc.sources)) {
    const vaPrev = await withTimeout(valueroStats(String(+today.slice(0, 4) - 1)), 8000, null);
    const sources = {};
    if (ko && ko.totals) sources.kochdu = kochduForecast(fc, ko, today);
    if (va && va.objects) sources.valuero = valueroForecast(va, vaPrev, today);
    if (ski && ski.configured && ski.byMonth) { const last = monthsBack(today, 3).map(mk => (ski.byMonth.find(m => m.month === mk) || {}).proceedsCents || 0); sources.skikaiser = { monthly: round2(last.reduce((a, b) => a + b, 0) / 3 / 100), basis: "Schnitt der letzten 3 Monate (Erlös nach Store-Gebühr)" }; }
    if (hg && hg.configured && hg.byMonth) { const last = monthsBack(today, 3).map(mk => (hg.byMonth.find(m => m.month === mk) || {}).proceedsCents || 0); sources.huettengaudi = { monthly: round2(last.reduce((a, b) => a + b, 0) / 3 / 100), basis: "Schnitt der letzten 3 Monate (Erlös nach Store-Gebühr)" }; }
    fc.sources = sources; fc.computedAt = today;
  }
  writeForecast(fc);
  const lines = [];
  if (k) lines.push({ key: "kantineur", label: "Kantineur", monthly: round2((k.mrrCents || 0) / 100), basis: "laufende Abos (aktuell)", live: true });
  // kochdu mit Trend-Daten: bei jedem Aufruf live berechnen statt 14 Tage einzufrieren
  const koLive = curYear && ko && ko.trend && ko.totals ? kochduForecast(fc, ko, today) : null;
  ["kochdu", "valuero", "skikaiser", "huettengaudi"].forEach(key => { const s = key === "kochdu" && koLive ? koLive : (fc.sources && fc.sources[key]); if (s) lines.push(Object.assign({ key, label: { kochdu: "kochdu", valuero: "VALUERO", skikaiser: "Skikaiser", huettengaudi: "Hüttengaudi" }[key], live: false }, s)); });
  // Druckshop: Marge der Bestellungen im Monatsschnitt (live)
  const pr = curYear && PRINT && PRINT.incomeStats ? await withTimeout(printIncomeCached(), 4000, null).catch(() => null) : null;
  if (pr && pr.monthly > 0) lines.push({ key: "druckshop", label: "Druckshop", monthly: pr.monthly, basis: "Marge der Bestellungen, Schnitt der letzten " + pr.days + " Tage (" + pr.orders + " Bestellungen, Umsatz netto ca. " + String(Math.round(pr.revenueMonthly)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " € pro Monat)", live: true });
  const hosting = round2((sites || []).filter(s => s.active && !s.own).reduce((a, s) => a + (s.incomeYear || 0), 0) / 12);
  if (hosting > 0) lines.push({ key: "hosting", label: "Websites (Hosting & Domains)", monthly: hosting, basis: "fixe Verträge, Jahresbetrag ÷ 12", live: true });
  const next = fc.computedAt ? new Date(Date.parse(fc.computedAt) + 14 * 864e5).toISOString().slice(0, 10) : null;
  return { lines, total: round2(lines.reduce((a, l) => a + l.monthly, 0)), computedAt: fc.computedAt || null, nextAt: next };
}
// ── Wetter Gaschurn für „Heute“ (Open-Meteo, ohne Schlüssel, serverseitig – der Browser ruft nichts Fremdes ab): 30 min gemerkt, 3 s Zeitlimit, Fehler → null ──
const WEATHER_URL = process.env.WEATHER_URL || "https://api.open-meteo.com/v1/forecast";
const WEATHER_AT = { lat: 46.985, lon: 10.03, place: "Gaschurn" };
let WEATHER = { at: 0, data: null, p: null };
// WMO-Wettercode → [Codes, Text am Tag, Text in der Nacht, Symbol (sun|cloudSun|cloud|snow|rain|fog|storm)]
const WMO = [[[0], "sonnig", "klar", "sun"], [[1], "heiter", "überwiegend klar", "cloudSun"], [[2], "teils bewölkt", "teils bewölkt", "cloudSun"], [[3], "bedeckt", "bedeckt", "cloud"],
  [[45, 48], "Nebel", "Nebel", "fog"], [[51, 53, 55], "Nieselregen", "Nieselregen", "rain"], [[56, 57], "gefrierender Nieselregen", "gefrierender Nieselregen", "rain"],
  [[61], "leichter Regen", "leichter Regen", "rain"], [[63], "Regen", "Regen", "rain"], [[65], "starker Regen", "starker Regen", "rain"], [[66, 67], "gefrierender Regen", "gefrierender Regen", "rain"],
  [[71], "leichter Schneefall", "leichter Schneefall", "snow"], [[73], "Schneefall", "Schneefall", "snow"], [[75], "starker Schneefall", "starker Schneefall", "snow"], [[77], "Schneegriesel", "Schneegriesel", "snow"],
  [[80], "Regenschauer", "Regenschauer", "rain"], [[81, 82], "kräftige Regenschauer", "kräftige Regenschauer", "rain"], [[85], "Schneeschauer", "Schneeschauer", "snow"], [[86], "kräftige Schneeschauer", "kräftige Schneeschauer", "snow"],
  [[95], "Gewitter", "Gewitter", "storm"], [[96, 99], "Gewitter mit Hagel", "Gewitter mit Hagel", "storm"]];
function weatherNow() {
  if (WEATHER.at && Date.now() - WEATHER.at < (WEATHER.data ? 30 : 5) * 60e3) return Promise.resolve(WEATHER.data);   // Fehler nur 5 min merken
  if (WEATHER.p) return WEATHER.p;
  const q = "?latitude=" + WEATHER_AT.lat + "&longitude=" + WEATHER_AT.lon + "&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum&hourly=freezing_level_height,snow_depth&timezone=Europe%2FVienna&forecast_days=4";
  WEATHER.p = (async () => {
    try {
      const r = await fetch(WEATHER_URL + q, { signal: AbortSignal.timeout(3000) }); if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(), c = j && j.current || {}, dl = j && j.daily || {}, h = j && j.hourly || {};
      if (!isFinite(+c.temperature_2m) || c.weather_code == null) throw new Error("unvollständig");
      const w = WMO.find(x => x[0].indexOf(+c.weather_code) > -1) || [[], "wechselhaft", "wechselhaft", "cloud"], day = c.is_day !== 0;
      const out = { temp: Math.round(+c.temperature_2m), text: day ? w[1] : w[2], icon: w[3], code: +c.weather_code, place: WEATHER_AT.place,
        min: isFinite(+(dl.temperature_2m_min || [])[0]) ? Math.round(+dl.temperature_2m_min[0]) : null, max: isFinite(+(dl.temperature_2m_max || [])[0]) ? Math.round(+dl.temperature_2m_max[0]) : null, at: new Date().toISOString() };
      // Vorschau heute + 3 Tage (Tageswerte: Symbol aus dem Tages-Wettercode, Tiefst/Höchst, Niederschlagsrisiko)
      out.days = (Array.isArray(dl.time) ? dl.time : []).slice(0, 4).map((d, i) => { const cd = +(dl.weather_code || [])[i], ww = WMO.find(x => x[0].indexOf(cd) > -1) || [[], "wechselhaft", "", "cloud"], n = k => isFinite(+((dl[k] || [])[i])) && (dl[k] || [])[i] != null ? Math.round(+dl[k][i]) : null;
        const ds = String(d).slice(0, 10), hrs = (Array.isArray(h.time) ? h.time : []).map((t, k) => String(t).slice(0, 10) === ds ? k : -1).filter(k => k > -1);
        // Simon 04.12.2026: Vorschau ausgebaut – Niederschlagsmenge (mm), Neuschnee (cm), Schneefallgrenze an Niederschlagstagen (tiefste Nullgradgrenze − 300 m), erwartete Schneehöhe am Abend
        const mm = isFinite(+((dl.precipitation_sum || [])[i])) ? Math.round(+dl.precipitation_sum[i] * 10) / 10 : null, cm = isFinite(+((dl.snowfall_sum || [])[i])) ? Math.round(+dl.snowfall_sum[i]) : null;
        const fls = hrs.map(k => +(h.freezing_level_height || [])[k]).filter(v => isFinite(v)), flm = fls.length ? Math.min.apply(null, fls) : NaN;
        const sl = mm != null && mm >= 0.5 && isFinite(flm) ? Math.max(0, Math.round((flm - 300) / 100) * 100) : null;
        const sdk = hrs.length ? hrs[Math.min(hrs.length - 1, 18)] : -1, sdv = sdk > -1 ? +(h.snow_depth || [])[sdk] : NaN, sd = isFinite(sdv) && (h.snow_depth || [])[sdk] != null ? Math.round(sdv * 100) : null;
        return { date: ds, icon: ww[3], text: ww[1], min: n("temperature_2m_min"), max: n("temperature_2m_max"), pop: n("precipitation_probability_max"), mm, snow: cm, snowLine: sl, snowDepth: sd }; }).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date));
      // Schneefallgrenze ≈ Nullgradgrenze − 300 m (nur bei Niederschlag und wenn sie über dem Tal liegt)
      const hi = Array.isArray(h.time) ? h.time.indexOf(String(c.time || "").slice(0, 13) + ":00") : -1, fl = hi > -1 ? +(h.freezing_level_height || [])[hi] : NaN;
      if (+c.weather_code >= 51 && isFinite(fl)) { const sl = Math.round((fl - 300) / 100) * 100; if (sl >= 1000 && sl <= 3500) out.snowLine = sl; }
      WEATHER = { at: Date.now(), data: out, p: null };
    } catch (e) { WEATHER = { at: Date.now(), data: null, p: null }; }
    return WEATHER.data;
  })();
  return WEATHER.p;
}
// Plattform-Statistiken: „nicht eingerichtet“ vs. „Abruf fehlgeschlagen“ (Grund aus getJSON), ohne die bisherigen Rückgaben zu ändern
function platStatus(on, url) {
  if (!on) return { configured: false };
  const st = jsonStatus(url); if (!st) return { configured: true, ok: null };
  return { configured: true, ok: !!st.ok, error: st.ok ? "" : CONN.clean(st.error), auth: !!st.auth, at: new Date(st.at).toISOString() };
}
function platformStatus() {
  const va = [["Partner-Plattform", !!VALUERO_PARTNER.token, VALUERO_PARTNER.url], ["Antonhaus", !!ANTONHAUS.token, ANTONHAUS.url], ["Alpinappart", !!ALPINAPPART.key, ALPINAPPART.url]].filter(x => x[1]).map(x => Object.assign({ name: x[0] }, platStatus(true, x[2])));
  const vaBad = va.filter(x => x.ok === false);
  return { kochdu: platStatus(!!KOCHDU.token, KOCHDU.url), kantineur: platStatus(!!KANTINEUR.token, KANTINEUR.url), blitzdings: platStatus(!!BLITZ.token, BLITZ.url),
    valuero: va.length ? { configured: true, ok: va.every(x => x.ok === null) ? null : !vaBad.length, error: vaBad.map(x => x.name + ": " + x.error).join(" · "), sources: va } : { configured: false },
    skikaiser: platStatus(!!SKIKAISER.url, SKIKAISER.url), huettengaudi: platStatus(!!HUETTENGAUDI.url, HUETTENGAUDI.url) };
}
function withSafe(fn) { try { return fn(); } catch (e) { console.error(e && e.message); return null; } }
// Gutschrift-Vorschläge aus den Plattform-Daten (fin-credit.js): höchstens alle 10 Minuten, nie im Weg des Cockpit-Aufbaus
let PLAT_CREDIT_AT = 0;
function platCreditSoon(k, ko) {
  if (!FIN_STATE.local || !process.env.DATABASE_URL || Date.now() - PLAT_CREDIT_AT < 10 * 60e3) return;
  PLAT_CREDIT_AT = Date.now();
  // nur Erstattungen (Rückbuchungen sind keine Gutschrift, B10); auch Zahlungen ohne invoiceId – fin-credit findet die Rechnung über die Mollie-ID (B11)
  const hints = ((k && +k.apiVersion >= 2 && k.payments) || []).filter(p => (p.invoiceId || p.molliePaymentId) && (+p.refundedCents || 0) > 0)
    .map(p => ({ invoiceId: p.invoiceId ? String(p.invoiceId) : "", pid: p.molliePaymentId || "", cents: +p.refundedCents || 0 }));
  setImmediate(() => FIN_LOCAL.load().then(async () => { await FIN_MOLLIE.backfillRefunds().catch(() => 0);   // Bestand: Zahlungsnummer an Erstattungen (idempotent, B1)
    const n = (await FIN_CREDIT.refunds(hints)) + (await FIN_CREDIT.kochduDouble((ko && ko.restaurants) || []));
    if (n) console.log("Gutschrift-Vorschläge:", n, "zur Prüfung"); }).catch(e => console.error("Gutschrift-Vorschläge:", e.message)));
}
// Druckshop-Monatseinkommen: 10 min zwischenspeichern (Simon 16.11.2026) – liest sonst bei jedem Cockpit-Aufbau alle Bestellungen
let PRINT_INC = { at: 0, v: null, p: null };
function printIncomeCached() {
  if (PRINT_INC.v && Date.now() - PRINT_INC.at < 10 * 60e3) return Promise.resolve(PRINT_INC.v);
  if (PRINT_INC.p) return PRINT_INC.p;
  PRINT_INC.p = Promise.resolve().then(() => PRINT.incomeStats()).then(v => { PRINT_INC = { at: Date.now(), v, p: null }; return v; }, e => { PRINT_INC.p = null; throw e; });
  return PRINT_INC.p;
}
// Mail-Teil der Cockpit-Daten (auch für den frischen Stand aus MAIL_SNAP zwischen zwei Aufbauten)
function cockpitMail(mail) {
  const msgs = mail && Array.isArray(mail.messages) ? mail.messages : [];
  // Leistung (Simon 14.12.2026): Inhalt nur für die neuesten 30 Mails mitschicken (vorher 200 × ~20 KB = 4 MB bei jedem Laden) – ältere als „lite“, das Postfach lädt sie beim Öffnen nach
  const list = msgs.slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 200).map((m, i) => { if (i < 30 || !m || !m.uid) return m; const x = Object.assign({}, m, { lite: true }); delete x.body; return x; });
  return Object.assign({ accounts: (mail && mail.accounts) || [], fetchedAt: mail && mail.fetchedAt, messages: list }, mailFlags());
}
// Websites automatisch verrechnen (Simon 22.12.2026) – Regeln und Sicherungen in site-auto.js
let SITE_AUTO_CTX = { sev: null, snap: null };
const SITE_AUTO = require("./site-auto.js")({
  items: (day, bill) => abgleichBuild({ sitesOnly: true, year: day.slice(0, 4), today: day, sev: SITE_AUTO_CTX.sev, bill, sitesSnap: SITE_AUTO_CTX.snap }).items,
  sites: async () => { const [sev0, snap] = await Promise.all([withTimeout(sevSnapshot(), 30000, null), withTimeout(sitesSnapshot(), 30000, null)]); SITE_AUTO_CTX = { sev: sev0, snap };
    const bad = !sev0 || !Array.isArray(sev0.invoices) || !snap || !!snap.error || !snap.railway || !!snap.railway.error || !!snap.railway.stale;
    return { list: cockpitSites(snap, readBilling()), incomplete: bad }; },
  contacts: async fresh => ((await sevMeta(!!fresh)).contacts || []), readBilling, writeBilling, billingOp, createInvoice: sevCreateInvoice, invoiceDetail: id => SEV_OPS.invoiceDetail(id), invoiceOp: pl => SEV_OPS.invoiceOp(pl), mailDefaults: (d, k, r) => SEV_OPS.mailDefaults(d, k, r),
  notify: m => (process.env.DATABASE_URL ? PUSH.send("*", m) : null), today: viennaToday, hour: () => +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", hour: "2-digit", hour12: false }).format(new Date()),
});
setTimeout(() => SITE_AUTO.run().catch(e => console.error("Website-Rechnungen:", e.message)), 4 * 60 * 1000);
setInterval(() => SITE_AUTO.run().catch(e => console.error("Website-Rechnungen:", e.message)), 60 * 60 * 1000);
async function cockpitBuild(year, forceForecast) {
  const today = viennaToday();
  const weatherP = withTimeout(weatherNow(), 3000, null);
  const incP = BLITZ_COCKPIT.token ? withTimeout(blitzIncomeVouchers(), 8000, null).catch(() => null) : Promise.resolve(null);   // Einnahme-Belege der Fotobox-Altbuchungen (B12)
  const vaNextP = withTimeout(valueroStats(String(+year + 1)), 8000, null).catch(() => null);   // nur Vorschau „Kommende Monate“ (22.12.2026), nie für die Abrechnung
  const [sev, sitesSnap, rwc, k, b, ko, va, vaPrev, mail, cal, pc, ski, hg, bya] = await Promise.all([
    withTimeout(sevSnapshot(), 12000, null), withTimeout(sitesSnapshot(), 9000, null), withTimeout(railwayCosts(), 6000, null),
    withTimeout(kantineurStats(year), 8000, null), withTimeout(blitzdingsStats(year), 8000, null), withTimeout(kochduStats(year), 8000, null), withTimeout(valueroStats(year), 8000, null),
    withTimeout(valueroStats(String(+year - 1)), 8000, null), withTimeout(mailSnapshot(), 8000, null), withTimeout(calendarEvents(), 6000, null), withTimeout(privateCalQuick(true), 7000, null), withTimeout(skikaiserStats(year), 8000, { configured: !!SKIKAISER.url, error: "timeout" }),
    withTimeout(huettengaudiStats(year), 8000, { configured: !!HUETTENGAUDI.url, error: "timeout" }), withTimeout(blitzAbgleichBookings(year, today), 9500, { bookings: null, status: "fehlt", error: "keine Antwort (Zeitüberschreitung)" }),
  ]);
  const bill = readBilling(), incomeVouchers = await incP;
  const abgleich = abgleichBuild({ year, today, sev, bill, sitesSnap, kochdu: ko, valuero: va, valueroPrev: vaPrev, valueroNext: await vaNextP, blitz: b, blitzAll: bya.bookings, kantineur: k, blitzRevoked: BLITZ_COCKPIT.token ? withSafe(blitzRevokedSet) : null, incomeVouchers });
  // BD-10: Blitzdings-Buchungsliste nicht (aktuell) ladbar → nie still auf „Nächste Termine“ zurückfallen, sondern Banner „Liste unvollständig“
  abgleich.blitzStatus = { status: bya.status, at: bya.at ? new Date(bya.at).toISOString() : null, error: bya.error || "", partial: !!bya.partial };
  const blitzReport = withSafe(() => blitzReportReconcile(bya.bookings, bill, sev));
  platCreditSoon(k, ko);   // Gutschrift-Vorschläge (Kantineur-Erstattungen, kochdu doppelt verrechnet) – nur „Zur Prüfung“, im Hintergrund
  const P = bill.prices || {};
  const sites = cockpitSites(sitesSnap, bill).map(s => {
    const c = siteCfgOf(bill, s), cost = siteRwCost(s, rwc);
    const doms = regDomainsOf(s.domains), domYear = doms.reduce((a, d) => a + (d.year || 0), 0);
    const incomeYear = c.active && !c.own && !c.hidden ? round2(siteLinesOf(s, c, P).reduce((a, l) => a + l.amount, 0) * 12 / (+P.period || 12)) : 0;
    const w4yY = w4yYear(c), costYear = round2((cost ? cost.eur * 365 / 30 : 0) + domYear + w4yY);
    return Object.assign({}, s, { own: c.own, active: c.active, hidden: c.hidden, customer: c.customer, billedUntil: c.billedUntil, railwayMonth: cost ? cost.eur : null, domains: s.domains, domainYear: round2(domYear), w4y: c.w4y, w4yQty: c.w4yQty, w4yYear: w4yY, incomeYear, costYear, result: round2(incomeYear - costYear) });
  });
  const events = [].concat(
    (cal && cal.events || []).map(e => ({ id: e.id, title: e.title || "Termin", date: String(e.date || e.start || "").slice(0, 10), time: e.time || "", source: "kalender" })),
    (pc && pc.events || []).map(e => ({ id: e.id, title: e.title, date: e.date, time: e.time, endTime: e.endTime, location: e.location, source: "icloud", cal: e.calName || "" })),
    readEvents().map(e => ({ id: e.id, title: e.title || "Termin", date: String(e.date || "").slice(0, 10), time: e.time || "", source: "manuell", sparte: e.sparte || "" }))
  ).filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date >= ymdAdd(today, -1) && e.date <= ymdAdd(today, 60)).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
  const income = await withTimeout(incomeForecast({ today, year, k, ko, va, ski, hg, sites, force: forceForecast }), 10000, null);
  const weather = await weatherP;
  return {
    fetchedAt: new Date().toISOString(), year, today, income, skikaiser: ski, huettengaudi: hg, weather, platformStatus: platformStatus(),
    leads: readLeads().slice().reverse(),
    sev: sevSummary(sev, year, today), sevConfigured: true,
    abgleich,
    platforms: {
      kochdu: ko ? { totals: ko.totals || {}, restaurants: ko.restaurants || [], nutzer: ko.nutzer || null, lastOrders: ko.lastOrders || [], fetchedAt: ko.fetchedAt, billing: ko.billing || null } : null,
      blitzdings: b ? { revenue: b.revenue || {}, bookings: b.bookings || {}, upcoming: b.upcoming || [], fetchedAt: b.fetchedAt, invoiceReport: blitzReport } : null,
      kantineur: k, valuero: va,
    },
    sites, kochduDay: KOCHDU.token ? withSafe(() => koDayInfo(today)) : null, railwayCosts: rwc ? { totalEur: rwc.totalEur, fx: rwc.fx, fxFallback: !!rwc.fxFallback } : null, railwayFailed: (sitesSnap && sitesSnap.railway && sitesSnap.railway.totals && sitesSnap.railway.totals.failed) || 0,
    mail: cockpitMail(mail),
    events, todos: readTodos(),
  };
}
// Cockpit-Daten: frisch (≤ 3 min, Simon 16.11.2026 – vorher 15 s) direkt, bis 30 min alt sofort ausliefern + im Hintergrund neu bauen (stale-while-revalidate).
// at = 0 heißt „ungültig“ (nach eigenen Änderungen, die man sofort sehen will: Verrechnen/Buchung, Websites-Abrechnung, Leads) → auf den Neubau warten.
// stale() heißt nur „veraltet“ (Simon 16.11.2026, für Hintergrund- und Serien-Änderungen: Plattform-Rechnungen über fin-api, Buchhaltung, Bank-Import,
// Mail-Aktionen, Auto-Buchungen, Kontaktformular): letzter Stand sofort (mit stale: true), Neubau im Hintergrund – das Cockpit lädt bei stale nach 4 s nach.
// Letzter Stand liegt auch auf /data (schneller Start nach Deploy).
let COCKPIT_INV = 0, COCKPIT_HARD = 0;
const COCKPIT_FRESH = 3 * 60e3;
const COCKPIT_MEMO = { _at: 0, dirty: false, key: "", data: null, p: null, pKey: "", get at() { return this.dirty ? 0 : this._at; }, set at(v) { if (!v) COCKPIT_INV = COCKPIT_HARD = Date.now(); this._at = v; },
  stale() { COCKPIT_INV = Date.now(); this.dirty = true; } };
const COCKPIT_SWR = 30 * 60e3, COCKPIT_SNAP_FILE = path.join(DATA_DIR, "cockpit-snap.json");
let COCKPIT_SNAP_AT = 0;
try { const sn = JSON.parse(fs.readFileSync(COCKPIT_SNAP_FILE, "utf8")); if (sn && sn.data && Date.now() - sn.at < COCKPIT_SWR) { COCKPIT_MEMO.data = sn.data; COCKPIT_MEMO.key = sn.key; COCKPIT_MEMO._at = sn.at; } } catch (e) {}
function cockpitPersist() { if (Date.now() - COCKPIT_SNAP_AT < 60e3) return; COCKPIT_SNAP_AT = Date.now(); const M = COCKPIT_MEMO;
  fs.writeFile(COCKPIT_SNAP_FILE, JSON.stringify({ at: M._at || Date.now(), key: M.key, data: M.data }), () => {}); }
function cockpitRebuild(year, forceForecast) {
  const key = String(year), M = COCKPIT_MEMO; if (M.p && M.pKey === key) return M.p;
  const t0 = Date.now(); M.pKey = key;
  M.p = cockpitBuild(year, forceForecast).then(d => { M.key = key; M.data = d; M._at = t0 >= COCKPIT_HARD ? Date.now() : 0; M.dirty = t0 < COCKPIT_INV; M.p = null; cockpitPersist(); return d; }).catch(e => { M.p = null; throw e; });
  return M.p;
}
async function cockpitData(year, force, forceForecast) {
  const key = String(year), M = COCKPIT_MEMO, ok = !force && !forceForecast && M.data && M.key === key && M._at > 0, age = Date.now() - M._at;
  if (force) JSON_FORCE_AT = Date.now();
  if (ok && !M.dirty && age < COCKPIT_FRESH) return M.data;
  if (ok && age < COCKPIT_SWR) { cockpitRebuild(year).catch(() => {}); return Object.assign({}, M.data, { stale: true }); }   // sofort, Aktualisierung läuft
  return cockpitRebuild(year, forceForecast);
}
// Antwort von /admin/api/cockpit (Simon 16.11.2026): ETag aus dem Inhalt; schickt das Cockpit ?etag=… (oder If-None-Match) mit dem
// gleichen Stand, kommt nur { same: true, etag } zurück. Sonst die volle Antwort mit "etag" als erstem Feld (rückwärtskompatibel);
// die komprimierte Fassung wird je Stand gemerkt, damit mehrere Tabs/Polls nicht jedes Mal neu komprimieren.
let COCKPIT_OUT = { tag: "", z: {} };
function cockpitSend(req, res, u, body) {
  const tag = crypto.createHash("sha1").update(body).digest("base64").replace(/[^\w]/g, "").slice(0, 22);
  const h = { "Content-Type": TYPES[".json"], "Cache-Control": "no-store", ETag: '"' + tag + '"', Vary: "Accept-Encoding" };
  const want = String(u.searchParams.get("etag") || "").replace(/"/g, ""), inm = String(req.headers["if-none-match"] || "").split(/\s*,\s*/).map(t => t.replace(/^W\//, "").replace(/"/g, ""));
  if (want === tag) return send(res, 200, JSON.stringify({ same: true, etag: tag }), TYPES[".json"], { "Cache-Control": "no-store", ETag: h.ETag });
  if (inm.indexOf(tag) > -1) { res.writeHead(304, { ETag: h.ETag, "Cache-Control": "no-store" }); return res.end(); }
  const full = '{"etag":"' + tag + '",' + body.slice(1);
  const ae = String(req.headers["accept-encoding"] || ""), enc = /\bbr\b/.test(ae) ? "br" : /\bgzip\b/.test(ae) ? "gzip" : "";
  if (!enc || full.length <= 1024) return send(res, 200, full, h["Content-Type"], h);
  if (COCKPIT_OUT.tag !== tag) COCKPIT_OUT = { tag, z: {} };
  let z = COCKPIT_OUT.z[enc];
  if (!z) { const buf = Buffer.from(full); z = COCKPIT_OUT.z[enc] = enc === "br" ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }) : zlib.gzipSync(buf, { level: 6 }); }
  h["Content-Encoding"] = enc; res.writeHead(200, h); return res.end(z);
}
// Lead bearbeiten: Phase, geschätzter Wert, Notizen (Daten bleiben in leads.json)
function leadOp(pl) {
  const leads = readLeads();
  if (pl.op === "create") {
    const l = { id: "lead_" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex"), created: new Date().toISOString(), name: clip(pl.name, 120), email: clip(pl.email, 160), phone: clip(pl.phone, 60), company: clip(pl.company, 160), topic: clip(pl.topic, 80) || "Website", entwurf: false, message: clip(pl.message, 5000), source: "manuell", stage: "anfrage" };
    if (!l.name && !l.company) throw new Error("name_fehlt");
    leads.push(l);
  } else if (pl.op === "update") {
    const l = leads.find(x => x.id === pl.id); if (!l) throw new Error("lead_unbekannt");
    const P = pl.patch || {};
    if (P.stage === "live") P.stage = "erledigt";
    if ("stage" in P) { if (LEAD_STAGES.indexOf(P.stage) < 0) throw new Error("bad_stage"); l.stage = P.stage; l.history = (l.history || []).concat([{ at: new Date().toISOString(), stage: P.stage }]).slice(-30); }
    if ("value" in P) { const n = parseFloat(P.value); l.value = isFinite(n) && n >= 0 ? round2(n) : 0; }
    if ("notes" in P) l.notes = clip(P.notes, 5000);
    ["name", "company", "email", "phone", "topic"].forEach(f => { if (f in P) l[f] = clip(P[f], 160); });
    // weitere Ansprechpersonen derselben Firma (Simon 15.12.2026: Mail-Absender einer Kundenakte zuordnen)
    if ("persons" in P) { const seen = {}; l.persons = (Array.isArray(P.persons) ? P.persons : []).map(p => ({ name: clip(p && p.name, 120), email: clip(String(p && p.email || "").toLowerCase().trim(), 160), phone: clip(p && p.phone, 60), role: clip(p && p.role, 80) }))
      .filter(p => (p.email || p.name) && !(p.email && (seen[p.email] = (seen[p.email] || 0) + 1) > 1)).slice(0, 40); if (!l.persons.length) delete l.persons; }
    // Buchhaltungs-Kontakt merken (nur die ID; "" löst die Verknüpfung)
    if ("contactId" in P) { const cid = String(P.contactId == null ? "" : P.contactId).trim(); if (!/^\d{0,12}$/.test(cid)) throw new Error("bad_contact"); if (cid) l.contactId = cid; else delete l.contactId; }
    l.updated = new Date().toISOString();
  } else if (pl.op === "delete") {   // Lead löschen (nur mit Bestätigung aus dem Dialog); Rechnungen/Angebote in der Buchhaltung bleiben unberührt
    if (pl.confirm !== true) throw new Error("Bestätigung fehlt");
    const i = leads.findIndex(x => x.id === pl.id); if (i < 0) throw new Error("lead_unbekannt");
    leads.splice(i, 1);
  } else throw new Error("bad_op");
  fs.writeFileSync(LEADS_FILE, JSON.stringify(leads));
  COCKPIT_MEMO.at = 0;
  return leads.slice().reverse();
}
// Module liegen in admin-cockpit/*.js (core.js und shared.js zuerst, dann alphabetisch) und werden nur nach Login ausgeliefert.
const COCKPIT_DIR = path.join(ROOT, "admin-cockpit");
function cockpitModules() {
  let files = []; try { files = fs.readdirSync(COCKPIT_DIR).filter(f => /^[a-z0-9-]+\.js$/.test(f)); } catch (e) {}
  const first = ["core.js", "shared.js"];
  return first.filter(f => files.indexOf(f) > -1).concat(files.filter(f => first.indexOf(f) < 0).sort());
}
// Version des Cockpits = Prüfsumme seiner Dateien: ändert sich nur, wenn sich das Cockpit ändert (Shop-Deploys lösen kein Neuladen aus,
// Module bleiben im Browser-Cache – jedes Modul mit eigener Prüfsumme)
let COCKPIT_VER = null;
function cockpitVer() {
  if (COCKPIT_VER) return COCKPIT_VER; const all = crypto.createHash("sha1"), per = {};
  try { all.update(fs.readFileSync(path.join(ROOT, "admin-cockpit.html"))); } catch (e) {}
  cockpitModules().forEach(f => { per[f] = crypto.createHash("sha1").update("v2|").update(cockpitModule(f) || "").digest("hex").slice(0, 10);   // „v2|“: einmalig neue Nummern (05.11.2026), damit falsch gecachte Stände verschwinden
    all.update(f + per[f]); });
  COCKPIT_VER = { all: all.digest("hex").slice(0, 12), per }; return COCKPIT_VER;
}
function cockpitHtml() {
  let html; try { html = fs.readFileSync(path.join(ROOT, "admin-cockpit.html"), "utf8"); } catch (e) { return "<!doctype html><p>admin-cockpit.html fehlt.</p>"; }
  const cv = cockpitVer();
  return html.replace("<!--MODULES-->", '<script>window.FSC_BUILD="' + cv.all + '";</script>\n' + cockpitModules().map(f => '<script src="/admin/neu/' + f + '?v=' + (cv.per[f] || cv.all) + '"></script>').join("\n"));
}
function cockpitModule(name) {
  if (!/^[a-z0-9-]+\.js$/.test(name)) return null;
  try { return fs.readFileSync(path.join(COCKPIT_DIR, name)); } catch (e) { return null; }
}


// ── Steuer: UVA (U30), ZM (U13) und Jahresabschluss (E1a/U1/E1) – Rohdaten aus sevDesk + gespeicherter Status ──
// Rechenkern liegt in admin-cockpit/steuer-calc.js und wird hier wie im Browser verwendet (gleiche Kennzahlen für FinanzOnline).
const STEUER_CALC = require("./admin-cockpit/steuer-calc.js");
const STEUER_FILE = path.join(DATA_DIR, "steuer.json");
function readSteuer() {
  let o = {}; try { o = JSON.parse(fs.readFileSync(STEUER_FILE, "utf8")) || {}; } catch (e) {}
  o.settings = Object.assign({ zeitraum: "quartal", steuernummer: "" }, o.settings || {});
  // Besteuerungsart: Istbesteuerung (§ 17 UStG) ab 2026 – auf Wunsch von Simon (20.10.2026); Zeiträume davor wie abgegeben (Soll). Umschaltbar unter Steuern → Einstellungen.
  if (o.settings.besteuerung !== "ist" && o.settings.besteuerung !== "soll") { o.settings.besteuerung = "ist"; o.settings.istAb = "2026-01-01"; }
  if (o.settings.besteuerung === "ist" && !/^\d{4}-\d{2}-\d{2}$/.test(o.settings.istAb || "")) o.settings.istAb = "2026-01-01";
  o.mapping = o.mapping || {}; o.uva = o.uva || {}; o.jab = o.jab || {}; o.docs = o.docs || {}; o.hintOk = o.hintOk || {};   // hintOk: Lieferanten, deren Hinweis (ausländische USt) gelesen ist
  o.uvaManual = o.uvaManual || {}; o.vst = o.vst || {}; o.jabInput = o.jabInput || {}; o.trips = o.trips || {}; o.ruleMap = o.ruleMap || {}; o.supMap = o.supMap || {}; o.u1 = o.u1 || {};
  o.fon = Object.assign({ nextPaket: 1, archive: [] }, o.fon || {});
  // Einmalig: UVA Q1 + Q2 2026 sind laut Simon abgegeben und bezahlt (Datum unbekannt) – nicht festschreiben (Kfz-VSt-Korrektur mit Steuerberater offen)
  if (!o.migr || !o.migr.uva2026h1) { o.migr = Object.assign({}, o.migr, { uva2026h1: new Date().toISOString() });
    [["2026-Q1", "2026-05-15"], ["2026-Q2", "2026-08-15"]].forEach(([k, d]) => { if (o.uva[k]) return; o.uva[k] = { doneAt: d + "T12:00:00.000Z", migrated: true, note: "abgegeben (Übernahme)", paid: { manual: true, date: null } }; });
    writeSteuer(o); }
  return o;
}
function writeSteuer(o) { try { fs.writeFileSync(STEUER_FILE, JSON.stringify(o)); return true; } catch (e) { return false; } }
// Für den Browser: Archiv ohne XML (das gibt es einzeln)
function steuerPublic(o) { return { vies: o.vies || {}, settings: o.settings, mapping: o.mapping, uva: o.uva, jab: o.jab, docs: o.docs, ruleMap: o.ruleMap, supMap: o.supMap, hintOk: o.hintOk, u1: o.u1, uvaManual: o.uvaManual, vst: o.vst || {}, jabInput: o.jabInput, trips: o.trips, fon: { archive: (o.fon.archive || []).map(a => Object.assign({}, a, { xml: undefined })) } }; }
// Alle Seiten laden; doppelte Objekte (z. B. wenn offset ignoriert wird) werden entfernt und gezählt
async function sevAll(pathq, query, max, stats) {
  const out = []; const seen = new Set(); const lim = 1000; let dupes = 0;
  for (let off = 0; off < (max || 6000); off += lim) {
    const j = await sev("GET", pathq, { query: Object.assign({ limit: lim, offset: off }, query || {}), timeout: 40000 });
    const arr = (j && j.objects) || []; let fresh = 0;
    arr.forEach(o => { const id = o && o.id != null ? String(o.id) : null; if (id && seen.has(id)) { dupes++; return; } if (id) seen.add(id); out.push(o); fresh++; });
    if (arr.length < lim || !fresh) break;
  }
  if (stats) stats[pathq] = (stats[pathq] || 0) + dupes;
  return out;
}
// Kategorie einer Position: sevDesk Update 1.0 liefert accountingType, Update 2.0 accountDatev (Buchungskonto).
// Name/Nummer des accountDatev kommen – falls nicht eingebettet – aus der ReceiptGuidance (accountDatevId → accountNumber/accountName).
// Fehlt beides, erkennt der Rechenkern Steuerzahlungen/Privat/SVS über Kontonummer bzw. Lieferant (nie Abbruch).
function sevPosLines(pos, key, acc) {
  const by = {}; acc = acc || {};
  pos.forEach(x => { const id = x && x[key] && x[key].id; if (!id) return; const ad = (x.accountDatev && typeof x.accountDatev === "object") ? x.accountDatev : {}, g = (ad.id != null && acc[String(ad.id)]) || {};
    const at = Object.assign({}, x.accountingType && typeof x.accountingType === "object" ? x.accountingType : {});
    if (!at.name) { at.name = ad.name || g.name || ""; if (!at.id && ad.id != null) at.id = "d" + ad.id; }
    // InvoicePos liefert laut API keine sumNet/sumTax (nur price/priceNet/priceTax bzw. sum*Accounting) – daher robust lesen;
    // der Rechenkern gleicht die Positionen ohnehin auf die Kopfsummen des Belegs ab.
    const rate = sevNum(x.taxRate), q = x.quantity != null ? sevNum(x.quantity) : 1;
    const pick = (...ks) => { for (const k of ks) if (x[k] != null && x[k] !== "") return sevNum(x[k]); return null; };
    let net = pick("sumNet", "sumNetAccounting"); if (net == null) { const pn = pick("priceNet"); net = pn != null ? pn * q : (pick("price") || 0) * q; }
    let tax = pick("sumTax", "sumTaxAccounting"); if (tax == null) { const g = pick("sumGross", "sumGrossAccounting"); tax = g != null ? g - net : Math.round(net * rate) / 100; }
    (by[id] = by[id] || []).push({ rate, net, tax, cat: at.name || "", catId: at.id ? String(at.id) : "", catType: at.type || "", catNo: String(ad.accountNumber || g.no || ""), isAsset: x.isAsset === true || x.isAsset === "1" || x.isAsset === 1 }); });
  return by;
}
// UID des Kontakts: vatNumber, sonst taxNumber, wenn sie wie eine EU-UID aussieht
function sevUid(c) { c = c || {}; const v = String(c.vatNumber || "").replace(/[\s.\-]/g, "").toUpperCase(); if (v) return v; const t = String(c.taxNumber || "").replace(/[\s.\-]/g, "").toUpperCase(); return STEUER_CALC.uidValid(t).ok ? t : ""; }
let STEUER_CACHE = { at: 0, data: null, p: null };
async function steuerRaw(force) {
  if (!force && STEUER_CACHE.data && Date.now() - STEUER_CACHE.at < 10 * 60 * 1000) return STEUER_CACHE.data;
  if (STEUER_CACHE.p) return STEUER_CACHE.p;
  STEUER_CACHE.p = (async () => {
    const dupes = {};
    const [inv, ipos, vou, vpos, cn, cnpos, tx, logs, addr, guide, guideRev, guideExp, tsets] = await Promise.all([
      // showAll: laut sevDesk-Doku sonst nicht alle Rechnungsarten (SR/AR/TR/ER) in der Liste
      sevAll("/Invoice", { embed: "contact,addressCountry", showAll: true }, 6000, dupes), sevAll("/InvoicePos", {}, 20000, dupes),
      sevAll("/Voucher", { embed: "supplier" }, 6000, dupes),
      // Update 2.0: accountDatev; Update 1.0: accountingType – beide einbetten, bei Ablehnung der Kombination stufenweise zurückfallen
      sevAll("/VoucherPos", { embed: "accountingType,accountDatev" }, 20000, dupes).catch(() => sevAll("/VoucherPos", { embed: "accountingType" }, 20000, dupes)).catch(() => sevAll("/VoucherPos", {}, 20000, dupes)),
      sevAll("/CreditNote", { embed: "contact" }, 3000, dupes).catch(() => []), sevAll("/CreditNotePos", {}, 6000, dupes).catch(() => []),
      sevAll("/CheckAccountTransaction", {}, 6000, dupes).catch(() => []),
      // Zahlungszuordnungen (für Teilzahlungen je Zahlungsdatum) – nicht in der offiziellen Doku, daher optional
      sevAll("/CheckAccountTransactionLog", {}, 20000, dupes).catch(() => []),
      sevAll("/ContactAddress", { embed: "country" }, 6000, dupes).catch(() => []),   // Land der Kunden/Lieferanten (für RC/ZM)
      sev("GET", "/ReceiptGuidance/forAllAccounts", { timeout: 40000 }).catch(() => null),  // Steuerregeln des Kontos (Diagnose)
      sev("GET", "/ReceiptGuidance/forRevenue", { timeout: 40000 }).catch(() => null),      // Regeln der Erlöskonten (Ausgangsrechnungen)
      sev("GET", "/ReceiptGuidance/forExpense", { timeout: 40000 }).catch(() => null),      // Regeln der Aufwandskonten
      // Update-1.0-Konten (taxType "custom" + taxSet): eigene Steuersätze/-kategorien – nicht in der offiziellen Doku, daher optional
      sev("GET", "/TaxSet", { query: { limit: 1000 }, timeout: 40000 }).catch(() => null),
    ]);
    const ctry = {}; addr.forEach(a => { const cid = a.contact && a.contact.id, c = a.country && (a.country.code || ""); if (cid && c && !ctry[cid]) ctry[cid] = String(c).toUpperCase(); });
    const acc = {}; ((guide && guide.objects) || []).forEach(g => { if (g && g.accountDatevId != null) acc[String(g.accountDatevId)] = { no: String(g.accountNumber || ""), name: g.accountName || "" }; });
    // TaxSets (Name/Satz) – fehlt der Abruf, wenigstens die IDs aus den Belegen und den taxText der Rechnungen übernehmen
    const tsBy = {}; ((tsets && tsets.objects) || []).forEach(t => { if (t && t.id != null) tsBy[String(t.id)] = { id: String(t.id), name: String(t.text || t.name || t.displayText || "").slice(0, 120), rate: t.taxRate != null ? sevNum(t.taxRate) : null }; });
    const tsSeen = (o, txt) => { const id = o && o.taxSet && o.taxSet.id != null ? String(o.taxSet.id) : ""; if (!id) return ""; const x = tsBy[id] = tsBy[id] || { id, name: "", rate: null }; if (!x.name && o.taxSet.text) x.name = String(o.taxSet.text).slice(0, 120); if (!x.name && txt) x.name = String(txt).slice(0, 120); return id; };
    const posBy = sevPosLines(ipos, "invoice"), vposBy = sevPosLines(vpos, "voucher", acc), cnBy = sevPosLines(cnpos, "creditNote");
    const txBy = {}; tx.forEach(t => { txBy[String(t.id)] = sevDay(t.valueDate || t.entryDate); });
    const pays = {};
    logs.forEach(l => { const ob = l.object || l.objectFrom || {}; const id = ob.id; if (!id) return; const kind = ob.objectName || "";
      // Betrag: sevDesk ammountPayed (Tippfehler der API) / amountPayed, eigene Buchhaltung amountPaid – sonst gälte bei Teilzahlungen alles am Tag der letzten Zahlung
      const amount = sevNum(l.ammountPayed != null ? l.ammountPayed : (l.amountPayed != null ? l.amountPayed : (l.amountPaid != null ? l.amountPaid : l.amount)));
      const t = l.checkAccountTransaction && l.checkAccountTransaction.id; const date = (t && txBy[String(t)]) || sevDay(l.bookingDate || l.create);
      if (!amount || !date) return; (pays[kind + ":" + id] = pays[kind + ":" + id] || []).push({ date, amount }); });
    // Zahlungen nur übernehmen, wenn sie zum bezahlten Betrag passen – sonst gilt das Zahlungsdatum aus sevDesk
    // Eigene Buchhaltung: Zusatzbelege am Zahlungseingang (z. B. Mollie-Gebühr als Ausgabe) tragen den Betrag mit dem Vorzeichen des Umsatzes (−) –
    // aus Sicht des Belegs ist das eine Zahlung (+), daher bei umgekehrtem Vorzeichen spiegeln (sonst negative Ausgabe in der E1a)
    const paysFor = (kind, id, paid) => { const a = pays[kind + ":" + id]; if (!a) return undefined; const s = a.reduce((x, p) => x + p.amount, 0); if (Math.abs(Math.abs(s) - Math.abs(paid)) >= 0.05) return undefined;
      return (Math.abs(paid) > 0.004 && s * paid < 0 ? a.map(p => ({ date: p.date, amount: -p.amount })) : a).sort((x, y) => x.date.localeCompare(y.date)); };
    const country = o => (o && (o.code || o.translationCode) ? String(o.code || "").toUpperCase() : "");
    const invoices = inv.filter(o => o.invoiceType !== "MA").map(o => {
      const c = o.contact || {}, paid = sevNum(o.paidAmount);
      return { id: String(o.id), nr: o.invoiceNumber || "", type: o.invoiceType || "RE", status: parseInt(o.status, 10) || 0, date: sevDay(o.invoiceDate), delivery: sevDay(o.deliveryDate), deliveryUntil: sevDay(o.deliveryDateUntil) || null, payDate: sevDay(o.payDate),
        taxSet: tsSeen(o, o.taxText), origin: o.origin && o.origin.id != null ? String(o.origin.id) : "", contactId: c.id != null ? String(c.id) : "",
        // gedruckte Adresse und Texte: Land/UID/„Reverse Charge“-Hinweise erkennen, wenn Kontakt-Land oder -UID fehlen
        addrText: String(o.address || "").slice(0, 600), taxText: String(o.taxText || "").slice(0, 200), texts: String((o.headText || "") + "\n" + (o.footText || "")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 1500), taxType: o.taxType || "default", taxRule: o.taxRule && o.taxRule.id ? String(o.taxRule.id) : "", contact: sevName(c), uid: sevUid(c), country: country(o.addressCountry) || ctry[c.id] || "",
        net: sevNum(o.sumNet), tax: sevNum(o.sumTax), gross: sevNum(o.sumGross), paid, enshrined: !!o.enshrined, pays: paysFor("Invoice", o.id, paid), lines: posBy[o.id] || [] };
    });
    const vouchers = vou.map(v => { const s = v.supplier || {}, paid = sevNum(v.paidAmount);
      return { id: String(v.id), type: v.voucherType || "VOU", date: sevDay(v.voucherDate), delivery: sevDay(v.deliveryDate), deliveryUntil: sevDay(v.deliveryDateUntil) || null, payDate: sevDay(v.payDate), status: parseInt(v.status, 10) || 0, cd: v.creditDebit, taxType: v.taxType || "default", taxRule: v.taxRule && v.taxRule.id ? String(v.taxRule.id) : "", taxSet: tsSeen(v, ""),
        supplier: v.supplierName || sevName(s) || "", supplierUid: String(s.vatNumber || "").replace(/\s/g, "").toUpperCase(), supplierCountry: (s.id && ctry[s.id]) || "", desc: v.description || "", net: sevNum(v.sumNet), tax: sevNum(v.sumTax), gross: sevNum(v.sumGross), paid,
        enshrined: !!v.enshrined, pays: paysFor("Voucher", v.id, paid), lines: vposBy[v.id] || [] }; });
    const creditNotes = cn.map(o => ({ id: "cn" + o.id, sevId: String(o.id), nr: o.creditNoteNumber || "", type: "GU", taxSet: tsSeen(o, o.taxText), status: parseInt(o.status, 10) || 0, date: sevDay(o.creditNoteDate), delivery: sevDay(o.deliveryDate),
      taxType: o.taxType || "default", taxRule: o.taxRule && o.taxRule.id ? String(o.taxRule.id) : "", contact: sevName(o.contact), uid: String((o.contact || {}).vatNumber || "").toUpperCase(),
      net: sevNum(o.sumNet), tax: sevNum(o.sumTax), gross: sevNum(o.sumGross), enshrined: !!o.enshrined, pays: pays["CreditNote:" + o.id] ? pays["CreditNote:" + o.id].slice().sort((x, y) => x.date.localeCompare(y.date)) : undefined, lines: cnBy[o.id] || [] }));
    const cutoff = new Date(Date.now() - 500 * 864e5).toISOString().slice(0, 10);
    const transactions = tx.map(t => ({ id: String(t.id), date: sevDay(t.valueDate || t.entryDate), amount: sevNum(t.amount), name: t.payeePayerName || "", purpose: String(t.paymtPurpose || t.entryText || "").replace(/\s+/g, " ").trim().slice(0, 140), status: parseInt(t.status, 10) || 0, accountId: t.checkAccount && t.checkAccount.id ? String(t.checkAccount.id) : "" }))
      .filter(t => t.amount < 0 && (t.date || "") >= cutoff && /finanzamt|abgabenkonto|bmf|steuer|\bust\b|\buva\b|umsatzsteuer|\bfa\b|\b\d{2}[- ]?\d{3}\/\d{4}\b/i.test(t.name + " " + t.purpose));
    // Steuerregeln (id, Name, Beschreibung, Seite) aus der ReceiptGuidance – damit die Zuordnung zum österreichischen Konto geprüft werden kann
    const trBy = {}; [[guide, ""], [guideRev, "REVENUE"], [guideExp, "EXPENSE"]].forEach(([gd, def]) => ((gd && gd.objects) || []).forEach(g => { if (!g) return; const side = (g.allowedReceiptTypes || []).join("/") || def; (g.allowedTaxRules || []).forEach(r => { if (r == null || r.id == null) return; const k = String(r.id); const x = trBy[k] = trBy[k] || { id: k, name: r.name || "", description: r.description || "", rates: [], side: "" };
      (r.taxRates || []).forEach(t => { if (x.rates.indexOf(t) < 0) x.rates.push(t); }); if (side && x.side.indexOf(side) < 0) x.side = (x.side ? x.side + "/" : "") + side; }); }));
    const taxRules = Object.keys(trBy).map(k => trBy[k]).sort((a, b) => +a.id - +b.id);
    const taxSets = Object.keys(tsBy).map(k => tsBy[k]);
    const d = { fetchedAt: new Date().toISOString(), local: !!FIN_STATE.local, invoices, vouchers, creditNotes, transactions, taxRules, taxSets, meta: { dupes, counts: { invoices: invoices.length, vouchers: vouchers.length, creditNotes: creditNotes.length, payLogs: logs.length } } };
    STEUER_CACHE = { at: Date.now(), data: d, p: null };
    return d;
  })().catch(e => { STEUER_CACHE.p = null; throw e; });
  return STEUER_CACHE.p;
}
const STEUER_KZ_OK = /^(auto|inl|ns|zm|zmd|017|011|020|021|016|oss|sonst|dlp|nach20|060|rc|rcnv|ige|ige3|ige0|eust|fx|none|ignore)$/;
// Zusammenfassung einer erledigten UVA/JAB/U1 (inkl. Belegliste für „bereits gemeldet“) – begrenzt, nie abgeschnittenes JSON
function steuerSummary(x) { const o = JSON.parse(JSON.stringify(x)); if (Array.isArray(o.docIds)) o.docIds = o.docIds.map(String).filter(id => /^[\w-]{1,40}$/.test(id)).slice(0, 5000); const t = JSON.stringify(o); return t.length > 200000 ? Object.assign(o, { docIds: undefined }) : o; }
function steuerOp(pl) {
  const o = readSteuer(), op = String(pl.op || ""), key = String(pl.key || "").slice(0, 20);
  const n2 = v => { const n = parseFloat(String(v == null ? "" : v).replace(",", ".")); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };
  if (op === "settings") { const P = pl.settings || {}; if (P.zeitraum === "quartal" || P.zeitraum === "monat") o.settings.zeitraum = P.zeitraum;
    if (P.besteuerung === "ist" || P.besteuerung === "soll") o.settings.besteuerung = P.besteuerung;
    if (/^\d{4}$/.test(String(P.istAb || ""))) o.settings.istAb = String(P.istAb) + "-01-01"; else if (/^\d{4}-(0[1-9]|1[0-2])(-01)?$/.test(String(P.istAb || ""))) o.settings.istAb = String(P.istAb).slice(0, 7) + "-01";   // auch Monats-/Quartalsbeginn (Umstellung mitten im Jahr)
    if ("steuernummer" in P) o.settings.steuernummer = String(P.steuernummer || "").replace(/[^\d\/ -]/g, "").slice(0, 20); if ("vst" in P) o.settings.vst = String(P.vst || "").replace(/[^0-9a-z]/gi, "").slice(0, 4);
    // Betriebsdaten für die E1a im Datenstrom JAHR_ERKL
    if ("betriebAdr" in P) o.settings.betriebAdr = String(P.betriebAdr || "").slice(0, 60); if ("betriebPlz" in P) o.settings.betriebPlz = String(P.betriebPlz || "").replace(/[^0-9A-Z]/gi, "").slice(0, 10); if ("betriebOrt" in P) o.settings.betriebOrt = String(P.betriebOrt || "").slice(0, 40);
    if ("kleineAnz" in P) o.settings.kleineAnz = P.kleineAnz === true || P.kleineAnz === "1" ? true : undefined;   // Standard: Gesetz (keine Bagatellgrenze)
    if ("kfzVst" in P) o.settings.kfzVst = P.kfzVst === true || P.kfzVst === "1" ? true : undefined;
    if ("jungholz" in P) o.settings.jungholz = P.jungholz === true || P.jungholz === "1" ? true : undefined; if ("brkz" in P) o.settings.brkz = String(P.brkz || "").replace(/\D/g, "").slice(0, 3); if ("einkunftsart" in P) o.settings.einkunftsart = P.einkunftsart === "SA" ? "SA" : "GW"; }
  else if (op === "mapping") { const m = pl.mapping || {}; Object.keys(m).forEach(k => { const v = String(m[k] || "").replace(/[^0-9a-z_-]/gi, "").slice(0, 12); if (v) o.mapping[String(k).slice(0, 120)] = v; else delete o.mapping[String(k).slice(0, 120)]; }); }
  else if (op === "doc") {
    const id = String(pl.id || "").slice(0, 40); const P = pl.patch || {}; const cur = o.docs[id] || {};
    if ("kz" in P) { const v = String(P.kz || ""); cur.kz = v && STEUER_KZ_OK.test(v) && v !== "auto" ? v : undefined; }
    ["asset", "ignore", "pkw", "epkw", "used", "noMinderung", "teil", "noAusfall", "assetChecked", "checkOk"].forEach(f => { if (f in P) cur[f] = !!P[f] || undefined; });   // checkOk: Hinweis der USt-Prüfung gelesen
    if ("ahk" in P) { const n = n2(P.ahk); cur.ahk = n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : undefined; }
    if ("label" in P) cur.label = String(P.label || "").slice(0, 80) || undefined;
    if ("sevAsset" in P) cur.sevAsset = String(P.sevAsset || "").slice(0, 20) || undefined;
    if ("wk" in P) cur.wk = P.wk === "ja" || P.wk === "nein" ? P.wk : undefined;           // § 19 EStG 15-Tage-Regel
    if ("uid" in P) { const u = String(P.uid || "").replace(/[\s.\-]/g, "").toUpperCase().slice(0, 16); cur.uid = u && STEUER_CALC.uidValid(u).ok ? u : undefined; }
    if ("land" in P) { const l = String(P.land || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2); cur.land = l.length === 2 ? l : undefined; }
    if ("grund" in P) cur.grund = String(P.grund || "").slice(0, 120) || undefined;
    if ("erMode" in P) cur.erMode = P.erMode === "rest" || P.erMode === "voll" ? P.erMode : undefined;   // Endrechnung: Kopfsumme Rest/Gesamt
    if ("nd" in P) { const n = parseInt(P.nd, 10); cur.nd = n > 0 && n < 60 ? n : undefined; }
    if ("method" in P) cur.method = P.method === "deg" ? "deg" : undefined;
    if ("degRate" in P) { const n = n2(P.degRate); cur.degRate = n > 0 && n <= 30 ? n : undefined; }
    if ("benefit" in P) cur.benefit = /^(gfb|ifb10|ifb15|ifb20|ifb22)$/.test(P.benefit) ? (P.benefit === "ifb20" ? "ifb10" : P.benefit === "ifb22" ? "ifb15" : P.benefit) : undefined;
    ["abgang", "start", "ausfall"].forEach(f => { if (f in P) cur[f] = /^\d{4}-\d{2}-\d{2}$/.test(P[f] || "") ? P[f] : undefined; });
    o.docs[id] = JSON.parse(JSON.stringify(cur));
  }
  else if (op === "docsBulk") {  // mehrere Belege gleich einordnen (z. B. alle Gutschriften ignorieren) – nur Cockpit, nichts in sevDesk
    const ids = (Array.isArray(pl.ids) ? pl.ids : []).map(x => String(x).slice(0, 40)).slice(0, 2000), v = String(pl.kz || "");
    if (!ids.length || !(v === "ignore" || v === "")) throw new Error("ungueltig");
    ids.forEach(id => { const cur = o.docs[id] || {}; cur.kz = v || undefined; o.docs[id] = JSON.parse(JSON.stringify(cur)); });
  }
  else if (op === "ruleMap") {   // Zuordnung einer sevDesk-Steuerregel → Klasse, gilt für alle Belege mit dieser Regel
    const id = String(pl.id || "").replace(/[^0-9ts]/g, "").slice(0, 12), side = pl.side === "in" ? "in" : "out", cls = String(pl.cls || "");
    if (!id) throw new Error("ungueltig"); const ok = (side === "in" ? STEUER_CALC.RULE_IN_CLASSES : STEUER_CALC.RULE_OUT_CLASSES).indexOf(cls) > -1;
    const cur = o.ruleMap[id] || {}; if (ok) cur[side] = cls; else delete cur[side]; if (Object.keys(cur).length) o.ruleMap[id] = cur; else delete o.ruleMap[id];
  }
  else if (op === "hintOk") {    // USt-Prüfung: Hinweis „ausländische USt“ für diesen Lieferanten ausblenden (oder wieder zeigen)
    const k = String(pl.key || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120); if (!k) throw new Error("ungueltig");
    if (pl.on === false) delete o.hintOk[k]; else o.hintOk[k] = true;
  }
  else if (op === "supMap") {    // ig. Erwerb gebucht: Ware (ige) oder Dienstleistung (rc) – je Lieferant
    const k = String(pl.key || pl.supplier || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120), v = String(pl.cls || "");
    if (!k) throw new Error("ungueltig"); if (v === "rc" || v === "ige") o.supMap[k] = v; else delete o.supMap[k];
  }
  else if (op === "manual" && key) {   // manuelle UVA-Kennzahl je Zeitraum
    const kz = String(pl.kz || ""); if (STEUER_CALC.MANUAL_KZ.indexOf(kz) < 0) throw new Error("kz_nicht_erlaubt");
    const m = o.uvaManual[key] = o.uvaManual[key] || {};
    if (!n2(pl.base) && !n2(pl.tax)) delete m[kz]; else m[kz] = { base: n2(pl.base), tax: n2(pl.tax), note: String(pl.note || "").slice(0, 120) };
    if (!Object.keys(m).length) delete o.uvaManual[key];
  }
  else if (op === "jabinput" && /^\d{4}$/.test(String(pl.year || ""))) {
    const cur = o.jabInput[pl.year] = o.jabInput[pl.year] || {}; const P = pl.patch || {};
    const nums = ["e9050", "e9060", "e9090", "mobiliar", "oeffi", "svs", "sonstAufw", "kfzPrivat", "k9290", "wertpapiere", "verlustvortrag", "andereEinkuenfte", "kirchenbeitrag", "spenden", "vorauszahlungen", "partnerEinkommen"];
    Object.keys(P).forEach(k => { if (nums.indexOf(k) > -1) cur[k] = n2(P[k]); else if (k === "ap") cur.ap = /^(klein|gross)$/.test(P.ap) ? P.ap : ""; else if (/^(avab|aeab|pausch6|gfbVerzicht|kmbBeide)$/.test(k)) cur[k] = !!P[k];
      else if (k === "kids") cur.kids = (Array.isArray(P.kids) ? P.kids : []).slice(0, 20).map(x => ({ name: String(x.name || "Kind").slice(0, 40), rel: /^(gemeinsam|partnerin|eigen)$/.test(x.rel) ? x.rel : "gemeinsam", fb: /^(partnerin|simon|ex|andere)$/.test(x.fb) ? x.fb : "partnerin",
        share: [0, 50, 100].indexOf(+x.share) > -1 ? +x.share : 0, birth: /^\d{4}-\d{2}-\d{2}$/.test(x.birth || "") ? x.birth : "", months: Math.max(0, Math.min(12, parseInt(x.months, 10) >= 0 ? parseInt(x.months, 10) : 12)), unterhalt: !!x.unterhalt, note: String(x.note || "").slice(0, 160) })); });
  }
  else if (op === "trips" && /^\d{4}$/.test(String(pl.year || ""))) {
    const arr = (Array.isArray(pl.trips) ? pl.trips : []).slice(0, 1000).map(t => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(t.date || "") ? t.date : "", route: String(t.route || "").slice(0, 120), purpose: String(t.purpose || "").slice(0, 160), km: Math.max(0, n2(t.km)), hours: Math.max(0, n2(t.hours)), nights: Math.max(0, parseInt(t.nights, 10) || 0) }));
    if (arr.length) o.trips[pl.year] = arr; else delete o.trips[pl.year];
  }
  else if (op === "done" && /^(uva|jab|u1)$/.test(pl.kind) && key) { o[pl.kind][key] = Object.assign({}, o[pl.kind][key] || {}, { doneAt: new Date().toISOString(), summary: pl.summary && typeof pl.summary === "object" ? steuerSummary(pl.summary) : null, note: String(pl.note || "").slice(0, 500) }); }
  else if (op === "undone" && /^(uva|jab|u1)$/.test(pl.kind) && key) { const k0 = o[pl.kind][key] || {}; delete o[pl.kind][key]; if (k0.locked || k0.paid) o[pl.kind][key] = { locked: k0.locked, paid: k0.paid }; }   // Festschreibung/Zahlung bleiben
  else if (op === "uvapaid" && key) { const e = o.uva[key] = o.uva[key] || {}; e.paid = pl.paid === false ? undefined : Object.assign({ manual: true, date: /^\d{4}-\d{2}-\d{2}$/.test(pl.date || "") ? pl.date : null }, n2(pl.amount) ? { amount: n2(pl.amount) } : {}); }
  // Vorsteuer-Erstattung Ausland (Simon 02.12.2026, Frankreich): Status je Land/Quartal „FR-2026-Q4“ – beantragt (Datum, Geschäftszahl) / erstattet (Datum, Betrag)
  else if (op === "vst" && /^[A-Z]{2}-\d{4}-Q[1-4]$/.test(String(pl.key || ""))) {
    const k = String(pl.key), P = pl.patch || {}, e = Object.assign({}, o.vst[k] || {}), dt = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : null;
    if ("filed" in P) { if (P.filed === false) { delete e.filed; delete e.ref; } else e.filed = dt(P.filed) || new Date().toISOString().slice(0, 10); }
    if ("ref" in P) e.ref = String(P.ref || "").slice(0, 60);
    if ("paid" in P) { if (P.paid === false) { delete e.paid; delete e.paidAmount; } else { e.paid = dt(P.paid) || new Date().toISOString().slice(0, 10); if (n2(P.amount)) e.paidAmount = n2(P.amount); } }
    if ("note" in P) { if (String(P.note || "").trim()) e.note = String(P.note).slice(0, 300); else delete e.note; }
    if (Object.keys(e).length) o.vst[k] = e; else delete o.vst[k];
  }
  else throw new Error("bad_op");
  if (!writeSteuer(o)) throw new Error("save_failed");
  return o;
}
// Zeitraum aus Schlüssel: "2026-Q3" oder "2026-M07"
// Schon gemeldete Zeiträume: UVA mit „abgegeben“-Vermerk (doneAt), U1/Jahreserklärung eingereicht → [{key, from, to}].
// Automatische Buchungen (fin-proposals.js autoDateOk) dürfen dort nie etwas still ändern – Korrekturen nur bewusst (Ausgleich über die U1).
function steuerReportedPeriods() {
  const o = readSteuer(), out = [];
  Object.keys(o.uva || {}).forEach(k => { const e = o.uva[k], p = steuerPeriod(k); if (e && e.doneAt && p) out.push({ key: k, from: p.from, to: p.to }); });
  ["u1", "jab"].forEach(t => Object.keys(o[t] || {}).forEach(y => { const e = o[t][y]; if (e && e.doneAt && /^\d{4}$/.test(y)) out.push({ key: t + ":" + y, from: y + "-01-01", to: y + "-12-31" }); }));
  return out;
}
function steuerPeriod(key) {
  const m = String(key || "").match(/^(\d{4})-(Q([1-4])|M(0[1-9]|1[0-2]))$/); if (!m) return null;
  const y = +m[1], from = m[3] ? (+m[3] - 1) * 3 + 1 : +m[4], to = m[3] ? +m[3] * 3 : +m[4];
  const last = new Date(Date.UTC(y, to, 0)).getUTCDate();
  return { key, year: y, from: y + "-" + String(from).padStart(2, "0") + "-01", to: y + "-" + String(to).padStart(2, "0") + "-" + String(last).padStart(2, "0"), label: m[3] ? m[3] + ". Quartal " + y : String(from).padStart(2, "0") + "/" + y };
}

// ── FinanzOnline: Datenstrom U30/U13 (BMF-Schema U30 ab 07/2026, ZM Stand 14.01.2025), Prüfung, Session- und FileUpload-Webservice ──
// Portiert aus BuchDu (src/lib/fonXml.ts, fonPruefung.ts, fon.ts). Das PIN wird nur für den einen Aufruf verwendet und nirgends gespeichert oder geloggt.
const FON = {
  sessionUrl: process.env.FON_SESSION_URL || "https://finanzonline.bmf.gv.at/fonws/ws/session",
  uploadUrl: process.env.FON_UPLOAD_URL || "https://finanzonline.bmf.gv.at/fon/ws/fileupload",
  nsSession: "https://finanzonline.bmf.gv.at/fon/ws/session", nsUpload: "https://finanzonline.bmf.gv.at/fon/ws/fileupload",
};
const FON_LLE = ["000", "001", "021"], FON_FREI = ["011", "012", "015", "017", "018", "019", "016"], FON_VERST = ["022", "124", "029", "006", "037", "052", "007", "056", "057", "048", "044", "032"];
const FON_IGE = ["070", "071"], FON_IGE_V = ["072", "125", "073", "008", "088", "076", "077"], FON_VST = ["060", "061", "083", "065", "066", "082", "087", "089", "064", "062", "063", "067", "090"];
const FON_NULL_OK = new Set(["000", "070"]), FON_NEG_OK = new Set(["063", "067", "090"]);
const FON_KZ = new Set([].concat(FON_LLE, FON_FREI, ["020"], FON_VERST, FON_IGE, FON_IGE_V, FON_VST));
function fonAscii(t) { return String(t || "").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss").replace(/[‐-―−]/g, "-").replace(/[‘’‚]/g, "'").replace(/[“”„]/g, '"').replace(/€/g, "EUR").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, ""); }
function fonEsc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }
function fonFastnr(raw) { const z = String(raw || "").replace(/\D/g, ""); return /^\d{9}$/.test(z) ? z : null; }
function fonZahl(b) { const g = Math.round(b * 100) / 100; return (g === 0 ? 0 : g).toFixed(2); }
function fonKopf(nr, paket, d, anzahl) {
  const p = n => String(n).padStart(2, "0"); const v = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Vienna" }));
  return ["  <INFO_DATEN>", "    <ART_IDENTIFIKATIONSBEGRIFF>FASTNR</ART_IDENTIFIKATIONSBEGRIFF>", "    <IDENTIFIKATIONSBEGRIFF>" + nr + "</IDENTIFIKATIONSBEGRIFF>", "    <PAKET_NR>" + paket + "</PAKET_NR>",
    '    <DATUM_ERSTELLUNG type="datum">' + v.getFullYear() + "-" + p(v.getMonth() + 1) + "-" + p(v.getDate()) + "</DATUM_ERSTELLUNG>", '    <UHRZEIT_ERSTELLUNG type="uhrzeit">' + p(v.getHours()) + ":" + p(v.getMinutes()) + ":" + p(v.getSeconds()) + "</UHRZEIT_ERSTELLUNG>",
    "    <ANZAHL_ERKLAERUNGEN>" + anzahl + "</ANZAHL_ERKLAERUNGEN>", "  </INFO_DATEN>"].join("\n");
}
function fonAllg(art, von, bis, nr, info) {
  const z = ["    <ALLGEMEINE_DATEN>", "      <ANBRINGEN>" + art + "</ANBRINGEN>", '      <ZRVON type="jahrmonat">' + von + "</ZRVON>", '      <ZRBIS type="jahrmonat">' + bis + "</ZRBIS>", "      <FASTNR>" + nr + "</FASTNR>"];
  const i = fonAscii(info).slice(0, 50).trim(); if (i) z.push("      <KUNDENINFO>" + fonEsc(i) + "</KUNDENINFO>"); z.push("    </ALLGEMEINE_DATEN>"); return z.join("\n");
}
function fonU30Xml(nr, paket, d) {
  const w = Object.assign({ "000": 0 }, d.kennzahlen);
  const nimmt = kz => FON_NULL_OK.has(kz) ? (kz in w) : Math.round((w[kz] || 0) * 100) !== 0;
  const zeilen = (liste, e) => liste.filter(nimmt).map(kz => " ".repeat(e) + "<KZ" + kz + ' type="kz">' + fonZahl(w[kz] || 0) + "</KZ" + kz + ">");
  const frei = zeilen(FON_FREI, 8), nach = zeilen(["020"], 8), vst = d.vst && nach.length ? ["        <VST>" + fonEsc(fonAscii(d.vst).slice(0, 4)) + "</VST>"] : [];
  const verst = zeilen(FON_VERST, 8), ige = zeilen(FON_IGE, 6), igeV = zeilen(FON_IGE_V, 8), vor = zeilen(FON_VST, 6);
  const igeVB = igeV.length ? ["      <VERSTEUERT_IGE>"].concat(igeV, ["      </VERSTEUERT_IGE>"]) : [];
  return ['<?xml version="1.0" encoding="UTF-8"?>', "<ERKLAERUNGS_UEBERMITTLUNG>", fonKopf(nr, paket, d.erstellt || new Date(), 1), '  <ERKLAERUNG art="U30">', "    <SATZNR>1</SATZNR>", fonAllg("U30", d.von, d.bis, nr, d.kundeninfo),
    "    <LIEFERUNGEN_LEISTUNGEN_EIGENVERBRAUCH>"].concat(zeilen(FON_LLE, 6),
    frei.length || nach.length ? ["      <STEUERFREI>"].concat(frei, vst, nach, ["      </STEUERFREI>"]) : [],
    verst.length ? ["      <VERSTEUERT>"].concat(verst, ["      </VERSTEUERT>"]) : [], ["    </LIEFERUNGEN_LEISTUNGEN_EIGENVERBRAUCH>"],
    ige.length || igeVB.length ? ["    <INNERGEMEINSCHAFTLICHE_ERWERBE>"].concat(ige, igeVB, ["    </INNERGEMEINSCHAFTLICHE_ERWERBE>"]) : [],
    vor.length ? ["    <VORSTEUER>"].concat(vor, ["    </VORSTEUER>"]) : [], ["  </ERKLAERUNG>", "</ERKLAERUNGS_UEBERMITTLUNG>"]).join("\n");
}
function fonZmXml(nr, paket, d) {
  const inhalt = [].concat.apply([], d.zeilen.map(z => { const a = ["    <ZM>", "      <UID_MS>" + fonEsc(fonAscii(z.uid).toUpperCase()) + "</UID_MS>", '      <SUM_BGL type="kz">' + Math.round(z.betrag) + "</SUM_BGL>"]; if (z.dreieck) a.push("      <DREIECK>J</DREIECK>"); if (z.sonstigeLeistung) a.push("      <SOLEI>J</SOLEI>"); a.push("    </ZM>"); return a; }));
  return ['<?xml version="1.0" encoding="UTF-8"?>', "<ERKLAERUNGS_UEBERMITTLUNG>", fonKopf(nr, paket, d.erstellt || new Date(), 1), '  <ERKLAERUNG art="U13">', "    <SATZNR>1</SATZNR>", fonAllg("U13", d.von, d.bis, nr, d.kundeninfo)].concat(inhalt, ["  </ERKLAERUNG>", "</ERKLAERUNGS_UEBERMITTLUNG>"]).join("\n");
}
// ── Jahreserklärung (Anbringen JAHR_ERKL): E1 mit Beilage E1a (Block EINZELUNTERNEHMER) und U1.
// Struktur nach BMF_XSD_Jahreserklaerungen_2025.xsd (Stand 21.11.2025) und BMF_Allgemeines_Jahreserklaerung_2025.pdf.
// Reihenfolge laut xs:sequence des (gemeinsamen) Elements ALLGEMEIN im XSD – weicht von der Beispiel-XML ab (WJ_A/WJ_E vor GWAUSTN)
const JE_ALLG = ["ADR_BETR", "PLZ_BETR", "ORT_BETR", "STAAT_BETR", "BRKZ", "KLEIN_MU", "KZ9027", "KZ9055", "KZ9028", "MIBETR", "GWA41", "GWA5", "GWA43", "GWA171", "GWAGAST", "GWADROG", "GWAKP", "GWAHV", "GWASP", "GWASONST", "FF_OPT", "WRFF_OPT", "WJ_A", "WJ_E", "KLPAUSCH", "GWAUSTB", "GWAUSTN"];
const JE_ERTR = ["9040", "9050", "9060", "9070", "9080", "9090", "9093"];
const JE_AUFW = ["9100", "9110", "9120", "9130", "9134", "9135", "9140", "9142", "9150", "9160", "9165", "9170", "9180", "9190", "9200", "9210", "9275", "9215", "9216", "9217", "9220", "9258", "9225", "9243", "9244", "9245", "9246", "9206", "9207", "9208", "9209", "9261", "9279", "9262", "9339", "9230", "9233", "9259", "9237", "9249"];
const JE_GV = ["9276", "9277", "9344", "9345", "9337", "9338", "9240", "9269", "9268", "9273", "9274", "9260", "9270", "9280", "9317", "9322", "9325", "9257", "9283", "9305", "9289", "9285", "9316", "9326", "9010", "9242", "9247", "9290", "9221", "GRUNDFB", "9227", "9229", "9234", "9020", "9021", "9030"];
const JE_U1_VERST = ["022", "124", "029", "006", "037", "052", "007", "056", "057", "048", "044", "032"], JE_U1_IGEV = ["072", "125", "073", "008", "088", "076", "077"];
const JE_U1_VST = ["060", "084", "085", "086", "078", "068", "079", "061", "083", "065", "066", "082", "087", "089", "064", "062", "063", "067", "090"];
function fonJahrXml(nr, paket, d) {
  const y = String(d.year), j = d.jab, set = d.settings, e = " ";
  const kz = (k, v, t) => (v != null && Math.round(v * 100) !== 0) || d.immer && d.immer.indexOf(k) > -1 ? e.repeat(t) + "<KZ" + k + ' type="kz">' + fonZahl(v || 0) + "</KZ" + k + ">" : null;
  const allg = { ADR_BETR: fonEsc(fonAscii(set.betriebAdr || "")), PLZ_BETR: set.betriebPlz, ORT_BETR: fonEsc(fonAscii(set.betriebOrt || "")), STAAT_BETR: "A", BRKZ: set.brkz, GWA43: "J", GWAUSTN: "J", WJ_A: y + "-01-01", WJ_E: y + "-12-31" };
  const allgZ = JE_ALLG.filter(k => allg[k]).map(k => "          <" + k + (/^WJ_/.test(k) ? ' type="datum"' : "") + ">" + allg[k] + "</" + k + ">");
  const ertr = { "9040": j.ertr["9040"], "9050": j.ertr["9050"], "9060": j.ertr["9060"], "9090": j.ertr["9090"] };
  const ertrZ = JE_ERTR.map(k => (k === "9040" || k === "9050") ? e.repeat(10) + "<KZ" + k + ' type="kz">' + fonZahl(ertr[k] || 0) + "</KZ" + k + ">" : kz(k, ertr[k], 10)).filter(Boolean);
  const aufwZ = JE_AUFW.map(k => kz(k, j.E[k], 10)).filter(Boolean);
  const gv = Object.assign({}, j.K5, { "9221": j.grund, "9227": j.g9227, "9229": j.g9229 });
  const gvZ = JE_GV.map(k => k === "GRUNDFB" ? (j.inp.gfbVerzicht ? "          <GRUNDFB>J</GRUNDFB>" : null) : kz(k, gv[k], 10)).filter(Boolean);
  const art = set.einkunftsart === "SA" ? "EINKUENFTE_SELBST_ARBEIT" : "EINKUENFTE_GEWERBEBETRIEB";
  const est = j.est, allgE1 = ["      <ANBRINGEN>E1</ANBRINGEN>", "      <ZR>" + y + "</ZR>", "      <FASTNR>" + nr + "</FASTNR>", "      <KUNDENINFO>" + fonEsc(fonAscii("FS Cockpit JAB " + y)) + "</KUNDENINFO>"];
  if (j.inp.avab && est.avab) allgE1.push("      <AVAB>J</AVAB>"); if (j.inp.aeab && est.avab) allgE1.push("      <AEAB>J</AEAB>");
  if (j.inp.kmbBeide && est.kmb) allgE1.push("      <KMB_PART>J</KMB_PART>");
  const e1 = ['      <ERKLAERUNG art="E1">', "        <SATZNR>1</SATZNR>", "        <ALLGEMEINE_DATEN>"].concat(allgE1.map(x => "  " + x), ["        </ALLGEMEINE_DATEN>", "        <BETRIEBLICHE_EINKUNFTSARTEN>", "          <" + art + ">", "            <EINZELUNTERNEHMER>",
    "              <ALLGEMEIN>"], allgZ.map(x => "      " + x), ["              </ALLGEMEIN>", "              <ERTRAEGE_EINNAHMEN>"], ertrZ.map(x => "      " + x), ["              </ERTRAEGE_EINNAHMEN>"],
    aufwZ.length ? ["              <AUFWENDUNGEN_AUSGABEN>"].concat(aufwZ.map(x => "      " + x), ["              </AUFWENDUNGEN_AUSGABEN>"]) : [],
    gvZ.length ? ["              <GEWINN_VERLUST>"].concat(gvZ.map(x => "      " + x), ["              </GEWINN_VERLUST>"]) : [],
    ["            </EINZELUNTERNEHMER>", "          </" + art + ">", "        </BETRIEBLICHE_EINKUNFTSARTEN>"],
    num462(j.inp.verlustvortrag) ? ["        <SONDERAUSGABEN_VERLUSTABZUG>", '          <KZ462 type="kz">' + fonZahl(j.inp.verlustvortrag) + "</KZ462>", "        </SONDERAUSGABEN_VERLUSTABZUG>"] : [], ["      </ERKLAERUNG>"]);
  const u1 = d.ohneU1 ? [] : fonU1Block(nr, d, 2);
  return ['<?xml version="1.0" encoding="UTF-8"?>', "<ERKLAERUNGS_UEBERMITTLUNG>", fonKopf(nr, paket, d.erstellt || new Date(), u1.length ? 2 : 1), '  <JAHRESERKLAERUNG art="JAHR_ERKL">'].concat(e1.map(x => x.replace(/^  /, "    ")), u1.map(x => x.replace(/^  /, "    ")), ["  </JAHRESERKLAERUNG>", "</ERKLAERUNGS_UEBERMITTLUNG>"]).join("\n");
}
// U1-Block (ERKLAERUNG art="U1") – allein oder zusammen mit E1/E1a im Anbringen JAHR_ERKL (JAHRESERKLAERUNG: 1–300 ERKLAERUNG)
function fonU1Block(nr, d, satz) {
  const y = String(d.year), set = d.settings, e = " ";
  const w = Object.assign({ "000": 0 }, d.u1), take = (list, t) => list.filter(k => k === "000" ? true : Math.round((w[k] || 0) * 100) !== 0).map(k => e.repeat(t) + "<KZ" + k + ' type="kz">' + fonZahl(w[k] || 0) + "</KZ" + k + ">");
  const frei = take(["011", "012", "015", "017", "018", "019", "016"], 12), nach = take(["020"], 12), vst = set.vst && nach.length ? ["            <VST>" + fonEsc(set.vst) + "</VST>"] : [];
  const verst = take(JE_U1_VERST.filter(k => +y >= 2026 || k !== "124"), 12), ige = take(["070", "071"].filter(k => k in w), 10), igeV = take(JE_U1_IGEV.filter(k => +y >= 2026 || k !== "125"), 12), vor = take(JE_U1_VST, 10);
  const u1 = ['      <ERKLAERUNG art="U1">', "        <SATZNR>" + satz + "</SATZNR>", "        <ALLGEMEINE_DATEN>", "          <ANBRINGEN>U1</ANBRINGEN>", "          <ZR>" + y + "</ZR>", "          <FASTNR>" + nr + "</FASTNR>", "          <KUNDENINFO>" + fonEsc(fonAscii("FS Cockpit U1 " + y)) + "</KUNDENINFO>", "        </ALLGEMEINE_DATEN>",
    "        <LIEFERUNGEN_LEISTUNGEN_EIGENVERBRAUCH>"].concat(take(["000", "001", "021"], 10), frei.length || nach.length ? ["          <STEUERFREI>"].concat(frei, vst, nach, ["          </STEUERFREI>"]) : [], verst.length ? ["          <VERSTEUERT>"].concat(verst, ["          </VERSTEUERT>"]) : [], ["        </LIEFERUNGEN_LEISTUNGEN_EIGENVERBRAUCH>"],
    ige.length || igeV.length ? ["        <INNERGEMEINSCHAFTLICHE_ERWERBE>"].concat(ige, igeV.length ? ["          <VERSTEUERT_IGE>"].concat(igeV, ["          </VERSTEUERT_IGE>"]) : [], ["        </INNERGEMEINSCHAFTLICHE_ERWERBE>"]) : [],
    vor.length ? ["        <VORSTEUER>"].concat(vor, ["        </VORSTEUER>"]) : [], ["      </ERKLAERUNG>"]);
  return u1;
}
// U1 allein als JAHR_ERKL-Datenstrom (z. B. vor der Einkommensteuererklärung)
function fonU1Xml(nr, paket, d) {
  const u1 = fonU1Block(nr, d, 1);
  return ['<?xml version="1.0" encoding="UTF-8"?>', "<ERKLAERUNGS_UEBERMITTLUNG>", fonKopf(nr, paket, d.erstellt || new Date(), 1), '  <JAHRESERKLAERUNG art="JAHR_ERKL">'].concat(u1.map(x => x.replace(/^  /, "    ")), ["  </JAHRESERKLAERUNG>", "</ERKLAERUNGS_UEBERMITTLUNG>"]).join("\n");
}
function fonPruefeU1(d) {
  const b = [], s = d.settings, y = +d.year, heute = d.heute || new Date();
  if (!fonFastnr(s.steuernummer)) b.push({ art: "fehler", text: "Ohne neunstellige Steuernummer geht keine Übermittlung." });
  if (y >= heute.getFullYear()) b.push({ art: "fehler", code: "zeitraum-laeuft", text: "Das Jahr " + y + " ist noch nicht abgeschlossen." });
  if (!d.schema) b.push({ art: "fehler", code: "schema", text: "Übermittlung ab Veröffentlichung des BMF-Schemas " + y + " (üblicherweise Ende des Jahres) – bis dahin Kennzahlen-Export." });
  if (d.u1["124"] && y < 2026) b.push({ art: "fehler", text: "KZ 124 gibt es erst ab 2026." });
  if (d.u1["020"] && !/^[0-9][0-9a-zA-Z]{1,3}$/.test(s.vst || "")) b.push({ art: "fehler", text: "U1: Zu KZ 020 gehört der Ziffernschlüssel der Steuerbefreiung (2–4 Zeichen, z. B. 9a)." });
  Object.keys(d.u1).forEach(k => { if (!FON_NEG_OK.has(k) && d.u1[k] < 0) b.push({ art: "fehler", text: "U1: Kennzahl " + k + " ist negativ." }); });
  if (d.review) b.push({ art: "fehler", text: d.review + " Beleg(e) des Jahres sind nicht eingeordnet." });
  if (d.diffSum && Math.abs(d.diffSum) > 0.01) b.push({ art: "hinweis", text: "Die eingereichten UVAs weichen insgesamt um " + d.diffSum.toFixed(2) + " € von den heutigen Werten ab – die U1 meldet den richtigen Jahreswert, die Differenz wird mit der Veranlagung ausgeglichen." });
  return b;
}
function num462(v) { const n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
// Prüfungen Jahreserklärung (Auszug aus BMF_Pruefungen_Jahreserklaerungen_2025.pdf, E1a/U1) – nur das, was hier befüllt wird
function fonPruefeJahr(d) {
  const b = [], s = d.settings, y = +d.year, heute = d.heute || new Date();
  if (!fonFastnr(s.steuernummer)) b.push({ art: "fehler", text: "Ohne neunstellige Steuernummer geht keine Übermittlung." });
  if (y >= heute.getFullYear()) b.push({ art: "fehler", code: "zeitraum-laeuft", text: "Das Jahr " + y + " ist noch nicht abgeschlossen." });
  if (!d.schema) b.push({ art: "fehler", text: "Für " + y + " ist im Cockpit kein BMF-Schema hinterlegt (vorhanden: 2025). Sobald das BMF das Schema " + y + " veröffentlicht, muss der Datenstrom angepasst werden." });
  if (!s.betriebAdr) b.push({ art: "fehler", text: "E1a: Betriebsanschrift fehlt (Feld „Anschrift“)." });
  if (!/^\d{4}$/.test(s.betriebPlz || "")) b.push({ art: "fehler", text: "E1a: österreichische Postleitzahl des Betriebs fehlt." });
  if (!s.betriebOrt) b.push({ art: "fehler", text: "E1a: Ort des Betriebs fehlt." });
  if (!/^\d{3}$/.test(s.brkz || "")) b.push({ art: "fehler", text: "E1a: Branchenkennzahl (3-stellig, laut E2/ÖNACE) fehlt – für Grafikdesign z. B. 741, Werbung 731." });
  if (d.u1["124"] && y < 2026) b.push({ art: "fehler", text: "KZ 124 gibt es erst ab 2026." });
  if (d.u1["020"] && !/^[0-9][0-9a-zA-Z]{1,3}$/.test(s.vst || "")) b.push({ art: "fehler", text: "U1: Zu KZ 020 gehört der Ziffernschlüssel der Steuerbefreiung (2–4 Zeichen, z. B. 9a)." });
  Object.keys(d.u1).forEach(k => { if (!FON_NEG_OK.has(k) && d.u1[k] < 0) b.push({ art: "fehler", text: "U1: Kennzahl " + k + " ist negativ." }); });
  const apGrenze = (STEUER_CALC.YEARS && STEUER_CALC.YEARS[d.jab.year] && STEUER_CALC.YEARS[d.jab.year].tarif[0][0]) || 13308;
  if (d.jab.inp.ap === "gross" && d.jab.inp.andereEinkuenfte > apGrenze) b.push({ art: "hinweis", text: "Großes Arbeitsplatzpauschale nur ohne andere Einkünfte über " + apGrenze.toLocaleString("de-AT") + " € (aus einer Tätigkeit mit eigenem Arbeitsplatz)." });
  if (d.jab.est.faboMax > 0) b.push({ art: "hinweis", text: "Familienbonus Plus: die Beilage L 1k (Block KIND_AUSBILDUNG_BEHINDERUNG) wird nicht mitgeschickt – bitte in FinanzOnline ergänzen." });
  b.push({ art: "hinweis", text: "Kirchenbeitrag, Spenden und SVS-Daten werden vom Finanzamt automatisch übernommen und hier nicht übermittelt." });
  return b;
}
// Prüfungen vor der Übermittlung (nach "Prüfungen UVA ab 07/2026" und dem Schema). fehler = hält an, hinweis = nur Info.
function fonPruefeU30(d) {
  const b = [], w = d.kennzahlen, heute = d.heute || new Date(), ende = new Date(d.bis + "T00:00:00");
  const wert = kz => Math.round((w[kz] || 0) * 100) / 100, gesetzt = kz => wert(kz) !== 0;
  if (!fonFastnr(d.steuernummer)) b.push({ art: "fehler", text: d.steuernummer ? "Die Steuernummer „" + d.steuernummer + "“ ergibt keine neun Ziffern (Finanzamts- und Steuernummer zusammen, z. B. 98 123/4567)." : "Ohne Steuernummer geht keine Übermittlung. Bitte oben bei FinanzOnline eintragen." });
  if (ende >= new Date(heute.getFullYear(), heute.getMonth(), 1)) b.push({ art: "fehler", code: "zeitraum-laeuft", text: "Der Zeitraum ist noch nicht vorbei. Gemeldet wird erst, wenn der Monat oder das Quartal abgeschlossen ist." });
  if (ende.getFullYear() < heute.getFullYear() - 5) b.push({ art: "fehler", text: "Der Zeitraum liegt mehr als fünf Jahre zurück." });
  const fremd = Object.keys(w).filter(kz => !FON_KZ.has(kz) && kz !== "095" && gesetzt(kz)); if (fremd.length) b.push({ art: "hinweis", text: "Kennzahl " + fremd.join(", ") + " kennt das amtliche Schema nicht und wird nicht mitgeschickt." });
  Object.keys(w).forEach(kz => { if (FON_KZ.has(kz) && !FON_NEG_OK.has(kz) && wert(kz) < 0) b.push({ art: "fehler", text: "Kennzahl " + kz + " ist negativ (" + wert(kz).toFixed(2) + "). Nur 063, 067 und 090 dürfen das." }); });
  const ab0726 = ende >= new Date(2026, 6, 1); ["124", "125"].forEach(kz => { if (gesetzt(kz) && !ab0726) b.push({ art: "fehler", text: "Kennzahl " + kz + " gibt es erst ab dem Voranmeldungszeitraum 07/2026." }); });
  if ((gesetzt("065") || gesetzt("071")) && !("070" in w)) b.push({ art: "fehler", text: "Zu Kennzahl 065 oder 071 gehört der Gesamtbetrag der ig. Erwerbe (070)." });
  if (gesetzt("020") && !d.vst) b.push({ art: "fehler", text: "Kennzahl 020 verlangt den Ziffernschlüssel der Steuerbefreiung (VST) – bitte bei FinanzOnline eintragen." });
  [["048", "082", "Bauleistungen"], ["044", "087", "Sicherungseigentum/Grundstücke"], ["032", "089", "Schrott/Abfall, Handys, Laptops etc."]].forEach(p => { if (gesetzt(p[0]) && !gesetzt(p[1])) b.push({ art: "hinweis", text: p[2] + ": Kennzahl " + p[0] + " ohne " + p[1] + " – meist ist die Vorsteuer in gleicher Höhe abziehbar." }); });
  const frei = ["011", "012", "015", "017", "018", "019", "016", "020"].reduce((s, kz) => s + wert(kz), 0);
  if (frei > wert("000") + 0.005) b.push({ art: "fehler", text: "Die steuerfreien Umsätze (" + frei.toFixed(2) + ") sind größer als KZ 000 (" + wert("000").toFixed(2) + ")." });
  if (gesetzt("071") && wert("071") > wert("070") + 0.005) b.push({ art: "fehler", text: "KZ 071 ist größer als KZ 070." });
  return b;
}
function fonPruefeZm(d) {
  const b = [], heute = d.heute || new Date(), ende = new Date(d.bis + "T00:00:00");
  if (!fonFastnr(d.steuernummer)) b.push({ art: "fehler", text: "Ohne neunstellige Steuernummer geht keine Übermittlung." });
  if (ende >= new Date(heute.getFullYear(), heute.getMonth(), 1)) b.push({ art: "fehler", code: "zeitraum-laeuft", text: "Der Meldezeitraum ist noch nicht vorbei." });
  if (!d.zeilen.length) b.push({ art: "fehler", text: "Keine ZM-pflichtigen Umsätze in diesem Zeitraum." });
  d.zeilen.forEach(z => {
    if (!z.uid) b.push({ art: "fehler", text: z.kunde + " hat keine UID – ohne UID lässt sich der Umsatz nicht melden (und ist auch nicht steuerfrei)." });
    else if (!STEUER_CALC.uidValid(z.uid).ok) b.push({ art: "fehler", text: "Die UID „" + z.uid + "“ (" + z.kunde + ") ist ungültig: " + STEUER_CALC.uidValid(z.uid).why + "." });
    else if (z.uid.indexOf("AT") === 0) b.push({ art: "fehler", text: z.kunde + " hat eine österreichische UID – Inlandsumsätze gehören nicht in die ZM." });
    if (z.betrag < 0) b.push({ art: "hinweis", text: z.kunde + " steht mit einem negativen Betrag da. Berichtigungen: die ganze Meldung des Zeitraums neu schicken." });
  });
  return b;
}
function fonRcText(rc, msg) { return ({ 0: msg || "In Ordnung.", "-1": "Die Sitzung ist abgelaufen.", "-2": "FinanzOnline ist wegen Wartungsarbeiten nicht erreichbar.", "-3": "Bei FinanzOnline ist ein technischer Fehler aufgetreten." + (msg ? " (" + msg + ")" : ""), "-4": msg || "Teilnehmernummer, Webservice-Benutzer oder PIN stimmen nicht bzw. Fehler im Datenstrom.", "-5": "Keine Berechtigung, Inhalte dieser Art zu übermitteln (Webservice-Benutzer braucht das Recht für UVA/ZM)." })[String(rc)] || msg || "FinanzOnline meldet Code " + rc + "."; }
function fonFeld(xml, name) { const t = xml.match(new RegExp("<(?:[\\w.-]+:)?" + name + "\\b[^>]*>([\\s\\S]*?)</(?:[\\w.-]+:)?" + name + ">")); return t ? t[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim() : null; }
function fonSoap(ns, root, felder, cdata) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ns="' + ns + '">\n  <soapenv:Header/>\n  <soapenv:Body>\n    <ns:' + root + ">\n" +
    felder.map(f => "      <ns:" + f[0] + ">" + (cdata && f[0] === cdata ? "<![CDATA[" + f[1] + "]]>" : fonEsc(f[1])) + "</ns:" + f[0] + ">").join("\n") + "\n    </ns:" + root + ">\n  </soapenv:Body>\n</soapenv:Envelope>";
}
async function fonRuf(url, action, body) {
  let r; try { r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: '"' + action + '"' }, body, signal: AbortSignal.timeout(60000) }); }
  catch (e) { throw new Error(e && e.name === "TimeoutError" ? "FinanzOnline hat innerhalb einer Minute nicht geantwortet." : "FinanzOnline ist gerade nicht erreichbar."); }   // nie das Request-Objekt weitergeben (PIN)
  const text = await r.text();
  if (!r.ok && !/Envelope/.test(text)) throw new Error("FinanzOnline antwortet mit HTTP " + r.status + ".");
  const fault = fonFeld(text, "faultstring"); if (fault) throw new Error("FinanzOnline meldet: " + fault);
  return text;
}
function fonZugang() {
  if (!process.env.FON_HERSTELLERID) return { fehlt: "Die Herstellerkennung fehlt (Railway-Variable FON_HERSTELLERID = deine UID, z. B. ATU12345678)." };
  if (!process.env.FON_TID) return { fehlt: "Die Teilnehmer-Identifikation fehlt (Railway-Variable FON_TID)." };
  if (!process.env.FON_BENID) return { fehlt: "Der Webservice-Benutzer fehlt (Railway-Variable FON_BENID; in FinanzOnline unter Benutzerverwaltung als Webservice-Benutzer anlegen)." };
  return { tid: process.env.FON_TID.trim(), benid: process.env.FON_BENID.trim(), herstellerid: process.env.FON_HERSTELLERID.trim(), pinEnv: !!process.env.FON_PIN };
}
async function fonUebermitteln(z, pin, art, modus, daten) {
  const an = await fonRuf(FON.sessionUrl, "login", fonSoap(FON.nsSession, "loginRequest", [["tid", z.tid], ["benid", z.benid], ["pin", pin], ["herstellerid", z.herstellerid]]));
  const id = fonFeld(an, "id") || "", rc0 = Number(fonFeld(an, "rc") || -3);
  if (rc0 !== 0 || !id) return { rc: rc0 === 0 ? -3 : rc0, msg: fonRcText(rc0, fonFeld(an, "msg") || "") };
  try {
    const up = await fonRuf(FON.uploadUrl, "upload", fonSoap(FON.nsUpload, "fileuploadRequest", [["tid", z.tid], ["benid", z.benid], ["id", id], ["art", art], ["uebermittlung", modus], ["data", daten]], "data"));
    const rc = Number(fonFeld(up, "rc") || -3), msg = fonFeld(up, "msg") || "";
    return { rc, msg: rc === 0 ? (msg || "In Ordnung.") : fonRcText(rc, msg) };
  } finally {
    try { await fonRuf(FON.sessionUrl, "logout", fonSoap(FON.nsSession, "logoutRequest", [["tid", z.tid], ["benid", z.benid], ["id", id]])); } catch (e) {}
  }
}
// ── FinanzOnline lesen (Simon 07.11.2026): Verbindungstest und Databox (Bescheide, Buchungsmitteilungen, Ergänzungsersuchen) ──
// Databox-Webservice des BMF: getDatabox (Liste je Zeitraum, höchstens 31 Tage pro Abfrage) und getDataboxEntry (Dokument, Base64).
// Das PIN kommt aus FON_PIN oder aus der Anfrage – nie gespeichert, nie geloggt.
FON.databoxUrl = process.env.FON_DATABOX_URL || "https://finanzonline.bmf.gv.at/fon/ws/databox"; FON.nsDatabox = "https://finanzonline.bmf.gv.at/fon/ws/databox";
async function fonSitzung(pin, fn) {
  const z = fonZugang(); if (z.fehlt) throw new Error(z.fehlt);
  pin = String(pin || "").trim() || String(process.env.FON_PIN || "").trim(); if (!pin) throw new Error("PIN des Webservice-Benutzers fehlt (FON_PIN in Railway oder beim Abruf eingeben).");
  const an = await fonRuf(FON.sessionUrl, "login", fonSoap(FON.nsSession, "loginRequest", [["tid", z.tid], ["benid", z.benid], ["pin", pin], ["herstellerid", z.herstellerid]]));
  const id = fonFeld(an, "id") || "", rc0 = Number(fonFeld(an, "rc") || -3);
  if (rc0 !== 0 || !id) { const e = new Error(fonRcText(rc0, fonFeld(an, "msg") || "")); e.rc = rc0; throw e; }
  try { return await fn(z, id); }
  finally { try { await fonRuf(FON.sessionUrl, "logout", fonSoap(FON.nsSession, "logoutRequest", [["tid", z.tid], ["benid", z.benid], ["id", id]])); } catch (e) {} }
}
function fonDbEntries(xml) {
  const out = []; const re = /<(?:[\w.-]+:)?result\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?result>/g; let m;
  while ((m = re.exec(xml))) { const x = m[1], f = n => fonFeld(x, n) || "";
    out.push({ applkey: f("applkey"), stnr: f("stnr"), name: f("name"), anbringen: f("anbringen"), zrvon: f("zrvon"), zrbis: f("zrbis"), datbesch: f("datbesch"), erltyp: f("erltyp"), fileart: f("fileart"), ts: f("ts_zust"), filebez: f("filebez"), status: f("status") }); }
  return out.filter(e => e.applkey);
}
const FON_ERLTYP = { B: "Bescheid", M: "Mitteilung", I: "Information", P: "Protokoll", EU: "EU-Erledigung", GM: "Grundsteuermessbetrag", SS: "Selbstberechnung" };
async function fonDatabox(pin, tage) {
  // BMF-Spezifikation (Stand 29.10.2026): ohne Zeitraum alle ungelesenen; mit Zeitraum höchstens 31 Tage zurück, je Aufruf höchstens 7 Tage.
  // Die Liste im Cockpit sammelt deshalb über die Zeit (ältere Einträge bleiben gespeichert).
  return fonSitzung(pin, async (z, id) => {
    const got = [], seen = new Set(); let err = "";
    const ruf = async (von, bis) => {
      const f = [["tid", z.tid], ["benid", z.benid], ["id", id], ["erltyp", ""]]; if (von) f.push(["ts_zust_von", von], ["ts_zust_bis", bis]);
      const x = await fonRuf(FON.databoxUrl, "getDatabox", fonSoap(FON.nsDatabox, "getDataboxRequest", f));
      const rc = Number(fonFeld(x, "rc") || 0); if (rc !== 0) { err = ({ "-4": "Zeitraum unvollständig", "-5": "Zeitraum reicht weiter als 31 Tage zurück", "-6": "Zeitraum länger als 7 Tage" })[rc] || fonRcText(rc, fonFeld(x, "msg") || ""); return; }
      fonDbEntries(x).forEach(e => { if (!seen.has(e.applkey)) { seen.add(e.applkey); e.art = FON_ERLTYP[e.erltyp] || e.erltyp || "Dokument"; got.push(e); } });
    };
    await ruf();   // alle ungelesenen
    const iso = d => new Date(d.getTime() + 3600e3).toISOString().slice(0, 19);   // Wiener Zeit (Winter) reicht für die Grenzen
    const now = new Date(), start = new Date(now.getTime() - 30 * 864e5);
    for (let a = start; a < now; a = new Date(a.getTime() + 7 * 864e5)) { const b = new Date(Math.min(now.getTime(), a.getTime() + 7 * 864e5 - 1000)); await ruf(iso(a), iso(b)); }
    const o = readSteuer(); o.fon = o.fon || { archive: [] };
    const prev = (o.fon.databox && o.fon.databox.entries) || [], pk = new Set(prev.map(e => e.applkey));
    const merged = got.concat(prev.filter(e => !seen.has(e.applkey))).sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, 500);
    o.fon.databox = { at: new Date().toISOString(), tage: 31, entries: merged, error: err || undefined, neu: got.filter(e => !pk.has(e.applkey)).length }; writeSteuer(o);
    return o.fon.databox;
  });
}
// FinanzOnline-XML (Protokolle) als einfache, lesbare Seite: TEXT groß, übrige Felder als Tabelle
const FON_XML_LABEL = { ART_IDENTIFIKATIONSBEGRIFF: "Art", IDENTIFIKATIONSBEGRIFF: "Steuernummer", PAKET_NR: "Paket-Nr.", DATUM_ERSTELLUNG: "Datum", UHRZEIT_ERSTELLUNG: "Uhrzeit", ANZAHL_ERKLAERUNGEN: "Anzahl Erklärungen", TEXT: "Ergebnis" };
function fonXmlHtml(xml, key) {
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const un = t => String(t).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim();
  const rows = [], texte = []; const re = /<([A-Za-z_][\w.-]*)>([^<]*)<\/\1>/g; let m;
  while ((m = re.exec(xml))) { const v = un(m[2]); if (!v) continue; if (/^(TEXT|MELDUNG|FEHLER|HINWEIS)/i.test(m[1])) texte.push(v); else rows.push([FON_XML_LABEL[m[1]] || m[1].replace(/_/g, " ").toLowerCase().replace(/^./, c => c.toUpperCase()), v]); }
  const test = texte.some(t => /TEST-/i.test(t)), fehler = texte.some(t => /fehler|nicht übernommen|abgewiesen/i.test(t));
  return '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FinanzOnline-Protokoll</title>' +
    '<style>body{font:15px/1.5 -apple-system,system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;color:#1d1d1f}h1{font-size:20px}.t{padding:14px 16px;border-radius:12px;background:' + (fehler ? "#fdecec" : test ? "#fff6e0" : "#e9f7ee") + ';margin:16px 0}table{border-collapse:collapse;width:100%}td{padding:6px 8px;border-bottom:1px solid #eee;vertical-align:top}td:first-child{color:#6e6e73;width:40%}details{margin-top:20px;color:#6e6e73}pre{white-space:pre-wrap;word-break:break-all;font-size:12px}</style>' +
    '<h1>FinanzOnline-Protokoll</h1>' + (texte.length ? texte.map(t => '<div class="t">' + esc(t) + '</div>').join("") : "") +
    (test ? '<p><b>Hinweis:</b> Das ist das Protokoll der <b>Test-Übermittlung</b> (Probelauf vor dem Abgeben). Sie gilt nicht als eingereicht. Das Protokoll zur echten Abgabe kommt separat in die Databox.</p>' : "") +
    '<table>' + rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>').join("") + '</table>' +
    '<details><summary>Original (XML)</summary><pre>' + esc(xml) + '</pre></details></html>';
}
async function fonDataboxEntry(pin, applkey) {
  if (!/^[\w.:-]{1,80}$/.test(String(applkey || ""))) throw new Error("Ungültiger Eintrag");
  return fonSitzung(pin, async (z, id) => {
    const x = await fonRuf(FON.databoxUrl, "getDataboxEntry", fonSoap(FON.nsDatabox, "getDataboxEntryRequest", [["tid", z.tid], ["benid", z.benid], ["id", id], ["applkey", applkey]]));
    const rc = Number(fonFeld(x, "rc") || 0); if (rc !== 0) throw new Error(fonRcText(rc, fonFeld(x, "msg") || ""));
    const b64 = (fonFeld(x, "result") || "").replace(/\s+/g, ""); if (!b64) throw new Error("Dokument ist leer");
    return Buffer.from(b64, "base64");
  });
}
// Databox täglich automatisch (nur mit FON_PIN): neue Bescheide/Mitteilungen erscheinen im Cockpit
setTimeout(function fonDbTick() { if (process.env.FON_PIN && !fonZugang().fehlt) { jobDone("fonDatabox"); fonDatabox("", 31).catch(e => console.error("FinanzOnline Databox:", e.message)); } setTimeout(fonDbTick, 24 * 3600e3).unref(); }, jobDelay("fonDatabox", 24 * 3600e3, 5 * 60e3)).unref();   // letzter Lauf gemerkt (Simon 16.11.2026)
// Entwurf aus den aktuellen sevDesk-Daten (serverseitig berechnet)
const FON_JAHR_SCHEMA = { 2025: true };   // veröffentlichte BMF-Schemata „Jahreserklärungen“, gegen die der Builder geprüft ist
async function fonEntwurf(art, key, paket, fresh) {
  if (art === "U1") {
    const year = String(key || "").slice(0, 4); if (!/^\d{4}$/.test(year)) throw new Error("Unbekanntes Jahr.");
    const o = readSteuer(), raw = await steuerRaw(!!fresh), nr = fonFastnr(o.settings.steuernummer);
    const u = STEUER_CALC.computeU1(raw, o, year), d = { year, u1: u.kz, settings: o.settings, schema: !!FON_JAHR_SCHEMA[year], review: u.r.review.length, diffSum: u.diffSum };
    return { art, p: { key: year, label: "U1 " + year }, kennzahlen: { u1: u.kz, voraus: u.voraus, rest: u.rest }, zahllast: u.zahllast, befunde: fonPruefeU1(d), xml: nr ? fonU1Xml(nr, paket, d) : "" };
  }
  if (art === "JAHR_ERKL") {
    const year = String(key || "").slice(0, 4); if (!/^\d{4}$/.test(year)) throw new Error("Unbekanntes Jahr.");
    const o = readSteuer(), raw = await steuerRaw(!!fresh), nr = fonFastnr(o.settings.steuernummer);
    const j = STEUER_CALC.computeJab(raw, o, year), u1 = STEUER_CALC.uvaKzMap(j.u1);
    const ohneU1 = !!(o.u1[year] && o.u1[year].doneAt && o.u1[year].fon);   // U1 schon separat eingereicht → nur E1/E1a
    const d = { year, jab: j, u1, settings: o.settings, schema: !!FON_JAHR_SCHEMA[year], ohneU1 };
    const befunde = fonPruefeJahr(d); if (ohneU1) befunde.push({ art: "hinweis", text: "Die U1 " + year + " wurde bereits separat eingereicht – dieser Datenstrom enthält nur E1 und E1a." });
    if (j.u1.review.length) befunde.push({ art: "fehler", text: j.u1.review.length + " Beleg(e) des Jahres sind nicht eingeordnet (U1)." });
    return { art, p: { key: year, label: "Jahreserklärung " + year }, kennzahlen: { gewinn: j.steuerGewinn, u1: u1 }, zahllast: j.u1.zahllast, befunde, xml: nr ? fonJahrXml(nr, paket, d) : "" };
  }
  const p = steuerPeriod(key); if (!p) throw new Error("Unbekannter Zeitraum.");
  const o = readSteuer(), raw = await steuerRaw(!!fresh), nr = fonFastnr(o.settings.steuernummer);
  const r = STEUER_CALC.computeUva(raw, o, p), von = p.from.slice(0, 7), bis = p.to.slice(0, 7), info = "FS Cockpit " + p.label;
  if (art === "U30") {
    const kennzahlen = STEUER_CALC.uvaKzMap(r);
    const befunde = fonPruefeU30({ steuernummer: o.settings.steuernummer, bis: p.to, kennzahlen, vst: o.settings.vst });
    if (r.review.length) befunde.push({ art: "fehler", text: r.review.length + " Beleg(e) sind nicht eingeordnet und fehlen in den Kennzahlen. Bitte zuerst in der UVA einordnen." });
    return { art, p, kennzahlen, zahllast: r.zahllast, docIds: STEUER_CALC.uvaDocIds(r), befunde, xml: nr ? fonU30Xml(nr, paket, { von, bis, kundeninfo: info, kennzahlen, vst: o.settings.vst }) : "" };
  }
  const rows = STEUER_CALC.zmRows(r);
  const zeilen = rows.filter(x => x.uid && Math.round(x.net) !== 0).map(x => ({ uid: x.uid, betrag: x.net, sonstigeLeistung: x.kind === "S", dreieck: !!x.dreieck }));
  const befunde = fonPruefeZm({ steuernummer: o.settings.steuernummer, bis: p.to, zeilen: rows.map(x => ({ uid: x.uid, kunde: x.kunde, betrag: x.net })) });
  return { art, p, kennzahlen: { zeilen: zeilen.length, summe: Math.round(rows.reduce((a, x) => a + x.net, 0) * 100) / 100 }, befunde, xml: nr ? fonZmXml(nr, paket, { von, bis, kundeninfo: info, zeilen }) : "" };
}
async function fonSenden(pl, modus) {
  const art = pl.art === "U13" ? "U13" : pl.art === "JAHR_ERKL" ? "JAHR_ERKL" : pl.art === "U1" ? "U1" : "U30", key = String(pl.key || "");
  if (modus === "P" && String(pl.bestaetigung || "").trim().toLowerCase() !== "abgeben") throw new Error("Zum verbindlichen Abgeben bitte „abgeben“ eintippen.");
  const z = fonZugang(); if (z.fehlt) throw new Error(z.fehlt);
  const pin = String(pl.pin || "").trim() || String(process.env.FON_PIN || "").trim(); if (!pin) throw new Error("Ohne das PIN des Webservice-Benutzers geht keine Übermittlung.");
  // Entwurf aus frischen sevDesk-Daten, gegen die Anzeige im Browser abgleichen, erst dann Paketnummer ziehen
  const e = await fonEntwurf(art, key, 999999999, true);
  if (e.befunde.some(b => b.art === "fehler")) throw new Error("So nimmt FinanzOnline das Paket nicht an: " + e.befunde.filter(b => b.art === "fehler").map(b => b.text).join(" "));
  if (art === "U30" && pl.expectZahllast != null && Math.abs(Number(pl.expectZahllast) - e.zahllast) > 0.005) throw new Error("Die Daten in der Buchhaltung haben sich geändert (Zahllast jetzt " + e.zahllast.toFixed(2) + " statt " + Number(pl.expectZahllast).toFixed(2) + "). Bitte neu laden und erneut prüfen.");
  const o0 = readSteuer(); const paket = o0.fon.nextPaket || 1; o0.fon.nextPaket = paket >= 999999998 ? 1 : paket + 1; writeSteuer(o0);
  e.xml = e.xml.replace("<PAKET_NR>999999999</PAKET_NR>", "<PAKET_NR>" + paket + "</PAKET_NR>");
  let rc = -3, msg = "";
  try { const a = await fonUebermitteln(z, pin, art === "U1" ? "JAHR_ERKL" : art, modus, e.xml); rc = a.rc; msg = a.msg; } catch (err) { msg = String(err && err.message || "Unbekannter Fehler bei der Übermittlung."); }
  const status = rc === 0 ? (modus === "P" ? "eingereicht" : "geprüft") : (rc === -2 || rc === -3 ? "fehler" : "abgewiesen");
  const o = readSteuer();
  o.fon.archive.unshift({ at: new Date().toISOString(), art, key, label: e.p.label, modus, paket, rc, msg: String(msg).slice(0, 2000), status, kennzahlen: e.kennzahlen, zahllast: e.zahllast, xml: e.xml });
  o.fon.archive = o.fon.archive.slice(0, 120);
  if (rc === 0 && modus === "P" && art === "JAHR_ERKL") o.jab[key] = Object.assign({}, o.jab[key] || {}, { doneAt: new Date().toISOString(), summary: { gewinn: e.kennzahlen.gewinn, u1Zahllast: e.zahllast }, fon: { paket, at: new Date().toISOString() } });
  if (rc === 0 && modus === "P" && art === "U1") o.u1[key] = Object.assign({}, o.u1[key] || {}, { doneAt: new Date().toISOString(), summary: { zahllast: e.zahllast, voraus: e.kennzahlen.voraus, rest: e.kennzahlen.rest, kz: e.kennzahlen.u1 }, fon: { paket, at: new Date().toISOString() } });
  if (rc === 0 && modus === "P" && art === "U30") o.uva[key] = Object.assign({}, o.uva[key] || {}, { doneAt: new Date().toISOString(), summary: { zahllast: e.zahllast, kz: e.kennzahlen, docIds: e.docIds || [] }, fon: { paket, at: new Date().toISOString() } });
  writeSteuer(o);
  // UVA verbindlich abgegeben → Quartal automatisch festschreiben (UVA-Abschluss in einem Schritt)
  let locked = null; if (rc === 0 && modus === "P" && art === "U30" && FIN_STATE.local) { try { locked = (await uvaClose({ key, summary: { zahllast: e.zahllast } })).locked; } catch (err) { console.error("UVA-Abschluss:", err.message); } }
  return { ok: rc === 0, rc, msg, status, paket, locked, steuer: steuerPublic(readSteuer()) };
}

// ── VIES-UID-Abfrage (öffentliche REST-API der EU-Kommission), Cache in steuer.json ──
const VIES_URL = process.env.VIES_URL || "https://ec.europa.eu/taxation_customs/vies/rest-api/ms";
async function viesCheck(uidRaw) {
  const v = STEUER_CALC.uidValid(uidRaw); if (!v.ok) return { uid: v.uid || uidRaw, valid: false, format: false, why: v.why };
  const o = readSteuer(); o.vies = o.vies || {}; const hit = o.vies[v.uid];
  if (hit && Date.now() - Date.parse(hit.at) < 7 * 864e5) return Object.assign({ cached: true }, hit);
  const cc = v.uid.slice(0, 2) === "GR" ? "EL" : v.uid.slice(0, 2), nr = v.uid.slice(2);
  let j = null; try { const r = await fetch(VIES_URL + "/" + cc + "/vat/" + encodeURIComponent(nr), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) }); j = await r.json(); } catch (e) { throw new Error("VIES ist gerade nicht erreichbar."); }
  const res = { uid: v.uid, valid: !!(j && (j.isValid || j.valid)), format: true, name: String((j && j.name) || "").slice(0, 120), address: String((j && j.address) || "").replace(/\s+/g, " ").slice(0, 200), at: new Date().toISOString(), why: j && j.userError && j.userError !== "VALID" ? String(j.userError) : "" };
  const o2 = readSteuer(); o2.vies = o2.vies || {}; o2.vies[v.uid] = res; const ks = Object.keys(o2.vies); if (ks.length > 500) delete o2.vies[ks[0]]; writeSteuer(o2);
  return res;
}

// ── sevDesk-Abgleich: Schreibzugriffe nur auf ausdrücklichen Klick mit Bestätigung, nie für festgeschriebene Belege ──
const SEV_RULES_EXPENSE = ["8", "9", "10", "12", "13", "14"];
async function sevFixTaxRule(pl) {
  if (pl.confirm !== true) throw new Error("bestaetigung_fehlt");
  const id = String(pl.id || "").replace(/\D/g, ""), rule = String(pl.taxRule || "");
  const known = (STEUER_CACHE.data && STEUER_CACHE.data.taxRules || []).filter(r => /EXPENSE/i.test(r.side || "")).map(r => String(r.id));
  if (!id || (known.length ? known : SEV_RULES_EXPENSE).indexOf(rule) < 0) throw new Error("ungueltig");
  const j = await sev("GET", "/Voucher/" + id); const v = j && j.objects && (Array.isArray(j.objects) ? j.objects[0] : j.objects);
  if (!v) throw new Error("Beleg nicht gefunden.");
  if (v.enshrined) throw new Error("Der Beleg ist festgeschrieben und kann nicht geändert werden.");
  if (v.creditDebit !== "C") throw new Error("Nur Ausgabenbelege.");
  if (!(v.taxRule && v.taxRule.id) && !FIN_STATE.local) throw new Error("Dieses sevDesk-Konto verwendet noch keine Steuerregeln (Update 2.0).");   // eigene Buchhaltung: Regel nachtragen geht immer
  await sev("PUT", "/Voucher/" + id, { body: { taxRule: { id: rule, objectName: "TaxRule" } } });
  STEUER_CACHE.at = 0;
  return { id, taxRule: rule };
}
async function sevTagUva(pl) {
  if (pl.confirm !== true) throw new Error("bestaetigung_fehlt");
  const p = steuerPeriod(pl.key); if (!p) throw new Error("Unbekannter Zeitraum.");
  const o = readSteuer(), raw = await steuerRaw(false), r = STEUER_CALC.computeUva(raw, o, p);
  const name = "UVA-" + p.year + "-" + p.key.slice(5), seen = new Set(), objs = [];
  Object.keys(r.docs).forEach(kz => r.docs[kz].forEach(x => { const d = x.doc; if (!d || /^manual/.test(d.id)) return; const on = x.kind === "in" || x.kind === "vin" ? "Voucher" : (/^cn/.test(d.id) ? "CreditNote" : "Invoice"); const sid = d.sevId || d.id; if (seen.has(on + sid)) return; seen.add(on + sid); objs.push({ id: sid, objectName: on }); }));
  r.zm.forEach(z => { const sid = z.doc.sevId || z.doc.id; const on = /^cn/.test(z.doc.id) ? "CreditNote" : "Invoice"; if (!seen.has(on + sid)) { seen.add(on + sid); objs.push({ id: sid, objectName: on }); } });
  let ok = 0, fail = 0;
  for (const ob of objs.slice(0, 300)) { try { await sev("POST", "/Tag/Factory/create", { body: { name, object: { id: Number(ob.id), objectName: ob.objectName } } }); ok++; } catch (e) { fail++; } }
  const o2 = readSteuer(); o2.uva[p.key] = Object.assign({}, o2.uva[p.key] || {}, { tagged: { name, at: new Date().toISOString(), ok, fail } }); writeSteuer(o2);
  return { name, tagged: ok, fail, total: objs.length, steuer: steuerPublic(o2) };
}
// USt-Vorauszahlung als Beleg anlegen und mit der Bankbuchung verknüpfen (gleicher Weg wie Belege aus Mails: saveVoucher + bookAmount)
async function sevUstPayment(pl) {
  if (pl.confirm !== true) throw new Error("bestaetigung_fehlt");
  const p = steuerPeriod(pl.key); if (!p) throw new Error("Unbekannter Zeitraum.");
  const raw = await steuerRaw(false); const t = (raw.transactions || []).find(x => x.id === String(pl.transactionId || ""));
  if (!t) throw new Error("Bankbuchung nicht gefunden.");
  const amount = Math.round(Math.abs(t.amount) * 100) / 100; if (!(amount > 0)) throw new Error("kein_betrag");
  // Eigene Abfrage: sevMeta blendet Steuer-Kategorien (VAT/VATPAY) bewusst aus
  let at = String(pl.accountingTypeId || "").replace(/\D/g, "");
  if (!at) { const all = await sev("GET", "/AccountingType", { query: { limit: 1000 } }).catch(() => ({ objects: [] }));
    const hit = ((all && all.objects) || []).filter(a => String(a.active) !== "0").find(a => /umsatzsteuer.*voraus|ust.*voraus|voraus.*umsatzsteuer|zahllast|umsatzsteuer.*finanzamt/i.test(a.name || "")); at = hit ? String(hit.id) : ""; }
  if (!at) throw new Error("In der Buchhaltung wurde keine Buchungskategorie für die USt-Vorauszahlung gefunden. Bitte den Beleg einmal manuell anlegen.");
  const body = {
    voucher: { objectName: "Voucher", mapAll: true, voucherDate: sevDateDE(t.date), supplierName: "Finanzamt Österreich", description: "USt-Vorauszahlung " + p.label, status: 100, taxType: "default", creditDebit: "C", voucherType: "VOU", currency: "EUR" },
    voucherPosSave: [{ objectName: "VoucherPos", mapAll: true, accountingType: { id: at, objectName: "AccountingType" }, taxRate: 0, net: false, sumGross: amount, sumNet: amount, comment: "USt-Vorauszahlung " + p.label }],
    voucherPosDelete: null,
  };
  const j = await sev("POST", "/Voucher/Factory/saveVoucher", { body, timeout: 40000 });
  const v = j && j.objects && (j.objects.voucher || j.objects) || {}; const vid = String(v.id || ""); if (!vid) throw new Error("Beleg konnte nicht angelegt werden.");
  let booked = false, bookErr = "";
  try { await sev("PUT", "/Voucher/" + vid + "/bookAmount", { body: { amount, date: Math.floor(Date.parse(t.date + "T12:00:00Z") / 1000), type: "N", createFeed: true, checkAccount: { id: t.accountId, objectName: "CheckAccount" }, checkAccountTransaction: { id: t.id, objectName: "CheckAccountTransaction" } } }); booked = true; }
  catch (e) { bookErr = String(e.message || e).slice(0, 200); }
  STEUER_CACHE.at = 0; SEV_CACHE.at = 0;
  const o = readSteuer(); o.uva[p.key] = Object.assign({}, o.uva[p.key] || {}, { paid: { voucherId: vid, transactionId: t.id, amount, date: t.date, booked } }); writeSteuer(o);
  return { voucherId: vid, booked, bookErr, steuer: steuerPublic(o) };
}
// UVA-Abschluss in einem Schritt: Abgabe vermerken (Datum + Zahllast/Gutschrift), Zeitraum in allen Dokumentarten festschreiben
async function uvaClose(pl) {
  const p = steuerPeriod(pl.key); if (!p) throw new Error("Unbekannter Zeitraum.");
  if (!FIN_STATE.local) throw new Error("Festschreiben gibt es nur mit der eigenen Buchhaltung.");
  if (p.to >= viennaToday()) throw new Error("Der Zeitraum läuft noch.");
  await FIN_LOCAL.load();
  const r = await FIN_LOCAL.request("POST", "/Fin/enshrinePeriod", { body: { from: p.from, to: p.to } });
  const o = readSteuer(), now = new Date().toISOString(), e = o.uva[p.key] = Object.assign({}, o.uva[p.key] || {});
  const sum = pl.summary && typeof pl.summary === "object" ? steuerSummary(pl.summary) : null;
  if (!e.doneAt) { e.doneAt = now; if (sum) e.summary = sum; }
  if (!e.summary && sum) e.summary = sum;
  const zl = e.summary && isFinite(+e.summary.zahllast) ? Math.round(+e.summary.zahllast * 100) / 100 : null;
  e.filed = e.filed || { at: e.doneAt, zahllast: zl };
  e.locked = { at: now, counts: r.objects || {} };
  writeSteuer(o); STEUER_CACHE.at = 0; SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
  return { locked: e.locked, steuer: steuerPublic(o) };
}
function uvaDue(key) { const p = steuerPeriod(key); if (!p) return null; const m = +p.to.slice(5, 7) + 2, y = p.year + (m > 12 ? 1 : 0); return y + "-" + String((m - 1) % 12 + 1).padStart(2, "0") + "-15"; }
// Täglich: Zahlung ans Finanzamt (Betrag = Zahllast ± 1 €, nach Zeitraumende, Umsatz noch offen) → Vorschlag „als USt-Vorauszahlung buchen“
// (bestätigt → sevUstPayment, wie früher automatisch)
async function uvaAutoPay() {
  const o = readSteuer(), keys = Object.keys(o.uva).filter(k => { const e = o.uva[k]; return e && e.doneAt && !e.paid && e.summary && +e.summary.zahllast > 0.005; });
  if (!keys.length) return 0;
  const raw = await steuerRaw(true); let n = 0; const used = new Set();
  for (const k of keys.sort()) {
    const p = steuerPeriod(k), zl = +o.uva[k].summary.zahllast, due = uvaDue(k); if (!p) continue;
    const t = (raw.transactions || []).filter(x => x.status === 100 && !used.has(x.id) && x.date > p.to && x.date <= addDaysIso(due, 90) && Math.abs(Math.abs(x.amount) - zl) <= 1)
      .sort((a, b) => Math.abs(Math.abs(a.amount) - zl) - Math.abs(Math.abs(b.amount) - zl))[0];
    if (!t) continue; used.add(t.id);
    try { if (await FIN_PROP.add({ kind: "uva-payment", key: "uva:" + k + ":" + t.id, txId: String(t.id), amount: t.amount, date: t.date, title: "USt-Zahlung " + k + " (Zahllast " + zl.toFixed(2).replace(".", ",") + " €) als USt-Vorauszahlung buchen", detail: (t.name || "") + " · " + String(t.purpose || "").slice(0, 120), source: "UVA-Abgleich", payload: { key: k, transactionId: String(t.id) } })) { n++; console.log("UVA", k, "Zahlung erkannt (Vorschlag):", t.amount, t.date); } } catch (e) { console.error("UVA-Zahlung", k + ":", e.message); }
  }
  return n;
}
function addDaysIso(d, n) { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
async function handleAdmin(req, res, u, p) {
  if (p === "/admin/login" && req.method === "GET") {
    if (adminAuthed(req)) return send(res, 302, "", "text/plain", { Location: "/admin" });
    return send(res, 200, adminLoginPage(""), TYPES[".html"], { "X-Robots-Tag": "noindex" });
  }
  if (p === "/admin/login" && req.method === "POST") {
    // Schutz gegen Passwort-Raten: pro IP max. 8 Fehlversuche in 15 Min. (danach gesperrt, Passwort wird gar nicht erst geprüft),
    // jeder Fehlversuch antwortet verzögert; viele Fehlversuche insgesamt → Push-Warnung (höchstens 1× pro Stunde). Kein globales Aussperren.
    const ip0 = clientIp(req), ip = /:/.test(ip0) ? ip0.split(":").slice(0, 4).join(":") + "::/64" : ip0;   // IPv6: ganzes /64-Netz zählt als ein Absender
    // viele Fehlversuche insgesamt (verteilter Angriff): wer in der letzten Stunde schon falsch lag, wird gesperrt – neue Absender (du) kommen weiter rein
    if (LOGIN_ALL.count("all", 3600000) >= 60 && LOGIN_FAILS.count(ip, 3600000) >= 1) return send(res, 429, adminLoginPage("Zu viele Fehlversuche. Bitte später erneut versuchen."), TYPES[".html"], { "Retry-After": "3600" });
    if (LOGIN_FAILS.count(ip, 900000) >= 8) return send(res, 429, adminLoginPage("Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen."), TYPES[".html"], { "Retry-After": "900" });
    let body = "";
    req.on("data", c => { body += c; if (body.length > 4096) req.destroy(); });
    req.on("end", () => {
      const pw = new URLSearchParams(body).get("password") || "";
      const ok = ADMIN_PW && pw.length === ADMIN_PW.length && crypto.timingSafeEqual(Buffer.from(pw), Buffer.from(ADMIN_PW));
      if (ok) {
        LOGIN_FAILS.reset(ip);
        if (PASSKEY.enabled()) return send(res, 302, "", "text/plain", { "Set-Cookie": preCookie(), Location: "/admin/login/passkey" });   // zweiter Faktor
        return send(res, 302, "", "text/plain", { "Set-Cookie": sessionCookie(), Location: "/admin" });
      }
      loginFailed(ip);
      setTimeout(() => send(res, 401, adminLoginPage("Falsches Passwort."), TYPES[".html"]), LOGIN_DELAY);
    });
    return;
  }
 if (p === "/admin/login/passkey" && req.method === "GET") { if (!preOk(req)) return send(res, 302, "", "text/plain", { Location: "/admin/login" }); return send(res, 200, adminPasskeyPage(), TYPES[".html"], { "Cache-Control": "no-store" }); }
  if (p === "/admin/login/passkey/options" && req.method === "POST") { if (!preOk(req) || !sameSiteReq(req)) return send(res, 401, JSON.stringify({ ok: false, error: "Bitte neu anmelden" }), TYPES[".json"]); return send(res, 200, JSON.stringify({ ok: true, options: PASSKEY.loginOptions(req) }), TYPES[".json"], { "Cache-Control": "no-store" }); }
  if (p === "/admin/login/passkey/verify" && req.method === "POST") {
    const ip0 = clientIp(req), ip = /:/.test(ip0) ? ip0.split(":").slice(0, 4).join(":") + "::/64" : ip0;
    if (!preOk(req) || !sameSiteReq(req)) return send(res, 401, JSON.stringify({ ok: false, error: "Bitte neu anmelden" }), TYPES[".json"]);
    if (LOGIN_FAILS.count(ip, 900000) >= 8) return send(res, 429, JSON.stringify({ ok: false, error: "Zu viele Fehlversuche" }), TYPES[".json"]);
    let body = ""; req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
    req.on("end", () => { try { PASSKEY.verifyLogin(req, JSON.parse(body || "{}")); LOGIN_FAILS.reset(ip);
        return send(res, 200, JSON.stringify({ ok: true }), TYPES[".json"], { "Set-Cookie": [sessionCookie(), "fspre=; HttpOnly; Path=/admin/login; Max-Age=0; SameSite=Strict; Secure"] }); }
      catch (e) { loginFailed(ip); console.log("Passkey-Anmeldung fehlgeschlagen:", e.message); setTimeout(() => send(res, 401, JSON.stringify({ ok: false, error: String(e.message || "Fehler") }), TYPES[".json"]), LOGIN_DELAY); } });
    return;
  }
  // Passkeys verwalten (angemeldet, nur von der eigenen Seite)
  if (p.indexOf("/admin/api/passkeys") === 0 && adminAuthed(req) && sameSiteReq(req)) {
    const J = (c, o) => send(res, c, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    if (p === "/admin/api/passkeys" && req.method === "GET") return J(200, { ok: true, list: PASSKEY.list(), active: PASSKEY.enabled(), off: !!process.env.ADMIN_PASSKEY_OFF });
    if (req.method === "POST") { let body = ""; req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
      req.on("end", () => { try { const b = JSON.parse(body || "{}");
          if (p === "/admin/api/passkeys/options") return J(200, { ok: true, options: PASSKEY.registerOptions(req) });
          if (p === "/admin/api/passkeys/register") { const r = PASSKEY.register(req, b); console.log("Passkey hinzugefügt"); return J(200, { ok: true, id: r.id, list: PASSKEY.list() }); }
          if (p === "/admin/api/passkeys/delete" && b.confirm === true) { PASSKEY.remove(String(b.id || "")); console.log("Passkey entfernt"); return J(200, { ok: true, list: PASSKEY.list() }); }
          return J(404, { ok: false, error: "unbekannt" }); } catch (e) { return J(400, { ok: false, error: String(e.message || e).slice(0, 200) }); } });
      return; }
  }
  if (p === "/admin/api/session/revoke-all" && req.method === "POST" && adminAuthed(req) && sameSiteReq(req)) {
    sessBump(); console.log("Cockpit: alle Sitzungen abgemeldet (Generation " + SESS_GEN + ")");
    return send(res, 200, JSON.stringify({ ok: true }), TYPES[".json"], { "Set-Cookie": sessionCookie(), "Cache-Control": "no-store" });   // dieses Gerät bleibt angemeldet
  }
  if (p === "/admin/logout") {
    return send(res, 302, "", "text/plain", { "Set-Cookie": "fsadmin=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax; Secure", Location: "/admin/login" });
  }
  // Rückkehr einer Instagram-Anmeldung für eine Kundenseite (ig-partner.js) – ohne Cockpit-Sitzung, geschützt durch signierten state
  if (p === "/admin/api/mkt/oauth/callback" && req.method === "GET" && IGP.isCallback(u)) return guard(res, IGP.callback(res, u));
  const sAge = sessionAge(parseCookies(req)["fsadmin"] || "");
  if (sAge < 0) return send(res, 302, "", "text/plain", { Location: "/admin/login" });
  if (sAge > 86400000) res.setHeader("Set-Cookie", sessionCookie());   // Sitzung bei Nutzung erneuern (30 Tage ab letzter Nutzung)
  // Schutz gegen Fremdseiten-Anfragen (CSRF): ändernde Cockpit-Anfragen nur von der eigenen Seite
  if (req.method !== "GET" && req.method !== "HEAD" && !sameSiteReq(req)) return send(res, 403, JSON.stringify({ error: "Anfrage von fremder Seite abgelehnt" }), TYPES[".json"]);
  // KI-Funktionen (Claude) – eigenes Modul ki.js
  if (p.indexOf("/admin/api/ki/") === 0) return guard(res, KI.handle(req, res, u, p));
  // Druckaufträge (Druckshop) – Cockpit-Seite admin-cockpit/zprint.js
  if (p.indexOf("/admin/api/print/") === 0) return guard(res, PRINT.handleAdmin(req, res, u, p));
  // Website-Chat – Cockpit-Seite admin-cockpit/zchat.js, Logik in chat.js
  if (p.indexOf("/admin/api/chat/") === 0) return guard(res, CHAT.handleAdmin(req, res, u, p));
  // Reklamationen – Cockpit-Seite admin-cockpit/zclaims.js, Logik in claims.js
  if (p === "/admin/api/claims") return guard(res, CLAIMS.handle(req, res, u));
  // VIW Cloud (Nextcloud über WebDAV) – Cockpit-Seite admin-cockpit/zviw.js, Logik in viw-cloud.js
  if (p.indexOf("/admin/api/viw/") === 0) return guard(res, VIW.handleAdmin(req, res, u, p));
  // Marketing (Marken, Gewinnspiel-Auslosung mit Video) – Cockpit-Seite admin-cockpit/zmarketing.js, Logik in marketing.js / mkt-render.js
  if (p.indexOf("/admin/api/mkt/") === 0) return guard(res, MKT.handleAdmin(req, res, u, p));
  // SEO – Cockpit-Seite admin-cockpit/zseo.js, Logik in seo.js
  if (p.indexOf("/admin/api/seo/") === 0) return guard(res, SEO.handleAdmin(req, res, u, p));
  // WhatsApp nur lesen (Cloud API, Coexistence) – Cockpit „Chat“ → WhatsApp (admin-cockpit/zwa.js), Logik in whatsapp.js; /admin/wa/connect = Verbinden-Seite (Embedded Signup, eigene CSP)
  if (p.indexOf("/admin/api/wa/") === 0 || p === "/admin/wa/connect") return guard(res, WA.handleAdmin(req, res, u, p));
  // Verbindungen: Liste aus dem Zwischenspeicher (schnell) und „Jetzt prüfen“ – Cockpit-Seite admin-cockpit/zconn.js, Logik in connections.js
  if (p === "/admin/api/connections" || p === "/admin/api/connections/check") { ADMIN_SEEN = Date.now(); return guard(res, CONN.handle(req, res, u, p)); }

  if (p === "/admin/sw.js") { let js = ""; try { js = fs.readFileSync(path.join(ROOT, "admin-sw.js"), "utf8"); } catch (e) {} return send(res, 200, js, "text/javascript; charset=utf-8", { "Cache-Control": "no-cache", "Service-Worker-Allowed": "/admin/" }); }
  if (p === "/admin/api/push") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!process.env.DATABASE_URL) return J(200, { ok: false, error: "Datenbank fehlt" });
      if (req.method === "GET") return J(200, Object.assign({ ok: true, publicKey: await PUSH.publicKey() }, await PUSH.status(u.searchParams.get("endpoint") || "")));
      const pl = await sevBody(req, 8000), T = ["mail", "lead", "fin", "chat", "mkt", "wa"], topics = Array.isArray(pl.topics) ? pl.topics.filter(t => T.indexOf(t) > -1) : null;
      if (pl.op === "subscribe") return J(200, await PUSH.subscribe(pl.subscription, pl.device, topics));
      if (pl.op === "unsubscribe") return J(200, await PUSH.unsubscribe(String(pl.endpoint || "")));
      if (pl.op === "topics") return J(200, await PUSH.setTopics(String(pl.endpoint || ""), topics || []));
      if (pl.op === "test") { const n = await PUSH.send(pl.topic && T.indexOf(pl.topic) > -1 ? pl.topic : "mail", { title: "FS Cockpit", body: "Benachrichtigungen funktionieren ✓", url: "/admin", tag: "test" }); return J(200, { ok: true, sent: n }); }
      return J(400, { ok: false, error: "unbekannte Aktion" });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  if (p === "/admin" || p === "/admin/") {
    return sendGz(req, res, 200, cockpitHtml(), TYPES[".html"], { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  }
  // Frühere Adresse des klassischen Dashboards -> Cockpit
  if (p === "/admin/alt" || p === "/admin/alt/") return send(res, 301, "", "text/plain", { Location: "/admin" });

  // Nur das Postfach (schnell, ohne Plattform-/Kalenderabrufe). ?etag=… → {same:true}, wenn sich nichts geändert hat.
  // Suche direkt im Postfach (alle Ordner, auch ältere Mails, Volltext) – über den Postfach-Dienst
  if (p === "/admin/api/mail-search" && req.method === "GET") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    const q = String(u.searchParams.get("q") || "").slice(0, 200), acc = String(u.searchParams.get("account") || "all").slice(0, 40);
    try {
      const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/search") + "?q=" + encodeURIComponent(q) + "&account=" + encodeURIComponent(acc), { headers: { "x-api-token": MAIL.token }, signal: AbortSignal.timeout(30000) });
      const j = await r.json().catch(() => ({ error: "HTTP " + r.status }));
      return sendGz(req, res, r.ok ? 200 : (r.status === 400 ? 400 : 502), JSON.stringify(r.ok ? Object.assign({ ok: true }, j) : { ok: false, error: j.error || "Suche fehlgeschlagen" }), TYPES[".json"], { "Cache-Control": "no-store" });
    } catch (e) { return send(res, 504, JSON.stringify({ ok: false, error: "Die Suche im Postfach hat zu lange gedauert" }), TYPES[".json"]); }
  }
  if (p === "/admin/api/mail-older" && req.method === "GET") {   // „Ältere Mails laden“: die nächsten Mails eines Ordners vor <before> (nur Kopfzeilen)
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    try {
      const q = ["account", "folder", "before", "limit"].map(k => k + "=" + encodeURIComponent(String(u.searchParams.get(k) || "").slice(0, 300))).join("&");
      const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/older") + "?" + q, { headers: { "x-api-token": MAIL.token }, signal: AbortSignal.timeout(30000) });
      const j = await r.json().catch(() => ({}));
      return sendGz(req, res, r.ok ? 200 : 502, JSON.stringify(r.ok ? j : { ok: false, error: r.status === 404 ? "Der Mail-Dienst kennt das Nachladen noch nicht" : (j.error || "Ältere Mails konnten nicht geladen werden") }), TYPES[".json"], { "Cache-Control": "no-store" });
    } catch (e) { return send(res, 504, JSON.stringify({ ok: false, error: "Zeitüberschreitung beim Laden älterer Mails" }), TYPES[".json"]); }
  }
  if (p === "/admin/api/mail-message" && req.method === "GET") {   // einzelne Mail komplett (Suchtreffer kommen nur mit Kopfzeilen)
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    try {
      const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/message") + "?account=" + encodeURIComponent(u.searchParams.get("account") || "") + "&folder=" + encodeURIComponent(u.searchParams.get("folder") || "INBOX") + "&uid=" + encodeURIComponent(u.searchParams.get("uid") || ""), { headers: { "x-api-token": MAIL.token }, signal: AbortSignal.timeout(30000) });
      const j = await r.json().catch(() => ({}));
      return sendGz(req, res, r.ok ? 200 : 502, JSON.stringify(r.ok ? j : { ok: false, error: j.error || "Mail konnte nicht geladen werden" }), TYPES[".json"], { "Cache-Control": "no-store" });
    } catch (e) { return send(res, 504, JSON.stringify({ ok: false, error: "Zeitüberschreitung beim Laden der Mail" }), TYPES[".json"]); }
  }
  if (p === "/admin/api/mail" && req.method === "GET") {
    if (u.searchParams.get("fresh") === "1") MAIL_SNAP.at = 0;
    const raw = await mailSnapshot(), m = mailVisible(raw), fl = mailFlags();   // stale/error: alter Stand bzw. Grund (z. B. Mail-Dienst antwortet nicht)
    if (!m) return send(res, 503, JSON.stringify({ error: "mail_not_available", detail: fl.error || MAIL_SNAP.err || "" }), TYPES[".json"], { "Cache-Control": "no-store" });
    const known = u.searchParams.get("etag") || "";
    // ETag inkl. der gerade von Regeln ausgeblendeten Mails – vorher galt „gefiltert“ immer als geändert, das Cockpit lud alle 4 s neu (Vorschau sprang nach oben, Markierung weg)
    const et0 = raw.etag || MAIL_SNAP.etag || "", et = !et0 ? "" : m === raw ? et0 : et0 + ":h" + crypto.createHash("sha1").update(raw.messages.filter(x => MAIL_RULES.hidden(x.id)).map(x => x.id).join(",")).digest("hex").slice(0, 10);
    if (known && et && known === et) return send(res, 200, JSON.stringify(Object.assign({ same: true, etag: et }, fl)), TYPES[".json"], { "Cache-Control": "no-store" });
    return sendGz(req, res, 200, JSON.stringify(Object.assign({}, m, { etag: et }, fl.stale || fl.error ? fl : {})), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  // Skikaiser-Steuerung (Namen, App-Einstellungen, Rangliste, Fehler): leitet an POST <App-Backend>/v1/stats/<was> weiter, Token bleibt am Server
  if (p === "/admin/api/skikaiser/steuer" && req.method === "POST") {
    try {
      if (!SKIKAISER.url) return send(res, 200, JSON.stringify({ ok: false, error: "nicht_eingerichtet" }), TYPES[".json"]);
      const b = await sevBody(req, 8000); const was = String(b.was || "");
      if (["namen", "config", "zeit", "zeiten-zuruecksetzen", "aufraeumen", "fehler", "feedback"].indexOf(was) < 0) return send(res, 200, JSON.stringify({ ok: false, error: "aktion" }), TYPES[".json"]);
      const url = SKIKAISER.url.replace(/\/stats\/?(\?.*)?$/, "/stats/" + was);
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-api-token": SKIKAISER.token }, body: JSON.stringify(b.daten || {}), signal: AbortSignal.timeout(15000) });
      const j = await r.json().catch(() => ({})); forgetStats(SKIKAISER.url);
      return send(res, 200, JSON.stringify(Object.assign({}, j, { ok: !!(r.ok && j.ok) })), TYPES[".json"]);
    } catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  // Skikaiser: Feedback als erledigt markieren (leitet an das App-Backend weiter, Token bleibt am Server)
  if (p === "/admin/api/skikaiser/feedback" && req.method === "POST") {
    try {
      if (!SKIKAISER.url) return send(res, 200, JSON.stringify({ ok: false, error: "nicht_eingerichtet" }), TYPES[".json"]);
      const b = await sevBody(req, 2000); const url = SKIKAISER.url.replace(/\/stats\/?(\?.*)?$/, "/stats/feedback");
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-api-token": SKIKAISER.token }, body: JSON.stringify({ id: +b.id, erledigt: b.erledigt !== false }), signal: AbortSignal.timeout(15000) });
      const j = await r.json().catch(() => ({})); forgetStats(SKIKAISER.url);
      return send(res, 200, JSON.stringify({ ok: !!(r.ok && j.ok) }), TYPES[".json"]);
    } catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  // Hüttengaudi: Werbe-Video hochladen (Körper = Datei, bis 80 MB) – wird ans App-Backend durchgereicht, das es im Railway-Bucket ablegt
  if (p === "/admin/api/huettengaudi/werbung" && req.method === "POST") {
    try {
      if (!HUETTENGAUDI.url) return send(res, 200, JSON.stringify({ ok: false, error: "nicht_eingerichtet" }), TYPES[".json"]);
      const MAX = 80 * 1024 * 1024;
      if (+(req.headers["content-length"] || 0) > MAX) { req.resume(); return send(res, 200, JSON.stringify({ ok: false, error: "Video zu groß (höchstens 80 MB)" }), TYPES[".json"]); }
      const teile = []; let n = 0;
      await new Promise((ok, fail) => { req.on("data", c => { n += c.length; if (n > MAX) { req.destroy(); fail(new Error("Video zu groß (höchstens 80 MB)")); } else teile.push(c); }); req.on("end", ok); req.on("error", fail); });
      const name = String(u.searchParams.get("name") || "").slice(0, 120);
      const url = HUETTENGAUDI.url.replace(/\/stats\/?(\?.*)?$/, "/stats/werbung") + "?name=" + encodeURIComponent(name);
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 120000);
      let r; try { r = await fetch(url, { method: "POST", headers: { "content-type": String(req.headers["content-type"] || "application/octet-stream"), "x-api-token": HUETTENGAUDI.token }, body: Buffer.concat(teile), signal: ctrl.signal }); } finally { clearTimeout(t); }
      const j = await r.json().catch(() => ({})); forgetStats(HUETTENGAUDI.url);
      return send(res, 200, JSON.stringify({ ok: !!(r.ok && j && j.ok), werbung: j && j.werbung, error: r.ok ? undefined : (j && j.fehler) || "HTTP " + r.status }), TYPES[".json"]);
    } catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  // Hüttengaudi: Feedback erledigt, Fehler behoben, Fernsteuerung (config), Testdaten löschen, Werbe-Video entfernen – leitet an das App-Backend weiter, Token bleibt am Server
  if (/^\/admin\/api\/huettengaudi\/(feedback|fehler|config|aufraeumen|werbung-loeschen)$/.test(p) && req.method === "POST") {
    try {
      if (!HUETTENGAUDI.url) return send(res, 200, JSON.stringify({ ok: false, error: "nicht_eingerichtet" }), TYPES[".json"]);
      const was = p.slice("/admin/api/huettengaudi/".length);
      const b = await sevBody(req, was === "config" ? 8000 : 2000);
      const body = was === "feedback" ? { id: +b.id, erledigt: b.erledigt !== false } : was === "fehler" ? { hash: String(b.hash || ""), behoben: b.behoben !== false } : was === "config" ? (b && typeof b === "object" ? b : {}) : {};
      const url = HUETTENGAUDI.url.replace(/\/stats\/?(\?.*)?$/, "/stats/" + was);
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
      let r; try { r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-api-token": HUETTENGAUDI.token }, body: JSON.stringify(body), signal: ctrl.signal }); } finally { clearTimeout(t); }
      const j = await r.json().catch(() => ({})); forgetStats(HUETTENGAUDI.url);
      return send(res, 200, JSON.stringify(Object.assign({}, j && typeof j === "object" ? j : {}, { ok: !!(r.ok && j && j.ok), error: r.ok ? undefined : (j && j.fehler) || "HTTP " + r.status })), TYPES[".json"]);
    } catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/all") {
    const yr = (u.searchParams.get("year") || "").replace(/[^0-9]/g, "") || String(new Date().getFullYear());
    // Kalender braucht nur Termine (Simon 14.12.2026: vorher 9 MB inkl. aller Mails bei jedem Kalender-Abruf)
    if (u.searchParams.get("parts") === "cal") { const [cal1, pc1] = await Promise.all([calendarEvents(), privateCalQuick().catch(() => null)]); return sendGz(req, res, 200, JSON.stringify({ calendar: cal1, manualEvents: readEvents(), privateCal: pc1 }), TYPES[".json"], { "Cache-Control": "no-store" }); }
    const [k, m, b, cal, ko, va, pc] = await Promise.all([kantineurStats(yr), mailSnapshot(), blitzdingsStats(yr), calendarEvents(), kochduStats(yr), valueroStats(yr), privateCalQuick().catch(() => null)]);
    return sendGz(req, res, 200, JSON.stringify({ kantineur: k, mail: m, blitzdings: b, calendar: cal, kochdu: ko, valuero: va, todos: readTodos(), manualEvents: readEvents(), privateCal: pc }), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  // ---- sevDesk: Status + (nur Admin) Lese-Zugriff zum Prüfen ----
  if (p === "/admin/api/sevdesk/status" && req.method === "GET") {
    const k = FIN_STATE.local ? "local" : await sevKey().catch(() => "");
    let version = null, err = "";
    if (k) { try { const v = await sev("GET", "/Tools/bookkeepingSystemVersion"); version = v && v.objects && v.objects.version; } catch (e) { err = String(e.message || e).slice(0, 200); } }
    return send(res, 200, JSON.stringify({ configured: !!k, source: FIN_STATE.local ? "eigene Buchhaltung" : SEV.src, version, error: err }), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  if (p === "/admin/api/sevdesk" && req.method === "GET") {
    try { const d = await sevSnapshot(u.searchParams.get("force") === "1"); return sendGz(req, res, 200, JSON.stringify(d), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ configured: e.status !== 503, error: String(e.message || e).slice(0, 200) }), TYPES[".json"], { "Cache-Control": "no-store" }); }
  }
  if (p === "/admin/api/sevdesk/meta" && req.method === "GET") {
    try { const d = await sevMeta(u.searchParams.get("force") === "1"); return sendGz(req, res, 200, JSON.stringify(d), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sevdesk/pdf" && req.method === "GET") {
    const id = String(u.searchParams.get("id") || "").replace(/\D/g, "");
    if (!id) return send(res, 400, "missing id");
    const inv = SEV_CACHE.data && (SEV_CACHE.data.invoicesAll || SEV_CACHE.data.invoices || []).find(x => x.id === id);
    return sevPdfSend(res, "/Invoice/" + id + "/getPdf", (inv && inv.nr) ? inv.nr + ".pdf" : "Rechnung-" + id + ".pdf", u.searchParams.get("dl") === "1");
  }
  // Gutschrift als PDF (Simon 10.12.2026: „ich kann Gutschriften nicht öffnen“ – Liste unter Finanzen → Gutschriften hatte keinen Link)
  if (p === "/admin/api/sevdesk/cn-pdf" && req.method === "GET") {
    const id = String(u.searchParams.get("id") || "").replace(/\D/g, "");
    if (!id) return send(res, 400, "missing id");
    const nr = String(u.searchParams.get("nr") || "").replace(/[^\w.-]/g, "").slice(0, 40);
    return sevPdfSend(res, "/CreditNote/" + id + "/getPdf", (nr || "Gutschrift-" + id) + ".pdf", u.searchParams.get("dl") === "1");
  }
  // ---- sevDesk-Angebote (Kunden & Leads) ----
  if (p === "/admin/api/sevdesk/offers" && req.method === "GET") {
    try { const d = await sevOffers(u.searchParams.get("force") === "1"); return sendGz(req, res, 200, JSON.stringify(d), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, configured: e.status !== 503, error: String(e.message || e).slice(0, 200) }), TYPES[".json"], { "Cache-Control": "no-store" }); }
  }
  if (p === "/admin/api/sevdesk/offer-pdf" && req.method === "GET") {
    const id = String(u.searchParams.get("id") || "").replace(/\D/g, "");
    if (!id) return send(res, 400, "missing id");
    const o = OFFERS_CACHE.data && (OFFERS_CACHE.data.offers || []).find(x => x.id === id);
    return sevPdfSend(res, "/Order/" + id + "/getPdf", (o && o.nr) ? o.nr + ".pdf" : "Angebot-" + id + ".pdf", u.searchParams.get("dl") === "1");
  }
  if ((p === "/admin/api/sevdesk/offer" || p === "/admin/api/sevdesk/offer-status" || p === "/admin/api/sevdesk/offer-invoice") && req.method === "POST") {
    try { const pl = await sevBody(req); const r = p.endsWith("/offer") ? await sevCreateOffer(pl) : p.endsWith("status") ? await sevOfferStatus(pl) : await sevOfferToInvoice(pl); return send(res, 200, JSON.stringify(Object.assign({ ok: true }, r)), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sevdesk/offer-lead" && req.method === "POST") {   // Kunde zu einem (versendeten) Angebot anlegen/verknüpfen – nachträglich
    try { const pl = await sevBody(req); if (pl.confirm !== true) throw new Error("Bestätigung fehlt"); const id = String(pl.id || "").replace(/\D/g, ""); if (!id) throw new Error("kein_angebot");
      const r = await offerEnsureLead(id, pl.email); return send(res, 200, JSON.stringify({ ok: !!r, lead: r, error: r ? undefined : "Angebot nicht gefunden" }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sevdesk/offer-detail" && req.method === "GET") {   // Entwurf zum Bearbeiten: Kopf + Positionen (inkl. Produktfotos)
    try { const id = String(u.searchParams.get("id") || "").replace(/\D/g, ""); if (!id) throw new Error("kein_angebot");
      const oj = await sev("GET", "/Order/" + id, { query: { embed: "contact" } }); const o = oj && oj.objects && (Array.isArray(oj.objects) ? oj.objects[0] : oj.objects); if (!o) throw new Error("Angebot nicht gefunden");
      const pj = await sev("GET", "/Order/" + id + "/getPositions", { query: { limit: 100 } }).catch(() => ({ objects: [] }));
      const items = ((pj && pj.objects) || []).sort((a, b) => (+a.positionNumber || 0) - (+b.positionNumber || 0)).map(x => ({ name: x.name || "", text: x.text || "", qty: sevNum(x.quantity) || 1, priceGross: sevNum(x.priceGross), priceNet: x.price != null ? sevNum(x.price) : undefined, taxRate: sevNum(x.taxRate), unity: x.unity && x.unity.id ? String(x.unity.id) : "", discount: sevNum(x.discount) || 0, images: Array.isArray(x.images) ? x.images : [] }));
      const adr = String(o.address || "").split("\n");
      return send(res, 200, JSON.stringify({ ok: true, offer: { id, nr: o.orderNumber || "", status: +o.status || 0, header: o.header || "", headText: o.headText || "", footText: o.footText || "", orderDate: String(o.orderDate || "").slice(0, 10), alternatives: !!o.alternatives, contactId: o.contact && o.contact.id ? String(o.contact.id) : "", contactName: adr[0] || "", address: o.address || "", taxRule: o.taxRule && o.taxRule.id ? String(o.taxRule.id) : "", reference: o.customerInternalNote || "" }, items }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sevdesk/offer-delete" && req.method === "POST") {   // Angebots-Entwurf löschen (versendete/angenommene bleiben – dort Status „Abgelehnt“)
    try { const pl = await sevBody(req); if (pl.confirm !== true) throw new Error("Bestätigung fehlt"); const id = String(pl.id || "").replace(/\D/g, ""); if (!id) throw new Error("kein_angebot");
      const cur = OFFERS_CACHE.data && (OFFERS_CACHE.data.offers || []).find(x => x.id === id); if (cur && cur.status !== 100) throw new Error("Nur Entwürfe können gelöscht werden");
      await sev("DELETE", "/Order/" + id); OFFERS_CACHE.at = 0; return send(res, 200, JSON.stringify({ ok: true, id }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sevdesk/invoice" && req.method === "POST") {
    try { const pl = await sevBody(req); const r = await sevCreateInvoice(pl); return send(res, 200, JSON.stringify(Object.assign({ ok: true }, r)), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sevdesk/book" && req.method === "POST") {
    try { const pl = await sevBody(req); await sevBook(pl); return send(res, 200, JSON.stringify({ ok: true }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sevdesk/voucher" && req.method === "POST") {
    try { const pl = await sevBody(req); const r = await sevVoucherFromMail(pl); return send(res, 200, JSON.stringify(Object.assign({ ok: true }, r)), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  // ---- sevDesk im Cockpit: Rechnung abschließen, Bank, Belege, Kontakte, Artikel ----
  // Weitere sevDesk-Funktionen der eigenen Buchhaltung: Gutschrift (Minderleistung), Kassenbuch, Abschlag/Schlussrechnung, wiederkehrende Rechnungen
  // Wiederkehrende Belege (Vorlagen „RV“ aus sevDesk oder eigene): Liste, Intervall/Termin/Ende ändern, pausieren, löschen
  if (p === "/admin/api/fin/rv") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung verfügbar" });
      await FIN_LOCAL.load(); const L = FIN_LOCAL, d10 = v => String(v || "").slice(0, 10), today = new Date().toISOString().slice(0, 10);
      const set = L.get("FinSetting", "1") || {}, since = set.rvSince || today;
      const ivKey = iso => { const m = String(iso || "").match(/P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?/) || []; const mo = (+m[1] || 0) * 12 + (+m[2] || 0), dd = (+m[3] || 0) * 7 + (+m[4] || 0); return mo ? mo + "M" : dd ? dd + "D" : ""; };
      const ivIso = k => { const m = String(k).match(/^(\d+)([MD])$/); if (!m) return null; return m[2] === "M" ? "P0Y" + m[1] + "M0W0D" : "P0Y0M0W" + m[1] + "D"; };
      const view = rv => {
        const pos = L.positionsOf("Voucher", rv.id), sup = rv.supplier && L.get("Contact", rv.supplier.id), next = d10(rv.recurringNextVoucher), end = d10(rv.recurringEndDate);
        const cats = [...new Set(pos.map(x => { const a = x.accountingType && L.get("AccountingType", x.accountingType.id); return a && a.name; }).filter(Boolean))];
        const made = L.all("Voucher").filter(v => String(v.fromRecurring || "") === String(rv.id)).length;
        const state = rv.rvPaused ? "paused" : end && next > end ? "ended" : !next ? "ended" : next < FIN_LOCAL.addIso(since, "P0Y0M0W7D", -1) && !rv.rvActive ? "stale" : "active";
        return { id: String(rv.id), supplier: (sup && (sup.name || [sup.surename, sup.familyname].filter(Boolean).join(" "))) || rv.supplierName || "—", description: rv.description || "", categories: cats,
          gross: Math.round(pos.reduce((a, x) => a + (+x.sumGross || 0), 0) * 100) / 100, interval: ivKey(rv.recurringInterval), next, end, last: d10(rv.recurringLastVoucher), start: d10(rv.recurringStartDate), state, made, credit: rv.creditDebit === "D" };
      };
      const list = () => L.all("Voucher").filter(v => String(v.voucherType) === "RV" && !v.rvDeleted).map(view).sort((a, b) => (a.state === "active" ? 0 : 1) - (b.state === "active" ? 0 : 1) || String(a.next).localeCompare(String(b.next)));
      if (req.method === "GET") return J(200, { ok: true, items: list(), since });
      const pl = await sevBody(req, 4000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      const rv = L.get("Voucher", pl.id); if (!rv || String(rv.voucherType) !== "RV" || rv.rvDeleted) return J(404, { ok: false, error: "Vorlage nicht gefunden" });
      if (pl.op === "pause") { rv.rvPaused = true; rv.rvActive = false; }
      else if (pl.op === "resume" || pl.op === "save") {
        if (pl.op === "save") {
          const iv = ivIso(pl.interval); if (!iv) return J(400, { ok: false, error: "Intervall ungültig" }); rv.recurringInterval = iv;
          if (!/^\d{4}-\d{2}-\d{2}$/.test(pl.next || "")) return J(400, { ok: false, error: "Bitte das nächste Datum angeben" });
          rv.recurringNextVoucher = pl.next + "T00:00:00+02:00"; rv.recurringEndDate = /^\d{4}-\d{2}-\d{2}$/.test(pl.end || "") ? pl.end + "T00:00:00+02:00" : null;
        } else { let n = d10(rv.recurringNextVoucher) || today; let g = 0; while (n < today && g++ < 400) n = FIN_LOCAL.addIso(n, rv.recurringInterval || "P0Y1M0W0D", 1); rv.recurringNextVoucher = n + "T00:00:00+02:00"; }
        rv.rvPaused = false; rv.rvActive = true;
      }
      else if (pl.op === "delete") { rv.rvDeleted = true; rv.rvPaused = true; rv.rvActive = false; }
      else return J(400, { ok: false, error: "unbekannte Aktion" });
      await L.save("Voucher", rv);
      const made = pl.op === "pause" || pl.op === "delete" ? [] : await FIN_LOCAL.recurringVoucherRun();
      await proposeRecurringVouchers(made);   // fällige Belege entstehen als Entwurf → „Zur Prüfung“
      if (made.length) { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); }
      return J(200, { ok: true, items: list(), made: made.length });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (/^\/admin\/api\/fin\/(creditnote|cash|partial|final|recurring)$/.test(p)) {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung (Finanzen → Umstieg) verfügbar" });
      await FIN_LOCAL.load();
      const kind = p.split("/").pop(), day = s => String(s || "").slice(0, 10);
      if (req.method === "GET" && kind === "cash") {
        const accs = FIN_LOCAL.all("CheckAccount").filter(a => FIN_LOCAL.isCash(a.id) && String(a.status) !== "0");
        return J(200, { ok: true, accounts: accs.map(a => { const tx = FIN_LOCAL.all("CheckAccountTransaction").filter(x => x.checkAccount && String(x.checkAccount.id) === String(a.id)).sort((x, y) => day(x.valueDate).localeCompare(day(y.valueDate)) || (+x.id - +y.id));
          let bal = 0; const logs = FIN_LOCAL.all("CheckAccountTransactionLog");
          return { id: String(a.id), name: a.name, balance: FIN_LOCAL.cashBalance(a.id), rows: tx.map(x => { bal = Math.round((bal + (+x.amount || 0)) * 100) / 100; const lk = logs.filter(l => l.checkAccountTransaction && String(l.checkAccountTransaction.id) === String(x.id)).map(l => ({ type: l.object && l.object.objectName, id: l.object && String(l.object.id) }));
            return { id: String(x.id), date: day(x.valueDate), amount: +x.amount || 0, text: x.paymtPurpose || "", name: x.payeePayerName || "", balance: bal, status: +x.status || 0, kind: x.cashKind || "", reversedBy: x.reversedBy || "", reverses: x.reverses || "", links: lk }; }).reverse() }; }) });
      }
      if (req.method === "GET" && kind === "recurring") {
        const list = FIN_LOCAL.all("Invoice").filter(i => String(i.invoiceType) === "WKR").map(w => { const c = w.contact && FIN_LOCAL.get("Contact", w.contact.id); return { id: String(w.id), contact: c ? (c.name || [c.surename, c.familyname].filter(Boolean).join(" ")) : "", header: w.header || "", net: +w.sumNet || 0, gross: +w.sumGross || 0, recur: w.recur || null, positions: FIN_LOCAL.positionsOf("Invoice", w.id).map(x => x.name).slice(0, 4) }; });
        return J(200, { ok: true, templates: list });
      }
      const pl = await sevBody(req, 40000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      // Gutschrift als ENTWURF mit freien Positionen (z. B. Auszahlungsbeleg Fremdgeld an ein Lokal abzüglich Gebühren) – Bruttopreise cent-genau
      if (kind === "creditnote" && pl.op === "draft") {
        const name = String(pl.contactName || "").trim(), c = FIN_LOCAL.all("Contact").find(x => String(x.id) === String(pl.contactId || "") || (name && String(x.name || "").trim() === name));
        if (!c) return J(200, { ok: false, error: "Kontakt nicht gefunden" });
        const pos = (Array.isArray(pl.positions) ? pl.positions : []).slice(0, 40).map((x, k) => ({ positionNumber: String(k), name: String(x.name || "").slice(0, 200), text: String(x.text || "").slice(0, 2000), quantity: "1", unity: { id: "1", objectName: "Unity" }, priceGross: String(Math.round((+x.priceGross || 0) * 100) / 100), taxRate: String(+x.taxRate || 0), grossPricing: true })).filter(x => x.name && +x.priceGross);
        if (!pos.length) return J(200, { ok: false, error: "Keine Positionen" });
        // bestehenden ENTWURF überarbeiten (id): alte Positionen ersetzen, Nummer bleibt
        const ex = pl.id ? FIN_LOCAL.get("CreditNote", String(pl.id)) : null; if (pl.id && (!ex || String(ex.status) !== "100")) return J(200, { ok: false, error: "Nur Entwürfe können überarbeitet werden" });
        const del = ex ? FIN_LOCAL.positionsOf("CreditNote", ex.id).map(x => ({ id: String(x.id) })) : [];
        const r = await FIN_LOCAL.request("POST", "/CreditNote/Factory/saveCreditNote", { body: { creditNotePosDelete: del, creditNote: { ...(ex ? { id: String(ex.id) } : {}), status: "100", contact: { id: String(c.id), objectName: "Contact" }, creditNoteDate: day(pl.date) || undefined, deliveryDate: day(pl.from) || undefined, deliveryDateUntil: day(pl.to) || undefined, header: String(pl.header || "Gutschrift").slice(0, 200), headText: String(pl.headText || ""), footText: String(pl.footText || ""), taxType: "default", bookingCategory: "PROVISION" }, creditNotePosSave: pos } });
        SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
        const o = r.objects && r.objects.creditNote; return J(200, { ok: true, result: o && { id: String(o.id), nr: o.creditNoteNumber || "", gross: +o.sumGross } });
      }
      // Gutschrift-Entwurf (z. B. kochdu-Auszahlung GU-…) fertigstellen, löschen oder Bankumsatz zuordnen (Simon 11.12.2026, La Taverna GU-1009/GU-1010)
      if (kind === "creditnote" && ["finalize", "delete", "book"].indexOf(pl.op) > -1) {
        const id = String(pl.id || "").replace(/\D/g, ""), cn = id && FIN_LOCAL.get("CreditNote", id); if (!cn) return J(200, { ok: false, error: "Gutschrift nicht gefunden" });
        if (pl.op === "delete") {
          if (String(cn.status) !== "100" || +cn.paidAmount > 0) return J(200, { ok: false, error: "Nur Entwürfe ohne Zahlung können gelöscht werden" });
          for (const x of FIN_LOCAL.positionsOf("CreditNote", id)) await FIN_LOCAL.request("DELETE", "/CreditNotePos/" + x.id);
          await FIN_LOCAL.request("DELETE", "/CreditNote/" + id);
        } else {
          if (String(cn.status) === "100") await FIN_LOCAL.request("PUT", "/CreditNote/" + id + "/sendBy", { body: { sendType: "VPDF", sendDraft: false } });
          if (pl.op === "book") {
            const tx = FIN_LOCAL.get("CheckAccountTransaction", String(pl.txId || "")); if (!tx) return J(200, { ok: false, error: "Bankumsatz nicht gefunden" });
            if (String(tx.status) !== "100") return J(200, { ok: false, error: "Bankumsatz ist schon zugeordnet" });
            const amt = Math.round(Math.abs(+tx.amount || 0) * 100) / 100, open = Math.round((Math.abs(+cn.sumGross || 0) - (+cn.paidAmount || 0)) * 100) / 100;
            if (!(+tx.amount < 0) || Math.abs(amt - open) > 0.005) return J(200, { ok: false, error: "Betrag passt nicht (Umsatz " + amt + ", offen " + open + ")" });
            await FIN_LOCAL.request("PUT", "/CreditNote/" + id + "/bookAmount", { body: { amount: amt, date: String(tx.valueDate || "").slice(0, 10), type: "N", checkAccountTransaction: { id: String(tx.id), objectName: "CheckAccountTransaction" } } });
          }
        }
        SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); kochduFreshSoon();
        const o = FIN_LOCAL.get("CreditNote", id); return J(200, { ok: true, result: o ? { id: String(o.id), nr: o.creditNoteNumber || "", status: String(o.status), paid: +o.paidAmount || 0 } : { deleted: id } });
      }
      const path = { creditnote: "/Fin/creditNoteFromInvoice", cash: "/Fin/cash", partial: "/Fin/partialFromOrder", final: "/Fin/finalFromOrder", recurring: "/Fin/recurring" }[kind];
      const r = await FIN_LOCAL.request("POST", path, { body: pl });
      SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
      if (kind === "creditnote") kochduFreshSoon();   // Gutschrift/Storno per Gutschrift zu einer kochdu-Rechnung → Statistik frisch laden
      const o = r.objects; return J(200, { ok: true, result: Array.isArray(o) ? o.map(x => x && { id: String(x.id), nr: x.invoiceNumber || "" }) : (o && { id: String(o.id), nr: o.invoiceNumber || o.creditNoteNumber || "", type: o.invoiceType || "" }) });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // Meine Daten: alle Firmen-/Steuer-/Bankdaten zum Nachschlagen und Kopieren (Liste aus Gruppe, Bezeichnung, Wert)
  if (p === "/admin/api/mydata") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!process.env.DATABASE_URL) return J(200, { ok: false, error: "Keine Datenbank" });
      await FIN.init();
      if (req.method === "GET") { const rows = await FIN.getMeta("mydata");
        // EORI nachtragen, falls die gespeicherte Liste sie noch nicht hat (einmalig, danach normal bearbeitbar)
        if (Array.isArray(rows) && rows.length && !rows.some(r => /eori/i.test(r.l || ""))) { const i = rows.findIndex(r => /d-u-n-s/i.test(r.l || "")); rows.splice(i > -1 ? i + 1 : rows.length, 0, { g: "Steuer & Register", l: "EORI-Nummer", v: "ATEOS1000169199" }); await FIN.setMeta("mydata", rows); }
        return J(200, { ok: true, rows: rows || null, firm: FIN_STATE.firm || null }); }
      const pl = await sevBody(req, 60000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      const rows = (Array.isArray(pl.rows) ? pl.rows : []).slice(0, 120).map(r => ({ g: String(r.g || "").slice(0, 40), l: String(r.l || "").slice(0, 80), v: String(r.v || "").slice(0, 500) })).filter(r => r.l || r.v);
      await FIN.setMeta("mydata", rows); return J(200, { ok: true, rows });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // „Zur Prüfung“: Vorschläge statt automatischer Buchungen (fin-proposals.js) – Liste, bestätigen, ablehnen, alle bestätigen
  if (p === "/admin/api/fin/proposals") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: true, items: [], groups: [], count: 0, log: [] });
      await FIN_LOCAL.load();
      // Details zu einem Vorschlag: Buchung(en) + Beleg/Rechnung (für die Ansicht „Details“ in Zur Prüfung)
      if (req.method === "GET" && u.searchParams.get("debug") === "vm") return J(200, { ok: true, vm: { at: VM_CACHE.at, items: VM_CACHE.items && VM_CACHE.items.length, busy: !!VM_CACHE.p, run: VM_CACHE.run || null }, im: { at: IM_CACHE.at, items: IM_CACHE.items && IM_CACHE.items.length, busy: !!IM_CACHE.p }, now: Date.now() });
      if (req.method === "GET" && u.searchParams.get("detail")) {
        const v0 = await FIN_PROP.view(), it = v0.items.find(x => x.id === String(u.searchParams.get("detail"))); if (!it) return J(200, { ok: false, error: "Vorschlag nicht mehr vorhanden" });
        const dd = x => String(x || "").slice(0, 10), accName = id => ((FIN_LOCAL.get("CheckAccount", id) || {}).name || "Konto");
        const txs = (it.txIds && it.txIds.length ? it.txIds : it.txId ? [it.txId] : []).map(id => FIN_LOCAL.get("CheckAccountTransaction", id)).filter(Boolean).map(t => ({ id: String(t.id), date: dd(t.valueDate), amount: +t.amount || 0, name: t.payeePayerName || "", purpose: t.paymtPurpose || "", account: accName(t.checkAccount && t.checkAccount.id), status: +t.status || 0 }));
        const vo = it.voucherId && FIN_LOCAL.get("Voucher", it.voucherId), vp = vo ? FIN_LOCAL.positionsOf("Voucher", vo.id) : [];
        const voucher = vo ? { id: String(vo.id), supplier: vo.supplierName || ((vo.supplier && FIN_LOCAL.get("Contact", vo.supplier.id)) || {}).name || "", date: dd(vo.voucherDate), gross: Math.abs(+vo.sumGross || 0), paid: +vo.paidAmount || 0, desc: vo.description || "", status: +vo.status || 0, positions: vp.map(x => ({ text: x.comment || x.name || "", gross: +x.sumGross || 0, rate: +x.taxRate || 0 })), doc: "/admin/api/sev/voucher-doc?id=" + encodeURIComponent(vo.id) } : null;
        const io = it.invoiceId && FIN_LOCAL.get("Invoice", it.invoiceId);
        const invoice = io ? { id: String(io.id), nr: io.invoiceNumber || "", contact: ((io.contact && FIN_LOCAL.get("Contact", io.contact.id)) || {}).name || "", date: dd(io.invoiceDate), gross: +io.sumGross || 0, paid: +io.paidAmount || 0, header: io.header || "", pdf: "/admin/api/sevdesk/pdf?id=" + encodeURIComponent(io.id) } : null;
        return J(200, { ok: true, item: it, txs, voucher, invoice });
      }
      if (req.method === "GET") return J(200, Object.assign({ ok: true }, await FIN_PROP.view()));
      const pl = await sevBody(req, 20000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      const op = String(pl.op || ""); let r;
      if (op === "accept") r = { result: await FIN_PROP.accept(String(pl.id || "")) };
      else if (op === "reject") r = { result: await FIN_PROP.reject(String(pl.id || "")) };
      else if (op === "acceptAll") r = { results: await FIN_PROP.acceptAll(pl.kind ? String(pl.kind) : "") };
      else if (op === "like") r = { result: await FIN_RULES.likeApply(String(pl.txId || ""), pl.act || {}) };   // „Beleg wie zuletzt“ – Klick beim Öffnen eines Umsatzes
      else return J(400, { ok: false, error: "unbekannte Aktion" });
      SEV_CACHE.at = 0; STEUER_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale();
      return J(200, Object.assign({ ok: true }, r, await FIN_PROP.view()));
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // Vorschlag beim Öffnen: ?tx=ID (offener Umsatz), ?voucher=ID (unbezahlter Beleg) oder ?amount=…&date=…&name=… (Beleg vor dem Speichern) → Kandidaten mit Begründung
  if (p === "/admin/api/fin/suggest" && req.method === "GET") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: true, candidates: [] });
      const tx = u.searchParams.get("tx"), vo = u.searchParams.get("voucher");
      if (tx) return J(200, Object.assign({ ok: true }, await FIN_PROP.suggestTx(tx)));
      if (vo) return J(200, Object.assign({ ok: true }, await FIN_PROP.suggestVoucher(vo)));
      // Beleg wird gerade erfasst (Scan/Upload, noch ohne ID): ?amount=…&date=YYYY-MM-DD&name=…&cd=C|D → passende offene Umsätze
      const am = u.searchParams.get("amount");
      if ((am != null && am !== "") || u.searchParams.get("name") || u.searchParams.get("fx")) return J(200, Object.assign({ ok: true }, await FIN_PROP.suggestFor({ amount: am, date: u.searchParams.get("date") || "", name: u.searchParams.get("name") || "", desc: u.searchParams.get("desc") || "", cd: (u.searchParams.get("cd") || "C").toUpperCase(), fx: u.searchParams.get("fx") || "", cur: u.searchParams.get("cur") || "" })));
      return J(400, { ok: false, error: "tx, voucher oder amount fehlt" });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/fin/bankrules") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung (Finanzen → Firma & Einstellungen) verfügbar" });
      await FIN_LOCAL.load();
      if (req.method === "GET") return J(200, Object.assign({ ok: true }, await FIN_RULES.list()));
      const pl = await sevBody(req, 60000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      const r = await FIN_RULES.handle(pl); if (pl.op === "apply" || pl.op === "runall" || pl.op === "adopt" || pl.op === "undo") { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); }
      return J(200, Object.assign({ ok: true }, r));
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // Belege ohne Datei + automatische Zuordnung von Rechnungsmails (fin-docmatch.js)
  if (p === "/admin/api/fin/railway") { const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try { if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung verfügbar" }); return J(200, { ok: true, result: req.method === "POST" ? await FIN_RAILWAY.run() : FIN_RAILWAY.status() }); } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); } }
  // Buchhaltungs-Archiv: GET ohne Jahr = Übersicht, ?year=JJJJ = ZIP mit allen PDFs, Belegdateien, Bank-CSV, Listen, Rohdaten
  if (p === "/admin/api/fin/archive" && req.method === "GET") {
    if (!FIN_STATE.local) return send(res, 200, JSON.stringify({ ok: false, error: "Nur mit der eigenen Buchhaltung verfügbar" }), TYPES[".json"]);
    return FIN_ARCHIVE.handle(req, res, u, send);
  }
  if (p === "/admin/api/fin/missing-docs") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung verfügbar" });
      if (req.method === "GET") return J(200, Object.assign({ ok: true, mail: !!(MAIL.url && MAIL.token), ki: KI.docmatchReady() }, await FIN_DOCMATCH.missing(u.searchParams.get("year"))));
      const pl = await sevBody(req, 22 * 1024 * 1024);
      if (pl.op !== "run" && pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      return J(200, Object.assign({ ok: true }, await FIN_DOCMATCH.handle(pl)));
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // Zahlungszuordnung (nur eigene Buchhaltung, nur per Klick): Überzahlung nachträglich zuordnen (reclass), Zahlung lösen (unbook – auch bei
  // festgeschriebener Rechnung, nur die Zuordnung), automatische Buchung rückgängig (autoundo), Doppelzahlung/Guthaben-Rückzahlung lösen
  if (p === "/admin/api/fin/payment") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung" });
      await FIN_LOCAL.load();
      if (req.method === "GET") return J(200, { ok: true, auto: await FIN_PROP.autoRecent(+u.searchParams.get("days") || 14) });
      const pl = await sevBody(req, 20000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      const op = String(pl.op || ""), inv = String(pl.invoiceId || "").replace(/\D/g, ""), tx = String(pl.txId || "").replace(/\D/g, "");
      let r;
      if (op === "reclass") r = (await FIN_LOCAL.reclassOver(inv, { kind: String(pl.kind || ""), amount: pl.amount, invoices: Array.isArray(pl.invoices) ? pl.invoices.slice(0, 20) : [] })).objects;
      else if (op === "unbook" && (FIN_LOCAL.get("CheckAccountTransaction", tx) || {}).mollieRefund) r = (await FIN_LOCAL.mollieRefundUndo(tx)).objects;   /* Mollie-Zahlung mit Erstattung: beide Seiten zusammen lösen */
      else if (op === "unbook") { r = (await FIN_LOCAL.unbook(inv, tx, { reason: "Zahlung gelöst (Cockpit)" })).objects; await FIN_PROP.noteUnbook(tx, inv).catch(() => {}); }
      else if (op === "writeoff") r = (await FIN_LOCAL.writeOff(inv, { date: pl.date, reason: pl.reason })).objects;   /* Forderungsausfall (z. B. Konkurs): ohne Zahlung erledigt */
      else if (op === "writeoffundo") r = (await FIN_LOCAL.writeOffUndo(inv)).objects;
      else if (op === "autoundo") r = await FIN_PROP.autoUndo(String(pl.id || ""));
      else if (op === "refundundo") r = (await FIN_LOCAL.refundUndo(tx)).objects;
      else if (op === "creditrefundundo" && (FIN_LOCAL.get("CheckAccountTransaction", tx) || {}).mollieRefund) r = (await FIN_LOCAL.mollieRefundUndo(tx)).objects;
      else if (op === "creditrefundundo") r = (await FIN_LOCAL.creditRefundUndo(tx)).objects;
      else return J(400, { ok: false, error: "unbekannte Aktion" });
      SEV_CACHE.at = 0; STEUER_CACHE.at = 0; IM_CACHE.at = 0; VM_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale();
      return J(200, { ok: true, op, result: r && r.invoice ? { invoiceId: String(r.invoice.id), nr: r.invoice.invoiceNumber || "", paid: +r.invoice.paidAmount || 0, status: +r.invoice.status || 0, made: r.made || undefined, freed: r.freed || undefined } : (r && r.id ? { id: String(r.id) } : true) });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // Korrekturbuchung auf einem Konto (z. B. doppelt importierter Umsatz): Gegenbuchung statt Löschen – nachvollziehbar, kein Einfluss auf Gewinn/Steuer
  if (p === "/admin/api/fin/correction" && req.method === "POST") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung" });
      const pl = await sevBody(req, 4000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      await FIN_LOCAL.load(); const ref = FIN_LOCAL.get("CheckAccountTransaction", pl.refTx); if (!ref) return J(404, { ok: false, error: "Bezugsumsatz nicht gefunden" });
      if (ref.correctedBy) return J(400, { ok: false, error: "Schon korrigiert" });
      const amt = -(+ref.amount || 0), day = String(ref.valueDate || "").slice(0, 10);
      const r = await FIN_LOCAL.request("POST", "/CheckAccountTransaction", { body: { checkAccount: ref.checkAccount, status: "400", transitWith: "korrektur", valueDate: ref.valueDate, entryDate: new Date().toISOString(), amount: amt.toFixed(2), payeePayerName: "Korrektur", paymtPurpose: String(pl.reason || "Korrektur: doppelt übernommener Umsatz") + " (" + day + ", " + (+ref.amount).toFixed(2) + " €, Umsatz " + ref.id + ")", correctionOf: String(ref.id) } });
      ref.correctedBy = String(r.objects.id); ref.correctionNote = String(pl.reason || "doppelt übernommen").slice(0, 200); await FIN_LOCAL.save("CheckAccountTransaction", ref);
      SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
      return J(200, { ok: true, id: r.objects.id });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // Zahlungsaufträge: Rückkehr aus George (Freigabe/Abbruch) → Status holen → zurück ins Cockpit (Finanzen → Zahlungen)
  if (p === "/admin/api/fin/pay/callback") {
    let st = "fehler";
    try { const o = await FIN_PAY.callback(String(u.searchParams.get("state") || "").slice(0, 80), u.searchParams.get("error") || "", String(u.searchParams.get("error_description") || "").slice(0, 200)); st = o.status; } catch (e) { console.error("Zahlung-Rückkehr:", e.message); }
    return send(res, 302, "", "text/plain", { Location: "/admin?zahlung=" + encodeURIComponent(st) + "#geld" });
  }
  if (p === "/admin/api/fin/pay") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (req.method === "GET") return J(200, Object.assign({ ok: true }, await FIN_PAY.list()));
      const pl = await sevBody(req, 40000), id = String(pl.id || "").slice(0, 60);
      if (pl.op === "save") return J(200, { ok: true, order: FIN_PAY.save(pl.order || {}) });
      if (pl.op === "delete" && pl.confirm === true) { FIN_PAY.remove(id); return J(200, { ok: true }); }
      if (pl.op === "paid") return J(200, { ok: true, order: FIN_PAY.setPaid(id, pl.on !== false) });
      if (pl.op === "link") return J(200, { ok: true, order: FIN_PAY.linkVoucher(id, String(pl.voucherId || "")) });
      if (pl.op === "qr") return J(200, Object.assign({ ok: true }, await FIN_PAY.qr(id)));
      if (pl.op === "sepa") return J(200, Object.assign({ ok: true }, FIN_PAY.sepa((Array.isArray(pl.ids) ? pl.ids : []).map(x => String(x).slice(0, 60)).slice(0, 100))));
      if (pl.op === "bank" && pl.confirm === true) { if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung" }); return J(200, Object.assign({ ok: true }, await FIN_PAY.toBank(id, ORIGIN + "/admin/api/fin/pay/callback"))); }
      if (pl.op === "extract") {   // KI liest Überweisungsdaten aus einem Mail-Anhang (mail.uid + index) oder dem Mailtext
        const m = pl.mail || {}, info = { subject: m.subject, from: m.from, fromName: m.fromName, date: m.date };
        const att = m.uid && m.index != null ? { account: String(m.account || ""), folder: String(m.folder || "INBOX"), uid: parseInt(m.uid, 10) || 0, index: parseInt(m.index, 10) || 0, filename: String(m.filename || "") } : null;
        const x = await KI.extractPayment(att, info, String(pl.text || "").slice(0, 40000), FIN_STATE.firm && FIN_STATE.firm.iban);
        return J(200, { ok: true, x });
      }
      return J(400, { ok: false, error: "unbekannte Aktion" });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/fin/ebank/callback") {
    try { if (u.searchParams.get("error")) throw new Error(u.searchParams.get("error_description") || u.searchParams.get("error")); await FIN_EBANK.finish(u.searchParams.get("code") || "", u.searchParams.get("state") || ""); FIN_EBANK.sync().then(() => { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); }).catch(e => console.error("Bank:", e.message));
      return send(res, 302, "", "text/plain", { Location: "/admin#bank-verbunden" }); }
    catch (e) { return send(res, 302, "", "text/plain", { Location: "/admin#bank-fehler=" + encodeURIComponent(String(e.message || e).slice(0, 160)) }); }
  }
  if (p === "/admin/api/fin/ebank") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (req.method === "GET") return J(200, Object.assign({ ok: true, local: FIN_STATE.local }, await FIN_EBANK.status()));
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung verfügbar" });
      const pl = await sevBody(req, 2000);
      if (pl.op === "banks") return J(200, { ok: true, banks: await FIN_EBANK.banks(pl.country) });
      if (pl.op === "start") return J(200, Object.assign({ ok: true }, await FIN_EBANK.start({ bank: String(pl.bank || "").slice(0, 120) || undefined, country: String(pl.country || "AT").slice(0, 2), psu: pl.psu, redirect: ORIGIN + "/admin/api/fin/ebank/callback" })));
      if (pl.op === "disconnect") return J(200, Object.assign({ ok: true }, await FIN_EBANK.disconnect(String(pl.bank || ""))));
      if (pl.op === "rename") { const nm = String(pl.name || "").trim().slice(0, 60); if (!nm) return J(400, { ok: false, error: "Name fehlt" }); await FIN_LOCAL.request("PUT", "/CheckAccount/" + encodeURIComponent(String(pl.id || "")), { body: { name: nm } }); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return J(200, { ok: true }); }
      if (pl.op === "check") return J(200, { ok: true, result: await FIN_EBANK.check(/^\d{4}-\d{2}-\d{2}$/.test(pl.from || "") ? pl.from : new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10)) });
      if (pl.op === "sync" && pl.confirm === true) { const r = await FIN_EBANK.sync(); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return J(200, { ok: true, result: r }); }
      return J(400, { ok: false, error: "unbekannte Aktion" });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/fin/paypal") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (req.method === "GET") return J(200, Object.assign({ ok: true, local: FIN_STATE.local }, FIN_PAYPAL.status()));
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung verfügbar" });
      const pl = await sevBody(req, 2000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      const r = await FIN_PAYPAL.sync(); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
      return J(200, { ok: true, result: r });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/fin/mollie") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (req.method === "GET") { const y = u.searchParams.get("year"); return J(200, Object.assign({ ok: true, local: FIN_STATE.local, summary: FIN_STATE.local ? (await FIN_LOCAL.load(), FIN_MOLLIE.summary(y ? y + "-01-01" : null, y ? y + "-12-31" : null)) : [] }, FIN_MOLLIE.status())); }
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung (Finanzen → Firma & Einstellungen) verfügbar" });
      const pl = await sevBody(req, 2000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      if (pl.op === "passthrough") { const r = await FIN_MOLLIE.passthrough(String(pl.party || ""), pl.accountId); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return J(200, { ok: true, result: r }); }
      const r = await FIN_MOLLIE.sync({ since: /^\d{4}-\d{2}-\d{2}$/.test(pl.since || "") ? pl.since : undefined, resetSince: /^\d{4}-\d{2}-\d{2}$/.test(pl.resetSince || "") ? pl.resetSince : undefined }); r.rules = await FIN_RULES.run().catch(() => ({ done: 0 })); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
      return J(200, { ok: true, result: r });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/fin/dunning") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung verfügbar" });
      await FIN_LOCAL.load(); const st = await dunState();
      const view = () => ({ ok: true, settings: st.settings, proposals: dunProposals(st), log: st.log.slice(0, 20), lastRun: st.lastRun || null });
      if (req.method === "GET") return J(200, view());
      const pl = await sevBody(req, 20000), op = String(pl.op || "");
      if (op === "settings") { const P = pl.settings || {}, S = st.settings, n = (v, d, mx) => { const x = parseFloat(String(v == null ? "" : v).replace(",", ".")); return isFinite(x) ? Math.max(0, Math.min(mx, Math.round(x * 100) / 100)) : d; };
        if ("enabled" in P) S.enabled = !!P.enabled; S.mode = "suggest";   // „automatisch senden“ gibt es nicht mehr – immer Freigabe
        if (Array.isArray(P.days)) S.days = [0, 1, 2].map(i => Math.round(n(P.days[i], S.days[i], 365))); if (Array.isArray(P.ttp)) S.ttp = [0, 1, 2].map(i => Math.max(1, Math.round(n(P.ttp[i], S.ttp[i], 90))));
        ["b2bFees", "b2cFees"].forEach(k => { if (Array.isArray(P[k])) S[k] = [0, 1, 2].map(i => n(P[k][i], S[k][i], 200)); });
        await FIN.setMeta("dunning", st); return J(200, view()); }
      if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      if (op === "skip") { const pr = dunProposals(st).find(x => x.id === String(pl.id)); if (pr) st.skip[pr.id] = pr.level; await FIN.setMeta("dunning", st); return J(200, view()); }
      if (op === "nodunning") { const o = FIN_LOCAL.get("Invoice", String(pl.id)); if (!o) throw new Error("Rechnung nicht gefunden"); o.noDunning = pl.on !== false; await FIN_LOCAL.save("Invoice", o); SEV_CACHE.at = 0; return J(200, view()); }
      if (op === "approve" || op === "approveAll") { const pr = dunProposals(st), ids = op === "approve" ? [String(pl.id)] : (Array.isArray(pl.ids) ? pl.ids.map(String) : pr.filter(x => !x.hint).map(x => x.id));
        const r = await dunSend(st, pr.filter(x => ids.indexOf(x.id) > -1)); return J(200, Object.assign(view(), { result: r })); }
      return J(400, { ok: false, error: "unbekannte Aktion" });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // Festschreiben wie sevDesk: Zeitraum + Dokumentarten (nicht umkehrbar) und Einstellung „automatisch bei Fertigstellung“
  if (p === "/admin/api/fin/enshrine" || p === "/admin/api/fin/settings") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung (Umstieg) verfügbar" });
      if (req.method === "GET") { const st = FIN_LOCAL.get("FinSetting", "1") || {}; const open = {}; [["Invoice", "invoiceDate", 200], ["Voucher", "voucherDate", 100], ["CreditNote", "creditNoteDate", 200], ["CheckAccountTransaction", "valueDate", 200]].forEach(([t, f, m]) => { const l = FIN_LOCAL.all(t).filter(o => !o.enshrined && (+o.status || 0) >= m); open[t] = { count: l.length, oldest: l.map(o => String(o[f] || "").slice(0, 10)).filter(Boolean).sort()[0] || null }; }); return J(200, { ok: true, autoEnshrine: st.autoEnshrine !== false, open }); }
      const pl = await sevBody(req, 20000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      const r = p === "/admin/api/fin/settings" ? await FIN_LOCAL.request("POST", "/Fin/settings", { body: { autoEnshrine: pl.autoEnshrine !== false } }) : await FIN_LOCAL.request("POST", "/Fin/enshrinePeriod", { body: { from: pl.from, to: pl.to, types: pl.types } });
      SEV_CACHE.at = 0; return J(200, { ok: true, result: r.objects });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/fin/mode" || p === "/admin/api/fin/firm") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (req.method === "GET") return J(200, { ok: true, local: FIN_STATE.local, firm: FIN_STATE.firm || null });
      const pl = await sevBody(req, 20000);
      if (p === "/admin/api/fin/firm") { const f = {}; ["name", "owner", "street", "zip", "city", "country", "phone", "email", "web", "bank", "iban", "bic", "kochduBank", "kochduIban", "kochduBic", "uid", "taxNumber", "court", "contactPerson"].forEach(k => { f[k] = String(pl[k] || "").slice(0, 200); }); await FIN.setMeta("firm", f); FIN_STATE.firm = f; return J(200, { ok: true, firm: f }); }
      return J(410, { ok: false, error: "Umschalten gibt es nicht mehr – die Buchhaltung läuft nur noch im Cockpit" });
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/fin/bank-import" && req.method === "POST") {   // Kontoauszug (CAMT/CSV/JSON) einlesen; preview:true = nur prüfen
    try {
      const pl = await sevBody(req, 15000000);
      const parsed = FIN_BANK.parse(pl.content || "", pl.filename || "");
      if (!parsed.items.length) return send(res, 200, JSON.stringify({ ok: false, error: "In der Datei wurden keine Umsätze erkannt (" + parsed.format + "). Bitte CAMT.053 (XML) oder CSV aus George exportieren." }), TYPES[".json"]);
      if (!pl.preview && pl.confirm !== true) return send(res, 400, JSON.stringify({ ok: false, error: "Bestätigung fehlt" }), TYPES[".json"]);
      const r = await FIN_LOCAL.importBank(pl.accountId, parsed.items, FIN_BANK.hash, !!pl.preview);
      if (!pl.preview && FIN_STATE.local) { r.mollieLinked = await FIN_MOLLIE.relink().catch(() => 0); r.rules = await FIN_RULES.run().catch(() => ({ done: 0 })); }   // Mollie-Auszahlungen mit neuen Bankumsätzen verknüpfen
      if (!pl.preview) { SEV_CACHE.at = 0; if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale(); }
      return send(res, 200, JSON.stringify(Object.assign({ ok: true, format: parsed.format, preview: !!pl.preview, local: FIN_STATE.local }, r)), TYPES[".json"]);
    } catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/fin/compare" && req.method === "GET" && !FIN_STATE.local) {   // Gegenprobe: gleiche Kennzahlen aus sevDesk und aus den eigenen Daten
    try {
      await FIN_LOCAL.load(true);
      const today = viennaToday(), yr = today.slice(0, 4);
      const pull = async (get, all) => {
        const inv = await all("/Invoice"), vou = await all("/Voucher"), tx = await all("/CheckAccountTransaction"), acc = ((await get("/CheckAccount", { limit: 100 })).objects || []).slice().sort((a, b) => (+a.id) - (+b.id));
        const st = o => parseInt(o.status, 10) || 0, g = o => +o.sumGross || 0;
        const open = inv.filter(o => o.invoiceType !== "MA" && o.invoiceType !== "WKR" && (st(o) === 200 || st(o) === 750)).reduce((a, o) => a + Math.max(0, g(o) - (+o.paidAmount || 0)), 0);
        const rev = inv.filter(o => (st(o) >= 200) && String(o.invoiceDate || "").slice(0, 4) === yr && o.invoiceType !== "MA").reduce((a, o) => a + (o.invoiceType === "SR" ? -Math.abs(g(o)) : g(o)), 0);
        const out = [["Rechnungen (Anzahl)", inv.length], ["Offene Rechnungen (Summe)", open.toFixed(2)], ["Umsatz " + yr + " brutto", rev.toFixed(2)], ["Belege (Anzahl)", vou.length],
          ["Belege " + yr + " brutto", vou.filter(o => String(o.voucherDate || "").slice(0, 4) === yr && st(o) >= 100).reduce((a, o) => a + g(o), 0).toFixed(2)], ["Bankumsätze (Anzahl)", tx.length], ["Bankumsätze offen", tx.filter(o => st(o) === 100).length]];
        for (const a of acc) { const b = await get("/CheckAccount/" + a.id + "/getBalanceAtDate", { date: today }); out.push(["Saldo " + (a.name || a.id), (+((b && b.objects) || 0)).toFixed(2)]); }
        return out;
      };
      const remote = await pull((pth, q) => sevRemote("GET", pth, { query: q }), (pth) => sevAll(pth, {}, 200000));
      const L = (pth, q) => FIN_LOCAL.request("GET", pth, { query: q });
      const local = await pull(L, async (pth) => { const r = await L(pth, { limit: 1000000 }); return r.objects || []; });
      const rows = remote.map((r, i) => ({ label: r[0], remote: String(r[1]), local: String(local[i] ? local[i][1] : "—"), ok: local[i] && String(local[i][1]) === String(r[1]) }));
      return send(res, 200, JSON.stringify({ ok: true, rows }), TYPES[".json"], { "Cache-Control": "no-store" });
    } catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p.indexOf("/admin/api/fin/") === 0) return FIN.handle(req, res, u, p, send, (r) => sevBody(r, 20000));
  if (p.indexOf("/admin/api/sev/") === 0) {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    const force = u.searchParams.get("force") === "1";
    try {
      if (p === "/admin/api/sev/invoice" && req.method === "GET") { const d = await SEV_OPS.invoiceDetail(u.searchParams.get("id")); const b2b = await contactB2B(d.contact && d.contact.id);
        if (d && d.open > 0.005) { await molliePaidMap(); const mp = molliePaidOf(d.nr, d.open); if (mp) d.mpaid = mp; }
        if (u.searchParams.get("kind") === "reminder" && FIN_STATE.local && FIN_LOCAL.reminderHistory) { await FIN_LOCAL.load(); const rf = String(u.searchParams.get("ref") || ""); d.reminderHistory = FIN_LOCAL.reminderHistory(d.id).filter(x => !rf || x.nr !== rf); }
        return J(200, Object.assign({ ok: true, mail: SEV_OPS.mailDefaults(d, u.searchParams.get("kind") || "", u.searchParams.get("ref") || "") }, d, { b2b })); }
      if (p === "/admin/api/sev/invoice-op" && req.method === "POST") { const pl = await sevBody(req), r = await SEV_OPS.invoiceOp(pl);
        if (pl.op === "cancel") kochduFreshSoon();   // kochdu-Monatsrechnung storniert → Statistik frisch laden, Monat wieder abrechenbar
        return J(200, Object.assign({ ok: true }, r)); }
      if (p === "/admin/api/sev/bank" && req.method === "GET") return sendGz(req, res, 200, JSON.stringify(await SEV_OPS.bankOpen(force)), TYPES[".json"], { "Cache-Control": "no-store" });
      if (req.method === "POST" && typeof VM_CACHE !== "undefined") { VM_CACHE.at = 0; if (typeof IM_CACHE !== "undefined") IM_CACHE.at = 0; }   // Beleg/Zahlung geändert → Abgleich neu
      if (p === "/admin/api/sev/bank-op" && req.method === "POST") { const pl = await sevBody(req);
        // Geldtransit von Hand: zwei offene Umsätze (gleicher Betrag, verschiedene eigene Konten) miteinander verbinden
        if (pl.op === "transit" && FIN_STATE.local) { if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" }); await FIN_LOCAL.load(); const a = FIN_LOCAL.get("CheckAccountTransaction", String(pl.txId || "")), b2 = FIN_LOCAL.get("CheckAccountTransaction", String(pl.withTxId || ""));
          if (!a || !b2 || Math.abs((+a.amount || 0) + (+b2.amount || 0)) > 0.005 || String((a.checkAccount || {}).id) === String((b2.checkAccount || {}).id)) return J(200, { ok: false, error: "Umsätze passen nicht zusammen (Betrag/Konto)" });
          await FIN_LOCAL.pairApply(a.id, b2.id); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return J(200, { ok: true }); }
        // Geldtransit-Dialog: passende Gegenbuchungen (anderes eigenes Konto, gleicher Betrag mit umgekehrtem Vorzeichen, ±21 Tage), Kasse, Konto außerhalb des Cockpits, aufheben
        if (/^transit-(cands|cash|ext|undo)$/.test(String(pl.op || "")) && FIN_STATE.local) {
          await FIN_LOCAL.load(); const t = FIN_LOCAL.get("CheckAccountTransaction", String(pl.txId || "")); if (!t) return J(200, { ok: false, error: "Umsatz nicht gefunden" });
          const accOf = x => String((x.checkAccount || {}).id || ""), day = x => String(x.valueDate || "").slice(0, 10), amt = +t.amount || 0, done = () => { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return J(200, { ok: true }); };
          const cashAcc = FIN_LOCAL.all("CheckAccount").find(a => FIN_LOCAL.isCash(a.id) && String(a.status) !== "0");
          if (pl.op === "transit-cands") {
            const accs = FIN_LOCAL.all("CheckAccount"), nm = id => (accs.find(a => String(a.id) === id) || {}).name || "Konto";
            const c = FIN_LOCAL.all("CheckAccountTransaction").filter(x => x !== t && String(x.status) === "100" && !x.transitWith && accOf(x) !== accOf(t) && Math.abs((+x.amount || 0) + amt) < 0.005 && Math.abs(Date.parse(day(x)) - Date.parse(day(t))) <= 21 * 864e5)
              .sort((x, y) => Math.abs(Date.parse(day(x)) - Date.parse(day(t))) - Math.abs(Date.parse(day(y)) - Date.parse(day(t))))
              .slice(0, 20).map(x => ({ id: String(x.id), date: day(x), amount: +x.amount, account: nm(accOf(x)), name: String(x.payeePayerName || ""), purpose: String(x.paymtPurpose || "").slice(0, 120) }));
            return J(200, { ok: true, cands: c, cash: cashAcc && accOf(t) !== String(cashAcc.id) ? { id: String(cashAcc.id), name: cashAcc.name || "Kasse", balance: FIN_LOCAL.cashBalance(cashAcc.id) } : null });
          }
          if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
          if (pl.op === "transit-undo") {
            if (t.refundPair) { await FIN_LOCAL.refundUndo(t.id); return done(); }
            if (t.mollieRefund) { await FIN_LOCAL.mollieRefundUndo(t.id); return done(); }
            const w = String(t.transitWith || ""), o = /^\d+$|^[\w-]{6,}$/.test(w) && FIN_LOCAL.get("CheckAccountTransaction", w);
            if (!w || ["erledigt", "durchlaufend", "korrektur", "opening"].indexOf(w) > -1) return J(200, { ok: false, error: "Kein Geldtransit" });
            t.status = "100"; delete t.transitWith; delete t.transitNote; await FIN_LOCAL.save("CheckAccountTransaction", t);
            if (o && String(o.transitWith) === String(t.id)) { o.status = "100"; delete o.transitWith; await FIN_LOCAL.save("CheckAccountTransaction", o); }
            return done();
          }
          if (String(t.status) !== "100" || t.transitWith) return J(200, { ok: false, error: "Umsatz ist nicht mehr offen" });
          if (pl.op === "transit-ext") { t.status = "400"; t.transitWith = "extern"; t.transitNote = String(pl.note || "eigenes Konto außerhalb des Cockpits").slice(0, 120); await FIN_LOCAL.save("CheckAccountTransaction", t); return done(); }
          // Bank ↔ Kasse: Kassenbuchung mit umgekehrtem Vorzeichen am selben Tag anlegen und verbinden (Bestand darf nie negativ werden)
          if (!cashAcc) return J(200, { ok: false, error: "Es gibt noch keine Kasse – zuerst unter Bank & Kasse › Kassenbuch anlegen." });
          const d = day(t), ca = Math.round(-amt * 100) / 100, cd = FIN_LOCAL.all("CheckAccountTransaction").filter(x => accOf(x) === String(cashAcc.id)).map(day).filter(k => k >= d);
          for (const k of [d].concat(cd)) if (FIN_LOCAL.cashBalance(cashAcc.id, k) + ca < -0.004) return J(200, { ok: false, error: "Kassenbestand würde am " + k.split("-").reverse().join(".") + " negativ werden." });
          const ctx = { valueDate: t.valueDate, entryDate: new Date().toISOString(), amount: ca.toFixed(2), paymtPurpose: (ca > 0 ? "Bargeldbehebung " : "Bareinzahlung ") + (t.payeePayerName || "Bank"), payeePayerName: "Geldtransit", checkAccount: { id: String(cashAcc.id), objectName: "CheckAccount" }, status: "100", cashLocked: new Date().toISOString(), cashKind: "transit" };
          const cr = await FIN_LOCAL.request("POST", "/CheckAccountTransaction", { body: ctx }); await FIN_LOCAL.pairApply(t.id, String(cr.objects.id)); return done();
        }
        return J(200, await SEV_OPS.bankOp(pl)); }
      if (p === "/admin/api/sev/vouchers" && req.method === "GET") return sendGz(req, res, 200, JSON.stringify(await SEV_OPS.vouchers(u.searchParams.get("year"), force)), TYPES[".json"], { "Cache-Control": "no-store" });
      if (p === "/admin/api/sev/voucher-op" && req.method === "POST") return J(200, await SEV_OPS.voucherOp(await sevBody(req)));
      // Belegdatei an einen bestehenden Beleg ohne Datei anhängen (Simon 30.11.2026: Rechnungen aus Online-Konten nachreichen) – { id, filename, data: base64 }, nie überschreiben
      if (p === "/admin/api/sev/voucher-doc" && req.method === "POST") {
        if (!FIN_STATE.local) return J(200, { ok: false, error: "Nur mit der eigenen Buchhaltung" });
        const pl = await sevBody(req, 22 * 1024 * 1024); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
        await FIN_LOCAL.load(); const v = FIN_LOCAL.get("Voucher", String(pl.id || "")); if (!v) return J(200, { ok: false, error: "Beleg nicht gefunden" });
        if (v.document && pl.replace !== true) return J(200, { ok: false, error: "Der Beleg hat schon eine Datei" });
        const buf = Buffer.from(String(pl.data || "").replace(/^data:[^,]*,/, ""), "base64"), name = String(pl.filename || "Beleg.pdf").replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 120);
        const h = buf.slice(0, 4).toString("latin1"), type = h === "%PDF" ? "application/pdf" : buf[0] === 0x89 ? "image/png" : buf[0] === 0xff && buf[1] === 0xd8 ? "image/jpeg" : "";
        if (!type || buf.length < 100 || buf.length > 20 * 1024 * 1024) return J(200, { ok: false, error: "Bitte eine PDF-, JPG- oder PNG-Datei (max. 20 MB)" });
        await FIN_LOCAL.attachDoc(v.id, { buf, type, name }, { upload: true, filename: name, at: new Date().toISOString() });
        SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
        return J(200, { ok: true });
      }
      if (p === "/admin/api/sev/voucher-doc" && req.method === "GET") {
        const d = await SEV_OPS.voucherDoc(u.searchParams.get("id"));
        // Dateityp aus den ersten Bytes (übernommene Dateien kamen teils als „octet-stream“ ohne Endung → iPhone konnte sie nicht anzeigen)
        const sniff = b => { const h = b.slice(0, 12); if (h.slice(0, 4).toString() === "%PDF") return ["application/pdf", ".pdf"]; if (h[0] === 0x89 && h.slice(1, 4).toString() === "PNG") return ["image/png", ".png"]; if (h[0] === 0xff && h[1] === 0xd8) return ["image/jpeg", ".jpg"]; if (h.slice(0, 4).toString() === "GIF8") return ["image/gif", ".gif"]; if (h.slice(0, 4).toString() === "RIFF" && h.slice(8, 12).toString() === "WEBP") return ["image/webp", ".webp"]; if (h.slice(4, 12).toString().indexOf("ftyphei") === 0 || /ftyp(heic|heix|mif1)/.test(h.slice(4, 12).toString())) return ["image/heic", ".heic"]; return null; };
        const sn = sniff(d.buf); if (sn) d.type = sn[0];
        let nm = String(d.name || "Beleg").replace(/[^\w.\- ]/g, "_"); if (sn && !/\.[a-z0-9]{2,5}$/i.test(nm)) nm += sn[1];
        // mit Versionskennung (?v=Dokument-ID) darf der Browser die Datei behalten – eine ersetzte Datei bekommt eine neue ID
        return send(res, 200, d.buf, d.type, { "Content-Disposition": (u.searchParams.get("dl") === "1" ? "attachment" : "inline") + '; filename="' + nm + '"', "Cache-Control": u.searchParams.get("v") ? "private, max-age=604800" : "private, no-store", "X-Content-Type-Options": "nosniff" });
      }
      if (p === "/admin/api/sev/transactions" && req.method === "GET") return sendGz(req, res, 200, JSON.stringify(await SEV_OPS.transactions(force)), TYPES[".json"], { "Cache-Control": "no-store" });
      if (p === "/admin/api/sev/creditnotes" && req.method === "GET") return sendGz(req, res, 200, JSON.stringify(await SEV_OPS.creditNotes()), TYPES[".json"], { "Cache-Control": "no-store" });
      if (p === "/admin/api/sev/contacts" && req.method === "GET") return sendGz(req, res, 200, JSON.stringify(await SEV_OPS.contacts(force)), TYPES[".json"], { "Cache-Control": "no-store" });
      if (p === "/admin/api/sev/contact" && req.method === "POST") return J(200, await SEV_OPS.contactSave(await sevBody(req)));
      if (p === "/admin/api/sev/parts" && req.method === "GET") return J(200, await SEV_OPS.parts(force));
      if (p === "/admin/api/sev/part" && req.method === "POST") return J(200, await SEV_OPS.partSave(await sevBody(req)));
    } catch (e) { return J(200, { ok: false, configured: e.status !== 503, error: String(e.message || e).slice(0, 300) }); }
    return J(404, { ok: false, error: "not_found" });
  }
  if (p === "/admin/api/sevdesk/raw" && req.method === "GET") {
    const path = String(u.searchParams.get("path") || "");
    if (!/^\/[A-Za-z][A-Za-z0-9\/_]*$/.test(path)) return send(res, 400, JSON.stringify({ error: "bad_path" }), TYPES[".json"]);
    const q = {}; u.searchParams.forEach((v, k) => { if (k !== "path") q[k] = v; });
    try { const j = await sev("GET", path, { query: q }); return send(res, 200, JSON.stringify(j), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, e.status || 500, JSON.stringify({ error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  // Kantineur-Betreiber (Simon 14.12.2026: Betreiberbereich ins Cockpit): Kantinen ansehen, bearbeiten, öffnen,
  // Zugänge, Gutscheine, System, Protokoll. Der Schlüssel (KANTINEUR_ADMIN_TOKEN) bleibt auf dem Server.
  if (p === "/admin/api/kantineur-admin" && req.method === "POST") {
    const J = (code, o) => send(res, code, typeof o === "string" ? o : JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    if (!KANTINEUR_ADMIN.token) return J(503, { ok: false, error: "Nicht eingerichtet – Railway-Variable KANTINEUR_ADMIN_TOKEN fehlt." });
    let payload; try { payload = await sevBody(req, 50000); } catch (e) { return J(400, { ok: false, error: "bad_json" }); }
    try {
      const r = await fetch(KANTINEUR_ADMIN.base + "/api/betreiber/v1", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + KANTINEUR_ADMIN.token, "X-Betreiber": "FS-Cockpit" }, body: JSON.stringify(payload || {}), signal: AbortSignal.timeout(30000) });
      const txt = await r.text();
      if (r.ok && payload && !/^(uebersicht|system|protokoll)$/.test(String(payload.aktion || ""))) forgetStats(KANTINEUR.url);
      return J(r.status, txt || "{}");
    } catch (e) { return J(502, { ok: false, error: "Kantineur nicht erreichbar" }); }
  }
  if (p.startsWith("/admin/api/kochdu/")) {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    if (!KOCHDU_ADMIN.token) return J(503, { ok: false, error: "Nicht eingerichtet – Railway-Variable KOCHDU_ADMIN_TOKEN fehlt (gleicher Wert wie COCKPIT_ADMIN_TOKEN bei kochdu)." });
    const sub = p.slice("/admin/api/kochdu/".length);
    if (sub.indexOf("..") > -1 || !KD_ALLOW.test(sub)) return J(404, { ok: false, error: "Unbekannte kochdu-Schnittstelle: " + sub });
    if (["GET", "POST", "PUT", "PATCH", "DELETE"].indexOf(req.method) < 0) return J(405, { ok: false, error: "method" });
    let body = null;
    if (req.method !== "GET") {
      try { body = await new Promise((ok, no) => { const ch = []; let n = 0; req.on("data", c => { n += c.length; if (n > 30e6) { no(new Error("zu groß")); req.destroy(); } else ch.push(c); }); req.on("end", () => ok(Buffer.concat(ch))); req.on("error", no); }); }
      catch (e) { return J(413, { ok: false, error: "Anfrage zu groß" }); }
    }
    const target = KOCHDU_ADMIN.base + "/api/" + sub + (u.search || "");
    const call = async (force) => { const tok = await kochduSession(force); const h = { "Cookie": "session=" + tok, "X-Betreiber": "FS-Cockpit", "Accept": req.headers["accept"] || "*/*" };
      if (req.headers["content-type"]) h["Content-Type"] = req.headers["content-type"];
      return fetch(target, { method: req.method, headers: h, body: body && body.length ? body : undefined, redirect: "manual", signal: AbortSignal.timeout(/^admin\/billing\/run/.test(sub) ? 310000 : 120000) }); };   // Rechnungslauf darf bei kochdu bis 300 s dauern
    try {
      let r = await call(false);
      if (r.status === 401) r = await call(true);   // Sitzung abgelaufen/gelöscht: einmal neu anmelden
      const buf = Buffer.from(await r.arrayBuffer()), extra = { "Cache-Control": "no-store" };
      const cd = r.headers.get("content-disposition"); if (cd) extra["Content-Disposition"] = cd;
      if (req.method !== "GET" && r.ok) forgetStats(KOCHDU.url);
      return send(res, r.status, buf, r.headers.get("content-type") || "application/octet-stream", extra);
    } catch (e) { return J(e.status || 502, { ok: false, error: String(e.message || "kochdu nicht erreichbar").slice(0, 300) }); }
  }
  if (p === "/admin/api/kantineur-export" && req.method === "GET") {
    const id = String(u.searchParams.get("id") || "");
    if (!KANTINEUR_ADMIN.token || !/^[a-z0-9]{10,40}$/i.test(id)) return send(res, 400, "Ungültig", "text/plain");
    try {
      const r = await fetch(KANTINEUR_ADMIN.base + "/api/betreiber/export/" + id, { headers: { "Authorization": "Bearer " + KANTINEUR_ADMIN.token, "X-Betreiber": "FS-Cockpit" }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) return send(res, r.status, await r.text(), "text/plain; charset=utf-8");
      const buf = Buffer.from(await r.arrayBuffer());
      return send(res, 200, buf, "application/zip", { "Content-Disposition": r.headers.get("content-disposition") || 'attachment; filename="kantine.zip"', "Cache-Control": "no-store" });
    } catch (e) { return send(res, 502, "Kantineur nicht erreichbar", "text/plain; charset=utf-8"); }
  }
  if (p === "/admin/api/kochdu-contacts" && req.method === "POST") {   // ?dry=1 = nur zeigen, was ergänzt würde
    try { return send(res, 200, JSON.stringify(await kochduContactSync(u.searchParams.get("dry") === "1")), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 502, JSON.stringify({ ok: false, error: String(e && e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/kochdu-settle" && req.method === "POST") {
    if (!KOCHDU.token) return send(res, 503, JSON.stringify({ error: "kochdu_not_configured" }), TYPES[".json"]);
    let body = "";
    req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
    req.on("end", async () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ error: "bad_json" }), TYPES[".json"]); }
      // „neu abrechnen“ nur an ein kochdu, das billMonth kennt (Statistik mit months[]/billing) – ein altes kochdu speichert jede
      // unbekannte Aktion als „Verrechnung von Hand“ (CONTRACT-fs-order §2)
      if (payload && payload.action === "billMonth") { const st = await kochduStats(viennaToday().slice(0, 4)).catch(() => null);
        if (!st || !(st.billing || (st.restaurants || []).some(r => Array.isArray(r.months)))) return send(res, 409, JSON.stringify({ ok: false, error: "unknown_action" }), TYPES[".json"]); }
      try {
        const r = await fetch(KOCHDU.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ token: KOCHDU.token }, payload)), signal: AbortSignal.timeout(20000) });
        const txt = await r.text();
        if (r.ok) { forgetStats(KOCHDU.url); if (payload && payload.action === "billMonth" && payload.dry === false) kochduFreshSoon(); }   // nach „neu abrechnen“ mit fresh=1 laden
        return send(res, r.status, txt, TYPES[".json"]);
      } catch (e) { return send(res, 502, JSON.stringify({ error: "kochdu_settle_failed" }), TYPES[".json"]); }
    });
    return;
  }
  if (p === "/admin/api/blitz-pay" && req.method === "POST") {
    if (!BLITZ.token) return send(res, 503, JSON.stringify({ error: "blitz_not_configured" }), TYPES[".json"]);
    let body = "";
    req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
    req.on("end", async () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ error: "bad_json" }), TYPES[".json"]); }
      try {
        const r = await fetch(BLITZ.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: BLITZ.token, id: payload.id, paid: !!payload.paid }), signal: AbortSignal.timeout(20000) });
        const txt = await r.text();
        if (r.ok) forgetStats(BLITZ.url);
        return send(res, r.status, txt, TYPES[".json"]);
      } catch (e) { return send(res, 502, JSON.stringify({ error: "blitz_pay_failed" }), TYPES[".json"]); }
    });
    return;
  }
  // ---- Blitzdings-Admin im Cockpit (Simon 14.12.2026): /admin/api/blitzdings/admin[?view=…] (GET/POST) und …/admin/gallery?category= (Upload)
  //      → Blitzdings /api/cockpit/admin… mit x-api-token (BLITZDINGS_COCKPIT_TOKEN bzw. Statistik-Token); Token bleibt am Server ----
  if (p.indexOf("/admin/api/blitzdings/") === 0) {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    if (!BLITZ_COCKPIT.token) return J(503, { ok: false, error: "Nicht eingerichtet – Railway-Variable BLITZDINGS_COCKPIT_TOKEN fehlt" });
    const sub = p.slice("/admin/api/blitzdings/".length);
    if (sub !== "admin" && sub !== "admin/gallery") return J(404, { ok: false, error: "Unbekannte Blitzdings-Schnittstelle" });
    if (req.method !== "GET" && req.method !== "POST") return J(405, { ok: false, error: "method" });
    let body = null;
    if (req.method === "POST") {
      try { body = await new Promise((ok, no) => { const ch = []; let n = 0; req.on("data", c => { n += c.length; if (n > 26e6) { no(new Error("zu groß")); req.destroy(); } else ch.push(c); }); req.on("end", () => ok(Buffer.concat(ch))); req.on("error", no); }); }
      catch (e) { return J(413, { ok: false, error: "Datei zu groß (max. 25 MB)" }); }
    }
    const h = { "x-api-token": BLITZ_COCKPIT.token, Accept: "application/json" };
    if (req.headers["content-type"]) h["Content-Type"] = req.headers["content-type"];
    try {
      const r = await fetch(BLITZ_COCKPIT.base + "/" + sub + (u.search || ""), { method: req.method, headers: h, body: body && body.length ? body : undefined, redirect: "manual", signal: AbortSignal.timeout(req.method === "GET" ? 30000 : 180000) });
      const buf = Buffer.from(await r.arrayBuffer());
      if (req.method !== "GET" && r.ok) forgetStats(BLITZ.url);
      return send(res, r.status, buf, r.headers.get("content-type") || TYPES[".json"], { "Cache-Control": "no-store" });
    } catch (e) { return J(502, { ok: false, error: e.name === "TimeoutError" ? "Blitzdings antwortet nicht (Zeitüberschreitung)" : "Blitzdings nicht erreichbar" }); }
  }
  // ---- Blitzdings: Verfügbarkeitskalender + Buchung anlegen (Proxy, Token bleibt am Server) ----
  if (p.indexOf("/admin/api/blitz/") === 0) {
    if (!BLITZ_COCKPIT.token) return send(res, 503, JSON.stringify({ ok: false, error: "blitz_not_configured" }), TYPES[".json"]);
    const J = (r) => send(res, r.status, JSON.stringify(r.json), TYPES[".json"], { "Cache-Control": "no-store" });
    const isoQ = (k) => { const v = String(u.searchParams.get(k) || ""); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""; };
    if (p === "/admin/api/blitz/availability" && req.method === "GET") {
      const from = isoQ("from"), to = isoQ("to");
      if (!from || !to) return send(res, 400, JSON.stringify({ ok: false, error: "from/to fehlen" }), TYPES[".json"]);
      return J(await blitzCockpit("GET", "/availability?from=" + from + "&to=" + to));
    }
    if (p === "/admin/api/blitz/catalog" && req.method === "GET") {
      if (BLITZ_CATALOG.data && u.searchParams.get("force") !== "1" && Date.now() - BLITZ_CATALOG.at < 300000) return send(res, 200, JSON.stringify(BLITZ_CATALOG.data), TYPES[".json"], { "Cache-Control": "no-store" });
      const r = await blitzCockpit("GET", "/catalog");
      if (r.status === 200 && r.json && r.json.ok) BLITZ_CATALOG = { at: Date.now(), data: r.json };
      return J(r);
    }
    if (req.method !== "POST") return send(res, 405, JSON.stringify({ ok: false, error: "method" }), TYPES[".json"]);
    let pl; try { pl = await sevBody(req, 50000); } catch (e) { return send(res, 400, JSON.stringify({ ok: false, error: String(e.message || e) }), TYPES[".json"]); }
    let r;
    // Kundenmail nur auf ausdrückliche Wahl: Blitzdings würde ohne Angabe eine Buchungsbestätigung senden (Wunsch Simon 28.10.2026)
    if (p === "/admin/api/blitz/bookings") r = await blitzCockpit("POST", "/bookings", Object.assign({}, pl, { customerMail: ["confirmation", "offer", "none"].indexOf(pl.customerMail) > -1 ? pl.customerMail : "none" }));
    else if (p === "/admin/api/blitz/booking-status") {
      const id = String(pl.id || ""); if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return send(res, 400, JSON.stringify({ ok: false, error: "bad_id" }), TYPES[".json"]);
      const tc = pl.totalCents != null ? Math.round(+pl.totalCents) : undefined; if (tc !== undefined && !(tc >= 0 && tc <= 1e7)) return send(res, 400, JSON.stringify({ ok: false, error: "bad_amount" }), TYPES[".json"]);
      r = await blitzCockpit("PATCH", "/bookings/" + encodeURIComponent(id), { status: pl.status || undefined, paymentStatus: pl.paymentStatus || undefined, totalCents: tc, allowOverlap: !!pl.allowOverlap });   // totalCents: Betrag an Sammelrechnung angleichen
    }
    else if (p === "/admin/api/blitz/booking-invoice") {   // Cockpit-Rechnungen an Blitzdings melden (Bestand per Klick, Nachholen)
      const list = (Array.isArray(pl.items) ? pl.items : [pl]).slice(0, 300).filter(x => x && BLITZ_ID.test(String(x.bookingId || x.id || "")) && BLITZ_ID.test(String(x.invoiceId || "")));
      if (!list.length) return send(res, 400, JSON.stringify({ ok: false, error: "bad_items" }), TYPES[".json"]);
      list.forEach(x => blitzReportQueue(String(x.bookingId || x.id), String(x.invoiceId), String(x.nr || x.invoiceNr || ""), true));
      const results = await blitzReportFlush(true);
      r = { status: 200, json: { ok: true, results, reported: results.filter(x => x.ok).length, duplicates: results.filter(x => x.duplicate).length, queued: results.filter(x => x.queued).length } };
    }
    else if (p === "/admin/api/blitz/block") r = await blitzCockpit("POST", "/blocked", { date: pl.date, type: pl.type || null, reason: pl.reason || "" });
    else if (p === "/admin/api/blitz/unblock") {
      const id = String(pl.id || ""); if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return send(res, 400, JSON.stringify({ ok: false, error: "bad_id" }), TYPES[".json"]);
      r = await blitzCockpit("DELETE", "/blocked?id=" + encodeURIComponent(id));
    }
    else return send(res, 404, JSON.stringify({ ok: false, error: "not_found" }), TYPES[".json"]);
    // Neue/geänderte Buchung: Stats-Cache (Nächste Termine, Heute, Kalender) sofort verwerfen.
    if (r.status < 300) forgetStats(BLITZ.url);
    return J(r);
  }
  // ---- Einstellungen: Status der Verbindungen + Mail-Passwörter setzen ----
  if (p === "/admin/api/settings" && req.method === "GET") {
    // Kein Live-Abruf je Abfrage (der Dialog fragt alle 8 s): Mail-Konten und Verbindungen kommen aus der Verbindungs-Prüfung
    // (Mail höchstens alle 5 min; nach „Prüfen & speichern“ 4 min lang alle 10 s, damit „Wird verbunden …“ umspringt)
    if (MAIL.url && MAIL.token) { const cur = CONN.get("mail"); await CONN.check("mail", !cur || !cur.meta ? { maxAge: 0 } : Date.now() < MAIL_WATCH_UNTIL ? { maxAge: 10e3 } : {}).catch(() => null); }
    const mr = CONN.get("mail"), accounts = (mr && mr.meta && Array.isArray(mr.meta.accounts)) ? mr.meta.accounts : [];
    const integrations = CONN.list().map(x => ({ key: x.key, label: x.label, category: x.category, icon: x.icon, state: x.state, ok: x.state === "ok" || (x.state === "warn" && !x.pending), pending: !!x.pending, detail: x.detail, fix: x.fix, checkedAt: x.checkedAt }));
    const ic = icloudCfg();
    return send(res, 200, JSON.stringify({ accounts, integrations, connections: CONN.summary(), canSave: !!RW.token, icloud: { configured: !!(ic.user && ic.pass && ic.calUrl), user: ic.user, calName: ic.calName, calColor: ic.calColor } }), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  // ---- Privater iCloud-Kalender ----
  if (p === "/admin/api/private-cal" && req.method === "GET") {
    try { const d = await privateCalendar(u.searchParams.get("force") === "1"); return send(res, 200, JSON.stringify(d), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 500, JSON.stringify({ error: String(e && e.message || e) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/private-cal" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 100000) req.destroy(); });
    req.on("end", async () => {
      let pl; try { pl = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ ok: false, error: "bad_json" }), TYPES[".json"]); }
      try { const d = await privateCalWrite(String(pl.op || ""), pl); return send(res, 200, JSON.stringify({ ok: true, privateCal: d }), TYPES[".json"]); }
      catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e && e.message || e) }), TYPES[".json"]); }
    });
    return;
  }
  if (p === "/admin/api/settings/icloud" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
    req.on("end", async () => {
      let pl; try { pl = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ ok: false, error: "bad_json" }), TYPES[".json"]); }
      const action = String(pl.action || "discover");
      if (action === "disconnect") { icloudClear(); PRIV_CACHE = { at: 0, data: null, p: null }; PRIV_SHORT = { at: 0, data: null, p: null }; return send(res, 200, JSON.stringify({ ok: true }), TYPES[".json"]); }
      const cur = icloudCfg();
      const user = String(pl.user || cur.user || "").trim(), pass = String(pl.pass || "").replace(/\s+/g, "") || cur.pass;
      if (!user || !pass) return send(res, 400, JSON.stringify({ ok: false, error: "missing" }), TYPES[".json"]);
      try {
        const cals = await icloudDiscover(user, pass);
        if (action === "discover") return send(res, 200, JSON.stringify({ ok: true, calendars: cals.map(c => ({ url: c.url, name: c.name, color: c.color, writable: c.writable, shared: c.shared })) }), TYPES[".json"]);
        const pick = cals.find(c => c.url === pl.calUrl);
        if (!pick) return send(res, 400, JSON.stringify({ ok: false, error: "calendar_not_found" }), TYPES[".json"]);
        if (!icloudSave({ user, pass, calUrl: pick.url, calName: pick.name, calColor: pick.color })) return send(res, 500, JSON.stringify({ ok: false, error: "save_failed" }), TYPES[".json"]);
        PRIV_CACHE = { at: 0, data: null, p: null }; PRIV_SHORT = { at: 0, data: null, p: null };
        const d = await privateCalendar(true);
        return send(res, 200, JSON.stringify({ ok: true, calName: pick.name, privateCal: d }), TYPES[".json"]);
      } catch (e) {
        const msg = String(e && e.message || e);
        return send(res, 200, JSON.stringify({ ok: false, error: /login_failed/.test(msg) ? "login_failed" : "failed", detail: msg.slice(0, 160) }), TYPES[".json"]);
      }
    });
    return;
  }
  if (p === "/admin/api/settings/mail-account" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
    req.on("end", async () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ ok: false, error: "bad_json" }), TYPES[".json"]); }
      const key = String(payload.key || ""), pass = String(payload.pass || "").replace(/\s+/g, ""), login = String(payload.login || "").trim();
      if (!key || !pass) return send(res, 400, JSON.stringify({ ok: false, error: "missing" }), TYPES[".json"]);
      if (!RW.token) return send(res, 503, JSON.stringify({ ok: false, error: "railway_token_missing" }), TYPES[".json"]);
      const base = MAIL.url.replace(/\/api\/mails.*$/, "");
      try {
        // 1) Konto-Infos (welche Variable) vom Mail-Dienst
        const h = await (await fetch(base + "/api/health", { signal: AbortSignal.timeout(10000) })).json();
        const acc = (h.accounts || []).find(a => a.key === key);
        if (!acc || !acc.env) return send(res, 404, JSON.stringify({ ok: false, error: "unknown_account" }), TYPES[".json"]);
        // 2) Zugangsdaten testen (Anmeldung am Postfach)
        const tr = await fetch(base + "/api/test-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: MAIL.token, key, pass, login: login || undefined }), signal: AbortSignal.timeout(45000) });
        const tj = await tr.json().catch(() => ({}));
        if (!tj.ok && !payload.force) return send(res, 200, JSON.stringify({ ok: false, error: tj.error || "test_failed", detail: tj.detail || "" }), TYPES[".json"]);
        // 3) In Railway als Variable des Mail-Dienstes speichern -> Dienst startet mit neuen Zugangsdaten neu
        const vars = {}; vars[acc.env + "_PASS"] = pass;
        if (login && acc.env !== "IMAP") vars[acc.env + "_LOGIN"] = login;
        const q = "mutation($input: VariableCollectionUpsertInput!){ variableCollectionUpsert(input:$input) }";
        const input = { projectId: process.env.RAILWAY_PROJECT_ID || "5ab009b1-4a14-436e-9c60-f06d94e68f6b", environmentId: process.env.RAILWAY_ENVIRONMENT_ID || "43bc9c87-f97f-4d1b-8294-abdf1e48e552", serviceId: process.env.MAIL_API_SERVICE_ID || "3fb095c5-f0b7-4143-941d-d79bc9d163c4", variables: vars };
        const rj = await rwGQL(q, { input });
        if (!rj || rj.errors) return send(res, 500, JSON.stringify({ ok: false, error: "save_failed", detail: (rj && rj.errors && rj.errors[0] && rj.errors[0].message) || "" }), TYPES[".json"]);
        MAIL_SNAP.at = 0; MAIL_WATCH_UNTIL = Date.now() + 4 * 60e3;
        return send(res, 200, JSON.stringify({ ok: true, tested: !!tj.ok, restarting: true }), TYPES[".json"]);
      } catch (e) { return send(res, 500, JSON.stringify({ ok: false, error: "failed", detail: String(e && e.message || e).slice(0, 160) }), TYPES[".json"]); }
    });
    return;
  }
  if (p === "/admin/api/version") {
    return send(res, 200, JSON.stringify({ build: cockpitVer().all, deploy: String(BUILD).slice(0, 12) }), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  if (p === "/admin/api/web/rum" && req.method === "POST") {   // Cloudflare Web Analytics für alle Zonen einrichten (Auto-Install)
    try { return send(res, 200, JSON.stringify(Object.assign({ ok: true }, await rumSetup())), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/sites") {
    ADMIN_SEEN = Date.now();   // echte Anfrage aus dem Cockpit (Simon 16.11.2026)
    try { const s = await sitesSnapshot(u.searchParams.get("force") === "1"); return sendGz(req, res, 200, JSON.stringify(s), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 500, JSON.stringify({ error: "sites_failed", detail: String(e && e.message || e) }), TYPES[".json"]); }
  }
  if (p.indexOf("/admin/neu/") === 0 && p.length > 11) {
    const f = p.slice(11), buf = cockpitModule(f);
    if (!buf) return send(res, 404, "not found");
    // Nur die passende Version lange cachen: Während eines Deploys fragt der Browser die NEUE Versionsnummer evtl. beim noch laufenden ALTEN Server an –
    // der lieferte sonst den alten Inhalt unter neuer Nummer „für immer“ aus (Simon sah 05.11.2026 die alte Upload-Seite). Fremde Nummer → nicht speichern.
    const v = u.searchParams.get("v"), mine = cockpitVer().per[f];
    return sendGz(req, res, 200, buf, TYPES[".js"], { "Cache-Control": v && mine && v === mine ? "private, max-age=31536000, immutable" : "no-store", "X-Robots-Tag": "noindex" });
  }
  // Alte Adresse des Cockpits -> /admin
  if (p === "/admin/neu" || p === "/admin/neu/") {
    return send(res, 301, "", "text/plain", { Location: "/admin" + (u.search || "") });
  }
  if (p === "/admin/api/cockpit" && req.method === "GET") {
    const yr = (u.searchParams.get("year") || "").replace(/[^0-9]/g, "").slice(0, 4) || String(new Date().getFullYear());
    try { const d = await cockpitData(yr, u.searchParams.get("force") === "1", u.searchParams.get("forecast") === "1"); ADMIN_SEEN = Date.now();
      // immer frisch (nicht aus dem Zwischenspeicher): Aufträge, Verbindungs-Kurzfassung (nur Cache, keine Prüfung), Mail-Status, Wetter
      weatherNow().catch(() => {});
      const fresh = { auftraege: auftraegeView(readAuftraege()), connections: CONN.summary(), weather: WEATHER.data || d.weather || null, platformStatus: platformStatus() };
      // Mails: neuerer Stand aus dem Mail-Puffer (ohne Abruf) statt bis zu 3 min alter Liste aus dem Aufbau (Simon 16.11.2026)
      if (d.mail && !MAIL_SNAP.at && MAIL.url && MAIL.token) await withTimeout(mailSnapshot(), 4000, null).catch(() => null);   // nach Mail-Aktionen: Stand per ETag nachholen (billig)
      if (d.mail) fresh.mail = MAIL_SNAP.data && MAIL_SNAP.okAt > (Date.parse(d.fetchedAt || 0) || 0) ? cockpitMail(MAIL_SNAP.data) : Object.assign({}, d.mail, mailFlags());
      return cockpitSend(req, res, u, JSON.stringify(Object.assign({}, d, fresh))); }
    catch (e) { return send(res, 500, JSON.stringify({ error: String(e && e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  // Kurzstand für die Widgets der iPhone-App (Simon 24.12.2026): nur lesen, gleiche Anmeldung wie das Cockpit – Logik in cockpit-widget.js
  if (p === "/admin/api/widget" && req.method === "GET") {
    try { const d = await cockpitData(String(new Date().getFullYear()), false, false);
      if (d.mail && !MAIL_SNAP.at && MAIL.url && MAIL.token) await withTimeout(mailSnapshot(), 4000, null).catch(() => null);
      const mail = MAIL_SNAP.data && MAIL_SNAP.okAt > (Date.parse(d.fetchedAt || 0) || 0) ? cockpitMail(MAIL_SNAP.data) : d.mail;
      const pr = await withTimeout(Promise.resolve().then(() => PRINT.widgetStats()), 5000, null).catch(() => null);
      const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Vienna" });
      return send(res, 200, JSON.stringify(require("./cockpit-widget.js").build(Object.assign({}, d, { mail, leads: readLeads(), weather: WEATHER.data || d.weather }), pr, day)), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 500, JSON.stringify({ ok: false, error: "Daten gerade nicht verfügbar" }), TYPES[".json"], { "Cache-Control": "no-store" }); }
  }
  if (p === "/admin/api/leads" && req.method === "POST") {
    try { const pl = await sevBody(req, 100000); return send(res, 200, JSON.stringify({ ok: true, leads: leadOp(pl) }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/steuer" && req.method === "GET") {
    const st = steuerPublic(readSteuer()); const z = fonZugang();
    const fonCfg = { ready: !z.fehlt, fehlt: z.fehlt || "", pinEnv: !!z.pinEnv, jahrSchema: Object.keys(FON_JAHR_SCHEMA) };
    try { const raw = await steuerRaw(u.searchParams.get("force") === "1"); return sendGz(req, res, 200, JSON.stringify(Object.assign({ ok: true, fonCfg }, st, { data: raw })), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify(Object.assign({ ok: false, fonCfg, error: String(e && e.message || e).slice(0, 200) }, st)), TYPES[".json"]); }
  }
  if (p === "/admin/api/steuer" && req.method === "POST") {
    try { const pl = await sevBody(req, 300000); const o = steuerOp(pl); return send(res, 200, JSON.stringify(Object.assign({ ok: true }, steuerPublic(o))), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  // sevDesk-Abgleich: Steuerregel korrigieren, UVA-Tags setzen, USt-Zahlung als Beleg – jeweils nur mit confirm:true aus dem Bestätigungsdialog
  if ((p === "/admin/api/steuer/sevfix" || p === "/admin/api/steuer/sevtag" || p === "/admin/api/steuer/ustpay") && req.method === "POST") {
    try { const pl = await sevBody(req, 20000); const r = p.endsWith("sevfix") ? await sevFixTaxRule(pl) : p.endsWith("sevtag") ? await sevTagUva(pl) : await sevUstPayment(pl); return send(res, 200, JSON.stringify(Object.assign({ ok: true }, r)), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  // FinanzOnline: Verbindungstest (nur An- und Abmelden), Databox-Liste, Databox-Dokument
  if (p === "/admin/api/fon/test" && req.method === "POST") {
    try { const pl = await sevBody(req, 2000); await fonSitzung(pl.pin, async () => true); return send(res, 200, JSON.stringify({ ok: true, msg: "Anmeldung bei FinanzOnline klappt." }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, rc: e.rc, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/fon/databox" && (req.method === "GET" || req.method === "POST")) {
    try { if (req.method === "GET" && u.searchParams.get("refresh") !== "1") { const o = readSteuer(); return send(res, 200, JSON.stringify({ ok: true, databox: (o.fon && o.fon.databox) || null, pinEnv: !!process.env.FON_PIN }), TYPES[".json"], { "Cache-Control": "no-store" }); }
      const pl = req.method === "POST" ? await sevBody(req, 2000) : {}; const d = await fonDatabox(pl.pin, pl.tage || u.searchParams.get("tage")); return send(res, 200, JSON.stringify({ ok: true, databox: d, pinEnv: !!process.env.FON_PIN }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, rc: e.rc, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/fon/databox/file" && (req.method === "GET" || req.method === "POST")) {
    try { const pl = req.method === "POST" ? await sevBody(req, 2000) : {}; const key = pl.applkey || u.searchParams.get("applkey"), buf = await fonDataboxEntry(pl.pin, key);
      const isPdf = buf.slice(0, 4).toString() === "%PDF";
      // XML (z. B. Übermittlungsprotokoll zur UVA) lässt sich am Mac nicht öffnen → als lesbare Seite zeigen (Simon 10.11.2026)
      if (!isPdf && /^\s*(\uFEFF)?<\?xml|^\s*<[A-Za-z]/.test(buf.slice(0, 200).toString("utf8"))) return send(res, 200, fonXmlHtml(buf.toString("utf8"), key), "text/html; charset=utf-8", { "Cache-Control": "private, no-store" });
      res.writeHead(200, { "Content-Type": isPdf ? "application/pdf" : "application/octet-stream", "Content-Disposition": (isPdf ? "inline" : "attachment") + '; filename="databox-' + String(key).replace(/[^\w.-]/g, "") + (isPdf ? ".pdf" : "") + '"', "Cache-Control": "private, no-store" }); return res.end(buf); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  // UVA-Abschluss: abgegeben vermerken + Zeitraum festschreiben (nicht umkehrbar) – Zahllast bleibt als offener Posten bis zur Zahlung
  if (p === "/admin/api/steuer/close" && req.method === "POST") {
    try { const pl = await sevBody(req, 300000); if (pl.confirm !== true) throw new Error("Bestätigung fehlt"); const r = await uvaClose(pl); return send(res, 200, JSON.stringify(Object.assign({ ok: true }, r)), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  // UID-Prüfung über VIES (EU-Kommission, nur lesend, Ergebnis 7 Tage gespeichert)
  if (p === "/admin/api/steuer/vies" && req.method === "GET") {
    try { const r = await viesCheck(String(u.searchParams.get("uid") || "")); return send(res, 200, JSON.stringify(Object.assign({ ok: true }, r)), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  // Schnittstelle für KI-Vorschläge: aktuelle Einordnung eines Belegs mit Begründung (nur lesend)
  if (p === "/admin/api/steuer/explain" && req.method === "GET") {
    try { const raw = await steuerRaw(false), st = readSteuer(), x = STEUER_CALC.explainDoc(raw, st, String(u.searchParams.get("id") || ""), String(u.searchParams.get("kind") || ""));
      // Vorschlag der USt-Prüfung für genau diesen Beleg (Beleg-Ansicht zeigt ihn mit „Übernehmen“)
      if (x && x.art === "Eingang" && x.datum) { const m = STEUER_CALC.mismatches(raw, st, x.datum, x.datum).find(y => y.kind === "in" && y.doc && STEUER_CALC.docKey(y.doc) === x.key);
        if (m) x.pruefung = { t: m.t, fix: m.fix || "", rule: m.rule || "", ruleTxt: m.rule ? (STEUER_CALC.TAXRULE_TXT[m.rule] || m.rule) : "", fixable: !!m.fixable, hint: !!m.hint, kz: m.kz || "" }; }
      return send(res, x ? 200 : 404, JSON.stringify(x ? Object.assign({ ok: true }, x) : { ok: false, error: "nicht_gefunden" }), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  // FinanzOnline: XML-Vorschau, Prüfung (T) und verbindliche Abgabe (P). PIN nur im Request-Body, wird nicht gespeichert.
  if (p === "/admin/api/fon/xml" && req.method === "POST") {
    try { const pl = await sevBody(req, 20000); const e = await fonEntwurf(pl.art === "U13" ? "U13" : pl.art === "JAHR_ERKL" ? "JAHR_ERKL" : pl.art === "U1" ? "U1" : "U30", String(pl.key || ""), 999999999, pl.fresh === true); return send(res, 200, JSON.stringify({ ok: true, art: e.art, xml: e.xml, befunde: e.befunde, kennzahlen: e.kennzahlen, zahllast: e.zahllast }), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 300) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/fon/archiv" && req.method === "GET") {
    const o = readSteuer(), i = parseInt(u.searchParams.get("i"), 10), a = o.fon.archive[i];
    if (!a) return send(res, 404, "nicht gefunden", "text/plain");
    return send(res, 200, a.xml || "", "application/xml; charset=utf-8", { "Content-Disposition": 'attachment; filename="' + a.art + "_" + a.key + "_" + a.paket + '.xml"', "Cache-Control": "no-store" });
  }
  if ((p === "/admin/api/fon/check" || p === "/admin/api/fon/submit") && req.method === "POST") {
    try { const pl = await sevBody(req, 20000); const r = await fonSenden(pl, p.endsWith("submit") ? "P" : "T"); pl.pin = undefined; return send(res, 200, JSON.stringify(r), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 400) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/leads" && req.method === "GET") {
    return send(res, 200, JSON.stringify({ leads: readLeads().reverse() }), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  // ---- Abrechnung (Preise, Website-Einstellungen, letzte Rechnungen) ----
  if (p === "/admin/api/billing" && req.method === "GET") {
    return send(res, 200, JSON.stringify(readBilling()), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  if (p === "/admin/api/billing/auto") {   // Websites am 1.1. automatisch verrechnen und senden (site-auto.js): Vorschau, ein/aus
    const J = o => send(res, 200, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try { if (req.method === "POST") SITE_AUTO.op(await sevBody(req, 5000)); return J(Object.assign({ ok: true }, await SITE_AUTO.view())); }
    catch (e) { return J({ ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  if (p === "/admin/api/billing" && req.method === "POST") {
    try { const pl = await sevBody(req, 100000); delete pl._switch; if (pl.op === "vaswitch" && pl.undo !== true) pl._switch = await vaSwitchSnapshot(pl.key);
      const o = billingOp(pl); return send(res, 200, JSON.stringify({ ok: true, billing: o }), TYPES[".json"]); }
    catch (e) { return send(res, 200, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"]); }
  }
  if (p === "/admin/api/visits" && req.method === "GET") {   // ?host=fs-creative.at&from=JJJJ-MM-TT&to=JJJJ-MM-TT (höchstens 8 Tage)
    const J = (c, o) => send(res, c, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    const host = String(u.searchParams.get("host") || "fs-creative.at").toLowerCase(), from = String(u.searchParams.get("from") || ""), to = String(u.searchParams.get("to") || "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from || (Date.parse(to) - Date.parse(from)) > 7 * 864e5) return J(400, { ok: false, error: "host/from/to ungültig" });
    try { return J(200, Object.assign({ ok: true }, await siteVisits(host, from, to))); } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  if (p === "/admin/api/railway-costs" && req.method === "GET") {
    try { const d = await railwayCosts(u.searchParams.get("force") === "1"); return send(res, 200, JSON.stringify(d), TYPES[".json"], { "Cache-Control": "no-store" }); }
    catch (e) { return send(res, 200, JSON.stringify({ configured: true, error: String(e.message || e).slice(0, 200), projects: {} }), TYPES[".json"]); }
  }
  if (p === "/admin/api/auftraege/offer" && req.method === "POST") {   // Antwortvorschlag mit Shop-Link für einen Auftrag (neu) erstellen
    let body = ""; req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
    req.on("end", async () => { let b = {}; try { b = JSON.parse(body || "{}"); } catch (e) {}
      try { const o = await taskOffer(String(b.id || "")); send(res, 200, JSON.stringify({ ok: true, offer: o }), TYPES[".json"], { "Cache-Control": "no-store" }); }
      catch (e) { send(res, 400, JSON.stringify({ ok: false, error: String(e.message || e).slice(0, 200) }), TYPES[".json"], { "Cache-Control": "no-store" }); } });
    return;
  }
  if (p === "/admin/api/auftraege") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    if (req.method === "GET") return J(200, Object.assign({ ok: true }, auftraegeView(readAuftraege())));
    if (req.method !== "POST") return J(405, { ok: false, error: "method_not_allowed" });
    let body = ""; req.on("data", c => { body += c; if (body.length > 300000) req.destroy(); });
    req.on("end", () => { let b; try { b = JSON.parse(body || "{}"); } catch (e) { return J(400, { ok: false, error: "bad_json" }); }
      try { const r = auftragOp(b); if (r && r.data) r.data = auftraegeView(r.data); return J(200, Object.assign({ ok: true }, r)); } catch (e) { return J(400, { ok: false, error: String(e.message || e).slice(0, 200) }); } });
    return;
  }
  if (p === "/admin/api/todos" && req.method === "GET") {
    return send(res, 200, JSON.stringify({ todos: readTodos() }), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  if (p === "/admin/api/todos" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 1000000) req.destroy(); });
    req.on("end", () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ error: "bad_json" }), TYPES[".json"]); }
      const arr = Array.isArray(payload.todos) ? payload.todos : [];
      if (readAuftraege().todosMigrated) { const n = todosToTasks(arr); return send(res, 200, JSON.stringify({ ok: true, count: 0, todos: [], tasks: n }), TYPES[".json"]); }   // To-Dos → Aufgaben
      const cur = readTodos();
      const merged = payload.force ? arr : merge3(cur, Array.isArray(payload.base) ? payload.base : null, arr);
      // Schutz: nicht-leeren Bestand nie mit leerer Liste überschreiben (außer force).
      if (merged.length === 0 && cur.length > 0 && !payload.force && !Array.isArray(payload.base)) return send(res, 200, JSON.stringify({ ok: true, skipped: "empty_guard", todos: cur }), TYPES[".json"]);
      const ok = writeTodos(merged);
      return send(res, ok ? 200 : 500, JSON.stringify({ ok: ok, count: merged.length, todos: merged }), TYPES[".json"]);
    });
    return;
  }
  if (p === "/admin/api/events" && req.method === "GET") {
    return send(res, 200, JSON.stringify({ events: readEvents() }), TYPES[".json"], { "Cache-Control": "no-store" });
  }
  if (p === "/admin/api/events" && req.method === "POST") {
    let body = "";
    req.on("data", c => { body += c; if (body.length > 1000000) req.destroy(); });
    req.on("end", () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ error: "bad_json" }), TYPES[".json"]); }
      const arr = Array.isArray(payload.events) ? payload.events : [];
      const cur = readEvents();
      const merged = payload.force ? arr : merge3(cur, Array.isArray(payload.base) ? payload.base : null, arr);
      if (merged.length === 0 && cur.length > 0 && !payload.force && !Array.isArray(payload.base)) return send(res, 200, JSON.stringify({ ok: true, skipped: "empty_guard", events: cur }), TYPES[".json"]);
      const ok = writeEvents(merged);
      return send(res, ok ? 200 : 500, JSON.stringify({ ok: ok, count: merged.length, events: merged }), TYPES[".json"]);
    });
    return;
  }
  // Alle Anhänge einer Mail als ZIP
  if (p === "/admin/api/mail-attachments-zip" && req.method === "GET") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, "mail_not_configured");
    let items = []; try { items = JSON.parse(u.searchParams.get("atts") || "[]"); } catch (e) {}
    items = (Array.isArray(items) ? items : []).slice(0, 40);
    if (!items.length) return send(res, 400, "no_attachments");
    const base = MAIL.url.replace(/\/api\/mails.*$/, "/api/attachment") +
      "?folder=" + encodeURIComponent(u.searchParams.get("folder") || "INBOX") + "&uid=" + encodeURIComponent(u.searchParams.get("uid") || "") +
      "&account=" + encodeURIComponent(u.searchParams.get("account") || "");
    try {
      const files = []; const used = {};
      for (const it of items) {
        const r = await fetch(base + "&index=" + encodeURIComponent(String(it.index)), { headers: { "x-api-token": MAIL.token }, signal: AbortSignal.timeout(60000) });
        if (!r.ok) continue;
        const data = Buffer.from(await r.arrayBuffer());
        let name = String(it.filename || "anhang").replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 150) || "anhang";
        if (used[name.toLowerCase()]) { const dot = name.lastIndexOf("."); let n = 2, cand; do { cand = dot > 0 ? name.slice(0, dot) + " (" + n + ")" + name.slice(dot) : name + " (" + n + ")"; n++; } while (used[cand.toLowerCase()]); name = cand; }
        used[name.toLowerCase()] = 1;
        files.push({ name, data });
      }
      if (!files.length) return send(res, 502, "attachments_failed");
      const zip = makeZip(files);
      const zname = (String(u.searchParams.get("name") || "Anhaenge").replace(/^(re|aw|fwd?|wg)\s*:\s*/gi, "").replace(/[\\/:*?"<>|\r\n]/g, "_").trim().slice(0, 80) || "Anhaenge") + ".zip";
      const ascii = zname.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
      res.writeHead(200, { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(zname), "Content-Length": zip.length, "Cache-Control": "private, no-store" });
      return res.end(zip);
    } catch (e) { return send(res, 502, "zip_failed"); }
  }
  if (p === "/admin/api/mail-attachment" && req.method === "GET") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, "mail_not_configured");
    const attUrl = MAIL.url.replace(/\/api\/mails.*$/, "/api/attachment") +
      "?folder=" + encodeURIComponent(u.searchParams.get("folder") || "INBOX") +
      "&uid=" + encodeURIComponent(u.searchParams.get("uid") || "") +
      "&index=" + encodeURIComponent(u.searchParams.get("index") || "0") +
      "&account=" + encodeURIComponent(u.searchParams.get("account") || "");
    try {
      const r = await fetch(attUrl, { headers: { "x-api-token": MAIL.token }, signal: AbortSignal.timeout(60000) });   // Token nur im Header (nicht mehr in der Adresse)
      if (!r.ok) return send(res, r.status === 401 || r.status === 403 ? 502 : r.status, r.status === 404 ? "Anhang nicht gefunden – die Mail wurde evtl. verschoben." : "Anhang konnte nicht geladen werden (Mail-Dienst " + r.status + ").", "text/plain; charset=utf-8", { "Cache-Control": "no-store" });
      const buf = Buffer.from(await r.arrayBuffer());
      // Mail inzwischen verschoben/gelöscht (UID ungültig): der Mail-Dienst liefert eine leere Datei → Hinweis statt Download
      if (!buf.length) return send(res, 404, "Anhang nicht mehr verfügbar – die Mail wurde verschoben oder gelöscht.", "text/plain; charset=utf-8", { "Cache-Control": "no-store" });
      // Dateiname aus der Antwort des Mail-Dienstes
      const cd = r.headers.get("content-disposition") || "";
      let fname = "anhang";
      const m5987 = cd.match(/filename\*=UTF-8''([^;]+)/i), mPlain = cd.match(/filename="([^"]*)"/i);
      try { if (m5987) fname = decodeURIComponent(m5987[1]); else if (mPlain) fname = mPlain[1]; } catch (e) { if (mPlain) fname = mPlain[1]; }
      // Typ bestimmen (oft kommt nur application/octet-stream) -> anhand der Endung
      const EXT = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", heic: "image/heic", svg: "image/svg+xml", txt: "text/plain; charset=utf-8", csv: "text/plain; charset=utf-8", log: "text/plain; charset=utf-8", ics: "text/plain; charset=utf-8", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", mp4: "video/mp4", mov: "video/quicktime", html: "text/html", htm: "text/html", eml: "text/plain; charset=utf-8", json: "text/plain; charset=utf-8", xml: "text/plain; charset=utf-8" };
      let ctype = (r.headers.get("content-type") || "application/octet-stream").toLowerCase();
      const ext = (fname.split(".").pop() || "").toLowerCase();
      if ((/octet-stream|binary|unknown/.test(ctype) || !ctype) && EXT[ext]) ctype = EXT[ext];
      // ohne passende Endung: am Inhalt erkennen – sonst lädt die Vorschau (iframe) die Datei herunter statt sie zu zeigen
      if (/octet-stream|binary|unknown/.test(ctype) || !ctype) { const h = buf.slice(0, 12); ctype = h.slice(0, 4).toString("latin1") === "%PDF" ? "application/pdf" : h[0] === 0x89 && h.slice(1, 4).toString("latin1") === "PNG" ? "image/png" : h[0] === 0xff && h[1] === 0xd8 ? "image/jpeg" : h.slice(0, 4).toString("latin1") === "RIFF" && h.slice(8, 12).toString("latin1") === "WEBP" ? "image/webp" : ctype || "application/octet-stream"; }
      const wantDl = u.searchParams.get("dl") === "1";
      const ascii = fname.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
      const headers = {
        "Content-Type": ctype,
        "Content-Disposition": (wantDl ? "attachment" : "inline") + '; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(fname),
        "Content-Length": buf.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      };
      // Sicherheit: aktive Inhalte (HTML, SVG, …) aus Mails nie mit Admin-Rechten ausführen
      const safeInline = /^(application\/pdf|image\/(png|jpeg|gif|webp|bmp|heic)|text\/plain|audio\/|video\/)/.test(ctype);
      if (!safeInline) headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'";
      res.writeHead(200, headers);
      return res.end(buf);
    } catch (e) { return send(res, 502, "attachment_failed"); }
  }
  // Entwurf im Postfach ablegen (Ordner „Entwürfe“ am Mailserver) – mit der Mail-Signatur des Cockpits; sichtbar auf allen Geräten (Simon 06.11.2026)
  if (p === "/admin/api/mail-draft" && req.method === "POST") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    let body = "";
    req.on("data", c => { body += c; if (body.length > 5000000) req.destroy(); });
    req.on("end", async () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ error: "bad_json" }), TYPES[".json"]); }
      if (payload.sig !== false && payload.html) { const sg = mailSignature(); if (sg) payload.html = String(payload.html) + "<br>" + sg; }
      delete payload.sig;
      try {
        const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/draft"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ token: MAIL.token }, payload)), signal: AbortSignal.timeout(60000) });
        const txt = await r.text(); if (r.ok) { MAIL_SNAP.at = 0; COCKPIT_MEMO.stale(); }
        return send(res, r.status, txt, TYPES[".json"]);
      } catch (e) { return send(res, 502, JSON.stringify({ error: "mail_draft_failed" }), TYPES[".json"]); }
    });
    return;
  }
  if (p === "/admin/api/mail-send" && req.method === "POST") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    let body = "";
    req.on("data", c => { body += c; if (body.length > 30000000) req.destroy(); });
    req.on("end", async () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ error: "bad_json" }), TYPES[".json"]); }
      const sendUrl = MAIL.url.replace(/\/api\/mails.*$/, "/api/send");
      try {
        const r = await fetch(sendUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ token: MAIL.token }, payload)), signal: AbortSignal.timeout(120000) });
        const txt = await r.text();
        if (r.ok) { MAIL_SNAP.at = 0; COCKPIT_MEMO.stale(); }
        return send(res, r.status, txt, TYPES[".json"]);
      } catch (e) { return send(res, 502, JSON.stringify({ error: "mail_send_failed" }), TYPES[".json"]); }
    });
    return;
  }
  if (p === "/admin/api/mail-rules") {
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    try {
      if (req.method === "GET") return J(200, Object.assign({ ok: true }, await MAIL_RULES.list()));
      const pl = await sevBody(req, 60000); if (pl.confirm !== true) return J(400, { ok: false, error: "Bestätigung fehlt" });
      return J(200, Object.assign({ ok: true }, await MAIL_RULES.handle(pl)));
    } catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  if (p === "/admin/api/mail-mkdir" && req.method === "POST") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    try { const pl = await sevBody(req, 4000);
      const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/mkdir"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: MAIL.token, account: String(pl.account || ""), path: String(pl.path || "") }), signal: AbortSignal.timeout(30000) });
      const txt = await r.text(); if (r.ok) { MAIL_SNAP.at = 0; COCKPIT_MEMO.stale(); } return send(res, r.status, txt, TYPES[".json"]);
    } catch (e) { return send(res, 502, JSON.stringify({ error: "mail_mkdir_failed" }), TYPES[".json"]); }
  }
  // Ordner-Verwaltung (Rechtsklick-Menü): anlegen / umbenennen / löschen / alle gelesen / leeren
  if (p === "/admin/api/mail-signature") {   // Kopie der Postfach-Signatur für Rechnungsmails
    const J = (code, o) => send(res, code, JSON.stringify(o), TYPES[".json"], { "Cache-Control": "no-store" });
    if (req.method === "GET") return J(200, { ok: true, html: mailSignature() });
    try { const pl = await sevBody(req, 80000); const html = mailSigClean(pl.html); fs.writeFileSync(MAIL_SIG_FILE, JSON.stringify({ html, on: pl.on !== false, at: new Date().toISOString() })); return J(200, { ok: true, length: html.length }); }
    catch (e) { return J(200, { ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  if (p === "/admin/api/mail-folder" && req.method === "POST") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    try { const pl = await sevBody(req, 4000);
      const fwd = { token: MAIL.token, account: String(pl.account || ""), op: String(pl.op || ""), path: String(pl.path || "") };
      if (pl.newPath != null) fwd.newPath = String(pl.newPath); if (pl.name != null) fwd.name = String(pl.name);
      if (pl.parent != null) fwd.parent = String(pl.parent); if (pl.force === true) fwd.force = true;
      const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/folder"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fwd), signal: AbortSignal.timeout(60000) });
      const txt = await r.text(); if (r.ok) { MAIL_SNAP.at = 0; COCKPIT_MEMO.stale(); } return send(res, r.status, txt, TYPES[".json"]);
    } catch (e) { return send(res, 502, JSON.stringify({ error: "mail_folder_failed" }), TYPES[".json"]); }
  }
  if (p === "/admin/api/mail-action" && req.method === "POST") {
    if (!MAIL.url || !MAIL.token) return send(res, 503, JSON.stringify({ error: "mail_not_configured" }), TYPES[".json"]);
    let body = "";
    req.on("data", c => { body += c; if (body.length > 200000) req.destroy(); });
    req.on("end", async () => {
      let payload; try { payload = JSON.parse(body || "{}"); } catch (e) { return send(res, 400, JSON.stringify({ error: "bad_json" }), TYPES[".json"]); }
      const actionUrl = MAIL.url.replace(/\/api\/mails.*$/, "/api/action");
      try {
        const r = await fetch(actionUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ token: MAIL.token }, payload)), signal: AbortSignal.timeout(60000) });
        const txt = await r.text();
        if (r.ok) { MAIL_SNAP.at = 0; COCKPIT_MEMO.stale(); }
        return send(res, r.status, txt, TYPES[".json"]);
      } catch (e) { return send(res, 502, JSON.stringify({ error: "mail_action_failed" }), TYPES[".json"]); }
    });
    return;
  }
  return send(res, 404, "Not found");
}

// ===========================================================================
// ANFRAGE-FORMULAR  POST /api/anfrage  (öffentlich)
// Speichert jede Anfrage (leads.json), legt eine Aufgabe im Admin an und schickt eine Mail.
// ===========================================================================
const LEADS_FILE = path.join(DATA_DIR, "leads.json");
const LEAD_TO = process.env.LEAD_MAIL_TO || "simon@fs-creative.at";
const LEAD_TOPICS = ["Website", "Online-Shop", "Buchungssystem / Plattform", "SEO & Sichtbarkeit", "Grafik & Branding", "Druck", "Fotobox / Event", "Betreuung & Hosting", "Etwas anderes"];
const LEAD_HITS = hitCounter(5000);
function readLeads() { try { const a = JSON.parse(fs.readFileSync(LEADS_FILE, "utf8")); if (!Array.isArray(a)) return []; a.forEach(l => { if (l && l.stage === "live") l.stage = "erledigt"; }); return a; } catch (e) { return []; } }
const leadRateLimited = ip => LEAD_HITS.hit(ip, 5, 3600000);   // max. 5 Anfragen pro Stunde und IP
function clip(v, n) { return String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n); }
// Lead-Struktur wie beim Kontaktformular (auch für den Website-Chat, chat.js)
function makeLead(d) {
  return { id: "lead_" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex"), created: new Date().toISOString(), name: clip(d.name, 120), email: clip(d.email, 160), phone: clip(d.phone, 60), company: clip(d.company, 160),
    topic: LEAD_TOPICS.indexOf(d.topic) >= 0 ? d.topic : "Etwas anderes", entwurf: !!d.entwurf, message: clip(d.message, 5000), source: clip(d.source, 200) };
}
// Speichert den Lead (leads.json), legt ein To-Do an; notify (Standard): Push „lead“ + Mail an LEAD_TO
const TASK_PRINT_RX = /flyer|folder|visitenkarte|plakat|poster|banner|roll-?up|aufkleber|sticker|etikett|gutschein|einladung|brosch|katalog|kalender|magazin|speisekarte|briefpapier|kuvert|shirt|pullover|hoodie|textil|\bstk\b|stück|auflage|g\/m|grammatur/i;
// Antwortvorschlag mit Shop-Link für einen Auftrag (Anfrage aus Kontaktformular/Druckshop): gleiche Logik wie im Postfach (print-shop.js mailSuggest),
// Ergebnis am Auftrag (offer) – inkl. Grund, wenn nichts erkannt wurde. Gesendet wird nie automatisch.
async function taskOffer(id, src) {
  if (!PRINT || !PRINT.mailSuggest) return null;
  const A0 = readAuftraege(), t0 = A0.tasks.find(x => x.id === id); if (!t0) throw new Error("Auftrag nicht gefunden");
  const s = src || t0.offerSrc || { email: (String(t0.notes || "").match(/[^\s·<>@]+@[^\s·<>@]+\.[a-z]{2,}/i) || [""])[0], name: "", topic: "", message: String(t0.notes || "") };
  let offer;
  try { const r = await PRINT.mailSuggest({ from: s.email || "", fromName: s.name || "", subject: "Anfrage" + (s.topic ? " " + s.topic : ""), text: [s.company ? "Firma: " + s.company : "", s.message || ""].filter(Boolean).join("\n") });
    offer = { at: Date.now(), ok: !!r.text, text: r.text || "", company: !!r.company, items: (r.items || []).map(i => ({ title: i.title, variants: (i.variants || []).map(v => ({ label: v.label || "", copies: v.copies, net: v.net, gross: v.gross, link: v.link, motifs: v.motifs || 0, sep: v.sep || 0 })), notes: i.notes || [] })), reasons: r.reasons || [], missing: r.missing || [] }; }
  catch (e) { offer = { at: Date.now(), ok: false, text: "", items: [], reasons: [e.message] }; }
  const A = readAuftraege(), t = A.tasks.find(x => x.id === id); if (!t) return offer;
  t.offer = offer; t.offerSrc = { email: s.email || "", name: s.name || "", topic: s.topic || "", company: s.company || "", message: String(s.message || "").slice(0, 6000) }; t.updated = Date.now(); writeAuftraege(A);
  try { COCKPIT_MEMO.stale(); } catch (e) {}
  return offer;
}
async function saveLead(lead, opt) {
  const notify = !opt || opt.notify !== false;
  // Simon 26.11.2026: „Anfragen sollen nur zu den Aufträgen kommen und nicht zu den Leads“ – Formular/Chat-KI legen nur die Aufgabe an;
  // ein Lead entsteht nur noch, wenn Simon ihn ausdrücklich anlegt (opt.lead, z. B. „Als Lead“ im Chat)
  const asLead = !!(opt && opt.lead === true);
  let stored = false, taskId = "";
  if (asLead) {
    const leads = readLeads(); leads.push(lead);
    try { fs.writeFileSync(LEADS_FILE, JSON.stringify(leads)); stored = true; } catch (e) {}
  }
  try { COCKPIT_MEMO.stale(); } catch (e) {}
  try { const tk = addTask(Object.assign({ title: tkClip("Anfrage: " + lead.name + (lead.company ? " (" + lead.company + ")" : "") + " – " + lead.topic + (lead.entwurf ? " · Gratis-Entwurf" : ""), 200), prio: "hoch", due: viennaToday(),
    notes: tkClip([lead.name, lead.company, lead.email, lead.phone, lead.source].filter(Boolean).join(" · ") + (lead.message ? "\n\n" + lead.message : ""), 4000) }, asLead ? { leadId: lead.id } : {}));
    taskId = tk.id; if (!asLead) stored = true; } catch (e) { console.error("Anfrage → Aufgabe:", e.message); }
  // Druckanfrage (Thema Druck bzw. klingt nach Drucksachen) → Antwortvorschlag mit Shop-Link gleich beim Eingang erstellen und am Auftrag speichern (Simon 26.11.2026)
  if (taskId && (/druck|print/i.test(String(lead.topic || "")) || TASK_PRINT_RX.test(String(lead.message || "")))) taskOffer(taskId, { email: lead.email, name: lead.name, company: lead.company, topic: lead.topic, message: lead.message }).catch(e => console.error("Anfrage → Angebotsvorschlag:", e.message));
  if (!notify) return { stored, mailed: false, taskId };
  if (process.env.DATABASE_URL) PUSH.send("lead", { title: "Anfrage: " + (lead.company || lead.name), body: [lead.topic, lead.company && lead.company !== lead.name ? lead.name : "", lead.entwurf ? "Gratis-Entwurf" : ""].filter(Boolean).join(" · ") + "\n" + String(lead.message || "").replace(/\s+/g, " ").slice(0, 140), url: asLead ? "/admin#kunden/lead:" + encodeURIComponent(lead.id) : "/admin#auftraege", tag: "lead-" + lead.id }).catch(() => {});   // Deep-Link: Kundenakte bzw. Aufträge (core.js openHash)
  let mailed = false;
  if (MAIL.url && MAIL.token) {
    const rows = [["Name", lead.name], ["E-Mail", lead.email], ["Telefon", lead.phone], ["Firma / Verein", lead.company], ["Thema", lead.topic], ["Gratis-Entwurf", lead.entwurf ? "Ja" : "Nein"], ["Seite", lead.source]].filter(r => r[1]);
    const text = rows.map(r => r[0] + ": " + r[1]).join("\n") + "\n\n" + lead.message;
    const html = "<table cellpadding=\"4\">" + rows.map(r => "<tr><td><b>" + esc(r[0]) + "</b></td><td>" + esc(r[1]) + "</td></tr>").join("") + "</table><p style=\"white-space:pre-wrap\">" + esc(lead.message) + "</p>";
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 10000);
      const r = await fetch(MAIL.url.replace(/\/api\/mails.*$/, "/api/send"), {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
        body: JSON.stringify({ token: MAIL.token, to: LEAD_TO, replyTo: lead.email || undefined, subject: "Neue Anfrage: " + lead.topic + " – " + lead.name, text, html }),
      });
      clearTimeout(t); mailed = r.ok;
    } catch (e) {}
  }
  return { stored, mailed, taskId };
}
function handleAnfrage(req, res) {
  const json = (status, obj) => send(res, status, JSON.stringify(obj), TYPES[".json"], { "Cache-Control": "no-store" });
  let body = "";
  req.on("data", c => { body += c; if (body.length > 20000) req.destroy(); });
  req.on("end", async () => {
    let d; try { d = JSON.parse(body || "{}"); } catch (e) { return json(400, { error: "bad_json" }); }
    // Spam-Schutz: verstecktes Feld muss leer bleiben, Formular darf nicht in unter 3 s abgeschickt werden.
    const age = Date.now() - Number(d.t || 0);
    if (d.website || !(age > 3000)) return json(200, { ok: true });
    const ip = clientIp(req);
    if (leadRateLimited(ip)) return json(429, { error: "too_many" });

    const lead = makeLead(d);
    if (!lead.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email) || !d.consent) return json(400, { error: "invalid" });
    const { stored, mailed } = await saveLead(lead);
    if (!stored && !mailed) return json(500, { error: "not_saved" });
    return json(200, { ok: true });
  });
}

// ── KI (Claude über die Anthropic API): Logik in ki.js, hier nur die Anbindung an vorhandene Daten ──
const KI = require("./ki.js")({ DATA_DIR, MAIL, send, viennaToday, readTodos: () => auftraegeView(readAuftraege()).tasks.map(t => ({ text: t.title, due: t.due || "", done: t.status === "erledigt" })), readLeads, cockpitData, mailSnapshot, sevMeta, readBilling,
  steuerRaw: f => steuerRaw(f), readSteuer: () => readSteuer(), background: require.main === module });

// Asynchrone Handler: Fehler abfangen und 500 senden statt den ganzen Prozess zu beenden (Sicherheitsprüfung 19.10.2026)
function guard(res, pr) { if (pr && typeof pr.catch === "function") pr.catch(e => { console.error("Handler-Fehler:", e && e.message); try { if (!res.headersSent) send(res, 500, "Server error"); else res.end(); } catch (_) {} }); }
process.on("unhandledRejection", e => console.error("unhandledRejection:", e && e.message));
// Sicherheits-Header für alle Antworten (kein Einbetten in fremde Seiten, kein MIME-Sniffing, nur HTTPS, sparsamer Referrer)
const SEC_HEADERS = { "X-Content-Type-Options": "nosniff", "X-Frame-Options": "SAMEORIGIN", "Referrer-Policy": "strict-origin-when-cross-origin", "Strict-Transport-Security": "max-age=31536000", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), usb=()" };
const server = http.createServer((req, res) => {
  for (const k in SEC_HEADERS) res.setHeader(k, SEC_HEADERS[k]);
  try {
    const u = new URL(req.url, "http://x");
    const p = u.pathname;
    // Diktieren in Mails: Mikrofon nur im Cockpit, nur für die eigene Seite
    if (p === "/admin" || p === "/admin/") res.setHeader("Permissions-Policy", SEC_HEADERS["Permissions-Policy"].replace("microphone=()", "microphone=(self)"));

    // Nur eine Version online: alles (auch der Admin und die Railway-Adresse) läuft über www.fs-creative.at.
    // Ausnahmen: lokale Entwicklung und Railway-intern. GET/HEAD → 301, sonst 308 (Methode bleibt erhalten).
    const host = String(req.headers.host || "").toLowerCase().split(":")[0];
    // Ausnahme Druckdateien für Print.com (große PDFs bis 500 MB): auf der Railway-Adresse ohne Umleitung – an Cloudflare (100 s bis zur Antwort) vorbei
    const pcDirect = /^[a-z0-9-]+\.up\.railway\.app$/.test(host) && /^\/print-files\//.test(String(req.url || ""));   // Links sind signiert
    if (!pcDirect && host && host !== CANON_HOST && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) && !/\.railway\.internal$/.test(host) && host !== "healthcheck.railway.app" && !/\.localhost$/.test(host)) {
      const code = (req.method === "GET" || req.method === "HEAD") ? 301 : 308;
      return send(res, code, "", "text/plain", { Location: ORIGIN + (req.url || "/"), "X-Robots-Tag": "noindex" });
    }

    // Alte Fotobox-Seiten (früher auf dieser Domain) -> neue Blitzdings-Website. 301 = dauerhaft, damit Google die Treffer umzieht.
    const OLD_FOTOBOX = {
      "/fotobox/fotobox-ausleihen-vorarlberg": "https://www.blitzdings.co.at/pakete",
      "/fotobox/blitzdings-premium": "https://www.blitzdings.co.at/boxen",
      "/service-page/360-blitzdings-premium": "https://www.blitzdings.co.at/buchen?paket=videobooth-360",
      "/paketshop": "/"   // Paketshop (GLS/Hermes) nicht mehr auf der Website (Simon 09.12.2026)
    };
    const oldKey = p.length > 1 ? p.replace(/\/+$/, "").toLowerCase() : p;
    if ((req.method === "GET" || req.method === "HEAD") && OLD_FOTOBOX[oldKey]) {
      return send(res, 301, "", "text/plain", { Location: OLD_FOTOBOX[oldKey] });
    }

    // Druckshop-Produktbilder über unseren Server (Bild-Proxy nur für images.ctfassets.net) – print-bild.js
    if (p.indexOf("/print/bild/") === 0) return void guard(res, PRINT_BILD.handle(req, res, u, p, send));
    // Druckshop (/print): API, Webhooks (Mollie, Print.com), signierte Druckdateien für Print.com, Skripte, AGB – Logik in print-shop.js
    // Shops im Ausland (Simon 16.12.2026): /print/fr (Frankreich), /print/cz (Tschechien), /print/ee (Estland), /print/it (Italien) – Wörterbücher print/i18n-<lang>.js, Seiten /print/<land>/<slug>
    if (p === "/print" || p === "/print/" || p === "/print.html" || p.indexOf("/print/api/") === 0 || p.indexOf("/print-files/") === 0 || p === "/print/mollie-webhook" || p.indexOf("/print/printcom-webhook/") === 0 || p === "/print/app.js" || PRINT_I18N_RX.test(p) || PRINT_LG_PAGE_RX.test(p) || PRINT_LG_GUIDE_RX.test(p) || p === "/print/snow.js" || p === "/print/print.css" || p === "/print/sonderfarben.ase" || p === "/print/preise" || p === "/print/preise/" || p === "/print/merchant.xml" || PRINT_FEED_RX.test(p) || p === "/print/weihnachten" || p === "/print/weihnachten/" || p === "/print/designer.js" || p === "/print/templates.js" || p === "/print/flagshapes.js" || p === "/print/template-overlay.js" || p === "/print/bcard.js" || p === "/print/view3d.js" || p === "/print/model-viewer.min.js" || p === "/print/agb" || p === "/print/agb/" || p === "/print/agb.html" || p === "/print/hilfe" || p === "/print/hilfe/" || p.indexOf("/print/newsletter/") === 0 || /^\/print\/[a-z0-9]+(-[a-z0-9]+)*\/?$/.test(p) || /^\/print\/l\/[a-z0-9]{4,12}\/?$/i.test(p) || /^\/print\/og\/(?:(?:p|c)\/[\w~-]{1,120}|all)\.jpg$/.test(p) || /^\/print\/eigen\/[a-z0-9-]{1,60}\.(png|svg|jpg|glb)$/.test(p) || /^\/print\/bic\/[a-z0-9-]{1,70}\/[a-z0-9-]{1,70}\.(png|jpg)$/.test(p) || /^\/print\/[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(p) || /^\/print\/ratgeber\/[a-z0-9-]+\/?$/.test(p)) {   // + sprechende Produktadressen /print/<slug>
      return void guard(res, PRINT.handlePublic(req, res, u, p));
    }
    // Vertraulichkeitsvereinbarungen (nda.js): öffentliche Seite /nda/<token> und Cockpit-API /admin/api/nda/… (eigene Anmeldeprüfung)
    if (p === "/nda" || p.indexOf("/nda/") === 0 || p.indexOf("/admin/api/nda/") === 0) return void guard(res, NDA.handle(req, res, u, p));
    // Datei-Upload per Link (uploads.js): öffentliche Seite /upload/<token> (Stück-Upload ohne Größenlimit) und Cockpit-API /admin/api/uploads… (eigene Anmeldeprüfung)
    if (p.indexOf("/upload/") === 0) return void guard(res, UPLOADS.handlePublic(req, res, u, p));
    if (p === "/admin/api/uploads" || p.indexOf("/admin/api/uploads/") === 0) return void guard(res, UPLOADS.handleAdmin(req, res, u, p));
    // Links/Abschnitte zum Druckshop erst zeigen, wenn er öffentlich ist (Blöcke <!--PRINT_LIVE-->…<!--/PRINT_LIVE--> in druck.html, index.html, sitemap.xml; Ersatz bei Shop offline in <!--PRINT_OFF-->…<!--/PRINT_OFF-->)
    if ((req.method === "GET" || req.method === "HEAD") && (p === "/" || p === "/index.html" || p === "/druck" || p === "/druck.html" || p === "/leistungen" || p === "/leistungen.html" || p === "/sitemap.xml")) {
      // Startseite seit 18.11.2026 eigene Datei start.html (Entwurf A); die übrigen Seiten (/referenzen, /blitzdings …) bleiben in index.html
      const f = p === "/sitemap.xml" ? "sitemap.xml" : p === "/" || p === "/index.html" ? "start.html" : /^\/leistungen/.test(p) ? "leistungen.html" : "druck.html";
      // Shop-Einstellungen (Schalter „live“) erst laden – sonst fehlt die Druckshop-Werbung nach einem Neustart, bis jemand /print öffnet
      return void fs.readFile(path.join(ROOT, f), "utf8", (e, data) => { if (e) return send(res, 404, "Not found");
        Promise.resolve(PRINT && PRINT.liveReady ? PRINT.liveReady() : false).catch(() => false).then(async on => {
          const out = f === "start.html" ? renderIndex(data, "/", on).html : f === "sitemap.xml" ? await sitemapXml(data, on) : printLiveBlocks(data, on);   // Startseite: Titel/Beschreibung je nach Shop-Schalter (ROUTE_META_PRINT)
          sendGz(req, res, 200, out, TYPES[path.extname(f)], { "Cache-Control": f === "sitemap.xml" ? "public, max-age=3600" : "no-cache" }); }); });
    }
    // IndexNow-Schlüsseldatei /<Schlüssel>.txt (indexnow.js)
    if (INDEXNOW.handle(req, res, p, send)) return;
    // llms.txt: Kurzinfo für KI-Assistenten (ChatGPT, Perplexity, Claude …) – Agentur + Druckshop mit aktuellen Beispielpreisen
    // /print/llms.txt = dieselbe Datei (manche Assistenten suchen sie im Shop-Pfad), /llms-full.txt = alle Produkte mit Einstiegspreis
    // Shops im Ausland: /print/fr/llms.txt, /print/cz/llms.txt, /print/ee/llms.txt in der Landessprache (Nettopreise, Bedingungen)
    // dazu /print/<cc>/llms-full.txt: alle Produkte der Sprache mit Beschreibung, Optionen und Nettopreis (16.12.2026)
    const llmsM = p.match(PRINT_LG_LLMS_RX), llmsLg = llmsM ? (PRINT_LG_BY_PATH[llmsM[1]] || "") : "", llmsLgFull = !!(llmsM && llmsM[2]);
    if ((req.method === "GET" || req.method === "HEAD") && (p === "/llms.txt" || p === "/print/llms.txt" || p === "/llms-full.txt" || llmsLg)) {
      return void Promise.resolve(PRINT && PRINT.liveReady ? PRINT.liveReady() : false).catch(() => false).then(async on => {
        const fn = p === "/llms-full.txt" ? PRINT && PRINT.llmsFull : llmsLg && llmsLgFull ? PRINT && PRINT.langLlmsFull && (() => PRINT.langLlmsFull(llmsLg)) : llmsLg ? PRINT && PRINT.langLlmsTxt && (() => PRINT.langLlmsTxt(llmsLg)) : PRINT && PRINT.llmsTxt, t = on && fn ? await fn().catch(e => { console.error("llms:", e.message); return ""; }) : "";
        send(res, t ? 200 : 404, t || "Not found", "text/plain; charset=utf-8", { "Cache-Control": "public, max-age=3600" }); });
    }
    // Marketing: Bilder/Videos freigegebener Posts für Instagram, Facebook, Threads, Pinterest (die holen die Datei selbst ab) – marketing.js
    if ((req.method === "GET" || req.method === "HEAD") && p.indexOf("/m/") === 0) return void MKT.handlePublic(req, res, p);
    // Instagram-Anmeldung für Kundenseiten über unsere Meta-App (ig-partner.js)
    if (p.indexOf("/partner/instagram/") === 0) return void guard(res, IGP.handlePublic(req, res, u, p));
    // WhatsApp-Webhook von Meta (whatsapp.js): GET = Prüfung (hub.verify_token), POST = Nachrichten – Signatur über die Rohdaten, liest den Body selbst
    if (p === "/api/whatsapp/webhook") return void guard(res, WA.handleWebhook(req, res, u));
    // Website-Chat (chat.js): Overlay-Skript /chat/w.js und öffentliche API /chat/api/…
    if (p === "/chat/w.js" || p.indexOf("/chat/api/") === 0 || p.indexOf("/chat/pixi/") === 0) return void guard(res, CHAT.handlePublic(req, res, u, p));
    if (p === "/api/anfrage") {
      if (req.method !== "POST") return send(res, 405, JSON.stringify({ error: "method_not_allowed" }), TYPES[".json"], { "Allow": "POST" });
      return void handleAnfrage(req, res);
    }

    // Admin-Bereich zuerst und isoliert — Rest der Website bleibt unberührt.
    // sevDesk-kompatible Schnittstelle der eigenen Buchhaltung für Blitzdings und kochdu (Anmeldung mit deren bestehendem Cockpit-Token)
    if (p.indexOf("/fin-api/v1/") === 0) return finApi(req, res, u, p);
    if (p === "/admin" || p.indexOf("/admin/") === 0) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");   // Admin nie in Suchmaschinen
      return void handleAdmin(req, res, u, p);
    }

    let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    if (urlPath === "/") urlPath = "/index.html";

    let base = path.normalize(path.join(ROOT, urlPath));
    if (!base.startsWith(ROOT)) return send(res, 403, "Forbidden");

    const raw = [base];
    if (!path.extname(urlPath)) raw.push(base + ".html");
    const candidates = [];
    for (const c of raw) {
      if (candidates.indexOf(c) < 0) candidates.push(c);
      try { const nfc = c.normalize("NFC"); if (candidates.indexOf(nfc) < 0) candidates.push(nfc); } catch (e) {}
      try { const nfd = c.normalize("NFD"); if (candidates.indexOf(nfd) < 0) candidates.push(nfd); } catch (e) {}
    }

    let found = null;
    for (const q of candidates) {
      try { if (fs.statSync(q).isFile() && isPublicFile(q)) { found = q; break; } } catch (e) {}
    }
    if (found) return serveFile(req, res, found);

    fs.readFile(path.join(ROOT, "index.html"), "utf8", (e, data) => {
      if (e) return send(res, 404, "Not found");
      const out = renderIndex(data, urlPath);
      sendGz(req, res, out.status, out.html, TYPES[".html"], { "Cache-Control": "no-cache" });
    });
  } catch (e) {
    send(res, 500, "Server error");
  }
});
// „Zur Prüfung“: automatische Läufe legen nur Vorschläge ab, gebucht wird erst nach Bestätigung (Push-Thema „fin“ bei neuen Vorschlägen)
const FIN_PROP = require("./fin-proposals.js")({ L: FIN_LOCAL, getMeta: k => FIN.init().then(() => FIN.getMeta(k)), setMeta: (k, v) => FIN.init().then(() => FIN.setMeta(k, v)), rules: () => FIN_RULES,
  // Zahlungseingänge (Bank + Mollie) exakt und eindeutig → automatisch verbuchen (Simon 28.10.2026), jede Buchung mit „Rückgängig“
  autoPay: () => !!FIN_STATE.local && !!process.env.DATABASE_URL, today: () => viennaToday(),
  // nie still in gemeldete UVA-Zeiträume buchen (ältere/gemeldete Eingänge bleiben „Zur Prüfung“)
  reportedPeriods: () => steuerReportedPeriods(),
  notifyAuto: async list => { if (!process.env.DATABASE_URL || !list.length) return; const eu = n => (+n || 0).toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
    SEV_CACHE.at = 0; STEUER_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale();
    await PUSH.send("fin", list.length === 1 ? { title: "Zahlung eingegangen: " + (list[0].contact || list[0].payer || "Kunde") + " · " + eu(list[0].amount), body: "Rechnung " + (list[0].nr || "") + " automatisch verbucht – im Cockpit rückgängig machbar.", url: "/admin#geld", tag: "fin-auto" }
      : { title: list.length + " Zahlungen eingegangen", body: list.slice(0, 4).map(x => (x.contact || x.payer || "Kunde") + " · " + (x.nr || "") + " · " + eu(x.amount)).join("\n") + "\nAutomatisch verbucht – im Cockpit rückgängig machbar.", url: "/admin#geld", tag: "fin-auto" }); },
  notify: async (fresh, total) => { if (!process.env.DATABASE_URL || !fresh.length) return; await PUSH.send("fin", fresh.length === 1 && fresh[0].amount != null ? { title: "Buchung: " + (fresh[0].amount >= 0 ? "Eingang" : "Ausgang") + " iHv. " + Math.abs(fresh[0].amount).toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €", body: fresh[0].title + (fresh[0].detail ? "\n" + String(fresh[0].detail).slice(0, 140) : (total > 1 ? "\nInsgesamt " + total + " zur Prüfung" : "")),
    url: "/admin?fin=review#geld", tag: "fin-proposals" } : { title: "Buchung: " + fresh.length + " neue zur Prüfung", body: fresh.slice(0, 3).map(x => x.title + (x.amount != null ? " · " + x.amount.toLocaleString("de-AT", { minimumFractionDigits: 2 }) + " €" : "")).join("\n") + (total > fresh.length ? "\nInsgesamt " + total + " offen" : ""), url: "/admin?fin=review#geld", tag: "fin-proposals" }); } });
FIN_LOCAL.setProposer(FIN_PROP);
// Mollie als Zahlungskonto (nur lesend; Zugang über MOLLIE_ORG_TOKEN … in Railway) – Abruf importiert nur, Zuordnungen sind Vorschläge
const FIN_MOLLIE = require("./fin-mollie.js")({ L: FIN_LOCAL, P: () => FIN_PROP,
  // kochdu: Mollie-Connect-Zahlungen mit Bestelldatum (Provision → Bestellmonat)
  connectPayments: async () => { if (!KOCHDU.token) return []; const r = await fetch(KOCHDU.url + (KOCHDU.url.indexOf("?") > -1 ? "&" : "?") + "connect=1", { headers: { "x-api-token": KOCHDU.token }, signal: AbortSignal.timeout(20000) }); const j = await r.json().catch(() => ({})); return r.ok && j && Array.isArray(j.payments) ? j.payments : []; } });
const FIN_RULES = require("./fin-bankrules.js")({ L: FIN_LOCAL, P: () => FIN_PROP, getMeta: k => FIN.init().then(() => FIN.getMeta(k)), setMeta: (k, v) => FIN.init().then(() => FIN.setMeta(k, v)) });
// Belegdateien aus Rechnungsmails automatisch an Belege ohne Datei hängen: alle 15 Minuten (Postfach nur lesen)
const FIN_DOCMATCH = require("./fin-docmatch.js")({ L: FIN_LOCAL, P: () => FIN_PROP, getMeta: k => FIN.init().then(() => FIN.getMeta(k)), setMeta: (k, v) => FIN.init().then(() => FIN.setMeta(k, v)),
  snapshot: () => mailSnapshot(), fetchAtt: m => KI.fetchAttachment(m), kiReady: () => KI.docmatchReady(), kiExtract: (m, info) => KI.extractForDocmatch(m, info),
  onChange: () => { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); },
  // Dreiecksgeschäft: Bestellnummer → Lieferland (PRINT ist eine const weiter unten – erst zur Laufzeit aufgerufen)
  orderCountry: nr => { try { return PRINT && PRINT.orderCountry ? PRINT.orderCountry(nr) : Promise.resolve(""); } catch (e) { return Promise.resolve(""); } } });
// Railway-Rechnungen (PDF) holen und als Beleg ablegen – Verbindung mit der Kartenzahlung bestätigst du in „Zur Prüfung“
const FIN_RAILWAY = require("./fin-railway.js")({ L: FIN_LOCAL, gql: (q, v) => rwGQL(q, v), workspace: () => RW.workspace, getMeta: k => FIN.init().then(() => FIN.getMeta(k)), setMeta: (k, v) => FIN.init().then(() => FIN.setMeta(k, v)), onChange: () => { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); } });
// Railway-Rechnungen: täglich statt alle 6 h, letzter Lauf gemerkt, Start gestaffelt (Simon 16.11.2026)
setTimeout(function railwayInv() { (FIN_STATE.local && RW.token ? (jobDone("railwayInvoices"), FIN_RAILWAY.run()) : Promise.resolve()).catch(() => {}).finally(() => setTimeout(railwayInv, 24 * 3600e3).unref()); }, jobDelay("railwayInvoices", 24 * 3600e3, 4 * 60e3)).unref();
function docMatchTick() { if (FIN_STATE.local && process.env.DATABASE_URL && MAIL.url && MAIL.token) FIN_DOCMATCH.run(false).then(r => { if (r && r.proposed) console.log("Belegdateien:", r.proposed, "Zuordnung(en) zur Prüfung vorgeschlagen"); if (r && r.err) console.error("Belegdateien:", r.err); }).catch(e => console.error("Belegdateien:", e.message)); }
if (require.main === module) { setTimeout(docMatchTick, 3 * 60 * 1000); setInterval(docMatchTick, 60 * 60 * 1000); }   // stündlich statt alle 15 Minuten (KI-Kosten, Simon 16.11.2026)
const FIN_EBANK = require("./fin-ebank.js")({ L: FIN_LOCAL, hash: FIN_BANK.hash, getMeta: k => FIN.init().then(() => FIN.getMeta(k)), setMeta: (k, v) => FIN.init().then(() => FIN.setMeta(k, v)), after: async () => ({ mollie: await FIN_MOLLIE.relink().catch(() => 0), rules: await FIN_RULES.run().catch(() => ({ done: 0 })), auto: await autoBook().then(l => l.length).catch(() => 0) }) });
// Zahlungsaufträge (fin-pay.js): erfassen/KI aus Mail → in George freigeben (Enable Banking) oder QR/SEPA-Datei; Abgleich mit den Kontoumsätzen
const FIN_PAY = require("./fin-pay.js")({ DATA_DIR, firm: () => FIN_STATE.firm, ebank: FIN_EBANK,
  transactions: async () => { if (!FIN_STATE.local || !process.env.DATABASE_URL) return []; await FIN_LOCAL.load(); const from = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
    const accName = id => (FIN_LOCAL.get("CheckAccount", id) || {}).name || "";
    return FIN_LOCAL.all("CheckAccountTransaction").filter(x => +x.amount < 0 && String(x.valueDate || "").slice(0, 10) >= from).map(x => ({ id: x.id, date: String(x.valueDate || "").slice(0, 10), amount: +x.amount, iban: x.payeePayerAcctNo || "", name: x.payeePayerName || "", purpose: x.paymtPurpose || "", account: accName(x.checkAccount && x.checkAccount.id) })); } });
// George (PSD2) täglich – Prüfung stündlich, Abruf wenn letzter > 20 Std. her
setInterval(() => { FIN_EBANK.status().then(st => { if (FIN_STATE.local && st.configured && st.sessions.length && !st.running && (!st.at || Date.now() - Date.parse(st.at) > 20 * 3600 * 1000)) return FIN_EBANK.sync().then(() => { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); }); }).catch(e => console.error("Bank:", e.message)); }, 3600 * 1000);
const FIN_PAYPAL = require("./fin-paypal.js")({ L: FIN_LOCAL, after: async () => ({ mollie: await FIN_MOLLIE.relink().catch(() => 0), rules: await FIN_RULES.run().catch(() => ({ done: 0 })), auto: await autoBook().then(l => l.length).catch(() => 0) }) });
// Ausführung bestätigter Vorschläge: jeweils genau die Funktion, die früher automatisch lief
FIN_PROP.register("rule", { exec: it => FIN_RULES.acceptProposal(it.payload) });
["mollie-match", "mollie-fee", "mollie-payout", "mollie-income", "mollie-credit", "mollie-txfee"].forEach(k => FIN_PROP.register(k, { exec: it => FIN_MOLLIE.accept(k, it.payload) }));
FIN_PROP.register("transfer", { exec: it => FIN_LOCAL.pairApply(it.payload.aId, it.payload.bId) });
// Gutschrift zu einer Plattform-Rechnung (Kantineur-Erstattung/Rückbuchung, kochdu doppelt verrechnet): nur auf Klick, nie automatisch
const FIN_CREDIT = require("./fin-credit.js")({ L: FIN_LOCAL, P: () => FIN_PROP, today: () => viennaToday(), reportedPeriods: () => steuerReportedPeriods(), billing: () => readBilling() });
FIN_PROP.register("invoice-credit", { label: "Gutschrift zu Plattform-Rechnung", exec: it => FIN_CREDIT.exec(Object.assign({}, it.payload, { key: it.key })).then(r => { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return r; }), valid: it => FIN_CREDIT.valid(it) });
// Doppelzahlung zurückbekommen / Guthaben zurückgezahlt: nie automatisch, nur per Klick (rückgängig über Bank › Umsatz bzw. /admin/api/fin/payment)
FIN_PROP.register("mollie-refund", { label: "Mollie-Zahlung mit Erstattung", exec: it => FIN_LOCAL.mollieRefundApply(it.payload.pId, it.payload.rId), valid: it => FIN_LOCAL.mollieRefundValid(it.payload.pId, it.payload.rId) });
FIN_PROP.register("refund-pair", { exec: it => FIN_LOCAL.refundPairApply(it.payload.aId, it.payload.bId), valid: it => FIN_LOCAL.refundValid(it.payload.aId, it.payload.bId) });
FIN_PROP.register("credit-refund", { exec: it => FIN_LOCAL.creditRefund(it.payload.creditId, it.payload.txId), valid: it => { const c = FIN_LOCAL.get("CustomerCredit", it.payload.creditId); return !!c && +c.open > 0.004; } });
FIN_PROP.register("docmatch", { exec: it => FIN_DOCMATCH.handle({ op: "attach", confirm: true, voucherId: it.payload.voucherId, mailRef: it.payload.key }), valid: it => FIN_DOCMATCH.stillValid(it.payload) });
FIN_PROP.register("uva-payment", { exec: it => sevUstPayment({ confirm: true, key: it.payload.key, transactionId: it.payload.transactionId }), valid: it => { const e = readSteuer().uva[it.payload.key]; return !!e && !e.paid; } });
FIN_PROP.register("recurring-voucher", { exec: it => SEV_OPS.voucherOp({ confirm: true, op: "open", id: it.payload.voucherId }), valid: it => { const v = FIN_LOCAL.get("Voucher", it.payload.voucherId); return !!v && String(v.status) === "50"; } });
FIN_PROP.register("recurring-invoice", { exec: it => recurringInvoiceSend(it.payload.invoiceId), valid: it => { const i = FIN_LOCAL.get("Invoice", it.payload.invoiceId); return !!i && String(i.status) === "100" && !i.sendDate; } });
// Mahnungen zur Freigabe erscheinen ebenfalls unter „Zur Prüfung“ (virtuell aus dem Mahnlauf; Bestätigen = senden, Ablehnen = Stufe überspringen)
// Offene Belege ↔ passende Bankbuchung: immer frisch berechnet (virtuell), nur gute Treffer (Betrag + Datum, meist auch Name), jede Buchung nur beim besten Beleg
FIN_PROP.register("voucher-match", {
  label: "Beleg ↔ Bankbuchung verbinden",
  // teuer (jeder offene Beleg gegen alle offenen Umsätze) → im Hintergrund rechnen und 10 Min. zwischenspeichern; Liste blockiert nie
  list: async () => {
    if (!FIN_STATE.local) return [];
    const fresh = VM_CACHE.items && Date.now() - VM_CACHE.at < 10 * 60 * 1000;
    if (!fresh && !VM_CACHE.p) VM_CACHE.p = vmCompute().then(x => { VM_CACHE.items = x; VM_CACHE.at = Date.now(); }).catch(e => console.error("Beleg-Abgleich:", e.message)).finally(() => { VM_CACHE.p = null; });
    if (!fresh && VM_CACHE.p && !VM_CACHE.items) await Promise.race([VM_CACHE.p, new Promise(r => setTimeout(r, 6000))]);   // nur beim allerersten Mal warten – sonst sofort den letzten Stand zeigen, Neuberechnung läuft im Hintergrund   // kurz warten, damit frische Treffer gleich sichtbar sind
    const skip = (await FIN.getMeta("vmatchSkip").catch(() => null)) || {};
    return (VM_CACHE.items || []).filter(x => !skip[x.voucherId + ":" + x.txId] && (FIN_LOCAL.get("CheckAccountTransaction", x.txId) || {}).status === "100");
  },
  exec: async it => { VM_CACHE.at = 0; return SEV_OPS.bankOp({ confirm: true, txId: it.txId, op: "voucher", voucherId: it.voucherId }); },
  reject: async it => { const s = (await FIN.getMeta("vmatchSkip").catch(() => null)) || {}; s[it.voucherId + ":" + it.txId] = new Date().toISOString(); await FIN.setMeta("vmatchSkip", s); } });
// Echter Beleg nachgereicht (Wunsch Simon 05.11.2026, Leikermoser 20.08.): ein neu erfasster, offener Beleg mit gleichem Betrag (± 1 Cent) und Datum (± 3 Tage) wie ein
// bezahlter Eigenbeleg („Beleg verloren“) → Vorschlag: Bankzahlung vom Eigenbeleg lösen, dem echten Beleg zuordnen (mit Vorsteuer laut Beleg) und den Eigenbeleg löschen.
// Nur Vorschlag (Buchhaltung per Klick) – nie in schon gemeldete UVA-Zeiträume.
FIN_PROP.register("eigenbeleg-replace", {
  label: "Echter Beleg ersetzt Eigenbeleg",
  list: async () => {
    if (!FIN_STATE.local) return [];
    await FIN_LOCAL.load(); const out = [], rep = steuerReportedPeriods(), inRep = d => rep.some(r => d >= r.from && d <= r.to);
    const ebs = FIN_LOCAL.all("Voucher").filter(v => String(v.status) === "1000" && /Eigenbeleg/i.test(String(v.description || "")) && !v.enshrined);
    if (!ebs.length) return [];
    const logs = FIN_LOCAL.all("CheckAccountTransactionLog").filter(l => l.object && l.object.objectName === "Voucher");
    const skip = (await FIN.getMeta("ebrSkip").catch(() => null)) || {};
    for (const v of FIN_LOCAL.all("Voucher").filter(v => String(v.status) === "100" && String(v.creditDebit || "C") === "C" && v.document && v.document.id && !/Eigenbeleg/i.test(String(v.description || "")))) {
      const d = String(v.voucherDate || "").slice(0, 10), g = Math.abs(+v.sumGross || 0); if (!d || !(g > 0)) continue;
      const eb = ebs.find(e => Math.abs(Math.abs(+e.sumGross || 0) - g) < 0.011 && Math.abs(Date.parse(String(e.voucherDate).slice(0, 10)) - Date.parse(d)) <= 3 * 864e5);
      if (!eb || inRep(String(eb.voucherDate).slice(0, 10)) || skip[eb.id + ":" + v.id]) continue;
      const lg = logs.filter(l => String(l.object.id) === String(eb.id)); if (lg.length !== 1 || !lg[0].checkAccountTransaction) continue;
      out.push({ id: "ebr:" + eb.id + ":" + v.id, key: "ebr:" + eb.id + ":" + v.id, ebId: String(eb.id), voucherId: String(v.id), txId: String(lg[0].checkAccountTransaction.id), amount: g, date: d,
        title: "Echter Beleg „" + (v.supplierName || "") + "“ ersetzt " + String(eb.description || "Eigenbeleg").split(" · ")[0] + " · " + g.toFixed(2).replace(".", ",") + " €",
        detail: String(v.description || "").slice(0, 100) + " · Zahlung vom Eigenbeleg übernehmen, Eigenbeleg löschen" + (+v.sumTax > 0 ? " · Vorsteuer " + (+v.sumTax).toFixed(2).replace(".", ",") + " €" : ""), source: "Belege" });
    }
    return out;
  },
  reject: async it => { const sk = (await FIN.getMeta("ebrSkip").catch(() => null)) || {}; sk[it.ebId + ":" + it.voucherId] = new Date().toISOString(); await FIN.setMeta("ebrSkip", sk); },
  valid: it => { const eb = FIN_LOCAL.get("Voucher", it.ebId), v = FIN_LOCAL.get("Voucher", it.voucherId); return !!(eb && v && String(eb.status) === "1000" && String(v.status) === "100"); },
  exec: async it => {
    await SEV_OPS.voucherOp({ confirm: true, op: "reopen", id: it.ebId });
    try { await SEV_OPS.bankOp({ confirm: true, txId: it.txId, op: "voucher", voucherId: it.voucherId }); }
    catch (e) { await SEV_OPS.bankOp({ confirm: true, txId: it.txId, op: "voucher", voucherId: it.ebId }).catch(() => {}); throw e; }   // zurück wie vorher
    await SEV_OPS.voucherOp({ confirm: true, op: "draft", id: it.ebId }); await SEV_OPS.voucherOp({ confirm: true, op: "delete", id: it.ebId });
    VM_CACHE.at = 0; STEUER_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
    return { ok: true };
  } });
// Provisions-Gutschrift als Ausgabe erfasst (z. B. „Hermes Paketshop Provision Gutschrift 10/2026“ als Benzin mit Vorsteuer, Simon 06.11.2026):
// Gutschriften, die ein Partner FÜR Simon ausstellt, sind Einnahmen (USt 20 %, kein Vorsteuerabzug). Vorschlag: Entwurf auf Einnahme umstellen –
// Kategorie wie die letzte richtig verbuchte Gutschrift desselben Partners (sonst Erlös-/Provisionskategorie). Nur unverbuchte Entwürfe (status 50/100).
const CREDIT_IN_RX = /gutschrift|provision/i, CREDIT_PARTNER_RX = /paket.?shop|provision/i;
async function creditIncomeAccount(v) {
  const sup = String(v.supplierName || "").trim().toLowerCase();
  const prev = FIN_LOCAL.all("Voucher").filter(x => String(x.creditDebit) === "D" && String(x.status) === "1000" && String(x.supplierName || "").trim().toLowerCase() === sup && CREDIT_IN_RX.test(String(x.description || "")))
    .sort((a, b) => String(b.voucherDate).localeCompare(String(a.voucherDate)))[0];
  const pp = prev && FIN_LOCAL.all("VoucherPos").find(p => p.voucher && String(p.voucher.id) === String(prev.id) && p.accountingType);
  if (pp) return { id: String(pp.accountingType.id), from: prev };
  const at = FIN_LOCAL.all("AccountingType").filter(a => String(a.active) !== "0").find(a => /provision/i.test(a.name || "")) || FIN_LOCAL.all("AccountingType").filter(a => String(a.active) !== "0").find(a => /erl[öo]s|umsatz/i.test(a.name || "") && /20/.test(a.name || ""));
  return at ? { id: String(at.id), from: null } : null;
}
FIN_PROP.register("credit-income", {
  label: "Gutschrift ist eine Einnahme",
  list: async () => {
    if (!FIN_STATE.local) return [];
    await FIN_LOCAL.load(); const out = [];
    for (const v of FIN_LOCAL.all("Voucher").filter(v => String(v.creditDebit || "C") === "C" && ["50", "100"].indexOf(String(v.status)) > -1 && CREDIT_IN_RX.test(String(v.description || "")) && CREDIT_PARTNER_RX.test(String(v.description || "") + " " + String(v.supplierName || "")))) {
      const g = Math.abs(+v.sumGross || 0); if (!(g > 0)) continue;
      const acc = await creditIncomeAccount(v); if (!acc) continue;
      const atName = ((FIN_LOCAL.get("AccountingType", acc.id) || {}).name) || "Erlöse";
      out.push({ id: "cin:" + v.id, key: "cin:" + v.id, voucherId: String(v.id), amount: g, date: String(v.voucherDate || "").slice(0, 10), payload: { voucherId: String(v.id), at: acc.id },
        title: "„" + (v.supplierName || "Gutschrift") + "“ ist eine Einnahme, keine Ausgabe · " + g.toFixed(2).replace(".", ",") + " €",
        detail: String(v.description || "").slice(0, 90) + " · als Einnahme „" + atName + "“ mit 20 % USt erfassen" + (acc.from ? " (wie " + String(acc.from.description || "").slice(0, 40) + ")" : ""), source: "Belege" });
    }
    return out;
  },
  valid: it => { const v = FIN_LOCAL.get("Voucher", (it.payload || it).voucherId); return !!(v && String(v.creditDebit || "C") === "C" && ["50", "100"].indexOf(String(v.status)) > -1); },
  exec: async it => {
    const p = it.payload || it, v = FIN_LOCAL.get("Voucher", p.voucherId); if (!v) throw new Error("Beleg nicht mehr vorhanden");
    if (["50", "100"].indexOf(String(v.status)) < 0) throw new Error("Beleg ist schon verbucht – bitte von Hand prüfen");
    const ps = FIN_LOCAL.all("VoucherPos").filter(x => x.voucher && String(x.voucher.id) === String(v.id));
    const g = Math.round(Math.abs(+v.sumGross || 0) * 100) / 100, rate = 20;
    const body = { voucher: { id: v.id, objectName: "Voucher", mapAll: true, creditDebit: "D", taxType: "default", taxRule: null, reverseCharge: false },
      voucherPosSave: [{ objectName: "VoucherPos", mapAll: true, accountingType: { id: p.at, objectName: "AccountingType" }, taxRate: rate, net: false, sumGross: g, sumNet: sevNet(g, rate), comment: String(v.description || "").slice(0, 250) }],
      voucherPosDelete: ps.map(x => ({ id: x.id, objectName: "VoucherPos" })) };
    await sev("POST", "/Voucher/Factory/saveVoucher", { body, timeout: 40000 });
    VM_CACHE.at = 0; STEUER_CACHE.at = 0; SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
    return { ok: true };
  } });
// Doppelter Mollie-Anfangsbestand (Simon 07.11.2026): der Anfangsbestand beim Umstieg wurde berechnet, bevor ältere Zahlungen und Auszahlungen
// nachimportiert waren – dasselbe Geld steckt dann doppelt im Saldo. Vorschlag nur, wenn ohne den Anfangsbestand der Saldo genau dem passt, was
// Mollie verfügbar meldet (Saldo minus „in Bearbeitung“). Der Anfangsbestand hat keine Buchungswirkung (Status 400), nur der Kontosaldo ändert sich.
FIN_PROP.register("mollie-opening", {
  label: "Doppelter Mollie-Anfangsbestand",
  list: async () => {
    if (!FIN_STATE.local) return [];
    await FIN_LOCAL.load(); const out = [], r2 = x => Math.round(x * 100) / 100;
    for (const acc of FIN_LOCAL.all("CheckAccount").filter(a => a.mollieBalance && a.mollieApiBalance != null)) {
      const txs = FIN_LOCAL.all("CheckAccountTransaction").filter(x => x.checkAccount && String(x.checkAccount.id) === String(acc.id));
      const op = txs.find(x => x.mollieType === "opening"); if (!op || Math.abs(+op.amount || 0) < 0.005) continue;
      if (FIN_LOCAL.all("CheckAccountTransactionLog").some(l => l.checkAccountTransaction && String(l.checkAccountTransaction.id) === String(op.id))) continue;
      const book = r2(txs.reduce((a, x) => a + (+x.amount || 0), 0)), avail = r2((+acc.mollieApiBalance || 0) - (+acc.mollieApiPending || 0)), oa = r2(+op.amount || 0);
      if (Math.abs(book - avail) < 0.02 || Math.abs(book - oa - avail) >= 0.02) continue;
      out.push({ id: "mop:" + op.id, key: "mop:" + op.id, amount: Math.abs(oa), date: String(op.valueDate || "").slice(0, 10), payload: { txId: String(op.id), accId: String(acc.id) },
        title: "„" + acc.name + "“: Anfangsbestand " + oa.toFixed(2).replace(".", ",") + " € ist doppelt – entfernen",
        detail: "Saldo im Cockpit " + book.toFixed(2).replace(".", ",") + " €, Mollie meldet verfügbar " + avail.toFixed(2).replace(".", ",") + " €. Ohne den Anfangsbestand passt es genau. Keine Steuer- oder Umsatzwirkung, nur der Kontosaldo.", source: "Bank" });
    }
    return out;
  },
  valid: it => { const p = it.payload || it, t = FIN_LOCAL.get("CheckAccountTransaction", p.txId); return !!(t && t.mollieType === "opening" && Math.abs(+t.amount || 0) >= 0.005); },
  exec: async it => {
    const p = it.payload || it, t = FIN_LOCAL.get("CheckAccountTransaction", p.txId);
    if (!t || t.mollieType !== "opening") throw new Error("Anfangsbestand nicht mehr vorhanden");
    if (FIN_LOCAL.all("CheckAccountTransactionLog").some(l => l.checkAccountTransaction && String(l.checkAccountTransaction.id) === String(t.id))) throw new Error("Anfangsbestand ist inzwischen verknüpft – bitte von Hand prüfen");
    // auf 0 setzen statt löschen – sonst legt der nächste Mollie-Abruf einen neuen Anfangsbestand an
    t.paymtPurpose = String(t.paymtPurpose || "Anfangsbestand") + " – war doppelt (" + (+t.amount || 0).toFixed(2) + " €), am " + new Date().toISOString().slice(0, 10) + " auf 0 gesetzt"; t.amount = "0";
    await FIN_LOCAL.save("CheckAccountTransaction", t);
    SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches();
    return { ok: true };
  } });
// Ratenkauf (Simon 07.11.2026, MacBook über asgoodasnew): Raten gehören als Teilzahlung an den einen offenen Beleg.
// „rate-open“: offener Umsatz mit dem gleichen Betrag und Zahler wie mindestens zwei frühere Raten → an den Beleg hängen.
// „rate-dup“: eigener Beleg ohne Datei, angelegt für eine einzelne Rate (Betrag = Rate, gleicher Lieferant) → Rate an den Hauptbeleg, Extra-Beleg weg.
// Zahlungs-Logs je Beleg EINMAL indizieren (Simon 16.11.2026 – vorher je Beleg alle Logs durchsucht)
function voucherLogIndex() { const m = new Map(); FIN_LOCAL.all("CheckAccountTransactionLog").forEach(l => { if (!l.object || l.object.objectName !== "Voucher") return; const k = String(l.object.id); const a = m.get(k); if (a) a.push(l); else m.set(k, [l]); }); return m; }
function rateVouchers(idx) {
  const L = FIN_LOCAL, li = idx || voucherLogIndex(), r2 = x => Math.round(x * 100) / 100, out = [];
  for (const m of L.all("Voucher").filter(v => ["100", "750"].indexOf(String(v.status)) > -1 && String(v.creditDebit || "C") === "C")) {
    const ls = li.get(String(m.id)) || [], by = {};
    ls.forEach(l => { const t = L.get("CheckAccountTransaction", l.checkAccountTransaction && l.checkAccountTransaction.id); if (!t) return; const k = r2(Math.abs(+l.amountPaid || 0)) + "|" + String(t.payeePayerName || "").toLowerCase(); (by[k] = by[k] || []).push(t); });
    const paid = r2(ls.reduce((a, l) => a + (+l.amountPaid || 0), 0)), offen = r2(Math.abs(+m.sumGross || 0) - paid);
    Object.keys(by).filter(k => by[k].length >= 2).forEach(k => out.push({ m, rate: +k.split("|")[0], payee: k.split("|").slice(1).join("|"), offen }));
  }
  return out;
}
FIN_PROP.register("rate-open", {
  label: "Rate an den Beleg hängen",
  list: async () => {
    if (!FIN_STATE.local) return []; await FIN_LOCAL.load(); const out = [];
    for (const R of rateVouchers()) for (const t of FIN_LOCAL.all("CheckAccountTransaction").filter(t => String(t.status) === "100" && Math.abs(Math.abs(+t.amount || 0) - R.rate) < 0.005 && +t.amount < 0 && String(t.payeePayerName || "").toLowerCase() === R.payee && R.offen >= R.rate - 0.02)) {
      out.push({ id: "rto:" + t.id, key: "rto:" + t.id, amount: R.rate, date: String(t.valueDate || "").slice(0, 10), payload: { txId: String(t.id), voucherId: String(R.m.id) },
        title: "Rate " + R.rate.toFixed(2).replace(".", ",") + " € vom " + String(t.valueDate || "").slice(0, 10).split("-").reverse().join(".") + " → Beleg " + (R.m.supplierName || "") + " " + (R.m.description || ""),
        detail: "Wie die bisherigen Raten als Teilzahlung an den offenen Beleg (noch offen " + R.offen.toFixed(2).replace(".", ",") + " €). Verwendungszweck diesmal: „" + String(t.paymtPurpose || "").slice(0, 40) + "“", source: "Bank" });
    }
    return out;
  },
  valid: it => { const p = it.payload || it, t = FIN_LOCAL.get("CheckAccountTransaction", p.txId), v = FIN_LOCAL.get("Voucher", p.voucherId); return !!(t && String(t.status) === "100" && v && String(v.status) !== "1000"); },
  exec: async it => {
    const p = it.payload || it, t = FIN_LOCAL.get("CheckAccountTransaction", p.txId); if (!t || String(t.status) !== "100") throw new Error("Umsatz ist nicht mehr offen");
    await FIN_LOCAL.request("PUT", "/Voucher/" + p.voucherId + "/bookAmount", { body: { amount: Math.round(Math.abs(+t.amount) * 100) / 100, date: String(t.valueDate || "").slice(0, 10), checkAccountTransaction: { id: String(t.id) } } });
    SEV_CACHE.at = 0; STEUER_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return { ok: true };
  } });
FIN_PROP.register("rate-dup", {
  label: "Rate doppelt als eigener Beleg",
  list: async () => {
    if (!FIN_STATE.local) return []; await FIN_LOCAL.load(); const out = [], L = FIN_LOCAL, li = voucherLogIndex();
    const low = x => String(x || "").toLowerCase().trim();
    for (const R of rateVouchers(li)) for (const v of L.all("Voucher").filter(v => String(v.id) !== String(R.m.id) && low(v.supplierName) === low(R.m.supplierName) && Math.abs(Math.abs(+v.sumGross || 0) - R.rate) < 0.005 && String(v.creditDebit || "C") === "C" && !v.document && !v.docId && !v.enshrined)) {
      const ls = li.get(String(v.id)) || []; if (ls.length !== 1) continue;
      const t = L.get("CheckAccountTransaction", ls[0].checkAccountTransaction && ls[0].checkAccountTransaction.id); if (!t || String(t.payeePayerName || "").toLowerCase() !== R.payee) continue;
      out.push({ id: "rtd:" + v.id, key: "rtd:" + v.id, amount: R.rate, date: String(v.voucherDate || "").slice(0, 10), payload: { dupId: String(v.id), voucherId: String(R.m.id), txId: String(t.id), logId: String(ls[0].id) },
        title: "Rate vom " + String(t.valueDate || "").slice(0, 10).split("-").reverse().join(".") + " ist doppelt als eigener Beleg erfasst – an den Hauptbeleg hängen",
        detail: "Beleg „" + (v.description || "") + "“ (" + R.rate.toFixed(2).replace(".", ",") + " €, ohne Datei) wird entfernt, die Zahlung kommt als Teilzahlung an „" + (R.m.supplierName || "") + " " + (R.m.description || "") + "“. Sonst ist die Rate doppelt als Ausgabe drin.", source: "Belege" });
    }
    return out;
  },
  valid: it => { const p = it.payload || it; return !!(FIN_LOCAL.get("Voucher", p.dupId) && FIN_LOCAL.get("Voucher", p.voucherId)); },
  exec: async it => {
    const p = it.payload || it, L = FIN_LOCAL, v = L.get("Voucher", p.dupId), t = L.get("CheckAccountTransaction", p.txId); if (!v || !t) throw new Error("Beleg oder Umsatz nicht mehr vorhanden");
    if (v.enshrined || (L.isLocked && L.isLocked("Voucher", v))) throw new Error("Beleg ist festgeschrieben – bitte von Hand korrigieren");
    for (const l of L.all("CheckAccountTransactionLog").filter(l => l.object && l.object.objectName === "Voucher" && String(l.object.id) === String(v.id))) await L.del("CheckAccountTransactionLog", l.id);
    for (const ps of L.positionsOf("Voucher", v.id)) await L.del("VoucherPos", ps.id);
    await L.del("Voucher", v.id);
    t.status = "100"; await L.save("CheckAccountTransaction", t);
    await L.request("PUT", "/Voucher/" + p.voucherId + "/bookAmount", { body: { amount: Math.round(Math.abs(+t.amount) * 100) / 100, date: String(t.valueDate || "").slice(0, 10), checkAccountTransaction: { id: String(t.id) } } });
    SEV_CACHE.at = 0; STEUER_CACHE.at = 0; VM_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); return { ok: true };
  } });
const VM_CACHE = { at: 0, items: null, p: null };
// jede Buchungsänderung (Beleg, Zahlung, Import) → Beleg-Abgleich neu rechnen
if (SEV_OPS && SEV_OPS.resetCaches && !SEV_OPS._vmHook) { const rc = SEV_OPS.resetCaches; SEV_OPS.resetCaches = function () { VM_CACHE.at = 0; return rc.apply(this, arguments); }; SEV_OPS._vmHook = true; }
async function vmCompute() {
    await FIN_LOCAL.load(); const best = {}, skip = {}; let vmN = 0; VM_CACHE.run = { start: Date.now(), n: 0, cand: 0 };
    const lim = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
    for (const v of FIN_LOCAL.all("Voucher").filter(v => String(v.voucherType || "VOU") === "VOU" && ["100", "750"].indexOf(String(v.status)) > -1 && String(v.voucherDate || "").slice(0, 10) >= lim && Math.abs(+v.sumGross || 0) - (+v.paidAmount || 0) > 0.005)) {
      if (++vmN % 15 === 0) await new Promise(r => setImmediate(r));   // Server zwischendurch atmen lassen
      VM_CACHE.run.n = vmN;
      let r; try { r = await FIN_PROP.suggestVoucher(v.id, { bare: true }); } catch (e) { VM_CACHE.run.err = String(e.message || e).slice(0, 200); continue; }
      if (VM_CACHE.run.n <= 40) (VM_CACHE.run.seen = VM_CACHE.run.seen || []).push(String(v.id) + ":" + ((r.candidates || [])[0] ? r.candidates[0].type + r.candidates[0].score : "-"));
      const c = (r.candidates || []).find(x => x.type === "tx" && x.score >= 60); if (!c || skip[v.id + ":" + c.id]) continue; VM_CACHE.run.cand++;
      if (!best[c.id] || best[c.id].score < c.score) best[c.id] = { score: c.score, v, c, open: r.voucher.open };
    }
    return Object.values(best).map(b => ({ id: "vm:" + b.v.id + ":" + b.c.id, key: "vm:" + b.v.id + ":" + b.c.id, voucherId: String(b.v.id), txId: String(b.c.id), amount: b.open, date: String(b.v.voucherDate || "").slice(0, 10),
      title: "Beleg „" + (b.v.supplierName || "ohne Lieferant") + "“ ↔ " + b.c.label, detail: (b.v.description ? String(b.v.description).slice(0, 80) + " · " : "") + b.c.sub + (b.c.why ? " · " + [].concat(b.c.why).join(", ") : ""), source: "Abgleich" }));
}
// Offene Ausgangsrechnungen ↔ Zahlungseingang am Konto (Rechnungsnummer im Zweck, Betrag, Kundenname) – wie Beleg-Abgleich, im Hintergrund gerechnet
const IM_CACHE = { at: 0, items: null, p: null };
// „Zur Prüfung“ vorwärmen: Abgleich Belege/Rechnungen ↔ Bank regelmäßig im Hintergrund rechnen, damit das Öffnen sofort geht
// Dabei: Doppelzahlung/Rückzahlung erkennen (nur Vorschlag) und eindeutige Zahlungseingänge automatisch verbuchen (autoBook)
async function autoBook() {
  if (!FIN_STATE.local || !process.env.DATABASE_URL) return [];
  const l = await FIN_PROP.autoBookIncoming();
  if (l.length) { console.log("Zahlungseingänge automatisch verbucht:", l.map(x => (x.nr || x.invoiceId) + " " + x.amount).join(", ")); SEV_CACHE.at = 0; STEUER_CACHE.at = 0; IM_CACHE.at = 0; VM_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); if (typeof COCKPIT_MEMO !== "undefined") COCKPIT_MEMO.stale(); }
  return l;
}
// Simon 16.11.2026: nur noch, wenn sich der Buchhaltungs-Stand seit dem letzten Lauf geändert hat (FIN_LOCAL.version: Speichern/Löschen/Import),
// sonst höchstens alle 30 min (zeitabhängige Regeln, z. B. „höchstens 60 Tage alt“). Geprüft wird weiter alle 4 min – das kostet nichts.
// „Zur Prüfung“ selbst rechnet beim Öffnen wie bisher frisch (FIN_PROP.view → list), der Lauf hier wärmt nur vor.
// Neustart: lief das Vorwärmen vor weniger als 30 min (gespeichert), gilt der Stand nach dem Laden als aktuell – kein Lauf direkt nach jedem Deploy
let WARM_PROP = { ver: -1, at: 0 }, WARM_FIRST = true;
setTimeout(function warmProposals() {
  if (WARM_FIRST) { WARM_FIRST = false; if (!jobDue("warmProposals", 30 * 60e3)) { const at0 = jobLast("warmProposals"); FIN_LOCAL.load().then(() => { WARM_PROP = { ver: FIN_LOCAL.version ? FIN_LOCAL.version() : -1, at: at0 }; }).catch(() => {}).finally(() => setTimeout(warmProposals, 4 * 60e3)); return; } }
  const due = () => !FIN_LOCAL.version || FIN_LOCAL.version() !== WARM_PROP.ver || Date.now() - WARM_PROP.at > 30 * 60e3;
  (FIN_STATE.local ? FIN_LOCAL.load().then(() => { if (!due()) return "skip";
    return FIN_LOCAL.pairTransfers().then(() => FIN_LOCAL.refundScan().catch(e => console.error("Doppelzahlung erkennen:", e.message))).then(() => FIN_LOCAL.mollieRefundScan().catch(e => console.error("Mollie-Erstattung erkennen:", e.message))).then(() => autoBook().catch(e => console.error("Automatisch verbuchen:", e.message))).then(() => FIN_PROP.view())
      .then(() => { WARM_PROP = { ver: FIN_LOCAL.version ? FIN_LOCAL.version() : -1, at: Date.now() }; jobDone("warmProposals"); }); }) : Promise.resolve()).catch(e => console.error("Vorschläge vorwärmen:", e.message)).finally(() => setTimeout(warmProposals, 4 * 60e3)); }, 20e3).unref();
async function imCompute() {
  await FIN_LOCAL.load(); const best = {}; let n = 0;
  for (const t of FIN_LOCAL.all("CheckAccountTransaction").filter(t => String(t.status) === "100" && +t.amount > 0 && !t.transitWith && !t.mollieType && !t.cashLocked)) {
    if (++n % 15 === 0) await new Promise(r => setImmediate(r));
    let r; try { r = await FIN_PROP.suggestTx(t.id, { bare: true }); } catch (e) { continue; }
    const c = (r.candidates || []).find(x => x.type === "invoice" && x.score >= 60); if (!c) continue;
    if (!best[c.id] || best[c.id].score < c.score) best[c.id] = { score: c.score, t, c };
  }
  return Object.values(best).map(b => { const over = Math.round((+b.t.amount - (+b.c.amount || 0)) * 100) / 100;
    return { id: "im:" + b.c.id + ":" + b.t.id, key: "im:" + b.c.id + ":" + b.t.id, invoiceId: String(b.c.id), txId: String(b.t.id), amount: +b.t.amount, date: String(b.t.valueDate || "").slice(0, 10), open: +b.c.amount || 0, over: over > 0.004 ? over : 0,
    title: b.c.label + " ↔ Zahlungseingang " + (b.t.payeePayerName || "") + " · " + (+b.t.amount).toFixed(2).replace(".", ",") + " €" + (over > 0.004 ? " · Überzahlung " + over.toFixed(2).replace(".", ",") + " € – beim Bestätigen zuordnen" : ""), detail: String(b.t.paymtPurpose || "").replace(/\s+/g, " ").slice(0, 120) + (b.c.why ? " · " + [].concat(b.c.why).join(", ") : (b.c.reason ? " · " + b.c.reason : "")), source: "Abgleich" }; });
}
FIN_PROP.register("invoice-match", {
  label: "Rechnung ↔ Zahlungseingang verbinden",
  list: async () => {
    if (!FIN_STATE.local) return [];
    const fresh = IM_CACHE.items && Date.now() - IM_CACHE.at < 10 * 60 * 1000 && IM_CACHE.at > VM_CACHE.at - 1;
    if (!fresh && !IM_CACHE.p) IM_CACHE.p = imCompute().then(x => { IM_CACHE.items = x; IM_CACHE.at = Date.now(); }).catch(e => console.error("Rechnungs-Abgleich:", e.message)).finally(() => { IM_CACHE.p = null; });
    if (!fresh && IM_CACHE.p && !IM_CACHE.items) await Promise.race([IM_CACHE.p, new Promise(r => setTimeout(r, 6000))]);   // nur beim allerersten Mal warten – sonst sofort den letzten Stand zeigen, Neuberechnung läuft im Hintergrund
    const skip = (await FIN.getMeta("vmatchSkip").catch(() => null)) || {};
    return (IM_CACHE.items || []).filter(x => !skip["inv:" + x.invoiceId + ":" + x.txId] && (FIN_LOCAL.get("CheckAccountTransaction", x.txId) || {}).status === "100");
  },
  exec: async it => { if (it.over > 0.004) throw new Error("Überzahlung " + it.over.toFixed(2).replace(".", ",") + " € – bitte einzeln bestätigen und auswählen, woher die Differenz kommt");
    IM_CACHE.at = 0; VM_CACHE.at = 0; return SEV_OPS.bankOp({ confirm: true, txId: it.txId, op: "invoice", invoiceId: it.invoiceId }); },
  reject: async it => { const s = (await FIN.getMeta("vmatchSkip").catch(() => null)) || {}; s["inv:" + it.invoiceId + ":" + it.txId] = new Date().toISOString(); await FIN.setMeta("vmatchSkip", s); } });
FIN_PROP.register("dunning", {
  list: async () => { const st = await dunState(); if (!st.settings.enabled) return []; return dunProposals(st).map(x => ({ id: "dun:" + x.id, key: "dun:" + x.id + ":" + x.level, invoiceId: x.id, amount: x.open, date: x.due, title: x.title + " zu " + x.nr + " · " + (x.contact || "—"), detail: x.overdueDays + " Tage überfällig" + (x.fee > 0 ? " · Mahngebühr " + x.fee.toFixed(2).replace(".", ",") + " €" : "") + (x.email ? " · an " + x.email : "") + (x.hint ? " · " + x.hint : ""), source: "Mahnlauf", hint: x.hint || "" })); },
  exec: async it => { const st = await dunState(), pr = dunProposals(st).find(x => x.id === it.invoiceId); if (!pr) throw new Error("Mahnung ist nicht mehr fällig"); const r = await dunSend(st, [pr]); if (!r[0] || !r[0].ok) throw new Error((r[0] && r[0].error) || "Senden fehlgeschlagen"); return r[0]; },
  reject: async it => { const st = await dunState(), pr = dunProposals(st).find(x => x.id === it.invoiceId); if (pr) { st.skip[pr.id] = pr.level; await FIN.setMeta("dunning", st); } } });
// ── Druckshop www.fs-creative.at/print (print-shop.js): Bestellungen landen „Zur Prüfung“ und unter „Druckaufträge“ – bei Print.com bestellt wird nur per Klick ──
const PRINT_BILD = require("./print-bild.js");   // Bild-Proxy für Druckshop-Produktbilder (images.ctfassets.net)
// Google-Link „Bewertung schreiben“ des Unternehmensprofils FS Creative (Druckshop, Simon: „Google link dann einfach zu fs creative profil“):
// Railway-Variable PRINT_GOOGLE_REVIEW_URL hat Vorrang, sonst seo.js reviewUrl() (Business Profile, Standort „FS Creative“, dort zwischengespeichert).
// Blockiert nie: Abruf im Hintergrund, bis dahin der letzte bekannte Wert bzw. "".
const GREVIEW = { at: 0, url: "", p: null };
function googleReviewUrl() {
  const env = String(process.env.PRINT_GOOGLE_REVIEW_URL || "").trim(); if (env) return env;
  let fn = null; try { fn = SEO && typeof SEO.reviewUrl === "function" ? SEO.reviewUrl : null; } catch (e) { fn = null; }   // SEO wird erst weiter unten angelegt
  if (fn && !GREVIEW.p && Date.now() - GREVIEW.at > 10 * 60e3) {
    GREVIEW.at = Date.now();
    GREVIEW.p = Promise.race([fn(), new Promise(r => { const tm = setTimeout(() => r(GREVIEW.url), 20000); if (tm.unref) tm.unref(); })])
      .then(url => { if (/^https:\/\//.test(String(url || ""))) GREVIEW.url = String(url); }).catch(e => console.error("Google-Bewertungslink:", e.message)).finally(() => { GREVIEW.p = null; });
  }
  return GREVIEW.url;
}
// Auslandsshops (fr, cz, ee, it, es, pl, pt, se, dk): Pfadkürzel/Sprachen aus SHOP_LANGS in print-shop.js – eine Quelle für die Weiterleitung an PRINT.handlePublic und llms.txt
const PRINT_LG_BY_PATH = require("./print-shop.js").LG_BY_PATH, PRINT_LGP = Object.keys(PRINT_LG_BY_PATH).join("|");
const PRINT_I18N_RX = new RegExp("^\\/print\\/i18n-(" + Object.values(PRINT_LG_BY_PATH).join("|") + ")\\.js$");                 // Wörterbücher print/i18n-<lang>.js
const PRINT_LG_PAGE_RX = new RegExp("^\\/print\\/(" + PRINT_LGP + ")\\/[a-z0-9]+(-[a-z0-9]+)*\\/?$");                              // /print/<kürzel>/<slug>
const PRINT_LG_GUIDE_RX = new RegExp("^\\/print\\/(" + PRINT_LGP + ")\\/[a-z]+\\/[a-z0-9-]+\\/?$");                                 // Ratgeber /print/<kürzel>/<pfad>/<slug>
const PRINT_LG_LLMS_RX = new RegExp("^\\/print\\/(" + PRINT_LGP + ")\\/llms(-full)?\\.txt$");
// Shopping-Feeds /print/merchant-<kürzel>.xml aus FEED_OF in print-shop.js (auch merchant-en-ee.xml … für die englischen Feeds der Länder mit Landesshop)
const PRINT_FEED_RX = require("./print-shop.js").LG_FEED_RX || /^\/print\/merchant-[a-z]{2}(-[a-z]{2})?\.xml$/;
const PRINT = require("./print-shop.js")({ DATA_DIR, ORIGIN, send, sendGz, fin: FIN, firm: () => FIN_STATE.firm, adminAuthed, ki: KI,
  saveLead: async (d, opt) => { const l = makeLead(d); const r = await saveLead(l, opt); return r.stored || r.mailed ? l : null; }, leads: () => readLeads(),
  mailSend: m => mailApiSend(m), notifyTo: LEAD_TO,
  uidValid: v => STEUER_CALC.uidValid(v), viesCheck: v => viesCheck(v),
  createInvoice: pl => sevCreateInvoice(pl),
  invPaid: (nr, info) => molliePaidMark(nr, info),   // Rechnungs-Zahlungslink bei Mollie bezahlt → Vermerk, kein Mahnvorschlag
  invoiceNr: id => SEV_OPS.invoiceDetail(id).then(d => (d && d.nr) || ""),
  // Status vor dem Senden prüfen (von Hand schon versendet → nicht doppelt mailen); "" = unbekannt
  invoiceStatus: id => SEV_OPS.invoiceDetail(id).then(d => String((d && d.status) || "")).catch(() => ""),
  // nach dem Senden: offene Mollie-Zahlung dieser Rechnung zuordnen – exakt + Mollie-ID im Rechnungstext → automatisch verbucht (mit „Rückgängig“),
  // sonst bzw. bei alter Zahlung/gemeldetem Zeitraum als Vorschlag „Zur Prüfung“ (fin-mollie.js autoMatch)
  sendInvoice: (id, to, subject, text) => SEV_OPS.invoiceOp({ confirm: true, op: "send", id, toEmail: to, subject, text }).then(r => { SEV_CACHE.at = 0;
    if (process.env.DATABASE_URL && FIN_STATE.local) setTimeout(() => FIN_MOLLIE.rematch().catch(e => console.error("Mollie-Rematch:", e.message)), 2000);
    return r; }),
  deleteInvoice: id => sev("DELETE", "/Invoice/" + String(id).replace(/\D/g, "")).then(r => { SEV_CACHE.at = 0; return r; }),
  propose: pl => process.env.DATABASE_URL ? FIN_PROP.add(pl) : Promise.resolve(false),
  googleReviewUrl: () => googleReviewUrl(),
  onOrder: o => { try { printTaskSync(o); } catch (e) { console.error("Aufträge (Druck):", e.message); } },
  onOrders: list => printTaskSyncMany(list), tasksOn: () => PRINT_TASKS,
  seo: () => { try { return SEO; } catch (e) { return null; } },   // Ratgeber (print-blog.js): Suchbegriffe + Beitrag im Google-Profil; SEO wird erst weiter unten angelegt
  push: (topic, msg) => process.env.DATABASE_URL ? PUSH.send(topic, msg) : Promise.resolve(0) });
setTimeout(() => PRINT.syncTasks().catch(e => console.error("Aufträge (Druck):", e.message)), 15 * 1000).unref();   // offene Druckaufträge nach dem Start ins Board
// Sitemap: statische sitemap.xml (Druckshop-Blöcke nur wenn öffentlich) + Druckshop-Seiten (Preisübersicht, Kategorien, Produkte).
// strict (IndexNow): Fehler im Druckshop-Teil werfen statt still weglassen – sonst gälten alle Shop-Seiten als entfernt
async function sitemapXml(data, on, strict) {
  let out = printLiveBlocks(data, on);
  if (on && PRINT.sitemapExtra) { try { out = out.replace("</urlset>", await PRINT.sitemapExtra() + "</urlset>"); } catch (e) { if (strict) throw e; } }
  return out;
}
// ── IndexNow (indexnow.js): neue/geänderte Seiten der Sitemap täglich an Bing & Co. melden (speist ChatGPT-Suche, Copilot, DuckDuckGo) – nur in Produktion, im Hintergrund ──
// Signatur je Adresse: lastmod der statischen Sitemap, für Shop-Seiten die Inhalts-Prüfsumme aus print-shop.js (deren lastmod ist immer „heute“)
async function indexEntries() {
  const on = await Promise.resolve(PRINT && PRINT.liveReady ? PRINT.liveReady() : false).catch(() => false);
  const xml = await sitemapXml(await fs.promises.readFile(path.join(ROOT, "sitemap.xml"), "utf8"), on, true);
  const sigs = on && PRINT.indexSigs ? await PRINT.indexSigs() : {};
  return (xml.match(/<url>[\s\S]*?<\/url>/g) || []).map(u => { const loc = ((u.match(/<loc>([^<]+)<\/loc>/) || [])[1] || "").trim().replace(/&amp;/g, "&"), lm = (u.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1] || "";
    return { loc, sig: sigs[loc] || lm }; }).filter(e => e.loc);
}
const INDEXNOW = require("./indexnow.js")({ DATA_DIR, origin: ORIGIN, entries: indexEntries });
if (require.main === module) INDEXNOW.start();
// ── Website-Chat (chat.js): Live-Chat auf der Website, offline antwortet die KI (ki.js, Funktion „chat“) und legt Leads an ──
const VIW = require("./viw-cloud.js")({ send, mailAttachment: fetchMailAttachment, DATA_DIR, secret: ADMIN_SECRET });
const MKT = require("./marketing.js")({ send, DATA_DIR, ROOT, secret: ADMIN_SECRET, KI: () => KI, publicBase: ORIGIN,
  push: (topic, msg) => process.env.DATABASE_URL ? PUSH.send(topic, msg) : Promise.resolve(0),
  printProducts: n => PRINT && PRINT.marketingProducts ? PRINT.marketingProducts(n) : Promise.resolve([]),   // Produktfotos aus dem Druckshop für die Marke „druckshop“
  // Verlosung unter kochdu-Registrierungen: kochdu liefert nur Vorname + Kunden-ID; Name/E-Mail nur einzeln für Gewinner
  kochdu: async (query) => { if (!KOCHDU.token) throw new Error("kochdu ist im Cockpit nicht verbunden (KOCHDU_STATS_TOKEN fehlt)");
    const r = await fetch(KOCHDU.url + (KOCHDU.url.indexOf("?") > -1 ? "&" : "?") + query, { headers: { "x-api-token": KOCHDU.token }, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null); if (!r.ok || !j || !j.ok) throw new Error(r.status === 404 ? "Bei kochdu nicht gefunden" : "kochdu antwortet nicht (HTTP " + r.status + ")"); return j; } });
// ── SEO (seo.js): alle eigenen Websites prüfen, PageSpeed, KI-Vorschläge, Google Search Console + Unternehmensprofil – Cockpit-Seite admin-cockpit/zseo.js ──
const IGP = require("./ig-partner.js")({ send, secret: ADMIN_SECRET, publisher: MKT.publisher, appCfg: k => MKT.posts.appCfg(k) });   // Instagram-Anmeldung für Kundenseiten
const SEO = require("./seo.js")({ send, DATA_DIR, secret: ADMIN_SECRET, publicBase: ORIGIN, KI: () => KI, googleApp: () => MKT.googleApp(),
  sites: async () => cockpitSites(await sitesSnapshot(), readBilling()) });
if (require.main === module) setInterval(() => SEO.tick().catch(() => {}), 30 * 60 * 1000).unref();
// ── WhatsApp nur lesen (whatsapp.js): Cloud API mit Coexistence – Webhook /api/whatsapp/webhook, Cockpit „Chat“ → WhatsApp, Push-Thema „wa“ ──
const WA = require("./whatsapp.js")({ send, DATA_DIR, secret: ADMIN_SECRET, publicBase: ORIGIN, background: require.main === module,
  push: (topic, msg) => process.env.DATABASE_URL ? PUSH.send(topic, msg) : Promise.resolve(0) });
const CHAT = require("./chat.js")({ DATA_DIR, send, sendGz, fin: FIN, ki: KI, leadTopics: LEAD_TOPICS, printPrices: () => (PRINT && PRINT.chatPrices ? PRINT.chatPrices() : ""), printProducts: q => (PRINT && PRINT.chatProducts ? PRINT.chatProducts(q) : Promise.resolve("")), printKnowledge: () => (PRINT && PRINT.shopKnowledge ? PRINT.shopKnowledge() : ""), printOffer: (t, o) => (PRINT && PRINT.chatOffer ? PRINT.chatOffer(t, o) : Promise.resolve("")),
  saveLead: async (d, opt) => { const l = makeLead(d); const r = await saveLead(l, opt); return r.stored || r.mailed ? Object.assign(l, { taskId: r.taskId || "", isLead: !!(opt && opt.lead === true) }) : null; },
  push: (topic, msg) => process.env.DATABASE_URL ? PUSH.send(topic, msg) : Promise.resolve(0) });
// ── Reklamationen (claims.js): Erkennung in neuen Mails (nach den Mail-Regeln) und Besucher-Chats, Cockpit „Reklamationen“ ──
const CLAIMS = require("./claims.js")({ send, body: sevBody, ki: KI, print: () => PRINT, chat: () => CHAT,
  getMeta: k => process.env.DATABASE_URL ? FIN.init().then(() => FIN.getMeta(k)) : Promise.resolve(null),
  setMeta: (k, v) => process.env.DATABASE_URL ? FIN.init().then(() => FIN.setMeta(k, v)) : Promise.resolve(),
  snapshot: () => mailSnapshot(), push: (topic, msg) => process.env.DATABASE_URL ? PUSH.send(topic, msg) : Promise.resolve(0) });
if (require.main === module) {
  const nm0 = ON_NEW_MAIL; ON_NEW_MAIL = d => { if (nm0) nm0(d); setTimeout(() => CLAIMS.onMail(d).catch(() => {}), 3000); };   // nach den Mail-Regeln (die verschieben z. B. Print.com-Mails)
  CHAT.onVisitor(conv => CLAIMS.onVisitor(conv));
}
FIN_PROP.register("print-order", { label: "Druckaufträge (Print.com)", exec: it => PRINT.placeOrder(it.payload.orderId, "Zur Prüfung").then(o => ({ orderNumber: o.printcom.orderNumber })), valid: it => PRINT.proposalValid(it.payload.orderId) });
if (require.main === module) { setTimeout(() => PRINT.tick(), 90 * 1000); setInterval(() => PRINT.tick(), 3600 * 1000); }
// laufende Druckaufträge: Status/Tracking fragt PRINT.tick() stündlich (höchstens alle ~2 h, plus Webhook) – eigener 30-min-Takt entfällt (Simon 16.11.2026)
// ── Vertraulichkeitsvereinbarungen (nda.js): Links aus dem Cockpit „Rechtliches“, online unterschreiben, PDF an beide Seiten ──
const UPLOADS = require("./uploads.js")({ DATA_DIR, ORIGIN, send, sendGz, adminAuthed, sameSiteReq, mailSend: m => mailApiSend(m), push: (topic, msg) => process.env.DATABASE_URL ? PUSH.send(topic, msg) : Promise.resolve(0) });
const NDA = require("./nda.js")({ DATA_DIR, ORIGIN, send, sendGz, fin: FIN, firm: () => FIN_STATE.firm, adminAuthed, mailSend: m => mailApiSend(m), mailReady: () => !!(MAIL.url && MAIL.token) });
// PayPal täglich (Transaction Search liefert mit ~3 Std. Verzögerung) – Prüfung stündlich, Abruf wenn letzter > 20 Std. her
setInterval(() => { const st = FIN_PAYPAL.status(); if (FIN_STATE.local && st.configured && !st.running && (!st.at || Date.now() - Date.parse(st.at) > 20 * 3600 * 1000)) FIN_PAYPAL.sync().then(() => { SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); }).catch(e => console.error("PayPal:", e.message)); }, 3600 * 1000);
// Mollie alle 6 Std.: importiert nur die Saldo-Bewegungen; Zuordnungen/Gebühren/Auszahlungen/Einnahme-Belege → „Zur Prüfung“ (nie selbst gebucht)
// Beim Start: nachgelieferte Zahlungen von Betrieben, deren Mollie-Zahlungen schon als Fremdgeld markiert sind, gleich mit markieren (sonst erst beim nächsten Abruf)
setTimeout(() => { if (FIN_STATE.local && process.env.DATABASE_URL) FIN_LOCAL.load().then(() => FIN_MOLLIE.autoPassthrough()).then(n => { if (n) { console.log("Mollie: " + n + " Zahlung(en) automatisch als Fremdgeld markiert"); SEV_CACHE.at = 0; if (SEV_OPS.resetCaches) SEV_OPS.resetCaches(); } }).catch(e => console.error("Mollie-Fremdgeld:", e.message)); }, 15000);
setInterval(() => { if (FIN_STATE.local && FIN_MOLLIE.status().configured) FIN_MOLLIE.sync().then(() => { SEV_CACHE.at = 0; }).catch(e => console.error("Mollie:", e.message)); }, 6 * 3600 * 1000);

// ===========================================================================
// VERBINDUNGEN: alle Schnittstellen mit echter, sparsamer Prüfung (Registry in connections.js) – Cockpit-Seite admin-cockpit/zconn.js,
// Kurzfassung in /admin/api/cockpit (connections), Mail-Konten für die Einstellungen. Nie Geheimnisse in Texten.
// ===========================================================================
const CONN_CATS = ["Post & Kalender", "Plattformen", "Finanzen", "Druckshop", "Marketing", "Google & SEO", "Kommunikation", "KI", "Server & Cloud"];
const CONN = (() => {
  // Tests mit fester Dateiliste kopieren connections.js evtl. nicht – dann läuft das Cockpit ohne Verbindungs-Seite weiter
  let mk = null; try { mk = require("./connections.js"); } catch (e) { if (!e || e.code !== "MODULE_NOT_FOUND") throw e; console.error("Verbindungen: connections.js fehlt"); }
  if (mk) return mk({ DATA_DIR, send, categories: CONN_CATS, adminSeen: () => ADMIN_SEEN, secrets: () => [ADMIN_SECRET, ADMIN_PW] });
  const none = () => null;
  return { add() {}, suspect() {}, viewed() {}, list: () => [], summary: none, get: none, check: async () => ({ item: null }), checkAll: async () => ({ items: [] }), start() {}, kick() {}, clean: s => String(s == null ? "" : s),
    handle: (req, res) => send(res, 503, JSON.stringify({ ok: false, error: "Verbindungen sind gerade nicht verfügbar" }), TYPES[".json"], { "Cache-Control": "no-store" }) };
})();
let MAIL_WATCH_UNTIL = 0;   // nach „Prüfen & speichern“ eines Mail-Passworts: Konten kurz öfter prüfen
const RW_HINT = "Railway → Projekt → Dienst fs-creative → Variables";
const rwFix = (vars, label, hint) => ({ kind: "railway", label: label || "In Railway eintragen", vars, hint: hint || RW_HINT });
const actFix = (act, label, go) => ({ kind: "action", act, label, go });
const cOk = (detail, extra) => Object.assign({ state: "ok", detail }, extra || {});
const cWarn = (detail, fix, extra) => Object.assign({ state: "warn", detail, fix: fix || null }, extra || {});
const cErr = (detail, fix, extra) => Object.assign({ state: "error", detail, fix: fix || null }, extra || {});
const cYear = () => viennaToday().slice(0, 4);
function agoDe(iso) { const t = typeof iso === "number" ? iso : Date.parse(iso); if (!t) return ""; const m = Math.round((Date.now() - t) / 60000);
  return m < 2 ? "gerade eben" : m < 60 ? "vor " + m + " Min." : m < 36 * 60 ? "vor " + Math.round(m / 60) + " Std." : "vor " + Math.round(m / 1440) + " Tagen"; }
const eurDe = n => (+n || 0).toFixed(2).replace(".", ",") + " €";
// kleine Prüfanfrage: { ok, status, json, text, timeout } – wirft nie
async function httpProbe(url, o) {
  o = o || {};
  try {
    const r = await fetch(url, { method: o.method || "GET", headers: o.headers || {}, body: o.body, signal: AbortSignal.timeout(o.timeout || 10000) });
    const text = await r.text().catch(() => ""); let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) {}
    return { ok: r.ok, status: r.status, json, text: text.slice(0, 2000), headers: r.headers };
  } catch (e) { return { ok: false, status: 0, timeout: !!(e && (e.name === "TimeoutError" || e.name === "AbortError")) }; }
}
// Plattform-Statistik: letzten Abruf nutzen (cockpitBuild ruft sie ohnehin ab), sonst einmal abrufen
async function statsCheck(url, fetcher, vars, what) {
  let st = jsonStatus(url);
  if (!st || Date.now() - st.at > 9 * 60e3) { await Promise.resolve().then(fetcher).catch(() => null); st = jsonStatus(url); }
  if (!st) return cErr("Keine Antwort erhalten", rwFix(vars, "Adresse/Schlüssel prüfen"));
  if (st.ok) return cOk((what || "Statistik") + " antwortet · " + agoDe(st.at));
  if (st.auth) return cErr("Schlüssel abgelehnt – " + vars[vars.length - 1] + " in Railway prüfen", rwFix(vars, "Schlüssel prüfen"));
  return cErr((what || "Statistik") + " " + st.error, st.timeout ? null : rwFix(vars, "Adresse prüfen"));
}
const mktP = () => (MKT && (MKT.posts || (MKT._test && MKT._test.posts))) || null;   // Post-Planer (mkt-posts.js) aus marketing.js

// ── Post & Kalender ──
CONN.add({ key: "mail", label: "Postfach", sub: "Mail-Dienst und E-Mail-Konten", category: "Post & Kalender", icon: "inbox", ttl: 5 * 60e3, timeout: 12e3,
  usedBy: ["Postfach", "Heute", "Rechnungs- und Mahnversand", "Anfragen per Mail", "Druckshop-Mails", "NDA-Versand", "Belege aus Mails", "Mitteilungen"],
  missing: () => MAIL.url && MAIL.token ? null : { detail: "Nicht eingerichtet – Railway-Variablen MAIL_API_URL und MAIL_API_TOKEN fehlen", fix: rwFix(["MAIL_API_URL", "MAIL_API_TOKEN"]) },
  check: async () => {
    const h = await httpProbe(MAIL.url.replace(/\/api\/mails.*$/, "/api/health"), { timeout: 8000 });
    if (!h.ok) return cErr(h.timeout ? "Mail-Dienst antwortet nicht (Zeitüberschreitung)" : h.status ? "Mail-Dienst meldet einen Fehler (HTTP " + h.status + ")" : "Mail-Dienst nicht erreichbar",
      { kind: "railway", label: "Mail-Dienst in Railway prüfen", vars: [], hint: "Railway → Dienst fs-creative-mail-api: Deploy-Status und Logs ansehen" }, { meta: { accounts: [] } });
    const accs = Array.isArray(h.json && h.json.accounts) ? h.json.accounts : [], meta = { accounts: accs }, nm = a => a.label || a.user || a.key;
    const bad = accs.filter(a => a.ok === false && a.configured !== false), noPw = accs.filter(a => a.configured === false), fix = actFix("settings:mail", "Passwort eintragen");
    if (accs.length && bad.length + noPw.length === accs.length) return cErr((bad.length ? "Anmeldung fehlgeschlagen: " + bad.map(nm).join(", ") : "Passwort fehlt: " + noPw.map(nm).join(", ")) + " – Passwort neu eintragen", fix, { meta });
    if (bad.length || noPw.length) return cWarn([bad.length ? "Anmeldung fehlgeschlagen: " + bad.map(nm).join(", ") : "", noPw.length ? "Passwort fehlt: " + noPw.map(nm).join(", ") : ""].filter(Boolean).join(" · "), fix, { meta });
    const fl = mailFlags(); if (fl.stale) return cWarn(fl.error, null, { meta });
    return cOk(accs.length ? accs.length + (accs.length === 1 ? " Konto" : " Konten") + " angemeldet" + (MAIL_SNAP.okAt ? " · Mails " + agoDe(MAIL_SNAP.okAt) + " geladen" : "") : "Mail-Dienst antwortet", { meta });
  } });
CONN.add({ key: "mail-calendar", label: "Geschäftskalender", sub: "Outlook/CalDAV über den Mail-Dienst", category: "Post & Kalender", icon: "kal", ttl: 15 * 60e3, timeout: 12e3,
  usedBy: ["Kalender", "Heute: Termine"],
  missing: () => MAIL.url && MAIL.token ? null : { detail: "Braucht den Mail-Dienst (MAIL_API_URL, MAIL_API_TOKEN)", fix: rwFix(["MAIL_API_URL", "MAIL_API_TOKEN"]) },
  check: async () => {
    const h = await httpProbe(MAIL.url.replace(/\/api\/mails.*$/, "/api/calendar"), { timeout: 9000, headers: { "x-api-token": MAIL.token, "x-stats-token": MAIL.token, authorization: "Bearer " + MAIL.token } });
    if (h.ok && h.json && Array.isArray(h.json.events)) return cOk(h.json.events.length + " Termine geladen");
    const msg = h.json && h.json.error ? String(typeof h.json.error === "string" ? h.json.error : h.json.error.message || "") : "";
    if (h.status === 404 || /not.?config|nicht eingerichtet|caldav.*(fehlt|missing)|disabled/i.test(msg)) return { state: "off", detail: "Im Mail-Dienst ist kein Geschäftskalender eingerichtet", quiet: true };
    if (h.status === 401 || h.status === 403) return cErr("Der Mail-Dienst lehnt den Zugang ab (HTTP " + h.status + ")", rwFix(["MAIL_API_TOKEN"], "Schlüssel prüfen"));
    return cErr(h.timeout ? "Kalender antwortet nicht (Zeitüberschreitung)" : msg ? "Kalender meldet: " + msg.slice(0, 120) : h.status ? "Kalender meldet einen Fehler (HTTP " + h.status + ")" : "Kalender nicht erreichbar");
  } });
CONN.add({ key: "icloud", label: "Privater Kalender", sub: "iCloud (CalDAV)", category: "Post & Kalender", icon: "kal", ttl: 15 * 60e3, timeout: 22e3,
  usedBy: ["Kalender", "Heute: Termine", "Blitzdings-Kalender privat", "Mail → Termin"],
  missing: () => { const c = icloudCfg(); return c.user && c.pass && c.calUrl ? null : { detail: "Nicht verbunden – in den Einstellungen mit Apple-ID und App-Passwort verbinden", fix: actFix("settings:icloud", "iCloud verbinden") }; },
  check: async () => {
    const c = icloudCfg(); let r;
    try { r = await dav("PROPFIND", c.calUrl, { user: c.user, pass: c.pass, depth: 0, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/></d:prop></d:propfind>' }); }
    catch (e) { return cErr(e && e.name === "AbortError" ? "iCloud antwortet nicht (Zeitüberschreitung)" : "iCloud nicht erreichbar"); }
    if (r.status >= 200 && r.status < 300) return cOk("Kalender „" + (c.calName || "Kalender") + "“ verbunden");
    if (r.status === 401 || r.status === 403) return cErr("Anmeldung abgelehnt – App-spezifisches Passwort neu eintragen", actFix("settings:icloud", "Neu verbinden"));
    if (r.status === 404) return cErr("Kalender „" + (c.calName || "") + "“ nicht mehr gefunden – in den Einstellungen neu wählen", actFix("settings:icloud", "Kalender wählen"));
    return cErr("iCloud meldet einen Fehler (HTTP " + r.status + ")");
  } });

// ── Plattformen ──
const platVars = { kochdu: ["KOCHDU_STATS_URL", "KOCHDU_STATS_TOKEN"], kantineur: ["KANTINEUR_STATS_URL", "KANTINEUR_STATS_TOKEN"], blitzdings: ["BLITZDINGS_STATS_URL", "BLITZDINGS_STATS_TOKEN"],
  skikaiser: ["SKIKAISER_STATS_URL", "SKIKAISER_STATS_TOKEN"], huettengaudi: ["HUETTENGAUDI_STATS_URL", "HUETTENGAUDI_STATS_TOKEN"] };
CONN.add({ key: "kochdu", label: "kochdu", sub: "Statistik, Verrechnung, Verlosung", category: "Plattformen", icon: "plat", ttl: 10 * 60e3, timeout: 15e3,
  usedBy: ["Plattformen › kochdu", "Einkommens-Prognose", "Abgleich mit der Buchhaltung", "Mollie-Connect-Provision", "Marketing-Verlosung"],
  missing: () => KOCHDU.token ? null : { detail: "Nicht eingerichtet – Schlüssel fehlt (Railway-Variable KOCHDU_STATS_TOKEN)", fix: rwFix(platVars.kochdu) },
  check: () => statsCheck(KOCHDU.url, () => kochduStats(cYear()), platVars.kochdu) });
CONN.add({ key: "kantineur", label: "Kantineur", sub: "Abos und Umsatz", category: "Plattformen", icon: "plat", ttl: 10 * 60e3, timeout: 15e3,
  usedBy: ["Plattformen › Kantineur", "Heute: MRR", "Einkommens-Prognose", "Abgleich mit der Buchhaltung"],
  missing: () => KANTINEUR.token ? null : { detail: "Nicht eingerichtet – Schlüssel fehlt (Railway-Variable KANTINEUR_STATS_TOKEN)", fix: rwFix(platVars.kantineur) },
  check: () => statsCheck(KANTINEUR.url, () => kantineurStats(cYear()), platVars.kantineur) });
CONN.add({ key: "blitzdings", label: "Blitzdings", sub: "Statistik und Buchungs-Schnittstelle", category: "Plattformen", icon: "plat", ttl: 10 * 60e3, timeout: 25e3,
  usedBy: ["Plattformen › Blitzdings", "Blitzdings-Kalender", "Abgleich mit der Buchhaltung", "Heute: nächste Termine"],
  missing: () => BLITZ.token ? null : { detail: "Nicht eingerichtet – Schlüssel fehlt (Railway-Variable BLITZDINGS_STATS_TOKEN)", fix: rwFix(platVars.blitzdings) },
  check: async () => {
    const s = await statsCheck(BLITZ.url, () => blitzdingsStats(cYear()), platVars.blitzdings);
    if (!BLITZ_COCKPIT.token || !BLITZ_COCKPIT.base) return s;
    const fresh = BLITZ_CATALOG.data && Date.now() - BLITZ_CATALOG.at < 10 * 60e3, r = fresh ? null : await blitzCockpit("GET", "/catalog");
    if (fresh || (r.status === 200 && r.json && r.json.ok)) { if (r) BLITZ_CATALOG = { at: Date.now(), data: r.json }; return s.state === "ok" ? cOk(s.detail + " · Buchungen ok") : s; }
    const er = r.json && r.json.error, why = r.status === 401 || r.status === 403 ? "Schlüssel abgelehnt (BLITZDINGS_COCKPIT_TOKEN)" : er === "blitz_timeout" ? "keine Antwort" : er === "blitz_unreachable" ? "nicht erreichbar" : "Fehler HTTP " + r.status;
    const fix = rwFix(["BLITZDINGS_COCKPIT_URL", "BLITZDINGS_COCKPIT_TOKEN"], "Schlüssel prüfen");
    return s.state === "ok" ? cWarn("Statistik ok, Buchungs-Schnittstelle: " + why, fix) : cErr(s.detail + " · Buchungs-Schnittstelle: " + why, s.fix || fix);
  } });
CONN.add({ key: "valuero", label: "VALUERO", sub: "Partner-Plattform, Antonhaus, Alpinappart", category: "Plattformen", icon: "plat", ttl: 10 * 60e3, timeout: 25e3,
  usedBy: ["Plattformen › VALUERO", "Abgleich mit der Buchhaltung", "Einkommens-Prognose"],
  missing: () => VALUERO_PARTNER.token || ANTONHAUS.token || ALPINAPPART.key ? null : { detail: "Nicht eingerichtet – keine Quelle hinterlegt", fix: rwFix(["VALUERO_PARTNER_STATS_URL", "VALUERO_PARTNER_STATS_TOKEN"]) },
  check: async () => {
    const src = [["Partner-Plattform", VALUERO_PARTNER.token, VALUERO_PARTNER.url, "VALUERO_PARTNER_STATS_TOKEN"], ["Antonhaus", ANTONHAUS.token, ANTONHAUS.url, "ANTONHAUS_STATS_TOKEN"], ["Alpinappart", ALPINAPPART.key, ALPINAPPART.url, "ALPINAPPART_FEES_KEY"]].filter(x => x[1]);
    if (src.some(x => { const st = jsonStatus(x[2]); return !st || Date.now() - st.at > 9 * 60e3; })) await valueroStats(cYear()).catch(() => null);
    const res = src.map(x => ({ name: x[0], v: x[3], st: jsonStatus(x[2]) })).filter(x => x.st);   // ohne Ergebnis: über die Partner-Plattform abgedeckt
    const bad = res.filter(x => !x.st.ok);
    if (!res.length) return cErr("Keine Antwort erhalten");
    if (!bad.length) return cOk(res.map(x => x.name).join(", ") + " antworten · " + agoDe(Math.min.apply(null, res.map(x => x.st.at))));
    const d = bad.map(x => x.name + ": " + (x.st.auth ? "Schlüssel abgelehnt" : x.st.error)).join(" · "), fix = rwFix(bad.map(x => x.v), "Schlüssel prüfen");
    return bad.length === res.length ? cErr(d, fix) : cWarn(d, fix);
  } });
CONN.add({ key: "skikaiser", label: "Skikaiser", sub: "App-Backend: Käufe, Nutzung, Fernsteuerung", category: "Plattformen", icon: "snow", ttl: 30 * 60e3, timeout: 15e3,
  usedBy: ["Plattformen › Skikaiser", "Einkommens-Prognose"],
  missing: () => SKIKAISER.url ? null : { detail: "Nicht eingerichtet (SKIKAISER_STATS_URL, SKIKAISER_STATS_TOKEN)", fix: rwFix(platVars.skikaiser) },
  check: () => statsCheck(SKIKAISER.url, () => skikaiserStats(cYear()), platVars.skikaiser) });
CONN.add({ key: "huettengaudi", label: "Hüttengaudi", sub: "App-Backend: Käufe, Fernsteuerung, Werbe-Video", category: "Plattformen", icon: "sun", ttl: 30 * 60e3, timeout: 15e3,
  usedBy: ["Plattformen › Hüttengaudi", "Einkommens-Prognose"],
  missing: () => HUETTENGAUDI.url ? null : { detail: "Nicht eingerichtet (HUETTENGAUDI_STATS_URL, HUETTENGAUDI_STATS_TOKEN)", fix: rwFix(platVars.huettengaudi) },
  check: () => statsCheck(HUETTENGAUDI.url, () => huettengaudiStats(cYear()), platVars.huettengaudi) });
CONN.add({ key: "finapi", label: "Rechnungs-Schnittstelle", sub: "kochdu, Blitzdings und Kantineur legen Rechnungen an", category: "Plattformen", icon: "key", ttl: 5 * 60e3, timeout: 3e3,
  usedBy: ["Plattform-Rechnungen in der Buchhaltung"],
  missing: () => ["KOCHDU", "BLITZDINGS", "KANTINEUR"].some(k => String(process.env["FINAPI_TOKEN_" + k] || "").trim()) || KOCHDU.token || BLITZ.token || KANTINEUR.token ? null
    : { detail: "Keine Plattform-Schlüssel hinterlegt", fix: rwFix(["FINAPI_TOKEN_KOCHDU", "FINAPI_TOKEN_BLITZDINGS", "FINAPI_TOKEN_KANTINEUR"]) },
  check: () => {
    const NM = { kochdu: "kochdu", blitzdings: "Blitzdings", kantineur: "Kantineur" }, legacy = Object.keys(FINAPI_LEGACY), bad = FINAPI_SEEN.bad.filter(t => Date.now() - t < 3600e3).length;
    const seen = Object.keys(FINAPI_SEEN.last).map(k => NM[k] + " " + agoDe(FINAPI_SEEN.last[k]));
    if (bad >= 5) return cWarn(bad + " abgelehnte Zugriffe in der letzten Stunde – hat eine Plattform den falschen Schlüssel?", rwFix(["FINAPI_TOKEN_KOCHDU", "FINAPI_TOKEN_BLITZDINGS", "FINAPI_TOKEN_KANTINEUR"], "Schlüssel abgleichen"));
    if (legacy.length) return cWarn(legacy.map(k => NM[k]).join(", ") + " nutzt noch den Statistik-Schlüssel – eigenen Rechnungs-Schlüssel setzen", rwFix(legacy.map(k => "FINAPI_TOKEN_" + k.toUpperCase()), "Eigenen Schlüssel setzen", "Railway: Variable bei fs-creative UND im Dienst der Plattform gleich setzen"), { quiet: true });
    return cOk(seen.length ? "Zuletzt genutzt: " + seen.join(", ") : "Bereit – seit dem Start noch kein Zugriff");
  } });

// ── Finanzen ──
CONN.add({ key: "buchhaltung", label: "Buchhaltung", sub: "Eigene Buchhaltung im Cockpit", category: "Finanzen", icon: "geld", ttl: 10 * 60e3, timeout: 8e3,
  usedBy: ["Finanzen", "Steuer", "Plattform-Verrechnung", "Rechnungs-Schnittstelle"],
  check: async () => {
    if (!FIN_STATE.local) return cOk("Testbetrieb");
    if (!process.env.DATABASE_URL) return cErr("Keine Datenbank – die Buchhaltung kann nichts speichern", rwFix(["DATABASE_URL"], "Datenbank verknüpfen"));
    await FIN.init();
    const firm = FIN_STATE.firm || await FIN.getMeta("firm").catch(() => null);
    if (!firm || !firm.name) return cWarn("Firmendaten fehlen – unter Finanzen › Meine Daten eintragen", actFix("fin:mydata", "Meine Daten öffnen", "geld"));
    return cOk("Eigene Buchhaltung · " + firm.name);
  } });
CONN.add({ key: "ebank", label: "Bank (George)", sub: "Kontoumsätze und Überweisungen über Enable Banking", category: "Finanzen", icon: "bank", ttl: 60 * 60e3, minForce: 120e3, timeout: 20e3,
  usedBy: ["Finanzen › Bank & Kasse", "Zahlungsaufträge", "Bankregeln"],
  missing: () => String(process.env.EB_APP_ID || "").trim() && String(process.env.EB_PRIVATE_KEY || "").trim() ? null : { detail: "Nicht eingerichtet – Railway-Variablen EB_APP_ID und EB_PRIVATE_KEY fehlen", fix: rwFix(["EB_APP_ID", "EB_PRIVATE_KEY"]) },
  check: async () => {
    const st = await FIN_EBANK.status(), reconnect = actFix("febconnect", "George neu verbinden");
    if (!st.sessions.length) return cWarn("Eingerichtet, aber keine Bank verbunden", actFix("febconnect", "George verbinden"));
    const pg = await FIN_EBANK.ping().catch(e => ({ ok: false, status: e.status || 0, error: e.message }));
    if (!pg.ok) return pg.status === 401 || pg.status === 403 ? cErr("Enable Banking lehnt den App-Schlüssel ab – EB_PRIVATE_KEY prüfen", rwFix(["EB_APP_ID", "EB_PRIVATE_KEY"])) : cErr("Enable Banking: " + pg.error);
    const days = st.sessions.filter(s => s.validUntil).map(s => ({ bank: s.bank, d: Math.floor((Date.parse(s.validUntil) - Date.now()) / 864e5) })).sort((a, b) => a.d - b.d);
    const gone = days.filter(x => x.d < 0), soon = days.filter(x => x.d >= 0 && x.d < 14);
    if (gone.length) return cErr("Freigabe für " + gone.map(x => x.bank).join(", ") + " abgelaufen – in George neu bestätigen", reconnect);
    if (st.error) return cErr("Letzter Abruf fehlgeschlagen: " + st.error, actFix("fin:bank", "Bankkonten öffnen", "geld"));
    if (st.problems && st.problems.length) return cWarn(st.problems.map(x => (x.account || x.bank) + ": " + x.error).join(" · "), st.problems.some(x => /neu verbinden|ungültig/i.test(x.error)) ? reconnect : actFix("fin:bank", "Bankkonten öffnen", "geld"));
    if (soon.length) return cWarn("Freigabe für " + soon[0].bank + " läuft in " + soon[0].d + (soon[0].d === 1 ? " Tag" : " Tagen") + " ab – in George erneuern", actFix("febconnect", "Freigabe erneuern"));
    if (FIN_STATE.local && st.at && Date.now() - Date.parse(st.at) > 48 * 3600e3) return cWarn("Letzter Abruf " + agoDe(st.at), actFix("febsync", "Jetzt abrufen", "geld"));
    const n = st.sessions.reduce((a, s) => a + (s.accounts || []).length, 0);
    return cOk(n + (n === 1 ? " Konto" : " Konten") + (days.length ? " · Freigabe noch " + days[0].d + " Tage" : "") + (st.at ? " · Abruf " + agoDe(st.at) : ""));
  } });
CONN.add({ key: "mollie-org", label: "Mollie (Buchhaltung)", sub: "Zahlungen, Gebühren und Auszahlungen je Organisation", category: "Finanzen", icon: "wallet", ttl: 60 * 60e3, timeout: 30e3,
  usedBy: ["Finanzen › Mollie", "Zur Prüfung: Mollie-Zuordnungen", "kochdu-Connect-Provision"],
  missing: () => FIN_MOLLIE.status().configured ? null : { detail: "Nicht eingerichtet – Railway-Variable MOLLIE_ORG_TOKEN fehlt", fix: rwFix(["MOLLIE_ORG_TOKEN"]) },
  check: async () => {
    const pings = await FIN_MOLLIE.ping(), bad = pings.filter(x => !x.ok), st = FIN_MOLLIE.status();
    const why = x => x.status === 401 ? "Zugang abgelaufen oder widerrufen" : x.status === 403 ? "fehlende Rechte" : x.error;
    if (bad.length) { const d = bad.map(x => x.key + ": " + why(x)).join(" · "), fix = rwFix(bad.map(x => x.key), "Neuen Zugang eintragen"); return bad.length === pings.length ? cErr(d, fix) : cWarn(d, fix); }
    if (st.error) return cWarn("Letzter Abruf fehlgeschlagen: " + st.error, actFix("fmollie", "Erneut abrufen", "geld"));
    if (st.orgErrors && st.orgErrors.length) return cWarn(st.orgErrors.map(o => o.org + ": " + o.error).join(" · "), actFix("fmollie", "Erneut abrufen", "geld"));
    return cOk(pings.map(x => x.name || x.key).join(", ") + (st.at ? " · Abruf " + agoDe(st.at) : ""));
  } });
CONN.add({ key: "paypal", label: "PayPal", sub: "Umsätze importieren (nur lesen)", category: "Finanzen", icon: "wallet", ttl: 10 * 60e3, timeout: 3e3,
  usedBy: ["Finanzen › PayPal-Konto", "Bankregeln"],
  missing: () => FIN_PAYPAL.status().configured ? null : { detail: "Nicht eingerichtet (PAYPAL_CLIENT_ID, PAYPAL_SECRET)", fix: rwFix(["PAYPAL_CLIENT_ID", "PAYPAL_SECRET"]) },
  check: () => {
    const st = FIN_PAYPAL.status();
    if (st.error) return cErr("Letzter Abruf fehlgeschlagen: " + st.error, actFix("fpaypal", "Erneut abrufen", "geld"));
    if (!st.at) return cWarn("Seit dem Start noch kein Abruf", actFix("fpaypal", "Jetzt abrufen", "geld"), { quiet: true });
    if (Date.now() - Date.parse(st.at) > 48 * 3600e3) return cWarn("Letzter Abruf " + agoDe(st.at), actFix("fpaypal", "Jetzt abrufen", "geld"));
    return cOk("Abruf " + agoDe(st.at));
  } });
CONN.add({ key: "finanzonline", label: "FinanzOnline", sub: "UVA, ZM und Jahreserklärung senden", category: "Finanzen", icon: "building", ttl: 6 * 3600e3, timeout: 12e3,
  usedBy: ["Steuer › UVA/ZM senden", "Jahreserklärung"],
  missing: () => { const z = fonZugang(); return z.fehlt ? { detail: "Nicht eingerichtet – " + z.fehlt, fix: rwFix(["FON_HERSTELLERID", "FON_TID", "FON_BENID"]) } : null; },
  check: async () => {
    const h = await httpProbe(FON.sessionUrl + "?wsdl", { timeout: 9000 });
    if (!h.status) return cWarn(h.timeout ? "FinanzOnline antwortet nicht – Senden später versuchen" : "FinanzOnline nicht erreichbar – Senden später versuchen");
    if (h.status >= 500 && !/definitions|Envelope|Fault/i.test(h.text || "")) return cWarn("FinanzOnline meldet einen Fehler (HTTP " + h.status + ") – evtl. Wartung");
    return cOk("Webservice erreichbar" + (fonZugang().pinEnv ? "" : " · PIN wird beim Senden abgefragt"));
  } });
CONN.add({ key: "vies", label: "UID-Prüfung (VIES)", sub: "EU-Dienst für UID-Nummern", category: "Finanzen", icon: "shield", ttl: 60 * 60e3, timeout: 12e3,
  usedBy: ["Steuer › VIES", "Druckshop: Firmenkunden-UID"],
  check: async () => {
    const h = await httpProbe(VIES_URL.replace(/\/ms\/?$/, "") + "/check-status", { timeout: 10000, headers: { Accept: "application/json" } });
    if (!h.ok || !h.json) return cWarn(h.timeout ? "VIES antwortet nicht – UID-Prüfungen später wiederholen" : "VIES gerade nicht erreichbar – UID-Prüfungen später wiederholen");
    const cs = Array.isArray(h.json.countries) ? h.json.countries : [], down = cs.filter(c => /^unavailable$/i.test(String(c.availability || ""))).map(c => c.countryCode), at = cs.find(c => c.countryCode === "AT");
    if (h.json.vow && h.json.vow.available === false) return cWarn("Der EU-Dienst ist gestört – UID-Prüfungen später wiederholen");
    if (at && /^unavailable$/i.test(String(at.availability || ""))) return cWarn("Österreich ist bei VIES gerade nicht prüfbar");
    return cOk("Erreichbar" + (down.length ? " · gerade nicht prüfbar: " + down.slice(0, 6).join(", ") : ""));
  } });
CONN.add({ key: "fx", label: "Wechselkurse", sub: "USD → EUR (EZB über frankfurter.app)", category: "Finanzen", icon: "euro", ttl: 6 * 3600e3, timeout: 10e3,
  usedBy: ["Railway-Kosten in Euro", "Beleg-Abgleich Fremdwährung"],
  check: async () => {
    if (FXRATE.fallback || Date.now() - FXRATE.okAt > 24 * 3600e3) await usdEur(true);
    if (FXRATE.fallback) return cWarn("Kein Kurs abrufbar (" + (FXRATE.err || "unbekannt") + ") – Railway-Kosten mit Schätzkurs 0,86 gerechnet", null, { quiet: true });
    if (FXRATE.err) return cWarn("Abruf fehlgeschlagen (" + FXRATE.err + ") – Kurs vom " + new Date(FXRATE.okAt).toLocaleDateString("de-AT", { timeZone: "Europe/Vienna" }) + " gilt weiter", null, { quiet: true });
    return cOk("1 USD = " + FXRATE.eur.toFixed(4).replace(".", ",") + " €");
  } });

// ── Druckshop ──
CONN.add({ key: "printcom", label: "Print.com", sub: "Katalog, Preise, Bestellungen, Versand", category: "Druckshop", icon: "printer", ttl: 60 * 60e3, minForce: 120e3, timeout: 25e3,
  usedBy: ["Druckshop", "Druckaufträge", "Zur Prüfung: Druckbestellungen", "Marketing-Produktfotos", "Website-Chat: Preise"],
  missing: () => String(process.env.PRINTCOM_API_KEY || "").trim() ? null : { detail: "Nicht eingerichtet – Schlüssel fehlt (Railway-Variable PRINTCOM_API_KEY)", fix: rwFix(["PRINTCOM_API_KEY"]) },
  check: async () => {
    const h = await PRINT.health({ printcom: true }), p = h.pcPing || {};
    if (!p.ok) return p.status === 401 || p.status === 403 ? cErr("Print.com lehnt den Schlüssel ab – PRINTCOM_API_KEY prüfen", rwFix(["PRINTCOM_API_KEY"], "Schlüssel prüfen")) : cErr(p.error || "Print.com antwortet nicht");
    if (!h.catalogAt) return cWarn("Katalog noch nicht geladen", actFix("prcat", "Katalog laden", "print"));
    const age = Date.now() - Date.parse(h.catalogAt);
    if (h.catalogErrors.length) return cWarn(h.catalogErrors.length + (h.catalogErrors.length === 1 ? " Produkt" : " Produkte") + " nicht geladen: " + h.catalogErrors[0], actFix("prcat", "Katalog neu laden", "print"));
    if (age > 3 * 864e5) return cWarn("Katalog ist " + Math.round(age / 864e5) + " Tage alt", actFix("prcat", "Katalog neu laden", "print"));
    return cOk(h.catalogProducts + " Produkte · Katalog " + agoDe(h.catalogAt) + (h.lastPoll ? " · Sendungsstatus " + agoDe(h.lastPoll) : ""));
  } });
CONN.add({ key: "mollie-print", label: "Mollie (Druckshop-Kasse)", sub: "Online-Zahlung im Druckshop", category: "Druckshop", icon: "card", ttl: 60 * 60e3, timeout: 30e3,
  usedBy: ["Druckshop-Kasse", "Erstattungen", "Zahlungs-Webhook"],
  missing: () => String(process.env.MOLLIE_PRINT_API_KEY || "").trim() ? null : { detail: "Nicht eingerichtet – Online-Zahlung braucht MOLLIE_PRINT_API_KEY", fix: rwFix(["MOLLIE_PRINT_API_KEY"]) },
  check: async () => {
    const h = await PRINT.health({ mollie: true }), p = h.molliePing || {}, fix = rwFix(["MOLLIE_PRINT_API_KEY"], "Schlüssel prüfen");
    if (!p.ok) return cErr(p.status === 401 ? "Mollie lehnt den Schlüssel ab – MOLLIE_PRINT_API_KEY erneuern" : "Mollie: " + (p.error || "keine Antwort"), p.status === 401 ? fix : null);
    if (h.mollieMode === "test") return h.live ? cErr("Der Shop ist live, aber Mollie läuft mit Testschlüssel – echte Zahlungen gehen nicht", rwFix(["MOLLIE_PRINT_API_KEY"], "Live-Schlüssel eintragen")) : cWarn("Testschlüssel aktiv – vor dem Start den Live-Schlüssel eintragen", rwFix(["MOLLIE_PRINT_API_KEY"], "Live-Schlüssel eintragen"), { quiet: true });
    return cOk("Live-Zahlungen bereit");
  } });

// ── Marketing ──
const MKT_PROV = { instagram: "instagram", facebook: "facebook", threads: "threads", linkedin: "linkedin", youtube: "google", tiktok: "tiktok", pinterest: "pinterest", bluesky: "bluesky" };
function mktState(pf, h) {
  const list = h.channels.filter(c => c.platform === pf), who = c => c.brandName + (c.account ? " (" + c.account + ")" : ""), days = iso => iso ? Math.floor((Date.parse(iso) - Date.now()) / 864e5) : null;
  if (!list.length) return { state: "off", detail: "Kein Konto verbunden", fix: actFix("mktab:kanaele", "Konto verbinden", "mkt") };
  const exp = list.filter(c => c.status === "abgelaufen"), errs = list.filter(c => c.status !== "abgelaufen" && c.verifyError);
  if (exp.length) return Object.assign(exp.length === list.length ? cErr("") : cWarn(""), { detail: exp.map(who).join(", ") + ": Anmeldung abgelaufen – neu verbinden", fix: actFix("mkcon:" + exp[0].brand + "|" + pf, exp.length > 1 ? "Erstes neu verbinden" : "Neu verbinden") });
  if (errs.length) return cWarn(errs.map(c => who(c) + ": " + c.verifyError).join(" · "), actFix("mktab:kanaele", "Kanäle öffnen", "mkt"));
  // LinkedIn läuft nach 60 Tagen hart ab, TikTok braucht nach 365 Tagen eine neue Anmeldung – rechtzeitig Bescheid geben
  const soon = list.map(c => ({ c, d: pf === "linkedin" ? days(c.expiresAt) : pf === "tiktok" ? days(c.refreshExpiresAt) : null })).filter(x => x.d != null && x.d < 10).sort((a, b) => a.d - b.d)[0];
  if (soon) return cWarn(who(soon.c) + ": Anmeldung läuft in " + Math.max(0, soon.d) + (soon.d === 1 ? " Tag" : " Tagen") + " ab – neu verbinden", actFix("mkcon:" + soon.c.brand + "|" + pf, "Jetzt erneuern"));
  const v = list.map(c => c.verifiedAt).filter(Boolean).sort()[0];
  return cOk(list.length + (list.length === 1 ? " Konto: " : " Konten: ") + list.map(who).join(", ") + (v ? " · geprüft " + agoDe(v) : ""));
}
[["instagram", "Instagram", "instagram", ["Marketing › Planer & Posten", "Marketing › Posteingang", "Gewinnspiel-Import"]], ["facebook", "Facebook", "facebook", ["Marketing › Planer & Posten", "Marketing › Posteingang", "Gewinnspiel"]],
  ["threads", "Threads", "message", ["Marketing › Planer & Posten", "Marketing › Posteingang"]], ["linkedin", "LinkedIn", "linkedin", ["Marketing › Planer & Posten"]],
  ["youtube", "YouTube Shorts", "youtube", ["Marketing › Planer & Posten", "Marketing › Posteingang"]], ["tiktok", "TikTok", "zap", ["Marketing: Reels als Entwurf"]],
  ["pinterest", "Pinterest", "pin", ["Marketing › Planer & Posten"]], ["bluesky", "Bluesky", "cloud", ["Marketing › Planer & Posten", "Marketing › Posteingang"]]].forEach(x => {
  const pf = x[0];
  CONN.add({ key: "mkt-" + pf, label: x[1], sub: "Marketing-Kanal", category: "Marketing", icon: x[2], ttl: 24 * 3600e3, timeout: 60e3, usedBy: x[3],
    missing: () => { const P = mktP(); if (!P || !P.channelHealth) return { detail: "Marketing ist nicht geladen" }; const h = P.channelHealth();
      if (h.channels.some(c => c.platform === pf)) return null;
      return h.apps[MKT_PROV[pf]] ? { detail: "Kein Konto verbunden", fix: actFix("mktab:kanaele", "Konto verbinden", "mkt") } : { detail: "App-Zugang fehlt – unter Marketing › Kanäle eintragen", fix: actFix("mktab:kanaele", "Kanäle öffnen", "mkt") }; },
    check: async ctx => mktState(pf, await mktP().verifyPlatform(pf, !!(ctx && ctx.force))) });
});
CONN.add({ key: "pexels", label: "Pexels", sub: "Stockfotos und -videos für Reels", category: "Marketing", icon: "eye", ttl: 6 * 3600e3, timeout: 12e3,
  usedBy: ["Marketing: Reels und Bilder"],
  missing: () => { const P = mktP(), h = P && P.channelHealth && P.channelHealth(); return h && h.pexels ? null : { detail: h && h.pixabay ? "Nicht nötig – Pixabay liefert die Stockvideos und -fotos" : "Kein Schlüssel – Reels nutzen Farbverläufe statt Stockvideos (Pixabay ist die kostenlose Alternative)", fix: actFix("mktab:kanaele", "Schlüssel eintragen", "mkt") }; },
  check: async () => {
    const r = await mktP().pexelsPing();
    if (r.ok) return cOk("Schlüssel gültig" + (r.remaining ? " · noch " + r.remaining + " Abrufe" : ""));
    if (r.status === 401 || r.status === 403) return cErr("Schlüssel ungültig – unter Marketing › Kanäle neu eintragen", actFix("mktab:kanaele", "Schlüssel eintragen", "mkt"));
    return cErr("Pexels: " + (r.error || "Fehler HTTP " + r.status));
  } });
CONN.add({ key: "pixabay", label: "Pixabay", sub: "Stockfotos und -videos für Reels (kostenlos)", category: "Marketing", icon: "eye", ttl: 6 * 3600e3, timeout: 12e3,
  usedBy: ["Marketing: Reels und Bilder"],
  missing: () => { const P = mktP(); return P && P.channelHealth && P.channelHealth().pixabay ? null : { detail: "Kein Schlüssel – kostenlos unter pixabay.com/api/docs (angemeldet steht er bei „key“)", fix: actFix("mktab:kanaele", "Schlüssel eintragen", "mkt") }; },
  check: async () => {
    const r = await mktP().pixabayPing();
    if (r.ok) return cOk("Schlüssel gültig" + (r.remaining ? " · noch " + r.remaining + " Abrufe in dieser Minute" : ""));
    if (r.status === 400 || r.status === 401 || r.status === 403) return cErr("Schlüssel ungültig – unter Marketing › Kanäle neu eintragen", actFix("mktab:kanaele", "Schlüssel eintragen", "mkt"));
    return cErr("Pixabay: " + (r.error || "Fehler HTTP " + r.status));
  } });

// ── Google & SEO ──
CONN.add({ key: "google-seo", label: "Google", sub: "Search Console und Unternehmensprofile", category: "Google & SEO", icon: "google", ttl: 60 * 60e3, timeout: 40e3,
  usedBy: ["SEO › Search Console", "SEO › Unternehmensprofil", "Bewertungen beantworten", "Google-Beiträge und Öffnungszeiten"],
  missing: () => { const i = SEO.info(); if (i.accounts.length) return null;
    return i.app ? { detail: "Kein Google-Konto verbunden", fix: actFix("seogcon", "Google verbinden") } : { detail: "Google-App-Zugang fehlt (Marketing › Kanäle › YouTube/Google)", fix: actFix("mktab:kanaele", "Google-App eintragen", "mkt") }; },
  check: async () => {
    const h = await SEO.health(true), bad = h.accounts.filter(a => !a.ok), auth = bad.filter(a => a.auth);
    if (!h.app) return cErr("Google-App-Zugang fehlt – Anmeldungen können nicht erneuert werden", actFix("mktab:kanaele", "Google-App eintragen", "mkt"));
    if (bad.length) { const d = bad.map(a => a.email + ": " + (a.auth ? "Anmeldung abgelaufen" : a.error)).join(" · ") + (auth.length ? " – neu verbinden" : ""), fix = auth.length ? actFix("seogcon", "Google neu verbinden") : actFix("go:seo", "SEO öffnen");
      return bad.length === h.accounts.length ? cErr(d, fix) : cWarn(d, fix); }
    return cOk(h.accounts.length + (h.accounts.length === 1 ? " Konto: " : " Konten: ") + h.accounts.map(a => a.email).join(", "));
  } });
CONN.add({ key: "pagespeed", label: "Google PageSpeed", sub: "Ladezeit der Websites messen", category: "Google & SEO", icon: "zap", ttl: 60 * 60e3, timeout: 3e3,
  usedBy: ["SEO › Geschwindigkeit"],
  check: () => {
    const i = SEO.info();
    if (i.psiLimited) return cWarn(i.psiLimited + (i.psiLimited === 1 ? " Messung" : " Messungen") + " wegen Kontingent abgelehnt" + (i.psiKey ? "" : " – eigener Schlüssel hilft"), i.psiKey ? null : rwFix(["GOOGLE_PSI_KEY"], "Schlüssel eintragen"));
    if (!i.psiKey) return cWarn("Ohne eigenen Schlüssel – geteiltes Kontingent, Messungen scheitern öfter", rwFix(["GOOGLE_PSI_KEY"], "Schlüssel eintragen"), { quiet: true });
    return cOk("Eigener Schlüssel hinterlegt");
  } });

// ── Kommunikation ──
CONN.add({ key: "whatsapp", label: "WhatsApp Business", sub: "Chats lesen (Cloud API, App am Handy läuft weiter)", category: "Kommunikation", icon: "whatsapp", ttl: 60 * 60e3, timeout: 35e3,
  usedBy: ["Chat › WhatsApp", "Mitteilungen: WhatsApp"],
  missing: () => WA.status().configured ? null : { detail: "Nicht eingerichtet – Meta-App (App-ID, App-Geheimnis, Konfigurations-ID) fehlt", fix: actFix("chmode:wa", "WhatsApp einrichten", "chat") },
  check: async () => {
    const h = await WA.health(true), reconnect = { kind: "link", url: "/admin/wa/connect", label: "WhatsApp neu verbinden" };
    if (!h.connected) return cWarn("App eingerichtet, aber keine Nummer verbunden", { kind: "link", url: "/admin/wa/connect", label: "WhatsApp verbinden" });
    if (h.problem) return cErr(h.problem, reconnect);
    if (h.live && !h.live.ok) return cErr("Meta: " + h.live.error, h.live.code === 190 ? reconnect : null);
    if (h.badSignatures >= 3 && Date.now() - Date.parse(h.badSignatureAt) < 864e5) return cWarn(h.badSignatures + " Webhooks mit falscher Signatur abgelehnt – App-Geheimnis prüfen", actFix("chmode:wa", "WhatsApp öffnen", "chat"));
    const quiet = h.lastWebhookAt ? Math.floor((Date.now() - Date.parse(h.lastWebhookAt)) / 864e5) : null;
    if (quiet != null && quiet >= 7) return cWarn("Seit " + quiet + " Tagen nichts von Meta empfangen – Webhook prüfen", actFix("chmode:wa", "WhatsApp öffnen", "chat"));
    return cOk((h.name || "Verbunden") + (h.number ? " · " + h.number : "") + (h.lastWebhookAt ? " · zuletzt " + agoDe(h.lastWebhookAt) : ""));
  } });
CONN.add({ key: "push", label: "Mitteilungen", sub: "Push aufs iPhone und den Mac", category: "Kommunikation", icon: "bell", ttl: 10 * 60e3, timeout: 8e3,
  usedBy: ["Mitteilungen zu Mails, Anfragen, Finanzen, Chat, Marketing, WhatsApp und Sicherheit"],
  missing: () => process.env.DATABASE_URL ? null : { detail: "Braucht die Datenbank (DATABASE_URL)", fix: rwFix(["DATABASE_URL"], "Datenbank verknüpfen") },
  check: async () => {
    const st = await PUSH.status(""), inf = PUSH.info(), n = st.devices.length;
    if (!n) return cWarn("Kein Gerät angemeldet – Mitteilungen am iPhone oder Mac einschalten", actFix("pushcfg", "Mitteilungen einrichten"), { quiet: true });
    if (inf.error && (!inf.sentAt || inf.errorAt > inf.sentAt)) return cWarn("Letzter Versand fehlgeschlagen – " + inf.error, actFix("pushcfg", "Mitteilungen prüfen"));
    return cOk(n + (n === 1 ? " Gerät: " : " Geräte: ") + st.devices.map(d => d.device).slice(0, 4).join(", ") + (inf.sentAt ? " · zuletzt gesendet " + agoDe(inf.sentAt) : ""));
  } });

// ── KI ──
CONN.add({ key: "ki", label: "KI (Claude)", sub: "Assistent, Belege, Mails, SEO, Marketing", category: "KI", icon: "sparkle", ttl: 60 * 60e3, timeout: 15e3,
  usedBy: ["KI-Assistent", "Belege aus Mails", "Mail-Entwürfe", "Website-Chat offline", "SEO-Vorschläge", "Marketing-Posts", "Druck-Design"],
  missing: () => KI.configured() ? null : { detail: "Nicht eingerichtet – Schlüssel fehlt (Railway-Variable ANTHROPIC_API_KEY)", fix: rwFix(["ANTHROPIC_API_KEY"]) },
  check: async () => {
    const p = await KI.ping(), h = KI.health();
    if (!p.ok) return p.auth ? cErr("Schlüssel ungültig – ANTHROPIC_API_KEY in Railway erneuern", rwFix(["ANTHROPIC_API_KEY"], "Neuen Schlüssel eintragen")) : cErr(p.error);
    if (h.overLimit) return cWarn("Monatslimit erreicht (" + eurDe(h.limitEur) + ") – bis Monatsende laufen nur Belege und Steuer", rwFix(["KI_MONTHLY_LIMIT_EUR"], "Limit anpassen"));
    if (h.scan && h.scan.err && !/Monatslimit/.test(h.scan.err)) return cWarn("Beleg-Suche in Mails: " + h.scan.err, actFix("go:ki", "KI öffnen"));
    return cOk("Bereit · " + eurDe(h.costEur) + " diesen Monat" + (h.limitEur ? " von " + eurDe(h.limitEur) : ""));
  } });

// ── Server & Cloud ──
CONN.add({ key: "cloudflare", label: "Cloudflare", sub: "Websites, Besucherzahlen, Erreichbarkeit", category: "Server & Cloud", icon: "globe", ttl: 15 * 60e3, timeout: 12e3,
  usedBy: ["Websites", "Heute: Website offline", "SEO-Websiteliste", "Abrechnung Hosting"],
  missing: () => CF.token ? null : { detail: "Nicht eingerichtet – Schlüssel fehlt (Railway-Variable CF_API_TOKEN)", fix: rwFix(["CF_API_TOKEN"]) },
  check: async () => {
    const j = await cfGet("/zones?status=active&per_page=1");
    if (!j) return cErr("Cloudflare nicht erreichbar");
    if (!j.success) { const e = (j.errors || [])[0] || {}, auth = /auth|token|9109|10000|\b1000\b/i.test(String(e.message || "") + " " + e.code);
      return cErr(auth ? "Schlüssel abgelehnt – CF_API_TOKEN erneuern" : "Cloudflare meldet: " + String(e.message || "Fehler").slice(0, 120), auth ? rwFix(["CF_API_TOKEN"], "Neuen Schlüssel eintragen") : null); }
    const n = j.result_info && j.result_info.total_count, snap = SITES_CACHE.data;
    if (snap && snap.cfStale) return cWarn("Websites-Liste ist " + agoDe(snap.cfStale).replace(/^vor /, "seit ") + " nicht aktualisiert – " + (snap.cfError || "letzter Abruf fehlgeschlagen"));
    return cOk((n != null ? n + " Websites" : "Verbunden") + (snap && snap.fetchedAt ? " · Stand " + agoDe(snap.fetchedAt) : ""));
  } });
CONN.add({ key: "railway", label: "Railway", sub: "Server, Deploys, Kosten, Rechnungen", category: "Server & Cloud", icon: "server", ttl: 15 * 60e3, timeout: 20e3,
  usedBy: ["Websites/Projekte", "Heute: Deploy fehlgeschlagen", "Kosten je Website", "Railway-Rechnungen als Beleg", "Mail-Passwort speichern"],
  missing: () => RW.token ? null : { detail: "Nicht eingerichtet – Schlüssel fehlt (Railway-Variable RAILWAY_API_TOKEN)", fix: rwFix(["RAILWAY_API_TOKEN"]) },
  check: async () => {
    const j = await rwGQL("query($w:String){projects(workspaceId:$w,first:1){edges{node{id}}}}", { w: RW.workspace || null });
    if (!(j && j.data && j.data.projects)) {
      const m = (j && j.errors && j.errors[0] && j.errors[0].message) || "keine Antwort";
      if (/not authori|unauthori|invalid token|forbidden/i.test(m)) return cErr("Schlüssel abgelehnt – RAILWAY_API_TOKEN erneuern", rwFix(["RAILWAY_API_TOKEN"], "Neuen Schlüssel eintragen"));
      return cErr(/abort/i.test(m) ? "Railway antwortet nicht (Zeitüberschreitung)" : "Railway meldet: " + m.slice(0, 120));
    }
    const rw = SITES_CACHE.data && SITES_CACHE.data.railway, inv = FIN_RAILWAY.status ? FIN_RAILWAY.status() : null;
    if (rw && rw.stale) return cWarn("Projektliste vom " + new Date(rw.stale).toLocaleString("de-AT", { timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " – " + (rw.staleError || "letzter Abruf fehlgeschlagen"));
    if (inv && inv.err) return cWarn("Railway-Rechnungen: " + inv.err, null, { quiet: true });
    return cOk("Verbunden" + (rw && rw.totals ? " · " + rw.totals.projects + " Projekte" : ""));
  } });
CONN.add({ key: "postgres", label: "Datenbank", sub: "Postgres: Buchhaltung, Mitteilungen, Chat, NDA, Druckshop", category: "Server & Cloud", icon: "database", ttl: 5 * 60e3, timeout: 6e3,
  usedBy: ["Buchhaltung", "Mitteilungen", "Website-Chat", "NDA", "Druckshop-Bestellungen", "Mail-Regeln", "Zur Prüfung"],
  missing: () => process.env.DATABASE_URL ? null : { detail: "Keine Datenbank verbunden (Railway-Variable DATABASE_URL)", fix: rwFix(["DATABASE_URL"], "Datenbank verknüpfen", "Railway → Dienst fs-creative → Variables → DATABASE_URL als Verweis auf den Postgres-Dienst") },
  check: async () => {
    const t0 = Date.now();
    try { await FIN.db().query("select 1"); } catch (e) { return cErr("Datenbank antwortet nicht: " + String(e && e.message || e).replace(/postgres(ql)?:\/\/\S+/gi, "…").slice(0, 120)); }
    return cOk("Antwortet in " + (Date.now() - t0) + " ms");
  } });
CONN.add({ key: "viw", label: "VIW Cloud", sub: "Nextcloud: Dateien und Mail-Anhänge ablegen", category: "Server & Cloud", icon: "cloud", ttl: 30 * 60e3, timeout: 35e3,
  usedBy: ["VIW Cloud", "Mail-Anhänge ablegen"],
  missing: () => process.env.VIW_CLOUD_URL || fs.existsSync(path.join(DATA_DIR, "viw-cloud.json")) ? null : { detail: "Nicht angemeldet – in der VIW Cloud anmelden", fix: actFix("go:viw", "VIW Cloud öffnen") },
  check: async () => {
    const st = await VIW.status(true);
    if (!st.configured) return { state: "off", detail: st.error || "Nicht angemeldet", fix: actFix("go:viw", "VIW Cloud öffnen") };
    if (!st.reachable) return cErr(/401|403|anmeld|login|passwort|unauthori/i.test(st.error || "") ? "Anmeldung abgelehnt – in der VIW Cloud neu anmelden" : "Nicht erreichbar: " + (st.error || "keine Antwort"), actFix("go:viw", "VIW Cloud öffnen"));
    return cOk((st.host || "Verbunden") + (st.user ? " · " + st.user : ""));
  } });
// Hintergrund: gestaffelt prüfen (erst nach dem Umschalten auf den neuen Container)
if (require.main === module) CONN.start(45e3);

// Einmalige Steuer-Diagnose ins Log (nur wenn STEUER_DIAG=<Zeitraum>, z. B. 2026-Q3): liest sevDesk nur, schreibt nichts.
async function steuerDiag(key) {
  const L = (tag, o) => console.log("STEUER_DIAG " + tag + " " + JSON.stringify(o));
  try {
    const p = steuerPeriod(key); if (!p) return L("fehler", { key });
    const sample = await sev("GET", "/Voucher", { query: { limit: 3, embed: "supplier" } }).catch(e => ({ error: String(e && e.message || e) }));
    (sample.objects || []).forEach(v => L("voucher_raw", { keys: Object.keys(v), taxRule: v.taxRule || null, taxType: v.taxType || null, taxSet: v.taxSet || null, voucherType: v.voucherType, creditDebit: v.creditDebit }));
    const sampleI = await sev("GET", "/Invoice", { query: { limit: 3, showAll: true } }).catch(() => ({}));
    (sampleI.objects || []).forEach(v => L("invoice_raw", { keys: Object.keys(v), taxRule: v.taxRule || null, taxType: v.taxType || null, invoiceType: v.invoiceType }));
    const raw = await steuerRaw(true), o = readSteuer();
    // Rohdaten 2026-04..12 zeilenweise (zum lokalen Nachrechnen), plus Cockpit-Einstellungen ohne FinanzOnline-Archiv
    if (process.env.STEUER_DIAG_RAW === "1") {
      const inR = d => (d.date || "") >= "2026-03-01" || (d.delivery || "") >= "2026-03-01" || (d.payDate || "") >= "2026-03-01";
      ["invoices", "vouchers", "creditNotes"].forEach(k => (raw[k] || []).filter(inR).forEach(d => L("raw_" + k, d)));
      L("raw_meta", { taxRules: raw.taxRules, taxSets: raw.taxSets, fetchedAt: raw.fetchedAt });
      const oc = Object.assign({}, o); delete oc.fon; L("raw_steuer", oc);
    }
    L("meta", Object.assign({ period: p }, raw.meta.counts, { taxRules: raw.taxRules, taxSets: raw.taxSets }));
    const inP = d => { const t = d.delivery || d.date || ""; return (d.date >= p.from && d.date <= p.to) || (t >= p.from && t <= p.to); };
    const agg = {};
    const add = (side, d) => { const x = STEUER_CALC.explainDoc(raw, o, d.id, side === "AUS" ? "invoice" : "voucher"); if (!x) return; (x.positionen || []).forEach(l => {
      const k = side + " | regel=" + (x.sevDeskRegel ? x.sevDeskRegel.id + " " + x.sevDeskRegel.text : "–") + " | taxType=" + (d.taxType || "–") + " | satz=" + l.rate + " | klasse=" + l.klasse;
      const a = agg[k] || (agg[k] = { n: 0, net: 0, tax: 0, bsp: [] }); a.n++; a.net = Math.round((a.net + l.net) * 100) / 100; a.tax = Math.round((a.tax + l.tax) * 100) / 100;
      if (a.bsp.length < 4) a.bsp.push((x.partner || "") + " " + l.net + " (" + l.begruendung + ")"); }); };
    (raw.invoices || []).filter(d => d.status >= 200 && inP(d)).forEach(d => add("AUS", d));
    (raw.vouchers || []).filter(d => d.status >= 100 && inP(d)).forEach(d => add(d.cd === "D" ? "AUS-B" : "EIN", d));
    Object.keys(agg).sort().forEach(k => L("gruppe", Object.assign({ k }, agg[k])));
    // Einzelliste: alle Eingangsbelege mit 0 % bzw. ig. Erwerb / Reverse Charge (Lieferant, Kategorie, Einordnung)
    (raw.vouchers || []).filter(d => d.status >= 100 && d.cd !== "D" && inP(d)).forEach(d => { const x = STEUER_CALC.explainDoc(raw, o, d.id, "voucher"); if (!x) return;
      const regel = x.sevDeskRegel ? x.sevDeskRegel.text : ""; const ls = x.positionen || [];
      if (!(/erwerb|reverse|revers/i.test(regel) || ls.some(l => /^(ige|ige3|ige0|rc|rcnv)$/.test(l.klasse)))) return;
      L("beleg", { datum: d.date, lieferant: d.supplier, beschreibung: (d.desc || "").slice(0, 60), netto: d.net, regel, uid: d.supplierUid || "", land: x.land || "", pos: ls.map(l => l.cat + " " + l.net + " → " + l.klasse) }); });
    const r = STEUER_CALC.computeUva(raw, o, p); L("kennzahlen", STEUER_CALC.uvaKzMap(r));
    // je Ausgangsrechnung mit Datum/Leistung in Q3: eigener Beitrag zu 000/022/029 – nur Abweichungen vom Netto loggen
    (raw.invoices || []).filter(d => inP(d) && d.status >= 200 && d.type !== "MA").forEach(d => { const one = STEUER_CALC.computeUva(Object.assign({}, raw, { invoices: [d], vouchers: [], creditNotes: [] }), o, p), m = STEUER_CALC.uvaKzMap(one);
      const got = (m["022"] || 0) + (m["029"] || 0) + (m["017"] || 0) + (m["011"] || 0), want = d.lines.filter(l => l.rate > 0).reduce((a, l) => a + l.net, 0);
      if (Math.abs(got - want) > 0.05) L("abw_rechnung", { nr: d.nr, typ: d.type, status: d.status, datum: d.date, leistung: d.delivery, bis: d.deliveryUntil, bezahlt: d.payDate, paid: d.paid, brutto: d.gross, netto: d.net, kz: m, erwartet: Math.round(want * 100) / 100, kunde: d.contact }); });
    // Welche Logik nutzt die sevDesk-Auswertung? Summen nach Rechnungsdatum / Leistungsdatum / Zahlungsdatum (Ziel: 20 % netto 19.897,10; VSt 682,60)
    { const inQ = x => x && x >= p.from && x <= p.to, sum = (arr) => Math.round(arr.reduce((a, d) => a + d.lines.filter(l => l.rate === 20).reduce((b, l) => b + l.net, 0), 0) * 100) / 100;
      const I = (raw.invoices || []).filter(d => d.type !== "MA" && d.type !== "WKR" && d.status >= 200);
      const V = (raw.vouchers || []).filter(d => d.type !== "RV" && d.status >= 100 && d.cd !== "D");
      const vst = (arr) => Math.round(arr.reduce((a, d) => a + d.lines.reduce((b, l) => b + (l.rate > 0 ? l.tax : 0), 0), 0) * 100) / 100;
      L("varianten", {
        re_nachRechnungsdatum: sum(I.filter(d => inQ(d.date))), re_nachLeistung: sum(I.filter(d => inQ(d.delivery || d.date))), re_nachZahlung: sum(I.filter(d => inQ(d.payDate))),
        re_rechnungsdatum_nurBezahlt: sum(I.filter(d => inQ(d.date) && d.status === 1000)), re_rechnungsdatum_status: I.filter(d => inQ(d.date)).reduce((o, d) => { o[d.status] = (o[d.status] || 0) + 1; return o; }, {}),
        vst_nachBelegdatum: vst(V.filter(d => inQ(d.date))), vst_nachZahlung: vst(V.filter(d => inQ(d.payDate))), vst_belegdatum_inklEntwurf: vst((raw.vouchers || []).filter(d => d.type !== "RV" && d.cd !== "D" && inQ(d.date))),
        vst_belegdatum_inklRV: vst((raw.vouchers || []).filter(d => d.status >= 100 && d.cd !== "D" && inQ(d.date))) }); }
    L("rv_vorlagen", (raw.vouchers || []).filter(d => d.type === "RV" && inP(d)).map(d => ({ datum: d.date, lieferant: d.supplier, netto: d.net, steuer: d.tax })));
    try { L("plausi", STEUER_CALC.plausibility(raw, o, p)); } catch (e) {}
    try { L("kontrolle", STEUER_CALC.controlCheck(raw, o, p)); } catch (e) { L("kontrolle_fehler", { e: String(e && e.message || e) }); }
  } catch (e) { L("fehler", { e: String(e && e.message || e) }); }
}

if (require.main === module) {
  server.listen(PORT, () => { console.log("FS Creative running on port " + PORT); if (process.env.STEUER_DIAG) setTimeout(() => steuerDiag(process.env.STEUER_DIAG), 15000); });
  // Sauber beenden, wenn Railway beim Deploy den alten Container stoppt (sonst „Deployment crashed“-Mail)
  function shutdown() { try { server.close(); } catch (e) {} setTimeout(() => process.exit(0), 500).unref(); }
  process.on("SIGTERM", shutdown); process.on("SIGINT", shutdown);
}

module.exports = { renderIndex, ROUTE_META, NOINDEX_ROUTES };
// nur für Tests (test/abgleich-storno.test.js): Abgleich-Rechenkern direkt prüfen
if (process.env.NODE_ENV === "test") module.exports._test = { invLink, sumState, abgleichBuild, cockpitSites, siteRwCost, siteCfgOf, sevSummary, finApiIdem, kantineurStats, kantineurV2, notePid, blitzReportReconcile, blitzReportState, blitzReportSave, blitzReportRevoke, BLITZ_REPORT_FILE, sevPosPrice };
