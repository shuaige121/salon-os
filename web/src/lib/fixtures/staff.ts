/**
 * Employee fixtures for A4 · Staff + Clock.
 *
 * Mirrors MRRJ-REFERENCE.md §2.2. Extended/computed on top of the raw dashboard
 * fields:
 *   - nationality  SGP / MYS / CHN / other
 *   - monthlyBase  null for 50 of the 359 population (Joe's real data)
 *   - levyCentsMonthly  MOM FWL/WP/SP
 *   - serviceCountConsume  reflects "how many hand-services she did"
 *   - profit3y  serviceRevenue − estTotalCost3y  (NOT + createAmount)
 *
 * 50 rows cover SGP / MYS / CHN / other. 43/50 have salary (~hasSalary=true);
 * remaining 7 have `monthlyBase=null` to force the "无数据" UI branch.
 *
 * Pure data — no runtime deps. Import from server and client components.
 */

import { STORE_FIXTURES } from './stores';

export type Nationality = 'SGP' | 'MYS' | 'CHN' | 'other';
export type EmployeeStatus = 'active' | 'resigned';
export type EmployeeRole = 'barber' | 'stylist' | 'assistant' | 'manager' | 'admin';

export interface Employee {
  id: string;
  employeeCode: string; // E001 etc
  name: string;
  mobile: string;
  /** NRIC / FIN — only surface to finance role. Masked everywhere else. */
  nric: string;
  /** Primary store (sidebar-scoped). */
  primaryStoreId: string;
  /** All stores where she can work (ATTENDANCE-DESIGN 11 note). */
  storeIds: string[];
  nationality: Nationality;
  status: EmployeeStatus;
  role: EmployeeRole;
  hiredAt: string; // ISO date
  /** Monthly base salary in cents. null means "no salary data" (43/50 hasSalary). */
  monthlyBaseCents: number | null;
  /** MOM levy (FWL/WP/SP) in cents/month. */
  levyCentsMonthly: number | null;
  /** Number of consume-type service orders (excludes topup/package sale). */
  serviceCountConsume: number;
  /** All-type service orders. */
  serviceOrders: number;
  /** Service revenue, post-refund (cents). */
  serviceRevenueCents: number;
  /** Create (settler) orders & amount — display-only, does NOT enter profit3y. */
  createOrders: number;
  createAmountCents: number;
  /** Touches of refunds — predictor for audit alert. */
  refundTouches: number;
  /** commissionConfig id — staff page shows the scheme rate (6% member / 10% walk-in). */
  commissionConfigId: string;
}

export function hasSalary(e: Employee): boolean {
  return e.monthlyBaseCents !== null;
}

/**
 * Monthly total cost (per BUSINESS-RULES §3-year cost formula):
 *   base + $2000 店租 + nationality_overhead
 *
 * Nationality overhead (cents/month):
 *   SGP   CPF 17% employer (on base) + SDL 0.25% (capped) → approx 0.175 × base
 *   MYS   levy
 *   CHN   levy
 *   other levy if provided
 *
 * Anything returning NaN / null means "无数据".
 */
export function monthlyTotalCostCents(e: Employee): number | null {
  if (e.monthlyBaseCents === null) return null;
  const rent = 200_000; // $2000 in cents — flat overhead per employee seat
  let overhead = 0;
  if (e.nationality === 'SGP') {
    // CPF employer 17% + SDL 0.25%
    overhead = Math.round(e.monthlyBaseCents * 0.1725);
  } else if (e.levyCentsMonthly !== null) {
    overhead = e.levyCentsMonthly;
  }
  return e.monthlyBaseCents + rent + overhead;
}

export function estTotalCost3yCents(e: Employee): number | null {
  const m = monthlyTotalCostCents(e);
  return m === null ? null : m * 36;
}

/**
 * ⭐ profit3y per MRRJ-REFERENCE §2.2 — **NOT plus createAmount** so settler
 * commission doesn't double-count against service attribution.
 */
export function profit3yCents(e: Employee): number | null {
  const cost = estTotalCost3yCents(e);
  if (cost === null) return null;
  return e.serviceRevenueCents - cost;
}

// ─── Fixture generator ───────────────────────────────────────────────────────

const FIRST_NAMES_ZH = [
  '秀', '婷', '慧', '芳', '丽', '娟', '敏', '静', '莉', '红', '艳', '玲', '梅',
  '兰', '琳', '霞', '萍', '洁', '燕', '雪', '雯'
];
const LAST_NAMES_ZH = ['陈', '林', '黄', '张', '李', '王', '刘', '杨', '吴', '周', '邓', '许'];
const FIRST_NAMES_MY = ['Siti', 'Norlia', 'Fatimah', 'Aishah', 'Aina', 'Nurul', 'Zarina', 'Haziq'];
const LAST_NAMES_MY = ['Abdullah', 'Ibrahim', 'Rahman', 'Hassan', 'Ismail', 'Yusof'];
const FIRST_NAMES_EN = ['Jasmine', 'Melissa', 'Grace', 'Valerie', 'Ivy', 'Chloe', 'Natasha', 'Sonia'];
const LAST_NAMES_EN = ['Lim', 'Tan', 'Ng', 'Lee', 'Wong', 'Goh', 'Chua'];

function pick<T>(arr: readonly T[], i: number): T {
  return arr[i % arr.length] as T;
}

function mockNric(nat: Nationality, i: number): string {
  const prefix = nat === 'SGP' ? 'S' : nat === 'MYS' || nat === 'CHN' ? 'G' : 'F';
  const n = String(1000000 + i * 3571).slice(-7);
  const letter = 'ABCDEFGHJKLMNPQRTUVWX'[i % 21];
  return `${prefix}${n}${letter}`;
}

function mockMobile(i: number): string {
  const suffix = String(2000 + i * 11).padStart(4, '0');
  return `+65 9${String(100 + i).slice(0, 3)} ${suffix}`;
}

function buildRow(i: number): Employee {
  // 40% SGP / 28% MYS / 28% CHN / 4% other — approximates Joe's roster mix.
  const natRoll = i % 25;
  const nationality: Nationality =
    natRoll < 10 ? 'SGP' : natRoll < 17 ? 'MYS' : natRoll < 24 ? 'CHN' : 'other';

  let name: string;
  if (nationality === 'SGP') {
    name = `${pick(LAST_NAMES_EN, i)} ${pick(FIRST_NAMES_EN, i)}`;
  } else if (nationality === 'MYS') {
    name = `${pick(FIRST_NAMES_MY, i)} ${pick(LAST_NAMES_MY, i)}`;
  } else if (nationality === 'CHN') {
    name = `${pick(LAST_NAMES_ZH, i)}${pick(FIRST_NAMES_ZH, i)}${pick(FIRST_NAMES_ZH, i + 3)}`;
  } else {
    name = `${pick(LAST_NAMES_EN, i + 1)} ${pick(FIRST_NAMES_EN, i + 2)}`;
  }

  const primary = STORE_FIXTURES[i % STORE_FIXTURES.length]!;

  // 7/50 no-salary rows at indices 4, 11, 17, 23, 29, 36, 44
  const noSalary = [4, 11, 17, 23, 29, 36, 44].includes(i);
  const baseDollarsBase =
    nationality === 'SGP' ? 3200 : nationality === 'MYS' ? 2400 : nationality === 'CHN' ? 2200 : 2600;
  const baseDollars = baseDollarsBase + (i % 7) * 85; // some spread
  const monthlyBaseCents = noSalary ? null : baseDollars * 100;

  // MOM levy: WP ~$450 (CHN/MYS service staff), SPass ~$600, MYS cooks ~$400
  const levyCentsMonthly =
    nationality === 'SGP'
      ? null
      : nationality === 'MYS'
        ? 40_000 + (i % 3) * 3_000
        : nationality === 'CHN'
          ? 45_000 + (i % 4) * 2_500
          : 35_000;

  // Activity profile — senior stylists are busier
  const tenure = (i % 5) + 1;
  const serviceCountConsume = 180 + i * 17 + tenure * 42;
  const serviceOrders = serviceCountConsume + (i % 4) * 30;
  const serviceRevenueCents = serviceOrders * (5400 + (i % 7) * 600); // $54-$90 per order avg
  const createOrders = Math.floor(serviceOrders * 0.2);
  const createAmountCents = createOrders * 8500;
  const refundTouches = i % 11;

  const role: EmployeeRole = i % 11 === 0 ? 'manager' : i % 7 === 0 ? 'assistant' : 'stylist';

  const status: EmployeeStatus = i === 14 || i === 33 ? 'resigned' : 'active';

  return {
    id: `emp_${String(i + 1).padStart(3, '0')}`,
    employeeCode: `E${String(i + 1).padStart(3, '0')}`,
    name,
    mobile: mockMobile(i),
    nric: mockNric(nationality, i),
    primaryStoreId: primary.id,
    storeIds: [primary.id],
    nationality,
    status,
    role,
    hiredAt: `202${(i % 5) + 1}-0${(i % 9) + 1}-${String((i % 27) + 1).padStart(2, '0')}`,
    monthlyBaseCents,
    levyCentsMonthly,
    serviceCountConsume,
    serviceOrders,
    serviceRevenueCents,
    createOrders,
    createAmountCents,
    refundTouches,
    commissionConfigId: role === 'manager' ? 'cc_manager_std' : 'cc_stylist_std'
  };
}

export const STAFF_FIXTURES: Employee[] = Array.from({ length: 50 }, (_, i) => buildRow(i));

export function getEmployeeById(id: string): Employee | undefined {
  return STAFF_FIXTURES.find((e) => e.id === id || e.employeeCode === id);
}

// ─── Commission config fixture ───────────────────────────────────────────────

export interface CommissionConfig {
  id: string;
  name: string;
  roleHint: EmployeeRole;
  /** Rate applied to member consume / topup / package sale. */
  memberRate: number; // 0.06 = 6%
  /** Rate applied to walk-in consume. */
  walkInRate: number; // 0.10 = 10%
  /** Optional tier ladder (monthly serviceRevenue cents → bonus rate uplift). */
  tiers: Array<{ thresholdCents: number; bonusRate: number }>;
}

export const COMMISSION_CONFIGS: CommissionConfig[] = [
  {
    id: 'cc_stylist_std',
    name: '造型师标准方案',
    roleHint: 'stylist',
    memberRate: 0.06,
    walkInRate: 0.1,
    tiers: [
      { thresholdCents: 800_000, bonusRate: 0.01 },
      { thresholdCents: 1_500_000, bonusRate: 0.02 }
    ]
  },
  {
    id: 'cc_manager_std',
    name: '店长综合方案',
    roleHint: 'manager',
    memberRate: 0.06,
    walkInRate: 0.1,
    tiers: [
      { thresholdCents: 2_500_000, bonusRate: 0.015 },
      { thresholdCents: 4_000_000, bonusRate: 0.025 }
    ]
  }
];

export function getCommissionConfig(id: string): CommissionConfig | undefined {
  return COMMISSION_CONFIGS.find((c) => c.id === id);
}

// ─── Schedule fixture (weekly · mon-sun) ────────────────────────────────────

export interface ScheduleEntry {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=Sun, 6=Sat (ISO-ish; we display mon..sun)
  startHour: number | null; // null = off
  endHour: number | null;
}

export function mockScheduleFor(emp: Employee): ScheduleEntry[] {
  // Deterministic based on id so the UI looks stable across refreshes.
  const hash = emp.id
    .split('')
    .reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const offDay = hash % 7; // 0..6 (one day off)
  return [1, 2, 3, 4, 5, 6, 0].map((dow) => {
    if (dow === offDay)
      return { dayOfWeek: dow as 0 | 1 | 2 | 3 | 4 | 5 | 6, startHour: null, endHour: null };
    const start = (hash % 3) + 9; // 9..11am
    const end = start + 9; // 9h shift
    return {
      dayOfWeek: dow as 0 | 1 | 2 | 3 | 4 | 5 | 6,
      startHour: start,
      endHour: end
    };
  });
}

// ─── Attendance fixture (recent 30 days) ────────────────────────────────────

export interface AttendancePunch {
  id: string;
  employeeId: string;
  storeId: string;
  date: string; // YYYY-MM-DD
  clockIn: string | null; // HH:MM
  clockOut: string | null;
  confidence: number; // 0-100
  flagged: boolean;
  missing: Array<'ip' | 'gps'>;
  signals: {
    ip: boolean;
    gps: boolean;
    deviceFp: boolean;
    cookie: boolean;
    ua: boolean;
  };
}

function seedDate(daysAgo: number): string {
  // Today is 2026-04-22 (per user context). We use a fixed reference date so
  // static SSR snapshots stay deterministic; real app reads `new Date()`.
  const ref = new Date('2026-04-22T00:00:00+08:00');
  ref.setUTCDate(ref.getUTCDate() - daysAgo);
  return ref.toISOString().slice(0, 10);
}

export function mockAttendance(emp: Employee, days = 30): AttendancePunch[] {
  const out: AttendancePunch[] = [];
  for (let d = 0; d < days; d++) {
    // Use rest day from schedule
    const dow = (new Date(seedDate(d)).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6) ?? 0;
    const entry = mockScheduleFor(emp).find((s) => s.dayOfWeek === dow);
    if (!entry || entry.startHour === null) {
      // Rest day → no punch
      continue;
    }
    // Randomised-but-deterministic flags by hash + day
    const h = emp.id.charCodeAt(4) * 13 + d * 7;
    const late = h % 23 === 0;
    const clockInH = entry.startHour;
    const clockInM = late ? 22 : (h % 9) + 1;
    const clockInRaw = `${String(clockInH).padStart(2, '0')}:${String(clockInM).padStart(2, '0')}`;
    const clockOutH = entry.endHour!;
    const clockOutM = (h % 11) + 30;
    const clockOutRaw = `${String(clockOutH).padStart(2, '0')}:${String(clockOutM).padStart(2, '0')}`;

    // 15% flagged rate overall
    const flagRoll = h % 20;
    const ipOk = flagRoll >= 3;
    const gpsOk = flagRoll !== 7;
    const flagged = !(ipOk && gpsOk);
    const missing: Array<'ip' | 'gps'> = [];
    if (!ipOk) missing.push('ip');
    if (!gpsOk) missing.push('gps');

    const confidence = flagged ? 40 + (h % 30) : 85 + (h % 13);

    out.push({
      id: `att_${emp.id}_${d}`,
      employeeId: emp.id,
      storeId: emp.primaryStoreId,
      date: seedDate(d),
      clockIn: clockInRaw,
      clockOut: clockOutRaw,
      confidence,
      flagged,
      missing,
      signals: {
        ip: ipOk,
        gps: gpsOk,
        deviceFp: h % 13 !== 0,
        cookie: h % 17 !== 0,
        ua: true
      }
    });
  }
  return out;
}

export function mockAllFlagged(limit = 60): AttendancePunch[] {
  return STAFF_FIXTURES.flatMap((e) => mockAttendance(e, 30)).slice(0, limit);
}

// ─── Device bindings ────────────────────────────────────────────────────────

export interface DeviceBinding {
  id: string;
  employeeId: string;
  deviceFpShort: string; // first 8 hex chars
  boundAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  deviceLabel: string; // "iPhone 13 · Safari"
}

export function mockDevicesFor(emp: Employee): DeviceBinding[] {
  const h = emp.id.charCodeAt(4) || 97;
  const fp1 = `${(h * 0xabcdef1).toString(16).slice(0, 8)}`;
  return [
    {
      id: `dvc_${emp.id}_01`,
      employeeId: emp.id,
      deviceFpShort: fp1,
      boundAt: '2026-02-14T10:21:00+08:00',
      lastSeenAt: '2026-04-21T09:12:00+08:00',
      revokedAt: null,
      deviceLabel: h % 2 === 0 ? 'iPhone · Safari 17' : 'Samsung · Chrome 132'
    }
  ];
}
