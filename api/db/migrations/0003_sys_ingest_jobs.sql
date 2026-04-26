-- Salon OS · D1 migration 0003 · CF0 Ingest pipeline refactor (resumable) · 2026-04-24
--
-- Adds two tables to the `sys_*` auth/audit namespace:
--
--   1) sys_ingest_jobs  — one row per ingest run. Tracks progress so a Worker
--      invocation that hits the CPU/wall-clock budget can pause and a later
--      POST /admin/ingest/resume?job_id=... can pick up where it left off.
--
--   2) sys_ingest_files — idempotency ledger keyed by content hash. A file
--      successfully loaded into D1 lands here; re-running ingest on the same
--      R2 object (or an object with the same body) is a no-op.
--
-- Both tables are additive. Safe to apply on top of 0001_init/0002_v1_1_patch.
-- No FK constraints across tables — these two tables are standalone audit.

CREATE TABLE IF NOT EXISTS sys_ingest_jobs (
  job_id            TEXT PRIMARY KEY,
  status            TEXT NOT NULL,                               -- 'pending'|'running'|'paused'|'completed'|'failed'
  source            TEXT NOT NULL DEFAULT 'http',                -- 'cron' | 'http' | 'manual'
  prefix            TEXT NOT NULL DEFAULT 'raw/pending/',
  cursor            TEXT,                                        -- R2 list cursor; null when list exhausted
  processed_files   INTEGER NOT NULL DEFAULT 0,
  processed_rows    INTEGER NOT NULL DEFAULT 0,
  failed_files      INTEGER NOT NULL DEFAULT 0,
  failed_rows       INTEGER NOT NULL DEFAULT 0,
  skipped_files     INTEGER NOT NULL DEFAULT 0,
  last_file         TEXT,
  started_at        TEXT,
  updated_at        TEXT,
  finished_at       TEXT,
  error_json        TEXT,                                        -- last error surface, for observability
  CHECK (status IN ('pending','running','paused','completed','failed'))
);
CREATE INDEX IF NOT EXISTS idx_ingest_jobs_status ON sys_ingest_jobs(status, updated_at);

CREATE TABLE IF NOT EXISTS sys_ingest_files (
  -- One row per R2 object successfully ingested. Dedup by content hash so a
  -- re-run with a renamed key (or a re-drop of the same payload) is idempotent.
  content_hash      TEXT PRIMARY KEY,                            -- SHA-256 hex over file bytes
  r2_key            TEXT NOT NULL,                               -- last R2 key observed
  kind              TEXT NOT NULL,                               -- 'employees'|'customers'|'orders'
  bytes             INTEGER NOT NULL DEFAULT 0,
  rows_written      INTEGER NOT NULL DEFAULT 0,
  rows_failed       INTEGER NOT NULL DEFAULT 0,
  first_seen_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  job_id            TEXT                                         -- job that loaded it (advisory; no FK so job rows can be pruned)
);
CREATE INDEX IF NOT EXISTS idx_ingest_files_key  ON sys_ingest_files(r2_key);
CREATE INDEX IF NOT EXISTS idx_ingest_files_kind ON sys_ingest_files(kind, last_seen_at);
