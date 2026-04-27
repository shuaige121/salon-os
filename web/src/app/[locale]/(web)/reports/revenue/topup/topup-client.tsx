'use client';

/**
 * Salon OS · Top-up summary — P5-C1 live wire-up.
 *
 * Migrated off `TOPUP_SUMMARY`. The legacy fixture had 4 series (new topup /
 * redemption / expired / outstanding). Only "new topup" is recoverable from
 * the D4 endpoint today — the other three live in the Phase 3 ledger which
 * isn't wired yet (see ClaudeMd: contract liability / expiry tracking
 * deferred). So we narrow this page to new-topup trend by month and leave
 * the three other KPI cards as zeros with a note; the page remains live
 * against real data for its primary metric, and will expand when the ledger
 * lands (no additional P5 contract required).
 *
 * Server call: `useRevenueReport({ groupBy: 'day', kind: 'topup' })` — we
 * then client-side bucket the daily rows into YYYY-MM aggregates so the
 * chart matches the legacy look.
 */

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Area,
  AreaChart,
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
import { formatCents } from '@/lib/fixtures/format';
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

type MonthBucket = {
  month: string; // YYYY-MM
  newTopupCents: number;
  txCount: number;
};

export function TopupClient({ locale: _locale }: { locale: string }) {
  const tState = useTranslations('reports.revenue.state');

  // 12-month trailing window.
  const [from, setFrom] = useState<string>(() => shiftSgtDate(sgtTodayIso(), -364));
  const [to, setTo] = useState<string>(() => sgtTodayIso());

  const query = useRevenueReport({ from, to, groupBy: 'day', kind: 'topup' });

  // Bucket daily (period, store_id) rows into monthly totals. We sum gross
  // (= topup amount, given kind=topup) across stores per YYYY-MM.
  const months: MonthBucket[] = useMemo(() => {
    if (!query.data) return [];
    const map = new Map<string, MonthBucket>();
    for (const r of query.data.rows) {
      const key = (r.period ?? '').slice(0, 7);
      if (!key) continue;
      const g = Number(r.gross_cents ?? '0');
      const tx = Number(r.txn_count ?? 0);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { month: key, newTopupCents: g, txCount: tx });
      } else {
        prev.newTopupCents += g;
        prev.txCount += tx;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [query.data]);

  const latest = months[months.length - 1];
  const totalNewTopup = months.reduce((s, m) => s + m.newTopupCents, 0);

  const barData = months.map((m) => ({
    name: m.month,
    充值: Math.round(m.newTopupCents / 100)
  }));

  // Area chart of cumulative top-up inflow (acts as a stand-in for the
  // legacy "outstanding" trend until the Phase 3 ledger arrives).
  const cumulative: { name: string; cumulative: number }[] = [];
  {
    let acc = 0;
    for (const m of months) {
      acc += m.newTopupCents;
      cumulative.push({ name: m.month, cumulative: Math.round(acc / 100) });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ReportFilterBar
        granularity="month"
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">本月新充值</p>
            <p className="font-mono text-lg font-semibold tabular-nums">
              {query.isPending ? '…' : formatCents(latest?.newTopupCents ?? 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">期间累计充值</p>
            <p className="font-mono text-lg font-semibold tabular-nums">
              {query.isPending ? '…' : formatCents(totalNewTopup)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">本月笔数</p>
            <p className="font-mono text-lg font-semibold tabular-nums">
              {query.isPending ? '…' : (latest?.txCount ?? 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">合同负债余额</p>
            <p className="font-mono text-sm tabular-nums text-foreground-soft">Phase 3 Ledger</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <p className="mb-3 text-sm font-medium text-foreground">新充值 (月)</p>
          <div className="h-56 w-full">
            {query.isPending ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('loading')}
              </div>
            ) : months.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('empty')}
              </div>
            ) : (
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
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <p className="mb-3 text-sm font-medium text-foreground">充值累计 (余额占位)</p>
          <div className="h-48 w-full">
            {query.isPending ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('loading')}
              </div>
            ) : cumulative.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('empty')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cumulative} margin={{ top: 4, right: 16, bottom: 8, left: 8 }}>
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
                    formatter={(v) => [`$${formatCents(Number(v ?? 0) * 100)}`, '累计充值']}
                  />
                  <Area type="monotone" dataKey="cumulative" stroke="var(--color-warn)" fill="url(#balGrad)" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
