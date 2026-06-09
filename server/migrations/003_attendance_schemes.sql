-- Attendance punches + scheme configs for the demo (real, persisted).
CREATE TABLE IF NOT EXISTS attendance (
  id            TEXT PRIMARY KEY,
  employee_id   TEXT,
  employee_name TEXT NOT NULL DEFAULT '',
  store_id      TEXT,
  punched_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  kind          TEXT NOT NULL DEFAULT 'in',   -- 'in' | 'out'
  confidence    INT  NOT NULL DEFAULT 100,
  flagged       BOOLEAN NOT NULL DEFAULT false,
  signals_json  JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_attendance_punched ON attendance(punched_at DESC);

CREATE TABLE IF NOT EXISTS schemes (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,                  -- card | times | coupon | integral | gift | commission
  name       TEXT NOT NULL,
  data_json  JSONB NOT NULL DEFAULT '{}',
  active     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_schemes_kind ON schemes(kind);
