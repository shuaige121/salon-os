import { getTranslations } from 'next-intl/server';
import { MonthlyPnlClient } from './monthly-pnl-client';

export default async function MonthlyPnlPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.pnl' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('monthly.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('monthly.subtitle')}</p>
      <MonthlyPnlClient locale={locale} />
    </div>
  );
}
