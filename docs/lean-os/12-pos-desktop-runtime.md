# POS Desktop Runtime

Purpose: define how cashier/POS should run in stores.

Decision: cashier must work both as web page and as a lightweight Windows
desktop runtime. It should also support macOS and Linux if stores use those
machines. The business UI/API stays shared; desktop adds kiosk, startup, device
and reliability features.

Core rule: do not rebuild cashier twice. The desktop app is a runtime shell for
the same web cashier, not a second POS implementation.

## 1. Runtime Model

Use one cashier product, multiple runtimes:

| Runtime | Use case | UI source | Notes |
|---|---|---|---|
| Web browser | Boss/manager/admin review, backup cashier access, development. | `web` route `/cashier`. | No local device bridge by default. |
| Desktop POS app | Store cashier terminal on Windows/macOS/Linux, long-running daily POS, staff clock, printer/cash drawer/barcode scanner. | Embedded `/cashier` through a desktop webview/runtime. | Auto-start, stable device id, local bridge, watchdog. |

Recommended implementation:

- If Windows-only: `.NET` + `WebView2` is lightest.
- If Windows + macOS + Linux are required: use a cross-platform shell such as
  Tauri or Electron.
- Prefer Tauri if printer/device requirements are satisfied.
- Use Electron if hardware/device ecosystem or team velocity requires it.
- Web app remains the source of UI truth.
- Desktop shell must be thin: device bridge, startup, kiosk, local config,
  heartbeat, printing and optional offline queue.

Reference model:

- Similar product pattern to Discord/Slack-style desktop apps: desktop window,
  auto-start, tray/window management and local integrations around a web UI.
- Salon OS POS should use the same idea, but not necessarily the same heavy
  runtime.
- If stores are Windows-only, WebView2 is preferred over bundling a full
  Chromium runtime.
- If stores may use macOS/Linux too, cross-platform packaging becomes more
  important than absolute minimum memory use.

Reasoning:

- WebView2 uses the Windows Edge runtime already present on most machines.
- Lower memory footprint than Electron.
- Cross-platform shell avoids rebuilding native apps per operating system.
- Native/desktop shell can auto-start, hide browser chrome and keep a stable POS device.
- Backend stays Cloudflare Worker/D1, so web and desktop app share logic.

## 2. Desktop App Responsibilities

The desktop shell owns:

- Auto-start on Windows login.
- Fullscreen or kiosk mode.
- Window management and optional tray behavior.
- Hardware acceleration settings.
- Keep-awake / prevent sleep while POS is active.
- Store/POS terminal configuration.
- Stable `device_id`.
- Local printer/cash drawer/barcode scanner bridge.
- Receipt print command.
- Optional cash drawer kick command.
- POS heartbeat.
- Network status display.
- Local log file for diagnostics.
- Optional offline queue for clock events and draft orders.
- WebView navigation allowlist.

The desktop shell must not own:

- A duplicated cashier UI.
- A duplicated cart implementation.
- Product catalog logic.
- Pricing logic.
- GST calculation.
- Commission calculation.
- Payroll calculation.
- Staff permissions.
- Customer/member balance rules.
- Business reports.

Those stay in API/database and shared web code.

## 3. Cashier Flow In Desktop App

1. Operating system starts.
2. POS app starts automatically.
3. POS app opens WebView2 to production `/cashier`.
4. App injects or exposes local bridge:
   - `device_id`
   - store terminal name
   - print receipt
   - open cash drawer
   - barcode/scanner input if needed
   - network/heartbeat status
5. Cashier logs in normally through the web session.
6. `/cashier` uses the same API as browser runtime.
7. Staff clock is launched from POS as `/cashier/clock` target or modal.
8. POS clock writes `attendance_logs.source = pos`.

## 4. Required Device Identity

Each POS terminal needs stable config:

```json
{
  "device_id": "pos-tpy-01",
  "store_id": "store_tpy",
  "terminal_name": "TPY Front Desk",
  "receipt_printer": "EPSON TM-T82",
  "platform": "windows",
  "cash_drawer_enabled": true,
  "api_base_url": "https://api.salonosg.com",
  "web_url": "https://salonosg.com/zh-CN/cashier"
}
```

Rules:

- `device_id` is not a secret.
- `store_id` in local config is a default context, not security.
- API still enforces user role and store access.
- Device config changes require admin/operator access on Windows.
- Device config changes require admin/operator access on the POS machine.

Platform values:

- `windows`
- `macos`
- `linux`

## 5. Platform Packaging

| Platform | Autostart | Device bridge notes | Preferred shell |
|---|---|---|---|
| Windows | Startup folder, registry run key, scheduled task, installer option. | WebView2, ESC/POS printer, cash drawer via printer/USB/serial. | WebView2 if Windows-only; Tauri/Electron if cross-platform. |
| macOS | LaunchAgent/Login Items. | Printer via CUPS/system print, USB/serial permissions may require signing/notarization. | Tauri/Electron. |
| Linux | `.desktop` autostart, systemd user service. | CUPS, udev rules for USB/serial devices, ESC/POS. | Tauri/Electron. |

Cross-platform rule:

- Keep web cashier identical.
- Platform-specific code only lives in the shell/device bridge.
- The bridge exposes the same JavaScript API to the web app on all platforms.

## 6. Staff Clock On POS

Primary attendance device is POS/Kiosk.

Required flow:

1. Cashier/manager taps "员工打卡" inside POS.
2. Staff selects name or enters/scans staff code.
3. Staff confirms with PIN/QR/code.
4. UI shows staff, store, last event, current status and today's shift.
5. Staff taps:
   - 上班打卡
   - 下班打卡
   - 开始休息
   - 结束休息
6. API writes `attendance_logs`:
   - `source = pos`
   - `device_id = desktop POS device_id`
   - `staff_id`
   - `store_id`
   - `event_type`
   - `event_at`

Fallback:

- `/m/clock` can remain for phone backup.
- Fallback mobile writes `attendance_logs.source = mobile`.
- Manager can identify suspicious/mobile records in attendance review.

## 7. Printing and Receipt

Browser runtime:

- Can use browser print/share as fallback.

Desktop runtime:

- Uses native bridge for receipt printer.
- Web cashier sends a print payload to desktop shell.
- Desktop shell formats or forwards to printer.
- Receipt payload should include order id/order no, store, cashier, customer,
  item lines, discounts, GST, payments, total and QR/share link when available.

Do not let the printer bridge calculate totals. It prints API/web totals.

## 8. Offline and Network

Minimum first version:

- Online-only checkout.
- Clear network status.
- Prevent closing bill when API is unreachable.
- Allow staff clock queue only if simple and auditable.

Later version:

- Local queue for clock events.
- Local queue for draft orders only, not closed paid bills unless a full sync
  conflict strategy is designed.
- Queue UI must show pending/synced/failed states.

Rule: member card balance, payment posting and closed bills should be online
until offline accounting is deliberately designed.

## 9. Security

- Desktop app should allowlist only Salon OS domains.
- Secrets stay server-side. Do not ship `JWT_SECRET`, `INGEST_SECRET`,
  `MRRJ_SYNC_SECRET`, MRRJ credentials or Cloudflare tokens in the desktop app.
- User still logs in normally.
- Session cookie is managed by WebView2.
- Device id is for audit/context, not authentication by itself.
- POS staff clock still requires staff PIN/QR/code.

## 10. Build Order

1. Keep `/cashier` working as normal web.
2. Add POS staff clock entry in web cashier.
3. Add target `/cashier/clock` or cashier modal.
4. Choose shell:
   - WebView2 if Windows-only deployment is enough.
   - Tauri/Electron if macOS/Linux support is required.
5. Build desktop shell that loads the same `/cashier`.
6. Add app autostart and window/kiosk behavior.
7. Add hardware acceleration and keep-awake settings.
8. Add `device_id` local config and heartbeat.
9. Add receipt printer bridge.
10. Add cash drawer bridge if needed.
11. Add installer/autostart deployment per platform.
12. Add optional offline clock queue.

## 11. Open Decisions

- Staff confirmation method: PIN, QR, staff code, or mixed.
- Receipt printer model and command format.
- Cash drawer interface: printer kick, USB, serial or none.
- Whether POS should run fullscreen kiosk or normal locked window.
- Desktop shell choice: WebView2-only, Tauri or Electron.
- Packaging: MSIX/ClickOnce/installer on Windows, DMG/pkg on macOS, AppImage/deb/rpm on Linux.
- Whether store default comes from device config, login scope, or both.
