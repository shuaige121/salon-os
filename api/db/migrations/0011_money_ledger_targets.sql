-- Target support for POS money ledger/value lots.
-- This prepares fields/tables for gross paid vs net settlement, original
-- customer value cost basis, package conversion and refund audit.
-- Do not run on production until the POS ledger engine is enabled.

ALTER TABLE payment_methods ADD COLUMN fixed_fee_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payment_methods ADD COLUMN settlement_delay_days INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS payment_settlement_items (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  payment_method_id TEXT NOT NULL REFERENCES payment_methods(id),
  processor TEXT,
  gross_cents INTEGER NOT NULL,
  fee_bps INTEGER NOT NULL DEFAULT 0,
  fixed_fee_cents INTEGER NOT NULL DEFAULT 0,
  fee_cents INTEGER NOT NULL DEFAULT 0,
  net_settlement_cents INTEGER NOT NULL,
  expected_settlement_at TEXT,
  actual_settlement_at TEXT,
  settlement_ref TEXT,
  status TEXT NOT NULL DEFAULT 'expected' CHECK (status IN ('expected', 'settled', 'mismatch', 'waived')),
  calc_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (gross_cents >= 0),
  CHECK (fee_bps >= 0),
  CHECK (fixed_fee_cents >= 0),
  CHECK (fee_cents >= 0),
  CHECK (net_settlement_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_payment_settlement_payment ON payment_settlement_items(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_settlement_status ON payment_settlement_items(status, expected_settlement_at);

CREATE TABLE IF NOT EXISTS customer_value_lots (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES member_cards(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  source_order_id TEXT REFERENCES orders(id),
  source_order_item_id TEXT REFERENCES order_items(id),
  source_payment_id TEXT REFERENCES payments(id),
  source_lot_id TEXT REFERENCES customer_value_lots(id),
  lot_type TEXT NOT NULL CHECK (lot_type IN ('stored_value', 'bonus_value', 'package_units', 'legacy_balance')),
  face_value_cents INTEGER NOT NULL DEFAULT 0,
  gross_paid_cents INTEGER NOT NULL DEFAULT 0,
  net_received_cents INTEGER NOT NULL DEFAULT 0,
  payment_fee_cents INTEGER NOT NULL DEFAULT 0,
  total_units INTEGER NOT NULL DEFAULT 0,
  remaining_face_value_cents INTEGER NOT NULL DEFAULT 0,
  remaining_net_basis_cents INTEGER NOT NULL DEFAULT 0,
  remaining_units INTEGER NOT NULL DEFAULT 0,
  gst_treatment TEXT NOT NULL CHECK (gst_treatment IN ('non_gst_legacy', 'stored_value_defer_to_redemption', 'specified_package_taxed_at_sale', 'taxed_at_redemption', 'exempt')),
  refund_basis TEXT NOT NULL DEFAULT 'net_settled' CHECK (refund_basis IN ('net_settled', 'gross_paid', 'face_value', 'manual')),
  origin_business_date TEXT NOT NULL,
  origin_gst_rate_bps INTEGER NOT NULL DEFAULT 0,
  calc_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (face_value_cents >= 0),
  CHECK (gross_paid_cents >= 0),
  CHECK (net_received_cents >= 0),
  CHECK (payment_fee_cents >= 0),
  CHECK (total_units >= 0),
  CHECK (remaining_face_value_cents >= 0),
  CHECK (remaining_net_basis_cents >= 0),
  CHECK (remaining_units >= 0),
  CHECK (origin_gst_rate_bps >= 0)
);
CREATE INDEX IF NOT EXISTS idx_value_lots_card ON customer_value_lots(card_id, created_at);
CREATE INDEX IF NOT EXISTS idx_value_lots_customer ON customer_value_lots(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_value_lots_source_order ON customer_value_lots(source_order_id);

CREATE TABLE IF NOT EXISTS customer_value_movements (
  id TEXT PRIMARY KEY,
  lot_id TEXT NOT NULL REFERENCES customer_value_lots(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('issue', 'bonus', 'redeem', 'convert', 'refund', 'expire', 'adjust')),
  order_id TEXT REFERENCES orders(id),
  order_item_id TEXT REFERENCES order_items(id),
  refund_id TEXT REFERENCES refunds(id),
  face_value_cents INTEGER NOT NULL DEFAULT 0,
  net_basis_cents INTEGER NOT NULL DEFAULT 0,
  units INTEGER NOT NULL DEFAULT 0,
  balance_face_after_cents INTEGER NOT NULL DEFAULT 0,
  balance_net_after_cents INTEGER NOT NULL DEFAULT 0,
  units_after INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (face_value_cents >= 0),
  CHECK (net_basis_cents >= 0),
  CHECK (units >= 0),
  CHECK (balance_face_after_cents >= 0),
  CHECK (balance_net_after_cents >= 0),
  CHECK (units_after >= 0)
);
CREATE INDEX IF NOT EXISTS idx_value_movements_lot ON customer_value_movements(lot_id, created_at);
CREATE INDEX IF NOT EXISTS idx_value_movements_order ON customer_value_movements(order_id);
CREATE INDEX IF NOT EXISTS idx_value_movements_refund ON customer_value_movements(refund_id);
