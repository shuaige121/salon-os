-- MRRJ live sync ledger and checkpoints.
-- Safe to apply repeatedly; it does not touch business rows.

CREATE TABLE IF NOT EXISTS mrrj_sync_runs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'mrrj',
  mode TEXT NOT NULL CHECK (mode IN ('scheduled', 'manual')),
  status TEXT NOT NULL CHECK (status IN ('started', 'skipped', 'ok', 'failed')),
  dry_run INTEGER NOT NULL DEFAULT 1 CHECK (dry_run IN (0, 1)),
  full_sync INTEGER NOT NULL DEFAULT 0 CHECK (full_sync IN (0, 1)),
  target_date TEXT,
  endpoints_json TEXT NOT NULL DEFAULT '[]',
  store_ids_json TEXT NOT NULL DEFAULT '[]',
  started_at TEXT NOT NULL,
  finished_at TEXT,
  total_records INTEGER NOT NULL DEFAULT 0,
  inserted_records INTEGER NOT NULL DEFAULT 0,
  updated_records INTEGER NOT NULL DEFAULT 0,
  unchanged_records INTEGER NOT NULL DEFAULT 0,
  skipped_records INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (total_records >= 0),
  CHECK (inserted_records >= 0),
  CHECK (updated_records >= 0),
  CHECK (unchanged_records >= 0),
  CHECK (skipped_records >= 0)
);
CREATE INDEX IF NOT EXISTS idx_mrrj_sync_runs_status ON mrrj_sync_runs(status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_mrrj_sync_runs_date ON mrrj_sync_runs(target_date, started_at DESC);

CREATE TABLE IF NOT EXISTS mrrj_sync_cursors (
  source TEXT NOT NULL DEFAULT 'mrrj',
  endpoint TEXT NOT NULL,
  source_store_id TEXT NOT NULL DEFAULT '',
  cursor_key TEXT NOT NULL,
  cursor_value TEXT,
  last_run_id TEXT REFERENCES mrrj_sync_runs(id),
  last_success_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (source, endpoint, source_store_id, cursor_key)
);
CREATE INDEX IF NOT EXISTS idx_mrrj_sync_cursors_run ON mrrj_sync_cursors(last_run_id);

CREATE TABLE IF NOT EXISTS mrrj_sync_items (
  id TEXT PRIMARY KEY,
  run_id TEXT REFERENCES mrrj_sync_runs(id),
  endpoint TEXT NOT NULL,
  source_store_id TEXT NOT NULL DEFAULT '',
  source_id TEXT NOT NULL,
  source_updated_at TEXT,
  checksum TEXT NOT NULL,
  target_table TEXT,
  target_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('ok', 'skipped', 'failed')),
  action TEXT NOT NULL CHECK (action IN ('inserted', 'updated', 'unchanged', 'dry_run', 'failed')),
  error TEXT,
  raw_json TEXT NOT NULL,
  first_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (endpoint, source_store_id, source_id)
);
CREATE INDEX IF NOT EXISTS idx_mrrj_sync_items_run ON mrrj_sync_items(run_id);
CREATE INDEX IF NOT EXISTS idx_mrrj_sync_items_endpoint ON mrrj_sync_items(endpoint, source_store_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_mrrj_sync_items_target ON mrrj_sync_items(target_table, target_id);
