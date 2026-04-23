-- Salon OS · D1 Schema v1.2 patch · 2026-04-24
-- Changes:
--   1) sys_settings + 5 default seeds
--   2) org_entities branding / Meta / WhatsApp columns
--   3) org_entity_gst_history + seed current entities
--   4) txn_discount_approvals + txn_orders.discount_approval_id
--   5) closed-store placeholder entities for historical Callista stores
--   6) prd_gifts
--   7) prd_coupon_templates
--   8) prd_coupon_instances
--   9) sys_gift_coupon_audit

PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS sys_settings (
  key               TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  category          TEXT NOT NULL,
  value             TEXT NOT NULL,
  value_type        TEXT NOT NULL DEFAULT 'text',
  description       TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_sys_settings_tenant_category ON sys_settings(tenant_id, category);

INSERT OR IGNORE INTO sys_settings (key, tenant_id, category, value, value_type, description) VALUES
  ('pos_bank_slip_threshold_cents', 'dan_hana_group', 'pos', '100000', 'integer', 'Require bank slip upload for orders >= SGD 1000'),
  ('pos_customer_signature_threshold_cents', 'dan_hana_group', 'pos', '50000', 'integer', 'Require customer signature for card sales >= SGD 500'),
  ('pos_auto_sign_threshold_cents', 'dan_hana_group', 'pos', '5000', 'integer', 'Allow employee-only sign for walk-in orders <= SGD 50'),
  ('complaint_default_sla_hours', 'dan_hana_group', 'complaint', '24', 'integer', 'Default complaint SLA in hours'),
  ('discount_approval_threshold_bp', 'dan_hana_group', 'discount', '1000', 'integer', 'Default discount approval threshold in basis points');

ALTER TABLE org_entities ADD COLUMN brand_name TEXT;
ALTER TABLE org_entities ADD COLUMN fb_page_id TEXT;
ALTER TABLE org_entities ADD COLUMN fb_page_name TEXT;
ALTER TABLE org_entities ADD COLUMN wa_business_account_id TEXT;
ALTER TABLE org_entities ADD COLUMN wa_phone_number_id TEXT;

INSERT OR IGNORE INTO org_entities (
  id,
  tenant_id,
  uen,
  legal_name,
  brand_name,
  entity_type,
  gst_registered,
  gst_number,
  incorporated_at,
  status,
  created_at,
  updated_at
)
SELECT
  'ent_placeholder_callista_spa_closed_2024',
  'dan_hana_group',
  'placeholder_callista_spa_closed_2024',
  '庄严',
  'Callista@Spa (closed 2024) [placeholder]',
  'sole_prop',
  0,
  NULL,
  NULL,
  'dormant',
  strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE EXISTS (
  SELECT 1
  FROM org_stores
  WHERE entity_id IS NULL
    AND LOWER(display_name) = 'callista@spa'
)
  AND NOT EXISTS (
    SELECT 1
    FROM org_entities
    WHERE id = 'ent_placeholder_callista_spa_closed_2024'
       OR brand_name = 'Callista@Spa (closed 2024) [placeholder]'
  );

INSERT OR IGNORE INTO org_entities (
  id,
  tenant_id,
  uen,
  legal_name,
  brand_name,
  entity_type,
  gst_registered,
  gst_number,
  incorporated_at,
  status,
  created_at,
  updated_at
)
SELECT
  'ent_placeholder_callistabeauty_closed_2023',
  'dan_hana_group',
  'placeholder_callistabeauty_closed_2023',
  '庄严',
  'callistabeauty (closed 2023) [placeholder]',
  'sole_prop',
  0,
  NULL,
  NULL,
  'dormant',
  strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE EXISTS (
  SELECT 1
  FROM org_stores
  WHERE entity_id IS NULL
    AND LOWER(display_name) = 'callistabeauty'
)
  AND NOT EXISTS (
    SELECT 1
    FROM org_entities
    WHERE id = 'ent_placeholder_callistabeauty_closed_2023'
       OR brand_name = 'callistabeauty (closed 2023) [placeholder]'
  );

UPDATE org_stores
SET
  entity_id = 'ent_placeholder_callista_spa_closed_2024',
  needs_review = 1,
  notes = CASE
    WHEN notes IS NULL OR TRIM(notes) = '' THEN 'Placeholder entity attached in v1.2 migration; original legal entity unknown.'
    WHEN instr(notes, 'Placeholder entity attached in v1.2 migration') > 0 THEN notes
    ELSE notes || ' | Placeholder entity attached in v1.2 migration; original legal entity unknown.'
  END,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE entity_id IS NULL
  AND LOWER(display_name) = 'callista@spa';

UPDATE org_stores
SET
  entity_id = 'ent_placeholder_callistabeauty_closed_2023',
  needs_review = 1,
  notes = CASE
    WHEN notes IS NULL OR TRIM(notes) = '' THEN 'Placeholder entity attached in v1.2 migration; original legal entity unknown.'
    WHEN instr(notes, 'Placeholder entity attached in v1.2 migration') > 0 THEN notes
    ELSE notes || ' | Placeholder entity attached in v1.2 migration; original legal entity unknown.'
  END,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE entity_id IS NULL
  AND LOWER(display_name) = 'callistabeauty';

CREATE TABLE IF NOT EXISTS org_entity_gst_history (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_id         TEXT NOT NULL,
  is_registered     INTEGER NOT NULL DEFAULT 0,
  gst_number        TEXT,
  effective_from    TEXT NOT NULL,
  effective_to      TEXT,
  note              TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id),
  UNIQUE (entity_id, effective_from)
);
CREATE INDEX IF NOT EXISTS idx_org_entity_gst_history_entity_from ON org_entity_gst_history(entity_id, effective_from DESC);

INSERT OR IGNORE INTO org_entity_gst_history (
  entity_id,
  is_registered,
  gst_number,
  effective_from,
  effective_to,
  note
)
SELECT
  e.id,
  0,
  NULL,
  '2020-01-01',
  NULL,
  'Seeded by v1.2 migration.'
FROM org_entities e;

CREATE TABLE IF NOT EXISTS txn_discount_approvals (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  entity_id         TEXT,
  store_id          TEXT,
  requested_by      TEXT,
  approved_by       TEXT,
  approval_level    TEXT NOT NULL DEFAULT 'manager',
  status            TEXT NOT NULL DEFAULT 'approved',
  discount_type     TEXT NOT NULL DEFAULT 'amount',
  discount_cents    INTEGER NOT NULL DEFAULT 0,
  discount_bp       INTEGER NOT NULL DEFAULT 0,
  reason            TEXT,
  requested_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_at        TEXT,
  expires_at        TEXT,
  note              TEXT,
  FOREIGN KEY (entity_id)    REFERENCES org_entities(id),
  FOREIGN KEY (store_id)     REFERENCES org_stores(id),
  FOREIGN KEY (requested_by) REFERENCES emp_employees(id),
  FOREIGN KEY (approved_by)  REFERENCES emp_employees(id)
);
CREATE INDEX IF NOT EXISTS idx_txn_discount_approvals_store_status ON txn_discount_approvals(store_id, status, requested_at DESC);

ALTER TABLE txn_orders ADD COLUMN discount_approval_id TEXT REFERENCES txn_discount_approvals(id);

CREATE TABLE IF NOT EXISTS prd_gifts (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  entity_id         TEXT,
  store_id          TEXT,
  sku               TEXT,
  name              TEXT NOT NULL,
  points_cost       INTEGER NOT NULL DEFAULT 0,
  stock_qty         INTEGER NOT NULL DEFAULT 0,
  value_cents       INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'active',
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id),
  FOREIGN KEY (store_id)  REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_prd_gifts_store_status ON prd_gifts(store_id, status);

CREATE TABLE IF NOT EXISTS prd_coupon_templates (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  entity_id         TEXT,
  store_id          TEXT,
  name              TEXT NOT NULL,
  kind              TEXT NOT NULL,                         -- 'discount' | 'voucher' | 'project'
  value             INTEGER NOT NULL DEFAULT 0,           -- bps for discount, cents for voucher, count for project
  threshold_cents   INTEGER NOT NULL DEFAULT 0,
  service_ids_json  TEXT,
  validity_days     INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'active',
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id),
  FOREIGN KEY (store_id)  REFERENCES org_stores(id)
);

CREATE TABLE IF NOT EXISTS prd_coupon_instances (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  template_id       TEXT NOT NULL,
  customer_id       TEXT,
  issued_store_id   TEXT,
  issued_by         TEXT,
  code              TEXT UNIQUE,
  status            TEXT NOT NULL DEFAULT 'issued',       -- issued | redeemed | expired | void
  issued_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at        TEXT,
  redeemed_at       TEXT,
  redeemed_order_id TEXT,
  note              TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (template_id)       REFERENCES prd_coupon_templates(id),
  FOREIGN KEY (customer_id)       REFERENCES cst_customers(id),
  FOREIGN KEY (issued_store_id)   REFERENCES org_stores(id),
  FOREIGN KEY (issued_by)         REFERENCES emp_employees(id),
  FOREIGN KEY (redeemed_order_id) REFERENCES txn_orders(id)
);
CREATE INDEX IF NOT EXISTS idx_prd_coupon_instances_customer_status ON prd_coupon_instances(customer_id, status, expires_at);

CREATE TABLE IF NOT EXISTS sys_gift_coupon_audit (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  actor_user_id     TEXT,
  subject_type      TEXT NOT NULL,                         -- 'gift' | 'coupon_template' | 'coupon_instance'
  subject_id        TEXT NOT NULL,
  action            TEXT NOT NULL,
  old_json          TEXT,
  new_json          TEXT,
  note              TEXT,
  occurred_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (actor_user_id) REFERENCES sys_users(id)
);
CREATE INDEX IF NOT EXISTS idx_gift_coupon_audit_subject ON sys_gift_coupon_audit(subject_type, subject_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_gift_coupon_audit_actor ON sys_gift_coupon_audit(actor_user_id, occurred_at DESC);

PRAGMA foreign_keys = ON;
