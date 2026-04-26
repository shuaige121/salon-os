'use client';

import type { Role } from '@salon-os/shared';
import { useSession, DEFAULT_SESSION } from '@/hooks/use-session';

/**
 * Client-side role hook. C8-A3: now driven by `useSession()` (GET /auth/me
 * over the HttpOnly cookie). During `isLoading` or on a 401, we fall back to
 * `DEFAULT_SESSION.role` so SSR-rendered markup matches the first client
 * render — middleware has already gated the route, so by the time this hook
 * resolves with a real role the UI just refines its RBAC branching.
 *
 * Consumers wanting the strict "no fallback" semantic should call
 * `useSession()` directly and branch on `session === null`.
 */
export function useRole(): Role {
  const { session } = useSession();
  return session?.role ?? DEFAULT_SESSION.role;
}
