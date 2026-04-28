# Salon OS Page-By-Page Review - 2026-04-28

## Scope

- Current repo: `salon-os-v1_2`.
- App Router pages: 99 `page.tsx` files.
- Backend in use: `api/src/index.ts` mounts active lean Hono routes.
- Production state: business pages are locked to `/system-paused`.

## Review Method

1. Read active page/client/API code.
2. Scanned active app/components for fixture/mock imports.
3. Ran route import unit coverage for all pages.
4. Ran local Playwright real-operation gate:
   - login,
   - member create,
   - POS sale,
   - QR ticket,
   - employee clock,
   - manager anomaly review,
   - route sweep.

## Status Legend

- `Live`: backed by active lean API and covered by local operation or unit coverage.
- `Partial`: real backend exists, but business automation is incomplete.
- `Not connected`: page intentionally shows unavailable/placeholder state; no fake data presented as real.
- `Redirect/static`: redirects or static utility page.

## Page Status

| Area | Routes | Status |
| --- | --- | --- |
| Root/auth | `/`, `/:locale`, `/:locale/login`, `/:locale/change-password`, `/:locale/403`, `/:locale/system-paused` | Live / redirect/static |
| Mobile | `/:locale/m`, `/:locale/m/clock` | Partial: mobile clock works with QR ticket; history/payslip still pending |
| Public customer | `/:locale/c` | Not connected |
| Dashboard | `/:locale/dashboard` | Live |
| Demo | `/:locale/demo` | Static design QA page |
| Inventory/notify/share | `/:locale/inventory`, `/:locale/notify`, `/:locale/share` | Not connected |
| POS main | `/:locale/cashier` | Live for catalog, cart, staff assignment, payment, close, receipt, QR ticket |
| POS subflows | `/:locale/cashier/new/apply-discount`, `/coupon-redeem`, `/gift-redeem` | Not connected |
| Bills | `/:locale/bills`, `/:locale/bills/:sn` | Live |
| Members | `/:locale/members`, `/:locale/members/:id` | Live for list/detail/create; top-up/tags/points mutation still pending |
| Staff | `/:locale/staff`, `/:locale/staff/:id`, `/:locale/staff/attendance` | Partial/live: list/detail/reports/anomalies live; attendance-to-payroll backend first pass is tested; browser schedule/payroll workflow pending |
| Admin users | `/:locale/admin`, `/:locale/admin/users`, `/:locale/settings/users` | Partial: redirect/list/create/reset mostly live; deactivate/reactivate/detail contract cleanup pending |
| Admin coupon/gift | `/:locale/admin/coupons`, `/coupons/issue`, `/gifts`, `/gifts/new` | Not connected |
| Approvals | `/:locale/approvals` | Not connected |
| Complaints | `/:locale/complaints`, `/:locale/complaints/:id`, `/categories`, `/sla` | Not connected |
| WA | `/:locale/wa`, `/wa/broadcast`, `/wa/history`, `/wa/templates` | Not connected |
| Schemes | `/:locale/schemes`, `/card-type`, `/times-card`, `/commission`, `/integral`, `/coupon`, `/gift` | Not connected |
| Revenue reports | `/:locale/reports/revenue`, `/overview`, `/daily`, `/monthly`, `/by-store`, `/by-service`, `/by-staff`, `/payment-methods`, `/topup` | Live against `/api/reports/revenue` |
| Staff reports | `/:locale/reports/staff`, `/performance`, `/commission`, `/attendance` | Live/partial; payroll report not connected |
| Compliance/reports | `/reports/audit`, `/compliance/cpf`, `/compliance/ir8a`, `/customers/balance`, `/customers/overview`, `/customers/retention`, `/gst`, `/gst/f5`, `/pnl`, `/pnl/entity`, `/pnl/monthly`, `/rfm`, `/store-pnl`, `/staff/payroll` | Not connected |
| Report redirects | `/reports`, `/reports/cpf`, `/reports/ir8a`, `/reports/pnl/by-entity`, `/reports/pnl/by-store`, `/reports/pnl/staff-detail` | Redirect/static |
| Settings live/read-only | `/settings`, `/settings/brands`, `/settings/entities`, `/settings/gst`, `/settings/opening-hours`, `/settings/payment-methods`, `/settings/services`, `/settings/stores` | Partial: live reads or explicit read-only; write APIs still incomplete |
| Settings placeholders | `/settings/card-types`, `/settings/cost-guard`, `/settings/cpf`, `/settings/departments`, `/settings/discount-tiers`, `/settings/payroll`, `/settings/price-strategy`, `/settings/rates`, `/settings/roles`, `/settings/staff-costs`, `/settings/thresholds` | Redirect/static or not connected |

## Important Bugs Found During Page Testing

1. Development CSP blocked React hydration in `next dev`.
   - Fixed by allowing `unsafe-eval` only in `NODE_ENV=development`.
   - Production CSP still rejects `unsafe-eval`.

2. Local HTTP login cookie was not persisted.
   - Fixed by omitting `Secure` only for local HTTP dev.
   - Production/HTTPS cookies remain `Secure`.

3. POS QR defaulted to hardcoded `st_001`.
   - Fixed by omitting `store_id` unless provided, letting backend resolve the current session store.

4. CI still ran retired demo-account production smoke tests.
   - Fixed by making them explicit opt-in via `LEGACY_PRODUCTION_SMOKE=1`.
   - Current default CI smoke no longer depends on fake `boss/8888` accounts.

## Verification

- `pnpm -C web typecheck`: pass.
- `pnpm -C api typecheck`: pass.
- `pnpm -C web test:unit`: pass, 238 tests.
- `pnpm -C api test:unit`: pass, 12 active lean tests.
- `pnpm -C web test:e2e --reporter=list`: pass, 1 test / 10 explicitly skipped legacy or local-real gates.
- `LOCAL_REAL_OPS=1 ... local-real-ops.spec.ts`: pass, 1 test, 3.8 minutes.

## Verdict

The new version is cleaner and locally operable for the core Salon OS flow. It is not ready to unlock production business pages because several modules are still intentionally not connected, and Windows POS hardware acceptance plus full browser payroll E2E are still pending.
