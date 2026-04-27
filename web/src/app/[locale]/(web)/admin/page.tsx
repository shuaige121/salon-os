/**
 * 404 hotfix (2026-04-24) — `/admin` had no index page. Sidebar "管理中心"
 * entry already points to `/admin/coupons`, but direct navigation to `/admin`
 * used to 404. Redirect to the same canonical entry.
 */
import { redirect } from '@/i18n/navigation';

export default async function AdminIndexPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/admin/coupons', locale });
}
