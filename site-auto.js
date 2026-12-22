"use strict";
// Websites automatisch verrechnen (Simon 22.12.2026): am 1.1. bekommt jede aktive Website mit Kosten ihre Jahresrechnung, angelegt UND gesendet –
// jedes Jahr wieder, solange sie aktiv ist. Beträge und Zeiträume kommen aus derselben Berechnung wie „Zu verrechnen“ (abgleichBuild, Abschnitt Websites).
// Sicherungen: nur mit eingeschalteter Automatik, nie vor auto.start, je Website und Zeitraum höchstens EIN Versuch (Vermerk vor dem Anlegen gespeichert),
// ohne Kunde/E-Mail, nach einem Storno oder bei Unklarheit passiert nichts – Simon bekommt eine Mitteilung.
module.exports = function (D) {
  const { items, sites, contacts, readBilling, writeBilling, billingOp, createInvoice, invoiceDetail, invoiceOp, mailDefaults, notify, today, hour } = D;
  const r2 = n => Math.round((+n || 0) * 100) / 100, de = s => String(s || "").split("-").reverse().join("."), clone = o => JSON.parse(JSON.stringify(o));
  const mailOk = s => /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(String(s || "").trim());
  const autoOf = b => (b.auto && typeof b.auto === "object") ? b.auto : {};
  const logOf = b => autoOf(b).done || {};
  /* Stand für den Tag „day“: je Website eine Zeile. Mehrere offene Zeiträume (Rest des alten Jahres + neues Jahr) werden eine Rechnung. */
  function plan(day, bill, siteList, people) {
    const b = clone(bill), acc = {}, log = logOf(bill);
    for (let round = 0; round < 4; round++) { let more = false;
      items(day, b).forEach(it => { if (it.gap || String(it.key).indexOf("site:") !== 0) return; const k = it.key.slice(5), a = acc[k] = acc[k] || { key: k, acts: [], had: it.billedUntil || null, storno: false };
        if (it.storno) { a.storno = true; if (!a.next) a.next = it.next; return; }
        if (!it.action) { if (!a.next) { a.next = it.next; a.nextAction = it.nextAction; } return; }
        if (a.storno) return;
        a.acts.push({ from: it.next.from, to: it.next.to, amount: it.next.amount, action: it.action }); b.sites[k] = Object.assign({}, b.sites[k] || {}, { billedUntil: it.next.to }); more = true; });
      if (!more) break; }
    const byKey = {}; siteList.forEach(s => { byKey[s.key] = s; });
    return Object.keys(acc).map(k => { const a = acc[k], s = byKey[k] || { key: k, name: k }, c = Object.assign({}, s.alias ? bill.sites[s.alias] : null, bill.sites[k] || {});
      const p = c.contactId ? people.find(x => String(x.id) === String(c.contactId)) : null, email = mailOk(c.toEmail) ? String(c.toEmail).trim() : (p && mailOk(p.email) ? p.email.trim() : ""), name = p ? p.name : (c.contactId ? "" : String(c.customer || "").trim());
      const due = a.acts.length > 0, f = due ? a.acts[0] : a.next || {}, l = due ? a.acts[a.acts.length - 1] : a.next || {}, id = k + "@" + f.from, done = log[id] || null;
      const row = { id, key: k, name: s.name, domain: s.domain || "", customer: name, contactId: p ? String(p.id) : "", email, from: f.from || "", to: l.to || "", amount: r2(due ? a.acts.reduce((t, x) => t + x.amount, 0) : f.amount), date: due ? day : (f.date || ""), had: a.had, note: c.note || "" };
      row.state = a.storno ? "storno" : done ? "versucht" : c.auto === false ? "aus" : !due ? "bezahlt" : !name ? "kunde" : !email ? "mail" : "ok";
      if (done) row.done = done;
      if (due) row._acts = a.acts; if (p) row._p = p;
      return row; }).sort((x, y) => x.name.localeCompare(y.name, "de"));
  }
  const nextRun = day => day.slice(5, 7) === "01" ? day : (+day.slice(0, 4) + 1) + "-01-01";
  async function view() {
    const bill = readBilling(), a = autoOf(bill), t = today(), [sl, people] = await Promise.all([sites(), contacts()]), day = nextRun(t);
    const rows = plan(day, bill, sl.list, people).map(r => { const o = Object.assign({}, r); delete o._acts; delete o._p; return o; });
    const log = Object.keys(a.done || {}).map(k => Object.assign({ id: k }, a.done[k])).sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 60);
    return { on: !!a.on, start: a.start || null, day, rows, log, incomplete: sl.incomplete || undefined };
  }
  const mark = (id, patch) => { const o = readBilling(); o.auto = autoOf(o); o.auto.done = o.auto.done || {}; o.auto.done[id] = Object.assign({}, o.auto.done[id] || {}, patch); if (!writeBilling(o)) throw new Error("Abrechnung konnte nicht gespeichert werden"); };
  let busy = null;
  function run() { return busy || (busy = run0().finally(() => { busy = null; })); }
  async function run0() {
    const t = today(), b0 = readBilling(), a = autoOf(b0); if (!a.on || !a.start || t < a.start || hour() < 8) return null;
    const [sl, people] = await Promise.all([sites(), contacts(true)]); if (sl.incomplete || !people.length) return null;   // Railway/Cloudflare oder Kontakte gerade nicht da → nächste Stunde
    const jan = t.slice(5, 7) === "01", rows = plan(t, b0, sl.list, people).filter(r => jan || r.had), res = { sent: [], held: rows.filter(r => r.state === "kunde" || r.state === "mail"), failed: [] };
    for (const r of rows.filter(x => x.state === "ok")) {
      if (logOf(readBilling())[r.id]) continue;   // schon versucht
      mark(r.id, { at: new Date().toISOString(), key: r.key, name: r.name, customer: r.customer, email: r.email, from: r.from, to: r.to, amount: r.amount, state: "start" });
      let step = "anlegen";
      try {
        const p = r._p || {}, sp = de(r.from) + " – " + de(r.to);
        const inv = await createInvoice({ contactId: r.contactId || undefined, contactName: r.customer, email: r.email, street: p.street, zip: p.zip, city: p.city, country: p.country, uid: p.vat || undefined, invoiceDate: t, deliveryDate: r.from, deliveryDateUntil: r.to,
          headText: "Leistungen für " + (r.domain || r.name) + " im Zeitraum " + sp + ".", items: [].concat(...r._acts.map(x => x.action.items)) });
        if (!inv || !inv.id) throw new Error("Rechnung wurde nicht angelegt");
        mark(r.id, { state: "entwurf", invoiceId: String(inv.id) }); step = "vermerken";
        billingOp({ op: "invoice", key: "site:" + r.key, invoice: { id: inv.id, nr: inv.nr, date: t, gross: inv.gross, from: r.from, to: r.to, label: r.name } });
        step = "prüfen"; if (Math.abs((+inv.gross || 0) - r.amount) > 0.02) throw new Error("Betrag weicht ab (" + inv.gross + " statt " + r.amount + ")");
        step = "abschließen"; await invoiceOp({ confirm: true, op: "sent", id: inv.id, sendType: "VPDF" });   // Rechnungsnummer vergeben, damit sie in der Mail steht
        const d = await invoiceDetail(inv.id); mark(r.id, { state: "nummer", nr: d.nr }); step = "senden";
        const md = mailDefaults(Object.assign({}, d, { contact: { name: r.customer } }), "", ""), text = "Guten Tag " + r.customer + ",\n\nanbei erhalten Sie die Rechnung " + d.nr + " für Ihre Website " + (r.domain || r.name) + " (Zeitraum " + sp + ").\n\nVielen Dank für Ihr Vertrauen!\n\nFreundliche Grüße\nSimon Felder\nFS Creative";
        await invoiceOp({ confirm: true, op: "send", id: inv.id, toEmail: r.email, subject: md.subject, text });
        mark(r.id, { state: "gesendet", sentAt: new Date().toISOString() }); res.sent.push(r);
      } catch (e) { const er = String(e && e.message || e).slice(0, 200); try { mark(r.id, { error: er, step }); } catch (x) {} res.failed.push(r); console.error("Website-Rechnung:", step, er); if (/gespeichert/.test(er)) break; }
    }
    const heldSig = res.held.map(r => r.id).sort().join("|"), prev = autoOf(readBilling()).heldSig || "";
    if (res.sent.length || res.failed.length || (heldSig && heldSig !== prev)) {
      const o = readBilling(); o.auto = autoOf(o); o.auto.heldSig = heldSig; writeBilling(o);
      const parts = []; if (res.sent.length) parts.push(res.sent.length + (res.sent.length === 1 ? " Rechnung" : " Rechnungen") + " gesendet"); if (res.failed.length) parts.push(res.failed.length + " mit Fehler: " + res.failed.map(r => r.name).slice(0, 4).join(", ")); if (res.held.length) parts.push(res.held.length + " ohne Kunde oder E-Mail: " + res.held.map(r => r.name).slice(0, 4).join(", "));
      await Promise.resolve(notify({ title: "Website-Rechnungen", body: parts.join("\n"), url: "/admin#web", tag: "site-auto-" + t })).catch(() => {});
    }
    return res;
  }
  function op(pl) {
    const o = readBilling(), a = o.auto = autoOf(o);
    if (pl.op === "on") { a.on = true; a.start = nextRun(today()); a.at = new Date().toISOString(); }
    else if (pl.op === "off") a.on = false;
    else if (pl.op === "retry") { const d = (a.done || {})[String(pl.id || "")]; if (!d) throw new Error("Nicht gefunden"); if (d.invoiceId) throw new Error("Die Rechnung ist schon angelegt – bitte dort öffnen und senden"); delete a.done[String(pl.id)]; }
    else throw new Error("bad_op");
    if (!writeBilling(o)) throw new Error("save_failed"); return { ok: true };
  }
  return { plan, view, run, op, nextRun };
};
