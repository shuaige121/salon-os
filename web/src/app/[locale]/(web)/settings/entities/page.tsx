import { getTranslations } from 'next-intl/server';
import { EntitiesClient } from '@/components/settings/entities-client';
import { ENTITY_FIXTURES } from '@/lib/fixtures/settings';

export default async function EntitiesSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.entities')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('entitiesSubtitle')}</p>
      </div>
      <EntitiesClient entities={ENTITY_FIXTURES} />
    </div>
  );
}
