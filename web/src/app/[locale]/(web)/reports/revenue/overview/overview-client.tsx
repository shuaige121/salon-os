'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { BarChart2, DollarSign, RefreshCw, ShoppingCart } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { KpiCard } from '@/components/reports/kpi-card';
import { ReportFilterBar, type Granularity } from '@/components/reports/report-filter-bar';
import {
  DAILY_REVENUE,
  WEEKLY_REVENUE,
  MONTHLY_REVENUE,
  buildRevenueOverviewKpi
} from '@/lib/fixtures/reports/revenue';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

async function fetchKpi() {
  return buildRevenueOverviewKpi();
}

export function RevenueOverviewClient({ locale: _locale }: { locale: string }) {
  const [gran, setGran] = useState<Granularity>('month');
  const { data: kpi } = useSWR('revenue-kpi', fetchKpi);

  const points = gran === 'day' ? DAILY_REVENUE : gran === 'week' ? WEEKLY_REVENUE : MONTHLY_REVENUE;
  const chartData = points.map((p) => ({
    name: p.date.slice(0, gran === 'day' ? 10 : gran === 'week' ? 10 : 7),
    消费: Math.round(p.consumeCents / 100),
    充值: Math.round(p.topupCents / 100),
    次卡: Math.round(p.packageCents / 100),
    退款: -Math.round(p.refundCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <ReportFilterBar granularity={gran} onGranularityChange={setGran} />

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="毛营收 (90天)"
          value={kpi ? formatCents(kpi.totalGrossCents) : '…'}
          trend={kpi?.mom}
          sub="环比上月"
          icon={DollarSign}
        />
        <KpiCard
          label="净营收"
          value={kpi ? formatCents(kpi.totalNetCents) : '…'}
          icon={BarChart2}
        />
        <KpiCard
          label="退款"
          value={kpi ? formatCents(kpi.totalRefundCents) : '…'}
          icon={RefreshCw}
        />
        <KpiCard
          label="笔数 / 均价"
          value={kpi ? formatNumber(kpi.totalTxCount) : '…'}
          sub={kpi ? `均 ${formatCents(kpi.avgTicketCents)}` : ''}
          icon={ShoppingCart}
        />
      </div>

      {/* Chart */}
      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, bottom: 36, left: 8 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  fontSize={10}
                  angle={gran === 'day' ? -35 : 0}
                  textAnchor={gran === 'day' ? 'end' : 'middle'}
                  height={gran === 'day' ? 55 : 30}
                  interval={gran === 'day' ? 6 : 0}
                  stroke="var(--color-foreground-soft)"
                />
                <YAxis
                  stroke="var(--color-foreground-soft)"
                  fontSize={10}
                  tickFormatter={(v) => `$${(Math.abs(v) / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface-elev)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '0.75rem',
                    fontSize: '0.8rem'
                  }}
                  formatter={(v, name) => [`$${formatNumber(Math.abs(Number(v ?? 0)))}`, String(name)]}
                />
                <Bar dataKey="消费" fill="var(--color-primary)" radius={[3, 3, 0, 0]} stackId="rev" />
                <Bar dataKey="充值" fill="var(--color-success)" radius={[0, 0, 0, 0]} stackId="rev" />
                <Bar dataKey="次卡" fill="var(--color-info)" radius={[0, 0, 0, 0]} stackId="rev" />
                <Bar dataKey="退款" fill="var(--color-danger)" radius={[3, 3, 0, 0]} stackId="ref" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
