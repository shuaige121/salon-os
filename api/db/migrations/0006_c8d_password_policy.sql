-- Salon OS · D1 migration 0006 · C8-D password policy · 2026-04-24
--
-- Launch-blocking security requirement from user (2026-04-24 verbatim):
--   "初始密码都 6 个 0 第一次登录充值[=改], 管理员可以还帮人重置为初始状态"
-- → Every user's initial password is `000000` (6 zeros).
-- → On first login (password_changed_at IS NULL) the server forces the
--   user to change their password before issuing a full session.
-- → An admin endpoint resets any user's password back to `000000` + clears
--   password_changed_at to re-trigger the forced-change flow on next login.
--
-- What this migration does
-- ------------------------
--   1. Adds `sys_users.password_changed_at TEXT NULL` if not already present.
--      Stored as ISO-8601 UTC via the same `strftime('%Y-%m-%dT%H:%M:%fZ','now')`
--      convention used by created_at/updated_at. `NULL` means the user is
--      still on the initial `000000` password and the login guard will
--      force a change before issuing a full session.
--
-- Idempotency
-- -----------
-- SQLite doesn't support `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`. We
-- follow the same rebuild recipe as migrations 0002 and 0005:
--   1. Drop any prior scratch table (defensive; belt-and-braces).
--   2. Create sys_users_new with the post-migration shape.
--   3. INSERT from sys_users, hard-setting password_changed_at = NULL.
--      The column reference uses a name that only exists on the NEW table,
--      so the SELECT projection never touches the source's missing column.
--      Works on both pre-migration (column absent) and post-migration
--      (column present) source shapes — uniformly yielding NULL for every
--      existing row.
--   4. Swap: DROP sys_users, RENAME sys_users_new → sys_users.
--   5. Recreate indexes (they follow the table).
--
-- This is identical to the 0005 contract for txn_orders / org_entities — no
-- new conventions introduced, just the one-column extension.
--
-- FK safety
-- ---------
-- sys_users.employee_id → emp_employees(id) FK is preserved by rewriting
-- it in the new CREATE TABLE. Inbound FKs (sys_user_roles.user_id,
-- txn_discount_approvals.approver_id) follow the RENAME per SQLite spec.
-- `PRAGMA foreign_keys = OFF` during the rebuild avoids a cascade on the
-- DROP; we re-enable at the end.
--
-- Post-migration semantic
-- -----------------------
-- Every existing user row gets password_changed_at = NULL on apply. That
-- means on their NEXT login they will be redirected into the force-change
-- flow. This is the safe default: before C8-D there was no enforced initial
-- policy, so we treat the whole user population as "hasn't changed from
-- initial". Operators who want to exempt specific service accounts can run
-- a targeted UPDATE post-migration (documented in the deployment runbook).

PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

-- ════════════════════════════════════════════════════════════════════════
-- sys_users rebuild · add password_changed_at
-- ════════════════════════════════════════════════════════════════════════

DROP TABLE IF EXISTS sys_users_new;

CREATE TABLE sys_users_new (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL DEFAULT 'dan_hana_group',
  login_name         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone_e164         TEXT,
  email              TEXT COLLATE NOCASE,
  password_hash      TEXT,
  webauthn_key       TEXT,
  employee_id        TEXT,
  status             TEXT NOT NULL DEFAULT 'active',
  last_login_at      TEXT,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until       TEXT,
  -- C8-D: NULL = user still on initial '000000' password; non-null = user
  -- has changed it at least once. The login handler forces a change when
  -- NULL; the admin-reset endpoint clears this back to NULL after reset.
  password_changed_at TEXT,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (employee_id) REFERENCES emp_employees(id)
);

-- Copy every row from the old table into the new one, hard-setting
-- password_changed_at = NULL (force-change required on next login).
--
-- The projection deliberately does NOT reference
-- source.password_changed_at; that way the same SELECT compiles whether
-- the source has the column (post-migration re-apply) or not (fresh
-- pre-migration apply). On re-apply the existing value is discarded and
-- replaced with NULL — equivalent in semantic to "re-require the change",
-- which is an acceptable QA re-apply behaviour (prod double-apply is
-- prevented by D1's d1_migrations tracker).
INSERT INTO sys_users_new (
  id, tenant_id, login_name, phone_e164, email, password_hash, webauthn_key,
  employee_id, status, last_login_at, failed_login_count, locked_until,
  password_changed_at, created_at, updated_at
)
SELECT
  id, tenant_id, login_name, phone_e164, email, password_hash, webauthn_key,
  employee_id, status, last_login_at, failed_login_count, locked_until,
  NULL,
  created_at, updated_at
FROM sys_users;

-- Swap.
DROP TABLE sys_users;
ALTER TABLE sys_users_new RENAME TO sys_users;

-- Rebuild indexes that were attached to the old table.
CREATE INDEX IF NOT EXISTS idx_sys_users_tenant   ON sys_users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sys_users_employee ON sys_users(employee_id);

COMMIT;

PRAGMA foreign_keys = ON;
