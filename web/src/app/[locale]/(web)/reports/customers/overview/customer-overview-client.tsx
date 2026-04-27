'use client';

import useSWR from 'swr';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Users, TrendingUp, TrendingDown, CreditCard } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { KpiCard } from '@/components/reports/kpi-card';
import { CUSTOMER_OVERVIEW, MEMBER_ACTIVITY } from '@/lib/fixtures/reports/customers';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetch() { return { kpi: CUSTOMER_OVERVIEW, activity: MEMBER_ACTIVITY }; }

export function CustomerOverviewClient({ locale: _locale }: { locale: string }) {
  const { data } = useSWR('customer-overview', fetch);
  const kpi = data?.kpi ?? CUSTOMER_OVERVIEW;
  const activity = data?.activity ?? MEMBER_ACTIVITY;

  const retentionRate = Math.round((kpi.activeMembers / kpi.totalMembers) * 1000) / 10;

  const chartData = activity.map((a) => ({
    date: a.date.slice(5),
    活跃: a.activeMembers,
    新增: a.newMembers,
    流失: a.churned
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="总会员数" value={formatNumber(kpi.totalMembers)} icon={Users} />
        <KpiCard label="活跃会员 (30天)" value={formatNumber(kpi.activeMembers)} sub={`${retentionRate}% 活跃率`} icon={TrendingUp} />
        <KpiCard label="本月新增" value={formatNumber(kpi.newMembersThisMonth)} trend={Math.round(((kpi.newMembersThisMonth - kpi.churnedThisMonth) / kpi.churnedThisMonth) * 10) / 10} sub="vs 流失" icon={TrendingDown} />
        <KpiCard label="卡余额 (合同负债)" value={formatCents(kpi.totalBalanceCents)} sub={`均 ${formatCents(kpi.avgBalanceCents)}`} icon={CreditCard} />
      </div>

      <Card>
        <CardContent className="p-5">
          <p className="mb-3 text-sm font-medium text-foreground">会员活跃趋势 (30天)</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 4, right: 16, bottom: 8, left: 8 }}>
                <defs>
                  <linearGradient id="activeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.12} />
                    <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" fontSize={10} interval={4} stroke="var(--color-foreground-soft)" />
                <YAxis fontSize={10} stroke="var(--color-foreground-soft)" />
                <Tooltip
                  contentStyle={{ background: 'var(--color-surface-elev)', border: '1px solid var(--color-border)', borderRadius: '0.75rem', fontSize: '0.8rem' }}
                  formatter={(v, name) => [formatNumber(Number(v ?? 0)), String(name)]}
                />
                <Area type="monotone" dataKey="活跃" stroke="var(--color-primary)" fill="url(#activeGrad)" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
