import { getTranslations } from 'next-intl/server';
import { StatsGrid } from './stats-grid';
import { getServerSession } from '@/lib/auth/server-session';
import { StaffHome } from '@/components/dashboard/staff-home';

/**
 * D1 · Dashboard page — live stats from `/api/stats`.
 *
 * Server Component for the header + shell (so next-intl resolves locale
 * server-side), with a client `<StatsGrid/>` for the live data tiles. The
 * split keeps LCP fast: the page streams the header + layout immediately
 * while React Query fetches the stats on the client.
 *
 * Note: the legacy `MOCK_STATS` fixture that used to live in this file has
 * been removed now that D1 ships real data. See
 * `app/[locale]/(web)/dashboard/stats-grid.tsx` for the live implementation.
 *
 * P5-A2 · The greeting used to render `greetingNamed({name:'Joe'})` no
 * matter who was logged in. Now we read the middleware-forwarded
 * `x-user-name` header through `getServerSession()` and pass the real
 * display name in. When the header is missing (dev flows that skip the
 * middleware or a pre-P5-A2 cookie still in flight), we fall back to the
 * generic `greeting` key instead of fabricating a "Joe" default — silently
 * showing the wrong name is worse than a generic greeting.
 *
 * Wave X3 (2026-04-24) · Staff-role hostile-UX fix. Walker evidence
 * (yuangong persona) showed staff landing on `/dashboard` which called
 * `useStats` → `/api/stats` → 403 ROLE_FORBIDDEN → rendered a red
 * "无法加载数据" error card. Root cause: `stats:read` role allowlist is
 * `[boss, finance, manager]` so staff can never see stats by design. Fix:
 * branch by role — staff see <StaffHome/> with POS / profile / clock
 * shortcuts and fire zero API calls. Non-staff keep the StatsGrid path
 * unchanged.
 */

export default async function DashboardPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getServerSession();

  // Wave X3 — staff-specific render. StaffHome is a Server Component that
  // resolves translations itself so we don't need to pre-compute the
  // greeting / date here for the staff branch.
  if (session.role === 'staff') {
    return <StaffHome session={session} locale={locale} />;
  }

  const t = await getTranslations({ locale, namespace: 'dashboard' });
  const dateFmt = new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'full',
    timeZone: 'Asia/Singapore'
  });
  const today = dateFmt.format(new Date());
  const greeting = session.name
    ? t('greetingNamed', { name: session.name })
    : t('greeting');

  return (
    <div className="flex flex-col gap-8 px-4 py-8 lg:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-4xl italic text-foreground lg:text-5xl">
          {greeting}
        </h1>
        <p className="text-foreground-soft">
          {t('subtitle', { date: today })}
        </p>
      </header>

      <StatsGrid locale={locale} />

      {/*
       * Polish-6a (2026-04-24) — removed the "Next up · D2-D5 agents will
       * land here" dev placeholder card. D2-D5 all shipped and are live
       * (members / bills / reports / staff). The placeholder was left over
       * from the D1 baseline and confused ops walkthroughs because it made
       * the dashboard look half-built. Kept as a comment so the old copy is
       * traceable in git history without re-rendering.
       */}
    </div>
  );
}
