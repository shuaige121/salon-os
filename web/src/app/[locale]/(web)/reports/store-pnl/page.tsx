import { getTranslations } from 'next-intl/server';
import { StorePnlClient } from './store-pnl-client';

export default async function StorePnlPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.storePnl' });
  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-1">
        <h2 className="font-serif text-2xl text-foreground">{t('title')}</h2>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </section>
      <StorePnlClient locale={locale} />
    </div>
  );
}
