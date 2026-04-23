import { getTranslations } from 'next-intl/server';
import { DiscountTiersClient } from '@/components/settings/discount-tiers-client';
import { DISCOUNT_TIER_FIXTURES } from '@/lib/fixtures/settings';

export default async function DiscountTiersPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.discountTiers')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('discountTiersSubtitle')}</p>
      </div>
      <DiscountTiersClient tiers={DISCOUNT_TIER_FIXTURES} />
    </div>
  );
}
