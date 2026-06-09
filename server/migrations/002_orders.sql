-- Orders for the POS demo. Money in BIGINT cents. items/payments as JSONB so the
-- demo can evolve the shape without migrations. Card-balance deduction happens
-- in a transaction with the insert (see POST /orders).
CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,
  member_id     TEXT REFERENCES members(id),
  store_id      TEXT,
  employee_id   TEXT,
  total_cents   BIGINT NOT NULL,
  gst_cents     BIGINT NOT NULL DEFAULT 0,
  items_json    JSONB NOT NULL DEFAULT '[]',
  payments_json JSONB NOT NULL DEFAULT '[]',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_member ON orders(member_id);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
