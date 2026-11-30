"use strict";
// Mollie als eigenes Zahlungskonto (wie sevDesk bei PayPal/Stripe): Über die Balances-API kommt jede Bewegung einzeln herein –
// Kundenzahlung brutto (→ Rechnung zuordenbar), Mollie-Gebühr als eigene Ausgabe, Rückerstattung, Connect-Provision (kochdu)
// und die Auszahlung aufs Bankkonto. Die Auszahlung wird mit dem Bankumsatz (George) als Geldtransit verknüpft – kein Umsatz.
// Zugang: Organisations-Zugangstoken je Mollie-Organisation (Umgebungsvariablen MOLLIE_ORG_TOKEN, MOLLIE_ORG_TOKEN_2 …),
// Rechte: balances.read, payments.read, profiles.read, organizations.read, settlements.read. Nur lesend – Mollie wird nicht verändert.
// Der Abruf legt nur die Mollie-Bewegungen an. Zuordnungen (Zahlung → Rechnung, Gebühren → Mollie-Rechnung, Auszahlung ↔ Bankumsatz,
// Einnahme-Belege) werden NIE selbst gebucht, sondern als Vorschlag „Zur Prüfung“ abgelegt (fin-proposals.js) – accept() bucht.
module.exports = function (D) {
  const { L } = D;                                   // FIN_LOCAL
  const P = () => (typeof D.P === "function" ? D.P() : D.P) || null;   // Vorschläge (fin-proposals.js)
  const eu = n => r2(n).toFixed(2).replace(".", ",") + " €";
  const BASE = "https://api.mollie.com/v2";
  const r2 = n => Math.round((+n || 0) * 100) / 100, s2 = n => r2(n).toFixed(2), low = v => String(v == null ? "" : v).toLowerCase();
  const iso = d => d + "T00:00:00+02:00", day = v => String(v || "").slice(0, 10);
  let STATE = { at: null, running: false, last: null, error: "" };
  function tokens() {
    return Object.keys(process.env).filter(k => /^MOLLIE_ORG_TOKEN(_\w+)?$/.test(k) && process.env[k]).sort().map(k => ({ key: k, token: String(process.env[k]).trim() }));
  }
  async function api(token, pathOrUrl, ms) {
    const url = /^https:/.test(pathOrUrl) ? pathOrUrl : BASE + pathOrUrl;
    if (!/^https:\/\/api\.mollie\.com\//.test(url)) throw new Error("ungültige Mollie-URL");
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 30000);
    try {
      const r = await (D.fetch || fetch)(url, { headers: { Authorization: "Bearer " + token, Accept: "application/json" }, signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error("Mollie " + r.status + ": " + (j.detail || j.title || "Fehler")); e.status = r.status; throw e; }
      return j;
    } finally { clearTimeout(t); }
  }
  async function pages(token, path, until) {
    const out = []; let url = path, n = 0;
    while (url && n++ < 80) {
      const j = await api(token, url); const k = Object.keys(j._embedded || {})[0]; const arr = (j._embedded && j._embedded[k]) || [];
      let stop = false; for (const x of arr) { if (until && x.createdAt && day(x.createdAt) < until) { stop = true; break; } out.push(x); }
      if (stop) break; url = j._links && j._links.next && j._links.next.href;
    }
    return out;
  }
  const amt = a => a && a.value != null ? +a.value : 0;
  const ctxId = (c, rx) => { const m = JSON.stringify(c || {}).match(rx); return m ? m[0] : ""; };
  // alle Texte im Mollie-Kontext (ohne IDs), z. B. Name der zahlenden Organisation
  const ctxStrings = c => { const out = []; (function walk(v, n) { if (n > 4 || v == null) return; if (typeof v === "string") { if (v.length > 2 && !/^(tr|org|pfl|bal|baltr|re|chb|stl|tst)_[A-Za-z0-9]+$/.test(v) && !/^\d{4}-\d{2}-\d{2}T/.test(v)) out.push(v); } else if (typeof v === "object") Object.keys(v).forEach(k => walk(v[k], n + 1)); })(c, 0); return out.slice(0, 8); };
  async function newTx(accId, o) {
    const r = await L.request("POST", "/CheckAccountTransaction", { body: Object.assign({ checkAccount: { id: String(accId), objectName: "CheckAccount" }, status: "100", payeePayerName: "", paymtPurpose: "" }, o) });
    return r.objects;
  }
  // Gebühren eines Monats mit der Mollie-Monatsrechnung (Beleg) verknüpfen, wenn die Summe passt → Vorschlag
  async function linkFees() {
    let n = 0; const by = {}, prop = P(); if (!prop) return 0;
    L.all("CheckAccountTransaction").filter(x => x.mollieFee && String(x.status) === "100").forEach(x => { const k = String(x.checkAccount.id) + "|" + day(x.valueDate).slice(0, 7); (by[k] = by[k] || []).push(x); });
    for (const k of Object.keys(by)) {
      const ym = k.split("|")[1], list = by[k], sum = r2(-list.reduce((a, x) => a + (+x.amount || 0), 0)); if (!(sum > 0)) continue;
      const nx = new Date(ym + "-15T12:00:00Z"); nx.setUTCMonth(nx.getUTCMonth() + 1); const ym2 = nx.toISOString().slice(0, 7);
      const v = L.all("Voucher").find(v => String(v.creditDebit) === "C" && /mollie/i.test(String(v.supplierName || "") + " " + String(v.description || "")) && ["100", "750"].indexOf(String(v.status)) > -1 && [ym, ym2].indexOf(day(v.voucherDate).slice(0, 7)) > -1 && Math.abs(r2((+v.sumGross || 0) - (+v.paidAmount || 0)) - sum) < 0.05);
      if (!v) continue;
      const ids = list.map(x => String(x.id)).sort();
      if (await prop.add({ kind: "mollie-fee", key: "mfee:" + v.id + ":" + ids.join(","), voucherId: String(v.id), txIds: ids, amount: -sum, date: day(v.voucherDate), title: "Mollie-Gebühren " + ym + " (" + list.length + " Posten) mit Mollie-Rechnung verbuchen", detail: (v.supplierName || "Mollie") + " · " + (v.description || "").slice(0, 100) + " · " + eu(sum), source: "Mollie-Abruf", payload: { voucherId: String(v.id), txIds: ids } })) n++;
    }
    return n;
  }
  async function bookFees(pl) {
    const v = L.get("Voucher", pl.voucherId); if (!v) throw new Error("Mollie-Rechnung nicht gefunden");
    const list = (pl.txIds || []).map(id => L.get("CheckAccountTransaction", id)); if (list.some(x => !x || String(x.status) !== "100")) throw new Error("Ein Gebühren-Umsatz ist nicht mehr offen");
    for (const x of list) await L.request("PUT", "/Voucher/" + v.id + "/bookAmount", { body: { amount: Math.abs(+x.amount), date: day(x.valueDate), checkAccountTransaction: { id: String(x.id) } } });
    return list.length;
  }
  // Zahlung → Rechnung: 1) Mollie-ID im Rechnungstext (Kantineur: „Mollie tr_…“), 2) Buchungs-/Bestellnummer aus den Metadaten,
  // 3) eindeutige offene Rechnung mit gleichem Bruttobetrag (±0,01) und passendem Namen. Gebühr → Zahlungsgebühr an der Rechnung.
  function matchOf(tx) {
    const gross = +tx.mollieGross || +tx.amount; if (!(gross > 0)) return null;
    const inv = L.all("Invoice").filter(i => ["200", "750"].indexOf(String(i.status)) > -1 && !i.cancelled && ["RE", "AR", "ER", "TR"].indexOf(String(i.invoiceType || "RE")) > -1);
    const txt = i => low([i.invoiceNumber, i.header, i.headText, i.footText, i.customerInternalNote, i.address].join(" "));
    const pid = low(tx.molliePayment), meta = tx.mollieMeta && typeof tx.mollieMeta === "object" ? Object.keys(tx.mollieMeta).map(k => low(tx.mollieMeta[k])).filter(v => v && v.length >= 5 && !/^(true|false|null)$/.test(v)) : [];
    const openOf = i => r2((+i.sumGross || 0) - (+i.paidAmount || 0));
    // Mollie-ID als ganzes Wort (tr_abc trifft nicht tr_abcd), nur offene Rechnungen
    let hit = pid.length >= 8 ? pidInvoices(tx, ["200", "750"]) : [];
    if (hit.length !== 1 && meta.length) hit = inv.filter(i => meta.some(v => txt(i).indexOf(v) > -1));
    if (hit.length !== 1) { const nm = low(tx.payeePayerName).split(/\s+/).filter(w => w.length > 2); hit = inv.filter(i => Math.abs(openOf(i) - gross) < 0.011).filter(i => { const c = i.contact && L.get("Contact", i.contact.id); const cn = low((c && (c.name || [c.surename, c.familyname].join(" "))) + " " + i.address); return !nm.length || nm.some(w => cn.indexOf(w) > -1); }); }
    if (hit.length !== 1) return null;
    const i = hit[0]; if (Math.abs(openOf(i) - gross) > 0.011) return null;   // nur volle Zahlung wird vorgeschlagen
    // Plattform-Rechnung zu genau dieser Zahlung (Kantineur: „Mollie tr_…“ in der Notiz): nur bei exakt gleichem Brutto (Audit KA-5) –
    // eine abweichende Summe (z. B. 11,63 statt 9,69 €) ist ein Fehler der Rechnung, nie eine Teil- oder Überzahlung
    if (noteHasPid(i, pid) && (Math.abs((+i.sumGross || 0) - gross) > 0.005 || Math.abs(openOf(i) - gross) > 0.005)) return null;
    return i;
  }
  // Rechnungen, in deren Text die Mollie-ID dieser Zahlung steht (nicht storniert, RE/AR/ER/TR, Status aus „states“).
  // Ganzes Wort (tr_… ist kein Teil einer längeren ID); IDs unter 8 Zeichen zählen nicht.
  // idx (optional, pidIndex): Mollie-IDs aller Rechnungstexte, einmal je Lauf gebaut – viele offene Zahlungen durchsuchen nicht jedes Mal alle Rechnungen.
  const pidTxt = i => low([i.invoiceNumber, i.header, i.headText, i.footText, i.customerInternalNote, i.address].join(" "));
  const noteHasPid = (i, pid) => pid.length >= 8 && new RegExp("(^|[^a-z0-9_])" + pid.replace(/[^a-z0-9_]/g, "\\$&") + "(?![a-z0-9_])").test(low(i.customerInternalNote));
  const pidInv = i => !i.cancelled && ["RE", "AR", "ER", "TR"].indexOf(String(i.invoiceType || "RE")) > -1;
  function pidIndex() {
    const idx = {};
    for (const i of L.all("Invoice")) { if (!pidInv(i)) continue; const t = pidTxt(i); if (t.indexOf("tr_") < 0) continue;
      const rx = /(?:^|[^a-z0-9_])(tr_[a-z0-9_]+)/g; let m; while ((m = rx.exec(t))) { const a = idx[m[1]] = idx[m[1]] || []; if (a.indexOf(i) < 0) a.push(i); } }
    return idx;
  }
  function pidInvoices(tx, states, idx) {
    const pid = low(tx && tx.molliePayment); if (pid.length < 8) return [];
    if (idx && /^tr_[a-z0-9_]+$/.test(pid)) return (idx[pid] || []).filter(i => states.indexOf(String(i.status)) > -1 && pidInv(i));
    const rx = new RegExp("(^|[^a-z0-9_])" + pid.replace(/[^a-z0-9_]/g, "\\$&") + "(?![a-z0-9_])");
    return L.all("Invoice").filter(i => states.indexOf(String(i.status)) > -1 && pidInv(i) && rx.test(pidTxt(i)));
  }
  // Druckshop: Rechnung ist noch ENTWURF (wird erst beim Bestellen bei Print.com fertiggestellt) → Zahlung gehört zu ihr, kein Einnahme-Beleg
  const draftHit = (tx, idx) => pidInvoices(tx, ["100"], idx).length > 0;
  // Einnahme-Beleg wäre doppelter Umsatz (bei Istbesteuerung auch doppelte USt): Mollie-ID steht schon in einer Rechnung
  // (Entwurf, offen oder bezahlt – z. B. Warenkorb: eine Zahlung, mehrere Druckrechnungen → von Hand zuordnen)
  const invoiceHit = (tx, idx) => pidInvoices(tx, ["100", "200", "750", "1000"], idx).length > 0;
  // gefundene Rechnung: exakt und eindeutig (matchOf) → wird automatisch verbucht (Simon 28.10.2026: „brauche keine Prüfung“) – mit Eintrag
  // „Automatisch verbucht“ und „Rückgängig“ (fin-proposals.js). Einmal rückgängig gemacht → normaler Vorschlag „Zur Prüfung“.
  // Zahlungen älter als 60 Tage oder in einem schon gemeldeten UVA-Zeitraum bleiben immer Vorschlag (fin-proposals.js autoDateOk, auch mit Mollie-ID).
  // Warenkorb (Simon 12.11.2026, Manuel Schneider): EINE Mollie-Zahlung für mehrere Druckshop-Rechnungen (je Position eine Rechnung, ältere Warenkörbe).
  // Mollie-ID steht in allen Rechnungen → nur wenn ALLE diese Rechnungen offen sind, demselben Kunden gehören und ihr offener Betrag zusammen genau
  // dem Brutto der Zahlung entspricht. Gebucht wird an der ersten Rechnung mit „weitere Rechnungen“ (Aufteilung am selben Umsatz, Gebühr als Zahlungsgebühr).
  function cartOf(tx) {
    const gross = +tx.mollieGross || +tx.amount, pid = low(tx.molliePayment); if (!(gross > 0) || pid.length < 8) return null;
    const all = pidInvoices(tx, ["100", "200", "750", "1000"]); if (all.length < 2) return null;
    if (all.some(i => ["200", "750"].indexOf(String(i.status)) < 0)) return null;   // Entwurf/bezahlt dabei → nicht automatisch
    const cid = all[0].contact && String(all[0].contact.id); if (!cid || all.some(i => !i.contact || String(i.contact.id) !== cid)) return null;
    const openOf = i => r2((+i.sumGross || 0) - (+i.paidAmount || 0));
    if (all.some(i => !(openOf(i) > 0.004)) || Math.abs(r2(all.reduce((a, i) => a + openOf(i), 0)) - gross) > 0.011) return null;
    return all.slice().sort((a, b) => String(a.invoiceNumber || a.id).localeCompare(String(b.invoiceNumber || b.id), "de", { numeric: true }));
  }
  async function autoMatch(tx) {
    const cart = cartOf(tx), prop0 = P();
    if (cart && prop0) { const c = L.get("Contact", cart[0].contact.id), cn = c ? (c.name || [c.surename, c.familyname].filter(Boolean).join(" ")) : "", nrs = cart.map(x => x.invoiceNumber || x.id).join(" + ");
      return prop0.add({ autoAccept: true, kind: "mollie-match", key: "mmatch:" + tx.id + ":" + cart.map(x => x.id).join("+"), txId: String(tx.id), invoiceId: String(cart[0].id), amount: r2(+tx.mollieGross || +tx.amount), date: day(tx.valueDate),
        title: "Mollie-Zahlung → Rechnungen " + nrs + (cn ? " · " + cn : ""), detail: (tx.payeePayerName || "") + " · Warenkorb: eine Zahlung für " + cart.length + " Rechnungen · " + String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 100) + (+tx.mollieFeeAmt > 0 ? " · Gebühr " + eu(tx.mollieFeeAmt) + " wird als Zahlungsgebühr gebucht" : ""),
        source: "Mollie-Abruf", payload: { txId: String(tx.id), invoiceId: String(cart[0].id), more: cart.slice(1).map(x => String(x.id)) } }); }
    const i = matchOf(tx), prop = P(); if (!i || !prop) return false;
    const c = i.contact && L.get("Contact", i.contact.id), cn = c ? (c.name || [c.surename, c.familyname].filter(Boolean).join(" ")) : "";
    // automatisch nur bei sicherer Zuordnung: Mollie-ID bzw. Bestellnummer im Rechnungstext – nur nach Betrag+Name, wenn die Zahlung frisch ist (≤ 60 Tage) und nicht lange vor der Rechnung liegt
    const t0 = pidTxt(i), pid = low(tx.molliePayment), meta = tx.mollieMeta && typeof tx.mollieMeta === "object" ? Object.keys(tx.mollieMeta).map(k => low(tx.mollieMeta[k])).filter(v => v && v.length >= 5 && !/^(true|false|null)$/.test(v)) : [];
    // Metadaten (Bestellnummer …) zählen nur, wenn sie genau diese eine Rechnung treffen (allgemeine Werte wie ein Shopname stehen in vielen Rechnungen)
    const strong = (pid.length >= 8 && t0.indexOf(pid) > -1) || (meta.some(v => t0.indexOf(v) > -1) && L.all("Invoice").filter(x => ["100", "200", "750", "1000"].indexOf(String(x.status)) > -1 && pidInv(x) && meta.some(v => pidTxt(x).indexOf(v) > -1)).length === 1);
    const dd = (a, b) => Math.round((Date.parse(day(a) + "T12:00:00Z") - Date.parse(day(b) + "T12:00:00Z")) / 864e5);
    // ohne Mollie-ID: Zahlername muss wirklich zum Kunden passen (nicht nur „GmbH“) und genau eine offene Rechnung hat diesen Betrag – sonst nur Vorschlag
    const g = +tx.mollieGross || +tx.amount, nm = low(tx.payeePayerName).split(/[^a-z0-9äöüß]+/).filter(w => w.length > 2 && !/^(gmbh|mbh|gesmbh|kg|og|ag|co|und|the|ltd|inc|limited)$/.test(w)), cn2 = low(cn + " " + (i.address || ""));
    const same = L.all("Invoice").filter(x => ["200", "750"].indexOf(String(x.status)) > -1 && !x.cancelled && ["RE", "AR", "ER", "TR"].indexOf(String(x.invoiceType || "RE")) > -1 && Math.abs(r2((+x.sumGross || 0) - (+x.paidAmount || 0)) - g) < 0.011).length;
    // Mollie-ID steht in einer ANDEREN Rechnung (z. B. Druckshop-Entwurf, Warenkorb) → die Zahlung gehört dorthin, nie automatisch an i
    const elsewhere = pidInvoices(tx, ["100", "200", "750", "1000"]).some(x => String(x.id) !== String(i.id));
    // nur nach Name: der Name darf zu keinem ANDEREN Kontakt passen (Vorgabe „Zahlername passt nicht zu einem anderen Kunden“, Gegenprobe 28.10.2026)
    const otherName = () => L.all("Contact").some(k => (!c || String(k.id) !== String(c.id)) && (n => nm.some(w => n.indexOf(w) > -1))(low(k.name || [k.surename, k.familyname].filter(Boolean).join(" "))));
    const sure = !elsewhere && (strong || (nm.some(w => cn2.indexOf(w) > -1) && same === 1 && dd(todayIso(), tx.valueDate) <= 60 && dd(i.invoiceDate, tx.valueDate) <= 7 && !otherName()));
    return prop.add({ autoAccept: sure, kind: "mollie-match", key: "mmatch:" + tx.id + ":" + i.id, txId: String(tx.id), invoiceId: String(i.id), amount: r2(+tx.mollieGross || +tx.amount), date: day(tx.valueDate), title: "Mollie-Zahlung → Rechnung " + (i.invoiceNumber || i.id) + (cn ? " · " + cn : ""), detail: (tx.payeePayerName || "") + " · " + String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 120) + (+tx.mollieFeeAmt > 0 ? " · Gebühr " + eu(tx.mollieFeeAmt) + " wird als Zahlungsgebühr gebucht" : ""), source: "Mollie-Abruf", payload: { txId: String(tx.id), invoiceId: String(i.id) } });
  }
  async function bookMatch(pl) {
    const tx = L.get("CheckAccountTransaction", pl.txId), i = L.get("Invoice", pl.invoiceId);
    if (!tx || String(tx.status) !== "100") throw new Error("Die Mollie-Zahlung ist nicht mehr offen"); if (!i || (pl.online ? ["200", "750", "1000"] : ["200", "750"]).indexOf(String(i.status)) < 0) throw new Error("Die Rechnung ist nicht mehr offen");
    if (Array.isArray(pl.more) && pl.more.length) {   // Warenkorb: Aufteilung auf mehrere Rechnungen am selben Umsatz (cartOf) – vorher nochmals genau prüfen
      const cart = cartOf(tx); if (!cart || String(cart[0].id) !== String(i.id) || cart.slice(1).map(x => String(x.id)).join(",") !== pl.more.map(String).join(",")) throw new Error("Die Rechnungen zum Warenkorb haben sich geändert – bitte neu prüfen");
      await L.request("PUT", "/Invoice/" + i.id + "/bookAmount", { body: { amount: Math.abs(+tx.amount), date: day(tx.valueDate), checkAccountTransaction: { id: String(tx.id) }, extra: { kind: "invoices", invoices: pl.more.map(id => ({ id: String(id) })) } } });
      return true;
    }
    await L.request("PUT", "/Invoice/" + i.id + "/bookAmount", { body: { amount: Math.abs(+tx.amount), date: day(tx.valueDate), checkAccountTransaction: { id: String(tx.id) } } });
    return true;
  }
  // Kein passender Rechnungsbeleg: nach der Wartezeit Einnahme-Beleg (20 % USt im Brutto) anlegen und zuordnen – Gebühr hängt daran.
  // Connect-Provisionen (kochdu) sofort. Abschaltbar je Mollie-Konto (acc.mollieAutoVoucher === false).
  function incomeCategory() { const ats = L.all("AccountingType"); return ats.find(a => /einnahmen \/ erl(ö|oe)se \/ verk(ä|ae)ufe/i.test(a.name || "")) || ats.find(a => /erl(ö|oe)se 20|umsatzerl(ö|oe)se/i.test(a.name || "")) || ats.find(a => /erl(ö|oe)s|einnahm/i.test(a.name || "")) || null; }
  // Monatsbeleg „kochdu Provisionen MM/JJJJ“ (Entwurf aus fs-order) nach Monatsende automatisch fertigstellen (Nummer + PDF) – vom Nutzer so gewünscht
  async function finalizeProvisionInvoice(mm, d) {
    const monthEnd = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).toISOString().slice(0, 10);
    if (new Date().toISOString().slice(0, 10) <= monthEnd) return;   // Monat noch offen – Rechnung wird erst danach vollständig
    const dr = L.all("Invoice").find(i => /kochdu provision/i.test(String(i.header || "")) && String(i.header || "").indexOf(mm) > -1 && String(i.status) === "100");
    if (dr) { try { await L.request("PUT", "/Invoice/" + dr.id + "/sendBy", { body: { sendType: "VPDF" } }); console.log("Provisionsrechnung fertiggestellt:", mm); } catch (e) { console.error("Provisionsrechnung " + mm + ":", e.message); } }
  }
  // Mollie-Connect-Provisionen ab 10/2026: fs-order legt je Monat die Sammelrechnung „kochdu Online-Provisionen MM/JJJJ (Mollie Connect)“
  // als Entwurf an (je Lokal eine Position, brutto = von Mollie einbehaltene Provision). Nach Monatsende wird sie hier fertiggestellt und
  // JEDE Provision (application fee) des Monats automatisch daran gebucht (vom Nutzer so gewünscht). Bis 09/2026: alte Sammelrechnung „kochdu Provisionen“ (RE-1260 für 09/2026).
  const ONLINE_FROM = "2026-09";   // 09/2026: RE-1260 per Gutschrift storniert, ersetzt durch „kochdu Online-Provisionen 09/2026“
  const todayIso = () => (typeof D.today === "function" ? D.today() : new Date().toISOString().slice(0, 10));   // Tests: fester Stichtag
  const monthEnd = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
  const mmOf = m => m.slice(5, 7) + "/" + m.slice(0, 4);
  const onlineRe = m => new RegExp("kochdu Online-Provisionen " + m.slice(5, 7) + "\\/" + m.slice(0, 4), "i");
  const isOnlineInv = (i, m) => onlineRe(m).test(String(i.header || "")) && !i.cancelled && String(i.invoiceType || "RE") !== "SR";
  function onlineInvoice(m) { return L.all("Invoice").find(i => isOnlineInv(i, m) && ["200", "750", "1000"].indexOf(String(i.status)) > -1) || null; }
  // KO-6: nur fertigstellen, wenn es für den Monat noch keine fertige Sammelrechnung gibt; bei mehreren Entwürfen nur den von fs-order
  // (platformRef „kochdu:<JJJJ-MM>:online“), sonst keinen – weitere Entwürfe meldet onlineNotices („prüfen und löschen“)
  const onlineDrafts = m => L.all("Invoice").filter(i => isOnlineInv(i, m) && String(i.status) === "100");
  async function finalizeOnlineInvoice(m) {
    if (todayIso() <= monthEnd(m)) return null;   // Monat noch offen
    const done = onlineInvoice(m); if (done) return done;
    const drs = onlineDrafts(m), dr = drs.length === 1 ? drs[0] : drs.find(i => String(i.platformRef || "") === "kochdu:" + m + ":online") || null;
    if (dr) { try { await L.request("PUT", "/Invoice/" + dr.id + "/sendBy", { body: { sendType: "VPDF" } }); console.log("Online-Provisionsrechnung fertiggestellt:", mmOf(m)); } catch (e) { console.error("Online-Provisionsrechnung " + mmOf(m) + ":", e.message); } }
    return onlineInvoice(m);
  }
  // Mollie zieht die Connect-Provision oft erst Wochen nach der Zahlung ab → Monat der BESTELLUNG (aus kochdu: Zahlungsnummer → Bestelldatum),
  // nur wenn die Zahlung dort unbekannt ist, der Buchungsmonat bei Mollie
  let CONNECT = { at: 0, map: {} };
  async function loadConnect() {
    if (typeof D.connectPayments !== "function" || Date.now() - CONNECT.at < 20 * 60e3) return;
    try { const l = await D.connectPayments(); if (Array.isArray(l) && l.length) { const map = {}; l.forEach(x => { if (x && x.id && x.at) map[String(x.id)] = new Date(new Date(x.at).getTime() + 2 * 3600e3).toISOString().slice(0, 7); }); CONNECT = { at: Date.now(), map }; } }
    catch (e) { console.error("kochdu Connect-Zahlungen:", e.message); }
  }
  const feeMonth = tx => { const m = String(tx.paymtPurpose || tx.mollieDesc || "").match(/\btr_[A-Za-z0-9]+/); return (m && CONNECT.map[m[0]]) || day(tx.valueDate).slice(0, 7); };
  // Connect-Provisionen kommen von kochdu UND VALUERO (beide behalten ihre Provision per Mollie Connect auf diesem Konto ein, Audit 28.10.2026).
  // Zugeordnet wird nur bei positiver Erkennung (Review A7): kochdu = Zahlungsnummer in der kochdu-Liste (Bestellungen der letzten 200 Tage) bzw.
  // „kochdu“ im Text; VALUERO = „VALUERO“ im Text des Umsatzes (Beschreibung der Provision „VALUERO Provision <Buchungscode>“, falls Mollie sie im
  // Umsatz mitliefert – der Abruf speichert dafür die Texte aus dem Mollie-Kontext). Alles andere bleibt „Plattform unklar – bitte zuordnen“:
  // kein Einnahme-Beleg-Vorschlag (sonst doppelter Erlös neben der VALUERO-Quartalsrechnung), nie nach Buchungsdatum auf die kochdu-Sammelrechnung.
  const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  function feePlatform(tx) {
    const t = low([tx.mollieDesc, tx.paymtPurpose, tx.payeePayerName, tx.mollieCtx].join(" ")), pid = (String(tx.paymtPurpose || tx.mollieDesc || "").match(/\btr_[A-Za-z0-9]+/) || [])[0];
    if (/(^|[^a-z0-9_])valuero/.test(t)) return "valuero";
    if ((pid && CONNECT.map[pid]) || /(^|[^a-z0-9_])kochdu/.test(t)) return "kochdu";
    return "";
  }
  // abgeschlossene Monate ab ONLINE_FROM: Mollie-Provisionen (Summe inkl. negativer Korrekturen) gegen die Sammelrechnung
  function onlineCheck() {
    const today = todayIso(), by = {};
    for (const tx of L.all("CheckAccountTransaction").filter(x => x.mollieType === "application-fee" && feePlatform(x) === "kochdu")) {
      const m = feeMonth(tx); if (m < ONLINE_FROM || today <= monthEnd(m)) continue;
      const x = by[m] = by[m] || { month: m, mm: mmOf(m), fees: 0, count: 0, open: 0 }; x.fees = r2(x.fees + (+tx.amount || 0)); x.count++; if (String(tx.status) === "100") x.open++;
    }
    return Object.values(by).sort((a, b) => a.month.localeCompare(b.month)).map(x => { const i = onlineInvoice(x.month);
      return Object.assign(x, { invoiceId: i ? String(i.id) : null, invoiceNumber: i ? i.invoiceNumber || "" : null, gross: i ? r2(+i.sumGross || 0) : null, diff: i ? r2(x.fees - (+i.sumGross || 0)) : null }); });
  }
  function onlineNotices() {
    // Connect-Provisionen ohne erkennbare Plattform – nie automatisch und ohne fertigen Einnahme-Beleg-Vorschlag (A7)
    const unk = L.all("CheckAccountTransaction").filter(x => x.mollieType === "application-fee" && String(x.status) === "100" && +x.amount > 0 && day(x.valueDate) < addDays(todayIso(), -2) && !feePlatform(x)), us = r2(unk.reduce((a, x) => a + (+x.amount || 0), 0));
    return (unk.length ? [unk.length + " Connect-Provision" + (unk.length === 1 ? "" : "en") + " (" + eu(us) + ") keiner Plattform zuzuordnen (kochdu oder VALUERO) – " + (CONNECT.at ? "nicht in der kochdu-Liste und nicht als VALUERO erkennbar: bitte in der Bank-Ansicht von Hand zuordnen (VALUERO-Provision nur buchen, wenn die Quartalsrechnung sie als „bei Online-Zahlung bereits einbehalten“ abzieht)." : "kochdu-Liste nicht geladen, Zuordnung folgt, sobald kochdu erreichbar ist.")] : []).concat(onlineCheck().map(x => x.invoiceId == null ? "Online-Provisionen " + x.mm + ": " + eu(x.fees) + " von Mollie, aber noch keine Sammelrechnung „kochdu Online-Provisionen " + x.mm + "“ (fs-order Monatsabrechnung) – Zuordnung folgt, sobald sie da ist."
      : Math.abs(x.diff) >= 0.01 ? "Differenz Online-Provisionen " + x.mm + ": " + eu(x.diff) + " (Mollie " + eu(x.fees) + " · Rechnung " + (x.invoiceNumber || "") + " " + eu(x.gross) + ") – z. B. Rückerstattungen oder Bestellungen um Mitternacht; die Provisionen sind trotzdem der Rechnung zugeordnet." : null).filter(Boolean))
      .concat(dupDraftNotices());
  }
  // weitere Entwürfe „kochdu Online-Provisionen MM/JJJJ“ (z. B. nach verlorener Antwort zweimal angelegt) – nie automatisch fertigstellen oder löschen
  function dupDraftNotices() {
    const by = {}; L.all("Invoice").filter(i => String(i.status) === "100" && !i.cancelled).forEach(i => { const x = String(i.header || "").match(/kochdu Online-Provisionen (\d{2})\/(\d{4})/i); if (x) (by[x[2] + "-" + x[1]] = by[x[2] + "-" + x[1]] || []).push(i); });
    return Object.keys(by).sort().map(m => { const fin = onlineInvoice(m), n = by[m].length;
      if (fin) return (n === 1 ? "Weiterer Entwurf" : n + " weitere Entwürfe") + " „kochdu Online-Provisionen " + mmOf(m) + "“ neben " + (fin.invoiceNumber || "der fertigen Sammelrechnung") + " – nicht fertiggestellt, bitte prüfen und löschen.";
      if (n > 1 && todayIso() > monthEnd(m) && !by[m].some(i => String(i.platformRef || "") === "kochdu:" + m + ":online")) return n + " Entwürfe „kochdu Online-Provisionen " + mmOf(m) + "“ – keiner eindeutig, bitte einen prüfen und fertigstellen, die anderen löschen.";
      return null; }).filter(Boolean);
  }
  async function onlineProvisions(prop) {
    let n = 0; const today = todayIso(), byM = {}; await loadConnect();
    for (const tx of L.all("CheckAccountTransaction").filter(x => x.mollieType === "application-fee" && String(x.status) === "100" && +x.amount > 0 && feePlatform(x) === "kochdu")) {
      const m = feeMonth(tx); if (m < ONLINE_FROM || today <= monthEnd(m)) continue;
      (byM[m] = byM[m] || []).push(tx);
    }
    for (const m of Object.keys(byM).sort()) {
      const inv = await finalizeOnlineInvoice(m); if (!inv) continue;   // Sammelrechnung (noch) nicht da → nächster Abruf
      for (const tx of byM[m]) {
        try { if (await prop.add({ autoAccept: true, kind: "mollie-match", key: "mmatch:" + tx.id + ":" + inv.id, txId: String(tx.id), invoiceId: String(inv.id), amount: r2(+tx.amount), date: day(tx.valueDate), title: "Connect-Provision → Rechnung " + (inv.invoiceNumber || "") + " (kochdu Online-Provisionen " + mmOf(m) + ")", detail: String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 120), source: "Mollie-Abruf", payload: { txId: String(tx.id), invoiceId: String(inv.id), online: true } })) n++; } catch (e) { console.error("Mollie-Vorschlag:", e.message); }
      }
    }
    return n;
  }
  async function autoVouchers() {
    let n = 0, pidIdx = null; const now = Date.now(), prop = P(); if (!prop) return 0;
    try { n += await onlineProvisions(prop); } catch (e) { console.error("Online-Provisionen:", e.message); }
    // Gebührengutschriften aus der Mollie-Monatsrechnung: feste Regel, wird gleich gebucht (Zur Prüfung → Verlauf)
    for (const tx of L.all("CheckAccountTransaction").filter(x => x.mollieType === "invoice-compensation" && String(x.status) === "100" && +x.amount > 0)) {
      try { if (await prop.add({ autoAccept: true, kind: "mollie-credit", key: "mcred:" + tx.id, txId: String(tx.id), amount: r2(+tx.amount), date: day(tx.valueDate), title: "Mollie-Gebührengutschrift als Einnahme-Beleg 0 % buchen", detail: "Mollie B.V. · Monatsrechnung mit Guthaben verrechnet · " + eu(+tx.amount), source: "Mollie-Abruf", payload: { txId: String(tx.id) } })) n++; } catch (e) { console.error("Mollie-Gutschrift:", e.message); }
    }
    for (const tx of L.all("CheckAccountTransaction").filter(x => (x.mollieType === "payment" || x.mollieType === "application-fee") && String(x.status) === "100" && +x.amount > 0)) {
      const acc = L.get("CheckAccount", tx.checkAccount && tx.checkAccount.id); if (!acc || acc.mollieAutoVoucher === false) continue;
      if (tx.mollieType === "payment" && now - Date.parse(day(tx.valueDate) + "T12:00:00Z") < 3 * 864e5) continue;   // Rechnung kann noch kommen
      if (tx.mollieType === "payment" && matchOf(tx)) continue;   // passende Rechnung → dafür gibt es den Zuordnungs-Vorschlag
      if (tx.mollieType === "payment" && !pidIdx) pidIdx = pidIndex();
      if (tx.mollieType === "payment" && draftHit(tx, pidIdx)) continue;   // Druckshop-Entwurf → Zuordnung folgt nach dem Fertigstellen (rematch), nie Einnahme-Beleg
      if (tx.mollieType === "payment" && invoiceHit(tx, pidIdx)) continue;   // Rechnung mit dieser Mollie-ID gibt es schon → kein zweiter Umsatz
      if (tx.mollieType === "payment" && String(tx.molliePayment || "").length >= 8 && L.all("CheckAccountTransaction").some(x => /^(refund|chargeback)$/.test(String(x.mollieType || "")) && String(x.molliePayment || "").toLowerCase() === String(tx.molliePayment).toLowerCase())) continue;   /* (teilweise) erstattet → Vorschlag „Mollie-Zahlung mit Erstattung“, nie Einnahme-Beleg (Simon 30.11.2026) */
      // Connect-Provision: der Beleg ist die monatliche Sammelrechnung „kochdu Provisionen MM/JJJJ“ (aus fs-order) → als Teilzahlung dieser Rechnung vorschlagen, nie eigener Einnahme-Beleg (sonst doppelt)
      if (tx.mollieType === "application-fee") {
        const pf = feePlatform(tx);
        // VALUERO: keine Sammelrechnung – die Quartalsrechnung zieht die einbehaltene Provision ab („abzüglich bei Online-Zahlung bereits einbehalten“),
        // vereinnahmt ist sie mit der Einbehaltung (Istbesteuerung) → Einnahme-Beleg 20 %, nur als Vorschlag (Simon bestätigt)
        if (pf === "valuero") { try { if (await prop.add({ kind: "mollie-income", key: "minc:" + tx.id, txId: String(tx.id), amount: r2(+tx.amount), date: day(tx.valueDate), title: "Provision VALUERO (Mollie Connect) als Einnahme-Beleg buchen", detail: String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 120) + " · nur buchen, wenn die VALUERO-Quartalsrechnung diesen Betrag als „bei Online-Zahlung bereits einbehalten“ abzieht", source: "Mollie-Abruf", payload: { txId: String(tx.id), platform: "valuero" } })) n++; } catch (e) { console.error("Mollie-Vorschlag:", e.message); } continue; }
        if (pf !== "kochdu") continue;   // Plattform noch unklar → beim nächsten Abruf
        const d = day(tx.valueDate), mm = d.slice(5, 7) + "/" + d.slice(0, 4);
        if (d.slice(0, 7) >= ONLINE_FROM) continue;   // ab 10/2026: Sammelrechnung „kochdu Online-Provisionen“ (onlineProvisions), nicht mehr „kochdu Provisionen“
        await finalizeProvisionInvoice(mm, d);
        const inv = L.all("Invoice").find(i => /kochdu provision/i.test(String(i.header || "")) && String(i.header || "").indexOf(mm) > -1 && ["200", "750"].indexOf(String(i.status)) > -1);
        if (inv) { try { if (await prop.add({ autoAccept: true, kind: "mollie-match", key: "mmatch:" + tx.id + ":" + inv.id, txId: String(tx.id), invoiceId: String(inv.id), amount: r2(+tx.amount), date: d, title: "Connect-Provision → Rechnung " + (inv.invoiceNumber || "") + " (kochdu Provisionen " + mm + ", Teilzahlung)", detail: String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 120), source: "Mollie-Abruf", payload: { txId: String(tx.id), invoiceId: String(inv.id) } })) n++; } catch (e) { console.error("Mollie-Vorschlag:", e.message); } }
        continue;   // Sammelrechnung noch Entwurf → erst nach dem Fertigstellen vorschlagen
      }
      const prov = tx.mollieType === "application-fee", gross = tx.mollieType === "payment" ? (+tx.mollieGross || +tx.amount) : +tx.amount;
      try { if (await prop.add({ kind: "mollie-income", key: "minc:" + tx.id, txId: String(tx.id), amount: r2(gross), date: day(tx.valueDate), title: prov ? "Provision kochdu (Mollie Connect) als Einnahme-Beleg buchen" : "Einnahme-Beleg 20 % anlegen (keine Rechnung gefunden)", detail: (tx.payeePayerName || acc.name) + " · " + String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 120), source: "Mollie-Abruf", payload: { txId: String(tx.id) } })) n++; } catch (e) { console.error("Mollie-Vorschlag:", e.message); }
    }
    return n;
  }
  // Mollie-Monatsrechnung mit Guthaben verrechnet, Betrag positiv = Mollie hat zu viel Gebühr einbehalten und gibt es zurück (meist Cent-Beträge).
  // Buchung: Einnahme-Beleg „Mollie-Gebührengutschrift“ 0 % (Minderung umsatzsteuerfreier Zahlungsgebühren → nicht umsatzsteuerbar, nicht in der UVA)
  function feeCat() { const ats = L.all("AccountingType"); return ats.find(a => String(a.id) === "74") || ats.find(a => /kartengeb|kontof(ü|ue)hrung|bankspesen|bankgeb|geldverkehr/i.test(String(a.name || ""))) || null; }
  async function creditVoucher(pl) {
    const tx = L.get("CheckAccountTransaction", pl.txId); if (!tx || String(tx.status) !== "100") throw new Error("Der Mollie-Umsatz ist nicht mehr offen");
    if (!(+tx.amount > 0)) throw new Error("Keine Gutschrift");
    const d = day(tx.valueDate), pm = new Date(d + "T12:00:00Z"); pm.setUTCMonth(pm.getUTCMonth() - 1);
    const mm = pm.toISOString().slice(5, 7) + "/" + pm.toISOString().slice(0, 4), cat = feeCat();
    const body = { voucher: { supplierName: "Mollie B.V.", description: "Mollie-Gebührengutschrift (Monatsrechnung " + mm + " mit Guthaben verrechnet) – nicht umsatzsteuerbar", voucherDate: d, creditDebit: "D", status: "100", voucherType: "VOU", taxType: "default", fromMollie: String(tx.id) },
      voucherPosSave: [{ accountingType: cat ? { id: String(cat.id), objectName: "AccountingType" } : undefined, taxRate: "0", sumGross: String(r2(+tx.amount)), net: "false", comment: "Gebührengutschrift Mollie, 0 % (Zahlungsdienst, Minderung der Gebühren)" }] };
    const v = (await L.request("POST", "/Voucher/Factory/saveVoucher", { body })).objects.voucher;
    await L.request("PUT", "/Voucher/" + v.id + "/bookAmount", { body: { amount: +tx.amount, date: d, checkAccountTransaction: { id: String(tx.id) } } });
    return v.id;
  }
  async function incomeVoucher(pl) {
    const tx = L.get("CheckAccountTransaction", pl.txId); if (!tx || String(tx.status) !== "100") throw new Error("Die Mollie-Zahlung ist nicht mehr offen");
    // ältere offene Vorschläge (vor der Prüfung in autoVouchers) bzw. „Alle annehmen“: nie zusätzlich zur Rechnung buchen – nichts wird angelegt
    if (tx.mollieType === "payment" && invoiceHit(tx)) throw new Error(draftHit(tx) ? "Zu dieser Zahlung gibt es schon einen Rechnungsentwurf (Druckshop, wird beim Bestellen fertiggestellt) – ein Einnahme-Beleg wäre doppelter Umsatz. Bitte diesen Vorschlag ablehnen; die Zahlung wird der Rechnung zugeordnet, sobald sie fertiggestellt ist." : "Zu dieser Zahlung gibt es schon eine Rechnung mit derselben Mollie-ID – ein Einnahme-Beleg wäre doppelter Umsatz. Bitte diesen Vorschlag ablehnen und die Zahlung der Rechnung zuordnen.");
    const acc = L.get("CheckAccount", tx.checkAccount && tx.checkAccount.id) || { name: "Mollie" }, cat = incomeCategory();
    {
      const gross = tx.mollieType === "payment" ? (+tx.mollieGross || +tx.amount) : +tx.amount;
      const prov = tx.mollieType === "application-fee", plat = prov && (pl.platform === "valuero" || feePlatform(tx) === "valuero") ? "VALUERO" : "kochdu";
      const body = { voucher: { supplierName: prov ? "Mollie Connect (" + plat + ")" : (tx.payeePayerName || acc.name), description: (prov ? "Provision " + plat + " (Mollie Connect) " : "Einnahme " + acc.name.replace(/^Mollie – /, "") + " – ") + String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 120), voucherDate: day(tx.valueDate), creditDebit: "D", status: "100", voucherType: "VOU", taxType: "default", fromMollie: String(tx.id) },
        voucherPosSave: [{ accountingType: cat ? { id: String(cat.id), objectName: "AccountingType" } : undefined, taxRate: "20", sumGross: String(r2(gross)), net: "false", comment: "aus Mollie (bestätigt)" }] };
      const v = (await L.request("POST", "/Voucher/Factory/saveVoucher", { body })).objects.voucher;
      await L.request("PUT", "/Voucher/" + v.id + "/bookAmount", { body: { amount: +tx.amount, date: day(tx.valueDate), checkAccountTransaction: { id: String(tx.id) } } });
      return v.id;
    }
  }
  // PayPal über Mollie (Druckshop): das Geld landet direkt auf PayPal (eigener Umsatz, wird dort der Rechnung zugeordnet), bei Mollie bleibt nur
  // die Mollie-Gebühr – ein Umsatz „payment“ mit negativem Betrag. Gehört die Zahlung (tr_… im Rechnungstext) zu genau einer Rechnung, wird die
  // Gebühr als Zahlungsgebühr dieser Rechnung gebucht (feste Regel, Simon 01.11.2026: „ohne Prüfung, wenn sie zu den Belegen passen“).
  async function paypalFees() {
    let n = 0, idx = null; const prop = P(); if (!prop) return 0;
    for (const tx of L.all("CheckAccountTransaction").filter(x => x.mollieType === "payment" && String(x.status) === "100" && +x.amount < 0 && +x.amount > -5 && !x.transitWith)) {
      if (!idx) idx = pidIndex();
      const hits = pidInvoices(tx, ["200", "750", "1000"], idx); if (hits.length !== 1) continue;   // keine bzw. mehrere Rechnungen (Warenkorb) → bleibt offen
      const i = hits[0], fee = r2(-(+tx.amount));
      try { if (await prop.add({ autoAccept: true, kind: "mollie-txfee", key: "mtxfee:" + tx.id + ":" + i.id, txId: String(tx.id), invoiceId: String(i.id), amount: -fee, date: day(tx.valueDate), title: "Mollie-Gebühr " + eu(fee) + " (PayPal-Zahlung) als Zahlungsgebühr zu Rechnung " + (i.invoiceNumber || i.id), detail: (tx.payeePayerName || "") + " · " + String(tx.mollieDesc || tx.paymtPurpose || "").slice(0, 120), source: "Mollie-Abruf", payload: { txId: String(tx.id), invoiceId: String(i.id) } })) n++; }
      catch (e) { console.error("Mollie-Gebühr (PayPal):", e.message); }
    }
    return n;
  }
  async function bookTxFee(pl) {
    const tx = L.get("CheckAccountTransaction", pl.txId), i = L.get("Invoice", pl.invoiceId);
    if (!tx || String(tx.status) !== "100" || !(+tx.amount < 0)) throw new Error("Der Mollie-Umsatz ist nicht mehr offen");
    if (!i || i.cancelled) throw new Error("Rechnung nicht gefunden oder storniert");
    const at = L.all("AccountingType").find(x => /geldverkehr|bankspesen|nebenkosten des geld/i.test(String(x.name || ""))) || feeCat(), fee = r2(-(+tx.amount)), d = day(tx.valueDate);
    const body = { voucher: { supplierName: "Mollie B.V.", description: "Mollie-Zahlungsgebühr (PayPal) zu Rechnung " + (i.invoiceNumber || "") + " – ohne Vorsteuer", voucherDate: d, creditDebit: "C", status: "100", voucherType: "VOU", taxType: "default", fromMollie: String(tx.id), origin: { id: String(i.id), objectName: "Invoice" } },
      voucherPosSave: [{ accountingType: at ? { id: String(at.id), objectName: "AccountingType" } : undefined, taxRate: "0", sumGross: String(fee), net: "false", comment: "Nebenkosten des Geldverkehrs (Mollie, PayPal-Zahlung)" }] };
    const v = (await L.request("POST", "/Voucher/Factory/saveVoucher", { body })).objects.voucher;
    await L.request("PUT", "/Voucher/" + v.id + "/bookAmount", { body: { amount: fee, date: d, checkAccountTransaction: { id: String(tx.id) } } });
    return v.id;
  }
  // offene Mollie-Zahlungen nachträglich zuordnen (z. B. Rechnung erst später erstellt)
  async function rematch() { let n = 0; for (const tx of L.all("CheckAccountTransaction").filter(x => x.mollieType === "payment" && String(x.status) === "100")) if (await autoMatch(tx)) n++; return n; }
  // Auszahlung ↔ Bankumsatz: gleicher Betrag, Bank-Datum 0–7 Tage nach der Auszahlung, nicht schon vergeben (auch nicht in einem offenen Vorschlag)
  async function linkPayout(molTx, amount, d, busy) {
    const prop = P(); if (!prop) return false;
    if (!busy) busy = await prop.busyTx("mollie-payout");
    if (busy.has(String(molTx.id))) return false;
    const cands = L.all("CheckAccountTransaction").filter(x => !x.mollieId && !x.transitWith && String(x.status) === "100" && !busy.has(String(x.id)) && Math.abs((+x.amount || 0) - amount) < 0.005 && x.checkAccount && String(x.checkAccount.id) !== String(molTx.checkAccount.id))
      .map(x => ({ x, dd: (Date.parse(day(x.valueDate)) - Date.parse(d)) / 864e5 })).filter(c => c.dd >= -1 && c.dd <= 7)
      .sort((a, b) => (/mollie/i.test(b.x.payeePayerName + " " + b.x.paymtPurpose) - /mollie/i.test(a.x.payeePayerName + " " + a.x.paymtPurpose)) || Math.abs(a.dd) - Math.abs(b.dd));
    const c = cands[0]; if (!c) return false;
    // eindeutig: genau ein passender Bankumsatz und kein anderer offener Mollie-Auszahlungsbetrag gleicher Höhe im Zeitfenster
    const twins = L.all("CheckAccountTransaction").filter(x => x !== molTx && x.mollieId && /outgoing-transfer/.test(x.mollieType || "") && !x.transitWith && String(x.status) === "100" && Math.abs(-(+x.amount || 0) - amount) < 0.005 && Math.abs((Date.parse(day(x.valueDate)) - Date.parse(d)) / 864e5) <= 8);
    const unique = cands.length === 1 && !twins.length;
    const acc = L.get("CheckAccount", c.x.checkAccount.id), macc = L.get("CheckAccount", molTx.checkAccount.id);
    const ok = await prop.add({ autoAccept: unique, kind: "mollie-payout", key: "mpay:" + molTx.id + ":" + c.x.id, txIds: [String(molTx.id), String(c.x.id)], txId: String(c.x.id), amount: r2(amount), date: day(c.x.valueDate), title: "Mollie-Auszahlung ↔ Bankumsatz als Geldtransit verknüpfen", detail: ((macc && macc.name) || "Mollie") + " " + d + " → " + ((acc && acc.name) || "Bank") + " " + day(c.x.valueDate) + " · " + (c.x.payeePayerName || "") + " " + String(c.x.paymtPurpose || "").slice(0, 80), source: "Mollie-Abruf", payload: { molTxId: String(molTx.id), bankTxId: String(c.x.id) } });
    busy.add(String(molTx.id)); busy.add(String(c.x.id));
    return ok;
  }
  async function bookPayout(pl) {
    const molTx = L.get("CheckAccountTransaction", pl.molTxId), x = L.get("CheckAccountTransaction", pl.bankTxId);
    if (!molTx || !x || String(molTx.status) !== "100" || String(x.status) !== "100" || molTx.transitWith || x.transitWith) throw new Error("Einer der Umsätze ist nicht mehr offen");
    x.status = "400"; x.transitWith = String(molTx.id); x.paymtPurpose = (x.paymtPurpose || "") + " · Geldtransit Mollie"; await L.save("CheckAccountTransaction", x);
    molTx.status = "400"; molTx.transitWith = String(x.id); await L.save("CheckAccountTransaction", molTx);
    return true;
  }
  // Vorschlag bestätigen → genau die Buchung, die früher automatisch lief
  async function accept(kind, pl) {
    if (kind === "mollie-match") return bookMatch(pl);
    if (kind === "mollie-fee") return bookFees(pl);
    if (kind === "mollie-payout") return bookPayout(pl);
    if (kind === "mollie-income") return incomeVoucher(pl);
    if (kind === "mollie-credit") return creditVoucher(pl);
    if (kind === "mollie-txfee") return bookTxFee(pl);
    throw new Error("unbekannter Mollie-Vorschlag");
  }
  async function syncOrg(tk, since, opt) {
    const org = await api(tk.token, "/organizations/me").catch(() => ({ name: tk.key }));
    const profiles = {}; (await pages(tk.token, "/profiles?limit=250").catch(() => [])).forEach(p => { profiles[p.id] = p.name; });
    let balances;
    try { balances = await pages(tk.token, "/balances?limit=250"); }
    catch (e) { if (e.status === 403) throw new Error("Dieser Schlüssel ist auf ein Profil beschränkt – für Saldo und Auszahlungen braucht es einen Schlüssel für die ganze Organisation"); throw e; }
    const res = { org: org.name || tk.key, accounts: [], added: 0, fees: 0, payouts: 0, linked: 0 };
    for (const b of balances.filter(b => (b.currency || "EUR") === "EUR")) {
      let acc = L.all("CheckAccount").find(a => a.mollieBalance === b.id);
      const label = /^MOLLIE_ORG_TOKEN_\w+$/.test(tk.key) ? tk.key.replace(/^MOLLIE_ORG_TOKEN_/, "").toLowerCase().replace(/(^|_)(\w)/g, (m, a, c) => (a ? " " : "") + c.toUpperCase()) : (org.name || "Konto");
      if (!acc) acc = (await L.request("POST", "/CheckAccount", { body: { mollieSince: new Date().toISOString().slice(0, 10), name: "Mollie – " + label, type: "online", importType: "MOLLIE", currency: "EUR", status: "100", defaultAccount: "0", mollieBalance: b.id } })).objects;
      // Startzeitpunkt bewusst vorverlegt (opt.resetSince): Konto ab dann führen; der eben angelegte, noch unverknüpfte Anfangsbestand wird neu berechnet
      if (opt && opt.resetSince && (!acc.mollieSince || opt.resetSince < acc.mollieSince)) {
        acc.mollieSince = opt.resetSince;
        for (const o of L.all("CheckAccountTransaction").filter(x => x.checkAccount && String(x.checkAccount.id) === String(acc.id) && x.mollieType === "opening" && !L.all("CheckAccountTransactionLog").some(l => l.checkAccountTransaction && String(l.checkAccountTransaction.id) === String(x.id)))) await L.del("CheckAccountTransaction", o.id);
        await L.save("CheckAccount", acc);
      }
      // Kontoname nach den Shops (Profilen), deren Zahlungen auf diesem Saldo landen
      if (!acc.mollieNamed) { try { const sample = await api(tk.token, "/balances/" + b.id + "/transactions?limit=50"); const names = new Set();
        for (const t of ((sample._embedded && sample._embedded[Object.keys(sample._embedded)[0]]) || []).slice(0, 25)) { const pid = ctxId(t.context, /tr_\w+/); if (!pid) continue; const py = await api(tk.token, "/payments/" + pid).catch(() => null); if (py && profiles[py.profileId]) names.add(profiles[py.profileId]); if (names.size >= 3) break; }
        if (names.size) { acc.name = "Mollie – " + Array.from(names).join(" / "); acc.mollieNamed = true; await L.save("CheckAccount", acc); } } catch (e) {} }
      const have = new Set(L.all("CheckAccountTransaction").filter(x => x.mollieId).map(x => x.mollieId));
      // Buchhaltung je Mollie-Konto erst ab dem Umstieg: Älteres ist über sevDesk bereits verbucht (sonst doppelte Einnahmen)
      const accSince = acc.mollieSince && acc.mollieSince > since ? acc.mollieSince : since;
      const txs = (await pages(tk.token, "/balances/" + b.id + "/transactions?limit=250", accSince)).reverse().filter(t => day(t.createdAt) >= accSince);
      for (const t of txs) {
        if (have.has(t.id)) continue;
        const d = day(t.createdAt), type = String(t.type || ""), res0 = amt(t.resultAmount), init = t.initialAmount ? amt(t.initialAmount) : res0, ded = t.deductions ? amt(t.deductions) : r2(res0 - init);
        const pid = ctxId(t.context, /tr_\w+/);
        let pay = null; if (pid && (type === "payment" || type === "refund" || type === "chargeback")) pay = await api(tk.token, "/payments/" + pid).catch(() => null);
        const name = pay ? (pay.details && (pay.details.consumerName || pay.details.cardHolder)) || "" : "";
        const meta = pay && pay.metadata ? JSON.stringify(pay.metadata).slice(0, 200) : "";
        const prof = pay && profiles[pay.profileId] ? profiles[pay.profileId] + ": " : "";
        if (type === "payment") {
          // netto wie ausbezahlt; Gebühr am Umsatz gemerkt → bei der Zuordnung zur Rechnung als Zahlungsgebühr an die Rechnung gehängt
          const tx = await newTx(acc.id, { valueDate: iso(d), entryDate: iso(d), amount: s2(res0), payeePayerName: name, paymtPurpose: (prof + (pay ? pay.description || "" : "Zahlung") + (meta ? " · " + meta : "") + " · " + pid + (Math.abs(ded) > 0.004 ? " · brutto " + s2(init) + ", Gebühr " + s2(Math.abs(ded)) : "")).trim(), mollieId: t.id, mollieType: type, molliePayment: pid, mollieGross: s2(init), mollieFeeAmt: s2(Math.abs(ded)), mollieMeta: pay && pay.metadata ? pay.metadata : null, mollieDesc: pay ? pay.description || "" : "", mollieProfile: pay && profiles[pay.profileId] ? profiles[pay.profileId] : "" });
          res.added++; if (Math.abs(ded) > 0.004) res.fees++;
          if (await autoMatch(tx)) res.proposed = (res.proposed || 0) + 1;   // nur Vorschlag, gebucht wird nach Bestätigung
        } else if (type === "outgoing-transfer" || type === "outgoing-transfer-reversal") {
          const tx = await newTx(acc.id, { valueDate: iso(d), entryDate: iso(d), amount: s2(res0), payeePayerName: "Auszahlung Bank", paymtPurpose: "Mollie-Auszahlung (Geldtransit) " + ctxId(t.context, /stl_\w+/), mollieId: t.id, mollieType: type });
          res.payouts++; if (res0 < 0 && await linkPayout(tx, -res0, d)) res.linked++;   // linked = Vorschläge
        } else {
          const label = { refund: "Rückerstattung", chargeback: "Rückbuchung (Chargeback)", "application-fee": "Provision (Mollie Connect)", "split-payment": "Anteil Split-Zahlung", "invoice-compensation": "Mollie-Rechnung verrechnet", "balance-correction": "Korrektur", "failed-payment-fee": "Gebühr fehlgeschlagene Zahlung" }[type] || type;
          // Connect-Provision: Texte aus dem Mollie-Kontext merken (z. B. zahlende Organisation bzw. Beschreibung der Provision) – Grundlage der Plattform-Erkennung (A7)
          const ctxTxt = type === "application-fee" ? ctxStrings(t.context).concat(typeof t.description === "string" ? [t.description] : []).join(" · ").slice(0, 300) : "";
          // Erstattung/Rückbuchung: ursprüngliche Zahlung (tr_…) am Umsatz, damit Gutschrift-Vorschlag und Zuordnung sie finden (B1)
          await newTx(acc.id, { valueDate: iso(d), entryDate: iso(d), amount: s2(res0), payeePayerName: type === "application-fee" || type === "invoice-compensation" ? "Mollie B.V." : name, paymtPurpose: (label + " " + (prof + (pay ? pay.description || "" : "")) + " " + (pid || "")).trim(), mollieId: t.id, mollieType: type, mollieFee: /fee|compensation/.test(type) && type !== "application-fee", mollieDesc: pay && (type === "refund" || type === "chargeback") ? pay.description || "" : undefined, mollieProfile: pay && profiles[pay.profileId] ? profiles[pay.profileId] : (type === "application-fee" ? "kochdu" : ""),
            molliePayment: pid && (type === "refund" || type === "chargeback") ? pid : undefined, mollieGross: type === "refund" || type === "chargeback" ? s2(init) : undefined, mollieFeeAmt: (type === "refund" || type === "chargeback") && Math.abs(ded) > 0.004 ? s2(Math.abs(ded)) : undefined, mollieCtx: ctxTxt || undefined });
          res.added++;
        }
        have.add(t.id);
      }
      // Anfangsbestand: was beim Umstieg schon bei Mollie lag (einmalig, ohne Buchungswirkung – bereits über sevDesk erfasst)
      const apiBal = r2(amt(b.availableAmount) + amt(b.pendingAmount));
      if (!L.all("CheckAccountTransaction").some(x => x.checkAccount && String(x.checkAccount.id) === String(acc.id) && x.mollieType === "opening")) {
        const booked = r2(L.all("CheckAccountTransaction").filter(x => x.checkAccount && String(x.checkAccount.id) === String(acc.id)).reduce((a, x) => a + (+x.amount || 0), 0));
        const open = r2(apiBal - booked);
        if (Math.abs(open) > 0.004) await newTx(acc.id, { valueDate: iso(acc.mollieSince || day(new Date().toISOString())), entryDate: iso(acc.mollieSince || day(new Date().toISOString())), amount: s2(open), payeePayerName: "Mollie", paymtPurpose: "Anfangsbestand beim Umstieg (bereits über sevDesk verbucht)", mollieId: "opening:" + b.id, mollieType: "opening", status: "400", transitWith: "opening" });
      }
      acc.mollieApiBalance = apiBal; acc.mollieApiPending = r2(amt(b.pendingAmount)); acc.mollieApiAt = new Date().toISOString(); await L.save("CheckAccount", acc);
      res.accounts.push({ id: String(acc.id), name: acc.name, balance: acc.mollieApiBalance });
    }
    return res;
  }
  // Bestand (B1): Erstattungs-/Rückbuchungsumsätze von vor dieser Version tragen die ursprüngliche Zahlung (tr_…) nur im Verwendungszweck –
  // einmalig nachtragen, damit Gutschrift-Vorschlag und Zuordnung sie finden. Idempotent: nur Umsätze ohne molliePayment, nichts sonst geändert.
  async function backfillRefunds() {
    let n = 0;
    for (const t of L.all("CheckAccountTransaction").filter(x => /^(refund|chargeback)$/.test(String(x.mollieType || "")) && !x.molliePayment)) {
      const ids = String(t.paymtPurpose || "").match(/(?:^|[^A-Za-z0-9_])(tr_[A-Za-z0-9]{4,40})(?![A-Za-z0-9_])/g); if (!ids) continue;
      const pid = ids[ids.length - 1].replace(/^[^t]*/, ""); t.molliePayment = pid; await L.save("CheckAccountTransaction", t); n++;
    }
    if (n) console.log("Mollie: Zahlungsnummer an " + n + " Erstattungs-/Rückbuchungsumsätzen nachgetragen");
    return n;
  }
  // Auszahlungen, die vor dem Bankimport kamen, später nachverknüpfen
  async function relink() { let n = 0; const prop = P(); if (!prop) return 0; const busy = await prop.busyTx("mollie-payout"); for (const tx of L.all("CheckAccountTransaction").filter(x => x.mollieId && /outgoing-transfer$/.test(x.mollieType || "") && !x.transitWith && +x.amount < 0)) if (await linkPayout(tx, -(+tx.amount), day(tx.valueDate), busy)) n++; return n; }
  async function sync(opt) {
    if (STATE.running) return STATE.last; const tks = tokens(); if (!tks.length) throw new Error("Kein Mollie-Zugang hinterlegt (MOLLIE_ORG_TOKEN)");
    STATE.running = true; STATE.error = "";
    try {
      await L.load();
      await backfillRefunds().catch(e => console.error("Mollie-Nachtrag Erstattungen:", e.message));
      const since = (opt && (opt.resetSince || opt.since)) || new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
      const out = []; for (const tk of tks) out.push(await syncOrg(tk, since, opt).catch(e => ({ org: tk.key, error: e.message })));
      const passthrough = await autoPassthrough();   // vor Zuordnung/Vorschlägen: Fremdgeld ist nie eigener Umsatz
      const relinked = await relink(), feesLinked = await linkFees(), rematched = await rematch(), vouchers = await autoVouchers();
      const txFees = await paypalFees().catch(e => { console.error("Mollie-Gebühren (PayPal):", e.message); return 0; });
      STATE.last = { at: new Date().toISOString(), orgs: out, passthrough, relinked, feesLinked, rematched, vouchers, txFees }; STATE.at = STATE.last.at; return STATE.last;
    } catch (e) { STATE.error = e.message; throw e; } finally { STATE.running = false; }
  }
  // Abgleich je Mollie-Konto: eingenommen (brutto), Gebühren, netto, ausbezahlt (mit/ohne Bankumsatz), noch bei Mollie, Kontrolle gegen Mollie-Saldo
  function summary(from, to) {
    const out = [];
    for (const acc of L.all("CheckAccount").filter(a => a.mollieBalance)) {
      const txs = L.all("CheckAccountTransaction").filter(t => t.checkAccount && String(t.checkAccount.id) === String(acc.id));
      const inP = t => (!from || day(t.valueDate) >= from) && (!to || day(t.valueDate) <= to);
      const pays = txs.filter(t => t.mollieType === "payment" && inP(t)), refunds = txs.filter(t => /refund|chargeback/.test(t.mollieType || "") && inP(t)), prov = txs.filter(t => t.mollieType === "application-fee" && inP(t));
      const otherFees = txs.filter(t => t.mollieFee && inP(t)), payouts = txs.filter(t => /outgoing-transfer/.test(t.mollieType || "") && inP(t));
      const sum = (a, f) => r2(a.reduce((x, t) => x + f(t), 0));
      const gross = sum(pays, t => +t.mollieGross || +t.amount), fees = r2(sum(pays, t => +t.mollieFeeAmt || 0) + Math.abs(sum(otherFees, t => +t.amount)));
      const paid = sum(payouts, t => -(+t.amount)), linked = payouts.filter(t => t.transitWith), notLinked = payouts.filter(t => !t.transitWith && +t.amount < 0);
      const bookBal = r2(txs.reduce((x, t) => x + (+t.amount || 0), 0));
      out.push({ id: String(acc.id), name: acc.name, gross, fees, refunds: Math.abs(sum(refunds, t => +t.amount)), provisions: sum(prov, t => +t.amount), net: r2(gross - fees),
        payouts: paid, payoutsLinked: sum(linked, t => -(+t.amount)), payoutsMissing: notLinked.map(t => ({ id: String(t.id), date: day(t.valueDate), amount: -(+t.amount) })),
        stillAtMollie: bookBal, mollieBalance: acc.mollieApiBalance != null ? acc.mollieApiBalance : null, pending: acc.mollieApiPending || 0, balanceAt: acc.mollieApiAt || null,
        diff: acc.mollieApiBalance != null ? r2(bookBal - acc.mollieApiBalance) : null,
        unmatched: pays.filter(t => String(t.status) === "100").map(t => ({ id: String(t.id), date: day(t.valueDate), name: t.payeePayerName, purpose: String(t.mollieDesc || t.paymtPurpose || "").slice(0, 80), gross: +t.mollieGross || +t.amount, fee: +t.mollieFeeAmt || 0 })),
        // Fremdgeld (z. B. Bestellungen eines Lokals vor Mollie Connect): nicht Umsatz, sondern an den Betrieb weiterzuleiten
        unmatchedGroups: Object.values(pays.filter(t => String(t.status) === "100").reduce((o, t) => { const k = partyOf(t); if (!k) return o; const x = o[k] = o[k] || { party: k, count: 0, sum: 0 }; x.count++; x.sum = r2(x.sum + (+t.amount || 0)); return o; }, {})).filter(g => g.count >= 2),
        passthrough: Object.values(txs.filter(t => t.passthroughFor).reduce((o, t) => { const k = t.passthroughFor; const x = o[k] = o[k] || { party: k, count: 0, net: 0, gross: 0, from: day(t.valueDate), to: day(t.valueDate) }; x.count++; x.net = r2(x.net + (+t.amount || 0)); x.gross = r2(x.gross + (+t.mollieGross || +t.amount || 0)); if (day(t.valueDate) < x.from) x.from = day(t.valueDate); if (day(t.valueDate) > x.to) x.to = day(t.valueDate);
          if (t.passthroughAuto) { x.late = x.late || { count: 0, net: 0, list: [] }; x.late.count++; x.late.net = r2(x.late.net + (+t.amount || 0)); x.late.list.push({ date: day(t.valueDate), amount: +t.amount || 0, desc: String(t.mollieDesc || t.paymtPurpose || "").slice(0, 60) }); }
          return o; }, {})),
        notices: prov.length ? onlineNotices() : [],
        countPayments: pays.length, countMatched: pays.filter(t => String(t.status) !== "100").length,
        byProfile: Object.values(pays.concat(prov).reduce((o, t) => { const fp = t.mollieType === "application-fee" ? feePlatform(t) : "", k = t.mollieType === "application-fee" ? (fp === "valuero" ? "VALUERO" : fp === "kochdu" ? (t.mollieProfile || "kochdu") : "Connect (Plattform unklar)") : (t.mollieProfile || "ohne Profil"); const x = o[k] = o[k] || { name: k, gross: 0, fees: 0, count: 0, unmatched: 0, provisions: 0 };
          if (t.mollieType === "application-fee") x.provisions = r2(x.provisions + (+t.amount || 0)); else { x.gross = r2(x.gross + (+t.mollieGross || +t.amount)); x.fees = r2(x.fees + (+t.mollieFeeAmt || 0)); x.count++; if (String(t.status) === "100") x.unmatched++; } return o; }, {})) });
    }
    return out;
  }
  function partyOf(t) { const m = String(t.mollieDesc || "").match(/^(.+?)\s+#\w+/); return m ? m[1].trim() : ""; }
  // auch Rückerstattungen/Rückbuchungen (ältere ohne mollieDesc: „Rückerstattung kochdu: La Taverna #85 tr_…“)
  function partyOfAny(t) { const p = partyOf(t); if (p) return p; if (!/refund|chargeback/.test(t.mollieType || "")) return "";
    const m = String(t.paymtPurpose || "").replace(/^(Rückerstattung|Rückbuchung \(Chargeback\))\s+/, "").replace(/^[^:#]{1,60}:\s+/, "").match(/^(.+?)\s+#\w+/); return m ? m[1].trim() : ""; }
  const PT_TYPES = t => t.mollieType === "payment" || /refund|chargeback/.test(t.mollieType || "");
  function markPassthrough(t, party, auto) { t.status = "400"; t.transitWith = "durchlaufend"; t.passthroughFor = party; if (auto) t.passthroughAuto = new Date().toISOString(); return L.save("CheckAccountTransaction", t); }
  // Fremdgeld automatisch: Wurden die Zahlungen eines Betriebs schon einmal (per Klick) als Fremdgeld markiert, gilt das auch für alles, was von ihm
  // später noch auf deinem Mollie-Konto landet – z. B. Zahlungen von vor Mollie Connect, die Mollie erst nachträglich gutschreibt, oder Erstattungen.
  // Seit Connect bekommt der Betrieb sein Geld direkt; auf deinem Konto landet von ihm nur noch die Provision (application-fee, wird nicht angefasst).
  async function autoPassthrough() {
    const key = (t, p) => String(t.checkAccount && t.checkAccount.id) + "|" + p, known = {}; let n = 0;
    L.all("CheckAccountTransaction").forEach(t => { if (t.passthroughFor) known[key(t, t.passthroughFor)] = 1; });
    for (const t of L.all("CheckAccountTransaction").filter(t => PT_TYPES(t) && String(t.status) === "100")) {
      const party = partyOfAny(t); if (!party || !known[key(t, party)]) continue;
      await markPassthrough(t, party, true); n++;
    }
    return n;
  }
  // Zahlungen einer Partei als Fremdgeld markieren (nur auf ausdrücklichen Klick): kein Umsatz, Umsatz gilt als erledigt
  async function passthrough(party, accId) {
    await L.load(); let n = 0, sum = 0;
    for (const t of L.all("CheckAccountTransaction").filter(t => PT_TYPES(t) && String(t.status) === "100" && partyOfAny(t) === party && (!accId || String(t.checkAccount && t.checkAccount.id) === String(accId)))) {
      await markPassthrough(t, party, false); n++; sum = r2(sum + (+t.amount || 0));
    }
    return { count: n, sum };
  }
  // Teilfehler sichtbar machen: STATE.error bleibt leer, wenn nur eine Organisation scheitert (abgelaufener Zugang)
  function status() { return { configured: tokens().length, keys: tokens().map(t => t.key), at: STATE.at, running: STATE.running, last: STATE.last, error: STATE.error,
    orgErrors: ((STATE.last && STATE.last.orgs) || []).filter(o => o && o.error).map(o => ({ org: o.org, error: o.error })) }; }
  // Verbindungstest je Zugang (nur lesen, eine Anfrage je Organisation): { key, ok, name | error, status }
  async function ping() {
    const out = [];
    for (const tk of tokens()) { try { const o = await api(tk.token, "/organizations/me", 12000); out.push({ key: tk.key, ok: true, name: o.name || "" }); }
      catch (e) { out.push({ key: tk.key, ok: false, status: e.status || 0, error: e.name === "AbortError" ? "keine Antwort (Zeitüberschreitung)" : e.message }); } }
    return out;
  }
  return { sync, status, ping, passthrough, autoPassthrough, relink, linkFees, rematch, autoMatch, matchOf, draftHit, invoiceHit, summary, autoVouchers, accept, onlineCheck, onlineNotices, backfillRefunds, feePlatform, paypalFees };
};
