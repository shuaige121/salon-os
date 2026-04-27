'use client';

import useSWR from 'swr';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { BALANCE_BANDS, CUSTOMER_OVERVIEW } from '@/lib/fixtures/reports/customers';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetch() { return BALANCE_BANDS; }

export function MemberBalanceClient({ locale: _locale }: { locale: string }) {
  const { data: bands } = useSWR('balance-bands', fetch);
  const rows = bands ?? BALANCE_BANDS;

  const total = rows.reduce((s, r) => s + r.totalBalanceCents, 0);
  const totalMembers = rows.reduce((s, r) => s + r.memberCount, 0);

  const chartData = rows.map((r) => ({
    label: r.label,
    members: r.memberCount,
    balance: Math.round(r.totalBalanceCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">合同负债总额</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(total)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">持卡会员</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatNumber(totalMembers)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">人均余额</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(CUSTOMER_OVERVIEW.avgBalanceCents)}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <p className="mb-3 text-sm font-medium">余额分布 — 会员数</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" fontSize={10} stroke="var(--color-foreground-soft)" />
                <YAxis fontSize={10} tickFormatter={(v) => formatNumber(v)} stroke="var(--color-foreground-soft)" />
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v, name) => [formatNumber(Number(v ?? 0)), name === 'members' ? '会员数' : '余额']}
                />
                <Bar dataKey="members" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">余额区间</th>
                <th className="px-4 py-3 text-right font-medium">会员数</th>
                <th className="px-4 py-3 text-right font-medium">余额合计</th>
                <th className="px-4 py-3 text-right font-medium">占余额%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pct = total > 0 ? Math.round((r.totalBalanceCents / total) * 1000) / 10 : 0;
                return (
                  <tr key={r.label} className="border-b border-border/50 hover:bg-accent/40">
                    <td className="px-4 py-2.5 font-medium">{r.label}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.memberCount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.totalBalanceCents)}</td>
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
