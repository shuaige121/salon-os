'use client';

/**
 * Salon OS · Monthly revenue drill-down — P5-C1 live wire-up.
 *
 * Migrated off `MONTHLY_REVENUE` fixture. Uses `useRevenueReport({ groupBy:
 * 'month' })` so the server bucketizes on `substr(business_date, 1, 7)`.
 * Default range covers the last 12 months. Chart + table collapse across
 * stores; the MoM column is computed client-side from the already-sorted
 * monthly series.
 */

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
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

function sgtTodayIso(): string {
  const now = new Date();
  const sgtMs = now.getTime() + 8 * 3600 * 1000;
  return new Date(sgtMs).toISOString().slice(0, 10);
}

function shiftSgtDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

type MonthBucket = {
  month: string; // YYYY-MM
  gross: number;
  net: number;
  refund: number;
  txCount: number;
};

export function MonthlyRevenueClient({ locale: _locale }: { locale: string }) {
  const tState = useTranslations('reports.revenue.state');

  // 12-month window by default (≈ 365 days).
  const [from, setFrom] = useState<string>(() => shiftSgtDate(sgtTodayIso(), -364));
  const [to, setTo] = useState<string>(() => sgtTodayIso());

  const query = useRevenueReport({ from, to, groupBy: 'month' });

  // Collapse rows across stores per month; the server already returned
  // `YYYY-MM` periods for groupBy=month.
  const months: MonthBucket[] = useMemo(() => {
    if (!query.data) return [];
    const map = new Map<string, MonthBucket>();
    for (const r of query.data.rows) {
      const key = r.period ?? '';
      if (!key) continue;
      const g = Number(r.gross_cents ?? '0');
      const n = Number(r.net_cents ?? '0');
      const rf = Number(r.refund_cents ?? '0');
      const tx = Number(r.txn_count ?? 0);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { month: key, gross: g, net: n, refund: rf, txCount: tx });
      } else {
        prev.gross += g;
        prev.net += n;
        prev.refund += rf;
        prev.txCount += tx;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [query.data]);

  // MoM computed after bucketing.
  const chartData = months.map((m, idx) => {
    const prev = idx > 0 ? months[idx - 1] : null;
    const mom = prev && prev.gross > 0
      ? Math.round(((m.gross - prev.gross) / prev.gross) * 1000) / 10
      : null;
    return {
      name: m.month,
      gross: Math.round(m.gross / 100),
      net: Math.round(m.net / 100),
      refund: Math.round(m.refund / 100),
      txCount: m.txCount,
      mom
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <ReportFilterBar
        granularity="month"
        onGranularityChange={() => {
          /* fixed on this page */
        }}
        dateFrom={from}
        dateTo={to}
        onDateFromChange={setFrom}
        onDateToChange={setTo}
      />

      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
            <div className="flex-1">
              <p className="font-medium text-destructive">{tState('errorTitle')}</p>
              <p className="text-muted-foreground">{query.error?.message || tState('errorDefault')}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
              {tState('retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
            {query.isPending ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('loading')}
              </div>
            ) : months.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('empty')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
                  <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" fontSize={10} stroke="var(--color-foreground-soft)" />
                  <YAxis yAxisId="left" fontSize={10} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} stroke="var(--color-foreground-soft)" />
                  <YAxis yAxisId="right" orientation="right" fontSize={10} tickFormatter={(v) => `${v}%`} stroke="var(--color-foreground-soft)" />
                  <Tooltip
                    contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                    formatter={(v, name) => {
                      if (name === 'mom') return [`${v}%`, '环比'];
                      return [`$${formatNumber(Number(v ?? 0))}`, name === 'gross' ? '毛营收' : '净营收'];
                    }}
                  />
                  <Bar yAxisId="left" dataKey="gross" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="left" dataKey="net" fill="var(--color-success)" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="mom" stroke="var(--color-warn)" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">月份</th>
                <th className="px-4 py-3 text-right font-medium">毛营收</th>
                <th className="px-4 py-3 text-right font-medium">净营收</th>
                <th className="px-4 py-3 text-right font-medium">退款</th>
                <th className="px-4 py-3 text-right font-medium">笔数</th>
                <th className="px-4 py-3 text-right font-medium">环比</th>
              </tr>
            </thead>
            <tbody>
              {chartData.slice().reverse().map((r) => (
                <tr key={r.name} className="border-b border-border/50 hover:bg-accent/40">
                  <td className="px-4 py-2.5 font-mono tabular-nums text-xs">{r.name}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">${formatNumber(r.gross)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">${formatNumber(r.net)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-danger">${formatNumber(r.refund)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.txCount)}</td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums ${r.mom === null ? '' : r.mom >= 0 ? 'text-success' : 'text-danger'}`}>
                    {r.mom === null ? '—' : `${r.mom > 0 ? '+' : ''}${r.mom}%`}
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
