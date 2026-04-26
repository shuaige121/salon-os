'use client';

/**
 * Salon OS · `useMembers` — D2 list + search hook.
 *
 * Pattern note (for D3-D5 reuse):
 *   - One file per resource under `web/src/hooks/`.
 *   - Returns the typed shape of `/api/<resource>`; the wire type is co-located
 *     here to avoid a round-trip through @salon-os/shared for a dev-only type.
 *   - Uses the extended `apiGet({ params })` signature so callers build their
 *     filter object once and the helper handles the `URLSearchParams`
 *     encoding — including skipping undefined/null.
 *   - Query key includes each filter so TanStack Query caches per-filter; the
 *     dashboard → members navigation won't collide with a different page/q.
 *   - `placeholderData: keepPreviousData` keeps the old page visible while a
 *     new page loads, which matches the D1 pattern of "hide spinner unless
 *     first load" for smoother pagination.
 */

import { useQuery, keepPreviousData, type UseQueryResult } from '@tanstack/react-query';
import { apiGet } from '@/lib/api/client';

/**
 * Wire shape — MUST stay aligned with `api/src/routes/members.ts::MembersResponse`.
 * `total_spent_cents` is STRING (bigint-as-string) per the D2 contract.
 */
export interface MemberRow {
  id: string;
  name: string;
  phone: string | null;
  nric_masked: string | null;
  tier: string | null;
  join_date: string | null;
  last_visit_date: string | null;
  total_spent_cents: string;
}

export interface MembersResponse {
  total: number;
  page: number;
  limit: number;
  items: MemberRow[];
}

export interface UseMembersArgs {
  /** Search string — name / phone prefix / id. */
  q?: string;
  /** 1-based page. Default 1. */
  page?: number;
  /** Rows per page. Default 20. Server clamps to 100. */
  limit?: number;
  /** Store scope; omit to fall back to caller's JWT scope server-side. */
  storeId?: string;
}

export function useMembers(
  args: UseMembersArgs = {}
): UseQueryResult<MembersResponse, Error> {
  const { q, page = 1, limit = 20, storeId } = args;

  return useQuery({
    // Query-key keeps filter values discrete so switching page/q invalidates
    // the cached slice independently; TanStack dedupes identical keys across
    // consumers so two components rendering the same list share one request.
    queryKey: ['members', { q: q ?? '', page, limit, storeId: storeId ?? '' }],
    queryFn: () =>
      apiGet<MembersResponse>('/api/members', {
        params: {
          // `undefined` intentionally — the helper drops these so the URL
          // stays clean (`/api/members?page=1&limit=20` vs `?q=&…`).
          q: q && q.trim().length > 0 ? q.trim() : undefined,
          page,
          limit,
          storeId
        }
      }),
    placeholderData: keepPreviousData
  });
}
