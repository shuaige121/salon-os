import { getTranslations } from 'next-intl/server';
import { PayrollClient } from '@/components/settings/payroll-client';
import { SYS_SETTINGS } from '@/lib/fixtures/settings';

export default async function PayrollSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.payroll')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('payrollSubtitle')}</p>
      </div>
      <PayrollClient cycleDay={SYS_SETTINGS.payroll_cycle_day} />
    </div>
  );
}
