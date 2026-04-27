'use client';

/**
 * Salon OS · `useApprovals` / `useCreateApproval` / `useDecideApproval`
 * — P5-B2 discount approval hooks.
 *
 * Two reads + two writes:
 *
 *   useApprovals({ mine?, status?, page?, limit? })
 *     GET /api/discount-approvals
 *     When `mine=true` the server returns only rows the caller raised
 *     (cashier history tab). When `mine=false` it returns the role-scoped
 *     inbox (manager/finance/boss).
 *
 *   useCreateApproval()
 *     POST /api/discount-approvals
 *     Takes the cashier form payload + server recomputes routed_to_role
 *     from pct — client-supplied `routed_to_role` is advisory only.
 *
 *   useApproveApproval() / useRejectApproval()
 *     POST /api/discount-approvals/:id/approve | reject
 *     Approver-side decisions. Reject accepts an optional `rejection_note`.
 *
 * All mutations invalidate `['approvals']` on success so open list views
 * (inbox page + cashier history tab) pick up the decision without a manual
 * refetch. Polling: the inbox page calls `useApprovals(..., { poll: true })`
 * which sets `refetchInterval: 5000`; cashier history uses the same to see
 * the decision land within 5s without a page refresh.
 */

import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
  type UseQueryResult,
  type UseMutationResult
} from '@tanstack/react-query';
import { apiFetch, apiGet } from '@/lib/api/client';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ApprovalRole = 'manager' | 'finance' | 'boss';
export type DiscountMode = 'pct' | 'cents';

/**
 * Wire row shape — must stay aligned with
 * `api/src/routes/discount-approvals.ts::DiscountApprovalRow`.
 * `discount_cents` / `gross_cents` are STRING (bigint-as-string wire format).
 */
export interface ApprovalRow {
  id: string;
  store_id: string | null;
  order_id: string | null;
  requested_by: string | null;
  requester_name: string | null;
  approver_id: string | null;
  approver_name: string | null;
  status: ApprovalStatus;
  routed_to_role: ApprovalRole;
  mode: DiscountMode;
  pct: number | null;
  discount_cents: string;
  gross_cents: string | null;
  reason: string | null;
  rejection_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface ApprovalsListResponse {
  total: number;
  items: ApprovalRow[];
}

export interface UseApprovalsArgs {
  status?: ApprovalStatus;
  mine?: boolean;
  page?: number;
  limit?: number;
  /** Enable 5s polling — flip true on inbox page + cashier history. */
  poll?: boolean;
}

export function useApprovals(
  args: UseApprovalsArgs = {}
): UseQueryResult<ApprovalsListResponse, Error> {
  const { status, mine, page = 1, limit = 50, poll = false } = args;
  return useQuery({
    queryKey: [
      'approvals',
      {
        status: status ?? '',
        mine: mine ? 1 : 0,
        page,
        limit
      }
    ],
    queryFn: () =>
      apiGet<ApprovalsListResponse>('/api/discount-approvals', {
        params: {
          status,
          mine: mine ? 1 : undefined,
          page,
          limit
        }
      }),
    placeholderData: keepPreviousData,
    refetchInterval: poll ? 5000 : false
  });
}

// ═══ Create ════════════════════════════════════════════════════════════════

export interface CreateApprovalPayload {
  mode: DiscountMode;
  /** pct mode: 0-100 float; cents mode: integer cents */
  value: number;
  /** Derived cents value — server revalidates mode-specific arithmetic. */
  discount_cents: number;
  /** Gross cents of the current cart — server uses this for routing recomputation. */
  gross_cents: number;
  reason: string;
  /** Optional order id — null / omitted for pre-order requests (cashier flow). */
  order_id?: string | null;
  /** Required store id — the handler falls back to caller JWT storeId when absent. */
  store_id: string;
}

export interface CreateApprovalResponse {
  ok: true;
  id: string;
  routed_to_role: ApprovalRole;
  pct: number | null;
  status: 'pending';
}

export function useCreateApproval(): UseMutationResult<
  CreateApprovalResponse,
  Error,
  CreateApprovalPayload
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateApprovalPayload) =>
      apiFetch<CreateApprovalResponse>('/api/discount-approvals', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['approvals'] });
    }
  });
}

// ═══ Approve / Reject ═══════════════════════════════════════════════════════

export interface DecideApprovalResponse {
  ok: true;
  row: ApprovalRow;
}

export function useApproveApproval(): UseMutationResult<
  DecideApprovalResponse,
  Error,
  string
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<DecideApprovalResponse>(
        `/api/discount-approvals/${encodeURIComponent(id)}/approve`,
        { method: 'POST' }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['approvals'] });
    }
  });
}

export interface RejectApprovalPayload {
  id: string;
  rejection_note?: string;
}

export function useRejectApproval(): UseMutationResult<
  DecideApprovalResponse,
  Error,
  RejectApprovalPayload
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rejection_note }: RejectApprovalPayload) =>
      apiFetch<DecideApprovalResponse>(
        `/api/discount-approvals/${encodeURIComponent(id)}/reject`,
        {
          method: 'POST',
          body: JSON.stringify({ rejection_note: rejection_note ?? null })
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['approvals'] });
    }
  });
}
