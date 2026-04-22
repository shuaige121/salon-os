'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Role } from '@salon-os/shared';
import { getSession } from '@/lib/auth/mock';

/**
 * NRIC is MASTER-PLAN §4 "NRIC 隔离" — only finance can see the raw value.
 * Manager/boss see a masked variant, staff see nothing.
 *
 * We read role client-side from the mock session helper. Once C-B1 lands a
 * server-side /me endpoint, this can move to an RSC.
 */
export function NricField({ value }: { value: string }) {
  const t = useTranslations('staff.detail');
  const [role, setRole] = useState<Role | null>(null);

  useEffect(() => {
    const s = getSession();
    setRole(s?.role ?? null);
  }, []);

  if (role === 'finance') {
    return <span className="font-mono text-sm">{value}</span>;
  }
  return (
    <span className="font-mono text-sm text-muted-foreground">
      {value.slice(0, 1)}••••{value.slice(-3)} · {t('nricLocked')}
    </span>
  );
}
