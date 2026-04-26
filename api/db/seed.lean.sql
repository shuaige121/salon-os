-- Lean Salon OS local/bootstrap seed.
-- Initial login:
--   login_name: owner
--   password:   000000
-- Change the password immediately after first login.

INSERT OR IGNORE INTO entities (
  id, uen, legal_name, trading_name, entity_type, gst_registered, status, created_at, updated_at
) VALUES (
  'ent_main',
  'TBD000000A',
  'Salon Group Pte Ltd',
  'Salon Group',
  'pte_ltd',
  0,
  'active',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO stores (
  id, entity_id, code, display_name, brand_name, service_category, address_line1,
  postal_code, timezone, status, default_gst_mode, created_at, updated_at
) VALUES (
  'store_hq',
  'ent_main',
  'HQ',
  'HQ',
  'Salon Group',
  'both',
  'Singapore',
  '000000',
  'Asia/Singapore',
  'active',
  'inclusive',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO users (
  id, login_name, display_name, password_hash, status, created_at, updated_at
) VALUES (
  'usr_owner',
  'owner',
  'Owner',
  '7e544a9a91c622814a9c3a529a996558:1f9c0714a93065bc709c30567e87cca26ecf501f12004cd553a340fcaa838bfb',
  'active',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO user_roles (
  id, user_id, role, scope_type, granted_at, created_at, updated_at
) VALUES (
  'role_owner',
  'usr_owner',
  'owner',
  'group',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO user_store_access (
  id, user_id, store_id, access_level, can_pos, can_manage_appointments,
  can_manage_staff, can_view_reports, can_run_payroll, created_at, updated_at
) VALUES (
  'usa_owner_hq',
  'usr_owner',
  'store_hq',
  'manage',
  1,
  1,
  1,
  1,
  1,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO settings (
  key, scope_type, scope_id, value_json, updated_at
) VALUES (
  'gst_rate_bps',
  'global',
  '',
  '900',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO payment_methods (
  id, name, method_type, is_active, sort_order, created_at, updated_at
) VALUES
  ('pay_cash', 'Cash', 'cash', 1, 10, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('pay_nets', 'NETS', 'nets', 1, 20, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('pay_paynow', 'PayNow', 'paynow', 1, 30, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('pay_member_card', 'Member Card', 'member_card', 1, 40, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
