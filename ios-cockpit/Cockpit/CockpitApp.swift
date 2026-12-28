import AVFoundation
import Speech
import SwiftUI
import UserNotifications
import VisionKit
import WebKit
import WidgetKit

/// Langer Druck auf das App-Symbol: Neue Mail, Termin, Rechnung, Beleg (Einträge stehen in Cockpit-Info.plist)
final class AppHelfer: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool { UNUserNotificationCenter.current().delegate = self; return true }
    func application(_ a: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken t: Data) { Mitteilung.aktiv?.melden(["s": "ja", "t": t.map { String(format: "%02x", $0) }.joined()]) }
    func application(_ a: UIApplication, didFailToRegisterForRemoteNotificationsWithError e: Error) { Mitteilung.aktiv?.melden(["s": "fehler", "e": e.localizedDescription]) }
    /// Auch zeigen, wenn das Cockpit gerade offen ist
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .list, .sound] }
    /// Angetippt: gleiche Ziele wie in der Web-App („/admin#post“, „/admin#kunden/lead:…“)
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async {
        guard let u = r.notification.request.content.userInfo["url"] as? String, let i = u.firstIndex(of: "#") else { return }
        let ziel = String(u[u.index(after: i)...])
        await MainActor.run { Steuerung.oeffne(ziel) }
    }
    func application(_ a: UIApplication, configurationForConnecting s: UISceneSession, options o: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let i = o.shortcutItem { Steuerung.sprung(i.type) }
        let k = UISceneConfiguration(name: nil, sessionRole: s.role); k.delegateClass = SzenenHelfer.self; return k
    }
}
final class SzenenHelfer: NSObject, UIWindowSceneDelegate {
    func windowScene(_ s: UIWindowScene, performActionFor i: UIApplicationShortcutItem) async -> Bool { Steuerung.sprung(i.type) }
}
/// Mitteilungen: die Seite fragt nach („stand“) oder schaltet ein („an“), die Gerätekennung geht an FSC.appPush zurück; gespeichert wird sie über die Seite am Server
final class Mitteilung: NSObject, WKScriptMessageHandler {
    weak var steuer: Steuerung?
    static weak var aktiv: Mitteilung?
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == Kern.basis.host(), let op = (m.body as? [String: Any])?["op"] as? String else { return }
        Task { @MainActor in
            let z = UNUserNotificationCenter.current()
            if op == "an" { _ = try? await z.requestAuthorization(options: [.alert, .sound]) }
            switch await z.notificationSettings().authorizationStatus {
            case .authorized, .provisional, .ephemeral: UIApplication.shared.registerForRemoteNotifications()
            case .notDetermined: self.melden(["s": "offen"])
            default: self.melden(["s": "nein"])
            }
        }
    }
    @MainActor func melden(_ m: [String: Any]) { steuer?.ansicht.callAsyncJavaScript("window.FSC&&FSC.appPush&&FSC.appPush(m)", arguments: ["m": m], in: nil, in: .page) }
}
/// Die Seite ruft navigator.vibrate auf – das gibt es am iPhone nur über die App
final class Tastgefuehl: NSObject, WKScriptMessageHandler {
    private let leicht = UIImpactFeedbackGenerator(style: .light), mittel = UIImpactFeedbackGenerator(style: .medium)
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { ((m.body as? Int ?? 0) > 6 ? mittel : leicht).impactOccurred() }
    static let skript = "try{Object.defineProperty(navigator,'vibrate',{configurable:true,value:function(n){try{webkit.messageHandlers.tasten.postMessage(Number(Array.isArray(n)?n[0]:n)||0)}catch(e){}return true}})}catch(e){}"
}

@main struct CockpitApp: App {
    @UIApplicationDelegateAdaptor(AppHelfer.self) private var helfer
    @State private var steuer = Steuerung()
    @Environment(\.scenePhase) private var phase
    init() {
        #if DEBUG
        if let i = CommandLine.arguments.firstIndex(of: "-basis"), i + 1 < CommandLine.arguments.count { Kern.ablage?.set(CommandLine.arguments[i + 1], forKey: "basis") }
        #endif
    }
    var body: some Scene {
        WindowGroup {
            ZStack {
                Farbe.grund.ignoresSafeArea()
                Netz(steuer: steuer).ignoresSafeArea(.container, edges: [.vertical, .leading])
                Streifen(steuer: steuer)
                if let f = steuer.fehler { Offline(text: f) { steuer.start() } }
            }
            .preferredColorScheme(.dark)
            .onOpenURL { u in if u.scheme == "fscockpit", let z = Ziel(rawValue: u.host() ?? "") { steuer.gehe(z) } }
            .onChange(of: phase) { _, p in if p == .background { steuer.sitzungMerken(); WidgetCenter.shared.reloadAllTimelines() } }
        }
    }
}

/// Rechts unter Uhr und Akku liegt am Duo ein leerer Streifen, zugeklappt wie aufgeklappt: dort stehen die Menüpunkte, die Leiste der Seite (unten bzw. links) entfällt.
struct Leistenstand: Equatable { var aktuell = "", zahlen: [String: Int] = [:], fensterOffen = false }
struct Streifen: View {
    let steuer: Steuerung
    private static let punkte: [(id: String, name: String, bild: String, lang: [(String, String, String)])] = [
        ("heute", "Heute", "sun.max", [("Neue Mail", "envelope", "compose"), ("Neuer Termin", "calendar.badge.plus", "newevent"), ("Neue Rechnung", "eurosign", "newinvoice"), ("Beleg erfassen", "camera", "beleg")]),
        ("post", "Postfach", "tray", [("Neue Mail", "envelope", "compose")]),
        ("kunden", "Aufträge", "rectangle.split.3x1", [("Neuer Kunde / Lead", "person.badge.plus", "newlead"), ("Neues Angebot", "doc.text", "newoffer"), ("Neuer Auftrag", "rectangle.split.3x1", "newproj")]),
        ("kal", "Kalender", "calendar", [("Neuer Termin", "calendar.badge.plus", "newevent"), ("Neue Aufgabe", "checkmark", "tknew")]),
        ("geld", "Finanzen", "creditcard", [("Neue Rechnung", "eurosign", "newinvoice"), ("Beleg erfassen", "camera", "beleg")]),
        ("print", "Druckshop", "printer", []),
        ("mehr", "Mehr", "ellipsis", [])
    ]
    var body: some View {
        GeometryReader { g in
            let breite = g.safeAreaInsets.trailing, da = breite > 50, hoch = g.size.height > g.size.width
            HStack(spacing: 0) {
                Spacer(minLength: 0)
                if da, let s = steuer.leiste {
                    VStack(spacing: 2) { ForEach(Self.punkte, id: \.id) { p in knopf(p, s) } }
                        .padding(.top, breite * (hoch ? 1.95 : 1.85))   // zugeklappt sitzt darüber die Kamera, aufgeklappt rücken Uhr und Empfang bei laufender Aktivität (z. B. Hotspot) nach unten
                        .padding(.bottom, 10).padding(.horizontal, 5)
                        .frame(width: breite)
                        .disabled(s.fensterOffen).opacity(s.fensterOffen ? 0.35 : 1)
                }
            }
            .ignoresSafeArea()
            .onChange(of: da, initial: true) { _, z in steuer.streifen = z }
        }
    }
    @ViewBuilder private func knopf(_ p: (id: String, name: String, bild: String, lang: [(String, String, String)]), _ s: Leistenstand) -> some View {
        let an = s.aktuell == p.id, n = s.zahlen[p.id] ?? 0
        let bild = VStack(spacing: 4) {
            Image(systemName: p.bild).font(.system(size: 20, weight: an ? .semibold : .regular)).frame(height: 24)
                .foregroundStyle(an ? Farbe.eis : Farbe.leise)
                .overlay(alignment: .topTrailing) {
                    if n > 0 { Text(n > 99 ? "99+" : "\(n)").font(.system(size: 11, weight: .bold)).monospacedDigit().foregroundStyle(Farbe.grund).padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18).background(Farbe.gelb, in: .capsule).fixedSize().offset(x: 13, y: -7) }
                }
            Text(p.name).font(.system(size: 11.5, weight: an ? .bold : .medium)).lineLimit(1).minimumScaleFactor(0.8).foregroundStyle(an ? Farbe.text : Farbe.leise)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity).background(an ? Farbe.karte : .clear, in: .rect(corners: .concentric(minimum: .fixed(16)))).contentShape(.rect)
        Group {
            if p.lang.isEmpty { Button { steuer.tippe(p.id) } label: { bild } }
            else { Menu { ForEach(p.lang, id: \.2) { l in Button(l.0, systemImage: l.1) { steuer.neu(l.2) } } } label: { bild } primaryAction: { steuer.tippe(p.id) } }
        }
        .buttonStyle(.plain).accessibilityLabel(n > 0 ? "\(p.name), \(n) offen" : p.name).accessibilityAddTraits(an ? .isSelected : [])
    }
}
/// Meldungen der Seite: aktueller Bereich, Zähler, Fenster offen
final class Leistenpost: NSObject, WKScriptMessageHandler {
    weak var steuer: Steuerung?
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, let d = m.body as? [String: Any], let cur = d["cur"] as? String else { return }
        steuer?.leiste = Leistenstand(aktuell: cur, zahlen: d["c"] as? [String: Int] ?? [:], fensterOffen: d["zu"] as? Bool ?? false)
        steuer?.leisteMelden()
    }
}

/// Diktieren in Mails: die Seite startet und stoppt, der erkannte Text geht laufend an FSC.diktat zurück
final class Diktat: NSObject, WKScriptMessageHandler {
    weak var steuer: Steuerung?
    private let ton = AVAudioEngine()
    private var anfrage: SFSpeechAudioBufferRecognitionRequest?, lauf: SFSpeechRecognitionTask?
    private var bisher = "", nummer = 0

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == Kern.basis.host(), let an = (m.body as? [String: Any])?["an"] as? Bool else { return }
        aus(); guard an else { return }
        let n = nummer
        Task { @MainActor in
            guard await Self.erlaubt() else { return self.melden(["e": "not-allowed"]) }
            guard n == self.nummer else { return }
            do { try self.los() } catch { self.aus(); self.melden(["e": "audio-capture"]) }
        }
    }
    private static nonisolated func erlaubt() async -> Bool {
        let sprache = await withCheckedContinuation { k in SFSpeechRecognizer.requestAuthorization { k.resume(returning: $0 == .authorized) } }
        guard sprache else { return false }
        return await AVAudioApplication.requestRecordPermission()
    }
    @MainActor private func los() throws {
        guard let e = SFSpeechRecognizer(locale: Locale(identifier: "de-AT")) ?? SFSpeechRecognizer(locale: Locale(identifier: "de-DE")), e.isAvailable else { return melden(["e": "service-not-allowed"]) }
        let s = AVAudioSession.sharedInstance()
        try s.setCategory(.record, mode: .measurement, options: .duckOthers); try s.setActive(true, options: .notifyOthersOnDeactivation)
        let a = SFSpeechAudioBufferRecognitionRequest(); a.shouldReportPartialResults = true; a.addsPunctuation = true; a.taskHint = .dictation
        if e.supportsOnDeviceRecognition { a.requiresOnDeviceRecognition = true }   // bleibt dann am Gerät
        let f = ton.inputNode.outputFormat(forBus: 0)
        guard f.sampleRate > 0, f.channelCount > 0 else { throw CocoaError(.featureUnsupported) }
        Self.anzapfen(ton.inputNode, f, a)
        ton.prepare(); try ton.start(); anfrage = a; bisher = ""; let n = nummer
        lauf = Self.erkennen(e, a) { [weak self] text, fertig, fehler in Task { @MainActor in self?.ergebnis(text, fertig, fehler, n) } }
    }
    private static nonisolated func anzapfen(_ k: AVAudioInputNode, _ f: AVAudioFormat, _ a: SFSpeechAudioBufferRecognitionRequest) {
        k.installTap(onBus: 0, bufferSize: 2048, format: f) { @Sendable b, _ in a.append(b) }
    }
    private static nonisolated func erkennen(_ e: SFSpeechRecognizer, _ a: SFSpeechAudioBufferRecognitionRequest, _ da: @escaping @Sendable (String?, Bool, Bool) -> Void) -> SFSpeechRecognitionTask {
        e.recognitionTask(with: a) { @Sendable r, f in da(r?.bestTranscription.formattedString, r?.isFinal ?? false, f != nil) }
    }
    @MainActor private func ergebnis(_ text: String?, _ fertig: Bool, _ fehler: Bool, _ n: Int) {
        guard n == nummer else { return }
        if let t = text, !t.isEmpty {
            // nach einer Sprechpause beginnt die Erkennung manchmal von vorn: den Satz davor festhalten
            if !bisher.isEmpty, t.count * 2 < bisher.count, !bisher.lowercased().hasPrefix(t.lowercased().prefix(6)) { melden(["t": bisher, "f": true]) }
            bisher = t; melden(["t": t, "f": fertig]); if fertig { bisher = "" }
        }
        if fertig || fehler {   // Zeitgrenze oder lange Pause: Text sichern und gleich weiterhören
            if !bisher.isEmpty { melden(["t": bisher, "f": true]) }
            aus(); let neu = nummer
            Task { @MainActor in try? await Task.sleep(for: .milliseconds(300)); guard neu == self.nummer else { return }
                do { try self.los() } catch { self.aus(); self.melden(["e": "audio-capture"]) } }
        }
    }
    @MainActor private func aus() {
        nummer += 1; bisher = ""
        if anfrage != nil { ton.inputNode.removeTap(onBus: 0); ton.stop(); anfrage?.endAudio(); lauf?.cancel(); anfrage = nil; lauf = nil
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }
    @MainActor private func melden(_ m: [String: Any]) { steuer?.ansicht.callAsyncJavaScript("window.FSC&&FSC.diktat&&FSC.diktat(m)", arguments: ["m": m], in: nil, in: .page) }
}

/// Beleg-Scanner von Apple: erkennt den Rand live, löst selbst aus, mehrere Seiten. Die Seiten gehen einzeln an FSC.appScan, gespeichert wird hier nichts.
final class Belegscanner: NSObject, WKScriptMessageHandler, @MainActor VNDocumentCameraViewControllerDelegate {
    weak var steuer: Steuerung?
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == Kern.basis.host(), VNDocumentCameraViewController.isSupported else { return }
        let v = VNDocumentCameraViewController(); v.delegate = self; steuer?.zeige(v)
    }
    @MainActor func documentCameraViewControllerDidCancel(_ v: VNDocumentCameraViewController) { v.dismiss(animated: true); Task { await self.melden(["ab": true]) } }
    @MainActor func documentCameraViewController(_ v: VNDocumentCameraViewController, didFailWithError e: Error) { v.dismiss(animated: true); Task { await self.melden(["e": e.localizedDescription]) } }
    @MainActor func documentCameraViewController(_ v: VNDocumentCameraViewController, didFinishWith s: VNDocumentCameraScan) {
        v.dismiss(animated: true)
        Task {
            await self.melden(["n": s.pageCount])
            for i in 0..<s.pageCount { if let d = Self.jpeg(s.imageOfPage(at: i)) { await self.melden(["d": d]) } }
            await self.melden(["fertig": true])
        }
    }
    @MainActor private static func jpeg(_ b: UIImage) -> String? {
        let px = CGSize(width: b.size.width * b.scale, height: b.size.height * b.scale), f = min(1, 2600 / max(px.width, px.height, 1))
        let art = UIGraphicsImageRendererFormat(); art.scale = 1; art.opaque = true
        let ziel = CGSize(width: (px.width * f).rounded(), height: (px.height * f).rounded())
        return UIGraphicsImageRenderer(size: ziel, format: art).jpegData(withCompressionQuality: 0.75) { _ in b.draw(in: CGRect(origin: .zero, size: ziel)) }.base64EncodedString()
    }
    @MainActor private func melden(_ m: [String: Any]) async { _ = try? await steuer?.ansicht.callAsyncJavaScript("window.FSC&&FSC.appScan&&FSC.appScan(m)", arguments: ["m": m], in: nil, contentWorld: .page) }
}

struct Offline: View {
    let text: String, nochmal: () -> Void
    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "wifi.exclamationmark").font(.system(size: 40)).foregroundStyle(Farbe.eis)
            Text("Cockpit nicht erreichbar").font(.title3.bold())
            Text(text).font(.subheadline).foregroundStyle(Farbe.leise).multilineTextAlignment(.center)
            Button("Erneut versuchen", action: nochmal).buttonStyle(.borderedProminent).tint(Farbe.eis).foregroundStyle(Farbe.grund)
        }.padding(30).frame(maxWidth: .infinity, maxHeight: .infinity).background(Farbe.grund).foregroundStyle(Farbe.text)
    }
}

struct Netz: UIViewRepresentable {
    let steuer: Steuerung
    func makeUIView(context: Context) -> WKWebView { steuer.ansicht }
    func updateUIView(_ v: WKWebView, context: Context) {}
}

@Observable @MainActor final class Steuerung: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKHTTPCookieStoreObserver {
    var fehler: String?
    var leiste: Leistenstand?
    var streifen = false { didSet { if streifen != oldValue { leisteMelden() } } }
    /// Leiste der Seite nur ausblenden, wenn der Streifen rechts wirklich da ist
    func leisteMelden() { if leiste != nil { ansicht.evaluateJavaScript("window.FSC&&FSC.setAppBar&&FSC.setAppBar(\(streifen));0") } }
    func tippe(_ id: String) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        ansicht.evaluateJavaScript(id == "mehr" ? "FSC.actions.moresheet('');0" : "FSC.go('\(id)');0")
    }
    func neu(_ aktion: String) { ansicht.evaluateJavaScript(aktion == "beleg" ? Ziel.beleg.skript + ";0" : "FSC.actions.\(aktion)&&FSC.actions.\(aktion)('');0") }
    @ObservationIgnored private(set) var ansicht: WKWebView!
    @ObservationIgnored private var wartet: String?
    @ObservationIgnored private var laden: [ObjectIdentifier: URL] = [:]
    private var speicher: WKHTTPCookieStore { ansicht.configuration.websiteDataStore.httpCookieStore }

    /// Sprungziel vom App-Symbol; beim Kaltstart gibt es die Ansicht noch nicht
    private static weak var aktiv: Steuerung?
    private static var vorab: String?
    @discardableResult static func sprung(_ name: String) -> Bool { guard let z = Ziel(rawValue: name) else { return false }; lauf(z.skript); return true }
    static func oeffne(_ ziel: String) { if let d = try? JSONEncoder().encode(ziel), let s = String(data: d, encoding: .utf8) { lauf("FSC.openHash(\(s))") } }
    private static func lauf(_ skript: String) { if let a = aktiv { a.starte(skript) } else { vorab = skript } }

    override init() {
        super.init()
        let c = WKWebViewConfiguration()
        c.userContentController.add(Tastgefuehl(), name: "tasten")
        c.userContentController.addUserScript(WKUserScript(source: Tastgefuehl.skript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let post = Leistenpost(); post.steuer = self; c.userContentController.add(post, name: "leiste")
        let diktat = Diktat(); diktat.steuer = self; c.userContentController.add(diktat, name: "diktat")
        let mitteilung = Mitteilung(); mitteilung.steuer = self; Mitteilung.aktiv = mitteilung; c.userContentController.add(mitteilung, name: "mitteilung")
        let scanner = Belegscanner(); scanner.steuer = self; c.userContentController.add(scanner, name: "scanner")
        if VNDocumentCameraViewController.isSupported { c.userContentController.addUserScript(WKUserScript(source: "window.FSC_SCAN=true", injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        c.allowsInlineMediaPlayback = true
        ansicht = WKWebView(frame: .zero, configuration: c)
        ansicht.navigationDelegate = self; ansicht.uiDelegate = self
        ansicht.isOpaque = false; ansicht.backgroundColor = UIColor(Farbe.grund); ansicht.scrollView.backgroundColor = UIColor(Farbe.grund)
        ansicht.scrollView.contentInsetAdjustmentBehavior = .never
        ansicht.allowsBackForwardNavigationGestures = false
        #if DEBUG
        ansicht.isInspectable = true
        #endif
        speicher.add(self)
        start()
        Self.aktiv = self; if let z = Self.vorab { Self.vorab = nil; starte(z) }
    }
    func start() { fehler = nil; ansicht.load(URLRequest(url: Kern.basis.appending(path: "admin"), timeoutInterval: 30)) }

    // MARK: Sprungziele aus den Widgets
    func gehe(_ z: Ziel) { starte(z.skript) }
    private func starte(_ skript: String) { wartet = skript; springen(noch: 60) }
    private func springen(noch: Int) {
        guard let z = wartet else { return }
        ansicht.evaluateJavaScript("!!(window.FSC&&FSC.D&&FSC.go&&FSC.actions)") { r, _ in
            if r as? Bool == true { if self.wartet != nil { self.wartet = nil; self.ansicht.evaluateJavaScript("try{\(z)}catch(e){console.error(e)};0") } }
            else if noch > 0 { Task { try? await Task.sleep(for: .milliseconds(500)); self.springen(noch: noch - 1) } }
            else { self.wartet = nil }
        }
    }

    // MARK: Anmeldung für die Widgets
    nonisolated func cookiesDidChange(in s: WKHTTPCookieStore) { Task { @MainActor in self.sitzungMerken() } }
    func sitzungMerken() {
        speicher.getAllCookies { alle in
            let host = Kern.basis.host() ?? ""
            let neu = alle.first { $0.name == "fsadmin" && !$0.value.isEmpty && (host == $0.domain || host.hasSuffix("." + $0.domain.trimmingCharacters(in: ["."]))) }?.value
            let alt = Schluessel.lesen()
            if neu == alt { return }
            Schluessel.merken(neu)
            if neu == nil { Lader.vergessen() }
            if neu == nil || alt == nil { WidgetCenter.shared.reloadAllTimelines() }
        }
    }

    // MARK: Navigation – nur die eigene Adresse in der App, alles andere in Safari
    private func eigen(_ u: URL) -> Bool { u.host() == Kern.basis.host() || (u.host() == "fs-creative.at" && Kern.basis.host() == "www.fs-creative.at") }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, preferences p: WKWebpagePreferences) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
        p.preferredContentMode = .mobile
        guard let u = a.request.url else { return (.cancel, p) }
        if a.shouldPerformDownload { return (.download, p) }
        if a.targetFrame?.isMainFrame == false || ["blob", "about", "data"].contains(u.scheme ?? "") { return (.allow, p) }
        if eigen(u) {
            if w === ansicht, !u.path().hasPrefix("/admin") { await UIApplication.shared.open(u); return (.cancel, p) }
            return (.allow, p)
        }
        if ["https", "http", "mailto", "tel", "sms"].contains(u.scheme ?? "") { await UIApplication.shared.open(u); if w !== ansicht { schliessen() } }
        return (.cancel, p)
    }
    func webView(_ w: WKWebView, decidePolicyFor r: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let h = (r.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        return h.lowercased().hasPrefix("attachment") || !r.canShowMIMEType ? .download : .allow
    }
    func webView(_ w: WKWebView, didCommit: WKNavigation!) { if w === ansicht { leiste = nil } }
    func webView(_ w: WKWebView, didFinish: WKNavigation!) { if w === ansicht { fehler = nil; sitzungMerken(); if wartet != nil { springen(noch: 60) } } }
    func webView(_ w: WKWebView, didFailProvisionalNavigation: WKNavigation!, withError e: Error) {
        let c = (e as NSError).code
        if w === ansicht, c != NSURLErrorCancelled, c != 102 { fehler = "Bitte Internetverbindung prüfen." }
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    // MARK: Neue Fenster (Belege, PDFs, Bankfreigabe)
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, ["https", "http"].contains(u.scheme ?? ""), !eigen(u) { UIApplication.shared.open(u); return nil }
        let v = WKWebView(frame: .zero, configuration: c); v.navigationDelegate = self; v.uiDelegate = self
        let s = UIViewController(); s.view = v
        s.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .done, primaryAction: UIAction { [weak self] _ in self?.schliessen() })
        s.navigationItem.leftBarButtonItem = UIBarButtonItem(systemItem: .action, primaryAction: UIAction { [weak self, weak v] _ in if let u = v?.url, let v { v.startDownload(using: URLRequest(url: u)) { $0.delegate = self } } })
        let n = UINavigationController(rootViewController: s); n.modalPresentationStyle = .fullScreen
        oben?.present(n, animated: true)
        return v
    }
    func zeige(_ v: UIViewController) { oben?.present(v, animated: true) }
    func webViewDidClose(_ w: WKWebView) { schliessen() }
    private func schliessen() { ansicht.window?.rootViewController?.dismiss(animated: true) }
    private var oben: UIViewController? { var v = ansicht.window?.rootViewController; while let n = v?.presentedViewController { v = n }; return v }

    // MARK: Rückfragen der Seite
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame: WKFrameInfo) async { _ = await frage(m, nein: false) }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame: WKFrameInfo) async -> Bool { await frage(m, nein: true) }
    private func frage(_ m: String, nein: Bool) async -> Bool {
        guard let o = oben else { return false }
        return await withCheckedContinuation { k in
            let a = UIAlertController(title: nil, message: m, preferredStyle: .alert)
            if nein { a.addAction(UIAlertAction(title: "Abbrechen", style: .cancel) { _ in k.resume(returning: false) }) }
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in k.resume(returning: true) })
            o.present(a, animated: true)
        }
    }
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt m: String, defaultText: String?, initiatedByFrame: WKFrameInfo) async -> String? {
        guard let o = oben else { return nil }
        return await withCheckedContinuation { k in
            let a = UIAlertController(title: nil, message: m, preferredStyle: .alert); a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: "Abbrechen", style: .cancel) { _ in k.resume(returning: nil) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in k.resume(returning: a.textFields?.first?.text ?? "") })
            o.present(a, animated: true)
        }
    }
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { o.host == Kern.basis.host() ? .prompt : .deny }

    // MARK: Herunterladen → Teilen-Menü
    func webView(_ w: WKWebView, navigationAction: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ w: WKWebView, navigationResponse: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename n: String) async -> URL? {
        let ordner = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try? FileManager.default.createDirectory(at: ordner, withIntermediateDirectories: true)
        let z = ordner.appending(path: (n as NSString).lastPathComponent); laden[ObjectIdentifier(d)] = z; return z
    }
    func downloadDidFinish(_ d: WKDownload) {
        guard let u = laden.removeValue(forKey: ObjectIdentifier(d)), let o = oben else { return }
        let t = UIActivityViewController(activityItems: [u], applicationActivities: nil)
        t.popoverPresentationController?.sourceView = o.view
        t.popoverPresentationController?.sourceRect = CGRect(x: o.view.bounds.midX, y: o.view.bounds.midY, width: 1, height: 1)
        t.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: u.deletingLastPathComponent()) }
        o.present(t, animated: true)
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) { laden[ObjectIdentifier(d)] = nil; Task { _ = await frage("Herunterladen hat nicht geklappt.", nein: false) } }
}
