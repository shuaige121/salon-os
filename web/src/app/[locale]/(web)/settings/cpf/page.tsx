import { getTranslations } from 'next-intl/server';
import { CPF_SETTINGS, SDL_SETTINGS, FWL_RATES } from '@/lib/fixtures/settings';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatBps } from '@/lib/money';
import { formatCents } from '@/lib/money';

export default async function CpfSettingsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl italic">{t('menu.cpf')}</h2>
        <p className="mt-1 text-sm text-foreground-soft">{t('cpfSubtitle')}</p>
      </div>

      {/* CPF */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">CPF 缴纳率</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="rounded-lg border shadow-sm">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-primary">
                {formatBps(CPF_SETTINGS.employer_rate_bps)}
              </p>
              <p className="mt-1 text-xs text-foreground-soft">雇主缴纳率</p>
            </CardContent>
          </Card>
          <Card className="rounded-lg border shadow-sm">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {formatBps(CPF_SETTINGS.employee_rate_bps)}
              </p>
              <p className="mt-1 text-xs text-foreground-soft">员工缴纳率</p>
            </CardContent>
          </Card>
          <Card className="rounded-lg border shadow-sm">
            <CardContent className="p-4 text-center">
              <p className="text-lg font-bold tabular-nums text-foreground">
                {formatCents(CPF_SETTINGS.ordinary_wage_ceiling_cents)}/月
              </p>
              <p className="mt-1 text-xs text-foreground-soft">OW 上限</p>
            </CardContent>
          </Card>
          <Card className="rounded-lg border shadow-sm">
            <CardContent className="p-4 text-center">
              <p className="text-lg font-bold tabular-nums text-foreground">
                {formatCents(CPF_SETTINGS.additional_wage_ceiling_cents)}/年
              </p>
              <p className="mt-1 text-xs text-foreground-soft">AW 上限</p>
            </CardContent>
          </Card>
        </div>
        <p className="text-xs text-muted-foreground">{CPF_SETTINGS.note}</p>
      </div>

      {/* SDL */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">SDL 技能发展税</h3>
        <Card className="rounded-lg border shadow-sm">
          <CardContent className="flex items-center gap-6 p-4">
            <div className="text-center">
              <p className="text-2xl font-bold tabular-nums text-primary">
                {formatBps(SDL_SETTINGS.rate_bps)}
              </p>
              <p className="text-xs text-foreground-soft">税率</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {formatCents(SDL_SETTINGS.min_monthly_cents)}/月
              </p>
              <p className="text-xs text-foreground-soft">最低收费</p>
            </div>
            <p className="text-xs text-muted-foreground">{SDL_SETTINGS.note}</p>
          </CardContent>
        </Card>
      </div>

      {/* FWL */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">FWL 外劳税（MOM）</h3>
        <div className="rounded-lg border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-accent/50">
              <tr>
                <th className="px-4 py-2 text-left font-medium text-xs uppercase tracking-wide">准证</th>
                <th className="px-4 py-2 text-left font-medium text-xs uppercase tracking-wide">级别</th>
                <th className="px-4 py-2 text-right font-medium text-xs uppercase tracking-wide">月 Levy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {FWL_RATES.map((r) => (
                <tr key={r.tier} className="hover:bg-accent/30">
                  <td className="px-4 py-2 font-mono text-xs">{r.pass_type}</td>
                  <td className="px-4 py-2 text-foreground-soft">{r.tier_label}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {r.monthly_levy_cents > 0 ? (
                      <Badge variant="outline" className="text-xs">
                        {formatCents(r.monthly_levy_cents)}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">$0</span>
                    )}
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
