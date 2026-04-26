/**
 * 404 hotfix (2026-04-24) — `/settings/rates` had no page; direct navigation
 * 404'd. Thin placeholder ("敬请期待") so the route resolves while Wave D
 * fills in the commission / service-rate management UI. No back-end wiring.
 */
import { getTranslations } from 'next-intl/server';
import { PlaceholderPage } from '@/components/app/placeholder-page';

export default async function SettingsRatesPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings.menu' });
  return (
    <PlaceholderPage
      title={t('rates')}
      agent="Wave D"
      backHref="/settings"
    />
  );
}
