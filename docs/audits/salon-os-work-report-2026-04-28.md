# Salon OS Work Report — 2026-04-28

This file consolidates the 2026-04-28 multi-pass cleanup, security, POS, and
attendance/payroll work into one report. It is intended as the single
upload-to-GitHub artifact summarizing the day's changes across the repo. For
narrower deep-dives see the companion files in this folder
(`salon-os-bugs-and-fix-plan-2026-04-28.md`,
`salon-os-page-by-page-review-2026-04-28.md`,
`fake-data-inventory-2026-04-28.md`) and the SOP set in `docs/sop/`.

## Headline

The repo is in a clean, locally-operable, CI-green state. Production business
pages are still intentionally locked behind `/zh-CN/system-paused` until the
Windows POS installer is field-accepted on real hardware and the remaining
placeholder modules are either wired or hidden. The day's work removed every
known fake-data path from production-facing pages, replaced spoofable identity
headers with signed-JWT-only identity, added a real POS terminal native shell
+ Windows installer pipeline, brought attendance through to a first-pass
payroll calculation, and added a Playwright local real-operation gate that
exercises the full end-to-end POS + QR clock flow.

## Live Production State (verified 2026-04-28 ~ 02:11 UTC)

- API health (`https://api.salonosg.com/health`) — `{"ok":true,"env":"production","schema":"lean-os"}`.
- Web (`https://salonosg.com/zh-CN/system-paused`) — 200, expected.
- Web business routes (`/zh-CN/dashboard`, etc.) — 307 → `/zh-CN/system-paused`, expected (lock is on).
- GitHub `main` workflow run `25030055753` — success (lint + typecheck + unit + Playwright e2e).
- GitHub `POS Windows Installer` workflow run `25028245388` — success, artifact `SalonOS-POS-Setup` (~65.9 MB, contains `SalonOS-POS-Setup.exe`).
- Working tree clean at `6a10a7e Document remaining security cleanup`.

## What Was Fixed (Verified)

1. Public API header spoofing — closed.
   - Active lean API resolves identity only from a signed JWT in
     `Authorization: Bearer` or the `salon_os_session` cookie.
   - Public `x-user-*` headers are no longer trusted.
   - RBAC unit tests cover spoofed-owner-header attempts.

2. First-login password policy — enforced.
   - Initial-password users get a short-lived
     `purpose=password-change` session.
   - Business APIs reject temp sessions with `PASSWORD_CHANGE_REQUIRED`.
   - New password cannot be too short, equal to `000000`, or equal to current.

3. POS checkout persistence — wired to live API.
   - `/cashier` loads live catalog/staff/customers.
   - Payment creates order, payment row, close row, and receipt from server-issued order number.

4. QR attendance foundation — wired end-to-end.
   - POS mints a server ticket via `/api/attendance/qr-ticket`.
   - Employee mobile scan posts to `/api/mobile/clock`.
   - Backend derives staff identity from the logged-in session, not the request body.
   - Tickets are short-lived and one-time.
   - Device fingerprint, browser info, GPS, IP, confidence, and anomaly rows are persisted.
   - Manager attendance page surfaces and resolves anomalies.
   - POS QR no longer hardcodes `st_001`; backend defaults to logged-in store.

5. Local/dev correctness — production CSP and cookies preserved.
   - Dev CSP allows `unsafe-eval` only when `NODE_ENV=development`. Production CSP still blocks it.
   - Local HTTP auth cookies no longer force `Secure`. HTTPS/production cookies still do.

6. Fake-data cleanup — production-facing pages no longer import mocks.
   - Active app/components no longer import `@/lib/fixtures` or `@/lib/mocks`.
   - Fake modules were either converted to live API usage or replaced with explicit
     "not connected" placeholders.
   - Remaining fixture/mock files exist only as legacy assets and are no longer referenced
     by active routes/components (verified by repo-wide grep).

7. POS terminal native shell + Windows installer — built.
   - New `pos-shell/` Windows WebView2 shell project.
   - Native bridge exposes `window.salonPOS` for device fingerprint, Wi-Fi/Bluetooth snapshots,
     DPAPI terminal-secret storage, and Windows autostart.
   - `pos_terminals` schema, registration, heartbeat, and terminal-secret validation feed
     attendance QR ticket issue.
   - GitHub Actions workflow `.github/workflows/pos-windows-installer.yml` produces
     `pos-shell/dist/SalonOS-POS-Setup.exe` on a Windows runner.
   - 2026-04-28 build: workflow run `25028245388` — success, artifact published.

8. Attendance → payroll first pass — operational.
   - `attendance_days` matches published shifts and computes
     scheduled / worked / break / late / early-leave / OT / unpaid minutes.
   - Payroll items now include attendance summaries and deductions.
   - Late deduction is `$1/min`, capped at `$60/month`. Early-leave and unpaid absence
     are pro-rated from base salary.
   - Payroll lock blocks unresolved incomplete attendance / open anomalies, then locks
     attendance days and marks commission entries as payrolled.

## Verification

- `pnpm -C web typecheck` — pass.
- `pnpm -C api typecheck` — pass.
- `pnpm -C web test:unit` — pass (8 files / 238 tests).
- `pnpm -C api test:unit` — pass (4 files / 12 tests).
- `git diff --check` — pass.
- `LOCAL_REAL_OPS=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 PLAYWRIGHT_SKIP_WEBSERVER=1 pnpm -C web exec playwright test test/e2e/local-real-ops.spec.ts --project=chromium --reporter=list`
  — pass (1 test / 3.8 min, full POS + QR clock flow).
- GitHub `main` workflow `25029024316` — success (lint + typecheck + unit + Playwright e2e).
- GitHub `main` workflow `25030055753` (latest, doc-only commit) — success.
- GitHub `POS Windows Installer` workflow `25028245388` — success.

## Local Real-Operation Coverage

`web/test/e2e/local-real-ops.spec.ts` (gated by `LOCAL_REAL_OPS=1`) drives a
single browser-side run that does, on the live local stack:

- Owner login.
- Live member creation through both UI and API.
- Live POS service sale: add service → assign staff → cash payment → close
  order → receipt with server-issued order number.
- POS QR ticket issue.
- Employee login in a separate browser context.
- Employee mobile clock through the ticket URL with device / GPS / browser
  evidence captured.
- Manager / owner attendance anomaly review page.
- Page sweep across the current App Router routes (auth, mobile, business,
  settings, reports, placeholders, redirects).

Other guardrails:

- `web/test/unit/production-lock.test.ts` keeps the production lock on while
  fixture/mock risk exists.
- `web/test/unit/page-routes.test.ts` imports all 99 page routes to fail fast
  on broken imports.

## Page Status (snapshot)

App Router currently has 99 `page.tsx` routes. Status by area:

| Area | Status |
| --- | --- |
| Root / auth (`/`, `/:locale`, `/login`, `/change-password`, `/403`, `/system-paused`) | Live / static |
| Mobile (`/m`, `/m/clock`) | Partial — clock works; history / payslip pending |
| Public customer (`/c`) | Not connected |
| Dashboard | Live |
| Demo (`/demo`) | Static design QA page |
| POS main (`/cashier`) | Live (catalog, cart, staff, payment, close, receipt, QR ticket) |
| POS subflows (`apply-discount`, `coupon-redeem`, `gift-redeem`) | Not connected |
| Bills | Live |
| Members | Live for list / detail / create — top-up / tags / points mutation pending |
| Staff | Partial — list / detail / reports / anomalies live; browser schedule / payroll pending |
| Admin users | Partial — list / create / reset live; deactivate / reactivate / detail pending |
| Admin coupon / gift | Not connected |
| Approvals | Not connected |
| Complaints | Not connected |
| WA | Not connected |
| Schemes | Not connected |
| Revenue reports | Live against `/api/reports/revenue` |
| Staff reports (`performance`, `commission`, `attendance`) | Live / partial; payroll report not connected |
| Compliance / advanced reports (`audit`, `cpf`, `ir8a`, `gst`, `gst/f5`, `pnl`, `pnl/entity`, `pnl/monthly`, `rfm`, customer balance / overview / retention, store P&L, staff payroll) | Not connected |
| Settings live / read-only (`brands`, `entities`, `gst`, `opening-hours`, `payment-methods`, `services`, `stores`) | Partial — live reads or explicit read-only; write APIs incomplete |
| Settings placeholders (`card-types`, `cost-guard`, `cpf`, `departments`, `discount-tiers`, `payroll`, `price-strategy`, `rates`, `roles`, `staff-costs`, `thresholds`) | Redirect / not connected |

Per-route detail: `docs/audits/salon-os-page-by-page-review-2026-04-28.md`.

## Day's Commits (Salon OS, 2026-04-28)

```
6a10a7e  Document remaining security cleanup
2a7083c  Gate retired production smoke tests
42d7f75  Fix Windows POS installer NSIS lookup
760cb2f  Prepare clean Salon OS POS and payroll release
```

`760cb2f` is the umbrella release commit (177 files, +7,406 / −13,263).
Headline child changes:

- API: `api/src/lean/routes.ts` (+1,942 lines) — JWT-only RBAC, payroll
  attendance integration, terminal validation, QR ticket issue, mobile clock.
- API tests: `api/test/unit/lean-smoke.test.ts` (+847 lines) covering the new
  surface.
- DB migrations: `0012_attendance_qr_device.sql`, `0013_pos_terminal_attendance_payroll.sql`.
- POS shell: `pos-shell/` (C# WebView2 shell, native bridge, NSIS installer,
  GitHub Actions workflow).
- Web: real-API rewrites of admin / cashier / complaints / WA / schemes
  placeholders that previously rendered fake data; `web/src/middleware.ts`
  cleanups.
- Test gates: `web/test/e2e/local-real-ops.spec.ts`, `web/test/unit/production-lock.test.ts`,
  `web/test/unit/page-routes.test.ts`.
- Docs: `docs/audits/*-2026-04-28.md`, `docs/qa/*-2026-04-28.md`,
  `docs/sop/*-2026-04-28.md` (role-by-role SOP draft set), updated
  `docs/ATTENDANCE-DESIGN.md` and `docs/lean-os/02-formulas.md`.

## Production-Lock Mechanism (so future sessions know where to flip it)

`web/src/middleware.ts`:

```ts
const PRODUCTION_BUSINESS_LOCK = process.env.APP_ENV === 'production';
const PRODUCTION_LOCK_ALLOWED_SEGMENTS = [
  '/login',
  '/change-password',
  '/system-paused',
  '/403'
];
```

While `APP_ENV=production`, every locale-stripped path that does not match an
allowed segment is redirected to `/<locale>/system-paused`. Unlocking
production is therefore a Cloudflare deploy-time decision (env var or allow
list change), not a code rewrite. The deliberate non-default of the gate is
the reason workflow runs are green even though the public domain still shows
the maintenance page — the lock is by design for the current cleanup window.

## Remaining Blockers Before Unlock

1. **Windows POS installer not field-accepted on real POS hardware.**
   - Installer (`SalonOS-POS-Setup.exe`) is built by the Windows runner and
     attached as workflow artifact.
   - Linux dev machine cannot produce the `.exe` locally (no `dotnet`,
     PowerShell, or NSIS).
   - Native bridges still missing after installer accept: printer / cash
     drawer / scanner integration.

2. **Attendance-to-payroll automation is first-pass, not final.**
   - Implemented: published-shift matching, late / early / unpaid absence
     calculation, monthly late cap, payroll source locking.
   - Still missing: payslip export, bank payment export, production-grade
     CPF / IR8A export, correction-after-lock UX.

3. **Several modules are intentionally placeholders.**
   - Complaints, WA, schemes, admin coupon / gift issue, discount /
     coupon / gift POS subflows, CPF / IR8A / GST / F5 / P&L / RFM
     reports, payroll settings.

4. **Old modular API tests are stale.**
   - The all-test command still fails because legacy tests expect old
     tables (`org_entities`, `sys_roles`, `txn_orders`) and an external
     ingest fixture path.
   - Active `api/src/index.ts` mounts lean routes; default API test
     config covers the active lean route set.
   - Cleanup path: archive or rewrite the stale tests so "all tests"
     means active product tests only.

5. **Production is intentionally locked.**
   - Business pages redirect to `/zh-CN/system-paused`.
   - Unlock when Windows POS hardware acceptance and payroll / attendance
     release gates are complete.

6. **Dependency security alerts remain open.**
   - GitHub Dependabot reports open npm alerts in root `pnpm-lock.yaml`
     and in legacy `workers/pnpm-lock.yaml`.
   - Root `pnpm audit --audit-level moderate` reports four moderate
     dev / build-chain issues: `esbuild`, `vite`, `postcss`,
     `fast-xml-parser`.
   - `workers/pnpm-lock.yaml` is a legacy migration workspace not mounted
     by the active app, but it still triggers high-severity `undici` alerts.
   - A direct upgrade attempt was blocked by repeated npm registry
     timeouts. Tracked as next-pass cleanup rather than landing a
     half-updated lockfile.

## Next Fix Plan

1. Field-test the POS installer on Windows hardware and validate startup,
   terminal registration, Wi-Fi / Bluetooth snapshot, and QR ticket issue.
2. Add printer / cash drawer / scanner native bridges to `pos-shell`.
3. Fix dependency security alerts: upgrade or remove legacy `workers/`,
   upgrade Vitest / Vite build-chain, pin patched
   `postcss` / `fast-xml-parser`.
4. Build payroll correction UI and payslip / bank export.
5. Replace placeholder modules one by one with real APIs, or hide them from
   nav.
6. Rewrite or remove stale modular API tests so "all tests" matches the
   active product surface.
7. Run local real-ops, then deploy, then production smoke after a controlled
   unlock (env var flip or allow-list edit in
   `web/src/middleware.ts`).

## Artifacts and Links

- POS Windows Installer workflow run: <https://github.com/shuaige121/salon-os/actions/runs/25028245388>
- Latest `main` CI run: <https://github.com/shuaige121/salon-os/actions/runs/25030055753>
- API health (live): <https://api.salonosg.com/health>
- Web (live, locked): <https://salonosg.com/zh-CN/system-paused>
- Companion docs (this folder):
  `salon-os-bugs-and-fix-plan-2026-04-28.md`,
  `salon-os-page-by-page-review-2026-04-28.md`,
  `fake-data-inventory-2026-04-28.md`.
- SOP set: `docs/sop/owner-boss-sop-zh-2026-04-28.md`,
  `docs/sop/finance-payroll-sop-zh-2026-04-28.md`,
  `docs/sop/store-manager-sop-zh-2026-04-28.md`,
  `docs/sop/cashier-pos-sop-zh-2026-04-28.md`,
  `docs/sop/employee-mobile-sop-zh-2026-04-28.md`,
  `docs/sop/admin-it-sop-zh-2026-04-28.md`.
- QA evidence: `docs/qa/real-operation-acceptance-2026-04-28.md`,
  `docs/qa/pos-windows-installer-2026-04-28.md`.
- Attendance-payroll automation note: `docs/planning/ATTENDANCE-PAYROLL-AUTOMATION-2026-04-28.md`.
