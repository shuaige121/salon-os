/**
 * C13 · Coupon Admin — fixture data.
 *
 * Two domain types:
 *   CouponTemplate  — defines a coupon rule (discount / voucher / fixed)
 *   CouponInstance  — an issued coupon with a unique CPN-XXXXXX code
 *
 * Code format: CPN-XXXXXX (uppercase alphanumeric 6-char suffix).
 * All amounts BIGINT cents · SGD.
 */

export type CouponTemplateKind = 'discount' | 'voucher' | 'fixed';
export type CouponInstanceStatus = 'active' | 'redeemed' | 'revoked' | 'expired';

export interface CouponTemplate {
  id: string;
  name: string;
  kind: CouponTemplateKind;
  /**
   * discount: basis points (2000 = 80% = 8 折)
   * voucher:  cents deducted (5000 = $50 off)
   * fixed:    fixed price cents for a service
   */
  value: number;
  /** minimum order cents (0 = no threshold) */
  thresholdCents: number;
  /** validity in days from issue */
  validityDays: number;
  /** max instances that can be issued from this template (0 = unlimited) */
  maxIssueCount: number;
  /** how many have been issued so far */
  issuedCount: number;
  active: boolean;
  createdAt: string;
}

export interface CouponInstance {
  id: string;
  templateId: string;
  templateName: string;
  /** CPN-XXXXXX */
  couponCode: string;
  kind: CouponTemplateKind;
  value: number;
  thresholdCents: number;
  status: CouponInstanceStatus;
  /** member mock label — no real PII */
  issuedTo: string;
  issuedAt: string;
  expiresAt: string;
  redeemedAt?: string;
  revokedAt?: string;
  storeIssuedAt: string;
  note?: string;
}

// ─── Mock templates ─────────────────────────────────────────────────────────

export const MOCK_COUPON_TEMPLATES: CouponTemplate[] = [
  {
    id: 'cpn_tpl_001',
    name: '新客优惠券 $20',
    kind: 'voucher',
    value: 2000,
    thresholdCents: 5000,
    validityDays: 30,
    maxIssueCount: 200,
    issuedCount: 87,
    active: true,
    createdAt: '2026-04-22T09:14:00+08:00'
  },
  {
    id: 'cpn_tpl_002',
    name: '生日 9 折券',
    kind: 'discount',
    value: 1000,
    thresholdCents: 0,
    validityDays: 60,
    maxIssueCount: 0,
    issuedCount: 342,
    active: true,
    createdAt: '2026-03-01T10:00:00+08:00'
  },
  {
    id: 'cpn_tpl_003',
    name: '周年庆 8 折券',
    kind: 'discount',
    value: 2000,
    thresholdCents: 10000,
    validityDays: 14,
    maxIssueCount: 500,
    issuedCount: 423,
    active: true,
    createdAt: '2026-04-10T08:00:00+08:00'
  },
  {
    id: 'cpn_tpl_004',
    name: '会员满 $100 减 $15',
    kind: 'voucher',
    value: 1500,
    thresholdCents: 10000,
    validityDays: 90,
    maxIssueCount: 0,
    issuedCount: 55,
    active: false,
    createdAt: '2026-02-15T09:00:00+08:00'
  }
];

// ─── Mock instances ──────────────────────────────────────────────────────────

export const MOCK_COUPON_INSTANCES: CouponInstance[] = [
  {
    id: 'cpn_inst_001',
    templateId: 'cpn_tpl_001',
    templateName: '新客优惠券 $20',
    couponCode: 'CPN-K4L5M6',
    kind: 'voucher',
    value: 2000,
    thresholdCents: 5000,
    status: 'active',
    issuedTo: '会员 A [mock]',
    issuedAt: '2026-04-23T10:00:00+08:00',
    expiresAt: '2026-05-23T23:59:59+08:00',
    storeIssuedAt: '牛车水店',
    note: '批量发放 · 分群：所有活跃'
  },
  {
    id: 'cpn_inst_002',
    templateId: 'cpn_tpl_002',
    templateName: '生日 9 折券',
    couponCode: 'CPN-N7P8Q9',
    kind: 'discount',
    value: 1000,
    thresholdCents: 0,
    status: 'redeemed',
    issuedTo: '会员 B [mock]',
    issuedAt: '2026-04-01T09:00:00+08:00',
    expiresAt: '2026-05-31T23:59:59+08:00',
    redeemedAt: '2026-04-20T14:30:00+08:00',
    storeIssuedAt: '乌节路店'
  },
  {
    id: 'cpn_inst_003',
    templateId: 'cpn_tpl_003',
    templateName: '周年庆 8 折券',
    couponCode: 'CPN-R2S3T4',
    kind: 'discount',
    value: 2000,
    thresholdCents: 10000,
    status: 'revoked',
    issuedTo: '张三 [mock]',
    issuedAt: '2026-04-10T08:30:00+08:00',
    expiresAt: '2026-04-24T23:59:59+08:00',
    revokedAt: '2026-04-18T11:00:00+08:00',
    storeIssuedAt: '勿洛店',
    note: '客户申请取消'
  },
  {
    id: 'cpn_inst_004',
    templateId: 'cpn_tpl_001',
    templateName: '新客优惠券 $20',
    couponCode: 'CPN-U5V6W7',
    kind: 'voucher',
    value: 2000,
    thresholdCents: 5000,
    status: 'active',
    issuedTo: '会员 C [mock]',
    issuedAt: '2026-04-23T10:00:00+08:00',
    expiresAt: '2026-05-23T23:59:59+08:00',
    storeIssuedAt: '芽笼店'
  },
  {
    id: 'cpn_inst_005',
    templateId: 'cpn_tpl_002',
    templateName: '生日 9 折券',
    couponCode: 'CPN-X8Y9Z1',
    kind: 'discount',
    value: 1000,
    thresholdCents: 0,
    status: 'expired',
    issuedTo: '会员 D [mock]',
    issuedAt: '2026-01-01T00:00:00+08:00',
    expiresAt: '2026-03-02T23:59:59+08:00',
    storeIssuedAt: '三巴旺店'
  }
];

// ─── Code generator ─────────────────────────────────────────────────────────

const COUPON_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generate a unique CPN-XXXXXX code (6 chars from alphabet above).
 * In production, uniqueness is guaranteed by the DB unique constraint.
 */
export function generateCouponCode(): string {
  const chars: string[] = [];
  let seed = Date.now() ^ 0xdeadbeef;
  for (let i = 0; i < 6; i++) {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    const idx = Math.abs(seed) % COUPON_CODE_ALPHABET.length;
    chars.push(COUPON_CODE_ALPHABET[idx] ?? 'A');
  }
  return `CPN-${chars.join('')}`;
}

// ─── Segment definitions ─────────────────────────────────────────────────────

export type SegmentKey = 'all_active' | 'dormant_90' | 'birthday_month';

export interface Segment {
  key: SegmentKey;
  labelZh: string;
  labelEn: string;
  /** mock count */
  count: number;
}

export const MOCK_SEGMENTS: Segment[] = [
  { key: 'all_active',    labelZh: '所有活跃会员',  labelEn: 'All active members',    count: 28430 },
  { key: 'dormant_90',    labelZh: '休眠 90 天',    labelEn: 'Dormant 90 days',       count: 4210  },
  { key: 'birthday_month', labelZh: '生日当月',     labelEn: 'Birthday this month',   count: 892   }
];
