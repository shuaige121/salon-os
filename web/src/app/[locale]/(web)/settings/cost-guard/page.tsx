import { getTranslations } from 'next-intl/server';
import { CostGuardClient } from '@/components/settings/cost-guard-client';
import { SYS_SETTINGS } from '@/lib/fixtures/settings';

export default async function CostGuardPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.costGuard')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('costGuardSubtitle')}</p>
      </div>
      <CostGuardClient budgetAlertCents={SYS_SETTINGS.budget_alert_threshold_cents} />
    </div>
  );
}
