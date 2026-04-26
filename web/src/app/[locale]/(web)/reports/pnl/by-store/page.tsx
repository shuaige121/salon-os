/**
 * 404 hotfix (2026-04-24) — `/reports/pnl/by-store` previously 404'd.
 * The canonical store-P&L page lives at `/reports/store-pnl`; redirect to
 * preserve any external links or older sub-nav entries.
 */
import { redirect } from '@/i18n/navigation';

export default async function PnlByStoreRedirectPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: '/reports/store-pnl', locale });
}
