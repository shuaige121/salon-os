import { getTranslations } from 'next-intl/server';
import { RevenueByStaffClient } from './by-staff-client';

export default async function RevenueByStaffPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.revenue' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('byStaff.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('byStaff.subtitle')}</p>
      <RevenueByStaffClient locale={locale} />
    </div>
  );
}
