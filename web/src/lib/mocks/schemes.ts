/**
 * Schemes module mock fixtures — A2 placeholder data.
 *
 * All records stored in-memory; /lib/schemes/store.ts wraps these with
 * localStorage persistence so the CRUD flow survives page refresh while still
 * being pure front-end (no API yet).
 *
 * Money is cents (BIGINT) · basis points for percentages · giftRatio = extra
 * cents per 100 cents of top-up (same shape as mrrj `chainMoneyMeal` ratio).
 */

export type SchemeSlug =
  | 'card-type'
  | 'times-card'
  | 'commission'
  | 'integral'
  | 'coupon'
  | 'gift';

// ── 1. Card type (会员卡类型 · mrrj /storeApp/moneyMealScheme) ───────────────

export interface CardTypeScheme {
  id: string;
  name: string;
  /** face value, cents */
  faceValueCents: number;
  /** bonus cents per 100 cents deposit — e.g. 20 means +20% bonus */
  giftRatioBps: number;
  /** validity in days (0 = perpetual) */
  validityDays: number;
  active: boolean;
}

export const MOCK_CARD_TYPES: CardTypeScheme[] = [
  { id: 'ct_001', name: '入门 $200 卡',   faceValueCents: 200_00,  giftRatioBps: 10,  validityDays: 365,  active: true },
  { id: 'ct_002', name: '常客 $500 卡',   faceValueCents: 500_00,  giftRatioBps: 20,  validityDays: 365,  active: true },
  { id: 'ct_003', name: 'VIP $1,000 卡', faceValueCents: 1000_00, giftRatioBps: 30,  validityDays: 730,  active: true },
  { id: 'ct_004', name: 'VVIP $3,000 卡', faceValueCents: 3000_00, giftRatioBps: 50,  validityDays: 0,    active: true }
];

// ── 2. Times card (次卡 · mrrj /storeApp/countMeal) ──────────────────────────

export interface TimesCardScheme {
  id: string;
  name: string;
  /** total uses in the pack */
  totalTimes: number;
  /** unit price cents */
  priceCents: number;
  /** which service ids can consume this */
  serviceIds: string[];
  validityDays: number;
  active: boolean;
}

export const MOCK_TIMES_CARDS: TimesCardScheme[] = [
  { id: 'tc_001', name: '洗剪吹 10 次包', totalTimes: 10, priceCents: 398_00,  serviceIds: ['sv_001'],          validityDays: 365, active: true },
  { id: 'tc_002', name: '染烫组合 5 次包', totalTimes: 5,  priceCents: 1188_00, serviceIds: ['sv_004', 'sv_006'], validityDays: 365, active: true },
  { id: 'tc_003', name: 'SPA 尊享 8 次包', totalTimes: 8,  priceCents: 888_00,  serviceIds: ['sv_008', 'sv_009'], validityDays: 365, active: true },
  { id: 'tc_004', name: '美甲月卡 12 次',  totalTimes: 12, priceCents: 480_00,  serviceIds: ['sv_011', 'sv_012'], validityDays: 365, active: true }
];

// ── 3. Commission (提成方案 · MASTER-PLAN §10 → 6% / 10%) ───────────────────

export type CommissionOrderType = 'consume_member' | 'consume_walkin' | 'topup' | 'times_card_sale';
export type CommissionRole = 'stylist' | 'colourist' | 'therapist' | 'assistant' | 'manager';

export interface CommissionScheme {
  id: string;
  name: string;
  role: CommissionRole;
  orderType: CommissionOrderType;
  /** basis points e.g. 600 = 6% */
  rateBps: number;
  active: boolean;
}

export const MOCK_COMMISSION: CommissionScheme[] = [
  { id: 'cs_001', name: '员工-会员消费',      role: 'stylist',   orderType: 'consume_member', rateBps: 600,  active: true },
  { id: 'cs_002', name: '员工-散客消费',      role: 'stylist',   orderType: 'consume_walkin', rateBps: 1000, active: true },
  { id: 'cs_003', name: '员工-会员充值',      role: 'stylist',   orderType: 'topup',          rateBps: 600,  active: true },
  { id: 'cs_004', name: '员工-次卡销售',      role: 'stylist',   orderType: 'times_card_sale', rateBps: 600,  active: true },
  { id: 'cs_005', name: '染发师-散客消费',    role: 'colourist', orderType: 'consume_walkin', rateBps: 1200, active: true },
  { id: 'cs_006', name: '按摩师-会员消费',    role: 'therapist', orderType: 'consume_member', rateBps: 700,  active: true },
  { id: 'cs_007', name: '店长-全单分红',      role: 'manager',   orderType: 'consume_member', rateBps: 200,  active: true }
];

// ── 4. Integral / 积分 ──────────────────────────────────────────────────────

export interface IntegralScheme {
  id: string;
  name: string;
  /** spend N cents earns M points */
  spendCents: number;
  earnPoints: number;
  /** redemption rate: 1 point = redeemCents cents */
  redeemCents: number;
  /** applies to order types */
  orderTypes: CommissionOrderType[];
  active: boolean;
}

export const MOCK_INTEGRAL: IntegralScheme[] = [
  { id: 'ig_001', name: '消费积分（默认）',   spendCents: 100,  earnPoints: 1, redeemCents: 1, orderTypes: ['consume_member', 'consume_walkin'], active: true },
  { id: 'ig_002', name: '充值双倍积分',       spendCents: 100,  earnPoints: 2, redeemCents: 1, orderTypes: ['topup'],                             active: true }
];

// ── 5. Coupon / 优惠券 (mrrj /storeApp/coupon) ──────────────────────────────

export type CouponKind = 'discount' | 'voucher' | 'project';

export interface CouponScheme {
  id: string;
  name: string;
  kind: CouponKind;
  /** discount: rateBps · voucher: cents · project: count */
  value: number;
  /** minimum order cents (0 = none) */
  thresholdCents: number;
  /** bindable service ids (only for project) */
  serviceIds: string[];
  validityDays: number;
  active: boolean;
}

export const MOCK_COUPONS: CouponScheme[] = [
  { id: 'co_001', name: '新客 8 折券',      kind: 'discount', value: 2000, thresholdCents: 50_00,  serviceIds: [],        validityDays: 30,  active: true },
  { id: 'co_002', name: '生日 $50 代金券',  kind: 'voucher',  value: 50_00, thresholdCents: 100_00, serviceIds: [],        validityDays: 60,  active: true },
  { id: 'co_003', name: '免费剪发券',       kind: 'project',  value: 1,    thresholdCents: 0,       serviceIds: ['sv_001'], validityDays: 90,  active: true },
  { id: 'co_004', name: '周年 9 折券',      kind: 'discount', value: 1000, thresholdCents: 0,       serviceIds: [],        validityDays: 30,  active: true }
];

// ── 6. Gift (礼品 · mrrj /storeApp/gift) ────────────────────────────────────

export interface GiftScheme {
  id: string;
  name: string;
  /** cost points to redeem */
  pointsCost: number;
  /** on-hand inventory */
  stock: number;
  /** 估值 cents */
  valueCents: number;
  active: boolean;
}

export const MOCK_GIFTS: GiftScheme[] = [
  { id: 'gf_001', name: '精油护理套装',     pointsCost: 500,  stock: 24, valueCents: 80_00,  active: true },
  { id: 'gf_002', name: '丝巾礼盒',         pointsCost: 800,  stock: 15, valueCents: 150_00, active: true },
  { id: 'gf_003', name: '美容仪',           pointsCost: 2800, stock: 6,  valueCents: 580_00, active: true },
  { id: 'gf_004', name: '定制梳子',         pointsCost: 200,  stock: 48, valueCents: 30_00,  active: true }
];

// ── Aggregate / utils ───────────────────────────────────────────────────────

/**
 * localStorage key prefix — per-scheme so we don't clobber unrelated modules.
 * Real API wires in here later (SWR fetcher swap).
 */
export const SCHEME_STORAGE_PREFIX = 'salon_os:scheme:';
export const schemeStorageKey = (slug: SchemeSlug) => `${SCHEME_STORAGE_PREFIX}${slug}`;
