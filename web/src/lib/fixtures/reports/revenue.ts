/**
 * Revenue report fixtures — synthetic data approximating Dan Hana Group
 * 11-store operation. All amounts in cents.
 */

import { seededRandom } from '@/lib/fixtures/format';

// ── Types ──────────────────────────────────────────────────────────────────

export type Granularity = 'day' | 'week' | 'month';

export interface RevenuePoint {
  /** YYYY-MM-DD (first day of the period for week/month) */
  date: string;
  grossCents: number;
  consumeCents: number;
  topupCents: number;
  packageCents: number;
  refundCents: number;
  netCents: number;
  txCount: number;
}

export interface RevenueByStore {
  storeId: string;
  storeName: string;
  grossCents: number;
  consumeCents: number;
  topupCents: number;
  refundCents: number;
  txCount: number;
}

export interface RevenueByService {
  serviceCode: string;
  serviceName: string;
  revenueCents: number;
  txCount: number;
  avgTicketCents: number;
}

export interface RevenueByStaff {
  staffId: string;
  staffName: string;
  storeName: string;
  revenueCents: number;
  txCount: number;
  avgTicketCents: number;
  commissionCents: number;
}

export interface PaymentMethodSplit {
  method: string;
  amountCents: number;
  txCount: number;
  sharePct: number;
}

export interface TopupSummary {
  /** YYYY-MM (month) */
  month: string;
  newTopupCents: number;
  redemptionCents: number;
  expiredCents: number;
  netBalanceCents: number;
  /** Running total outstanding (contract liability) */
  outstandingCents: number;
}

// ── Revenue time-series (daily, past 90 days) ────────────────────────────

function buildDailyRevenue(): RevenuePoint[] {
  const rand = seededRandom(7771001);
  const points: RevenuePoint[] = [];
  const today = new Date('2026-04-23');
  for (let i = 89; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    // Day-of-week variance: weekends +20%
    const dow = d.getDay(); // 0=Sun, 6=Sat
    const dowScale = dow === 0 || dow === 6 ? 1.2 : 1.0;
    const base = Math.round((280_000 + rand() * 200_000) * dowScale);
    const consume = Math.round(base * (0.45 + rand() * 0.10));
    const topup = Math.round(base * (0.30 + rand() * 0.08));
    const pkg = Math.round(base * (0.12 + rand() * 0.05));
    const refund = Math.round(base * (0.02 + rand() * 0.03));
    const gross = consume + topup + pkg;
    const net = gross - refund;
    const txCount = 80 + Math.floor(rand() * 60);
    points.push({ date: iso, grossCents: gross, consumeCents: consume, topupCents: topup, packageCents: pkg, refundCents: refund, netCents: net, txCount });
  }
  return points;
}

export const DAILY_REVENUE: RevenuePoint[] = buildDailyRevenue();

/** Aggregate daily points into weekly (keyed by Monday) */
export function aggregateToWeekly(daily: RevenuePoint[]): RevenuePoint[] {
  const map = new Map<string, RevenuePoint>();
  for (const d of daily) {
    const dt = new Date(d.date);
    // ISO Monday
    const day = dt.getDay();
    const diff = (day + 6) % 7;
    const mon = new Date(dt);
    mon.setDate(mon.getDate() - diff);
    const key = mon.toISOString().slice(0, 10);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...d, date: key });
    } else {
      map.set(key, {
        date: key,
        grossCents: existing.grossCents + d.grossCents,
        consumeCents: existing.consumeCents + d.consumeCents,
        topupCents: existing.topupCents + d.topupCents,
        packageCents: existing.packageCents + d.packageCents,
        refundCents: existing.refundCents + d.refundCents,
        netCents: existing.netCents + d.netCents,
        txCount: existing.txCount + d.txCount
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/** Aggregate daily points into monthly */
export function aggregateToMonthly(daily: RevenuePoint[]): RevenuePoint[] {
  const map = new Map<string, RevenuePoint>();
  for (const d of daily) {
    const key = d.date.slice(0, 7) + '-01';
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...d, date: key });
    } else {
      map.set(key, {
        date: key,
        grossCents: existing.grossCents + d.grossCents,
        consumeCents: existing.consumeCents + d.consumeCents,
        topupCents: existing.topupCents + d.topupCents,
        packageCents: existing.packageCents + d.packageCents,
        refundCents: existing.refundCents + d.refundCents,
        netCents: existing.netCents + d.netCents,
        txCount: existing.txCount + d.txCount
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export const WEEKLY_REVENUE: RevenuePoint[] = aggregateToWeekly(DAILY_REVENUE);
export const MONTHLY_REVENUE: RevenuePoint[] = aggregateToMonthly(DAILY_REVENUE);

// ── Revenue by store ──────────────────────────────────────────────────────

const STORE_LIST = [
  { id: 'S01', name: '牛车水店' },
  { id: 'S02', name: '乌节路店' },
  { id: 'S03', name: '裕廊东店' },
  { id: 'S04', name: '淡滨尼店' },
  { id: 'S05', name: '兀兰店' },
  { id: 'S06', name: '义顺店' },
  { id: 'S07', name: '勿洛店' },
  { id: 'S08', name: '宏茂桥店' },
  { id: 'S09', name: '后港店' },
  { id: 'S10', name: '武吉班让店' },
  { id: 'S11', name: '三巴旺店' }
];

function buildRevenueByStore(): RevenueByStore[] {
  const rand = seededRandom(9002001);
  return STORE_LIST.map((s) => {
    const gross = Math.round((500_000 + rand() * 800_000) * 100);
    const consume = Math.round(gross * (0.42 + rand() * 0.10));
    const topup = Math.round(gross * (0.28 + rand() * 0.08));
    const refund = Math.round(gross * (0.02 + rand() * 0.03));
    const txCount = 1200 + Math.floor(rand() * 2000);
    return { storeId: s.id, storeName: s.name, grossCents: gross, consumeCents: consume, topupCents: topup, refundCents: refund, txCount };
  }).sort((a, b) => b.grossCents - a.grossCents);
}

export const REVENUE_BY_STORE: RevenueByStore[] = buildRevenueByStore();

// ── Revenue by service ────────────────────────────────────────────────────

const SERVICE_LIST = [
  { code: 'SVC001', name: '剪发' },
  { code: 'SVC002', name: '染发' },
  { code: 'SVC003', name: '烫发' },
  { code: 'SVC004', name: '护发' },
  { code: 'SVC005', name: '洗发' },
  { code: 'SVC006', name: '美甲' },
  { code: 'SVC007', name: '美容' },
  { code: 'SVC008', name: '睫毛' },
  { code: 'SVC009', name: '头皮护理' },
  { code: 'SVC010', name: '造型' }
];

function buildRevenueByService(): RevenueByService[] {
  const rand = seededRandom(5551001);
  return SERVICE_LIST.map((s) => {
    const txCount = 500 + Math.floor(rand() * 3000);
    const avgTicket = 2000 + Math.floor(rand() * 12000); // $20–$140
    const revenue = txCount * avgTicket;
    return { serviceCode: s.code, serviceName: s.name, revenueCents: revenue, txCount, avgTicketCents: avgTicket };
  }).sort((a, b) => b.revenueCents - a.revenueCents);
}

export const REVENUE_BY_SERVICE: RevenueByService[] = buildRevenueByService();

// ── Revenue by staff (top 20) ─────────────────────────────────────────────

const STAFF_NAMES = [
  '陈美玲', '王丽娜', '张婷婷', '李小芳', '刘敏',
  '周雪梅', '林佳宜', '黄晓红', '吴桂芳', '何静',
  'Siti Aminah', 'Nurul Huda', 'Priya Nair', 'Kavitha Rao',
  'Jessie Lim', 'Tan Hui Min', 'Michelle Ong', 'Angela Goh',
  '孙丽华', '沈丽丽'
];

function buildRevenueByStaff(): RevenueByStaff[] {
  const rand = seededRandom(3331001);
  return STAFF_NAMES.map((name, i) => {
    const storeIdx = Math.floor(rand() * STORE_LIST.length);
    const store = STORE_LIST[storeIdx] ?? STORE_LIST[0]!;
    const txCount = 200 + Math.floor(rand() * 800);
    const avgTicket = 3500 + Math.floor(rand() * 8000);
    const revenue = txCount * avgTicket;
    const commission = Math.round(revenue * (0.12 + rand() * 0.08));
    return {
      staffId: `E${String(i + 1).padStart(3, '0')}`,
      staffName: name,
      storeName: store.name,
      revenueCents: revenue,
      txCount,
      avgTicketCents: avgTicket,
      commissionCents: commission
    };
  }).sort((a, b) => b.revenueCents - a.revenueCents);
}

export const REVENUE_BY_STAFF: RevenueByStaff[] = buildRevenueByStaff();

// ── Payment methods ───────────────────────────────────────────────────────

function buildPaymentMethods(): PaymentMethodSplit[] {
  const raw = [
    { method: '卡金', amountCents: 42_000_000, txCount: 8500 },
    { method: 'PayNow', amountCents: 18_000_000, txCount: 4200 },
    { method: '现金', amountCents: 12_000_000, txCount: 3100 },
    { method: 'NETS', amountCents: 8_500_000, txCount: 2000 },
    { method: 'Visa', amountCents: 6_200_000, txCount: 1400 },
    { method: 'GrabPay', amountCents: 4_800_000, txCount: 980 },
    { method: 'Mastercard', amountCents: 3_100_000, txCount: 720 },
    { method: 'Alipay', amountCents: 2_400_000, txCount: 620 },
    { method: 'WeChatPay', amountCents: 1_800_000, txCount: 480 },
    { method: '赠送卡金', amountCents: 900_000, txCount: 320 }
  ];
  const total = raw.reduce((s, r) => s + r.amountCents, 0);
  return raw.map((r) => ({
    ...r,
    sharePct: Math.round((r.amountCents / total) * 1000) / 10
  }));
}

export const PAYMENT_METHODS: PaymentMethodSplit[] = buildPaymentMethods();

// ── Top-up summary (past 12 months) ──────────────────────────────────────

function buildTopupSummary(): TopupSummary[] {
  const rand = seededRandom(6661001);
  const rows: TopupSummary[] = [];
  let outstanding = 180_000_000; // $1.8M starting balance (contract liability)
  // Past 12 months
  for (let m = 11; m >= 0; m--) {
    const d = new Date('2026-04-01');
    d.setMonth(d.getMonth() - m);
    const month = d.toISOString().slice(0, 7);
    const newTopup = Math.round((8_000_000 + rand() * 6_000_000));
    const redemption = Math.round((6_000_000 + rand() * 4_000_000));
    const expired = Math.round(rand() * 500_000);
    const net = newTopup - redemption - expired;
    outstanding += net;
    rows.push({ month, newTopupCents: newTopup, redemptionCents: redemption, expiredCents: expired, netBalanceCents: net, outstandingCents: outstanding });
  }
  return rows;
}

export const TOPUP_SUMMARY: TopupSummary[] = buildTopupSummary();

// ── Overview KPIs ─────────────────────────────────────────────────────────

export interface RevenueOverviewKpi {
  totalGrossCents: number;
  totalNetCents: number;
  totalRefundCents: number;
  totalTxCount: number;
  avgTicketCents: number;
  mom: number; // month-over-month % change (current vs prior month)
}

export function buildRevenueOverviewKpi(): RevenueOverviewKpi {
  const monthly = MONTHLY_REVENUE;
  const cur = monthly[monthly.length - 1];
  const prior = monthly[monthly.length - 2];
  const totalGross = DAILY_REVENUE.reduce((s, d) => s + d.grossCents, 0);
  const totalNet = DAILY_REVENUE.reduce((s, d) => s + d.netCents, 0);
  const totalRefund = DAILY_REVENUE.reduce((s, d) => s + d.refundCents, 0);
  const totalTx = DAILY_REVENUE.reduce((s, d) => s + d.txCount, 0);
  const avgTicket = totalTx > 0 ? Math.round(totalGross / totalTx) : 0;
  const mom =
    cur && prior && prior.grossCents > 0
      ? Math.round(((cur.grossCents - prior.grossCents) / prior.grossCents) * 1000) / 10
      : 0;
  return { totalGrossCents: totalGross, totalNetCents: totalNet, totalRefundCents: totalRefund, totalTxCount: totalTx, avgTicketCents: avgTicket, mom };
}
