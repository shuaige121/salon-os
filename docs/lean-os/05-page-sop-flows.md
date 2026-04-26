# Page, SOP and Flow Index

Purpose: one operational map for pages, employee SOP and business workflows.
The detailed field contract stays in [03-pages.md](./03-pages.md), database
fields stay in [01-database.md](./01-database.md), and formulas stay in
[02-formulas.md](./02-formulas.md).

This file answers: which page exists, who uses it, what buttons/links are on
it, which data it touches, and which staff workflow it belongs to.

## 1. Role Map

The web UI currently uses compact roles. The lean backend stores richer roles.
The API maps them at login.

| Web role | Backend roles | Scope |
|---|---|---|
| `boss` | `owner` | All stores, all entities, all settings, approvals, audit. |
| `finance` | `accountant`, `payroll_admin` | Reports, payroll, statutory, payment/audit, limited admin. |
| `manager` | `area_manager`, `store_manager` | Assigned stores, POS ops, staff ops, reports. |
| `staff` | `cashier`, `staff` | POS if allowed, own attendance, own commission/payroll, customer lookup. |

Rule: sidebar hiding is convenience only. API must enforce role and store scope.

## 2. Primary Navigation Pages

| Page | Route | Shows | Main buttons / links | Main tables / API | Permissions |
|---|---|---|---|---|---|
| Home redirect | `/:locale` | Redirect to dashboard after auth. | None. | Session cookie. | Authenticated. |
| Dashboard | `/dashboard` | Today sales, appointments, unpaid bills, staff attendance alerts, store selector. | New appointment, Open cashier, View reports, Clock page. | `stores`, `orders`, `payments`, `appointments`, `attendance_days`; `GET /api/dashboard`, live fallback `GET /api/stats`, `GET /api/tenant/summary`. | All roles; staff sees own mini dashboard. |
| Cashier POS | `/cashier` | Customer search, service/product picker, cart, staff assignment, discounts, card balance, payment panel. | Add service, Add product, Apply discount, Use member card, Take payment, Save unpaid, Void line, Print/Share receipt. | `customers`, `services`, `products`, `member_cards`, `orders`, `order_items`, `payments`, `card_transactions`, `commission_entries`. | `boss`, `manager`, `staff` with POS access. |
| Reports | `/reports` | Redirect to P&L default. | Submenu links. | Report APIs. | `boss`, `finance`, `manager`. |
| Members | `/members` | Member list, search, phone, balance, tags, last visit, LTV where allowed. | New member, Open profile, Export, Merge duplicate. | `customers`, `member_cards`, `orders`; `GET /api/members`. | All roles; sensitive phone/history/LTV gated. |
| Member detail | `/members/:id` | Profile, balance, cards, visits, notes, transaction history. | Edit, New appointment, Open cashier, Add note, Adjust card. | `customers`, `customer_notes`, `member_cards`, `card_transactions`, `orders`. | Manager+ for full history; staff limited lookup. |
| Staff | `/staff` | Staff directory, status, nationality, work pass, primary store. | New staff, Open profile, Export, filters. | `staff`, `staff_store_assignments`, `staff_work_passes`, `staff_employment_terms`; `GET /api/staff`. | `boss`, `finance`, `manager`. |
| Staff detail | `/staff/:id` | Personal profile, shifts, attendance, commission, salary, devices, audit. | Edit, Add term, Add work pass, Assign store, Deactivate, View payslip. | `staff`, `staff_employment_terms`, `staff_work_passes`, `attendance_days`, `commission_entries`, `payroll_items`. | Manager+ for assigned stores; staff own limited profile. |
| Staff attendance | `/staff/attendance` | Daily attendance board, missing clock, late/early/OT. | Fix clock, Approve OT, Approve unpaid leave, Export. | `attendance_logs`, `attendance_days`, `staff_shifts`, `leave_requests`. | `boss`, `finance`, `manager`; staff own read via mobile. |
| Inventory | `/inventory` | Product stock placeholder/current inventory shell. | Stock in, Stock out, Transfer, Count, Export. | `products`, inventory tables when enabled. | `boss`, `finance`, `manager`. |
| Bills | `/bills` | Bill list by date/store/status, customer, total, paid, payment method. | Open bill, New bill, Export, filters. | `orders`, `payments`, `customers`, `stores`. | All roles; row-level restrictions. |
| Bill detail | `/bills/:sn` | Bill lines, payments, receipt, refund/void status, audit hints. | Refund, Void, Print, Edit if open, Customer profile. | `orders`, `order_items`, `payments`, `refunds`, `audit_logs`. | Refund/void: `boss`, `finance`, `manager`; staff limited. |
| Schemes | `/schemes` | Redirect to card type. | Submenu links. | Scheme tables. | All roles can view relevant promos. |
| WhatsApp | `/wa` | Redirect to history. | Submenu links. | WA tables/fixtures until live. | `boss`, `finance`, `manager`. |
| Complaints | `/complaints` | Complaint list, SLA status, customer/staff target. | Open complaint, New category, SLA settings. | Complaint fixtures/tables when enabled. | `boss`, `finance`. |
| Notify | `/notify` | SMS/WhatsApp broadcast placeholder. | New campaign, templates, history. | Notify integration tables when enabled. | `boss`, `finance`, `manager`. |
| Share | `/share` | Shared content placeholder. | Upload, copy link, publish. | Share/content tables when enabled. | `boss`, `finance`, `manager`. |
| Settings | `/settings` | Settings landing and submenu. | Open settings module. | Settings APIs. | `boss`, `finance`, `manager`; each subpage has own gate. |
| Admin | `/admin` | Admin hub redirect/landing. | Coupons, Gifts, Users. | Admin APIs. | `boss`, `finance`. |
| 403 | `/403` | Permission denied explanation. | Back to dashboard. | Session role. | Public route, displayed after guard. |
| Demo | `/demo` | Design/demo components. | Component actions only. | Local demo data. | Internal only; not product-critical. |

## 3. Cashier Subpages

| Page | Route | Shows | Main actions | Data | Permissions |
|---|---|---|---|---|---|
| Apply discount | `/cashier/new/apply-discount` | Discount mode, reason, approval threshold. | Apply, request approval, cancel. | Discount settings, approval thresholds, cart snapshot. | POS access; manager/boss approval for high discount. |
| Coupon redeem | `/cashier/new/coupon-redeem` | Coupon code lookup, eligible customer/order, redemption status. | Search code, redeem, cancel. | Coupon templates, issued coupons, order/cart context. | POS access; create/edit coupon is finance-grade. |
| Gift redeem | `/cashier/new/gift-redeem` | Gift code lookup, stock/eligibility, customer/order context. | Search code, redeem, cancel. | Gift templates, issued gifts, order/cart context. | POS access; create/edit gift is finance-grade. |

## 4. Reports Pages

| Page | Route | Shows | Main links / actions | Data | Permissions |
|---|---|---|---|---|---|
| P&L staff | `/reports/pnl` | Staff profit contribution, revenue, cost, nationality/pass cost. | Filter, export, open staff. | `orders`, `order_items`, `staff`, payroll cost snapshots. | `boss`, `finance`, `manager`. |
| P&L entity | `/reports/pnl/entity` | Entity-level revenue/cost/P&L. | Filter, export. | `entities`, `stores`, `orders`, payroll/statutory costs. | `boss`, `finance`. |
| P&L monthly | `/reports/pnl/monthly` | Month trend. | Filter, export. | Monthly revenue/cost aggregates. | `boss`, `finance`, `manager`. |
| Store P&L | `/reports/store-pnl` | Store revenue, cost, contribution. | Open store, export. | `stores`, `orders`, `payments`, staff cost. | `boss`, `finance`, `manager` scoped. |
| Revenue overview | `/reports/revenue/overview` | Revenue KPIs and chart. | Filter, export. | `orders`, `order_items`, `payments`. | `boss`, `finance`, `manager`. |
| Daily revenue | `/reports/revenue/daily` | Daily sales by store/payment. | Open bill, export. | `orders`, `payments`, `refunds`. | `boss`, `finance`, `manager`. |
| Monthly revenue | `/reports/revenue/monthly` | Monthly sales trend. | Filter, export. | Revenue aggregates. | `boss`, `finance`, `manager`. |
| Revenue by store | `/reports/revenue/by-store` | Store ranking. | Open store report. | `stores`, `orders`, `payments`. | `boss`, `finance`, `manager` scoped. |
| Revenue by service | `/reports/revenue/by-service` | Service/project ranking. | Open service/order drilldown. | `services`, `order_items`. | `boss`, `finance`, `manager`. |
| Revenue by staff | `/reports/revenue/by-staff` | Staff sales ranking. | Open staff. | `staff`, `order_items`, `orders`. | `boss`, `finance`, `manager`. |
| Payment methods | `/reports/revenue/payment-methods` | Cash/PayNow/card/member-card split. | Export. | `payments`, `payment_methods`. | `boss`, `finance`, `manager`. |
| Top-up | `/reports/revenue/topup` | Member card top-up/open-card/package sales. | Export, open bill. | `orders`, `card_transactions`, `member_cards`. | `boss`, `finance`, `manager`. |
| RFM | `/reports/rfm` | Member segments and at-risk/lost members. | View members by bucket. | `customers`, `orders`, `member_cards`. | `boss`, `finance`, `manager`. |
| Customer overview | `/reports/customers/overview` | Members, active/inactive, spend profile. | Export, open members. | `customers`, `orders`, `member_cards`. | `boss`, `finance`, `manager`. |
| Customer retention | `/reports/customers/retention` | Cohorts and repeat visits. | Export. | `customers`, `orders`. | `boss`, `finance`, `manager`. |
| Customer balance | `/reports/customers/balance` | Member card liability and dormant balances. | Export, open member. | `member_cards`, `card_transactions`, `customers`. | `boss`, `finance`. |
| Staff performance | `/reports/staff/performance` | Staff services, revenue, productivity. | Open staff, export. | `staff`, `orders`, `order_items`. | `boss`, `finance`, `manager`. |
| Staff commission | `/reports/staff/commission` | Commission by staff/period/order. | Open order, export. | `commission_entries`, `orders`, `staff`. | `boss`, `finance`, `manager`; staff own view elsewhere. |
| Staff attendance | `/reports/staff/attendance` | Attendance summary, late, OT, missing clock. | Open staff, export. | `attendance_days`, `staff_shifts`. | `boss`, `finance`, `manager`. |
| Staff payroll | `/reports/staff/payroll` | Gross/net salary, CPF, SDL, levy, company cost, boss actual staff cost. | Open payroll, export. | `payroll_runs`, `payroll_items`, statutory calculation tables, staff cost rule version. | `boss`, `finance`. |
| GST | `/reports/gst` | Output tax, taxable sales, GST history. | Export, open F5. | `orders`, `payments`, GST settings. | `boss`, `finance`. |
| GST F5 | `/reports/gst/f5` | GST F5 line items. | Download draft. | GST calculation snapshot. | `boss`, `finance`. |
| CPF | `/reports/compliance/cpf` | CPF submission summary. | Export CPF/SDL. | `cpf_calculations`, `sdl_calculations`, `payroll_items`. | `boss`, `finance`. |
| IR8A | `/reports/compliance/ir8a` | IR8A annual income rows. | Export IR8A. | `payroll_items`, yearly tax snapshot. | `boss`, `finance`. |
| Audit | `/reports/audit` | Audit search by actor/action/subject/store/date. | Open subject, export. | `audit_logs`. | `boss`, `finance`; payroll audit for payroll admin. |

Redirect compatibility routes: `/reports/revenue`, `/reports/staff`,
`/reports/pnl/by-entity`, `/reports/pnl/by-store`, `/reports/pnl/staff-detail`,
`/reports/cpf`, `/reports/ir8a`.

## 5. Scheme Pages

| Page | Route | Shows | Main actions | Data | Permissions |
|---|---|---|---|---|---|
| Card type | `/schemes/card-type` | Stored value/member card templates. | New, edit, deactivate, duplicate. | `member_card_types`. | View all; write `boss`, `finance`. |
| Times card | `/schemes/times-card` | Package/times-card templates. | New, edit, deactivate. | `member_card_types`, package service rules. | View all; write `boss`, `finance`. |
| Commission | `/schemes/commission` | Commission rules, rates, effective dates. | New rule, duplicate, end rule, test. | `commission_rules`. | `boss`, `finance`; manager read. |
| Integral | `/schemes/integral` | Points/integral rules. | New, edit, deactivate. | Points settings when enabled. | `boss`, `finance`; manager read. |
| Coupon | `/schemes/coupon` | Coupon templates. | New, issue, edit, archive. | Coupon tables/API. | Read `boss`, `finance`, `manager`; write `boss`, `finance`. |
| Gift | `/schemes/gift` | Gift templates. | New, issue, edit, archive. | Gift tables/API. | Read `boss`, `finance`, `manager`; write `boss`, `finance`. |

## 6. Settings Pages

| Page | Route | Shows | Main actions | Data | Permissions |
|---|---|---|---|---|---|
| Stores | `/settings/stores` | Stores, addresses, status, entity. | New, edit, close store. | `stores`, `entities`. | `boss`, `finance`, `manager` scoped. |
| Entities | `/settings/entities` | Legal companies, UEN, GST/CPF references. | New, edit. | `entities`. | `boss`, `finance`. |
| Brands | `/settings/brands` | Brand/FB/WA account grouping. | New, edit. | Brand settings. | `boss`. |
| Users | `/settings/users` | Login users, roles, linked staff, store access. | New user, reset password, lock/unlock, assign stores. | `users`, `user_roles`, `user_store_access`. | `boss`, `finance`; owner role grant only boss. |
| Roles | `/settings/roles` | Role placeholder/legacy route. | Review role mapping. | Permissions table. | `boss`, `finance`. |
| Departments | `/settings/departments` | Departments/positions. | New, edit. | Department settings. | `boss`, `finance`, `manager`. |
| Services | `/settings/services` | Service catalog, duration, price, commission flag. | New service, edit, deactivate, import. | `service_categories`, `services`. | `boss`, `finance`, `manager`. |
| Card types | `/settings/card-types` | Card package setup. | New, edit, deactivate. | `member_card_types`. | `boss`, `finance`. |
| Payment methods | `/settings/payment-methods` | Cash, PayNow, card, member card, settlement entity. | New, edit, deactivate. | `payment_methods`. | `boss`, `finance`. |
| Opening hours | `/settings/opening-hours` | Weekly hours, breaks, holidays. | Edit hours, holiday override. | `store_opening_hours`, `store_holidays`. | `boss`, `finance`, `manager`. |
| Price strategy | `/settings/price-strategy` | Pricing rules/strategy. | New, edit. | Price settings. | `boss`, `finance`. |
| Discount tiers | `/settings/discount-tiers` | Discount thresholds and approval levels. | New, edit. | Discount settings. | `boss`. |
| GST | `/settings/gst` | GST registration/rate timeline. | Add rate, retire rate. | GST settings/rule versions. | `boss`, `finance`. |
| CPF | `/settings/cpf` | CPF rule settings. | Add version, test staff. | `payroll_rule_versions`, CPF tables. | `boss`, `finance`. |
| Payroll | `/settings/payroll` | Payroll periods, lock policy, OT/deduction settings. | New period, edit policy. | Payroll settings. | `boss`, `finance`. |
| Staff costs | `/settings/staff-costs` | Salary cost, levy assumptions, overheads. | Edit, test cost. | `staff_employment_terms`, `staff_work_passes`, cost settings. | `boss`, `finance`. |
| Thresholds | `/settings/thresholds` | Large bill, refund, discount approval thresholds. | Edit threshold. | Approval settings. | `boss`, `finance`. |
| Cost guard | `/settings/cost-guard` | Read-only cost risk guard. | Open thresholds. | Cost and threshold settings. | `boss`, `finance`. |
| Rates | `/settings/rates` | Legacy/settings route for rates. | Review. | Rate settings. | `boss`, `finance`. |

## 7. Admin, WA, Complaint and Public Pages

| Page | Route | Shows | Main actions | Data | Permissions |
|---|---|---|---|---|---|
| Admin coupons | `/admin/coupons` | Coupon admin list. | Create, issue, archive. | Coupon API/tables. | `boss`, `finance`. |
| Issue coupon | `/admin/coupons/issue` | Issue coupon form. | Issue to customer/store. | Coupon templates, customers. | `boss`, `finance`. |
| Admin gifts | `/admin/gifts` | Gift admin list. | Create, issue, archive. | Gift API/tables. | `boss`, `finance`. |
| New gift | `/admin/gifts/new` | Gift create form. | Save gift. | Gift templates. | `boss`, `finance`. |
| Admin users | `/admin/users` | User admin surface. | Reset password, lock, assign. | `users`, `user_roles`, `user_store_access`. | `boss`, `finance`. |
| WA history | `/wa/history` | Customer conversation history. | Reply, filter, open member. | WA conversation/message tables when live. | `boss`, `finance`, `manager`. |
| WA broadcast | `/wa/broadcast` | Broadcast composer. | Send, schedule, test. | WA templates/campaigns. | `boss`, `finance`, `manager`. |
| WA templates | `/wa/templates` | Message templates. | New, edit, archive. | WA template tables. | `boss`, `finance`, `manager`. |
| Complaint detail | `/complaints/:id` | Complaint timeline, target staff/customer, SLA. | Update status, add note. | Complaint tables/fixtures. | `boss`, `finance`. |
| Complaint categories | `/complaints/categories` | Complaint category setup. | New, edit. | Complaint category settings. | `boss`, `finance`. |
| Complaint SLA | `/complaints/sla` | SLA thresholds. | Edit SLA. | Complaint SLA settings. | `boss`, `finance`. |
| Mobile hub | `/m` | Staff mobile shortcuts. | Clock in/out, open POS/profile. | Session, staff status. | Authenticated staff. |
| Mobile clock | `/m/clock` | Current status, last event, shift. | Clock in, Clock out, Start break, End break. | `attendance_logs`, `staff_shifts`, `staff_store_assignments`; `POST /api/mobile/clock` or web proxy `POST /api/attendance/clock-in`. | Staff own account. |
| Customer portal | `/c` | Public customer shell placeholder. | Future booking/profile actions. | Public customer APIs when enabled. | Public; no staff data. |
| Change password | `/change-password` | Current/new/confirm password. | Save password, back to login. | `users.password_hash`, `users.password_changed_at`; `POST /api/auth/change-password`. | Authenticated. |
| Login | `/login` | Login name, password, language switch, error. | Sign in. | `users`, session cookie; `POST /api/auth/login`. | Public. |

## 8. Employee SOP

### 8.1 Daily Staff SOP

1. Staff opens `/m` or `/dashboard`.
2. Staff clocks in at `/m/clock`; system writes one `attendance_logs` row.
3. Staff checks own appointments from dashboard or manager tells assignment.
4. At service start, cashier opens `/cashier`, selects customer and service,
   then assigns service staff per line.
5. Staff finishes service; cashier takes payment and closes bill.
6. System creates `orders`, `order_items`, `payments`, card ledger if member
   card is used, and commission entries if eligible.
7. Staff clocks out or starts/ends break from `/m/clock`.
8. Staff can view own commission/payroll/profile from dashboard shortcuts.

Required audit: manual discount, refund, void, card balance adjustment, clock
fix and manager override.

### 8.2 Cashier SOP

1. Open `/cashier`.
2. Select store if allowed; otherwise store is locked by access scope.
3. Search customer by phone/name or create walk-in.
4. Add services/products/card top-up/package.
5. Assign service staff to each commission-eligible line.
6. Apply coupon/gift/discount only if eligible; high discount requires approval.
7. Select payment method: cash, PayNow, card, member card, mixed payment.
8. Close bill; print/share receipt.
9. If bill is wrong, use refund/void flow from `/bills/:sn`; never edit a
   closed bill silently.

### 8.3 Store Manager SOP

1. Morning: check `/dashboard` for appointments, staff on shift and missing
   clock-outs.
2. During day: monitor POS exceptions, discounts, refunds and unpaid bills.
3. End of day: review `/reports/revenue/daily`, `/bills`, and attendance board.
4. Fix clock records only with reason; approve OT/unpaid leave before payroll.
5. Escalate high refunds, unusual card balance changes and staff complaints.

### 8.4 Finance / Payroll SOP

1. Weekly/monthly: review `/reports/revenue/*`, `/reports/gst`, `/reports/audit`.
2. Before payroll: lock attendance period after manager fixes all exceptions.
3. Run commission recalculation for the payroll period.
4. Generate payroll run: base pay + attendance deductions + OT + commission +
   CPF + SDL + levy + adjustments.
5. Generate boss actual staff cost: company cost + benefits/overhead + quota
   consumption cost - quota credit.
6. Validate work pass, nationality, CPF status, levy and quota assumptions.
7. Export bank/CPF/SDL/levy summaries after approval.
8. Lock payroll; after lock, changes require adjustment rows and audit.

### 8.5 Boss SOP

1. Use `/dashboard` for live group health and store exceptions.
2. Use P&L pages for staff/store/entity decisions.
3. Approve high-risk actions: large discount, refund, payroll lock, card
   balance adjustment, user/role changes.
4. Review `/reports/audit` for money, payroll, user and customer-balance events.
5. Update settings only through settings pages; do not patch database manually
   unless it is a documented migration.

## 9. Business Workflows

### 9.1 Appointment to Sale

1. Create appointment: `/appointments` target page or future booking source.
2. Confirm/check-in appointment.
3. Open cashier with `appointment_id`.
4. Import services and assigned staff into cart.
5. Take payment and close order.
6. Mark appointment completed with `completed_order_id`.
7. Commission and staff performance use the closed order, not the appointment.

Target tables: `appointments`, `appointment_services`, `orders`, `order_items`,
`payments`, `commission_entries`, `audit_logs`.

### 9.2 POS Sale

1. Draft order is created or held as UI cart.
2. Every line stores item type, price, discount, GST and assigned staff.
3. Payment rows are append-only; void/refund creates separate rows.
4. Card deduction/top-up writes `card_transactions`.
5. Close order snapshots total, paid, balance due and GST.
6. Commission entries are generated from closed order items.

Formula source: [02-formulas.md](./02-formulas.md).

### 9.3 Refund / Void

1. User opens `/bills/:sn`.
2. System checks permission and order status.
3. User enters reason.
4. Manager/finance/boss approval is required depending on threshold.
5. Refund creates `refunds`, negative payment/card transaction if applicable,
   and audit log.
6. Commission is reversed or marked adjusted for payroll.

Rule: closed financial history is append-only. Do not delete original payment.

### 9.4 Attendance

1. Raw clock event writes `attendance_logs`.
2. Daily calculator builds `attendance_days` from logs + shift + leave.
3. Missing clock/late/early/OT appear on dashboard and attendance pages.
4. Manager fixes require reason and audit.
5. Payroll locks `attendance_days.locked_by_payroll_run_id`.

### 9.5 Commission

1. Commission rules live in `commission_rules`.
2. Closed order items produce `commission_entries`.
3. Entry stores rule id, base amount, rate/fixed amount and calculation JSON.
4. Recalculation is allowed before payroll lock.
5. Payroll lock attaches entries to `payroll_run_id`.

### 9.6 Payroll

1. Choose entity/store/period.
2. Pull staff terms, work pass, attendance, leave, commission and adjustments.
3. Calculate gross pay, CPF, SDL, levy, deductions, net pay and company cost.
4. Calculate boss actual staff cost for ROI/P&L. This can include quota credit
   for local staff and quota consumption cost for WP/SP staff.
5. Validate missing salary, expired pass, missing clock, negative net pay and
   missing cost allocation.
6. Finance prepares, boss/finance signs, payroll locks.
7. Locked payroll is immutable; use adjustments next period.

### 9.7 Customer Appointment

1. Customer calls/messages/walks in.
2. Staff searches customer or creates walk-in appointment.
3. Manager/cashier assigns staff and time.
4. Confirmation status is visible on appointment board.
5. No-show/cancel requires status and reason.
6. Completed appointment links to order.

Current status: appointment target pages are documented in [03-pages.md](./03-pages.md)
but not all routes are implemented in `web/src/app` yet.

### 9.8 MRRJ Current Data Sync

Existing local evidence:

| Item | Current state |
|---|---|
| Cloudflare cron | `api/wrangler.toml` has `0 18 * * *`, which is 02:00 Singapore time. |
| Deployed worker trigger | Deploy output shows the schedule trigger exists. |
| Current lean API code | `api/src/index.ts` exports `scheduled`; it records a sync run and stays skipped unless `MRRJ_SYNC_ENABLED=1`. |
| Old ingest code | `api/src/ingest/*` is R2 JSONL import into old tables; do not reuse for lean live sync. |
| MRRJ client reference | `migration/scraper/src/mrrj.ts` contains verified login/header/API logic for `www.mrrjvip.com`. |
| Endpoint docs | [MRRJ-REFERENCE.md](../MRRJ-REFERENCE.md) and [MRRJ-ENDPOINTS-RAW.md](../MRRJ-ENDPOINTS-RAW.md). |

Required production sync flow:

1. Store MRRJ credentials as Cloudflare secrets, never in code or docs.
2. Scheduled worker logs into MRRJ or reuses cached token.
3. Sync stores first, then staff, members, orders, card transactions, payments,
   refunds, products/services and attendance if available.
4. Each source row maps into lean tables using stable legacy ids.
5. Sync writes checkpoint/cursor rows so reruns are idempotent.
6. Every run writes a sync run record: started, finished, counts, errors.
7. Manual backfill endpoint runs a date range with dry-run first.
8. Cron only runs after manual dry-run counts match MRRJ export counts.

Lean sync tables:

| Table | Purpose |
|---|---|
| `mrrj_sync_runs` | One row per scheduled/manual sync run. |
| `mrrj_sync_cursors` | Last successful cursor per endpoint/store/date. |
| `mrrj_sync_items` | Per source item status, source id, checksum, target table/id, error. |

Rule: do not turn on the old R2 ingest pipeline against the lean schema. It
writes old table names and can create silent data drift.

## 10. Opening / Closing Day SOP

### Opening

1. Manager checks staff schedule and opening hours.
2. Staff clock in from mobile.
3. Cashier checks payment terminal/cash float.
4. Manager checks today's appointments and assigns staff.
5. Dashboard must show no critical missing setup alerts.

### Closing

1. Cashier closes all open/unpaid bills or marks them explicitly unpaid.
2. Manager reviews refunds, voids, discounts and card adjustments.
3. Staff clock out.
4. Manager fixes missing clocks with reason.
5. Finance/boss can review daily revenue and payment split next morning.

## 11. Month-End SOP

1. Confirm all MRRJ/current sync runs succeeded for the period if sync is enabled.
2. Review daily revenue, payment method totals and refunds.
3. Reconcile member card liability and dormant balance.
4. Lock attendance after manager fixes.
5. Recalculate commission.
6. Prepare payroll with CPF/SDL/levy.
7. Review GST output tax and F5 draft.
8. Boss/finance approves and locks payroll.
9. Export payroll/statutory files.
10. Audit log review: refunds, voids, high discounts, card adjustments, user
    role changes, payroll locks.

## 12. Implementation Priority

1. Keep `01-database`, `02-formulas`, `03-pages` and this file aligned.
2. Finish live API coverage for existing pages before adding new UI.
3. Run manual MRRJ dry-run/backfill from `/api/admin/mrrj-sync/run`.
4. Verify `/api/admin/mrrj-sync/runs` and `/api/admin/mrrj-sync/items`.
5. Enable scheduled sync only after counts match MRRJ exports.
6. Then polish UI freely; route, data and permission contracts should stay stable.
