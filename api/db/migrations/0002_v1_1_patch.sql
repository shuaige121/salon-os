-- Salon OS · D1 Schema v1.1 patch · 2026-04-23
-- Fixes:
--   1) sys_users.employee_id FK → emp_employees(id)
--   2) sys_user_roles.scope_store_id FK → org_stores(id)
--   3) sys_user_roles.scope_entity_id + FK → org_entities(id) + composite UNIQUE
--   4) cst_complaints.status enum aligns with MASTER-PLAN
--   5) sys_transform_log table

PRAGMA foreign_keys = OFF;

ALTER TABLE sys_users RENAME TO sys_users_old;

CREATE TABLE sys_users (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  login_name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone_e164        TEXT,
  email             TEXT COLLATE NOCASE,
  password_hash     TEXT,
  webauthn_key      TEXT,
  employee_id       TEXT,
  status            TEXT NOT NULL DEFAULT 'active',
  last_login_at     TEXT,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until      TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (employee_id) REFERENCES emp_employees(id)
);

INSERT INTO sys_users (
  id, tenant_id, login_name, phone_e164, email, password_hash, webauthn_key,
  employee_id, status, last_login_at, failed_login_count, locked_until, created_at, updated_at
)
SELECT
  id, tenant_id, login_name, phone_e164, email, password_hash, webauthn_key,
  employee_id, status, last_login_at, failed_login_count, locked_until, created_at, updated_at
FROM sys_users_old;

DROP TABLE sys_users_old;

CREATE INDEX idx_sys_users_tenant ON sys_users(tenant_id);
CREATE INDEX idx_sys_users_employee ON sys_users(employee_id);

ALTER TABLE sys_user_roles RENAME TO sys_user_roles_old;

CREATE TABLE sys_user_roles (
  user_id           TEXT NOT NULL,
  role_id           TEXT NOT NULL,
  scope_store_id    TEXT,
  scope_entity_id   TEXT,
  granted_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  granted_by        TEXT,
  UNIQUE (user_id, role_id, scope_store_id, scope_entity_id),
  FOREIGN KEY (user_id) REFERENCES sys_users(id),
  FOREIGN KEY (role_id) REFERENCES sys_roles(id),
  FOREIGN KEY (scope_store_id) REFERENCES org_stores(id),
  FOREIGN KEY (scope_entity_id) REFERENCES org_entities(id)
);

INSERT INTO sys_user_roles (
  user_id, role_id, scope_store_id, scope_entity_id, granted_at, granted_by
)
SELECT
  user_id, role_id, scope_store_id, NULL, granted_at, granted_by
FROM sys_user_roles_old;

DROP TABLE sys_user_roles_old;

CREATE INDEX idx_user_roles_user ON sys_user_roles(user_id);
CREATE INDEX idx_user_roles_role ON sys_user_roles(role_id);
CREATE INDEX idx_user_roles_store ON sys_user_roles(scope_store_id);
CREATE INDEX idx_user_roles_entity ON sys_user_roles(scope_entity_id);

ALTER TABLE cst_complaints RENAME TO cst_complaints_old;

CREATE TABLE cst_complaints (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  customer_id       TEXT,
  store_id          TEXT,
  category          TEXT,
  severity          TEXT NOT NULL DEFAULT 'normal',
  channel           TEXT,
  summary           TEXT NOT NULL,
  detail            TEXT,
  assigned_to       TEXT,
  sla_due_at        TEXT,
  status            TEXT NOT NULL DEFAULT 'received',
  resolution        TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  resolved_at       TEXT,
  CHECK (status IN ('received', 'in_review', 'in_progress', 'resolved', 'escalated', 'closed')),
  FOREIGN KEY (customer_id) REFERENCES cst_customers(id),
  FOREIGN KEY (store_id) REFERENCES org_stores(id)
);

INSERT INTO cst_complaints (
  id, tenant_id, customer_id, store_id, category, severity, channel, summary, detail,
  assigned_to, sla_due_at, status, resolution, created_at, resolved_at
)
SELECT
  id,
  tenant_id,
  customer_id,
  store_id,
  category,
  severity,
  channel,
  summary,
  detail,
  assigned_to,
  sla_due_at,
  CASE
    WHEN status IS NULL OR TRIM(status) = '' OR status = 'open' THEN 'received'
    WHEN status IN ('in_progress', 'resolved', 'closed') THEN status
    ELSE 'received'
  END,
  resolution,
  created_at,
  resolved_at
FROM cst_complaints_old;

DROP TABLE cst_complaints_old;

CREATE INDEX idx_complaint_status ON cst_complaints(status, sla_due_at);
CREATE INDEX idx_complaint_store ON cst_complaints(store_id);

CREATE TABLE IF NOT EXISTS sys_transform_log (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id            TEXT NOT NULL,
  source_key        TEXT NOT NULL,
  endpoint          TEXT,
  records_in        INTEGER NOT NULL DEFAULT 0,
  records_written   INTEGER NOT NULL DEFAULT 0,
  records_skipped   INTEGER NOT NULL DEFAULT 0,
  errors_json       TEXT,
  started_at        TEXT NOT NULL,
  finished_at       TEXT,
  status            TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transform_run ON sys_transform_log(run_id);
CREATE INDEX IF NOT EXISTS idx_transform_source ON sys_transform_log(source_key);
CREATE INDEX IF NOT EXISTS idx_transform_status ON sys_transform_log(status, started_at);

PRAGMA foreign_keys = ON;
