import SwiftUI
import WebKit
import WidgetKit

/// Langer Druck auf das App-Symbol: Neue Mail, Termin, Rechnung, Beleg (Einträge stehen in Cockpit-Info.plist)
final class AppHelfer: NSObject, UIApplicationDelegate {
    func application(_ a: UIApplication, configurationForConnecting s: UISceneSession, options o: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let i = o.shortcutItem { Steuerung.sprung(i.type) }
        let k = UISceneConfiguration(name: nil, sessionRole: s.role); k.delegateClass = SzenenHelfer.self; return k
    }
}
final class SzenenHelfer: NSObject, UIWindowSceneDelegate {
    func windowScene(_ s: UIWindowScene, performActionFor i: UIApplicationShortcutItem) async -> Bool { Steuerung.sprung(i.type) }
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
                if let f = steuer.fehler { Offline(text: f) { steuer.start() } }
            }
            .preferredColorScheme(.dark)
            .onOpenURL { u in if u.scheme == "fscockpit", let z = Ziel(rawValue: u.host() ?? "") { steuer.gehe(z) } }
            .onChange(of: phase) { _, p in if p == .background { steuer.sitzungMerken(); WidgetCenter.shared.reloadAllTimelines() } }
        }
    }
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
    @ObservationIgnored private(set) var ansicht: WKWebView!
    @ObservationIgnored private var wartet: Ziel?
    @ObservationIgnored private var laden: [ObjectIdentifier: URL] = [:]
    private var speicher: WKHTTPCookieStore { ansicht.configuration.websiteDataStore.httpCookieStore }

    /// Sprungziel vom App-Symbol; beim Kaltstart gibt es die Ansicht noch nicht
    private static weak var aktiv: Steuerung?
    private static var vorab: Ziel?
    @discardableResult static func sprung(_ name: String) -> Bool { guard let z = Ziel(rawValue: name) else { return false }; if let a = aktiv { a.gehe(z) } else { vorab = z }; return true }

    override init() {
        super.init()
        let c = WKWebViewConfiguration()
        c.userContentController.add(Tastgefuehl(), name: "tasten")
        c.userContentController.addUserScript(WKUserScript(source: Tastgefuehl.skript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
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
        Self.aktiv = self; if let z = Self.vorab { Self.vorab = nil; gehe(z) }
    }
    func start() { fehler = nil; ansicht.load(URLRequest(url: Kern.basis.appending(path: "admin"), timeoutInterval: 30)) }

    // MARK: Sprungziele aus den Widgets
    func gehe(_ z: Ziel) { wartet = z; springen(noch: 60) }
    private func springen(noch: Int) {
        guard let z = wartet else { return }
        ansicht.evaluateJavaScript("!!(window.FSC&&FSC.D&&FSC.go&&FSC.actions)") { r, _ in
            if r as? Bool == true { if self.wartet != nil { self.wartet = nil; self.ansicht.evaluateJavaScript("try{\(z.skript)}catch(e){console.error(e)};0") } }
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
