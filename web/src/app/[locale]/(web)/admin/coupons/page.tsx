/**
 * C13 · /admin/coupons — RSC shell.
 */
import { cookies } from 'next/headers';
import { CouponsAdminClient } from './coupons-client';
import type { Role } from '@salon-os/shared';

function inferRole(): Role {
  // Demo default: boss. Replace with C8 JWT decode in production.
  return 'boss';
}

export default async function CouponsAdminPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await cookies();
  const role = inferRole();

  return (
    <CouponsAdminClient
      role={role}
      locale={locale as 'zh-CN' | 'en'}
    />
  );
}
