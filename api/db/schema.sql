-- Lean Salon OS target schema
-- Source of truth: docs/lean-os/{01-database,02-formulas,03-pages,04-permissions-audit}.md
--
-- This file is a target contract, not a production migration.
-- Do not apply to remote D1 until a separate migration plan is approved.

PRAGMA foreign_keys = ON;

-- ============================================================================
-- Organisation
-- ============================================================================

CREATE TABLE IF NOT EXISTS entities (
  id TEXT PRIMARY KEY,
  uen TEXT NOT NULL UNIQUE,
  legal_name TEXT NOT NULL,
  trading_name TEXT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('pte_ltd', 'business', 'sole_prop', 'other')),
  gst_registered INTEGER NOT NULL DEFAULT 0 CHECK (gst_registered IN (0, 1)),
  gst_number TEXT,
  cpf_submission_no TEXT,
  mom_account_ref TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'dormant', 'closed', 'struck_off')),
  incorporated_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id),
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  brand_name TEXT,
  service_category TEXT NOT NULL DEFAULT 'both' CHECK (service_category IN ('hair', 'beauty', 'nail', 'spa', 'both', 'other')),
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  postal_code TEXT NOT NULL,
  phone_e164 TEXT,
  email TEXT COLLATE NOCASE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Singapore',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  opened_at TEXT,
  closed_at TEXT,
  default_gst_mode TEXT NOT NULL DEFAULT 'inclusive' CHECK (default_gst_mode IN ('inclusive', 'exclusive', 'exempt')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_stores_entity ON stores(entity_id);
CREATE INDEX IF NOT EXISTS idx_stores_status ON stores(status);

CREATE TABLE IF NOT EXISTS store_opening_hours (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  open_time TEXT,
  close_time TEXT,
  break_start_time TEXT,
  break_end_time TEXT,
  is_closed INTEGER NOT NULL DEFAULT 0 CHECK (is_closed IN (0, 1)),
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (store_id, weekday, effective_from)
);
CREATE INDEX IF NOT EXISTS idx_opening_hours_store ON store_opening_hours(store_id, weekday);

CREATE TABLE IF NOT EXISTS store_holidays (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  holiday_date TEXT NOT NULL,
  name TEXT NOT NULL,
  open_time TEXT,
  close_time TEXT,
  is_closed INTEGER NOT NULL DEFAULT 1 CHECK (is_closed IN (0, 1)),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (store_id, holiday_date)
);
CREATE INDEX IF NOT EXISTS idx_store_holidays_store_date ON store_holidays(store_id, holiday_date);

-- ============================================================================
-- Staff, work pass, attendance
-- ============================================================================

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  staff_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
  preferred_name TEXT NOT NULL,
  legal_name TEXT,
  nationality TEXT NOT NULL,
  residency_status TEXT NOT NULL CHECK (residency_status IN ('citizen', 'pr', 'foreigner')),
  date_of_birth TEXT,
  gender TEXT,
  phone_e164 TEXT,
  email TEXT COLLATE NOCASE,
  nric_fin_last4 TEXT,
  bank_name TEXT,
  bank_account_last4 TEXT,
  primary_store_id TEXT REFERENCES stores(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'left')),
  joined_at TEXT,
  left_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_staff_store ON staff(primary_store_id);
CREATE INDEX IF NOT EXISTS idx_staff_status ON staff(status);

CREATE TABLE IF NOT EXISTS staff_store_assignments (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  role_title TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (staff_id, store_id, effective_from)
);
CREATE INDEX IF NOT EXISTS idx_staff_assignments_staff ON staff_store_assignments(staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_assignments_store ON staff_store_assignments(store_id);

CREATE TABLE IF NOT EXISTS staff_employment_terms (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  entity_id TEXT NOT NULL REFERENCES entities(id),
  employment_type TEXT NOT NULL CHECK (employment_type IN ('full_time', 'part_time', 'casual', 'contract')),
  pay_type TEXT NOT NULL CHECK (pay_type IN ('monthly', 'hourly', 'daily')),
  basic_salary_cents INTEGER NOT NULL DEFAULT 0,
  hourly_rate_cents INTEGER NOT NULL DEFAULT 0,
  daily_rate_cents INTEGER NOT NULL DEFAULT 0,
  ot_multiplier_bps INTEGER NOT NULL DEFAULT 15000,
  standard_hours_per_week INTEGER NOT NULL DEFAULT 44,
  annual_leave_days INTEGER NOT NULL DEFAULT 0,
  cpf_status TEXT NOT NULL CHECK (cpf_status IN ('citizen', 'spr_year_1', 'spr_year_2', 'spr_year_3_plus', 'exempt')),
  pr_start_date TEXT,
  sdl_exempt INTEGER NOT NULL DEFAULT 0 CHECK (sdl_exempt IN (0, 1)),
  cost_center TEXT,
  staff_cost_rule_id TEXT REFERENCES payroll_rule_versions(id),
  quota_generated_units_bps INTEGER NOT NULL DEFAULT 0,
  quota_consumed_units_bps INTEGER NOT NULL DEFAULT 0,
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (basic_salary_cents >= 0),
  CHECK (hourly_rate_cents >= 0),
  CHECK (daily_rate_cents >= 0),
  CHECK (quota_generated_units_bps >= 0),
  CHECK (quota_consumed_units_bps >= 0)
);
CREATE INDEX IF NOT EXISTS idx_employment_terms_staff ON staff_employment_terms(staff_id, effective_from);
CREATE INDEX IF NOT EXISTS idx_employment_terms_entity ON staff_employment_terms(entity_id);

CREATE TABLE IF NOT EXISTS staff_work_passes (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  pass_type TEXT NOT NULL CHECK (pass_type IN ('none', 'wp', 'sp', 'ep', 'other')),
  pass_no_last4 TEXT,
  sector TEXT,
  source_country_group TEXT,
  levy_type TEXT CHECK (levy_type IN ('none', 'wp_services', 'sp', 'other')),
  levy_skill_tier TEXT CHECK (levy_skill_tier IN ('none', 'higher_skilled', 'basic_skilled')),
  issued_at TEXT,
  expires_at TEXT,
  cancelled_at TEXT,
  fixed_monthly_salary_cents INTEGER NOT NULL DEFAULT 0,
  mom_status TEXT NOT NULL DEFAULT 'active' CHECK (mom_status IN ('active', 'expired', 'cancelled', 'pending')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (fixed_monthly_salary_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_work_pass_staff ON staff_work_passes(staff_id);
CREATE INDEX IF NOT EXISTS idx_work_pass_type_expiry ON staff_work_passes(pass_type, expires_at);

CREATE TABLE IF NOT EXISTS staff_shifts (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  shift_date TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  break_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
  published_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (break_minutes >= 0)
);
CREATE INDEX IF NOT EXISTS idx_shifts_staff_date ON staff_shifts(staff_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_shifts_store_date ON staff_shifts(store_id, shift_date);

CREATE TABLE IF NOT EXISTS staff_time_blocks (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  block_type TEXT NOT NULL CHECK (block_type IN ('leave', 'break', 'training', 'manual_block', 'medical', 'other')),
  reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_time_blocks_staff_time ON staff_time_blocks(staff_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS idx_time_blocks_store_time ON staff_time_blocks(store_id, start_at, end_at);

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

CREATE TABLE IF NOT EXISTS attendance_logs (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('clock_in', 'clock_out', 'break_start', 'break_end')),
  event_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'mobile' CHECK (source IN ('mobile', 'web', 'admin', 'import')),
  device_id TEXT,
  lat REAL,
  lng REAL,
  photo_key TEXT,
  qr_ticket_id TEXT REFERENCES attendance_qr_tickets(id),
  pos_id TEXT,
  device_info_json TEXT,
  gps_accuracy_m REAL,
  client_ip TEXT,
  user_agent TEXT,
  confidence_score INTEGER NOT NULL DEFAULT 0,
  anomaly_flags_json TEXT,
  voided_at TEXT,
  voided_by TEXT,
  void_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_staff_time ON attendance_logs(staff_id, event_at);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_store_time ON attendance_logs(store_id, event_at);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_qr_ticket ON attendance_logs(qr_ticket_id);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_device ON attendance_logs(device_id, event_at);

CREATE TABLE IF NOT EXISTS attendance_days (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  work_date TEXT NOT NULL,
  shift_id TEXT REFERENCES staff_shifts(id),
  first_clock_in_at TEXT,
  last_clock_out_at TEXT,
  scheduled_minutes INTEGER NOT NULL DEFAULT 0,
  worked_minutes INTEGER NOT NULL DEFAULT 0,
  break_minutes INTEGER NOT NULL DEFAULT 0,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  early_leave_minutes INTEGER NOT NULL DEFAULT 0,
  ot_minutes INTEGER NOT NULL DEFAULT 0,
  unpaid_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'complete', 'incomplete', 'approved', 'locked')),
  calc_json TEXT,
  locked_by_payroll_run_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (staff_id, work_date)
);
CREATE INDEX IF NOT EXISTS idx_attendance_days_store_date ON attendance_days(store_id, work_date);
CREATE INDEX IF NOT EXISTS idx_attendance_days_payroll_lock ON attendance_days(locked_by_payroll_run_id);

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

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  leave_type TEXT NOT NULL CHECK (leave_type IN ('annual', 'medical', 'unpaid', 'hospitalisation', 'childcare', 'other')),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reason TEXT,
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (minutes >= 0)
);
CREATE INDEX IF NOT EXISTS idx_leave_staff_time ON leave_requests(staff_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS idx_leave_status ON leave_requests(status);

-- ============================================================================
-- Auth, access, audit
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  login_name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  phone_e164 TEXT,
  email TEXT COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_changed_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked', 'disabled')),
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  staff_id TEXT REFERENCES staff(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (failed_login_count >= 0)
);
CREATE INDEX IF NOT EXISTS idx_users_staff ON users(staff_id);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

CREATE TABLE IF NOT EXISTS user_roles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'area_manager', 'store_manager', 'cashier', 'staff', 'payroll_admin', 'accountant')),
  scope_type TEXT NOT NULL DEFAULT 'group' CHECK (scope_type IN ('group', 'entity', 'store')),
  scope_id TEXT,
  granted_by TEXT REFERENCES users(id),
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, role, scope_type, scope_id)
);
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_scope ON user_roles(scope_type, scope_id);

CREATE TABLE IF NOT EXISTS user_store_access (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  access_level TEXT NOT NULL DEFAULT 'read' CHECK (access_level IN ('read', 'write', 'manage')),
  can_pos INTEGER NOT NULL DEFAULT 0 CHECK (can_pos IN (0, 1)),
  can_manage_appointments INTEGER NOT NULL DEFAULT 0 CHECK (can_manage_appointments IN (0, 1)),
  can_manage_staff INTEGER NOT NULL DEFAULT 0 CHECK (can_manage_staff IN (0, 1)),
  can_view_reports INTEGER NOT NULL DEFAULT 0 CHECK (can_view_reports IN (0, 1)),
  can_run_payroll INTEGER NOT NULL DEFAULT 0 CHECK (can_run_payroll IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, store_id)
);
CREATE INDEX IF NOT EXISTS idx_user_store_access_user ON user_store_access(user_id);
CREATE INDEX IF NOT EXISTS idx_user_store_access_store ON user_store_access(store_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actor_user_id TEXT REFERENCES users(id),
  actor_role TEXT,
  actor_ip TEXT,
  action TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_id TEXT,
  entity_id TEXT REFERENCES entities(id),
  store_id TEXT REFERENCES stores(id),
  old_json TEXT,
  new_json TEXT,
  reason TEXT,
  request_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_subject ON audit_logs(subject_type, subject_id);
CREATE INDEX IF NOT EXISTS idx_audit_store ON audit_logs(store_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action, occurred_at DESC);

-- ============================================================================
-- Customers, cards, catalog
-- ============================================================================

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  legacy_id TEXT UNIQUE,
  display_name TEXT NOT NULL,
  phone_e164 TEXT,
  email TEXT COLLATE NOCASE,
  gender TEXT,
  birthday TEXT,
  preferred_language TEXT,
  home_store_id TEXT REFERENCES stores(id),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'import', 'phone', 'whatsapp', 'walk_in', 'online')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked', 'merged', 'inactive')),
  marketing_consent INTEGER NOT NULL DEFAULT 0 CHECK (marketing_consent IN (0, 1)),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone_e164);
CREATE INDEX IF NOT EXISTS idx_customers_home_store ON customers(home_store_id);

CREATE TABLE IF NOT EXISTS customer_notes (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  store_id TEXT REFERENCES stores(id),
  note_type TEXT NOT NULL DEFAULT 'general' CHECK (note_type IN ('general', 'service', 'allergy', 'private', 'warning')),
  note TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'staff' CHECK (visibility IN ('staff', 'manager', 'private')),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_customer_notes_customer ON customer_notes(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS service_categories (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES service_categories(id),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_service_categories_parent ON service_categories(parent_id);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES service_categories(id),
  code TEXT UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  description TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  base_price_cents INTEGER NOT NULL DEFAULT 0,
  gst_mode TEXT NOT NULL DEFAULT 'inclusive' CHECK (gst_mode IN ('inclusive', 'exclusive', 'exempt')),
  commission_eligible INTEGER NOT NULL DEFAULT 1 CHECK (commission_eligible IN (0, 1)),
  requires_staff_assignment INTEGER NOT NULL DEFAULT 1 CHECK (requires_staff_assignment IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (duration_minutes > 0),
  CHECK (base_price_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_services_category ON services(category_id);
CREATE INDEX IF NOT EXISTS idx_services_active ON services(is_active);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES service_categories(id),
  sku TEXT UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  description TEXT,
  base_price_cents INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  gst_mode TEXT NOT NULL DEFAULT 'inclusive' CHECK (gst_mode IN ('inclusive', 'exclusive', 'exempt')),
  commission_eligible INTEGER NOT NULL DEFAULT 0 CHECK (commission_eligible IN (0, 1)),
  track_stock INTEGER NOT NULL DEFAULT 0 CHECK (track_stock IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (base_price_cents >= 0),
  CHECK (cost_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);

CREATE TABLE IF NOT EXISTS member_card_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  card_kind TEXT NOT NULL CHECK (card_kind IN ('stored_value', 'package', 'times_card')),
  face_value_cents INTEGER NOT NULL DEFAULT 0,
  sale_price_cents INTEGER NOT NULL DEFAULT 0,
  bonus_value_cents INTEGER NOT NULL DEFAULT 0,
  valid_days INTEGER,
  can_transfer INTEGER NOT NULL DEFAULT 0 CHECK (can_transfer IN (0, 1)),
  can_refund INTEGER NOT NULL DEFAULT 0 CHECK (can_refund IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (face_value_cents >= 0),
  CHECK (sale_price_cents >= 0),
  CHECK (bonus_value_cents >= 0)
);

CREATE TABLE IF NOT EXISTS member_cards (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  card_type_id TEXT NOT NULL REFERENCES member_card_types(id),
  card_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
  store_id TEXT NOT NULL REFERENCES stores(id),
  entity_id TEXT NOT NULL REFERENCES entities(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'closed', 'suspended')),
  opened_at TEXT NOT NULL,
  expires_at TEXT,
  closed_at TEXT,
  balance_cents INTEGER NOT NULL DEFAULT 0,
  bonus_balance_cents INTEGER NOT NULL DEFAULT 0,
  total_topup_cents INTEGER NOT NULL DEFAULT 0,
  total_spend_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (balance_cents >= 0),
  CHECK (bonus_balance_cents >= 0),
  CHECK (total_topup_cents >= 0),
  CHECK (total_spend_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_member_cards_customer ON member_cards(customer_id);
CREATE INDEX IF NOT EXISTS idx_member_cards_store ON member_cards(store_id);

-- ============================================================================
-- Appointments
-- ============================================================================

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('room', 'chair', 'bed', 'machine', 'other')),
  capacity INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (capacity > 0)
);
CREATE INDEX IF NOT EXISTS idx_resources_store ON resources(store_id);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  customer_id TEXT REFERENCES customers(id),
  walk_in_name TEXT,
  walk_in_phone TEXT,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show')),
  source TEXT NOT NULL DEFAULT 'phone' CHECK (source IN ('phone', 'whatsapp', 'walk_in', 'online', 'import')),
  channel_ref TEXT,
  notes TEXT,
  created_by TEXT REFERENCES users(id),
  confirmed_at TEXT,
  checked_in_at TEXT,
  completed_order_id TEXT,
  cancelled_at TEXT,
  cancelled_by TEXT REFERENCES users(id),
  cancel_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_appointments_store_time ON appointments(store_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON appointments(customer_id, start_at DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status, start_at);

CREATE TABLE IF NOT EXISTS appointment_services (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL REFERENCES appointments(id),
  service_id TEXT REFERENCES services(id),
  service_name_snapshot TEXT NOT NULL,
  staff_id TEXT REFERENCES staff(id),
  duration_minutes INTEGER NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'cancelled', 'completed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (duration_minutes > 0),
  CHECK (price_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_appt_services_appt ON appointment_services(appointment_id);
CREATE INDEX IF NOT EXISTS idx_appt_services_staff ON appointment_services(staff_id);

CREATE TABLE IF NOT EXISTS appointment_resources (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL REFERENCES appointments(id),
  resource_id TEXT NOT NULL REFERENCES resources(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_appt_resources_resource_time ON appointment_resources(resource_id, start_at, end_at);

-- ============================================================================
-- POS, orders, payments, cards
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  method_type TEXT NOT NULL CHECK (method_type IN ('cash', 'nets', 'paynow', 'credit_card', 'debit_card', 'member_card', 'voucher', 'other')),
  settlement_entity_id TEXT REFERENCES entities(id),
  fee_bps INTEGER NOT NULL DEFAULT 0,
  fixed_fee_cents INTEGER NOT NULL DEFAULT 0,
  settlement_delay_days INTEGER NOT NULL DEFAULT 0,
  is_card_deduction INTEGER NOT NULL DEFAULT 0 CHECK (is_card_deduction IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (fee_bps >= 0),
  CHECK (fixed_fee_cents >= 0),
  CHECK (settlement_delay_days >= 0)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
  legacy_id TEXT UNIQUE,
  entity_id TEXT NOT NULL REFERENCES entities(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  customer_id TEXT REFERENCES customers(id),
  appointment_id TEXT REFERENCES appointments(id),
  business_date TEXT NOT NULL,
  opened_at TEXT NOT NULL,
  closed_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'voided', 'refunded', 'unpaid')),
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  item_discount_cents INTEGER NOT NULL DEFAULT 0,
  order_discount_cents INTEGER NOT NULL DEFAULT 0,
  taxable_amount_cents INTEGER NOT NULL DEFAULT 0,
  gst_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  paid_cents INTEGER NOT NULL DEFAULT 0,
  balance_due_cents INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id),
  voided_at TEXT,
  voided_by TEXT REFERENCES users(id),
  void_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (subtotal_cents >= 0),
  CHECK (item_discount_cents >= 0),
  CHECK (order_discount_cents >= 0),
  CHECK (taxable_amount_cents >= 0),
  CHECK (gst_cents >= 0),
  CHECK (total_cents >= 0),
  CHECK (paid_cents >= 0),
  CHECK (balance_due_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_orders_store_date ON orders(store_id, business_date);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id, business_date DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, business_date);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  line_no INTEGER NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('service', 'product', 'card_topup', 'card_sale', 'package', 'manual')),
  service_id TEXT REFERENCES services(id),
  product_id TEXT REFERENCES products(id),
  card_type_id TEXT REFERENCES member_card_types(id),
  description_snapshot TEXT NOT NULL,
  staff_id TEXT REFERENCES staff(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price_cents INTEGER NOT NULL DEFAULT 0,
  gross_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  net_cents INTEGER NOT NULL DEFAULT 0,
  gst_cents INTEGER NOT NULL DEFAULT 0,
  commission_eligible INTEGER NOT NULL DEFAULT 0 CHECK (commission_eligible IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'voided', 'refunded')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (order_id, line_no),
  CHECK (quantity > 0),
  CHECK (unit_price_cents >= 0),
  CHECK (gross_cents >= 0),
  CHECK (discount_cents >= 0),
  CHECK (net_cents >= 0),
  CHECK (gst_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_staff ON order_items(staff_id);
CREATE INDEX IF NOT EXISTS idx_order_items_service ON order_items(service_id);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  payment_method_id TEXT NOT NULL REFERENCES payment_methods(id),
  card_id TEXT REFERENCES member_cards(id),
  amount_cents INTEGER NOT NULL,
  reference_no TEXT,
  paid_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'voided', 'refunded')),
  created_by TEXT REFERENCES users(id),
  voided_at TEXT,
  voided_by TEXT REFERENCES users(id),
  void_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (amount_cents > 0)
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_store_paid ON payments(store_id, paid_at);
CREATE INDEX IF NOT EXISTS idx_payments_method ON payments(payment_method_id, paid_at);

CREATE TABLE IF NOT EXISTS card_transactions (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES member_cards(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  order_id TEXT REFERENCES orders(id),
  payment_id TEXT REFERENCES payments(id),
  txn_type TEXT NOT NULL CHECK (txn_type IN ('issue', 'topup', 'bonus', 'spend', 'refund', 'adjustment', 'expire', 'transfer')),
  amount_cents INTEGER NOT NULL DEFAULT 0,
  bonus_amount_cents INTEGER NOT NULL DEFAULT 0,
  balance_after_cents INTEGER NOT NULL,
  reason TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (balance_after_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_card_txns_card ON card_transactions(card_id, created_at);
CREATE INDEX IF NOT EXISTS idx_card_txns_customer ON card_transactions(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_card_txns_order ON card_transactions(order_id);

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

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  payment_id TEXT REFERENCES payments(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  amount_cents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected', 'refunded', 'voided')),
  requested_by TEXT REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  refunded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (amount_cents > 0)
);
CREATE INDEX IF NOT EXISTS idx_refunds_order ON refunds(order_id);
CREATE INDEX IF NOT EXISTS idx_refunds_store ON refunds(store_id, created_at);

-- ============================================================================
-- Commission and payroll
-- ============================================================================

CREATE TABLE IF NOT EXISTS commission_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  scope_type TEXT NOT NULL DEFAULT 'group' CHECK (scope_type IN ('group', 'entity', 'store', 'staff')),
  scope_id TEXT,
  item_type TEXT CHECK (item_type IN ('service', 'product', 'card_topup', 'card_sale', 'package', 'manual')),
  service_id TEXT REFERENCES services(id),
  product_id TEXT REFERENCES products(id),
  staff_role TEXT,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('percent', 'fixed', 'tiered')),
  rate_bps INTEGER NOT NULL DEFAULT 0,
  fixed_amount_cents INTEGER NOT NULL DEFAULT 0,
  threshold_cents INTEGER NOT NULL DEFAULT 0,
  cap_cents INTEGER,
  split_mode TEXT NOT NULL DEFAULT 'single' CHECK (split_mode IN ('single', 'equal', 'manual_bps')),
  effective_from TEXT NOT NULL,
  effective_to TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (rate_bps >= 0),
  CHECK (fixed_amount_cents >= 0),
  CHECK (threshold_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_commission_rules_scope ON commission_rules(scope_type, scope_id);
CREATE INDEX IF NOT EXISTS idx_commission_rules_effective ON commission_rules(effective_from, effective_to);

CREATE TABLE IF NOT EXISTS payroll_rule_versions (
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
CREATE INDEX IF NOT EXISTS idx_payroll_rules_type_effective ON payroll_rule_versions(rule_type, effective_from, effective_to);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id TEXT PRIMARY KEY,
  entity_id TEXT NOT NULL REFERENCES entities(id),
  store_id TEXT REFERENCES stores(id),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'locked', 'paid', 'voided')),
  rule_version_ids_json TEXT,
  gross_cents INTEGER NOT NULL DEFAULT 0,
  employee_cpf_cents INTEGER NOT NULL DEFAULT 0,
  employer_cpf_cents INTEGER NOT NULL DEFAULT 0,
  sdl_cents INTEGER NOT NULL DEFAULT 0,
  foreign_worker_levy_cents INTEGER NOT NULL DEFAULT 0,
  net_pay_cents INTEGER NOT NULL DEFAULT 0,
  company_cost_cents INTEGER NOT NULL DEFAULT 0,
  quota_credit_cents INTEGER NOT NULL DEFAULT 0,
  quota_consumption_cost_cents INTEGER NOT NULL DEFAULT 0,
  actual_staff_cost_cents INTEGER NOT NULL DEFAULT 0,
  prepared_by TEXT REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  paid_at TEXT,
  locked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (gross_cents >= 0),
  CHECK (employee_cpf_cents >= 0),
  CHECK (employer_cpf_cents >= 0),
  CHECK (sdl_cents >= 0),
  CHECK (foreign_worker_levy_cents >= 0),
  CHECK (net_pay_cents >= 0),
  CHECK (company_cost_cents >= 0),
  CHECK (quota_credit_cents >= 0),
  CHECK (quota_consumption_cost_cents >= 0),
  CHECK (actual_staff_cost_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_period ON payroll_runs(entity_id, period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_status ON payroll_runs(status);

CREATE TABLE IF NOT EXISTS commission_entries (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  business_date TEXT NOT NULL,
  rule_id TEXT REFERENCES commission_rules(id),
  base_amount_cents INTEGER NOT NULL DEFAULT 0,
  rate_bps INTEGER NOT NULL DEFAULT 0,
  fixed_amount_cents INTEGER NOT NULL DEFAULT 0,
  commission_cents INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'payrolled', 'voided')),
  payroll_run_id TEXT REFERENCES payroll_runs(id),
  calc_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (base_amount_cents >= 0),
  CHECK (rate_bps >= 0),
  CHECK (fixed_amount_cents >= 0),
  CHECK (commission_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_commission_staff_date ON commission_entries(staff_id, business_date);
CREATE INDEX IF NOT EXISTS idx_commission_store_date ON commission_entries(store_id, business_date);
CREATE INDEX IF NOT EXISTS idx_commission_order_item ON commission_entries(order_item_id);
CREATE INDEX IF NOT EXISTS idx_commission_payroll ON commission_entries(payroll_run_id);

CREATE TABLE IF NOT EXISTS payroll_items (
  id TEXT PRIMARY KEY,
  payroll_run_id TEXT NOT NULL REFERENCES payroll_runs(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  entity_id TEXT NOT NULL REFERENCES entities(id),
  primary_store_id TEXT REFERENCES stores(id),
  basic_pay_cents INTEGER NOT NULL DEFAULT 0,
  hourly_pay_cents INTEGER NOT NULL DEFAULT 0,
  ot_pay_cents INTEGER NOT NULL DEFAULT 0,
  commission_cents INTEGER NOT NULL DEFAULT 0,
  allowance_cents INTEGER NOT NULL DEFAULT 0,
  bonus_cents INTEGER NOT NULL DEFAULT 0,
  deduction_cents INTEGER NOT NULL DEFAULT 0,
  gross_pay_cents INTEGER NOT NULL DEFAULT 0,
  employee_cpf_cents INTEGER NOT NULL DEFAULT 0,
  employer_cpf_cents INTEGER NOT NULL DEFAULT 0,
  sdl_cents INTEGER NOT NULL DEFAULT 0,
  foreign_worker_levy_cents INTEGER NOT NULL DEFAULT 0,
  net_pay_cents INTEGER NOT NULL DEFAULT 0,
  company_cost_cents INTEGER NOT NULL DEFAULT 0,
  quota_generated_units_bps INTEGER NOT NULL DEFAULT 0,
  quota_consumed_units_bps INTEGER NOT NULL DEFAULT 0,
  quota_credit_cents INTEGER NOT NULL DEFAULT 0,
  quota_consumption_cost_cents INTEGER NOT NULL DEFAULT 0,
  actual_staff_cost_cents INTEGER NOT NULL DEFAULT 0,
  attendance_summary_json TEXT,
  commission_summary_json TEXT,
  statutory_calc_json TEXT,
  boss_cost_snapshot_json TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'locked', 'paid', 'voided')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (payroll_run_id, staff_id)
);
CREATE INDEX IF NOT EXISTS idx_payroll_items_run ON payroll_items(payroll_run_id);
CREATE INDEX IF NOT EXISTS idx_payroll_items_staff ON payroll_items(staff_id);

CREATE TABLE IF NOT EXISTS payroll_adjustments (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  payroll_run_id TEXT REFERENCES payroll_runs(id),
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('allowance', 'bonus', 'deduction', 'correction', 'advance', 'other')),
  amount_cents INTEGER NOT NULL,
  taxability TEXT NOT NULL DEFAULT 'normal' CHECK (taxability IN ('normal', 'non_taxable', 'memo')),
  cpf_applicable INTEGER NOT NULL DEFAULT 1 CHECK (cpf_applicable IN (0, 1)),
  sdl_applicable INTEGER NOT NULL DEFAULT 1 CHECK (sdl_applicable IN (0, 1)),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'applied', 'voided')),
  requested_by TEXT REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_staff ON payroll_adjustments(staff_id);
CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_run ON payroll_adjustments(payroll_run_id);

CREATE TABLE IF NOT EXISTS cpf_calculations (
  id TEXT PRIMARY KEY,
  payroll_item_id TEXT NOT NULL REFERENCES payroll_items(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  rule_version_id TEXT NOT NULL REFERENCES payroll_rule_versions(id),
  cpf_status TEXT NOT NULL,
  age_band TEXT NOT NULL,
  ordinary_wage_cents INTEGER NOT NULL DEFAULT 0,
  additional_wage_cents INTEGER NOT NULL DEFAULT 0,
  total_wage_cents INTEGER NOT NULL DEFAULT 0,
  total_cpf_cents INTEGER NOT NULL DEFAULT 0,
  employee_cpf_cents INTEGER NOT NULL DEFAULT 0,
  employer_cpf_cents INTEGER NOT NULL DEFAULT 0,
  rounding_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_cpf_payroll_item ON cpf_calculations(payroll_item_id);
CREATE INDEX IF NOT EXISTS idx_cpf_staff ON cpf_calculations(staff_id);

CREATE TABLE IF NOT EXISTS sdl_calculations (
  id TEXT PRIMARY KEY,
  payroll_item_id TEXT NOT NULL REFERENCES payroll_items(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  rule_version_id TEXT NOT NULL REFERENCES payroll_rule_versions(id),
  wage_cents INTEGER NOT NULL DEFAULT 0,
  raw_sdl_cents INTEGER NOT NULL DEFAULT 0,
  payable_sdl_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_sdl_payroll_item ON sdl_calculations(payroll_item_id);
CREATE INDEX IF NOT EXISTS idx_sdl_staff ON sdl_calculations(staff_id);

CREATE TABLE IF NOT EXISTS levy_calculations (
  id TEXT PRIMARY KEY,
  payroll_item_id TEXT NOT NULL REFERENCES payroll_items(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  work_pass_id TEXT REFERENCES staff_work_passes(id),
  rule_version_id TEXT NOT NULL REFERENCES payroll_rule_versions(id),
  pass_type TEXT NOT NULL,
  sector TEXT,
  tier TEXT,
  skill_tier TEXT,
  days_payable INTEGER NOT NULL DEFAULT 0,
  monthly_levy_cents INTEGER NOT NULL DEFAULT 0,
  daily_levy_cents INTEGER NOT NULL DEFAULT 0,
  payable_levy_cents INTEGER NOT NULL DEFAULT 0,
  quota_snapshot_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (days_payable >= 0),
  CHECK (monthly_levy_cents >= 0),
  CHECK (daily_levy_cents >= 0),
  CHECK (payable_levy_cents >= 0)
);
CREATE INDEX IF NOT EXISTS idx_levy_payroll_item ON levy_calculations(payroll_item_id);
CREATE INDEX IF NOT EXISTS idx_levy_staff ON levy_calculations(staff_id);

-- ============================================================================
-- Reports and settings
-- ============================================================================

CREATE TABLE IF NOT EXISTS report_exports (
  id TEXT PRIMARY KEY,
  report_type TEXT NOT NULL,
  entity_id TEXT REFERENCES entities(id),
  store_id TEXT REFERENCES stores(id),
  period_start TEXT,
  period_end TEXT,
  filters_json TEXT,
  file_key TEXT NOT NULL,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_report_exports_type_period ON report_exports(report_type, period_start, period_end);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT NOT NULL,
  scope_type TEXT NOT NULL DEFAULT 'global' CHECK (scope_type IN ('global', 'entity', 'store')),
  scope_id TEXT NOT NULL DEFAULT '',
  value_json TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (key, scope_type, scope_id)
);
CREATE INDEX IF NOT EXISTS idx_settings_scope ON settings(scope_type, scope_id);

-- ============================================================================
-- MRRJ live sync
-- ============================================================================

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
