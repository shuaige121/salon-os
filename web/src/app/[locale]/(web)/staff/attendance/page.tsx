import { getTranslations } from 'next-intl/server';
import { AttendanceBoardClient } from '@/components/app/staff/attendance-board-client';
import { mockAttendance } from '@/lib/fixtures/staff';
import { STAFF_FIXTURES } from '@/lib/fixtures/staff.server';
import { STORE_FIXTURES } from '@/lib/fixtures/stores';

/**
 * /staff/attendance — Manager flagged board (ATTENDANCE-DESIGN §10.3).
 *
 * Same soft-enforcement surface employees never see: we show every punch,
 * bias-default to "flagged" tab, and surface the raw signals_json behind a
 * Dialog. Real query lives on the Hono side in C-B1 (`/attendance/flagged`).
 */
export default async function StaffAttendanceBoardPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'staff.attendanceBoard' });

  // Flatten every employee's last 30 days of mock punches into one board.
  // Boss / finance / manager all hit the same fixture set; real RBAC is Phase 3.
  const storeNameById = new Map<string, string>();
  for (const s of STORE_FIXTURES) storeNameById.set(s.id, s.name);

  const rows = STAFF_FIXTURES.flatMap((e) =>
    mockAttendance(e, 30).map((p) => ({
      ...p,
      employeeName: e.name,
      storeName: storeNameById.get(p.storeId) ?? '—'
    }))
  )
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 200);

  return (
    <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <h1 className="font-display text-4xl italic text-foreground lg:text-5xl">
          {t('title')}
        </h1>
        <p className="text-foreground-soft">{t('subtitle')}</p>
      </header>
      <AttendanceBoardClient rows={rows} />
    </div>
  );
}
