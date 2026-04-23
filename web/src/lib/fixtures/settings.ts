/**
 * Settings fixtures — C6 · sys_settings / gst_history / entities / brands / etc.
 *
 * All seed values match S1-schema-v1-2.md §seed.
 * Module-level mutable state for thresholds is intentional:
 *   - page 21 (/settings/thresholds) writes to `THRESHOLDS_STATE` via
 *     `updateThresholds()`, which also persists to localStorage.
 *   - On module load (SSR: no localStorage) we use defaults; on client hydration
 *     we merge from localStorage via `hydrateThresholds()`.
 *
 * FWL / CPF / SDL constants hard-match BUSINESS-RULES.md.
 */

// ─── sys_settings seed (S1 §seed) ────────────────────────────────────────────

export interface SysSettings {
  tenant_id: string;
  gst_enabled: boolean;
  /** Current active GST rate in basis-points (900 = 9%) */
  gst_rate_bps: number;
  /** ISO date when current rate took effect */
  gst_effective_date: string;
  /** Dual-sign threshold in cents */
  dual_sign_threshold_cents: number;
  /** Bank-slip photo threshold in cents */
  bank_slip_threshold_cents: number;
  /** Auto-sign (staff-only, no manager) max cents */
  auto_sign_threshold_cents: number;
  /** Customer signature (card purchase) threshold cents */
  customer_sign_threshold_cents: number;
  /** Default payroll cycle day (1-28) */
  payroll_cycle_day: number;
  /** CPF employer contribution rate in basis points (1700 = 17%) */
  cpf_employer_rate_bps: number;
  /** SDL rate in basis points (25 = 0.25%) */
  sdl_rate_bps: number;
  /** Budget alert threshold in cents (cost-guard) */
  budget_alert_threshold_cents: number;
  /** Store rent overhead per employee per month (cents) */
  store_rent_overhead_cents: number;
}

export const SYS_SETTINGS: SysSettings = {
  tenant_id: 'tenant_dan_hana',
  gst_enabled: true,
  gst_rate_bps: 900, // 9%
  gst_effective_date: '2024-01-01',
  dual_sign_threshold_cents: 0, // every transaction requires dual sign per §10
  bank_slip_threshold_cents: 100_000, // $1,000
  auto_sign_threshold_cents: 5_000, // $50 walk-in auto
  customer_sign_threshold_cents: 50_000, // $500 card sale
  payroll_cycle_day: 25,
  cpf_employer_rate_bps: 1700, // 17%
  sdl_rate_bps: 25, // 0.25%
  budget_alert_threshold_cents: 2_000, // $20
  store_rent_overhead_cents: 200_000 // $2,000
};

// ─── Thresholds (mutable, localStorage-backed) ────────────────────────────────

export interface ThresholdsState {
  bank_slip_threshold_cents: number;
  auto_sign_threshold_cents: number;
  customer_sign_threshold_cents: number;
  budget_alert_threshold_cents: number;
}

const LS_KEY = 'salon-os.settings.thresholds';

const DEFAULT_THRESHOLDS: ThresholdsState = {
  bank_slip_threshold_cents: SYS_SETTINGS.bank_slip_threshold_cents,
  auto_sign_threshold_cents: SYS_SETTINGS.auto_sign_threshold_cents,
  customer_sign_threshold_cents: SYS_SETTINGS.customer_sign_threshold_cents,
  budget_alert_threshold_cents: SYS_SETTINGS.budget_alert_threshold_cents
};

let _thresholds: ThresholdsState = { ...DEFAULT_THRESHOLDS };

/** Call once on client mount to restore persisted values. */
export function hydrateThresholds(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThresholdsState>;
      _thresholds = { ...DEFAULT_THRESHOLDS, ...parsed };
    }
  } catch {
    // ignore
  }
}

export function getThresholds(): ThresholdsState {
  return { ..._thresholds };
}

export function updateThresholds(patch: Partial<ThresholdsState>): ThresholdsState {
  _thresholds = { ..._thresholds, ...patch };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(_thresholds));
    } catch {
      // ignore
    }
  }
  return { ..._thresholds };
}

// ─── GST History (org_entity_gst_history) ────────────────────────────────────

export interface GstHistoryRow {
  id: string;
  entity_id: string;
  rate_bps: number; // 700 = 7%, 800 = 8%, 900 = 9%
  effective_from: string; // ISO date
  effective_to: string | null; // null = current
  created_by: string;
  created_at: string;
  note: string;
}

/** SG GST history per entity — all 10 entities share same rate timeline. */
export const GST_HISTORY: GstHistoryRow[] = [
  {
    id: 'gst_hist_001',
    entity_id: 'ent_callista_826',
    rate_bps: 700,
    effective_from: '2007-07-01',
    effective_to: '2022-12-31',
    created_by: 'usr_boss_001',
    created_at: '2022-11-01T00:00:00Z',
    note: 'SG GST 7% 原始税率'
  },
  {
    id: 'gst_hist_002',
    entity_id: 'ent_callista_826',
    rate_bps: 800,
    effective_from: '2023-01-01',
    effective_to: '2023-12-31',
    created_by: 'usr_boss_001',
    created_at: '2023-01-01T00:00:00Z',
    note: 'SG GST 8% 第一阶段升级'
  },
  {
    id: 'gst_hist_003',
    entity_id: 'ent_callista_826',
    rate_bps: 900,
    effective_from: '2024-01-01',
    effective_to: null,
    created_by: 'usr_boss_001',
    created_at: '2024-01-01T00:00:00Z',
    note: 'SG GST 9% 第二阶段升级（当前）'
  }
];

// ─── Entities (org_entities) with brand fields ────────────────────────────────

export interface EntityRow {
  id: string;
  tenant_id: string;
  uen: string;
  name: string;
  gst_registered: boolean;
  gst_effective_date: string | null;
  fiscal_year_end_month: number; // 1-12
  /** Brand name per §brand fields in S1 */
  brand_name: string;
  /** Meta Facebook Page ID */
  fb_page_id: string | null;
  /** WhatsApp Business Account ID */
  wa_business_account_id: string | null;
}

export const ENTITY_FIXTURES: EntityRow[] = [
  {
    id: 'ent_callista_826',
    tenant_id: 'tenant_dan_hana',
    uen: '202019927G',
    name: 'Callista Studio @ Spa Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'Callista',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_callista_148',
    tenant_id: 'tenant_dan_hana',
    uen: '201909787D',
    name: 'Callista Studio Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'Callista',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_style_106',
    tenant_id: 'tenant_dan_hana',
    uen: '53200073X',
    name: 'Style Fashion Salon',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'Style',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_newgen_101',
    tenant_id: 'tenant_dan_hana',
    uen: '201814809K',
    name: 'New Gen @ 03 Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'New Gen',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_newgen_848',
    tenant_id: 'tenant_dan_hana',
    uen: '201731118N',
    name: 'New Gen Studio Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'New Gen',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_danhana_417',
    tenant_id: 'tenant_dan_hana',
    uen: '202310025W',
    name: 'Dan Hana Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'Dan Hana',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_bbstudio_502',
    tenant_id: 'tenant_dan_hana',
    uen: '202108098E',
    name: 'BB Studio Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'BB Studio',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_danhana_salon_502',
    tenant_id: 'tenant_dan_hana',
    uen: '202411592G',
    name: 'Dan Hana Salon Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'Dan Hana',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_cleo_495',
    tenant_id: 'tenant_dan_hana',
    uen: '202027872G',
    name: 'Cleo Studio @ Spa Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'Cleo',
    fb_page_id: null,
    wa_business_account_id: null
  },
  {
    id: 'ent_saeloun_495',
    tenant_id: 'tenant_dan_hana',
    uen: '202311266E',
    name: 'Saeloun Sijag Pte Ltd',
    gst_registered: false,
    gst_effective_date: null,
    fiscal_year_end_month: 12,
    brand_name: 'Cleo',
    fb_page_id: null,
    wa_business_account_id: null
  }
];

// ─── Departments ──────────────────────────────────────────────────────────────

export interface DepartmentRow {
  id: string;
  tenant_id: string;
  name: string;
  roles: string[]; // job titles in this dept
  sort_order: number;
}

export const DEPARTMENT_FIXTURES: DepartmentRow[] = [
  { id: 'dept_hair', tenant_id: 'tenant_dan_hana', name: '发型部', roles: ['发型师', '染发师', '助理'], sort_order: 1 },
  { id: 'dept_beauty', tenant_id: 'tenant_dan_hana', name: '美容部', roles: ['美容师', '美甲师'], sort_order: 2 },
  { id: 'dept_mgmt', tenant_id: 'tenant_dan_hana', name: '管理层', roles: ['店长', '财务', '行政'], sort_order: 3 }
];

// ─── Services ─────────────────────────────────────────────────────────────────

export interface ServiceRow {
  id: string;
  tenant_id: string;
  code: string;
  name_zh: string;
  name_en: string;
  unit_price_cents: number;
  duration_min: number;
  category: 'haircut' | 'color' | 'perm' | 'spa' | 'nail' | 'other';
  commission_basis: 'revenue' | 'fixed';
  commission_type: 'percentage' | 'flat';
  vip_eligible: boolean;
  active: boolean;
}

export const SERVICE_FIXTURES: ServiceRow[] = [
  { id: 'svc_cut_001', tenant_id: 'tenant_dan_hana', code: 'CUT-01', name_zh: '基础剪发', name_en: 'Basic Haircut', unit_price_cents: 3500, duration_min: 30, category: 'haircut', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: true, active: true },
  { id: 'svc_cut_002', tenant_id: 'tenant_dan_hana', code: 'CUT-02', name_zh: '高级剪发', name_en: 'Premium Haircut', unit_price_cents: 5500, duration_min: 45, category: 'haircut', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: true, active: true },
  { id: 'svc_col_001', tenant_id: 'tenant_dan_hana', code: 'COL-01', name_zh: '全头染发', name_en: 'Full Color', unit_price_cents: 12000, duration_min: 90, category: 'color', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: true, active: true },
  { id: 'svc_col_002', tenant_id: 'tenant_dan_hana', code: 'COL-02', name_zh: '挑染', name_en: 'Highlights', unit_price_cents: 15000, duration_min: 120, category: 'color', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: true, active: true },
  { id: 'svc_perm_001', tenant_id: 'tenant_dan_hana', code: 'PRM-01', name_zh: '烫发', name_en: 'Perm', unit_price_cents: 18000, duration_min: 150, category: 'perm', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: true, active: true },
  { id: 'svc_spa_001', tenant_id: 'tenant_dan_hana', code: 'SPA-01', name_zh: '头皮 SPA', name_en: 'Scalp Spa', unit_price_cents: 8000, duration_min: 60, category: 'spa', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: true, active: true },
  { id: 'svc_nail_001', tenant_id: 'tenant_dan_hana', code: 'NAIL-01', name_zh: '手部美甲', name_en: 'Manicure', unit_price_cents: 4500, duration_min: 45, category: 'nail', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: false, active: true },
  { id: 'svc_nail_002', tenant_id: 'tenant_dan_hana', code: 'NAIL-02', name_zh: '足部美甲', name_en: 'Pedicure', unit_price_cents: 5500, duration_min: 60, category: 'nail', commission_basis: 'revenue', commission_type: 'percentage', vip_eligible: false, active: true }
];

// ─── Payment Methods ───────────────────────────────────────────────────────────

export interface PaymentMethodRow {
  id: string;
  code: string;
  name_zh: string;
  name_en: string;
  /** MDR rate in basis points (0 = no MDR) */
  mdr_bps: number;
  active: boolean;
  sort_order: number;
}

export const PAYMENT_METHOD_FIXTURES: PaymentMethodRow[] = [
  { id: 'pm_card_balance', code: 'card_balance', name_zh: '卡金', name_en: 'Card Balance', mdr_bps: 0, active: true, sort_order: 1 },
  { id: 'pm_cash', code: 'cash', name_zh: '现金', name_en: 'Cash', mdr_bps: 0, active: true, sort_order: 2 },
  { id: 'pm_paynow', code: 'paynow', name_zh: 'PayNow', name_en: 'PayNow', mdr_bps: 0, active: true, sort_order: 3 },
  { id: 'pm_visa', code: 'visa', name_zh: 'Visa', name_en: 'Visa', mdr_bps: 150, active: true, sort_order: 4 },
  { id: 'pm_mastercard', code: 'mastercard', name_zh: 'Mastercard', name_en: 'Mastercard', mdr_bps: 150, active: true, sort_order: 5 },
  { id: 'pm_amex', code: 'amex', name_zh: 'AmEx', name_en: 'American Express', mdr_bps: 250, active: true, sort_order: 6 },
  { id: 'pm_nets', code: 'nets', name_zh: 'NETS', name_en: 'NETS', mdr_bps: 50, active: true, sort_order: 7 },
  { id: 'pm_grabpay', code: 'grabpay', name_zh: 'GrabPay', name_en: 'GrabPay', mdr_bps: 150, active: true, sort_order: 8 },
  { id: 'pm_wechat', code: 'wechat', name_zh: '微信支付', name_en: 'WeChat Pay', mdr_bps: 60, active: true, sort_order: 9 },
  { id: 'pm_alipay', code: 'alipay', name_zh: '支付宝', name_en: 'Alipay', mdr_bps: 60, active: true, sort_order: 10 },
  { id: 'pm_times_card', code: 'times_card', name_zh: '次卡核销', name_en: 'Times Card', mdr_bps: 0, active: true, sort_order: 11 }
];

// ─── Discount Tiers ───────────────────────────────────────────────────────────

export interface DiscountTierRow {
  id: string;
  tenant_id: string;
  label: string;
  /** Min cumulative spend in cents to qualify */
  min_spend_cents: number;
  /** Discount in basis points (500 = 5%) */
  discount_bps: number;
  active: boolean;
}

export const DISCOUNT_TIER_FIXTURES: DiscountTierRow[] = [
  { id: 'dt_silver', tenant_id: 'tenant_dan_hana', label: '银卡', min_spend_cents: 50_000, discount_bps: 500, active: true },
  { id: 'dt_gold', tenant_id: 'tenant_dan_hana', label: '金卡', min_spend_cents: 150_000, discount_bps: 800, active: true },
  { id: 'dt_platinum', tenant_id: 'tenant_dan_hana', label: '铂金', min_spend_cents: 300_000, discount_bps: 1000, active: true },
  { id: 'dt_black', tenant_id: 'tenant_dan_hana', label: '黑卡', min_spend_cents: 500_000, discount_bps: 1200, active: true }
];

// ─── Price Strategy ───────────────────────────────────────────────────────────

export interface PriceStrategyRow {
  id: string;
  tenant_id: string;
  label: string;
  description: string;
  /** multiplier in bps (10000 = 1.0x, 11000 = 1.1x) */
  multiplier_bps: number;
  applies_to: 'all' | 'walk_in' | 'member';
  active: boolean;
}

export const PRICE_STRATEGY_FIXTURES: PriceStrategyRow[] = [
  { id: 'ps_standard', tenant_id: 'tenant_dan_hana', label: '标准价', description: '所有会员默认价格', multiplier_bps: 10000, applies_to: 'member', active: true },
  { id: 'ps_walkin', tenant_id: 'tenant_dan_hana', label: '散客价', description: '非会员统一价格（稍高）', multiplier_bps: 11000, applies_to: 'walk_in', active: true },
  { id: 'ps_peak', tenant_id: 'tenant_dan_hana', label: '旺季价', description: '节假日 / 高峰期加价', multiplier_bps: 12000, applies_to: 'all', active: false }
];

// ─── Opening Hours ────────────────────────────────────────────────────────────

export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DayHours {
  open: boolean;
  from: string; // "HH:MM"
  to: string;   // "HH:MM"
}

export type WeeklyHours = Record<DayOfWeek, DayHours>;

export const DEFAULT_WEEKLY_HOURS: WeeklyHours = {
  mon: { open: true, from: '10:00', to: '21:00' },
  tue: { open: true, from: '10:00', to: '21:00' },
  wed: { open: true, from: '10:00', to: '21:00' },
  thu: { open: true, from: '10:00', to: '21:00' },
  fri: { open: true, from: '10:00', to: '22:00' },
  sat: { open: true, from: '10:00', to: '22:00' },
  sun: { open: true, from: '11:00', to: '20:00' }
};

// ─── Users ────────────────────────────────────────────────────────────────────

export interface UserRow {
  id: string;
  tenant_id: string;
  username: string;
  kind: 'boss' | 'finance' | 'manager' | 'staff' | 'customer';
  linked_staff_id: string | null;
  last_login_at: string | null;
  locked_until: string | null;
  active: boolean;
}

export const USER_FIXTURES: UserRow[] = [
  { id: 'usr_boss_001', tenant_id: 'tenant_dan_hana', username: '90010001', kind: 'boss', linked_staff_id: null, last_login_at: '2026-04-22T09:12:00Z', locked_until: null, active: true },
  { id: 'usr_boss_002', tenant_id: 'tenant_dan_hana', username: '90010002', kind: 'boss', linked_staff_id: null, last_login_at: '2026-04-20T14:30:00Z', locked_until: null, active: true },
  { id: 'usr_fin_001', tenant_id: 'tenant_dan_hana', username: '90020001', kind: 'finance', linked_staff_id: 'E042', last_login_at: '2026-04-22T08:00:00Z', locked_until: null, active: true },
  { id: 'usr_fin_002', tenant_id: 'tenant_dan_hana', username: '90020002', kind: 'finance', linked_staff_id: 'E043', last_login_at: '2026-04-21T17:00:00Z', locked_until: null, active: true },
  { id: 'usr_mgr_001', tenant_id: 'tenant_dan_hana', username: '90030001', kind: 'manager', linked_staff_id: 'E001', last_login_at: '2026-04-23T09:00:00Z', locked_until: null, active: true },
  { id: 'usr_mgr_002', tenant_id: 'tenant_dan_hana', username: '90030002', kind: 'manager', linked_staff_id: 'E010', last_login_at: '2026-04-23T08:45:00Z', locked_until: null, active: true },
  { id: 'usr_staff_001', tenant_id: 'tenant_dan_hana', username: '91001111', kind: 'staff', linked_staff_id: 'E015', last_login_at: '2026-04-23T10:00:00Z', locked_until: null, active: true },
  { id: 'usr_staff_002', tenant_id: 'tenant_dan_hana', username: '91002222', kind: 'staff', linked_staff_id: 'E016', last_login_at: null, locked_until: '2026-05-01T00:00:00Z', active: false }
];

// ─── CPF Settings ─────────────────────────────────────────────────────────────

export interface CpfSettings {
  /** Employer contribution rate bps (1700 = 17%) */
  employer_rate_bps: number;
  /** Employee contribution rate bps (2000 = 20%) */
  employee_rate_bps: number;
  /** Ordinary Wage ceiling (cents/month) */
  ordinary_wage_ceiling_cents: number;
  /** Additional Wage ceiling (cents/year) */
  additional_wage_ceiling_cents: number;
  effective_from: string;
  note: string;
}

export const CPF_SETTINGS: CpfSettings = {
  employer_rate_bps: 1700, // 17% (≥55 years may differ — simplified)
  employee_rate_bps: 2000, // 20%
  ordinary_wage_ceiling_cents: 680_000, // $6,800/month (2026)
  additional_wage_ceiling_cents: 10_200_000, // $102,000/year (2026)
  effective_from: '2026-01-01',
  note: 'CPF 2026 rates. OW ceiling updated per CPF Board circular Jan 2026.'
};

// ─── SDL Settings ─────────────────────────────────────────────────────────────

export interface SdlSettings {
  /** SDL rate bps (25 = 0.25%) */
  rate_bps: number;
  /** Min SDL per month (cents) */
  min_monthly_cents: number;
  effective_from: string;
  note: string;
}

export const SDL_SETTINGS: SdlSettings = {
  rate_bps: 25, // 0.25% — BUSINESS-RULES.md hard value
  min_monthly_cents: 200, // $2 floor
  effective_from: '2015-01-01',
  note: 'Skills Development Levy 0.25% on gross wages, min $2/month.'
};

// ─── FWL Rates (MOM) ──────────────────────────────────────────────────────────

export interface FwlRateRow {
  pass_type: string;
  tier: string;
  tier_label: string;
  monthly_levy_cents: number;
}

/**
 * FWL rates from BUSINESS-RULES.md — hard-match required.
 * WP $450 / SP $650 / EP $0
 */
export const FWL_RATES: FwlRateRow[] = [
  { pass_type: 'WP', tier: 'R2_basic', tier_label: 'WP Basic Skilled (R2)', monthly_levy_cents: 45_000 },  // $450
  { pass_type: 'WP', tier: 'R1_higher', tier_label: 'WP Higher Skilled (R1)', monthly_levy_cents: 30_000 }, // $300
  { pass_type: 'SP', tier: 'tier1', tier_label: 'S Pass Tier 1 (超 quota)', monthly_levy_cents: 65_000 },    // $650
  { pass_type: 'SP', tier: 'tier2', tier_label: 'S Pass Tier 2 (quota 内)', monthly_levy_cents: 33_000 },   // $330
  { pass_type: 'EP', tier: '-', tier_label: 'Employment Pass', monthly_levy_cents: 0 },
  { pass_type: 'PR', tier: '-', tier_label: 'Permanent Resident', monthly_levy_cents: 0 },
  { pass_type: 'SGP', tier: '-', tier_label: 'Singapore Citizen', monthly_levy_cents: 0 }
];
