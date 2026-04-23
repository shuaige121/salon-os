'use client';

/**
 * 5-role mock session switcher.
 * Renders a pill group at the top of sensitive settings pages so QA can test
 * RBAC branches without logging out. Writes to localStorage via setSession().
 *
 * Sensitive pages read getSession().role and check PERMISSIONS[key].roles —
 * if not allowed, they render <ForbiddenPage /> instead of the real content.
 */

import { useState, useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import type { Role } from '@salon-os/shared';
import { getSession, setSession, DEFAULT_SESSION } from '@/lib/auth/mock';
import { Button } from '@/components/ui/button';

const ROLES: Array<{ role: Role; label: string }> = [
  { role: 'boss', label: 'Boss' },
  { role: 'finance', label: 'Finance' },
  { role: 'manager', label: 'Manager' },
  { role: 'staff', label: 'Staff' },
  { role: 'customer', label: 'Customer' }
];

export function RoleSwitcher() {
  const router = useRouter();
  const [current, setCurrent] = useState<Role>('boss');

  useEffect(() => {
    const s = getSession();
    if (s) setCurrent(s.role);
  }, []);

  const switchRole = (role: Role) => {
    setSession({ ...DEFAULT_SESSION, role, userId: `usr_${role}_demo` });
    setCurrent(role);
    router.refresh();
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-accent/40 px-4 py-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Mock 角色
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
