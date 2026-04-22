import { getTranslations } from 'next-intl/server';
import { PlaceholderPage } from '@/components/app/placeholder-page';

export default async function CashierPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cashier' });
  return <PlaceholderPage title={t('title')} agent="A2" />;
}
