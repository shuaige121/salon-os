import { getTranslations } from 'next-intl/server';
import { CouponPage } from './coupon-client';

export default async function Page({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'schemes.coupon' });
  return (
    <CouponPage
      locale={locale as 'zh-CN' | 'en'}
      title={t('title')}
      subtitle={t('subtitle')}
    />
  );
}
