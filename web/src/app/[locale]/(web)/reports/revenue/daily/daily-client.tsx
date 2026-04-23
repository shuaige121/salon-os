'use client';

import useSWR from 'swr';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { DAILY_REVENUE, type RevenuePoint } from '@/lib/fixtures/reports/revenue';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetchDaily(): Promise<RevenuePoint[]> {
  return DAILY_REVENUE;
}

export function DailyRevenueClient({ locale: _locale }: { locale: string }) {
  const { data: points } = useSWR('daily-revenue', fetchDaily);
  const rows = points ?? [];

  const chartData = rows.map((p) => ({
    date: p.date.slice(5), // MM-DD
    net: Math.round(p.netCents / 100),
    gross: Math.round(p.grossCents / 100),
    refund: Math.round(p.refundCents / 100)
  }));

  const totalGross = rows.reduce((s, r) => s + r.grossCents, 0);
  const totalNet = rows.reduce((s, r) => s + r.netCents, 0);
  const bestDay = rows.reduce((best, r) => (r.grossCents > (best?.grossCents ?? 0) ? r : best), rows[0]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">90天毛营收</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(totalGross)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">90天净营收</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(totalNet)}</p>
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
          </div>
        </CardContent>
      </Card>

      {/* Data table */}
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
