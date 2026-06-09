import { ClockClient } from '@/components/app/clock/clock-client';
import { mockAttendance } from '@/lib/fixtures/staff';
import { STAFF_FIXTURES } from '@/lib/fixtures/staff.server';

/**
 * /m/clock — employee handheld PWA (ATTENDANCE-DESIGN §10.2).
 *
 * Real app will read the session / employee record server-side; for MVP we
 * seed with the first fixture so the happy path always has a name to greet.
 *
 * Soft enforcement: even when the mock API flags the punch, UI stays green.
 */
export default async function ClockPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const me = STAFF_FIXTURES[0]!; // TODO(C-B1): read from session /me
  const punches = mockAttendance(me, 30);
  const history = punches.map((p) => ({
    date: p.date,
    clockIn: p.clockIn ?? '—',
    clockOut: p.clockOut
  }));

  return <ClockClient employeeName={me.name} locale={locale} history={history} />;
}
