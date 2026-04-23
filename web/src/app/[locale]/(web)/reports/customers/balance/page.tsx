import { getTranslations } from 'next-intl/server';
import { MemberBalanceClient } from './balance-client';

export default async function MemberBalancePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.customers' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('balance.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('balance.subtitle')}</p>
      <MemberBalanceClient locale={locale} />
    </div>
  );
}
