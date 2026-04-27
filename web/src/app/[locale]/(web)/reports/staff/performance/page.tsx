import { getTranslations } from 'next-intl/server';
import { PerformanceClient } from './performance-client';

export default async function PerformancePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.staff' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('performance.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('performance.subtitle')}</p>
      <PerformanceClient locale={locale} />
    </div>
  );
}
