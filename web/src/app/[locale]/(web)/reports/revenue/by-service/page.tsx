import { getTranslations } from 'next-intl/server';
import { RevenueByServiceClient } from './by-service-client';

export default async function RevenueByServicePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.revenue' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('byService.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('byService.subtitle')}</p>
      <RevenueByServiceClient locale={locale} />
    </div>
  );
}
