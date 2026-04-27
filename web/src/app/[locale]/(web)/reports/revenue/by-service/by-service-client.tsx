'use client';

/**
 * Salon OS · Revenue by service category — P5-C1 live wire-up.
 *
 * Migrated off `REVENUE_BY_SERVICE` onto `useRevenueReport({ groupBy:
 * 'service' })`. Server joins txn_order_items → prd_products → prd_categories
 * and returns one row per category; free-text / uncategorised lines fold into
 * a single `'uncategorised'` bucket.
 *
 * Row shape per server contract:
 *   service_id, service_name, revenue_cents, txn_count, avg_ticket_cents
 */

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ReportFilterBar } from '@/components/reports/report-filter-bar';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { useRevenueReport } from '@/hooks/use-revenue-report';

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

function sgtTodayIso(): string {
  const now = new Date();
  const sgtMs = now.getTime() + 8 * 3600 * 1000;
  return new Date(sgtMs).toISOString().slice(0, 10);
}

function shiftSgtDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

type ServiceRow = {
  id: string;
  name: string;
  revenueCents: number;
  txCount: number;
  avgTicketCents: number;
};

export function RevenueByServiceClient({ locale: _locale }: { locale: string }) {
  const tState = useTranslations('reports.revenue.state');

  const [from, setFrom] = useState<string>(() => shiftSgtDate(sgtTodayIso(), -89));
  const [to, setTo] = useState<string>(() => sgtTodayIso());

  const query = useRevenueReport({ from, to, groupBy: 'service' });

  const services: ServiceRow[] = useMemo(() => {
    if (!query.data) return [];
    return query.data.rows.map((r) => ({
      id: r.service_id ?? '',
      name: r.service_name ?? '',
      revenueCents: Number(r.revenue_cents ?? '0'),
      txCount: Number(r.txn_count ?? 0),
      avgTicketCents: Number(r.avg_ticket_cents ?? '0')
    }));
  }, [query.data]);

  const total = services.reduce((s, r) => s + r.revenueCents, 0);

  const pieData = services.map((s) => ({
    name: s.name,
    value: Math.round(s.revenueCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <ReportFilterBar
        granularity="day"
        onGranularityChange={() => {}}
        dateFrom={from}
        dateTo={to}
        onDateFromChange={setFrom}
        onDateToChange={setTo}
      />

      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
            <div className="flex-1">
              <p className="font-medium text-destructive">{tState('errorTitle')}</p>
              <p className="text-muted-foreground">{query.error?.message || tState('errorDefault')}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
              {tState('retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
            {query.isPending ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('loading')}
              </div>
            ) : services.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('empty')}
              </div>
            ) : (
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
            )}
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
                  <tr key={s.id} className="border-b border-border/50 hover:bg-accent/40">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-block size-2.5 rounded-full" style={{ background: COLORS[idx % COLORS.length] }} />
                        <span className="font-medium">{s.name}</span>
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
