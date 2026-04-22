import { getTranslations } from 'next-intl/server';
import { IntegralPage } from './integral-client';

export default async function Page({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'schemes.integral' });
  return (
    <IntegralPage
      locale={locale as 'zh-CN' | 'en'}
      title={t('title')}
      subtitle={t('subtitle')}
    />
  );
}
