/**
 * Compliance report fixtures — GST F5, CPF submissions, IR8A.
 */

import { seededRandom } from '@/lib/fixtures/format';
import { GST_HISTORY, ENTITY_OPTIONS } from './gst-history';
import { lookupGst, splitGst } from '@/lib/gst';

// ── Types ──────────────────────────────────────────────────────────────────

export interface GstOutputRow {
  entityId: string;
  entityName: string;
  /** YYYY-QN e.g. "2026-Q1" */
  quarter: string;
  grossRevenueCents: number;
  taxableCents: number;
  gstOutputCents: number;
  gstInputCents: number;
  netGstCents: number;
  gstRate: number | null;
  treatment: 'add_on' | 'absorbed' | null;
  isRegistered: boolean;
  status: 'draft' | 'filed' | 'pending';
}

export interface GstF5Line {
  box: string;
  label: string;
  valueCents: number | null;
  pct?: number;
}

export interface CpfSubmission {
  entityId: string;
  entityName: string;
  /** YYYY-MM */
  month: string;
  headcount: number;
  employeeContributionCents: number;
  employerContributionCents: number;
  totalCpfCents: number;
  sdlCents: number;
  fwlCents: number;
  totalPayableCents: number;
  status: 'draft' | 'submitted' | 'paid';
  submittedAt: string | null;
  receiptNo: string | null;
}

export interface Ir8aRow {
  entityId: string;
  entityName: string;
  /** Calendar year */
  year: number;
  headcount: number;
  totalGrossCents: number;
  totalCpfCents: number;
  aisStatus: 'pending' | 'submitted' | 'accepted';
  submittedAt: string | null;
  receiptNo: string | null;
}

// ── GST Output by quarter ────────────────────────────────────────────────

const QUARTERS = ['2025-Q2', '2025-Q3', '2025-Q4', '2026-Q1'];

function quarterToDate(q: string): string {
  // Return last day of quarter as representative business_date
  const [year, qn] = q.split('-');
  const month = qn === 'Q1' ? '03-31' : qn === 'Q2' ? '06-30' : qn === 'Q3' ? '09-30' : '12-31';
  return `${year}-${month}`;
}

function buildGstOutput(): GstOutputRow[] {
  const rand = seededRandom(7771111);
  const rows: GstOutputRow[] = [];
  for (const opt of ENTITY_OPTIONS) {
    for (const quarter of QUARTERS) {
      const businessDate = quarterToDate(quarter);
      const rec = lookupGst(opt.id, businessDate, GST_HISTORY);
      const grossRev = Math.round((300_000_00 + rand() * 200_000_00));
      const taxable = rec?.is_registered ? grossRev : 0;
      let gstOutput = 0;
      if (rec?.is_registered && rec.gst_rate && rec.treatment) {
        const split = splitGst(taxable, rec.gst_rate, rec.treatment);
        gstOutput = split.gst_cents;
      }
      const gstInput = rec?.is_registered ? Math.round(gstOutput * (0.2 + rand() * 0.15)) : 0;
      const statusRng = rand();
      const status: GstOutputRow['status'] = statusRng > 0.6 ? 'filed' : statusRng > 0.3 ? 'pending' : 'draft';
      rows.push({
        entityId: opt.id,
        entityName: opt.name,
        quarter,
        grossRevenueCents: grossRev,
        taxableCents: taxable,
        gstOutputCents: gstOutput,
        gstInputCents: gstInput,
        netGstCents: gstOutput - gstInput,
        gstRate: rec?.gst_rate ?? null,
        treatment: rec?.treatment ?? null,
        isRegistered: rec?.is_registered === 1,
        status
      });
    }
  }
  return rows;
}

export const GST_OUTPUT_ROWS: GstOutputRow[] = buildGstOutput();

// ── GST F5 draft (most recent quarter · registered entities only) ─────────

export function buildF5Lines(rows: GstOutputRow[], quarter: string): GstF5Line[] {
  const qRows = rows.filter((r) => r.quarter === quarter && r.isRegistered);
  const totalGross = qRows.reduce((s, r) => s + r.grossRevenueCents, 0);
  const totalGstOutput = qRows.reduce((s, r) => s + r.gstOutputCents, 0);
  const totalGstInput = qRows.reduce((s, r) => s + r.gstInputCents, 0);
  const netGst = totalGstOutput - totalGstInput;
  return [
    { box: '1', label: '应税供应总额 (Total taxable supplies)', valueCents: totalGross },
    { box: '2', label: '零税率供应 (Zero-rated supplies)', valueCents: 0 },
    { box: '3', label: '免税供应 (Exempt supplies)', valueCents: 0 },
    { box: '4', label: '应税供应合计 (Total value of standard-rated supplies)', valueCents: totalGross },
    { box: '5', label: '应纳税消费税 (Output tax due)', valueCents: totalGstOutput },
    { box: '6', label: '可申请退还消费税 (Input tax claimable)', valueCents: totalGstInput },
    { box: '7', label: '应缴/退 消费税净额 (Net GST payable/(claimable))', valueCents: netGst }
  ];
}

// ── CPF submissions (past 6 months) ─────────────────────────────────────

const REGISTERED_ENTITIES = ENTITY_OPTIONS.filter((e) => ['entA', 'entB', 'entC', 'entD'].includes(e.id));

function buildCpfSubmissions(): CpfSubmission[] {
  const rand = seededRandom(8882001);
  const months = ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04'];
  const rows: CpfSubmission[] = [];
  for (const ent of REGISTERED_ENTITIES) {
    for (const month of months) {
      const headcount = 8 + Math.floor(rand() * 6);
      const empContrib = Math.round(headcount * (40_000 + rand() * 30_000));
      const erContrib = Math.round(empContrib * 0.85);
      const total = empContrib + erContrib;
      const sdl = Math.round(headcount * 200_000 * 0.0025);
      const fwl = Math.round(headcount * 0.3 * 45_000); // ~30% foreign workers
      const totalPayable = total + sdl + fwl;
      const isPast = month < '2026-04';
      const status: CpfSubmission['status'] = isPast ? 'paid' : month === '2026-04' ? 'submitted' : 'draft';
      rows.push({
        entityId: ent.id,
        entityName: ent.name,
        month,
        headcount,
        employeeContributionCents: empContrib,
        employerContributionCents: erContrib,
        totalCpfCents: total,
        sdlCents: sdl,
        fwlCents: fwl,
        totalPayableCents: totalPayable,
        status,
        submittedAt: isPast ? `${month}-14` : null,
        receiptNo: isPast ? `CPF${month.replace('-', '')}${ent.id.toUpperCase().slice(-3)}` : null
      });
    }
  }
  return rows;
}

export const CPF_SUBMISSIONS: CpfSubmission[] = buildCpfSubmissions();

// ── IR8A ──────────────────────────────────────────────────────────────────

function buildIr8a(): Ir8aRow[] {
  const rand = seededRandom(9993001);
  const years = [2024, 2025];
  const rows: Ir8aRow[] = [];
  for (const ent of REGISTERED_ENTITIES) {
    for (const year of years) {
      const headcount = 10 + Math.floor(rand() * 8);
      const totalGross = Math.round(headcount * (250_000_00 + rand() * 100_000_00));
      const totalCpf = Math.round(totalGross * 0.37);
      const isPast = year < 2026;
      const status: Ir8aRow['aisStatus'] = isPast ? 'accepted' : 'pending';
      rows.push({
        entityId: ent.id,
        entityName: ent.name,
        year,
        headcount,
        totalGrossCents: totalGross,
        totalCpfCents: totalCpf,
        aisStatus: status,
        submittedAt: isPast ? `${year + 1}-02-28` : null,
        receiptNo: isPast ? `IR8A${year}${ent.id.toUpperCase().slice(-3)}` : null
      });
    }
  }
  return rows;
}

export const IR8A_ROWS: Ir8aRow[] = buildIr8a();
