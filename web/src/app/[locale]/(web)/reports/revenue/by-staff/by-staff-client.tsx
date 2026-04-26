'use client';

/**
 * Salon OS · Revenue by staff — P5-C1 live wire-up.
 *
 * Migrated off `REVENUE_BY_STAFF` onto `useRevenueReport({ groupBy:
 * 'staff' })`. Server groups by operator_id (LEFT JOIN emp_employees),
 * computes commission from emp.commission_bp × net, and carries the
 * operator's home-store display_name for the table.
 *
 * Row shape per server contract:
 *   staff_id, staff_name, store_name, gross_cents, net_cents, refund_cents,
 *   txn_count, avg_ticket_cents, commission_cents
 *
 * The legacy fixture had a free-text store filter; with scope enforced
 * server-side we let the filter act as a client-side narrow on top of the
 * already-scoped response (manager: only own store rows; boss/finance: all).
 */

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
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

type StaffRow = {
  staffId: string;
  staffName: string;
  storeName: string;
  revenueCents: number;
  txCount: number;
  avgTicketCents: number;
  commissionCents: number;
};

export function RevenueByStaffClient({ locale: _locale }: { locale: string }) {
  const tState = useTranslations('reports.revenue.state');

  const [from, setFrom] = useState<string>(() => shiftSgtDate(sgtTodayIso(), -89));
  const [to, setTo] = useState<string>(() => sgtTodayIso());

  const query = useRevenueReport({ from, to, groupBy: 'staff' });

  const all: StaffRow[] = useMemo(() => {
    if (!query.data) return [];
    return query.data.rows.map((r) => ({
      staffId: r.staff_id ?? '',
      staffName: r.staff_name ?? '',
      storeName: r.store_name ?? '',
      revenueCents: Number(r.net_cents ?? '0'),
      txCount: Number(r.txn_count ?? 0),
      avgTicketCents: Number(r.avg_ticket_cents ?? '0'),
      commissionCents: Number(r.commission_cents ?? '0')
    }));
  }, [query.data]);

  const stores = useMemo(() => {
    return Array.from(new Set(all.map((r) => r.storeName).filter(Boolean))).sort();
  }, [all]);

  const [store, setStore] = useState('');

  const filtered = useMemo(
    () => (store ? all.filter((r) => r.storeName === store) : all),
    [all, store]
  );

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

      {stores.length > 1 && (
        <div className="space-y-1">
          <label className="text-xs font-medium uppercase tracking-wide text-foreground-soft">门店筛选</label>
          <select
            value={store}
            onChange={(e) => setStore(e.target.value)}
            className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground"
          >
            <option value="">全部门店</option>
            {stores.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      )}

      {query.isPending ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{tState('loading')}</CardContent></Card>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{tState('empty')}</CardContent></Card>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="flex flex-col gap-2 md:hidden">
            {filtered.map((r, idx) => (
              <Card key={r.staffId}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">#{idx + 1} {r.staffName}</p>
                      <p className="text-xs text-foreground-soft">{r.storeName}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-semibold tabular-nums">{formatCents(r.revenueCents)}</p>
                      <p className="text-xs text-foreground-soft">{formatNumber(r.txCount)} 笔</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="hidden md:block">
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                    <th className="px-4 py-3 font-medium">排名</th>
                    <th className="px-4 py-3 font-medium">员工</th>
                    <th className="px-4 py-3 font-medium">门店</th>
                    <th className="px-4 py-3 text-right font-medium">营收</th>
                    <th className="px-4 py-3 text-right font-medium">笔数</th>
                    <th className="px-4 py-3 text-right font-medium">均价</th>
                    <th className="px-4 py-3 text-right font-medium">佣金</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, idx) => (
                    <tr key={r.staffId} className="border-b border-border/50 hover:bg-accent/40">
                      <td className="px-4 py-2.5 text-foreground-soft">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-medium text-foreground">{r.staffName}</td>
                      <td className="px-4 py-2.5 text-foreground-soft">{r.storeName}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.revenueCents)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.txCount)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.avgTicketCents)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">{formatCents(r.commissionCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
