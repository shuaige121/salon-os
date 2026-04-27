import { getTranslations } from 'next-intl/server';
import { EntityPnlClient } from './entity-pnl-client';

export default async function EntityPnlPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.pnl' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('entity.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('entity.subtitle')}</p>
      <EntityPnlClient locale={locale} />
    </div>
  );
}
