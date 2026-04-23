import { getTranslations } from 'next-intl/server';
import { CouponRedeemClient } from './coupon-redeem-client';

/**
 * /cashier/new/coupon-redeem — RSC shell.
 *
 * Staff enters a coupon code (format CPN-XXXXXX) and the system looks it up,
 * validates status + threshold, then shows the discount preview. On confirm
 * the coupon is applied to the current order (fixture mock; no API call).
 */
export default async function CouponRedeemPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cashier.couponRedeem' });

  return (
    <main className="mx-auto max-w-lg px-4 py-6">
      <header className="mb-6 space-y-1">
        <h1 className="font-serif text-3xl italic text-foreground">
          {t('title')}
        </h1>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </header>

      <CouponRedeemClient locale={locale as 'zh-CN' | 'en'} />
    </main>
  );
}
