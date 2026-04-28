# Salon OS Fake Data Inventory - 2026-04-28

Status: production business pages remain locked by `web/src/middleware.ts`.
Public production only allows login, change-password, 403, and system-paused.

## Current Result

- App Router pages: 99 under `web/src/app/[locale]`.
- Active app/components scan for production mock imports: clean.
- Command used: `rg "@/lib/fixtures|@/lib/mocks|sig=stub|mockAttendance|STAFF_FIXTURES" 'web/src/app/[locale]/(web)' web/src/components --glob '*.tsx'`.
- Result: no active app/component matches.
- Remaining fixture files still exist under `web/src/lib/fixtures/**` and `web/src/lib/mocks/**`, but are not imported by active pages/components after this pass.
- Legitimate `localStorage` remains in theme/skin helpers. Business local mock stores were removed or disabled from active pages.

## What Is Real Now

- Auth/session: real API login, HttpOnly JWT cookie, first-login password-change temporary session.
- Dashboard: live `/api/stats` and tenant summary.
- POS main flow: live catalog, staff list, customer search, order create, payment create, order close, server order number receipt.
- POS QR attendance: server-issued short-lived ticket, employee mobile clock, device/browser/GPS/IP capture, anomaly rows.
- Members: live list/detail and live create member dialog.
- Bills: live order list/detail.
- Staff: live list/detail, live attendance aggregate, live anomaly review.
- Reports: live revenue report group modes and live staff performance/commission/attendance reports.
- Settings: stores, services, payment methods, entities/brands/GST/opening-hours are read from live API or explicitly read-only.

## Explicitly Not Connected

These pages are intentionally converted to “not connected yet” placeholders so they no longer pretend fake data is real:

- Admin coupons/gifts issue flows.
- Cashier discount/coupon/gift subflows.
- Complaints.
- WhatsApp/WA.
- Schemes/card/coupon/gift/points/commission.
- Payroll/CPF/staff-cost/department/threshold/price-strategy style settings that still need real settings APIs.
- P&L, GST/F5, CPF/IR8A, RFM, customer balance/retention/overview, store P&L, audit/compliance reports that still need real backends.

## Guardrails

- `web/test/unit/production-lock.test.ts` keeps production locked while mock/fixture risk exists.
- `web/test/unit/page-routes.test.ts` imports all 99 page routes.
- `web/test/e2e/local-real-ops.spec.ts` is the local real-operation gate. It only runs with `LOCAL_REAL_OPS=1`.

## Release Rule

Do not remove `system-paused` until:

1. Every visible page is either live, intentionally hidden, or clearly marked not connected.
2. Windows POS shell/installer exists and POS terminal binding is tested.
3. Payroll/attendance deduction flow is wired through shifts, approved attendance, payroll runs, and locked source records.
4. Production E2E passes against the real domain after unlock.
