/**
 * 404 hotfix (2026-04-24) — `/reports/staff` had no index page. Redirect to
 * the performance sub-page (top of the staff reports group) so the sidebar
 * link resolves. Wave C/D can replace with a proper landing shell.
 */
import { redirect } from '@/i18n/navigation';

export default async function ReportsStaffIndexPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/reports/staff/performance', locale });
}
