-- Salon OS · D1 migration 0004 · S1 Schema v1.2 — txn_orders.business_date · 2026-04-24
--
-- What this migration does
-- ------------------------
-- Adds a materialized SGT (UTC+8) calendar-date column `business_date` to
-- `txn_orders`, implemented as a STORED GENERATED column:
--
--     business_date TEXT GENERATED ALWAYS AS
--         (date(transaction_at, '+8 hours')) STORED
--
-- Rationale
-- ---------
-- SQLite stores datetimes as UTC and its date()/datetime() functions treat
-- the first argument as UTC. Applying the '+8 hours' modifier shifts to
-- Asia/Singapore (SGT, fixed UTC+8, no DST), and date() extracts the local
-- calendar day. Edge cases verified:
--
--     UTC 2024-12-31T16:00:00Z  ->  SGT 2025-01-01 (00:00)  -> business_date = '2025-01-01'
--     UTC 2025-01-01T15:59:59Z  ->  SGT 2025-01-01 (23:59)  -> business_date = '2025-01-01'
--     UTC 2025-01-01T16:00:00Z  ->  SGT 2025-01-02 (00:00)  -> business_date = '2025-01-02'
--
-- Replaces the legacy `idx_txn_date` index (built on `substr(transaction_at, 1, 10)`,
-- a UTC calendar date) with `idx_orders_business_date` on the new column.
--
-- SQLite cannot ALTER TABLE to add a GENERATED column, so this migration uses
-- the standard 12-step rebuild recipe from https://sqlite.org/lang_altertable.html
-- (create new table with target shape, copy data, drop old, rename new, rebuild
-- indexes). The generated column auto-populates for every copied row; no
-- explicit backfill is required.
--
-- Idempotency
-- -----------
-- The migration is idempotent by construction: a stale scratch table is
-- dropped at the top, the copy uses an explicit column list (safe on both the
-- pre-migration and post-migration shape of `txn_orders` because
-- `business_date` is excluded from the SELECT list — it is computed by the
-- generated-column definition on INSERT), and every CREATE INDEX uses
-- IF NOT EXISTS. Re-applying this file on an already-migrated DB rebuilds the
-- table in place without data loss. D1's wrangler migrations runner also
-- prevents double-apply at the runner level via the `d1_migrations` table, so
-- in practice this file runs exactly once.
--
-- FK safety
-- ---------
-- `txn_order_items.order_id`, `txn_payments.order_id`, and the self-reference
-- `txn_orders.refund_of_order_id` all FK into `txn_orders(id)`. The standard
-- rebuild recipe requires `PRAGMA foreign_keys = OFF` during the DROP+RENAME
-- window; SQLite textually rewires FK references on RENAME, so the FKs remain
-- intact once `foreign_keys = ON` is restored at the end.

PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

-- Scrub any scratch table left behind by a prior partial run.
DROP TABLE IF EXISTS txn_orders_new;

-- New shape: identical to the current txn_orders, plus the generated
-- `business_date` column. Keep column order and defaults in sync with
-- api/db/schema.sql.
CREATE TABLE txn_orders_new (
  -- One row per sale. Items in txn_order_items. Payments in txn_payments.
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  order_sn          TEXT,                                  -- mrrj orderSn e.g. 'Z202412070001'
  manual_no         TEXT,                                  -- human ticket number
  entity_id         TEXT NOT NULL,                         -- copied from store.entity at write time (GST)
  store_id          TEXT NOT NULL,
  customer_id       TEXT,                                  -- null for walk-in
  cashier_id        TEXT,                                  -- who rang up (FK emp_employees)
  operator_id       TEXT,                                  -- primary operator
  legacy_operator_name TEXT,                               -- when ID unresolvable (e.g. '店长')
  stylist_ids_json  TEXT,                                  -- JSON array of employee_id (may be empty)
  kind              TEXT NOT NULL,                         -- 'consume' | 'topup' | 'open_card' | 'refund' | 'package_sale' | 'voucher'
  status            TEXT NOT NULL DEFAULT 'posted',        -- 'draft' | 'posted' | 'void'
  transaction_at    TEXT NOT NULL,                         -- when it happened (UTC)
  gross_cents       INTEGER NOT NULL,                      -- pre-discount
  discount_cents    INTEGER NOT NULL DEFAULT 0,
  net_cents         INTEGER NOT NULL,                      -- gross - discount
  gst_cents         INTEGER NOT NULL DEFAULT 0,            -- 0 if entity not GST-registered
  paid_balance_used_cents INTEGER NOT NULL DEFAULT 0,      -- pulled from cst_cards.paid_balance
  gift_balance_used_cents INTEGER NOT NULL DEFAULT 0,
  points_delta      INTEGER NOT NULL DEFAULT 0,
  payment_method_id TEXT,
  is_refund         INTEGER NOT NULL DEFAULT 0,
  refund_of_order_id TEXT,                                 -- original order if this is a refund
  -- double-signature fields (Phase 3 activates them)
  staff_signed_at   TEXT,
  staff_signed_by   TEXT,
  manager_signed_at TEXT,
  manager_signed_by TEXT,
  bank_slip_r2_key  TEXT,                                  -- >$1000 bank slip photo
  customer_signed   INTEGER NOT NULL DEFAULT 0,            -- 1 if customer signed (for sell_card ≥ $500)
  source            TEXT NOT NULL DEFAULT 'mrrj',          -- 'mrrj' (historical) | 'salon-os' (new)
  source_payload    TEXT,                                  -- raw mrrj JSON for traceability
  remarks           TEXT,
  needs_review      INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- S1 v1.2: materialized SGT calendar date (UTC+8, no DST).
  -- STORED so indexes work and writes are cheap; SQLite >= 3.31.
  business_date     TEXT GENERATED ALWAYS AS (date(transaction_at, '+8 hours')) STORED,
  FOREIGN KEY (entity_id)          REFERENCES org_entities(id),
  FOREIGN KEY (store_id)           REFERENCES org_stores(id),
  FOREIGN KEY (customer_id)        REFERENCES cst_customers(id),
  FOREIGN KEY (cashier_id)         REFERENCES emp_employees(id),
  FOREIGN KEY (operator_id)        REFERENCES emp_employees(id),
  FOREIGN KEY (refund_of_order_id) REFERENCES txn_orders(id)
);

-- Copy rows. Explicit column list (no `business_date`) so this statement is
-- valid on both the pre-migration shape (column absent) and the
-- post-migration shape (column present but generated — not assignable).
INSERT INTO txn_orders_new (
  id, tenant_id, legacy_id, order_sn, manual_no,
  entity_id, store_id, customer_id, cashier_id, operator_id,
  legacy_operator_name, stylist_ids_json, kind, status, transaction_at,
  gross_cents, discount_cents, net_cents, gst_cents,
  paid_balance_used_cents, gift_balance_used_cents, points_delta,
  payment_method_id, is_refund, refund_of_order_id,
  staff_signed_at, staff_signed_by, manager_signed_at, manager_signed_by,
  bank_slip_r2_key, customer_signed, source, source_payload, remarks,
  needs_review, created_at, updated_at
)
SELECT
  id, tenant_id, legacy_id, order_sn, manual_no,
  entity_id, store_id, customer_id, cashier_id, operator_id,
  legacy_operator_name, stylist_ids_json, kind, status, transaction_at,
  gross_cents, discount_cents, net_cents, gst_cents,
  paid_balance_used_cents, gift_balance_used_cents, points_delta,
  payment_method_id, is_refund, refund_of_order_id,
  staff_signed_at, staff_signed_by, manager_signed_at, manager_signed_by,
  bank_slip_r2_key, customer_signed, source, source_payload, remarks,
  needs_review, created_at, updated_at
FROM txn_orders;

-- Swap in the new table.
DROP TABLE txn_orders;
ALTER TABLE txn_orders_new RENAME TO txn_orders;

-- Drop the legacy UTC-substring date index (replaced by business_date index).
DROP INDEX IF EXISTS idx_txn_date;

-- Rebuild indexes. All IF NOT EXISTS for idempotency.
CREATE INDEX IF NOT EXISTS idx_txn_tenant              ON txn_orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_txn_store_time          ON txn_orders(store_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_entity_time         ON txn_orders(entity_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_customer            ON txn_orders(customer_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_cashier             ON txn_orders(cashier_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_operator            ON txn_orders(operator_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_kind_time           ON txn_orders(kind, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_is_refund           ON txn_orders(is_refund);
-- New: SGT-aligned calendar-date index, replaces idx_txn_date.
CREATE INDEX IF NOT EXISTS idx_orders_business_date    ON txn_orders(business_date);

COMMIT;

PRAGMA foreign_keys = ON;
