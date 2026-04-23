'use client';

import useSWR from 'swr';
import { Bar, BarChart, CartesianGrid, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { MONTHLY_REVENUE } from '@/lib/fixtures/reports/revenue';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetch() { return MONTHLY_REVENUE; }

export function MonthlyRevenueClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('monthly-revenue', fetch);
  const points = rows ?? [];

  const chartData = points.map((p, idx) => {
    const prev = idx > 0 ? points[idx - 1] : null;
    const mom = prev && prev.grossCents > 0
      ? Math.round(((p.grossCents - prev.grossCents) / prev.grossCents) * 1000) / 10
      : null;
    return {
      name: p.date.slice(0, 7),
      gross: Math.round(p.grossCents / 100),
      net: Math.round(p.netCents / 100),
      refund: Math.round(p.refundCents / 100),
      txCount: p.txCount,
      mom
    };
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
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
