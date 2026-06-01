'use client';

/**
 * Salon OS · `useCustomerDetail` — P0-6 live member detail hook.
 *
 * Replaces the fixture (`MOCK_MEMBERS`) lookup that the member detail page
 * used pre-P0-6. Wraps `GET /api/customers/:id` (already live in
 * `api/src/lean/routes.ts`) via TanStack Query so the page gets the same
 * loading / 404 / 403 state machine as the bills detail view.
 *
 * Wire shape — MUST stay aligned with `routes.ts::app.get('/api/customers/:id')`.
 * The endpoint returns the raw `customers` row plus joined sub-resources. It
 * does NOT compute RFM, loyalty points, or tags — those columns don't exist on
 * the `customers` table — so the page renders "—" / empty state for them
 * rather than fabricating values (audit P0-6: "别用假数据填").
 */

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { ApiError, apiGet } from '@/lib/api/client';

/** Raw `customers` row (subset we read). */
export interface CustomerRow {
  id: string;
  legacy_id: string | null;
  display_name: string;
  phone_e164: string | null;
  email: string | null;
  gender: string | null;
  birthday: string | null;
  preferred_language: string | null;
  home_store_id: string | null;
  source: string | null;
  status: string | null;
  marketing_consent: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** Raw `member_cards` row (subset). Money is integer cents. */
export interface CustomerCardRow {
  id: string;
  customer_id: string;
  card_type_id: string;
  card_no: string;
  store_id: string;
  entity_id: string;
  status: string;
  opened_at: string;
  expires_at: string | null;
  closed_at: string | null;
  balance_cents: number;
  bonus_balance_cents: number;
  total_topup_cents: number;
  total_spend_cents: number;
  created_at: string;
  updated_at: string;
}

/** Raw `card_transactions` row (subset). */
export interface CustomerCardTxnRow {
  id: string;
  card_id: string;
  customer_id: string;
  store_id: string;
  order_id: string | null;
  payment_id: string | null;
  txn_type:
    | 'issue'
    | 'topup'
    | 'bonus'
    | 'spend'
    | 'refund'
    | 'adjustment'
    | 'expire'
    | 'transfer';
  amount_cents: number;
  bonus_amount_cents: number;
  balance_after_cents: number;
  reason: string | null;
  created_by: string | null;
  created_at: string;
}

/** Raw `orders` row (subset used by the consume tab). */
export interface CustomerOrderRow {
  id: string;
  order_no: string;
  store_id: string;
  business_date: string;
  status: string;
  total_cents: number;
  closed_at: string | null;
  opened_at: string;
}

/** Raw `customer_notes` row (subset). */
export interface CustomerNoteRow {
  id: string;
  customer_id: string;
  body?: string | null;
  note?: string | null;
  created_at: string;
}

export interface CustomerDetailResponse {
  ok: true;
  customer: CustomerRow;
  notes: CustomerNoteRow[];
  appointments: Array<Record<string, unknown>>;
  orders: CustomerOrderRow[];
  cards: CustomerCardRow[];
  card_transactions: CustomerCardTxnRow[];
}

export function useCustomerDetail(
  id: string
): UseQueryResult<CustomerDetailResponse, ApiError | Error> {
  return useQuery({
    queryKey: ['customer-detail', id],
    queryFn: () =>
      apiGet<CustomerDetailResponse>(
        `/api/customers/${encodeURIComponent(id)}`
      ),
    // A missing / forbidden customer won't change on retry — render the
    // not-found / forbidden card immediately (parity with use-order-detail).
    retry: (failureCount, err) => {
      if (err instanceof ApiError && err.status === 404) return false;
      if (err instanceof ApiError && err.status === 403) return false;
      return failureCount < 2;
    },
    enabled: id.length > 0
  });
}
