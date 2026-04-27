'use client';

/**
 * P5-C3 · `useOrderDetail` — single-order detail hook.
 *
 * Companion to `use-orders.ts` (D3 list). Wraps `GET /api/orders/:sn` via
 * TanStack Query so the bill detail page gets the same state machine as the
 * list view:
 *
 *   - `isPending`   while the first fetch is in-flight
 *   - `isError`     for any non-2xx (including 404 — the page branches on
 *                    `error.status === 404` to render the "not found" card)
 *   - `data`        once the response lands
 *   - `refetch()`   exposed so the refund dialog's `onSuccess` can bust the
 *                    cache after a refund POST and re-pull the header row
 *                    with `has_active_refund` flipped.
 *
 * Why a hook and not a direct `apiGet` call in the page component: the bill
 * detail page must re-render on router param change (`/bills/REF-…` navigates
 * to `/bills/ABC-…` without unmount when using next/link within the layout);
 * TanStack Query's `[sn]` query key handles the cache transition automatically
 * and surfaces `isFetching` for the background-refresh state.
 */

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/client';
import { apiGetOrderDetail, type OrderDetail } from '@/lib/api/orders';

export function useOrderDetail(
  sn: string
): UseQueryResult<OrderDetail, ApiError | Error> {
  return useQuery({
    queryKey: ['order-detail', sn],
    queryFn: () => apiGetOrderDetail(sn),
    // Do NOT retry 404s — a missing order won't exist on retry and the UI
    // wants to render the "not found" card immediately.
    retry: (failureCount, err) => {
      if (err instanceof ApiError && err.status === 404) return false;
      if (err instanceof ApiError && err.status === 403) return false;
      return failureCount < 2;
    },
    // Only run when we actually have an SN. Prevents a hook-ordering fire
    // on first render before router params land.
    enabled: sn.length > 0
  });
}
