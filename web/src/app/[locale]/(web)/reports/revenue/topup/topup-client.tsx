'use client';

import useSWR from 'swr';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { TOPUP_SUMMARY } from '@/lib/fixtures/reports/revenue';
import { formatCents } from '@/lib/fixtures/format';

async function fetch() { return TOPUP_SUMMARY; }

export function TopupClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('topup', fetch);
  const months = rows ?? [];

  const latest = months[months.length - 1];

  const barData = months.map((m) => ({
    name: m.month,
    充值: Math.round(m.newTopupCents / 100),
    兑换: -Math.round(m.redemptionCents / 100),
    过期: -Math.round(m.expiredCents / 100)
  }));

  const areaData = months.map((m) => ({
    name: m.month,
    outstanding: Math.round(m.outstandingCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      {latest && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: '本月新充值', val: latest.newTopupCents },
            { label: '本月兑换', val: latest.redemptionCents },
            { label: '本月过期', val: latest.expiredCents },
            { label: '合同负债余额', val: latest.outstandingCents }
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="p-4">
                <p className="text-xs uppercase tracking-wide text-foreground-soft">{k.label}</p>
                <p className="font-mono text-lg font-semibold tabular-nums">{formatCents(k.val)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="p-5">
          <p className="mb-3 text-sm font-medium text-foreground">充值 / 兑换 / 过期 (月)</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 4, right: 16, bottom: 8, left: 8 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={10} stroke="var(--color-foreground-soft)" />
                <YAxis fontSize={10} tickFormatter={(v) => `$${(Math.abs(v) / 1000).toFixed(0)}k`} stroke="var(--color-foreground-soft)" />
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v) => [`$${formatCents(Math.abs(Number(v ?? 0)) * 100)}`, '']}
                />
                <Bar dataKey="充值" fill="var(--color-success)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="兑换" fill="var(--color-primary)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="过期" fill="var(--color-danger)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <p className="mb-3 text-sm font-medium text-foreground">合同负债趋势 (余额)</p>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={areaData} margin={{ top: 4, right: 16, bottom: 8, left: 8 }}>
                <defs>
                  <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-warn)" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="var(--color-warn)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={10} stroke="var(--color-foreground-soft)" />
                <YAxis fontSize={10} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} stroke="var(--color-foreground-soft)" />
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v) => [`$${formatCents(Number(v ?? 0) * 100)}`, '合同负债']}
                />
                <Area type="monotone" dataKey="outstanding" stroke="var(--color-warn)" fill="url(#balGrad)" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
