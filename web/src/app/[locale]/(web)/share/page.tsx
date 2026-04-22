import { getTranslations } from 'next-intl/server';
import { PlaceholderPage } from '@/components/app/placeholder-page';

export default async function SharePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'nav' });
  return <PlaceholderPage title={t('share')} agent="A5" />;
}
