'use client';

import useSWR from 'swr';
import { Bar, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { MONTHLY_REVENUE } from '@/lib/fixtures/reports/revenue';
import { seededRandom, formatCents, formatNumber } from '@/lib/fixtures/format';

function buildMonthlyPnl() {
  const rand = seededRandom(6664001);
  return MONTHLY_REVENUE.map((r) => {
    const empCost = Math.round(r.grossCents * (0.32 + rand() * 0.08));
    const rent = Math.round(r.grossCents * 0.05);
    const overhead = Math.round(r.grossCents * 0.03);
    const netProfit = r.netCents - empCost - rent - overhead;
    const margin = r.netCents > 0 ? Math.round((netProfit / r.netCents) * 1000) / 10 : 0;
    return {
      month: r.date.slice(0, 7),
      grossCents: r.grossCents,
      netRevCents: r.netCents,
      empCostCents: empCost,
      rentCents: rent,
      overheadCents: overhead,
      netProfitCents: netProfit,
      marginPct: margin
    };
  });
}

async function fetch() { return buildMonthlyPnl(); }

export function MonthlyPnlClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('monthly-pnl', fetch);
  const months = rows ?? [];

  const chartData = months.map((m) => ({
    name: m.month,
    营收: Math.round(m.netRevCents / 100),
    员工: -Math.round(m.empCostCents / 100),
    租金: -Math.round(m.rentCents / 100),
    其他: -Math.round(m.overheadCents / 100),
    净利: Math.round(m.netProfitCents / 100),
    margin: m.marginPct
  }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={10} stroke="var(--color-foreground-soft)" />
                <YAxis yAxisId="left" fontSize={10} tickFormatter={(v) => `$${(Math.abs(v) / 1000).toFixed(0)}k`} stroke="var(--color-foreground-soft)" />
                <YAxis yAxisId="right" orientation="right" fontSize={10} tickFormatter={(v) => `${v}%`} stroke="var(--color-foreground-soft)" />
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v, name) => {
                    if (name === 'margin') return [`${v}%`, '利润率'];
                    return [`$${formatNumber(Math.abs(Number(v ?? 0)))}`, String(name)];
                  }}
                />
                <Bar yAxisId="left" dataKey="营收" stackId="all" fill="var(--color-success)" radius={[0, 0, 0, 0]} />
                <Bar yAxisId="left" dataKey="员工" stackId="all" fill="var(--color-danger)" radius={[0, 0, 0, 0]} />
                <Bar yAxisId="left" dataKey="租金" stackId="all" fill="var(--color-warn)" radius={[0, 0, 0, 0]} />
                <Bar yAxisId="left" dataKey="其他" stackId="all" fill="var(--color-muted)" radius={[0, 0, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="margin" stroke="var(--color-primary)" strokeWidth={2} dot={{ r: 3 }} />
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
                <th className="px-4 py-3 text-right font-medium">净营收</th>
                <th className="px-4 py-3 text-right font-medium">员工成本</th>
                <th className="px-4 py-3 text-right font-medium">净利</th>
                <th className="px-4 py-3 text-right font-medium">利润率</th>
              </tr>
            </thead>
            <tbody>
              {months.slice().reverse().map((m) => (
                <tr key={m.month} className="border-b border-border/50 hover:bg-accent/40">
                  <td className="px-4 py-2.5 font-mono tabular-nums text-xs">{m.month}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(m.netRevCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(m.empCostCents)}</td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${m.netProfitCents < 0 ? 'text-danger' : 'text-success'}`}>
                    {formatCents(m.netProfitCents)}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums ${m.marginPct < 0 ? 'text-danger' : ''}`}>
                    {m.marginPct}%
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
