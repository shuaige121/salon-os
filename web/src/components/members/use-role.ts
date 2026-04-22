'use client';

import { useEffect, useState } from 'react';
import type { Role } from '@salon-os/shared';
import { getSession, DEFAULT_SESSION } from '@/lib/auth/mock';

/**
 * Client-side role hook. Hydrates from localStorage after mount so the first
 * render (SSR → client) is identical. Default is whatever the mock session
 * seeded (boss), which keeps the demo path green when cookies are present but
 * no localStorage record exists.
 */
export function useRole(): Role {
  const [role, setRole] = useState<Role>(DEFAULT_SESSION.role);

  useEffect(() => {
    const s = getSession();
    if (s?.role) setRole(s.role);
  }, []);

  return role;
}
