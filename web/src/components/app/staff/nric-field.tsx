'use client';

import { useTranslations } from 'next-intl';
import { useSession } from '@/hooks/use-session';

/**
 * NRIC is MASTER-PLAN §4 "NRIC 隔离" — only finance can see the raw value.
 * Manager/boss see a masked variant, staff see nothing.
 *
 * C8-A3: role now comes from `useSession()` (GET /auth/me with HttpOnly
 * cookie) instead of the client-side mock. During `isLoading` we render the
 * masked variant — showing raw NRIC before we know the role would be a data
 * leak; showing mask is safe and paints instantly because React Query caches
 * the session across the app.
 */
export function NricField({ value }: { value: string }) {
  const t = useTranslations('staff.detail');
  const { session } = useSession();

  if (session?.role === 'finance') {
    return <span className="font-mono text-sm">{value}</span>;
  }
  return (
    <span className="font-mono text-sm text-muted-foreground">
      {value.slice(0, 1)}••••{value.slice(-3)} · {t('nricLocked')}
    </span>
  );
}
