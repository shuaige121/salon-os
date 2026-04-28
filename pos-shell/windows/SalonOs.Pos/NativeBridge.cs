using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Win32;

namespace SalonOs.Pos;

[ComVisible(true)]
[ClassInterface(ClassInterfaceType.AutoDual)]
public sealed class NativeBridge
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string GetNativeSnapshotJson()
    {
        var network = NetworkInterface.GetAllNetworkInterfaces()
            .Where(n => n.OperationalStatus == OperationalStatus.Up)
            .Select(n => new
            {
                name = n.Name,
                type = n.NetworkInterfaceType.ToString(),
                mac_hash = Sha256(n.GetPhysicalAddress().ToString())
            })
            .ToArray();
        var machineGuid = ReadMachineGuid();
        var fingerprintSeed = JsonSerializer.Serialize(new
        {
            machineGuid,
            machine = Environment.MachineName,
            os = Environment.OSVersion.VersionString,
            macs = network.Select(n => n.mac_hash).ToArray()
        });

        var snapshot = new
        {
            appName = "Salon OS POS",
            appVersion = typeof(NativeBridge).Assembly.GetName().Version?.ToString() ?? "0.1.0",
            platform = "win32",
            arch = RuntimeInformation.OSArchitecture.ToString(),
            release = Environment.OSVersion.VersionString,
            hostname = Environment.MachineName,
            deviceFingerprint = Sha256(fingerprintSeed),
            network,
            wifi = ScanWifi(),
            bluetooth = ScanBluetooth(),
            capabilities = new
            {
                safeStorage = true,
                autostart = true,
                wifiScan = true,
                bluetoothScan = true
            },
            capturedAt = DateTimeOffset.UtcNow.ToString("O")
        };
        return JsonSerializer.Serialize(snapshot, JsonOptions);
    }

    public bool HasTerminalSecret() => !string.IsNullOrWhiteSpace(GetTerminalSecret());

    public string GetTerminalSecret()
    {
        var path = SecretPath();
        if (!File.Exists(path)) return "";
        try
        {
            var encrypted = File.ReadAllBytes(path);
            var plain = ProtectedData.Unprotect(encrypted, null, DataProtectionScope.CurrentUser);
            return Encoding.UTF8.GetString(plain);
        }
        catch
        {
            return "";
        }
    }

    public bool SaveTerminalSecret(string secret)
    {
        if (string.IsNullOrWhiteSpace(secret)) return false;
        Directory.CreateDirectory(AppDataDir());
        var encrypted = ProtectedData.Protect(
            Encoding.UTF8.GetBytes(secret),
            null,
            DataProtectionScope.CurrentUser);
        File.WriteAllBytes(SecretPath(), encrypted);
        return true;
    }

    public bool SetAutostart(bool enabled)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(
                @"Software\Microsoft\Windows\CurrentVersion\Run",
                writable: true);
            if (key == null) return false;
            const string name = "Salon OS POS";
            if (enabled)
            {
                key.SetValue(name, $"\"{Application.ExecutablePath}\"");
            }
            else
            {
                key.DeleteValue(name, throwOnMissingValue: false);
            }
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static object ScanWifi()
    {
        var output = Run("netsh", "wlan show networks mode=bssid");
        var networks = new List<object>();
        string? ssid = null;
        var bssids = new List<object>();
        foreach (var raw in output.Split('\n'))
        {
            var line = raw.Trim();
            if (line.StartsWith("SSID", StringComparison.OrdinalIgnoreCase) && line.Contains(':'))
            {
                if (ssid != null) networks.Add(new { ssid, bssids = bssids.ToArray() });
                ssid = line[(line.IndexOf(':') + 1)..].Trim();
                bssids = new List<object>();
            }
            else if (line.StartsWith("BSSID", StringComparison.OrdinalIgnoreCase) && line.Contains(':'))
            {
                var value = line[(line.IndexOf(':') + 1)..].Trim();
                bssids.Add(new { bssid_hash = Sha256(value) });
            }
            else if (line.StartsWith("Signal", StringComparison.OrdinalIgnoreCase) && line.Contains(':') && bssids.Count > 0)
            {
                var value = line[(line.IndexOf(':') + 1)..].Trim().Replace("%", "");
                if (int.TryParse(value, out var signal))
                {
                    var last = bssids[^1];
                    bssids[^1] = new
                    {
                        bssid_hash = last.GetType().GetProperty("bssid_hash")?.GetValue(last),
                        signal
                    };
                }
            }
        }
        if (ssid != null) networks.Add(new { ssid, bssids = bssids.ToArray() });
        return new { supported = true, networks = networks.Take(20).ToArray() };
    }

    private static object ScanBluetooth()
    {
        var output = Run(
            "powershell.exe",
            "-NoProfile -ExecutionPolicy Bypass -Command \"Get-PnpDevice -Class Bluetooth -PresentOnly | Select-Object -First 20 FriendlyName,Status | ConvertTo-Json -Compress\"");
        return new { supported = true, raw_hash = Sha256(output), captured = !string.IsNullOrWhiteSpace(output) };
    }

    private static string Run(string file, string args)
    {
        try
        {
            using var process = new System.Diagnostics.Process();
            process.StartInfo = new System.Diagnostics.ProcessStartInfo(file, args)
            {
                CreateNoWindow = true,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            process.Start();
            if (!process.WaitForExit(5000))
            {
                process.Kill(entireProcessTree: true);
                return "";
            }
            return process.StandardOutput.ReadToEnd();
        }
        catch
        {
            return "";
        }
    }

    private static string ReadMachineGuid()
    {
        try
        {
            using var key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography");
            return Convert.ToString(key?.GetValue("MachineGuid")) ?? "";
        }
        catch
        {
            return "";
        }
    }

    private static string Sha256(string value)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(value));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static string AppDataDir() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Salon OS POS");

    private static string SecretPath() => Path.Combine(AppDataDir(), "terminal-secret.bin");
}
