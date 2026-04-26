import { getTranslations } from 'next-intl/server';
import { CashierWorkspace } from './cashier-workspace';
import { PermissionGuard } from '@/components/app/permission-guard';

/**
 * `/cashier` POS — server shell → client workspace.
 *
 * Keeping the page as an RSC so i18n metadata (title/subtitle) stays server-
 * rendered for SEO / PWA splash, while the heavy interactive logic lives in
 * the client component.
 *
 * Polish-4 (2026-04-24) — wrap the workspace in <PermissionGuard> keyed on
 * `pos.access`. Prior behaviour: the sidebar hid the cashier link from
 * finance (caiwu), but a finance user could still hit `/cashier` via direct
 * URL and get the full POS UI rendered. We now short-circuit to the shared
 * "权限不足" deny screen for roles that do not hold `pos.access` (currently:
 * finance and customer). Boss / manager / staff pass through unchanged.
 */
export default async function CashierPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cashier' });

  return (
    <PermissionGuard required="pos.access">
      <CashierWorkspace
        locale={locale as 'zh-CN' | 'en'}
        title={t('title')}
        subtitle={t('subtitle')}
      />
    </PermissionGuard>
  );
}
