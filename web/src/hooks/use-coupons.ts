'use client';

/**
 * Salon OS · `useCoupons` — P5-B3 CRUD hooks for coupon templates.
 *
 * Pattern parity with `use-employees.ts` (D5) / `use-members.ts` (D2):
 *   - One file per resource under `web/src/hooks/`.
 *   - Co-located wire types mirror `api/src/routes/coupons.ts`.
 *   - Query key includes filters; mutations invalidate the list cache.
 *   - BIGINT cents stay as strings on the wire; callers parse to number
 *     only when rendering (via `formatCents` / `parseDollarsToCents`).
 *
 * Exposed:
 *   useCoupons(args?)         — GET /api/coupons
 *   useCreateCoupon()         — POST /api/coupons
 *   useUpdateCoupon()         — PATCH /api/coupons/:id
 *   useArchiveCoupon()        — DELETE /api/coupons/:id (soft-delete)
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult
} from '@tanstack/react-query';
import { apiFetch, apiGet } from '@/lib/api/client';

// ─── Wire types ──────────────────────────────────────────────────────────────

export type CouponKind = 'discount' | 'voucher' | 'fixed';
export type CouponStatus = 'active' | 'archived';

export interface CouponRow {
  id: string;
  tenant_id: string;
  entity_id: string | null;
  store_scope: string | null;
  name_zh: string;
  name_en: string | null;
  kind: CouponKind;
  /** BIGINT cents as string — bps for 'discount', cents for voucher/fixed. */
  value_cents: string;
  threshold_cents: string;
  validity_days: number;
  usage_limit: number;
  issued_count: number;
  expires_at: string | null;
  active: 0 | 1;
  status: CouponStatus;
  created_at: string;
  updated_at: string;
}

export interface CouponsListResponse {
  total: number;
  items: CouponRow[];
}

export interface UseCouponsArgs {
  /** `'active'` (default), `'archived'`, or `'all'`. */
  status?: string;
  /** Entity filter. */
  entityId?: string;
  /** `true` → only active=1, `false` → only active=0. */
  activeOnly?: boolean;
}

// ─── GET list ────────────────────────────────────────────────────────────────

export function useCoupons(
  args: UseCouponsArgs = {}
): UseQueryResult<CouponsListResponse, Error> {
  const { status = 'active', entityId, activeOnly } = args;
  return useQuery({
    queryKey: [
      'coupons',
      {
        status,
        entityId: entityId ?? '',
        activeOnly: activeOnly === undefined ? '' : activeOnly ? '1' : '0'
      }
    ],
    queryFn: () =>
      apiGet<CouponsListResponse>('/api/coupons', {
        params: {
          status,
          entityId,
          activeOnly:
            activeOnly === undefined ? undefined : activeOnly ? '1' : '0'
        }
      })
  });
}

// ─── Mutation bodies ─────────────────────────────────────────────────────────

export interface CouponCreateInput {
  name_zh: string;
  name_en?: string | null;
  kind: CouponKind;
  /** bps for 'discount', cents for voucher/fixed. */
  value_cents: number;
  threshold_cents?: number;
  validity_days?: number;
  usage_limit?: number;
  entity_id?: string | null;
  store_scope?: string | null;
  expires_at?: string | null;
  active?: boolean;
}

export interface CouponPatchInput {
  name_zh?: string;
  name_en?: string | null;
  kind?: CouponKind;
  value_cents?: number;
  threshold_cents?: number;
  validity_days?: number;
  usage_limit?: number;
  entity_id?: string | null;
  store_scope?: string | null;
  expires_at?: string | null;
  active?: boolean;
}

// ─── POST create ─────────────────────────────────────────────────────────────

export function useCreateCoupon(): UseMutationResult<
  CouponRow,
  Error,
  CouponCreateInput
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CouponCreateInput) =>
      apiFetch<CouponRow>('/api/coupons', {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coupons'] });
    }
  });
}

// ─── PATCH update ────────────────────────────────────────────────────────────

export function useUpdateCoupon(): UseMutationResult<
  CouponRow,
  Error,
  { id: string; patch: CouponPatchInput }
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }) =>
      apiFetch<CouponRow>(`/api/coupons/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coupons'] });
    }
  });
}

// ─── DELETE archive (soft-delete) ────────────────────────────────────────────

export function useArchiveCoupon(): UseMutationResult<
  { ok: true; id: string; status: 'archived' },
  Error,
  { id: string }
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }) =>
      apiFetch<{ ok: true; id: string; status: 'archived' }>(
        `/api/coupons/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coupons'] });
    }
  });
}
