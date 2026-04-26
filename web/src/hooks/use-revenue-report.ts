'use client';

/**
 * Salon OS · `useRevenueReport` — D4 revenue-aggregate hook (P5-C1 widened).
 *
 * Pattern note (inherits D2's conventions):
 *   - One file per resource under `web/src/hooks/`.
 *   - Wire types co-located here so every client can import the row shape
 *     without routing through `@salon-os/shared`.
 *   - `apiGet({ params })` auto-skips undefined/null — callers can build
 *     their filter bag unconditionally.
 *   - Query key includes every filter value so switching date-range /
 *     groupBy / storeId invalidates cleanly without cross-contamination.
 *   - `placeholderData: keepPreviousData` keeps the previous chart visible
 *     while the new range fetches, matching D1/D2's "hide spinner unless
 *     first load" UX.
 *
 * P5-C1 widens `groupBy` to the 6-value server enum:
 *   day | month | store | service | staff | payment_method
 * Row shape is a union — `RevenueRow` carries every optional column; the
 * consuming page narrows by `groupBy`. See api/src/routes/reports-revenue.ts
 * for the per-mode field contract.
 */

import {
  useQuery,
  keepPreviousData,
  type UseQueryResult
} from '@tanstack/react-query';
import { apiGet } from '@/lib/api/client';

export type RevenueGroupBy =
  | 'day'
  | 'month'
  | 'store'
  | 'service'
  | 'staff'
  | 'payment_method';

/**
 * Wire shape — MUST stay aligned with
 * `api/src/routes/reports-revenue.ts::RevenueRow / RevenueResponse`.
 * `*_cents` fields are STRING (bigint-as-string); client code parses via
 * `Number(row.gross_cents ?? '0')` before display.
 *
 * Fields populated vary by `groupBy` — see server route comments.
 */
export interface RevenueRow {
  // day / month
  period?: string;
  // day / month / store / staff
  store_id?: string;
  store_name?: string;
  gross_cents?: string;
  net_cents?: string;
  refund_cents?: string;
  gst_cents?: string;
  txn_count?: number;
  refund_count?: number;
  // store extras
  consume_cents?: string;
  topup_cents?: string;
  package_cents?: string;
  // service
  service_id?: string;
  service_name?: string;
  revenue_cents?: string;
  avg_ticket_cents?: string;
  // staff extras
  staff_id?: string;
  staff_name?: string;
  commission_cents?: string;
  // payment_method
  payment_method?: string;
  payment_method_display?: string;
  amount_cents?: string;
  share_pct?: number;
}

export interface RevenueResponse {
  from: string;
  to: string;
  groupBy: RevenueGroupBy;
  rows: RevenueRow[];
}

export interface UseRevenueReportArgs {
  /** SGT YYYY-MM-DD inclusive lower bound. Required once the hook is enabled. */
  from?: string;
  /** SGT YYYY-MM-DD inclusive upper bound. */
  to?: string;
  /** Aggregation granularity / drill-down dimension. Default 'day'. */
  groupBy?: RevenueGroupBy;
  /** Optional store scope; omit to aggregate across all stores the caller can see. */
  storeId?: string;
  /** Optional `kind` filter (e.g. 'consume', 'topup'). Forwards verbatim. */
  kind?: string;
  /**
   * Gate the request — the caller can flip this while assembling the date
   * range so the hook doesn't fire a 400 on every keystroke. Defaults to
   * true when both `from` and `to` are present.
   */
  enabled?: boolean;
}

export function useRevenueReport(
  args: UseRevenueReportArgs = {}
): UseQueryResult<RevenueResponse, Error> {
  const {
    from,
    to,
    groupBy = 'day',
    storeId,
    kind,
    enabled
  } = args;

  // Only hit the network when both endpoints are set (otherwise the server
  // returns 400 INVALID_FROM / INVALID_TO). Consumers can override via
  // `enabled: false` to pause fetches (e.g. while a picker is mid-edit).
  const canRun = typeof from === 'string' && from.length > 0
    && typeof to === 'string' && to.length > 0;
  const effectiveEnabled = enabled ?? canRun;

  return useQuery({
    queryKey: [
      'reports-revenue',
      {
        from: from ?? '',
        to: to ?? '',
        groupBy,
        storeId: storeId ?? '',
        kind: kind ?? ''
      }
    ],
    queryFn: () =>
      apiGet<RevenueResponse>('/api/reports/revenue', {
        params: {
          from,
          to,
          groupBy,
          storeId,
          kind
        }
      }),
    enabled: effectiveEnabled,
    placeholderData: keepPreviousData
  });
}
