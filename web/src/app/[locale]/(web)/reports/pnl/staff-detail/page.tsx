import { getTranslations } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';

// Staff detail P&L is the existing /reports/pnl page — redirect there.
export default async function StaffDetailPnlPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: '/reports/pnl', locale });
}
