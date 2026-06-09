'use client';

import { useTranslations } from 'next-intl';
import { getCommissionConfig, type ClientEmployee } from '@/lib/fixtures/staff';
import { formatCents } from '@/lib/money';

export function CommissionPanel({
  employee,
  locale
}: {
  employee: ClientEmployee;
  locale: string;
}) {
  const t = useTranslations('staff.detail.commission');
  const moneyLocale = locale === 'zh-CN' ? 'zh-SG' : 'en-SG';
  const config = getCommissionConfig(employee.commissionConfigId);

  if (!config) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface/40 p-8 text-center text-sm text-muted-foreground">
        —
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border border-border bg-surface-elev p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">{config.name}</h3>
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('role')}: {config.roleHint}
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <RateRow label={t('member')} rate={config.memberRate} />
          <RateRow label={t('walkIn')} rate={config.walkInRate} />
        </div>
      </div>

      <div className="rounded-lg border border-border bg-surface-elev p-5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('tiers')}
        </h4>
        <ul className="mt-3 space-y-2 text-sm">
          {config.tiers.map((tier, i) => (
            <li key={i} className="flex items-center justify-between font-mono tabular-nums">
              <span>
                {t('tier')} {formatCents(tier.thresholdCents, moneyLocale)}
              </span>
              <span>
                {t('bonus')} {Math.round(tier.bonusRate * 1000) / 10}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RateRow({ label, rate }: { label: string; rate: number }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border bg-surface/50 px-4 py-3">
      <span className="text-sm text-foreground-soft">{label}</span>
      <span className="font-mono text-lg font-semibold tabular-nums">
        {Math.round(rate * 1000) / 10}%
      </span>
    </div>
  );
}
