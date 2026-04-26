'use client';

/**
 * Salon OS · `useEmployees` — D5 list + search hook.
 *
 * Pattern parity with `use-members.ts` (D2):
 *   - One file per resource under `web/src/hooks/`.
 *   - Co-located wire type (`EmployeeRow` / `EmployeesResponse`) mirrors
 *     `api/src/routes/employees.ts`.
 *   - Extended `apiGet({ params })` signature so callers pass a filter bag
 *     and the helper drops undefined/null keys when building the URL.
 *   - Query key includes every filter so TanStack caches per-filter slice;
 *     switching page/q/needsReview invalidates only the matching slice.
 *   - `placeholderData: keepPreviousData` keeps old rows visible during a
 *     refetch, so pagination feels instant.
 *
 * D5-specific:
 *   - `needsReview` surfaces the S1a ghost-employee flag. Passing `true`
 *     returns only placeholder rows (e.g. "店长" / "1"); `false` returns
 *     only real HR records; `undefined` returns both. The staff page
 *     exposes this as a toggle/badge.
 */

import { useQuery, keepPreviousData, type UseQueryResult } from '@tanstack/react-query';
import { apiGet } from '@/lib/api/client';

/**
 * Wire shape — MUST stay aligned with
 * `api/src/routes/employees.ts::EmployeesResponse`.
 */
export interface EmployeeRow {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  store_id: string | null;
  title: string | null;
  status: string;
  hire_date: string | null;
  /** S1a ghost flag — 1 = derived from order names, 0 = real HR record. */
  needs_review: 0 | 1;
  /** Derived by API: 'master' | 'order_derived' | null. */
  source: string | null;
}

export interface EmployeesResponse {
  total: number;
  page: number;
  limit: number;
  items: EmployeeRow[];
}

export interface UseEmployeesArgs {
  /** Search string — name / code prefix / phone digits. */
  q?: string;
  /** 1-based page. Default 1. */
  page?: number;
  /** Rows per page. Default 20. Server clamps to 100. */
  limit?: number;
  /** Store scope; omit to fall back to caller's JWT scope server-side. */
  storeId?: string;
  /** Status filter: 'active' | 'inactive' | 'resigned' | 'ghost' | … */
  status?: string;
  /**
   * Ghost-employee filter (S1a `needs_review`). `true` → only ghosts;
   * `false` → only real; `undefined` → no filter.
   */
  needsReview?: boolean;
}

export function useEmployees(
  args: UseEmployeesArgs = {}
): UseQueryResult<EmployeesResponse, Error> {
  const { q, page = 1, limit = 20, storeId, status, needsReview } = args;

  return useQuery({
    queryKey: [
      'employees',
      {
        q: q ?? '',
        page,
        limit,
        storeId: storeId ?? '',
        status: status ?? '',
        // Tristate encoded as string so the cache key stays stable.
        needsReview: needsReview === undefined ? '' : needsReview ? '1' : '0'
      }
    ],
    queryFn: () =>
      apiGet<EmployeesResponse>('/api/employees', {
        params: {
          q: q && q.trim().length > 0 ? q.trim() : undefined,
          page,
          limit,
          storeId,
          status: status && status.length > 0 ? status : undefined,
          // URL-level encoding — API accepts '1'/'0'/'true'/'false'.
          needsReview:
            needsReview === undefined ? undefined : needsReview ? '1' : '0'
        }
      }),
    placeholderData: keepPreviousData
  });
}
