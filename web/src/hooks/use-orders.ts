'use client';

/**
 * Salon OS · `useOrders` — D3 list + filter hook.
 *
 * Mirrors D2's `use-members.ts` pattern verbatim:
 *   - Typed wire shape co-located so the UI doesn't round-trip via
 *     `@salon-os/shared` for a dev-only type.
 *   - Uses the extended `apiGet({ params })` signature — undefined/null
 *     entries are dropped so we can pass a filter bag unconditionally.
 *   - Query key includes each filter so TanStack caches per-filter cleanly;
 *     the bills page switching date range or tab won't collide with a
 *     different store-scoped view.
 *   - `placeholderData: keepPreviousData` — keeps the current page visible
 *     while a new page loads (smoother pagination).
 */

import { useQuery, keepPreviousData, type UseQueryResult } from '@tanstack/react-query';
import { apiGet } from '@/lib/api/client';

/**
 * Wire shape — MUST stay aligned with `api/src/routes/orders.ts::OrdersResponse`.
 * All `*_cents` fields are STRING (bigint-as-string) per the D3 contract.
 */
export interface OrderRow {
  id: string;
  legacy_id: string | null;
  order_number: string | null;
  business_date: string;
  transaction_at: string;
  customer_id: string | null;
  customer_name: string | null;
  store_id: string;
  kind: string;
  status: string;
  gross_cents: string;
  discount_cents: string;
  gst_cents: string;
  net_cents: string;
  is_refund: 0 | 1;
}

export interface OrdersResponse {
  total: number;
  page: number;
  limit: number;
  items: OrderRow[];
}

export interface UseOrdersArgs {
  /** Search string — order-number / legacy-id prefix OR customer-name substring. */
  q?: string;
  /** Store scope; omit to fall back to caller's JWT scope server-side. */
  storeId?: string;
  /** SGT `YYYY-MM-DD` inclusive lower bound on `business_date`. */
  from?: string;
  /** SGT `YYYY-MM-DD` inclusive upper bound on `business_date`. */
  to?: string;
  /** 1-based page. Default 1. */
  page?: number;
  /** Rows per page. Default 20. Server clamps to 100. */
  limit?: number;
  /** Status filter — `posted` / `void` / `refunded`. Server ignores unknown values. */
  status?: string;
  /** Kind filter — `consume` / `topup` / `open_card` / `package_sale` / `refund` / `voucher`. */
  kind?: string;
}

export function useOrders(
  args: UseOrdersArgs = {}
): UseQueryResult<OrdersResponse, Error> {
  const {
    q,
    storeId,
    from,
    to,
    page = 1,
    limit = 20,
    status,
    kind
  } = args;

  return useQuery({
    queryKey: [
      'orders',
      {
        q: q ?? '',
        storeId: storeId ?? '',
        from: from ?? '',
        to: to ?? '',
        page,
        limit,
        status: status ?? '',
        kind: kind ?? ''
      }
    ],
    queryFn: () =>
      apiGet<OrdersResponse>('/api/orders', {
        params: {
          q: q && q.trim().length > 0 ? q.trim() : undefined,
          storeId,
          from,
          to,
          page,
          limit,
          status,
          kind
        }
      }),
    placeholderData: keepPreviousData
  });
}
