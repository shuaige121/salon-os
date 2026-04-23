import { getTranslations } from 'next-intl/server';
import { AttendanceReportClient } from './attendance-report-client';

export default async function AttendanceReportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports.staff' });
  return (
    <div className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{t('attendance.title')}</h2>
      <p className="text-sm text-foreground-soft">{t('attendance.subtitle')}</p>
      <AttendanceReportClient locale={locale} />
    </div>
  );
}
