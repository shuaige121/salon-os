# POS Windows Installer QA

Date: 2026-04-28

## Current Result

Implemented a Windows WebView2 native shell under `pos-shell/`.

Build output target:

```text
pos-shell/dist/SalonOS-POS-Setup.exe
```

The installer is produced by `.github/workflows/pos-windows-installer.yml` on `windows-latest`.

## Native Capabilities

- Loads Salon OS POS web UI.
- Exposes `window.salonPOS`.
- Captures native device fingerprint.
- Captures Windows Wi-Fi snapshot via `netsh`.
- Captures Bluetooth snapshot via PowerShell.
- Stores terminal secret with Windows DPAPI in the current user profile.
- Enables Windows autostart through HKCU Run key.

## Backend Contract

- `POST /api/pos/terminals/register`
- `POST /api/pos/terminals/heartbeat`
- `POST /api/attendance/qr-ticket` accepts `terminal_id`, `terminal_secret`, and `native_snapshot`.

QR ticket issue validates the terminal secret when a registered POS terminal is used.

## Local Verification

This Linux environment does not have:

- `dotnet`
- PowerShell
- NSIS `makensis`

So the Windows executable cannot be compiled locally here.

Verified instead:

- API typecheck passed.
- API unit tests passed with POS terminal registration, heartbeat, invalid secret rejection, and terminal-backed QR ticket issue.
- Web typecheck passed.
- Web unit tests passed.

## Windows Build Command

On Windows:

```powershell
pnpm -C pos-shell dist:win
```

Or trigger the GitHub Actions workflow:

```text
POS Windows Installer
```
