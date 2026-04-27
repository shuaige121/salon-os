import { getTranslations } from 'next-intl/server';
import { RetentionClient } from './retention-client';

export default async function RetentionPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.customers' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('retention.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('retention.subtitle')}</p>
      <RetentionClient locale={locale} />
    </div>
  );
}
