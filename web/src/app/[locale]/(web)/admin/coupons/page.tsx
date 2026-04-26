/**
 * C13 · /admin/coupons — RSC shell.
 *
 * C8-C (2026-04-24): removed the `return 'boss'` inferRole stub. The role
 * now comes from the middleware-injected `x-user-role` header (verified JWT).
 * Client-side RBAC gate (`CouponsAdminClient`) still runs and can show the
 * 403 page if a non-privileged user slips through route-level protection.
 */
import { CouponsAdminClient } from './coupons-client';
import { getServerRole } from '@/lib/auth/server-session';

export default async function CouponsAdminPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const role = await getServerRole();

  return (
    <CouponsAdminClient
      role={role}
      locale={locale as 'zh-CN' | 'en'}
    />
  );
}
