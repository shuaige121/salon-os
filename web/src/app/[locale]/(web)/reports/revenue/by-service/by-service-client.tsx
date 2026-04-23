'use client';

import useSWR from 'swr';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { REVENUE_BY_SERVICE } from '@/lib/fixtures/reports/revenue';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetch() { return REVENUE_BY_SERVICE; }

const COLORS = [
  'var(--color-primary)',
  'var(--color-success)',
  'var(--color-info)',
  'var(--color-warn)',
  'color-mix(in oklch, var(--color-primary) 60%, var(--color-accent))',
  'color-mix(in oklch, var(--color-success) 60%, var(--color-accent))',
  'var(--color-danger)',
  'var(--color-muted)',
  'color-mix(in oklch, var(--color-warn) 55%, var(--color-danger))',
  'color-mix(in oklch, var(--color-info) 60%, var(--color-accent))'
];

export function RevenueByServiceClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('revenue-by-service', fetch);
  const services = rows ?? [];
  const total = services.reduce((s, r) => s + r.revenueCents, 0);

  const pieData = services.map((s) => ({
    name: s.serviceName,
    value: Math.round(s.revenueCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={110} innerRadius={55} strokeWidth={2} stroke="var(--color-surface-elev)">
                  {pieData.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                </Pie>
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v) => [`$${formatNumber(Number(v ?? 0))}`, '']}
                />
                <Legend wrapperStyle={{ fontSize: '0.78rem', color: 'var(--color-foreground-soft)' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">服务</th>
                <th className="px-4 py-3 text-right font-medium">营收</th>
                <th className="px-4 py-3 text-right font-medium">笔数</th>
                <th className="px-4 py-3 text-right font-medium">均价</th>
                <th className="px-4 py-3 text-right font-medium">占比</th>
              </tr>
            </thead>
            <tbody>
              {services.map((s, idx) => {
                const pct = total > 0 ? Math.round((s.revenueCents / total) * 1000) / 10 : 0;
                return (
                  <tr key={s.serviceCode} className="border-b border-border/50 hover:bg-accent/40">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-block size-2.5 rounded-full" style={{ background: COLORS[idx % COLORS.length] }} />
                        <span className="font-medium">{s.serviceName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(s.revenueCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(s.txCount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(s.avgTicketCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
