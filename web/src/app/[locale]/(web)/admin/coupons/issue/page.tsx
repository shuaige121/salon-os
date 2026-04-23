/**
 * C13 · /admin/coupons/issue — RSC shell.
 *
 * RBAC guard: requireAnyOf(['coupon.create','gift.create'])
 */
import { cookies } from 'next/headers';
import { AccessDenied } from '@/components/admin/access-denied';
import { requireAnyOf } from '@/lib/fixtures/admin/permissions-mock';
import { IssueClient } from './issue-client';
import type { Role } from '@salon-os/shared';

function inferRole(): Role {
  return 'boss';
}

export default async function IssuePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await cookies();
  const role = inferRole();

  if (!requireAnyOf(['coupon.create', 'gift.create'], role)) {
    return <AccessDenied />;
  }

  return <IssueClient locale={locale as 'zh-CN' | 'en'} />;
}
