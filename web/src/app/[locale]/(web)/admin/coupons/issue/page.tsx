/**
 * C13 · /admin/coupons/issue — RSC shell.
 *
 * RBAC guard: requireAnyOf(['coupon.create','gift.create'])
 *
 * C8-C (2026-04-24): `inferRole() => 'boss'` stub removed. Role now comes
 * from the middleware-injected `x-user-role` header (verified JWT).
 * Permission helper migrated from fixtures/admin/permissions-mock.ts to the
 * real `@/lib/permissions` module.
 */
import { AccessDenied } from '@/components/admin/access-denied';
import { requireAnyOf } from '@/lib/permissions';
import { getServerRole } from '@/lib/auth/server-session';
import { IssueClient } from './issue-client';

export default async function IssuePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const role = await getServerRole();

  if (!requireAnyOf(['coupon.create', 'gift.create'], role)) {
    return <AccessDenied />;
  }

  return <IssueClient locale={locale as 'zh-CN' | 'en'} />;
}
