/**
 * Cashier POS mock fixtures — A2 placeholder data.
 *
 * Everything is in-memory + BIGINT cents per MASTER-PLAN §10. Backend (Phase 2
 * C9) will replace these with real /storeApp-equivalent endpoints. Do NOT add
 * currency formatting here — UI layer owns that.
 */

export interface MockCustomer {
  id: string;
  name: string;
  mobile: string;
  /** 卡金余额 (cents) — mrrj `moneyMealBalance` */
  balanceCents: number;
  /** 次卡余次数合计 */
  timesCardBalance: number;
  lastVisit: string; // YYYY-MM-DD
  /** primary store id — used to attribute live orders to a store. */
  storeId?: string;
  /** RFM tags for chips */
  tags: ('champion' | 'loyal' | 'regular' | 'atRisk' | 'newbie' | 'vip')[];
}

export interface MockServiceItem {
  id: string;
  name: string;
  nameEn: string;
  /** unit price in cents · tax-inclusive (GST 9/109) */
  priceCents: number;
  category: 'haircut' | 'color' | 'perm' | 'spa' | 'nail' | 'other';
  durationMin: number;
}

export interface MockEmployee {
  id: string;
  name: string;
  role: 'stylist' | 'colourist' | 'therapist' | 'assistant' | 'manager';
  storeId: string;
}

// 20 customers — mix of VIP / dormant / walk-in shape
export const MOCK_CUSTOMERS: MockCustomer[] = [
  { id: 'cu_001', name: '陈丽娟',  mobile: '+65 9123 0001', balanceCents: 128_00, timesCardBalance: 3, lastVisit: '2026-04-15', tags: ['champion', 'vip'] },
  { id: 'cu_002', name: '林嘉豪',  mobile: '+65 9123 0002', balanceCents: 45_00,  timesCardBalance: 0, lastVisit: '2026-04-10', tags: ['loyal'] },
  { id: 'cu_003', name: '王美玲',  mobile: '+65 9123 0003', balanceCents: 890_50, timesCardBalance: 8, lastVisit: '2026-04-18', tags: ['champion', 'vip'] },
  { id: 'cu_004', name: '张伟',    mobile: '+65 9123 0004', balanceCents: 0,      timesCardBalance: 0, lastVisit: '2025-11-02', tags: ['atRisk'] },
  { id: 'cu_005', name: '李静雯',  mobile: '+65 9123 0005', balanceCents: 260_00, timesCardBalance: 2, lastVisit: '2026-04-05', tags: ['loyal'] },
  { id: 'cu_006', name: '周婷',    mobile: '+65 9123 0006', balanceCents: 55_00,  timesCardBalance: 0, lastVisit: '2026-03-28', tags: ['regular'] },
  { id: 'cu_007', name: '吴嘉华',  mobile: '+65 9123 0007', balanceCents: 1500_00, timesCardBalance: 12, lastVisit: '2026-04-20', tags: ['vip', 'champion'] },
  { id: 'cu_008', name: '黄晓彤',  mobile: '+65 9123 0008', balanceCents: 35_00,  timesCardBalance: 1, lastVisit: '2026-04-02', tags: ['regular'] },
  { id: 'cu_009', name: '郑怀远',  mobile: '+65 9123 0009', balanceCents: 200_00, timesCardBalance: 0, lastVisit: '2026-04-12', tags: ['loyal'] },
  { id: 'cu_010', name: '刘子琪',  mobile: '+65 9123 0010', balanceCents: 0,      timesCardBalance: 0, lastVisit: '2026-04-14', tags: ['newbie'] },
  { id: 'cu_011', name: '杨少芬',  mobile: '+65 9123 0011', balanceCents: 420_00, timesCardBalance: 5, lastVisit: '2026-04-16', tags: ['loyal'] },
  { id: 'cu_012', name: '赵文琪',  mobile: '+65 9123 0012', balanceCents: 75_00,  timesCardBalance: 0, lastVisit: '2026-04-08', tags: ['regular'] },
  { id: 'cu_013', name: '孙丽华',  mobile: '+65 9123 0013', balanceCents: 310_00, timesCardBalance: 4, lastVisit: '2026-04-11', tags: ['loyal'] },
  { id: 'cu_014', name: '马悦',    mobile: '+65 9123 0014', balanceCents: 0,      timesCardBalance: 0, lastVisit: '2025-10-22', tags: ['atRisk'] },
  { id: 'cu_015', name: '邓曼瑜',  mobile: '+65 9123 0015', balanceCents: 1800_00, timesCardBalance: 15, lastVisit: '2026-04-19', tags: ['vip', 'champion'] },
  { id: 'cu_016', name: '罗家琳',  mobile: '+65 9123 0016', balanceCents: 150_00, timesCardBalance: 2, lastVisit: '2026-04-01', tags: ['regular'] },
  { id: 'cu_017', name: '高雨瑶',  mobile: '+65 9123 0017', balanceCents: 620_00, timesCardBalance: 6, lastVisit: '2026-04-17', tags: ['loyal'] },
  { id: 'cu_018', name: '许志强',  mobile: '+65 9123 0018', balanceCents: 85_00,  timesCardBalance: 0, lastVisit: '2026-04-03', tags: ['regular'] },
  { id: 'cu_019', name: 'Sarah Tan',  mobile: '+65 9123 0019', balanceCents: 0,    timesCardBalance: 0, lastVisit: '2026-04-21', tags: ['newbie'] },
  { id: 'cu_020', name: 'Evelyn Lim', mobile: '+65 9123 0020', balanceCents: 2400_00, timesCardBalance: 20, lastVisit: '2026-04-20', tags: ['vip', 'champion'] }
];

// 15 service items — covering the MRRJ-REFERENCE category list
export const MOCK_SERVICES: MockServiceItem[] = [
  { id: 'sv_001', name: '洗剪吹', nameEn: 'Wash · Cut · Blow',     priceCents: 48_00,  category: 'haircut', durationMin: 45 },
  { id: 'sv_002', name: '设计剪发', nameEn: 'Designer Cut',         priceCents: 98_00,  category: 'haircut', durationMin: 60 },
  { id: 'sv_003', name: '儿童剪发', nameEn: 'Kids Cut',             priceCents: 28_00,  category: 'haircut', durationMin: 30 },
  { id: 'sv_004', name: '全头染发', nameEn: 'Full-head Colour',      priceCents: 188_00, category: 'color',   durationMin: 120 },
  { id: 'sv_005', name: '挑染', nameEn: 'Balayage',                 priceCents: 288_00, category: 'color',   durationMin: 180 },
  { id: 'sv_006', name: '数码烫', nameEn: 'Digital Perm',           priceCents: 238_00, category: 'perm',    durationMin: 150 },
  { id: 'sv_007', name: '离子烫', nameEn: 'Rebonding',              priceCents: 268_00, category: 'perm',    durationMin: 180 },
  { id: 'sv_008', name: '头皮 SPA', nameEn: 'Scalp Spa',            priceCents: 128_00, category: 'spa',     durationMin: 60 },
  { id: 'sv_009', name: '深层护理', nameEn: 'Deep Treatment',       priceCents: 88_00,  category: 'spa',     durationMin: 45 },
  { id: 'sv_010', name: '舒缓按摩', nameEn: 'Relaxing Massage',     priceCents: 58_00,  category: 'spa',     durationMin: 30 },
  { id: 'sv_011', name: '美甲-基础', nameEn: 'Manicure Basic',      priceCents: 45_00,  category: 'nail',    durationMin: 40 },
  { id: 'sv_012', name: '美甲-款式', nameEn: 'Nail Art',            priceCents: 88_00,  category: 'nail',    durationMin: 60 },
  { id: 'sv_013', name: '睫毛嫁接', nameEn: 'Eyelash Extension',    priceCents: 120_00, category: 'other',   durationMin: 90 },
  { id: 'sv_014', name: '造型修眉', nameEn: 'Brow Shaping',         priceCents: 38_00,  category: 'other',   durationMin: 20 },
  { id: 'sv_015', name: '新娘妆发', nameEn: 'Bridal Makeup',        priceCents: 480_00, category: 'other',   durationMin: 180 }
];

// 30 employees — role mix per MRRJ-REFERENCE §2.2
export const MOCK_EMPLOYEES: MockEmployee[] = [
  { id: 'em_001', name: 'Jenny',   role: 'manager',   storeId: 'st_001' },
  { id: 'em_002', name: 'Annie',   role: 'stylist',   storeId: 'st_001' },
  { id: 'em_003', name: 'Becky',   role: 'stylist',   storeId: 'st_001' },
  { id: 'em_004', name: 'Cathy',   role: 'colourist', storeId: 'st_001' },
  { id: 'em_005', name: 'Daisy',   role: 'colourist', storeId: 'st_001' },
  { id: 'em_006', name: 'Ellen',   role: 'stylist',   storeId: 'st_001' },
  { id: 'em_007', name: 'Fiona',   role: 'therapist', storeId: 'st_001' },
  { id: 'em_008', name: 'Grace',   role: 'therapist', storeId: 'st_001' },
  { id: 'em_009', name: 'Hannah',  role: 'stylist',   storeId: 'st_001' },
  { id: 'em_010', name: 'Ivy',     role: 'assistant', storeId: 'st_001' },
  { id: 'em_011', name: '小雅',    role: 'stylist',   storeId: 'st_001' },
  { id: 'em_012', name: '小丽',    role: 'stylist',   storeId: 'st_001' },
  { id: 'em_013', name: '雯雯',    role: 'colourist', storeId: 'st_001' },
  { id: 'em_014', name: '小梅',    role: 'colourist', storeId: 'st_001' },
  { id: 'em_015', name: '阿霞',    role: 'therapist', storeId: 'st_001' },
  { id: 'em_016', name: '阿芳',    role: 'therapist', storeId: 'st_001' },
  { id: 'em_017', name: 'Karen',   role: 'stylist',   storeId: 'st_001' },
  { id: 'em_018', name: 'Linda',   role: 'stylist',   storeId: 'st_001' },
  { id: 'em_019', name: 'Mandy',   role: 'colourist', storeId: 'st_001' },
  { id: 'em_020', name: 'Nancy',   role: 'stylist',   storeId: 'st_001' },
  { id: 'em_021', name: 'Olivia',  role: 'therapist', storeId: 'st_001' },
  { id: 'em_022', name: 'Peggy',   role: 'assistant', storeId: 'st_001' },
  { id: 'em_023', name: 'Queenie', role: 'stylist',   storeId: 'st_001' },
  { id: 'em_024', name: 'Rose',    role: 'colourist', storeId: 'st_001' },
  { id: 'em_025', name: 'Selena',  role: 'stylist',   storeId: 'st_001' },
  { id: 'em_026', name: 'Tina',    role: 'therapist', storeId: 'st_001' },
  { id: 'em_027', name: 'Uma',     role: 'stylist',   storeId: 'st_001' },
  { id: 'em_028', name: 'Vera',    role: 'stylist',   storeId: 'st_001' },
  { id: 'em_029', name: 'Wendy',   role: 'colourist', storeId: 'st_001' },
  { id: 'em_030', name: 'Xenia',   role: 'stylist',   storeId: 'st_001' }
];

/** Helper · fuzzy search customer by mobile suffix / name prefix. */
export function searchCustomers(query: string): MockCustomer[] {
  const q = query.trim().toLowerCase();
  if (!q) return MOCK_CUSTOMERS.slice(0, 6);
  return MOCK_CUSTOMERS.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.mobile.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
  ).slice(0, 8);
}
