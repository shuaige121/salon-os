import { getTranslations } from 'next-intl/server';
import { ThresholdsClient } from '@/components/settings/thresholds-client';

export default async function ThresholdsSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.thresholds')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('thresholdsSubtitle')}</p>
      </div>
      <ThresholdsClient />
    </div>
  );
}
