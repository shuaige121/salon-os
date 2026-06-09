'use client';

import { useTranslations } from 'next-intl';
import useSWR from 'swr';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { STORE_PNL } from '@/lib/fixtures/reports';
import type { StorePnlRow } from '@/lib/fixtures/types';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { isLiveMode, apiFetch } from '@/lib/api';

async function fetchStorePnl(): Promise<StorePnlRow[]> {
  if (isLiveMode()) {
    const res = await apiFetch<{
      data: Array<{ id: string; name: string; revenueCents: number; orderCount: number; gstCents: number }>;
    }>('/reports/store-pnl');
    // Demo orders are all 'consume'; gross = consume = net (no cost lines yet).
    return res.data.map((r) => ({
      id: r.id,
      name: r.name,
      grossRevenueCents: r.revenueCents,
      consumeRevenueCents: r.revenueCents,
      topupRevenueCents: 0,
      packageSaleCents: 0,
      refundsCents: 0,
      employeeCostCents: 0,
      netProfitCents: r.revenueCents,
      activeDays: r.orderCount
    }));
  }
  return STORE_PNL;
}

export function StorePnlClient({ locale: _locale }: { locale: string }) {
  const t = useTranslations('reports.storePnl');
  const tCols = useTranslations('reports.storePnl.columns');
  const { data } = useSWR('store-pnl', fetchStorePnl);
  const rows = data ?? [];
  const chartData = rows.map((r) => ({
    name: r.name,
    net: Math.round(r.netProfitCents / 100),
    gross: Math.round(r.grossRevenueCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, bottom: 40, left: 10 }}>
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="var(--color-foreground-soft)"
                  fontSize={11}
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                  height={60}
                />
                <YAxis
                  stroke="var(--color-foreground-soft)"
                  fontSize={11}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface-elev)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '0.75rem',
                    color: 'var(--color-foreground)',
                    fontSize: '0.8rem'
                  }}
                  cursor={{ fill: 'var(--color-accent)', opacity: 0.3 }}
                  formatter={(value, name) => [
                    `$${formatNumber(Number(value ?? 0))}`,
                    name === 'gross' ? tCols('gross') : tCols('net')
                  ]}
                />
                <Bar dataKey="gross" fill="var(--color-accent)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="net" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">{tCols('store')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('gross')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('consume')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('topup')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('package')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('refunds')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('empCost')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('net')}</th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('activeDays')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const inactive = r.activeDays < 500;
                  return (
                    <tr
                      key={r.id}
                      className={cn(
                        'border-b border-border/50 transition-colors hover:bg-accent/40',
                        inactive && 'text-muted-foreground bg-surface/70'
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{r.name}</div>
                        <div className="font-mono text-xs text-foreground-soft">{r.id}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatCents(r.grossRevenueCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatCents(r.consumeRevenueCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatCents(r.topupRevenueCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatCents(r.packageSaleCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-danger">
                        {formatCents(-r.refundsCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground-soft">
                        {formatCents(-r.employeeCostCents)}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono tabular-nums font-semibold',
                          r.netProfitCents < 0 ? 'text-danger' : 'text-success'
                        )}
                      >
                        {formatCents(r.netProfitCents)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-mono tabular-nums">{r.activeDays}</div>
                        {inactive && (
                          <Badge variant="outline" className="mt-1 text-xs">
                            {t('maybeClosed')}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
