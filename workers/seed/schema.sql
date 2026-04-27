-- Minimal D1 schema — salon migration
-- Money: INTEGER cents (not float)
-- Timestamps: TEXT ISO-8601

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT,
  principal_name TEXT,
  principal_mobile TEXT,
  enterprise_id TEXT,
  status INTEGER DEFAULT 1,
  expire_time TEXT,
  raw TEXT
);
CREATE INDEX IF NOT EXISTS idx_stores_brand ON stores(brand);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  store_id TEXT,
  store_name TEXT,
  name TEXT,
  mobile TEXT,
  gender INTEGER,
  birthday TEXT,
  birthday_type INTEGER,
  money_meal_balance_cents INTEGER DEFAULT 0,
  charge_cents INTEGER DEFAULT 0,
  money_meal_names TEXT,
  count_meal_names TEXT,
  consume_count INTEGER DEFAULT 0,
  consume_amount_cents INTEGER DEFAULT 0,
  last_consume_time TEXT,
  label_list TEXT,
  consultant_names TEXT,
  craft_man_names TEXT,
  integral INTEGER DEFAULT 0,
  raw TEXT
);
CREATE INDEX IF NOT EXISTS idx_members_store ON members(store_id);
CREATE INDEX IF NOT EXISTS idx_members_mobile ON members(mobile);
CREATE INDEX IF NOT EXISTS idx_members_last_consume ON members(last_consume_time);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_sn TEXT,
  endpoint TEXT NOT NULL,
  store_id TEXT,
  store_name TEXT,
  member_id TEXT,
  customer_name TEXT,
  customer_mobile TEXT,
  payment_amount_cents INTEGER DEFAULT 0,
  service_employee_name TEXT,
  operation_employee_name TEXT,
  create_by_employee_name TEXT,
  order_date TEXT,
  create_time TEXT,
  status INTEGER,
  status_desc TEXT,
  source_desc TEXT,
  payment_methods TEXT,
  payment_items TEXT,
  money_meal_card_id TEXT,
  money_meal_card_name TEXT,
  integral_op REAL,
  extension TEXT,
  remark TEXT,
  raw TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_store ON orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_member ON orders(member_id);
CREATE INDEX IF NOT EXISTS idx_orders_endpoint ON orders(endpoint);
CREATE INDEX IF NOT EXISTS idx_orders_create_time ON orders(create_time);
CREATE INDEX IF NOT EXISTS idx_orders_order_date ON orders(order_date);
CREATE INDEX IF NOT EXISTS idx_orders_order_sn ON orders(order_sn);
CREATE INDEX IF NOT EXISTS idx_orders_service_emp ON orders(service_employee_name);
