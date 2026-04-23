/**
 * Cashier fixture: gift redemption codes (C13 format GFT-XXXXXX)
 *
 * Each gift code maps to a physical gift item. The redemption flow in
 * /cashier/new/gift-redeem looks up the code and deducts stock (mock only).
 *
 * Code format: GFT-XXXXXX (uppercase 6-char alphanum) — per C13 contract.
 */

export type GiftCodeStatus = 'active' | 'redeemed' | 'expired';

export interface IssuedGift {
  id: string;
  /** The scannable / typeable code — format GFT-XXXXXX */
  code: string;
  gift_name: string;
  /** Points cost at time of redemption request */
  points_cost: number;
  /** Estimated value in cents */
  value_cents: number;
  /** Member who holds this gift code */
  member_id: string;
  member_name: string;
  valid_from: string;
  valid_to: string;
  status: GiftCodeStatus;
  redeemed_at?: string;
  redeemed_order_sn?: string;
  /** Current on-hand stock of the underlying gift item */
  stock_remaining: number;
}

export const MOCK_ISSUED_GIFTS: IssuedGift[] = [
  {
    id: 'ig_001',
    code: 'GFT-A1XK7W',
    gift_name: '精油护理套装',
    points_cost: 500,
    value_cents: 80_00,
    member_id: 'cu_007',
    member_name: '吴嘉华',
    valid_from: '2026-04-01',
    valid_to: '2026-05-31',
    status: 'active',
    stock_remaining: 24
  },
  {
    id: 'ig_002',
    code: 'GFT-B8NQ2P',
    gift_name: '丝巾礼盒',
    points_cost: 800,
    value_cents: 150_00,
    member_id: 'cu_015',
    member_name: '邓曼瑜',
    valid_from: '2026-04-10',
    valid_to: '2026-06-10',
    status: 'active',
    stock_remaining: 15
  },
  {
    id: 'ig_003',
    code: 'GFT-C5RT9M',
    gift_name: '定制梳子',
    points_cost: 200,
    value_cents: 30_00,
    member_id: 'cu_001',
    member_name: '陈丽娟',
    valid_from: '2026-04-15',
    valid_to: '2026-07-15',
    status: 'active',
    stock_remaining: 48
  },
  {
    id: 'ig_004',
    code: 'GFT-D3UF6H',
    gift_name: '美容仪',
    points_cost: 2800,
    value_cents: 580_00,
    member_id: 'cu_020',
    member_name: 'Evelyn Lim',
    valid_from: '2026-03-01',
    valid_to: '2026-04-30',
    status: 'redeemed',
    redeemed_at: '2026-04-19T15:45:00+08:00',
    redeemed_order_sn: 'Z2026041900055',
    stock_remaining: 6
  },
  {
    id: 'ig_005',
    code: 'GFT-E7ZV4J',
    gift_name: '精油护理套装',
    points_cost: 500,
    value_cents: 80_00,
    member_id: 'cu_011',
    member_name: '杨少芬',
    valid_from: '2026-01-01',
    valid_to: '2026-03-31',
    status: 'expired',
    stock_remaining: 24
  },
  {
    id: 'ig_006',
    code: 'GFT-F2WM8S',
    gift_name: '丝巾礼盒',
    points_cost: 800,
    value_cents: 150_00,
    member_id: 'cu_003',
    member_name: '王美玲',
    valid_from: '2026-04-20',
    valid_to: '2026-07-20',
    status: 'active',
    stock_remaining: 15
  }
];

/**
 * Look up a gift by its code (case-insensitive).
 * Returns undefined if not found.
 */
export function findGiftByCode(code: string): IssuedGift | undefined {
  const normalised = code.trim().toUpperCase();
  return MOCK_ISSUED_GIFTS.find((g) => g.code === normalised);
}

/** Validate the GFT-XXXXXX format (6 uppercase alphanum after GFT-). */
export function isGiftCodeFormat(code: string): boolean {
  return /^GFT-[A-Z0-9]{6}$/.test(code.trim().toUpperCase());
}
