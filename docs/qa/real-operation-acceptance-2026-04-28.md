# Salon OS Real Operation Acceptance - 2026-04-28

## Result

Local real-operation gate passed on 2026-04-28.

Command:

```bash
LOCAL_REAL_OPS=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 PLAYWRIGHT_SKIP_WEBSERVER=1 \
  pnpm -C web exec playwright test test/e2e/local-real-ops.spec.ts --project=chromium --reporter=list
```

Latest local real-operation result: `1 passed (3.8m)`.

Default CI/browser smoke result after retiring legacy demo-account production
smokes:

```bash
pnpm -C web test:e2e --reporter=list
```

Result: `1 passed, 10 skipped (2.4m)`.

The skipped tests are explicit opt-in gates:

- `LOCAL_REAL_OPS=1`: local full real-operation route sweep.
- `LEGACY_PRODUCTION_SMOKE=1`: retired production demo-account regression
  smoke from 2026-04-24.

## Environment

- API: `wrangler dev --local --port 8787`.
- Web: `next dev` on `127.0.0.1:3000`.
- Database: local D1 seeded with current lean schema plus local test staff/services/customers.
- Production D1 was not modified by this local test.

## Covered Operations

1. Owner login through real API.
2. Create a member from the UI.
3. POS sale from the UI:
   - add service,
   - assign serving staff,
   - cash payment,
   - order close,
   - receipt shows server order number.
4. POS QR ticket creation from the UI.
5. Employee mobile login in a separate browser context.
6. Employee opens QR ticket URL and clocks in.
7. Backend stores attendance log, QR ticket consumption, device binding, and anomaly.
8. Manager/owner attendance page displays anomaly evidence.
9. Route sweep opens current App Router pages, including placeholders and redirects, and rejects 5xx/application crash output.

## Not Covered Yet

- Windows installer field acceptance on a real POS terminal.
- Printer, cash drawer, barcode scanner, and Bluetooth peripheral integration.
- Production-domain E2E after business lock removal.
- First-login password-change browser flow in Playwright; covered by API/unit paths, but should be added as browser E2E.
- Full payroll browser cycle from published schedule to deductions, CPF/SDL, approval, lock, paid.
- Real complaint/WA/schemes/admin issue/report modules currently marked not connected.

## Release Rule

`system-paused` remains the production guard until:

1. Windows POS installer is installed and accepted on real POS hardware.
2. Attendance/payroll automation has browser E2E coverage for schedule to payroll lock.
3. Placeholder modules are hidden or backed by real APIs.
4. Local real-operation gate and production smoke both pass.
