/**
 * C13 · /admin/gifts/new — RSC shell.
 *
 * RBAC guard: requireAnyOf(['coupon.create','gift.create'])
 * Inline guard here since this is a standalone creation page.
 */
import { cookies } from 'next/headers';
import { AccessDenied } from '@/components/admin/access-denied';
import { requireAnyOf } from '@/lib/fixtures/admin/permissions-mock';
import { NewGiftClient } from './new-gift-client';
import type { Role } from '@salon-os/shared';

function inferRole(): Role {
  // Demo default: boss. Replace with C8 JWT decode in production.
  return 'boss';
}

export default async function NewGiftPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  // Consume cookies to satisfy Next.js static analysis (even if unused in demo)
  await cookies();
  const role = inferRole();

  if (!requireAnyOf(['coupon.create', 'gift.create'], role)) {
    return <AccessDenied />;
  }

  return <NewGiftClient locale={locale as 'zh-CN' | 'en'} />;
}
