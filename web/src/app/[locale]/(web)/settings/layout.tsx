import { getTranslations } from 'next-intl/server';
import { SettingsSubmenu } from '@/components/settings/settings-submenu';

export default async function SettingsLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
          {t('title')}
        </h1>
        <p className="text-sm text-foreground-soft">{t('subtitle')}</p>
      </header>
      <div className="flex flex-col gap-6 lg:flex-row">
        <SettingsSubmenu />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
