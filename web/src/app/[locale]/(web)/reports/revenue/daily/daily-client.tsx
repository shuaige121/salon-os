'use client';

/**
 * Salon OS · Daily revenue drill-down — P5-C1 live wire-up.
 *
 * Migrated off the `DAILY_REVENUE` fixture onto the `useRevenueReport` hook
 * with `groupBy: 'day'`. Default range mirrors the legacy fixture (last 90
 * SGT days). The server returns one row per (period, store_id); the chart
 * collapses across stores per day, the table renders the most-recent 30.
 */

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ReportFilterBar } from '@/components/reports/report-filter-bar';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { useRevenueReport } from '@/hooks/use-revenue-report';

/** `YYYY-MM-DD` today in SGT. */
function sgtTodayIso(): string {
  const now = new Date();
  const sgtMs = now.getTime() + 8 * 3600 * 1000;
  return new Date(sgtMs).toISOString().slice(0, 10);
}

/** Shift an SGT YYYY-MM-DD by `days` (negative = past). */
function shiftSgtDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

type DayBucket = {
  date: string;
  grossCents: number;
  netCents: number;
  refundCents: number;
  txCount: number;
};

export function DailyRevenueClient({ locale: _locale }: { locale: string }) {
  const tState = useTranslations('reports.revenue.state');

  const [from, setFrom] = useState<string>(() => shiftSgtDate(sgtTodayIso(), -89));
  const [to, setTo] = useState<string>(() => sgtTodayIso());

  const query = useRevenueReport({ from, to, groupBy: 'day' });

  // Collapse (period, store_id) rows across stores into per-day totals.
  const rows: DayBucket[] = useMemo(() => {
    if (!query.data) return [];
    const map = new Map<string, DayBucket>();
    for (const r of query.data.rows) {
      const key = r.period ?? '';
      if (!key) continue;
      const gross = Number(r.gross_cents ?? '0');
      const net = Number(r.net_cents ?? '0');
      const refund = Number(r.refund_cents ?? '0');
      const tx = Number(r.txn_count ?? 0);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          date: key,
          grossCents: gross,
          netCents: net,
          refundCents: refund,
          txCount: tx
        });
      } else {
        prev.grossCents += gross;
        prev.netCents += net;
        prev.refundCents += refund;
        prev.txCount += tx;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [query.data]);

  const chartData = rows.map((p) => ({
    date: p.date.slice(5), // MM-DD
    net: Math.round(p.netCents / 100),
    gross: Math.round(p.grossCents / 100),
    refund: Math.round(p.refundCents / 100)
  }));

  const totalGross = rows.reduce((s, r) => s + r.grossCents, 0);
  const totalNet = rows.reduce((s, r) => s + r.netCents, 0);
  const bestDay = rows.reduce<DayBucket | undefined>(
    (best, r) => (r.grossCents > (best?.grossCents ?? 0) ? r : best),
    undefined
  );

  return (
    <div className="flex flex-col gap-4">
      <ReportFilterBar
        granularity="day"
        onGranularityChange={() => {
          /* fixed granularity on this page */
        }}
        dateFrom={from}
        dateTo={to}
        onDateFromChange={setFrom}
        onDateToChange={setTo}
      />

      {/* Error state */}
      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
            <div className="flex-1">
              <p className="font-medium text-destructive">{tState('errorTitle')}</p>
              <p className="text-muted-foreground">
                {query.error?.message || tState('errorDefault')}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
            >
              {tState('retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">期间毛营收</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{query.isPending ? '…' : formatCents(totalGross)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">期间净营收</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{query.isPending ? '…' : formatCents(totalNet)}</p>
          </CardContent>
        </Card>
        {bestDay && (
          <Card>
            <CardContent className="p-4">
              <p className="text-xs uppercase tracking-wide text-foreground-soft">最高单日</p>
              <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(bestDay.grossCents)}</p>
              <p className="text-xs text-foreground-soft">{bestDay.date}</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardContent className="p-5">
          <div className="h-80 w-full">
            {query.isPending ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('loading')}
              </div>
            ) : rows.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('empty')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 16, bottom: 30, left: 8 }}>
                  <defs>
                    <linearGradient id="grossGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" fontSize={10} interval={6} angle={-25} textAnchor="end" height={45} stroke="var(--color-foreground-soft)" />
                  <YAxis fontSize={10} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} stroke="var(--color-foreground-soft)" />
                  <Tooltip
                    contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                    formatter={(v, name) => [`$${formatNumber(Number(v ?? 0))}`, name === 'gross' ? '毛营收' : name === 'net' ? '净营收' : '退款']}
                  />
                  <Area type="monotone" dataKey="gross" stroke="var(--color-primary)" fill="url(#grossGrad)" strokeWidth={2} dot={false} />
                  <Area type="monotone" dataKey="net" stroke="var(--color-success)" fill="none" strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">日期</th>
                  <th className="px-4 py-3 text-right font-medium">毛营收</th>
                  <th className="px-4 py-3 text-right font-medium">净营收</th>
                  <th className="px-4 py-3 text-right font-medium">退款</th>
                  <th className="px-4 py-3 text-right font-medium">笔数</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(-30).reverse().map((r) => (
                  <tr key={r.date} className="border-b border-border/50 hover:bg-accent/40">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-xs">{r.date}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.grossCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">{formatCents(r.netCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-danger">{formatCents(r.refundCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.txCount)}</td>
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
