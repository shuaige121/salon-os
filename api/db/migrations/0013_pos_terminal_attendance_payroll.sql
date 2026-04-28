-- POS terminal registration and native shell heartbeat support.

CREATE TABLE IF NOT EXISTS pos_terminals (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  terminal_code TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT,
  terminal_secret_hash TEXT NOT NULL,
  native_device_fingerprint_hash TEXT NOT NULL,
  app_version TEXT,
  os_name TEXT,
  os_version TEXT,
  hostname TEXT,
  capabilities_json TEXT,
  trust_status TEXT NOT NULL DEFAULT 'active' CHECK (trust_status IN ('pending', 'active', 'blocked', 'retired')),
  registered_by_user_id TEXT REFERENCES users(id),
  last_heartbeat_at TEXT,
  last_public_ip TEXT,
  last_native_snapshot_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (store_id, terminal_code),
  UNIQUE (store_id, native_device_fingerprint_hash)
);
CREATE INDEX IF NOT EXISTS idx_pos_terminals_store ON pos_terminals(store_id, trust_status);
CREATE INDEX IF NOT EXISTS idx_pos_terminals_heartbeat ON pos_terminals(last_heartbeat_at);
