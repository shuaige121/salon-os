# Salon OS POS Shell

Windows POS native WebView2 shell for Salon OS.

The shell loads `https://salonosg.com/zh-CN/login?next=%2Fzh-CN%2Fcashier` and exposes a narrow native bridge as `window.salonPOS`:

- native device fingerprint and OS/browser capability snapshot;
- Wi-Fi and Bluetooth scan snapshots on Windows;
- encrypted local terminal secret storage via Windows DPAPI;
- Windows login autostart.

Build installer on Windows:

```bash
pnpm -C pos-shell dist:win
```

Installer output:

```text
pos-shell/dist/SalonOS-POS-Setup.exe
```

For local testing against another web URL:

```bash
set SALON_OS_POS_URL=http://127.0.0.1:3000/zh-CN/login?next=%2Fzh-CN%2Fcashier
dotnet run --project pos-shell/windows/SalonOs.Pos/SalonOs.Pos.csproj
```
