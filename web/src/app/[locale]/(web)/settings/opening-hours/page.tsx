import { getTranslations } from 'next-intl/server';
import { OpeningHoursClient } from '@/components/settings/opening-hours-client';
import { DEFAULT_WEEKLY_HOURS } from '@/lib/fixtures/settings';

export default async function OpeningHoursSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.openingHours')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('openingHoursSubtitle')}</p>
      </div>
      <OpeningHoursClient defaultHours={DEFAULT_WEEKLY_HOURS} />
    </div>
  );
}
