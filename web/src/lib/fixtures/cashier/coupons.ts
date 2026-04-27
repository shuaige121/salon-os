/**
 * Cashier fixture: coupon redemption codes (C13 format CPN-XXXXXX)
 *
 * Each coupon code is pre-generated and maps to a coupon scheme. These mock
 * "issued" coupons represent what a member might have received. The redemption
 * flow in /cashier/new/coupon-redeem looks up the code here.
 *
 * Code format: CPN-XXXXXX (uppercase 6-char alphanum) — per C13 contract.
 */

export type CouponCodeStatus = 'active' | 'redeemed' | 'expired';
export type CouponKind = 'discount' | 'voucher' | 'project';

export interface IssuedCoupon {
  id: string;
  /** The scannable / typeable code — format CPN-XXXXXX */
  code: string;
  /** Linked scheme name */
  scheme_name: string;
  kind: CouponKind;
  /** discount: bps (2000=80%, 1000=90%); voucher: cents; project: uses */
  value: number;
  /** minimum order gross (cents) for this coupon to apply; 0 = none */
  threshold_cents: number;
  /** service ids this coupon is limited to (empty = any) */
  service_ids: string[];
  /** member who holds this coupon */
  member_id: string;
  member_name: string;
  valid_from: string;
  valid_to: string;
  status: CouponCodeStatus;
  redeemed_at?: string;
  redeemed_order_sn?: string;
}

export const MOCK_ISSUED_COUPONS: IssuedCoupon[] = [
  {
    id: 'ic_001',
    code: 'CPN-A3K9PQ',
    scheme_name: '新客 8 折券',
    kind: 'discount',
    value: 2000,
    threshold_cents: 50_00,
    service_ids: [],
    member_id: 'cu_019',
    member_name: 'Sarah Tan',
    valid_from: '2026-04-01',
    valid_to: '2026-04-30',
    status: 'active'
  },
  {
    id: 'ic_002',
    code: 'CPN-B7MXNT',
    scheme_name: '生日 $50 代金券',
    kind: 'voucher',
    value: 50_00,
    threshold_cents: 100_00,
    service_ids: [],
    member_id: 'cu_001',
    member_name: '陈丽娟',
    valid_from: '2026-04-15',
    valid_to: '2026-05-15',
    status: 'active'
  },
  {
    id: 'ic_003',
    code: 'CPN-C2WPRZ',
    scheme_name: '免费剪发券',
    kind: 'project',
    value: 1,
    threshold_cents: 0,
    service_ids: ['sv_001'],
    member_id: 'cu_003',
    member_name: '王美玲',
    valid_from: '2026-03-01',
    valid_to: '2026-04-30',
    status: 'active'
  },
  {
    id: 'ic_004',
    code: 'CPN-D8LHQY',
    scheme_name: '周年 9 折券',
    kind: 'discount',
    value: 1000,
    threshold_cents: 0,
    service_ids: [],
    member_id: 'cu_007',
    member_name: '吴嘉华',
    valid_from: '2026-04-01',
    valid_to: '2026-04-30',
    status: 'redeemed',
    redeemed_at: '2026-04-20T14:30:00+08:00',
    redeemed_order_sn: 'Z2026042000177'
  },
  {
    id: 'ic_005',
    code: 'CPN-E4RTVK',
    scheme_name: '新客 8 折券',
    kind: 'discount',
    value: 2000,
    threshold_cents: 50_00,
    service_ids: [],
    member_id: 'cu_020',
    member_name: 'Evelyn Lim',
    valid_from: '2026-01-01',
    valid_to: '2026-03-31',
    status: 'expired'
  },
  {
    id: 'ic_006',
    code: 'CPN-F9UJMS',
    scheme_name: '生日 $50 代金券',
    kind: 'voucher',
    value: 50_00,
    threshold_cents: 100_00,
    service_ids: [],
    member_id: 'cu_005',
    member_name: '李静雯',
    valid_from: '2026-04-05',
    valid_to: '2026-06-05',
    status: 'active'
  }
];

/**
 * Look up a coupon by its code (case-insensitive).
 * Returns undefined if not found.
 */
export function findCouponByCode(code: string): IssuedCoupon | undefined {
  const normalised = code.trim().toUpperCase();
  return MOCK_ISSUED_COUPONS.find((c) => c.code === normalised);
}

/** Validate the CPN-XXXXXX format (6 uppercase alphanum after CPN-). */
export function isCouponCodeFormat(code: string): boolean {
  return /^CPN-[A-Z0-9]{6}$/.test(code.trim().toUpperCase());
}
