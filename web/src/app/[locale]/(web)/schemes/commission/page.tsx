import { getTranslations } from 'next-intl/server';
import { CommissionPage } from './commission-client';

export default async function Page({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'schemes.commission' });
  return (
    <CommissionPage
      locale={locale as 'zh-CN' | 'en'}
      title={t('title')}
      subtitle={t('subtitle')}
    />
  );
}
