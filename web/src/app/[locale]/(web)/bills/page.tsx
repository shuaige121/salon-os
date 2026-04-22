import { getTranslations } from 'next-intl/server';
import { BillsClient } from './bills-client';

export default async function BillsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'bills' });
  return (
    <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
          {t('title')}
        </h1>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </header>
      <BillsClient locale={locale} />
    </div>
  );
}
