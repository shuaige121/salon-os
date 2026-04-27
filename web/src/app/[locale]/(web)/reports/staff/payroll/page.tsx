import { getTranslations } from 'next-intl/server';
import { PayrollReportClient } from './payroll-report-client';

export default async function PayrollReportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.staff' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('payroll.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('payroll.subtitle')}</p>
      <PayrollReportClient locale={locale} />
    </div>
  );
}
