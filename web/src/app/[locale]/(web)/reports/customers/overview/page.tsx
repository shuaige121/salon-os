import { getTranslations } from 'next-intl/server';
import { CustomerOverviewClient } from './customer-overview-client';

export default async function CustomerOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.customers' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('overview.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('overview.subtitle')}</p>
      <CustomerOverviewClient locale={locale} />
    </div>
  );
}
