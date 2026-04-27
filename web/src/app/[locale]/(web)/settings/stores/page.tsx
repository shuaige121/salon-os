import { getTranslations } from 'next-intl/server';
import { StoresClient } from '@/components/settings/stores-client';
import { STORE_FIXTURES } from '@/lib/fixtures/stores';
import { ENTITY_FIXTURES } from '@/lib/fixtures/settings';

export default async function StoresSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.stores')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('storesSubtitle')}</p>
      </div>
      <StoresClient
        stores={STORE_FIXTURES}
        entities={ENTITY_FIXTURES.map((e) => ({ id: e.id, name: e.name, uen: e.uen }))}
      />
    </div>
  );
}
