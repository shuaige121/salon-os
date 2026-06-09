import SwiftUI
import Foundation

enum AppConfig {
    static let displayName = "Salon OS"
    static let startURL = URL(string: "https://salonosg.com/zh-CN/m")!
    static let fallbackURL = URL(string: "https://salon-os-web.dinggege125.workers.dev/zh-CN/m")!
    static let requestTimeout: TimeInterval = 30
    static let accentColor = Color(red: 0.10, green: 0.42, blue: 0.36)
#if DEBUG
    static let webViewInspectable = true
#else
    static let webViewInspectable = false
#endif

    static let nativeMessageHandlerName = "salonOS"

    static let nativeBridgeScript = """
    window.SalonOSNative = window.SalonOSNative || {
      platform: "ios",
      version: "0.1",
      post: function(name, payload) {
        try {
          window.webkit.messageHandlers.salonOS.postMessage({
            name: name,
            payload: payload || {}
          });
        } catch (_) {}
      },
      haptic: function(style) {
        this.post("haptic", { style: style || "light" });
      },
      openExternal: function(url) {
        this.post("openExternal", { url: url });
      }
    };
    """

    private static let allowedHosts = [
        "salonosg.com",
        "api.salonosg.com",
        "salon-os-web.dinggege125.workers.dev",
        "salon-os-api.dinggege125.workers.dev",
        "localhost",
        "127.0.0.1"
    ]

    private static let externalSchemes = [
        "tel",
        "sms",
        "mailto",
        "whatsapp"
    ]

    static func shouldOpenExternally(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else { return false }
        return externalSchemes.contains(scheme)
    }

    static func allowsNavigation(to url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else { return true }

        if ["about", "blob", "data"].contains(scheme) {
            return true
        }

        guard ["http", "https"].contains(scheme) else {
            return false
        }

        guard let host = url.host?.lowercased() else {
            return true
        }

        return allowedHosts.contains { allowed in
            host == allowed || host.hasSuffix(".\(allowed)")
        }
    }

    static func shouldFallback(from url: URL?) -> Bool {
        guard let host = url?.host?.lowercased() else { return false }
        return host == startURL.host?.lowercased()
    }
}
