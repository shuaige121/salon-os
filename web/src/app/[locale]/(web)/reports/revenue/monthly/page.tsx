import { getTranslations } from 'next-intl/server';
import { MonthlyRevenueClient } from './monthly-client';

export default async function MonthlyRevenuePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.revenue' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('monthly.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('monthly.subtitle')}</p>
      <MonthlyRevenueClient locale={locale} />
    </div>
  );
}
