# Salon OS Bug And Fix Plan - 2026-04-28

This file lists what was found, what was fixed in this pass, and what still blocks production unlock.

## Verified Fixed

1. Public API header spoofing
   - Active lean API now resolves identity only from a signed JWT in `Authorization: Bearer` or `salon_os_session`.
   - Public `x-user-*` headers are no longer trusted.
   - RBAC regression tests cover spoofed owner headers.

2. First-login password policy
   - Initial-password users receive a short-lived `purpose=password-change` session.
   - Business APIs reject temp sessions with `PASSWORD_CHANGE_REQUIRED`.
   - New password cannot be too short, `000000`, or same as current.

3. POS checkout persistence
   - `/cashier` now loads live catalog/staff/customers.
   - Payment creates order, payment row, close row, and receipt from server order number.

4. QR attendance foundation
   - POS mints server ticket through `/api/attendance/qr-ticket`.
   - Employee mobile scan posts to `/api/mobile/clock`.
   - Backend derives staff from the logged-in session, not request body.
   - Tickets are short-lived and one-time.
   - Device fingerprint, browser info, GPS, IP, confidence and anomaly rows are persisted.
   - Manager attendance screen shows and resolves anomalies.
   - Fixed POS QR default store bug: no hardcoded `st_001`; backend defaults to logged-in store.

5. Local/dev correctness
   - Development CSP allows `unsafe-eval` only in `NODE_ENV=development`; production CSP still blocks it.
   - Local HTTP auth cookies no longer force `Secure`; HTTPS/production cookies still do.

6. Fake-data cleanup
   - Active app/components no longer import `@/lib/fixtures` or `@/lib/mocks`.
   - Fake modules were either converted to live API usage or clear “not connected” placeholders.

7. POS terminal native shell foundation
   - Added `pos-shell/` Windows WebView2 shell project.
   - Native bridge exposes `window.salonPOS` for device fingerprint, Wi-Fi/Bluetooth snapshots, DPAPI terminal secret storage, and Windows autostart.
   - Added `pos_terminals` schema, registration, heartbeat, and terminal-secret validation for attendance QR ticket issue.
   - Added Windows GitHub Actions workflow that builds `pos-shell/dist/SalonOS-POS-Setup.exe` on a Windows runner.

8. Attendance-to-payroll first pass
   - `attendance_days` now matches published shifts and calculates scheduled/worked/break/late/early-leave/OT/unpaid minutes.
   - Payroll items now include attendance summaries and deductions.
   - Monthly late deduction is `$1/min`, capped at `$60`; early leave/unpaid absence are pro-rated from base salary.
   - Payroll lock blocks unresolved incomplete attendance/open anomalies, then locks attendance days and marks commission entries payrolled.

## Verification

- `pnpm -C web typecheck`: pass.
- `pnpm -C api typecheck`: pass.
- `pnpm -C web test:unit`: pass, 8 files / 238 tests.
- `pnpm -C api test:unit`: pass, 4 files / 12 tests.
- `git diff --check`: pass.
- `LOCAL_REAL_OPS=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 PLAYWRIGHT_SKIP_WEBSERVER=1 pnpm -C web exec playwright test test/e2e/local-real-ops.spec.ts --project=chromium --reporter=list`: pass, 1 test / 3.8 min.
- GitHub main workflow `25029024316`: pass, lint/typecheck/unit + Playwright e2e.
- GitHub POS Windows Installer workflow `25028245388`: pass, artifact `SalonOS-POS-Setup`.

## Local Real-Operation Coverage

The Playwright local gate completed:

- Owner login.
- Live member creation through UI and API.
- Live POS service sale: add service, assign staff, cash payment, close order, receipt.
- POS QR ticket issue.
- Employee login on separate browser context.
- Employee mobile clock through ticket URL with device/GPS/browser evidence.
- Manager/owner attendance anomaly review page.
- Page sweep across current App Router routes, including auth, mobile, business, settings, reports, placeholders and redirects.

## Remaining Blockers

1. Windows POS installer is built, but not field-accepted on real POS hardware.
   - GitHub Actions produced the `SalonOS-POS-Setup` artifact.
   - This Linux machine still cannot produce the `.exe` locally because it has no `dotnet`, PowerShell, or NSIS.
   - Remaining native bridges after installer: printer/cash drawer/scanner integration.

2. Attendance-to-payroll automation is usable as a first pass, but not final payroll compliance.
   - Implemented published shift matching, late/early/absence calculation, monthly late cap, payroll source locking.
   - Still missing payslip export, bank payment export, CPF/IR8A production-grade export, and correction-after-lock adjustment UX.

3. Several modules are intentionally placeholders.
   - Complaints, WA, schemes, admin coupon/gift issue, discount/coupon/gift POS subflows, CPF/IR8A/GST/F5/P&L/RFM reports, payroll settings.

4. Old modular API tests are stale.
   - Forced all-test command still fails because many legacy tests expect old tables (`org_entities`, `sys_roles`, `txn_orders`) and an external ingest fixture path.
   - Active `api/src/index.ts` mounts lean routes; default API test config covers the active lean route set.
   - Next cleanup should archive or rewrite stale tests so “all tests” means active product tests only.

5. Production is still intentionally locked.
   - Business pages redirect to `/zh-CN/system-paused`.
   - Unlock only after Windows POS and payroll/attendance release gates are complete.

6. Dependency security alerts remain open.
   - GitHub Dependabot currently reports open npm alerts in root `pnpm-lock.yaml` and the legacy `workers/pnpm-lock.yaml`.
   - Root `pnpm audit --audit-level moderate` reports 4 moderate dev/build-chain issues: `esbuild`, `vite`, `postcss`, and `fast-xml-parser`.
   - `workers/pnpm-lock.yaml` is a legacy migration workspace, not mounted by the active Salon OS app, but it still triggers high `undici` alerts.
   - A direct dependency upgrade attempt was blocked by repeated npm registry timeouts, so this is left as a tracked next-pass security cleanup instead of leaving a half-updated lockfile.

## Next Fix Plan

1. Field-test the POS installer on Windows hardware and validate startup, terminal registration, Wi-Fi/Bluetooth snapshot, and QR ticket issue.
2. Add printer/cash drawer/scanner native bridges to `pos-shell`.
3. Fix dependency security alerts: upgrade or remove legacy `workers`, upgrade Vitest/Vite build-chain, and pin patched `postcss`/`fast-xml-parser`.
4. Build payroll correction UI and payslip/bank export.
5. Replace placeholder modules one by one with real APIs or hide them from nav.
6. Rewrite/remove stale modular API tests.
7. Run local real ops, then deploy, then production smoke after controlled unlock.
