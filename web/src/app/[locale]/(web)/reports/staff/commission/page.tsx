import { getTranslations } from 'next-intl/server';
import { CommissionClient } from './commission-client';

export default async function CommissionPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.staff' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('commission.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('commission.subtitle')}</p>
      <CommissionClient locale={locale} />
    </div>
  );
}
