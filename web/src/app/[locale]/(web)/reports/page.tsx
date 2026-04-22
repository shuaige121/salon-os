import { getTranslations } from 'next-intl/server';
import { PlaceholderPage } from '@/components/app/placeholder-page';

export default async function ReportsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'nav' });
  return <PlaceholderPage title={t('reports')} agent="A5" />;
}
