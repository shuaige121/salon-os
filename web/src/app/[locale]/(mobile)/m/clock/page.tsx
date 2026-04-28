import { ClockClient } from '@/components/app/clock/clock-client';
import { getServerSession } from '@/lib/auth/server-session';

/**
 * /m/clock — employee handheld PWA (ATTENDANCE-DESIGN §10.2).
 *
 * Soft enforcement: even when the API flags the punch, UI stays green while
 * managers see anomalies in the attendance review surface.
 */
export default async function ClockPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ ticket?: string | string[] }>;
}) {
  const { locale } = await params;
  const session = await getServerSession();
  const search = await searchParams;
  const ticket = Array.isArray(search?.ticket) ? search?.ticket[0] : search?.ticket;

  return (
    <ClockClient
      employeeName={session.name ?? (locale === 'zh-CN' ? '员工' : 'Staff')}
      locale={locale}
      history={[]}
      initialTicket={ticket ?? null}
    />
  );
}
