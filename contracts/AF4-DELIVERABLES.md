# AF4 Deliverables · Employee P&L Enhancements · 2026-04-22

Execution agent: **AF4** (Claude Opus 4.7, 1M context). Branch:
`feat/af4-pnl-enhancements`. Upstream: A5 · `master`
(`contracts/A5-DELIVERABLES.md`).

Scope source-of-truth: AF4 task brief + mrrj-migration
`docs/BUSINESS-RULES.md` (`v_employee_pnl_3y` formula).

---

## 1. Features shipped (4 / 4)

| # | Feature | Status | Files touched |
|---|---|---|---|
| 1 | Derive service revenue / refund counts from ORDERS fixture | done | `reports.ts`, `pnl-client.tsx` |
| 2 | Employee tenure (months) + active / inactive status | done | `reports.ts`, `pnl-client.tsx`, `messages/*.json` |
| 3 | Sortable columns (click `<th>` to toggle asc/desc) + status filter chip group | done | `pnl-client.tsx`, `messages/*.json` |
| 4 | Mobile card mode (no horizontal scroll) | done | `pnl-client.tsx` (status-tinted cards) |

## 2. Library additions

| Path | Additions |
|---|---|
| `web/src/lib/fixtures/reports.ts` | `EmployeePnlDerivedRow` (superset of `EmployeePnlRow` with `serviceCountAll`, `firstOrderDate`, `lastOrderDate`, `tenureMonths`, `status`, `hiredAt`), `EmployeeStatus` union, `computeEmployeeStatus()`, `computeTenureMonths()`, `aggregateOrdersByEmployee()`, `isRefundOrder()`, `buildEmployeePnlFromOrders()` (pure; injects `orders` + `nowMs` for testability). |
| `web/src/app/[locale]/(web)/reports/pnl/pnl-client.tsx` | `SortableTh` inner component, `sortValue()` dispatcher, `shortDate()` + `statusBadgeVariant()` helpers; `StatusFilter` + `SortKey` + `SortDir` unions. |

No changes to `types.ts`, `orders.ts`, `staff.ts`, `stores.ts`, `format.ts`,
`api/`, `docs/`, `shared/`, or any other agent's namespace (per task
constraint).

## 3. i18n keys added

All nested inside `reports.pnl.*` in **both** `messages/zh-CN.json` and
`messages/en.json`:

```
reports.pnl.columns.firstOrder
reports.pnl.columns.lastOrder
reports.pnl.columns.tenureMonths
reports.pnl.columns.status
reports.pnl.status_active
reports.pnl.status_inactive
reports.pnl.status_unknown
reports.pnl.filters.filter_status
reports.pnl.filters.status_all
```

9 new keys total. zh-CN uses the task-spec strings ("在职" / "已离职?" / "无制单" / "状态筛选"); en uses the "Active" / "Inactive?" / "No orders" / "Filter by status" forms.

## 4. Status rule (`computeEmployeeStatus`)

- `lastOrderDate` is null → `unknown`
- `now - lastOrderDate ≤ 30 × 86400 × 1000 ms` → `active`
- else → `inactive`

`nowMs` is injected so SSR snapshots stay deterministic for fixtures seeded
against the user-provided date (2026-04-22).

## 5. Tenure rule (`computeTenureMonths`)

- Uses `hiredAt` from `STAFF_FIXTURES` when the employee code matches
  (authoritative HR field)
- Falls back to `firstOrderDate` when HR data is absent
- Null when neither signal exists
- Divisor: `30.44 × 86400 × 1000` ms (per task spec)

## 6. Derive-from-orders semantics

When an employee has ≥ 1 matching order in `ORDERS`:

- `serviceCountConsume` ← count of `type === 'consume' && !isRefund`
- `serviceCountAll` ← count of `!isRefund`
- `serviceRevenueCents` ← sum of `paymentAmount` for `!isRefund`
- `refundTouches` ← count of `type === 'card_refund' || paymentAmount < 0`
- `profit3yCents` ← `serviceRevenueCents − estTotalCost3yCents` (cost formula
  unchanged; still uses BUSINESS-RULES.md coefficients)

When the employee has zero orders (most of EMPLOYEE_PNL — only E001..E020
overlap with ORDERS), the seeded values are retained so the page still
renders a populated table and the row gets `status = 'unknown'`.

## 7. Verification

```bash
cd /tmp/agent-af4/salon-os
pnpm install                 # no new deps
pnpm -F web typecheck        # PASS — 0 errors
pnpm -F web build            # PASS — /[locale]/reports/pnl = 8.9 kB (151 kB first-load)
                             # was 145 kB before AF4 — +6 kB for sort / status UI

pnpm -F web dev &            # smoke
# zh: 200, en: 200, bills regression: 200
curl -sL -b 'salon_os_session=1' -o /dev/null -w "%{http_code}\n" \
  http://localhost:3000/zh-CN/reports/pnl   # 200
  http://localhost:3000/en/reports/pnl      # 200
kill %1
```

## 8. Tech debt / assumptions

1. **ID-space mismatch** — `EMPLOYEE_PNL` spans E001..E060; `ORDERS.serviceEmployeeId` only populates E001..E020. So ~40 of 60 PnL rows fall back to seed-based revenue and end up with `status = 'unknown'`. When the real API replaces the fixture fetcher, every active employee will have matching orders → majority becomes `active` / `inactive`. No code change needed; the logic is already set up.
2. **STAFF_FIXTURES join also partial** — staff codes cover E001..E050; PnL covers E001..E060. 10 PnL rows will fall back to `firstOrderDate` for tenure (or null if they also have no orders). Again self-resolving when the API arrives.
3. **CNY bonus not applied in profit3y** — BUSINESS-RULES §"3 年估算" adds `+ cny_bonus_in_3y` but A5's `EMPLOYEE_PNL` seed didn't include that. AF4 preserves the A5 cost computation verbatim to keep the "only touch files allowed" constraint; a follow-up agent should reseed `EMPLOYEE_PNL` to include the CNY cross count × $5000 or switch to `v_employee_pnl_3y` when it's available.
4. **`unknown` status badge uses an inline color-mix override** since the shared `Badge` component only exposes default / success / danger / outline. Consider adding a `warn` variant to `components/ui/badge.tsx` so the inline style lives with the component.
5. **Status rule "在职" / "已离职?" copy includes a question mark** — matches the task spec verbatim ("可能离职"). Product may want to trim once the rule graduates from "possibly churned" to a hard signal.
6. **Mobile cards drop `firstOrder`** — kept `lastOrder` + tenure as the two most load-bearing activity signals. Sort order still applies (cards rerender in the sorted sequence), but headers aren't clickable on mobile (design decision — status / tenure / last-order are the three signals admins need at a glance).
7. **`monthlyBase` column removed from desktop** — was a display-only value already folded into `monthlyCost`. The AF4 task #4 sort contract (12 columns listed) doesn't mention it, and keeping all 13 would have pushed `min-w` past 1300 px.
8. **Not deployed** — per task spec (no wrangler deploy). Run `pnpm deploy:dry` before merging if you want a bundle sanity check.

## 9. Files changed

```
M web/src/lib/fixtures/reports.ts
M web/src/app/[locale]/(web)/reports/pnl/pnl-client.tsx
M web/messages/zh-CN.json
M web/messages/en.json
A contracts/AF4-DELIVERABLES.md
```

No deletes. Per task constraint: no changes to `types.ts`, `orders.ts`,
`staff.ts`, `stores.ts`, `format.ts`, `page.tsx` (pnl route),
`reports-submenu.tsx`, `reports/layout.tsx`, `api/*`, `docs/*`,
`shared/*`, or any other agent's page / namespace.
