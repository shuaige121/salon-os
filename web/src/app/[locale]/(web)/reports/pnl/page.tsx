import { getTranslations } from 'next-intl/server';
import { PnlClient } from './pnl-client';

export default async function PnlPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.pnl' });
  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-1">
        <h2 className="font-serif text-2xl text-foreground">{t('title')}</h2>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </section>
      <PnlClient locale={locale} />
    </div>
  );
}
