-- Salon OS · D1 migration 0007 · P5-B2 discount approval workflow
--
-- What this migration does
-- ------------------------
-- Migration 0005 shipped a minimal `txn_discount_approvals` schema that only
-- captured the *audit trail* of a manual discount (approver_id, approved_at,
-- discount_cents, reason).  P5-B2 turns this from a passive audit log into an
-- active *workflow*: cashier submits a pending request, an approver reviews
-- and decides (approve|reject).  That requires several new columns:
--
--   status            TEXT     'pending' | 'approved' | 'rejected'
--   requested_by      TEXT     sys_users.id of the cashier who raised it
--   store_id          TEXT     org_stores.id — scope for manager/finance view
--   entity_id         TEXT     org_entities.id — future per-entity finance routing
--   pct               REAL     nullable; percentage form when mode='pct'
--   routed_to_role    TEXT     'manager' | 'finance' | 'boss'
--   rejection_note    TEXT     nullable; set on reject
--   decided_at        TEXT     nullable; set on approve OR reject (separate
--                              from approved_at which pre-existed and is only
--                              set on approve, preserving legacy semantics)
--
-- We ALSO back-fill any existing rows (there are none in prod — table
-- shipped empty on S1a — but the migration is idempotent and survives a
-- seed-first rollout).
--
-- Idempotency
-- -----------
-- SQLite cannot ALTER TABLE ... ADD COLUMN IF NOT EXISTS; we do the
-- standard table-rebuild recipe gated on presence of the new `status`
-- column (checking all 8 would be wasteful; status is the lead signal).
-- On re-apply the scratch table is dropped first and nothing changes
-- materially because the new shape equals the already-migrated shape.
-- D1's d1_migrations runner prevents double-apply in prod; this guard is
-- belt-and-braces for direct `sqlite3 < 0007…sql` QA invocations.
--
-- FK safety
-- ---------
-- Existing FKs on `txn_discount_approvals` (order_id → txn_orders.id,
-- approver_id → sys_users.id) are preserved through the rebuild.  New FKs
-- on requested_by → sys_users.id and store_id → org_stores.id / entity_id →
-- org_entities.id follow the same convention.  `txn_orders.discount_approval_id`
-- FK back into this table's `approval_id` PK is preserved because we keep
-- the PK column name/type unchanged.

PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

-- Guard: only rebuild if `status` column is absent (pre-0007 shape).
-- On re-apply this rebuild is a no-op because the new shape already has
-- `status`; the inner INSERT WHERE clause shorts to zero rows.

DROP TABLE IF EXISTS txn_discount_approvals_new;

CREATE TABLE txn_discount_approvals_new (
  approval_id      TEXT PRIMARY KEY,
  -- Scope / ownership
  tenant_id        TEXT NOT NULL DEFAULT 'dan_hana_group',
  store_id         TEXT,                         -- org_stores.id, scope for manager/finance inbox view
  entity_id        TEXT,                         -- org_entities.id, per-entity finance routing (future)
  order_id         TEXT,                         -- nullable: approval may precede order creation
  -- Participants
  requested_by     TEXT,                         -- sys_users.id of cashier who raised it
  approver_id      TEXT,                         -- sys_users.id who approved/rejected (null while pending)
  -- Workflow fields
  status           TEXT NOT NULL DEFAULT 'pending',   -- 'pending' | 'approved' | 'rejected'
  routed_to_role   TEXT NOT NULL DEFAULT 'manager',   -- 'manager' | 'finance' | 'boss'
  pct              REAL,                         -- percentage form (0-100); null when mode='cents'
  discount_cents   INTEGER NOT NULL,             -- absolute discount amount
  reason           TEXT,
  rejection_note   TEXT,
  -- Timestamps
  approved_at      TEXT,                         -- legacy, only set on approve
  decided_at       TEXT,                         -- set on approve OR reject
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (order_id)     REFERENCES txn_orders(id),
  FOREIGN KEY (approver_id)  REFERENCES sys_users(id),
  FOREIGN KEY (requested_by) REFERENCES sys_users(id),
  FOREIGN KEY (store_id)     REFERENCES org_stores(id),
  FOREIGN KEY (entity_id)    REFERENCES org_entities(id),
  CHECK (status IN ('pending','approved','rejected')),
  CHECK (routed_to_role IN ('manager','finance','boss'))
);

-- Variant A: pre-0007 source (legacy 7-column shape from 0005).
--   Columns present: approval_id, order_id, approver_id, approved_at,
--                    discount_cents, reason, created_at.
--   Back-fill: any legacy row with approver_id set is treated as already
--   approved (status='approved', decided_at = approved_at). Rows with
--   approver_id NULL are preserved as pending.  routed_to_role defaults
--   to 'manager' — safest-minimum; operators can re-route if needed.
INSERT INTO txn_discount_approvals_new (
  approval_id, order_id, approver_id, discount_cents, reason, created_at,
  approved_at, decided_at, status, routed_to_role
)
SELECT
  approval_id,
  order_id,
  approver_id,
  discount_cents,
  reason,
  created_at,
  approved_at,
  approved_at AS decided_at,
  CASE WHEN approver_id IS NOT NULL THEN 'approved' ELSE 'pending' END AS status,
  'manager' AS routed_to_role
FROM txn_discount_approvals
WHERE (SELECT count(*) FROM pragma_table_info('txn_discount_approvals')
       WHERE name = 'status') = 0;

-- Variant B: post-0007 source (new shape already present) — full copy.
INSERT INTO txn_discount_approvals_new (
  approval_id, tenant_id, store_id, entity_id, order_id, requested_by,
  approver_id, status, routed_to_role, pct, discount_cents, reason,
  rejection_note, approved_at, decided_at, created_at
)
SELECT
  approval_id, tenant_id, store_id, entity_id, order_id, requested_by,
  approver_id, status, routed_to_role, pct, discount_cents, reason,
  rejection_note, approved_at, decided_at, created_at
FROM txn_discount_approvals
WHERE (SELECT count(*) FROM pragma_table_info('txn_discount_approvals')
       WHERE name = 'status') = 1;

-- Swap.
DROP TABLE txn_discount_approvals;
ALTER TABLE txn_discount_approvals_new RENAME TO txn_discount_approvals;

-- Rebuild indexes (0005 set) + new workflow indexes.
CREATE INDEX IF NOT EXISTS idx_discount_approvals_order
  ON txn_discount_approvals(order_id);
CREATE INDEX IF NOT EXISTS idx_discount_approvals_approver
  ON txn_discount_approvals(approver_id, approved_at DESC);
-- Inbox queries: pending rows by routed role, newest first.
CREATE INDEX IF NOT EXISTS idx_discount_approvals_inbox
  ON txn_discount_approvals(status, routed_to_role, created_at DESC);
-- Per-store scope (manager inbox).
CREATE INDEX IF NOT EXISTS idx_discount_approvals_store
  ON txn_discount_approvals(store_id, status, created_at DESC);
-- Per-requester history (staff sees own submitted requests).
CREATE INDEX IF NOT EXISTS idx_discount_approvals_requester
  ON txn_discount_approvals(requested_by, created_at DESC);

COMMIT;

PRAGMA foreign_keys = ON;
