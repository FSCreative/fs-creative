"use strict";
// Kurzstand für die iPhone-Widgets der Cockpit-App (Simon 24.12.2026). Nur lesen: Zahlen, nächste Termine, neueste ungelesene Mails.
// Keine Mail-Inhalte, keine Adressen, keine Bankdaten. Die Route /admin/api/widget verlangt die normale Cockpit-Anmeldung.
const cut = (s, n) => { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const num = v => { v = Number(v); return isFinite(v) ? v : 0; };
const uhr = t => (/^\d{1,2}:\d{2}/.test(t || "") ? String(t).slice(0, 5) : "");

// d = Cockpit-Daten (cockpitData + frische Mails/Wetter), print = PRINT.widgetStats() oder null, today = "JJJJ-MM-TT" (Wien)
function build(d, print, today) {
  d = d || {};
  // wie der Zähler im Postfach: ungelesen im Posteingang (alle Konten)
  const inbox = ((d.mail && d.mail.messages) || []).filter(m => m && !m.read && !m.deleted && (m.folder || "INBOX") === "INBOX")
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const w = d.weather;
  return {
    ok: true, at: new Date().toISOString(), today,
    mail: { ok: !!d.mail, unread: inbox.length, latest: inbox.slice(0, 6).map(m => ({ from: cut(m.fromName || "Unbekannt", 60), subject: cut(m.subject || "(ohne Betreff)", 90), at: m.date || "" })) },
    leads: (d.leads || []).filter(l => l && (l.stage || "anfrage") === "anfrage").length,
    events: (d.events || []).filter(e => e && e.date >= today).slice(0, 12).map(e => ({ title: cut(e.title || "Termin", 80), date: e.date, time: uhr(e.time), end: uhr(e.endTime), place: cut(e.location, 60) })),
    print: print ? { review: num(print.review), active: num(print.active), today: num(print.today), month: num(print.month), net: Math.round(num(print.net) * 100) / 100 } : null,
    weather: w && w.temp != null ? { temp: Math.round(num(w.temp)), text: cut(w.text, 40), min: Math.round(num(w.min)), max: Math.round(num(w.max)) } : null,
  };
}
module.exports = { build };
