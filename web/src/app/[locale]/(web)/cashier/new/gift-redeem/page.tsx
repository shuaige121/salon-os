import { getTranslations } from 'next-intl/server';
import { GiftRedeemClient } from './gift-redeem-client';

/**
 * /cashier/new/gift-redeem — RSC shell.
 *
 * Staff enters a gift redemption code (format GFT-XXXXXX). The system looks
 * it up, validates status + stock, then records the redemption and decrements
 * stock (fixture mock; no API call).
 *
 * Gift redemptions are not monetary discounts — they deduct member points and
 * trigger fulfilment of a physical gift item. No SGD discount is applied.
 */
export default async function GiftRedeemPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cashier.giftRedeem' });

  return (
    <main className="mx-auto max-w-lg px-4 py-6">
      <header className="mb-6 space-y-1">
        <h1 className="font-serif text-3xl italic text-foreground">
          {t('title')}
        </h1>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </header>

      <GiftRedeemClient locale={locale as 'zh-CN' | 'en'} />
    </main>
  );
}
