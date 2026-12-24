"use strict";
// Kurzstand für die iPhone-Widgets: richtige Zahlen, keine Inhalte/Adressen, leere Daten ohne Absturz.
const test = require("node:test"), assert = require("assert"), { build } = require("../cockpit-widget.js");
const m = o => Object.assign({ folder: "INBOX", read: false, fromName: "Anna Muster", from: "anna@example.test", subject: "Frage", date: "2026-12-24T08:00:00Z", body: "geheim", preview: "geheim" }, o);

test("Mails: nur ungelesene im Posteingang, neueste zuerst, ohne Inhalt und Adresse", () => {
  const r = build({ mail: { messages: [m({}), m({ read: true }), m({ folder: "Sent" }), m({ folder: "Anfragen" }), m({ deleted: true }), m({ subject: "Neu", fromName: "", date: "2026-12-24T09:00:00Z" })] } }, null, "2026-12-24");
  assert.equal(r.mail.unread, 2);
  assert.equal(r.mail.latest[0].subject, "Neu");
  assert.ok(!/geheim|example\.test/.test(JSON.stringify(r)));
});
test("Termine ab heute, Anfragen, Druck und Wetter", () => {
  const r = build({ leads: [{ stage: "anfrage" }, {}, { stage: "erledigt" }], events: [{ title: "Alt", date: "2026-12-23" }, { title: "Heute", date: "2026-12-24", time: "14:00", endTime: "15:00" }, { title: "Ganztags", date: "2026-12-25", time: "" }], weather: { temp: 4.4, text: "Regen", min: 0, max: 6 } }, { review: 1, active: 2, today: 3, month: 4, net: 10.5 }, "2026-12-24");
  assert.equal(r.leads, 2);
  assert.deepEqual(r.events.map(e => e.title), ["Heute", "Ganztags"]);
  assert.equal(r.events[0].end, "15:00");
  assert.equal(r.print.review, 1);
  assert.equal(r.weather.temp, 4);
});
test("leere Daten stürzen nicht ab", () => {
  const r = build(null, null, "2026-12-24");
  assert.equal(r.mail.unread, 0); assert.equal(r.mail.ok, false); assert.equal(r.print, null);
});
