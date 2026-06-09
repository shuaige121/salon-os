import SwiftUI
import UIKit
import WebKit

struct SalonWebView: UIViewRepresentable {
    let initialURL: URL
    let reloadToken: UUID
    @Binding var isLoading: Bool
    @Binding var progress: Double
    @Binding var errorMessage: String?

    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []

        let userContentController = WKUserContentController()
        userContentController.add(context.coordinator, name: AppConfig.nativeMessageHandlerName)
        userContentController.addUserScript(
            WKUserScript(
                source: AppConfig.nativeBridgeScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: false
            )
        )
        configuration.userContentController = userContentController

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .automatic
        webView.scrollView.keyboardDismissMode = .interactive

        if #available(iOS 16.4, *) {
            webView.isInspectable = AppConfig.webViewInspectable
        }

        let refreshControl = UIRefreshControl()
        refreshControl.tintColor = UIColor(AppConfig.accentColor)
        refreshControl.addTarget(
            context.coordinator,
            action: #selector(Coordinator.refresh(_:)),
            for: .valueChanged
        )
        webView.scrollView.refreshControl = refreshControl

        context.coordinator.attach(webView)
        webView.load(URLRequest(url: initialURL, timeoutInterval: AppConfig.requestTimeout))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        context.coordinator.parent = self
        guard context.coordinator.reloadToken != reloadToken else { return }
        context.coordinator.reloadToken = reloadToken
        context.coordinator.resetFallback()
        errorMessage = nil

        if webView.url == nil {
            webView.load(URLRequest(url: initialURL, timeoutInterval: AppConfig.requestTimeout))
        } else {
            webView.reload()
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        var parent: SalonWebView
        var reloadToken: UUID
        private weak var webView: WKWebView?
        private var progressObservation: NSKeyValueObservation?
        private weak var activeRefreshControl: UIRefreshControl?
        private var loadedFallback = false

        init(_ parent: SalonWebView) {
            self.parent = parent
            self.reloadToken = parent.reloadToken
            super.init()
        }

        func attach(_ webView: WKWebView) {
            self.webView = webView
            progressObservation = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] webView, _ in
                DispatchQueue.main.async {
                    self?.parent.progress = webView.estimatedProgress
                }
            }
        }

        @objc func refresh(_ sender: UIRefreshControl) {
            activeRefreshControl = sender
            loadedFallback = false
            parent.errorMessage = nil
            if webView?.url == nil {
                webView?.load(URLRequest(url: parent.initialURL, timeoutInterval: AppConfig.requestTimeout))
            } else {
                webView?.reload()
            }
        }

        func resetFallback() {
            loadedFallback = false
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            parent.isLoading = true
            parent.errorMessage = nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            parent.isLoading = false
            parent.progress = 1
            parent.errorMessage = nil
            endRefreshing()
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            handle(error)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            handle(error)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.reload()
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }

            if navigationAction.targetFrame == nil {
                webView.load(URLRequest(url: url, timeoutInterval: AppConfig.requestTimeout))
                decisionHandler(.cancel)
                return
            }

            if AppConfig.shouldOpenExternally(url) {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }

            if AppConfig.allowsNavigation(to: url) {
                decisionHandler(.allow)
            } else {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
            }
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptAlertPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping () -> Void
        ) {
            presentAlert(title: AppConfig.displayName, message: message) {
                completionHandler()
            }
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptConfirmPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping (Bool) -> Void
        ) {
            presentConfirm(title: AppConfig.displayName, message: message, completionHandler: completionHandler)
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptTextInputPanelWithPrompt prompt: String,
            defaultText: String?,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping (String?) -> Void
        ) {
            presentPrompt(prompt: prompt, defaultText: defaultText, completionHandler: completionHandler)
        }

        @available(iOS 15.0, *)
        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            decisionHandler(.prompt)
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == AppConfig.nativeMessageHandlerName,
                  let body = message.body as? [String: Any],
                  let name = body["name"] as? String
            else { return }

            switch name {
            case "haptic":
                let payload = body["payload"] as? [String: Any]
                triggerHaptic(style: payload?["style"] as? String)
            case "openExternal":
                let payload = body["payload"] as? [String: Any]
                if let rawURL = payload?["url"] as? String, let url = URL(string: rawURL) {
                    UIApplication.shared.open(url)
                }
            default:
                break
            }
        }

        private func handle(_ error: Error) {
            let nsError = error as NSError
            if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled {
                return
            }

            if !loadedFallback,
               nsError.domain == NSURLErrorDomain,
               AppConfig.shouldFallback(from: failingURL(from: nsError)) {
                loadedFallback = true
                parent.errorMessage = nil
                parent.progress = 0
                webView?.load(URLRequest(url: AppConfig.fallbackURL, timeoutInterval: AppConfig.requestTimeout))
                return
            }

            parent.isLoading = false
            parent.errorMessage = nsError.localizedDescription
            endRefreshing()
        }

        private func failingURL(from error: NSError) -> URL? {
            if let url = error.userInfo[NSURLErrorFailingURLErrorKey] as? URL {
                return url
            }
            if let rawURL = error.userInfo[NSURLErrorFailingURLStringErrorKey] as? String {
                return URL(string: rawURL)
            }
            return webView?.url ?? parent.initialURL
        }

        private func endRefreshing() {
            activeRefreshControl?.endRefreshing()
            activeRefreshControl = nil
        }

        private func triggerHaptic(style: String?) {
            let feedbackStyle: UIImpactFeedbackGenerator.FeedbackStyle
            switch style {
            case "medium":
                feedbackStyle = .medium
            case "heavy":
                feedbackStyle = .heavy
            case "rigid":
                feedbackStyle = .rigid
            case "soft":
                feedbackStyle = .soft
            default:
                feedbackStyle = .light
            }
            UIImpactFeedbackGenerator(style: feedbackStyle).impactOccurred()
        }

        private func presentAlert(title: String, message: String, completion: @escaping () -> Void) {
            guard let presenter = topViewController() else {
                completion()
                return
            }

            let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completion() })
            presenter.present(alert, animated: true)
        }

        private func presentConfirm(
            title: String,
            message: String,
            completionHandler: @escaping (Bool) -> Void
        ) {
            guard let presenter = topViewController() else {
                completionHandler(false)
                return
            }

            let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            presenter.present(alert, animated: true)
        }

        private func presentPrompt(
            prompt: String,
            defaultText: String?,
            completionHandler: @escaping (String?) -> Void
        ) {
            guard let presenter = topViewController() else {
                completionHandler(nil)
                return
            }

            let alert = UIAlertController(title: AppConfig.displayName, message: prompt, preferredStyle: .alert)
            alert.addTextField { textField in
                textField.text = defaultText
            }
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
                completionHandler(alert.textFields?.first?.text)
            })
            presenter.present(alert, animated: true)
        }

        private func topViewController() -> UIViewController? {
            guard let windowScene = UIApplication.shared.connectedScenes
                .compactMap({ $0 as? UIWindowScene })
                .first(where: { $0.activationState == .foregroundActive }),
                  let root = windowScene.windows.first(where: { $0.isKeyWindow })?.rootViewController
            else {
                return nil
            }

            var top = root
            while let presented = top.presentedViewController {
                top = presented
            }
            return top
        }
    }
}
