import { getTranslations } from 'next-intl/server';
import { RevenueByStoreClient } from './by-store-client';

export default async function RevenueByStorePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.revenue' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('byStore.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('byStore.subtitle')}</p>
      <RevenueByStoreClient locale={locale} />
    </div>
  );
}
