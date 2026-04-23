/**
 * C13 · /admin/gifts — RSC shell.
 *
 * Reads session role from cookie (mock) and passes it to the client
 * component for RBAC guard.
 */
import { cookies } from 'next/headers';
import { GiftsAdminClient } from './gifts-client';
import type { Role } from '@salon-os/shared';

function inferRole(cookieHeader: string | undefined): Role {
  // Mirror the mock-login prefix convention from lib/auth/mock.ts
  if (!cookieHeader) return 'staff';
  if (cookieHeader.includes('role=boss')) return 'boss';
  if (cookieHeader.includes('role=finance')) return 'finance';
  if (cookieHeader.includes('role=manager')) return 'manager';
  return 'boss'; // demo default — anyone accessing demo is boss
}

export default async function GiftsAdminPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const cookieStore = await cookies();
  const rawCookie = cookieStore.toString();
  // Demo: always show as boss so the guard passes in local demo.
  // Production: replace with JWT decode from C8.
  const role: Role = inferRole(rawCookie);

  return (
    <GiftsAdminClient
      role={role}
      locale={locale as 'zh-CN' | 'en'}
    />
  );
}
