'use client';

/**
 * P5-A2 · `useTenantSummary` — live tenant name + store count for the
 * sidebar footer.
 *
 * Cached 5 min client-side (the summary barely changes during a session)
 * plus 60 s on the API via KV. Sidebar renders on every authed page so the
 * query runs at mount; after the first fetch subsequent mounts hit the
 * React Query cache and paint synchronously.
 */

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import {
  fetchTenantSummary,
  TENANT_SUMMARY_QUERY_KEY,
  type TenantSummary
} from '@/lib/api/tenant';

export const TENANT_SUMMARY_STALE_MS = 5 * 60_000;

export function useTenantSummary(): UseQueryResult<TenantSummary, Error> {
  return useQuery<TenantSummary, Error>({
    queryKey: TENANT_SUMMARY_QUERY_KEY,
    queryFn: fetchTenantSummary,
    staleTime: TENANT_SUMMARY_STALE_MS,
    retry: 1,
    refetchOnWindowFocus: false
  });
}
