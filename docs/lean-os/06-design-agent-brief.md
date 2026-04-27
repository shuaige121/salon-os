# Design Agent Brief

Purpose: hard business contract for any frontend design agent. Visual style can
change freely, but the agent must not remove required fields, buttons, links,
permissions, page states, audit prompts, or table/API dependencies.

Use with Claude official `frontend-design` skill:

```text
Use the frontend-design skill. Design Salon OS pages from this brief.
All required fields/actions below are mandatory. You may add layout, visual
hierarchy, helper copy, empty states, metrics, motion and responsive treatment,
but do not remove or rename required business actions or invent unsupported
database fields. If you add a derived display metric, label it as derived and
state its source fields.
```

## 1. Non-Negotiable Product Rules

- Product is an internal Singapore salon group OS, not generic SaaS.
- There are many stores and legal entities. Store scope is always visible when
  data is store-bound.
- Roles: `boss`, `finance`, `manager`, `staff` in web UI; backend maps to
  `owner`, `accountant`, `payroll_admin`, `area_manager`, `store_manager`,
  `cashier`, `staff`.
- API/store scope is security. Sidebar hiding is only convenience.
- Money is integer cents in API/database. UI displays SGD.
- Percent/rates use basis points. UI displays percentage.
- Time is stored UTC and displayed in Asia/Singapore.
- Audit is append-only. Any manual override, refund, void, clock fix, balance
  adjustment, role change, payroll lock, commission approve must ask for reason.
- Payroll lock is immutable. Corrections become later `payroll_adjustments`.
- Foreign worker levy is company cost only. It never reduces employee net pay.
- Boss actual staff cost is owner-only P&L/ROI data. It can include internal
  quota credit/consumption, benefits and overhead, and must not appear as an
  employee deduction.
- MRRJ sync is operational/admin-only. Do not expose credentials in UI.

## 2. Field Catalog

The executable source of truth is `api/db/schema.sql` and
`docs/lean-os/schema.sql`. The design agent must use these fields only.

| Table | Fields |
|---|---|
| `appointment_resources` | `id`, `appointment_id`, `resource_id`, `start_at`, `end_at`, `created_at`, `updated_at` |
| `appointment_services` | `id`, `appointment_id`, `service_id`, `service_name_snapshot`, `staff_id`, `duration_minutes`, `price_cents`, `sort_order`, `status`, `created_at`, `updated_at` |
| `appointments` | `id`, `store_id`, `customer_id`, `walk_in_name`, `walk_in_phone`, `start_at`, `end_at`, `status`, `source`, `channel_ref`, `notes`, `created_by`, `confirmed_at`, `checked_in_at`, `completed_order_id`, `cancelled_at`, `cancelled_by`, `cancel_reason`, `created_at`, `updated_at` |
| `attendance_days` | `id`, `staff_id`, `store_id`, `work_date`, `shift_id`, `first_clock_in_at`, `last_clock_out_at`, `scheduled_minutes`, `worked_minutes`, `break_minutes`, `late_minutes`, `early_leave_minutes`, `ot_minutes`, `unpaid_minutes`, `status`, `calc_json`, `locked_by_payroll_run_id`, `created_at`, `updated_at` |
| `attendance_logs` | `id`, `staff_id`, `store_id`, `event_type`, `event_at`, `source`, `device_id`, `lat`, `lng`, `photo_key`, `voided_at`, `voided_by`, `void_reason`, `created_at` |
| `audit_logs` | `id`, `occurred_at`, `actor_user_id`, `actor_role`, `actor_ip`, `action`, `subject_type`, `subject_id`, `entity_id`, `store_id`, `old_json`, `new_json`, `reason`, `request_id` |
| `card_transactions` | `id`, `card_id`, `customer_id`, `store_id`, `order_id`, `payment_id`, `txn_type`, `amount_cents`, `bonus_amount_cents`, `balance_after_cents`, `reason`, `created_by`, `created_at` |
| `commission_entries` | `id`, `order_id`, `order_item_id`, `staff_id`, `store_id`, `business_date`, `rule_id`, `base_amount_cents`, `rate_bps`, `fixed_amount_cents`, `commission_cents`, `status`, `payroll_run_id`, `calc_json`, `created_at`, `updated_at` |
| `commission_rules` | `id`, `name`, `scope_type`, `scope_id`, `item_type`, `service_id`, `product_id`, `staff_role`, `rule_type`, `rate_bps`, `fixed_amount_cents`, `threshold_cents`, `cap_cents`, `split_mode`, `effective_from`, `effective_to`, `is_active`, `created_at`, `updated_at` |
| `cpf_calculations` | `id`, `payroll_item_id`, `staff_id`, `rule_version_id`, `cpf_status`, `age_band`, `ordinary_wage_cents`, `additional_wage_cents`, `total_wage_cents`, `total_cpf_cents`, `employee_cpf_cents`, `employer_cpf_cents`, `rounding_json`, `created_at` |
| `customer_notes` | `id`, `customer_id`, `store_id`, `note_type`, `note`, `visibility`, `created_by`, `created_at`, `updated_at` |
| `customers` | `id`, `legacy_id`, `display_name`, `phone_e164`, `email`, `gender`, `birthday`, `preferred_language`, `home_store_id`, `source`, `status`, `marketing_consent`, `notes`, `created_at`, `updated_at` |
| `entities` | `id`, `uen`, `legal_name`, `trading_name`, `entity_type`, `gst_registered`, `gst_number`, `cpf_submission_no`, `mom_account_ref`, `status`, `incorporated_at`, `notes`, `created_at`, `updated_at` |
| `leave_requests` | `id`, `staff_id`, `store_id`, `leave_type`, `start_at`, `end_at`, `minutes`, `status`, `reason`, `approved_by`, `approved_at`, `created_at`, `updated_at` |
| `levy_calculations` | `id`, `payroll_item_id`, `staff_id`, `work_pass_id`, `rule_version_id`, `pass_type`, `sector`, `tier`, `skill_tier`, `days_payable`, `monthly_levy_cents`, `daily_levy_cents`, `payable_levy_cents`, `quota_snapshot_json`, `created_at` |
| `member_card_types` | `id`, `name`, `card_kind`, `face_value_cents`, `sale_price_cents`, `bonus_value_cents`, `valid_days`, `can_transfer`, `can_refund`, `is_active`, `created_at`, `updated_at` |
| `member_cards` | `id`, `customer_id`, `card_type_id`, `card_no`, `store_id`, `entity_id`, `status`, `opened_at`, `expires_at`, `closed_at`, `balance_cents`, `bonus_balance_cents`, `total_topup_cents`, `total_spend_cents`, `created_at`, `updated_at` |
| `customer_value_lots` | `id`, `card_id`, `customer_id`, `source_order_id`, `source_order_item_id`, `source_payment_id`, `source_lot_id`, `lot_type`, `face_value_cents`, `gross_paid_cents`, `net_received_cents`, `payment_fee_cents`, `total_units`, `remaining_face_value_cents`, `remaining_net_basis_cents`, `remaining_units`, `gst_treatment`, `refund_basis`, `origin_business_date`, `origin_gst_rate_bps`, `calc_json`, `created_at`, `updated_at` |
| `customer_value_movements` | `id`, `lot_id`, `movement_type`, `order_id`, `order_item_id`, `refund_id`, `face_value_cents`, `net_basis_cents`, `units`, `balance_face_after_cents`, `balance_net_after_cents`, `units_after`, `reason`, `created_by`, `created_at` |
| `mrrj_sync_cursors` | `source`, `endpoint`, `source_store_id`, `cursor_key`, `cursor_value`, `last_run_id`, `last_success_at`, `updated_at` |
| `mrrj_sync_items` | `id`, `run_id`, `endpoint`, `source_store_id`, `source_id`, `source_updated_at`, `checksum`, `target_table`, `target_id`, `status`, `action`, `error`, `raw_json`, `first_seen_at`, `last_seen_at`, `created_at`, `updated_at` |
| `mrrj_sync_runs` | `id`, `source`, `mode`, `status`, `dry_run`, `full_sync`, `target_date`, `endpoints_json`, `store_ids_json`, `started_at`, `finished_at`, `total_records`, `inserted_records`, `updated_records`, `unchanged_records`, `skipped_records`, `error`, `metadata_json`, `created_at`, `updated_at` |
| `order_items` | `id`, `order_id`, `line_no`, `item_type`, `service_id`, `product_id`, `card_type_id`, `description_snapshot`, `staff_id`, `quantity`, `unit_price_cents`, `gross_cents`, `discount_cents`, `net_cents`, `gst_cents`, `commission_eligible`, `status`, `created_at`, `updated_at` |
| `orders` | `id`, `order_no`, `legacy_id`, `entity_id`, `store_id`, `customer_id`, `appointment_id`, `business_date`, `opened_at`, `closed_at`, `status`, `subtotal_cents`, `item_discount_cents`, `order_discount_cents`, `taxable_amount_cents`, `gst_cents`, `total_cents`, `paid_cents`, `balance_due_cents`, `created_by`, `voided_at`, `voided_by`, `void_reason`, `created_at`, `updated_at` |
| `payment_methods` | `id`, `name`, `method_type`, `settlement_entity_id`, `fee_bps`, `fixed_fee_cents`, `settlement_delay_days`, `is_card_deduction`, `is_active`, `sort_order`, `created_at`, `updated_at` |
| `payments` | `id`, `order_id`, `store_id`, `payment_method_id`, `card_id`, `amount_cents`, `reference_no`, `paid_at`, `status`, `created_by`, `voided_at`, `voided_by`, `void_reason`, `created_at`, `updated_at` |
| `payment_settlement_items` | `id`, `payment_id`, `payment_method_id`, `processor`, `gross_cents`, `fee_bps`, `fixed_fee_cents`, `fee_cents`, `net_settlement_cents`, `expected_settlement_at`, `actual_settlement_at`, `settlement_ref`, `status`, `calc_json`, `created_at`, `updated_at` |
| `payroll_adjustments` | `id`, `staff_id`, `payroll_run_id`, `adjustment_type`, `amount_cents`, `taxability`, `cpf_applicable`, `sdl_applicable`, `reason`, `status`, `requested_by`, `approved_by`, `approved_at`, `created_at`, `updated_at` |
| `payroll_items` | `id`, `payroll_run_id`, `staff_id`, `entity_id`, `primary_store_id`, `basic_pay_cents`, `hourly_pay_cents`, `ot_pay_cents`, `commission_cents`, `allowance_cents`, `bonus_cents`, `deduction_cents`, `gross_pay_cents`, `employee_cpf_cents`, `employer_cpf_cents`, `sdl_cents`, `foreign_worker_levy_cents`, `net_pay_cents`, `company_cost_cents`, `quota_generated_units_bps`, `quota_consumed_units_bps`, `quota_credit_cents`, `quota_consumption_cost_cents`, `actual_staff_cost_cents`, `attendance_summary_json`, `commission_summary_json`, `statutory_calc_json`, `boss_cost_snapshot_json`, `status`, `created_at`, `updated_at` |
| `payroll_rule_versions` | `id`, `country`, `rule_type`, `name`, `version`, `effective_from`, `effective_to`, `source_url`, `rules_json`, `created_by`, `created_at`, `updated_at` |
| `payroll_runs` | `id`, `entity_id`, `store_id`, `period_start`, `period_end`, `status`, `rule_version_ids_json`, `gross_cents`, `employee_cpf_cents`, `employer_cpf_cents`, `sdl_cents`, `foreign_worker_levy_cents`, `net_pay_cents`, `company_cost_cents`, `quota_credit_cents`, `quota_consumption_cost_cents`, `actual_staff_cost_cents`, `prepared_by`, `approved_by`, `approved_at`, `paid_at`, `locked_at`, `created_at`, `updated_at` |
| `products` | `id`, `category_id`, `sku`, `name`, `description`, `base_price_cents`, `cost_cents`, `gst_mode`, `commission_eligible`, `track_stock`, `is_active`, `created_at`, `updated_at` |
| `refunds` | `id`, `order_id`, `payment_id`, `store_id`, `amount_cents`, `reason`, `status`, `requested_by`, `approved_by`, `approved_at`, `refunded_at`, `created_at`, `updated_at` |
| `report_exports` | `id`, `report_type`, `entity_id`, `store_id`, `period_start`, `period_end`, `filters_json`, `file_key`, `created_by`, `created_at` |
| `resources` | `id`, `store_id`, `name`, `resource_type`, `capacity`, `is_active`, `created_at`, `updated_at` |
| `sdl_calculations` | `id`, `payroll_item_id`, `staff_id`, `rule_version_id`, `wage_cents`, `raw_sdl_cents`, `payable_sdl_cents`, `created_at` |
| `service_categories` | `id`, `parent_id`, `name`, `sort_order`, `is_active`, `created_at`, `updated_at` |
| `services` | `id`, `category_id`, `code`, `name`, `description`, `duration_minutes`, `base_price_cents`, `gst_mode`, `commission_eligible`, `requires_staff_assignment`, `is_active`, `created_at`, `updated_at` |
| `settings` | `key`, `scope_type`, `scope_id`, `value_json`, `updated_by`, `updated_at` |
| `staff` | `id`, `staff_no`, `preferred_name`, `legal_name`, `nationality`, `residency_status`, `date_of_birth`, `gender`, `phone_e164`, `email`, `nric_fin_last4`, `bank_name`, `bank_account_last4`, `primary_store_id`, `status`, `joined_at`, `left_at`, `notes`, `created_at`, `updated_at` |
| `staff_employment_terms` | `id`, `staff_id`, `entity_id`, `employment_type`, `pay_type`, `basic_salary_cents`, `hourly_rate_cents`, `daily_rate_cents`, `ot_multiplier_bps`, `standard_hours_per_week`, `annual_leave_days`, `cpf_status`, `pr_start_date`, `sdl_exempt`, `cost_center`, `staff_cost_rule_id`, `quota_generated_units_bps`, `quota_consumed_units_bps`, `effective_from`, `effective_to`, `created_at`, `updated_at` |
| `staff_shifts` | `id`, `staff_id`, `store_id`, `shift_date`, `start_at`, `end_at`, `break_minutes`, `status`, `published_at`, `created_by`, `created_at`, `updated_at` |
| `staff_store_assignments` | `id`, `staff_id`, `store_id`, `role_title`, `is_primary`, `effective_from`, `effective_to`, `created_at`, `updated_at` |
| `staff_time_blocks` | `id`, `staff_id`, `store_id`, `start_at`, `end_at`, `block_type`, `reason`, `created_by`, `created_at`, `updated_at` |
| `staff_work_passes` | `id`, `staff_id`, `pass_type`, `pass_no_last4`, `sector`, `source_country_group`, `levy_type`, `levy_skill_tier`, `issued_at`, `expires_at`, `cancelled_at`, `fixed_monthly_salary_cents`, `mom_status`, `notes`, `created_at`, `updated_at` |
| `store_holidays` | `id`, `store_id`, `holiday_date`, `name`, `open_time`, `close_time`, `is_closed`, `notes`, `created_at`, `updated_at` |
| `store_opening_hours` | `id`, `store_id`, `weekday`, `open_time`, `close_time`, `break_start_time`, `break_end_time`, `is_closed`, `effective_from`, `effective_to`, `created_at`, `updated_at` |
| `stores` | `id`, `entity_id`, `code`, `display_name`, `brand_name`, `service_category`, `address_line1`, `address_line2`, `postal_code`, `phone_e164`, `email`, `timezone`, `status`, `opened_at`, `closed_at`, `default_gst_mode`, `notes`, `created_at`, `updated_at` |
| `user_roles` | `id`, `user_id`, `role`, `scope_type`, `scope_id`, `granted_by`, `granted_at`, `expires_at`, `created_at`, `updated_at` |
| `user_store_access` | `id`, `user_id`, `store_id`, `access_level`, `can_pos`, `can_manage_appointments`, `can_manage_staff`, `can_view_reports`, `can_run_payroll`, `created_at`, `updated_at` |
| `users` | `id`, `login_name`, `display_name`, `phone_e164`, `email`, `password_hash`, `password_changed_at`, `status`, `failed_login_count`, `locked_until`, `last_login_at`, `staff_id`, `created_at`, `updated_at` |

## 3. Global UI Requirements

Every authenticated operational page must show or preserve:

- Current role/session and logout path.
- Store selector or explicit store scope label when data is store-bound.
- Date/business-period filter when page is date-bound.
- Search and filters for long tables.
- Empty, loading, error and permission-denied states.
- Export button where the page is financial, payroll, customer, staff, audit or
  report related.
- Audit timeline or audit hint when user can mutate money, payroll, staff,
  customer balance, attendance or permissions.
- Destructive/financial action confirmation with reason field.
- Mobile-safe layout. Staff clock and cashier actions must work on small screens.

Design may add dashboards, charts, badges, assistant copy, keyboard shortcuts,
motion, cards or drilldown panels, but must keep the business actions below.

## 4. Page Requirements

Full machine-readable contracts are in `page-contracts.yaml`; operational SOP
is in `05-page-sop-flows.md`. This section is the condensed design checklist.

| Page | Required content | Required buttons/links | Permissions |
|---|---|---|---|
| `/:locale` | Authenticated home entry. Redirects to dashboard after auth. | None. | Authenticated. |
| `/login` | Login name, password, remember device, error state, language switch. | Sign in, disabled forgot password text. | Public. |
| `/change-password` | Current password, new password, confirm password, rule hint. | Save password, back to login. | Authenticated. |
| `/dashboard` | Store selector, business date, today sales, appointments, unpaid bills, cash total, card balance changes, staff on shift, missing clock alerts. | New appointment, open cashier, view daily report, clock page, payroll alerts. | All roles; staff own mini dashboard. |
| `/appointments` | Day/week calendar, store/staff filters, appointment cards with customer, service, staff, status and time. | New appointment, confirm, check in, cancel, mark no-show, open cashier, customer profile. | Boss/manager/cashier; staff own assigned read. |
| `/appointments/new` | Customer search, walk-in fields, service picker, staff picker, date/time, duration, conflict warnings, notes. | Create appointment, create and confirm, override conflict, back. | Boss/manager/cashier. |
| `/appointments/:id` | Appointment details, customer contact, service list, assigned staff, timeline, audit summary. | Edit, confirm, check in, open cashier, complete, cancel, customer profile. | Same as appointments; staff own read. |
| `/cashier` | Store, customer search, appointment import, service/product picker, cart, staff per line, discount, member card balance, payment panel, POS staff clock entry. | Add service, add product, apply discount, use member card, take payment, save unpaid, void line, close bill, print/share receipt, open staff clock. | Boss/manager/staff with POS access. |
| `/cashier/new/apply-discount` | Discount mode, reason, approval threshold, cart snapshot. | Apply, request approval, cancel. | POS access; manager/boss for high discount. |
| `/cashier/new/coupon-redeem` | Coupon code lookup, eligibility, customer/order context, status. | Search code, redeem, cancel. | POS access. |
| `/cashier/new/gift-redeem` | Gift code lookup, stock/eligibility, customer/order context. | Search code, redeem, cancel. | POS access. |
| `/approvals` | Discount approval inbox, request reason, discount context, routed role, requester, store, status. | Approve, reject, open source bill/request, refresh. | Boss/finance/manager; API filters by role and store. |
| `/orders` or `/bills` | Date/store/status filters, customer, total, paid, balance due, cashier, payment method. | Open bill, new bill, export, filters. | All roles with row-level restrictions. |
| `/orders/:id` or `/bills/:sn` | Header, item lines, payments, card transactions, commission preview, refund/void status, audit timeline. | Refund, void, print, edit if open, customer profile, appointment. | Refund/void boss/finance/manager; staff limited. |
| `/customers` or `/members` | Search, phone, name, home store, card balance, last visit, total spend where allowed, status. | New customer/member, open profile, merge duplicate, export. | All roles; sensitive fields gated. |
| `/customers/:id` or `/members/:id` | Profile, notes, appointments, orders, cards, card transactions, consent. | Edit profile, new appointment, open cashier, issue card, adjust card balance, add note. | Card adjustment manager+. |
| `/staff` | Staff list, store, role title, status, nationality, pass type, pass expiry, CPF status, primary store. | New staff, open profile, export, filters. | Boss/finance/manager. |
| `/staff/:id` | Personal profile, employment terms, work pass, store assignments, attendance, commission, payroll history, audit. | Edit profile, add employment term, add work pass, assign store, deactivate, view payslip. | Boss/finance/manager scoped; staff own limited. |
| `/staff/attendance` or `/attendance` | Daily grid, scheduled shift, clock in/out, late, early leave, OT, incomplete records. | Fix clock, approve OT, approve unpaid leave, export, open staff. | Boss/finance/manager/payroll; staff own read. |
| POS staff clock panel, target `/cashier/clock` | Store POS/Kiosk clock panel, staff code/PIN/QR confirmation, current status, last clock event, today's shift. | Clock in, clock out, start break, end break, back to cashier. | POS store session plus staff confirmation. |
| `/m` | Staff mobile shortcuts and session; fallback staff hub, not primary attendance device. | Open fallback clock/profile/POS shortcut where allowed. | Authenticated staff. |
| `/m/clock` | Fallback mobile clock page, current user, assigned store, current status, last clock event, today's shift. | Clock in, clock out, start break, end break. | Staff own account; fallback only. |
| `/commission` or `/schemes/commission` | Commission entries or rules by period/store/staff, order link, rule, base, rate/fixed amount, status. | Recalculate open period, approve, export, open order, new rule, duplicate, end rule, test. | Boss/finance/payroll; staff own entries read. |
| `/payroll` | Payroll run list, entity/store, period, status, gross, net, CPF, SDL, levy, company cost, boss actual staff cost. | New run, open run, export bank file, export CPF/SDL, export levy summary. | Boss/finance/payroll/accountant. |
| `/payroll/:id` | Payslip rows, attendance summary, commission summary, CPF/SDL/levy, net pay, company cost, boss actual cost allocation, warnings. | Recalculate draft, add adjustment, approve, lock, mark paid, download payslips, open staff. | Boss approves/locks; finance prepares/exports. |
| `/reports` | Reports landing/redirect to default P&L report. | Submenu links to report sections. | Boss/finance/manager. |
| `/reports/pnl` | Staff profit contribution, revenue, cost, nationality/pass cost. | Filter, export, open staff. | Boss/finance/manager. |
| `/reports/pnl/entity` | Entity revenue/cost/P&L. | Filter, export. | Boss/finance. |
| `/reports/pnl/monthly` | Monthly P&L trend. | Filter, export. | Boss/finance/manager. |
| `/reports/pnl/by-entity` | Compatibility route for entity P&L. | Redirect/open entity P&L. | Boss/finance. |
| `/reports/pnl/by-store` | Compatibility route for store P&L. | Redirect/open store P&L. | Boss/finance/manager scoped. |
| `/reports/pnl/staff-detail` | Compatibility route for staff P&L detail. | Redirect/open staff P&L. | Boss/finance/manager scoped. |
| `/reports/store-pnl` | Store revenue, cost, contribution. | Open store, export. | Boss/finance/manager scoped. |
| `/reports/revenue` | Revenue section landing with overview/submenu. | Open overview, daily, monthly, by store, by service, by staff, payment methods, top-up. | Boss/finance/manager. |
| `/reports/revenue/*` | Revenue KPIs, daily/monthly/store/service/staff/payment/topup views. | Filter, export, open bill/store/staff/service drilldowns. | Boss/finance/manager. |
| `/reports/rfm` | Member segments and at-risk/lost members. | View bucket members. | Boss/finance/manager. |
| `/reports/customers/*` | Customer overview, retention, member card liability/balance. | Export, open members. | Balance page boss/finance. |
| `/reports/staff` | Staff report section landing/submenu. | Open performance, commission, attendance, payroll reports. | Boss/finance/manager; payroll report boss/finance. |
| `/reports/staff/*` | Performance, commission, attendance, payroll reports. | Open staff/order/payroll, export. | Boss/finance/manager; payroll report boss/finance. |
| `/reports/gst` and `/reports/gst/f5` | Output tax, taxable sales, GST history and F5 line items. | Export, open F5, download draft. | Boss/finance. |
| `/reports/compliance/cpf` | CPF/SDL submission summary. | Export CPF/SDL. | Boss/finance. |
| `/reports/compliance/ir8a` | IR8A annual income rows. | Export IR8A. | Boss/finance. |
| `/reports/cpf` | Compatibility route for CPF report. | Redirect/open CPF compliance report. | Boss/finance. |
| `/reports/ir8a` | Compatibility route for IR8A report. | Redirect/open IR8A compliance report. | Boss/finance. |
| `/reports/audit` | Actor/action/subject/store/date search and timeline. | Open subject, export. | Boss/finance; payroll audit for payroll admin. |
| `/schemes` | Schemes landing/redirect with promo/package submenu. | Open card type, times card, commission, integral, coupon, gift. | Authenticated; write gates per subpage. |
| `/schemes/card-type` | Stored value/member card templates. | New, edit, deactivate, duplicate. | View all; write boss/finance. |
| `/schemes/times-card` | Package/times-card templates and service rules. | New, edit, deactivate. | View all; write boss/finance. |
| `/schemes/integral` | Points/integral rules. | New, edit, deactivate. | Boss/finance write; manager read. |
| `/schemes/coupon` | Coupon templates. | New, issue, edit, archive. | Boss/finance write; manager read. |
| `/schemes/gift` | Gift templates. | New, issue, edit, archive. | Boss/finance write; manager read. |
| `/settings` | Settings landing with quick links to all settings modules. | Open stores, entities, brands, users, departments, services, card types, payment methods, opening hours, price strategy, discount tiers, GST, CPF, payroll, staff costs, thresholds, cost guard. | Boss/finance/manager; each subpage has own gate. |
| `/settings/stores` | Stores, addresses, status, entity. | New, edit, close store, opening hours, holiday override. | Boss/finance/manager scoped. |
| `/settings/entities` | Legal companies, UEN, GST/CPF references. | New, edit. | Boss/finance. |
| `/settings/brands` | Brand/FB/WA account grouping. | New, edit. | Boss. |
| `/settings/users` | Users, roles, linked staff, store access, status, last login. | New user, reset password, lock/unlock, assign stores. | Boss/finance; owner grants boss only. |
| `/settings/roles` | Role mapping review. | Review role mapping. | Boss/finance. |
| `/settings/departments` | Departments/positions. | New, edit. | Boss/finance/manager. |
| `/settings/services` | Service catalog, duration, price, commission flag. | New service, edit, deactivate, import. | Boss/finance/manager. |
| `/settings/card-types` | Card package setup. | New, edit, deactivate. | Boss/finance. |
| `/settings/payment-methods` | Cash/PayNow/card/member card and settlement entity. | New, edit, deactivate. | Boss/finance. |
| `/settings/opening-hours` | Weekly hours, breaks, holidays. | Edit hours, holiday override. | Boss/finance/manager. |
| `/settings/price-strategy` | Pricing rules/strategy. | New, edit. | Boss/finance. |
| `/settings/discount-tiers` | Discount thresholds and approval levels. | New, edit. | Boss. |
| `/settings/gst` | GST registration/rate timeline. | Add rate, retire rate. | Boss/finance. |
| `/settings/cpf` | CPF rule settings. | Add version, test staff. | Boss/finance. |
| `/settings/payroll` | Payroll periods, lock policy, OT/deduction settings. | New period, edit policy. | Boss/finance. |
| `/settings/staff-costs` | Salary cost, levy assumptions, overheads, quota credit/consumption cost. | Edit, test cost. | Boss/finance. |
| `/settings/thresholds` | Large bill, refund, discount approval thresholds. | Edit threshold. | Boss/finance. |
| `/settings/cost-guard` | Cost risk guard. | Open thresholds. | Boss/finance. |
| `/settings/rates` | Legacy/settings route for rate review. | Review rates, open specific rate settings where supported. | Boss/finance. |
| `/admin` | Admin landing/redirect. | Open coupons, gifts, users, MRRJ sync. | Boss/finance. |
| `/admin/coupons` | Coupon admin list. | Create, issue, archive. | Boss/finance. |
| `/admin/coupons/issue` | Issue coupon form. | Issue to customer/store. | Boss/finance. |
| `/admin/gifts` | Gift admin list. | Create, issue, archive. | Boss/finance. |
| `/admin/gifts/new` | Gift create form. | Save gift. | Boss/finance. |
| `/admin/users` | User admin surface. | Reset password, lock, assign. | Boss/finance. |
| `/admin/mrrj-sync` | Sync health, latest runs, item errors, target date/store filters, dry-run status, credentials-not-configured state. | Refresh, dry-run sync, full sync when enabled, open API health, open run, open item error. | Boss/finance only; secret stays server-side. |
| `/wa` | WhatsApp landing/redirect. | Open history, broadcast, templates. | Boss/finance/manager. |
| `/wa/history` | Customer conversation history. | Reply, filter, open member. | Boss/finance/manager. |
| `/wa/broadcast` | Broadcast composer. | Send, schedule, test. | Boss/finance/manager. |
| `/wa/templates` | Message templates. | New, edit, archive. | Boss/finance/manager. |
| `/complaints` | Complaint list, SLA status, customer/staff target. | Open complaint, new category, SLA settings. | Boss/finance. |
| `/complaints/:id` | Complaint timeline, target staff/customer, SLA. | Update status, add note. | Boss/finance. |
| `/complaints/categories` | Complaint category setup. | New, edit. | Boss/finance. |
| `/complaints/sla` | SLA thresholds. | Edit SLA. | Boss/finance. |
| `/notify` | SMS/WhatsApp broadcast placeholder. | New campaign, templates, history. | Boss/finance/manager. |
| `/share` | Shared content placeholder. | Upload, copy link, publish. | Boss/finance/manager. |
| `/inventory` | Product stock shell. | Stock in, stock out, transfer, count, export. | Boss/finance/manager. |
| `/c` | Public customer shell placeholder. | Future booking/profile actions. | Public; no staff data. |
| `/403` | Permission denied explanation. | Back to dashboard. | Public display route. |
| `/demo` | Internal design/demo components only. | Component demo actions only. | Internal; not product-critical. |

## 5. Critical Formula Displays

Design pages that show calculated values must reveal enough inputs to explain
the result.

- Order line: `gross`, `discount`, `net`, `gst`, `line total`.
- Order header: `subtotal`, `item discount`, `order discount`, `taxable`,
  `gst`, `total`, `paid`, `balance due`.
- Attendance day: scheduled, worked, break, late, early leave, OT, unpaid,
  incomplete/missing-clock status.
- Commission: base, rule, rate or fixed amount, split, commission amount,
  payroll status.
- Payroll: basic/hourly/OT/commission/allowance/bonus/deduction, gross,
  employee CPF, employer CPF, SDL, foreign worker levy, net, company cost,
  actual staff cost.
- Member card: previous balance, top-up/bonus/spend/refund/adjustment,
  balance after.

## 6. Design Agent Constraints

- Use a distinctive production aesthetic, not generic SaaS/purple-white AI UI.
- Preserve existing route structure and role gates unless a contract file is
  deliberately updated.
- Do not add public access to admin, payroll, staff salary, NRIC/FIN, audit,
  member history, WA messages, MRRJ sync or reports.
- Do not expose `MRRJ_MOBILE`, `MRRJ_PASSWORD`, `INGEST_SECRET`,
  `MRRJ_SYNC_SECRET`, or `JWT_SECRET`.
- If designing a not-yet-implemented page, clearly mark it as target UI and
  keep API/table references from this brief.
- If designing an implemented page, map required actions to existing buttons or
  propose explicit replacement labels that keep the same business meaning.
- Any destructive button must include confirmation, reason, and audit hint.
- Any export button must preserve filter context.

## 7. Recommended Design Direction

Use an "operations command ledger" direction:

- Dense but calm, built for managers and finance checking exceptions.
- Strong store/date/role context at the top of every work surface.
- Financial and payroll actions feel heavy and deliberate.
- Staff/mobile flows are fast, thumb-first and low text.
- Visual rhythm: status strips, ledger rows, exception cards, drilldown panels.
- Use color for status and risk, not decoration.
