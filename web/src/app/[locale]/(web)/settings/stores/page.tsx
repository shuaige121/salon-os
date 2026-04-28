import { getTranslations } from 'next-intl/server';
import { StoresClient } from '@/components/settings/stores-client';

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
      <StoresClient />
    </div>
  );
}
