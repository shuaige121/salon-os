/**
 * 404 hotfix (2026-04-24) — `/settings/roles` had no page; direct navigation
 * 404'd. Thin placeholder until Wave D lands the RBAC role editor. User CRUD
 * (where roles are assigned today) lives under `/settings/users`; this page
 * is the future home for role/permission definitions.
 */
import { getTranslations } from 'next-intl/server';
import { PlaceholderPage } from '@/components/app/placeholder-page';

export default async function SettingsRolesPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings.menu' });
  return (
    <PlaceholderPage
      title={t('roles')}
      agent="Wave D"
      backHref="/settings"
    />
  );
}
