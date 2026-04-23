'use client';

import useSWR from 'swr';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PAYROLL_ROWS } from '@/lib/fixtures/reports/staff-reports';
import { formatCents } from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';

async function fetch() { return PAYROLL_ROWS; }

const STATUS_LABELS: Record<string, string> = { draft: '草稿', approved: '已审批', paid: '已发放' };
const STATUS_VARIANT: Record<string, 'default' | 'success' | 'outline'> = {
  draft: 'outline',
  approved: 'default',
  paid: 'success'
};
const NAT_LABELS: Record<string, string> = { SGP: '🇸🇬', MYS: '🇲🇾', CHN: '🇨🇳', other: '—' };

export function PayrollReportClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('payroll-report', fetch);
  const data = rows ?? PAYROLL_ROWS;

  const totalGross = data.reduce((s, r) => s + r.grossCents, 0);
  const totalNet = data.reduce((s, r) => s + r.netCents, 0);
  const totalCost = data.reduce((s, r) => s + r.totalCostCents, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">应付工资</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(totalGross)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">实发工资</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(totalNet)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">雇主总成本</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-danger">{formatCents(totalCost)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Mobile */}
      <div className="flex flex-col gap-2 md:hidden">
        {data.map((r) => (
          <Card key={r.staffId}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium">{NAT_LABELS[r.nationality] ?? ''} {r.staffName}</p>
                  <p className="text-xs text-foreground-soft">{r.storeName}</p>
                </div>
                <div className="text-right space-y-1">
                  <p className="font-mono font-semibold tabular-nums">实发 {formatCents(r.netCents)}</p>
                  <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-foreground-soft">
                <span>底薪 {formatCents(r.baseCents)}</span>
                <span>佣金 {formatCents(r.commissionReleasedCents)}</span>
                {r.cpfEmployeeCents > 0 && <span>CPF员工 -{formatCents(r.cpfEmployeeCents)}</span>}
                {r.fwlCents > 0 && <span>FWL {formatCents(r.fwlCents)}</span>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">员工</th>
                  <th className="px-4 py-3 font-medium">门店</th>
                  <th className="px-4 py-3 text-right font-medium">底薪</th>
                  <th className="px-4 py-3 text-right font-medium">佣金</th>
                  <th className="px-4 py-3 text-right font-medium">应付</th>
                  <th className="px-4 py-3 text-right font-medium">CPF员工</th>
                  <th className="px-4 py-3 text-right font-medium">实发</th>
                  <th className="px-4 py-3 text-right font-medium">CPF雇主</th>
                  <th className="px-4 py-3 text-right font-medium">FWL</th>
                  <th className="px-4 py-3 text-right font-medium">总成本</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.staffId} className="border-b border-border/50 hover:bg-accent/40">
                    <td className="px-4 py-2.5 font-medium">{NAT_LABELS[r.nationality] ?? ''} {r.staffName}</td>
                    <td className="px-4 py-2.5 text-foreground-soft">{r.storeName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.baseCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.commissionReleasedCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatCents(r.grossCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{r.cpfEmployeeCents > 0 ? formatCents(r.cpfEmployeeCents) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">{formatCents(r.netCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{r.cpfEmployerCents > 0 ? formatCents(r.cpfEmployerCents) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{r.fwlCents > 0 ? formatCents(r.fwlCents) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatCents(r.totalCostCents)}</td>
                    <td className="px-4 py-2.5"><Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABELS[r.status]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
