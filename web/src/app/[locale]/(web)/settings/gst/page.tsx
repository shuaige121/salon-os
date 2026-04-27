import { getTranslations } from 'next-intl/server';
import { GstClient } from '@/components/settings/gst-client';
import { GST_HISTORY, ENTITY_FIXTURES } from '@/lib/fixtures/settings';

export default async function GstSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.gst')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('gstSubtitle')}</p>
      </div>
      <GstClient
        history={GST_HISTORY}
        entities={ENTITY_FIXTURES.map((e) => ({ id: e.id, name: e.name }))}
      />
    </div>
  );
}
