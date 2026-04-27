/**
 * Cashier fixture: sys_settings mock
 *
 * Seeds the keys defined in S1-schema-v1-2.md §sys_settings.
 * All money values are BIGINT cents. Thresholds used:
 *   pos.card_signature_threshold_cents  = 50_000  ($500) — customer sig required on card sale
 *   pos.bank_slip_threshold_cents       = 100_000 ($1000) — bank slip photo required
 *   pos.auto_sign_threshold_cents       =  5_000  ($50)  — walk-in can auto single-sign
 *   pos.discount_manager_threshold_pct  = 10      (10%)  — manager approval required ≥10%
 *   pos.discount_finance_threshold_pct  = 20      (20%)  — finance approval required ≥20%
 *   pos.discount_boss_threshold_pct     = 30      (30%)  — boss approval required ≥30%
 *   pos.discount_max_cents              = 50_000  ($500) — max absolute discount (cents mode)
 *
 * Do NOT hardcode these numbers in UI. Always read from getSetting(key).
 */

export interface SysSetting {
  /** dot-notation key e.g. "pos.card_signature_threshold_cents" */
  key: string;
  /** raw stored value — interpret according to context (cents, pct, bool string) */
  value: string;
  description: string;
}

export const MOCK_SETTINGS: SysSetting[] = [
  // ── POS thresholds ──────────────────────────────────────────────────────────
  {
    key: 'pos.card_signature_threshold_cents',
    value: '50000',
    description: 'Card sale ≥ this amount → customer Face ID / signature required ($500)'
  },
  {
    key: 'pos.bank_slip_threshold_cents',
    value: '100000',
    description: 'Any transaction ≥ this → staff must upload bank slip photo ($1000)'
  },
  {
    key: 'pos.auto_sign_threshold_cents',
    value: '5000',
    description: 'Walk-in transaction ≤ this → single staff sign allowed (no manager) ($50)'
  },

  // ── Discount approval routing thresholds ────────────────────────────────────
  {
    key: 'pos.discount_manager_threshold_pct',
    value: '10',
    description: 'Discount % ≥ this value routes to manager for approval (10%)'
  },
  {
    key: 'pos.discount_finance_threshold_pct',
    value: '20',
    description: 'Discount % ≥ this value routes to finance for approval (20%)'
  },
  {
    key: 'pos.discount_boss_threshold_pct',
    value: '30',
    description: 'Discount % ≥ this value routes to boss for approval (30%)'
  },
  {
    key: 'pos.discount_max_cents',
    value: '50000',
    description: 'Maximum absolute discount in cents mode ($500 cap)'
  },

  // ── Tenant / GST ────────────────────────────────────────────────────────────
  {
    key: 'tenant.name',
    value: 'Dan Hana Group',
    description: 'Group display name on receipts'
  },
  {
    key: 'tenant.gst_rate_pct',
    value: '9',
    description: 'GST rate; SG standard 9% (2024-)'
  },
  {
    key: 'tenant.currency',
    value: 'SGD',
    description: 'Billing currency ISO-4217'
  }
];

/** Get a single setting value string, returns undefined if not found. */
export function getSetting(key: string): string | undefined {
  return MOCK_SETTINGS.find((s) => s.key === key)?.value;
}

/** Get a setting as integer cents; returns the fallback if missing or NaN. */
export function getSettingCents(key: string, fallback: number): number {
  const raw = getSetting(key);
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  return Number.isNaN(n) ? fallback : n;
}

/** Get a setting as a number (pct / rate etc); returns the fallback if missing. */
export function getSettingNumber(key: string, fallback: number): number {
  const raw = getSetting(key);
  if (!raw) return fallback;
  const n = parseFloat(raw);
  return Number.isNaN(n) ? fallback : n;
}

// ── Convenience accessors ────────────────────────────────────────────────────

/** $500 — customer sig required on card sale ≥ this (cents). */
export const CARD_SIGNATURE_THRESHOLD_CENTS = getSettingCents('pos.card_signature_threshold_cents', 50_000);

/** $1000 — bank slip required ≥ this (cents). */
export const BANK_SLIP_THRESHOLD_CENTS = getSettingCents('pos.bank_slip_threshold_cents', 100_000);

/** $50 — walk-in auto single-sign ≤ this (cents). */
export const AUTO_SIGN_THRESHOLD_CENTS = getSettingCents('pos.auto_sign_threshold_cents', 5_000);

/** 10% — discount routes to manager approval ≥ this. */
export const DISCOUNT_MANAGER_THRESHOLD_PCT = getSettingNumber('pos.discount_manager_threshold_pct', 10);

/** 20% — discount routes to finance approval ≥ this. */
export const DISCOUNT_FINANCE_THRESHOLD_PCT = getSettingNumber('pos.discount_finance_threshold_pct', 20);

/** 30% — discount routes to boss approval ≥ this. */
export const DISCOUNT_BOSS_THRESHOLD_PCT = getSettingNumber('pos.discount_boss_threshold_pct', 30);

/** $500 — max absolute discount in cents mode. */
export const DISCOUNT_MAX_CENTS = getSettingCents('pos.discount_max_cents', 50_000);

/** Route an approval request to the correct role based on discount percentage. */
export function discountApprovalRole(pct: number): 'manager' | 'finance' | 'boss' {
  if (pct >= DISCOUNT_BOSS_THRESHOLD_PCT) return 'boss';
  if (pct >= DISCOUNT_FINANCE_THRESHOLD_PCT) return 'finance';
  return 'manager';
}
