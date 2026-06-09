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
 * CLIENT-SAFE module: types + pure helpers only. The full-PII fixtures
 * (STAFF_FIXTURES, getEmployeeById, the NRIC generator) live in `./staff.server`
 * behind a `server-only` guard so a full NRIC can never be bundled into the
 * browser. Both server and client may import THIS file.
 */

export type Nationality = 'SGP' | 'MYS' | 'CHN' | 'other';
export type EmployeeStatus = 'active' | 'resigned';
export type EmployeeRole = 'barber' | 'stylist' | 'assistant' | 'manager' | 'admin';

export interface Employee {
  id: string;
  employeeCode: string; // E001 etc
  name: string;
  mobile: string;
  /**
   * Full NRIC / FIN — SERVER-ONLY. Never serialize this into a Client Component:
   * the RSC payload is delivered to the browser, so masking in JSX does NOT
   * protect it. Use toClientEmployee() (lib/auth/pii) to produce a ClientEmployee
   * with only `nricLast4` before crossing the client boundary. The full value is
   * finance-only and will be served through the real backend (C-B1 /me + at-rest
   * encryption); see MASTER-PLAN §6 staff(nric_encrypted, fin_encrypted).
   */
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

/**
 * Client-safe Employee DTO. The full `nric` is stripped at the server boundary
 * (toClientEmployee) and replaced by `nricLast4`. Client Components must accept
 * this type — NOT `Employee` — so a full NRIC can never reach the browser.
 */
export type ClientEmployee = Omit<Employee, 'nric'> & { nricLast4: string };

/**
 * Minimal field set the salary/cost helpers read. Both `Employee` and
 * `ClientEmployee` satisfy it, so cost math works on either side of the boundary.
 */
type StaffCostFields = Pick<
  Employee,
  'monthlyBaseCents' | 'nationality' | 'levyCentsMonthly' | 'serviceRevenueCents'
>;

/**
 * Minimal identity the schedule/attendance/device mock generators read. Both
 * `Employee` and `ClientEmployee` satisfy it, so they run on either side of the
 * client boundary.
 */
type StaffRef = Pick<Employee, 'id' | 'primaryStoreId'>;

export function hasSalary(e: StaffCostFields): boolean {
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
export function monthlyTotalCostCents(e: StaffCostFields): number | null {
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

export function estTotalCost3yCents(e: StaffCostFields): number | null {
  const m = monthlyTotalCostCents(e);
  return m === null ? null : m * 36;
}

/**
 * ⭐ profit3y per MRRJ-REFERENCE §2.2 — **NOT plus createAmount** so settler
 * commission doesn't double-count against service attribution.
 */
export function profit3yCents(e: StaffCostFields): number | null {
  const cost = estTotalCost3yCents(e);
  if (cost === null) return null;
  return e.serviceRevenueCents - cost;
}

// NOTE: the fixture generator, STAFF_FIXTURES and getEmployeeById moved to
// `./staff.server` (server-only) so the full-PII roster (raw NRIC) is never
// bundled into the client. Import those from '@/lib/fixtures/staff.server' in
// Server Components only.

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

export function mockScheduleFor(emp: StaffRef): ScheduleEntry[] {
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
  // Anchor at UTC midnight so toISOString() yields the intended calendar date.
  // The previous +08:00 form became 2026-04-21T16:00Z, so slice(0,10) returned
  // the day BEFORE — the board's "today" (2026-04-22) then matched zero rows.
  const ref = new Date('2026-04-22T00:00:00Z');
  ref.setUTCDate(ref.getUTCDate() - daysAgo);
  return ref.toISOString().slice(0, 10);
}

export function mockAttendance(emp: StaffRef, days = 30): AttendancePunch[] {
  const out: AttendancePunch[] = [];
  for (let d = 0; d < days; d++) {
    // Use rest day from schedule
    const dow = (new Date(seedDate(d)).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6) ?? 0;
    const entry = mockScheduleFor(emp).find((s) => s.dayOfWeek === dow);
    if (!entry || entry.startHour === null) {
      // Rest day → no punch
      continue;
    }
    // Randomised-but-deterministic flags by hash + day. Seed from the FULL id:
    // charCodeAt(4) was '0' for every emp_0xx, so all 50 employees shared
    // byte-for-byte identical punches/late-flags/signals.
    const empSeed = [...emp.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const h = empSeed * 13 + d * 7;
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

// mockAllFlagged moved to ./staff.server (it materializes STAFF_FIXTURES).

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

export function mockDevicesFor(emp: StaffRef): DeviceBinding[] {
  // Seed from the FULL id (charCodeAt(4) was constant '0' → identical
  // fingerprint + device label for all 50 employees).
  const h = [...emp.id].reduce((a, c) => a + c.charCodeAt(0), 0) || 97;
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
