/**
 * C13 · /admin/gifts — RSC shell.
 *
 * Reads session role from middleware-injected `x-user-role` header
 * (C8-C, 2026-04-24) and passes it to the client component for RBAC guard.
 *
 * Previously (pre-C8-C) this file sniffed the raw cookie string looking for
 * a `role=…` marker — that was a demo-only convention and would default to
 * 'boss' when the cookie was missing. The real JWT middleware (C8-A) now
 * populates the `x-user-role` header on every authenticated request, so the
 * cookie sniff is gone.
 */
import { GiftsAdminClient } from './gifts-client';
import { getServerRole } from '@/lib/auth/server-session';

export default async function GiftsAdminPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const role = await getServerRole();

  return (
    <GiftsAdminClient
      role={role}
      locale={locale as 'zh-CN' | 'en'}
    />
  );
}
