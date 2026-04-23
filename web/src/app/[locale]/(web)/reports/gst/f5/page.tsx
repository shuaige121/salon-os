import { getTranslations } from 'next-intl/server';
import { F5Client } from './f5-client';

export default async function GstF5Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.gst' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('f5.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('f5.subtitle')}</p>
      <F5Client locale={locale} />
    </div>
  );
}
