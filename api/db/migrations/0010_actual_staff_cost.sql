-- Add owner-only actual staff cost fields and staff_cost payroll rule versions.
-- This keeps employee net pay separate from boss P&L/ROI allocation logic.

PRAGMA foreign_keys = OFF;

CREATE TABLE payroll_rule_versions__actual_staff_cost (
  id TEXT PRIMARY KEY,
  country TEXT NOT NULL DEFAULT 'SG',
  rule_type TEXT NOT NULL CHECK (rule_type IN ('cpf', 'sdl', 'wp_levy', 'sp_levy', 'attendance', 'overtime', 'deduction', 'gst', 'staff_cost')),
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  source_url TEXT,
  rules_json TEXT NOT NULL,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (country, rule_type, version)
);

INSERT INTO payroll_rule_versions__actual_staff_cost (
  id,
  country,
  rule_type,
  name,
  version,
  effective_from,
  effective_to,
  source_url,
  rules_json,
  created_by,
  created_at,
  updated_at
)
SELECT
  id,
  country,
  rule_type,
  name,
  version,
  effective_from,
  effective_to,
  source_url,
  rules_json,
  created_by,
  created_at,
  updated_at
FROM payroll_rule_versions;

DROP TABLE payroll_rule_versions;

ALTER TABLE payroll_rule_versions__actual_staff_cost RENAME TO payroll_rule_versions;

CREATE INDEX IF NOT EXISTS idx_payroll_rules_type_effective ON payroll_rule_versions(rule_type, effective_from, effective_to);

ALTER TABLE staff_employment_terms ADD COLUMN cost_center TEXT;
ALTER TABLE staff_employment_terms ADD COLUMN staff_cost_rule_id TEXT REFERENCES payroll_rule_versions(id);
ALTER TABLE staff_employment_terms ADD COLUMN quota_generated_units_bps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE staff_employment_terms ADD COLUMN quota_consumed_units_bps INTEGER NOT NULL DEFAULT 0;

ALTER TABLE payroll_runs ADD COLUMN quota_credit_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payroll_runs ADD COLUMN quota_consumption_cost_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payroll_runs ADD COLUMN actual_staff_cost_cents INTEGER NOT NULL DEFAULT 0;

ALTER TABLE payroll_items ADD COLUMN quota_generated_units_bps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payroll_items ADD COLUMN quota_consumed_units_bps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payroll_items ADD COLUMN quota_credit_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payroll_items ADD COLUMN quota_consumption_cost_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payroll_items ADD COLUMN actual_staff_cost_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payroll_items ADD COLUMN boss_cost_snapshot_json TEXT;

INSERT INTO payroll_rule_versions (
  id,
  country,
  rule_type,
  name,
  version,
  effective_from,
  source_url,
  rules_json,
  created_at,
  updated_at
) VALUES (
  'sg-staff-cost-owner-v1',
  'SG',
  'staff_cost',
  'Owner actual staff cost model',
  '2026-owner-v1',
  '2026-01-01',
  'internal://owner-staff-cost-model',
  '{"quota_credit_unit_cents":69200,"local_cost_employer_cpf_bps":1700,"default_local_quota_generated_units_bps":10000,"notes":"Owner-only ROI model. Statutory CPF/SDL/levy still use official rule versions."}',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

PRAGMA foreign_keys = ON;
