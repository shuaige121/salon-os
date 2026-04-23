import { getTranslations } from 'next-intl/server';
import { PaymentMethodsClient } from './payment-methods-client';

export default async function PaymentMethodsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.revenue' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('paymentMethods.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('paymentMethods.subtitle')}</p>
      <PaymentMethodsClient locale={locale} />
    </div>
  );
}
