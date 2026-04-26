import { getTranslations } from 'next-intl/server';
import { StaffAttendanceLiveClient } from './attendance-client';

/**
 * P5-C2 · /staff/attendance — replaces the mockAttendance fixture board with
 * a live view backed by `/api/reports/staff/attendance`.
 *
 * The previous implementation seeded 30-day fake punch rows from
 * `STAFF_FIXTURES` + `mockAttendance()`. That surface is preserved in git
 * history for Phase-3 revival when the WeCom/QR ingest lands. Until then,
 * this page queries the real attendance aggregate (scope-enforced) and
 * surfaces an explicit "data not yet available" banner when
 * `empty_source=true` — i.e. the `emp_attendance` table has no rows in
 * the range. That's the expected production state until P5-B4 attendance
 * ingest ships.
 */
export default async function StaffAttendanceBoardPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'staff.attendanceBoard' });

  return (
    <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <h1 className="font-display text-4xl italic text-foreground lg:text-5xl">
          {t('title')}
        </h1>
        <p className="text-foreground-soft">{t('subtitle')}</p>
      </header>
      <StaffAttendanceLiveClient />
    </div>
  );
}
