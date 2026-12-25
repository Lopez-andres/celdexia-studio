// Ventana propia de Celdexia Studio: prende el motor local si está apagado y lo muestra sin navegador.
import Cocoa
import WebKit

let carpeta = Bundle.main.object(forInfoDictionaryKey: "CarpetaEstudio") as? String ?? FileManager.default.currentDirectoryPath

func puerto() -> Int {
    guard let d = FileManager.default.contents(atPath: carpeta + "/config.json"),
          let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return 4400 }
    return j["puerto"] as? Int ?? 4400
}

final class Estudio: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    var ventana: NSWindow!
    var web: WKWebView!
    let base = URL(string: "http://localhost:\(puerto())/")!

    func applicationDidFinishLaunching(_ n: Notification) {
        web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        web.navigationDelegate = self
        web.uiDelegate = self
        web.underPageBackgroundColor = NSColor(white: 0.09, alpha: 1)
        ventana = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                           styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        ventana.title = "Celdexia Studio"
        ventana.minSize = NSSize(width: 1000, height: 680)
        ventana.contentView = web
        ventana.center()
        ventana.setFrameAutosaveName("estudio")
        ventana.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        conectar()
    }

    func applicationDidBecomeActive(_ n: Notification) { responde { vivo in if !vivo { self.prender() } } } // la página se reconecta sola
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }

    // MARK: motor
    func responde(_ fin: @escaping (Bool) -> Void) {
        var q = URLRequest(url: base.appendingPathComponent("api/inicio"))
        q.timeoutInterval = 2
        URLSession.shared.dataTask(with: q) { _, r, _ in
            DispatchQueue.main.async { fin((r as? HTTPURLResponse)?.statusCode == 200) }
        }.resume()
    }

    func mensaje(_ texto: String) {
        web.loadHTMLString("<meta charset=utf-8><body style='margin:0;height:100vh;display:grid;place-items:center;background:#17181b;color:#ddd;font:16px -apple-system;text-align:center;padding:0 40px'>\(texto)</body>", baseURL: nil)
    }

    @objc func conectar() {
        responde { vivo in
            if vivo { self.web.load(URLRequest(url: self.base)); return }
            self.mensaje("Abriendo el estudio…")
            self.prender()
            self.espera(80)
        }
    }

    func prender() { // si ya está prendido, el segundo motor ve el puerto ocupado y se cierra
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/zsh")
        p.arguments = ["-l", "-c", "cd \"$1\" && nohup node servidor.mjs >> estudio.log 2>&1 &", "estudio", carpeta]
        try? p.run()
    }

    func espera(_ intentos: Int) {
        responde { vivo in
            if vivo { self.web.load(URLRequest(url: self.base)) }
            else if intentos > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.espera(intentos - 1) } }
            else { self.mensaje("No pude abrir el estudio. Revisa estudio.log en la carpeta celdexia-studio y pulsa ⌘R.") }
        }
    }

    // MARK: enlaces, archivos y avisos de la página
    func propia(_ u: URL) -> Bool { u.scheme == "about" || (u.host == "localhost" && u.port == base.port) }

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.cancel) }
        if propia(u) { return decisionHandler(.allow) }
        if u.scheme == "https" { NSWorkspace.shared.open(u) }
        decisionHandler(.cancel)
    }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, u.scheme == "https" || propia(u) { NSWorkspace.shared.open(u) }
        return nil
    }

    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.beginSheetModal(for: ventana) { r in completionHandler(r == .OK ? panel.urls : nil) }
    }

    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = m; a.runModal(); completionHandler()
    }

    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "Aceptar"); a.addButton(withTitle: "Cancelar")
        completionHandler(a.runModal() == .alertFirstButtonReturn)
    }

#if PRUEBA
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        guard w.url?.host == "localhost" else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            w.evaluateJavaScript("[window.isSecureContext, !!navigator.clipboard, document.title].join(' | ')") { r, _ in
                print(r ?? "sin respuesta")
                w.takeSnapshot(with: nil) { img, _ in
                    if let t = img?.tiffRepresentation, let b = NSBitmapImageRep(data: t), let png = b.representation(using: .png, properties: [:]) {
                        try? png.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
                    }
                    exit(0)
                }
            }
        }
    }
#endif
}

// MARK: menús (sin ellos no funcionan ⌘C, ⌘V ni ⌘Q)
func menu(_ titulo: String, _ items: [(String, Selector?, String)]) -> NSMenuItem {
    let m = NSMenu(title: titulo)
    for (t, s, k) in items {
        if t == "-" { m.addItem(.separator()) } else { m.addItem(withTitle: t, action: s, keyEquivalent: k) }
    }
    let i = NSMenuItem(); i.submenu = m; return i
}

let app = NSApplication.shared
let estudio = Estudio()
app.delegate = estudio
app.setActivationPolicy(.regular)
let barra = NSMenu()
barra.addItem(menu("Celdexia Studio", [("Ocultar Celdexia Studio", #selector(NSApplication.hide(_:)), "h"), ("-", nil, ""), ("Salir de Celdexia Studio", #selector(NSApplication.terminate(_:)), "q")]))
barra.addItem(menu("Edición", [("Deshacer", Selector(("undo:")), "z"), ("Rehacer", Selector(("redo:")), "Z"), ("-", nil, ""), ("Cortar", #selector(NSText.cut(_:)), "x"), ("Copiar", #selector(NSText.copy(_:)), "c"), ("Pegar", #selector(NSText.paste(_:)), "v"), ("Seleccionar todo", #selector(NSText.selectAll(_:)), "a")]))
barra.addItem(menu("Ver", [("Recargar", #selector(Estudio.conectar), "r"), ("Pantalla completa", #selector(NSWindow.toggleFullScreen(_:)), "f")]))
barra.addItem(menu("Ventana", [("Minimizar", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Cerrar", #selector(NSWindow.performClose(_:)), "w")]))
app.mainMenu = barra
app.run()
