/**
 * Staff report fixtures — commission, attendance, payroll, performance.
 * All amounts in cents. CPF / FWL rates from docs/BUSINESS-RULES.md.
 */

import { seededRandom } from '@/lib/fixtures/format';

// ── Types ──────────────────────────────────────────────────────────────────

export interface CommissionRow {
  staffId: string;
  staffName: string;
  storeName: string;
  /** Month YYYY-MM */
  month: string;
  serviceRevenueCents: number;
  commissionRatePct: number;
  commissionCents: number;
  vipBonusCents: number;
  totalCommissionCents: number;
  status: 'pending' | 'released' | 'voided';
}

export interface AttendanceRow {
  staffId: string;
  staffName: string;
  storeName: string;
  /** Month YYYY-MM */
  month: string;
  presentDays: number;
  lateDays: number;
  earlyLeaveDays: number;
  absentDays: number;
  lateMinutesTotal: number;
  deductionCents: number; // capped at $60/month = 6000 cents
}

export interface PayrollRow {
  staffId: string;
  staffName: string;
  storeName: string;
  nationality: 'SGP' | 'MYS' | 'CHN' | 'other';
  /** Month YYYY-MM */
  month: string;
  baseCents: number;
  commissionReleasedCents: number;
  vipBonusCents: number;
  performanceBonusCents: number;
  attendanceDeductionCents: number;
  grossCents: number;
  cpfEmployeeCents: number;   // employee CPF contribution (deducted)
  netCents: number;            // take-home
  cpfEmployerCents: number;   // employer CPF (extra cost, not on payslip)
  fwlCents: number;            // FWL if applicable
  totalCostCents: number;
  status: 'draft' | 'approved' | 'paid';
}

export interface PerformanceRow {
  staffId: string;
  staffName: string;
  storeName: string;
  /** Period label e.g. "2026-04" */
  period: string;
  serviceRevenueCents: number;
  txCount: number;
  avgTicketCents: number;
  commissionCents: number;
  attendancePct: number; // 0–100
  rank: number;
  delta: number; // rank change vs prior period (positive = improved)
}

// ── Constants ──────────────────────────────────────────────────────────────

const STORE_LIST = [
  '牛车水店', '乌节路店', '裕廊东店', '淡滨尼店', '兀兰店',
  '义顺店', '勿洛店', '宏茂桥店', '后港店', '武吉班让店', '三巴旺店'
];

const STAFF_SEEDS = [
  { id: 'E001', name: '陈美玲', nat: 'CHN' as const },
  { id: 'E002', name: '王丽娜', nat: 'CHN' as const },
  { id: 'E003', name: '张婷婷', nat: 'CHN' as const },
  { id: 'E004', name: 'Siti Aminah', nat: 'MYS' as const },
  { id: 'E005', name: 'Nurul Huda', nat: 'MYS' as const },
  { id: 'E006', name: 'Jessie Lim', nat: 'SGP' as const },
  { id: 'E007', name: 'Tan Hui Min', nat: 'SGP' as const },
  { id: 'E008', name: '李小芳', nat: 'CHN' as const },
  { id: 'E009', name: '刘敏', nat: 'CHN' as const },
  { id: 'E010', name: 'Priya Nair', nat: 'other' as const },
  { id: 'E011', name: 'Kavitha Rao', nat: 'other' as const },
  { id: 'E012', name: 'Angela Goh', nat: 'SGP' as const }
];

/** CPF employee rate (2026): 20% for SGP/PR under 55. Others: 0. */
function cpfEmployeeRate(nat: string): number {
  return nat === 'SGP' ? 0.20 : 0;
}

/** CPF employer rate (2026): 17% for SGP/PR. Others: 0. */
function cpfEmployerRate(nat: string): number {
  return nat === 'SGP' ? 0.17 : 0;
}

/** FWL: WP R2 $450/month (most common). CHN/MYS only. */
function fwlMonthly(nat: string): number {
  return nat === 'CHN' || nat === 'MYS' ? 45000 : 0; // $450 = 45000 cents
}

// ── Commission (current month) ────────────────────────────────────────────

function buildCommission(): CommissionRow[] {
  const rand = seededRandom(1112001);
  const month = '2026-04';
  return STAFF_SEEDS.map((s, i) => {
    const storeIdx = i % STORE_LIST.length;
    const storeName = STORE_LIST[storeIdx] ?? STORE_LIST[0]!;
    const serviceRev = Math.round((150_000 + rand() * 400_000));
    const rate = 12 + Math.floor(rand() * 8); // 12%–20%
    const commission = Math.round(serviceRev * rate / 100);
    const vipBonus = rand() > 0.5 ? Math.round(rand() * 20_000) : 0;
    const statusRng = rand();
    const status: CommissionRow['status'] = statusRng > 0.6 ? 'released' : statusRng > 0.1 ? 'pending' : 'voided';
    return {
      staffId: s.id,
      staffName: s.name,
      storeName,
      month,
      serviceRevenueCents: serviceRev,
      commissionRatePct: rate,
      commissionCents: commission,
      vipBonusCents: vipBonus,
      totalCommissionCents: commission + vipBonus,
      status
    };
  }).sort((a, b) => b.totalCommissionCents - a.totalCommissionCents);
}

export const COMMISSION_ROWS: CommissionRow[] = buildCommission();

// ── Attendance (current month) ────────────────────────────────────────────

function buildAttendance(): AttendanceRow[] {
  const rand = seededRandom(2223001);
  const month = '2026-04';
  return STAFF_SEEDS.map((s, i) => {
    const storeIdx = i % STORE_LIST.length;
    const storeName = STORE_LIST[storeIdx] ?? STORE_LIST[0]!;
    const workDays = 22; // Apr 2026 working days approx
    const absentDays = rand() > 0.8 ? Math.floor(rand() * 2) + 1 : 0;
    const presentDays = workDays - absentDays;
    const lateDays = Math.floor(rand() * 4);
    const earlyLeaveDays = Math.floor(rand() * 2);
    const lateMinutes = lateDays * (5 + Math.floor(rand() * 25));
    // $1/min, capped $60/month
    const deduction = Math.min(lateMinutes * 100 + absentDays * 20000, 6000);
    return {
      staffId: s.id,
      staffName: s.name,
      storeName,
      month,
      presentDays,
      lateDays,
      earlyLeaveDays,
      absentDays,
      lateMinutesTotal: lateMinutes,
      deductionCents: deduction
    };
  });
}

export const ATTENDANCE_ROWS: AttendanceRow[] = buildAttendance();

// ── Payroll (current month) ────────────────────────────────────────────────

function buildPayroll(): PayrollRow[] {
  const rand = seededRandom(3334001);
  const month = '2026-04';
  return STAFF_SEEDS.map((s, i) => {
    const storeIdx = i % STORE_LIST.length;
    const storeName = STORE_LIST[storeIdx] ?? STORE_LIST[0]!;
    const baseCents = Math.round((180_000 + rand() * 200_000)); // $1800–$3800
    const commReleased = Math.round((50_000 + rand() * 200_000));
    const vipBonus = rand() > 0.6 ? Math.round(rand() * 15_000) : 0;
    const perfBonus = rand() > 0.7 ? Math.round(rand() * 30_000) : 0;
    const attendDeduction = Math.min(Math.round(rand() * 4000), 6000);
    const grossCents = baseCents + commReleased + vipBonus + perfBonus - attendDeduction;
    const empCpfRate = cpfEmployeeRate(s.nat);
    const empCpf = Math.round(baseCents * empCpfRate);
    const netCents = grossCents - empCpf;
    const erCpf = Math.round(baseCents * cpfEmployerRate(s.nat));
    const fwl = fwlMonthly(s.nat);
    const totalCost = grossCents + erCpf + fwl;
    const statusRng = rand();
    const status: PayrollRow['status'] = statusRng > 0.5 ? 'paid' : statusRng > 0.2 ? 'approved' : 'draft';
    return {
      staffId: s.id,
      staffName: s.name,
      storeName,
      nationality: s.nat,
      month,
      baseCents,
      commissionReleasedCents: commReleased,
      vipBonusCents: vipBonus,
      performanceBonusCents: perfBonus,
      attendanceDeductionCents: attendDeduction,
      grossCents,
      cpfEmployeeCents: empCpf,
      netCents,
      cpfEmployerCents: erCpf,
      fwlCents: fwl,
      totalCostCents: totalCost,
      status
    };
  }).sort((a, b) => b.grossCents - a.grossCents);
}

export const PAYROLL_ROWS: PayrollRow[] = buildPayroll();

// ── Performance leaderboard ────────────────────────────────────────────────

function buildPerformance(): PerformanceRow[] {
  const rand = seededRandom(4445001);
  const period = '2026-04';
  return STAFF_SEEDS.map((s, i) => {
    const storeIdx = i % STORE_LIST.length;
    const storeName = STORE_LIST[storeIdx] ?? STORE_LIST[0]!;
    const txCount = 80 + Math.floor(rand() * 200);
    const avgTicket = 2500 + Math.floor(rand() * 6000);
    const rev = txCount * avgTicket;
    const commission = Math.round(rev * 0.15);
    const attendancePct = 85 + Math.floor(rand() * 15);
    const delta = Math.floor(rand() * 7) - 3; // -3..+3
    return {
      staffId: s.id,
      staffName: s.name,
      storeName,
      period,
      serviceRevenueCents: rev,
      txCount,
      avgTicketCents: avgTicket,
      commissionCents: commission,
      attendancePct,
      rank: 0, // set below
      delta
    };
  })
    .sort((a, b) => b.serviceRevenueCents - a.serviceRevenueCents)
    .map((r, idx) => ({ ...r, rank: idx + 1 }));
}

export const PERFORMANCE_ROWS: PerformanceRow[] = buildPerformance();
