import { getTranslations } from 'next-intl/server';
import { UsersClient } from '@/components/settings/users-client';

// P5-B4 — this page previously passed `USER_FIXTURES` into UsersClient so
// the UI rendered the 8-row mock table. The USER_FIXTURES import has been
// removed: UsersClient is now self-contained, backed by TanStack Query
// against `/api/users`. The server page collapses to the header + the
// client root.

export default async function UsersSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.users')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('usersSubtitle')}</p>
      </div>
      <UsersClient />
    </div>
  );
}
