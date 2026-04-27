# Database Spec

Target: D1/SQLite schema for the lean internal multi-store system.

Conventions:

- `id TEXT PRIMARY KEY` unless stated otherwise.
- `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL` on mutable tables.
- `created_by TEXT`, `updated_by TEXT` on admin-edited tables.
- `is_active INTEGER NOT NULL DEFAULT 1` for configurable master data.
- Money fields end with `_cents` and are `INTEGER NOT NULL DEFAULT 0`.
- Percent rates are stored as basis points: `10000 = 100%`, `850 = 8.5%`.
- Boolean fields are `INTEGER` with `0/1`.
- JSON snapshots are stored as `TEXT` containing JSON.

## 1. Organisation

### `entities`

Legal companies used for payroll, GST and reports.

Columns: `id`, `uen`, `legal_name`, `trading_name`, `entity_type`, `gst_registered`, `gst_number`, `cpf_submission_no`, `mom_account_ref`, `status`, `incorporated_at`, `notes`, `created_at`, `updated_at`.

### `stores`

Physical outlets. Closed stores remain for history.

Columns: `id`, `entity_id`, `code`, `display_name`, `brand_name`, `service_category`, `address_line1`, `address_line2`, `postal_code`, `phone_e164`, `email`, `timezone`, `status`, `opened_at`, `closed_at`, `default_gst_mode`, `notes`, `created_at`, `updated_at`.

### `store_opening_hours`

Normal weekly opening hours.

Columns: `id`, `store_id`, `weekday`, `open_time`, `close_time`, `break_start_time`, `break_end_time`, `is_closed`, `effective_from`, `effective_to`, `created_at`, `updated_at`.

### `store_holidays`

Public holiday overrides and one-off closures.

Columns: `id`, `store_id`, `holiday_date`, `name`, `open_time`, `close_time`, `is_closed`, `notes`, `created_at`, `updated_at`.

## 2. Auth, Access, Audit

### `users`

System login accounts.

Columns: `id`, `login_name`, `display_name`, `phone_e164`, `email`, `password_hash`, `password_changed_at`, `status`, `failed_login_count`, `locked_until`, `last_login_at`, `staff_id`, `created_at`, `updated_at`.

### `user_roles`

Small fixed role assignment. Scope can be group, entity or store.

Columns: `id`, `user_id`, `role`, `scope_type`, `scope_id`, `granted_by`, `granted_at`, `expires_at`, `created_at`, `updated_at`.

### `user_store_access`

Fast store access check.

Columns: `id`, `user_id`, `store_id`, `access_level`, `can_pos`, `can_manage_appointments`, `can_manage_staff`, `can_view_reports`, `can_run_payroll`, `created_at`, `updated_at`.

### `audit_logs`

Append-only audit trail.

Columns: `id INTEGER PRIMARY KEY AUTOINCREMENT`, `occurred_at`, `actor_user_id`, `actor_role`, `actor_ip`, `action`, `subject_type`, `subject_id`, `entity_id`, `store_id`, `old_json`, `new_json`, `reason`, `request_id`.

## 3. Staff, Work Pass, Attendance

### `staff`

One row per worker/person.

Columns: `id`, `staff_no`, `preferred_name`, `legal_name`, `nationality`, `residency_status`, `date_of_birth`, `gender`, `phone_e164`, `email`, `nric_fin_last4`, `bank_name`, `bank_account_last4`, `primary_store_id`, `status`, `joined_at`, `left_at`, `notes`, `created_at`, `updated_at`.

`residency_status`: `citizen`, `pr`, `foreigner`.

### `staff_store_assignments`

Staff can work across stores.

Columns: `id`, `staff_id`, `store_id`, `role_title`, `is_primary`, `effective_from`, `effective_to`, `created_at`, `updated_at`.

### `staff_employment_terms`

Versioned salary and employment terms.

Columns: `id`, `staff_id`, `entity_id`, `employment_type`, `pay_type`, `basic_salary_cents`, `hourly_rate_cents`, `daily_rate_cents`, `ot_multiplier_bps`, `standard_hours_per_week`, `annual_leave_days`, `cpf_status`, `pr_start_date`, `sdl_exempt`, `cost_center`, `staff_cost_rule_id`, `quota_generated_units_bps`, `quota_consumed_units_bps`, `effective_from`, `effective_to`, `created_at`, `updated_at`.

`cpf_status`: `citizen`, `spr_year_1`, `spr_year_2`, `spr_year_3_plus`, `exempt`.

`quota_generated_units_bps` and `quota_consumed_units_bps` store internal owner
cost allocation units, where `10000 = 1.0 quota unit`.

### `staff_work_passes`

Current and historical WP/SP/EP records.

Columns: `id`, `staff_id`, `pass_type`, `pass_no_last4`, `sector`, `source_country_group`, `levy_type`, `levy_skill_tier`, `issued_at`, `expires_at`, `cancelled_at`, `fixed_monthly_salary_cents`, `mom_status`, `notes`, `created_at`, `updated_at`.

`pass_type`: `none`, `wp`, `sp`, `ep`, `other`.

### `staff_shifts`

Planned work schedule.

Columns: `id`, `staff_id`, `store_id`, `shift_date`, `start_at`, `end_at`, `break_minutes`, `status`, `published_at`, `created_by`, `created_at`, `updated_at`.

### `staff_time_blocks`

Unavailable time for appointment scheduling.

Columns: `id`, `staff_id`, `store_id`, `start_at`, `end_at`, `block_type`, `reason`, `created_by`, `created_at`, `updated_at`.

`block_type`: `leave`, `break`, `training`, `manual_block`, `medical`, `other`.

### `attendance_logs`

Raw clock events. Append-only except admin void.

Columns: `id`, `staff_id`, `store_id`, `event_type`, `event_at`, `source`, `device_id`, `lat`, `lng`, `photo_key`, `voided_at`, `voided_by`, `void_reason`, `created_at`.

`event_type`: `clock_in`, `clock_out`, `break_start`, `break_end`.

### `attendance_days`

Daily calculated attendance snapshot.

Columns: `id`, `staff_id`, `store_id`, `work_date`, `shift_id`, `first_clock_in_at`, `last_clock_out_at`, `scheduled_minutes`, `worked_minutes`, `break_minutes`, `late_minutes`, `early_leave_minutes`, `ot_minutes`, `unpaid_minutes`, `status`, `calc_json`, `locked_by_payroll_run_id`, `created_at`, `updated_at`.

### `leave_requests`

Leave and unpaid leave.

Columns: `id`, `staff_id`, `store_id`, `leave_type`, `start_at`, `end_at`, `minutes`, `status`, `reason`, `approved_by`, `approved_at`, `created_at`, `updated_at`.

## 4. Customers, Cards, Catalog

### `customers`

Customer profile.

Columns: `id`, `legacy_id`, `display_name`, `phone_e164`, `email`, `gender`, `birthday`, `preferred_language`, `home_store_id`, `source`, `status`, `marketing_consent`, `notes`, `created_at`, `updated_at`.

### `customer_notes`

Important service notes.

Columns: `id`, `customer_id`, `store_id`, `note_type`, `note`, `visibility`, `created_by`, `created_at`, `updated_at`.

### `service_categories`

Catalog categories.

Columns: `id`, `parent_id`, `name`, `sort_order`, `is_active`, `created_at`, `updated_at`.

### `services`

Service items sold in POS and appointment.

Columns: `id`, `category_id`, `code`, `name`, `description`, `duration_minutes`, `base_price_cents`, `gst_mode`, `commission_eligible`, `requires_staff_assignment`, `is_active`, `created_at`, `updated_at`.

### `products`

Retail items.

Columns: `id`, `category_id`, `sku`, `name`, `description`, `base_price_cents`, `cost_cents`, `gst_mode`, `commission_eligible`, `track_stock`, `is_active`, `created_at`, `updated_at`.

### `member_card_types`

Stored value or package card type.

Columns: `id`, `name`, `card_kind`, `face_value_cents`, `sale_price_cents`, `bonus_value_cents`, `valid_days`, `can_transfer`, `can_refund`, `is_active`, `created_at`, `updated_at`.

### `member_cards`

Customer card account.

Columns: `id`, `customer_id`, `card_type_id`, `card_no`, `store_id`, `entity_id`, `status`, `opened_at`, `expires_at`, `closed_at`, `balance_cents`, `bonus_balance_cents`, `total_topup_cents`, `total_spend_cents`, `created_at`, `updated_at`.

### `card_transactions`

Append-only card ledger.

Columns: `id`, `card_id`, `customer_id`, `store_id`, `order_id`, `payment_id`, `txn_type`, `amount_cents`, `bonus_amount_cents`, `balance_after_cents`, `reason`, `created_by`, `created_at`.

This is the customer-visible card ledger. For original buy-in cost basis,
refund basis and package unit economics, use `customer_value_lots` and
`customer_value_movements`.

## 5. Appointments

### `appointments`

Customer booking header.

Columns: `id`, `store_id`, `customer_id`, `walk_in_name`, `walk_in_phone`, `start_at`, `end_at`, `status`, `source`, `channel_ref`, `notes`, `created_by`, `confirmed_at`, `checked_in_at`, `completed_order_id`, `cancelled_at`, `cancelled_by`, `cancel_reason`, `created_at`, `updated_at`.

`status`: `booked`, `confirmed`, `checked_in`, `completed`, `cancelled`, `no_show`.

### `appointment_services`

Booked services and assigned staff snapshot.

Columns: `id`, `appointment_id`, `service_id`, `service_name_snapshot`, `staff_id`, `duration_minutes`, `price_cents`, `sort_order`, `status`, `created_at`, `updated_at`.

### `appointment_resources`

Optional room/chair/bed assignment.

Columns: `id`, `appointment_id`, `resource_id`, `start_at`, `end_at`, `created_at`, `updated_at`.

### `resources`

Bookable rooms, chairs, beds.

Columns: `id`, `store_id`, `name`, `resource_type`, `capacity`, `is_active`, `created_at`, `updated_at`.

## 6. POS, Orders, Payments

### `orders`

Bill header.

Columns: `id`, `order_no`, `legacy_id`, `entity_id`, `store_id`, `customer_id`, `appointment_id`, `business_date`, `opened_at`, `closed_at`, `status`, `subtotal_cents`, `item_discount_cents`, `order_discount_cents`, `taxable_amount_cents`, `gst_cents`, `total_cents`, `paid_cents`, `balance_due_cents`, `created_by`, `voided_at`, `voided_by`, `void_reason`, `created_at`, `updated_at`.

### `order_items`

Line items.

Columns: `id`, `order_id`, `line_no`, `item_type`, `service_id`, `product_id`, `card_type_id`, `description_snapshot`, `staff_id`, `quantity`, `unit_price_cents`, `gross_cents`, `discount_cents`, `net_cents`, `gst_cents`, `commission_eligible`, `status`, `created_at`, `updated_at`.

`item_type`: `service`, `product`, `card_topup`, `card_sale`, `package`, `manual`.

### `payments`

Payment records.

Columns: `id`, `order_id`, `store_id`, `payment_method_id`, `card_id`, `amount_cents`, `reference_no`, `paid_at`, `status`, `created_by`, `voided_at`, `voided_by`, `void_reason`, `created_at`, `updated_at`.

### `payment_methods`

Cash, NETS, PayNow, card, member card.

Columns: `id`, `name`, `method_type`, `settlement_entity_id`, `fee_bps`, `fixed_fee_cents`, `settlement_delay_days`, `is_card_deduction`, `is_active`, `sort_order`, `created_at`, `updated_at`.

`fee_bps`, `fixed_fee_cents` and `settlement_delay_days` are expected
settlement rules. Actual bank/processor matching can be added later.

### `payment_settlement_items`

Expected and actual settlement snapshot for each posted payment.

Columns: `id`, `payment_id`, `payment_method_id`, `processor`, `gross_cents`, `fee_bps`, `fixed_fee_cents`, `fee_cents`, `net_settlement_cents`, `expected_settlement_at`, `actual_settlement_at`, `settlement_ref`, `status`, `calc_json`, `created_at`, `updated_at`.

`status`: `expected`, `settled`, `mismatch`, `waived`.

### `customer_value_lots`

Original source/cost-basis lots for stored value, bonus value, package units and
legacy balances.

Columns: `id`, `card_id`, `customer_id`, `source_order_id`, `source_order_item_id`, `source_payment_id`, `source_lot_id`, `lot_type`, `face_value_cents`, `gross_paid_cents`, `net_received_cents`, `payment_fee_cents`, `total_units`, `remaining_face_value_cents`, `remaining_net_basis_cents`, `remaining_units`, `gst_treatment`, `refund_basis`, `origin_business_date`, `origin_gst_rate_bps`, `calc_json`, `created_at`, `updated_at`.

`lot_type`: `stored_value`, `bonus_value`, `package_units`, `legacy_balance`.

`gst_treatment`: `non_gst_legacy`, `stored_value_defer_to_redemption`, `specified_package_taxed_at_sale`, `taxed_at_redemption`, `exempt`.

`refund_basis`: `net_settled`, `gross_paid`, `face_value`, `manual`.

### `customer_value_movements`

Append-only movement ledger against value lots.

Columns: `id`, `lot_id`, `movement_type`, `order_id`, `order_item_id`, `refund_id`, `face_value_cents`, `net_basis_cents`, `units`, `balance_face_after_cents`, `balance_net_after_cents`, `units_after`, `reason`, `created_by`, `created_at`.

`movement_type`: `issue`, `bonus`, `redeem`, `convert`, `refund`, `expire`, `adjust`.

### `refunds`

Refund workflow.

Columns: `id`, `order_id`, `payment_id`, `store_id`, `amount_cents`, `reason`, `status`, `requested_by`, `approved_by`, `approved_at`, `refunded_at`, `created_at`, `updated_at`.

## 7. Commission and Payroll

### `commission_rules`

Versioned commission rules.

Columns: `id`, `name`, `scope_type`, `scope_id`, `item_type`, `service_id`, `product_id`, `staff_role`, `rule_type`, `rate_bps`, `fixed_amount_cents`, `threshold_cents`, `cap_cents`, `split_mode`, `effective_from`, `effective_to`, `is_active`, `created_at`, `updated_at`.

### `commission_entries`

Calculated commission per order item/staff.

Columns: `id`, `order_id`, `order_item_id`, `staff_id`, `store_id`, `business_date`, `rule_id`, `base_amount_cents`, `rate_bps`, `fixed_amount_cents`, `commission_cents`, `status`, `payroll_run_id`, `calc_json`, `created_at`, `updated_at`.

### `payroll_rule_versions`

Versioned statutory and company payroll rule payloads.

Columns: `id`, `country`, `rule_type`, `name`, `version`, `effective_from`, `effective_to`, `source_url`, `rules_json`, `created_by`, `created_at`, `updated_at`.

`rule_type`: `cpf`, `sdl`, `wp_levy`, `sp_levy`, `attendance`, `overtime`, `deduction`, `staff_cost`.

`staff_cost` versions store owner-only allocation rules, for example
`quota_credit_unit_cents`, local quota credit, WP/SP quota consumption,
insurance, housing, transport, training or other internal cost lines.

### `payroll_runs`

Monthly payroll batch.

Columns: `id`, `entity_id`, `store_id`, `period_start`, `period_end`, `status`, `rule_version_ids_json`, `gross_cents`, `employee_cpf_cents`, `employer_cpf_cents`, `sdl_cents`, `foreign_worker_levy_cents`, `net_pay_cents`, `company_cost_cents`, `quota_credit_cents`, `quota_consumption_cost_cents`, `actual_staff_cost_cents`, `prepared_by`, `approved_by`, `approved_at`, `paid_at`, `locked_at`, `created_at`, `updated_at`.

`store_id` is nullable for entity-wide or group payroll runs.

### `payroll_items`

One payslip per staff per run.

Columns: `id`, `payroll_run_id`, `staff_id`, `entity_id`, `primary_store_id`, `basic_pay_cents`, `hourly_pay_cents`, `ot_pay_cents`, `commission_cents`, `allowance_cents`, `bonus_cents`, `deduction_cents`, `gross_pay_cents`, `employee_cpf_cents`, `employer_cpf_cents`, `sdl_cents`, `foreign_worker_levy_cents`, `net_pay_cents`, `company_cost_cents`, `quota_generated_units_bps`, `quota_consumed_units_bps`, `quota_credit_cents`, `quota_consumption_cost_cents`, `actual_staff_cost_cents`, `attendance_summary_json`, `commission_summary_json`, `statutory_calc_json`, `boss_cost_snapshot_json`, `status`, `created_at`, `updated_at`.

`company_cost_cents` is statutory payroll cost. `actual_staff_cost_cents` is
owner-only internal cost used for P&L and ROI.

### `payroll_adjustments`

Manual additions/deductions with approval.

Columns: `id`, `staff_id`, `payroll_run_id`, `adjustment_type`, `amount_cents`, `taxability`, `cpf_applicable`, `sdl_applicable`, `reason`, `status`, `requested_by`, `approved_by`, `approved_at`, `created_at`, `updated_at`.

### `cpf_calculations`

CPF calculation snapshot per payroll item.

Columns: `id`, `payroll_item_id`, `staff_id`, `rule_version_id`, `cpf_status`, `age_band`, `ordinary_wage_cents`, `additional_wage_cents`, `total_wage_cents`, `total_cpf_cents`, `employee_cpf_cents`, `employer_cpf_cents`, `rounding_json`, `created_at`.

### `sdl_calculations`

SDL calculation snapshot per payroll item.

Columns: `id`, `payroll_item_id`, `staff_id`, `rule_version_id`, `wage_cents`, `raw_sdl_cents`, `payable_sdl_cents`, `created_at`.

### `levy_calculations`

WP/SP levy calculation snapshot per payroll item.

Columns: `id`, `payroll_item_id`, `staff_id`, `work_pass_id`, `rule_version_id`, `pass_type`, `sector`, `tier`, `skill_tier`, `days_payable`, `monthly_levy_cents`, `daily_levy_cents`, `payable_levy_cents`, `quota_snapshot_json`, `created_at`.

## 8. Reports and Exports

### `report_exports`

Generated CSV/PDF exports.

Columns: `id`, `report_type`, `entity_id`, `store_id`, `period_start`, `period_end`, `filters_json`, `file_key`, `created_by`, `created_at`.

### `settings`

Small key/value settings that do not deserve a table.

Columns: `key`, `scope_type`, `scope_id`, `value_json`, `updated_by`, `updated_at`.

Unique key: `(key, scope_type, scope_id)`.

## 9. MRRJ Live Sync

These tables are an operational ledger for current 茂日 data sync. They are
separate from business tables so dry-runs and schema discovery cannot corrupt
orders, member balances, payroll or commission.

### `mrrj_sync_runs`

One row per scheduled or manual sync attempt.

Columns: `id`, `source`, `mode`, `status`, `dry_run`, `full_sync`, `target_date`, `endpoints_json`, `store_ids_json`, `started_at`, `finished_at`, `total_records`, `inserted_records`, `updated_records`, `unchanged_records`, `skipped_records`, `error`, `metadata_json`, `created_at`, `updated_at`.

`status`: `started`, `skipped`, `ok`, `failed`.

### `mrrj_sync_cursors`

Checkpoint per endpoint/store so reruns are idempotent.

Columns: `source`, `endpoint`, `source_store_id`, `cursor_key`, `cursor_value`, `last_run_id`, `last_success_at`, `updated_at`.

Primary key: `(source, endpoint, source_store_id, cursor_key)`.

### `mrrj_sync_items`

Raw source item ledger. It stores the source payload and checksum before any
business-table mapping is enabled.

Columns: `id`, `run_id`, `endpoint`, `source_store_id`, `source_id`, `source_updated_at`, `checksum`, `target_table`, `target_id`, `status`, `action`, `error`, `raw_json`, `first_seen_at`, `last_seen_at`, `created_at`, `updated_at`.

Unique key: `(endpoint, source_store_id, source_id)`.
