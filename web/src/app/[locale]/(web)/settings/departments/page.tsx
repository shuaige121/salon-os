import { getTranslations } from 'next-intl/server';
import { DepartmentsClient } from '@/components/settings/departments-client';
import { DEPARTMENT_FIXTURES } from '@/lib/fixtures/settings';

export default async function DepartmentsSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.departments')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('departmentsSubtitle')}</p>
      </div>
      <DepartmentsClient departments={DEPARTMENT_FIXTURES} />
    </div>
  );
}
