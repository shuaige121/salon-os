-- mrrj-migration D1 schema
-- Money: BIGINT cents (× 100). JS side: amount_cents / 100 → SGD.
-- tenant_id reserved for future multi-tenant (salon-os), default 'default'.

PRAGMA foreign_keys = ON;

-- ─────────────────────────────────────────────────────────────
-- stores  (16 门店)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS stores (
  id              TEXT PRIMARY KEY,             -- mrrj 门店 id (string)
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  name            TEXT NOT NULL,                 -- "new gen101", "callista503" ...
  address         TEXT,
  phone           TEXT,
  gst_registered  INTEGER NOT NULL DEFAULT 0,    -- 0|1
  top_payment     TEXT,                          -- 主支付方式, e.g. "卡金"
  active_days     INTEGER,                       -- 活跃天
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  raw_json        TEXT                           -- upstream full record snapshot
);
CREATE INDEX IF NOT EXISTS idx_stores_tenant ON stores(tenant_id);

-- ─────────────────────────────────────────────────────────────
-- employees  (359 员工)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS employees (
  id              TEXT PRIMARY KEY,             -- mrrj employee id
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  name            TEXT NOT NULL,
  mobile          TEXT,
  nric_hash       TEXT,                          -- SHA-256 hashed
  role            TEXT,                          -- barber / stylist / manager / assistant
  nationality     TEXT,                          -- 'SGP' | 'MYS' | 'CHN' | 'other' — drives cost formula (见 docs/BUSINESS-RULES.md)
  home_store_id   TEXT,                          -- FK stores.id (nullable)
  stores_json     TEXT,                          -- JSON array of store ids/names (many-to-many snapshot)
  monthly_base_cents    INTEGER,                 -- null if hasSalary=false
  commission_rate_bp    INTEGER,                 -- basis points (6% = 600, 10% = 1000)
  levy_cents_monthly    INTEGER,                 -- FWL levy per month (cents); computed from nationality+pass
  has_salary      INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'active', -- active | resigned
  hired_at        TEXT,
  resigned_at     TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  raw_json        TEXT,
  FOREIGN KEY (home_store_id) REFERENCES stores(id)
);
CREATE INDEX IF NOT EXISTS idx_employees_tenant       ON employees(tenant_id);
CREATE INDEX IF NOT EXISTS idx_employees_home_store   ON employees(home_store_id);
CREATE INDEX IF NOT EXISTS idx_employees_status       ON employees(status);

-- ─────────────────────────────────────────────────────────────
-- members  (35,172 会员)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS members (
  id              TEXT PRIMARY KEY,             -- mrrj member id
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  name            TEXT,
  mobile          TEXT,                          -- 原号（可加密/脱敏后存 mobile_hash）
  mobile_hash     TEXT,                          -- SHA-256 of E.164 phone
  home_store_id   TEXT,
  gender          TEXT,                          -- M / F / other
  birthday        TEXT,                          -- YYYY-MM-DD
  balance_cents   INTEGER NOT NULL DEFAULT 0,    -- 当前卡金余额（所有 card_type 汇总）
  consume_count   INTEGER NOT NULL DEFAULT 0,    -- 历史消费次数
  last_visit      TEXT,                          -- YYYY-MM-DD
  rfm_bucket      TEXT,                          -- Champion|Loyal|AtRisk|Dead|Lost|New|Regular|Others
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  raw_json        TEXT,
  FOREIGN KEY (home_store_id) REFERENCES stores(id)
);
CREATE INDEX IF NOT EXISTS idx_members_tenant      ON members(tenant_id);
CREATE INDEX IF NOT EXISTS idx_members_mobile_hash ON members(mobile_hash);
CREATE INDEX IF NOT EXISTS idx_members_home_store  ON members(home_store_id);
CREATE INDEX IF NOT EXISTS idx_members_rfm         ON members(rfm_bucket);
CREATE INDEX IF NOT EXISTS idx_members_balance     ON members(balance_cents);

-- ─────────────────────────────────────────────────────────────
-- orders  (558,124 订单 — 过去 52 个月)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  order_sn        TEXT PRIMARY KEY,             -- "Z202412070001" etc (unique 单据号)
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  type            TEXT NOT NULL,                 -- consume|topup|package_sale|open_card|card_refund|voucher
  store_id        TEXT NOT NULL,
  member_id       TEXT,                          -- null for walk-in
  employee_id     TEXT,                          -- 主制单 / 服务员工
  employee_assist TEXT,                          -- JSON array of assistant employee ids (50/50 split etc)
  amount_cents    INTEGER NOT NULL,              -- 金额 (cents); refund 为负
  payment_method  TEXT,                          -- "卡金" | "现金" | "PayNow" | ... (28 variants)
  items_json      TEXT,                          -- JSON array: [{sku, name, qty, unit_cents}]
  is_refund       INTEGER NOT NULL DEFAULT 0,    -- 0|1 for quick filter
  refund_ref_sn   TEXT,                          -- original order_sn if this is refund
  create_time     TEXT NOT NULL,                 -- YYYY-MM-DD HH:MM:SS (SGT)
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  raw_json        TEXT,
  FOREIGN KEY (store_id) REFERENCES stores(id),
  FOREIGN KEY (member_id) REFERENCES members(id),
  FOREIGN KEY (employee_id) REFERENCES employees(id)
);
CREATE INDEX IF NOT EXISTS idx_orders_tenant       ON orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_store_time   ON orders(store_id, create_time);
CREATE INDEX IF NOT EXISTS idx_orders_member       ON orders(member_id);
CREATE INDEX IF NOT EXISTS idx_orders_employee     ON orders(employee_id);
CREATE INDEX IF NOT EXISTS idx_orders_type_time    ON orders(type, create_time);
CREATE INDEX IF NOT EXISTS idx_orders_refund       ON orders(is_refund);
CREATE INDEX IF NOT EXISTS idx_orders_create_date  ON orders(substr(create_time, 1, 10));

-- ─────────────────────────────────────────────────────────────
-- attendance  (打卡记录 · 未来 WeCom / QR 填充)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS attendance (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  employee_id     TEXT NOT NULL,
  store_id        TEXT NOT NULL,
  clock_in        TEXT,                          -- ISO timestamp
  clock_out       TEXT,
  date            TEXT NOT NULL,                 -- YYYY-MM-DD (SGT)
  minutes_late    INTEGER NOT NULL DEFAULT 0,
  deduction_cents INTEGER NOT NULL DEFAULT 0,
  confidence      INTEGER,                       -- 0-100 soft score (QR + GPS + WiFi)
  source          TEXT NOT NULL,                 -- 'wecom' | 'qr' | 'manual'
  raw_json        TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (tenant_id, employee_id, date, clock_in),
  FOREIGN KEY (employee_id) REFERENCES employees(id),
  FOREIGN KEY (store_id) REFERENCES stores(id)
);
CREATE INDEX IF NOT EXISTS idx_attendance_employee_date ON attendance(employee_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_store_date    ON attendance(store_id, date);

-- ─────────────────────────────────────────────────────────────
-- scrape_log  (每次爬取任务的状态快照 · 给 dashboard 和调试用)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS scrape_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id          TEXT NOT NULL,                 -- one cron fire = one run_id
  endpoint        TEXT NOT NULL,                 -- members|orders|stores|employees|...
  store_id        TEXT,
  target_date     TEXT,                          -- YYYY-MM-DD
  status          TEXT NOT NULL,                 -- pending|running|ok|failed
  record_count    INTEGER,
  bytes_written   INTEGER,
  r2_key          TEXT,                          -- backup path
  error           TEXT,
  started_at      TEXT,
  finished_at     TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_scrape_log_run      ON scrape_log(run_id);
CREATE INDEX IF NOT EXISTS idx_scrape_log_status   ON scrape_log(status, created_at);
CREATE INDEX IF NOT EXISTS idx_scrape_log_endpoint ON scrape_log(endpoint, target_date);

-- ─────────────────────────────────────────────────────────────
-- audit_findings  (dashboard 里的异常清单 · dashboard 已在展示)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_findings (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  kind            TEXT NOT NULL,                 -- suspicious_midnight_refund | count_mismatch | ...
  subject_type    TEXT NOT NULL,                 -- order | member | employee
  subject_id      TEXT NOT NULL,
  store_id        TEXT,
  employee_id     TEXT,
  amount_cents    INTEGER,
  detected_at     TEXT NOT NULL,
  resolved_at     TEXT,
  notes           TEXT,
  raw_json        TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_kind    ON audit_findings(kind, detected_at);
CREATE INDEX IF NOT EXISTS idx_audit_store   ON audit_findings(store_id);
CREATE INDEX IF NOT EXISTS idx_audit_subject ON audit_findings(subject_type, subject_id);
