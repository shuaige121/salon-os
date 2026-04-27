'use client';

/**
 * Salon OS · `useGifts` — P5-B3 CRUD hooks for gift templates.
 *
 * Mirrors use-coupons.ts verbatim; see that file for pattern notes. The
 * only schema difference is no `kind` + `face_value_cents` replaces
 * `value_cents` + `threshold_cents`.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult
} from '@tanstack/react-query';
import { apiFetch, apiGet } from '@/lib/api/client';

export type GiftStatus = 'active' | 'archived';

export interface GiftRow {
  id: string;
  tenant_id: string;
  entity_id: string | null;
  store_scope: string | null;
  name_zh: string;
  name_en: string | null;
  /** BIGINT cents as string. */
  face_value_cents: string;
  validity_days: number;
  usage_limit: number;
  issued_count: number;
  expires_at: string | null;
  active: 0 | 1;
  status: GiftStatus;
  created_at: string;
  updated_at: string;
}

export interface GiftsListResponse {
  total: number;
  items: GiftRow[];
}

export interface UseGiftsArgs {
  status?: string;
  entityId?: string;
  activeOnly?: boolean;
}

export function useGifts(
  args: UseGiftsArgs = {}
): UseQueryResult<GiftsListResponse, Error> {
  const { status = 'active', entityId, activeOnly } = args;
  return useQuery({
    queryKey: [
      'gifts',
      {
        status,
        entityId: entityId ?? '',
        activeOnly: activeOnly === undefined ? '' : activeOnly ? '1' : '0'
      }
    ],
    queryFn: () =>
      apiGet<GiftsListResponse>('/api/gifts', {
        params: {
          status,
          entityId,
          activeOnly:
            activeOnly === undefined ? undefined : activeOnly ? '1' : '0'
        }
      })
  });
}

export interface GiftCreateInput {
  name_zh: string;
  name_en?: string | null;
  face_value_cents: number;
  validity_days?: number;
  usage_limit?: number;
  entity_id?: string | null;
  store_scope?: string | null;
  expires_at?: string | null;
  active?: boolean;
}

export interface GiftPatchInput {
  name_zh?: string;
  name_en?: string | null;
  face_value_cents?: number;
  validity_days?: number;
  usage_limit?: number;
  entity_id?: string | null;
  store_scope?: string | null;
  expires_at?: string | null;
  active?: boolean;
}

export function useCreateGift(): UseMutationResult<
  GiftRow,
  Error,
  GiftCreateInput
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GiftCreateInput) =>
      apiFetch<GiftRow>('/api/gifts', {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['gifts'] });
    }
  });
}

export function useUpdateGift(): UseMutationResult<
  GiftRow,
  Error,
  { id: string; patch: GiftPatchInput }
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }) =>
      apiFetch<GiftRow>(`/api/gifts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['gifts'] });
    }
  });
}

export function useArchiveGift(): UseMutationResult<
  { ok: true; id: string; status: 'archived' },
  Error,
  { id: string }
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }) =>
      apiFetch<{ ok: true; id: string; status: 'archived' }>(
        `/api/gifts/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['gifts'] });
    }
  });
}
