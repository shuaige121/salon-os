'use client';

/**
 * P5-B1 · Web → API client for refund endpoint.
 * P5-C3 · Adds `apiGetOrderDetail` for the single-order detail GET.
 *
 * Thin typed wrapper over `apiFetch` for POST /api/orders/:sn/refund. Called
 * from `components/bills/refund-dialog.tsx`. Kept separate from the existing
 * `apiGet` patterns in `client.ts` because:
 *
 *   - Refund is a mutation — React Query callers use `useMutation`, not
 *     `useQuery`. A dedicated helper keeps the parameter shape (`sn`, body)
 *     explicit rather than smuggling it through a generic client.
 *   - The error codes are POS-semantic (ALREADY_REFUNDED, AMOUNT_EXCEEDS_TOTAL,
 *     INVALID_REASON). Surfacing them typed here lets the dialog branch
 *     on the code instead of grepping a message string.
 *
 * All writes go through the `HttpOnly salon_os_session` cookie — `apiFetch`
 * sets `credentials: 'include'` by default so the session rides along
 * without any localStorage touch.
 */

import { apiFetch, apiGet } from './client';

export interface RefundRequest {
  /** Positive integer, expressed in cents. Server stores as negative. */
  amount_cents: number;
  /** Business reason — UI enforces min 10 chars + dropdown + free text. */
  reason: string;
  /** Optional reviewer for dual-sign trail. Currently free-form text ID. */
  approver_id?: string | null;
  /** Optional free-form notes merged into audit metadata. */
  notes?: string | null;
}

export interface RefundOk {
  ok: true;
  refund: {
    sn: string;
    id: string;
    business_date: string;
    transaction_at: string;
    amount_cents: number;
    refund_of_order_sn: string;
    refund_of_order_id: string;
  };
}

/**
 * Error codes mirror `api/src/routes/orders.ts` RefundResponseErr. Keeping
 * them as a union rather than a string gives the caller type-safe exhaust
 * matching when rendering copy.
 */
export type RefundErrorCode =
  | 'NOT_FOUND'
  | 'ROLE_FORBIDDEN'
  | 'SCOPE_MISMATCH'
  | 'ALREADY_REFUNDED'
  | 'AMOUNT_EXCEEDS_TOTAL'
  | 'INVALID_AMOUNT'
  | 'INVALID_REASON'
  | 'NOT_REFUNDABLE'
  | 'INTERNAL'
  | 'UNAUTHORIZED';

/**
 * POST /api/orders/:sn/refund — throws `ApiError` on non-2xx. Callers
 * should wrap in try/catch and inspect `error.body.error` for a typed
 * RefundErrorCode when the cast succeeds.
 */
export async function apiRefundOrder(
  sn: string,
  body: RefundRequest
): Promise<RefundOk> {
  return apiFetch<RefundOk>(
    `/api/orders/${encodeURIComponent(sn)}/refund`,
    {
      method: 'POST',
      body: JSON.stringify(body)
    }
  );
}

// ─── P5-C3 · Bill detail GET ────────────────────────────────────────────────

/**
 * Line item row on the wire — mirrors `api/src/routes/orders.ts::OrderDetailItem`.
 * Cents are bigint-as-string; callers should `Number(x)` before formatting.
 */
export interface OrderDetailItem {
  id: string;
  product_id: string | null;
  name: string;
  kind: string;
  quantity: number;
  unit_price_cents: string;
  discount_cents: string;
  line_total_cents: string;
  commission_cents: string;
  assigned_stylist_id: string | null;
  assigned_stylist_name: string | null;
  remarks: string | null;
}

export interface OrderDetailPayment {
  id: string;
  method_id: string | null;
  method_label: string | null;
  amount_cents: string;
  card_balance_type: string | null;
  reference_no: string | null;
  posted_at: string;
}

/**
 * Wire shape for GET /api/orders/:sn — mirrors
 * `api/src/routes/orders.ts::OrderDetailResponse`. Numeric `*_cents` are
 * stringified on the wire; the view converts with `Number(...)` right before
 * `formatCents`.
 */
export interface OrderDetail {
  id: string;
  order_sn: string | null;
  legacy_id: string | null;
  manual_no: string | null;
  kind: string;
  status: string;
  is_refund: 0 | 1;
  transaction_at: string;
  business_date: string;
  store_id: string;
  store_name: string | null;
  entity_id: string;
  customer_id: string | null;
  customer_name: string | null;
  cashier_id: string | null;
  cashier_name: string | null;
  operator_id: string | null;
  operator_name: string | null;
  legacy_operator_name: string | null;
  gross_cents: string;
  discount_cents: string;
  gst_cents: string;
  net_cents: string;
  paid_balance_used_cents: string;
  gift_balance_used_cents: string;
  remarks: string | null;
  source: string;
  refund_of_order_sn: string | null;
  refund_of_order_id: string | null;
  has_active_refund: boolean;
  refund_sn: string | null;
  items: OrderDetailItem[];
  payments: OrderDetailPayment[];
}

/**
 * GET /api/orders/:sn — single-order detail for the bill detail page.
 * Throws `ApiError` on non-2xx (404 surfaces `{ok:false, error:'NOT_FOUND'}`
 * which callers inspect via `error.status === 404` to render the
 * "未找到该订单" fallback card).
 *
 * The `:sn` segment is percent-encoded so SNs containing `REF-…-AB12CD` or
 * manual-no strings with slashes round-trip safely.
 */
export async function apiGetOrderDetail(sn: string): Promise<OrderDetail> {
  return apiGet<OrderDetail>(`/api/orders/${encodeURIComponent(sn)}`);
}
