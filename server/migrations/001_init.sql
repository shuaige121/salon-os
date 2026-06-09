-- Salon OS · self-hosted backend schema v0.
-- Core identity + auth. Money in BIGINT cents. NRIC/FIN is server-only and is
-- redacted by role at the API layer (finance sees full; others get last-4).
-- TODO(hardening): wrap nric with pgcrypto (pgp_sym_encrypt) once a KMS key is
-- wired; for now the DB is private (compose-internal, not port-exposed).

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('boss','finance','manager','staff')),
  display_name  TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stores (
  id   TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employees (
  id                  TEXT PRIMARY KEY,          -- E001..E060
  name                TEXT NOT NULL,
  mobile              TEXT NOT NULL DEFAULT '',
  nric                TEXT NOT NULL DEFAULT '',  -- full NRIC/FIN · SERVER-ONLY
  nationality         TEXT NOT NULL CHECK (nationality IN ('SGP','MYS','CHN','other')),
  primary_store_id    TEXT REFERENCES stores(id),
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','resigned')),
  role                TEXT NOT NULL DEFAULT 'stylist',
  hired_at            DATE,
  monthly_base_cents  BIGINT,
  levy_cents_monthly  BIGINT
);

CREATE TABLE IF NOT EXISTS members (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  mobile        TEXT NOT NULL DEFAULT '',  -- full · masked by role at API
  nric_last4    TEXT NOT NULL DEFAULT '',  -- PDPA: only last-4 stored for customers
  gender        TEXT,
  birthday      DATE,
  store_id      TEXT REFERENCES stores(id),
  balance_cents BIGINT NOT NULL DEFAULT 0,
  points        BIGINT NOT NULL DEFAULT 0,
  rfm_bucket    TEXT,
  joined_at     DATE
);

CREATE INDEX IF NOT EXISTS idx_employees_store ON employees(primary_store_id);
CREATE INDEX IF NOT EXISTS idx_members_store ON members(store_id);
