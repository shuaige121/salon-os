/**
 * P5-C2 · Staff reports API wrappers.
 *
 * Typed fetchers for `/api/reports/staff/{performance,commission,attendance}`.
 * Kept minimal — the client components use SWR directly and only need a
 * `fetcher` that throws on non-2xx. Shapes mirror `api/src/routes/reports-staff.ts`
 * exactly so any divergence surfaces at type-check time.
 */

import { apiFetch } from './client';

export interface PerformanceRow {
  staff_id: string;
  staff_name: string;
  store_id: string | null;
  store_name: string | null;
  title: string | null;
  revenue_cents: string;
  order_count: number;
  avg_ticket_cents: string;
  commission_cents: string;
  rank: number;
}

export interface PerformanceResponse {
  from: string;
  to: string;
  store_id: string | null;
  rows: PerformanceRow[];
}

export interface CommissionRow {
  staff_id: string;
  staff_name: string;
  store_id: string | null;
  store_name: string | null;
  title: string | null;
  commission_rate_pct: number;
  revenue_cents: string;
  commission_cents: string;
}

export interface CommissionResponse {
  from: string;
  to: string;
  store_id: string | null;
  rows: CommissionRow[];
}

export interface AttendanceRow {
  staff_id: string;
  staff_name: string;
  store_id: string | null;
  store_name: string | null;
  title: string | null;
  present_days: number;
  late_days: number;
  absent_days: number;
  late_minutes_total: number;
  deduction_cents: number;
}

export interface AttendanceResponse {
  from: string;
  to: string;
  store_id: string | null;
  rows: AttendanceRow[];
  empty_source: boolean;
}

export interface AttendanceAnomalyRow {
  id: string;
  attendance_log_id: string | null;
  staff_id: string;
  staff_name: string | null;
  store_id: string;
  store_name: string | null;
  anomaly_type: string;
  severity: 'low' | 'medium' | 'high';
  score_delta: number;
  details_json: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_note: string | null;
  created_at: string;
  event_type: string | null;
  event_at: string | null;
  confidence_score: number | null;
  client_ip: string | null;
  gps_accuracy_m: number | null;
  device_id: string | null;
  user_agent: string | null;
}

export interface AttendanceAnomaliesResponse {
  ok: true;
  anomalies: AttendanceAnomalyRow[];
}

function buildQs(params: Record<string, string | number | undefined | null>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    usp.append(k, String(v));
  }
  const s = usp.toString();
  return s.length > 0 ? `?${s}` : '';
}

/** GET /api/reports/staff/performance?from&to&storeId */
export async function getStaffPerformance(params: {
  from: string;
  to: string;
  storeId?: string | null;
}): Promise<PerformanceResponse> {
  const qs = buildQs(params);
  return apiFetch<PerformanceResponse>(`/api/reports/staff/performance${qs}`);
}

/** GET /api/reports/staff/commission?from&to&storeId&employeeId */
export async function getStaffCommission(params: {
  from: string;
  to: string;
  storeId?: string | null;
  employeeId?: string | null;
}): Promise<CommissionResponse> {
  const qs = buildQs(params);
  return apiFetch<CommissionResponse>(`/api/reports/staff/commission${qs}`);
}

/** GET /api/reports/staff/attendance?from&to&storeId */
export async function getStaffAttendance(params: {
  from: string;
  to: string;
  storeId?: string | null;
}): Promise<AttendanceResponse> {
  const qs = buildQs(params);
  return apiFetch<AttendanceResponse>(`/api/reports/staff/attendance${qs}`);
}

/** GET /api/attendance/anomalies?store_id&open */
export async function getAttendanceAnomalies(params: {
  storeId?: string | null;
  open?: boolean;
} = {}): Promise<AttendanceAnomaliesResponse> {
  const qs = buildQs({
    store_id: params.storeId,
    open: params.open === false ? 0 : 1
  });
  return apiFetch<AttendanceAnomaliesResponse>(`/api/attendance/anomalies${qs}`);
}

/** PATCH /api/attendance/anomalies/:id */
export async function resolveAttendanceAnomaly(
  id: string,
  note = 'reviewed in attendance board'
): Promise<{ ok: true; anomaly: AttendanceAnomalyRow }> {
  return apiFetch<{ ok: true; anomaly: AttendanceAnomalyRow }>(
    `/api/attendance/anomalies/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ resolution_note: note })
    }
  );
}
