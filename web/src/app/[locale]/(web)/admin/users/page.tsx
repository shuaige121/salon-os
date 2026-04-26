/**
 * 404 hotfix (2026-04-24) — `/admin/users` previously 404'd. User CRUD lives
 * in `/settings/users` per P5-B4 (settings is the canonical home for user
 * management). Redirect so older bookmarks / sidebar mental models still
 * resolve.
 */
import { redirect } from '@/i18n/navigation';

export default async function AdminUsersRedirectPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/settings/users', locale });
}
