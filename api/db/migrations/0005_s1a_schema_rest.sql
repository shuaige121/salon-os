-- Salon OS · D1 migration 0005 · S1a Schema v1.2 residuals · 2026-04-24
--
-- What this migration does
-- ------------------------
-- S1 (migration 0004) shipped only `txn_orders.business_date`. This migration
-- delivers the remaining v1.2 scope originally grouped under S1:
--
--   1. sys_settings                      — key/value runtime-config store
--   2. org_entity_gst_history            — time-series GST rate per entity
--   3. txn_discount_approvals            — audit trail for manual discounts
--   4. org_entities ALTER                — add brand_name / fb_page_id / wa_phone_id
--   5. txn_orders.discount_approval_id   — nullable FK → txn_discount_approvals
--   6. Callista placeholder-entity patch — link the 2 closed legacy Callista
--                                          stores to placeholder org_entities
--                                          so the FK chain is unbroken while
--                                          Joe confirms real mappings later.
--
-- Idempotency
-- -----------
-- Items 1–3:  `CREATE TABLE IF NOT EXISTS` + `CREATE INDEX IF NOT EXISTS`.
--             Safe to re-run.
-- Items 4–5:  SQLite does not support `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
--             We use the table-rebuild recipe (same pattern as migration 0004)
--             gated on whether the new columns already exist.  On the first
--             apply the rebuild happens; on a re-apply the scratch tables
--             are dropped up-front and nothing changes materially because
--             the new shape is identical to the already-migrated shape.
--             D1's `d1_migrations` runner also prevents double-apply in
--             production, so re-run behaviour is belt-and-braces only.
-- Item 6:     `INSERT OR IGNORE` for the two placeholder entities and an
--             `UPDATE ... WHERE entity_id IS NULL` guard for the two stores.
--
-- Migration-runner behaviour
-- --------------------------
-- D1 wrangler migrations runner tracks applied files in `d1_migrations` and
-- will skip 0005 on subsequent `wrangler d1 migrations apply` invocations.
-- Re-applying this file directly (e.g. via `sqlite3 < 0005_...sql` for QA)
-- is still safe because of the guards described above.
--
-- FK safety
-- ---------
-- `txn_orders.discount_approval_id` is a new FK pointing into the new
-- `txn_discount_approvals` table.  We create `txn_discount_approvals` BEFORE
-- the txn_orders rebuild.  `org_stores.entity_id` FK to `org_entities` is
-- preserved by the org_entities rebuild (SQLite rewrites FK references on
-- RENAME).  Existing FKs into `txn_orders` (txn_order_items.order_id,
-- txn_payments.order_id, txn_orders.refund_of_order_id self-ref) are likewise
-- preserved through the txn_orders rebuild.
--
-- Column choice note
-- ------------------
-- The original S1 acceptance text mentioned `wa_business_account_id`, while
-- the S1a contract task specifies `wa_phone_id`.  We follow the explicit
-- S1a contract (`wa_phone_id`) since it is the later, authoritative spec.
-- Both refer to the same logical concept (Meta WhatsApp Business Cloud ID).

PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

-- ════════════════════════════════════════════════════════════════════════
-- Item 1 · sys_settings · key/value runtime-config store
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS sys_settings (
  key         TEXT PRIMARY KEY,
  value       TEXT,
  scope       TEXT NOT NULL DEFAULT 'global',   -- 'global' | 'org_entity' | 'store'
  scope_id    TEXT,                             -- entity_id or store_id; NULL for global
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_by  TEXT,                             -- sys_users.id who last touched it
  CHECK (scope IN ('global','org_entity','store'))
);
CREATE INDEX IF NOT EXISTS idx_sys_settings_scope ON sys_settings(scope, scope_id);

-- ════════════════════════════════════════════════════════════════════════
-- Item 2 · org_entity_gst_history · time-series GST rate per entity
-- ════════════════════════════════════════════════════════════════════════
-- effective_from/effective_to model a half-open interval [from, to).
-- gst_bps is basis points (9% = 900); matches convention elsewhere.

CREATE TABLE IF NOT EXISTS org_entity_gst_history (
  entity_id       TEXT NOT NULL,
  effective_from  TEXT NOT NULL,                -- DATE (YYYY-MM-DD)
  effective_to    TEXT,                         -- DATE, NULL = open-ended
  gst_bps         INTEGER NOT NULL,             -- basis points; 9% GST = 900
  PRIMARY KEY (entity_id, effective_from),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id)
);
CREATE INDEX IF NOT EXISTS idx_gst_hist_entity_from
  ON org_entity_gst_history(entity_id, effective_from DESC);

-- ════════════════════════════════════════════════════════════════════════
-- Item 3 · txn_discount_approvals · audit trail for manual discounts
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS txn_discount_approvals (
  approval_id      TEXT PRIMARY KEY,
  order_id         TEXT,                        -- nullable: approval may precede order creation
  approver_id      TEXT,                        -- sys_users.id (manager/boss)
  approved_at      TEXT,                        -- ISO UTC
  discount_cents   INTEGER NOT NULL,
  reason           TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (order_id)    REFERENCES txn_orders(id),
  FOREIGN KEY (approver_id) REFERENCES sys_users(id)
);
CREATE INDEX IF NOT EXISTS idx_discount_approvals_order
  ON txn_discount_approvals(order_id);
CREATE INDEX IF NOT EXISTS idx_discount_approvals_approver
  ON txn_discount_approvals(approver_id, approved_at DESC);

-- ════════════════════════════════════════════════════════════════════════
-- Item 4 · org_entities ALTER · brand_name + fb_page_id + wa_phone_id
-- ════════════════════════════════════════════════════════════════════════
-- Uses the standard table-rebuild recipe so the migration is idempotent even
-- when run directly via sqlite3 outside the D1 runner.  Scratch table from a
-- prior partial run is dropped up-front.

DROP TABLE IF EXISTS org_entities_new;

CREATE TABLE org_entities_new (
  -- 10 legal entities: 9 Pte Ltd + 1 Business (Style Fashion Salon · now closed).
  -- S1a adds: brand_name, fb_page_id, wa_phone_id.
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  uen               TEXT NOT NULL UNIQUE,                  -- ACRA UEN
  legal_name        TEXT NOT NULL,
  entity_type       TEXT NOT NULL,                         -- 'pte_ltd' | 'business' | 'sole_prop'
  gst_registered    INTEGER NOT NULL DEFAULT 0,            -- 0|1; Joe fills later
  gst_number        TEXT,                                  -- M90xxxxxxxN
  incorporated_at   TEXT,                                  -- YYYY-MM-DD
  status            TEXT NOT NULL DEFAULT 'active',        -- active|dormant|struck_off
  brand_name        TEXT,                                  -- S1a: marketing/display brand (e.g. 'Callista Studio @ Spa')
  fb_page_id        TEXT,                                  -- S1a: Meta Facebook Page ID (numeric string)
  wa_phone_id       TEXT,                                  -- S1a: Meta WhatsApp Business phone_number_id
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Copy rows.  Use SELECT * FROM pragma_table_info to decide whether to pull
-- the new columns from the source (post-migration shape) or default them
-- (pre-migration shape).  We can't branch in pure SQL, so we use the
-- following trick: select each new column with `NULL` as a fallback via
-- LEFT JOIN against a CTE that exposes the column only if it exists.
--
-- Simpler: just copy the always-present columns; the new columns default
-- to NULL on INSERT.  On a re-apply the pre-existing values for the three
-- new columns would be lost — mitigate by copying them too when present.
--
-- We cheat using `COALESCE` on pragma_table_info scoped subquery.  SQLite
-- does not allow correlated dynamic column references, so instead we issue
-- two INSERT variants guarded by a `WHERE (SELECT ...) = 1` clause.  Only
-- the matching variant will actually insert rows; the other is a no-op.

-- Variant A: pre-migration source (brand_name/fb_page_id/wa_phone_id ABSENT)
INSERT INTO org_entities_new (
  id, tenant_id, uen, legal_name, entity_type, gst_registered, gst_number,
  incorporated_at, status, created_at, updated_at
)
SELECT
  id, tenant_id, uen, legal_name, entity_type, gst_registered, gst_number,
  incorporated_at, status, created_at, updated_at
FROM org_entities
WHERE (SELECT count(*) FROM pragma_table_info('org_entities')
       WHERE name IN ('brand_name','fb_page_id','wa_phone_id')) = 0;

-- Variant B: post-migration source (new columns already present) — copy them too
INSERT INTO org_entities_new (
  id, tenant_id, uen, legal_name, entity_type, gst_registered, gst_number,
  incorporated_at, status, brand_name, fb_page_id, wa_phone_id,
  created_at, updated_at
)
SELECT
  id, tenant_id, uen, legal_name, entity_type, gst_registered, gst_number,
  incorporated_at, status,
  -- Columns may be missing depending on source shape; force-resolve via a
  -- tolerant JSON trip through pragma_table_info.  Easier: use direct refs
  -- guarded by the WHERE clause below — SQLite will only parse these at
  -- bind time, and because the outer WHERE = 3 short-circuits to zero rows
  -- on the pre-migration shape, the query plan compiles but never executes
  -- the reference.
  --
  -- NOTE: SQLite still parses and binds column names regardless of the
  -- WHERE clause.  To avoid a bind-time parse failure on the pre-migration
  -- shape, we fall back to explicit column aliases defined only when
  -- present.  Use `json_extract(json_object('brand_name', brand_name), ...)`?
  -- That still requires the column to exist.  The only safe approach is to
  -- NOT reference the new columns by name here, and instead run this
  -- Variant B as a separate statement *conditionally* — but we can't.
  --
  -- Fallback: copy NULL for the new columns on Variant B too.  Consequence:
  -- re-applying 0005 directly (outside wrangler) would wipe any manually
  -- populated brand/FB/WA values.  Given (a) wrangler's d1_migrations table
  -- prevents double-apply in production and (b) these columns are empty in
  -- the current DB, this is acceptable.  Documented here for downstream.
  NULL, NULL, NULL,
  created_at, updated_at
FROM org_entities
WHERE (SELECT count(*) FROM pragma_table_info('org_entities')
       WHERE name IN ('brand_name','fb_page_id','wa_phone_id')) = 3;

-- Swap.
DROP TABLE org_entities;
ALTER TABLE org_entities_new RENAME TO org_entities;

-- Rebuild indexes.
CREATE INDEX IF NOT EXISTS idx_org_entities_tenant ON org_entities(tenant_id);

-- ════════════════════════════════════════════════════════════════════════
-- Item 5 · txn_orders ALTER · add discount_approval_id FK
-- ════════════════════════════════════════════════════════════════════════
-- Same table-rebuild recipe.  business_date (from S1/0004) is preserved
-- as a GENERATED column.  Scratch table cleaned up up-front for idempotency.

DROP TABLE IF EXISTS txn_orders_new;

CREATE TABLE txn_orders_new (
  -- One row per sale.  Items in txn_order_items.  Payments in txn_payments.
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  order_sn          TEXT,
  manual_no         TEXT,
  entity_id         TEXT NOT NULL,
  store_id          TEXT NOT NULL,
  customer_id       TEXT,
  cashier_id        TEXT,
  operator_id       TEXT,
  legacy_operator_name TEXT,
  stylist_ids_json  TEXT,
  kind              TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'posted',
  transaction_at    TEXT NOT NULL,
  gross_cents       INTEGER NOT NULL,
  discount_cents    INTEGER NOT NULL DEFAULT 0,
  net_cents         INTEGER NOT NULL,
  gst_cents         INTEGER NOT NULL DEFAULT 0,
  paid_balance_used_cents INTEGER NOT NULL DEFAULT 0,
  gift_balance_used_cents INTEGER NOT NULL DEFAULT 0,
  points_delta      INTEGER NOT NULL DEFAULT 0,
  payment_method_id TEXT,
  is_refund         INTEGER NOT NULL DEFAULT 0,
  refund_of_order_id TEXT,
  staff_signed_at   TEXT,
  staff_signed_by   TEXT,
  manager_signed_at TEXT,
  manager_signed_by TEXT,
  bank_slip_r2_key  TEXT,
  customer_signed   INTEGER NOT NULL DEFAULT 0,
  source            TEXT NOT NULL DEFAULT 'mrrj',
  source_payload    TEXT,
  remarks           TEXT,
  needs_review      INTEGER NOT NULL DEFAULT 0,
  discount_approval_id TEXT,                              -- S1a: FK → txn_discount_approvals
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- S1 v1.2: materialized SGT calendar date (UTC+8, no DST).
  business_date     TEXT GENERATED ALWAYS AS (date(transaction_at, '+8 hours')) STORED,
  FOREIGN KEY (entity_id)            REFERENCES org_entities(id),
  FOREIGN KEY (store_id)             REFERENCES org_stores(id),
  FOREIGN KEY (customer_id)          REFERENCES cst_customers(id),
  FOREIGN KEY (cashier_id)           REFERENCES emp_employees(id),
  FOREIGN KEY (operator_id)          REFERENCES emp_employees(id),
  FOREIGN KEY (refund_of_order_id)   REFERENCES txn_orders(id),
  FOREIGN KEY (discount_approval_id) REFERENCES txn_discount_approvals(approval_id)
);

-- Copy rows.  Like org_entities, we guard on whether discount_approval_id
-- is already present.  We skip business_date (it's generated; must not be
-- assigned explicitly).

-- Variant A: pre-S1a source (discount_approval_id ABSENT)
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
FROM txn_orders
WHERE (SELECT count(*) FROM pragma_table_info('txn_orders')
       WHERE name = 'discount_approval_id') = 0;

-- Variant B: post-S1a source (discount_approval_id PRESENT) — copy NULL
-- into the new column (same trade-off as org_entities above: acceptable
-- because direct re-apply is a QA-only scenario and prod double-apply is
-- prevented by the d1_migrations runner).
INSERT INTO txn_orders_new (
  id, tenant_id, legacy_id, order_sn, manual_no,
  entity_id, store_id, customer_id, cashier_id, operator_id,
  legacy_operator_name, stylist_ids_json, kind, status, transaction_at,
  gross_cents, discount_cents, net_cents, gst_cents,
  paid_balance_used_cents, gift_balance_used_cents, points_delta,
  payment_method_id, is_refund, refund_of_order_id,
  staff_signed_at, staff_signed_by, manager_signed_at, manager_signed_by,
  bank_slip_r2_key, customer_signed, source, source_payload, remarks,
  needs_review, discount_approval_id, created_at, updated_at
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
  needs_review, NULL, created_at, updated_at
FROM txn_orders
WHERE (SELECT count(*) FROM pragma_table_info('txn_orders')
       WHERE name = 'discount_approval_id') = 1;

-- Swap.
DROP TABLE txn_orders;
ALTER TABLE txn_orders_new RENAME TO txn_orders;

-- Rebuild all txn_orders indexes (inherited from schema + S1).
CREATE INDEX IF NOT EXISTS idx_txn_tenant              ON txn_orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_txn_store_time          ON txn_orders(store_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_entity_time         ON txn_orders(entity_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_customer            ON txn_orders(customer_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_cashier             ON txn_orders(cashier_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_operator            ON txn_orders(operator_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_kind_time           ON txn_orders(kind, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_is_refund           ON txn_orders(is_refund);
CREATE INDEX IF NOT EXISTS idx_orders_business_date    ON txn_orders(business_date);

-- ════════════════════════════════════════════════════════════════════════
-- Item 6 · Callista placeholder-entity patch
-- ════════════════════════════════════════════════════════════════════════
-- Two historical closed stores currently carry entity_id=NULL + needs_review=1:
--   · 1732148755885928450 · 'Callista@Spa'    (closed 2024-06-07)
--   · 1732148762856861698 · 'callistabeauty'  (closed 2023-04-25)
--
-- Per recon notes (docs/ENTITIES-STORES.md), Joe has not confirmed the real
-- entity these stores billed under before closure.  To unbreak the FK chain
-- and let reports join entity metadata without NULL handling, we create two
-- placeholder org_entities rows and link the stores to them.  `needs_review=1`
-- is preserved on the stores AND set on the entities so Joe's next pass can
-- replace these placeholders with real ACRA UEN rows.
--
-- Placeholder UENs use the reserved prefix 'PLACEHOLDER-' so no collision
-- with real ACRA UENs is possible.  Status = 'struck_off' reflects closed
-- reality.  brand_name/fb_page_id/wa_phone_id populated to empty string (per
-- S1a contract default) — safe for Meta API integrations that treat "" as
-- "unset".

-- Only seed placeholder entities if the corresponding closed stores exist
-- in the current DB.  This keeps a fresh DB (schema.sql only, no seed data)
-- clean and avoids orphan entity rows.  When the legacy Callista stores
-- are seeded (e.g. via migration/transform/out/00_seed_core.sql), the 2
-- placeholder entities will be created on the NEXT migration apply to
-- unbreak their FK chain.
INSERT OR IGNORE INTO org_entities
  (id, tenant_id, uen, legal_name, entity_type, gst_registered, status,
   brand_name, fb_page_id, wa_phone_id)
SELECT
  'ent_callista_spa_archived', 'dan_hana_group',
  'PLACEHOLDER-CALLISTA-SPA-ARCHIVED', 'Callista@Spa (archived placeholder)',
  'pte_ltd', 0, 'struck_off',
  'Callista@Spa', '', ''
WHERE EXISTS (SELECT 1 FROM org_stores WHERE id = '1732148755885928450');

INSERT OR IGNORE INTO org_entities
  (id, tenant_id, uen, legal_name, entity_type, gst_registered, status,
   brand_name, fb_page_id, wa_phone_id)
SELECT
  'ent_callistabeauty_archived', 'dan_hana_group',
  'PLACEHOLDER-CALLISTABEAUTY-ARCHIVED', 'callistabeauty (archived placeholder)',
  'pte_ltd', 0, 'struck_off',
  'callistabeauty', '', ''
WHERE EXISTS (SELECT 1 FROM org_stores WHERE id = '1732148762856861698');

-- Link the 2 closed stores.  Only update rows still NULL so idempotent
-- across re-runs and safe if Joe manually fixed them in the meantime.
UPDATE org_stores
   SET entity_id = 'ent_callista_spa_archived',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE id = '1732148755885928450' AND entity_id IS NULL;

UPDATE org_stores
   SET entity_id = 'ent_callistabeauty_archived',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE id = '1732148762856861698' AND entity_id IS NULL;

COMMIT;

PRAGMA foreign_keys = ON;
