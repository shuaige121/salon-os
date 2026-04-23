'use client';

import useSWR from 'swr';
import { Card, CardContent } from '@/components/ui/card';
import { PERFORMANCE_ROWS } from '@/lib/fixtures/reports/staff-reports';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';

async function fetch() { return PERFORMANCE_ROWS; }

export function PerformanceClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('performance', fetch);
  const data = rows ?? PERFORMANCE_ROWS;

  return (
    <div className="flex flex-col gap-4">
      {/* Mobile */}
      <div className="flex flex-col gap-2 md:hidden">
        {data.map((r) => (
          <Card key={r.staffId}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className={cn('flex size-8 items-center justify-center rounded-full font-bold text-sm', r.rank <= 3 ? 'bg-primary text-primary-foreground' : 'bg-accent text-foreground')}>
                    {r.rank}
                  </span>
                  <div>
                    <p className="font-medium">{r.staffName}</p>
                    <p className="text-xs text-foreground-soft">{r.storeName}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold tabular-nums">{formatCents(r.serviceRevenueCents)}</p>
                  <p className="text-xs text-foreground-soft">{r.txCount} 笔</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">排名</th>
                <th className="px-4 py-3 font-medium">员工</th>
                <th className="px-4 py-3 font-medium">门店</th>
                <th className="px-4 py-3 text-right font-medium">营收</th>
                <th className="px-4 py-3 text-right font-medium">笔数</th>
                <th className="px-4 py-3 text-right font-medium">均价</th>
                <th className="px-4 py-3 text-right font-medium">佣金</th>
                <th className="px-4 py-3 text-right font-medium">出勤率</th>
                <th className="px-4 py-3 text-right font-medium">排名变化</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.staffId} className={cn('border-b border-border/50 hover:bg-accent/40', r.rank <= 3 && 'bg-[color-mix(in_oklch,var(--color-primary)_5%,var(--color-surface-elev))]')}>
                  <td className="px-4 py-2.5">
                    <span className={cn('inline-flex size-7 items-center justify-center rounded-full text-xs font-bold', r.rank <= 3 ? 'bg-primary text-primary-foreground' : 'bg-accent text-foreground')}>
                      {r.rank}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-medium">{r.staffName}</td>
                  <td className="px-4 py-2.5 text-foreground-soft">{r.storeName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.serviceRevenueCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.txCount)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.avgTicketCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">{formatCents(r.commissionCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.attendancePct}%</td>
                  <td className={cn('px-4 py-2.5 text-right font-mono tabular-nums', r.delta > 0 ? 'text-success' : r.delta < 0 ? 'text-danger' : 'text-foreground-soft')}>
                    {r.delta > 0 ? `↑${r.delta}` : r.delta < 0 ? `↓${Math.abs(r.delta)}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
