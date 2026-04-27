/**
 * 404 hotfix (2026-04-24) — `/reports/pnl/by-entity` previously 404'd.
 * The canonical entity-P&L page lives at `/reports/pnl/entity`; redirect to
 * preserve any external links or older sub-nav entries.
 */
import { redirect } from '@/i18n/navigation';

export default async function PnlByEntityRedirectPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/reports/pnl/entity', locale });
}
