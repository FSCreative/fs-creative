import Foundation
import Security
import SwiftUI

// Gemeinsam für App und Widgets: Kurzstand vom Server, Anmeldung (nur Schlüsselbund dieses Geräts) und Farben.
enum Kern {
    static let gruppe = "group.at.fscreative.cockpit"
    #if DEBUG
    // Nur Test im Simulator: xcrun simctl spawn <id> … / Startargument -basis http://localhost:4877
    static var basis: URL {
        if let s = UserDefaults(suiteName: gruppe)?.string(forKey: "basis"), let u = URL(string: s) { return u }
        return URL(string: "https://www.fs-creative.at")!
    }
    #else
    static let basis = URL(string: "https://www.fs-creative.at")!
    #endif
    static var ablage: UserDefaults? { UserDefaults(suiteName: gruppe) }
}

struct Stand: Codable {
    struct Mail: Codable { var ok: Bool; var unread: Int; var latest: [Eintrag] }
    struct Eintrag: Codable, Hashable { var from: String; var subject: String; var at: String }
    struct Termin: Codable, Hashable { var title: String; var date: String; var time: String; var end: String; var place: String }
    struct Druck: Codable { var review: Int; var active: Int; var today: Int; var month: Int; var net: Double }
    struct Wetter: Codable { var temp: Int; var text: String; var min: Int; var max: Int }
    var ok: Bool
    var at: String
    var today: String
    var mail: Mail
    var leads: Int
    var events: [Termin]
    var print: Druck?
    var weather: Wetter?

    static let beispiel = Stand(ok: true, at: "", today: Zeit.tag(.now),
        mail: .init(ok: true, unread: 3, latest: [.init(from: "Anna Muster", subject: "Frage zur Website", at: ""), .init(from: "Bernd Beispiel", subject: "Speisekarte, neue Preise", at: ""), .init(from: "Clara Probe", subject: "Freigabe Logo", at: "")]),
        leads: 1,
        events: [.init(title: "Besprechung Muster", date: Zeit.tag(.now), time: "23:00", end: "23:30", place: "Büro"), .init(title: "Fotobox abholen", date: Zeit.tag(.now.addingTimeInterval(86400)), time: "09:00", end: "", place: ""), .init(title: "Druckdaten Probe", date: Zeit.tag(.now.addingTimeInterval(2 * 86400)), time: "", end: "", place: "")],
        print: .init(review: 1, active: 4, today: 2, month: 18, net: 2480), weather: .init(temp: 2, text: "Schneefall", min: -3, max: 3))
}

enum Zeit {
    static let wien = TimeZone(identifier: "Europe/Vienna")!
    static func format(_ f: String) -> DateFormatter { let d = DateFormatter(); d.locale = Locale(identifier: "de_AT"); d.timeZone = wien; d.dateFormat = f; return d }
    static func tag(_ d: Date) -> String { format("yyyy-MM-dd").string(from: d) }
    static func datum(_ t: Stand.Termin, ende: Bool = false) -> Date? {
        let u = ende ? (t.end.isEmpty ? t.time : t.end) : t.time
        return u.isEmpty ? nil : format("yyyy-MM-dd H:mm").date(from: t.date + " " + u)
    }
    // „Heute 14:00“, „Morgen“, „Sa., 26.12.“
    static func wann(_ t: Stand.Termin, jetzt: Date) -> String {
        let h = tag(jetzt), m = tag(Calendar.current.date(byAdding: .day, value: 1, to: jetzt) ?? jetzt)
        let vor: String
        if t.date == h { vor = "Heute" } else if t.date == m { vor = "Morgen" } else if let d = format("yyyy-MM-dd").date(from: t.date) { vor = format("EEE, d.M.").string(from: d) } else { vor = t.date }
        return t.time.isEmpty ? vor : vor + " " + t.time
    }
    // kommende Termine: vorbei ist ein Termin 15 Minuten nach seinem Ende bzw. Beginn
    static func offen(_ s: Stand, jetzt: Date) -> [Stand.Termin] {
        let h = tag(jetzt)
        return s.events.filter { t in
            if t.date < h { return false }
            guard let e = datum(t, ende: true) else { return true }
            return e.addingTimeInterval(900) > jetzt
        }
    }
}

// Anmeldung: das normale Cockpit-Cookie, nur im Schlüsselbund dieses Geräts (nicht in iCloud, nicht im Backup eines anderen Geräts)
enum Schluessel {
    private static var frage: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "cockpit", kSecAttrAccount as String: "sitzung", kSecAttrAccessGroup as String: Kern.gruppe]
    }
    static func lesen() -> String? {
        var q = frage; q[kSecReturnData as String] = true
        var r: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    @discardableResult static func merken(_ wert: String?) -> Bool {
        guard let wert, !wert.isEmpty else { return SecItemDelete(frage as CFDictionary) == errSecSuccess }
        let neu: [String: Any] = [kSecValueData as String: Data(wert.utf8), kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        let s = SecItemUpdate(frage as CFDictionary, neu as CFDictionary)
        if s == errSecItemNotFound { return SecItemAdd(frage.merging(neu) { $1 } as CFDictionary, nil) == errSecSuccess }
        return s == errSecSuccess
    }
}

// Weiterleitungen (= abgemeldet) nie folgen: das Cookie geht so nur an die eigene Adresse
private final class KeineUmleitung: NSObject, URLSessionTaskDelegate {
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { nil }
}

enum Lader {
    enum Ergebnis { case da(Stand), abgemeldet, fehler }

    static func gemerkt() -> Stand? {
        guard let d = Kern.ablage?.data(forKey: "stand") else { return nil }
        return try? JSONDecoder().decode(Stand.self, from: d)
    }
    static func vergessen() { Kern.ablage?.removeObject(forKey: "stand"); Kern.ablage?.removeObject(forKey: "standAm") }
    static var gemerktAm: Date? { Kern.ablage?.object(forKey: "standAm") as? Date }

    static func holen() async -> Ergebnis {
        guard let cookie = Schluessel.lesen() else { return .abgemeldet }
        var r = URLRequest(url: Kern.basis.appending(path: "admin/api/widget"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        r.setValue("fsadmin=" + cookie, forHTTPHeaderField: "Cookie")
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        let c = URLSessionConfiguration.ephemeral; c.httpShouldSetCookies = false; c.httpCookieAcceptPolicy = .never
        let s = URLSession(configuration: c); defer { s.finishTasksAndInvalidate() }
        guard let (d, a) = try? await s.data(for: r, delegate: KeineUmleitung()), let h = a as? HTTPURLResponse else { return .fehler }
        if h.statusCode == 302 || h.statusCode == 401 { return .abgemeldet }
        guard h.statusCode == 200, let st = try? JSONDecoder().decode(Stand.self, from: d), st.ok else { return .fehler }
        // Der Server verlängert die Sitzung bei Nutzung
        if let neu = h.value(forHTTPHeaderField: "Set-Cookie"), let t = neu.range(of: #"fsadmin=[^;,\s]+"#, options: .regularExpression) { Schluessel.merken(String(neu[t].dropFirst(8))) }
        Kern.ablage?.set(d, forKey: "stand"); Kern.ablage?.set(Date.now, forKey: "standAm")
        return .da(st)
    }
}

enum Farbe {
    static let grund = Color(red: 0.051, green: 0.090, blue: 0.129)
    static let karte = Color(red: 0.110, green: 0.173, blue: 0.231)
    static let text = Color(red: 0.929, green: 0.953, blue: 0.965)
    static let leise = Color(red: 0.647, green: 0.722, blue: 0.776)
    static let eis = Color(red: 0.561, green: 0.831, blue: 0.925)
    static let gelb = Color(red: 1.0, green: 0.761, blue: 0.420)
    static let gruen = Color(red: 0.486, green: 0.835, blue: 0.608)
}

// Sprungziele: eigene Adresse fscockpit://…; nur Ansichten und leere Formulare, nie etwas senden oder buchen
enum Ziel: String {
    case heute, post, kal, kunden, print, mail, termin, rechnung, beleg
    var url: URL { URL(string: "fscockpit://" + rawValue)! }
    var skript: String {
        switch self {
        case .heute, .post, .kal, .kunden, .print: "FSC.go('\(rawValue)')"
        case .mail: "FSC.actions.compose('')"
        case .termin: "FSC.actions.newevent('')"
        case .rechnung: "FSC.actions.newinvoice('')"
        case .beleg: "FSC.go('heute');setTimeout(function(){var i=document.querySelector('.hx-quick label.hx-q input');if(i)i.click()},250)"
        }
    }
}
