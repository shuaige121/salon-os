import { getTranslations } from 'next-intl/server';
import { Ir8aClient } from './ir8a-client';

export default async function Ir8aPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.compliance' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('ir8a.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('ir8a.subtitle')}</p>
      <Ir8aClient locale={locale} />
    </div>
  );
}
