import { getTranslations } from 'next-intl/server';
import { SettingsSubmenu } from '@/components/settings/settings-submenu';
import { PermissionGuard } from '@/components/app/permission-guard';

/**
 * Settings layout.
 *
 * Polish-5 (2026-04-24) — wrapped with <PermissionGuard required="settings.view">.
 * Previously staff / manager personas saw the settings shell + submenu even
 * when the backend 403'd their list queries, producing "ROLE_FORBIDDEN"
 * cards. Route-level guard now hides the shell entirely unless the caller
 * owns at least the settings entry key. Sub-pages keep their own specific
 * checks (e.g. `settings.users`, `settings.entities`) for finer-grained
 * gating inside the layout.
 */
export default async function SettingsLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <PermissionGuard required="settings.view">
      <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
        <header className="space-y-2">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('title')}
          </h1>
          <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
        </header>
        <div className="flex flex-col gap-6 lg:flex-row">
          <SettingsSubmenu />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </PermissionGuard>
  );
}
