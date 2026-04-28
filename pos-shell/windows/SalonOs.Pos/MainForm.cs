using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Drawing;
using System.Windows.Forms;

namespace SalonOs.Pos;

public sealed class MainForm : Form
{
    private const string DefaultPosUrl = "https://salonosg.com/zh-CN/login?next=%2Fzh-CN%2Fcashier";
    private readonly WebView2 _webView = new() { Dock = DockStyle.Fill };
    private readonly NativeBridge _bridge = new();

    public MainForm()
    {
        Text = "Salon OS POS";
        Width = 1440;
        Height = 960;
        MinimumSize = new Size(1100, 760);
        Controls.Add(_webView);
        Load += async (_, _) => await InitializeWebView();
    }

    private async Task InitializeWebView()
    {
        var userData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Salon OS POS",
            "WebView2");
        var env = await CoreWebView2Environment.CreateAsync(null, userData);
        await _webView.EnsureCoreWebView2Async(env);
        _webView.CoreWebView2.AddHostObjectToScript("salonPOSHost", _bridge);
        await _webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(NativeBridgeScript);

        _webView.CoreWebView2.NewWindowRequested += (_, e) =>
        {
            if (IsAllowedSalonUrl(e.Uri))
            {
                _webView.CoreWebView2.Navigate(e.Uri);
            }
            else
            {
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(e.Uri)
                {
                    UseShellExecute = true
                });
            }
            e.Handled = true;
        };
        _webView.CoreWebView2.NavigationStarting += (_, e) =>
        {
            if (IsAllowedSalonUrl(e.Uri)) return;
            e.Cancel = true;
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(e.Uri)
            {
                UseShellExecute = true
            });
        };

        var startUrl = Environment.GetEnvironmentVariable("SALON_OS_POS_URL");
        _bridge.SetAutostart(Environment.GetEnvironmentVariable("SALON_OS_POS_AUTOSTART") != "0");
        _webView.CoreWebView2.Navigate(string.IsNullOrWhiteSpace(startUrl) ? DefaultPosUrl : startUrl);
    }

    private static bool IsAllowedSalonUrl(string uri)
    {
        if (!Uri.TryCreate(uri, UriKind.Absolute, out var parsed)) return false;
        return parsed.Host.Equals("salonosg.com", StringComparison.OrdinalIgnoreCase)
               || parsed.Host.Equals("www.salonosg.com", StringComparison.OrdinalIgnoreCase)
               || parsed.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase)
               || parsed.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase);
    }

    private const string NativeBridgeScript = """
(() => {
  const host = chrome?.webview?.hostObjects?.sync?.salonPOSHost;
  if (!host || window.salonPOS) return;
  const parseJson = (value) => {
    try { return JSON.parse(String(value || '{}')); } catch { return {}; }
  };
  Object.defineProperty(window, 'salonPOS', {
    configurable: false,
    enumerable: false,
    value: {
      getNativeSnapshot: () => Promise.resolve(parseJson(host.GetNativeSnapshotJson())),
      getTerminalSecret: () => Promise.resolve(host.GetTerminalSecret()),
      hasTerminalSecret: () => Promise.resolve(Boolean(host.HasTerminalSecret())),
      saveTerminalSecret: (secret) => Promise.resolve(Boolean(host.SaveTerminalSecret(String(secret || '')))),
      setAutostart: (enabled) => Promise.resolve(Boolean(host.SetAutostart(Boolean(enabled))))
    }
  });
})();
""";
}
