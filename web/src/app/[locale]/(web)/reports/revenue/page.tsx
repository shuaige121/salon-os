/**
 * 404 hotfix (2026-04-24) — `/reports/revenue` had no index page. Sidebar /
 * direct navigation hit 404. Redirect to the first revenue sub-page (overview)
 * to preserve muscle memory; Wave C/D can replace with a landing shell later.
 */
import { redirect } from '@/i18n/navigation';

export default async function ReportsRevenueIndexPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/reports/revenue/overview', locale });
}
