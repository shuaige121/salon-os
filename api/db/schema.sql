-- Salon OS · D1 Schema v1.2 · 2026-04-24
--
-- Conventions:
--   - Money:    BIGINT cents (SGD × 100).
--   - IDs:      TEXT. For imported rows we keep the mrrj id verbatim.
--   - Times:    TEXT ISO-8601 UTC (strftime('%Y-%m-%dT%H:%M:%fZ','now')). App renders SGT.
--   - Names:    COLLATE NOCASE on identifier fields so "Joe" = "joe".
--   - Tenant:   All rows carry tenant_id. Single tenant now ('dan_hana_group').
--   - Legacy:   legacy_id column preserves the mrrj source id for reverse lookup.
--   - Review:   needs_review INTEGER (0/1) flags ambiguous rows for human check.
--   - FKs:      ON. PRAGMA enabled at bottom.
--   - Audit:    sys_audit_log is append-only (enforced at app layer + WORM discipline).
--
-- Domains: sys_* auth · org_* org · emp_* HR · cst_* customers · prd_* catalog · txn_* POS · fin_* accounting

-- ════════════════════════════════════════════════════════════════════════
-- sys_*  Authentication + Audit
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS sys_users (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  login_name        TEXT NOT NULL UNIQUE COLLATE NOCASE,   -- employee-no / phone / email
  phone_e164        TEXT,
  email             TEXT COLLATE NOCASE,
  password_hash     TEXT,                                  -- Argon2id; null until C8 login lands
  webauthn_key      TEXT,                                  -- passkey CBOR (JSON); future
  employee_id       TEXT,                                  -- FK emp_employees (if staff)
  status            TEXT NOT NULL DEFAULT 'active',        -- active|locked|disabled
  last_login_at     TEXT,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until      TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (employee_id) REFERENCES emp_employees(id)
);
CREATE INDEX IF NOT EXISTS idx_sys_users_tenant ON sys_users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sys_users_employee ON sys_users(employee_id);

CREATE TABLE IF NOT EXISTS sys_roles (
  id                TEXT PRIMARY KEY,                      -- boss | finance | manager | staff | customer
  name              TEXT NOT NULL UNIQUE,
  description       TEXT,
  rank              INTEGER NOT NULL DEFAULT 0             -- higher rank = more power, for UI sorting
);

CREATE TABLE IF NOT EXISTS sys_user_roles (
  user_id           TEXT NOT NULL,
  role_id           TEXT NOT NULL,
  scope_store_id    TEXT,                                  -- null = global; otherwise role limited to one store
  scope_entity_id   TEXT,                                  -- null = group-wide; otherwise role limited to one entity
  granted_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  granted_by        TEXT,
  UNIQUE (user_id, role_id, scope_store_id, scope_entity_id),
  FOREIGN KEY (user_id) REFERENCES sys_users(id),
  FOREIGN KEY (role_id) REFERENCES sys_roles(id),
  FOREIGN KEY (scope_store_id) REFERENCES org_stores(id),
  FOREIGN KEY (scope_entity_id) REFERENCES org_entities(id)
);
CREATE INDEX IF NOT EXISTS idx_user_roles_user   ON sys_user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role   ON sys_user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_store  ON sys_user_roles(scope_store_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_entity ON sys_user_roles(scope_entity_id);

CREATE TABLE IF NOT EXISTS sys_audit_log (
  -- WORM append-only; never UPDATE or DELETE rows here.
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  occurred_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  actor_user_id     TEXT,                                  -- may be null for system actions
  actor_ip          TEXT,
  action            TEXT NOT NULL,                         -- 'order.create' | 'payroll.run' | 'login.failed' ...
  subject_type      TEXT NOT NULL,                         -- 'order' | 'employee' | 'card' ...
  subject_id        TEXT,
  store_id          TEXT,
  old_json          TEXT,                                  -- snapshot before change
  new_json          TEXT,                                  -- snapshot after change
  note              TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_time     ON sys_audit_log(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_subject  ON sys_audit_log(subject_type, subject_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor    ON sys_audit_log(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_store    ON sys_audit_log(store_id, occurred_at);

CREATE TABLE IF NOT EXISTS sys_transform_log (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id            TEXT NOT NULL,
  source_key        TEXT NOT NULL,                         -- R2 key
  endpoint          TEXT,
  records_in        INTEGER NOT NULL DEFAULT 0,
  records_written   INTEGER NOT NULL DEFAULT 0,
  records_skipped   INTEGER NOT NULL DEFAULT 0,
  errors_json       TEXT,
  started_at        TEXT NOT NULL,
  finished_at       TEXT,
  status            TEXT NOT NULL                         -- running | ok | partial | failed
);
CREATE INDEX IF NOT EXISTS idx_transform_run    ON sys_transform_log(run_id);
CREATE INDEX IF NOT EXISTS idx_transform_source ON sys_transform_log(source_key);
CREATE INDEX IF NOT EXISTS idx_transform_status ON sys_transform_log(status, started_at);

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

-- ════════════════════════════════════════════════════════════════════════
-- org_*  Legal entities, addresses, stores
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS org_entities (
  -- 10 legal entities: 9 Pte Ltd + 1 Business (Style Fashion Salon · now closed).
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  uen               TEXT NOT NULL UNIQUE,                  -- ACRA UEN
  legal_name        TEXT NOT NULL,
  brand_name        TEXT,                                  -- marketing / operator-facing name
  entity_type       TEXT NOT NULL,                         -- 'pte_ltd' | 'business' | 'sole_prop'
  gst_registered    INTEGER NOT NULL DEFAULT 0,            -- 0|1; Joe fills later
  gst_number        TEXT,                                  -- M90xxxxxxxN
  incorporated_at   TEXT,                                  -- YYYY-MM-DD
  fb_page_id        TEXT,
  fb_page_name      TEXT,
  wa_business_account_id TEXT,
  wa_phone_number_id TEXT,
  status            TEXT NOT NULL DEFAULT 'active',        -- active|dormant|struck_off
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_org_entities_tenant ON org_entities(tenant_id);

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

CREATE TABLE IF NOT EXISTS org_addresses (
  -- Shared physical location. Jurong 495 / 502 reused by 2 stores each.
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  label             TEXT NOT NULL,                         -- 'Tampines 826' · 'Jurong 495' (display)
  blk_unit          TEXT NOT NULL,                         -- 'Blk 826 Tampines St 81 #01-82'
  postal_code       TEXT NOT NULL,
  region            TEXT,                                  -- 'Tampines' | 'Jurong' | ...
  country           TEXT NOT NULL DEFAULT 'SG',
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_addr_postal ON org_addresses(postal_code, blk_unit);

CREATE TABLE IF NOT EXISTS org_stores (
  -- 1 row per mrrj storeId. Active + closed both live here; reports filter on status.
  id                TEXT PRIMARY KEY,                      -- keep mrrj storeId verbatim
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT NOT NULL UNIQUE,                  -- mrrj storeId (==id for imports)
  entity_id         TEXT,                                  -- FK org_entities; NULL for unmapped historical closed stores
  address_id        TEXT,                                  -- FK org_addresses
  display_name      TEXT NOT NULL,                         -- 'Callista826', 'Cleo@spa', 'callista studio beauty'
  brand_name        TEXT,                                  -- 'Callista Studio @ Spa' (marketing)
  service_category  TEXT NOT NULL DEFAULT 'hair',          -- 'hair' | 'beauty' | 'both'
  phone_e164        TEXT,
  status            TEXT NOT NULL DEFAULT 'active',        -- active | closed
  opened_at         TEXT,
  closed_at         TEXT,                                  -- last-order date if closed
  needs_review      INTEGER NOT NULL DEFAULT 0,            -- 1 for historical closed w/o entity mapping
  notes             TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id)  REFERENCES org_entities(id),
  FOREIGN KEY (address_id) REFERENCES org_addresses(id)
);
CREATE INDEX IF NOT EXISTS idx_org_stores_tenant   ON org_stores(tenant_id);
CREATE INDEX IF NOT EXISTS idx_org_stores_entity   ON org_stores(entity_id);
CREATE INDEX IF NOT EXISTS idx_org_stores_status   ON org_stores(status);
CREATE INDEX IF NOT EXISTS idx_org_stores_category ON org_stores(service_category);

-- ════════════════════════════════════════════════════════════════════════
-- emp_*  Employees
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS emp_employees (
  id                TEXT PRIMARY KEY,                      -- prefer mrrj employee id; new rows use uuid
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  legacy_name_raw   TEXT,                                  -- exact mrrj name string before normalization
  display_name      TEXT NOT NULL COLLATE NOCASE,          -- "Joe", "Lucky Sun HaiQiu"
  name_normalized   TEXT NOT NULL COLLATE NOCASE,          -- stripped + lowercase; used for dedup
  phone_e164        TEXT,
  nric_hash         TEXT,                                  -- SHA-256; never store raw NRIC
  post              TEXT,                                  -- '经理' | '发型师' | 'assistant' | 'cashier'
  nationality       TEXT,                                  -- 'SGP' | 'MYS' | 'CHN' | 'other' → drives CPF/FWL per BUSINESS-RULES.md
  work_pass         TEXT,                                  -- 'citizen'|'pr'|'wp'|'sp'|'ep'|'none'
  home_store_id     TEXT,                                  -- primary store
  hire_date         TEXT,
  termination_date  TEXT,
  status            TEXT NOT NULL DEFAULT 'active',        -- 'active' | 'resigned' | 'dismissed' | 'archived'
  monthly_base_cents INTEGER,                              -- null if commission-only
  commission_bp     INTEGER,                               -- basis points (6% = 600)
  levy_cents_monthly INTEGER,                              -- FWL per month; computed by nationality + pass
  has_login         INTEGER NOT NULL DEFAULT 0,            -- 1 if this employee has a sys_users row
  needs_review      INTEGER NOT NULL DEFAULT 0,            -- 1 for occupants of placeholder names ('店长','1')
  notes             TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (home_store_id) REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_emp_tenant        ON emp_employees(tenant_id);
CREATE INDEX IF NOT EXISTS idx_emp_status        ON emp_employees(status);
CREATE INDEX IF NOT EXISTS idx_emp_home_store    ON emp_employees(home_store_id);
CREATE INDEX IF NOT EXISTS idx_emp_normalized    ON emp_employees(name_normalized);

CREATE TABLE IF NOT EXISTS emp_store_assignments (
  -- Employee↔store history (transfers). Active row = current posting.
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id       TEXT NOT NULL,
  store_id          TEXT NOT NULL,
  started_at        TEXT NOT NULL,
  ended_at          TEXT,                                  -- null = still there
  role_at_store     TEXT,                                  -- 'manager' | 'stylist' | 'cashier' | 'assistant'
  notes             TEXT,
  FOREIGN KEY (employee_id) REFERENCES emp_employees(id),
  FOREIGN KEY (store_id)    REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_emp_assign_emp   ON emp_store_assignments(employee_id, started_at);
CREATE INDEX IF NOT EXISTS idx_emp_assign_store ON emp_store_assignments(store_id, started_at);

CREATE TABLE IF NOT EXISTS emp_attendance (
  -- Stub for WeCom/QR/manual clock-in. Populated by Phase 3.
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id       TEXT NOT NULL,
  store_id          TEXT NOT NULL,
  date              TEXT NOT NULL,                         -- YYYY-MM-DD (SGT local)
  clock_in          TEXT,                                  -- ISO UTC
  clock_out         TEXT,
  minutes_late      INTEGER NOT NULL DEFAULT 0,
  deduction_cents   INTEGER NOT NULL DEFAULT 0,
  confidence        INTEGER,                               -- 0-100 soft score (QR+GPS+WiFi)
  source            TEXT NOT NULL,                         -- 'wecom' | 'qr' | 'manual'
  raw_json          TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (employee_id, date, clock_in),
  FOREIGN KEY (employee_id) REFERENCES emp_employees(id),
  FOREIGN KEY (store_id)    REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_att_emp_date   ON emp_attendance(employee_id, date);
CREATE INDEX IF NOT EXISTS idx_att_store_date ON emp_attendance(store_id, date);

-- ════════════════════════════════════════════════════════════════════════
-- cst_*  Customers + Cards + Complaints
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS cst_customers (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  full_name         TEXT COLLATE NOCASE,
  phone_e164        TEXT,
  phone_hash        TEXT,                                  -- SHA-256 for dedup without PII exposure
  email             TEXT COLLATE NOCASE,
  gender            TEXT,                                  -- 'M' | 'F' | 'other'
  birthday          TEXT,                                  -- YYYY-MM-DD
  birthday_calendar TEXT,                                  -- 'solar' | 'lunar'
  preferred_lang    TEXT NOT NULL DEFAULT 'zh-CN',
  home_store_id     TEXT,                                  -- where they signed up
  joined_at         TEXT,
  last_visit_at     TEXT,
  consume_count     INTEGER NOT NULL DEFAULT 0,
  source_channel    TEXT,
  status            TEXT NOT NULL DEFAULT 'active',        -- active | inactive | blocked
  needs_review      INTEGER NOT NULL DEFAULT 0,
  notes             TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (home_store_id) REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_cst_tenant      ON cst_customers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_cst_phone_hash  ON cst_customers(phone_hash);
CREATE INDEX IF NOT EXISTS idx_cst_home_store  ON cst_customers(home_store_id);
CREATE INDEX IF NOT EXISTS idx_cst_last_visit  ON cst_customers(last_visit_at);

CREATE TABLE IF NOT EXISTS cst_card_types (
  -- The catalog of card products (会员卡/储值卡 type definitions).
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  entity_id         TEXT,                                  -- issuing legal entity
  store_id          TEXT,                                  -- issuing store (nullable = group-wide)
  name              TEXT NOT NULL,
  opening_amount_cents  INTEGER NOT NULL DEFAULT 0,        -- pay-in on open (real money)
  gift_amount_cents     INTEGER NOT NULL DEFAULT 0,        -- gift top-up (promotional)
  service_discount_pct  REAL,                              -- 0.0–100.0
  product_discount_pct  REAL,
  status            TEXT NOT NULL DEFAULT 'active',
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id),
  FOREIGN KEY (store_id)  REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_card_types_tenant ON cst_card_types(tenant_id);
CREATE INDEX IF NOT EXISTS idx_card_types_entity ON cst_card_types(entity_id);

CREATE TABLE IF NOT EXISTS cst_cards (
  -- Issued card per customer. Balance = sum of card_transactions.
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  customer_id       TEXT NOT NULL,
  card_type_id      TEXT NOT NULL,
  issuing_store_id  TEXT,                                  -- store where opened
  issued_at         TEXT NOT NULL,
  paid_balance_cents INTEGER NOT NULL DEFAULT 0,           -- real money balance
  gift_balance_cents INTEGER NOT NULL DEFAULT 0,
  points_balance    INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'active',        -- active | expired | refunded
  expires_at        TEXT,
  refunded_at       TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (customer_id)      REFERENCES cst_customers(id),
  FOREIGN KEY (card_type_id)     REFERENCES cst_card_types(id),
  FOREIGN KEY (issuing_store_id) REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_cards_customer ON cst_cards(customer_id);
CREATE INDEX IF NOT EXISTS idx_cards_store    ON cst_cards(issuing_store_id);
CREATE INDEX IF NOT EXISTS idx_cards_status   ON cst_cards(status);

CREATE TABLE IF NOT EXISTS cst_complaints (
  -- Auto-routed complaint form per Joe's spec. Populated starting Phase 3.
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  customer_id       TEXT,
  store_id          TEXT,
  category          TEXT,                                  -- 'service' | 'wait' | 'price' | 'cleanliness' | ...
  severity          TEXT NOT NULL DEFAULT 'normal',        -- low | normal | high | critical
  channel           TEXT,                                  -- 'form' | 'whatsapp' | 'phone'
  summary           TEXT NOT NULL,
  detail            TEXT,
  assigned_to       TEXT,                                  -- user_id of handler
  sla_due_at        TEXT,                                  -- per business-rules.md
  status            TEXT NOT NULL DEFAULT 'received',      -- received | in_review | in_progress | resolved | escalated | closed
  resolution        TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  resolved_at       TEXT,
  CHECK (status IN ('received', 'in_review', 'in_progress', 'resolved', 'escalated', 'closed')),
  FOREIGN KEY (customer_id) REFERENCES cst_customers(id),
  FOREIGN KEY (store_id)    REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_complaint_status ON cst_complaints(status, sla_due_at);
CREATE INDEX IF NOT EXISTS idx_complaint_store  ON cst_complaints(store_id);

-- ════════════════════════════════════════════════════════════════════════
-- prd_*  Product + Service catalog
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS prd_categories (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  entity_id         TEXT,
  store_id          TEXT,
  parent_id         TEXT,                                  -- nested categories
  name              TEXT NOT NULL,
  kind              TEXT NOT NULL DEFAULT 'service',       -- 'service' | 'retail' | 'package'
  status            TEXT NOT NULL DEFAULT 'active',
  sort_order        INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id),
  FOREIGN KEY (store_id)  REFERENCES org_stores(id),
  FOREIGN KEY (parent_id) REFERENCES prd_categories(id)
);
CREATE INDEX IF NOT EXISTS idx_prd_cat_tenant ON prd_categories(tenant_id);
CREATE INDEX IF NOT EXISTS idx_prd_cat_store  ON prd_categories(store_id);

CREATE TABLE IF NOT EXISTS prd_products (
  -- Unified services + retail + packages; disambiguated by `kind`.
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  entity_id         TEXT,
  store_id          TEXT,                                  -- null = group-wide; else per-store override
  category_id       TEXT,
  sku               TEXT,                                  -- internal code
  name              TEXT NOT NULL,
  kind              TEXT NOT NULL DEFAULT 'service',       -- 'service' | 'retail' | 'package'
  list_price_cents  INTEGER,
  cost_cents        INTEGER,                               -- cost of goods for retail
  commission_bp     INTEGER,                               -- override employee default
  status            TEXT NOT NULL DEFAULT 'active',
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id)   REFERENCES org_entities(id),
  FOREIGN KEY (store_id)    REFERENCES org_stores(id),
  FOREIGN KEY (category_id) REFERENCES prd_categories(id)
);
CREATE INDEX IF NOT EXISTS idx_prd_tenant   ON prd_products(tenant_id);
CREATE INDEX IF NOT EXISTS idx_prd_store    ON prd_products(store_id);
CREATE INDEX IF NOT EXISTS idx_prd_kind     ON prd_products(kind);
CREATE INDEX IF NOT EXISTS idx_prd_category ON prd_products(category_id);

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

-- ════════════════════════════════════════════════════════════════════════
-- txn_*  Transactions (POS)
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS txn_orders (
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
  discount_approval_id TEXT,                              -- nullable unless manager approval required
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
  FOREIGN KEY (entity_id)          REFERENCES org_entities(id),
  FOREIGN KEY (store_id)           REFERENCES org_stores(id),
  FOREIGN KEY (customer_id)        REFERENCES cst_customers(id),
  FOREIGN KEY (cashier_id)         REFERENCES emp_employees(id),
  FOREIGN KEY (operator_id)        REFERENCES emp_employees(id),
  FOREIGN KEY (discount_approval_id) REFERENCES txn_discount_approvals(id),
  FOREIGN KEY (refund_of_order_id) REFERENCES txn_orders(id)
);
CREATE INDEX IF NOT EXISTS idx_txn_tenant          ON txn_orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_txn_store_time      ON txn_orders(store_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_entity_time     ON txn_orders(entity_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_customer        ON txn_orders(customer_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_cashier         ON txn_orders(cashier_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_operator        ON txn_orders(operator_id, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_kind_time       ON txn_orders(kind, transaction_at);
CREATE INDEX IF NOT EXISTS idx_txn_date            ON txn_orders(substr(transaction_at, 1, 10));
CREATE INDEX IF NOT EXISTS idx_txn_is_refund       ON txn_orders(is_refund);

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

CREATE TABLE IF NOT EXISTS txn_order_items (
  -- Line items within an order.
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id          TEXT NOT NULL,
  product_id        TEXT,                                  -- nullable if free-text service
  name_snapshot     TEXT NOT NULL,                         -- immutable copy of product name at sale time
  kind              TEXT NOT NULL DEFAULT 'service',       -- 'service' | 'retail' | 'package'
  quantity          INTEGER NOT NULL DEFAULT 1,
  unit_price_cents  INTEGER NOT NULL,
  discount_cents    INTEGER NOT NULL DEFAULT 0,
  line_total_cents  INTEGER NOT NULL,                      -- (unit × qty) − discount
  assigned_stylist_id TEXT,                                -- may differ per line
  commission_cents  INTEGER NOT NULL DEFAULT 0,
  remarks           TEXT,
  FOREIGN KEY (order_id)            REFERENCES txn_orders(id),
  FOREIGN KEY (product_id)          REFERENCES prd_products(id),
  FOREIGN KEY (assigned_stylist_id) REFERENCES emp_employees(id)
);
CREATE INDEX IF NOT EXISTS idx_txn_items_order   ON txn_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_txn_items_stylist ON txn_order_items(assigned_stylist_id);

CREATE TABLE IF NOT EXISTS txn_payments (
  -- Split payments: one order may have multiple payment methods.
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id          TEXT NOT NULL,
  payment_method_id TEXT,
  amount_cents      INTEGER NOT NULL,
  card_id           TEXT,                                  -- if paid with a cst_cards row
  card_balance_type TEXT,                                  -- 'paid' | 'gift' (which bucket drained)
  reference_no      TEXT,                                  -- external ref (PayNow / ezlink / NETS)
  posted_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (order_id)          REFERENCES txn_orders(id),
  FOREIGN KEY (payment_method_id) REFERENCES fin_payment_methods(id),
  FOREIGN KEY (card_id)           REFERENCES cst_cards(id)
);
CREATE INDEX IF NOT EXISTS idx_txn_pay_order  ON txn_payments(order_id);
CREATE INDEX IF NOT EXISTS idx_txn_pay_method ON txn_payments(payment_method_id);

-- ════════════════════════════════════════════════════════════════════════
-- fin_*  Accounting basics (only payment_methods now; ledger lands Phase 3)
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS fin_payment_methods (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL DEFAULT 'dan_hana_group',
  legacy_id         TEXT,
  entity_id         TEXT,
  store_id          TEXT,
  method_type       TEXT NOT NULL,                         -- 'cash'|'card'|'paynow'|'ezlink'|'nets'|'wechat'|'alipay'|'balance'
  display_name      TEXT NOT NULL,                         -- '卡金' | '现金' | 'PayNow' | ...
  fee_pct           REAL NOT NULL DEFAULT 0.0,             -- acquiring fee percentage
  fixed_fee_cents   INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'active',
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (entity_id) REFERENCES org_entities(id),
  FOREIGN KEY (store_id)  REFERENCES org_stores(id)
);
CREATE INDEX IF NOT EXISTS idx_pay_tenant ON fin_payment_methods(tenant_id);
CREATE INDEX IF NOT EXISTS idx_pay_entity ON fin_payment_methods(entity_id);
CREATE INDEX IF NOT EXISTS idx_pay_store  ON fin_payment_methods(store_id);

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

-- ════════════════════════════════════════════════════════════════════════
-- Seed data: system roles + tenant default
-- ════════════════════════════════════════════════════════════════════════

INSERT OR IGNORE INTO sys_roles (id, name, description, rank) VALUES
  ('boss',     'Boss',             'Group owner; full access',                              100),
  ('finance',  'Finance',          'Accounting, payroll, GST; cross-store read',             80),
  ('manager',  'Store Manager',    'Store-scoped; dual-sign daily close',                    60),
  ('staff',    'Staff',            'Operates POS; sells services/cards',                     40),
  ('customer', 'Customer',         'Limited; own profile + cards + complaints',              10);

INSERT OR IGNORE INTO sys_settings (key, tenant_id, category, value, value_type, description) VALUES
  ('pos_bank_slip_threshold_cents', 'dan_hana_group', 'pos', '100000', 'integer', 'Require bank slip upload for orders >= SGD 1000'),
  ('pos_customer_signature_threshold_cents', 'dan_hana_group', 'pos', '50000', 'integer', 'Require customer signature for card sales >= SGD 500'),
  ('pos_auto_sign_threshold_cents', 'dan_hana_group', 'pos', '5000', 'integer', 'Allow employee-only sign for walk-in orders <= SGD 50'),
  ('complaint_default_sla_hours', 'dan_hana_group', 'complaint', '24', 'integer', 'Default complaint SLA in hours'),
  ('discount_approval_threshold_bp', 'dan_hana_group', 'discount', '1000', 'integer', 'Default discount approval threshold in basis points');

PRAGMA foreign_keys = ON;
