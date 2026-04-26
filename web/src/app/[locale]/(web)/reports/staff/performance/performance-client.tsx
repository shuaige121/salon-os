'use client';

/**
 * P5-C2 · Staff performance report — live `/api/reports/staff/performance`.
 *
 * Swapped from `PERFORMANCE_ROWS` fixture to SWR against the API endpoint.
 * Default range: current calendar month (SGT) MTD. Scope is derived server-
 * side from the caller's JWT — manager sees their own store, boss/finance
 * aggregate across all stores unless they pass an explicit `storeId`.
 */

import useSWR from 'swr';
import { Card, CardContent } from '@/components/ui/card';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';
import {
  getStaffPerformance,
  type PerformanceResponse
} from '@/lib/api/reports';

/** Start of the current SGT month (YYYY-MM-01). Keeps SSR + client aligned. */
function mtdStart(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1; // SGT is +8 so Apr-24 UTC → always same month
  return `${y}-${m.toString().padStart(2, '0')}-01`;
}

function todaySGT(): string {
  const now = new Date();
  // +8h shift for SGT; epoch precision is fine for calendar-date purposes.
  const sgt = new Date(now.getTime() + 8 * 3_600_000);
  const y = sgt.getUTCFullYear();
  const m = (sgt.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = sgt.getUTCDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function PerformanceClient({ locale: _locale }: { locale: string }) {
  const from = mtdStart();
  const to = todaySGT();
  const key = `/api/reports/staff/performance?from=${from}&to=${to}`;

  const { data, error, isLoading } = useSWR<PerformanceResponse>(
    key,
    () => getStaffPerformance({ from, to })
  );

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-foreground-soft">
          Loading...
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="p-6 text-sm text-destructive">
          无法加载员工业绩：{(error as Error).message || '未知错误'}
        </CardContent>
      </Card>
    );
  }

  const rows = data?.rows ?? [];

  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-foreground-soft">
          本时间段暂无业绩数据
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Mobile */}
      <div className="flex flex-col gap-2 md:hidden">
        {rows.map((r) => (
          <Card key={r.staff_id}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full font-bold text-sm',
                      r.rank <= 3
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-accent text-foreground'
                    )}
                  >
                    {r.rank}
                  </span>
                  <div>
                    <p className="font-medium">{r.staff_name}</p>
                    <p className="text-xs text-foreground-soft">
                      {r.store_name ?? '—'}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold tabular-nums">
                    {formatCents(Number(r.revenue_cents))}
                  </p>
                  <p className="text-xs text-foreground-soft">
                    {formatNumber(r.order_count)} 笔
                  </p>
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
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.staff_id}
                  className={cn(
                    'border-b border-border/50 hover:bg-accent/40',
                    r.rank <= 3 &&
                      'bg-[color-mix(in_oklch,var(--color-primary)_5%,var(--color-surface-elev))]'
                  )}
                >
                  <td className="px-4 py-2.5">
                    <span
                      className={cn(
                        'inline-flex size-7 items-center justify-center rounded-full text-xs font-bold',
                        r.rank <= 3
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-accent text-foreground'
                      )}
                    >
                      {r.rank}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-medium">{r.staff_name}</td>
                  <td className="px-4 py-2.5 text-foreground-soft">
                    {r.store_name ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatCents(Number(r.revenue_cents))}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatNumber(r.order_count)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatCents(Number(r.avg_ticket_cents))}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">
                    {formatCents(Number(r.commission_cents))}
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
