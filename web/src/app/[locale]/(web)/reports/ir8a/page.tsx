/**
 * 404 hotfix (2026-04-24) — `/reports/ir8a` previously 404'd.
 * The canonical IR8A / AIS compliance report lives at
 * `/reports/compliance/ir8a` (matches the sidebar sub-nav). Redirect there.
 */
import { redirect } from '@/i18n/navigation';

export default async function ReportsIr8aRedirectPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/reports/compliance/ir8a', locale });
}
