'use client';

/**
 * Salon OS · Revenue by store — P5-C1 live wire-up + P0 scope-leak fix.
 *
 * Previously this page rendered `REVENUE_BY_STORE` — a fixture with all 11
 * stores, exposed regardless of role. **The manager JWT saw cross-store data
 * here.** P5-C1 migrates onto `useRevenueReport({ groupBy: 'store' })` which
 * enforces scope server-side via `effectiveStoreId`: manager sees exactly
 * their own-store row, boss / finance see the full list.
 *
 * Row shape per server contract:
 *   store_id, store_name, gross_cents, net_cents, consume_cents,
 *   topup_cents, package_cents, refund_cents, txn_count, refund_count
 *
 * Default range: last 90 SGT days.
 */

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ReportFilterBar } from '@/components/reports/report-filter-bar';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { useRevenueReport } from '@/hooks/use-revenue-report';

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

type StoreRow = {
  storeId: string;
  storeName: string;
  grossCents: number;
  consumeCents: number;
  topupCents: number;
  refundCents: number;
  txCount: number;
};

export function RevenueByStoreClient({ locale: _locale }: { locale: string }) {
  const tState = useTranslations('reports.revenue.state');

  const [from, setFrom] = useState<string>(() => shiftSgtDate(sgtTodayIso(), -89));
  const [to, setTo] = useState<string>(() => sgtTodayIso());

  const query = useRevenueReport({ from, to, groupBy: 'store' });

  const stores: StoreRow[] = useMemo(() => {
    if (!query.data) return [];
    return query.data.rows.map((r) => ({
      storeId: r.store_id ?? '',
      storeName: r.store_name ?? r.store_id ?? '',
      grossCents: Number(r.gross_cents ?? '0'),
      consumeCents: Number(r.consume_cents ?? '0'),
      topupCents: Number(r.topup_cents ?? '0'),
      refundCents: Number(r.refund_cents ?? '0'),
      txCount: Number(r.txn_count ?? 0)
    }));
  }, [query.data]);

  const chartData = stores.map((s) => ({
    name: s.storeName,
    gross: Math.round(s.grossCents / 100),
    consume: Math.round(s.consumeCents / 100),
    topup: Math.round(s.topupCents / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <ReportFilterBar
        granularity="day"
        onGranularityChange={() => {
          /* no-op: this page aggregates over range */
        }}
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
          <div className="h-80 w-full">
            {query.isPending ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('loading')}
              </div>
            ) : stores.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('empty')}
              </div>
            ) : (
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
            )}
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
