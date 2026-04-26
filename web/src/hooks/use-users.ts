'use client';

/**
 * Salon OS · `use-users` — P5-B4 hooks for /api/users CRUD.
 *
 * Pattern parity with `use-employees.ts` / `use-members.ts`:
 *   - Wire type (`UserRowWire`) mirrors `api/src/routes/users.ts::UserDetail`.
 *   - List query keyed on every filter so TanStack caches per filter slice.
 *   - Mutations invalidate `['users']` on success so list auto-refreshes.
 *   - `keepPreviousData` for pagination smoothness.
 *
 * P5-B4-specific:
 *   - `useDeactivateUser` / `useReactivateUser` are the "soft-delete"
 *     mutations. There is no hard-delete hook — the API does not expose one.
 *   - Create mutation returns `{ initial_password }` so the UI can render a
 *     one-time "tell the user their temporary password" dialog.
 */

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult
} from '@tanstack/react-query';
import { apiFetch, apiGet } from '@/lib/api/client';

/**
 * Wire shape — MUST stay aligned with
 * `api/src/routes/users.ts::UserDetail`.
 */
export interface UserRowWire {
  id: string;
  tenant_id: string;
  username: string;
  kind: 'boss' | 'finance' | 'manager' | 'staff' | 'customer';
  linked_staff_id: string | null;
  phone_e164: string | null;
  email: string | null;
  last_login_at: string | null;
  locked_until: string | null;
  active: boolean;
  status: string;
  password_changed_at: string | null;
  scope_store_id: string | null;
  scope_entity_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface UsersListResponse {
  total: number;
  page: number;
  limit: number;
  items: UserRowWire[];
}

export interface UseUsersArgs {
  q?: string;
  page?: number;
  limit?: number;
  role?: string;
  status?: string;
  storeId?: string;
}

export function useUsers(
  args: UseUsersArgs = {}
): UseQueryResult<UsersListResponse, Error> {
  const { q, page = 1, limit = 20, role, status, storeId } = args;

  return useQuery({
    queryKey: [
      'users',
      {
        q: q ?? '',
        page,
        limit,
        role: role ?? '',
        status: status ?? '',
        storeId: storeId ?? ''
      }
    ],
    queryFn: () =>
      apiGet<UsersListResponse>('/api/users', {
        params: {
          q: q && q.trim().length > 0 ? q.trim() : undefined,
          page,
          limit,
          role: role && role.length > 0 ? role : undefined,
          status: status && status.length > 0 ? status : undefined,
          storeId: storeId && storeId.length > 0 ? storeId : undefined
        }
      }),
    placeholderData: keepPreviousData
  });
}

// ──────────────────────────────────────────────────────────────────────────
// Single fetch (detail drawer)
// ──────────────────────────────────────────────────────────────────────────

export interface SingleUserResponse {
  ok: true;
  user: UserRowWire;
}

export function useUser(
  id: string | null | undefined
): UseQueryResult<SingleUserResponse, Error> {
  return useQuery({
    queryKey: ['users', 'detail', id ?? ''],
    queryFn: () => apiGet<SingleUserResponse>(`/api/users/${encodeURIComponent(id!)}`),
    enabled: typeof id === 'string' && id.length > 0
  });
}

// ──────────────────────────────────────────────────────────────────────────
// Mutations
// ──────────────────────────────────────────────────────────────────────────

export interface CreateUserPayload {
  login_name: string;
  role: string;
  employee_id?: string | null;
  phone_e164?: string | null;
  email?: string | null;
  scope_store_id?: string | null;
  initial_password?: string | null;
}

export interface CreateUserResponse {
  ok: true;
  user: UserRowWire;
  initial_password: string;
}

export function useCreateUser(): UseMutationResult<
  CreateUserResponse,
  Error,
  CreateUserPayload
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateUserPayload) =>
      apiFetch<CreateUserResponse>('/api/users', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
    }
  });
}

export interface UpdateUserPayload {
  id: string;
  role?: string;
  status?: string;
  phone_e164?: string | null;
  email?: string | null;
  scope_store_id?: string | null;
  employee_id?: string | null;
}

export interface UpdateUserResponse {
  ok: true;
  user: UserRowWire;
}

export function useUpdateUser(): UseMutationResult<
  UpdateUserResponse,
  Error,
  UpdateUserPayload
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: UpdateUserPayload) =>
      apiFetch<UpdateUserResponse>(`/api/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
    }
  });
}

export interface DeactivateReactivateResponse {
  ok: true;
  user: UserRowWire;
}

export function useDeactivateUser(): UseMutationResult<
  DeactivateReactivateResponse,
  Error,
  string
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<DeactivateReactivateResponse>(
        `/api/users/${encodeURIComponent(id)}/deactivate`,
        { method: 'POST' }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
    }
  });
}

export function useReactivateUser(): UseMutationResult<
  DeactivateReactivateResponse,
  Error,
  string
> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<DeactivateReactivateResponse>(
        `/api/users/${encodeURIComponent(id)}/reactivate`,
        { method: 'POST' }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
    }
  });
}
