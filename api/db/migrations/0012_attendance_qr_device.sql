-- Attendance QR ticket, device binding, and anomaly scoring support.

CREATE TABLE IF NOT EXISTS attendance_qr_tickets (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  pos_id TEXT NOT NULL,
  ticket_hash TEXT NOT NULL UNIQUE,
  issued_by_user_id TEXT REFERENCES users(id),
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  consumed_by_staff_id TEXT REFERENCES staff(id),
  consumed_log_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_attendance_qr_store_expiry ON attendance_qr_tickets(store_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_attendance_qr_consumed ON attendance_qr_tickets(consumed_at);

CREATE TABLE IF NOT EXISTS staff_device_bindings (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  device_fingerprint TEXT NOT NULL,
  device_label TEXT,
  trust_status TEXT NOT NULL DEFAULT 'pending' CHECK (trust_status IN ('pending', 'trusted', 'blocked')),
  browser_json TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (staff_id, device_fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_staff_device_staff ON staff_device_bindings(staff_id, trust_status);
CREATE INDEX IF NOT EXISTS idx_staff_device_fingerprint ON staff_device_bindings(device_fingerprint);

ALTER TABLE attendance_logs ADD COLUMN qr_ticket_id TEXT REFERENCES attendance_qr_tickets(id);
ALTER TABLE attendance_logs ADD COLUMN pos_id TEXT;
ALTER TABLE attendance_logs ADD COLUMN device_info_json TEXT;
ALTER TABLE attendance_logs ADD COLUMN gps_accuracy_m REAL;
ALTER TABLE attendance_logs ADD COLUMN client_ip TEXT;
ALTER TABLE attendance_logs ADD COLUMN user_agent TEXT;
ALTER TABLE attendance_logs ADD COLUMN confidence_score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE attendance_logs ADD COLUMN anomaly_flags_json TEXT;

CREATE INDEX IF NOT EXISTS idx_attendance_logs_qr_ticket ON attendance_logs(qr_ticket_id);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_device ON attendance_logs(device_id, event_at);

CREATE TABLE IF NOT EXISTS attendance_anomalies (
  id TEXT PRIMARY KEY,
  attendance_log_id TEXT REFERENCES attendance_logs(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  anomaly_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  score_delta INTEGER NOT NULL DEFAULT 0,
  details_json TEXT,
  resolved_at TEXT,
  resolved_by TEXT REFERENCES users(id),
  resolution_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_attendance_anomalies_staff ON attendance_anomalies(staff_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_anomalies_store ON attendance_anomalies(store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_anomalies_open ON attendance_anomalies(resolved_at, severity);
