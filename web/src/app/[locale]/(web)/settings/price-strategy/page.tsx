import { getTranslations } from 'next-intl/server';
import { PriceStrategyClient } from '@/components/settings/price-strategy-client';
import { PRICE_STRATEGY_FIXTURES } from '@/lib/fixtures/settings';

export default async function PriceStrategyPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.priceStrategy')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('priceStrategySubtitle')}</p>
      </div>
      <PriceStrategyClient strategies={PRICE_STRATEGY_FIXTURES} />
    </div>
  );
}
