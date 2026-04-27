# Schema Alignment Plan

The target schema is [schema.sql](./schema.sql). Treat the current
`api/db/schema.sql` as an implementation snapshot, not the final product model.

## Direction

- Move from prefix-heavy platform tables to direct business tables.
- Keep one group, many stores, many legal entities.
- Keep strict money/payroll/audit history.
- Remove generic ingest/platform tables from the user-facing schema.

## Current To Target Mapping

| Current table | Target table | Action |
|---|---|---|
| `sys_users` | `users` | Rename/simplify fields. Drop WebAuthn for MVP. |
| `sys_roles` | enum in `user_roles.role` | Drop separate role table unless dynamic roles become necessary. |
| `sys_user_roles` | `user_roles` + `user_store_access` | Split role from fast store access. |
| `sys_audit_log` | `audit_logs` | Rename and keep append-only. |
| `sys_settings` | `settings` | Rename and store JSON config values. |
| `sys_transform_log` | admin/import-only table | Do not include in product schema. Keep only if migration tooling still needs it. |
| `sys_ingest_jobs` | admin/import-only table | Defer/remove from product schema. |
| `sys_ingest_files` | admin/import-only table | Defer/remove from product schema. |
| `org_entities` | `entities` | Rename and add CPF/MOM refs. |
| `org_addresses` | folded into `stores` | Direct store address fields are enough. |
| `org_stores` | `stores` | Rename and simplify tenant fields. |
| `org_entity_gst_history` | `payroll_rule_versions` or `settings` | Keep GST effective rules as versioned config if needed. |
| `emp_employees` | `staff` | Rename and expand nationality/residency/work-pass related fields. |
| `emp_store_assignments` | `staff_store_assignments` | Rename. |
| `emp_attendance` | `attendance_logs` + `attendance_days` | Split raw clock events from calculated daily snapshot. |
| `cst_customers` | `customers` | Rename. |
| `cst_card_types` | `member_card_types` | Rename. |
| `cst_cards` | `member_cards` + `card_transactions` | Split cached card balance from append-only card ledger. |
| `cst_complaints` | deferred | Not MVP. |
| `prd_categories` | `service_categories` | Rename. |
| `prd_products` | `services` / `products` | Split service catalog from retail product catalog. |
| `txn_orders` | `orders` | Rename and keep business date/store/entity/customer fields. |
| `txn_order_items` | `order_items` | Rename and snapshot description/price/staff. |
| `txn_payments` | `payments` | Rename. |
| `txn_discount_approvals` | deferred or `audit_logs` + settings | Keep later only if discount workflow is still needed. |
| `fin_payment_methods` | `payment_methods` | Rename. |
| `mkt_coupons` | deferred | Not MVP. |
| `mkt_gifts` | deferred | Not MVP. |

## New Target Tables

These are required by the clarified scope and do not exist cleanly in the old
schema:

- `store_opening_hours`
- `store_holidays`
- `staff_employment_terms`
- `staff_work_passes`
- `staff_shifts`
- `staff_time_blocks`
- `attendance_logs`
- `attendance_days`
- `leave_requests`
- `customer_notes`
- `card_transactions`
- `appointments`
- `appointment_services`
- `resources`
- `appointment_resources`
- `refunds`
- `commission_rules`
- `commission_entries`
- `payroll_rule_versions`
- `payroll_runs`
- `payroll_items`
- `payroll_adjustments`
- `cpf_calculations`
- `sdl_calculations`
- `levy_calculations`
- `report_exports`

## Tables To Defer

Do not build UI around these for MVP:

- WhatsApp automation tables.
- Complaint/SLA tables.
- Marketing coupons/gifts tables.
- Generic ingest jobs/files.
- Generic transform log.
- Full accounting ledger.

## Migration Sequence

1. Freeze old platform-style schema changes.
2. Create a fresh local D1/SQLite database from `docs/lean-os/schema.sql`.
3. Seed `entities`, `stores`, `users`, `user_roles`, `user_store_access`.
4. Map old `emp_*`, `cst_*`, `prd_*`, `txn_*`, `fin_*` data into target names.
5. Backfill `card_transactions` from historical card/payment movements where available.
6. Backfill `commission_entries` only after commission rules are confirmed.
7. Start payroll from a clean month; do not infer old CPF/levy snapshots unless required.
8. Point new API contracts at target schema.
9. Only after local verification, write approved D1 migrations.

## Verification Queries

Minimum checks after migration:

```sql
SELECT COUNT(*) FROM stores WHERE status = 'active';
SELECT COUNT(*) FROM staff WHERE status = 'active';
SELECT COUNT(*) FROM customers;
SELECT COUNT(*) FROM orders;
SELECT COUNT(*) FROM order_items;
SELECT COUNT(*) FROM payments;

SELECT order_id
FROM order_items
GROUP BY order_id
HAVING SUM(net_cents + gst_cents) < 0;

SELECT id
FROM orders
WHERE total_cents < 0 OR paid_cents < 0 OR balance_due_cents < 0;

SELECT card_id
FROM card_transactions
GROUP BY card_id
HAVING MIN(balance_after_cents) < 0;
```
