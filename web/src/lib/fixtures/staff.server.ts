/**
 * SERVER-ONLY staff data. Holds the full-PII employee fixtures (including raw
 * NRIC/FIN) and anything that materializes them. The `server-only` import makes
 * the build FAIL if any Client Component imports this module — that compile-time
 * guard is the real boundary; tree-shaking is not. Client Components must import
 * types + pure helpers from `./staff` and receive redacted data as props
 * (see lib/auth/pii · toClientEmployee).
 *
 * Mirrors MRRJ-REFERENCE.md §2.2. See `./staff` for field docs.
 */
import 'server-only';

import { STORE_FIXTURES } from './stores';
import { EMPLOYEE_REGISTRY } from './employees';
import { mockAttendance } from './staff';
import type {
  AttendancePunch,
  Employee,
  EmployeeRole,
  EmployeeStatus,
  Nationality
} from './staff';

// ─── Fixture generator ───────────────────────────────────────────────────────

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
  // Identity (id/name/nationality) from the canonical registry — staff E001..E050
  // are the first 50 registry entries, so the same code is the same person in
  // orders/reports/staff (no more cross-fixture collision / mismatched links).
  const identity = EMPLOYEE_REGISTRY[i]!;
  const nationality = identity.nationality;
  const name = identity.name;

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
    employeeCode: identity.id,
    name,
    mobile: mockMobile(i),
    nric: mockNric(nationality, i),
    primaryStoreId: primary.id,
    storeIds: [primary.id],
    nationality,
    status,
    role,
    hiredAt: `202${(i % 5) + 1}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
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

export function mockAllFlagged(limit = 60): AttendancePunch[] {
  return STAFF_FIXTURES.flatMap((e) => mockAttendance(e, 30)).slice(0, limit);
}
