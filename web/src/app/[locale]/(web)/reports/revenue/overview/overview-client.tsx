'use client';

/**
 * Salon OS · Revenue overview — D4 live wire-up.
 *
 * Replaces the 90-day `DAILY_REVENUE` / `MONTHLY_REVENUE` / `buildRevenueOverviewKpi`
 * fixtures with the live `/api/reports/revenue` endpoint.
 *
 * Design notes:
 *
 * 1. Date range picker — two `<input type=date>` controls produce SGT
 *    `YYYY-MM-DD` strings that feed straight into the hook's `from` / `to`.
 *    Defaults: the last 90 SGT days ending today. Day/Month toggle switches
 *    the hook's `groupBy` (server bucketizes; we just plot whatever rows
 *    come back).
 *
 * 2. Weekly granularity — the D4 contract only bakes in `day | month`. The
 *    legacy overview had `day | week | month`. We keep the ReportFilterBar's
 *    chip UI (so the surrounding pages still behave) but coerce 'week' to
 *    'day' when calling the hook; the chart just plots finer points. A
 *    future contract can add `groupBy=week` server-side.
 *
 * 3. Cross-store aggregation — the revenue endpoint returns one row per
 *    (period, store_id). For the overview we sum across stores per period
 *    so the KPI cards and chart reflect the group total.
 *
 * 4. KPI block — computed client-side from the (already narrow) response.
 *    - gross / net / refund / gst = sum of every row
 *    - txn = sum of `txn_count`
 *    - avg ticket = gross / txn (0 if no txns)
 *    - MoM: last two month-buckets. When `groupBy='day'` we re-bucket on
 *      the fly from the period string (`substr(0, 7)`) so MoM stays
 *      meaningful across granularity flips.
 *
 * 5. Loading / error / empty — four distinct states (skeleton / error card
 *    with retry / empty card / live chart), matching the D2 members pattern.
 *
 * Fixture-era references retained elsewhere in the page tree
 * (`by-store-client.tsx`, `daily-client.tsx`, ...) are left untouched per
 * CLAUDE.md's no-premature-deletion rule — they'll get their own wire-up in
 * follow-up contracts.
 */

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  BarChart2,
  DollarSign,
  RefreshCw,
  ShoppingCart
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { KpiCard } from '@/components/reports/kpi-card';
import { ReportFilterBar, type Granularity } from '@/components/reports/report-filter-bar';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { useRevenueReport } from '@/hooks/use-revenue-report';

/** `YYYY-MM-DD` today in SGT, derived from UTC now + 8h. */
function sgtTodayIso(): string {
  const now = new Date();
  const sgtMs = now.getTime() + 8 * 3600 * 1000;
  return new Date(sgtMs).toISOString().slice(0, 10);
}

/** Shift an SGT YYYY-MM-DD by `days` (negative = past). */
function shiftSgtDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function RevenueOverviewClient({ locale: _locale }: { locale: string }) {
  const tState = useTranslations('reports.revenue.state');

  const [gran, setGran] = useState<Granularity>('month');

  // Default range: last 90 SGT days (inclusive of today). D1 cache budget
  // comfortably handles this — a 90-day day-level response is < 150 rows
  // per store. Future: expose as quick-select chips on the filter bar.
  const [from, setFrom] = useState<string>(() => shiftSgtDate(sgtTodayIso(), -89));
  const [to, setTo] = useState<string>(() => sgtTodayIso());

  // D4 server supports 'day' | 'month'. Map 'week' → 'day' and reshape in
  // the client until the contract widens.
  const serverGroupBy: 'day' | 'month' = gran === 'month' ? 'month' : 'day';

  const query = useRevenueReport({ from, to, groupBy: serverGroupBy });

  // ─── Period bucketing ───────────────────────────────────────────────────
  // Server returns one row per (period, store_id); we sum across stores per
  // period to get the overview total. For MoM we always collapse to
  // YYYY-MM regardless of current groupBy.

  type Bucket = {
    period: string;
    gross: number;
    net: number;
    refund: number;
    gst: number;
    txn: number;
  };

  const { byPeriod, byMonth, totals } = useMemo(() => {
    const empty = {
      byPeriod: [] as Bucket[],
      byMonth: [] as Bucket[],
      totals: { gross: 0, net: 0, refund: 0, gst: 0, txn: 0 }
    };
    if (!query.data) return empty;

    const periodMap = new Map<string, Bucket>();
    const monthMap = new Map<string, Bucket>();
    const totals = { gross: 0, net: 0, refund: 0, gst: 0, txn: 0 };

    for (const r of query.data.rows) {
      // P5-C1 · `RevenueRow` fields are now all optional (the hook serves
      // 6 groupBy modes). Overview only consumes day/month rows where
      // period + cents are always present — default to '' / 0 just to
      // satisfy the narrowed type.
      const gross = Number(r.gross_cents ?? '0');
      const net = Number(r.net_cents ?? '0');
      const refund = Number(r.refund_cents ?? '0');
      const gst = Number(r.gst_cents ?? '0');
      const txn = Number(r.txn_count ?? 0);
      const period = r.period ?? '';
      if (!period) continue;

      totals.gross += gross;
      totals.net += net;
      totals.refund += refund;
      totals.gst += gst;
      totals.txn += txn;

      const p = periodMap.get(period);
      if (!p) {
        periodMap.set(period, {
          period,
          gross,
          net,
          refund,
          gst,
          txn
        });
      } else {
        p.gross += gross;
        p.net += net;
        p.refund += refund;
        p.gst += gst;
        p.txn += txn;
      }

      // Month key — period is either YYYY-MM-DD or YYYY-MM.
      const monthKey = period.slice(0, 7);
      const m = monthMap.get(monthKey);
      if (!m) {
        monthMap.set(monthKey, {
          period: monthKey,
          gross,
          net,
          refund,
          gst,
          txn
        });
      } else {
        m.gross += gross;
        m.net += net;
        m.refund += refund;
        m.gst += gst;
        m.txn += txn;
      }
    }

    const byPeriod = Array.from(periodMap.values()).sort((a, b) =>
      a.period.localeCompare(b.period)
    );
    const byMonth = Array.from(monthMap.values()).sort((a, b) =>
      a.period.localeCompare(b.period)
    );
    return { byPeriod, byMonth, totals };
  }, [query.data]);

  // MoM — last two month buckets.
  const mom = useMemo(() => {
    if (byMonth.length < 2) return 0;
    const cur = byMonth[byMonth.length - 1]!;
    const prior = byMonth[byMonth.length - 2]!;
    if (prior.gross <= 0) return 0;
    return Math.round(((cur.gross - prior.gross) / prior.gross) * 1000) / 10;
  }, [byMonth]);

  const avgTicket = totals.txn > 0 ? Math.round(totals.gross / totals.txn) : 0;

  const hasData = byPeriod.length > 0;

  // Chart data — mirror the legacy shape so the visuals don't regress. The
  // server doesn't split by kind (Phase 3 ledger splits that); we use net as
  // gross (= consume proxy) and `refund_cents` as the refund bar. When the
  // GST / kind split lands in Phase 3 the bars will come back.
  const chartData = byPeriod.map((p) => ({
    name: gran === 'month' ? p.period : p.period.slice(0, 10),
    净营收: Math.round(p.net / 100),
    退款: -Math.round(p.refund / 100)
  }));

  return (
    <div className="flex flex-col gap-4">
      <ReportFilterBar
        granularity={gran}
        onGranularityChange={setGran}
        dateFrom={from}
        dateTo={to}
        onDateFromChange={setFrom}
        onDateToChange={setTo}
      />

      {/* Error state */}
      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
            <div className="flex-1">
              <p className="font-medium text-destructive">
                {tState('errorTitle')}
              </p>
              <p className="text-muted-foreground">
                {query.error?.message || tState('errorDefault')}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
            >
              {tState('retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="毛营收"
          value={query.isPending ? '…' : formatCents(totals.gross)}
          trend={hasData ? mom : undefined}
          sub="环比上月"
          icon={DollarSign}
        />
        <KpiCard
          label="净营收"
          value={query.isPending ? '…' : formatCents(totals.net)}
          icon={BarChart2}
        />
        <KpiCard
          label="退款"
          value={query.isPending ? '…' : formatCents(totals.refund)}
          icon={RefreshCw}
        />
        <KpiCard
          label="笔数 / 均价"
          value={query.isPending ? '…' : formatNumber(totals.txn)}
          sub={query.isPending ? '' : `均 ${formatCents(avgTicket)}`}
          icon={ShoppingCart}
        />
      </div>

      {/* Chart */}
      <Card>
        <CardContent className="p-5">
          <div className="h-72 w-full">
            {query.isPending ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('loading')}
              </div>
            ) : !hasData ? (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                {tState('empty')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 16, bottom: 36, left: 8 }}
                >
                  <CartesianGrid
                    stroke="var(--color-border)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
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
                    formatter={(v, name) => [
                      `$${formatNumber(Math.abs(Number(v ?? 0)))}`,
                      String(name)
                    ]}
                  />
                  <Bar
                    dataKey="净营收"
                    fill="var(--color-primary)"
                    radius={[3, 3, 0, 0]}
                    stackId="rev"
                  />
                  <Bar
                    dataKey="退款"
                    fill="var(--color-danger)"
                    radius={[3, 3, 0, 0]}
                    stackId="ref"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
