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

-- P0-D fix (2026-05-31): seed CPF/SDL rule versions referenced by payroll calc
-- (cpf_calculations/sdl_calculations.rule_version_id FK -> payroll_rule_versions.id).
-- Without these rows, running a payroll FK-fails (PRAGMA foreign_keys=ON).
-- CPF(2026-01-01 起): OW 月顶 S$8,000(旧 $7,400 已过时), 年度 CPF 薪顶 S$102,000。
-- 费率矩阵硬编码于 calcCpf(Table1 公民/PR≥3年, Table2 PR第1年 G/G, Table3 PR第2年 G/G);
-- PR Full rate 须联名向 CPF Board 申请获批, 系统不擅自套用。详见 docs/SG-PAYROLL-COMPLIANCE.md。
INSERT OR IGNORE INTO payroll_rule_versions (id, country, rule_type, name, version, effective_from, rules_json)
VALUES ('manual_current_cpf','SG','cpf','CPF Current (2026, OW S$8000)','2026','2026-01-01','{"ow_ceiling_cents":800000,"annual_ceiling_cents":10200000,"pr_default":"graduated_GG"}');
INSERT OR IGNORE INTO payroll_rule_versions (id, country, rule_type, name, version, effective_from, rules_json)
VALUES ('manual_current_sdl','SG','sdl','SDL Current','2026','2026-01-01','{"rate_bps":25,"min_cents":200,"cap_cents":1125}');
-- P1 fix (2026-05-31): levy_calculations.rule_version_id FK 也指向这里;否则带外劳准证的
-- payroll run 写 levy_calculations 时 FK 崩。rule_type 用 'wp_levy'(CHECK 不允许裸 'levy');
-- 税率硬编码在 calcLevy,此行仅为满足 FK 与留档。
-- 服务业 WP levy 按外劳占比边际分档(MOM 2026: DRC 35%; T1≤10% $450/$300, T2≤25% $600/$400, T3≤35% $800/$600)。
-- 数字随 MOM 更新改这里即可(如 2028 合并 T1/T2)。calcLevy/computeEntityLevyTiers 读此 rules_json。
INSERT OR IGNORE INTO payroll_rule_versions (id, country, rule_type, name, version, effective_from, rules_json)
VALUES ('manual_current_levy','SG','wp_levy','Foreign Worker Levy Current (Services, tiered)','2026','2026-01-01','{"sector":"services","drc_bps":3500,"sp_cents":65000,"tiers":[{"max_bps":1000,"wp_basic_cents":45000,"wp_higher_cents":30000},{"max_bps":2500,"wp_basic_cents":60000,"wp_higher_cents":40000},{"max_bps":3500,"wp_basic_cents":80000,"wp_higher_cents":60000}]}');

-- 验收(2026-05-31): 默认提成规则 + 默认储值卡类型(让提成/开卡开箱可用)
INSERT OR IGNORE INTO commission_rules (id, name, scope_type, rule_type, rate_bps, fixed_amount_cents, threshold_cents, split_mode, effective_from, is_active)
VALUES ('cr_default_30', '默认提成30%(可在设置调整)', 'group', 'percent', 3000, 0, 0, 'single', '2020-01-01', 1);
INSERT OR IGNORE INTO member_card_types (id, name, card_kind, face_value_cents, sale_price_cents, bonus_value_cents, can_transfer, can_refund, is_active)
VALUES ('mct_standard', '标准储值卡', 'stored_value', 0, 0, 0, 1, 1, 1);
