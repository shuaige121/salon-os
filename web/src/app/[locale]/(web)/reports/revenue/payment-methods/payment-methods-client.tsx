'use client';

import useSWR from 'swr';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { PAYMENT_METHODS } from '@/lib/fixtures/reports/revenue';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetch() { return PAYMENT_METHODS; }

const COLORS = [
  'var(--color-primary)',
  'var(--color-success)',
  'var(--color-info)',
  'var(--color-warn)',
  'color-mix(in oklch, var(--color-primary) 55%, var(--color-accent))',
  'var(--color-danger)',
  'color-mix(in oklch, var(--color-success) 55%, var(--color-accent))',
  'color-mix(in oklch, var(--color-warn) 55%, var(--color-danger))',
  'var(--color-muted)',
  'color-mix(in oklch, var(--color-info) 60%, var(--color-accent))'
];

export function PaymentMethodsClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('payment-methods', fetch);
  const methods = rows ?? [];

  const pieData = methods.map((m) => ({
    name: m.method,
    value: Math.round(m.amountCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} innerRadius={48} strokeWidth={2} stroke="var(--color-surface-elev)">
                    {pieData.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                    formatter={(v) => [`$${formatNumber(Number(v ?? 0))}`, '']}
                  />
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
                  <th className="px-4 py-3 font-medium">方式</th>
                  <th className="px-4 py-3 text-right font-medium">金额</th>
                  <th className="px-4 py-3 text-right font-medium">笔数</th>
                  <th className="px-4 py-3 text-right font-medium">占比</th>
                </tr>
              </thead>
              <tbody>
                {methods.map((m, idx) => (
                  <tr key={m.method} className="border-b border-border/50 hover:bg-accent/40">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-block size-2.5 rounded-full" style={{ background: COLORS[idx % COLORS.length] }} />
                        <span>{m.method}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(m.amountCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(m.txCount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{m.sharePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
