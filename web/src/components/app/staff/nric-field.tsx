'use client';

import { useTranslations } from 'next-intl';

/**
 * Presentational only. Receives the already-redacted last-4 of the NRIC/FIN
 * (see lib/auth/pii · toClientEmployee). The full NRIC is NEVER sent to the
 * client — masking used to happen here in JSX, which leaked the raw value into
 * the RSC payload. The full value is finance-only via the real backend (C-B1).
 */
export function NricField({ last4 }: { last4: string }) {
  const t = useTranslations('staff.detail');
  return (
    <span className="font-mono text-sm text-muted-foreground">
      ••••{last4} · {t('nricLocked')}
    </span>
  );
}
