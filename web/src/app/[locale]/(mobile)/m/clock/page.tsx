import { ClockClient } from '@/components/app/clock/clock-client';
import { mockAttendance, STAFF_FIXTURES } from '@/lib/fixtures/staff';
import { getServerSession } from '@/lib/auth/server-session';

/**
 * /m/clock — employee handheld PWA (ATTENDANCE-DESIGN §10.2).
 *
 * Employee name now comes from the real session: the edge middleware forwards
 * the decoded JWT display name as `x-user-name`, which `getServerSession()`
 * surfaces as `session.name`. We greet with that real name when present and
 * only fall back to the first staff fixture (for the seed/greeting) when the
 * header is missing (e.g. middleware not covering this path in local dev).
 *
 * The clock-in history is still seeded from `mockAttendance` — there's no
 * per-staff attendance feed wired into this page yet; that stays a fixture.
 *
 * Soft enforcement: even when the API flags the punch, UI stays green.
 */
export default async function ClockPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getServerSession();
  // Fixture only used as the seed for mock history + greeting fallback.
  const fixtureMe = STAFF_FIXTURES[0]!;
  const employeeName = session.name ?? fixtureMe.name;
  const punches = mockAttendance(fixtureMe, 30);
  const history = punches.map((p) => ({
    date: p.date,
    clockIn: p.clockIn ?? '—',
    clockOut: p.clockOut
  }));

  return <ClockClient employeeName={employeeName} locale={locale} history={history} />;
}
