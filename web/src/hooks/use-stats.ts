'use client';

/**
 * Salon OS · `useStats` — D1 dashboard aggregates (D1).
 *
 * Pattern for D2-D5 hooks: one file per resource under `web/src/hooks/`,
 * the hook returns a typed result of the underlying `/api/...` endpoint,
 * stale-time comes from the shared QueryClient defaults (30s).
 *
 * Why hand-roll this rather than drop into swr/react-query without wrapping:
 *   - Server and client pages both import `StatsResponse`. Keeping the type
 *     co-located with the hook avoids a round-trip through @salon-os/shared
 *     for a dev-only type that has no runtime artifact.
 *   - `useStats()` is the single public handle; the underlying query key
 *     is an implementation detail so future refactors (per-store, per-range)
 *     don't leak into consumers.
 */

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiGet } from '@/lib/api/client';

/**
 * Wire shape — MUST stay aligned with `api/src/routes/stats.ts::StatsResponse`.
 * Revenue fields are STRING (bigint-as-string) per the contract; callers who
 * want math must parse via `Number(...)` or `BigInt(...)`.
 */
export type StatsResponse = {
  members_total: number;
  members_active_30d: number;
  orders_today: number;
  orders_this_month: number;
  revenue_today_cents: string;
  revenue_this_month_cents: string;
};

const STATS_KEY = ['stats'] as const;

export function useStats(): UseQueryResult<StatsResponse, Error> {
  return useQuery({
    queryKey: STATS_KEY,
    // D2 kept `apiGet` backward-compatible — the no-arg form still works.
    // D3-D5 hooks should prefer the `{ params: { ... } }` form uniformly.
    queryFn: () => apiGet<StatsResponse>('/api/stats')
  });
}
