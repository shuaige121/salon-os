'use client';

import useSWR from 'swr';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { REVENUE_BY_STORE } from '@/lib/fixtures/reports/revenue';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetch() { return REVENUE_BY_STORE; }

export function RevenueByStoreClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('revenue-by-store', fetch);
  const stores = rows ?? [];

  const chartData = stores.map((s) => ({
    name: s.storeName,
    gross: Math.round(s.grossCents / 100),
    consume: Math.round(s.consumeCents / 100),
    topup: Math.round(s.topupCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 80 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" fontSize={10} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} stroke="var(--color-foreground-soft)" />
                <YAxis type="category" dataKey="name" fontSize={11} width={76} stroke="var(--color-foreground-soft)" />
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v, name) => [`$${formatNumber(Number(v ?? 0))}`, name === 'gross' ? '毛营收' : name === 'consume' ? '消费' : '充值']}
                />
                <Bar dataKey="gross" fill="var(--color-primary)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Mobile cards */}
      <div className="flex flex-col gap-2 md:hidden">
        {stores.map((s, idx) => (
          <Card key={s.storeId}>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-sm font-medium text-foreground">#{idx + 1} {s.storeName}</p>
                <p className="text-xs text-foreground-soft">{formatNumber(s.txCount)} 笔</p>
              </div>
              <p className="font-mono text-base font-semibold tabular-nums">{formatCents(s.grossCents)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Desktop table */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">排名</th>
                <th className="px-4 py-3 font-medium">门店</th>
                <th className="px-4 py-3 text-right font-medium">毛营收</th>
                <th className="px-4 py-3 text-right font-medium">消费</th>
                <th className="px-4 py-3 text-right font-medium">充值</th>
                <th className="px-4 py-3 text-right font-medium">退款</th>
                <th className="px-4 py-3 text-right font-medium">笔数</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((s, idx) => (
                <tr key={s.storeId} className="border-b border-border/50 hover:bg-accent/40">
                  <td className="px-4 py-2.5 text-foreground-soft">{idx + 1}</td>
                  <td className="px-4 py-2.5 font-medium text-foreground">{s.storeName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(s.grossCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(s.consumeCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(s.topupCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-danger">{formatCents(s.refundCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(s.txCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
