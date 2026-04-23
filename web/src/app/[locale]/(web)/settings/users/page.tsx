import { getTranslations } from 'next-intl/server';
import { UsersClient } from '@/components/settings/users-client';
import { USER_FIXTURES } from '@/lib/fixtures/settings';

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
      <UsersClient users={USER_FIXTURES} />
    </div>
  );
}
