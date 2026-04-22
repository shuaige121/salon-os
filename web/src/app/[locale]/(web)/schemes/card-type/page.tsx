import { getTranslations } from 'next-intl/server';
import { CardTypePage } from './card-type-client';

export default async function Page({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'schemes.cardType' });
  return (
    <CardTypePage
      locale={locale as 'zh-CN' | 'en'}
      title={t('title')}
      subtitle={t('subtitle')}
    />
  );
}
