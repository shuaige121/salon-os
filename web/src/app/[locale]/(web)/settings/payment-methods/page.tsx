import { getTranslations } from 'next-intl/server';
import { PaymentMethodsClient } from '@/components/settings/payment-methods-client';
import { PAYMENT_METHOD_FIXTURES } from '@/lib/fixtures/settings';

export default async function PaymentMethodsSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.paymentMethods')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('paymentMethodsSubtitle')}</p>
      </div>
      <PaymentMethodsClient methods={PAYMENT_METHOD_FIXTURES} />
    </div>
  );
}
