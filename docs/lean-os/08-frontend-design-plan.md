# Frontend Design Plan

Source: design agent output generated from `06-design-agent-brief.md` and
`07-frontend-design-agent-prompt.md`. This file is design direction only; the
hard business contract remains `06-design-agent-brief.md`.

## 1. Visual Direction

Use an "operations command ledger" aesthetic: dense, calm, built for a real
Singapore multi-store salon operation, not generic SaaS.

Recommended palette:

- Warm ledger paper for surfaces.
- Charcoal ink for primary text.
- Muted brass for durable operational emphasis.
- SGD green for revenue/cash/member balance.
- Amber/red for risk, missing data, destructive actions and exceptions.
- CPF/payroll blue for statutory and payroll calculation areas.

Use color for status and risk, not decoration. Typography should emphasize
tabular numerals and clear labels for cents-to-SGD, basis-points-to-percent,
and Asia/Singapore timestamps.

## 2. Global Shell

Authenticated pages need a persistent context bar:

- Current role/session.
- Logout path.
- Store selector or explicit store scope label.
- Date or business-period filter when page is date-bound.
- Timezone hint where timestamps are important.

Navigation should group work by operator mental model:

- Workday: dashboard, appointments, attendance alerts.
- Cashier: POS, bills, refunds/voids, coupon/gift redeem.
- People: members/customers, staff, work passes.
- Payroll: commission, payroll, CPF/SDL/levy.
- Reports: revenue, P&L, staff, customer, GST, compliance, audit.
- Settings: stores, entities, users/roles, catalog, payment methods, rules.
- Admin: coupons, gifts, users, MRRJ sync.
- Mobile: staff clock.

Every long table requires search, filters, loading, empty, error,
permission-denied and export states where the contract requires export.
Exports must preserve the current filters.

Every money, payroll, staff, customer balance, attendance or permission mutation
must show an audit hint. Destructive, refund, void, manual override, clock fix,
balance adjustment, role change, payroll lock and commission approval actions
must require confirmation plus reason.

## 3. Page Clusters

### Auth

Routes: `/login`, `/change-password`, `/403`.

Must preserve login/password/remember/language/error states, password rule
hints, sign in, save password, back actions, and public/authenticated gates.

### Dashboard

Route: `/dashboard`.

Must show store/date scope, sales, appointments, unpaid bills, cash, card
balance changes, staff on shift and missing clocks.

Must preserve actions: new appointment, open cashier, daily report, clock page
and payroll alerts. All roles can access; staff sees own mini mode.

### Appointments

Routes: `/appointments`, `/appointments/new`, `/appointments/:id`.

Must show calendar, customer/walk-in, service, staff, time, duration, conflicts,
timeline and audit summary.

Must preserve actions: create, create and confirm, confirm, check in, cancel,
no-show, open cashier, complete and customer profile. Boss/manager/cashier can
operate; staff has own assigned read mode.

### Cashier, Orders and Cards

Routes: `/cashier`, cashier discount/coupon/gift redeem, `/orders` or `/bills`,
`/orders/:id` or `/bills/:sn`.

Cart lines must expose gross, discount, net, GST, total, assigned staff, member
card balance and payments. Member card/package UI must distinguish visible face
value from original gross paid and expected net settlement where the user has
finance permission.

Must preserve actions: add service, add product, apply discount, use member
card, take payment, save unpaid, void line, close bill, receipt, refund and
void. POS access is boss/manager/staff with POS scope; refund/void is
manager/finance/boss.

Bill detail and finance views must show payment settlement snapshots, value lot
source, package unit basis and refund basis when available. These are audit
facts, not decorative metrics.

### Customers and Members

Routes: `/customers`, `/customers/:id`, current UI aliases `/members`,
`/members/:id`.

Must show search, name, phone, home store, card balance, last visit, total spend
where allowed and status. Detail must show profile, notes, appointments, orders,
cards, card transactions and consent.
Finance/boss detail should also expose value lots and value movements for
original buy-in cost, bonus, package conversion and refund basis.

Must preserve actions: new, open profile, merge, edit, new appointment, open
cashier, issue card, adjust card balance, add note and export. Sensitive fields
and card adjustment remain gated.

### Staff, Attendance and Mobile

Routes: `/staff`, `/staff/:id`, `/attendance` or `/staff/attendance`, `/m`,
`/m/clock`.

Must show nationality, pass type/expiry, CPF status, employment terms, store
assignments, attendance, commission/payroll history and clock state.

Must preserve actions: edit, add term, add work pass, assign store, deactivate,
fix clock, approve OT/unpaid leave, clock in, clock out, start break and end
break. Boss/finance/manager/payroll get scoped access; staff gets own limited
access.

### Commission and Payroll

Routes: `/commission`, `/payroll`, `/payroll/:id`, plus current scheme/report
aliases.

Commission must show base, rule, rate or fixed amount, split, amount and status.
Payroll must show gross, net, employee CPF, employer CPF, SDL, foreign worker
levy, company cost, boss actual staff cost, attendance summary and commission
summary. The boss actual cost view must be visually separate from the employee
payslip because it can include quota credit/consumption, benefits and overhead
that are not part of net pay.

Must preserve actions: recalculate, approve, new/duplicate/end/test rule, new
payroll run, add adjustment, approve, immutable lock, mark paid, exports and
payslips. Boss/finance/payroll/accountant gates apply.

### Reports

Routes: revenue, P&L, customer, staff, GST/F5, CPF/SDL, IR8A and audit reports.

Must preserve filters, exports and drilldowns to bill, store, staff, service,
payroll and member records. Audit report must preserve actor, action, subject,
store and date search.

Boss/finance/manager get scoped access; sensitive finance-only pages stay
finance-only where specified.

### Schemes, Settings, Admin and Ops

Routes: `/schemes/*`, `/settings/*`, `/admin/*`, `/wa/*`, `/complaints/*`,
`/inventory`, `/notify`, `/share`, `/c`.

Must preserve setup CRUD, issue/archive/import/opening-hours/threshold actions,
MRRJ sync refresh/dry-run/full-sync/open run/error views without secrets, WA
reply/broadcast/template actions, complaint status/SLA actions and inventory
stock actions.

Permissions must match `06-design-agent-brief.md`.

## 4. First Components and Patterns

- `ScopeBar`: role/session, store selector or scope label, business date or
  period, timezone hint.
- `LedgerTable`: sticky filters/search/export, status strips and
  permission-aware row actions.
- `MoneyBreakdownPanel`: cents-to-SGD display with required formula inputs.
- `AuditReasonDialog`: confirmation, reason, audit hint and destructive
  severity states.
- `PermissionGateState`: denied state with back-to-dashboard path and no hidden
  security assumptions.
- `CommandDrawer`: right-side drilldown for customer, order, staff, payroll or
  audit without losing table context.
- `MobileClockCard`: thumb-first clock in/out/start break/end break with
  current user, store, status, last event and shift.
- `CashierCart`: mobile-safe cart, staff per line, discount/member card/payment
  panels and receipt actions.

## 5. Red-Line Review Checklist

- Do not remove or rename required fields, pages, actions, links, permissions or
  audit prompts.
- Use only fields from the schema catalog; label derived metrics and cite source
  fields.
- Store-bound data must always show store selector or explicit store scope.
- Date-bound pages must show date or business-period filters.
- Money displays as SGD from integer cents.
- Rates display as percentages from basis points.
- UTC data displays in Asia/Singapore.
- Payroll lock is immutable; corrections use later payroll adjustments.
- Foreign worker levy is company cost only and never reduces net pay.
- MRRJ credentials and server secrets never appear in UI.
- Sidebar hiding is not security; API/store scope and row-level permission
  states must remain visible in design behavior.
