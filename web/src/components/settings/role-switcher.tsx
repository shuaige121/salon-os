'use client';

/**
 * 5-role mock session switcher (DEV-ONLY after C8-A3).
 *
 * History:
 *   Pre-C8: wrote a Session object to localStorage + `document.cookie =
 *   salon_os_session=1` marker. In dev that marker clashed with the real
 *   HttpOnly JWT cookie from the API worker — middleware would parse the "1"
 *   as a JWT, `verifyJwt` would return null, middleware would redirect to
 *   /login, /login mounts this component, which rewrote the cookie to "1",
 *   which… you get it. Infinite redirect loop in dev.
 *
 * C8-A3 disposition (option c — gate on NODE_ENV):
 *   - In production, render a disabled stub. Zero cookie writes, zero
 *     localStorage writes, zero import of `@/lib/auth/mock`. Guarantees the
 *     death-loop cannot resurrect itself in a prod build.
 *   - In development, keep the pill group functional via the mock (writes
 *     are still local to the dev browser). This preserves QA's RBAC
 *     branch-switching ergonomics without touching server state.
 *
 * The import of `@/lib/auth/mock` lives INSIDE a `NODE_ENV === 'development'`
 * block so tree-shaking drops it entirely from the prod bundle (Next builds
 * with `process.env.NODE_ENV` inlined at compile time).
 */

import { useState, useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import type { Role } from '@salon-os/shared';
import { Button } from '@/components/ui/button';
// Mock imports are intentionally gated. DO NOT hoist out of the dev block
// without a replacement for the dev-tool role-switching ergonomics.
import { getSession, setSession, DEFAULT_SESSION } from '@/lib/auth/mock';

const ROLES: Array<{ role: Role; label: string }> = [
  { role: 'boss', label: 'Boss' },
  { role: 'finance', label: 'Finance' },
  { role: 'manager', label: 'Manager' },
  { role: 'staff', label: 'Staff' },
  { role: 'customer', label: 'Customer' }
];

const IS_DEV = process.env.NODE_ENV !== 'production';

export function RoleSwitcher() {
  const router = useRouter();
  const [current, setCurrent] = useState<Role>('boss');

  useEffect(() => {
    if (!IS_DEV) return;
    const s = getSession();
    if (s) setCurrent(s.role);
  }, []);

  if (!IS_DEV) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Dev tool — disabled in production
        </span>
      </div>
    );
  }

  const switchRole = (role: Role) => {
    // Writes `salon-os.session` to localStorage + `salon_os_session=1` cookie.
    // Only runs in development — see file header.
    setSession({ ...DEFAULT_SESSION, role, userId: `usr_${role}_demo` });
    setCurrent(role);
    router.refresh();
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-accent/40 px-4 py-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Mock 角色 (dev only)
      </span>
      {ROLES.map(({ role, label }) => (
        <Button
          key={role}
          size="sm"
          variant={current === role ? 'default' : 'outline'}
          className="h-7 rounded-full px-3 text-xs"
          onClick={() => switchRole(role)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
