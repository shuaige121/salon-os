import { getTranslations } from 'next-intl/server';
import { GstClient } from './gst-client';

export default async function GstPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.gst' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('title')}</h2>
      <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      <GstClient locale={locale} />
    </div>
  );
}
