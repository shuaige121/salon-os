import { getTranslations } from 'next-intl/server';
import { TimesCardPage } from './times-card-client';

export default async function Page({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'schemes.timesCard' });
  return (
    <TimesCardPage
      locale={locale as 'zh-CN' | 'en'}
      title={t('title')}
      subtitle={t('subtitle')}
    />
  );
}
