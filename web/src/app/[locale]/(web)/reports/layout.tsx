import { getTranslations } from 'next-intl/server';
import { ReportsSubmenu } from './reports-submenu';
import { PermissionGuard } from '@/components/app/permission-guard';

/**
 * Reports layout.
 *
 * Polish-5 (2026-04-24) — wrapped with <PermissionGuard required="reports.read">.
 * Pre-polish, every /reports/* page rendered the submenu + empty shell even
 * when the backend 403'd the data fetch, surfacing a "ROLE_FORBIDDEN" error
 * card that persona walkthroughs (staff / yuangong) flagged as confusing.
 * We now short-circuit to the shared "权限不足" deny screen before the submenu
 * paints, matching the pattern /admin/coupons already uses.
 */
export default async function ReportsLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reports' });
  return (
    <PermissionGuard required="reports.read">
      <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
        <header className="space-y-2">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('title')}
          </h1>
          <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
        </header>
        <div className="flex flex-col gap-6 lg:flex-row">
          <ReportsSubmenu />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </PermissionGuard>
  );
}
