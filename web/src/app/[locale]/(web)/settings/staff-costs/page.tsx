import { getTranslations } from 'next-intl/server';
import { SYS_SETTINGS, FWL_RATES } from '@/lib/fixtures/settings';
import { Card, CardContent } from '@/components/ui/card';
import { formatCents, formatBps } from '@/lib/money';

export default async function StaffCostsSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.staffCosts')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('staffCostsSubtitle')}</p>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">默认成本参数</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Card className="rounded-lg border shadow-sm">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-primary">
                {formatCents(SYS_SETTINGS.store_rent_overhead_cents)}
              </p>
              <p className="mt-1 text-xs text-foreground-soft">店租分摊/人/月</p>
            </CardContent>
          </Card>
          <Card className="rounded-lg border shadow-sm">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {formatBps(SYS_SETTINGS.cpf_employer_rate_bps)}
              </p>
              <p className="mt-1 text-xs text-foreground-soft">CPF 雇主 (SG/PR)</p>
            </CardContent>
          </Card>
          <Card className="rounded-lg border shadow-sm">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {formatBps(SYS_SETTINGS.sdl_rate_bps)}
              </p>
              <p className="mt-1 text-xs text-foreground-soft">SDL 技能税</p>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          默认未知薪资
        </h3>
        <Card className="rounded-lg border shadow-sm">
          <CardContent className="p-4">
            <p className="tabular-nums text-2xl font-bold text-foreground">$2,000 / 月</p>
            <p className="mt-1 text-sm text-foreground-soft">
              员工无薪资记录时使用此默认值（BUSINESS-RULES §默认值）
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          FWL 参考
        </h3>
        <div className="rounded-lg border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-accent/50">
              <tr>
                <th className="px-4 py-2 text-left text-xs uppercase tracking-wide font-medium">准证</th>
                <th className="px-4 py-2 text-left text-xs uppercase tracking-wide font-medium">级别</th>
                <th className="px-4 py-2 text-right text-xs uppercase tracking-wide font-medium">月 Levy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {FWL_RATES.map((r) => (
                <tr key={r.tier} className="hover:bg-accent/30">
                  <td className="px-4 py-2 font-mono text-xs">{r.pass_type}</td>
                  <td className="px-4 py-2 text-foreground-soft text-xs">{r.tier_label}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-sm">
                    {r.monthly_levy_cents > 0 ? formatCents(r.monthly_levy_cents) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
