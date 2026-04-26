# Page Map

Current web app has 98 `page.tsx` routes under `web/src/app/[locale]`.

This map answers: how many pages, where each page links/redirects, and which
data or API each page depends on. It is intentionally practical for frontend
implementation and design review.

Notes:

- `/:locale` is the localized home entry.
- `/bills` is the current UI route for the target `/orders` concept.
- `/members` is the current UI route for the target `/customers` concept.
- `/staff/attendance` is the current UI route for the target `/attendance`
  concept.
- `/schemes/commission` is the current UI route for commission rules.
- Appointment and standalone payroll work pages are target routes in
  `03-pages.md`, but are not separate local `page.tsx` files yet.

## 1. Auth, Home and Shell

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 1 | `/:locale` | Redirects after auth to `/dashboard`. | Session cookie. |
| 2 | `/login` | Sign in to `/dashboard`; change language; forgot password disabled. | `users`; `POST /api/auth/login`. |
| 3 | `/change-password` | Save then `/dashboard`; back to `/login`. | `users.password_hash`, `users.password_changed_at`; `POST /api/auth/change-password`. |
| 4 | `/403` | Back to `/dashboard`. | Session role / permission state. |
| 5 | `/demo` | Component demo only. | Local demo data. |

## 2. Daily Operations

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 6 | `/dashboard` | New appointment target, `/cashier`, reports, POS staff clock, payroll alerts. | `stores`, `orders`, `payments`, `appointments`, `attendance_days`, `staff_shifts`, `payroll_runs`; `GET /api/dashboard`, `GET /api/stats`, `GET /api/tenant/summary`. |
| 7 | `/cashier` | Discount, coupon redeem, gift redeem, POS staff clock panel, bill detail, member profile, receipt. | `customers`, `services`, `products`, `member_cards`, `payment_methods`, `appointments`, `staff`, `orders`, `order_items`, `payments`, `card_transactions`, `commission_entries`, `attendance_logs`; order APIs plus clock API. |
| 8 | `/cashier/new/apply-discount` | Back to cashier; request approval if threshold exceeded. | Discount settings, cart snapshot, approval thresholds; discount approval APIs. |
| 9 | `/cashier/new/coupon-redeem` | Back to cashier after redeem/cancel. | Coupon templates/issues, customer/order/cart context; coupon APIs. |
| 10 | `/cashier/new/gift-redeem` | Back to cashier after redeem/cancel. | Gift templates/issues, customer/order/cart context; gift APIs. |
| 11 | `/approvals` | Open source bill/request; approve/reject; refresh. | Discount approval rows, requester, routed role, store, status; approval APIs. |
| 12 | `/inventory` | Stock in/out/transfer/count/export placeholders. | `products`; future inventory tables. |

## 3. Bills and Members

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 13 | `/bills` | Open `/bills/:sn`; new bill `/cashier`; export. | `orders`, `payments`, `customers`, `stores`; `GET /api/orders`. |
| 14 | `/bills/:sn` | Refund, void, print, edit if open, customer/member profile, appointment, settlement/value-lot audit. | `orders`, `order_items`, `payments`, `payment_settlement_items`, `refunds`, `card_transactions`, `customer_value_lots`, `customer_value_movements`, `commission_entries`, `audit_logs`; order detail/refund/void APIs. |
| 15 | `/members` | Open `/members/:id`; new member; merge duplicate; export. | `customers`, `member_cards`, `orders`; `GET /api/members` / customer APIs. |
| 16 | `/members/:id` | Edit, new appointment target, `/cashier`, issue/adjust card, add note, view value lots. | `customers`, `customer_notes`, `appointments`, `orders`, `member_cards`, `card_transactions`, `customer_value_lots`, `customer_value_movements`, `audit_logs`; customer/card APIs. |

## 4. Staff and Mobile

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 17 | `/staff` | Open `/staff/:id`; new staff; export; filters. | `staff`, `staff_store_assignments`, `staff_work_passes`, `staff_employment_terms`; `GET /api/staff`. |
| 18 | `/staff/:id` | Edit profile, add term, add work pass, assign store, deactivate, view payslip. | `staff`, `staff_employment_terms`, `staff_work_passes`, `staff_store_assignments`, `attendance_days`, `commission_entries`, `payroll_items`, `audit_logs`; staff APIs. |
| 19 | `/staff/attendance` | Fix clock, approve OT/unpaid leave, export, open staff. | `attendance_logs`, `attendance_days`, `staff_shifts`, `leave_requests`; attendance APIs. |
| 20 | `/m` | Open fallback `/m/clock`, staff shortcuts, POS/profile shortcut where allowed. | Session, staff account, staff status. |
| 21 | `/m/clock` | Fallback clock in, clock out, start break, end break. Primary clocking should happen on POS. | `attendance_logs`, `staff_shifts`, `staff_store_assignments`; `POST /api/mobile/clock` or web clock proxy. |

## 5. Reports

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 22 | `/reports` | Redirects/links to `/reports/pnl`. | Report navigation/session. |
| 23 | `/reports/pnl` | Filter, export, open staff. | `orders`, `order_items`, `staff`, payroll cost snapshots; P&L report APIs. |
| 24 | `/reports/pnl/entity` | Filter, export. | `entities`, `stores`, `orders`, payroll/statutory costs. |
| 25 | `/reports/pnl/monthly` | Filter, export. | Monthly revenue/cost aggregates. |
| 26 | `/reports/pnl/by-entity` | Compatibility route to entity P&L. | Same as `/reports/pnl/entity`. |
| 27 | `/reports/pnl/by-store` | Compatibility route to store P&L. | Same as `/reports/store-pnl`. |
| 28 | `/reports/pnl/staff-detail` | Compatibility route to staff P&L detail. | Staff P&L detail data. |
| 29 | `/reports/store-pnl` | Open store report, export. | `stores`, `orders`, `payments`, staff cost. |
| 30 | `/reports/revenue` | Revenue section landing; links to overview/daily/monthly/store/service/staff/payment/top-up. | Revenue report navigation. |
| 31 | `/reports/revenue/overview` | Filter, export, drilldown. | `orders`, `order_items`, `payments`; revenue overview API. |
| 32 | `/reports/revenue/daily` | Open bill, export. | `orders`, `payments`, `payment_settlement_items`, `refunds`, `customer_value_movements`; daily revenue API. |
| 33 | `/reports/revenue/monthly` | Filter, export. | Monthly revenue aggregates. |
| 34 | `/reports/revenue/by-store` | Open store report. | `stores`, `orders`, `payments`. |
| 35 | `/reports/revenue/by-service` | Open service/order drilldown. | `services`, `order_items`, `orders`. |
| 36 | `/reports/revenue/by-staff` | Open staff. | `staff`, `order_items`, `orders`. |
| 37 | `/reports/revenue/payment-methods` | Export. | `payments`, `payment_methods`, `payment_settlement_items`. |
| 38 | `/reports/revenue/topup` | Export, open bill. | `orders`, `card_transactions`, `member_cards`, `customer_value_lots`, `customer_value_movements`. |
| 39 | `/reports/rfm` | View members by bucket. | `customers`, `orders`, `member_cards`. |
| 40 | `/reports/customers/overview` | Export, open members. | `customers`, `orders`, `member_cards`. |
| 41 | `/reports/customers/retention` | Export. | `customers`, `orders`; cohort/retention aggregates. |
| 42 | `/reports/customers/balance` | Export, open member. | `member_cards`, `card_transactions`, `customer_value_lots`, `customer_value_movements`, `customers`. |
| 43 | `/reports/staff` | Staff reports landing; links to performance/commission/attendance/payroll. | Staff report navigation. |
| 44 | `/reports/staff/performance` | Open staff, export. | `staff`, `orders`, `order_items`. |
| 45 | `/reports/staff/commission` | Open order, export. | `commission_entries`, `orders`, `staff`. |
| 46 | `/reports/staff/attendance` | Open staff, export. | `attendance_days`, `staff_shifts`, `staff`. |
| 47 | `/reports/staff/payroll` | Open payroll, export, view boss actual staff cost. | `payroll_runs`, `payroll_items`, `cpf_calculations`, `sdl_calculations`, `levy_calculations`, `actual_staff_cost_cents`. |
| 48 | `/reports/gst` | Export, open `/reports/gst/f5`. | `orders`, `payments`, `customer_value_lots`, GST settings/rates and lot GST treatment. |
| 49 | `/reports/gst/f5` | Download draft. | GST F5 calculation snapshot. |
| 50 | `/reports/compliance/cpf` | Export CPF/SDL. | `cpf_calculations`, `sdl_calculations`, `payroll_items`. |
| 51 | `/reports/compliance/ir8a` | Export IR8A. | `payroll_items`, annual tax snapshot. |
| 52 | `/reports/cpf` | Compatibility route to CPF compliance report. | Same as `/reports/compliance/cpf`. |
| 53 | `/reports/ir8a` | Compatibility route to IR8A report. | Same as `/reports/compliance/ir8a`. |
| 54 | `/reports/audit` | Open subject, export. | `audit_logs`; `GET /api/audit`. |

## 6. Schemes

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 55 | `/schemes` | Redirects/links to card type, times card, commission, integral, coupon, gift. | Scheme navigation. |
| 56 | `/schemes/card-type` | New, edit, deactivate, duplicate. | `member_card_types`; card type APIs. |
| 57 | `/schemes/times-card` | New, edit, deactivate. | `member_card_types`, package service rules. |
| 58 | `/schemes/commission` | New rule, duplicate, end rule, test. | `commission_rules`; commission rule APIs. |
| 59 | `/schemes/integral` | New, edit, deactivate. | Points/integral settings when enabled. |
| 60 | `/schemes/coupon` | New, issue, edit, archive. | Coupon templates/issues; coupon APIs. |
| 61 | `/schemes/gift` | New, issue, edit, archive. | Gift templates/issues; gift APIs. |

## 7. Settings

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 62 | `/settings` | Quick links to all settings modules. | Settings navigation/session permissions. |
| 63 | `/settings/stores` | New, edit, close store, opening hours, holiday override. | `entities`, `stores`, `store_opening_hours`, `store_holidays`; store settings APIs. |
| 64 | `/settings/entities` | New, edit. | `entities`; entity settings APIs. |
| 65 | `/settings/brands` | New, edit. | Brand/FB/WA account settings. |
| 66 | `/settings/users` | New user, reset password, lock/unlock, assign stores. | `users`, `user_roles`, `user_store_access`; user APIs. |
| 67 | `/settings/roles` | Review role mapping. | Permission table, role mapping. |
| 68 | `/settings/departments` | New, edit. | Department/position settings. |
| 69 | `/settings/services` | New service, edit, deactivate, import. | `service_categories`, `services`, `products`; catalog APIs. |
| 70 | `/settings/card-types` | New, edit, deactivate. | `member_card_types`; card type APIs. |
| 71 | `/settings/payment-methods` | New, edit, deactivate. | `payment_methods`; payment method APIs. |
| 72 | `/settings/opening-hours` | Edit hours, holiday override. | `store_opening_hours`, `store_holidays`, `stores`. |
| 73 | `/settings/price-strategy` | New, edit. | Price strategy settings. |
| 74 | `/settings/discount-tiers` | New, edit. | Discount thresholds/settings. |
| 75 | `/settings/gst` | Add rate, retire rate. | GST settings/rule versions, `entities`. |
| 76 | `/settings/cpf` | Add version, test staff. | `payroll_rule_versions`, CPF rule settings, staff test inputs. |
| 77 | `/settings/payroll` | New period, edit policy. | `payroll_rule_versions`, payroll period/lock/OT/deduction settings. |
| 78 | `/settings/staff-costs` | Edit, test cost. | `staff_employment_terms`, `staff_work_passes`, levy/cost settings. |
| 79 | `/settings/thresholds` | Edit threshold. | Refund/discount/large bill threshold settings. |
| 80 | `/settings/cost-guard` | Open thresholds. | Cost and threshold settings; read-only guard data. |
| 81 | `/settings/rates` | Review rates. | Legacy/rate settings. |

## 8. Admin

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 82 | `/admin` | Redirects/links to coupons, gifts, users, MRRJ sync. | Admin navigation/session permissions. |
| 83 | `/admin/coupons` | Create, issue, archive, open issue page. | Coupon templates/issues; coupon APIs. |
| 84 | `/admin/coupons/issue` | Issue to customer/store. | Coupon templates, customers, stores; issue coupon API. |
| 85 | `/admin/gifts` | Create, issue, archive, open new gift. | Gift templates/issues; gift APIs. |
| 86 | `/admin/gifts/new` | Save gift. | Gift template fields; create gift API. |
| 87 | `/admin/users` | Reset password, lock, assign. | `users`, `user_roles`, `user_store_access`; user APIs. |

## 9. WA, Complaints, Notify and Share

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 88 | `/wa` | Redirects/links to history, broadcast, templates. | WA navigation/session permissions. |
| 89 | `/wa/history` | Reply, filter, open member. | WA conversations/messages when live; customers/members. |
| 90 | `/wa/broadcast` | Send, schedule, test. | WA templates/campaigns/audience lists. |
| 91 | `/wa/templates` | New, edit, archive. | WA template tables/settings. |
| 92 | `/complaints` | Open complaint, new category, SLA settings. | Complaint records, customers, staff, SLA status. |
| 93 | `/complaints/:id` | Update status, add note. | Complaint timeline, target customer/staff, notes, SLA. |
| 94 | `/complaints/categories` | New, edit. | Complaint category settings. |
| 95 | `/complaints/sla` | Edit SLA. | Complaint SLA settings. |
| 96 | `/notify` | New campaign, templates, history. | Notify/SMS/WA campaign settings when enabled. |
| 97 | `/share` | Upload, copy link, publish. | Shared content/library tables when enabled. |

## 10. Public Customer Shell

| # | Page | Main links / redirects | Data / API |
|---:|---|---|---|
| 98 | `/c` | Future public booking/profile actions. | Public customer APIs when enabled; no staff/payroll data. |

## Target Routes Not Yet Separate Local Pages

These are in the product contract and should be implemented if we want them as
dedicated pages instead of using current aliases/placeholders.

| Target route | Current equivalent / status | Data |
|---|---|---|
| `/appointments` | Target page, not separate local `page.tsx` yet. | `appointments`, `appointment_services`, `customers`, `services`, `staff`, `staff_shifts`, `staff_time_blocks`. |
| `/appointments/new` | Target page, not separate local `page.tsx` yet. | Appointment create fields plus availability API. |
| `/appointments/:id` | Target page, not separate local `page.tsx` yet. | Appointment detail, services, customer, audit. |
| `/payroll` | Target page, currently surfaced through reports/settings. | `payroll_runs`, `payroll_items`. |
| `/payroll/:id` | Target page, not separate local `page.tsx` yet. | Payslip rows, attendance, commission, CPF, SDL, levy, adjustments, boss actual staff cost. |
| `/commission` | Current equivalent is `/schemes/commission` and reports staff commission. | `commission_rules`, `commission_entries`. |
| `/orders` | Current equivalent is `/bills`. | `orders`, `order_items`, `payments`, refunds. |
| `/customers` | Current equivalent is `/members`. | `customers`, `member_cards`, `orders`. |
| `/attendance` | Current equivalent is `/staff/attendance`. | `attendance_logs`, `attendance_days`, `staff_shifts`, `leave_requests`. |
| `/cashier/clock` | Target POS/Kiosk staff clock panel launched from `/cashier`. | `attendance_logs`, `staff`, `staff_shifts`, `staff_store_assignments`. |
