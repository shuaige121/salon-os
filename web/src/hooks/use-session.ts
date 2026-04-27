'use client';

/**
 * Salon OS · `useSession` — real session hook (C8-A3).
 *
 * Single source of truth for "who is the current user" on the client. Replaces
 * the client-side `getSession()` from `@/lib/auth/mock`, which read a Session
 * object out of `localStorage`.
 *
 * Wire: calls `fetchMe()` (GET /auth/me, HttpOnly cookie-authed) via TanStack
 * Query. Middleware already gates `(web)` routes so by the time a page renders,
 * the cookie is either valid (fetchMe succeeds) or the user has been redirected
 * to /login. A 401 here therefore means "just logged out / cookie just expired"
 * and the right response is `session = null` + let the next request redirect.
 *
 * Shape:
 *   - `queryKey: ['auth', 'me']` — singleton; topbar's logout flow invalidates
 *     this exact key so every consumer sees "logged out" instantly.
 *   - `staleTime: 5 min` — session rarely changes during a user's day. Cache
 *     hit means no network fetch on every new mount.
 *   - `retry: 0` — 401 is a deterministic "logged out" signal. Retrying would
 *     just stall the UI.
 *
 * DEFAULT_SESSION mirrors the old mock's shape for SSR fallback / tests. It
 * is intentionally NOT used as `placeholderData` — a silent "you are boss"
 * fallback would mask auth bugs. Consumers that want a synchronous fallback
 * during `isLoading` must opt in explicitly.
 */

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { Session } from '@salon-os/shared';
import { fetchMe } from '@/lib/auth/api';

/**
 * Demo fallback mirroring the old `mock.ts::DEFAULT_SESSION`. Only referenced
 * by consumers that want a non-null Session shape during SSR / initial
 * isLoading (e.g. `use-role.ts`). The hook itself never returns this value.
 */
export const DEFAULT_SESSION: Session = {
  userId: 'usr_demo_boss',
  role: 'boss',
  storeId: 'store_dan_hana_ion',
  entityIds: ['ent_new_gen_101', 'ent_dan_hana_001'],
  lang: 'zh-CN',
  // P5-A2 — demo fallback name. Kept empty rather than a real identity so
  // accidental use of DEFAULT_SESSION in production rendering is obvious.
  name: ''
};

export const SESSION_QUERY_KEY = ['auth', 'me'] as const;
export const SESSION_STALE_MS = 5 * 60_000;

export interface UseSessionResult {
  /** Normalized Session or null (not-logged-in / error). */
  session: Session | null;
  isLoading: boolean;
  isError: boolean;
  refetch: UseQueryResult<Session | null, Error>['refetch'];
}

/**
 * Normalize the /auth/me wire shape into a `Session` object. This is kept
 * separate from the hook so unit tests can exercise it without TanStack.
 *
 * Note: `/auth/me` returns `storeId: string | null` (null for group-wide
 * roles). We coerce null → '' so downstream code that reads `session.storeId`
 * as a string keeps compiling. Group-wide roles (boss / finance) historically
 * treat empty `storeId` as "all stores" in the RBAC layer (see C8-B notes).
 */
export async function queryCurrentSession(): Promise<Session | null> {
  const res = await fetchMe();
  if (!res.ok) return null;
  const { session } = res;
  return {
    userId: session.userId,
    role: (session.role as Session['role']) ?? 'staff',
    storeId: session.storeId ?? '',
    entityIds: session.entityIds,
    // /auth/me doesn't echo locale; fall back to default. Consumers that
    // truly need locale should use `useLocale()` from next-intl instead.
    lang: DEFAULT_SESSION.lang,
    // P5-A2 — display name. `/auth/me` always returns a string (falls back
    // to login_name server-side) so we pass it through unchanged.
    name: session.name
  };
}

/**
 * React hook returning the current session. See file header for the full
 * contract; TL;DR: `session` is `Session | null`, never the DEFAULT stub.
 */
export function useSession(): UseSessionResult {
  const query = useQuery<Session | null, Error>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: queryCurrentSession,
    staleTime: SESSION_STALE_MS,
    retry: 0,
    // Explicit: don't refetch on focus — logout already invalidates the key.
    refetchOnWindowFocus: false
  });

  return {
    session: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch
  };
}
