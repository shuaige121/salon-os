# A5 Deliverables · Bills + Reports · 2026-04-22

Execution agent: **A5** (Claude Opus 4.7, 1M). Branch:
`feat/a5-bills-reports`. Upstream foundation: A1 · `master`
(`contracts/FOUNDATION-DELIVERABLES.md`).

Scope source-of-truth: the task brief (docs/MRRJ-REFERENCE.md §2 · §3,
docs/MASTER-PLAN.md §10 · §13, mrrj-migration `docs/BUSINESS-RULES.md`
`v_employee_pnl_3y`).

---

## 1. Pages shipped

All under `web/src/app/[locale]/(web)/`. Both `zh-CN` + `en` locales work.

| Route | Kind | Purpose |
|---|---|---|
| `/bills` | `page.tsx` (Server) + `bills-client.tsx` (Client) | Unified bill ledger. 7 tabs (all / consume / topup / open_card / package_sale / card_refund / voucher). Filters: date-range, store, employee, payment method, amount min/max, orderSn fuzzy search. 100 rows/page, cursor-style next/prev. Refund rows = soft red; pre-06:00 rows = soft warn. `font-mono tabular-nums` amounts; negatives red. |
| `/bills/[sn]` | Server component | Full bill detail. Header (orderSn + type badge + audit badge + createTime). Customer card (walk-in vs member). Store + service/settler card. Line items table. Payment split chips (每 `paymentItem` 一个). Collapsed `extension` JSON. Refund back-link (if `refundOfOrderSn`). Print / Void action buttons (display-only). |
| `/reports` | Server | 307 redirect to `/reports/pnl`. |
| `/reports/` (layout) | Server | Left sub-menu (`reports-submenu.tsx`). |
| `/reports/pnl` | Server + `pnl-client.tsx` | ⭐ Employee P&L — 80 rows, sorted `profit3yCents DESC`, formula exactly per `BUSINESS-RULES.md` (monthlyTotalCost = base + $2000 + nationality_overhead; profit3y = serviceRevenue − monthlyTotalCost × 36; **no `+ createAmount`**). Columns: 员工 · 国籍 · **serviceCountConsume** · 服务营收 · 月底薪 · 月成本 · 3y est · profit3y · refundTouches. Loss rows get soft-red background. Filters: nationality, store, hasSalary toggle. Mobile: card list. |
| `/reports/rfm` | Server + `rfm-client.tsx` | Pie chart (Recharts) over 8 RFM buckets (Champion / Loyal / Regular / New / AtRisk / Lost / Dead / Others) with token-aware colours. Table below with count / avg balance / avg consume. Each row has "View members" link that passes `?rfm=<bucket>` to `/members`. |
| `/reports/store-pnl` | Server + `store-pnl-client.tsx` | 16-store grouped bar chart (gross + net) + detail table. Stores with `activeDays < 500` flagged with "Maybe closed" badge and greyed row. |
| `/reports/audit` | Server + `audit-client.tsx` | 4 expandable sections: Early-morning refunds (183), Consume-amount mismatch (3,380), Consume-count mismatch (917), Payment-method variants (28). Each has summary card, details table, "Showing first N of total" footer. |

## 2. Library additions

| Path | Purpose |
|---|---|
| `web/src/lib/fixtures/types.ts` | Domain types — `Order`, `EmployeePnlRow`, `RfmSegment`, `StorePnlRow`, audit findings, `Nationality`, `OrderType`, `AuditStatus`, `PaymentMethod`. Amounts in **cents** (BIGINT-ish number). |
| `web/src/lib/fixtures/format.ts` | Money/date formatters + seeded PRNG (Mulberry32) + `pick` / `weighted` helpers. |
| `web/src/lib/fixtures/orders.ts` | 500 deterministic orders (~200 days span) + option lists. `STORE_OPTIONS`, `EMPLOYEE_OPTIONS`, `PAYMENT_METHOD_OPTIONS`, `findOrder(sn)`. |
| `web/src/lib/fixtures/reports.ts` | 80 employee P&L rows + 8 RFM segments + 16 store P&L rows. |
| `web/src/lib/fixtures/audit.ts` | 100 early refunds + 100 consume-amount + 100 consume-count + 28 payment variants. `AUDIT_TOTALS` captures real totals (183 / 3380 / 917 / 28) so the UI header shows the real counts. |

All fixtures wrapped in SWR (`useSWR('key', fetchFn)`) so downstream agents swap
`fetchFn` for a real HTTP call without touching the table / chart code.

## 3. i18n

Two new namespaces in **both** `messages/zh-CN.json` and `messages/en.json`:

- `bills.*` — tabs, filters, columns, audit labels, pagination, detail.
- `reports.*` — menu, pnl, rfm, storePnl, audit sections + columns.

Non-glossary copy only; specialists can translate without mrrj glossary. No
changes to existing `common.*` / `nav.*` — A1 namespace boundaries respected.

## 4. Chart library

`recharts@^3.8` chosen over Tremor because it composes well with Tailwind 4
custom tokens. Components used:

- `PieChart` for RFM — colours via `var(--color-primary)` mixed with
  `--color-accent` / `--color-warn` / `--color-danger` / `--color-muted`.
- `BarChart` for store P&L — gross (accent) + net (primary) grouped bars.
- `ResponsiveContainer` handles responsive sizing; a benign "width(-1)"
  warning appears during SSR hydration (no functional impact — chart renders
  correctly on client).

Tooltips styled with `background: var(--color-surface-elev)`, `border:
1px solid var(--color-border)`, `border-radius: 0.75rem`. No grid axis cross
hairs (cleaner with Claude look).

## 5. Design-system adherence

- Buttons `rounded-xl` (untouched); outline variant uses `border-border`.
- Cards `rounded-lg shadow-sm border`.
- Inputs `rounded-sm` — `<select>` uses identical classes (no shadcn Select
  primitive was shipped by A1 — falling back to native `<select>` avoids
  adding `@radix-ui/react-select`).
- Money uses `font-mono tabular-nums`; negatives `text-danger`.
- Loss rows (profit3y < 0 / refund rows / voucher rows) get soft-tinted
  backgrounds via `color-mix(in oklch, var(--color-danger) 6%, ...)` so it
  reads warm rather than alarming.

## 6. Verification (all green)

```bash
cd web

# 1. Typecheck
pnpm typecheck           # → clean (0 errors)

# 2. Production build
pnpm build               # → all routes compile; first-load JS stats:
                         #   /zh-CN/bills            147 kB
                         #   /zh-CN/bills/[sn]       116 kB
                         #   /zh-CN/reports/pnl      145 kB
                         #   /zh-CN/reports/rfm      247 kB  (recharts)
                         #   /zh-CN/reports/store-pnl 244 kB (recharts)
                         #   /zh-CN/reports/audit    144 kB
                         #   shared baseline          102 kB

# 3. Dev server smoke
pnpm dev &
curl --cookie salon_os_session=1 -o /dev/null -w "%{http_code}\n" \
  http://localhost:3000/zh-CN/bills             # 200
  http://localhost:3000/zh-CN/bills/Z2025...    # 200 (real detail)
  http://localhost:3000/zh-CN/bills/NOPE        # 200 (not-found UI)
  http://localhost:3000/zh-CN/reports           # 307 → /reports/pnl
  http://localhost:3000/zh-CN/reports/pnl       # 200
  http://localhost:3000/zh-CN/reports/rfm       # 200
  http://localhost:3000/zh-CN/reports/store-pnl # 200
  http://localhost:3000/zh-CN/reports/audit     # 200
  http://localhost:3000/en/bills                # 200
  http://localhost:3000/en/reports/pnl          # 200
  http://localhost:3000/zh-CN/demo              # 200 (A1 regression)

# 4. Worker dry-run deploy
pnpm deploy:dry          # wrangler deploy --dry-run — PASS
                         # Worker bundle 6.4 MB / gzip 1.27 MB
                         # (vs A1 baseline 5.4 MB / 1.0 MB — delta from recharts)
```

## 7. Tech debt / assumptions

1. **Recharts bundle size** — recharts ships ~85 kB gzipped to the client.
   Only `/reports/rfm` and `/reports/store-pnl` import it, so it's code-split
   (247 kB / 244 kB first-load vs 145 kB for pnl without charts). Swappable
   for `@tremor/react` if polish > size, or lazy-load behind a `dynamic(...,
   { ssr: false })` barrier later.
2. **Native `<select>` in filter bars** — A1 did not ship a `Select`
   primitive. Rather than pull `@radix-ui/react-select` unilaterally, I
   styled native `<select>` with the same `rounded-sm border border-border
   bg-surface-elev` pattern as `Input`. Swap-in later is mechanical.
3. **RFM + audit totals are mock** — real numbers will come from
   `v_rfm_segments` + `audit_findings` table in D1. The UI already reads
   `AUDIT_TOTALS.earlyRefunds = 183` etc. which match Joe's dashboard so the
   layout is aligned; the table shows first 100 rows of a larger set.
4. **`profit3y` formula uses seed salary when `monthlyBase === null`**
   (assumes $2000 so cost shows ≥ 0 for every row). Real implementation
   should short-circuit "no salary → 3y estimate is a ±" caveat on the UI.
   Current UI shows `—` in the `monthlyBase` column but still runs the 3y
   projection.
5. **`recharts@3.8` + edge runtime** — tested via `wrangler deploy --dry-run`
   bundles OK. Full SSR hydration on an actual CF Worker not yet verified
   live (dry-run only). Should be fine (recharts is pure React + D3 math)
   but flag if anything breaks post-deploy.
6. **No date-range calendar picker** — task mentioned "shadcn DateRange" but
   A1 didn't ship shadcn Popover / Calendar / RangePicker. I used native
   `<input type="date">` for start/end with the same styling; swap-in when
   A1 or a later contract adds `Calendar`.
7. **Print / Void / View original buttons in bill detail are display-only**
   — real POS flow ships in A2 cashier + API.
8. **Employee P&L `hasSalary` default OFF** — so loss rows visible for *all*
   employees (most data is salary-less, which mirrors the dashboard).
   Toggle on to focus on rows with salary recorded.

## 8. Files changed

```
A web/src/app/[locale]/(web)/bills/bills-client.tsx
M web/src/app/[locale]/(web)/bills/page.tsx
A web/src/app/[locale]/(web)/bills/[sn]/page.tsx
M web/src/app/[locale]/(web)/reports/page.tsx
A web/src/app/[locale]/(web)/reports/layout.tsx
A web/src/app/[locale]/(web)/reports/reports-submenu.tsx
A web/src/app/[locale]/(web)/reports/pnl/page.tsx
A web/src/app/[locale]/(web)/reports/pnl/pnl-client.tsx
A web/src/app/[locale]/(web)/reports/rfm/page.tsx
A web/src/app/[locale]/(web)/reports/rfm/rfm-client.tsx
A web/src/app/[locale]/(web)/reports/store-pnl/page.tsx
A web/src/app/[locale]/(web)/reports/store-pnl/store-pnl-client.tsx
A web/src/app/[locale]/(web)/reports/audit/page.tsx
A web/src/app/[locale]/(web)/reports/audit/audit-client.tsx
A web/src/lib/fixtures/types.ts
A web/src/lib/fixtures/format.ts
A web/src/lib/fixtures/orders.ts
A web/src/lib/fixtures/reports.ts
A web/src/lib/fixtures/audit.ts
M web/messages/zh-CN.json
M web/messages/en.json
M web/package.json              (+ recharts, + swr)
M pnpm-lock.yaml
A contracts/A5-DELIVERABLES.md
```

No changes to `api/`, `docs/`, `shared/`, `.gitignore`, or other agents'
namespaces. All foundation files untouched.
