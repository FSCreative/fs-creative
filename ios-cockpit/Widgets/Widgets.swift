import SwiftUI
import WidgetKit

struct Eintrag: TimelineEntry {
    enum Lage { case gut, abgemeldet, leer }
    let date: Date
    let stand: Stand?
    let lage: Lage
    let vom: Date?
    var alt: Bool { guard let vom else { return false }; return date.timeIntervalSince(vom) > 2 * 3600 }
}

struct Quelle: TimelineProvider {
    func placeholder(in: Context) -> Eintrag { Eintrag(date: .now, stand: .beispiel, lage: .gut, vom: nil) }
    func getSnapshot(in c: Context, completion: @escaping (Eintrag) -> Void) {
        if c.isPreview { return completion(placeholder(in: c)) }
        completion(Eintrag(date: .now, stand: Lader.gemerkt(), lage: Lader.gemerkt() == nil ? .leer : .gut, vom: Lader.gemerktAm))
    }
    func getTimeline(in: Context, completion: @escaping (Timeline<Eintrag>) -> Void) {
        Task {
            let st: Stand?, lage: Eintrag.Lage
            switch await Lader.holen() {
            case .da(let s): st = s; lage = .gut
            case .abgemeldet: st = nil; lage = .abgemeldet
            case .fehler: st = Lader.gemerkt(); lage = st == nil ? .leer : .gut
            }
            let jetzt = Date.now, vom = Lader.gemerktAm
            // Zwischenstände: vorbei gegangene Termine verschwinden und „Morgen“ wird „Heute“, auch ohne neue Daten
            var zeiten = [jetzt]
            if let st {
                let mitternacht = Calendar.current.startOfDay(for: jetzt.addingTimeInterval(86400))
                zeiten += (st.events.compactMap { Zeit.datum($0, ende: true)?.addingTimeInterval(901) } + [mitternacht]).filter { $0 > jetzt && $0 < jetzt.addingTimeInterval(86400) }.sorted().prefix(12)
            }
            completion(Timeline(entries: zeiten.map { Eintrag(date: $0, stand: st, lage: lage, vom: vom) }, policy: .after(jetzt.addingTimeInterval(lage == .leer ? 600 : 1200))))
        }
    }
}

// MARK: Bausteine

struct Hinweis: View {
    let e: Eintrag
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: e.lage == .abgemeldet ? "person.crop.circle.badge.questionmark" : "wifi.exclamationmark").font(.title2).foregroundStyle(Farbe.eis)
            Text(e.lage == .abgemeldet ? "Bitte im Cockpit anmelden" : "Noch keine Daten").font(.footnote.weight(.semibold)).multilineTextAlignment(.center)
        }.frame(maxWidth: .infinity, maxHeight: .infinity).foregroundStyle(Farbe.text)
    }
}

struct Zahl: View {
    let wert: Int, name: String, symbol: String, ziel: Ziel
    var body: some View {
        Link(destination: ziel.url) {
            VStack(alignment: .leading, spacing: 1) {
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(wert, format: .number).font(.system(size: 26, weight: .bold, design: .rounded)).foregroundStyle(wert > 0 ? Farbe.gelb : Farbe.leise).widgetAccentable()
                    Image(systemName: symbol).font(.caption.weight(.semibold)).foregroundStyle(Farbe.leise)
                }
                Text(name).font(.caption2.weight(.medium)).foregroundStyle(Farbe.leise).lineLimit(1).minimumScaleFactor(0.8)
            }.frame(maxWidth: .infinity, alignment: .leading)
        }.accessibilityLabel("\(wert) \(name)")
    }
}

struct Zahlen: View {
    let s: Stand
    var body: some View {
        HStack(spacing: 8) {
            Zahl(wert: s.mail.unread, name: s.mail.unread == 1 ? "neue Mail" : "neue Mails", symbol: "envelope.fill", ziel: .post)
            Zahl(wert: s.leads, name: s.leads == 1 ? "Anfrage" : "Anfragen", symbol: "bubble.left.fill", ziel: .kunden)
            Zahl(wert: s.print?.review ?? 0, name: "Druck prüfen", symbol: "printer.fill", ziel: .print)
        }
    }
}

struct TerminZeile: View {
    let t: Stand.Termin, jetzt: Date
    var body: some View {
        Link(destination: Ziel.kal.url) {
            HStack(spacing: 9) {
                RoundedRectangle(cornerRadius: 2).fill(t.date == Zeit.tag(jetzt) ? Farbe.eis : Farbe.leise.opacity(0.5)).frame(width: 3, height: 28)
                VStack(alignment: .leading, spacing: 0) {
                    Text(t.title).font(.footnote.weight(.semibold)).foregroundStyle(Farbe.text).lineLimit(1).privacySensitive()
                    Text(Zeit.wann(t, jetzt: jetzt)).font(.caption2).foregroundStyle(Farbe.leise).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
        }
    }
}

struct MailZeile: View {
    let m: Stand.Eintrag
    var body: some View {
        Link(destination: Ziel.post.url) {
            HStack(spacing: 9) {
                Circle().fill(Farbe.eis).frame(width: 7, height: 7)
                VStack(alignment: .leading, spacing: 0) {
                    Text(m.from).font(.footnote.weight(.semibold)).foregroundStyle(Farbe.text).lineLimit(1)
                    Text(m.subject).font(.caption2).foregroundStyle(Farbe.leise).lineLimit(1)
                }.privacySensitive()
                Spacer(minLength: 0)
            }
        }
    }
}

struct Kopf: View {
    let titel: String, e: Eintrag
    var body: some View {
        HStack(spacing: 6) {
            Text(titel).font(.subheadline.weight(.bold)).foregroundStyle(Farbe.text)
            Spacer(minLength: 4)
            if e.alt, let v = e.vom { Text("Stand \(Zeit.format("H:mm").string(from: v))").font(.caption2).foregroundStyle(Farbe.gelb) }
            else if let w = e.stand?.weather { Text("\(w.temp)° · \(w.text)").font(.caption2.weight(.medium)).foregroundStyle(Farbe.leise).lineLimit(1) }
        }
    }
}

struct Ueber: View { let t: String; var body: some View { Text(t).font(.caption.weight(.bold)).foregroundStyle(Farbe.leise) } }

// MARK: Heute

struct HeuteAnsicht: View {
    let e: Eintrag
    @Environment(\.widgetFamily) var groesse
    var body: some View {
        if let s = e.stand {
            let t = Zeit.offen(s, jetzt: e.date)
            switch groesse {
            case .accessoryCircular:
                ZStack { AccessoryWidgetBackground(); VStack(spacing: 0) { Image(systemName: "envelope.fill").font(.caption2); Text(s.mail.unread, format: .number).font(.title3.weight(.bold)) } }.widgetURL(Ziel.post.url)
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    if let n = t.first { Text(Zeit.wann(n, jetzt: e.date)).font(.headline).widgetAccentable(); Text(n.title).lineLimit(1).privacySensitive() } else { Text("Keine Termine").font(.headline) }
                    Text("\(s.mail.unread) \(s.mail.unread == 1 ? "Mail" : "Mails") · \(s.leads) \(s.leads == 1 ? "Anfrage" : "Anfragen")").font(.caption).foregroundStyle(.secondary)
                }.frame(maxWidth: .infinity, alignment: .leading).widgetURL(Ziel.heute.url)
            case .systemSmall:
                VStack(alignment: .leading, spacing: 5) {
                    kurz(s.mail.unread, s.mail.unread == 1 ? "neue Mail" : "neue Mails"); kurz(s.leads, s.leads == 1 ? "Anfrage" : "Anfragen"); kurz(s.print?.review ?? 0, "Druck prüfen")
                    Spacer(minLength: 0)
                    if let n = t.first { Text(n.title).font(.caption.weight(.semibold)).lineLimit(1).privacySensitive(); Text(Zeit.wann(n, jetzt: e.date)).font(.caption2).foregroundStyle(Farbe.leise) } else { Text("Keine Termine").font(.caption).foregroundStyle(Farbe.leise) }
                }.frame(maxWidth: .infinity, alignment: .leading).foregroundStyle(Farbe.text).widgetURL(Ziel.heute.url)
            case .systemMedium:
                VStack(alignment: .leading, spacing: 8) {
                    Zahlen(s: s)
                    Spacer(minLength: 0)
                    if t.isEmpty { Text("Keine Termine").font(.footnote).foregroundStyle(Farbe.leise) }
                    ForEach(t.prefix(2), id: \.self) { TerminZeile(t: $0, jetzt: e.date) }
                }
            default: gross(s, t)
            }
        } else { Hinweis(e: e).widgetURL(Ziel.heute.url) }
    }
    func kurz(_ n: Int, _ name: String) -> some View {
        HStack(spacing: 7) {
            Text(n, format: .number).font(.system(size: 20, weight: .bold, design: .rounded)).foregroundStyle(n > 0 ? Farbe.gelb : Farbe.leise).frame(minWidth: 24, alignment: .leading).widgetAccentable()
            Text(name).font(.caption.weight(.medium)).lineLimit(1).minimumScaleFactor(0.8)
        }.accessibilityElement(children: .combine)
    }
    @ViewBuilder func gross(_ s: Stand, _ t: [Stand.Termin]) -> some View {
        let breit = groesse == .systemExtraLarge, hoch = groesse == .systemExtraLargePortrait
        VStack(alignment: .leading, spacing: 12) {
            Kopf(titel: Zeit.format("EEEE, d. MMMM").string(from: e.date), e: e)
            Zahlen(s: s)
            if breit { HStack(alignment: .top, spacing: 24) { termine(t, 5); mails(s, 5) } }
            else { termine(t, hoch ? 5 : 3); mails(s, hoch ? 5 : 2) }
            Spacer(minLength: 0)
            if hoch { Knoepfe() }
        }
    }
    func termine(_ t: [Stand.Termin], _ n: Int) -> some View {
        VStack(alignment: .leading, spacing: 7) { Ueber(t: "Termine"); if t.isEmpty { Text("Nichts eingetragen").font(.footnote).foregroundStyle(Farbe.leise) }; ForEach(t.prefix(n), id: \.self) { TerminZeile(t: $0, jetzt: e.date) } }.frame(maxWidth: .infinity, alignment: .leading)
    }
    func mails(_ s: Stand, _ n: Int) -> some View {
        VStack(alignment: .leading, spacing: 7) { Ueber(t: "Ungelesen"); if s.mail.latest.isEmpty { Text("Alles gelesen").font(.footnote).foregroundStyle(Farbe.leise) }; ForEach(s.mail.latest.prefix(n), id: \.self) { MailZeile(m: $0) } }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Druckshop

struct DruckAnsicht: View {
    let e: Eintrag
    @Environment(\.widgetFamily) var groesse
    var body: some View {
        if let s = e.stand, let d = s.print {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 5) { Image(systemName: "printer.fill").font(.caption).foregroundStyle(Farbe.eis); Text("Druckshop").font(.caption.weight(.bold)).foregroundStyle(Farbe.leise); Spacer(minLength: 0) }
                Text(d.net, format: .currency(code: "EUR").precision(.fractionLength(0)).locale(Locale(identifier: "de_DE"))).font(.system(size: groesse == .systemSmall ? 27 : 32, weight: .bold, design: .rounded)).foregroundStyle(Farbe.text).lineLimit(1).minimumScaleFactor(0.6).privacySensitive().widgetAccentable()
                Text("netto im \(Zeit.format("LLLL").string(from: e.date))" + (groesse == .systemSmall ? "" : " · \(d.month) \(d.month == 1 ? "Auftrag" : "Aufträge")")).font(.caption2).foregroundStyle(Farbe.leise).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                if groesse == .systemSmall {
                    Text(d.review > 0 ? "\(d.review) zur Prüfung" : "Nichts zu prüfen").font(.footnote.weight(.semibold)).foregroundStyle(d.review > 0 ? Farbe.gelb : Farbe.gruen)
                    Text("\(d.active) in Arbeit").font(.caption2).foregroundStyle(Farbe.leise)
                } else {
                    HStack(spacing: 8) { Zahl(wert: d.review, name: "zur Prüfung", symbol: "checkmark.seal.fill", ziel: .print); Zahl(wert: d.active, name: "in Arbeit", symbol: "shippingbox.fill", ziel: .print); Zahl(wert: d.today, name: "heute neu", symbol: "cart.fill", ziel: .print) }
                }
            }.widgetURL(Ziel.print.url)
        } else { Hinweis(e: e).widgetURL(Ziel.print.url) }
    }
}

// MARK: Schnellknöpfe

struct Knoepfe: View {
    static let alle: [(Ziel, String, String, Color)] = [(.mail, "Neue Mail", "square.and.pencil", Farbe.eis), (.termin, "Termin", "calendar.badge.plus", Farbe.gruen), (.rechnung, "Rechnung", "doc.text.fill", Farbe.gelb), (.beleg, "Beleg", "camera.fill", Farbe.eis)]
    var hoch = false
    var body: some View {
        HStack(spacing: 8) {
            ForEach(Self.alle, id: \.0) { z, name, symbol, farbe in
                Link(destination: z.url) {
                    VStack(spacing: 7) { Image(systemName: symbol).font(.title3.weight(.semibold)).foregroundStyle(farbe).frame(height: 24); Text(name).font(.caption2.weight(.semibold)).foregroundStyle(Farbe.text).lineLimit(1).minimumScaleFactor(0.75) }
                        .frame(maxWidth: .infinity, maxHeight: hoch ? .infinity : 64).padding(.horizontal, 2).background(Farbe.karte, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
        }
    }
}

// MARK: Widgets

struct HeuteWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "heute", provider: Quelle()) { e in HeuteAnsicht(e: e).containerBackground(Farbe.grund, for: .widget) }
            .configurationDisplayName("Heute").description("Mails, Anfragen, Druck und die nächsten Termine.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge, .systemExtraLargePortrait, .accessoryCircular, .accessoryRectangular])
    }
}
struct DruckWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "druck", provider: Quelle()) { e in DruckAnsicht(e: e).containerBackground(Farbe.grund, for: .widget) }
            .configurationDisplayName("Druckshop").description("Umsatz im Monat, Aufträge zur Prüfung und in Arbeit.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}
struct KnopfQuelle: TimelineProvider {
    struct E: TimelineEntry { let date: Date }
    func placeholder(in: Context) -> E { E(date: .now) }
    func getSnapshot(in: Context, completion: @escaping (E) -> Void) { completion(E(date: .now)) }
    func getTimeline(in: Context, completion: @escaping (Timeline<E>) -> Void) { completion(Timeline(entries: [E(date: .now)], policy: .never)) }
}
struct KnopfWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "knoepfe", provider: KnopfQuelle()) { _ in Knoepfe(hoch: true).containerBackground(Farbe.grund, for: .widget) }
            .configurationDisplayName("Schnellknöpfe").description("Neue Mail, Termin, Rechnung und Beleg.")
            .supportedFamilies([.systemMedium])
    }
}
@main struct CockpitWidgets: WidgetBundle { var body: some Widget { HeuteWidget(); DruckWidget(); KnopfWidget() } }
