/**
 * Report fixtures — employee P&L (the core), RFM, store P&L.
 *
 * ⚠️ `profit3y` uses the corrected formula from
 * mrrj-migration/docs/BUSINESS-RULES.md: monthlyTotalCost = monthlyBase +
 * $2000 店租 + nationality_overhead; profit3y = serviceRevenue −
 * monthlyTotalCost × 36. No `+ createAmount` (prevents double-counting).
 */

import type {
  EmployeePnlRow,
  Nationality,
  RfmBucket,
  RfmSegment,
  StorePnlRow
} from './types';
import { seededRandom, pick } from './format';

// ── Employee P&L (80 rows approximating Dan Hana's 359 real employees) ──
interface EmpSeed {
  id: string;
  name: string;
  nationality: Nationality;
  stores: string[];
  /** Manual-service (consume) order count. */
  serviceCountConsume: number;
  serviceRevenueCents: number;
  monthlyBaseCents: number | null;
  levyCentsMonthly: number | null;
  refundTouches: number;
}

const STORE_NAMES = [
  '牛车水店',
  '乌节路店',
  '裕廊东店',
  '淡滨尼店',
  '兀兰店',
  '义顺店',
  '勿洛店',
  '宏茂桥店',
  '后港店',
  '武吉班让店',
  '三巴旺店',
  '加东店',
  '红山店',
  '芽笼店',
  '小印度店',
  '金文泰店'
];

const NAMES_CN = [
  '陈美玲',
  '王丽娜',
  '张婷婷',
  '李小芳',
  '刘敏',
  '周雪梅',
  '林佳宜',
  '黄晓红',
  '吴桂芳',
  '何静',
  '孙丽华',
  '沈丽丽',
  '赵秀英',
  '钱玉兰',
  '孙春梅',
  '许玉芬',
  '郑婉婷',
  '马晓霞',
  '冯春华',
  '朱梅兰',
  '韩桂珍',
  '高慧娟',
  '徐雅兰',
  '马红',
  '宋玲玲',
  '尹翠花',
  '董秋霞',
  '邓素芬',
  '唐爱华',
  '魏玉梅'
];
const NAMES_MY = [
  'Siti Aminah',
  'Nurul Huda',
  'Yanti Widya',
  'Fatimah Zahra',
  'Ratna Sari',
  'Noraini Zulkifli',
  'Aisyah Hassan',
  'Roslina Abdullah',
  'Mariam Sulaiman',
  'Zainab Rashid',
  'Halimah Yaacob',
  'Norliza Othman'
];
const NAMES_IN = [
  'Priya Nair',
  'Kavitha Rao',
  'Nisha Devi',
  'Lakshmi Iyer',
  'Meera Krishnan',
  'Sunita Murthy',
  'Anitha Das',
  'Deepa Ramesh'
];
const NAMES_SG = [
  'Jessie Lim',
  'Tan Hui Min',
  'Michelle Ong',
  'Angela Goh',
  'Serene Chua',
  'Evelyn Koh',
  'Vivian Tan',
  'Pamela Ng',
  'Debbie Sim',
  'Stephanie Yeo'
];

function buildSeeds(): EmpSeed[] {
  const rand = seededRandom(4220260);
  const seeds: EmpSeed[] = [];
  function push(nat: Nationality, names: string[], count: number) {
    for (let i = 0; i < count && i < names.length; i++) {
      const rawName = names[i];
      if (!rawName) continue;
      // Pick 1-2 stores per employee.
      const storeA = pick(STORE_NAMES, rand);
      const storeB = rand() > 0.7 ? pick(STORE_NAMES, rand) : null;
      const stores = storeB && storeB !== storeA ? [storeA, storeB] : [storeA];
      const hasSalary = rand() < 0.25; // ~12 of 80 rows have salary recorded
      // Annual service count variance (most hair stylists do 500-2500 services /
      // year — over 3y makes 1500-7500).
      const yearly = 300 + Math.floor(rand() * 2400);
      const scConsume = Math.round(yearly * (0.6 + rand() * 0.35));
      // Revenue per manual service average $80-140.
      const avgRev = 8000 + Math.floor(rand() * 6500);
      const revenue = scConsume * avgRev;
      const refunds = rand() < 0.15 ? Math.floor(rand() * 6) + 1 : 0;
      const monthlyBase = hasSalary ? Math.round((1800 + rand() * 2500) * 100) : null;
      const levyCents = nat === 'CHN' || nat === 'MYS' ? 45000 : null;
      seeds.push({
        id: `E${String(seeds.length + 1).padStart(3, '0')}`,
        name: rawName,
        nationality: nat,
        stores,
        serviceCountConsume: scConsume,
        serviceRevenueCents: revenue,
        monthlyBaseCents: monthlyBase,
        levyCentsMonthly: levyCents,
        refundTouches: refunds
      });
    }
  }
  push('CHN', NAMES_CN, 30);
  push('MYS', NAMES_MY, 12);
  push('other', NAMES_IN, 8);
  push('SGP', NAMES_SG, 10);
  return seeds;
}

/** BUSINESS-RULES.md cost formula. Input cents, output cents. */
function monthlyTotalCost(seed: EmpSeed): number {
  const base = seed.monthlyBaseCents ?? 200000; // assume $2000 if missing
  const rent = 200000; // $2000 store cost share
  const levy = seed.levyCentsMonthly ?? 0;
  let nationalityOverhead = 0;
  if (seed.nationality === 'CHN') {
    nationalityOverhead = levy + 692 * 8 * 100; // + 692×8 extra
  } else if (seed.nationality === 'MYS') {
    nationalityOverhead = levy + 692 * 2 * 100; // + 692×2 extra
  } else if (seed.nationality === 'SGP') {
    nationalityOverhead = -692 * 100 + Math.round(base * 0.17); // CPF 17%
  } else {
    nationalityOverhead = 0;
  }
  return base + rent + nationalityOverhead;
}

function buildRows(): EmployeePnlRow[] {
  const seeds = buildSeeds();
  return seeds
    .map<EmployeePnlRow>((seed) => {
      const monthly = monthlyTotalCost(seed);
      const est3y = monthly * 36;
      const profit3y = seed.serviceRevenueCents - est3y;
      return {
        id: seed.id,
        name: seed.name,
        nationality: seed.nationality,
        stores: seed.stores,
        serviceCountConsume: seed.serviceCountConsume,
        serviceRevenueCents: seed.serviceRevenueCents,
        monthlyBaseCents: seed.monthlyBaseCents,
        monthlyTotalCostCents: monthly,
        estTotalCost3yCents: est3y,
        profit3yCents: profit3y,
        refundTouches: seed.refundTouches,
        hasSalary: seed.monthlyBaseCents !== null
      };
    })
    .sort((a, b) => b.profit3yCents - a.profit3yCents);
}

export const EMPLOYEE_PNL: EmployeePnlRow[] = buildRows();

// ── RFM ──────────────────────────────────────────────────────────────────
const RFM_BUCKETS: RfmBucket[] = [
  'Champion',
  'Loyal',
  'Regular',
  'New',
  'AtRisk',
  'Lost',
  'Dead',
  'Others'
];
// Rough proportions approximating 35,172 Dan Hana members.
const RFM_COUNTS: Record<RfmBucket, number> = {
  Champion: 1240,
  Loyal: 3680,
  Regular: 8120,
  New: 4210,
  AtRisk: 6050,
  Lost: 4670,
  Dead: 5850,
  Others: 1352
};
const RFM_AVG_BALANCE: Record<RfmBucket, number> = {
  Champion: 180000,
  Loyal: 90000,
  Regular: 35000,
  New: 20000,
  AtRisk: 15000,
  Lost: 8000,
  Dead: 2500,
  Others: 4000
};
const RFM_AVG_CONSUME: Record<RfmBucket, number> = {
  Champion: 42,
  Loyal: 26,
  Regular: 14,
  New: 2,
  AtRisk: 12,
  Lost: 8,
  Dead: 3,
  Others: 1
};
export const RFM_SEGMENTS: RfmSegment[] = RFM_BUCKETS.map((b) => ({
  bucket: b,
  count: RFM_COUNTS[b],
  avgBalanceCents: RFM_AVG_BALANCE[b],
  avgConsumeCount: RFM_AVG_CONSUME[b]
}));

// ── Store P&L (16 stores) ───────────────────────────────────────────────
function buildStorePnl(): StorePnlRow[] {
  const rand = seededRandom(168420);
  const rows: StorePnlRow[] = [];
  const stores = [
    { id: 'S01', name: '牛车水店', tier: 'A' },
    { id: 'S02', name: '乌节路店', tier: 'A' },
    { id: 'S03', name: '裕廊东店', tier: 'B' },
    { id: 'S04', name: '淡滨尼店', tier: 'A' },
    { id: 'S05', name: '兀兰店', tier: 'B' },
    { id: 'S06', name: '义顺店', tier: 'B' },
    { id: 'S07', name: '勿洛店', tier: 'A' },
    { id: 'S08', name: '宏茂桥店', tier: 'A' },
    { id: 'S09', name: '后港店', tier: 'B' },
    { id: 'S10', name: '武吉班让店', tier: 'C' },
    { id: 'S11', name: '三巴旺店', tier: 'C' },
    { id: 'S12', name: '加东店', tier: 'B' },
    { id: 'S13', name: '红山店', tier: 'C' }, // inactive
    { id: 'S14', name: '芽笼店', tier: 'B' },
    { id: 'S15', name: '小印度店', tier: 'C' },
    { id: 'S16', name: '金文泰店', tier: 'A' }
  ];
  for (const s of stores) {
    const scale = s.tier === 'A' ? 1.3 : s.tier === 'B' ? 0.9 : 0.5;
    const gross = Math.round((800 + rand() * 400) * 1000 * 100 * scale); // $800k-$1.2M × scale
    const consume = Math.round(gross * (0.42 + rand() * 0.08));
    const topup = Math.round(gross * (0.28 + rand() * 0.08));
    const pkg = Math.round(gross * (0.18 + rand() * 0.06));
    const refunds = Math.round(gross * (0.02 + rand() * 0.04));
    const empCost = Math.round(gross * (0.35 + rand() * 0.1));
    const net = gross - refunds - empCost;
    const activeDays =
      s.tier === 'C' && s.id === 'S13' ? 280 : 700 + Math.floor(rand() * 180);
    rows.push({
      id: s.id,
      name: s.name,
      grossRevenueCents: gross,
      consumeRevenueCents: consume,
      topupRevenueCents: topup,
      packageSaleCents: pkg,
      refundsCents: refunds,
      employeeCostCents: empCost,
      netProfitCents: net,
      activeDays
    });
  }
  return rows;
}

export const STORE_PNL: StorePnlRow[] = buildStorePnl();
